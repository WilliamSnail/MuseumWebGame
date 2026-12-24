"""金色雕花的畫框：四個雕花角（web/public/kit/gold-orn-*.webp）拼成一張整個的框，再換成三種金屬色（金、銀、舊銅）。展廳牆上的作品用（12-24）。做圖、換顏色、畫框找這支。
用法：python tools/assets/orn_frame.py [輸出資料夾，預設 web/public/gallery]   → frame-orn-gold.webp、-silver、-copper，中間是空的
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
KIT, W, H, C = ROOT / "web/public/kit", 336, 376, 166  # 四倍大（畫面上 84×94）；C 是一個角多大
out = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "web/public/gallery"
frame = Image.new("RGBA", (W, H))
corner = {k: Image.open(KIT / f"gold-orn-{k}.webp").convert("RGBA").resize((C, C), Image.LANCZOS) for k in ("tl", "tr", "bl", "br")}
bar = round(C * 0.15)  # 直的框條多寬：只拿角的最外圈往中間接
for k, box, size, at in (("tl", (C - 4, 0, C - 2, bar), (W - 2 * C + 8, bar), (C - 4, 0)), ("bl", (C - 4, C - bar, C - 2, C), (W - 2 * C + 8, bar), (C - 4, H - bar)),
                         ("tl", (0, C - 4, bar, C - 2), (bar, H - 2 * C + 8), (0, C - 4)), ("tr", (C - bar, C - 4, C, C - 2), (bar, H - 2 * C + 8), (W - bar, C - 4))):
    frame.alpha_composite(corner[k].crop(box).resize(size), at)
for k, at in (("tl", (0, 0)), ("tr", (W - C, 0)), ("bl", (0, H - C)), ("br", (W - C, H - C))):
    frame.alpha_composite(corner[k], at)
px = np.asarray(frame).astype(float)
light = (px[..., 0] * 0.4 + px[..., 1] * 0.45 + px[..., 2] * 0.15) / 255
tone = {"gold": None, "silver": [(0, (26, 28, 33)), (0.35, (112, 118, 128)), (0.62, (192, 197, 205)), (1, (250, 252, 255))],
        "copper": [(0, (28, 16, 12)), (0.3, (92, 54, 38)), (0.55, (154, 98, 68)), (0.8, (206, 150, 112)), (1, (246, 214, 184))]}
out.mkdir(parents=True, exist_ok=True)
for name, t in tone.items():
    p = px.copy()
    if t:  # 照亮暗換顏色：暗的地方、中間、亮的地方各給一個色
        for c in range(3):
            p[..., c] = np.interp(np.clip(light * 1.15, 0, 1), [a for a, _ in t], [b[c] for _, b in t])
    else:
        p[..., :3] = np.clip(p[..., :3] * 1.12, 0, 255)
    f = out / f"frame-orn-{name}.webp"
    Image.fromarray(p.astype("uint8"), "RGBA").save(f, quality=86, method=6)
    print(f.name, round(f.stat().st_size / 1024), "KB")
