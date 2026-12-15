; Orbital B Win32 is the interactive frontend; electron-builder remains the engine.
; Previous MUI integration is preserved in cybersafe-installer.nsh (not selected).
!ifndef BUILD_UNINSTALLER
; Use identical bytes when staging inputs were generated at different times.
; NSIS writes the archives to its temp directory and uses content
; checks for installed payloads. Checkout timestamps are not install inputs.
SetDateSave off
!include LogicLib.nsh
!include FileFunc.nsh
!define CS_ORBITAL_ROOT "${BUILD_RESOURCES_DIR}\..\..\.."
!addplugindir /x86-unicode "${BUILD_RESOURCES_DIR}\x86-unicode"
LangString CSOrbitalFrontendFailed 1033 "Orbital B exited before confirming installation (code 3). See CyberSafe-Setup-Logs in the temporary folder."
LangString CSOrbitalFrontendFailed 2070 "O Orbital B terminou antes de confirmar a instalação (código 3). Consulte CyberSafe-Setup-Logs na pasta temporária."
LangString CSOrbitalDestinationRefused 1033 "Destination refused. Application files were not extracted."
LangString CSOrbitalDestinationRefused 2070 "Destino recusado. Não foram extraídos ficheiros da aplicação."
LangString CSOrbitalAllUsersRefused 1033 "This interactive setup does not support installing for all users without elevation."
LangString CSOrbitalAllUsersRefused 2070 "Este percurso interativo sem elevação não suporta instalação para todos os utilizadores."
LangString CSOrbitalMachineInstallationRefused 1033 "An all-users installation was detected. This setup cannot continue without elevation."
LangString CSOrbitalMachineInstallationRefused 2070 "Instalação para todos os utilizadores detetada. Este percurso sem elevação está indisponível."
LangString CSOrbitalVerifyPhase 1033 "NSIS: extraction complete. Checking installed files and shortcuts."
LangString CSOrbitalVerifyPhase 2070 "NSIS: extração terminada. A verificar o resultado e os atalhos."
LangString CSOrbitalDestinationChanged 1033 "The destination changed after validation."
LangString CSOrbitalDestinationChanged 2070 "O destino divergiu da escolha validada."
LangString CSOrbitalRequiredArchive 1033 "Orbital verification requires the default 7z payload."
LangString CSOrbitalRequiredArchive 2070 "A verificação do Orbital requer o payload 7z padrão."
LangString CSOrbitalIntegrityMismatch 1033 "The installed files failed SHA-256 verification against the extracted payload."
LangString CSOrbitalIntegrityMismatch 2070 "O SHA-256 dos ficheiros instalados não corresponde ao payload extraído."
LangString CSOrbitalLabIncomplete 1033 "LAB: incomplete payload."
LangString CSOrbitalLabIncomplete 2070 "LAB: payload incompleto."
LangString CSOrbitalIncomplete 1033 "Installation incomplete."
LangString CSOrbitalIncomplete 2070 "Resultado da instalação incompleto."
LangString CSOrbitalVersionMismatch 1033 "The registered version does not match the installer."
LangString CSOrbitalVersionMismatch 2070 "A versão registada não corresponde ao Setup."
LangString CSOrbitalShortcutsFailed 1033 "Could not apply the shortcut options."
LangString CSOrbitalShortcutsFailed 2070 "Não foi possível aplicar as opções de atalhos."
LangString CSOrbitalPrivacyFailed 1033 "Could not save your privacy choice."
LangString CSOrbitalPrivacyFailed 2070 "Não foi possível guardar a escolha de privacidade."
LangString CSOrbitalVerified 1033 "NSIS finished and verified the files at the selected destination."
LangString CSOrbitalVerified 2070 "O NSIS terminou e o resultado foi verificado no destino escolhido."
LangString CSOrbitalUnverified 1033 "The installer exited without proof of a complete installation. The result was not accepted."
LangString CSOrbitalUnverified 2070 "O motor terminou sem prova de instalação completa. O resultado não foi aprovado."
LangString CSOrbitalFailed 1033 "NSIS reported a failure. The destination may contain partial files. No rollback has been confirmed."
LangString CSOrbitalFailed 2070 "O NSIS reportou uma falha. Podem existir ficheiros parciais no destino. Não foi confirmado qualquer rollback."

Var CSOrbitalActive
Var CSOrbitalVerified
Var CSOrbitalExecutable
Var CSOrbitalDesktop
Var CSOrbitalMenu
Var CSOrbitalAction
Var CSOrbitalSavedDir
Var CSOrbitalRegisteredDir
Var CSOrbitalTrace
Var CSOrbitalCommandDir
Var CSOrbitalDefinitions

