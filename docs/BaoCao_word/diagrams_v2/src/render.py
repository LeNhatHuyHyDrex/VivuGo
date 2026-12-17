# -*- coding: utf-8 -*-
"""Render sơ đồ Mermaid + HTML/SVG ra PNG độ phân giải cao bằng Edge (Playwright).

Chạy: python render.py [tên1 tên2 ...]
Yêu cầu: node_modules/mermaid (đường dẫn MERMAID_JS) và Microsoft Edge.
"""
import json
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "png"
OUT.mkdir(exist_ok=True)
MERMAID_JS = os.environ.get("MERMAID_JS", str(HERE / "mermaid.min.js"))
sys.path.insert(0, str(HERE))
from mermaid_sources import SOURCES  # noqa: E402

CONFIG = {
    "startOnLoad": False,
    "theme": "base",
    "securityLevel": "loose",
    "themeVariables": {
        "fontFamily": "Arial, Helvetica, sans-serif",
        "fontSize": "22px",
        "primaryColor": "#E8F0FE",
        "primaryBorderColor": "#1F4E79",
        "primaryTextColor": "#111111",
        "lineColor": "#333333",
        "secondaryColor": "#FFF4E0",
        "tertiaryColor": "#F5F5F5",
        "noteBkgColor": "#FFF9C4",
        "noteBorderColor": "#B59F00",
        "actorBkg": "#E8F0FE",
        "actorBorder": "#1F4E79",
        "signalColor": "#222222",
        "signalTextColor": "#111111",
        "labelBoxBkgColor": "#E8F0FE",
        "edgeLabelBackground": "#FFFFFF",
        "attributeBackgroundColorOdd": "#FFFFFF",
        "attributeBackgroundColorEven": "#F3F7FC",
    },
    "flowchart": {"htmlLabels": True, "nodeSpacing": 36, "rankSpacing": 46, "padding": 14,
                  "wrappingWidth": 420, "curve": "basis"},
    "sequence": {"actorFontSize": 21, "messageFontSize": 21, "noteFontSize": 19, "actorMargin": 30,
                 "width": 150, "height": 60, "boxMargin": 8, "messageMargin": 34, "mirrorActors": False,
                 "wrap": False, "actorFontFamily": "Arial", "messageFontFamily": "Arial"},
    "er": {"fontSize": 20, "entityPadding": 12, "minEntityWidth": 120, "useMaxWidth": False},
    "class": {"useMaxWidth": False},
    "state": {"useMaxWidth": False},
}

PAGE = """<!doctype html><html><head><meta charset="utf-8">
<style>body{margin:0;background:#fff;font-family:Arial}#c{display:inline-block;padding:16px;background:#fff}</style>
</head><body><div id="c"></div></body></html>"""


def render_mermaid(page, name, code):
    page.set_content(PAGE)
    page.add_script_tag(path=MERMAID_JS)
    page.wait_for_function("window.mermaid !== undefined")
    w = page.evaluate(
        """async ([code, cfg]) => {
            mermaid.initialize(cfg);
            const {svg} = await mermaid.render('g', code);
            const c = document.getElementById('c'); c.innerHTML = svg;
            const s = c.querySelector('svg');
            const vb = s.viewBox.baseVal;
            s.removeAttribute('style'); s.setAttribute('width', vb.width); s.setAttribute('height', vb.height);
            return [vb.width, vb.height];
        }""",
        [code, CONFIG],
    )
    page.locator("#c").screenshot(path=str(OUT / f"{name}.png"))
    return w


def render_html(page, path):
    page.goto(path.as_uri())
    page.wait_for_timeout(200)
    box = page.locator("#c").bounding_box()
    page.locator("#c").screenshot(path=str(OUT / f"{path.stem}.png"))
    return [box["width"], box["height"]]


def main(names):
    sizes = {}
    with sync_playwright() as p:
        b = p.chromium.launch(channel="msedge")
        page = b.new_page(device_scale_factor=3, viewport={"width": 1400, "height": 1000})
        for name, code in SOURCES.items():
            if names and name not in names:
                continue
            sizes[name] = render_mermaid(page, name, code)
        for html in sorted(HERE.glob("*.html")):
            if names and html.stem not in names:
                continue
            sizes[html.stem] = render_html(page, html)
        b.close()
    for k, v in sizes.items():
        print(f"{k}: {v[0]:.0f} x {v[1]:.0f}")
    sizes_file = OUT / "sizes.json"
    old = json.loads(sizes_file.read_text()) if sizes_file.exists() else {}
    old.update(sizes)
    sizes_file.write_text(json.dumps(old, indent=1))


if __name__ == "__main__":
    main(sys.argv[1:])
