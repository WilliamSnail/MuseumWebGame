# 地下五層的地板、牆、矮牆、台階側面（B2～B5）。從舊的房間圖 cellar_fight/stage-b*.webp 切，其他用程式畫。
# 用法：python -I tools/assets/cellar_layers.py [輸出資料夾，預設 web/public/cellar_board] [只做哪層，例：3]
#   layer-<層>-floor  地板，可以無縫接（B3 是 2×2 格，其他 3×3 格）
#   layer-<層>-back   最後面整面牆。照畫面上看到的比例畫（寬 7：高 1），不是 3D 裡的比例，不然會被鏡頭壓扁
#   layer-<層>-block  中間的矮牆正面，一格寬
#   layer-<層>-top    矮牆的頂面，一格
#   layer-<層>-side   高處的側面，一格寬，上緣對齊
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as N
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "web", "public")
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "cellar_board"); ONLY = sys.argv[2] if len(sys.argv) > 2 else ""
os.makedirs(OUT, exist_ok=True)
L = Image.LANCZOS
stage = lambda n: Image.open(os.path.join(ROOT, "cellar_fight", f"stage-b{n}.webp")).convert("RGB")
A = lambda im: np.asarray(im).astype(float)
I = lambda a: Image.fromarray(np.clip(a, 0, 255).astype("uint8"))

def noise(w, h, sx, sy, seed):  # 會接起來的雜訊，-1～1
    a = N.gaussian_filter(np.random.default_rng(seed).normal(size=(h, w)), (sy, sx), mode="wrap"); return a / (np.abs(a).max() + 1e-9)
def stain(w, h, seed):  # 水彩的暈染：大塊加小塊
    return noise(w, h, w / 9, h / 9, seed) * .6 + noise(w, h, w / 28, h / 28, seed + 1) * .3 + noise(w, h, 2, 2, seed + 2) * .12
def wobble(im, amp, size, seed):  # 直線變成手畫的；上下左右還接得起來
    a = A(im); h, w = a.shape[:2]; dx, dy = noise(w, h, size, size, seed) * amp, noise(w, h, size, size, seed + 9) * amp
    y, x = np.mgrid[0:h, 0:w]; f = lambda c: N.map_coordinates(c, [y + dy, x + dx], order=1, mode="grid-wrap")
    return I(np.dstack([f(a[..., i]) for i in range(a.shape[2])]) if a.ndim == 3 else f(a))
