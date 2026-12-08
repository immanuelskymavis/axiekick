# Tiny connected-component helper (no scipy): returns bounding boxes of foreground blobs.
import numpy as np
from collections import deque
def blobs(fg, min_h=8, min_w=4, gap=1):
    H,W = fg.shape
    if gap:
        g = fg.copy()
        for dy in range(-gap,gap+1):
            for dx in range(-gap,gap+1):
                g |= np.roll(np.roll(fg,dy,0),dx,1)
        fg = g
    seen = np.zeros_like(fg, bool)
    out=[]
    ys,xs = np.nonzero(fg)
    for sy,sx in zip(ys,xs):
        if seen[sy,sx]: continue
        q=deque([(sy,sx)]); seen[sy,sx]=True
        y0=y1=sy; x0=x1=sx
        while q:
            y,x=q.popleft()
            y0=min(y0,y);y1=max(y1,y);x0=min(x0,x);x1=max(x1,x)
            for ny,nx in ((y+1,x),(y-1,x),(y,x+1),(y,x-1)):
                if 0<=ny<H and 0<=nx<W and fg[ny,nx] and not seen[ny,nx]:
                    seen[ny,nx]=True; q.append((ny,nx))
        if y1-y0+1>=min_h and x1-x0+1>=min_w: out.append((int(y0),int(x0),int(y1)+1,int(x1)+1))
    return out
