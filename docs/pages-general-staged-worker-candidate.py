"""Review-only stage glue. No Pages POST, failure/reset, or generic completion.
Existing signed Edge API is the authority. Outputs are transport only.
"""
import importlib.util
import json
import os
from pathlib import Path
import re
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("existing_worker", ROOT / "scripts/release-manager/worker.py")
old = importlib.util.module_from_spec(spec)
spec.loader.exec_module(old)
SHA = re.compile(r"[a-f0-9]{40}")
UUID = re.compile(r"[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}")
VERSION = re.compile(r"v\d+\.\d+\.\d+(?:\.\d+)?")
DIGEST = re.compile(r"sha256:[a-f0-9]{64}")
REPO = "noam0127/beagu-index"

def need(ok, msg):
    if not ok:
        raise ValueError(msg)

def identity(env):
    need(env.get("GITHUB_ACTIONS") == "true" and env.get("GITHUB_REPOSITORY") == REPO
         and env.get("GITHUB_REF") == "refs/heads/main"
         and env.get("GITHUB_WORKFLOW_REF") == REPO + "/.github/workflows/beagu-release-controller.yml@refs/heads/main"
         and env.get("GITHUB_EVENT_NAME") in ("workflow_dispatch","schedule","push") and env.get("GITHUB_RUN_ATTEMPT") == "1"
         and SHA.fullmatch(env.get("GITHUB_SHA", ""))
         and re.fullmatch(r"[1-9][0-9]{0,15}", env.get("GITHUB_RUN_ID", "")), "normal_workflow_identity")
    return env["GITHUB_SHA"], env["GITHUB_RUN_ID"]

def plan_of(p, env):
    head, run = identity(env)
    need(isinstance(p, dict) and p.get("has_job") is True and p.get("action") in ("prod_apply","prod_rollback","data_refresh")
         and p.get("target") == "production" and "staging_sha" in p and p["staging_sha"] is None
         and UUID.fullmatch(p.get("job_id", "")) and SHA.fullmatch(p.get("production_sha", ""))
         and VERSION.fullmatch(p.get("version", "")), "normal_plan_shape")
    l = p.get("normal_lease")
    refresh = p["action"] == "data_refresh"
    keys = {"job_id","base","candidate","blob","controller","run_id","attempt"}
    if p["action"] != "prod_apply":
        keys.add("action")
    need(env["GITHUB_EVENT_NAME"] == ("schedule" if refresh else "workflow_dispatch"), "route_event_mismatch")
    need(isinstance(l, dict) and set(l) == keys and l.get("action","prod_apply") == p["action"]
         and l["job_id"] == p["job_id"] and l["candidate"] == p["production_sha"]
         and SHA.fullmatch(l["base"]) and SHA.fullmatch(l["blob"]) and (l["base"] == l["candidate"]) == refresh and head not in (l["base"], l["candidate"])
         and l["controller"] == head and str(l["run_id"]) == run
         and type(l["attempt"]) is int and l["attempt"] == 1, "normal_plan_lease")
    return {k:p[k] for k in ("has_job","action","target","staging_sha","job_id","production_sha","version","normal_lease")}

def preflight(call, env, sleep=time.sleep):
    identity(env)
    for i in range(12):
        p = call("worker_normal_preflight")
        need(isinstance(p, dict), "preflight_response")
        if p.get("has_job") is True:
            return plan_of(p, env)
        need(p.get("has_job") is False, "preflight_unverified")
        if p.get("await_dispatch_record") is not True:
            return None
        if i < 11:
            sleep(3)
    raise ValueError("dispatch_record_not_ready")

def permit_of(r, p, env):
    p = plan_of(p, env)
    need(isinstance(r, dict) and r.get("kind") == "publish_once_no_ack"
         and r.get("lease") == p["normal_lease"] and r.get("version") == p["version"]
         and type(r.get("artifact_id")) is int and 0 < r["artifact_id"] <= 9007199254740991
         and DIGEST.fullmatch(r.get("artifact_digest", "")), "normal_permit_mismatch")
    return {k:r[k] for k in ("kind","lease","version","artifact_id","artifact_digest")}

def permit(call, plan, env):
    p = plan_of(plan, env)
    # No caller-provided artifact ID, digest, environment, or proof.
    return permit_of(call("worker_normal_publish"), p, env)

def postflight(call, env):
    identity(env)
    # No arguments from runner outputs, local artifact or public bytes.
    r = call("worker_normal_postflight")
    need(isinstance(r,dict) and r.get("ok") is True
         and r.get("controller_sha") == env["GITHUB_SHA"]
         and str(r.get("run_id")) == env["GITHUB_RUN_ID"]
         and type(r.get("attempt")) is int and r["attempt"] == 1
         and UUID.fullmatch(r.get("id","")) and SHA.fullmatch(r.get("production_sha",""))
         and VERSION.fullmatch(r.get("version","")), "normal_ack_unverified")
    return r

