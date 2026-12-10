// Packs 400x300 aerial JPEGs into 5x5 contact sheets. Usage: swift sheets.swift manifest.json
// manifest: [{"out": "path.jpg", "files": ["a.jpg", ...]}]
import Foundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers
let W = 400, H = 300, COLS = 5
let man = try! JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))) as! [[String: Any]]
for sheet in man {
    let files = sheet["files"] as! [String]
    let rows = 5   // fixed 5x5 so the page can crop every sheet the same way
    let ctx = CGContext(data: nil, width: W * COLS, height: H * rows, bitsPerComponent: 8, bytesPerRow: 0,
                        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    for (i, f) in files.enumerated() {
        guard let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: f) as CFURL, nil),
              let img = CGImageSourceCreateImageAtIndex(src, 0, nil) else { continue }
        let c = i % COLS, r = i / COLS
        ctx.draw(img, in: CGRect(x: c * W, y: (rows - 1 - r) * H, width: W, height: H))
    }
    let dst = CGImageDestinationCreateWithURL(URL(fileURLWithPath: sheet["out"] as! String) as CFURL, UTType.jpeg.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(dst, ctx.makeImage()!, [kCGImageDestinationLossyCompressionQuality: 0.45] as CFDictionary)
    CGImageDestinationFinalize(dst)
}
print("sheets: \(man.count)")
