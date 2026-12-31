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
  if hit == nil && words.lowercased().hasPrefix(a[3].lowercased()) { hit = at }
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
tap WXPN; sleep 12; car 03-list
tap WXPN; sleep 15; car 04-now-playing
tap xpn2; sleep 12; car 05-after-xpn2
tap "Recently" ; sleep 6; car 06-recently
