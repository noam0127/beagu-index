"""Review-only independent Pages artifact proof; no extraction, network, or writes.

The listing, archive bytes and verified lease must come from trusted server reads.
Never accept these as browser-supplied evidence. No production integration here.
"""
import hashlib
import io
import json
import re
import tarfile
import zipfile

FILES = ("release-info.json", "index.html", "levels.html",
         "data/public-compare-school-directory-v1.json")
REPO_ID = 1354330944
MAX_ZIP = 64 * 1024 * 1024
MAX_TAR = 256 * 1024 * 1024
MAX_MEMBERS = 20000
# Real v2.00.14 release-info.json is 48,113 bytes (cumulative public changelog).
# Bounded headroom; never truncate the bytes used for the independent proof.
MAX_RELEASE_INFO = 256 * 1024
LIMITS = dict(zip(FILES, (MAX_RELEASE_INFO, 4000000, 4000000, 16000000)))

def require(value, code):
    if not value:
        raise ValueError(code)

def sha(value):
    return isinstance(value, str) and re.fullmatch(r"[a-f0-9]{40}", value)

def positive(value):
    return type(value) is int and 0 < value <= 9007199254740991

def canonical(name):
    if name == "." or name == "./":
        return ""
    if name.startswith("./"):
        name = name[2:]
    name = name.rstrip("/")
    require(name and not name.startswith("/") and "\\" not in name
            and all(part not in ("", ".", "..") for part in name.split("/"))
            and not any(ord(c) < 32 for c in name), "unsafe_archive_path")
    return name

def select_artifact(listing, link, lease):
    require(not link and isinstance(listing, dict), "artifact_listing_incomplete")
    rows = listing.get("artifacts")
    require(isinstance(rows, list) and listing.get("total_count") == len(rows)
            and len(rows) <= 100 and all(isinstance(r, dict) and positive(r.get("id")) for r in rows)
            and len({r["id"] for r in rows}) == len(rows), "artifact_listing_incomplete")
    pages = [r for r in rows if r.get("name") == "github-pages"]
    require(len(pages) == 1, "pages_artifact_not_unique")
    a = pages[0]
    w = a.get("workflow_run") or {}
    require(a.get("expired") is False and positive(a.get("size_in_bytes"))
            and a["size_in_bytes"] <= MAX_ZIP
            and isinstance(a.get("digest"), str)
            and re.fullmatch(r"sha256:[a-f0-9]{64}", a["digest"])
            and positive(w.get("id")) and str(w["id"]) == str(lease.get("run_id"))
            and w.get("head_sha") == lease.get("controller") and w.get("head_branch") == "main"
            and w.get("repository_id") == REPO_ID and w.get("head_repository_id") == REPO_ID,
            "artifact_run_not_verified")
    return a

def artifact_proof(listing, link, archive_bytes, lease, version):
    require(isinstance(lease, dict) and all(sha(lease.get(k)) for k in ("controller", "candidate", "blob"))
            and isinstance(lease.get("job_id"), str)
            and re.fullmatch(r"[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}", lease["job_id"])
            and lease.get("attempt") == 1
            and re.fullmatch(r"v\d+\.\d+\.\d+(?:\.\d+)?", version), "lease_invalid")
    a = select_artifact(listing, link, lease)
    require(isinstance(archive_bytes, bytes) and 0 < len(archive_bytes) == a["size_in_bytes"] <= MAX_ZIP
            and "sha256:" + hashlib.sha256(archive_bytes).hexdigest() == a["digest"],
            "artifact_digest_mismatch")
    found, seen, total = {}, set(), 0
    with zipfile.ZipFile(io.BytesIO(archive_bytes)) as z:
        entries = z.infolist()
        require(len(entries) == 1 and entries[0].filename == "artifact.tar"
                and not entries[0].is_dir() and 0 < entries[0].file_size <= MAX_TAR
                and not (entries[0].flag_bits & 1)
                and entries[0].compress_type in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED),
                "unexpected_pages_zip_layout")
        with z.open(entries[0]) as stream, tarfile.open(fileobj=stream, mode="r|") as tar:
            for i, member in enumerate(tar):
                require(i < MAX_MEMBERS, "archive_member_limit")
                name = canonical(member.name)
                require(name not in seen, "duplicate_archive_path")
                seen.add(name)
                require(member.isdir() or member.isreg(), "unsupported_archive_member")
                require(name or member.isdir(), "invalid_root_member")
                if member.isdir():
                    require(member.size == 0, "invalid_directory")
                    continue
                require(0 <= member.size <= MAX_TAR, "invalid_member_size")
                total += member.size
                require(total <= MAX_TAR, "archive_size_limit")
                if name in FILES:
                    require(0 < member.size <= LIMITS[name], "proof_file_size_invalid")
                    f = tar.extractfile(member)
                    require(f is not None, "missing_archive_file")
                    data = f.read(LIMITS[name]+1)
                    require(len(data) == member.size, "truncated_archive_file")
                    found[name] = data
            # Consume to EOF to check the outer ZIP CRC, not merely the first tar block.
            while stream.read(65536):
                pass
    require(set(found) == set(FILES), "missing_four_proof_files")
    meta = json.loads(found[FILES[0]].decode("utf-8"))
    require(meta.get("schema") == 1 and meta.get("environment") == "production"
            and meta.get("commit") == lease["candidate"] and meta.get("version") == version,
            "archive_metadata_mismatch")
    directory = found[FILES[-1]]
    blob = hashlib.sha1(("blob " + str(len(directory)) + "\0").encode() + directory).hexdigest()
    require(blob == lease["blob"], "archive_public_blob_mismatch")
    return dict(job_id=lease["job_id"], controller=lease["controller"],
                run_id=str(lease["run_id"]), candidate=lease["candidate"],
                blob=lease["blob"], artifact_id=a["id"], artifact_digest=a["digest"],
                hashes={name: hashlib.sha256(found[name]).hexdigest() for name in FILES})
