#!/usr/bin/env python3
"""Offline packaging smoke: only a pinned production snapshot may contain working HTML."""
import importlib.util
import json
import pathlib
import subprocess
import tempfile

root = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("release_worker", root / "scripts/release-manager/worker.py")
worker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(worker)
sha = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=root, text=True).strip()
with tempfile.TemporaryDirectory() as temp:
    worker.ROOT = root
    worker.PLAN = pathlib.Path(temp) / "job.json"
    worker.OUTPUT = pathlib.Path(temp) / "website"
    worker.PLAN.write_text(json.dumps({"has_job": True,
       "production_sha":sha,"staging_sha":None}),encoding="utf8")
    worker.build()
    assert (worker.OUTPUT / "index.html").exists()
    assert not (worker.OUTPUT / "_preview").exists()
    assert (worker.OUTPUT / "CNAME").read_text().strip()=="baeguindex.com"
    for name in worker.INTERNAL_ROOTS + worker.INTERNAL_FILES:
        assert not (worker.OUTPUT / name).exists(), name
    for name in ("school-report.html", "ai-guide.html", "research.html", "agents/research.json", "llms.txt", "data/public-compare-school-directory-v1.json", "js/supabase-config.js"):
        assert (worker.OUTPUT / name).is_file(), name
        original = subprocess.check_output(["git", "show", sha + ":" + name], cwd=root)
        assert (worker.OUTPUT / name).read_bytes() == original, name
    assert (root / "scripts/release-manager/worker.py").exists()
    assert (root / "tests/site-release-packaging.py").exists()
print("PASS: immutable production snapshot, no preview")