; NSIS owns /D parsing (unquoted, final argument, spaces included). The
; electron-builder initMultiUser fallback reparses it with StdUtils, which
; truncates unquoted spaces. Preserve the native value before that macro.
!macro preInit
  StrCpy $CSOrbitalCommandDir ""
  ${StdUtils.GetParameter} $R0 "D" ""
  ${If} $R0 != ""
    StrCpy $CSOrbitalCommandDir "$INSTDIR"
  ${EndIf}
!macroend

; Keep one trace per attempt outside the installation tree and plugin temp.
; Record fixed stage labels only: no profile paths, credentials or options.
!macro CSOrbitalTrace MESSAGE
  Push $9
  ClearErrors
  FileOpen $9 "$CSOrbitalTrace" a
  ${IfNot} ${Errors}
    FileSeek $9 0 END
    FileWrite $9 "${MESSAGE}$\r$\n"
    FileClose $9
  ${EndIf}
  Pop $9
  ClearErrors
!macroend

!macro customInit
  StrCpy $CSOrbitalActive 0
  StrCpy $CSOrbitalVerified 0
  ; /S is owned by the verified launcher/updater: no UI, no option overrides.
  ${IfNot} ${Silent}
    ${If} $CSOrbitalCommandDir != ""
      StrCpy $INSTDIR "$CSOrbitalCommandDir"
    ${EndIf}
    StrCpy $CSOrbitalActive 1
    CreateDirectory "$TEMP\CyberSafe-Setup-Logs"
    GetTempFileName $CSOrbitalTrace "$TEMP\CyberSafe-Setup-Logs"
    !insertmacro CSOrbitalTrace "orbital-start version=${VERSION}"
    InitPluginsDir
    SetOutPath "$PLUGINSDIR\assets\branding\scene"
    File "${CS_ORBITAL_ROOT}\assets\branding\scene\orbital-b-scene.png"
    SetOutPath "$PLUGINSDIR\assets\branding\source"
    File "${CS_ORBITAL_ROOT}\assets\branding\source\07_CyberSafe_horizontal_lockup.png"
    File "${CS_ORBITAL_ROOT}\assets\branding\source\symbol.png"
    SetOutPath "$PLUGINSDIR\assets\branding\icon"
    File "${CS_ORBITAL_ROOT}\assets\branding\icon\cybersafe.ico"
    File "/oname=$PLUGINSDIR\THIRD-PARTY-NOTICES.txt" "${CS_ORBITAL_ROOT}\assets\licenses\THIRD-PARTY-NOTICES.txt"
    File "/oname=$PLUGINSDIR\PRIVACIDADE.txt" "${CS_ORBITAL_ROOT}\assets\licenses\PRIVACIDADE.txt"
    File "/oname=$PLUGINSDIR\PRIVACIDADE.en.txt" "${CS_ORBITAL_ROOT}\assets\licenses\PRIVACIDADE.en.txt"
    StrCpy $CSOrbitalRegisteredDir ""
    !ifndef CS_ORBITAL_LAB
      ReadRegStr $CSOrbitalRegisteredDir HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
    !endif
    ReadRegStr $0 HKCU "${UNINSTALL_REGISTRY_KEY}" DisplayVersion
    ${If} $0 != ""
      !insertmacro CSOrbitalTrace "registered-installation-found"
    ${EndIf}
    SectionGetSize 0 $1
    ReadRegDWORD $R1 HKCU "Software\CyberSafe Assistant\Privacy\${APP_ID}" "AutomaticDefinitions"
    ClearErrors
    ; Keep the selected language in the plugin instance used by Start.
    OrbitalSetup::SetLanguage /NOUNLOAD "$LANGUAGE"
    OrbitalSetup::Start "$PLUGINSDIR" "${VERSION}" "$INSTDIR" "$0" "$1" "$R1"
    Pop $CSOrbitalAction
    Pop $INSTDIR
    Pop $CSOrbitalDesktop
    Pop $CSOrbitalMenu
    Pop $CSOrbitalDefinitions
    ${If} $CSOrbitalAction == "cancel"
      !insertmacro CSOrbitalTrace "exit=1 cancelled-before-install"
      SetErrorLevel 1
      Quit
    ${ElseIf} $CSOrbitalAction != "install"
      !insertmacro CSOrbitalTrace "exit=3 frontend-start-or-wait-failed"
      MessageBox MB_OK|MB_ICONSTOP "$(CSOrbitalFrontendFailed)"
      SetErrorLevel 3
      Quit
    ${EndIf}
    !insertmacro CSOrbitalTrace "installation-confirmed"
    ; Validate exact selected destination AFTER initMultiUser has run.
    OrbitalSetup::Validate "$INSTDIR" "$CSOrbitalRegisteredDir" "${APP_FILENAME}"
    Pop $0
    ${If} $0 != "ok"
      !insertmacro CSOrbitalTrace "exit=2 destination-refused reason=$0"
      OrbitalSetup::Finish "error" "$(CSOrbitalDestinationRefused)"
      SetErrorLevel 2
      Quit
    ${EndIf}
    !ifndef CS_ORBITAL_LAB
      ; Do not silently convert an all-users installation or elevate because
      ; SetSilent skips the normal mode page. This path is explicitly unavailable.
      !ifdef INSTALL_MODE_PER_ALL_USERS
        !insertmacro CSOrbitalTrace "exit=2 all-users-mode-refused"
        OrbitalSetup::Finish "error" "$(CSOrbitalAllUsersRefused)"
        SetErrorLevel 2
        Quit
      !else
      ${If} $hasPerMachineInstallation == "1"
        !insertmacro CSOrbitalTrace "exit=2 machine-installation-refused"
        OrbitalSetup::Finish "error" "$(CSOrbitalMachineInstallationRefused)"
        SetErrorLevel 2
        Quit
      ${EndIf}
      StrCpy $installMode CurrentUser
      SetShellVarContext current
      !endif
      ; Do not call setInstallModePerUser here: it overwrites the chosen path.
    !endif
    StrCpy $CSOrbitalSavedDir "$INSTDIR"
    OrbitalSetup::Begin
    Pop $0
    ${If} $0 != "ok"
      !insertmacro CSOrbitalTrace "exit=1 frontend-closed-before-mutation"
      SetErrorLevel 1
      Quit
    ${EndIf}
    !insertmacro CSOrbitalTrace "nsis-critical-phase-started"
    SetSilent silent
    ; The normal NSIS pages are never the interactive installation frontend.
  ${EndIf}
