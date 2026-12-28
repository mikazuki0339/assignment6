"""Prepare pixel sticker assets: canonical naming, edge-connected flood-fill
white-background removal, tight crop with transparent margin, crisp nearest output.

Run:  python tools/prepare_assets.py
"""
import os
import sys
from collections import deque
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_SHEEP = r"D:\大二上学期专用\贺卡小羊"
SRC_ITEMS = r"D:\大二上学期专用\贺卡物件"
OUT = os.path.join(ROOT, "assets", "stickers")
os.makedirs(OUT, exist_ok=True)

# Canonical 20 requested + 11 extra attachments (all 31 preserved)
MAPPING = [
    # --- sheep_01..10 (core set) ---
    ("sheep_01", "04c3df14e9d7ba96aeb3d0dff7cdd7a9.png", "招财羊（红围巾+元宝金币）", SRC_SHEEP),
    ("sheep_02", "1e40eeeb6a237cdcb0b465db32ec14d5.png", "举宝羊（举元宝+彩纸）", SRC_SHEEP),
    ("sheep_03", "3ba48f5c69321a6f03b182e50f2e8b72.png", "拜年羊（红唐装）", SRC_SHEEP),
    ("sheep_04", "7b862bf964cfeee79f0dc0456c9ec261.png", "财神羊（财神帽+元宝）", SRC_SHEEP),
    ("sheep_05", "5e0e885f0b7ab6b5fe54d37eff868f23.png", "福包羊（抱福红包）", SRC_SHEEP),
    ("sheep_06", "b2e72366f0763998ea79bebf5000d9a1.png", "饺子羊（吃饺子/橘子）", SRC_SHEEP),
    ("sheep_07", "f579a0943448ff8f2518a441c0de566a.png", "鞭炮羊（红鞭炮火花）", SRC_SHEEP),
    ("sheep_08", "9034a4b3e5e768399e0767f582fb3ac9.png", "灯笼羊（提红灯笼）", SRC_SHEEP),
    ("sheep_09", "593849233cc501a6b061b14303507db9.png", "欢呼羊（跳跃彩纸元宝）", SRC_SHEEP),
    ("sheep_10", "33ba572cf4e755900ced975f6101578c.png", "窗花羊（抱红窗花）", SRC_SHEEP),
    # --- sheep_11..14 (bonus) ---
    ("sheep_11", "9ab69ff7c3a91e215a51c0c7969566be.png", "元宝羊（四元宝星光眼）", SRC_SHEEP),
    ("sheep_12", "b9afb3854069dc229cbf6b7e9ea98e51.png", "帽子羊（财神帽）", SRC_SHEEP),
    ("sheep_13", "e2fc01a5f6bd09269f1ad3ffd8c48d47.png", "橘子羊（灯笼与橘子）", SRC_SHEEP),
    ("sheep_14", "f7c46778846236065d9c52363a2ffc5d.png", "金币羊（红围巾金币）", SRC_SHEEP),
    # --- items_01..10 (core set) ---
    ("items_01", "519459d8ab43f9c3bfa074ff615ca9af.png", "金元宝", SRC_ITEMS),
    ("items_02", "8d2e44743b2505af952ff59512a4cf17.png", "粉爱心", SRC_ITEMS),
    ("items_03", "41d5da2ecb1be5005753b46fdc1cbf1e.png", "红火锅", SRC_ITEMS),
    ("items_04", "ff0fb5dfea01a6ff0f5a607629e547e9.png", "福字红包", SRC_ITEMS),
    ("items_05", "1504fe67aa640a458faec1427aedcf19.png", "红灯笼", SRC_ITEMS),
    ("items_06", "031e2dde04fdecb2a1441e394e6bfd33.png", "雪花", SRC_ITEMS),
    ("items_07", "d297edc12ba996b1f1875db52a53958b.png", "雪人", SRC_ITEMS),
    ("items_08", "dc2e753c61667097a1d29ceb82baca77.png", "冒热气饺子", SRC_ITEMS),
    ("items_09", "e46a1b4605ece8d6c30925bc6a8c9a0b.png", "橘子", SRC_ITEMS),
    ("items_10", "6467709ed1e664f5f8809519b12dc81b.png", "鞭炮串", SRC_ITEMS),
    # --- items_11..17 (bonus) ---
    ("items_11", "00d32a3a8d806561d1e3f080670111a0.png", "红包", SRC_ITEMS),
    ("items_12", "4fece7522b59e896ff2110db6070fd5c.png", "红蜡烛", SRC_ITEMS),
    ("items_13", "9d784dd38c074db42f6dc4c1c526ae2c.png", "舞狮头", SRC_ITEMS),
    ("items_14", "4445893631649671644fddcb971043f7.png", "银杏叶", SRC_ITEMS),
    ("items_15", "cfa5f34e49868af0aa73479de529bfa4.png", "蝴蝶结", SRC_ITEMS),
    ("items_16", "e6c71db611afcd02852856dd1a745f3b.png", "星星", SRC_ITEMS),
    ("items_17", "f1dcc88db3c42c880fb8ff9fd89e9f37.png", "梅花", SRC_ITEMS),
]

