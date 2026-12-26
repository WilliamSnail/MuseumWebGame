# 房間圖示：把算好的大圖縮成遊戲用的 96px，寫進 web/public/lobby/nav-*.webp（12-25）。
#   1. 開 dev server，算圖：node tools/dev/shot/props_bake.cjs <埠> --page nav.models.js --out 資料夾
#   2. 縮圖放進遊戲：python tools/assets/nav_icons.py 資料夾/nav   （要 Pillow）
import sys, os, glob
from PIL import Image

src = sys.argv[1]
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "web", "public", "lobby")
total = 0
for f in sorted(glob.glob(os.path.join(src, "*.webp"))):
    out = os.path.join(dst, "nav-" + os.path.basename(f))
    Image.open(f).convert("RGBA").resize((96, 96), Image.LANCZOS).save(out, "WEBP", quality=90, method=6)
    total += os.path.getsize(out)
    print(os.path.basename(out), os.path.getsize(out))
print("合計", total)
