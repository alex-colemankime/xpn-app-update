#!/usr/bin/env python3
# Gives a simulator's first home screen the app's widgets, by writing them
# into the layout it keeps (IconState.plist). The simulator has to be shut
# down; it reads the file as it starts. There's no command for this, and only
# a UI test could do it by hand.
#
#   home-widgets.py IconState.plist APP_ID WIDGET_ID KIND SIZE...
#
# SIZE is small, medium or large. Prints a widget as the file has it.
import copy
import json
import plistlib
import sys
import uuid

CELLS = {"small": 4, "medium": 8, "large": 16}
PAGE = 24


def is_widget(icon):
    return isinstance(icon, dict) and any(
        isinstance(e, dict) and e.get("elementType") == "widget" for e in icon.get("elements", [])
    )


def new_id():
    return str(uuid.uuid4()).upper()


def main():
    path, app, extension, kind, *sizes = sys.argv[1:]
    with open(path, "rb") as file:
        state = plistlib.load(file)
    pages = state["iconLists"]
    others = [i for page in pages for i in page if is_widget(i)]
    others = [i for i in others if i["elements"][0].get("containerBundleIdentifier") != app]
    apps = [i for page in pages for i in page if not is_widget(i)]

    # Like one that's there already, if there is one, for whatever else this
    # iOS keeps about a widget.
    model = copy.deepcopy(others[0]) if others else {"iconType": "custom", "elements": [{}]}
    element = {
        key: value
        for key, value in model["elements"][0].items()
        if key not in ("intent", "configuration", "displayName")
    }
    print("a widget in the layout before:", json.dumps(model, default=repr)[:1500])

    page = []
    room = PAGE
    for size in sizes:
        ours = copy.deepcopy(model)
        ours["gridSize"] = size
        ours["uniqueIdentifier"] = new_id()
        ours["elements"] = [
            {
                **element,
                "elementType": "widget",
                "containerBundleIdentifier": app,
                "extensionBundleIdentifier": extension,
                "widgetIdentifier": kind,
                "kind": kind,
                "uniqueIdentifier": new_id(),
            }
        ]
        page.append(ours)
        room -= CELLS[size]
        # A small one leaves half a row: one of Apple's own fills it.
        if size == "small":
            page += others[:1]
            room -= 4 * len(others[:1])
    state["iconLists"] = [page + apps[:room]] + ([apps[room:]] if apps[room:] else [])
    with open(path, "wb") as file:
        plistlib.dump(state, file, fmt=plistlib.FMT_BINARY)
    print("the first page now:", json.dumps(state["iconLists"][0], default=repr)[:3000])


if __name__ == "__main__":
    main()
