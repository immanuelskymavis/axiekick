# Cut every source image in sharks-fighter/src into keyed RGBA frames, pack them
# into one atlas PNG and write src/atlas.json. Needs numpy + pillow.
#   python tools/build_sprites.py            -> src/atlas.png, src/atlas.json, src/stage.jpg
#   python tools/build_sprites.py --preview  -> also writes a labelled preview
import sys, json, os
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(__file__))
from blobs import blobs

ROOT = os.path.join(os.path.dirname(__file__), '..', 'src')
P = lambda n: os.path.join(ROOT, n)
frames = {}   # name -> (PIL RGBA image, anchor_x, anchor_y)

def keyed(img, mask_bg):
    a = np.array(img.convert('RGBA'))
    a[mask_bg(a.astype(int)), 3] = 0
    return Image.fromarray(a)

def trim(img):
    bb = img.getbbox()
    return img.crop(bb) if bb else img

def scale2x(img):
    """Scale2x/EPX: doubles pixel art without blurring its edges."""
    a = np.array(img.convert('RGBA'))
    p = np.pad(a, ((1, 1), (1, 1), (0, 0)), mode='edge')
    E = p[1:-1, 1:-1]; B = p[:-2, 1:-1]; Hh = p[2:, 1:-1]; D = p[1:-1, :-2]; F = p[1:-1, 2:]
    eq = lambda x, y: np.all(x == y, axis=-1)[..., None]
    e0 = np.where(eq(D, B) & ~eq(B, F) & ~eq(D, Hh), D, E)
    e1 = np.where(eq(B, F) & ~eq(B, D) & ~eq(F, Hh), F, E)
    e2 = np.where(eq(D, Hh) & ~eq(D, B) & ~eq(Hh, F), D, E)
    e3 = np.where(eq(Hh, F) & ~eq(D, Hh) & ~eq(B, F), F, E)
    h, w = E.shape[:2]
    out = np.zeros((h * 2, w * 2, 4), np.uint8)
    out[0::2, 0::2] = e0; out[0::2, 1::2] = e1; out[1::2, 0::2] = e2; out[1::2, 1::2] = e3
    return Image.fromarray(out)

def add(name, img, ax=None, ay=None):
    """Anchor defaults to bottom-centre (the feet)."""
    frames[name] = (img, img.width / 2 if ax is None else ax, img.height if ay is None else ay)

# ---------------- Akuma: ripped sheet, purple key ----------------
# The attached sheet is downscaled to ~16x22px frames: too small to read in game, so the
# game draws Akuma in code. Set AKUMA_SHEET=1 to slice it anyway (frame ids below).
if os.environ.get('AKUMA_SHEET'):
    ak = Image.open(P('akuma.webp')).convert('RGB')
    akbg = lambda a: ((abs(a[..., 0] - 128) < 45) & (a[..., 1] < 70) & (a[..., 2] > 190))
    akfringe = lambda a: akbg(a) | ((a[..., 2] - a[..., 1] > 50) & (a[..., 2] > a[..., 0] + 10))
    fg = ~akbg(np.array(ak).astype(int))
    boxes = sorted(blobs(fg, 10, 6, 1))
    AK = {
        'idle': [36, 37, 30, 31], 'walk': [45, 46, 47, 48, 49], 'crouch': [65],
        'jump': [70, 71], 'jab': [99, 100], 'strong': [106, 108], 'kick': [117, 118],
        'sweep': [157, 159], 'jkick': [195], 'fb': [224, 225, 227],
        'dp': [247, 245, '241a', '241b', 242], 'hit': [553, 554], 'ko': [562, 567, 571],
        'block': [541], 'cblock': [546], 'win': [409], 'tele': [505, 506], 'shun': [513],
        'proj': [211, 214],
    }
    akk = keyed(ak, akfringe)
    for anim, ids in AK.items():
        for i, fid in enumerate(ids):
            half = None
            if isinstance(fid, str):
                fid, half = int(fid[:-1]), fid[-1]
            y0, x0, y1, x1 = boxes[fid]
            if half == 'a': x1 = (x0 + x1) // 2
            if half == 'b': x0 = (x0 + x1) // 2
            im = scale2x(scale2x(trim(akk.crop((x0, y0, x1, y1)))))
            if anim == 'proj':
                add(f'ak_{anim}{i}', im, im.width / 2, im.height / 2)
            else:
                add(f'ak_{anim}{i}', im)

