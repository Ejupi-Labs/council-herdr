package main

import (
  "bufio"
  "encoding/json"
  "fmt"
  "os"
  "path/filepath"
  "strings"
)

func output(v any) { b, _ := json.Marshal(v); fmt.Println(string(b)) }
func main() {
  if strings.Contains(strings.ToLower(filepath.Base(os.Args[0])), "fakevision") {
    if len(os.Args)>3 && os.Args[len(os.Args)-1] == "actor" {
      if os.Getenv("COU7_FAKE_SCENARIO") == "actor_missing" { fmt.Println(`{"actorExact":false}`); os.Exit(1) }
      fmt.Println(`{"actorExact":true}`); return
    }
    if os.Getenv("COU7_FAKE_SCENARIO") == "ocr_missing" { fmt.Println(`{"titleExact":false}`); os.Exit(1) }
    if os.Getenv("COU7_FAKE_SCENARIO") == "criteria_missing" && len(os.Args)>3 { fmt.Println(`{"titleExact":true,"criteriaExact":false}`); os.Exit(1) }
    fmt.Println(`{"titleExact":true,"criteriaExact":true}`); return
  }
  if strings.Contains(strings.ToLower(filepath.Base(os.Args[0])), "fakeapp") {
    if len(os.Args) > 1 && os.Args[1] == "status" {
      overlay := os.Getenv("COU7_FAKE_OVERLAY_FILE"); if overlay == "" { fmt.Println(`{"overlays":["council"]}`); return }
      if _,err:=os.Stat(overlay);err==nil { fmt.Println(`{"overlays":["council"]}`) } else { fmt.Println(`{"overlays":[]}`) }; return
    }
    if len(os.Args) > 2 && os.Args[2] == "space.new" { fmt.Println(`{"terminal":"t2"}`); return }
    if len(os.Args) > 2 && os.Args[2] == "mod.open" { overlay:=os.Getenv("COU7_FAKE_OVERLAY_FILE");if overlay!="" {if _,err:=os.Stat(overlay);err==nil {_=os.Remove(overlay)} else {_=os.WriteFile(overlay,[]byte("open"),0600)}};fmt.Println(`{}`);return }
    fmt.Println(`{}`); return
  }
  output(map[string]any{"stage":"preflight","axTrusted":true,"postEvent":true,"onConsole":true,"loginDone":true,"displayCount":1})
  output(map[string]any{"stage":"native_input","pass":true,"eventPosted":true,"ownProcessFrontmost":true})
  output(map[string]any{"stage":"herdr_native_focus","pass":true,"targetWindowPidMatches":true,"targetFrontmost":true,"targetActive":true,"targetExecutingCpuType":16777228,"actorPosixSession":1,"targetPosixSession":1})
  scanner := bufio.NewScanner(os.Stdin); pressed := false; saved := false; delegating := false; itemOpened := false; handoffOpened := false; delegationOpened := false
  for scanner.Scan() {
    var r map[string]any
    if json.Unmarshal(scanner.Bytes(), &r) != nil { continue }
    id, op, name := r["id"], r["op"], r["name"]
    response := map[string]any{"stage":"actor_response","id":id,"ok":true}
    if op == "quit" { output(response); return }
    if op == "capture" && (name == "role" || name == "form" || name == "delegate" || name == "actor") {
      source := os.Getenv("COU7_FAKE_ROLE_FRAME")
      if name == "form" || os.Getenv("COU7_FAKE_SCENARIO") == "role_unselected" { source = os.Getenv("COU7_FAKE_UNSELECTED_FRAME") }
      if name == "delegate" { source = os.Getenv("COU7_FAKE_DELEGATE_FRAME") }
      if name == "actor" { source = os.Getenv("COU7_FAKE_ACTOR_FRAME") }
      file := fmt.Sprintf("%s-native.png",name)
      frame, err := os.ReadFile(source); if err != nil { response["ok"] = false } else if os.WriteFile(filepath.Join(os.Getenv("COU7_FAKE_EVIDENCE"),file),frame,0600) != nil { response["ok"] = false }
    }
    if op == "lookup" || op == "wait" {
      available := os.Getenv("COU7_FAKE_SCENARIO") != "missing" && (name == "Work items" || (name == "New work item" && pressed) ||
        (name == "Delegate" && saved && os.Getenv("COU7_FAKE_SCENARIO") != "detail_missing") || (name == "Confirm delegation" && delegating) ||
        (name == "Open work item macOS native checkpoint" && saved && os.Getenv("COU7_FAKE_SCENARIO") != "queue_missing" && os.Getenv("COU7_FAKE_SCENARIO") != "queue_visual") ||
        (name == "Read saved handoff" && itemOpened && os.Getenv("COU7_FAKE_SCENARIO") != "handoff_missing") || (name == "Back to work item" && handoffOpened) ||
        (name == "Open delegation" && itemOpened && !handoffOpened) || (name == "Copy session ID" && delegationOpened && !strings.HasPrefix(os.Getenv("COU7_FAKE_SCENARIO"),"session_visual") && os.Getenv("COU7_FAKE_SCENARIO") != "session_denied"))
      response["ok"] = available; response["enabled"] = available
    }
    if op == "visual_press" {
      if name == "Save work item" && os.Getenv("COU7_FAKE_SCENARIO") == "save_reply_lost" { os.Exit(0) }
      if name == "Confirm delegation" && os.Getenv("COU7_FAKE_SCENARIO") == "confirm_reply_lost" { _ = os.WriteFile(os.Getenv("COU7_FAKE_CONFIRM_MARKER"),[]byte("one"),0600); os.Exit(0) }
      allowed := name == "Title field" || name == "Criteria field" || name == "Select role" || name == "Save work item" || name == "Actor field" || name == "Confirm delegation" || (name == "Open work item macOS native checkpoint" && os.Getenv("COU7_FAKE_SCENARIO") == "queue_visual") || (name == "Copy session ID" && strings.HasPrefix(os.Getenv("COU7_FAKE_SCENARIO"),"session_visual"))
      rejected := (name == "Save work item" && os.Getenv("COU7_FAKE_SCENARIO") == "save_rejected") || (name == "Confirm delegation" && os.Getenv("COU7_FAKE_SCENARIO") == "confirm_rejected")
      if allowed && os.Getenv("COU7_FAKE_SCENARIO") != "missing" && !rejected { response["gestureCount"] = 1; response["control"] = name; response["local"] = []int{500,385}; if name == "Save work item" { saved = true }; if name == "Open work item macOS native checkpoint" { itemOpened = true }; if name == "Confirm delegation" { _ = os.WriteFile(os.Getenv("COU7_FAKE_CONFIRM_MARKER"),[]byte("one"),0600) } } else { response["ok"] = false; response["reason"] = "visual_plan_rejected" }
    }
    if op == "focus_info" { response["role"] = "AXTextField" }
    if op == "type_title_fixture" { response["fixtureCharacters"] = 23 }
    if op == "type_criteria_fixture" { response["fixtureCharacters"] = 52 }
    if op == "type_actor_fixture" { response["fixtureCharacters"] = 8 }
    if op == "copy_handoff" || op == "copy_session" {
      valid := !(op == "copy_handoff" && os.Getenv("COU7_FAKE_SCENARIO") == "handoff_copy_missing") && !(op == "copy_session" && os.Getenv("COU7_FAKE_SCENARIO") == "session_copy_missing")
      response["ok"] = valid; response["gestureCount"] = 1; response["readAllowed"] = valid; response["sentinelSeeded"] = valid; response["changeObserved"] = valid; response["matchesInstalledCLI"] = valid
    }
    if op == "prepare_session_copy" { valid:=os.Getenv("COU7_FAKE_SCENARIO") != "session_denied"; response["ok"]=valid; response["readAllowed"]=valid;response["sentinelSeeded"]=valid }
    if op == "verify_session_copy" { valid:=os.Getenv("COU7_FAKE_SCENARIO") != "session_visual_mismatch"; response["ok"]=valid; response["readAllowed"]=true;response["sentinelSeeded"]=true;response["changeObserved"]=valid;response["matchesInstalledCLI"]=valid }
    if op == "press" {
      pressed = true; response["gestureCount"] = 1
      if name == "Delegate" { delegating = true }
      if name == "Open work item macOS native checkpoint" { itemOpened = true }
      if name == "Read saved handoff" { handoffOpened = true }
      if name == "Back to work item" { handoffOpened = false }
      if name == "Open delegation" { delegationOpened = true }
      if p := os.Getenv("COU7_FAKE_LOG"); p != "" { _ = os.WriteFile(p, []byte("one synthetic navigation"), 0600) }
    }
    output(response)
  }
}
