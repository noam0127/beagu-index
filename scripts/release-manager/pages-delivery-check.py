"""Read-only diagnostics. No dispatch, claim, permission or release queue access."""
import argparse
import concurrent.futures
import gzip
import hashlib
import io
import json
from pathlib import Path
import re
import subprocess
import tarfile
import urllib.request
import zipfile

import worker

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / "scripts/release-manager/normal-release-manifest.json"
DIRECTORY = "data/public-compare-school-directory-v1.json"
ORIGIN = "https://baeguindex.com/"
PAGES = ("index.html", "search.html", "school-report.html", "admin.html", "admin-updates.html")
REQUIRED = (*PAGES, "release-info.json", DIRECTORY, "js/supabase-config.js",
            "js/beagu-admin-access-v1.js", "js/beagu-admin-updates-v1.js",
            "js/beagu-home-school-search-v1.js", "js/beagu-region-explore-v11510.js",
            "js/mbti-edited-adapter.js", "js/unified-discovery-v1.js", "styles/unified-discovery-v1.css")
MIME = {".html": {"text/html"}, ".json": {"application/json"}, ".css": {"text/css"},
        ".js": {"text/javascript", "application/javascript"}}


def check(value, message):
    if not value:
        raise ValueError(message)


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def verify_site(site, sha=None, version=None):
    meta = json.loads((site / "release-info.json").read_bytes())
    check(meta["environment"] == "production" and meta["schema"] == 1 and
          re.fullmatch("[0-9a-f]{40}", meta["commit"]), "invalid release identity")
    check(not sha or sha == meta["commit"], "commit mismatch")
    check(not version or version == meta["version"], "version mismatch")
    check((site / "CNAME").read_text().strip() == "baeguindex.com", "unexpected CNAME")
    for file in REQUIRED:
        check((site / file).read_bytes().strip(), "empty " + file)
    data = json.loads((site / DIRECTORY).read_bytes())
    check(data["schema_version"] == 2 and data["source"] == "public.schools" and
          len(data["rows"]) == data["count"] > 0, "invalid school directory")
    print("Checked", meta["version"], meta["commit"])


def prepare(site):
    # Use the real publisher's archive, directory overlay and metadata functions.
    # Never write or synthesize a job, and never run a candidate's build scripts.
    m = json.loads(MANIFEST.read_bytes())
    check(m["schema"] == 1 and m["action"] in ("prod_apply", "prod_rollback"), "bad manifest")
    blob = subprocess.check_output(["git", "rev-parse", "HEAD:" + DIRECTORY], cwd=ROOT, text=True).strip()
    check(blob == m["blob"], "public directory mismatch")
    site.mkdir()
    worker.archive(m["candidate"], site)
    worker.overlay_approved_directory(site)
    worker.stamp_release_metadata(site, m["candidate"], "production")
    (site / "development-roadmap.json").unlink(missing_ok=True)
    (site / ".nojekyll").touch()
    verify_site(site, m["candidate"], m["version"])


def unpack(site, archive, digest):
    check(0 < archive.stat().st_size <= 16 * 1024**2, "ZIP size")
    check("sha256:" + sha256(archive.read_bytes()) == digest, "GitHub ZIP digest mismatch")
    with zipfile.ZipFile(archive) as z:
        check(z.namelist() == ["artifact.tar"] and z.getinfo("artifact.tar").file_size <= 80 * 1024**2,
              "unexpected ZIP members")
        raw = z.read("artifact.tar")
    site.mkdir()
    with tarfile.open(fileobj=io.BytesIO(raw), mode="r:") as t:
        for m in t:
            path = Path(m.name)
            check(not path.is_absolute() and ".." not in path.parts and not m.issparse() and
                  (m.isdir() or m.isfile()), "unexpected archive path or type")
            if m.isdir():
                continue
            dest = site / path
            dest.parent.mkdir(parents=True, exist_ok=True)
            with dest.open("xb") as out:
                out.write(t.extractfile(m).read())
    verify_site(site)


def check_body(path, expected, status, mime, body):
    check(status == 200, "HTTP " + str(status))
    check(mime in MIME[Path(path).suffix], "unexpected MIME")
    check(body.strip(), "empty HTTP 200")
    check(sha256(body) == sha256(expected), "SHA-256 mismatch")
    if path.endswith(".json"):
        json.loads(body)


class Direct(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def live(site):
    # Probe exact public URLs, the root alias and in-page query variants.
    paths = {"", *REQUIRED, DIRECTORY + "?v=20261120-static1"}
    for page in PAGES:
        paths.update(re.findall(r'(?:src|href)="((?:js|styles)/[a-zA-Z0-9_.-]+\.(?:js|css)(?:\?v=[a-zA-Z0-9_.-]+)?)"',
                                (site / page).read_text(encoding="utf8")))
    def probe(pair):
        url, encoding = pair
        key = url.split("?")[0] or "index.html"
        try:
            expected = (site / key).read_bytes()
            req = urllib.request.Request(ORIGIN + url, headers={"Accept-Encoding": encoding})
            with urllib.request.build_opener(Direct).open(req, timeout=15) as r:
                size = len(expected) + 1
                if r.headers.get("Content-Encoding") == "gzip":
                    with gzip.GzipFile(fileobj=r) as stream:
                        data = stream.read(size)
                else:
                    data = r.read(size)
                try:
                    check_body(key, expected, r.status, r.headers.get_content_type(), data)
                except ValueError as exc:
                    print("FAIL", url or "/", encoding, len(data), "/", len(expected), str(exc),
                          r.headers.get("X-GitHub-Request-Id", "-"))
                    return False
            return True
        except Exception as exc:
            print("FAIL", url or "/", encoding, type(exc).__name__)
            return False
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        results = list(pool.map(probe, [(path, enc) for path in sorted(paths) for enc in ("identity", "gzip")]))
    print("Public response matches", sum(results), "/", len(results))
    check(all(results), "Public responses differ from the uploaded artifact")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("op", choices=["prepare", "unpack", "live"])
    p.add_argument("directory", type=Path)
    p.add_argument("--zip", type=Path)
    p.add_argument("--digest")
    args = p.parse_args()
    dest = args.directory.resolve()
    if args.op == "prepare":
        prepare(dest)
    elif args.op == "unpack":
        unpack(dest, args.zip, args.digest)
    else:
        verify_site(dest)
        live(dest)
