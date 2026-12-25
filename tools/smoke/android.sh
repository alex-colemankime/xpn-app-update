#!/usr/bin/env bash
# Smoke test for the Android app on an emulator (native-smoke.yml runs it
# once the emulator has booted). It installs the debug build and uses the
# app the way a listener would, watching for crashes:
#   1. opens the app and waits for the page to draw (the Listen screen),
#      closing the first-run welcome if it shows;
#   2. taps play and checks Android's media session says "playing", so the
#      notification, lock screen and car controls have something to show,
#      and opens the Cast picker;
#   3. goes to the home screen with the station playing, looks at Android's
#      own player there and on the lock screen, and comes back;
#   4. presses the widget's play key (the same command the widget sends);
#   5. turns the phone sideways and back;
#   6. starts the Android Auto service, checks the widget is offered, and
#      puts it on the home screen;
#   7. reads the log for a crash.
# A crash, or the app's process dying, fails the run. The stream is on the
# internet, so if it can't be reached the play checks are warnings instead.
# It also warns when a station's address (streams.js) no longer answers, and
# when it can't get the widget onto the home screen, which takes the launcher
# behaving as expected.
#
#   tools/smoke/android.sh path/to/app-debug.apk [output folder]
#
# The output folder gets the full log, the crash log, screenshots, screen
# dumps and summary.txt.

set -uo pipefail

# The store identity (applicationId) and the source package its classes are
# in (namespace), which differ (docs/store-identity.md).
PKG=com.jacobsmedia.wxpn
SRC=org.xpn.wxpn
APK=${1:?usage: android.sh APP.apk [OUT]}
OUT=${2:-smoke-out/android}
HERE=$(cd "$(dirname "$0")" && pwd)

mkdir -p "$OUT"
OUT=$(cd "$OUT" && pwd)
failures=()
warnings=()
notes=()

fail() {
  echo "::error::Android: $*"
  failures+=("$*")
}
warn() {
  echo "::warning::Android: $*"
  warnings+=("$*")
}
note() {
  echo "  $*"
  notes+=("$*")
}
step() { echo "== $*"; }

# adb with a time limit, so a hung emulator fails the run instead of
# stalling it until the job's limit.
a() { timeout 60 adb "$@"; }
sh_() { timeout 60 adb shell "$@" 2>/dev/null | tr -d '\r'; }

shot_n=0
shot() {
  shot_n=$((shot_n + 1))
  local file
  file=$(printf "%s/%02d-%s.png" "$OUT" "$shot_n" "$1")
  timeout 30 adb exec-out screencap -p >"$file" 2>/dev/null || rm -f "$file"
}

# The screen's elements, as uiautomator sees them, into $OUT/ui.xml. A dump
# can fail while the screen is busy ("could not get idle state"), so it
# tries a few times.
# A slow emulator's own apps (the launcher) can stop answering and put an
# "isn't responding" dialog over the app; that's waited out, not counted.
dump() {
  for _ in 1 2 3 4; do
    rm -f "$OUT/ui.xml"
    if timeout 30 adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 &&
      timeout 30 adb exec-out cat /sdcard/ui.xml >"$OUT/ui.xml" 2>/dev/null &&
      grep -q "<hierarchy" "$OUT/ui.xml"; then
      if grep -q "isn't responding" "$OUT/ui.xml"; then
        note "a system dialog said another app isn't responding; waited"
        tap '^Wait$' || sh_ am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null
        sleep 2
        continue
      fi
      return 0
    fi
    sleep 2
  done
  return 1
}

# Where on screen an element is ("x y"), from the last dump. All of these
# take what it says and, to tell it from others that say the same, its id.
find_node() { python3 -I "$HERE/find-node.py" "$OUT/ui.xml" "$@"; }
on_screen() { find_node "$@" >/dev/null; }

# Dumps until something matching the pattern shows, up to $2 seconds.
wait_for() {
  local pattern=$1 limit=$2 id=${3:-} start=$SECONDS
  while ((SECONDS - start < limit)); do
    if dump && on_screen "$pattern" "$id"; then return 0; fi
    sleep 3
  done
  return 1
}

tap() {
  local at
  at=$(find_node "$@") || return 1
  # shellcheck disable=SC2086 # "x y" is meant to split into two arguments
  a shell input tap $at
}

