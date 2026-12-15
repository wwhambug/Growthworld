#!/usr/bin/env python3
"""몽글 아일랜드 — 미니앱용 단일 HTML 빌드.

앱의 미니앱은 페이지 폴더의 파일을 함께 올리지만, 가장 안전한 형태는
'파일 하나로 끝나는 HTML' 이다. 그래서 모듈 소스(ES module)를 그대로 두고,
빌드할 때만 하나의 <script type="module"> 로 합친다.

  - lib/three.module.min.js 의 마지막 `export{...}` 를 `const THREE = {...}` 로 바꿔
    같은 스코프의 전역처럼 쓴다.
  - 각 모듈은 IIFE 로 감싸 export 이름만 담은 객체를 돌려준다.
  - `import ... from './x.js'` 는 앞서 만든 모듈 객체에서 구조 분해한다.

사용: python3 tools/build_miniapp.py [--out dist/miniapp.html] [--copy-to DIR ...]
"""
from __future__ import annotations

import argparse
import pathlib
import posixpath
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent

MODULES = [
    "data/balance.js",
    "src/core.js",
    "src/geom.js",
    "src/world.js",
    "src/game.js",
]

THREE_PATH = "lib/three.module.min.js"

IMPORT_RE = re.compile(r"^import\s+(?:\{([^}]*)\}|\*\s+as\s+(\w+))\s+from\s+['\"]([^'\"]+)['\"];?\s*$", re.M)
EXPORT_DECL_RE = re.compile(r"^export\s+(const|let|var|function|class|async\s+function)\s+(\w+)", re.M)
EXPORT_DEFAULT_RE = re.compile(r"^export\s+default\s+\w+;?\s*$", re.M)


def strip_three_exports(src: str) -> str:
    """three.module.min.js 의 마지막 export{...}; → const THREE = {...};"""
    idx = src.rfind("export{")
    if idx < 0:
        raise SystemExit("three 빌드에서 export 구문을 찾지 못했습니다")
    end = src.find("}", idx)
    if end < 0:
        raise SystemExit("three export 구문이 닫히지 않았습니다")
    body = src[idx + len("export{"): end]
    pairs = []
    for chunk in body.split(","):
        chunk = chunk.strip()
        if not chunk:
            continue
        if " as " in chunk:
            local, exported = [p.strip() for p in chunk.split(" as ", 1)]
        else:
            local = exported = chunk
        pairs.append(f"{exported}:{local}")
    tail = src[end + 1:].lstrip()
    if tail.startswith(";"):
        tail = tail[1:]
    return src[:idx] + "const THREE={" + ",".join(pairs) + "};" + tail


def build(out_path: pathlib.Path, copies: list[pathlib.Path]) -> pathlib.Path:
    index_src = (ROOT / "index.html").read_text(encoding="utf-8")

    three_src = (ROOT / THREE_PATH).read_text(encoding="utf-8")
    three_src = strip_three_exports(three_src)

    mod_var = {}
    chunks = []
    for i, rel in enumerate(MODULES):
        var = f"__m{i}"
        mod_var[rel] = var
        src = (ROOT / rel).read_text(encoding="utf-8")

        # import 수집
        destructures = []
        for m in IMPORT_RE.finditer(src):
            names, ns, spec = m.group(1), m.group(2), m.group(3)
            if spec.endswith("three.module.min.js"):
                continue  # THREE 는 위에서 만든 전역
            target = spec
            if target.startswith("./") or target.startswith("../"):
                target = str((pathlib.PurePosixPath(rel).parent / target))
            target = posixpath.normpath(target)
            target = target[2:] if target.startswith("./") else target
            if target not in mod_var:
                raise SystemExit(f"{rel} 이 아직 빌드되지 않은 모듈을 import 합니다: {spec}")
            if ns:
                destructures.append(f"const {ns} = {mod_var[target]};")
            else:
                destructures.append(f"const {{{names}}} = {mod_var[target]};")

        body = IMPORT_RE.sub("", src)
        body = EXPORT_DEFAULT_RE.sub("", body)

        exported = []
        for m in EXPORT_DECL_RE.finditer(body):
            exported.append(m.group(2))
        body = EXPORT_DECL_RE.sub(lambda m: f"{m.group(1)} {m.group(2)}", body)

        # 남은 export 키워드(예: export { a as b })가 있으면 알려준다
        left = re.search(r"^export\b", body, re.M)
        if left:
            raise SystemExit(f"{rel}: 처리하지 못한 export 구문이 있습니다")

        chunks.append(
            f"/* ── {rel} ── */\nconst {var} = (function(){{\n"
            + "\n".join(destructures)
            + ("\n" if destructures else "")
            + body
            + f"\nreturn {{{', '.join(exported)}}};\n}})();\n"
        )

    bundle = "const THREE_UNUSED = null;\n" + three_src + "\n" + "\n".join(chunks)
    # 스크립트 안에서 </script> 가 나오면 파서가 끊는다
    bundle = bundle.replace("</script", "<\\/script")

    inline = '<script type="module">\n' + bundle + "\n</script>"
    out_html = index_src.replace(
        '<script type="module" src="./src/game.js"></script>', inline
    )
    if inline not in out_html:
        raise SystemExit("index.html 에서 모듈 스크립트 태그를 찾지 못했습니다")

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(out_html, encoding="utf-8")
    print(f"built {out_path.relative_to(ROOT)}  ({len(out_html)/1024:.0f} KB)")

    for c in copies:
        c.parent.mkdir(parents=True, exist_ok=True)
        c.write_text(out_html, encoding="utf-8")
        print(f"copied → {c}")
    return out_path


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ROOT / "dist" / "miniapp.html"))
    ap.add_argument("--copy-to", nargs="*", default=[])
    args = ap.parse_args()
    build(pathlib.Path(args.out), [pathlib.Path(p) for p in args.copy_to])
    return 0


if __name__ == "__main__":
    sys.exit(main())
