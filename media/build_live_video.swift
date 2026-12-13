import Foundation
import AppKit
import AVFoundation
import CoreVideo

let root = URL(fileURLWithPath: CommandLine.arguments[1])
let destination = root.appendingPathComponent("FairMeasure-live-demo.mp4")
try? FileManager.default.removeItem(at: destination)
let writer = try AVAssetWriter(outputURL: destination, fileType: .mp4)
let width = 960
let height = 540
let fps: Int32 = 15
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
    AVVideoCodecKey: AVVideoCodecType.h264,
    AVVideoWidthKey: width,
    AVVideoHeightKey: height,
    AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 1_600_000]
])
input.expectsMediaDataInRealTime = false
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
    kCVPixelBufferPixelFormatTypeKey as String: Int(kCVPixelFormatType_32ARGB),
    kCVPixelBufferWidthKey as String: width,
    kCVPixelBufferHeightKey as String: height,
    kCVPixelBufferCGImageCompatibilityKey as String: true,
    kCVPixelBufferCGBitmapContextCompatibilityKey as String: true
])
writer.add(input)
guard writer.startWriting() else { fatalError("Writer failed to start: \(String(describing: writer.error))") }
writer.startSession(atSourceTime: .zero)

var frameNumber: Int64 = 0
for slide in 1...6 {
    let imageURL = root.appendingPathComponent(String(format: "terminal-%02d.png", slide))
    guard let image = NSImage(contentsOf: imageURL), let cgImage = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
        fatalError("Could not load \(imageURL.path)")
    }
    for slideFrame in 0..<(5 * Int(fps)) {
        while !input.isReadyForMoreMediaData { Thread.sleep(forTimeInterval: 0.01) }
        var buffer: CVPixelBuffer?
        let status = CVPixelBufferCreate(kCFAllocatorDefault, width, height, kCVPixelFormatType_32ARGB, nil, &buffer)
        guard status == kCVReturnSuccess, let pixelBuffer = buffer else { fatalError("Pixel buffer failed: \(status)") }
        CVPixelBufferLockBaseAddress(pixelBuffer, [])
        let context = CGContext(data: CVPixelBufferGetBaseAddress(pixelBuffer), width: width, height: height, bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(pixelBuffer), space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue)!
        context.draw(cgImage, in: CGRect(x: 0, y: 0, width: width, height: height))
        context.setFillColor(CGColor(red: 0.74, green: 1, blue: 0.37, alpha: 1))
        context.fill(CGRect(x: 0, y: 0, width: width * (slideFrame + 1) / (5 * Int(fps)), height: 6))
        CVPixelBufferUnlockBaseAddress(pixelBuffer, [])
        guard adaptor.append(pixelBuffer, withPresentationTime: CMTime(value: frameNumber, timescale: fps)) else {
            fatalError("Append failed: \(String(describing: writer.error))")
        }
        frameNumber += 1
    }
}
input.markAsFinished()
let done = DispatchSemaphore(value: 0)
writer.finishWriting { done.signal() }
done.wait()
guard writer.status == .completed else { fatalError("Writer failed: \(String(describing: writer.error))") }
print("Wrote \(destination.path)")
