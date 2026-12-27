"""Regression checks for the fork's root documentation and import policy."""

import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CHECK = ROOT / "scripts/verify-fork-readme.py"
DOWNLOAD = "https://github.com/s-matsubara/openidea/releases"
UPSTREAM = "https://github.com/l0ng-ai/openidea"
NAMES = ("README.md", "README.ja.md")


class Documentation(unittest.TestCase):
    def setUp(self):
        self.docs = [(ROOT / name).read_text(encoding="utf-8") for name in NAMES]

    def test_fork(self):
        for doc in self.docs:
            self.assertIn("Jujutsu", doc)
            self.assertIn(DOWNLOAD, doc)
            self.assertNotIn("brew install", doc)
        en, ja = self.docs
        self.assertIn("my own development environment", en)
        self.assertIn("I may release a fix", en)
        self.assertIn("without waiting for upstream", en)
        self.assertIn("個人の開発環境に合わせて", ja)
        self.assertIn("緊急度の高い脆弱性", ja)
        self.assertIn("本家の対応を待たずに修正版をリリースすることがあります", ja)

    def test_demo(self):
        for doc in self.docs:
            self.assertIn("https://github.com/user-attachments/assets/234dd54c-1255-4b3a-b35c-533d78d737c0", doc)

    def test_plugins(self):
        for doc in self.docs:
            self.assertIn("Settings › Plugins", doc)
            self.assertIn("openidea-plugin new", doc)
            self.assertIn("https://openidea.sh/en/plugins", doc)

    def test_upstream_section(self):
        for doc, title in zip(self.docs, ("Upstream", "本家について")):
            section = doc.partition(f"## {title}\n")[2].partition("\n## ")[0].strip()
            self.assertEqual(section, f"[l0ng-ai/openidea]({UPSTREAM})")

    def test_languages(self):
        self.assertEqual(set(ROOT.glob("README.*.md")), {ROOT / NAMES[1]})
        for doc, other in zip(self.docs, reversed(NAMES)):
            self.assertIn(f'href="{other}"', doc)
            self.assertNotIn(f"{UPSTREAM}/blob/main/README.", doc)
            self.assertNotIn("Upstream README", doc)
            self.assertNotIn("本家の README", doc)

    def test_import_instructions(self):
        skill = (ROOT / ".agents/skills/openidea-upstream-merge/SKILL.md").read_text(encoding="utf-8")
        self.assertIn("README.*.md", skill)
        self.assertIn("python3 scripts/verify-fork-readme.py", skill)


class ImportCheck(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(dir=ROOT)
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.git("init", "-q")
        for name in NAMES:
            (self.root / name).write_text(f"[Download]({DOWNLOAD})\n[Source]({UPSTREAM})\n")
        self.save()

    def git(self, *args):
        subprocess.run(["git", *args], cwd=self.root, check=True, capture_output=True)

    def save(self):
        self.git("add", ".")
        self.git("-c", "user.name=Test", "-c", "user.email=test@example.org",
                 "-c", "commit.gpgsign=false", "commit", "-qm", "fixture")

    def run_check(self, base="HEAD"):
        return subprocess.run([sys.executable, str(CHECK), base], cwd=self.root,
                              text=True, capture_output=True)

    def test_unchanged_and_nested(self):
        self.git("worktree", "add", "--detach", "linked", "HEAD")
        self.root = self.root / "linked"
        (self.root / "docs").mkdir()
        (self.root / "docs/README.md").write_text("brew install ignored")
        for _ in range(2):
            result = self.run_check()
            self.assertEqual(result.returncode, 0, result.stderr)

    def test_modified(self):
        doc = self.root / NAMES[0]
        data = doc.read_bytes() + b"\nnew text"
        doc.write_bytes(data)
        result = self.run_check()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("README.md", result.stderr)
        self.assertEqual(doc.read_bytes(), data)

    def test_deleted_and_added(self):
        (self.root / NAMES[1]).unlink()
        (self.root / "README.it.md").write_text(DOWNLOAD)
        result = self.run_check()
        self.assertNotEqual(result.returncode, 0)
        for name in ("README.ja.md", "README.it.md"):
            self.assertIn(name, result.stderr)

    def test_bad_links_even_without_diff(self):
        (self.root / NAMES[0]).write_text(f"[Download]({UPSTREAM}/releases/latest)")
        self.save()
        result = self.run_check()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("missing", result.stderr)
        self.assertIn("upstream", result.stderr)

    def test_brew_even_without_diff(self):
        (self.root / NAMES[1]).write_text(f"[Download]({DOWNLOAD})\nbrew install --cask l0ng-ai/tap/openidea")
        self.save()
        result = self.run_check()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("Homebrew", result.stderr)

    def test_invalid_base(self):
        result = self.run_check("unknown-revision")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("unknown-revision", result.stderr)


if __name__ == "__main__":
    unittest.main()
