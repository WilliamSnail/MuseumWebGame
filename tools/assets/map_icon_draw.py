# 館外地圖的地點圖示：照 M-5 那套的樣子用程式畫（深墨綠的手抖線、紙色填底、只有一小塊暗紅），以後多一個地點就在 ICONS 加一個
# 用法（要 PIL、numpy；anaconda 的 torch 環境）：python tools/assets/map_icon_draw.py netcafe [輸出資料夾]
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
Z = 8  # 先畫 8 倍大再縮
SIZE = 0.8  # 畫的時候寬鬆一點，最後縮到跟舊的差不多大（高 120～130）
INK, THIN, FILL, RED, LIT = (10, 20, 12), (66, 22, 22), (218, 194, 154), (142, 62, 58), (246, 232, 190)

class Pen:
    def __init__(self, w, h, seed):
        self.im = Image.new("RGBA", (w * Z, h * Z), FILL + (0,)); self.d = ImageDraw.Draw(self.im); self.r = np.random.default_rng(seed)
    def path(self, pts, close=False):  # 折線切細、加慢慢晃的抖，看起來是手畫的
        pts = [np.array(p, float) for p in pts]; pts += [pts[0]] if close else []
        out = np.array([a + (b - a) * t for a, b in zip(pts, pts[1:]) for t in np.linspace(0, 1, max(2, int(np.hypot(*(b - a)))), endpoint=False)] + [pts[-1]])
        k = np.linspace(0, 2 * np.pi, len(out)); wob = min(1, len(out) / 90) * sum(self.r.normal(0, .32, (1, 2)) * np.sin(k[:, None] * f + self.r.uniform(0, 6.28, (1, 2))) for f in (1, 2, 3, 5))
        return [tuple(p) for p in (out + wob) * Z]
    def shape(self, pts, fill=FILL, w=2.8, ink=INK):
        p = self.path(pts, True)
        if fill: self.d.polygon(p, fill=fill + (255,))
        self.ink(p, w, ink)
    def line(self, pts, w=1.5): self.ink(self.path(pts), w, THIN)  # 裡面的細線是暗紅褐
    def ink(self, p, w, c):  # 粗細也跟著慢慢變
        k = self.r.uniform(0, 6.28); n = max(1, len(p))
        for i, (x, y) in enumerate(p):
            q = w * Z / 2 * (1 + .14 * np.sin(k + i / n * 9)); self.d.ellipse((x - q, y - q, x + q, y + q), fill=c + (255,))
            if i: self.d.line((p[i - 1], (x, y)), fill=c + (255,), width=int(q * 2))
    def done(self):
        im = self.im.resize((round(self.im.width * SIZE / Z), round(self.im.height * SIZE / Z)), Image.LANCZOS); b = im.getchannel("A").getbbox()
        return im.crop((b[0] - 5, b[1] - 5, b[2] + 5, b[3] + 5))

def round_box(x0, y0, x1, y1, r, top=0):  # top：上面往內縮多少（椅背上窄下寬）
    q = lambda cx, cy, a: [(cx + r * np.cos(t), cy + r * np.sin(t)) for t in np.linspace(a, a + np.pi / 2, 5)]
    return q(x0 + top + r, y0 + r, np.pi) + q(x1 - top - r, y0 + r, 1.5 * np.pi) + q(x1 - r, y1 - r, 0) + q(x0 + r, y1 - r, .5 * np.pi)

# 網咖：一台亮著的螢幕，前面一張椅子的椅背（美術統籌 12-25：不畫牌子、螢幕上不寫字）
def netcafe():
    p = Pen(170, 170, 7)
    for a, b in [((36, 13), (31, 6)), ((60, 10), (59, 2)), ((84, 10), (86, 2)), ((108, 13), (114, 6))]: p.line([a, b], 2.0)  # 亮著
    p.shape([(66, 82), (80, 82), (83, 96), (63, 96)])                      # 腳架
    p.shape(round_box(20, 18, 126, 84, 5)); p.shape(round_box(28, 26, 118, 74, 3), LIT, 1.8, THIN)  # 螢幕
    p.line([(36, 44), (46, 33)], 1.6); p.line([(36, 53), (55, 33)], 1.6)      # 反光
    p.shape([(8, 96), (142, 96), (142, 105), (8, 105)], FILL, 2.4)          # 桌子
    p.shape([(14, 105), (22, 105), (22, 142), (14, 142)], FILL, 2.1); p.shape([(128, 105), (136, 105), (136, 142), (128, 142)], FILL, 2.1)
    p.shape([(88, 124), (96, 124), (96, 138), (88, 138)], FILL, 2.1)       # 椅子：柱、腳、扶手、椅背
    p.shape([(66, 144), (90, 135), (94, 135), (118, 144), (116, 149), (92, 142), (68, 149)], FILL, 2.1)
    p.shape(round_box(60, 100, 70, 116, 3), FILL, 2.1); p.shape(round_box(114, 100, 124, 116, 3), FILL, 2.1)
    p.shape(round_box(66, 56, 118, 126, 10, 6), FILL); p.shape(round_box(78, 64, 106, 76, 4), RED, 1.8, THIN)
    p.line([(82, 84), (80, 117)]); p.line([(102, 84), (104, 117)])
    return p.done()

ICONS = {"netcafe": netcafe}
if __name__ == "__main__":
    n = sys.argv[1] if len(sys.argv) > 1 else ""
    if n not in ICONS: sys.exit("要寫 " + "、".join(ICONS) + " 其中一個")
    out = os.path.join(sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, "web", "public", "map"), "icon-" + n + ".webp")
    im = ICONS[n](); im.save(out, quality=90, method=6); print(out, im.size)