!macroend

!macro customInstall
  ${If} $CSOrbitalActive == 1
    OrbitalSetup::Phase "$(CSOrbitalVerifyPhase)"
    ${If} $INSTDIR != $CSOrbitalSavedDir
      !insertmacro CSOrbitalTrace "exit=2 destination-changed-after-confirmation"
      SetErrorLevel 2
      Abort "$(CSOrbitalDestinationChanged)"
    ${EndIf}
    !ifdef CS_ORBITAL_LAB
      OrbitalSetup::Verify "$INSTDIR" "${CS_ORBITAL_LAB_PAYLOAD}"
    !else
      !ifdef ZIP_COMPRESSION
        ; No trustworthy reference directory after stock ZIP extraction.
        SetErrorLevel 2
        Abort "$(CSOrbitalRequiredArchive)"
      !else
        !ifdef APP_BUILD_DIR
          SetErrorLevel 2
          Abort "$(CSOrbitalRequiredArchive)"
        !else
          OrbitalSetup::Verify "$INSTDIR" "$PLUGINSDIR\7z-out"
        !endif
      !endif
    !endif
    Pop $0
    ${If} $0 != "ok"
      !insertmacro CSOrbitalTrace "exit=2 installed-payload-mismatch"
      SetErrorLevel 2
      Abort "$(CSOrbitalIntegrityMismatch)"
    ${EndIf}
    !ifdef CS_ORBITAL_LAB
      ; Benign runtime harness verifies hashes independently after exit.
      ${IfNot} ${FileExists} "$INSTDIR\benign-19.txt"
        SetErrorLevel 2
        Abort "$(CSOrbitalLabIncomplete)"
      ${EndIf}
    !else
      ${IfNot} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
      ${OrIfNot} ${FileExists} "$INSTDIR\resources\app.asar"
      ${OrIfNot} ${FileExists} "$INSTDIR\${UNINSTALL_FILENAME}"
        SetErrorLevel 2
        Abort "$(CSOrbitalIncomplete)"
      ${EndIf}
      ReadRegStr $0 SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" DisplayVersion
      ${If} $0 != "${VERSION}"
        !insertmacro CSOrbitalTrace "exit=2 installed-version-mismatch"
        SetErrorLevel 2
        Abort "$(CSOrbitalVersionMismatch)"
      ${EndIf}
      ClearErrors
      ; Stock keepShortcuts can intentionally avoid recreating deleted links.
      ; Interactive choices must override that policy, not just delete links.
      ${If} $CSOrbitalDesktop == "0"
        ${If} ${FileExists} "$newDesktopLink"
          Delete "$newDesktopLink"
        ${EndIf}
      ${Else}
        CreateShortCut "$newDesktopLink" "$appExe" "" "$appExe" 0
      ${EndIf}
      ${If} $CSOrbitalMenu == "0"
        ${If} ${FileExists} "$newStartMenuLink"
          Delete "$newStartMenuLink"
        ${EndIf}
      ${Else}
        !ifdef MENU_FILENAME
          CreateDirectory "$SMPROGRAMS\${MENU_FILENAME}"
        !endif
        CreateShortCut "$newStartMenuLink" "$appExe" "" "$appExe" 0
      ${EndIf}
      ${If} ${Errors}
        SetErrorLevel 2
        Abort "$(CSOrbitalShortcutsFailed)"
      ${EndIf}
      ClearErrors
      WriteRegDWORD HKCU "Software\CyberSafe Assistant\Privacy\${APP_ID}" "AutomaticDefinitions" $CSOrbitalDefinitions
      ${If} ${Errors}
        SetErrorLevel 2
        Abort "$(CSOrbitalPrivacyFailed)"
      ${EndIf}
    !endif
    !ifndef CS_ORBITAL_LAB
      StrCpy $CSOrbitalExecutable "$appExe"
    !endif
    StrCpy $CSOrbitalVerified 1
  ${EndIf}
