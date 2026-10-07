#!/usr/bin/env python3
"""Read-only Figma frame inventory + PNG export.

Usage:
    FIGMA_API_KEY=figd_... python export_figma_frames.py <fileKey> <outDir> [--scale 1] [--depth 2]

The token is read from the FIGMA_API_KEY environment variable and never written to disk.
This script only issues GET requests; it never modifies the Figma canvas.

Outputs:
    - A printed inventory table of top-level frames (name, node id, size).
    - One PNG per frame in <outDir>, named <NN>-<slug>.png in canvas order.
    - <outDir>/_inventory.json with the raw inventory for later reference.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

API = "https://api.figma.com/v1"


def die(msg: str, code: int = 1) -> None:
    print(f"error: {msg}", file=sys.stderr)
    raise SystemExit(code)


def token() -> str:
    tok = os.environ.get("FIGMA_API_KEY", "").strip()
    if not tok:
        die(
            "FIGMA_API_KEY is not set. Set it first, e.g.\n"
            '  PowerShell: [Environment]::SetEnvironmentVariable("FIGMA_API_KEY","figd_...","User")\n'
            "  bash:       export FIGMA_API_KEY=figd_..."
        )
    return tok


def api_get(path: str, tok: str) -> dict:
    req = urllib.request.Request(
        f"{API}{path}",
        headers={"X-Figma-Token": tok, "User-Agent": "figma-readonly-export/1.0"},
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", "replace")[:400]
        if exc.code == 403:
            die(f"Figma returned 403 for {path}. Check token scope and file access. {body}")
        if exc.code == 404:
            die(f"Figma returned 404 for {path}. Check the fileKey. {body}")
        die(f"Figma returned {exc.code} for {path}. {body}")


def verify_token(tok: str) -> None:
    me = api_get("/me", tok)
    handle = me.get("handle") or me.get("email") or "unknown"
    print(f"authenticated as: {handle}")


def slugify(name: str, fallback: str) -> str:
    s = re.sub(r"[^a-zA-Z0-9]+", "-", name).strip("-").lower()
    return s[:60] or fallback


def collect_frames(node: dict, out: list[dict]) -> None:
    """Walk the tree and collect FRAME nodes that have no FRAME ancestor."""
    for child in node.get("children", []) or []:
        if child.get("type") == "FRAME":
            bbox = child.get("absoluteBoundingBox") or {}
            out.append(
                {
                    "id": child.get("id"),
                    "name": child.get("name"),
                    "width": int(bbox.get("width") or 0),
                    "height": int(bbox.get("height") or 0),
                }
            )
        elif child.get("type") in {"CANVAS", "SECTION", "GROUP", "PAGE"}:
            collect_frames(child, out)


def main() -> None:
    ap = argparse.ArgumentParser(description="Read-only Figma frame export.")
    ap.add_argument("file_key", help="Figma file key (segment after /design/)")
    ap.add_argument("out_dir", help="Directory to write PNGs into")
    ap.add_argument("--scale", type=float, default=1.0, help="PNG export scale (default 1)")
    ap.add_argument("--depth", type=int, default=2, help="Tree depth for inventory (default 2)")
    ap.add_argument("--max", type=int, default=0, help="Limit number of frames exported (0 = all)")
    args = ap.parse_args()

    tok = token()
    verify_token(tok)

    os.makedirs(args.out_dir, exist_ok=True)

    meta = api_get(f"/files/{args.file_key}?depth={args.depth}", tok)
    print(f"file: {meta.get('name')}  lastModified: {meta.get('lastModified')}")
    print(f"styles: {len(meta.get('styles') or {})}   components: {len(meta.get('components') or {})}")

    frames: list[dict] = []
    collect_frames(meta.get("document", {}), frames)
    if not frames:
        die("no top-level frames found; try a larger --depth")

    if args.max:
        frames = frames[: args.max]

    width = max(len(f["name"] or "") for f in frames)
    print(f"\n{'#':>3}  {'frame'.ljust(width)}  {'node id':>10}  size")
    for i, f in enumerate(frames, 1):
        print(f"{i:>3}  {(f['name'] or '').ljust(width)}  {f['id']:>10}  {f['width']}x{f['height']}")

    ids = ",".join(f["id"] for f in frames)
    query = urllib.parse.urlencode({"ids": ids, "format": "png", "scale": args.scale})
    images = api_get(f"/images/{args.file_key}?{query}", tok).get("images") or {}

    used: set[str] = set()
    downloaded = 0
    for i, f in enumerate(frames, 1):
        url = images.get(f["id"])
        if not url:
            print(f"  ! no render for {f['id']} ({f['name']})", file=sys.stderr)
            continue
        base = f"{i:02d}-{slugify(f['name'] or '', f['id'].replace(':', '-'))}"
        name, n = f"{base}.png", 2
        while name in used:
            name, n = f"{base}-{n}.png", n + 1
        used.add(name)
        dest = os.path.join(args.out_dir, name)
        req = urllib.request.Request(url, headers={"User-Agent": "figma-readonly-export/1.0"})
        with urllib.request.urlopen(req, timeout=120) as resp, open(dest, "wb") as fh:
            fh.write(resp.read())
        downloaded += 1
        print(f"  saved {name}")

    inv = os.path.join(args.out_dir, "_inventory.json")
    with open(inv, "w", encoding="utf-8") as fh:
        json.dump(
            {
                "fileKey": args.file_key,
                "name": meta.get("name"),
                "lastModified": meta.get("lastModified"),
                "styleCount": len(meta.get("styles") or {}),
                "componentCount": len(meta.get("components") or {}),
                "frames": frames,
            },
            fh,
            ensure_ascii=False,
            indent=2,
        )

    print(f"\ndownloaded {downloaded}/{len(frames)} frames to {args.out_dir}")
    print(f"inventory written to {inv}")
    print("Next: open the PNGs and assess each frame visually before writing any design recommendation.")
    time.sleep(0)


if __name__ == "__main__":
    main()
