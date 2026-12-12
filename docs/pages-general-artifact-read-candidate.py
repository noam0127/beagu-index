"""REVIEW ONLY: read the exact run artifact using the existing GitHub read credential.
No publisher, dispatch, DB writes, new secret or production configuration.
The verified lease and exact destination host policy are supplied by trusted server code.
"""
import http.client
import importlib.util
import json
import re
import ssl
import time
from pathlib import Path
from urllib.parse import urlsplit

spec = importlib.util.spec_from_file_location("artifact_proof", Path(__file__).with_name("pages-general-artifact-proof-candidate.py"))
proof = importlib.util.module_from_spec(spec)
spec.loader.exec_module(proof)
API = "https://api.github.com/repos/noam0127/beagu-index"
MAX_LIST = 2 * 1024 * 1024
RUN = re.compile(r"[1-9][0-9]{0,15}")
HOST = re.compile(r"[a-z0-9]+(?:[.-][a-z0-9]+)+")

def require(v, code):
    if not v:
        raise ValueError(code)

def destination(url, hosts):
    require(isinstance(url, str) and 0 < len(url) <= 8192
            and not any(ord(c) <= 32 or ord(c) >= 127 or c == "\\" for c in url),
            "artifact_redirect_invalid")
    try:
        u = urlsplit(url)
        require(u.scheme == "https" and u.netloc in hosts and u.hostname == u.netloc
                and u.port is None and u.username is None and u.password is None
                and not u.fragment and u.path.startswith("/"), "artifact_redirect_untrusted")
        return u
    except (ValueError, UnicodeError):
        raise ValueError("artifact_redirect_untrusted") from None

def direct_get(url, headers, limit):
    """Direct HTTPS only, no automatic redirects, proxy, cookies or error body logging."""
    u = urlsplit(url)
    conn = None
    try:
        conn = http.client.HTTPSConnection(u.hostname, timeout=12, context=ssl.create_default_context())
        conn.request("GET", u.path + ("?" + u.query if u.query else ""), headers=headers)
        r = conn.getresponse()
        h = {}
        for key in ("Content-Length", "Location", "Link", "Content-Encoding"):
            vals = r.headers.get_all(key, [])
            require(len(vals) <= 1, "artifact_header_ambiguous")
            if vals:
                h[key.lower()] = vals[0]
        if r.status != 200:
            return r.status, h, b""
        require(h.get("content-encoding", "identity").lower() == "identity", "artifact_encoding_unsupported")
        size = h.get("content-length")
        require(size is None or (re.fullmatch(r"[0-9]{1,12}", size) and int(size) <= limit), "artifact_response_too_large")
        chunks, total, deadline = [], 0, time.monotonic() + 40
        while True:
            require(time.monotonic() < deadline, "artifact_read_timeout")
            chunk = r.read(min(65536, limit-total+1))
            if not chunk:
                break
            total += len(chunk)
            require(total <= limit, "artifact_response_too_large")
            chunks.append(chunk)
        require(size is None or total == int(size), "artifact_response_truncated")
        return r.status, h, b"".join(chunks)
    except Exception:
        # Never expose signed redirect URLs, credentials or provider bodies.
        raise ValueError("artifact_https_read_failed") from None
    finally:
        if conn is not None:
            conn.close()

def read_artifact_proof(lease, version, *, token, download_hosts, get=direct_get):
    require(isinstance(token, str) and 0 < len(token) <= 4096 and token.strip() == token
            and not any(ord(c) <= 32 or ord(c) >= 127 for c in token), "artifact_server_token_required")
    require(isinstance(download_hosts, (list, tuple)) and 0 < len(download_hosts) <= 16
            and all(isinstance(h, str) and HOST.fullmatch(h) and h != "api.github.com" for h in download_hosts),
            "artifact_download_host_policy_required")
    hosts = frozenset(download_hosts)
    require(isinstance(lease, dict) and RUN.fullmatch(str(lease.get("run_id", "")))
            and lease.get("attempt") == 1 and all(proof.sha(lease.get(k)) for k in ("controller", "candidate", "blob")),
            "artifact_lease_invalid")
    auth = {"Authorization": "Bearer " + token, "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "beagu-artifact-proof-v1",
            "Accept-Encoding": "identity", "Cache-Control": "no-cache"}
    try:
        status, headers, raw = get(API + "/actions/runs/" + str(lease["run_id"]) + "/artifacts?per_page=100", auth, MAX_LIST)
        require(status == 200 and isinstance(raw, bytes) and len(raw) <= MAX_LIST, "artifact_listing_failed")
        listing = json.loads(raw.decode("utf-8"))
        artifact = proof.select_artifact(listing, headers.get("link"), lease)
        status, headers, _ = get(API + "/actions/artifacts/" + str(artifact["id"]) + "/zip", auth, 0)
        require(status == 302, "artifact_redirect_required")
        location = headers.get("location")
        destination(location, hosts)
        # No Authorization, cookies, or GitHub credential forwarded to storage.
        status, headers, raw = get(location, {"Accept": "application/zip", "Accept-Encoding": "identity",
                                             "Cache-Control": "no-cache"}, artifact["size_in_bytes"])
        require(status == 200 and isinstance(raw, bytes) and len(raw) == artifact["size_in_bytes"], "artifact_download_failed")
        return proof.artifact_proof(listing, None, raw, lease, version)
    except Exception:
        # Network and parsing errors fail closed; never include URLs or response data.
        raise ValueError("artifact_evidence_unverified") from None
