import AppKit
import ApplicationServices
import CoreGraphics
import Foundation
import Darwin
import ScreenCaptureKit
import ImageIO

func emit(_ value: [String: Any]) {
    if let data = try? JSONSerialization.data(withJSONObject: value, options: [.sortedKeys]),
       let line = String(data: data, encoding: .utf8) {
        print(line)
        fflush(stdout)
    }
}

let ax = AXIsProcessTrusted()
let post = CGPreflightPostEventAccess()
let listen = CGPreflightListenEventAccess()
let screen = CGPreflightScreenCaptureAccess()
let session = (CGSessionCopyCurrentDictionary() as? [String: Any]) ?? [:]
let onConsole = session[kCGSessionOnConsoleKey] as? Bool
let loggedIn = session[kCGSessionLoginDoneKey] as? Bool
let locked = session["CGSSessionScreenIsLocked"] as? Bool
var displays: UInt32 = 0
let displayStatus = CGGetOnlineDisplayList(0, nil, &displays)
emit(["stage":"preflight", "axTrusted":ax, "postEvent":post,
      "listenEvent":listen, "screenRecording":screen,
      "posixSession":getsid(0),
      "sessionDictionaryPresent":!session.isEmpty,
      "onConsole":onConsole as Any? ?? NSNull(),
      "loginDone":loggedIn as Any? ?? NSNull(),
      "screenLocked":locked as Any? ?? NSNull(),
      "displayStatus":displayStatus.rawValue, "displayCount":displays])

let mode = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "probe"
let focusTarget: pid_t? = CommandLine.arguments.count == 3 && ["focus", "navigate", "server"].contains(mode) ? Int32(CommandLine.arguments[2]) : nil

func axValue(_ element: AXUIElement, _ name: String) -> (AXError, CFTypeRef?) {
    var value: CFTypeRef?
    let result = AXUIElementCopyAttributeValue(element, name as CFString, &value)
    return (result, value)
}
func axRect(_ element: AXUIElement) -> [String: Double]? {
    guard let position = axValue(element, kAXPositionAttribute).1,
          let size = axValue(element, kAXSizeAttribute).1,
          CFGetTypeID(position) == AXValueGetTypeID(), CFGetTypeID(size) == AXValueGetTypeID() else { return nil }
    var point = CGPoint.zero, dimensions = CGSize.zero
    guard AXValueGetValue(position as! AXValue, .cgPoint, &point),
          AXValueGetValue(size as! AXValue, .cgSize, &dimensions) else { return nil }
    return ["x":Double(point.x), "y":Double(point.y), "width":Double(dimensions.width), "height":Double(dimensions.height)]
}
func postCommandKey(_ key: CGKeyCode) -> Bool {
    guard let down = CGEvent(keyboardEventSource:nil, virtualKey:key, keyDown:true),
          let up = CGEvent(keyboardEventSource:nil, virtualKey:key, keyDown:false) else { return false }
    down.flags = .maskCommand; up.flags = .maskCommand
    down.post(tap:.cghidEventTap); up.post(tap:.cghidEventTap)
    return true
}

final class ActorSignals {
    let semaphore = DispatchSemaphore(value:0)
    var observer: AXObserver?
}
struct ActorScan {
    let error: AXError
    let windowCount: Int
    let found: [AXUIElement]
    let visited: Int
    let truncated: Bool
}
func actorScan(_ target: pid_t, _ name: String, _ expectedRole: String) -> ActorScan {
    let app = AXUIElementCreateApplication(target)
    let (error, raw) = axValue(app, kAXWindowsAttribute)
    let windows = (raw as? [AXUIElement]) ?? []
    guard error == .success, windows.count == 1 else {
        return ActorScan(error:error, windowCount:windows.count, found:[], visited:0, truncated:false)
    }
    var queue = [windows[0]], found: [AXUIElement] = []
    var visited = 0
    while !queue.isEmpty && visited < 1200 {
        let element = queue.removeFirst(); visited += 1
        let title = axValue(element, kAXTitleAttribute).1 as? String
        let role = axValue(element, kAXRoleAttribute).1 as? String
        if title == name && role == expectedRole { found.append(element) }
        if let children = axValue(element, kAXChildrenAttribute).1 as? [AXUIElement] { queue.append(contentsOf:children) }
    }
    return ActorScan(error:error, windowCount:windows.count, found:found, visited:visited, truncated:!queue.isEmpty)
}

func verifyVisibleField(_ target:pid_t, _ control:String, _ point:CGPoint, _ rect:[String:Double], _ requestId:Int) -> Bool {
    guard CGPreflightScreenCaptureAccess(), AXIsProcessTrusted(),
          let root=ProcessInfo.processInfo.environment["COU7_ROOT"],
          let harness=ProcessInfo.processInfo.environment["COU7_HARNESS"],
          let node=ProcessInfo.processInfo.environment["COU7_NODE"] else { return false }
    let scratch=URL(fileURLWithPath:root).appendingPathComponent("field-verify-\(requestId).png")
    let done=DispatchSemaphore(value:0)
    var captured=false,frame=CGRect.zero,windowId:CGWindowID=0,width=0,height=0
    SCShareableContent.getExcludingDesktopWindows(true,onScreenWindowsOnly:true) { content,error in
        guard let content,error == nil else { done.signal(); return }
        let windows=content.windows.filter { $0.owningApplication?.processID == target && $0.frame.width > 100 && $0.frame.height > 100 }
        guard windows.count == 1 else { done.signal(); return }
        let window=windows[0],filter=SCContentFilter(desktopIndependentWindow:window),config=SCStreamConfiguration()
        config.width=max(1,Int(window.frame.width));config.height=max(1,Int(window.frame.height))
        SCScreenshotManager.captureImage(contentFilter:filter,configuration:config) { image,error in
            guard let image,error == nil,let output=CGImageDestinationCreateWithURL(scratch as CFURL,"public.png" as CFString,1,nil) else { done.signal(); return }
            CGImageDestinationAddImage(output,image,nil);captured=CGImageDestinationFinalize(output)
            frame=window.frame;windowId=window.windowID;width=image.width;height=image.height;done.signal()
        }
    }
    guard done.wait(timeout:.now() + 12) == .success,captured,width == Int(frame.width),height == Int(frame.height) else { return false }
    defer { try? FileManager.default.removeItem(at:scratch) }
    let info=(CGWindowListCopyWindowInfo([.optionOnScreenOnly,.excludeDesktopElements],kCGNullWindowID) as? [[String:Any]]) ?? []
    let entry=info.first { ($0[kCGWindowOwnerPID as String] as? Int) == Int(target) && ($0[kCGWindowNumber as String] as? Int) == Int(windowId) }
    var boundsMatch=false
    if let b=entry?[kCGWindowBounds as String] as? [String:Any],let x=b["X"] as? Double,let y=b["Y"] as? Double,
       let w=b["Width"] as? Double,let h=b["Height"] as? Double { boundsMatch = CGRect(x:x,y:y,width:w,height:h) == frame }
    var hits=true
    for _ in 0..<2 {
        var element:AXUIElement?,pid:pid_t=0
        let error=AXUIElementCopyElementAtPosition(AXUIElementCreateSystemWide(),Float(point.x),Float(point.y),&element)
        let pidError=element.map { AXUIElementGetPid($0,&pid) } ?? .failure
        if error != .success || pidError != .success || pid != target { hits=false }
    }
    let front=DispatchQueue.main.sync { NSWorkspace.shared.frontmostApplication?.processIdentifier == target }
    let meta:[String:Any] = ["point":[Double(point.x),Double(point.y)],"origin":[Double(frame.minX),Double(frame.minY)],"rect":rect,
        "windowOwned":entry != nil,"windowBoundsUnchanged":boundsMatch,"frontmost":front,"hitTargetTwice":hits,"cachedOwnerVerified":true]
    guard let data=try? JSONSerialization.data(withJSONObject:meta),let json=String(data:data,encoding:.utf8) else { return false }
    let helper=Process(),output=Pipe();helper.executableURL=URL(fileURLWithPath:node)
    helper.arguments=["\(harness)/.github/cou7-macos/field-fallback-plan.cjs",scratch.path,"\(harness)/.github/cou7-macos",control,json]
    helper.standardOutput=output;helper.standardError=FileHandle.nullDevice
    do {
        try helper.run();helper.waitUntilExit();let bytes=output.fileHandleForReading.readDataToEndOfFile()
        guard helper.terminationStatus == 0,let result=(try? JSONSerialization.jsonObject(with:bytes)) as? [String:Any] else { return false }
        return result["matched"] as? Bool == true
    } catch { return false }
}