# ---------------- Lightweight: cut-out puppet from the can art ----------------
lw = Image.open(P('lightweight.webp')).convert('RGB').crop((30, 480, 545, 990))
lwbg = lambda a: ((a[..., 1] - a[..., 0] > 12) & (a[..., 1] - a[..., 2] > 4)) | (
    (a[..., 0] > 245) & (a[..., 1] > 245) & (a[..., 2] > 245) & False)
lwk = keyed(lw, lwbg)
# the can's edge highlight on the far right is not part of him
arr = np.array(lwk); arr[:, 492:, 3] = 0; arr[:, :9, 3] = 0; arr[:14, 300:, 3] = 0; lwk = Image.fromarray(arr)
# drop specks (the can's printed edge): keep only alpha blobs bigger than 400px
al = np.array(lwk)[..., 3] > 0
keep = np.zeros_like(al)
for (y0, x0, y1, x1) in blobs(al, 1, 1, 0):
    sub = al[y0:y1, x0:x1]
    if sub.sum() > 400: keep[y0:y1, x0:x1] |= sub
arr = np.array(lwk); arr[~keep, 3] = 0; lwk = Image.fromarray(arr)
S = 0.42  # downscale: 510px tall art -> ~214px fighter
def lwpart(box, pivot):
    im = lwk.crop(box)
    w, h = im.size
    im = im.resize((max(1, round(w * S)), max(1, round(h * S))), Image.LANCZOS)
    return im, (pivot[0] - box[0]) * S, (pivot[1] - box[1]) * S
HIP_Y = 285
# upper body + barbell (everything above the hip line), pivot at the belt middle
up, ax, ay = lwpart((0, 0, 492, HIP_Y + 18), (245, HIP_Y))
add('lw_upper', up, ax, ay)
# legs (shorts drawn over the joint by the upper piece), pivot at each hip
ll, ax, ay = lwpart((140, HIP_Y - 30, 246, 510), (205, HIP_Y))
add('lw_legB', ll, ax, ay)   # screen-left leg = back leg (he faces right)
lr, ax, ay = lwpart((243, HIP_Y - 30, 340, 510), (280, HIP_Y))
add('lw_legF', lr, ax, ay)
# the right-hand weight plate: thrown as the fireball
pl = trim(lwk.crop((432, 25, 492, 190)))
pl = pl.resize((round(pl.width * S), round(pl.height * S)), Image.LANCZOS)
add('lw_plate', pl, pl.width / 2, pl.height / 2)
# head only, for the VS screen portrait
hd = trim(lwk.crop((185, 0, 285, 100)))
add('lw_head', hd, hd.width / 2, hd.height / 2)

# ---------------- Chicken: 3x3 sheet, maroon key; side view faces left -> flip ----------------
ch = Image.open(P('chicken.png')).convert('RGB')
chbg = lambda a: (abs(a[..., 0] - 64) < 14) & (abs(a[..., 1] - 11) < 14) & (abs(a[..., 2] - 21) < 14)
chk = keyed(ch, chbg)
for r, name in enumerate(['idle', 'walk', 'sit']):
    for c, view in enumerate(['side', 'back', 'front']):
        im = trim(chk.crop((c * 256, r * 256, c * 256 + 256, r * 256 + 256)))
        # drop the loose dust pixels in the bottom row: keep the biggest blob only
        if view == 'side':
            im = im.transpose(Image.FLIP_LEFT_RIGHT)
        im = im.resize((round(im.width * 0.62), round(im.height * 0.62)), Image.NEAREST)
        add(f'ch_{name}_{view}', im)

# ---------------- Sharks logo: already RGBA; shark faces left -> flip ----------------
sh = trim(Image.open(P('sharks.png')).convert('RGBA'))
sh = sh.resize((round(sh.width * 0.42), round(sh.height * 0.42)), Image.LANCZOS)
add('sh_logo', sh, sh.width / 2, sh.height / 2)
shT = trim(Image.open(P('sharks.png')).convert('RGBA'))
shT = shT.resize((round(shT.width * 0.62), round(shT.height * 0.62)), Image.LANCZOS)
add('sh_title', shT, shT.width / 2, shT.height / 2)

