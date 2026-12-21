!ifndef BUILD_UNINSTALLER
  Var VantageOldInstallDir
  Var VantageUninstallFailed
!endif

!macro customRemoveFiles
  SetOutPath $TEMP
  ${If} ${FileExists} "$INSTDIR\*.*"
    ClearErrors
    RMDir /r "$INSTDIR"
    ${If} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
      Abort "Could not remove the previous Vantage installation. Close Vantage and try again."
    ${EndIf}
    ClearErrors
  ${EndIf}
!macroend

!macro customUnInstallCheck
  StrCpy $VantageUninstallFailed 0
  IfErrors 0 +2
    StrCpy $VantageUninstallFailed 1
  ClearErrors
  ${If} $VantageUninstallFailed == 1
  ${OrIf} $R0 != 0
    ReadRegStr $VantageOldInstallDir SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation
    ${If} $VantageOldInstallDir == ""
      StrCpy $VantageOldInstallDir "$INSTDIR"
    ${EndIf}
    ${If} ${FileExists} "$VantageOldInstallDir\${APP_EXECUTABLE_FILENAME}"
      DetailPrint "Previous uninstaller failed; removing the old Vantage installation directly."
      SetOutPath $TEMP
      ClearErrors
      RMDir /r "$VantageOldInstallDir"
      ${If} ${FileExists} "$VantageOldInstallDir\${APP_EXECUTABLE_FILENAME}"
        MessageBox MB_OK|MB_ICONEXCLAMATION "$(uninstallFailed): $R0"
        SetErrorLevel 2
        Quit
      ${EndIf}
    ${EndIf}
    StrCpy $R0 0
    ClearErrors
  ${EndIf}
!macroend