func startActorServer(_ target: pid_t) {
    let signals = ActorSignals()
    let callback: AXObserverCallback = { _, _, _, refcon in
        guard let refcon else { return }
        Unmanaged<ActorSignals>.fromOpaque(refcon).takeUnretainedValue().semaphore.signal()
    }
    var observer: AXObserver?
    let observerError = AXObserverCreate(target, callback, &observer)
    var subscriptions = 0
    if observerError == .success, let observer {
        signals.observer = observer
        let app = AXUIElementCreateApplication(target)
        let windows = (axValue(app, kAXWindowsAttribute).1 as? [AXUIElement]) ?? []
        let targets = [app] + windows
        let context = Unmanaged.passUnretained(signals).toOpaque()
        for element in targets {
            for name in ["AXCreated", "AXLayoutChanged", "AXValueChanged", "AXTitleChanged", "AXFocusedUIElementChanged", "AXSelectedChildrenChanged"] {
                if AXObserverAddNotification(observer, element, name as CFString, context) == .success { subscriptions += 1 }
            }
        }
        CFRunLoopAddSource(CFRunLoopGetMain(), AXObserverGetRunLoopSource(observer), .defaultMode)
    }
    emit(["stage":"actor_observer", "axError":observerError.rawValue, "subscriptions":subscriptions])
    DispatchQueue.global(qos:.userInitiated).async {
        var formYOffset = 0
        var focusControl: String?, typedFields = Set<String>()
        var fieldPoint: CGPoint?
        var saveGestureSent = false, confirmGestureSent = false
        var cachedFields:[(AXUIElement,[String:Double])] = []
        var preparedSession:(expected:String,before:Int)?, sessionVisualSent = false
        while let line = readLine() {
            guard let data = line.data(using:.utf8),
                  let request = (try? JSONSerialization.jsonObject(with:data)) as? [String: Any],
                  let id = request["id"] as? Int, let op = request["op"] as? String else { continue }
            if op == "quit" { emit(["stage":"actor_response", "id":id, "ok":true]); exit(0) }
            if op == "prepare_session_copy" {
                guard #available(macOS 15.4, *), let expected=request["name"] as? String,
                      expected.range(of:"^wi-job-[0-9a-f-]{36}$",options:.regularExpression) != nil,
                      preparedSession == nil, !sessionVisualSent,
                      DispatchQueue.main.sync(execute:{NSWorkspace.shared.frontmostApplication?.processIdentifier == target}),
                      AXIsProcessTrusted(), CGPreflightPostEventAccess(), CGPreflightScreenCaptureAccess() else {
                    emit(["stage":"actor_response","id":id,"ok":false,"reason":"clipboard_precondition_invalid"]); continue
                }
                let board=NSPasteboard.general
                guard board.accessBehavior == .alwaysAllow else {
                    emit(["stage":"actor_response","id":id,"ok":false,"reason":"clipboard_read_not_preapproved","clipboardReadAttempted":false]); continue
                }
                board.clearContents()
                guard board.setString("COU7-sentinel-\(UUID().uuidString)",forType:.string) else {
                    emit(["stage":"actor_response","id":id,"ok":false,"reason":"clipboard_sentinel_failed"]); continue
                }
                preparedSession=(expected,board.changeCount)
                emit(["stage":"actor_response","id":id,"ok":true,"readAllowed":true,"sentinelSeeded":true]); continue
            }
            if op == "verify_session_copy" {
                guard #available(macOS 15.4, *), let prepared=preparedSession, sessionVisualSent else {
                    emit(["stage":"actor_response","id":id,"ok":false,"reason":"clipboard_copy_not_observed"]); continue
                }
                preparedSession=nil
                _ = signals.semaphore.wait(timeout:.now() + 2)
                let board=NSPasteboard.general, allowed=board.accessBehavior == .alwaysAllow, changed=board.changeCount > prepared.before
                let exact=allowed && changed && board.string(forType:.string) == prepared.expected
                emit(["stage":"actor_response","id":id,"ok":exact,"interface":"guarded_native_input_and_preapproved_pasteboard",
                      "readAllowed":allowed,"sentinelSeeded":true,"changeObserved":changed,"matchesInstalledCLI":exact]); continue
            }
            if op == "copy_session" || op == "copy_handoff" {
                guard #available(macOS 15.4, *), let expected = request["name"] as? String,
                      expected.utf8.count <= 1024*1024,
                      (op == "copy_session" ? expected.range(of:"^wi-job-[0-9a-f-]{36}$", options:.regularExpression) != nil :
                        expected.contains("Heading: # macOS Native Checkpoint") && expected.contains("Next action: compare the heading with the saved criteria.")) else {
                    emit(["stage":"actor_response","id":id,"ok":false,"reason":"clipboard_precondition_invalid"]); continue
                }
                let board = NSPasteboard.general
                guard board.accessBehavior == .alwaysAllow else {
                    emit(["stage":"actor_response","id":id,"ok":false,"reason":"clipboard_read_not_preapproved","clipboardReadAttempted":false]); continue
                }
                let front = DispatchQueue.main.sync { NSWorkspace.shared.frontmostApplication?.processIdentifier == target }
                let copyLabel = op == "copy_session" ? "Copy session ID" : "Copy saved handoff. Source: Terminal screen capture. Next action: Review the handoff against the acceptance criteria."
                let scan = actorScan(target,copyLabel,"AXButton")
                var owner:pid_t = 0
                guard front, AXIsProcessTrusted(), scan.error == .success, scan.windowCount == 1, !scan.truncated,
                      scan.found.count == 1, AXUIElementGetPid(scan.found[0], &owner) == .success, owner == target,
                      axValue(scan.found[0], kAXEnabledAttribute).1 as? Bool == true else {
                    emit(["stage":"actor_response","id":id,"ok":false,"reason":"clipboard_target_unavailable","gestureCount":0]); continue
                }
                board.clearContents()
                let seeded = board.setString("COU7-sentinel-\(UUID().uuidString)", forType:.string)
                let before = board.changeCount
                guard seeded else { emit(["stage":"actor_response","id":id,"ok":false,"reason":"clipboard_sentinel_failed","gestureCount":0]); continue }
                var discarded = 0
                while discarded < 128 && signals.semaphore.wait(timeout:.now()) == .success { discarded += 1 }
                let action = AXUIElementPerformAction(scan.found[0], kAXPressAction as CFString)
                guard action == .success else {
                    emit(["stage":"actor_response","id":id,"ok":false,"reason":"clipboard_copy_action_failed","gestureCount":1,"axError":action.rawValue]); continue
                }
                _ = signals.semaphore.wait(timeout:.now() + 2)
                let allowed = board.accessBehavior == .alwaysAllow, changed = board.changeCount > before
                let exact = allowed && changed && board.string(forType:.string) == expected
                emit(["stage":"actor_response","id":id,"ok":exact,"interface":"native_AX_and_preapproved_pasteboard",
                      "gestureCount":1,"readAllowed":allowed,"sentinelSeeded":seeded,"changeObserved":changed,"matchesInstalledCLI":exact])
                continue
            }
            if ["type_title_fixture", "type_criteria_fixture", "type_actor_fixture"].contains(op) {
                let isTitle = op == "type_title_fixture"
                let isActor = op == "type_actor_fixture"
                let control = isTitle ? "Title field" : isActor ? "Actor field" : "Criteria field"
                let fixture = isTitle ? "macOS native checkpoint" : isActor ? "Operator" : "Name the first heading.\nGive a concrete next action."
                let front = DispatchQueue.main.sync { NSWorkspace.shared.frontmostApplication?.processIdentifier == target }
                let (error, raw) = axValue(AXUIElementCreateApplication(target), kAXFocusedUIElementAttribute)
                var owner: pid_t = 0
                let focused = raw.flatMap { CFGetTypeID($0) == AXUIElementGetTypeID() ? ($0 as! AXUIElement) : nil }
                let ownerError = focused.map { AXUIElementGetPid($0, &owner) } ?? .failure
                let modifiers = CGEventSource.flagsState(.combinedSessionState).intersection([.maskCommand,.maskControl,.maskAlternate])
                guard focusControl == control, !typedFields.contains(control), front, AXIsProcessTrusted(), CGPreflightPostEventAccess(),
                      error == .success, ownerError == .success, owner == target, modifiers.isEmpty, let fieldPoint else {
                    emit(["stage":"actor_response", "id":id, "ok":false, "reason":"field_input_guard_failed", "eventCount":0]); continue
                }
                let windows = (axValue(AXUIElementCreateApplication(target), kAXWindowsAttribute).1 as? [AXUIElement]) ?? []
                var queue = windows, matches:[AXUIElement] = [], visited = 0
                while !queue.isEmpty && visited < 1200 {
                    let element=queue.removeFirst(); visited += 1
                    if axValue(element,kAXRoleAttribute).1 as? String == "AXTextField", let r = axRect(element),
                       let x=r["x"], let y=r["y"], let w=r["width"], let h=r["height"],
                       CGRect(x:x,y:y,width:w,height:h).contains(fieldPoint) { matches.append(element) }
                    if let children = axValue(element,kAXChildrenAttribute).1 as? [AXUIElement] { queue.append(contentsOf:children) }
                }
                var cacheUsed = false
                if queue.isEmpty && matches.isEmpty {
                    for (element,oldRect) in cachedFields {
                        guard let current = axRect(element), current == oldRect,
                              let x=current["x"], let y=current["y"], let w=current["width"], let h=current["height"],
                              CGRect(x:x,y:y,width:w,height:h).contains(fieldPoint) else { continue }
                        var candidateOwner:pid_t = 0
                        if AXUIElementGetPid(element,&candidateOwner) == .success && candidateOwner == target { matches.append(element) }
                    }
                    cacheUsed = matches.count == 1
                }
                var visualFallback = false
                if queue.isEmpty && matches.isEmpty {
                    let oldRects = cachedFields.map { $0.1 }.filter { r in
                        guard let x=r["x"],let y=r["y"],let w=r["width"],let h=r["height"] else { return false }
                        return CGRect(x:x,y:y,width:w,height:h).contains(fieldPoint)
                    }
                    if oldRects.count == 1 { visualFallback = verifyVisibleField(target,control,fieldPoint,oldRects[0],id) }
                }
                guard queue.isEmpty, matches.count == 1 || visualFallback else {
                    emit(["stage":"actor_response", "id":id, "ok":false, "reason":"field_nonunique", "eventCount":0, "matches":matches.count, "cachedFields":cachedFields.count]); continue
                }
                if let element=matches.first {
                    var fieldOwner:pid_t = 0
                    guard AXUIElementGetPid(element, &fieldOwner) == .success, fieldOwner == target else {
                        emit(["stage":"actor_response", "id":id, "ok":false, "reason":"field_pid_mismatch", "eventCount":0]); continue
                    }
                }
                var hit:AXUIElement?,hitOwner:pid_t = 0
                let hitError=AXUIElementCopyElementAtPosition(AXUIElementCreateSystemWide(),Float(fieldPoint.x),Float(fieldPoint.y),&hit)
                let hitPidError=hit.map { AXUIElementGetPid($0,&hitOwner) } ?? .failure
                guard hitError == .success, hitPidError == .success, hitOwner == target,
                      DispatchQueue.main.sync(execute:{ NSWorkspace.shared.frontmostApplication?.processIdentifier == target }) else {
                    emit(["stage":"actor_response", "id":id, "ok":false, "reason":"field_hit_or_focus_changed", "eventCount":0]); continue
                }
                var discarded = 0
                while discarded < 128 && signals.semaphore.wait(timeout:.now()) == .success { discarded += 1 }
                var subscription:AXError = .failure
                if let observer = signals.observer,let element=matches.first {
                    subscription = AXObserverAddNotification(observer,element,kAXValueChangedNotification as CFString,Unmanaged.passUnretained(signals).toOpaque())
                }
                var events:[CGEvent] = []
                for unit in fixture.utf16 {
                    let key:CGKeyCode = unit == 10 ? 36 : 0
                    guard let down = CGEvent(keyboardEventSource:nil, virtualKey:key, keyDown:true),
                          let up = CGEvent(keyboardEventSource:nil, virtualKey:key, keyDown:false) else { events = []; break }
                    if unit != 10 {
                        let code:[UniChar] = [unit]
                        code.withUnsafeBufferPointer { buffer in
                            down.keyboardSetUnicodeString(stringLength:1, unicodeString:buffer.baseAddress!)
                            up.keyboardSetUnicodeString(stringLength:1, unicodeString:buffer.baseAddress!)
                        }
                    }
                    down.flags = []; up.flags = []; events.append(down); events.append(up)
                }
                guard events.count == fixture.utf16.count * 2 else {
                    emit(["stage":"actor_response", "id":id, "ok":false, "reason":"field_event_creation_failed", "eventCount":0]); continue
                }
                typedFields.insert(control)
                for event in events { event.post(tap:.cghidEventTap) }
                let notification = signals.semaphore.wait(timeout:.now() + 3)
                emit(["stage":"actor_response", "id":id, "ok":true, "interface":"native_unicode_key_events",
                      "control":control, "eventCount":events.count, "fixtureCharacters":events.count / 2, "repeatAllowed":false,
                      "cachedFieldUsed":cacheUsed, "systemAXHitMatchesTarget":true,
                      "freshVisualFallbackUsed":visualFallback,
                      "notificationSubscription":subscription.rawValue, "notificationObserved":notification == .success,
                      "priorSignalsDiscarded":discarded, "boundedWaitSeconds":3])
                continue
            }
            if op == "focus_info" {
                let front = DispatchQueue.main.sync { NSWorkspace.shared.frontmostApplication?.processIdentifier == target }
                let (error, raw) = axValue(AXUIElementCreateApplication(target), kAXFocusedUIElementAttribute)
                if front, error == .success, let raw, CFGetTypeID(raw) == AXUIElementGetTypeID() {
                    let focused = raw as! AXUIElement
                    var owner: pid_t = 0
                    let pidError = AXUIElementGetPid(focused, &owner)
                    let role = axValue(focused, kAXRoleAttribute).1 as? String ?? "unavailable"
                    emit(["stage":"actor_response", "id":id, "ok":pidError == .success && owner == target,
                          "interface":"native_AX_readonly", "inspection":"focused_control", "role":role,
                          "rect":axRect(focused) as Any? ?? NSNull(), "axError":error.rawValue, "pidError":pidError.rawValue])
                } else {
                    emit(["stage":"actor_response", "id":id, "ok":false, "reason":"focused_control_unavailable", "axError":error.rawValue, "targetFrontmost":front])
                }
                continue
            }
            if op == "inspect_detail" || op == "inspect_delegate" {
                let front = DispatchQueue.main.sync { NSWorkspace.shared.frontmostApplication?.processIdentifier == target }
                if op == "inspect_delegate" { cachedFields = [] }
                let (error, raw) = axValue(AXUIElementCreateApplication(target), kAXWindowsAttribute)
                var queue = (raw as? [AXUIElement]) ?? [], visited = 0
                var controls:[[String:Any]] = []
                var delegateFields:[(AXUIElement,[String:Double])] = []
                let allow:Set<String> = ["Delegate","Confirm delegation","Open delegation","Open work item","Open work item macOS native checkpoint","Read saved handoff","Saved handoff","Back to work item","Back to work items","Copy session ID","Copy saved handoff","Copy saved handoff. Source: Terminal screen capture. Next action: Review the handoff against the acceptance criteria.","Work items","Result ready","macOS native checkpoint","Actor name","Cancel","verifier","Responsible role"]
                while !queue.isEmpty && visited < 1200 {
                    let element=queue.removeFirst(); visited += 1
                    let role=axValue(element,kAXRoleAttribute).1 as? String ?? "unknown"
                    let title=axValue(element,kAXTitleAttribute).1 as? String ?? ""
                    let description=axValue(element,kAXDescriptionAttribute).1 as? String ?? ""
                    if op == "inspect_delegate" && ["AXTextField","AXTextArea"].contains(role) {
                        var owner:pid_t = 0
                        if let rect=axRect(element),AXUIElementGetPid(element,&owner) == .success,owner == target { delegateFields.append((element,rect)) }
                        let (valueError,value)=axValue(element,kAXValueAttribute)
                        var settable:DarwinBoolean = false
                        let settableError=AXUIElementIsAttributeSettable(element,kAXValueAttribute as CFString,&settable)
                        controls.append(["role":role,"title":allow.contains(title) ? title : "redacted",
                            "description":allow.contains(description) ? description : "redacted","rect":axRect(element) as Any? ?? NSNull(),
                            "valueError":valueError.rawValue,"valueLength":(value as? String)?.count as Any? ?? NSNull(),
                            "valueSettable":settable.boolValue,"settableError":settableError.rawValue])
                    } else if allow.contains(title) || allow.contains(description) {
                        let (enabledError, enabled)=axValue(element,kAXEnabledAttribute)
                        var actions:CFArray?
                        let actionError=AXUIElementCopyActionNames(element,&actions)
                        controls.append(["role":role,"title":allow.contains(title) ? title : "redacted",
                            "description":allow.contains(description) ? description : "redacted",
                            "enabled":enabled as Any? ?? NSNull(),"enabledError":enabledError.rawValue,
                            "pressSupported":((actions as? [String]) ?? []).contains(kAXPressAction),"actionError":actionError.rawValue,
                            "rect":axRect(element) as Any? ?? NSNull()])
                    }
                    if let children=axValue(element,kAXChildrenAttribute).1 as? [AXUIElement] { queue.append(contentsOf:children) }
                }
                if op == "inspect_delegate" && error == .success && queue.isEmpty && delegateFields.count == 1 { cachedFields = delegateFields }
                emit(["stage":"actor_response","id":id,"ok":front && error == .success && queue.isEmpty,
                      "interface":"native_AX_readonly","inspection":op == "inspect_detail" ? "detail" : "delegate_form","visited":visited,"truncated":!queue.isEmpty,"controls":controls])
                continue
            }
            if op == "inspect_form" {
                let front = DispatchQueue.main.sync { NSWorkspace.shared.frontmostApplication?.processIdentifier == target }
                guard AXIsProcessTrusted(), front else {
                    emit(["stage":"actor_response", "id":id, "ok":false, "reason":"form_focus_or_authority_missing"]); continue
                }
                let app = AXUIElementCreateApplication(target)
                let (error, raw) = axValue(app, kAXWindowsAttribute)
                var queue = (raw as? [AXUIElement]) ?? []
                var visited = 0, fields = 0
                var freshFields:[(AXUIElement,[String:Double])] = []
                var controls: [[String: Any]] = []
                let allow: Set<String> = ["Save work item", "Refresh roles", "macOS fixture · verifier", "Title", "Acceptance criteria, one criterion per line"]
                while !queue.isEmpty && visited < 1200 {
                    let element = queue.removeFirst(); visited += 1
                    let role = (axValue(element, kAXRoleAttribute).1 as? String) ?? "unknown"
                    let title = (axValue(element, kAXTitleAttribute).1 as? String) ?? ""
                    let description = (axValue(element, kAXDescriptionAttribute).1 as? String) ?? ""
                    if role == "AXTextField" || role == "AXTextArea" {
                        fields += 1
                        var owner:pid_t = 0
                        if let rect = axRect(element),AXUIElementGetPid(element,&owner) == .success,owner == target { freshFields.append((element,rect)) }
                        let (valueError, value) = axValue(element, kAXValueAttribute)
                        var settable: DarwinBoolean = false
                        let settableError = AXUIElementIsAttributeSettable(element, kAXValueAttribute as CFString, &settable)
                        controls.append(["role":role, "title":allow.contains(title) ? title : "redacted",
                            "description":allow.contains(description) ? description : "redacted",
                            "valueError":valueError.rawValue, "valueLength":(value as? String)?.count as Any? ?? NSNull(),
                            "valueSettable":settable.boolValue, "settableError":settableError.rawValue, "rect":axRect(element) as Any? ?? NSNull()])
                    } else if allow.contains(title) || allow.contains(description) {
                        let (_, enabled) = axValue(element, kAXEnabledAttribute)
                        let (selectedError, selected) = axValue(element, kAXSelectedAttribute)
                        controls.append(["role":role, "title":allow.contains(title) ? title : "redacted",
                            "description":allow.contains(description) ? description : "redacted", "enabled":enabled as Any? ?? NSNull(),
                            "selected":selected as Any? ?? NSNull(), "selectedError":selectedError.rawValue,
                            "rect":axRect(element) as Any? ?? NSNull()])
                    }
                    if let children = axValue(element, kAXChildrenAttribute).1 as? [AXUIElement] { queue.append(contentsOf:children) }
                }
                if error == .success && queue.isEmpty && freshFields.count == 2 { cachedFields = freshFields }
                emit(["stage":"actor_response", "id":id, "ok":error == .success && queue.isEmpty,
                      "interface":"native_AX_readonly", "inspection":"form", "fields":fields,
                      "visited":visited, "truncated":!queue.isEmpty, "controls":controls])
                continue
            }
            if op == "visual_press" {
                let front = DispatchQueue.main.sync { NSWorkspace.shared.frontmostApplication?.processIdentifier == target }
                guard let control = request["name"] as? String, ["Work items","New work item","Open work item macOS native checkpoint","Copy session ID","Title field","Criteria field","Select role","Save work item","Actor field","Confirm delegation"].contains(control),
                      control != "Save work item" || !saveGestureSent,
                      control != "Confirm delegation" || (!confirmGestureSent && typedFields.contains("Actor field")),
                      control != "Copy session ID" || (preparedSession != nil && !sessionVisualSent),
                      AXIsProcessTrusted(), CGPreflightPostEventAccess(),
                      CGPreflightScreenCaptureAccess(), front,
                      let directory = ProcessInfo.processInfo.environment["COU7_EVIDENCE"],
                      let harness = ProcessInfo.processInfo.environment["COU7_HARNESS"],
                      let node = ProcessInfo.processInfo.environment["COU7_NODE"] else {
                    emit(["stage":"actor_response", "id":id, "ok":false, "reason":"visual_permission_or_focus_missing"]); continue
                }
                let done = DispatchSemaphore(value:0)
                var captured = false, frame = CGRect.zero, windowID: CGWindowID = 0, width = 0, height = 0
                let imageName = control == "Work items" ? "visual-before-native.png" : "visual-form-before-native.png"
                let inputControl = ["Title field","Criteria field","Select role","Save work item","Actor field","Confirm delegation"].contains(control)
                let privateCapture = inputControl || control == "Open work item macOS native checkpoint" || control == "Copy session ID"
                let imageDir = privateCapture ? (ProcessInfo.processInfo.environment["COU7_ROOT"] ?? directory) : directory
                let imageURL = URL(fileURLWithPath:imageDir).appendingPathComponent(privateCapture ? "input-before-private.png" : imageName)
                SCShareableContent.getExcludingDesktopWindows(true, onScreenWindowsOnly:true) { content, error in
                    guard let content, error == nil else { done.signal(); return }
                    let windows = content.windows.filter { $0.owningApplication?.processID == target && $0.frame.width > 100 && $0.frame.height > 100 }
                    guard windows.count == 1 else { done.signal(); return }
                    let window = windows[0]
                    let filter = SCContentFilter(desktopIndependentWindow:window)
                    let config = SCStreamConfiguration()
                    config.width = max(1, Int(window.frame.width)); config.height = max(1, Int(window.frame.height))
                    SCScreenshotManager.captureImage(contentFilter:filter, configuration:config) { image, error in
                        guard let image, error == nil,
                              let destination = CGImageDestinationCreateWithURL(imageURL as CFURL, "public.png" as CFString, 1, nil) else { done.signal(); return }
                        CGImageDestinationAddImage(destination, image, nil)
                        captured = CGImageDestinationFinalize(destination)
                        frame = window.frame; windowID = window.windowID; width = image.width; height = image.height
                        done.signal()
                    }
                }
                guard done.wait(timeout:.now() + 12) == .success, captured,
                      width == Int(frame.width), height == Int(frame.height) else {
                    emit(["stage":"actor_response", "id":id, "ok":false, "reason":"visual_capture_or_scale_invalid"]); continue
                }
                let helper = Process(); let pipe = Pipe()
                helper.executableURL = URL(fileURLWithPath:node)
                let planScript = control == "Work items" ? "visual-plan.cjs" : control == "New work item" ? "visual-form-plan.cjs" : control == "Open work item macOS native checkpoint" ? "visual-reopened-item-plan.cjs" : control == "Copy session ID" ? "visual-linked-session-plan.cjs" : control == "Save work item" ? "visual-save-plan.cjs" : control == "Confirm delegation" ? "visual-confirm-plan.cjs" : control == "Actor field" ? "visual-delegate-plan.cjs" : "visual-input-plan.cjs"
                helper.arguments = ["\(harness)/.github/cou7-macos/\(planScript)", imageURL.path,
                                    "\(harness)/.github/cou7-macos", String(Double(frame.minX)), String(Double(frame.minY))]
                if control == "Save work item" { helper.arguments?.append("\(directory)/form-native.png") }
                else if control == "Confirm delegation" { helper.arguments?.append("\(directory)/actor-native.png") }
                else if inputControl { helper.arguments?.append(control) }
                helper.standardOutput = pipe; helper.standardError = FileHandle.nullDevice
                do { try helper.run(); helper.waitUntilExit() } catch {
                    emit(["stage":"actor_response", "id":id, "ok":false, "reason":"visual_plan_process_failed"]); continue
                }
                let planData = pipe.fileHandleForReading.readDataToEndOfFile()
                let parsedPlan = (try? JSONSerialization.jsonObject(with:planData)) as? [String: Any]
                guard helper.terminationStatus == 0,
                      let plan = parsedPlan,
                      plan["matched"] as? Bool == true, let point = plan["point"] as? [Double], point.count == 2 else {
                    emit(["stage":"actor_response", "id":id, "ok":false, "reason":"visual_plan_rejected", "plan":parsedPlan as Any? ?? NSNull()]); continue
                }
                let click = CGPoint(x:point[0], y:point[1])
                let info = (CGWindowListCopyWindowInfo([.optionOnScreenOnly,.excludeDesktopElements], kCGNullWindowID) as? [[String: Any]]) ?? []
                let hits = info.filter { entry in
                    guard let b = entry[kCGWindowBounds as String] as? [String: Any],
                          let x = b["X"] as? Double, let y = b["Y"] as? Double,
                          let w = b["Width"] as? Double, let h = b["Height"] as? Double,
                          (entry[kCGWindowAlpha as String] as? Double ?? 1) > 0.01 else { return false }
                    return CGRect(x:x,y:y,width:w,height:h).contains(click)
                }
                let topOwned = (hits.first?[kCGWindowOwnerPID as String] as? Int) == Int(target)
                let topWindowMatches = (hits.first?[kCGWindowNumber as String] as? Int) == Int(windowID)
                let targetRank = hits.firstIndex { ($0[kCGWindowOwnerPID as String] as? Int) == Int(target) && ($0[kCGWindowNumber as String] as? Int) == Int(windowID) }
                let topOwner = hits.first?[kCGWindowOwnerPID as String] as? Int
                let topClass = topOwner == nil ? "none" : topOwner == Int(target) ? "target" : topOwner == Int(getpid()) ? "actor" : "other"
                let targetInfo = info.first { ($0[kCGWindowOwnerPID as String] as? Int) == Int(target) && ($0[kCGWindowNumber as String] as? Int) == Int(windowID) }
                var hitElement: AXUIElement?
                let hitError = AXUIElementCopyElementAtPosition(AXUIElementCreateSystemWide(), Float(click.x), Float(click.y), &hitElement)
                var hitPid: pid_t = 0
                let hitPidError = hitElement.map { AXUIElementGetPid($0, &hitPid) } ?? .failure
                let hitClass = hitError != .success || hitPidError != .success ? "unavailable" : hitPid == target ? "target" : hitPid == getpid() ? "actor" : "other"
                let hitRole = hitElement.flatMap { axValue($0, kAXRoleAttribute).1 as? String } ?? "unavailable"
                let hitTitleMatches = hitElement.flatMap { axValue($0, kAXTitleAttribute).1 as? String } == "Work items"
                var secondElement: AXUIElement?
                let secondError = AXUIElementCopyElementAtPosition(AXUIElementCreateSystemWide(), Float(click.x), Float(click.y), &secondElement)
                var secondPid: pid_t = 0
                let secondPidError = secondElement.map { AXUIElementGetPid($0, &secondPid) } ?? .failure
                let systemHitVerified = hitClass == "target" && secondError == .success && secondPidError == .success && secondPid == target
                guard let current = targetInfo?[kCGWindowBounds as String] as? [String: Any],
                      targetRank != nil, systemHitVerified,
                      let x = current["X"] as? Double, let y = current["Y"] as? Double,
                      let w = current["Width"] as? Double, let h = current["Height"] as? Double,
                      CGRect(x:x,y:y,width:w,height:h) == frame,
                      DispatchQueue.main.sync(execute:{ NSWorkspace.shared.frontmostApplication?.processIdentifier == target }),
                      let down = CGEvent(mouseEventSource:nil, mouseType:.leftMouseDown, mouseCursorPosition:click, mouseButton:.left),
                      let up = CGEvent(mouseEventSource:nil, mouseType:.leftMouseUp, mouseCursorPosition:click, mouseButton:.left) else {
                    emit(["stage":"actor_response", "id":id, "ok":false, "reason":"visual_hit_or_geometry_guard_failed",
                          "topmostOwned":topOwned, "windowIdMatches":topWindowMatches, "topClass":topClass,
                          "topLayer":hits.first?[kCGWindowLayer as String] as Any? ?? NSNull(),
                          "topAlpha":hits.first?[kCGWindowAlpha as String] as Any? ?? NSNull(),
                          "topBounds":hits.first?[kCGWindowBounds as String] as Any? ?? NSNull(),
                          "targetRank":targetRank as Any? ?? NSNull(), "targetBounds":targetInfo?[kCGWindowBounds as String] as Any? ?? NSNull(),
                          "axHitError":hitError.rawValue, "axHitPidError":hitPidError.rawValue, "axHitClass":hitClass,
                          "axHitRole":hitRole, "axHitTitleMatches":hitTitleMatches,
                          "secondAxHitError":secondError.rawValue, "secondAxHitPidError":secondPidError.rawValue,
                          "secondAxHitMatchesTarget":secondPid == target,
                          "frame":["x":frame.minX,"y":frame.minY,"width":frame.width,"height":frame.height], "point":point]); continue
                }
                down.setIntegerValueField(.mouseEventClickState, value:1)
                up.setIntegerValueField(.mouseEventClickState, value:1)
                if control == "New work item", let local = plan["local"] as? [Double], local.count == 2 {
                    formYOffset = Int(local[1]) - 285
                }
                if control == "Title field", let local = plan["local"] as? [Double], local.count == 2 {
                    formYOffset = Int(local[1]) - 385
                }
                if inputControl || control == "Copy session ID" {
                    var discarded = 0
                    while discarded < 128 && signals.semaphore.wait(timeout:.now()) == .success { discarded += 1 }
                }
                if control == "Save work item" { saveGestureSent = true }
                if control == "Confirm delegation" { confirmGestureSent = true }
                if control == "Copy session ID" { sessionVisualSent = true }
                down.post(tap:.cghidEventTap); up.post(tap:.cghidEventTap)
                let focusNotification = inputControl ? signals.semaphore.wait(timeout:.now() + 3) == .success : false
                focusControl = ["Title field","Criteria field","Actor field"].contains(control) ? control : nil
                fieldPoint = focusControl == nil ? nil : click
                emit(["stage":"actor_response", "id":id, "ok":true, "interface":"ScreenCaptureKit_guarded_CGEvent", "gestureCount":1,
                      "control":control,
                      "local":plan["local"] as Any? ?? NSNull(), "origin":plan["origin"] as Any? ?? NSNull(), "scores":plan["scores"] as Any? ?? NSNull(),
                      "textStability":plan["textStability"] as Any? ?? NSNull(),
                      "actorStability":plan["actorStability"] as Any? ?? NSNull(),
                      "systemAXHitMatchesTargetTwice":true, "rawWindowListTargetRank":targetRank as Any? ?? NSNull(),
                      "focusNotificationObserved":focusNotification, "targetGeometryUnchanged":true])
                continue
            }
            if op == "capture" {
                let front = DispatchQueue.main.sync { NSWorkspace.shared.frontmostApplication?.processIdentifier == target }
                guard CGPreflightScreenCaptureAccess(), front,
                      let directory = ProcessInfo.processInfo.environment["COU7_EVIDENCE"],
                      let captureName = request["name"] as? String, ["failure","after","title","form","role","detail","delegate","actor","reopened","reopened-items","reopened-item","handoff","delegation"].contains(captureName) else {
                    emit(["stage":"actor_response", "id":id, "ok":false, "reason":"capture_permission_or_focus_missing"]); continue
                }
                let done = DispatchSemaphore(value:0)
                var result: [String: Any] = ["ok":false, "reason":"capture_not_completed"]
                SCShareableContent.getExcludingDesktopWindows(true, onScreenWindowsOnly:true) { content, error in
                    guard let content, error == nil else {
                        let e = error as NSError?
                        result = ["ok":false, "reason":"shareable_content_failed", "errorCode":e?.code as Any? ?? NSNull()]
                        done.signal(); return
                    }
                    let windows = content.windows.filter { $0.owningApplication?.processID == target && $0.frame.width > 100 && $0.frame.height > 100 }
                    guard windows.count == 1 else {
                        result = ["ok":false, "reason":"capture_owned_window_nonunique", "windowCount":windows.count]
                        done.signal(); return
                    }
                    let window = windows[0]
                    let filter = SCContentFilter(desktopIndependentWindow:window)
                    let config = SCStreamConfiguration()
                    config.width = max(1, Int(window.frame.width)); config.height = max(1, Int(window.frame.height))
                    SCScreenshotManager.captureImage(contentFilter:filter, configuration:config) { image, error in
                        guard let image, error == nil else {
                            let e = error as NSError?
                            result = ["ok":false, "reason":"capture_image_failed", "errorCode":e?.code as Any? ?? NSNull()]
                            done.signal(); return
                        }
                        let url = URL(fileURLWithPath:directory).appendingPathComponent("\(captureName)-native.png")
                        if ["title","form","role","detail","delegate","actor","reopened","reopened-items","reopened-item","handoff","delegation","failure"].contains(captureName) {
                            guard let root = ProcessInfo.processInfo.environment["COU7_ROOT"],
                                  let harness = ProcessInfo.processInfo.environment["COU7_HARNESS"],
                                  let node = ProcessInfo.processInfo.environment["COU7_NODE"] else {
                                result = ["ok":false, "reason":"redaction_environment_missing"]; done.signal(); return
                            }
                            let scratch = URL(fileURLWithPath:root).appendingPathComponent("capture-\(id).png")
                            guard let destination = CGImageDestinationCreateWithURL(scratch as CFURL, "public.png" as CFString, 1, nil) else {
                                result = ["ok":false, "reason":"redaction_scratch_failed"]; done.signal(); return
                            }
                            CGImageDestinationAddImage(destination, image, nil)
                            guard CGImageDestinationFinalize(destination) else {
                                result = ["ok":false, "reason":"redaction_scratch_write_failed"]; done.signal(); return
                            }
                            let helper = Process()
                            helper.executableURL = URL(fileURLWithPath:node)
                            let delegateView = ["delegate","actor"].contains(captureName)
                            let redactionTop = ["reopened-items","handoff","delegation"].contains(captureName) ? 650 : ["detail","reopened","reopened-item"].contains(captureName) ? 530 : delegateView ? 244 : 315 + formYOffset
                            helper.arguments = delegateView ? ["\(harness)/.github/cou7-macos/redact-delegate.cjs", scratch.path, url.path, "\(harness)/.github/cou7-macos"] :
                                ["\(harness)/.github/cou7-macos/redact-png.cjs", scratch.path, url.path, String(redactionTop), "900"]
                            let output = Pipe()
                            helper.standardOutput = output; helper.standardError = FileHandle.nullDevice
                            do {
                                try helper.run(); helper.waitUntilExit()
                                let data=output.fileHandleForReading.readDataToEndOfFile()
                                guard helper.terminationStatus == 0,
                                      let report=(try? JSONSerialization.jsonObject(with:data)) as? [String:Any],
                                      report["verified"] as? Bool == true, let redactionRight=report["right"] as? Int else { throw NSError(domain:"cou7_redaction", code:1) }
                                let formMatched = !delegateView || report["matched"] as? Bool == true
                                result = ["ok":formMatched, "interface":"ScreenCaptureKit_owned_window", "width":image.width, "height":image.height,
                                          "redactedBand":true, "redactedPathBand":(["failure","reopened","reopened-items","reopened-item","handoff","delegation"].contains(captureName) == false),
                                          "syntheticPathMayRemain":["failure","reopened","reopened-items","reopened-item","handoff","delegation"].contains(captureName), "redactionTop":redactionTop,"redactionRight":redactionRight,
                                          "reason":formMatched ? NSNull() : (report["reason"] as? String ?? "delegate_form_unverified"), "diagnosticFrameSaved":!formMatched]
                            } catch { result = ["ok":false, "reason":"capture_redaction_failed"] }
                            try? FileManager.default.removeItem(at:scratch)
                            done.signal(); return
                        }
                        guard let destination = CGImageDestinationCreateWithURL(url as CFURL, "public.png" as CFString, 1, nil) else {
                            result = ["ok":false, "reason":"capture_destination_failed"]; done.signal(); return
                        }
                        CGImageDestinationAddImage(destination, image, nil)
                        let saved = CGImageDestinationFinalize(destination)
                        result = ["ok":saved, "interface":"ScreenCaptureKit_owned_window", "width":image.width, "height":image.height]
                        done.signal()
                    }
                }
                if done.wait(timeout:.now() + 12) == .timedOut { result = ["ok":false, "reason":"capture_deadline"] }
                result["stage"] = "actor_response"; result["id"] = id
                emit(result); continue
            }
            guard ["lookup", "wait", "press"].contains(op), let name = request["name"] as? String,
                  ["Work items", "New work item", "Save work item", "Delegate", "Confirm delegation", "Open work item macOS native checkpoint", "Read saved handoff", "Back to work item", "Open delegation", "Copy session ID"].contains(name),
                  let expectedRole = request["role"] as? String,
                  ["AXRadioButton", "AXButton"].contains(expectedRole) else {
                emit(["stage":"actor_response", "id":id, "ok":false, "reason":"unsupported_request"]); continue
            }
            if op == "press" && ["Save work item","Confirm delegation"].contains(name) {
                emit(["stage":"actor_response", "id":id, "ok":false, "reason":"mutation_requires_visual_guard"]); continue
            }
            let front = DispatchQueue.main.sync { NSWorkspace.shared.frontmostApplication?.processIdentifier == target }
            guard AXIsProcessTrusted(), CGPreflightPostEventAccess(), front else {
                emit(["stage":"actor_response", "id":id, "ok":false, "reason":"target_focus_or_authority_missing"]); continue
            }
            var scan = actorScan(target, name, expectedRole)
            var eventCount = 0
            if op == "wait" {
                let deadline = DispatchTime.now() + .seconds(12)
                while scan.error == .success && scan.windowCount == 1 && !scan.truncated && scan.found.isEmpty {
                    if DispatchTime.now().uptimeNanoseconds >= deadline.uptimeNanoseconds { scan = actorScan(target, name, expectedRole); break }
                    let outcome = signals.semaphore.wait(timeout:deadline)
                    if outcome == .success { eventCount += 1 }
                    scan = actorScan(target, name, expectedRole)
                    if outcome == .timedOut { break }
                }
            }
            guard scan.error == .success, scan.windowCount == 1, !scan.truncated, scan.found.count == 1 else {
                emit(["stage":"actor_response", "id":id, "ok":false, "reason":"control_unavailable_or_nonunique", "count":scan.found.count, "visited":scan.visited,
                      "windowCount":scan.windowCount, "axError":scan.error.rawValue, "truncated":scan.truncated, "eventCount":eventCount]); continue
            }
            var owner: pid_t = 0
            let ownerStatus = AXUIElementGetPid(scan.found[0], &owner)
            guard ownerStatus == .success, owner == target else {
                emit(["stage":"actor_response", "id":id, "ok":false, "reason":"control_pid_mismatch", "axError":ownerStatus.rawValue]); continue
            }
            let (enabledStatus, rawEnabled) = axValue(scan.found[0], kAXEnabledAttribute)
            let enabled = (rawEnabled as? Bool) ?? false
            if op == "lookup" || op == "wait" {
                emit(["stage":"actor_response", "id":id, "ok":true, "count":1, "enabled":enabled,
                      "enabledError":enabledStatus.rawValue, "name":name, "role":expectedRole, "eventCount":eventCount]); continue
            }
            guard enabledStatus == .success, enabled else {
                emit(["stage":"actor_response", "id":id, "ok":false, "reason":"control_not_enabled", "enabledError":enabledStatus.rawValue]); continue
            }
            let action = AXUIElementPerformAction(scan.found[0], kAXPressAction as CFString)
            emit(["stage":"actor_response", "id":id, "ok":action == .success, "interface":"AXPress",
                  "name":name, "gestureCount":1, "axError":action.rawValue])
        }
        exit(0)
    }
}

