import Foundation
import PDFKit
import AppKit

let root = URL(fileURLWithPath: "deliverables", isDirectory: true)
let out = URL(fileURLWithPath: "tests/previews", isDirectory: true)
try FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)
var count = 0
for n in 11...16 {
    let dir = root.appendingPathComponent("order-\(n)")
    let files = try FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil).filter { $0.pathExtension == "pdf" }
    precondition(files.count == (n == 14 ? 4 : 2))
    for url in files {
        let doc = PDFDocument(url: url)!
        precondition(doc.pageCount == 1)
        let page = doc.page(at: 0)!
        let size = page.bounds(for: .mediaBox).size
        precondition(abs(size.width - 595.28) < 2 && abs(size.height - 841.89) < 2)
        let text = page.string ?? ""
        precondition(text.count > 140 && !text.contains("/" + "Users" + "/"))
        let img = page.thumbnail(of: NSSize(width: 794, height: 1123), for: .mediaBox)
        let png = NSBitmapImageRep(data: img.tiffRepresentation!)!.representation(using: .png, properties: [:])!
        if url.lastPathComponent.hasPrefix("SAIG_") {
            try png.write(to: out.appendingPathComponent(url.deletingPathExtension().lastPathComponent + ".png"))
        }
        print(url.lastPathComponent, "PASS", doc.pageCount, size, text.count)
        if url.lastPathComponent.hasPrefix("SAIG_") { count += 1 }
    }
}
precondition(count == 7)
