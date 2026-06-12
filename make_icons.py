"""Generate HaulHQ app icons (192, 512, apple-touch 180)."""
from PIL import Image, ImageDraw

def rounded_rect(draw, xy, r, fill):
    draw.rounded_rectangle(xy, radius=r, fill=fill)

def make_icon(size, path, corner_frac=0.22):
    s = size
    img = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # background: vertical orange gradient on rounded square
    bg = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    bgd = ImageDraw.Draw(bg)
    top = (255, 122, 24)
    bot = (255, 157, 63)
    for y in range(s):
        t = y / s
        col = tuple(int(top[i] + (bot[i] - top[i]) * t) for i in range(3)) + (255,)
        bgd.line([(0, y), (s, y)], fill=col)
    mask = Image.new('L', (s, s), 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle([0, 0, s - 1, s - 1], radius=int(s * corner_frac), fill=255)
    img.paste(bg, (0, 0), mask)

    # white truck glyph (cab + box + wheels), scaled
    u = s / 24.0  # 24-unit grid
    w = max(2, int(1.9 * u))
    white = (255, 255, 255, 255)

    def L(x1, y1, x2, y2):
        d.line([(x1 * u, y1 * u), (x2 * u, y2 * u)], fill=white, width=w)

    # box (trailer/bed)
    d.rounded_rectangle([3.2 * u, 7.4 * u, 13.4 * u, 14.8 * u], radius=int(0.9 * u),
                        outline=white, width=w)
    # cab
    L(13.4, 9.2, 16.6, 9.2)
    L(16.6, 9.2, 19.6, 12.2)
    L(19.6, 12.2, 19.6, 14.8)
    L(13.4, 14.8, 19.6, 14.8)
    # wheels
    r_w = 1.55 * u
    for cx in (7.0, 16.4):
        cy = 16.4
        d.ellipse([cx * u - r_w, cy * u - r_w, cx * u + r_w, cy * u + r_w],
                  outline=white, width=w, fill=None)
    # speed lines
    lw = max(2, int(1.3 * u))
    for i, (x1, x2) in enumerate([(1.0, 2.2), (0.4, 1.8), (1.2, 2.0)]):
        y = 9.0 + i * 2.4
        d.line([(x1 * u, y * u), (x2 * u, y * u)], fill=(255, 255, 255, 210), width=lw)

    img.save(path)
    print('wrote', path)

make_icon(192, 'icon-192.png')
make_icon(512, 'icon-512.png')

# apple-touch-icon: opaque background, no transparency, less rounding (iOS rounds it)
def make_apple(size, path):
    s = size
    img = Image.new('RGB', (s, s), (255, 122, 24))
    d = ImageDraw.Draw(img)
    bot = (255, 157, 63)
    top = (255, 122, 24)
    for y in range(s):
        t = y / s
        col = tuple(int(top[i] + (bot[i] - top[i]) * t) for i in range(3))
        d.line([(0, y), (s, y)], fill=col)
    icon = Image.open('icon-512.png').resize((int(s * 0.92), int(s * 0.92)), Image.LANCZOS)
    img.paste(icon, (int(s * 0.04), int(s * 0.04)), icon)
    img.save(path)
    print('wrote', path)

make_apple(180, 'apple-touch-icon.png')
