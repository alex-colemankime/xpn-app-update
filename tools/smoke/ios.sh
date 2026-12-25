#!/usr/bin/env bash
# Smoke test for the iPhone app in Xcode's simulator (native-smoke.yml runs
# it on the Mac after the simulator build). The simulator can't tap the
# screen without a UI test target, so this checks what can be seen from
# outside:
#   1. the build carries the widget (PlugIns/*.appex) and declares the
#      CarPlay scene and background audio in its Info.plist;
#   2. the app opens, its page loads, and it is still running 30 seconds on;
#   3. it survives going to the background (Settings in front) and coming
#      back, and a second, cold start;
#   4. the clock can be read, on nothing paler than the page: in the dark
#      theme, and over a video's black in the light one;
#   5. held sideways, nothing is under the camera, at either end;
#   6. the app hands its widgets the song, and they draw on the home screen;
#   7. no crash report, uncaught exception or Swift fatal error.
# A crash, or the app's process dying, fails the run. Trouble with the home
# screen in part 6 is a warning: its layout is the simulator's own file.
#
#   tools/smoke/ios.sh path/to/App.app [output folder]
#
# The output folder gets the app's console output, the simulator's log for
# the app, screenshots, any crash reports and summary.txt. Written for the
# bash that comes with macOS (3.2), so no newer features.

set -uo pipefail

APP=${1:?usage: ios.sh App.app [OUT]}
OUT=${2:-smoke-out/ios}
mkdir -p "$OUT"
# Absolute: the simulator writes the app's console to these paths itself,
# and a relative one lands on its read-only root ("Launchd job spawn
# failed", POSIX error 30), so the app never opens.
OUT=$(cd "$OUT" && pwd)
HERE=$(cd "$(dirname "$0")" && pwd)
: >"$OUT/failures.txt"
: >"$OUT/warnings.txt"
: >"$OUT/notes.txt"

fail() {
  echo "::error::iOS: $*"
  echo "$*" >>"$OUT/failures.txt"
}
warn() {
  echo "::warning::iOS: $*"
  echo "$*" >>"$OUT/warnings.txt"
}
note() {
  echo "  $*"
  echo "$*" >>"$OUT/notes.txt"
}
step() { echo "== $*"; }

# Runs a command with a time limit (macOS has no `timeout`).
limit() {
  local secs=$1
  shift
  "$@" &
  local pid=$!
  # Kept off the output, so a pipe from this ends when the command does.
  (sleep "$secs" && kill "$pid" 2>/dev/null) </dev/null >/dev/null 2>&1 &
  local watchdog=$!
  wait "$pid"
  local status=$?
  kill "$watchdog" 2>/dev/null
  wait "$watchdog" 2>/dev/null
  return $status
}

plist() { /usr/libexec/PlistBuddy -c "Print :$2" "$1" 2>/dev/null; }

# Takes a picture and leaves its path in $picture. A slow runner's simulator
# can take longer than the time limit over one, so it gets a second try.
shot_n=0
picture=
shot() {
  shot_n=$((shot_n + 1))
  picture=$(printf "%s/%02d-%s.png" "$OUT" "$shot_n" "$1")
  for _ in 1 2; do
    limit 30 xcrun simctl io "$UDID" screenshot "$picture" >/dev/null 2>&1 && return
    rm -f "$picture"
  done
  warn "$1: the simulator gave no picture"
  return 1
}

alive() { [ -n "${1:-}" ] && kill -0 "$1" 2>/dev/null; }

