"""Local file storage. Keys are `<user>/<project>/<asset>/<filename>`, so every object is scoped.

An S3-compatible backend (R2/B2) implements the same methods; see ADR-004.
"""

import hashlib
import re
import shutil
import tempfile
from pathlib import Path
from typing import BinaryIO
from urllib.parse import quote

CHUNK = 1024 * 1024
_UNSAFE = re.compile(r"[^A-Za-z0-9._ -]")


class StorageError(Exception):
    pass


class TooLargeError(StorageError):
    pass


def safe_filename(name: str, fallback: str = "file") -> str:
    base = _UNSAFE.sub("_", Path(name.replace("\\", "/")).name).strip(" .")
    return base[:120] or fallback


def storage_key(user_id: str, project_id: str, asset_id: str, filename: str) -> str:
    return f"{quote(user_id, safe='')}/{project_id}/{asset_id}/{safe_filename(filename)}"


def project_prefix(user_id: str, project_id: str) -> str:
    return f"{quote(user_id, safe='')}/{project_id}"


class FileStorage:
    def __init__(self, root: Path) -> None:
        self.root = root.resolve()
        self.root.mkdir(parents=True, exist_ok=True)

    def path(self, key: str) -> Path:
        target = (self.root / key).resolve()
        if not target.is_relative_to(self.root) or target == self.root:
            raise StorageError("Invalid storage key")
        return target

    def save_stream(self, key: str, source: BinaryIO, max_bytes: int) -> tuple[int, str]:
        """Writes the stream, returning (size, sha256). Fails with TooLargeError past max_bytes."""
        target = self.path(key)
        target.parent.mkdir(parents=True, exist_ok=True)
        digest = hashlib.sha256()
        size = 0
        with tempfile.NamedTemporaryFile(dir=target.parent, delete=False, suffix=".part") as out:
            temp = Path(out.name)
            try:
                while chunk := source.read(CHUNK):
                    size += len(chunk)
                    if size > max_bytes:
                        raise TooLargeError("Upload is too large")
                    digest.update(chunk)
                    out.write(chunk)
            except BaseException:
                out.close()
                temp.unlink(missing_ok=True)
                raise
        temp.replace(target)
        return size, digest.hexdigest()

    def put_file(self, key: str, source: Path) -> tuple[int, str]:
        with source.open("rb") as handle:
            return self.save_stream(key, handle, max_bytes=2**40)

    def delete_prefix(self, prefix: str) -> None:
        shutil.rmtree(self.path(prefix), ignore_errors=True)
