# -*- coding: utf-8 -*-
"""Sinh các file *.html (dùng diagram.js) từ spec Python, sau đó chạy render.py để xuất PNG."""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import specs_usecase  # noqa: E402
import specs_other  # noqa: E402

TEMPLATE = """<!doctype html><html><head><meta charset="utf-8"><title>{name}</title></head>
<body style="margin:0;background:#fff"><div id="c"></div>
<script src="diagram.js"></script>
<script>draw({spec});</script></body></html>"""


def fix(obj):
    if isinstance(obj, dict):
        return {("from" if k == "from_" else k): fix(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [fix(v) for v in obj]
    return obj


def main():
    for mod in (specs_usecase, specs_other):
        for name, fn in mod.SPECS.items():
            spec = fix(fn())
            (HERE / f"{name}.html").write_text(TEMPLATE.format(name=name, spec=json.dumps(spec, ensure_ascii=False)), encoding="utf-8")
            print("wrote", name)


if __name__ == "__main__":
    main()
