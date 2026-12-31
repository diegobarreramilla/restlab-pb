; Keep the Windows installer sharp on high-DPI displays instead of letting
; Windows bitmap-scale the full NSIS UI.
ManifestDPIAware true

; What Routejay leaves outside its own folder: the routejay:// link, which the app registers when it starts, and the
; updates it downloaded. An update runs this uninstaller too, and needs both.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    ; For an installation for all users, "current" is what makes $LOCALAPPDATA the folder of the user
    SetShellVarContext current

    ; Another copy of Routejay may own the link: it goes only when it opens this one
    ReadRegStr $R0 HKCU "Software\Classes\routejay\shell\open\command" ""
    StrLen $R1 '"$INSTDIR\'
    StrCpy $R0 $R0 $R1
    ${if} $R0 == '"$INSTDIR\'
      DeleteRegKey HKCU "Software\Classes\routejay"
    ${endif}

    RMDir /r "$LOCALAPPDATA\routejay-updater"

    ${if} $installMode == "all"
      SetShellVarContext all
    ${endif}
  ${endif}
!macroend