!macroend

; electron-builder can register stock plugins after including this file.
; Its installer template expands customHeader after the generated header.
!macro customHeader
Function .onInstSuccess
  ${If} $CSOrbitalActive == 1
    ${If} $CSOrbitalVerified == 1
      !insertmacro CSOrbitalTrace "installed-payload-verified"
      !ifdef CS_ORBITAL_LAB
      OrbitalSetup::Finish "success" "$(CSOrbitalVerified)"
      !else
        OrbitalSetup::Finish "success-open" "$(CSOrbitalVerified)"
        Pop $0
        ${If} $0 == "open"
          ; Deny writes and deletion of the open image through shell dispatch.
          ; This does not lock the entire directory or prove process startup.
          System::Call 'kernel32::CreateFileW(w "$CSOrbitalExecutable", i 0x80000000, i 1, p 0, i 3, i 0x00200000, p 0) p.r1'
          ${If} $1 == -1
            !insertmacro CSOrbitalTrace "exit=2 launch-image-open-failed"
            SetErrorLevel 2
          ${Else}
            OrbitalSetup::Verify "$CSOrbitalSavedDir" "$PLUGINSDIR\7z-out"
            Pop $0
            ${If} $0 == "ok"
              System::Call 'kernel32::GetBinaryTypeW(w "$CSOrbitalExecutable", *i .r2)i.r0'
              ${If} $0 == 0
                !insertmacro CSOrbitalTrace "exit=2 launch-image-invalid"
                SetErrorLevel 2
              ${ElseIf} $2 == 0
              ${OrIf} $2 == 6
                ${StdUtils.ExecShellAsUser} $0 "$CSOrbitalExecutable" "open" ""
                ${If} $0 != "ok"
                ${AndIf} $0 != "fallback"
                  !insertmacro CSOrbitalTrace "exit=2 launch-dispatch-failed"
                  SetErrorLevel 2
                ${Else}
                  !insertmacro CSOrbitalTrace "launch-dispatched"
                ${EndIf}
              ${Else}
                !insertmacro CSOrbitalTrace "exit=2 launch-image-unsupported"
                SetErrorLevel 2
              ${EndIf}
            ${Else}
              !insertmacro CSOrbitalTrace "exit=2 launch-payload-mismatch"
              SetErrorLevel 2
            ${EndIf}
            System::Call 'kernel32::CloseHandle(p r1)'
          ${EndIf}
        ${EndIf}
      !endif
    ${Else}
      !insertmacro CSOrbitalTrace "exit=2 success-without-verification"
      SetErrorLevel 2
      OrbitalSetup::Finish "error" "$(CSOrbitalUnverified)"
    ${EndIf}
  ${EndIf}
FunctionEnd
!macroend

Function .onInstFailed
  ${If} $CSOrbitalActive == 1
    !insertmacro CSOrbitalTrace "exit=2 nsis-failed"
    SetErrorLevel 2
    OrbitalSetup::Finish "error" "$(CSOrbitalFailed)"
  ${EndIf}
FunctionEnd
!endif
