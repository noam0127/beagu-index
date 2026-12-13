"""Identify the active archive check on the normal Pages upload path."""

from pathlib import Path
import re

import yaml


STAGED_WORKER = "python3 docs/pages-general-staged-worker-candidate.py "
LEGACY_WORKER = "python3 scripts/release-manager/worker.py "
CLAIMED = "steps.job.outputs.has_job == 'true'"
PREFLIGHT = ("github.repository == 'noam0127/beagu-index' && "
             "github.ref == 'refs/heads/main' && github.run_attempt == '1'")
APPROVED = "needs.preflight.result == 'success' && needs.preflight.outputs.has_job == 'true'"
LEGACY_ARCHIVE = (
    Path(__file__).resolve().parents[2]
    / "docs/releases/v12100-qa/archived-workflows/beagu-release-controller.yml"
)


class WorkflowLoader(yaml.BaseLoader):
    """Read GitHub scalar fields as strings, including 'on' and expressions."""

    def construct_mapping(self, node, deep=False):
        result = {}
        for key_node, value_node in node.value:
            if not isinstance(key_node, yaml.ScalarNode):
                raise ValueError("workflow mapping requires scalar keys")
            key = self.construct_object(key_node, deep=deep)
            if key in result or key == "<<":
                raise ValueError("duplicate or merged workflow key")
            result[key] = self.construct_object(value_node, deep=deep)
        return result


def require(condition, message):
    if not condition:
        raise ValueError(message)


def steps_of(job):
    require(isinstance(job, dict) and job.get("runs-on") == "ubuntu-latest",
            "unsupported publisher runner")
    require(not ({"env", "defaults", "container", "continue-on-error", "strategy"} & job.keys()),
            "unexpected execution overrides in publisher job")
    steps = job.get("steps")
    require(isinstance(steps, list) and all(isinstance(s, dict) for s in steps),
            "publisher steps missing")
    return [{k: v for k, v in s.items() if k != "name"} for s in steps]


def legacy_build_command():
    # Match the executable compound command. Comments elsewhere cannot qualify.
    archived = yaml.load(LEGACY_ARCHIVE.read_text(), Loader=WorkflowLoader)
    return next(s["run"] for s in archived["jobs"]["approved-release"]["steps"]
                if s.get("run", "").startswith(LEGACY_WORKER + "build\n"))


def classify(workflow_text):
    workflow = yaml.load(workflow_text, Loader=WorkflowLoader)
    require(isinstance(workflow, dict) and isinstance(workflow.get("on"), dict)
            and "workflow_dispatch" in workflow["on"], "missing dispatch trigger")
    require(not ({"env", "defaults"} & workflow.keys()), "unexpected publisher defaults")
    jobs = workflow.get("jobs")
    require(isinstance(jobs, dict), "publisher jobs missing")
    job = jobs.get("approved-release")
    steps = steps_of(job)
    require((job.get("environment") or {}).get("name") == "github-pages",
            "normal job does not publish to github-pages")
    checkout = {"uses": "actions/checkout@v4", "with": {"persist-credentials": "false"}}
    require(steps and steps[0] == {**checkout, "with": {**checkout["with"], "fetch-depth": "0"}},
            "publisher must check out the workflow commit")
    staged = any(s.get("run") == STAGED_WORKER + "build" for s in steps)
    if staged:
        preflight = jobs.get("preflight")
        require(isinstance(preflight, dict), "signed preflight job missing")
        require(preflight.get("if") == PREFLIGHT and steps_of(preflight) == [
            checkout, {"id": "claim", "run": STAGED_WORKER + "preflight"}
        ] and preflight.get("outputs") == {
            "has_job": "${{ steps.claim.outputs.has_job }}", "plan": "${{ steps.claim.outputs.plan }}"
        }, "signed preflight must provide the normal release plan")
        require(job.get("needs") == "preflight" and job.get("if") == APPROVED,
                "publisher must depend on successful preflight and approval")
        claim = {"env": {"NORMAL_PLAN": "${{ needs.preflight.outputs.plan }}"},
                 "run": STAGED_WORKER + "restore"}
        build = {"run": STAGED_WORKER + "build"}
        guard = {}
        publish = {"id": "deployment", "env": {"GITHUB_TOKEN": "${{ github.token }}"},
                   "run": "node scripts/release-manager/pages-publish-verified.cjs --normal"}
    else:
        require("needs" not in job and "if" not in job, "unknown legacy job condition")
        claim = {"id": "job", "run": LEGACY_WORKER + "next"}
        guard = {"if": CLAIMED}
        build = {**guard, "run": legacy_build_command()}
        inline_publishers = (
            {**guard, "id": "deployment", "uses": "actions/deploy-pages@v4"},
            {**guard, "id": "deployment", "env": {"GITHUB_TOKEN": "${{ github.token }}"},
             "run": "node scripts/release-manager/pages-publish-verified.cjs"},
        )
        matches = [step for step in steps if step in inline_publishers]
        require(len(matches) == 1, "expected one reviewed inline Pages publisher")
        publish = matches[0]

    configure = {**guard, "uses": "actions/configure-pages@v5"}
    upload = {**guard, "uses": "actions/upload-pages-artifact@v3", "with": {"path": "_release_site"}}
    require(steps.count(build) == steps.count(claim) == steps.count(upload) == steps.count(publish) == 1,
            "required release, validation or upload step is missing or ambiguous")
    uploads = [s for j in jobs.values() for s in j.get("steps", [])
               if str(s.get("uses", "")).partition("@")[0].lower() == "actions/upload-pages-artifact"]
    require(len(uploads) == 1, "expected a single Pages upload in the controller")
    i = steps.index(build)
    require(steps.index(claim) < i and steps[i + 1:i + 3] == [configure, upload]
            and steps.index(publish) > i + 2, "archive must be validated before upload and publication")
    if not staged:
        return "legacy"
    # Trust only checkout, the release claim, Node setup and repository tests
    # ahead of the builder. Do not accept steps that replace the checked-out worker.
    for step in steps[1:i]:
        if step in (claim, {"uses": "actions/setup-node@v4", "with": {"node-version": "22"}}):
            continue
        commands = step.get("run", "").splitlines()
        require(set(step) == {"run"} and commands and all(
            re.fullmatch(r"node (?:--test )?(?:tests|scripts)/[\w/-]+[.](?:cjs|mjs)", cmd)
            for cmd in commands), "unexpected step before archive validation")
    return "staged"