def reconcile_failure(call, env):
    identity(env)
    r = call("worker_normal_reconcile_failure")
    need(isinstance(r,dict) and r.get("ok") is True
         and r.get("controller_sha") == env["GITHUB_SHA"]
         and str(r.get("run_id")) == env["GITHUB_RUN_ID"]
         and type(r.get("attempt")) is int and r["attempt"] == 1
         and UUID.fullmatch(r.get("id",""))
         and r.get("status") == "failed" and r.get("error_code") == "prepublish_proven_failure", "normal_failure_unverified")
    return r

def write_once(path, data):
    with path.open("x", encoding="utf8") as f:
        json.dump(data, f, separators=(",",":"))

def main():
    op = sys.argv[1]
    env = os.environ
    identity(env)
    if op == "preflight":
        p = preflight(old.api,env)
        old.output("has_job","true" if p else "false")
        if p:
            old.output("plan",json.dumps(p,separators=(",",":")))
    elif op == "restore":
        write_once(old.PLAN,plan_of(json.loads(env["NORMAL_PLAN"]),env))
    elif op == "build":
        p = plan_of(old.read_plan(),env)
        import subprocess
        blob = subprocess.check_output(["git","rev-parse","HEAD:data/public-compare-school-directory-v1.json"],cwd=ROOT,text=True).strip()
        need(blob == p["normal_lease"]["blob"], "normal_build_blob_mismatch")
        need(subprocess.check_output(["git","rev-parse","HEAD"],cwd=ROOT,text=True).strip() == env["GITHUB_SHA"], "checkout_mismatch")
        if p["action"] != "data_refresh":
            manifest = json.loads((ROOT / "scripts/release-manager/normal-release-manifest.json").read_text(encoding="utf8"))
            need(manifest == {"schema":1, "base":p["normal_lease"]["base"], "candidate":p["production_sha"],
                             "blob":blob, "version":p["version"], "action":p["action"]}, "local_manifest_mismatch")
        old.build()
        site = old.OUTPUT
        meta = json.loads((site/"release-info.json").read_text(encoding="utf8"))
        need(meta.get("schema")==1 and meta.get("environment")=="production" and meta.get("commit")==p["production_sha"] and meta.get("version")==p["version"],"normal_build_metadata")
        need(tuple(map(int,p["version"].lstrip("v").split(".")[:3])) >= (1,21,0), "normal_build_legacy_unsupported")
        for name in ("postit.html","teacher-class-diary.html","teacher-class-diary-entry.html","teacher-class-diary-play.html"):
            page=(site/name).read_text(encoding="utf8")
            need("종료된 서비스입니다" in page and "<script" not in page.lower() and "<form" not in page.lower(),"retired_page")
        for pattern in ("assets/class-diary","js/postit*","js/class-diary*","styles/postit*","styles/class-diary*","js/challenge-level3-v1.js","js/challenge-member-auth-v1.js","js/beagu-admin-members-v1.js","supabase/functions/beagu-postit-api-v1","supabase/functions/class-diary-*","supabase/functions/beagu-admin-members-v1"):
            need(not list(site.glob(pattern)), "retired_public_path")
    elif op == "permit":
        print(json.dumps(permit(old.api,old.read_plan(),env),separators=(",",":")))
    elif op == "postflight":
        ack = postflight(old.api,env)
        print("Independent signed ACK verified")
        if env["GITHUB_EVENT_NAME"] == "workflow_dispatch" and ack["production_sha"] == "7f16abf45bbfed06275f229aa79e28bc486fdc62":
            # The existing ACK is terminal. Never replay a publication if the next review fails.
            try:
                review = old.api("worker_review_successor")
                need(review.get("number")==801 and review.get("status") in {
                    "predecessor_unconfirmed","new_head_requires_review","candidate_gate_hold",
                    "new_version_required","new_manifest_and_mfa_required"}, "invalid_followup")
                print("Central queue #801", review["status"])
            except Exception:
                print("Central queue #801 review unavailable. Keep on hold.")
    elif op == "reconcile-failure":
        reconcile_failure(old.api,env)
        print("Prepublication failure verified; no deployment or retry")
    else:
        raise ValueError("unsupported_normal_stage")

if __name__=="__main__":
    try:
        main()
    except Exception:
        print("Normal release stage stopped; reconcile existing lease",file=sys.stderr)
        sys.exit(1)
