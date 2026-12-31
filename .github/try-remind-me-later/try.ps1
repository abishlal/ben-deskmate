# Installs Ben from the freshly built installer on this GitHub Windows machine, waits for a real water reminder,
# takes pictures, presses "Remind me in 10 minutes" with the mouse, and checks Ben's own log.
param([string]$Out)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force $Out | Out-Null
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class Input {
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint dx, uint dy, uint d, UIntPtr e);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  public static void MoveTo(int x, int y, int w, int h) { mouse_event(0x8001, (uint)(x * 65535 / (w - 1)), (uint)(y * 65535 / (h - 1)), 0, UIntPtr.Zero); }
}
'@
[Input]::SetProcessDPIAware() | Out-Null
$cdp = Join-Path $PSScriptRoot 'cdp.mjs'
function Shot($name) {
  $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  try {
    $g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
    $bmp.Save((Join-Path $Out "$name-screen.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  } catch { "Could not take a picture of the screen: $_" }
  $g.Dispose(); $bmp.Dispose()
  node $cdp shot (Join-Path $Out "$name-window.png")
}
function State { node $cdp state | ConvertFrom-Json }

# Settings: a water reminder one minute after the start, nothing else in the way.
$data = Join-Path $env:APPDATA 'Ben'; New-Item -ItemType Directory -Force $data | Out-Null
'{"waterMinutes":1,"stretchMinutes":0,"quietHours":false,"holdDuringCalls":false}' | Set-Content (Join-Path $data 'settings.json') -Encoding ascii

$setup = Get-ChildItem client/dist/Ben-Setup-*.exe | Select-Object -First 1
"Installing $($setup.Name)"
Start-Process $setup.FullName -ArgumentList '/S' -Wait
Start-Sleep 3
Get-Process Ben -ErrorAction SilentlyContinue | Stop-Process -Force
$exe = Join-Path $env:LOCALAPPDATA 'Programs\Ben\Ben.exe'
if (-not (Test-Path $exe)) { throw "Ben.exe was not installed at $exe" }
"Installed at $exe"

# Someone is "at the PC": an F15 key press every 15 seconds keeps Windows from counting the user as away.
$jiggle = Start-Process powershell -PassThru -WindowStyle Hidden -ArgumentList '-NoProfile', '-Command', @'
Add-Type -AssemblyName System.Windows.Forms; while ($true) { [System.Windows.Forms.SendKeys]::SendWait('{F15}'); Start-Sleep 15 }
'@

(New-Object -ComObject Shell.Application).MinimizeAll()
# Windows on these machines opens a "System Properties" notice about the paging file: close it, it isn't Ben's.
Get-Process | Where-Object { $_.MainWindowTitle -eq 'System Properties' } | ForEach-Object { "Closing $($_.ProcessName)'s notice"; $_.CloseMainWindow() | Out-Null }
Start-Sleep 2

# A screen recording of the whole flow, from Ben's start until after the button is pressed; edited afterwards.
$ff = (Get-Command ffmpeg -ErrorAction SilentlyContinue).Source
$rec = $null
$events = Join-Path $Out 'events.txt'
if ($ff) {
  $psi = New-Object System.Diagnostics.ProcessStartInfo $ff
  $psi.Arguments = "-y -loglevel error -f gdigrab -framerate 20 -draw_mouse 1 -i desktop -t 150 -c:v libx264 -preset veryfast -crf 18 -pix_fmt yuv420p `"$(Join-Path $Out 'flow-raw.mp4')`""
  $psi.UseShellExecute = $false; $psi.RedirectStandardInput = $true
  $rec = [System.Diagnostics.Process]::Start($psi)
  $recStart = Get-Date
  Start-Sleep 2
  "Recording the screen"
} else { "No ffmpeg on this machine: no video" }
function Mark($what) { if ($rec) { "$what=$([math]::Round(((Get-Date) - $recStart).TotalSeconds, 2))" | Add-Content $events } }

Start-Process $exe -ArgumentList '--remote-debugging-port=9222'
Mark 'ben-started'
Start-Sleep 12
Shot '1-ben-started'

"Waiting for the water reminder"
$st = $null
for ($i = 0; $i -lt 60; $i++) { Start-Sleep 3; $st = State; if ($st.laterVisible) { break } }
Mark 'reminder-seen'
$st | ConvertTo-Json
if (-not $st.laterVisible) { Shot '2-no-reminder'; throw 'The reminder bubble with the button did not show' }
Start-Sleep 3
Shot '2-reminder-with-button'

"Pressing the button with the mouse at $($st.x),$($st.y) (scale $($st.scale))"
$x = [int]($st.x * $st.scale); $y = [int]($st.y * $st.scale)
$sb = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$sx = $x - 260; $sy = $y + 120
Mark 'mouse-start'
for ($k = 0; $k -le 20; $k++) { [Input]::MoveTo([int]($sx + ($x - $sx) * $k / 20), [int]($sy + ($y - $sy) * $k / 20), $sb.Width, $sb.Height); Start-Sleep -Milliseconds 40 }
Start-Sleep -Milliseconds 700
Mark 'click'
[Input]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 80; [Input]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero)
Start-Sleep 1
Shot '3-after-pressing'
$log = Join-Path $data 'shell.log'
$pressed = (Get-Content $log -Raw) -match 'reminder put off 10 minutes: water'
if (-not $pressed) {
  "The mouse click did not reach the button; pressing it through the page instead"
  node $cdp click-later; Start-Sleep 1; Shot '3-after-pressing-through-page'
  $pressed = (Get-Content $log -Raw) -match 'reminder put off 10 minutes: water'
  "mouse-click-worked=false" | Add-Content (Join-Path $Out 'result.txt')
} else { "mouse-click-worked=true" | Add-Content (Join-Path $Out 'result.txt') }
Start-Sleep 4
if ($rec) {
  $rec.StandardInput.Write('q'); $rec.StandardInput.Close()
  if (-not $rec.WaitForExit(20000)) { $rec.Kill() }
  & $ff -y -loglevel error -i (Join-Path $Out 'flow-raw.mp4') -vf "fps=15,scale=960:-2" -c:v libx264 -preset slow -crf 27 -pix_fmt yuv420p -movflags +faststart (Join-Path $Out 'remind-me-later-flow.mp4')
  Get-Item (Join-Path $Out 'remind-me-later-flow.mp4') | ForEach-Object { "Video: $($_.Length) bytes" }
}
State | ConvertTo-Json
"snooze-logged=$pressed" | Add-Content (Join-Path $Out 'result.txt')

Copy-Item $log (Join-Path $Out 'shell.log')
Get-Process Ben -ErrorAction SilentlyContinue | Stop-Process -Force
Stop-Process -Id $jiggle.Id -Force -ErrorAction SilentlyContinue
Get-Content (Join-Path $Out 'result.txt')
if (-not $pressed) { throw 'Ben did not log the snooze' }
