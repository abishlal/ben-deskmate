# Installs the released Ben on this GitHub Windows machine with the New Year theme switched on, and records the screen
# while he wishes a happy new year (confetti), writes his resolution and makes his green smoothie. Publishes nothing.
param([string]$Out, [string]$Setup)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force $Out | Out-Null
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class Input {
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint dx, uint dy, uint d, UIntPtr e);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool SystemParametersInfo(uint a, uint u, IntPtr p, uint f);
  public static void MoveTo(int x, int y, int w, int h) { mouse_event(0x8001, (uint)(x * 65535 / (w - 1)), (uint)(y * 65535 / (h - 1)), 0, UIntPtr.Zero); }
}
'@
[Input]::SetProcessDPIAware() | Out-Null
$cdp = Join-Path $PSScriptRoot 'cdp.mjs'
# Windows animation effects are off on these machines, and Ben keeps still when they are: switch them on, as on a normal PC.
[Input]::SystemParametersInfo(0x1043, 0, [IntPtr]1, 3) | Out-Null   # SPI_SETCLIENTAREAANIMATION
Set-ItemProperty 'HKCU:\Control Panel\Desktop\WindowMetrics' MinAnimate '1'
Set-ItemProperty 'HKCU:\Control Panel\Desktop' UserPreferencesMask ([byte[]](0x9E,0x3E,0x07,0x80,0x12,0x00,0x00,0x00))
$sb = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
"Screen $($sb.Width)x$($sb.Height)"
function Shot($name) {
  $bmp = New-Object System.Drawing.Bitmap $sb.Width, $sb.Height
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  try { $g.CopyFromScreen($sb.Location, [System.Drawing.Point]::Empty, $sb.Size); $bmp.Save((Join-Path $Out "$name-screen.png"), [System.Drawing.Imaging.ImageFormat]::Png) } catch { "No screen picture: $_" }
  $g.Dispose(); $bmp.Dispose()
  node $cdp shot (Join-Path $Out "$name-window.png")
}
function State { node $cdp state | ConvertFrom-Json }
function Ev($js) { node $cdp eval $js }

# The New Year theme whatever the date, staying on screen, no reminders in the way.
$data = Join-Path $env:APPDATA 'Ben'; New-Item -ItemType Directory -Force $data | Out-Null
'{"season":"newyear","stay":true,"waterMinutes":0,"stretchMinutes":0,"quietHours":false,"holdDuringCalls":false}' | Set-Content (Join-Path $data 'settings.json') -Encoding ascii

"Installing $Setup"
Start-Process $Setup -ArgumentList '/S' -Wait
Start-Sleep 3
Get-Process Ben -ErrorAction SilentlyContinue | Stop-Process -Force
$exe = Join-Path $env:LOCALAPPDATA 'Programs\Ben\Ben.exe'
if (-not (Test-Path $exe)) { throw "Ben.exe was not installed at $exe" }

$jiggle = Start-Process powershell -PassThru -WindowStyle Hidden -ArgumentList '-NoProfile', '-Command', @'
Add-Type -AssemblyName System.Windows.Forms
Add-Type 'using System; using System.Runtime.InteropServices; public static class W { [DllImport("user32.dll")] public static extern IntPtr FindWindow(string c, string t); [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l); }'
# also closes Windows' "System Properties" notice about the paging file whenever it shows: it isn't Ben's
while ($true) { $h = [W]::FindWindow($null, 'System Properties'); if ($h -ne [IntPtr]::Zero) { [W]::PostMessage($h, 0x10, [IntPtr]::Zero, [IntPtr]::Zero) | Out-Null }; [System.Windows.Forms.SendKeys]::SendWait('{F15}'); Start-Sleep 3 }
'@
(New-Object -ComObject Shell.Application).MinimizeAll()
Get-Process | Where-Object { $_.MainWindowTitle -eq 'System Properties' } | ForEach-Object { $_.CloseMainWindow() | Out-Null }
Start-Sleep 2