if CommandLine.arguments.count == 3 && CommandLine.arguments[1] == "inspect",
   let target = Int(CommandLine.arguments[2]) {
    let options: CGWindowListOption = [.optionOnScreenOnly, .excludeDesktopElements]
    let windows = (CGWindowListCopyWindowInfo(options, kCGNullWindowID) as? [[String: Any]]) ?? []
    let owned = windows.filter { ($0[kCGWindowOwnerPID as String] as? Int) == target }
    let positive = owned.filter {
        guard let b = $0[kCGWindowBounds as String] as? [String: Any],
              let width = b["Width"] as? Double, let height = b["Height"] as? Double else { return false }
        return width > 100 && height > 100 && (($0[kCGWindowLayer as String] as? Int) == 0)
    }
    let app = NSRunningApplication(processIdentifier: pid_t(target))
    emit(["stage":"desktop_owned_window", "pidExists":app != nil,
          "ownedOnScreenWindows":positive.count, "active":app?.isActive ?? false,
          "executingCpuType":app?.executableArchitecture as Any? ?? NSNull(),
          "screenCaptureClaimed":false])
    let element = AXUIElementCreateApplication(pid_t(target))
    let (windowsError, raw) = axValue(element, kAXWindowsAttribute)
    let appWindows = (raw as? [AXUIElement]) ?? []
    let allowed: Set<String> = ["Workspace", "Work items", "New work item", "Title", "Acceptance criteria",
        "Acceptance criteria, one criterion per line", "Responsible role", "Save work item", "Delegate",
        "Confirm delegation", "Open delegation", "Read saved handoff", "Back to work item", "Copy session ID"]
    var queue = appWindows
    var labels: [[String: String]] = []
    var roles: [String: Int] = [:]
    var visited = 0
    while !queue.isEmpty && visited < 1200 {
        let current = queue.removeFirst(); visited += 1
        let role = (axValue(current, kAXRoleAttribute).1 as? String) ?? "unknown"
        roles[role, default: 0] += 1
        for name in [kAXTitleAttribute, kAXDescriptionAttribute] {
            if let text = axValue(current, name).1 as? String, allowed.contains(text) {
                labels.append(["attribute":name, "value":text, "role":role])
            }
        }
        if let children = axValue(current, kAXChildrenAttribute).1 as? [AXUIElement] { queue.append(contentsOf:children) }
    }
    emit(["stage":"owned_herdr_AX", "windowError":windowsError.rawValue, "windowCount":appWindows.count,
          "visited":visited, "truncated":!queue.isEmpty, "roles":roles, "allowlistedLabels":labels])
    exit(0)
}

