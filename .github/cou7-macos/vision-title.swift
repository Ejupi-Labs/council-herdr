import AppKit
import Foundation
import Vision
import ImageIO

func emit(_ value:[String:Any]) {
    if let data = try? JSONSerialization.data(withJSONObject:value, options:[.sortedKeys]), let text = String(data:data, encoding:.utf8) { print(text) }
}
func recognize(_ image:CGImage, _ region:CGRect) -> [String]? {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = ["en-US"]
    request.usesLanguageCorrection = false
    request.regionOfInterest = region
    do {
        try VNImageRequestHandler(cgImage:image, options:[:]).perform([request])
        let values = (request.results ?? []).sorted { $0.boundingBox.midY > $1.boundingBox.midY }
            .compactMap { $0.topCandidates(1).first?.string.trimmingCharacters(in:.whitespacesAndNewlines) }
        return values
    } catch { return nil }
}
guard (3...4).contains(CommandLine.arguments.count), let shift = Int(CommandLine.arguments[2]), (0...45).contains(shift),
      let source = CGImageSourceCreateWithURL(URL(fileURLWithPath:CommandLine.arguments[1]) as CFURL, nil),
      let image = CGImageSourceCreateImageAtIndex(source, 0, nil), image.width == 1024, image.height == 681 else {
    emit(["titleExact":false,"reason":"image_or_geometry_invalid"]); exit(1)
}
if CommandLine.arguments.count == 4 && CommandLine.arguments[3] == "actor" {
    let top:CGFloat = 382, height:CGFloat = 34
    let region = CGRect(x:93.0/1024.0, y:1-(top+height)/681.0, width:840.0/1024.0, height:height/681.0)
    let exact = recognize(image,region) == ["Operator"]
    emit(["actorExact":exact,"interface":"Vision_owned_window_crop","ocrOutputDisclosed":false])
    exit(exact ? 0 : 1)
}
let top = CGFloat(369 + shift), height:CGFloat = 34
let region = CGRect(x:93.0/1024.0, y:1-(top+height)/681.0, width:840.0/1024.0, height:height/681.0)
let titleExact = recognize(image,region) == ["macOS native checkpoint"]
let both = CommandLine.arguments.count == 4 && CommandLine.arguments[3] == "both"
let criteriaTop = CGFloat(459 + shift), criteriaHeight:CGFloat = 100
let criteriaRegion = CGRect(x:93.0/1024.0, y:1-(criteriaTop+criteriaHeight)/681.0, width:840.0/1024.0, height:criteriaHeight/681.0)
let criteriaExact = both && recognize(image,criteriaRegion) == ["Name the first heading.","Give a concrete next action."]
emit(["titleExact":titleExact,"criteriaExact":criteriaExact,"interface":"Vision_owned_window_crop", "ocrOutputDisclosed":false])
exit(titleExact && (!both || criteriaExact) ? 0 : 1)
