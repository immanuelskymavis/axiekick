# Key the purple Akuma sheet, find sprite blobs, write a numbered contact sheet.
import sys, json
from PIL import Image, ImageDraw
import numpy as np
sys.path.insert(0, __file__.rsplit('/',1)[0])
from blobs import blobs
src, out = sys.argv[1], sys.argv[2]
im = np.array(Image.open(src).convert('RGB')).astype(int)
r,g,b = im[...,0],im[...,1],im[...,2]
fg = ~((abs(r-128)<45)&(g<70)&(b>190))
res = sorted(blobs(fg, 10, 6, 1))
json.dump(res, open(out+'.json','w'))
H,W=fg.shape; S=3
big = Image.open(src).convert('RGB').resize((W*S,H*S), Image.NEAREST)
d = ImageDraw.Draw(big)
for k,(y0,x0,y1,x1) in enumerate(res):
    d.rectangle([x0*S,y0*S,x1*S,y1*S], outline=(0,255,0))
    d.text((x0*S+1,y0*S+1), str(k), fill=(255,255,0))
for i in range(0, H*S, 750):
    big.crop((0,i,W*S,min(H*S,i+750))).save(f'{out}_{i//750:02d}.png')
print(len(res))
