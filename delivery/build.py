#!/usr/bin/env python3
"""Build the local-only Windows stage using an audited static manifest.

Run from the project tree after building dist/. The temporary Go build context
contains no user lists, config, source-control metadata or office documents.
Uses Python 3.9+ and the Go standard library. No network access is required.
"""
from pathlib import Path
import argparse
import hashlib
import os
import shutil
import struct
import subprocess
import tempfile
import sys
import re


HERE = Path(__file__).resolve().parent
DIST = HERE.parent / "dist"
# Only release files. Add a new static path explicitly when the web build changes.
RELEASE = {
    "index.html",
    "font-license.txt",
    "gsap.js",
    "rapier.mjs",
    "third-party-licenses.txt",
}
IGNORED = {".openai/hosting.json"}
SUPPORT = ("go.mod", "main.go", "browser_windows.go", "browser_other.go", "main_test.go")
EXE = "MeowLotto.exe"


def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def run():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--go", default="go", help="path to the Go compiler")
    ap.add_argument("--out", type=Path, required=True,
                    help="a new, empty folder outside the app build")
    args = ap.parse_args()
    out = args.out.resolve()
    if out == DIST or DIST in out.parents or out == HERE or HERE in out.parents:
        sys.exit("Choose a release folder outside dist/ and delivery/.")
    if out.exists() and (not out.is_dir() or any(out.iterdir())):
        sys.exit("Refusing to overwrite an existing output; select a new directory.")
    compiler = shutil.which(args.go)
    if not compiler:
        sys.exit("Go 1.22+ is required on the build host, not on the event computer.")
    compiler = str(Path(compiler).resolve())
    if not DIST.is_dir() or DIST.is_symlink():
        sys.exit("Build dist/ first; not following symlinks.")
    found = set()
    for f in DIST.rglob("*"):
        if f.is_symlink():
            sys.exit(f"Refusing link in dist: {f.name}")
        if f.is_file():
            found.add(f.relative_to(DIST).as_posix())
    if (found - IGNORED) != RELEASE:
        sys.exit("Unexpected dist manifest. Review release files before rebuilding. "
                 + repr(sorted((found - IGNORED) ^ RELEASE)))
    env = {**os.environ, "GOTOOLCHAIN": "local", "GOENV": "off", "GOPROXY": "off",
           "GOSUMDB": "off", "GOWORK": "off", "GOFLAGS": "", "CGO_ENABLED": "0"}
    for k in ("GOOS", "GOARCH", "GOAMD64"):
        env.pop(k, None)
    with tempfile.TemporaryDirectory(prefix="meow-build-") as d:
        t = Path(d)
        env.setdefault("GOCACHE", str(t / "cache"))
        env.setdefault("GOPATH", str(t / "workspace"))

        def go(*argv, target=None, capture=False):
            return subprocess.run([compiler, *argv], cwd=t, env={**env, **(target or {})},
                                  check=True, text=True, stdout=subprocess.PIPE if capture else None).stdout

        version = go("version", capture=True).strip()
        if not version.startswith("go version go"):
            sys.exit("Provide the real Go compiler with --go")
        print(version, flush=True)
        goroot = Path(go("env", "GOROOT", capture=True).strip())
        for rel in SUPPORT:
            shutil.copyfile(HERE / rel, t / rel)
        web = t / "public"
        for rel in sorted(RELEASE):
            target = web / rel
            target.parent.mkdir(exist_ok=True, parents=True)
            shutil.copyfile(DIST / rel, target)
        if not re.search(r"<html\b", (web / "index.html").read_text("utf8")):
            sys.exit("Unexpected HTML artifact.")
        go("test", "-count=1", "-v", ".")
        go("build", "-trimpath", "-buildvcs=false", "-o", EXE, ".",
           target={"GOOS": "windows", "GOARCH": "amd64", "GOAMD64": "v1"})
        binary = (t / EXE).read_bytes()
        if binary[:2] != b"MZ":
            sys.exit("Missing Windows PE header")
        offset = struct.unpack_from("<I", binary, 60)[0]
        if binary[offset:offset+6] != b"PE\x00\x00\x64\x86":
            sys.exit("Build is not Windows x64.")
        for rel in RELEASE:
            content = (web / rel).read_bytes()
            if not content or content not in binary or (DIST / rel).read_bytes() != content:
                sys.exit("Release changed during build or was not embedded: " + rel)
        out.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(t / EXE, out / EXE)
        shutil.copyfile(goroot / "LICENSE", out / "GO-LICENSE.txt")
        for rel in sorted(RELEASE):
            if rel.endswith(".txt"):
                shutil.copyfile(web / rel, out / Path(rel).name)
        for name in ("01-使用说明.txt", "02-现场检查单.txt"):
            guide = HERE / name
            if guide.is_file():
                text = guide.read_text(encoding="utf-8-sig")
                (out / name).write_bytes(("\ufeff"+text.replace("\n","\r\n")).encode("utf-8"))
        checks = [f"{sha(f)}  {f.name}" for f in sorted(out.iterdir())]
        (out / "SHA256SUMS.txt").write_text("\n".join(checks)+"\n", encoding="utf-8")
        print("Embedded page SHA256:", sha(web / "index.html"))
        print("Windows x64 SHA256:  ", sha(out / EXE))
        print("Built", out, flush=True)


if __name__ == "__main__":
    run()
