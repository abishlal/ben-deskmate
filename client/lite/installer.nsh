; When Ben is uninstalled (not when a newer version replaces him), take away the "Start with Windows" entry too.
; The name is APP_ID in main.js.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Ben.Deskmate"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "Ben.Deskmate"
  ${endIf}
!macroend
