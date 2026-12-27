"""Check root READMEs from the repository root against the pre-merge fork tip."""

import argparse
import re
import subprocess
import sys
from pathlib import Path

REQUIRED = {"README.md", "README.ja.md"}
DOWNLOAD = re.compile(r"""(?:\]\(\s*<?|href\s*=\s*["']|<)https://github\.com/s-matsubara/openidea/releases/?(?=[>)"'\s])""", re.I)
UPSTREAM = re.compile(r"github\.com/l0ng-ai/openidea/releases\b", re.I)
BREW = re.compile(r"\bbrew\s+install\b", re.I)


def git(*args):
    return subprocess.run(["git", *args], check=True, stdout=subprocess.PIPE).stdout


def check(base):
    commit = git("rev-parse", "--verify", "--end-of-options", base + "^{commit}").decode().strip()
    entries = git("ls-tree", "-z", "--name-only", commit).decode().split("\0")
    before = {name for name in entries if re.fullmatch(r"README(?:\..+)?\.md", name)}
    after = {p.name for p in Path.cwd().glob("README.*.md")}
    if Path("README.md").exists():
        after.add("README.md")
    for name in sorted(before | after | REQUIRED):
        path = Path(name)
        if name not in after:
            yield f"{name}: missing or deleted"
            continue
        if name not in REQUIRED:
            yield f"{name}: unexpected language file"
        if path.is_symlink() or not path.is_file():
            yield f"{name}: expected a regular file"
            continue
        data = path.read_bytes()
        if name not in before:
            yield f"{name}: added since {base}"
        elif data != git("show", f"{commit}:{name}"):
            yield f"{name}: changed since {base}"
        content = data.decode("utf-8")
        if not DOWNLOAD.search(content):
            yield f"{name}: missing fork Releases link"
        if UPSTREAM.search(content):
            yield f"{name}: upstream release link"
        if BREW.search(content):
            yield f"{name}: Homebrew installation command"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base", help="fork commit recorded before merging upstream")
    args = parser.parse_args()
    try:
        errors = list(check(args.base))
    except (OSError, UnicodeError, subprocess.CalledProcessError) as error:
        print(f"Cannot verify READMEs against {args.base}: {error}", file=sys.stderr)
        return 2
    for error in errors:
        print(error, file=sys.stderr)
    return int(bool(errors))


if __name__ == "__main__":
    sys.exit(main())
