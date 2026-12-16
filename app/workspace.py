"""A local repository checkout with a safe root.

Every file access goes through `Workspace.resolve`, which refuses absolute paths,
`..`, null bytes and symlinks that point outside the repo. Reads are size-bounded.
"""

import base64
import os
import re
import subprocess
from dataclasses import dataclass
from pathlib import Path, PurePosixPath

DEFAULT_MAX_FILE_BYTES = 50_000
CLONE_TIMEOUT_S = 120
BINARY_SNIFF_BYTES = 8192
_GITHUB_URL = re.compile(r"^https://github\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")


class WorkspaceError(Exception):
    """Base class for workspace errors. Messages are safe to show to the model."""


class PathSafetyError(WorkspaceError):
    """The requested path is not allowed (traversal, absolute, symlink escape)."""


class FileReadError(WorkspaceError):
    """The file cannot be read (missing, a directory, or binary)."""


@dataclass(frozen=True)
class ReadResult:
    """Bounded file content. `size_bytes` is the real size on disk."""

    path: str
    content: str
    truncated: bool
    size_bytes: int


class Workspace:
    """A repository checkout. All file access stays inside `root`."""

    def __init__(self, root: str | Path, max_file_bytes: int = DEFAULT_MAX_FILE_BYTES) -> None:
        path = Path(root)
        if not path.is_dir():
            raise WorkspaceError("Workspace root does not exist or is not a directory")
        self.root = path.resolve()
        self.max_file_bytes = max_file_bytes

    @classmethod
    def clone(cls, url: str, dest: str | Path, *,
              token: str | None = None, **kwargs) -> "Workspace":
        """Shallow-clone a GitHub repo into `dest` and return a Workspace.

        Only `https://github.com/<owner>/<repo>[.git]` is accepted. The git command
        is a fixed argument list (no shell), and `--` stops URL-as-flag tricks.
        """
        clean = url[:-4] if url.endswith(".git") else url
        if not _GITHUB_URL.match(clean):
            raise WorkspaceError("Only https://github.com/<owner>/<repo> URLs can be cloned")
        dest = Path(dest)
        if dest.exists():
            raise WorkspaceError("Clone destination already exists")
        cmd = ["git", "clone", "--depth", "1", "--", url, str(dest)]
        env = {**os.environ, "GIT_TERMINAL_PROMPT": "0"}
        if token:
            # Process-local config keeps authentication out of argv and the stored remote.
            auth = base64.b64encode(f"x-access-token:{token}".encode()).decode()
            env = {
                "PATH": os.environ["PATH"], "GIT_TERMINAL_PROMPT": "0",
                "GIT_CONFIG_GLOBAL": os.devnull, "GIT_CONFIG_NOSYSTEM": "1",
                "GIT_CONFIG_COUNT": "2", "GIT_CONFIG_KEY_0": "http.https://github.com/.extraHeader",
                "GIT_CONFIG_VALUE_0": f"Authorization: Basic {auth}",
                "GIT_CONFIG_KEY_1": "http.followRedirects", "GIT_CONFIG_VALUE_1": "false",
            }
        try:
            proc = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=CLONE_TIMEOUT_S,
                env=env,
            )
        except subprocess.TimeoutExpired:
            raise WorkspaceError("git clone timed out") from None
        if proc.returncode != 0:
            if token:
                raise WorkspaceError("Clone failed. Check repository Contents read access.")
            raise WorkspaceError(f"git clone failed: {proc.stderr.strip()[:200]}")
        return cls(dest, **kwargs)

    def resolve(self, rel_path: str) -> Path:
        """Return the real absolute path for a repo-relative path, or raise PathSafetyError."""
        if not isinstance(rel_path, str) or not rel_path.strip():
            raise PathSafetyError("Path must be a non-empty string")
        if "\x00" in rel_path:
            raise PathSafetyError("Path contains a null byte")
        if os.path.isabs(rel_path):
            raise PathSafetyError("Absolute paths are not allowed")
        if ".." in PurePosixPath(rel_path).parts:
            raise PathSafetyError("Path must not contain '..'")
        real = (self.root / rel_path).resolve()
        if not real.is_relative_to(self.root):
            raise PathSafetyError("Path resolves outside the repository")
        return real

    def read_file(
        self, rel_path: str, start_line: int = 1, end_line: int | None = None
    ) -> ReadResult:
        """Read a text file, returning at most `max_file_bytes` bytes of content."""
        real = self.resolve(rel_path)
        if not real.exists():
            raise FileReadError(f"File not found: {rel_path}")
        if real.is_dir():
            raise FileReadError(f"Path is a directory, not a file: {rel_path}")
        if start_line < 1 or (end_line is not None and end_line < start_line):
            raise FileReadError("Expected 1 <= start_line <= end_line")
        with real.open("rb") as handle:
            if start_line > 1:
                # Bound the scan even for a huge single line or an impossible line number.
                prefix = handle.read(1_000_000)
                if b"\x00" in prefix[:BINARY_SNIFF_BYTES]:
                    raise FileReadError(f"File looks binary and was not read: {rel_path}")
                offset = 0
                for _ in range(start_line - 1):
                    offset = prefix.find(b"\n", offset) + 1
                    if not offset:
                        raise FileReadError("start_line beyond EOF or 1 MB scan limit")
                handle.seek(offset)
            data = handle.read(self.max_file_bytes + 1)
            if not data and start_line > 1:
                raise FileReadError("start_line beyond EOF")
        if b"\x00" in data[:BINARY_SNIFF_BYTES]:
            raise FileReadError(f"File looks binary and was not read: {rel_path}")
        if end_line is not None:
            count = end_line - start_line + 1
            lines = data.split(b"\n")
            if len(lines) > count:
                data = b"\n".join(lines[:count]) + b"\n"
        truncated = len(data) > self.max_file_bytes
        text = data[: self.max_file_bytes].decode("utf-8", errors="replace")
        return ReadResult(
            path=rel_path,
            content=text,
            truncated=truncated,
            size_bytes=real.stat().st_size,
        )
