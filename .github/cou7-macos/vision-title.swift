import AppKit
import Foundation
import Vision
import ImageIO

func emit(_ value:[String:Any]) {
    if let data = try? JSONSerialization.data(withJSONObject:value, options:[.sortedKeys]), let text = String(data:data, encoding:.utf8) { print(text) }
}
func recognize(_ image:CGImage, _ region:CGRect) -> Bool {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = ["en-US"]
    request.usesLanguageCorrection = false
    request.regionOfInterest = region
    do {
        try VNImageRequestHandler(cgImage:image, options:[:]).perform([request])
        let values = (request.results ?? []).sorted { $0.boundingBox.midY > $1.boundingBox.midY }
            .compactMap { $0.topCandidates(1).first?.string.trimmingCharacters(in:.whitespacesAndNewlines) }
        return values == ["macOS native checkpoint"]
    } catch { return false }
}
guard CommandLine.arguments.count == 3, let shift = Int(CommandLine.arguments[2]), (0...45).contains(shift),
      let source = CGImageSourceCreateWithURL(URL(fileURLWithPath:CommandLine.arguments[1]) as CFURL, nil),
      let image = CGImageSourceCreateImageAtIndex(source, 0, nil), image.width == 1024, image.height == 681 else {
    emit(["titleExact":false,"reason":"image_or_geometry_invalid"]); exit(1)
}
let top = CGFloat(369 + shift), height:CGFloat = 34
let region = CGRect(x:93.0/1024.0, y:1-(top+height)/681.0, width:840.0/1024.0, height:height/681.0)
let exact = recognize(image,region)
emit(["titleExact":exact,"interface":"Vision_owned_window_crop", "ocrOutputDisclosed":false])
exit(exact ? 0 : 1)
