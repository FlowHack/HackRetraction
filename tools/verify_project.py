"""Run the project's local CI checks and optionally build a verified wheel."""
from __future__ import annotations

import argparse
import base64
import csv
import hashlib
import io
import os
import re
import subprocess
import sys
import tempfile
import zipfile
from email.parser import BytesParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REQUIRED = {
    "hackretraction/__init__.py",
    "hackretraction/version.py",
    "hackretraction/plugin.py",
    "hackretraction/engine/__init__.py",
    "hackretraction/ui/__init__.py",
    "hackretraction/ui/index.html",
    "hackretraction/ui/style.css",
    "hackretraction/ui/app.js",
    "hackretraction/ui/brand.svg",
}
FORBIDDEN = (
    "docs/", "fork/", "assets/", "stubs/", "tests/", "RetCalMain.py",
    "RetCalui.py", "RetCalui.ui", "RetCalResource", "site/",
)


def run(label: str, *args: str, env: dict[str, str] | None = None) -> int:
    print(f"\n=== {label} ===", flush=True)
    try:
        code = subprocess.run([sys.executable, *args], cwd=ROOT, env=env, check=False).returncode
    except OSError as exc:
        print(f"[FAIL] {label}: {exc}", file=sys.stderr, flush=True)
        return 1
    print(f"[{'PASS' if code == 0 else 'FAIL'}] {label} (exit {code})", flush=True)
    return code


def check_wheel(wheel: Path, version: str) -> None:
    """Mirror release.yml and verify the patched METADATA RECORD entry."""
    import tomllib

    with zipfile.ZipFile(wheel) as archive:
        names = archive.namelist()
        if len(set(names)) != len(names):
            raise ValueError("Duplicate wheel archive entries")
        if archive.testzip() is not None:
            raise ValueError("Wheel archive CRC check failed")
        bad = [name for name in names if any(part in name for part in FORBIDDEN)]
        if bad:
            raise ValueError(f"Forbidden wheel entries: {bad}")
        missing = REQUIRED.difference(names)
        if missing:
            raise ValueError(f"Missing wheel entries: {sorted(missing)}")
        # A fresh wheel can still contain stale copies from setuptools' build/lib.
        with (ROOT / "pyproject.toml").open("rb") as config:
            setuptools = tomllib.load(config)["tool"]["setuptools"]
        sources = set()
        for package in setuptools["packages"]:
            directory = ROOT.joinpath(*package.split("."))
            for pattern in ["*.py", *setuptools["package-data"].get(package, [])]:
                sources.update(path.relative_to(ROOT).as_posix() for path in directory.glob(pattern))
        packed = {name for name in names if name.startswith("hackretraction/") and not name.endswith("/")}
        if packed != sources:
            raise ValueError(
                f"Package files differ: missing={sorted(sources - packed)}, extra={sorted(packed - sources)}"
            )
        for name in sorted(packed):
            if archive.read(name) != (ROOT / name).read_bytes():
                raise ValueError(f"Wheel differs from current source: {name} (check build/lib)")
        roots = {name.split(".dist-info/", 1)[0] for name in names if ".dist-info/" in name}
        if len(roots) != 1:
            raise ValueError("Expected exactly one .dist-info directory")
        prefix = roots.pop() + ".dist-info/"
        metadata_path = prefix + "METADATA"
        metadata = archive.read(metadata_path)
        headers = BytesParser().parsebytes(metadata)
        for key, expected in (("Name", "HackRetraction"), ("Import-Name", "hackretraction"), ("Version", version)):
            if headers.get_all(key) != [expected]:
                raise ValueError(f"Unexpected METADATA {key}; expected {expected}")
        rows = list(csv.reader(io.StringIO(archive.read(prefix + "RECORD").decode("utf-8"))))
        digest = base64.urlsafe_b64encode(hashlib.sha256(metadata).digest()).decode("ascii").rstrip("=")
        expected_row = [metadata_path, "sha256=" + digest, str(len(metadata))]
        if [row for row in rows if row and row[0] == metadata_path] != [expected_row]:
            raise ValueError("METADATA hash/size in RECORD does not match")
        modules = sum(name.startswith("hackretraction/") and name.endswith(".py") for name in names)
        print(f"[PASS] Wheel archive: {len(names)} entries, {modules} Python modules, version {version}", flush=True)


