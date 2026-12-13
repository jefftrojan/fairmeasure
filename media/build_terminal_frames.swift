import AppKit
import Foundation

let root = URL(fileURLWithPath: CommandLine.arguments[1])
let data = try Data(contentsOf: root.appendingPathComponent("recorded-agent-run.json"))
let result = try JSONSerialization.jsonObject(with: data) as! [String: Any]
let proposed = result["proposed"] as! String
let revised = result["revised"] as! String
let receipt = result["receipt"] as! String
let lines: [(String, NSColor)] = [
    ("$ node --env-file=.env src/agent.mjs docs/sample-rejected.json", .white),
    ("Mistral draft:", .systemTeal),
    ("  \"\(proposed)\"", .white),
    ("MCP tool  audit_claim  →  REJECTED", .systemRed),
    ("  4K: loss_mean failed · 8K: slower · 16K: fit only", .white),
    ("Agent revision:", .systemTeal),
    ("  \"\(revised)\"", .white),
    ("MCP re-audit  →  SAFE TO PUBLISH", .systemGreen),
    ("SHA-256 receipt  \(String(receipt.prefix(32)))…", .lightGray)
]
let count = [1, 3, 5, 7, 8, 9]
for slide in 1...6 {
    let image = NSImage(size: NSSize(width: 960, height: 540))
    image.lockFocus()
    NSColor(calibratedRed: 0.035, green: 0.05, blue: 0.08, alpha: 1).setFill()
    NSRect(x: 0, y: 0, width: 960, height: 540).fill()
    let box = NSBezierPath(roundedRect: NSRect(x: 42, y: 52, width: 876, height: 430), xRadius: 14, yRadius: 14)
    NSColor(calibratedRed: 0.07, green: 0.09, blue: 0.14, alpha: 1).setFill(); box.fill()
    NSColor(calibratedRed: 0.2, green: 0.26, blue: 0.35, alpha: 1).setStroke(); box.lineWidth = 2; box.stroke()
    for (i,c) in [NSColor.systemRed, .systemYellow, .systemGreen].enumerated() { c.setFill(); NSBezierPath(ovalIn: NSRect(x: 68+i*22, y: 449, width: 11, height: 11)).fill() }
    ("FAIRMEASURE / LIVE AGENT RUN" as NSString).draw(at: NSPoint(x: 320, y: 448), withAttributes: [.font: NSFont.monospacedSystemFont(ofSize: 14, weight: .bold), .foregroundColor: NSColor.lightGray])
    for i in 0..<count[slide-1] {
        let (line,color) = lines[i]
        (line as NSString).draw(in: NSRect(x: 70, y: 395 - i*38 - (i >= 7 ? 24 : 0), width: 824, height: 36), withAttributes: [.font: NSFont.monospacedSystemFont(ofSize: 17, weight: i == 3 || i == 7 ? .bold : .regular), .foregroundColor: color])
    }
    ("Animated replay of captured Mistral API + stdio MCP output · synthetic benchmark fixture" as NSString).draw(at: NSPoint(x: 50, y: 20), withAttributes: [.font: NSFont.systemFont(ofSize: 14), .foregroundColor: NSColor.lightGray])
    image.unlockFocus()
    let rep = NSBitmapImageRep(data: image.tiffRepresentation!)!
    try rep.representation(using: .png, properties: [:])!.write(to: root.appendingPathComponent(String(format: "terminal-%02d.png", slide)))
}
