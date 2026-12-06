import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.dont_write_bytecode = True

spec = importlib.util.spec_from_file_location("tauri_versions", Path(__file__).with_name("verify-tauri-versions.py"))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class VersionsTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        (self.root / "node_modules/.pnpm").mkdir(parents=True)
        (self.root / "pnpm-lock.yaml").write_text("fixture lock\n")
        (self.root / "node_modules/.pnpm/lock.yaml").write_text("fixture lock\n")
        (self.root / "package.json").write_text(json.dumps({"dependencies": {"@tauri-apps/plugin-dialog": "2.8.4"}}))
        self.installed = self.root / "node_modules/@tauri-apps/plugin-dialog/package.json"
        self.installed.parent.mkdir(parents=True)
        self.installed.write_text('{"version":"2.8.4"}')
        (self.root / "Cargo.lock").write_text('[[package]]\nname = "tauri-plugin-dialog"\nversion = "2.8.3"\n')

    def test_patch_differences_are_compatible_like_tauri(self):
        self.assertEqual(module.check(self.root), ["tauri-plugin-dialog 2.8.3 / @tauri-apps/plugin-dialog 2.8.4"])

    def test_release_46_mismatch_uses_installed_not_requested_version(self):
        self.installed.write_text('{"version":"2.9.0"}')
        with self.assertRaisesRegex(ValueError, "major/minor must match"):
            module.check(self.root)

    def test_missing_install_fails_instead_of_skipping_the_pair(self):
        self.installed.unlink()
        with self.assertRaisesRegex(ValueError, "not installed"):
            module.check(self.root)

    def test_stale_install_cannot_hide_a_changed_release_lock(self):
        (self.root / "pnpm-lock.yaml").write_text("changed lock\n")
        with self.assertRaisesRegex(ValueError, "Installed pnpm lock is stale"):
            module.check(self.root)

    def test_ambiguous_rust_version_fails(self):
        with (self.root / "Cargo.lock").open("a") as out:
            out.write('[[package]]\nname = "tauri-plugin-dialog"\nversion = "2.9.0"\n')
        with self.assertRaisesRegex(ValueError, "expected one resolved"):
            module.check(self.root)

    def test_rust_only_plugins_do_not_need_a_js_package(self):
        with (self.root / "Cargo.lock").open("a") as out:
            out.write('[[package]]\nname = "tauri-plugin-updater"\nversion = "2.14.1"\n')
        self.assertEqual(len(module.check(self.root)), 1)


if __name__ == "__main__":
    unittest.main()
