#!/usr/bin/env python3
"""Apply only the verified AI-traffic crash fix to a COPY of the server executable.

Edits come from scripts/server_patch.py (zino1337/acevo-server, MIT licence). Only the
four traffic edits are used (not the vehicle-log rewrite, which would change the log
format the dashboard parses). The Steam executable is never modified.
Prints the path to start on stdout; exits 1 (nothing printed) for an unknown build.
"""
import os
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import server_patch as sp  # noqa: E402


def main():
    exe = Path(sys.argv[1])
    data = exe.read_bytes()
    build = sp.BUILDS.get(sp.sha256(data))
    if build is None:
        print(f"unsupported server build, SHA-256 {sp.sha256(data)}", file=sys.stderr)
        return 1
    patched = sp.apply_edits(data, build.edits[:4])
    target = exe.with_name(sp.PATCHED_NAME)
    if not (target.is_file() and target.read_bytes() == patched):
        fd, tmp = tempfile.mkstemp(prefix=".issue15.", dir=exe.parent)
        try:
            with os.fdopen(fd, "wb") as f:
                f.write(patched)
            os.chmod(tmp, 0o755)
            os.replace(tmp, target)
        except BaseException:
            Path(tmp).unlink(missing_ok=True)
            raise
    print(f"traffic crash fix active for {build.name} ({sp.sha256(patched)[:12]})", file=sys.stderr)
    print(target)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