def build_wheel() -> Path:
    version = subprocess.check_output(
        [sys.executable, "-c", "from hackretraction.version import __version__; print(__version__)"],
        cwd=ROOT, text=True,
    ).strip()
    if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version):
        raise ValueError(f"Expected X.Y.Z release version, got {version!r}")
    dist = ROOT / "dist"
    dist.mkdir(exist_ok=True)
    name = f"hackretraction-{version}-py3-none-any.whl"
    # Use a new directory on the same filesystem: never patch a stale wheel.
    with tempfile.TemporaryDirectory(prefix=".verify-wheel-", dir=dist) as temp:
        # Use installed tools. build still enforces the backend requirements.
        if run("Build wheel", "-m", "build", "--wheel", "--no-isolation", "--outdir", temp):
            raise RuntimeError("Wheel build failed")
        wheel = Path(temp) / name
        if not wheel.is_file():
            raise FileNotFoundError(f"Build did not create expected wheel: {name}")
        if run("Patch wheel", "tools/patch_wheel.py", str(wheel)):
            raise RuntimeError("Wheel patch failed")
        check_wheel(wheel, version)
        destination = dist / name
        # Replace an existing artifact only after successful validation.
        os.replace(wheel, destination)
    return destination.resolve()


def default_python() -> Path:
    if os.name != "nt":
        local_python = ROOT / ".venv-qa/bin/python"
        return local_python if local_python.is_file() else Path(sys.executable)
    local_appdata = os.environ.get("LOCALAPPDATA")
    if not local_appdata:
        raise ValueError("LOCALAPPDATA is not set. Run with the QA interpreter and --current-python.")
    python = Path(local_appdata) / "CodexEnvironments/HackRetraction/qa/Scripts/python.exe"
    if not python.is_file():
        raise FileNotFoundError(f"QA interpreter missing: {python}. Recreate the environment with Python 3.12.7 "
                                "and requirements-qa.txt, or run with the QA interpreter and --current-python.")
    return python


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--current-python", action="store_true", help="Use the invoking interpreter for QA")
    parser.add_argument("--build-wheel", action="store_true", help="Build, patch and validate a fresh wheel after QA passes")
    args = parser.parse_args()
    if not args.current_python:
        try:
            venv_python = default_python()
            if Path(sys.executable) != venv_python:
                return subprocess.call([str(venv_python), __file__, "--current-python", *sys.argv[1:]])
        except (OSError, ValueError) as exc:
            parser.exit(1, f"FAIL: {exc}\n")
    if sys.version_info < (3, 12):
        print("FAIL: Python 3.12 or newer is required", file=sys.stderr)
        return 1
    if not all((ROOT / path).exists() for path in ("pyproject.toml", "stubs", "tests", "tools/patch_wheel.py")):
        print(f"FAIL: missing project files under {ROOT}", file=sys.stderr)
        return 1
    print(f"Project: {ROOT}\nPython: {sys.executable} ({sys.version.split()[0]})", flush=True)
    env = os.environ.copy()
    pythonpath = env.get("PYTHONPATH")
    env["PYTHONPATH"] = os.pathsep.join(filter(None, (str(ROOT / "stubs"), pythonpath)))
    # Skip pyright-python's online update notice. Analyzer diagnostics are unchanged.
    env.setdefault("PYRIGHT_PYTHON_IGNORE_WARNINGS", "1")
    # CI runs tests without the stub override. Only lint/type checks get it.
    results = {
        "pytest": run("pytest", "-m", "pytest", "tests/", "-q"),
        "pylint": run("pylint", "-m", "pylint", "hackretraction", "--fail-under=9.0", env=env),
        "pyright": run("pyright", "-m", "pyright", "--pythonpath", sys.executable, "hackretraction", env=env),
    }
    print("\nQA summary: " + ", ".join(f"{name}={'PASS' if code == 0 else 'FAIL'} ({code})" for name, code in results.items()), flush=True)
    if any(results.values()):
        print("FAIL: QA did not pass; no new wheel produced", file=sys.stderr)
        return 1
    if not args.build_wheel:
        print("PASS: QA; wheel not requested", flush=True)
        return 0
    try:
        wheel = build_wheel()
    except (OSError, ValueError, RuntimeError, subprocess.SubprocessError, zipfile.BadZipFile, KeyError, csv.Error) as exc:
        print(f"FAIL: {exc}; no verified new wheel reported", file=sys.stderr)
        return 1
    print(f"PASS: QA and wheel\nWHEEL: {wheel}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