guard !session.isEmpty, onConsole == true, locked != true, displays > 0 else {
    emit(["stage":"native_input", "pass":false, "firstFailure":"console_session_or_display_unavailable", "eventPosted":false])
    exit(0)
}
let application = NSApplication.shared
application.setActivationPolicy(.regular)
let window = NSWindow(contentRect:NSRect(x:100, y:100, width:350, height:140),
                      styleMask:[.titled,.closable], backing:.buffered, defer:false)
window.title = "COU7 isolated input probe"
let field = NSTextField(frame:NSRect(x:30,y:55,width:280,height:28))
field.stringValue = ""
window.contentView?.addSubview(field)
window.makeKeyAndOrderFront(nil)
window.makeFirstResponder(field)
application.activate(ignoringOtherApps:true)
DispatchQueue.main.asyncAfter(deadline:.now() + 0.75) {
    let pid = ProcessInfo.processInfo.processIdentifier
    let front = NSWorkspace.shared.frontmostApplication?.processIdentifier == pid
    let visible = window.isVisible
    let key = window.isKeyWindow
    guard ax && post && front && visible && key else {
        let reason = !ax ? "accessibility_not_trusted" : !post ? "event_post_not_authorized" : "owned_window_not_focused"
        emit(["stage":"native_input", "pass":false, "firstFailure":reason,
              "eventPosted":false, "ownedWindowVisible":visible, "ownedWindowKey":key,
              "ownProcessFrontmost":front])
        window.close(); exit(0)
    }
    guard let down = CGEvent(keyboardEventSource:nil, virtualKey:0, keyDown:true),
          let up = CGEvent(keyboardEventSource:nil, virtualKey:0, keyDown:false) else {
        emit(["stage":"native_input", "pass":false, "firstFailure":"event_creation_failed", "eventPosted":false])
        window.close(); exit(0)
    }
    var inputCompleted = false
    var inputObserver: NSObjectProtocol?
    let finishInput: (Bool) -> Void = { observed in
        guard !inputCompleted else { return }
        inputCompleted = true
        if let inputObserver { NotificationCenter.default.removeObserver(inputObserver) }
        emit(["stage":"native_input", "pass":observed, "firstFailure":observed ? NSNull() : "key_postcondition_absent",
              "eventPosted":true, "ownedWindowVisible":visible, "ownedWindowKey":key, "ownProcessFrontmost":front])
        if observed && mode == "textprobe" {
            let board = NSPasteboard.general
            guard #available(macOS 15.4, *) else {
                emit(["stage":"native_pasteboard_preflight", "programmaticReadAllowed":false, "behavior":"unavailable"])
                window.close(); exit(0)
            }
            let behavior = board.accessBehavior
            let behaviorName: String
            switch behavior {
            case .alwaysAllow: behaviorName = "alwaysAllow"
            case .alwaysDeny: behaviorName = "alwaysDeny"
            case .ask: behaviorName = "ask"
            case .default: behaviorName = "default"
            @unknown default: behaviorName = "unknown"
            }
            let readAllowed = behavior == .alwaysAllow
            emit(["stage":"native_pasteboard_preflight", "programmaticReadAllowed":readAllowed, "behavior":behaviorName])
            guard readAllowed else {
                emit(["stage":"native_clipboard_probe", "pass":false, "firstFailure":"pasteboard_programmatic_read_not_preapproved", "clipboardReadAttempted":false])
                window.close(); exit(0)
            }
            let fixture = "COU7 synthetic clipboard"
            board.clearContents()
            guard board.setString(fixture, forType:.string),
                  NSWorkspace.shared.frontmostApplication?.processIdentifier == pid, window.isKeyWindow,
                  postCommandKey(0), postCommandKey(9) else {
                emit(["stage":"native_clipboard_probe", "pass":false, "firstFailure":"paste_event_not_sent"])
                window.close(); exit(0)
            }
            DispatchQueue.main.asyncAfter(deadline:.now() + 0.75) {
                let pasted = field.stringValue == fixture
                board.clearContents()
                let sentinel = "COU7 sentinel"
                let seeded = board.setString(sentinel, forType:.string)
                let before = board.changeCount
                guard pasted, seeded, NSWorkspace.shared.frontmostApplication?.processIdentifier == pid,
                      window.isKeyWindow, postCommandKey(0), postCommandKey(8) else {
                    emit(["stage":"native_clipboard_probe", "pass":false, "pasteExact":pasted, "firstFailure":"copy_event_not_sent"])
                    window.close(); exit(0)
                }
                DispatchQueue.main.asyncAfter(deadline:.now() + 0.75) {
                    let changed = board.changeCount > before
                    let exact = board.string(forType:.string) == fixture
                    emit(["stage":"native_clipboard_probe", "pass":pasted && changed && exact,
                          "pasteExact":pasted, "sentinelReplaced":changed, "copyExact":exact,
                          "firstFailure":pasted && changed && exact ? NSNull() : "clipboard_postcondition_absent"])
                    window.close(); exit(0)
                }
            }
            return
        }
        guard observed, let target = focusTarget else { window.close(); exit(0) }
        guard let targetApp = NSRunningApplication(processIdentifier:target) else {
            emit(["stage":"herdr_native_focus", "pass":false, "firstFailure":"target_process_missing"])
            window.close(); exit(0)
        }
        let appElement = AXUIElementCreateApplication(target)
        var rawWindows: CFTypeRef?
        let windowsError = AXUIElementCopyAttributeValue(appElement, kAXWindowsAttribute as CFString, &rawWindows)
        let targetWindows = (rawWindows as? [AXUIElement]) ?? []
        guard windowsError == .success, targetWindows.count == 1 else {
            emit(["stage":"herdr_native_focus", "pass":false, "firstFailure":"target_AX_window_unavailable_or_nonunique", "axError":windowsError.rawValue, "windowCount":targetWindows.count])
            window.close(); exit(0)
        }
        var owner: pid_t = 0
        let ownerError = AXUIElementGetPid(targetWindows[0], &owner)
        guard ownerError == .success, owner == target else {
            emit(["stage":"herdr_native_focus", "pass":false, "firstFailure":"target_AX_pid_mismatch", "axError":ownerError.rawValue])
            window.close(); exit(0)
        }
        let raise = AXUIElementPerformAction(targetWindows[0], kAXRaiseAction as CFString)
        let activated = targetApp.activate(options:[.activateIgnoringOtherApps])
        DispatchQueue.main.asyncAfter(deadline:.now() + 0.75) {
            let targetFront = NSWorkspace.shared.frontmostApplication?.processIdentifier == target
            let ok = front && targetFront && targetApp.isActive && activated
            emit(["stage":"herdr_native_focus", "pass":ok, "ownWindowWasFrontmost":front,
                  "targetWindowPidMatches":true, "targetFrontmost":targetFront,
                  "targetActive":targetApp.isActive, "activationAccepted":activated, "axRaiseError":raise.rawValue,
                  "actorPosixSession":getsid(0), "targetPosixSession":getsid(target),
                  "targetExecutingCpuType":targetApp.executableArchitecture,
                  "firstFailure":ok ? NSNull() : "target_native_focus_postcondition_absent"])
            if ok && mode == "server" {
                startActorServer(target)
                return
            }
            if ok && mode == "navigate" {
                let (freshError, freshRaw) = axValue(appElement, kAXWindowsAttribute)
                let freshWindows = (freshRaw as? [AXUIElement]) ?? []
                guard freshError == .success, freshWindows.count == 1 else {
                    emit(["stage":"native_navigation", "pass":false, "firstFailure":"fresh_AX_window_unavailable_or_nonunique", "axError":freshError.rawValue, "windowCount":freshWindows.count])
                    window.close(); exit(0)
                }
                var queue = [freshWindows[0]]
                var matches: [AXUIElement] = []
                var visited = 0
                var roles: [String: Int] = [:]
                var knownLabels: [[String: String]] = []
                let (rootChildrenError, _) = axValue(freshWindows[0], kAXChildrenAttribute)
                while !queue.isEmpty && visited < 1200 {
                    let element = queue.removeFirst(); visited += 1
                    let title = axValue(element, kAXTitleAttribute).1 as? String
                    let role = axValue(element, kAXRoleAttribute).1 as? String
                    roles[role ?? "unknown", default: 0] += 1
                    if let title, ["Workspace", "Work items", "New work item"].contains(title) {
                        knownLabels.append(["title":title,"role":role ?? "unknown"])
                    }
                    if title == "Work items" && role == "AXRadioButton" { matches.append(element) }
                    if let children = axValue(element, kAXChildrenAttribute).1 as? [AXUIElement] { queue.append(contentsOf:children) }
                }
                emit(["stage":"navigation_AX_snapshot", "visited":visited, "roles":roles,
                      "knownLabels":knownLabels, "rootChildrenError":rootChildrenError.rawValue,
                      "windowReacquired":true, "truncated":!queue.isEmpty])
                guard queue.isEmpty, matches.count == 1 else {
                    emit(["stage":"native_navigation", "pass":false, "firstFailure":"work_items_control_not_unique", "count":matches.count, "truncated":!queue.isEmpty])
                    window.close(); exit(0)
                }
                var selectedPid: pid_t = 0
                let pidResult = AXUIElementGetPid(matches[0], &selectedPid)
                guard pidResult == .success, selectedPid == target,
                      NSWorkspace.shared.frontmostApplication?.processIdentifier == target else {
                    emit(["stage":"native_navigation", "pass":false, "firstFailure":"work_items_ownership_or_focus_changed"])
                    window.close(); exit(0)
                }
                let action = AXUIElementPerformAction(matches[0], kAXPressAction as CFString)
                emit(["stage":"native_navigation", "interface":"AXPress", "control":"Work items", "gestureCount":1,
                      "actionError":action.rawValue, "accepted":action == .success, "postcondition":"requires_subsequent_readback"])
            }
            window.close(); exit(0)
        }
    }
    inputObserver = NotificationCenter.default.addObserver(forName:NSControl.textDidChangeNotification, object:field, queue:.main) { _ in
        if field.stringValue == "a" { finishInput(true) }
    }
    down.post(tap:.cghidEventTap)
    up.post(tap:.cghidEventTap)
    DispatchQueue.main.asyncAfter(deadline:.now() + 5) { finishInput(field.stringValue == "a") }
}
application.run()