$ff = (Get-Command ffmpeg).Source
$psi = New-Object System.Diagnostics.ProcessStartInfo $ff
$psi.Arguments = "-y -loglevel error -f gdigrab -framerate 30 -draw_mouse 1 -i desktop -t 170 -c:v libx264 -preset veryfast -crf 16 -pix_fmt yuv420p `"$(Join-Path $Out 'newyear-raw.mp4')`""
$psi.UseShellExecute = $false; $psi.RedirectStandardInput = $true
$rec = [System.Diagnostics.Process]::Start($psi)
$recStart = Get-Date
Start-Sleep 2
$events = Join-Path $Out 'events.txt'
function Mark($what) { $line = "$what=$([math]::Round(((Get-Date) - $recStart).TotalSeconds, 2))"; $line; $line | Add-Content $events }
# Notes every new speech bubble with its time, until the scene is over.
function Follow($label, $max) {
  $last = ''; $t0 = Get-Date
  while (((Get-Date) - $t0).TotalSeconds -lt $max) {
    $st = State
    if ($st.bubble -and $st.bubble -ne $last) { $last = $st.bubble; Mark "$label-bubble|$($st.bubble)"; if ($label -eq 'greet') { Start-Sleep 1; Shot '2-greeting' } }
    if (-not $st.activity -and ((Get-Date) - $t0).TotalSeconds -gt 3) { break }
    Start-Sleep -Milliseconds 250
  }
  Mark "$label-end"
}

Start-Process $exe -ArgumentList '--remote-debugging-port=9222'
Mark 'ben-started'
Start-Sleep 14
"reduced motion: $(Ev "matchMedia('(prefers-reduced-motion: reduce)').matches")"
$st = State; $st | ConvertTo-Json -Compress
Mark 'ben-ready'
Shot '1-ben-started'

# Somebody comes back to the PC: the mouse moves over towards Ben, and he notices.
$tx = [int]($st.cx * $st.scale); $ty = [int]($st.cy * $st.scale)
$sx = [int]($sb.Width / 2); $sy = [int]($sb.Height / 3)
Mark 'mouse-start'
$greet = $false
for ($k = 0; $k -le 120; $k++) {
  $f = [math]::Min(1, $k / 30)
  [Input]::MoveTo([int]($sx + ($tx - 120 - $sx) * $f + 40 * [math]::Sin($k / 4)), [int]($sy + ($ty - 160 - $sy) * $f + 20 * [math]::Cos($k / 4)), $sb.Width, $sb.Height)
  Start-Sleep -Milliseconds 100
  if ($k % 5 -eq 0) { $a = (State).activity; if ($a -and $a -like 'greet*') { $greet = $true; break } }
}
if ($greet) { Mark 'greet-start-natural' } else { Mark 'greet-start-forced'; Ev "__pet.scene('greet')" }
[Input]::MoveTo($sb.Width - 200, 200, $sb.Width, $sb.Height)
Follow 'greet' 25
Start-Sleep 2

Mark 'fitness-start'
Ev "__pet.scene('fitness', { plan: 'resolve' })"
Follow 'fitness' 20
Shot '3-resolution'
Start-Sleep 2

Mark 'smoothie-start'
Ev "__pet.scene('smoothie')"
Follow 'smoothie' 40
Shot '4-smoothie'
Start-Sleep 3

Mark 'done'
$rec.StandardInput.Write('q'); $rec.StandardInput.Close()
if (-not $rec.WaitForExit(30000)) { $rec.Kill() }
Get-Item (Join-Path $Out 'newyear-raw.mp4') | ForEach-Object { "Video: $($_.Length) bytes" }
Copy-Item (Join-Path $data 'shell.log') (Join-Path $Out 'shell.log') -ErrorAction SilentlyContinue
Get-Process Ben -ErrorAction SilentlyContinue | Stop-Process -Force
Stop-Process -Id $jiggle.Id -Force -ErrorAction SilentlyContinue