# ---------------- Boneshaker can: white key via flood from the edges ----------------
bs = Image.open(P('boneshaker.png')).convert('RGB')
a = np.array(bs).astype(int)
white = (a[..., 0] > 236) & (a[..., 1] > 236) & (a[..., 2] > 236)
# flood fill from the border so the can's own highlights survive
bg = np.zeros_like(white)
from collections import deque
q = deque()
H, W = white.shape
for x in range(W):
    for y in (0, H - 1):
        if white[y, x]: bg[y, x] = True; q.append((y, x))
for y in range(H):
    for x in (0, W - 1):
        if white[y, x] and not bg[y, x]: bg[y, x] = True; q.append((y, x))
while q:
    y, x = q.popleft()
    for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
        if 0 <= ny < H and 0 <= nx < W and white[ny, nx] and not bg[ny, nx]:
            bg[ny, nx] = True; q.append((ny, nx))
bsa = np.array(bs.convert('RGBA')); bsa[bg, 3] = 0
can = trim(Image.fromarray(bsa))
can = can.resize((round(can.width * 0.24), round(can.height * 0.24)), Image.LANCZOS)
add('bs_can', can)

# ---------------- Lightweight's own can, for his pop-out entrance ----------------
lc = Image.open(P('lightweight.webp')).convert('RGB')
a2 = np.array(lc).astype(int)
wh = (a2[..., 0] > 240) & (a2[..., 1] > 240) & (a2[..., 2] > 240)
bg2 = np.zeros_like(wh); q = deque(); H2, W2 = wh.shape
for x in range(W2):
    for y in (0, H2 - 1):
        if wh[y, x]: bg2[y, x] = True; q.append((y, x))
for y in range(H2):
    for x in (0, W2 - 1):
        if wh[y, x] and not bg2[y, x]: bg2[y, x] = True; q.append((y, x))
while q:
    y, x = q.popleft()
    for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
        if 0 <= ny < H2 and 0 <= nx < W2 and wh[ny, nx] and not bg2[ny, nx]:
            bg2[ny, nx] = True; q.append((ny, nx))
lca = np.array(lc.convert('RGBA')); lca[bg2, 3] = 0
lcan = trim(Image.fromarray(lca))
lcan = lcan.resize((round(lcan.width * 0.2), round(lcan.height * 0.2)), Image.LANCZOS)
add('lw_can', lcan)

# ---------------- pack (simple shelf packer) ----------------
items = sorted(frames.items(), key=lambda kv: -kv[1][0].height)
AW = 1024
x = y = shelf = 0
pos = {}
for name, (im, ax, ay) in items:
    if x + im.width + 2 > AW:
        x = 0; y += shelf + 2; shelf = 0
    pos[name] = (x, y)
    x += im.width + 2; shelf = max(shelf, im.height)
AH = y + shelf
atlas = Image.new('RGBA', (AW, AH), (0, 0, 0, 0))
meta = {}
for name, (im, ax, ay) in items:
    px, py = pos[name]
    atlas.paste(im, (px, py))
    meta[name] = [px, py, im.width, im.height, round(ax, 1), round(ay, 1)]
atlas.save(P('atlas.png'), optimize=True)
json.dump(meta, open(P('atlas.json'), 'w'), separators=(',', ':'))

# ---------------- stage photo ----------------
bar = Image.open(P('bar.webp')).convert('RGB')
bar.crop((0, 210, 1120, 840)).save(P('stage.jpg'), quality=80)

print(f'{len(meta)} frames, atlas {AW}x{AH}, {os.path.getsize(P("atlas.png"))//1024} KB, '
      f'stage {os.path.getsize(P("stage.jpg"))//1024} KB')

if '--preview' in sys.argv:
    out = sys.argv[sys.argv.index('--preview') + 1]
    pv = Image.new('RGBA', (AW * 2, AH * 2), (40, 40, 60, 255))
    pv.alpha_composite(atlas.resize((AW * 2, AH * 2), Image.NEAREST))
    d = ImageDraw.Draw(pv)
    for name, (px, py, w, h, ax, ay) in meta.items():
        d.rectangle([px * 2, py * 2, (px + w) * 2, (py + h) * 2], outline=(0, 255, 0))
        d.text((px * 2 + 2, py * 2 + 2), name, fill=(255, 255, 0))
    pv.save(out)
