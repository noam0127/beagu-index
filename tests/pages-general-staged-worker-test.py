import importlib.util
import pathlib
import unittest
from copy import deepcopy
ROOT=pathlib.Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location("stage",ROOT/"docs/pages-general-staged-worker-candidate.py")
s=importlib.util.module_from_spec(spec);spec.loader.exec_module(s)
env={"GITHUB_ACTIONS":"true","GITHUB_REPOSITORY":s.REPO,"GITHUB_REF":"refs/heads/main","GITHUB_WORKFLOW_REF":s.REPO+"/.github/workflows/beagu-release-controller.yml@refs/heads/main","GITHUB_EVENT_NAME":"workflow_dispatch","GITHUB_RUN_ATTEMPT":"1","GITHUB_SHA":"c"*40,"GITHUB_RUN_ID":"60000000000"}
lease={"job_id":"11111111-1111-4111-8111-111111111111","base":"a"*40,"candidate":"b"*40,"blob":"d"*40,"controller":"c"*40,"run_id":"60000000000","attempt":1}
plan={"has_job":True,"action":"prod_apply","target":"production","staging_sha":None,"job_id":lease["job_id"],"production_sha":lease["candidate"],"version":"v2.00.15","normal_lease":lease}
class Stage(unittest.TestCase):
    def test_wait_only_same_action(self):
        seq=iter([{"has_job":False,"await_dispatch_record":True},plan])
        calls=[]
        def call(a):
            calls.append(a);return next(seq)
        self.assertEqual(s.preflight(call,env,lambda _:None),plan)
        self.assertEqual(calls,["worker_normal_preflight"]*2)
    def test_idle_and_bounded_wait(self):
        self.assertIsNone(s.preflight(lambda _:{"has_job":False},env))
        calls=[]
        def call(a):
            calls.append(a);return {"has_job":False,"await_dispatch_record":True}
        with self.assertRaises(ValueError):s.preflight(call,env,lambda _:None)
        self.assertEqual(len(calls),12)
    def test_identity_and_plan(self):
        for k,v in [("GITHUB_RUN_ATTEMPT","2"),("GITHUB_EVENT_NAME","schedule"),("GITHUB_REF","refs/heads/dev")]:
            with self.subTest(k=k),self.assertRaises(ValueError):s.plan_of(plan,dict(env,**{k:v}))
        for k,v in [("action","prod_rollback"),("staging_sha","a"*40),("production_sha","e"*40),("version","v2.00.15\nother")]:
            with self.subTest(k=k),self.assertRaises(ValueError):s.plan_of(dict(plan,**{k:v}),env)
        for k,v in [("run_id","2"),("controller","e"*40),("attempt",2),("blob","bad")]:
            p=deepcopy(plan);p["normal_lease"][k]=v
            with self.subTest(k=k),self.assertRaises(ValueError):s.plan_of(p,env)
    def test_permit_exact(self):
        r={"kind":"publish_once_no_ack","lease":lease,"version":plan["version"],"artifact_id":42,"artifact_digest":"sha256:"+"e"*64}
        self.assertEqual(s.permit_of(r,plan,env),r)
        for k,v in [("artifact_id",True),("artifact_digest","bad"),("version","v2.00.16"),("lease",dict(lease,run_id="2"))]:
            with self.subTest(k=k),self.assertRaises(ValueError):s.permit_of(dict(r,**{k:v}),plan,env)
    def test_permit_uses_only_signed_action(self):
        calls=[]
        r={"kind":"publish_once_no_ack","lease":lease,"version":plan["version"],"artifact_id":42,"artifact_digest":"sha256:"+"e"*64}
        def call(*a,**kw):
            calls.append((a,kw));return r
        self.assertEqual(s.permit(call,plan,env),r)
        self.assertEqual(calls,[(("worker_normal_publish",),{})])
        with self.assertRaises(ValueError):s.permit(lambda _:dict(r,artifact_id=True),plan,env)
    def test_postflight_no_publisher_evidence(self):
        calls=[]
        ack={"ok":True,"controller_sha":env["GITHUB_SHA"],"run_id":env["GITHUB_RUN_ID"],"attempt":1,"id":lease["job_id"],"production_sha":lease["candidate"],"version":plan["version"]}
        def call(*a,**kw):
            calls.append((a,kw));return ack
        self.assertEqual(s.postflight(call,env),ack)
        self.assertEqual(calls,[(("worker_normal_postflight",),{})])
        for k,v in [("ok",False),("run_id","2"),("attempt",2),("production_sha","bad")]:
            with self.subTest(k=k),self.assertRaises(ValueError):s.postflight(lambda _:dict(ack,**{k:v}),env)
    def test_failure_reconciliation_is_signed_and_exact(self):
        calls=[]
        result={"ok":True,"id":lease["job_id"],"controller_sha":env["GITHUB_SHA"],"run_id":env["GITHUB_RUN_ID"],"attempt":1,"status":"failed","error_code":"prepublish_proven_failure"}
        def call(*a,**kw):
            calls.append((a,kw));return result
        self.assertEqual(s.reconcile_failure(call,env),result)
        self.assertEqual(calls,[(("worker_normal_reconcile_failure",),{})])
        for k,v in [("ok",False),("run_id","2"),("attempt",2),("status","deployed"),("error_code","worker_timeout")]:
            with self.subTest(k=k),self.assertRaises(ValueError):s.reconcile_failure(lambda _:dict(result,**{k:v}),env)
    def test_review_workflow_stage_boundaries(self):
        t=(ROOT/"docs/pages-general-controller-staged-candidate.yml").read_text()
        pre=t.split("  preflight:\n")[1].split("  approved-release:\n")[0]
        pub=t.split("  approved-release:\n")[1].split("  postflight:\n")[0]
        post=t.split("  postflight:\n")[1].split("  failure-review:\n")[0]
        failure=t.split("  failure-review:\n")[1]
        self.assertIn("always() && !cancelled()",failure)
        self.assertIn("needs.approved-release.result == 'failure'",failure)
        self.assertIn("reconcile-failure",failure)
        for bad in ("environment:","pages: write","actions: write","github.token","outputs.plan","pages-publish-verified"):
            self.assertNotIn(bad,failure)
        self.assertIn("permissions: {}",t)
        self.assertIn("needs: preflight",pub)
        self.assertIn("name: github-pages",pub)
        self.assertEqual(t.count("pages: write"),1)
        self.assertNotIn("environment:",pre)
        self.assertNotIn("environment:",post)
        self.assertNotIn("pages: write",post)
        self.assertNotIn("actions: write",post)
        self.assertNotIn("github.token",post)
        self.assertIn("needs: [preflight, approved-release]",post)
        self.assertIn("needs.approved-release.result == 'success'",post)
        self.assertNotIn("outputs.plan",post)
        self.assertIn("postflight",post)
        self.assertEqual(pub.count("node scripts/release-manager/pages-publish-verified.cjs --normal"),1)
        self.assertNotIn("worker_normal_publish",pub)
        self.assertNotIn("pages-publish-verified",post)
        self.assertNotIn("worker.py complete",t)
        self.assertNotIn("worker.py fail",t)
        self.assertFalse((ROOT/".github/workflows/pages-general-controller-staged-candidate.yml").exists())
if __name__=="__main__":unittest.main()
