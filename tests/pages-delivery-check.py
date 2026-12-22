"""Offline unit tests for the independent, read-only Pages check."""
import hashlib
import importlib
import io
from pathlib import Path
import sys
import tarfile
import tempfile
import unittest
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts/release-manager"))
check = importlib.import_module("pages-delivery-check")


class Delivery(unittest.TestCase):
    def test_empty_truncated_wrong_or_invalid_response(self):
        for status, mime, body in [
            (200, "application/json", b""), (200, "application/json", b"  "),
            (200, "application/json", b"{"), (200, "application/json", b"[]"),
            (200, "text/html", b"{}"), (500, "application/json", b"{}")
        ]:
            with self.subTest(body=body, status=status, mime=mime), self.assertRaises(ValueError):
                check.check_body("data.json", b"{}", status, mime, body)
        with self.assertRaises(ValueError):
            check.check_body("data.json", b"{", 200, "application/json", b"{")
        with self.assertRaises(ValueError):
            check.check_body("index.html", b"", 200, "text/html", b"")

    def test_exact_body(self):
        for path, mime, data in [("index.html", "text/html", b"<html>"),
                                 ("a.css", "text/css", b"a{}"),
                                 ("a.js", "text/javascript", b"true"),
                                 ("a.json", "application/json", b"{}")]:
            check.check_body(path, data, 200, mime, data)

    def test_archive_rejection(self):
        for name, kind in [("../outside", tarfile.REGTYPE), ("link", tarfile.SYMTYPE),
                           ("/outside", tarfile.REGTYPE), ("link", tarfile.LNKTYPE)]:
            with self.subTest(name=name, kind=kind), tempfile.TemporaryDirectory() as tmp:
                site, archive = Path(tmp) / "site", Path(tmp) / "site.zip"
                raw = io.BytesIO()
                with tarfile.open(fileobj=raw, mode="w") as t:
                    m = tarfile.TarInfo(name)
                    m.type = kind
                    t.addfile(m)
                with zipfile.ZipFile(archive, "w") as z:
                    z.writestr("artifact.tar", raw.getvalue())
                with self.assertRaisesRegex(ValueError, "digest"):
                    check.unpack(site, archive, "sha256:" + "0" * 64)
                with self.assertRaisesRegex(ValueError, "path or type"):
                    check.unpack(site, archive, "sha256:" + hashlib.sha256(archive.read_bytes()).hexdigest())
                self.assertFalse((Path(tmp) / "outside").exists())


if __name__ == "__main__":
    unittest.main()
