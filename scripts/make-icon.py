import sys, math
from PIL import Image, ImageDraw, ImageFilter, ImageChops

out = sys.argv[1]
S = 4096  # supersample, downscale to 1024
W = S

def lerp(a, b, t): return tuple(int(a[i] + (b[i]-a[i])*t) for i in range(len(a)))

def diag_gradient(size, c1, c2, c3):
    """lilac -> pink -> peach along the diagonal."""
    g = Image.new('RGBA', (size, size))
    px = []
    small = 256
    gs = Image.new('RGBA', (small, small))
    p = gs.load()
    for y in range(small):
        for x in range(small):
            t = ((x/small - 0.22)*0.85 + (y/small - 0.30)*0.55) / 0.62
            t = max(0, min(1, t))
            c = lerp(c1, c2, t/0.55) if t < 0.55 else lerp(c2, c3, (t-0.55)/0.45)
            p[x, y] = c + (255,)
    return gs.resize((size, size), Image.BICUBIC)

LILAC = (182, 156, 255)
PINK = (227, 166, 217)
PEACH = (255, 179, 138)

# ── background tile ──
img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
inset = int(S * 0.055)
radius = int(S * 0.225)
tile_mask = Image.new('L', (S, S), 0)
ImageDraw.Draw(tile_mask).rounded_rectangle([inset, inset, S-inset, S-inset], radius=radius, fill=255)

bg = Image.new('RGBA', (S, S))
bp = Image.new('RGBA', (2, 256))
for y in range(256):
    c = lerp((34, 24, 56), (11, 9, 18), y/255)
    bp.putpixel((0, y), c + (255,)); bp.putpixel((1, y), c + (255,))
bg = bp.resize((S, S), Image.BICUBIC)

# soft glow behind the moon
cx, cy = int(S*0.43), int(S*0.52)
glow = Image.new('L', (S, S), 0)
r = int(S*0.36)
ImageDraw.Draw(glow).ellipse([cx-r, cy-r, cx+r, cy+r], fill=110)
glow = glow.filter(ImageFilter.GaussianBlur(S*0.09))
glow_col = Image.new('RGBA', (S, S), LILAC + (255,))
bg = Image.composite(glow_col, bg, glow.point(lambda v: int(v*0.55)))

# subtle top highlight edge
img.paste(bg, (0, 0), tile_mask)
edge = Image.new('L', (S, S), 0)
ImageDraw.Draw(edge).rounded_rectangle([inset, inset, S-inset, S-inset], radius=radius, outline=255, width=int(S*0.006))
edge_fade = Image.new('L', (S, S))
ep = Image.new('L', (1, 256))
for y in range(256): ep.putpixel((0, y), int(70 * max(0, 1 - y/140)))
edge_fade = ep.resize((S, S), Image.BICUBIC)
edge = ImageChops.multiply(edge, edge_fade)
img = Image.composite(Image.new('RGBA', (S, S), (255, 255, 255, 255)), img, edge)

grad = diag_gradient(S, LILAC, PINK, PEACH)

# ── crescent moon ──
mr = int(S*0.215)
moon = Image.new('L', (S, S), 0)
d = ImageDraw.Draw(moon)
d.ellipse([cx-mr, cy-mr, cx+mr, cy+mr], fill=255)
ox, oy, orr = cx + int(S*0.105), cy - int(S*0.075), int(S*0.185)
d.ellipse([ox-orr, oy-orr, ox+orr, oy+orr], fill=0)

# moon glow
mg = moon.filter(ImageFilter.GaussianBlur(S*0.03)).point(lambda v: int(v*0.5))
img = Image.composite(Image.new('RGBA', (S, S), PINK + (255,)), img, mg)
img = Image.composite(grad, img, moon)

# ── reverb ripples (arcs opening to the right) ──
def arc_mask(radius, width, start, end):
    m = Image.new('L', (S, S), 0)
    ImageDraw.Draw(m).arc([cx-radius, cy-radius, cx+radius, cy+radius], start, end, fill=255, width=width)
    # round caps
    dd = ImageDraw.Draw(m)
    for ang in (start, end):
        a = math.radians(ang)
        rr = radius - width/2
        px, py = cx + rr*math.cos(a), cy + rr*math.sin(a)
        dd.ellipse([px-width/2, py-width/2, px+width/2, py+width/2], fill=255)
    return m

for radius, width, alpha, span in [
    (0.300, 0.040, 1.00, 38),
    (0.375, 0.034, 0.62, 33),
    (0.445, 0.028, 0.32, 28),
]:
    m = arc_mask(int(S*radius), int(S*width), -span - 12, span - 12)
    m = ImageChops.multiply(m, tile_mask)
    img = Image.composite(grad, img, m.point(lambda v, a=alpha: int(v*a)))

img = img.resize((1024, 1024), Image.LANCZOS)
img.save(out)
print('ok', out)
