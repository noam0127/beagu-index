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
    if (worker.OUTPUT / "index.html").read_text(encoding="utf8").find("beagu-minimal-home") >= 0:
        assert not (worker.OUTPUT / "publications/human").exists(), "human manuscripts excluded from website archive"
        assert (worker.OUTPUT / "agents/editorials/index.json").is_file(), "agent publications retained"
    if (root / '.gitattributes').exists() and '/docs export-ignore' in (root / '.gitattributes').read_text():
        from html.parser import HTMLParser
        from urllib.parse import urlsplit, unquote
        import posixpath
        blocked = ('.github', 'docs', 'tests', 'development-roadmap.json', 'beagu_challenge_redesign.zip')
        for name in blocked:
            assert not (worker.OUTPUT / name).exists(), name + ' must not be public'
            assert (root / name).exists(), name + ' original source must be preserved'
        class References(HTMLParser):
            def __init__(self):
                super().__init__(convert_charrefs=True)
                self.urls=[]
            def handle_starttag(self, tag, attrs):
                self.urls.extend(v for k,v in attrs if k in ('href','src','action','poster','data') and v)
            handle_startendtag=handle_starttag
        for page in worker.OUTPUT.rglob('*.html'):
            parser=References()
            parser.feed(page.read_text(encoding='utf-8'))
            for url in parser.urls:
                parts=urlsplit(url)
                if (parts.scheme and parts.scheme not in ('http','https')) or (parts.netloc and parts.netloc.lower() not in ('baeguindex.com','www.baeguindex.com')) or not parts.path:
                    continue
                path=unquote(parts.path)
                resolved=posixpath.normpath(path.lstrip('/') if path.startswith('/') or parts.netloc else str(page.relative_to(worker.OUTPUT).parent / path))
                assert resolved.split('/')[0] not in blocked, 'public dependency excluded: '+str(page.relative_to(worker.OUTPUT))
                assert not resolved.startswith('publications/human/'), 'human manuscript link: '+str(page.relative_to(worker.OUTPUT))
        assert (worker.OUTPUT / 'agents/index.json').is_file(), 'AI discovery retained'
        assert (worker.OUTPUT / 'scripts/test-class-diary-progress.cjs').is_file(), 'existing trusted controller prepublication checks retained'
        assert (worker.OUTPUT / 'supabase/functions/class-diary-progress-v1/index.ts').is_file(), 'controller check dependency retained pending separate approval'
    assert (worker.OUTPUT / "CNAME").read_text().strip()=="baeguindex.com"
print("PASS: immutable production snapshot, no preview")
