# -*- coding: utf-8 -*-
"""Sinh nền, biểu tượng, logo và ảnh cắt cho slide. Chạy: python make_slide_assets.py"""
import zipfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
SRC = HERE / "slides_assets"
OUT = SRC / "theme"
OUT.mkdir(parents=True, exist_ok=True)
W, H = 1920, 1080  # 144 px = 1 inch

# ---- logo VKU (lấy từ báo cáo), nền trắng -> trong suốt
with zipfile.ZipFile(HERE / "Bao-cao-DACN2-VivuGo-3chuong.docx") as z:
    (OUT / "logo.jpg").write_bytes(z.read("word/media/image1.jpg"))
lg = Image.open(OUT / "logo.jpg").convert("RGB").resize((656, 400), Image.LANCZOS).convert("RGBA")
lg.putdata([(r, g, b, max(0, min(255, (250 - min(r, g, b)) * 6))) for r, g, b, _ in lg.getdata()])
lg.save(OUT / "logo.png")
(OUT / "logo.jpg").unlink()


def gradient(top, bottom):
    col = Image.new("RGB", (1, H))
    for y in range(H):
        t = y / (H - 1)
        col.putpixel((0, y), tuple(round(a + (b - a) * t) for a, b in zip(top, bottom)))
    return col.resize((W, H)).convert("RGBA")


def cloud(img, cx, cy, s, color, alpha, blur):
    layer = Image.new("RGBA", img.size, color + (0,))
    d = ImageDraw.Draw(layer)
    for dx, dy, r in [(-1.15, 0.25, 0.55), (-0.5, -0.1, 0.75), (0.35, -0.35, 0.95), (1.15, 0.15, 0.65)]:
        d.ellipse([cx + (dx - r) * s, cy + (dy - r) * s, cx + (dx + r) * s, cy + (dy + r) * s], fill=color + (alpha,))
    d.rounded_rectangle([cx - 1.75 * s, cy + 0.15 * s, cx + 1.8 * s, cy + 0.85 * s], radius=0.35 * s, fill=color + (alpha,))
    img.alpha_composite(layer.filter(ImageFilter.GaussianBlur(blur)))


# nền trang nội dung
bg = gradient((247, 250, 253), (238, 243, 251))
cloud(bg, 40, 1060, 120, (214, 226, 245), 150, 3)
cloud(bg, 1760, 1050, 175, (214, 226, 245), 150, 3)
bg.convert("RGB").save(OUT / "bg_content.png")

# nền trang bìa và trang kết
for name, arc in (("bg_cover", True), ("bg_end", False)):
    bg = gradient((242, 247, 253), (205, 221, 243))
    for cx, cy, s, a in [(150, 1040, 170, 235), (520, 1100, 150, 200), (1240, 1090, 160, 215), (1780, 960, 190, 235)]:
        cloud(bg, cx, cy, s, (255, 255, 255), a, 14)
    if arc:
        k = 3
        layer = Image.new("RGBA", (W * k, H * k), (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        d.arc([-700 * k, 985 * k, 2620 * k, 1900 * k], 180, 360, fill=(239, 139, 28, 255), width=7 * k)
        d.arc([-700 * k, 1006 * k, 2620 * k, 1921 * k], 180, 360, fill=(239, 139, 28, 110), width=3 * k)
        bg.alpha_composite(layer.resize((W, H), Image.LANCZOS))
    else:
        cloud(bg, 260, 190, 70, (255, 255, 255), 225, 6)
        cloud(bg, 1700, 170, 100, (255, 255, 255), 225, 6)
    bg.convert("RGB").save(OUT / f"{name}.png")

# ---- ảnh cắt (bỏ thanh điều hướng có tên tài khoản thử nghiệm)
Image.open(SRC / "shot21c.png").crop((24, 130, 1230, 740)).save(OUT / "web_foryou.png")
Image.open(SRC / "shot24.png").crop((270, 80, 1890, 1350)).save(OUT / "web_planner.png")
Image.open(SRC / "shot32.png").crop((282, 95, 1880, 1347)).save(OUT / "web_aihub.png")
Image.open(SRC / "shot20.png").crop((0, 80, 2160, 1350)).save(OUT / "web_home.png")

# ---- biểu tượng nét trắng
ICONS = {
    "flag": '<path d="M5 21V4h11l-2 4 2 4H5"/>',
    "layers": '<path d="M12 3 3 8l9 5 9-5-9-5Z"/><path d="m3 13 9 5 9-5"/>',
    "spark": '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="M19 16v4M17 18h4"/>',
    "phone": '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18h2"/>',
    "check": '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    "split": '<path d="M4 7h16M4 12h10M4 17h7"/><circle cx="18" cy="16" r="3"/>',
    "alert": '<path d="M12 4 2.5 20h19L12 4Z"/><path d="M12 10v4M12 17v.5"/>',
    "user": '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.5-6 8-6s8 2 8 6"/>',
    "compass": '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
    "bed": '<path d="M3 19V6M3 15h18v4M21 15v-3a3 3 0 0 0-3-3h-7v6"/><circle cx="7" cy="11" r="1.8"/>',
    "fork": '<path d="M7 3v18M4.5 3v5a2.5 2.5 0 0 0 5 0V3M17 21V3c-2.5 1-3.5 4-3.5 8H17"/>',
    "map": '<path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2V6Z"/><path d="M9 4v14M15 6v14"/>',
    "chat": '<path d="M4 5h16v11H9l-5 4V5Z"/><path d="M8 9h8M8 12h5"/>',
    "heart": '<path d="M12 20S3.5 15 3.5 9a4.5 4.5 0 0 1 8.5-2 4.5 4.5 0 0 1 8.5 2c0 6-8.500 11-8.5 11Z"/>',
    "shop": '<path d="M4 10v10h16V10M3 10l2-6h14l2 6H3ZM10 20v-5h4v5"/>',
    "shield": '<path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.500 7-9V6l-7-3Z"/>',
    "db": '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    "server": '<rect x="4" y="4" width="16" height="7" rx="1.5"/><rect x="4" y="13" width="16" height="7" rx="1.5"/><path d="M7.5 7.5h.5M7.5 16.5h.5"/>',
    "key": '<circle cx="8" cy="15" r="4.5"/><path d="m11.5 11.5 8-8M16 7l3 3"/>',
    "globe": '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    "refresh": '<path d="M20 11a8 8 0 0 0-14-4.5L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4.5l2-2.5M20 20v-5h-5"/>',
    "chart": '<path d="M4 4v16h16"/><path d="M8 16v-4M12.500 16V8M17 16v-6"/>',
    "pin": '<path d="M12 21s7-6.2 7-11.500a7 7 0 0 0-14 0C5 14.800 12 21 12 21Z"/><circle cx="12" cy="9.500" r="2.500"/>',
    "gear": '<circle cx="12" cy="12" r="3.200"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M18.700 5.300l-2.100 2.100M7.400 16.600l-2.100 2.100"/>',
}
with sync_playwright() as p:
    br = p.chromium.launch(channel="msedge")
    pg = br.new_page(viewport={"width": 192, "height": 192})
    for name, body in ICONS.items():
        pg.set_content(f'<style>html,body{{margin:0;background:transparent}}</style><svg width="192" height="192" viewBox="0 0 24 24" fill="none" '
                       f'stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">{body}</svg>')
        pg.screenshot(path=str(OUT / f"i_{name}.png"), omit_background=True)
    br.close()
print("ok", len(ICONS))
