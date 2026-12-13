"""Regression coverage for the controller's executable archive/upload route."""

from copy import deepcopy
from pathlib import Path
import sys
import unittest

import yaml

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts/release-manager"))
from archive_controller_workflow import LEGACY_ARCHIVE, WorkflowLoader, classify


def staged_fixture():
    worker = "python3 docs/pages-general-staged-worker-candidate.py "
    checkout = {"uses": "actions/checkout@v4", "with": {"persist-credentials": False}}
    return {
        "on": {"workflow_dispatch": None},
        "jobs": {
            "preflight": {
                "runs-on": "ubuntu-latest",
                "if": "github.repository == 'noam0127/beagu-index' && github.ref == 'refs/heads/main' && github.run_attempt == '1'",
                "outputs": {"has_job": "${{ steps.claim.outputs.has_job }}", "plan": "${{ steps.claim.outputs.plan }}"},
                "steps": [checkout, {"id": "claim", "run": worker + "preflight"}],
            },
            "approved-release": {
                "runs-on": "ubuntu-latest",
                "needs": "preflight",
                "if": "needs.preflight.result == 'success' && needs.preflight.outputs.has_job == 'true'",
                "environment": {"name": "github-pages"},
                "steps": [
                    {**checkout, "with": {"persist-credentials": False, "fetch-depth": 0}},
                    {"env": {"NORMAL_PLAN": "${{ needs.preflight.outputs.plan }}"}, "run": worker + "restore"},
                    {"run": worker + "build"},
                    {"uses": "actions/configure-pages@v5"},
                    {"uses": "actions/upload-pages-artifact@v3", "with": {"path": "_release_site"}},
                    {"id": "deployment", "env": {"GITHUB_TOKEN": "${{ github.token }}"},
                     "run": "node scripts/release-manager/pages-publish-verified.cjs --normal"},
                ],
            },
        },
    }


class ControllerWorkflowTests(unittest.TestCase):
    def test_staged_and_inline_routes(self):
        self.assertEqual(classify(yaml.safe_dump(staged_fixture())), "staged")
        self.assertEqual(classify(LEGACY_ARCHIVE.read_text()), "legacy")

    def test_verified_publisher_on_the_inline_build_path(self):
        # The pre-#794 controller retained this exact build and upload, but
        # verified the artifact with the repository publisher instead of deploy-pages.
        doc = yaml.load(LEGACY_ARCHIVE.read_text(), Loader=WorkflowLoader)
        steps = doc["jobs"]["approved-release"]["steps"]
        deploy = next(s for s in steps if s.get("id") == "deployment")
        del deploy["uses"]
        deploy.update(run="node scripts/release-manager/pages-publish-verified.cjs",
                      env={"GITHUB_TOKEN": "${{ github.token }}"})
        self.assertEqual(classify(yaml.safe_dump(doc)), "legacy")
        deploy["if"] = "always()"
        with self.assertRaises(ValueError):
            classify(yaml.safe_dump(doc))

    def test_retired_legacy_checks_must_execute(self):
        doc = yaml.load(LEGACY_ARCHIVE.read_text(), Loader=WorkflowLoader)
        steps = doc["jobs"]["approved-release"]["steps"]
        build = next(s for s in steps if "Version-aware archive contract." in s.get("run", ""))
        build["run"] = "\n".join(["python3 scripts/release-manager/worker.py build",
                                 "# Version-aware archive contract.", "# retired public path:"])
        with self.assertRaises(ValueError):
            classify(yaml.safe_dump(doc))

    def test_staged_job_mutations_are_rejected(self):
        cases = [
            ("different source", lambda j,s: s[0]["with"].update(ref="main")),
            ("ignored failed build", lambda j,s: s[2].update({"continue-on-error": True})),
            ("skipped build", lambda j,s: s[2].update({"if": "false"})),
            ("different working directory", lambda j,s: s[2].update({"working-directory": "elsewhere"})),
            ("unchecked upload directory", lambda j,s: s[4]["with"].update(path=".")),
            ("unexpected step after validation", lambda j,s: s.insert(3, {"run": "echo changed"})),
            ("upload first", lambda j,s: s.insert(2, s.pop(4))),
            ("unverified workflow dispatch", lambda j,s: j["preflight"].update({"if": "always()"})),
            ("unguarded publish job", lambda j,s: j["approved-release"].pop("if")),
            ("extra checkout before build", lambda j,s: s.insert(2, deepcopy(s[0]))),
            ("alternative upload", lambda j,s: j.update(extra={"steps": [deepcopy(s[4])]})),
        ]
        for label, mutate in cases:
            with self.subTest(label):
                doc = staged_fixture()
                jobs = doc["jobs"]
                mutate(jobs, jobs["approved-release"]["steps"])
                with self.assertRaises(ValueError):
                    classify(yaml.safe_dump(doc))

    def test_duplicate_workflow_keys(self):
        with self.assertRaisesRegex(ValueError, "duplicate"):
            classify("jobs: {}\njobs: {}\n")


if __name__ == "__main__":
    unittest.main()
