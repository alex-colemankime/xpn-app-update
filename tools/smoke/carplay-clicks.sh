# Temporary: taps through the car's screens, finding each thing by its words.
cat > /tmp/find.swift <<'F'
import AppKit
import Vision
// find <png> <x,y,w,h of the window, in points> <text> -> "x,y" in points
let a = CommandLine.arguments
let r = a[2].split(separator: ",").map { Double($0.trimmingCharacters(in: .whitespaces))! }
let image = NSBitmapImageRep(data: try! Data(contentsOf: URL(fileURLWithPath: a[1])))!.cgImage!
let scale = Double(image.width) / Double(NSScreen.main!.frame.width)
let crop = image.cropping(to: CGRect(x: r[0]*scale, y: r[1]*scale, width: r[2]*scale, height: r[3]*scale))!
let ask = VNRecognizeTextRequest()
ask.recognitionLevel = .accurate
ask.usesLanguageCorrection = false
try! VNImageRequestHandler(cgImage: crop).perform([ask])
var hit: String?
for seen in ask.results ?? [] {
  guard let words = seen.topCandidates(1).first?.string else { continue }
  let b = seen.boundingBox
  let at = "\(Int(r[0] + b.midX*r[2])),\(Int(r[1] + (1-b.midY)*r[3]))"
  FileHandle.standardError.write("  \(words) @ \(at)\n".data(using: .utf8)!)
  if hit == nil && b.midX > 0.19 && words.lowercased().hasPrefix(a[3].lowercased()) { hit = at }
}
if let hit { print(hit) } else { exit(1) }
F
swiftc -O /tmp/find.swift -o /tmp/find || echo "no finder"
frame() { osascript -e 'tell application "System Events" to tell process "Simulator"
set w to first window whose name contains "CarPlay"
perform action "AXRaise" of w
set {x, y} to position of w
set {a, b} to size of w
return "" & x & "," & y & "," & a & "," & b
end tell'; }
tap() { local f at; f=$(frame); echo "CarPlay window: $f"; screencapture -x /tmp/now.png
  if at=$(/tmp/find /tmp/now.png "$f" "$1"); then echo "tap $1 at $at"; cliclick "c:$at"; else echo "not found: $1"; return 1; fi; }
PKG=com.jacobsmedia.WXPN
logs() { xcrun simctl spawn "$UDID" log show --last 3m --style compact --predicate 'process == "App" AND (eventMessage CONTAINS "CARLOOK" OR eventMessage CONTAINS[c] "carplay" OR eventMessage CONTAINS[c] "scene" OR eventMessage CONTAINS[c] "exception")' | cut -c1-400 | tail -60 >"$OUT/$1-app.txt"
  xcrun simctl spawn "$UDID" log show --last 3m --style compact --predicate '(process CONTAINS "CarPlay" OR process == "SpringBoard") AND eventMessage CONTAINS[c] "WXPN" AND (messageType == error OR messageType == fault)' | cut -c1-400 | tail -60 >"$OUT/$1-system.txt"
  ls -t ~/Library/Logs/DiagnosticReports 2>/dev/null | grep -i "^App" | head; }
try() { # name, supports multiple scenes, open the phone app first
  echo "=== $1: scenes $2, phone first $3"
  xcrun simctl uninstall "$UDID" $PKG; sleep 3
  /usr/libexec/PlistBuddy -c "Set :UIApplicationSceneManifest:UIApplicationSupportsMultipleScenes $2" "$APP/Info.plist"
  codesign --force --sign - --timestamp=none "$APP"
  xcrun simctl install "$UDID" "$APP"; sleep 8
  [ "$3" = yes ] && { xcrun simctl launch "$UDID" $PKG; sleep 12; }
  tap WXPN || { cliclick c:444,333; sleep 4; tap WXPN; }; sleep 15; car "$1-list"; pgrep -fl "App.app/App" || echo "the app isn't running"; logs "$1"; }
key() { echo "key $1"; cliclick "c:$2"; } # by its place, where there are no words
try a false yes
echo "--- WXPN"; tap WXPN; sleep 30; car a-wxpn
key next 750,240; sleep 15; car a-after-skip
key xpn 556,314; sleep 15; car a-xpn-again
key heart 500,314; sleep 4; car a-saved
tap Recently; sleep 6; car a-recent
key back 489,142; sleep 4; key more 755,314; sleep 6; car a-more
tap "All past" ; sleep 6; car a-past
key first 600,190; sleep 25; car a-episode
xcrun simctl io "$UDID" screenshot "$OUT/a-phone.png"
logs a2
try b-cold false no; tap XPN2; sleep 25; car b-xpn2
