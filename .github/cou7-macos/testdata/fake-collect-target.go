package main

import (
  "fmt"
  "os"
  "path/filepath"
  "strings"
)

func main() {
  if strings.Contains(strings.ToLower(filepath.Base(os.Args[0])), "fakearch") {
    fmt.Println(`{"pathMatchesOwnedBinary":true,"translated":false,"sameUid":true}`); return
  }
  if len(os.Args) < 2 { os.Exit(2) }
  switch os.Args[1] {
  case "get": fmt.Println(`{"address":"t4","turn":1,"state":"live","status":{"state":"working"}}`)
  case "ls": fmt.Println(`{"terminals":[{"name":"c-job-synthetic","address":"t3","state":"live","turn":0}]}`)
  case "wait":
    if strings.Contains(strings.Join(os.Args, " "), "t4") { fmt.Println(`{"ended":true,"reason":"status","turn":2,"status":"done"}`) } else { fmt.Println(`{"ended":true,"reason":"exit","exit_code":0}`) }
  default: os.Exit(2)
  }
}
