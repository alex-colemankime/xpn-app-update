"""The source images @capacitor/assets turns into the launch screens, in
every size (the icon is tools/app-icon.mjs's):

  assets/splash.png           the wordmark on the app's page, light, and
  assets/splash-dark.png      dark, so the launch screen is the page to come

The wordmark, "wxpn" over "88.5", is lifted off the orange of
brand/launch-wordmark.png by unmixing each pixel's color, so its anti-aliased
edges stay smooth, then recolored per theme.

  python3 tools/make-native-assets.py
  npx @capacitor/assets generate --iosProject ios/App --androidProject android \\
    --splashBackgroundColor '#f5f5f3' --splashBackgroundColorDark '#111111'
"""

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets"
ORANGE = (239, 113, 73)  # behind the wordmark
W_ON_ORANGE = (252, 217, 198)  # the lighter "w"
INK_ON_ORANGE = (36, 23, 16)  # "xpn" and "88.5"
# Per theme: the page, the "w" and the ink (--paper, --brand-w and --text in
# styles/base.css; the light "w" is 62% orange over the page).
THEMES = {
    "splash": ((245, 245, 243), (238, 165, 113), (17, 17, 17)),
    "splash-dark": ((17, 17, 17), (234, 116, 33), (240, 240, 237)),
}


def unmix(source):
    """The wordmark as two masks (the "w", and the ink), each pixel's share
    of that color over the orange, from 0 to 1."""
    w_mask = Image.new("L", source.size)
    ink_mask = Image.new("L", source.size)
    wp, ip = w_mask.load(), ink_mask.load()
    px = source.load()

    def share(p, target):
        d = [t - o for t, o in zip(target, ORANGE)]
        v = [c - o for c, o in zip(p, ORANGE)]
        a = sum(x * y for x, y in zip(v, d)) / sum(x * x for x in d)
        return max(0.0, min(1.0, a))

    for y in range(source.height):
        for x in range(source.width):
            p = px[x, y]
            a_w, a_ink = share(p, W_ON_ORANGE), share(p, INK_ON_ORANGE)
            # Each pixel belongs to whichever color it leans toward.
            if a_w >= a_ink:
                wp[x, y] = round(a_w * 255)
            else:
                ip[x, y] = round(a_ink * 255)
    return w_mask, ink_mask


def wordmark(w_mask, ink_mask, w_color, ink_color):
    """The wordmark in two colors on transparency, cropped to itself."""
    mark = Image.new("RGBA", w_mask.size, (0, 0, 0, 0))
    mark.paste(Image.new("RGBA", w_mask.size, w_color + (255,)), mask=w_mask)
    mark.paste(Image.new("RGBA", w_mask.size, ink_color + (255,)), mask=ink_mask)
    return mark.crop(mark.getbbox())


def main():
    OUT.mkdir(exist_ok=True)
    source = Image.open(ROOT / "brand/launch-wordmark.png").convert("RGB")

    # The wordmark, 1000px wide (about a third of a phone's width), in the
    # middle of a 2732px square.
    w_mask, ink_mask = unmix(source)
    for name, (page, w_color, ink_color) in THEMES.items():
        mark = wordmark(w_mask, ink_mask, w_color, ink_color)
        mark = mark.resize((1000, round(mark.height * 1000 / mark.width)), Image.LANCZOS)
        canvas = Image.new("RGBA", (2732, 2732), page + (255,))
        canvas.alpha_composite(mark, ((2732 - mark.width) // 2, (2732 - mark.height) // 2))
        canvas.convert("RGB").save(OUT / f"{name}.png")


if __name__ == "__main__":
    main()