def flat(w, h, rgb): return np.ones((h, w, 3)) * np.array(rgb, float)
def save(im, name, q=82):
    p = os.path.join(OUT, name + ".webp"); im.save(p, quality=q, method=6); print(name, im.size, os.path.getsize(p) // 1024, "KB")
def slabs(w, h, rects, rgb, vary, ink, line, seed, hi=1.16, lo=.8):  # 一塊一塊的石板／磚：每塊深淺不同，左上亮、右下暗，墨線
    r = np.random.default_rng(seed); a = flat(w, h, ink)
    for x0, y0, x1, y1 in rects:
        k = 1 + r.uniform(-vary, vary); warm = r.uniform(-.02, .02); c = np.array(rgb) * k * np.array([1 + warm, 1, 1 - warm]); e = line
        a[y0 + e // 2:y1 - e // 2, x0 + e // 2:x1 - e // 2] = c
        a[y0 + e // 2:y0 + e // 2 + e, x0 + e // 2:x1 - e // 2] *= hi; a[y0 + e // 2:y1 - e // 2, x0 + e // 2:x0 + e // 2 + e] *= hi
        a[y1 - e // 2 - e:y1 - e // 2, x0 + e // 2:x1 - e // 2] *= lo; a[y0 + e // 2:y1 - e // 2, x1 - e // 2 - e:x1 - e // 2] *= lo
    return a
def cracks(im, n, ink, seed, w=3):  # 手畫的裂縫
    r = np.random.default_rng(seed); d = ImageDraw.Draw(im); W, H = im.size
    for _ in range(n):
        x, y, t = r.uniform(.05, .95) * W, r.uniform(.05, .95) * H, r.uniform(0, 6.28)
        for k in range(r.integers(4, 8)):
            s = r.uniform(.018, .05) * W; t += r.uniform(-.7, .7); x2, y2 = x + np.cos(t) * s, y + np.sin(t) * s; d.line((x, y, x2, y2), fill=ink, width=max(1, int(w * (1 - k / 9)))); x, y = x2, y2
    return im
def paper(d, cx, cy, w, h, t, r, fill=(196, 176, 134), ink=(58, 42, 28), row=(120, 98, 68), drop=True):  # 一張寫過字的紙
    c, s = np.cos(t), np.sin(t); q = lambda x, y: (cx + x * c - y * s, cy + x * s + y * c)
    if drop: d.polygon([q(-w / 2 + 7, -h / 2 + 9), q(w / 2 + 7, -h / 2 + 9), q(w / 2 + 7, h / 2 + 9), q(-w / 2 + 7, h / 2 + 9)], fill=(38, 34, 28))
    P = [q(-w / 2, -h / 2), q(w / 2, -h / 2), q(w / 2, h / 2), q(-w / 2, h / 2)]; d.polygon(P, fill=fill); d.line(P + [P[0]], fill=ink, width=5, joint="curve")
    for i in range(6): y = -h / 2 + h * (.16 + i * .13); d.line((*q(-w * .36, y), *q(w * (.36 if i < 5 else .05) - r.uniform(0, .1) * w, y)), fill=row, width=5)
def white(im):  # 白色的實物：顏色拿掉，只留淡淡的明暗
    g = A(im.convert("L")); g = N.gaussian_filter(g, 3.4); lo, hi = np.percentile(g, 6), np.percentile(g, 94); t = np.clip((g - lo) / (hi - lo + 1), 0, 1) ** .8
    return (np.array([128, 126, 136]) * (1 - t[..., None]) + np.array([222, 218, 211]) * t[..., None])

# ---------- B2 雕像廳：冷灰石板 ----------
def b2():
    S = 1536; c = 512; R = []
    kinds = ["full", "v", "full", "h", "full", "quad", "full", "full", "v2"]
    for i, k in enumerate(kinds):
        x, y = (i % 3) * c, (i // 3) * c
        R += {"full": [(x, y, x + c, y + c)], "v": [(x, y, x + 300, y + c), (x + 300, y, x + c, y + c)], "v2": [(x, y, x + 200, y + c), (x + 200, y, x + c, y + c)], "h": [(x, y, x + c, y + 230), (x, y + 230, x + c, y + c)], "quad": [(x, y, x + 260, y + 260), (x + 260, y, x + c, y + 260), (x, y + 260, x + c, y + c)]}[k]
    a = slabs(S, S, R, (128, 134, 146), .07, (52, 56, 68), 12, 3, 1.13, .84) * (1 + .15 * stain(S, S, 11))[..., None]
    im = wobble(cracks(I(a), 7, (70, 74, 88), 8, 6), 5, 40, 21); save(im.resize((512, 512), L), "layer-2-floor")
    W, H, F = 2100, 300, 34; y, R = 0, []; r = np.random.default_rng(4)  # 磚牆：下面一圈石頭踢腳
    while y < H - F:
        x = -int(r.uniform(20, 150))
        while x < W: w = int(r.uniform(90, 150)); R.append((max(0, x), y, min(W, x + w), min(H - F, y + 44))) if min(W, x + w) - max(0, x) > 14 else None; x += w
        y += 44
    a = slabs(W, H, R, (112, 116, 128), .1, (48, 50, 62), 5, 6, 1.12, .82); im = I(a * (1 + .16 * stain(W, H, 31))[..., None]); d = ImageDraw.Draw(im)
    def niche(cx, w, top):  # 空的壁龕
        m = Image.new("L", (W, H), 0); q = ImageDraw.Draw(m); q.rectangle((cx - w / 2, top + w / 2, cx + w / 2, H - F), fill=255); q.ellipse((cx - w / 2, top, cx + w / 2, top + w), fill=255)
        rim = m.filter(ImageFilter.MaxFilter(25)); im.paste((146, 150, 160), (0, 0), rim); im.paste((50, 50, 62), (0, 0), Image.fromarray(np.where((np.asarray(rim.filter(ImageFilter.MaxFilter(7))) > 0) & (np.asarray(rim) == 0), 255, 0).astype("uint8")))
        gy = np.linspace(.75, 1.25, H)[:, None, None] * np.array([40, 44, 60]) * np.ones((H, W, 1)); im.paste(I(gy), (0, 0), m)
        for k in range(1, 7): t = np.pi * k / 7; x1, y1 = cx - np.cos(t) * w / 2, top + w / 2 - np.sin(t) * w / 2; d.line((x1, y1, cx - np.cos(t) * (w / 2 + 12), top + w / 2 - np.sin(t) * (w / 2 + 12)), fill=(74, 78, 92), width=4)
    for cx in (210, 520, 810, 1290, 1580, 1890): niche(cx, 150, 16)
    niche(1050, 100, 26); d.rounded_rectangle((1014, 42, 1086, 236), 34, fill=(132, 172, 192)); [d.line(z, fill=(52, 60, 74), width=5) for z in ((1050, 34, 1050, 240), (1008, 100, 1092, 100), (1008, 168, 1092, 168))]
    b = A(im); yy, xx = np.mgrid[0:H, 0:W]; b *= (1 + .5 * np.exp(-(((xx - 1050) / 170) ** 2 + ((yy - 140) / 130) ** 2)))[..., None] * np.array([.9, 1, 1.06]); im = I(b); d = ImageDraw.Draw(im)
    base = slabs(W, F, [(x, 0, x + 300, F) for x in range(0, W, 300)], (140, 144, 154), .05, (50, 52, 64), 6, 9); im.paste(I(base * (1 + .1 * stain(W, F, 3))[..., None]), (0, H - F)); d.rectangle((0, H - F - 2, W, H - F + 3), fill=(44, 46, 58))
    save(wobble(im, 3, 30, 5).resize((1400, 200), L), "layer-2-back", 78)
    def stone(w, h, seed): return flat(w, h, (158, 162, 170)) * (1 + .14 * stain(w, h, seed))[..., None]
    a = stone(512, 216, 40); y = np.arange(216); prof = np.select([y < 34, y < 42, y < 58, y < 166, y < 176, y < 190], [1.16, .5, .82, .92, .5, 1.02], .84); a *= prof[:, None, None]  # 石座：上緣突出、中間凹、下面一圈
    im = I(a); d = ImageDraw.Draw(im); d.rectangle((44, 72, 468, 152), outline=(82, 86, 98), width=6); d.line((50, 150, 466, 150), fill=(196, 200, 206), width=4); d.line((0, 0, 0, 216), fill=(48, 50, 62), width=8); d.line((511, 0, 511, 216), fill=(48, 50, 62), width=8)
    save(wobble(cracks(im, 1, (84, 88, 100), 5, 5), 3, 24, 2).resize((256, 108), L), "layer-2-block")
    a = stone(512, 512, 50) * .74; im = I(a); d = ImageDraw.Draw(im); d.rectangle((6, 6, 505, 505), outline=(60, 62, 76), width=10); d.rectangle((40, 40, 471, 471), outline=(92, 96, 108), width=6); save(wobble(cracks(im, 2, (78, 82, 96), 6, 6), 4, 30, 3).resize((256, 256), L), "layer-2-top")
    R = [(0, 0, 512, 90)] + [(0, 90, 250, 300), (250, 90, 512, 300), (0, 300, 130, 512), (130, 300, 400, 512), (400, 300, 512, 512)]; a = slabs(512, 512, R, (122, 126, 138), .06, (44, 46, 58), 10, 12); a[:86] *= 1.18; save(wobble(I(a * (1 + .14 * stain(512, 512, 60))[..., None]), 4, 30, 4).resize((256, 256), L), "layer-2-side")

# 從舊的房間圖切一樣東西：外框一點一點描（原圖的座標）
CUT = {
}
def cut(name, k=2):
    n, P = CUT[name]; s = stage(n); m = Image.new("L", (s.width * 4, s.height * 4), 0); d = ImageDraw.Draw(m)
    d.polygon([(x * 4, y * 4) for x, y in P], fill=255) if len(P) > 2 else d.ellipse([v * 4 for p in P for v in p], fill=255)
    m = m.resize((s.width * k, s.height * k), L).filter(ImageFilter.GaussianBlur(1)); o = s.resize(m.size, L); o.putalpha(m); return o.crop(m.getbbox())

def mirror_wall(n, x0, x1, y0, y1, rail=None, size=(1400, 200)):  # 左右翻過來接：柱子剛好在正中間
    g = stage(n); s = g.crop((x0, y0, x1, y1)); s.paste(g.crop((x0, rail, x1, rail + 22)), (0, s.height - 22)) if rail else None; o = Image.new("RGB", (s.width * 2, s.height)); o.paste(s, (0, 0)); o.paste(s.transpose(Image.FLIP_LEFT_RIGHT), (s.width, 0)); return o.resize(size, L)

# ---------- B3 空畫框：深色拼花木、整面畫框牆 ----------
def parquet(S, rgb, seed):
    c = S // 2; a = flat(S, S, (30, 18, 14)); r = np.random.default_rng(seed); g = noise(S, S, 2.2, 60, seed) * .55 + noise(S, S, 8, 90, seed + 1) * .45; n = 4; w = c // n
    for q in range(4):
        cx, cy = (q % 2) * c, (q // 2) * c; up = (q % 2 + q // 2) % 2 == 0
        for i in range(n):
            for half in range(2):
                k = 1 + r.uniform(-.13, .13); s = c // 2 + (40 if i % 2 else -40); o0, o1 = (0, s) if half == 0 else (s, c); t = a[cy + o0:cy + o1, cx + i * w:cx + i * w + w] if up else a[cy + i * w:cy + i * w + w, cx + o0:cx + o1]; e = 4
                gg = g[cy + o0:cy + o1, cx + i * w:cx + i * w + w] if up else g.T[cy + i * w:cy + i * w + w, cx + o0:cx + o1]; v = np.array(rgb) * k * (1 + .22 * gg)[..., None]; t[e:-e, e:-e] = v[e:-e, e:-e]; t[e:e + 5, e:-e] *= 1.2; t[e:-e, e:e + 5] *= 1.2; t[-e - 5:-e, e:-e] *= .75; t[e:-e, -e - 5:-e] *= .75
    return a
def b3():
    save(wobble(I(parquet(1024, (94, 68, 54), 5) * (1 + .1 * stain(1024, 1024, 8))[..., None]), 3, 40, 6).resize((512, 512), L), "layer-3-floor")
    save(I(A(mirror_wall(3, 95, 1297, 92, 436, 430)) * 1.12), "layer-3-back", 80)
    s = stage(3).crop((130, 432, 436, 562)).resize((512, 216), L); save(I(A(s) * 1.22).resize((256, 108), L), "layer-3-block", 88)
    a = flat(512, 512, (44, 66, 46)) * (1 + .2 * stain(512, 512, 9) + .06 * noise(512, 512, 1, 1, 3))[..., None]; im = I(a); d = ImageDraw.Draw(im); d.rectangle((8, 8, 503, 503), outline=(30, 18, 12), width=16); d.rectangle((24, 24, 487, 487), outline=(168, 128, 66), width=9); save(wobble(im, 3, 30, 4).resize((256, 256), L), "layer-3-top")
    s = stage(3); top = s.crop((132, 430, 260, 458)).resize((512, 100), L); g = noise(512, 412, 2.5, 60, 4) * .6 + noise(512, 412, 9, 80, 5) * .4; a = np.concatenate([A(top) * 1.25, np.array([84, 52, 36]) * (1 + .22 * g)[..., None]]); a[96:104] *= .4
    for x in range(0, 512, 128): a[104:, x:x + 5] *= .35; a[104:, x + 5:x + 10] *= 1.25
    save(I(a).resize((256, 256), L), "layer-3-side")

# ---------- B4 檔案室：泡濕的舊地磚、檔案櫃 ----------
def b4():
    S = 1536; R = [(x, y, x + 256, y + 256) for y in range(0, S, 256) for x in range(0, S, 256)]
    a = slabs(S, S, R, (134, 122, 98), .06, (52, 48, 40), 8, 14, 1.1, .86); chk = np.kron(np.indices((6, 6)).sum(0) % 2, np.ones((256, 256))); a *= (1 - .13 * chk)[..., None]
    wet = noise(S, S, 130, 130, 71); wet = np.clip((wet + .25) * 1.6, 0, 1); a *= (1 - .3 * wet)[..., None]  # 濕的地方比較暗，邊上一圈水痕
    im = I(a * (1 + .13 * stain(S, S, 80))[..., None]); r = np.random.default_rng(7); d = ImageDraw.Draw(im)
    for cx, cy, t in ((330, 290, .5), (860, 1290, -.4), (1260, 720, 1.2)): paper(d, cx, cy, 200, 262, t, r, (134, 124, 100), (92, 84, 66), (112, 103, 82), False)
    save(wobble(im, 4, 40, 22).resize((512, 512), L), "layer-4-floor")
    save(I(A(mirror_wall(4, 48, 1238, 216, 556)) * 1.2), "layer-4-back", 80)
    s = stage(4); o = Image.new("RGB", (194, 82)); o.paste(s.crop((956, 354, 1150, 414)).resize((194, 72), L), (0, 0)); o.paste(s.crop((956, 352, 1150, 360)).resize((194, 10), L), (0, 72)); save(I(A(o.resize((256, 108), L)) * [1.5, 1.46, 1.36]), "layer-4-block", 88)
    a = flat(512, 512, (86, 66, 46)) * (1 + .16 * stain(512, 512, 90))[..., None]; im = I(a); d = ImageDraw.Draw(im); d.rectangle((6, 6, 505, 505), outline=(32, 24, 18), width=12); d.line((256, 0, 256, 512), fill=(36, 27, 20), width=9); d.line((264, 14, 264, 498), fill=(122, 98, 70), width=4); paper(d, 140, 270, 150, 200, -.25, r, (112, 90, 62), (52, 40, 28), (78, 62, 44), False); save(wobble(im, 3, 30, 5).resize((256, 256), L), "layer-4-top")
    g = noise(512, 512, 60, 2.5, 4) * .6 + noise(512, 512, 90, 9, 5) * .4; a = np.array([112, 92, 66]) * (1 + .22 * g)[..., None]  # 棧板：橫木條，下半泡過水
    for y in range(0, 512, 128): a[y:y + 8] *= .3; a[y + 8:y + 14] *= 1.3; a[y + 116:y + 128] *= .6
    a[300:] *= [.62, .72, .72]; a[290:300] *= .5; a[:14] *= 1.35; im = I(a); d = ImageDraw.Draw(im); [d.ellipse((x - 7, y - 7, x + 7, y + 7), fill=(40, 32, 26)) for x in (50, 462) for y in (66, 194, 322, 450)]; save(wobble(im, 3, 30, 6).resize((256, 256), L), "layer-4-side")

# ---------- B5 白色房間：全白，什麼都沒有，只靠影子看出形狀 ----------
def b5():
    save(I(flat(512, 512, (228, 224, 214)) * (1 + .045 * stain(512, 512, 100))[..., None]), "layer-5-floor")
    W, H = 1400, 200; y = np.linspace(0, 1, H)[:, None]; x = np.abs(np.linspace(-1, 1, W))[None]; k = (.86 + .14 * np.clip(y * 1.6, 0, 1)) * (1 - .12 * np.clip(x * 6 - 5, 0, 1)) * (1 - .22 * np.clip(y * 14 - 13, 0, 1))
    save(I(flat(W, H, (226, 222, 212)) * (k * (1 + .035 * stain(W, H, 5)))[..., None]), "layer-5-back", 80)
    y = np.linspace(0, 1, 108)[:, None] * np.ones((1, 256)); save(I(flat(256, 108, (222, 218, 210)) * ((1.06 - .26 * y) * (1 + .03 * stain(256, 108, 7)))[..., None]), "layer-5-block", 88)
    save(I(flat(256, 256, (214, 210, 203)) * (1 + .04 * stain(256, 256, 7))[..., None]), "layer-5-top")
    y = np.linspace(0, 1, 256)[:, None] * np.ones((1, 256)); save(I(flat(256, 256, (206, 202, 196)) * ((1.05 - .3 * y) * (1 + .03 * stain(256, 256, 17)))[..., None]), "layer-5-side")

# ---------- 白布（B2、B5 躲進去的格子）：上面一塊、前面垂一片 ----------
def cloth():
    n = 512; y, x = np.mgrid[0:n, 0:n] / n; w = noise(n, n, 70, 70, 31) * .5
    f = np.sin((x * 3.1 + y * 1.7 + w * 1.3) * 6.28) * .5 + np.sin((x * 1.3 - y * 2.6 + w * 1.8) * 6.28) * .5; s = np.clip(np.gradient(f, axis=1) * 22 + np.gradient(f, axis=0) * 12, -1, 1)
    im = I(np.array([226, 221, 208]) * (1 + .15 * s + .04 * stain(n, n, 2))[..., None]); d = ImageDraw.Draw(im); [d.line(z, fill=(112, 106, 112), width=6) for z in ((70, 40, 190, 210), (450, 70, 330, 190), (90, 470, 210, 330), (440, 440, 340, 340))]; d.rectangle((0, 0, 511, 511), outline=(104, 98, 106), width=10); save(wobble(im, 9, 34, 3).resize((256, 256), L), "sheet-top")
    f = np.sin((x * 4 + np.sin(y * 3) * .06) * 6.28); hem = (.86 + .07 * np.cos((x * 4 + .1) * 6.28)); a = np.array([214, 208, 197]) * (1 + .2 * f * (.35 + .65 * y) - .1 * y)[..., None]; a[:26] = [240, 236, 226]; edge = np.abs(y - hem) < .022; a[edge] = [96, 90, 98]; line = (np.abs(np.sin((x * 4 + np.sin(y * 3) * .06) * 3.14159 + .9)) < .07) & (y > .2); a[line] = a[line] * .62; al = N.gaussian_filter((y < hem + .02) * 255., 1.5)
    Image.fromarray(np.dstack([np.clip(a, 0, 255), al]).astype("uint8")).resize((256, 256), L).save(os.path.join(OUT, "sheet-hang.webp"), quality=84, method=6)

# ---------- 擺設：從舊房間圖切 ----------
CUT.update({
    "frame-oval": (3, [(1025, 112), (1042, 124), (1062, 140), (1076, 170), (1079, 195), (1073, 225), (1056, 250), (1036, 260), (1026, 264), (1014, 260), (994, 250), (978, 225), (971, 195), (975, 165), (990, 138), (1010, 122)]),
    "frame-wide": (3, [(966, 276), (1097, 276), (1098, 401), (966, 401)]),
    "frame-tall": (3, [(1121, 197), (1178, 190), (1184, 174), (1197, 165), (1211, 174), (1217, 190), (1272, 196), (1273, 396), (1121, 397)]),
    "cabinet": (4, [(958, 352), (961, 338), (975, 303), (990, 304), (990, 298), (1008, 298), (1012, 309), (1057, 310), (1057, 350), (1066, 350), (1066, 316), (1141, 316), (1141, 352), (1161, 353), (1158, 556), (957, 556)]),
    "archive-box": (4, [(779, 480), (829, 478), (836, 505), (911, 508), (914, 518), (911, 566), (762, 566), (758, 508), (787, 504)]),
    "binders": (4, [(866, 400), (888, 398), (892, 394), (910, 394), (912, 391), (946, 391), (948, 444), (857, 444)]),
    "carton": (4, [(299, 490), (318, 485), (388, 488), (388, 500), (384, 558), (301, 558), (298, 502)]),
    "carpet-roll": (2, [(252, 300), (262, 294), (330, 268), (344, 267), (348, 280), (358, 284), (312, 317), (262, 321), (252, 312)]),
})
def put(im, name):
    im = im.crop(im.getchannel("A").point(lambda v: 255 if v > 25 else 0).getbbox()); q = 256 / max(im.size); im = im.resize((round(im.width * q), round(im.height * q)), L); save(im, "prop-" + name, 84)
def props():
    for k in ("frame-oval", "frame-wide", "frame-tall", "cabinet", "archive-box", "binders", "carton", "carpet-roll"):
        im = cut(k); v = A(im); v[..., :3] *= 1.3; put(I(v), k)
    for k in ("chair", "umbrella", "hat-stand", "frame-tall"):  # B5：同一樣東西，白色的
        im = Image.open(os.path.join(ROOT, "cellar_board", f"prop-{k}.webp")).convert("RGBA"); im = im.resize((im.width * 3, im.height * 3), L); al = im.getchannel("A"); bg = Image.new("RGB", im.size, (170, 160, 150)); bg.paste(im, (0, 0), al)
        put(Image.fromarray(np.dstack([white(bg), A(al)]).astype("uint8")), "white-" + k)

for n, f in ((2, b2), (3, b3), (4, b4), (5, b5), ("cloth", cloth), ("props", props)):
    if not ONLY or ONLY == str(n): f()
