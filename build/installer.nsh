; electron-builder con installer one-click non ricrea il collegamento nel menu Start se manca
; (KeepShortcuts nel registro resta a "true" dopo la prima installazione): lo ricreiamo noi a ogni installazione.
!macro customInstall
  ${ifNot} ${FileExists} "$newStartMenuLink"
    CreateShortCut "$newStartMenuLink" "$appExe" "" "$appExe" 0 "" "" "${APP_DESCRIPTION}"
    ClearErrors
    WinShell::SetLnkAUMI "$newStartMenuLink" "${APP_ID}"
  ${endIf}
!macroend
