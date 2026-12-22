# B4 地上的紙：一張圖 2×2 格，四種紙，去背。用法：python -I tools/assets/cellar_papers.py 輸出.webp wet|dry
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as N
OUT, MODE = sys.argv[1:3]; C = 768; wet = MODE == "wet"
def noise(n, s, k): g = N.gaussian_filter(np.random.default_rng(k).standard_normal((n, n)), s, mode="wrap"); return g / (np.abs(g).max() + 1e-6)
def edge(P, r, j=5, step=26):  # 邊緣不要太直
    o = []
    for a, b in zip(P, P[1:] + P[:1]):
        a, b = np.array(a, float), np.array(b, float); n = max(1, int(np.hypot(*(b - a)) / step)); d = (b - a) / (np.hypot(*(b - a)) + 1e-6); nrm = np.array([-d[1], d[0]])
        for i in range(n): o.append(tuple(a + (b - a) * i / n + nrm * (r.uniform(-j, j) if i else 0)))
    return o
def sheet(k, w, h, ang, cut=(), torn=None, fold=(), curl=None, stamp=None, lines=9, tone=1.0, at=(C / 2, C / 2)):
    r = np.random.default_rng(k); x0, y0 = (C - w) / 2, (C - h) / 2; P = [(x0, y0), (x0 + w, y0), (x0 + w, y0 + h), (x0, y0 + h)]
    if torn: # 下半撕掉：鋸齒邊
        yb = y0 + h * torn; P = [(x0, y0), (x0 + w, y0), (x0 + w, yb + r.uniform(-20, 20))] + [(x0 + w * (1 - i / 9), yb + r.uniform(-26, 26)) for i in range(1, 9)] + [(x0, yb + r.uniform(-20, 20))]
    if curl == "br": q = .24 * w; P = [P[0], P[1], (x0 + w, y0 + h - q), (x0 + w - q, y0 + h), P[3]]
    M = Image.new("L", (C, C)); ImageDraw.Draw(M).polygon(edge(P, r, 5 if not wet else 7), fill=255); m = np.asarray(M, float) / 255
    y, x = np.mgrid[0:C, 0:C]; base = np.array([198, 176, 132.]) if wet else np.array([226, 208, 166.])
    a = np.ones((C, C, 1)) * base * tone; sh = 1 + .07 * noise(C, 60, k + 1) + .05 * noise(C, 9, k + 2); edgeD = N.distance_transform_edt(m > .5); sh *= .84 + .16 * np.clip(edgeD / 34, 0, 1); a *= sh[..., None]
    if wet:  # 水痕：暗一塊，邊上一圈深色
        f = noise(C, 95, k + 5); ring = np.exp(-((f - .1) / .035) ** 2); a *= (1 - .2 * (f > .1) - .2 * ring)[..., None]
    I = Image.fromarray(np.clip(a, 0, 255).astype("uint8")); T = Image.new("L", (C, C)); d = ImageDraw.Draw(T); top = y0 + h * .13; gap = h * .74 / lines
    d.line((x0 + w * .3, top - gap * .1, x0 + w * .7, top - gap * .1), fill=255, width=13)
    for i in range(1, lines):  # 一行行的字：斷斷續續，不是整條線
        yy = top + i * gap; xx = x0 + w * .12; end = x0 + w * (.88 if i < lines - 1 else .5)
        while xx < end: L = r.uniform(16, 54); d.line((xx, yy + r.uniform(-2, 2), min(xx + L, end), yy + r.uniform(-2, 2)), fill=int(r.uniform(170, 255)), width=9); xx += L + r.uniform(9, 20)
    t = np.asarray(T, float) / 255
    if wet: blur = N.gaussian_filter(t, 9); f = np.clip(noise(C, 80, k + 5) * 2.2 + .35, 0, 1); t = t * (1 - f) * .8 + np.clip(blur * 1.5, 0, 1) * f * .8  # 泡到水的地方字暈開
    a = np.asarray(I, float); a = a * (1 - t[..., None] * .62) + np.array([62, 50, 52.]) * t[..., None] * .62
    if stamp: sx, sy = x0 + w * stamp[0], y0 + h * stamp[1]; q = np.hypot(x - sx, y - sy); s = (np.exp(-((q - 40) / 6) ** 2) + (q < 24) * .7) * (.75 + .25 * noise(C, 5, k)); a = a * (1 - s[..., None] * .6) + np.array([150, 44, 38.]) * s[..., None] * .6
    for ax, p in fold: v = (x - (x0 + w * p)) if ax == "x" else (y - (y0 + h * p)); a *= (1 - .2 * np.exp(-((v + 5) / 5) ** 2) + .13 * np.exp(-((v - 6) / 6) ** 2))[..., None] * np.where(v > 0, 1.035, .965)[..., None]
    img = Image.fromarray(np.dstack([np.clip(a, 0, 255), m * 255]).astype("uint8"), "RGBA"); d = ImageDraw.Draw(img); ink = (74, 54, 34, 255)
    o = N.binary_dilation(m > .5, iterations=5) & ~(N.binary_erosion(m > .5, iterations=2)); L = np.asarray(img).copy(); L[o] = ink if not wet else (84, 66, 44, 255); img = Image.fromarray(L, "RGBA")
    if curl == "br": q = .24 * w; X, Y = x0 + w, y0 + h; tri = [(X, Y - q), (X - q, Y), (X - q * .96, Y - q * .9)]; d = ImageDraw.Draw(img); d.polygon(tri, fill=(242, 228, 194, 255)); d.line(tri + [tri[0]], fill=ink, width=7, joint="curve")
    img = img.rotate(ang, Image.BICUBIC); c = Image.new("RGBA", (C, C)); c.alpha_composite(img, (0, 0)) ; c = c.transform((C, C), Image.AFFINE, (1, 0, C / 2 - at[0], 0, 1, C / 2 - at[1]), Image.BICUBIC)
    A = np.asarray(c.getchannel("A"), float); S = Image.fromarray((N.gaussian_filter(np.roll(A, (12, 9) if not wet else (4, 3), (0, 1)), 12 if not wet else 16) * (.62 if not wet else .5)).astype("uint8")); g = Image.new("RGBA", (C, C), (24, 18, 12, 0)); g.putalpha(S); g.alpha_composite(c); return g
def over(*L): b = L[0]; [b.alpha_composite(q) for q in L[1:]]; return b
K = [sheet(11, 400, 540, 14, fold=[("y", .5)], curl="br", stamp=(.74, .8)),
     sheet(23, 440, 560, -24, torn=.62, fold=[("x", .5)], lines=9),
     over(sheet(31, 330, 440, -34, at=(300, 400), lines=8, tone=.93), sheet(37, 330, 440, 12, at=(470, 372), fold=[("x", .5), ("y", .5)], lines=8, stamp=(.7, .2))),
     sheet(43, 420, 320, 38, fold=[("x", .34), ("x", .67)], lines=6)]
W = Image.new("RGBA", (C * 2, C * 2)); [W.paste(k, (i % 2 * C, i // 2 * C)) for i, k in enumerate(K)]; W = W.resize((512, 512), Image.LANCZOS); W.save(OUT, quality=88)