# The lightest a picture gets in a box, 0 (black) to 255. The box is given as
# shares of its width and height: left, top, right, bottom.
lightest() {
  rm -f "$OUT/.picture.bmp"
  sips -s format bmp "$1" --out "$OUT/.picture.bmp" >/dev/null 2>&1
  python3 -I -c '
import struct, sys
data = open(sys.argv[1], "rb").read()
start, width, height, bits = (struct.unpack_from(f, data, at)[0] for f, at in (("<I", 10), ("<i", 18), ("<i", 22), ("<H", 28)))
left, top, right, bottom = (int(float(share) * side) for share, side in zip(sys.argv[2:], (width, abs(height)) * 2))
best = 0
for y in range(top, bottom + 1):
    row = y if height < 0 else height - 1 - y  # rows usually run from the bottom
    at = start + row * ((width * bits + 31) // 32 * 4)
    for x in range(left, right + 1):
        best = max(best, *data[at + x * bits // 8 : at + x * bits // 8 + 3])
print(best)
' "$OUT/.picture.bmp" "$2" "$3" "$4" "$5"
}

# Writes to the page's localStorage, as Settings would; the app must be
# closed. (WebKit keeps the values as UTF-16.)
store_item() {
  local value db kept=1
  value=$(printf '%s' "$2" | iconv -f UTF-8 -t UTF-16LE | xxd -p | tr -d '\n')
  while read -r db; do
    sqlite3 "$db" "INSERT OR REPLACE INTO ItemTable (key, value) VALUES ('$1', x'$value');" && kept=0
  done < <(find "$(xcrun simctl get_app_container "$UDID" "$BUNDLE" data)" -name localstorage.sqlite3)
  return $kept
}

# Opens the app; prints its process id. (`simctl launch` prints
# "com.jacobsmedia.WXPN: 12345"; on an app already running it brings it to the
# front and prints the same id.) Each launch's console output goes in its
# own console-N files.
launches=0
# The app's output reaches its file line by line, not when the app ends.
export SIMCTL_CHILD_NSUnbufferedIO=YES
launch() {
  launches=$((launches + 1))
  local pid
  pid=$(limit 60 xcrun simctl launch --stdout="$OUT/console-$launches.txt" \
    --stderr="$OUT/console-$launches-err.txt" "$UDID" "$BUNDLE" 2>>"$OUT/simctl.txt" |
    sed -n 's/.*: *\([0-9][0-9]*\)$/\1/p' | tail -1)
  # Refused: what SpringBoard and the launch services said, for the reason.
  if [ -z "$pid" ]; then
    limit 60 xcrun simctl spawn "$UDID" log show --last 45s --style compact \
      --predicate '(process == "SpringBoard" OR process == "runningboardd" OR process == "launchd_sim" OR process == "amfid" OR process == "CoreSimulatorBridge") AND (eventMessage CONTAINS[c] "denied" OR eventMessage CONTAINS[c] "launch" OR eventMessage CONTAINS[c] "wxpn")' \
      >>"$OUT/launch-refused.txt" 2>&1 || true
  fi
  echo "$pid"
}

summary() {
  {
    if [ -s "$OUT/failures.txt" ]; then echo "iOS smoke test: FAILED"; else echo "iOS smoke test: passed"; fi
    sed 's/^/FAIL: /' "$OUT/failures.txt"
    sed 's/^/warning: /' "$OUT/warnings.txt"
    sed 's/^/- /' "$OUT/notes.txt"
  } >"$OUT/summary.txt"
  cat "$OUT/summary.txt"
  if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
    {
      echo '```'
      cat "$OUT/summary.txt"
      echo '```'
    } >>"$GITHUB_STEP_SUMMARY"
  fi
}

# --- 1. What's in the build ----------------------------------------------

step "Checking the build"
INFO="$APP/Info.plist"
if [ ! -f "$INFO" ]; then
  fail "no app at $APP"
  summary
  exit 1
fi
BUNDLE=$(plist "$INFO" CFBundleIdentifier)
EXE=$(plist "$INFO" CFBundleExecutable)
note "app $BUNDLE ($EXE), version $(plist "$INFO" CFBundleShortVersionString) ($(plist "$INFO" CFBundleVersion))"
# Xcode makes the icon from App/AppIcon.icon. This picture is the plain one it
# adds for iPhones before iOS 26.
icon=$(find "$APP" -maxdepth 1 -name 'AppIcon60x60*.png' | sort | tail -1)
if [ -n "$icon" ] && sips -s format png "$icon" --out "$OUT/icon-before-ios-26.png" >/dev/null 2>&1; then
  note "the app has its icon"
else
  fail "the build has no app icon"
fi
# And its other colors, by the names AppIconPlugin.swift asks for.
missing=
# shellcheck disable=SC2016 # JavaScript, not an expansion
while read -r name; do
  [ -n "$(plist "$INFO" "CFBundleIcons:CFBundlePrimaryIcon:CFBundleIconName")" ] &&
    [ -n "$(plist "$INFO" "CFBundleIcons:CFBundleAlternateIcons:$name:CFBundleIconName")" ] || missing="$missing $name"
done < <(cd "$HERE/../.." && node --input-type=module -e '
  import { APP_ICONS } from "./app-icons.js";
  for (const { id } of APP_ICONS.slice(1)) console.log(`AppIcon-${id}`);
')
if [ -z "$missing" ]; then note "every color of the icon is in the build"; else fail "the build lacks these icons:$missing"; fi

widget_found=0
widget_id=
for appex in "$APP"/PlugIns/*.appex; do
  [ -d "$appex" ] || continue
  point=$(plist "$appex/Info.plist" NSExtension:NSExtensionPointIdentifier)
  id=$(plist "$appex/Info.plist" CFBundleIdentifier)
  note "extension $(basename "$appex"): $id, $point"
  if [ "$point" = "com.apple.widgetkit-extension" ]; then
    widget_found=1
    widget_id=$id
    case "$id" in
      "$BUNDLE".*) ;;
      *) fail "the widget's bundle id ($id) isn't under the app's ($BUNDLE); iOS won't install it" ;;
    esac
  fi
done
[ "$widget_found" = 1 ] || fail "no widget extension in App.app/PlugIns: the home screen widget is missing"

SCENES=UIApplicationSceneManifest:UISceneConfigurations
car_class=$(plist "$INFO" "$SCENES:CPTemplateApplicationSceneSessionRoleApplication:0:UISceneClassName")
car_delegate=$(plist "$INFO" "$SCENES:CPTemplateApplicationSceneSessionRoleApplication:0:UISceneDelegateClassName")
if [ "$car_class" = "CPTemplateApplicationScene" ] && [ -n "$car_delegate" ]; then
  note "CarPlay scene declared ($car_delegate)"
  # The delegate is named "App.CarPlaySceneDelegate"; a "$(...)" left in it
  # means the build didn't fill in the module name, and CarPlay would find
  # no class.
  # shellcheck disable=SC2016 # a literal "$(", not an expansion
  case "$car_delegate" in *'$('*) fail "the CarPlay scene's delegate wasn't filled in: $car_delegate" ;; esac
else
  fail "no CarPlay scene (CPTemplateApplicationScene) in Info.plist"
fi
phone_delegate=$(plist "$INFO" "$SCENES:UIWindowSceneSessionRoleApplication:0:UISceneDelegateClassName")
[ -n "$phone_delegate" ] || fail "no phone scene in Info.plist"
if grep -qx '[[:space:]]*audio' <<<"$(plist "$INFO" UIBackgroundModes)"; then
  note "background audio declared"
else
  fail "UIBackgroundModes has no audio: the station would stop when the phone locks"
fi

# --- A simulator ----------------------------------------------------------

step "Starting a simulator"
# The newest iOS the runner has, and an iPhone on it.
UDID=$(xcrun simctl list devices available --json | python3 -I -c '
import json, re, sys
devices = json.load(sys.stdin)["devices"]
def version(runtime):
    return [int(n) for n in re.findall(r"\d+", runtime.split("iOS")[-1])]
for runtime in sorted((r for r in devices if "iOS" in r), key=version, reverse=True):
    for d in devices[runtime]:
        if d["name"].startswith("iPhone") and d.get("isAvailable", True):
            print(d["udid"], runtime.rsplit(".", 1)[-1], d["name"], sep="\t")
            sys.exit(0)
' | head -1)
if [ -z "$UDID" ]; then
  fail "no iPhone simulator available on this runner"
  summary
  exit 1
fi
note "simulator: $(echo "$UDID" | cut -f3) on $(echo "$UDID" | cut -f2)"
UDID=$(echo "$UDID" | cut -f1)
# A runner's simulator sometimes fails to come up the first time: shut it
# down and try once more before calling it.
booted=0
for _ in 1 2; do
  limit 60 xcrun simctl boot "$UDID" 2>/dev/null
  if limit 300 xcrun simctl bootstatus "$UDID" -b >/dev/null; then
    booted=1
    break
  fi
  limit 60 xcrun simctl shutdown "$UDID" 2>/dev/null
done
if ((booted == 0)); then
  fail "the simulator didn't boot"
  summary
  exit 1
fi

# Crash reports newer than this file are this run's.
touch "$OUT/.start"
xcrun simctl spawn "$UDID" log stream --level debug --style compact \
  --predicate "process == \"$EXE\" OR process == \"ReportCrash\"" \
  >"$OUT/device.log" 2>&1 &
log_pid=$!
trap 'kill $log_pid 2>/dev/null' EXIT

step "Installing the app"
if ! limit 120 xcrun simctl install "$UDID" "$APP"; then
  fail "the app didn't install"
  summary
  exit 1
fi

# --- 2. Open and wait ----------------------------------------------------

step "Opening the app"
# A slow runner's simulator can take minutes to open its first app, so that
# gets more tries. An app that can't open fails them all, and one that
# crashed on the first leaves a report (part 6).
for _ in 1 2 3 4 5; do
  launch >"$OUT/.pid"
  pid=$(cat "$OUT/.pid")
  [ -n "$pid" ] && break
done
if [ -z "$pid" ]; then
  fail "the app didn't open (see simctl.txt)"
else
  note "app process $pid"
fi
shot opening # the launch screen, unless the page was quicker
sleep 10
shot launch
# Capacitor writes "WebView loaded" once the page has loaded.
loaded=0
for _ in $(seq 1 20); do
  if grep -q "WebView loaded" "$OUT"/console-*.txt "$OUT/device.log" 2>/dev/null; then
    loaded=1
    break
  fi
  sleep 3
done
if [ "$loaded" = 1 ]; then note "the page loaded"; else warn "didn't see \"WebView loaded\" in the console within a minute"; fi
sleep 20
shot after-30s
if alive "$pid"; then note "still running after 30 seconds"; else fail "the app wasn't running 30 seconds after opening"; fi

# --- 3. Background, back, and a cold start -------------------------------

step "To the background and back"
limit 60 xcrun simctl launch "$UDID" com.apple.Preferences >/dev/null 2>&1
sleep 15
shot background
alive "$pid" || fail "the app's process ended in the background"
launch >"$OUT/.pid"
again=$(cat "$OUT/.pid")
sleep 8
shot back
if [ -n "$pid" ] && [ -n "$again" ] && [ "$again" != "$pid" ]; then
  fail "the app started afresh on coming back (process $pid, now $again): it died while away"
fi
pid=${again:-$pid}
if alive "$pid"; then note "came back to the front"; else fail "the app wasn't running after coming back"; fi

step "Closing it and opening it again"
limit 30 xcrun simctl terminate "$UDID" "$BUNDLE" >/dev/null 2>&1
sleep 3
launch >"$OUT/.pid"
pid=$(cat "$OUT/.pid")
sleep 20
shot cold-start
if alive "$pid"; then note "a second start ran 20 seconds"; else fail "the app wasn't running 20 seconds after a second start"; fi

# --- 4. The clock --------------------------------------------------------

# Opens the app afresh, in one theme on a light or dark phone, and takes its
# picture.
picture_in() { # name, the app's theme, the phone's
  limit 30 xcrun simctl terminate "$UDID" "$BUNDLE" >/dev/null 2>&1
  limit 30 xcrun simctl ui "$UDID" appearance "$3" >/dev/null 2>&1
  sleep 4
  if ! { store_item xpn.appearance "\"$2\"" && store_item xpn.onboarded true; }; then
    warn "$1: couldn't set the app's theme, so this wasn't checked"
    return 1
  fi
  launch >"$OUT/.pid"
  if [ -z "$(cat "$OUT/.pid")" ]; then
    warn "$1: the app didn't open, so this wasn't checked"
    return 1
  fi
  sleep 15
  shot "$1"
}

# A changed copy of the app takes the app's place on the phone.
install_copy() {
  codesign --force --sign - --timestamp=none "$1" 2>>"$OUT/simctl.txt" &&
    limit 120 xcrun simctl install "$UDID" "$1"
}

# iOS writes the clock over the page, on a shade of its own. Where the page
# should be dark at a height (a share of the picture's), looks at both.
clock_over_dark() { # name, the app's theme, the phone's, the height
  local dark shade clock
  picture_in "$1" "$2" "$3" || return
  dark=$(lightest "$picture" 0.01 "$4" 0.01 "$4")
  shade=$(lightest "$picture" 0.3 0.01 0.3 0.01)
  clock=$(lightest "$picture" 0.14 0.035 0.27 0.06)
  note "$1: the page is $dark of 255 light, $shade behind the clock, and the clock $clock"
  if [ "${dark:-255}" -gt 60 ]; then
    warn "$1: the page isn't dark there, so the clock wasn't checked"
    return
  fi
  [ "${shade:-255}" -le 60 ] || fail "$1: a pale shade behind the clock"
  [ "${clock:-0}" -ge 200 ] || fail "$1: the clock can't be read"
}

step "The clock over the dark theme and over a video"
clock_over_dark dark-on-dark-phone system dark 0.1
clock_over_dark dark-on-light-phone dark light 0.1
# No link opens a video from outside, so this copy of the app starts on one.
# (It needn't play: the page is as black without it.)
VIDEO=$(mktemp -d)/App.app
cp -R "$APP" "$VIDEO"
sed -i '' 's|<head>|<head><script>location.hash = "#/videos/video/1";</script>|' "$VIDEO/public/index.html"
if install_copy "$VIDEO"; then
  clock_over_dark video-in-light light light 0.2
else
  warn "the copy that starts on a video didn't install"
fi

step "Another color for the icon"
# Nothing here can tap, so this copy of the app chooses one itself. iOS then
# says so, with the new icon's picture.
ICON=$(mktemp -d)/App.app
cp -R "$APP" "$ICON"
sed -i '' 's|<head>|<head><script>setTimeout(() => Capacitor.nativePromise("AppIcon", "set", { icon: "pride" }).then(() => Capacitor.nativePromise("AppIcon", "get", {})).then((now) => console.log("icon is now " + now.icon), (error) => console.log("icon refused: " + error.message)), 6000);</script>|' "$ICON/public/index.html"
if install_copy "$ICON" && picture_in icon-changed light light; then
  # "icon is now" once iOS's message is closed; a refusal comes at once.
  if grep -hq "icon refused" "$OUT"/console-*.txt; then
    fail "iOS didn't take the new icon: $(grep -ho "icon refused.*" "$OUT"/console-*.txt | head -1)"
  else
    note "iOS took the new icon (see icon-changed)"
  fi
else
  warn "the copy that changes the icon didn't run"
fi

# --- 5. Held sideways ----------------------------------------------------

# The simulator can't be turned from outside, so these copies of the app open
# sideways and no other way. The camera is then at one end (at the other, held
# the other way up), and in the dark theme anything drawn there is lighter
# than the page.
clear_ends() { # name, the copy
  local shown left right
  /usr/libexec/PlistBuddy -c "Delete :UISupportedInterfaceOrientations" \
    -c "Add :UISupportedInterfaceOrientations array" \
    -c "Add :UISupportedInterfaceOrientations:0 string UIInterfaceOrientationLandscapeRight" \
    "$2/Info.plist"
  if ! install_copy "$2"; then
    warn "$1: the copy that opens sideways didn't install"
    return
  fi
  picture_in "$1" dark dark || return
  # The simulator's pictures are upright, however the app is turned.
  if [ "$(sips -g pixelHeight "$picture" | awk 'END { print $2 }')" -gt "$(sips -g pixelWidth "$picture" | awk 'END { print $2 }')" ]; then
    sips --rotate 270 "$picture" >/dev/null 2>&1
  fi
  shown=$(lightest "$picture" 0.07 0.02 0.3 0.6)
  left=$(lightest "$picture" 0.005 0.02 0.06 0.98)
  right=$(lightest "$picture" 0.94 0.02 0.995 0.98)
  note "$1: the lightest thing at the camera's end is $left of 255, at the other end $right, and on the page $shown"
  if [ "${left:-255}" -gt 100 ] || [ "${right:-255}" -gt 100 ]; then
    fail "$1: something is under the camera"
  elif [ "${shown:-0}" -lt 160 ]; then
    warn "$1: the page hadn't drawn, so this wasn't checked"
  fi
}

step "Held sideways"
clear_ends sideways-video "$VIDEO"
SIDEWAYS=$(mktemp -d)/App.app
cp -R "$APP" "$SIDEWAYS"
clear_ends sideways "$SIDEWAYS"

# --- 6. The widgets ------------------------------------------------------

DEVICE="$HOME/Library/Developer/CoreSimulator/Devices/$UDID/data"
GROUP=group.org.xpn.wxpn

# Puts the app on the phone afresh, opens it once so that it hands its widgets
# a song, and shuts the simulator down, to change what they show. A widget
# keeps its drawing until the app asks for another; with the app gone, so are
# its drawings. Sets $shared, the folder the app shares with its widgets, and
# $kept, the file in it with what's playing.
fresh() {
  limit 60 xcrun simctl uninstall "$UDID" "$BUNDLE"
  limit 120 xcrun simctl install "$UDID" "$APP"
  launch >"$OUT/.pid"
  sleep 25
  limit 30 xcrun simctl terminate "$UDID" "$BUNDLE" >/dev/null 2>&1
  shared=$(limit 30 xcrun simctl get_app_container "$UDID" "$BUNDLE" groups 2>/dev/null |
    sed -n "s/^${GROUP}[[:space:]]*//p")
  kept="$shared/Library/Preferences/$GROUP.plist"
  kill "$log_pid" 2>/dev/null
  limit 60 xcrun simctl shutdown "$UDID"
}

# Gives the widgets a song of their own to be pictured with, the same every
# time, so one run's pictures can be laid beside another's.
give_song() { # title, artist, and what the app works out from its cover: washDark, veil
  python3 -I - "$kept" "$@" <<'PY'
import plistlib, sys
path, title, artist, wash, veil = sys.argv[1:]
with open(path, "rb") as file:
    kept = plistlib.load(file)
kept["nowPlaying"].update(
    station="WXPN", stationId="xpn", title=title, artist=artist, show="World Cafe",
    playing=True, canSave=True, saved=True, washDark=wash, veil=float(veil),
)
with open(path, "wb") as file:
    plistlib.dump(kept, file, fmt=plistlib.FMT_BINARY)
PY
  (cd "$HERE/../.." && node tools/song-art.mjs "$1" "$2" "$shared/widget-art.jpg") ||
    warn "no artwork for the pictures of the widgets"
}

# Waits until the widgets have drawn. Each is a program of its own and starts
# cold, with grey bars where its white words will be.
drawn() {
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    sleep 12
    limit 30 xcrun simctl io "$UDID" screenshot "$OUT/.look.png" >/dev/null 2>&1 || continue
    [ "$(lightest "$OUT/.look.png" 0.12 0.36 0.88 0.5)" -ge 250 ] && sleep 5 && return
  done
  return 1
}

# Starts the simulator again with these widgets on its first home screen, and
# takes its picture, light and then dark.
home_with() { # name, the widgets' sizes
  local name=$1
  shift
  if ! python3 -I "$HERE/home-widgets.py" "$DEVICE/Library/SpringBoard/IconState.plist" \
    "$BUNDLE" "$widget_id" WXPNNowPlaying "$@"; then
    warn "$name: couldn't write the home screen's layout"
    find "$DEVICE/Library/SpringBoard" -maxdepth 2
    return
  fi
  limit 60 xcrun simctl boot "$UDID"
  if ! limit 300 xcrun simctl bootstatus "$UDID" -b >/dev/null; then
    warn "$name: the simulator didn't start again"
    return
  fi
  limit 30 xcrun simctl status_bar "$UDID" override --time 2:42 --wifiBars 3 --cellularBars 4 \
    --batteryState discharging --batteryLevel 100
  limit 30 xcrun simctl ui "$UDID" appearance light
  drawn || warn "$name: the widgets hadn't drawn after two minutes"
  shot "$name"
  limit 30 xcrun simctl ui "$UDID" appearance dark
  sleep 10
  shot "$name-dark"
}

step "The widgets on the home screen"
fresh
song=$(plist "$kept" nowPlaying:title)
if [ -z "$shared" ]; then
  warn "this build has no app group, so the widgets have nothing to show"
elif [ -z "$song" ]; then
  fail "the app left nothing for its widgets"
else
  note "the app gave its widgets \"$song\" by $(plist "$kept" nowPlaying:artist), show \"$(plist "$kept" nowPlaying:show)\"$(
    [ -f "$shared/widget-art.jpg" ] && echo ", with its artwork"
  )"
  give_song "Motion Sickness" "Phoebe Bridgers" "#071319" 0.62
  home_with widgets small medium
  # A pale cover, the hardest to read white words on.
  fresh
  give_song "Cut Your Hair" "Pavement" "#161007" 0.63
  home_with widgets-pale medium large
  # And before the app has played anything, with the station's own picture.
  fresh
  rm -f "$shared/widget-art.jpg"
  /usr/libexec/PlistBuddy -c "Delete :nowPlaying" "$kept"
  home_with widgets-new small medium
fi

# --- 7. Crashes ----------------------------------------------------------

step "Looking for crashes"
sleep 2
kill "$log_pid" 2>/dev/null
mkdir -p "$OUT/crashes"
for dir in "$HOME/Library/Logs/DiagnosticReports" "$HOME/Library/Logs/DiagnosticReports/Retired"; do
  [ -d "$dir" ] || continue
  find "$dir" -maxdepth 1 -type f \( -name '*.ips' -o -name '*.crash' \) -newer "$OUT/.start" \
    -exec grep -l -e "$BUNDLE" -e "\"procName\" *: *\"$EXE\"" {} + 2>/dev/null |
    while read -r report; do cp "$report" "$OUT/crashes/"; done
done
reports=$(find "$OUT/crashes" -type f | wc -l | tr -d ' ')
[ "$reports" = 0 ] || fail "$reports crash report(s) from the app (crashes/)"
if grep -E "Terminating app due to uncaught exception|Fatal error:|EXC_BAD_ACCESS|SIGABRT|dyld\[[0-9]+\]: (Library not loaded|Symbol not found)" \
  "$OUT"/console-*.txt "$OUT/device.log" >"$OUT/crash-excerpt.txt" 2>/dev/null; then
  fail "the log shows a crash (crash-excerpt.txt)"
  head -20 "$OUT/crash-excerpt.txt"
fi
if grep -qiE "WebContent.*(crash|terminat)|webViewWebContentProcessDidTerminate" "$OUT/device.log" 2>/dev/null; then
  warn "the WebView's page process ended at some point (device.log); the app reloads it, but it shouldn't happen"
fi
js_errors=$(cat "$OUT"/console-*.txt 2>/dev/null | grep -c "\[error\]" || true)
note "page errors in the console: ${js_errors:-0}"
# What they said, so the summary shows whether they matter.
while read -r line; do note "  $line"; done < <(
  cat "$OUT"/console-*.txt 2>/dev/null | grep "\[error\]" |
    cut -c1-240 | sort | uniq -c | sort -rn | head -5
)

limit 60 xcrun simctl shutdown "$UDID" >/dev/null 2>&1
summary
[ ! -s "$OUT/failures.txt" ]
