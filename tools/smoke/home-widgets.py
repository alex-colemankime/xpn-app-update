#!/usr/bin/env python3
# Gives a simulator's first home screen the app's widgets and its icon, by
# writing them into the layout it keeps (IconState.plist). The simulator has
# to be shut down; it reads the file as it starts. There's no command for
# this, and only a UI test could do it by hand.
#
#   home-widgets.py IconState.plist APP_ID WIDGET_ID KIND SIZE...
#
# SIZE is small, medium or large. The names below are the ones iOS 26 uses.
import json
import plistlib
import sys
import uuid

CELLS = {"small": 4, "medium": 8, "large": 16}
PAGE = 24


def is_widget(icon):
    """One of its own, or a stack of them (kept in "elements")."""
    return isinstance(icon, dict) and "gridSize" in icon


def widget(app, extension, kind, size):
    return {
        "iconType": "custom",
        "elementType": "widget",
        "containerBundleIdentifier": app,
        "bundleIdentifier": extension,
        "widgetIdentifier": kind,
        "gridSize": size,
        "displayIdentifier": str(uuid.uuid4()).upper(),
        "uniqueIdentifier": str(uuid.uuid4()).upper(),
        "allowsSuggestions": False,
        "allowsExternalSuggestions": False,
    }


def main():
    path, app, extension, kind, *sizes = sys.argv[1:]
    with open(path, "rb") as file:
        state = plistlib.load(file)
    icons = [i for page in state["iconLists"] for i in page]
    # Apple's own widgets of one kind (not a stack, which shows a different
    # one each time), to stand beside a small one, which leaves half a row.
    others = [
        i
        for i in icons
        if is_widget(i)
        and i["gridSize"] == "small"
        and i.get("containerBundleIdentifier", app) != app
    ]
    apps = [app] + [i for i in icons if not is_widget(i) and i != app]

    page = []
    room = PAGE
    for size in sizes:
        page.append(widget(app, extension, kind, size))
        room -= CELLS[size]
        if size == "small" and others:
            page.append(others[0])
            room -= CELLS["small"]
    state["iconLists"] = [page + apps[:room]] + ([apps[room:]] if apps[room:] else [])
    with open(path, "wb") as file:
        plistlib.dump(state, file, fmt=plistlib.FMT_BINARY)
    print("the first page now:", json.dumps(state["iconLists"][0], default=repr)[:3000])


if __name__ == "__main__":
    main()