# Whether one of the app's widgets is on the home screen.
widget_placed() {
  local placed
  placed=$(sh_ dumpsys appwidget | awk '/^Widgets:/ { on = 1; next } /^[A-Z]/ { on = 0 } on')
  grep -qF "$SRC.WxpnWidget" <<<"$placed"
}

# Puts the widget on the home screen as a listener does: a long press on an
# empty spot, Widgets, the app by name, and the widget held and dragged out.
# If it can't, $trouble says where it stopped.
trouble=
place_widget() {
  local width height x y
  read -r width height < <(sh_ wm size | sed -nE 's/.*: ([0-9]+)x([0-9]+).*/\1 \2/p' | tail -1)
  # The middle of the empty rows under the date.
  local to="$((width / 2)) $((height * 2 / 5))"
  sh_ input keyevent KEYCODE_HOME
  sleep 2
  # shellcheck disable=SC2086 # "x y" is meant to split into two arguments
  a shell input swipe $to $to 1500
  trouble="the home screen's menu has no Widgets"
  { wait_for '^Widgets$' 20 && tap '^Widgets$'; } || return 1
  trouble="the widget list has no search"
  { wait_for '^Search' 30 && tap '^Search'; } || return 1
  sleep 1
  sh_ input text WXPN
  sleep 3
  # The keyboard would cover the widget; Back closes that alone.
  if [[ "$(sh_ dumpsys input_method)" == *mInputShown=true* ]]; then sh_ input keyevent KEYCODE_BACK; fi
  # Its row, not the words in the search box.
  trouble="searching the widget list for WXPN didn't find it"
  wait_for '^WXPN$' 20 'app_title$' || return 1
  trouble="WXPN's row in the widget list didn't open"
  on_screen 'wide by' || tap '^WXPN$' 'app_title$'
  wait_for 'wide by' 20 || return 1
  note "the widget list gives it as $(grep -oE '[0-9]+ wide by [0-9]+ high' "$OUT/ui.xml" | head -1)"
  shot widget-list
  # Its picture, which is what to hold, is above the words on its size.
  read -r x y < <(find_node 'wide by')
  y=$((y - height * 9 / 100))
  a shell "input motionevent DOWN $x $y; sleep 2
    for step in 1 2 3 4 5 6 7 8; do
      input motionevent MOVE \$(($x + (${to% *} - $x) * step / 8)) \$(($y + (${to#* } - $y) * step / 8))
    done
    sleep 1; input motionevent UP $to"
  sleep 4
  trouble="dragging it out of the list didn't leave it on the home screen"
  widget_placed
}

# What the widget on the home screen says, and its size there in dp.
widget_seen() {
  local density box
  density=$(sh_ wm density | sed -nE 's/.*: ([0-9]+).*/\1/p' | tail -1)
  read -r -a box < <(grep -oE 'resource-id="[^"]*/widget_root"[^>]*' "$OUT/ui.xml" |
    grep -oE 'bounds="[^"]*"' | grep -oE '[0-9]+' | paste -sd ' ' -)
  if [ ${#box[@]} -eq 4 ]; then
    echo "$(((box[2] - box[0]) * 160 / density)) by $(((box[3] - box[1]) * 160 / density))dp"
  fi
  grep -oE 'text="[^"]+" resource-id="[^"]*/widget_[^"]*"' "$OUT/ui.xml" | sed -E 's/^text="([^"]*)".*/\1/'
}

# The screens page's song in the widget (design/screens), the same every time,
# so one run's pictures can be laid beside another's. It's written where the
# app keeps what its widget shows (HomeWidgetPlugin.kt); then the app is
# installed over itself, and Android has the widget draw itself again, as
# after an update from the store (redraw_widget).
sample_song() {
  local kept=$OUT/.sample name
  mkdir -p "$kept"
  (cd "$HERE/../.." && node tools/song-art.mjs "Motion Sickness" "Phoebe Bridgers" "$kept/widget_art.png") || return 1
  cat >"$kept/wxpn_widget.xml" <<'XML'
<?xml version='1.0' encoding='utf-8' standalone='yes' ?>
<map>
    <string name="station">WXPN</string>
    <string name="stationId">xpn</string>
    <string name="title">Motion Sickness</string>
    <string name="artist">Phoebe Bridgers</string>
    <string name="show">World Cafe</string>
    <string name="artwork">sample</string>
    <boolean name="playing" value="true" />
    <string name="washLight">#def4ff</string>
    <string name="washDark">#071319</string>
</map>
XML
  for name in files/widget_art.png shared_prefs/wxpn_widget.xml; do
    a push "$kept/${name#*/}" /data/local/tmp/ >/dev/null && a shell run-as "$PKG" cp "/data/local/tmp/${name#*/}" "$name" || return 1
  done
  redraw_widget
}
redraw_widget() { timeout 180 adb install -r -t "$APK" >/dev/null && sleep 6; }

# A plain status bar for a picture: the time on the screens page, no icons.
plain_status_bar() {
  sh_ settings put global sysui_demo_allowed 1
  local what
  for what in "enter" "clock -e hhmm 0242" "battery -e level 100 -e plugged false" \
    "network -e wifi show -e level 4 -e fully true" "notifications -e visible false"; do
    # shellcheck disable=SC2086 # a command and its arguments
    sh_ am broadcast -a com.android.systemui.demo -e command $what >/dev/null
  done
}

app_pid() { sh_ pidof "$PKG" | awk '{print $1}'; }

# The playback state(s) of the app's media sessions: 3 is playing, 2 paused,
# 6 buffering, 7 error. One line per session (the media session plugin's,
# and the Android Auto one while it runs).
session_states() {
  sh_ dumpsys media_session | awk -v pkg="package=$PKG" '
    /package=/ { mine = index($0, pkg) > 0 }
    mine && match($0, /state=PlaybackState \{state=[A-Z_]+\([0-9]+\)/) {
      s = substr($0, RSTART, RLENGTH); gsub(/[^0-9]/, "", s); print s
    }'
}
is_playing() { grep -qx 3 <<<"$(session_states)"; }

# Waits up to $1 seconds for the media session to say playing.
wait_playing() {
  local limit=$1 start=$SECONDS
  while ((SECONDS - start < limit)); do
    if is_playing; then return 0; fi
    sleep 3
  done
  return 1
}

# The content providers of other apps that the app holds on to ("s1/1": one
# stable reference). Android ends the app, playing or not, when the process
# of one of them dies.
held_providers() {
  sh_ dumpsys activity providers | awk -v app=":$PKG/" '
    /ContentProviderRecord\{/ { name = $NF; sub(/\}.*/, "", name) }
    / -> / && index($0, app) && / s[1-9]/ { print name }' | sort -u | paste -sd " " -
}

# A crash of the app's own process: a Java/Kotlin exception, a native crash
# or the app not responding. (The WebView's page runs in a separate process;
# a crash there shows as a blank page, which the screen checks catch.)
crashes() {
  {
    # The crash buffer holds every app's crashes; only this one's count.
    grep -E "AndroidRuntime.*Process: $PKG," -B 2 -A 30 "$OUT/crash.txt" 2>/dev/null
    grep -E "AndroidRuntime.*Process: $PKG,|Fatal signal [0-9]+.*pid [0-9]+ \($PKG\)|ANR in $PKG" \
      -B 2 -A 20 "$OUT/logcat.txt" 2>/dev/null | grep -v "^--$"
  } | head -200
}

# --- Setup ---------------------------------------------------------------

step "Waiting for the emulator"
timeout 120 adb wait-for-device
for _ in $(seq 1 60); do
  [ "$(sh_ getprop sys.boot_completed)" = "1" ] && break
  sleep 2
done
sh_ input keyevent KEYCODE_WAKEUP >/dev/null
sh_ wm dismiss-keyguard >/dev/null
note "Android $(sh_ getprop ro.build.version.release) (API $(sh_ getprop ro.build.version.sdk)), WebView $(sh_ dumpsys webviewupdate | grep -m1 -oE 'Current WebView package.*' || echo '?')"

# No "isn't responding" dialogs for the emulator's own slow apps.
sh_ settings put global hide_error_dialogs 1 || true

step "Installing the app"
if ! timeout 180 adb install -r -t "$APK"; then
  fail "the app didn't install"
  printf "%s\n" "${failures[@]}" >"$OUT/summary.txt"
  exit 1
fi
# Notifications on, so the playback notification (and its foreground
# service) behave as on a phone where the listener said yes.
sh_ pm grant "$PKG" android.permission.POST_NOTIFICATIONS >/dev/null

a logcat -c
a logcat -b crash -c
adb logcat -v threadtime >"$OUT/logcat.txt" 2>&1 &
logcat_pid=$!
trap 'kill $logcat_pid 2>/dev/null' EXIT

# Whether the stations answer from here, at the two addresses streams.js has
# for each: a station with neither is a tab in the app that can't play.
# WXPN's also tell a network problem from an app problem when playback
# doesn't start. A live stream never ends, so only the reply's first line is
# read.
step "The stations' addresses"
stream_up=0
while read -r station url; do
  reply=$(curl -si --max-time 10 "$url" | head -1 | tr -d '\r')
  if [[ "$reply" == *" 200"* || "$reply" == *" 206"* ]]; then
    note "$station answers at $url"
    [ "$station" = WXPN ] && stream_up=1
  else
    warn "$station doesn't answer at $url (${reply:-no reply})"
  fi
done < <(cd "$HERE/../.." && node --input-type=module -e '
  import { STREAMS } from "./streams.js";
  for (const { label, url, backupUrl } of Object.values(STREAMS))
    console.log(`${label} ${url}\n${label} ${backupUrl}`);
')

look() {
  echo "=== $1 $(sh_ date +%T.%N)" >>"$OUT/look.txt"
  { sh_ dumpsys activity activities | grep -E "Task\{|\* Hist|ActivityRecord\{|mState=|finishing=|state=" | grep -iE "wxpn|jacobs|mState|finishing" | head -30
    sh_ dumpsys audio | grep -E "piid.*state:" | head -12
    session_states; app_pid; launchers; } >>"$OUT/look.txt" 2>&1
}
# --- 1. Launch -----------------------------------------------------------

step "Opening the app"
# As its icon does: each coloring is a way in of its own (AppIconPlugin.kt).
sh_ am start -W -n "$PKG/$SRC.Icon_maroon" -a android.intent.action.MAIN -c android.intent.category.LAUNCHER &
starting=$!
sleep 1
shot opening # the launch screen, while the app starts behind it
wait "$starting"
sleep 3
pid=$(app_pid)
[ -n "$pid" ] || fail "the app's process isn't running after launch"
note "app process $pid"

# Something the page draws: the play controls, the player bar, the tabs,
# or the first-run welcome over them.
READY='^(Listen live|Listen|Play WXPN|Radio player|Welcome to WXPN|Main navigation)\b'
if wait_for "$READY" 90; then
  note "the page drew"
else
  fail "the page didn't draw within 90 seconds (blank WebView?)"
fi
shot launch

# The welcome loads a moment after the page, so give it a few seconds.
if wait_for '^Welcome to WXPN$' 10; then
  step "Closing the first-run welcome"
  for _ in 1 2 3; do
    tap '^Close$' || sh_ input keyevent KEYCODE_BACK
    sleep 2
    dump && ! on_screen '^Welcome to WXPN$' && break
  done
  if on_screen '^Welcome to WXPN$'; then warn "the welcome wouldn't close"; fi
  shot welcome-closed
fi

# --- 2. Play -------------------------------------------------------------

step "Playing the station"
PLAY='^(Play WXPN|Listen live ?, ?WXPN|Listen live)$'
PLAYING='^(Pause ?,? ?WXPN|Pause)$'
TROUBLE='^(Retry WXPN|Try again|Offline)$|can.t be reached right now|Having trouble reaching'
played=0
if wait_for "$PLAY" 30 && tap "$PLAY"; then
  for attempt in 1 2 3; do
    if wait_playing 40; then
      played=1
      break
    fi
    dump
    if on_screen "$TROUBLE"; then
      note "attempt $attempt: the app says the stream couldn't connect"
      # Its own retry, as a listener would.
      tap '^(Retry WXPN|Try again)$' || true
    elif on_screen "$PLAYING"; then
      break # the app thinks it's playing; checked below
    elif ! on_screen '^(Cancel connecting|Stop reconnecting)'; then
      tap "$PLAY" || true
    fi
  done
  shot playing
  if ((played)); then
    note "media session: playing (state 3)"
  else
    dump
    states=$(session_states | tr '\n' ' ')
    if on_screen "$PLAYING"; then
      fail "the app shows Pause but Android's media session isn't playing (states: ${states:-none}); notification, lock screen and car controls would be wrong"
    elif ((stream_up)); then
      warn "playback didn't start within 2 minutes although the stream answers from the runner (session states: ${states:-none}); see playing.png and logcat.txt"
    else
      warn "playback didn't start; the stream couldn't be reached from the runner either, so this is likely the network"
    fi
  fi
else
  fail "couldn't find the play button (Play WXPN / Listen live)"
fi

# There's no TV here to choose, but Android's picker opens once Google Play
# services have set Cast up (CastPlugin.kt).
step "The Cast picker"
if dump && tap '^Play on another device$'; then
  if wait_for '^(Cast to|Cast|No devices available|Finding devices)' 20; then
    note "the Cast picker opened"
    shot cast-picker
    sh_ input keyevent KEYCODE_BACK
    sleep 1
  else
    warn "the Cast picker didn't open (see the screenshot)"
    shot cast-picker
  fi
else
  warn "couldn't find the Cast key (Play on another device)"
fi

# --- 3. Background and back ----------------------------------------------

step "To the home screen and back"
sh_ input keyevent KEYCODE_HOME
sleep 20
if [ -z "$(app_pid)" ]; then
  fail "the app's process died in the background"
elif ((played)); then
  if is_playing; then
    note "still playing in the background"
  else
    warn "playback stopped once the app was in the background (states: $(session_states | tr '\n' ' '))"
  fi
fi
shot home
# What Android draws of the app itself: its player over the quick settings
# and on the lock screen, in the artwork's colors, with the app's mark in the
# corner. For the pictures; nothing here is checked.
if ((played)); then
  sh_ cmd statusbar expand-notifications
  sleep 4
  shot player
  sh_ cmd statusbar collapse
  sleep 1
  # An emulator starts without a lock screen: the plain one, for its picture.
  sh_ locksettings set-disabled false >/dev/null
  sh_ input keyevent KEYCODE_SLEEP
  sleep 3
  sh_ input keyevent KEYCODE_WAKEUP
  sleep 4
  shot lock-screen
  sh_ wm dismiss-keyguard
  sh_ locksettings set-disabled true >/dev/null
  sleep 2
fi
note "holds on to: $(held_providers | grep . || echo "no other app's providers")"
open_again() { sh_ am start -W -n "$PKG/$SRC.MainActivity" >/dev/null; }
open_again
sleep 3
# Android also ends an app when a system process it relies on dies (on a
# loaded emulator, Play services and its font provider): that's the emulator,
# not the app, so it's a warning. It leaves the home screen in front, and the
# app is opened once more, as a listener would.
system_kill() {
  grep -E "Killing $pid:$PKG/.*depends on provider .* in dying proc" "$OUT/logcat.txt" | head -1
}
if wait_for "$READY" 30 || { [ -n "$(system_kill)" ] && { open_again; wait_for "$READY" 90; }; }; then
  note "came back to the page"
else
  fail "the page was blank on coming back"
fi
shot back
new_pid=$(app_pid)
if [ -n "$pid" ] && [ -n "$new_pid" ] && [ "$new_pid" != "$pid" ] && [ -n "$(system_kill)" ]; then
  warn "the app restarted (process $pid, now $new_pid): Android ended it when a system process it uses died ($(system_kill | sed 's/.*depends on/depends on/'))"
elif [ -n "$pid" ] && [ -n "$new_pid" ] && [ "$new_pid" != "$pid" ]; then
  fail "the app restarted (process $pid, now $new_pid): it died while away"
fi

# --- The icon's color ----------------------------------------------------

# Chosen in Settings, changed as the listener leaves, and the station plays on.
step "Another color for the icon"
launchers() {
  sh_ cmd package query-activities --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER |
    grep -oE "$PKG/[^ ]*Icon_[a-z]+" | sed 's/.*Icon_//' | paste -sd " " -
}
note "icons on the home screen before: $(launchers)"
if wait_for '^Settings$' 20 && tap '^Settings$'; then
  sleep 3
  read -r width height < <(sh_ wm size | sed -nE 's/.*: ([0-9]+)x([0-9]+).*/\1 \2/p' | tail -1)
  # Until it's well clear of the player bar and the tabs, which cover the
  # page's end: a tap there would land on them.
  for _ in $(seq 1 16); do
    dump && read -r _ y < <(find_node '^Pride$') && ((y > height / 6 && y < height * 6 / 10)) && break
    sh_ input swipe $((width / 2)) $((height * 6 / 10)) $((width / 2)) $((height * 4 / 10)) 400
    sleep 1
  done
  before_pid=$(app_pid)
  was_playing=0
  is_playing && was_playing=1
  if tap '^Pride$'; then
    sleep 2
    shot icon-choice
    look before-home
    note "the choice kept: $(a shell run-as "$PKG" cat shared_prefs/wxpn_icon.xml 2>/dev/null | grep -oE '>[a-z]+<' | tr -d '<>' || echo none)"
    sh_ input keyevent KEYCODE_HOME
    sleep 15
    now=$(launchers)
    look after-home
    shot after-home
    if [ "$now" = pride ]; then
      note "the icon changed to pride, and it is the only one"
    else
      fail "the icons on the home screen are \"$now\", not pride alone"
    fi
    if [ "$(app_pid)" != "$before_pid" ]; then
      fail "changing the icon closed the app"
    elif [ "$now" = pride ] && ((was_playing)); then
      if is_playing; then note "the station played on as the icon changed"; else fail "changing the icon stopped the station"; fi
    fi
    sh_ am start -W -n "$PKG/$SRC.Icon_pride" -a android.intent.action.MAIN -c android.intent.category.LAUNCHER >/dev/null
    sleep 1; shot reopened1
    sleep 5
    look reopened
    shot reopened2; dump; cp "$OUT/ui.xml" "$OUT/ui-reopened.xml"
    if [ "$(app_pid)" = "$before_pid" ] && wait_for '^Go Birds$' 20; then
      note "the new icon opens the app where it was"
    else
      fail "the new icon didn't come back to the running app"
    fi
  else
    fail "couldn't find the icon's colors in Settings"
    shot icon-choice
  fi
else
  warn "couldn't open Settings, so the icon's color wasn't changed"
fi
cp "$OUT/logcat.txt" "$OUT/lab-logcat.txt"; printf '%s\n' "${failures[@]}" "${notes[@]}" >"$OUT/summary.txt"; exit 0
# --- 4. The widget's play key --------------------------------------------

# The widget's keys only open the app with a command (WxpnWidget.kt,
# MainActivity.java), so that part doesn't need the widget itself, which goes
# on the home screen last (part 6).
step "The widget's play key"
before=$(session_states | tr '\n' ' ')
sh_ am start -W -n "$PKG/$SRC.MainActivity" -a "$SRC.WIDGET_TOGGLE" >/dev/null
sleep 8
after=$(session_states | tr '\n' ' ')
note "widget toggle: session states '${before% }' then '${after% }'"
# (Restarted by Android, above, the app wasn't playing: the key plays.)
if [[ " $before" == *" 3 "* ]] && is_playing; then
  warn "the widget's play key didn't pause the station"
fi
shot widget-toggle

# --- 5. Sideways and back ------------------------------------------------

step "Turning the phone"
sh_ settings put system accelerometer_rotation 0
sh_ settings put system user_rotation 1
sleep 4
if wait_for "$READY" 20; then note "drew sideways"; else fail "the page was blank sideways"; fi
shot landscape
sh_ settings put system user_rotation 0
sleep 4
wait_for "$READY" 20 || fail "the page was blank after turning back"
shot portrait

# --- 6. Android Auto and the widget, as Android sees them ----------------

step "Android Auto service"
pkg_dump=$(sh_ dumpsys package "$PKG")
if grep -q "android.media.browse.MediaBrowserService" <<<"$pkg_dump"; then
  note "WxpnCarService is declared as a media browser"
else
  fail "no MediaBrowserService declared: Android Auto won't list the app"
fi
# A car binds to the service; starting it directly runs the same setup
# (its media session, station list), which is where it would crash.
# It may stop again as soon as nothing is bound to it, so it counts as
# started once Android has its media session or has connected to it.
sh_ am startservice -n "$PKG/$SRC.WxpnCarService" || true
car_up=0
for _ in $(seq 1 10); do
  if grep -q "ServiceRecord.*WxpnCarService" <<<"$(sh_ dumpsys activity services "$PKG")" ||
    grep -q "$PKG/WxpnCar" <<<"$(sh_ dumpsys media_session)" ||
    # The whole run's log (the phone's own buffer rolls over).
    grep -qE "Service connected for ComponentInfo\{$PKG/$SRC.WxpnCarService\}|addSession.*$PKG/WxpnCar" "$OUT/logcat.txt"; then
    car_up=1
    break
  fi
  sleep 2
done
if ((car_up)); then note "WxpnCarService started"; else fail "WxpnCarService didn't start"; fi
if grep -q "WxpnCar" <<<"$(sh_ dumpsys media_session)"; then
  note "the car's media session exists"
else
  warn "the car's media session (WxpnCar) isn't listed"
fi
sh_ am stopservice -n "$PKG/$SRC.WxpnCarService" >/dev/null
sleep 2
[ -n "$(app_pid)" ] || fail "the app's process died after starting the Android Auto service"

sh_ dumpsys media_session >"$OUT/media_session.txt"

step "Home screen widget"
if grep -q "android.appwidget.action.APPWIDGET_UPDATE" <<<"$pkg_dump" &&
  grep -qF "$SRC.WxpnWidget" <<<"$(sh_ dumpsys appwidget)"; then
  note "the widget is offered to home screens"
else
  fail "the widget (WxpnWidget) isn't registered with Android's widget list"
fi
if place_widget; then
  sh_ input keyevent KEYCODE_HOME
  sleep 2
  dump
  note "the widget on the home screen: $(widget_seen | paste -sd ',' - | sed 's/,/, /g')"
  shot widget-on-air
  plain_status_bar
  if sample_song; then
    shot widget
    # The phone turning dark: the widget follows, with the app closed.
    sh_ cmd uimode night yes >/dev/null
    sleep 4
    shot widget-dark
    sh_ cmd uimode night no >/dev/null
    # Before the app has played anything: the station's own picture.
    a shell run-as "$PKG" rm files/widget_art.png shared_prefs/wxpn_widget.xml
    redraw_widget
    shot widget-new
  else
    warn "couldn't give the widget the sample song for its pictures"
  fi
else
  warn "couldn't put the widget on the home screen: $trouble"
  shot widget-trouble
  # What was on the screen instead.
  grep -oE '(text|resource-id|content-desc)="[^"]+"' "$OUT/ui.xml" | head -80
fi
# The app's icon among the phone's apps, as this launcher cuts it.
sh_ input keyevent KEYCODE_HOME
sleep 1
read -r width height < <(sh_ wm size | sed -nE 's/.*: ([0-9]+)x([0-9]+).*/\1 \2/p' | tail -1)
for _ in 1 2 3; do
  sh_ input swipe $((width / 2)) $((height * 65 / 100)) $((width / 2)) $((height / 10)) 200
  sleep 3
  dump && on_screen '^(Search apps|Camera|Clock)$' && break
done
shot apps

# --- 7. Crashes ----------------------------------------------------------

step "Reading the log"
sleep 2
timeout 30 adb logcat -d -b crash >"$OUT/crash.txt" 2>&1
kill "$logcat_pid" 2>/dev/null
crash=$(crashes)
if [ -n "$crash" ]; then
  fail "the log shows a crash (crash.txt, logcat.txt)"
  printf "%s\n" "$crash" >"$OUT/crash-excerpt.txt"
  printf "%s\n" "$crash" | head -40
fi
js_errors=$(grep -c " E Capacitor/Console" "$OUT/logcat.txt" 2>/dev/null || true)
note "page errors in the log (Capacitor/Console): ${js_errors:-0}"
# What they said, so the summary shows whether they matter.
while read -r line; do note "  $line"; done < <(
  sed -n 's|.* E Capacitor/Console *: ||p' "$OUT/logcat.txt" 2>/dev/null |
    cut -c1-240 | sort | uniq -c | sort -rn | head -5
)
# A call to the phone's own code that failed is only "[object Object]" up
# there; Capacitor's log has which one it was, and why.
while read -r line; do note "  $line"; done < <(
  sed -nE 's|.* D Capacitor *: Sending plugin error: .*"pluginId":"([^"]*)","methodName":"([^"]*)".*"message":"([^"]*)".*|\1.\2 failed: \3|p' \
    "$OUT/logcat.txt" 2>/dev/null |
    cut -c1-240 | sort | uniq -c | sort -rn | head -5
)
dump && cp "$OUT/ui.xml" "$OUT/ui-last.xml"

# --- Summary -------------------------------------------------------------

{
  echo "Android smoke test: $([ ${#failures[@]} -eq 0 ] && echo passed || echo FAILED)"
  for f in "${failures[@]}"; do echo "FAIL: $f"; done
  for w in "${warnings[@]}"; do echo "warning: $w"; done
  for n in "${notes[@]}"; do echo "- $n"; done
} >"$OUT/summary.txt"
cat "$OUT/summary.txt"
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  { echo '```'; cat "$OUT/summary.txt"; echo '```'; } >>"$GITHUB_STEP_SUMMARY"
fi
[ ${#failures[@]} -eq 0 ]
