#!/usr/bin/env python3
# Looks through a screen dump from `uiautomator dump` for the element
# whose text or accessible name (content-desc) matches a pattern, and prints
# the middle of it as "x y", ready for `adb shell input tap`. Exits 1 when
# nothing matches, or when the dump can't be read (a half-written file). Where
# several say the same, a second pattern picks one by its id.
#
#   find-node.py ui.xml '^Play WXPN$'
#   find-node.py ui.xml '^WXPN$' 'app_title$'
#
# The app's page is a WebView, but Android lists its buttons and words in
# the dump like any other screen, so this finds them the same way.
import re
import sys
import xml.etree.ElementTree as ET


def main():
    if len(sys.argv) not in (3, 4):
        print("usage: find-node.py DUMP.xml PATTERN [ID]", file=sys.stderr)
        return 2
    try:
        root = ET.parse(sys.argv[1]).getroot()
    except (ET.ParseError, OSError):
        return 1
    pattern = re.compile(sys.argv[2], re.IGNORECASE)
    an_id = re.compile(sys.argv[3] if len(sys.argv) == 4 else "")
    # Of every match, a button first, then the smallest: a screen's region
    # can carry the same name as its main button ("Listen live"), and its
    # middle is the artwork, not the button.
    found = []
    for node in root.iter("node"):
        names = (node.get("text") or "", node.get("content-desc") or "")
        if not any(pattern.search(name.strip()) for name in names if name):
            continue
        if not an_id.search(node.get("resource-id") or ""):
            continue
        box = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node.get("bounds") or "")
        if not box:
            continue
        x1, y1, x2, y2 = map(int, box.groups())
        # A zero-size match is a screen-reader-only label; keep looking for
        # one that can be tapped.
        if x2 <= x1 or y2 <= y1:
            continue
        button = node.get("class", "").endswith("Button") or node.get("clickable") == "true"
        found.append((not button, (x2 - x1) * (y2 - y1), (x1 + x2) // 2, (y1 + y2) // 2))
    if found:
        _, _, x, y = min(found)
        print(x, y)
        return 0
    return 1


if __name__ == "__main__":
    sys.exit(main())
