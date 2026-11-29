param([Parameter(Mandatory=$true)][string]$PipeName,[Parameter(Mandatory=$true)][long]$Deadline)
$ErrorActionPreference='Stop'
Add-Type -TypeDefinition @"
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
public static class CouncilPipePeer {
  [DllImport("kernel32.dll",SetLastError=true)] public static extern bool GetNamedPipeClientProcessId(SafePipeHandle handle,out uint pid);
  static System.Threading.Timer watchdog;
  public static void SetDeadline(long deadline) {
    long ms = deadline - System.DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
    if (ms <= 0) System.Environment.Exit(1);
    watchdog = new System.Threading.Timer(_ => System.Environment.Exit(1), null, ms, System.Threading.Timeout.Infinite);
  }
}
"@
[CouncilPipePeer]::SetDeadline($Deadline)
$pipe=$null
try {
  $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User
  $security=New-Object IO.Pipes.PipeSecurity
  $security.SetAccessRuleProtection($true,$false)
  $security.AddAccessRule((New-Object IO.Pipes.PipeAccessRule($sid,'FullControl','Allow')))
  $pipe=New-Object IO.Pipes.NamedPipeServerStream($PipeName,[IO.Pipes.PipeDirection]::InOut,1,[IO.Pipes.PipeTransmissionMode]::Byte,[IO.Pipes.PipeOptions]::None,4096,4096,$security)
  [Console]::Out.WriteLine('BOUND'); [Console]::Out.Flush()
  $configuration=[Console]::In.ReadLine() | ConvertFrom-Json
  if (!$configuration -or $configuration.pid -le 0) { throw 'Invalid broker configuration' }
  [Console]::Out.WriteLine('CONFIGURED');[Console]::Out.Flush()
  while ($true) {
    $pipe.WaitForConnection(); [uint32]$peer=0
    if ([CouncilPipePeer]::GetNamedPipeClientProcessId($pipe.SafePipeHandle,[ref]$peer) -and $peer -eq $configuration.pid) { break }
    $pipe.Disconnect()
  }
  $utf8=[Text.UTF8Encoding]::new($false)
  $reader=[IO.StreamReader]::new($pipe,$utf8,$false,4096,$true)
  $writer=[IO.StreamWriter]::new($pipe,$utf8,4096,$true);$writer.AutoFlush=$true
  $hello=$reader.ReadLine() | ConvertFrom-Json
  if (!$hello -or $hello.type -ne 'hello' -or $hello.sessionId -ne $configuration.sessionId -or $hello.pid -ne $peer -or $hello.createdMs -ne $configuration.createdMs) { throw 'Worker session mismatch' }
  [Console]::Out.WriteLine((@{type='peer';sessionId=$configuration.sessionId;pid=$peer;createdMs=$hello.createdMs} | ConvertTo-Json -Compress));[Console]::Out.Flush()
  $offer=[Console]::In.ReadLine() | ConvertFrom-Json
  if (!$offer -or !$offer.token -or !$offer.taskBase64) { throw 'Offer unavailable' }
  $payload=@{type='offer';sessionId=$configuration.sessionId;token=$offer.token;taskBase64=$offer.taskBase64} | ConvertTo-Json -Compress
  $writer.WriteLine($payload)
  $receipt=$reader.ReadLine();if (!$receipt) { throw 'Worker disconnected' }
  [Console]::Out.WriteLine($receipt);[Console]::Out.Flush()
  $release=[Console]::In.ReadLine();if (!$release) { throw 'Launcher disconnected' }
  $writer.WriteLine($release)
  $pipe.Dispose();$pipe=$null
  [Console]::Out.WriteLine('RELEASED');[Console]::Out.Flush()
} catch { exit 1 } finally { if ($pipe) { $pipe.Dispose() } }
