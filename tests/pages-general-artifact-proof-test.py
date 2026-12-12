import copy
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import tarfile
import unittest
import zipfile

spec = importlib.util.spec_from_file_location("artifact_proof", Path(__file__).resolve().parents[1] / "docs/pages-general-artifact-proof-candidate.py")
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
V = "v2.00.15"
DIR = b'{"schools":[]}'
BLOB = hashlib.sha1(b"blob " + str(len(DIR)).encode() + b"\0" + DIR).hexdigest()
LEASE = dict(job_id="11111111-1111-4111-8111-111111111111", controller="a"*40,
             candidate="b"*40, blob=BLOB, run_id="60000000001", attempt=1)

def files():
    return [(mod.FILES[0], json.dumps(dict(schema=1, environment="production",commit=LEASE["candidate"],version=V)).encode()),
            (mod.FILES[1], b"<html>index</html>"),(mod.FILES[2], b"<html>levels</html>"),(mod.FILES[3], DIR)]

def fixture(entries=None, extra=None, zip_name="artifact.tar"):
    b = io.BytesIO()
    with tarfile.open(fileobj=b,mode="w") as t:
        for name, data in files() if entries is None else entries:
            item=tarfile.TarInfo("./"+name);item.size=len(data);t.addfile(item,io.BytesIO(data))
        if extra is not None:
            t.addfile(extra)
    out=io.BytesIO()
    with zipfile.ZipFile(out,"w",compression=zipfile.ZIP_DEFLATED) as z:
        z.writestr(zip_name,b.getvalue())
    archive=out.getvalue()
    a=dict(id=42,name="github-pages",expired=False,size_in_bytes=len(archive),
           digest="sha256:"+hashlib.sha256(archive).hexdigest(),
           workflow_run=dict(id=int(LEASE["run_id"]),head_branch="main",head_sha=LEASE["controller"],
                             repository_id=mod.REPO_ID,head_repository_id=mod.REPO_ID))
    return dict(total_count=1,artifacts=[a]),archive

class Proof(unittest.TestCase):
    def check(self, listing, raw, lease=LEASE, link=None):
        return mod.artifact_proof(listing,link,raw,lease,V)
    def test_exact_four_bytes(self):
        l,b=fixture();p=self.check(l,b)
        self.assertEqual(p["artifact_id"],42)
        self.assertEqual(p["blob"],BLOB)
        self.assertEqual(p["hashes"],{n:hashlib.sha256(v).hexdigest() for n,v in files()})
    def test_listing_fail_closed(self):
        for edit in (lambda l:l.update(total_count=2),lambda l:l["artifacts"][0].update(expired=True),
                     lambda l:l["artifacts"][0].update(digest=None),lambda l:l["artifacts"][0]["workflow_run"].update(id=1),
                     lambda l:l["artifacts"][0]["workflow_run"].update(head_repository_id=1),
                     lambda l:l["artifacts"][0]["workflow_run"].update(head_sha="f"*40),
                     lambda l:l["artifacts"][0]["workflow_run"].update(head_branch="other")):
            l,b=fixture();edit(l)
            with self.subTest(edit=edit),self.assertRaises(ValueError):self.check(l,b)
        l,b=fixture();l["artifacts"].append(dict(l["artifacts"][0],id=43));l["total_count"]=2
        with self.assertRaises(ValueError):self.check(l,b)
        l,b=fixture()
        with self.assertRaises(ValueError):self.check(l,b,link="next")
    def test_changed_zip_digest(self):
        l,b=fixture()
        with self.assertRaises(ValueError):self.check(l,b+b"tamper")
    def test_missing_and_duplicate_path(self):
        for entries in (files()[:-1],files()+[files()[0]],files()+[("../outside",b"x")]):
            l,b=fixture(entries)
            with self.subTest(entries=entries),self.assertRaises(ValueError):self.check(l,b)
    def test_symlink_rejected(self):
        s=tarfile.TarInfo("link");s.type=tarfile.SYMTYPE;s.linkname="/etc/passwd"
        l,b=fixture(extra=s)
        with self.assertRaises(ValueError):self.check(l,b)
    def test_wrong_metadata_and_blob(self):
        for entries in ([("release-info.json",b'{"schema":1,"environment":"production","version":"v2.00.14"}')]+files()[1:],
                        files()[:-1]+[(mod.FILES[-1],b"wrong")]):
            l,b=fixture(entries)
            with self.assertRaises(ValueError):self.check(l,b)
    def test_wrong_layout(self):
        l,b=fixture(zip_name="other.tar")
        with self.assertRaises(ValueError):self.check(l,b)
    def test_member_limit_and_file_size(self):
        l,b=fixture(files()+[("extra",b"x")])
        old=mod.MAX_MEMBERS
        try:
            mod.MAX_MEMBERS=4
            with self.assertRaises(ValueError):self.check(l,b)
        finally:mod.MAX_MEMBERS=old
        l,b=fixture([(mod.FILES[0],b"x"*(mod.MAX_RELEASE_INFO+1))]+files()[1:])
        with self.assertRaises(ValueError):self.check(l,b)
    def test_actual_release_metadata_size_and_digest(self):
        # Same byte length as the downloaded v2.00.14 metadata; no actual history copied.
        entries=files()
        meta=json.loads(entries[0][1])
        meta["changes"]=["x"*(48113-len(json.dumps(dict(meta,changes=[""])).encode()))]
        large=json.dumps(meta).encode()
        self.assertEqual(len(large),48113)
        l,b=fixture([(entries[0][0],large)]+entries[1:])
        self.assertEqual(self.check(l,b)["hashes"][mod.FILES[0]],hashlib.sha256(large).hexdigest())
        l["artifacts"][0]["size_in_bytes"]+=1
        with self.assertRaises(ValueError):self.check(l,b)
    def test_wrong_attempt(self):
        l,b=fixture()
        with self.assertRaises(ValueError):self.check(l,b,dict(LEASE,attempt=2))

if __name__ == "__main__":
    unittest.main()
