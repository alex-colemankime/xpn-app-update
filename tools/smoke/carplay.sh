#!/usr/bin/env bash
# Temporary: opens the app in the simulator's CarPlay screen and photographs it.
set -uo pipefail
APP=$1 OUT=$2; mkdir -p "$OUT"; OUT=$(cd "$OUT" && pwd)
exec > >(tee "$OUT/log.txt") 2>&1
UDID=$(xcrun simctl list devices available --json | python3 -c '
import json,re,sys
d=json.load(sys.stdin)["devices"]
for r in sorted((r for r in d if "iOS" in r),key=lambda r:[int(n) for n in re.findall(r"\d+",r.split("iOS")[-1])],reverse=True):
  for x in d[r]:
    if x["name"].startswith("iPhone"): print(x["udid"]); sys.exit()')
defaults write com.apple.iphonesimulator CarPlayExtraOptions -bool YES
xcrun simctl boot "$UDID"; xcrun simctl bootstatus "$UDID" -b >/dev/null
xcrun simctl install "$UDID" "$APP"
open -a Simulator --args -CurrentDeviceUDID "$UDID"; sleep 25
osascript -e 'tell application "System Events" to tell process "Simulator"
set frontmost to true
return name of every menu item of menu 1 of menu bar item "I/O" of menu bar 1
end tell'
osascript -e 'tell application "System Events" to tell process "Simulator"
click menu item "CarPlay" of menu 1 of menu item "External Displays" of menu 1 of menu bar item "I/O" of menu bar 1
end tell'
sleep 25
xcrun simctl io "$UDID" enumerate | head -80
wins() { osascript -e 'tell application "System Events" to tell process "Simulator" to return {name, position, size} of every window'; }
wins; screencapture -x "$OUT/00-mac.png"
car() { xcrun simctl io "$UDID" screenshot --display=external "$OUT/$1.png" || true; screencapture -x "$OUT/$1-mac.png"; }
car 01-home
which cliclick || brew install -q cliclick >/dev/null 2>&1; which cliclick
xcrun simctl launch "$UDID" com.jacobsmedia.WXPN; sleep 15; car 02-launched
[ -f "$(dirname "$0")/carplay-clicks.sh" ] && . "$(dirname "$0")/carplay-clicks.sh"
exit 0
