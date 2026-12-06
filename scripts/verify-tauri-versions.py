"""Check installed JS/Cargo.lock pairs before preparing a release (no build/network).

Tauri CLI 2.13.0's info::plugins::check_mismatched_packages compares major/minor,
not patch versions. Rust-only plugins and the JS CLI itself are not API pairs.
https://github.com/tauri-apps/tauri/blob/tauri-cli-v2.13.0/crates/tauri-cli/src/info/plugins.rs
"""

import json
import re
import sys
import tomllib
from pathlib import Path


def major_minor(version):
    match = re.fullmatch(r"(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:[-+][0-9A-Za-z.+-]+)?", version)
    if not match:
        raise ValueError(f"Expected resolved semver, got {version!r}")
    return match[1], match[2]


def check(root):
    # pnpm records the installed resolution here. A stale node_modules tree must
    # not make the check pass while CI would install a different JS version.
    installed_lock = root / "node_modules/.pnpm/lock.yaml"
    if not installed_lock.is_file() or installed_lock.read_bytes() != (root / "pnpm-lock.yaml").read_bytes():
        raise ValueError("Installed pnpm lock is stale or missing; run pnpm install --frozen-lockfile first")
    manifest = json.loads((root / "package.json").read_text())
    crates = tomllib.loads((root / "Cargo.lock").read_text())["package"]
    dependencies = {**manifest.get("dependencies", {}), **manifest.get("devDependencies", {})}
    pairs = []
    for npm in sorted(dependencies):
        if npm == "@tauri-apps/api":
            rust = "tauri"
        elif npm.startswith("@tauri-apps/plugin-"):
            rust = npm.replace("@tauri-apps/plugin-", "tauri-plugin-", 1)
        else:
            continue
        installed = root / "node_modules" / npm / "package.json"
        if not installed.is_file():
            raise ValueError(f"{npm} is not installed; run pnpm install --frozen-lockfile first")
        js = json.loads(installed.read_text())["version"]
        versions = {p["version"] for p in crates if p["name"] == rust}
        if len(versions) != 1:
            raise ValueError(f"{rust}: expected one resolved Cargo.lock version, got {sorted(versions)}")
        native = versions.pop()
        if major_minor(native) != major_minor(js):
            raise ValueError(f"Tauri version mismatch: {rust} {native} / {npm} {js}; major/minor must match")
        pairs.append(f"{rust} {native} / {npm} {js}")
    if not pairs:
        raise ValueError("No Tauri API pairs found")
    return pairs


if __name__ == "__main__":
    try:
        print("Tauri versions compatible:\n" + "\n".join(check(Path(__file__).resolve().parent.parent)))
    except (OSError, KeyError, ValueError) as error:
        sys.exit(str(error))
