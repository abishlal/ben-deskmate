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
}
'@
[Input]::SetProcessDPIAware() | Out-Null
$cdp = Join-Path $PSScriptRoot 'cdp.mjs'
function Shot($name) {
  $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size, [System.Drawing.CopyPixelOperation]::SourceCopy -bor [System.Drawing.CopyPixelOperation]::CaptureBlt)
  $bmp.Save((Join-Path $Out "$name-screen.png"), [System.Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $bmp.Dispose()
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

Start-Process $exe -ArgumentList '--remote-debugging-port=9222'
Start-Sleep 12
Shot '1-ben-started'

"Waiting for the water reminder"
$st = $null
for ($i = 0; $i -lt 60; $i++) { Start-Sleep 3; $st = State; if ($st.laterVisible) { break } }
$st | ConvertTo-Json
if (-not $st.laterVisible) { Shot '2-no-reminder'; throw 'The reminder bubble with the button did not show' }
Start-Sleep 3
Shot '2-reminder-with-button'

"Pressing the button with the mouse at $($st.x),$($st.y) (scale $($st.scale))"
$x = [int]($st.x * $st.scale); $y = [int]($st.y * $st.scale)
[Input]::SetCursorPos($x - 30, $y) | Out-Null; Start-Sleep -Milliseconds 400
[Input]::SetCursorPos($x, $y) | Out-Null; Start-Sleep -Milliseconds 600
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
State | ConvertTo-Json
"snooze-logged=$pressed" | Add-Content (Join-Path $Out 'result.txt')

Copy-Item $log (Join-Path $Out 'shell.log')
Get-Process Ben -ErrorAction SilentlyContinue | Stop-Process -Force
Stop-Process -Id $jiggle.Id -Force -ErrorAction SilentlyContinue
Get-Content (Join-Path $Out 'result.txt')
if (-not $pressed) { throw 'Ben did not log the snooze' }
