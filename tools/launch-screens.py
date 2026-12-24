"""The launch screens, until the app's own page is there: WXPN's wordmark,
"wxpn" over "88.5", in the middle of that page's color, light and dark.

  iPhone   one picture that fills the screen, whatever its shape, cut at the
           sides (Assets.xcassets/Splash, LaunchScreen.storyboard)
  Android  the wordmark alone, on nothing; the phone puts it in the middle of
           the color (res/values/styles.xml, AppTheme.NoActionBarLaunch)

The wordmark is lifted off the orange of brand/launch-wordmark.png by unmixing
each pixel's color, so its anti-aliased edges stay smooth, then recolored per
theme. Run it when either changes:

  python3 tools/launch-screens.py
"""

from pathlib import Path

from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parent.parent
IOS = ROOT / "ios/App/App/Assets.xcassets/Splash.imageset"
ANDROID = ROOT / "android/app/src/main/res"

ORANGE = (239, 113, 73)  # behind the wordmark
W_ON_ORANGE = (252, 217, 198)  # the lighter "w"
INK_ON_ORANGE = (36, 23, 16)  # "xpn" and "88.5"
# Per theme: the page, the "w" and the ink (--paper, --brand-w and --text in
# styles/base.css; the light "w" is 62% orange over the page), and what each
# phone calls the theme in a file's or folder's name.
THEMES = [
    ((245, 245, 243), (238, 165, 113), (17, 17, 17), "", ""),
    ((17, 17, 17), (234, 116, 33), (240, 240, 237), "-dark", "-night"),
]

# The iPhone's square is as tall as the tallest screen (an iPad's, 1366pt, at
# 2x), so on a phone the wordmark is a little under half the screen's width.
IOS_SQUARE, IOS_WORDMARK = 2732, 600
# Android's is 288dp, at four pixels to one. Android 12 and later show only
# the middle of it, a circle 192dp across, which the wordmark just fits at
# 176dp wide.
ANDROID_SQUARE, ANDROID_WORDMARK = 288 * 4, 168 * 4


def unmix(source):
    """The wordmark's two shapes (the "w", and the ink) as masks, cropped to
    the whole of it: each pixel's share of that color over the orange."""
    w_mask = Image.new("L", source.size)
    ink_mask = Image.new("L", source.size)
    wp, ip = w_mask.load(), ink_mask.load()
    px = source.load()

    def share(p, target):
        d = [t - o for t, o in zip(target, ORANGE)]
        v = [c - o for c, o in zip(p, ORANGE)]
        a = sum(x * y for x, y in zip(v, d)) / sum(x * x for x in d)
        # The source's own speckle, a shade off either end, is all or nothing.
        return min(255, max(0, round((a - 0.05) / 0.9 * 255)))

    for y in range(source.height):
        for x in range(source.width):
            p = px[x, y]
            a_w, a_ink = share(p, W_ON_ORANGE), share(p, INK_ON_ORANGE)
            # Each pixel belongs to whichever color it leans toward.
            if a_w >= a_ink:
                wp[x, y] = a_w
            else:
                ip[x, y] = a_ink
    box = ImageChops.lighter(w_mask, ink_mask).getbbox()
    return w_mask.crop(box), ink_mask.crop(box)


def centered(masks, colors, width, side, ground):
    """The wordmark, `width` wide, in the middle of a square. The shapes are
    resized and then colored, so each keeps its one color to the very edge."""
    size = (width, round(masks[0].height * width / masks[0].width))
    square = Image.new("RGBA", (side, side), ground)
    for mask, color in zip(masks, colors):
        layer = Image.new("RGBA", size, color)
        layer.putalpha(mask.resize(size, Image.LANCZOS))
        square.alpha_composite(layer, ((side - size[0]) // 2, (side - size[1]) // 2))
    return square


def main():
    masks = unmix(Image.open(ROOT / "brand/launch-wordmark.png").convert("RGB"))
    for page, w_color, ink_color, ios, android in THEMES:
        colors = (w_color, ink_color)
        full = centered(masks, colors, IOS_WORDMARK, IOS_SQUARE, page).convert("RGB")
        for scale in "123":
            full.save(IOS / f"Default@{scale}x~universal~anyany{ios}.png", optimize=True)
        folder = ANDROID / f"drawable{android}-nodpi"
        folder.mkdir(exist_ok=True)
        alone = centered(masks, colors, ANDROID_WORDMARK, ANDROID_SQUARE, (0, 0, 0, 0))
        alone.save(folder / "launch_wordmark.png", optimize=True)


if __name__ == "__main__":
    main()
