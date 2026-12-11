import importlib.util
import io
from pathlib import Path
import tarfile
import tempfile
import unittest

script = Path(__file__).resolve().parents[1] / "scripts" / "backup-local.py"
spec = importlib.util.spec_from_file_location("backup_local", script)
backup = importlib.util.module_from_spec(spec)
spec.loader.exec_module(backup)


class ExtractionTest(unittest.TestCase):
    def archive(self, *entries):
        data = io.BytesIO()
        with tarfile.open(fileobj=data, mode="w") as archive:
            for name, kind, body in entries:
                entry = tarfile.TarInfo(name)
                entry.type = kind
                if kind == tarfile.REGTYPE:
                    entry.size = len(body)
                    archive.addfile(entry, io.BytesIO(body))
                else:
                    entry.linkname = body
                    archive.addfile(entry)
        data.seek(0)
        return data

    def test_extracts_regular_files_and_preserves_hidden_directories(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            backup.extract(self.archive(
                ("volume", tarfile.DIRTYPE, ""),
                ("volume/.a1", tarfile.DIRTYPE, ""),
                ("volume/.a1/test.a1", tarfile.REGTYPE, b"opaque"),
            ), root)
            files, directories = backup.inventory(root)
            self.assertEqual(files["volume/.a1/test.a1"]["size"], 6)
            self.assertEqual(directories, ["volume", "volume/.a1"])

    def test_rejects_unsafe_entries(self):
        for entry in (
            ("volume/../../escape", tarfile.REGTYPE, b"x"),
            ("/absolute", tarfile.REGTYPE, b"x"),
            ("volume/link", tarfile.SYMTYPE, "../escape"),
            ("volume/link", tarfile.LNKTYPE, "../escape"),
            ("unexpected", tarfile.REGTYPE, b"x"),
        ):
            with self.subTest(entry=entry), tempfile.TemporaryDirectory() as temp:
                with self.assertRaises(backup.BackupError):
                    backup.extract(self.archive(entry), Path(temp))

    def test_rejects_duplicate_entries(self):
        entry = ("volume/test", tarfile.REGTYPE, b"x")
        with tempfile.TemporaryDirectory() as temp:
            with self.assertRaises(backup.BackupError):
                backup.extract(self.archive(entry, entry), Path(temp))


if __name__ == "__main__":
    unittest.main()
