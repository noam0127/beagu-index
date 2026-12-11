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
                assert not resolved.startswith('scripts/596-'), 'offline #596 dependency: '+str(page.relative_to(worker.OUTPUT))
        # DEV-0596: the historical/offline audits must remain in Git for CI,
        # but must not be published by the same immutable archive as the UI.
        audit_sources = sorted((root / 'scripts').glob('596-*'))
        if audit_sources:
            for source in audit_sources:
                rel = source.relative_to(root)
                assert not (worker.OUTPUT / rel).exists(), 'offline #596 audit leaked: ' + str(rel)
            assert not list((worker.OUTPUT / 'scripts').glob('596-*')), 'offline #596 audit in Pages'
            for name in (
                'data/public-office-jurisdiction-pilot-v1.json',
                'data/public-school-address-groups-v1.json',
                'js/public-metric-compare-v1.js',
                'js/public-metric-drilldown-v1.js',
                'js/public-office-jurisdiction-v1.js',
                'styles/public-metric-compare-v1.css',
                'school-report.html', 'search.html', 'search-lv1.html',
            ):
                assert (worker.OUTPUT / name).is_file(), 'missing #596 public dependency: ' + name
        assert (worker.OUTPUT / 'agents/index.json').is_file(), 'AI discovery retained'
        version=json.loads((worker.OUTPUT/'release-info.json').read_text())['version']
        retired=tuple(map(int,version.lstrip('v').split('.')[:3])) >= (1,21,0)
        if retired:
            for p in ('postit.html','teacher-class-diary.html','teacher-class-diary-entry.html','teacher-class-diary-play.html'):
                text=(worker.OUTPUT/p).read_text(encoding='utf-8')
                assert '종료된 서비스입니다' in text and '<script' not in text.lower() and '<form' not in text.lower()
            for pattern in ('assets/class-diary','js/postit*','js/class-diary*','styles/postit*','styles/class-diary*','js/challenge-level3-v1.js','js/challenge-member-auth-v1.js','js/beagu-admin-members-v1.js','supabase/functions/beagu-postit-api-v1','supabase/functions/class-diary-*','supabase/functions/beagu-admin-members-v1'):
                assert not list(worker.OUTPUT.glob(pattern)), 'retired executable leaked '+pattern
            if tuple(map(int,version.lstrip('v').split('.')[:3])) >= (1,22,0):
                # Retired tests are immutable in the deployed v1.21.00 Git commit, not in the new tree.
                retired_tests=json.loads((root/'tests/helpers/retired-test-paths-v122.json').read_text(encoding='utf-8'))
                historical='e6596cdb84911ca03583b3a3ff2f455415051cf3'
                assert len(retired_tests)==len(set(retired_tests))==50
                for p in retired_tests:
                    assert not (root/p).exists(), 'retired test remains in candidate: '+p
                    assert not (worker.OUTPUT/p).exists(), 'retired test in public archive: '+p
                    subprocess.check_call(['git','cat-file','-e',historical+':'+p],cwd=root)
            else:
                assert (root/'scripts/test-class-diary-progress.cjs').is_file(), 'historical source retained'
        else:
            assert (worker.OUTPUT / 'scripts/test-class-diary-progress.cjs').is_file(), 'legacy controller checks retained'
            assert (worker.OUTPUT / 'supabase/functions/class-diary-progress-v1/index.ts').is_file(), 'legacy controller dependency retained'
    if (root / "go/survey/index.html").exists():
        for route in ("", "survey", "game", "game-end", "archive", "legacy"):
            assert (worker.OUTPUT / "go" / route / "index.html").is_file(), "missing permanent route: " + route
        for name in ("data/link-inflow-source-years-v1.json", "data/link-routing-v1.json", "js/beagu-link-router-v1.js", "js/beagu-link-inflow-admin-v1.js", "js/beagu-link-routing-admin-v1.js"):
            assert (worker.OUTPUT / name).is_file(), "missing public dependency: " + name
        for name in ("v116-link-routing-backend-draft.sql", "v116-link-routing-edge-draft.ts", "v116-link-inflow-backend-draft.sql", "v116-link-inflow-edge-draft.ts"):
            assert not list(worker.OUTPUT.rglob(name)), "private draft leaked: " + name
            assert (root / "docs" / name).is_file(), "proposal must remain preserved"
    assert (worker.OUTPUT / "CNAME").read_text().strip()=="baeguindex.com"
print("PASS: immutable production snapshot, no preview")