TOL = 18  # RGB channel tolerance for exterior near-white
PAD = 3   # transparent padding after crop (in output pixels)
WORK = 512


def is_near_white(r, g, b, tol=TOL):
    # near-white + low chroma: protects cream/beige wool, steam, highlights inside outlines
    return (255 - r) <= tol and (255 - g) <= tol and (255 - b) <= tol and (max(r, g, b) - min(r, g, b)) <= tol


def remove_exterior_white(im, tol=TOL):
    """4-connected flood fill from all four borders; only exterior near-white removed."""
    w, h = im.size
    px = im.load()
    removed = bytearray(w * h)
    q = deque()

    def try_push(x, y):
        idx = y * w + x
        if removed[idx]:
            return
        r, g, b, a = px[x, y]
        if a == 0 or is_near_white(r, g, b, tol):
            removed[idx] = 1
            q.append(idx)

    for x in range(w):
        try_push(x, 0)
        try_push(x, h - 1)
    for y in range(h):
        try_push(0, y)
        try_push(w - 1, y)

    while q:
        idx = q.popleft()
        x = idx % w
        y = idx // w
        if x > 0:
            ni = idx - 1
            if not removed[ni]:
                r, g, b, a = px[x - 1, y]
                if a == 0 or is_near_white(r, g, b, tol):
                    removed[ni] = 1
                    q.append(ni)
        if x + 1 < w:
            ni = idx + 1
            if not removed[ni]:
                r, g, b, a = px[x + 1, y]
                if a == 0 or is_near_white(r, g, b, tol):
                    removed[ni] = 1
                    q.append(ni)
        if y > 0:
            ni = idx - w
            if not removed[ni]:
                r, g, b, a = px[x, y - 1]
                if a == 0 or is_near_white(r, g, b, tol):
                    removed[ni] = 1
                    q.append(ni)
        if y + 1 < h:
            ni = idx + w
            if not removed[ni]:
                r, g, b, a = px[x, y + 1]
                if a == 0 or is_near_white(r, g, b, tol):
                    removed[ni] = 1
                    q.append(ni)

    # Apply removal + soften single-pixel white halo that touches removed pixels
    for i in range(w * h):
        if removed[i]:
            x, y = i % w, i // w
            r, g, b, _ = px[x, y]
            px[x, y] = (r, g, b, 0)
    # Alpha crisp (binary) to keep pixel-art edges sharp
    for i in range(w * h):
        x, y = i % w, i // w
        r, g, b, a = px[x, y]
        if a and a < 255:
            px[x, y] = (r, g, b, 255)
    return im


def process(name, src_path):
    im = Image.open(src_path).convert("RGBA")
    # Downsample first (BOX keeps block colors, edges still protected by dark outlines)
    scale = im.width / WORK
    k = max(1, int(round(scale)))
    small = im.resize((im.width // k, im.height // k), Image.Resampling.BOX)
    remove_exterior_white(small, TOL)
    bbox = small.getchannel("A").getbbox()
    if not bbox:
        raise RuntimeError("empty alpha bbox for " + name)
    x0, y0, x1, y1 = bbox
    x0 = max(0, x0 - PAD)
    y0 = max(0, y0 - PAD)
    x1 = min(small.width, x1 + PAD)
    y1 = min(small.height, y1 + PAD)
    cropped = small.crop((x0, y0, x1, y1))
    # Cap to 384px on the long edge with NEAREST to preserve crisp pixels
    if max(cropped.size) > 384:
        s = 384 / max(cropped.size)
        cropped = cropped.resize((max(1, round(cropped.width * s)), max(1, round(cropped.height * s))), Image.Resampling.NEAREST)
    out_path = os.path.join(OUT, name + ".png")
    cropped.save(out_path, "PNG", optimize=True)
    return cropped.size, os.path.getsize(out_path)


def main():
    ok = 0
    for name, fname, label, folder in MAPPING:
        src = os.path.join(folder, fname)
        if not os.path.exists(src):
            print("MISSING:", src)
            continue
        size, nbytes = process(name, src)
        print(f"{name:10s} <- {fname}  {label:24s}  {size[0]}x{size[1]}  {nbytes//1024}KB")
        ok += 1
    print(f"Done: {ok}/{len(MAPPING)}")


if __name__ == "__main__":
    main()
