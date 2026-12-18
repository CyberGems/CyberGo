; CyberGo NSIS customizations (electron-builder include)
;
; Skips the welcome page when the installer runs as an update, so the user
; lands directly on the options that matter for an upgrade.

!include LogicLib.nsh
!include nsDialogs.nsh

!macro customWelcomePage
  !insertmacro skipPageIfUpdated
  !insertmacro MUI_PAGE_WELCOME
!macroend

; The dialog title is a fixed literal, not a LangString: NSIS resolves
; `$(Name)` once when the installer starts and caches it, so a translated
; title would keep the launch language even after a choice in this dialog.
!define MUI_LANGDLL_WINDOWTITLE "CyberGo"

LangString CG_LANGDLL_INFO 1033 "Select the installer language.$\r$\nIt applies to the installer only."
LangString CG_LANGDLL_INFO 1031 "Wählen Sie die Sprache des Installers.$\r$\nSie gilt nur für den Installer."
LangString CG_LANGDLL_INFO 1036 "Choisissez la langue de l'installateur.$\r$\nElle s'applique uniquement à l'installateur."
LangString CG_LANGDLL_INFO 1040 "Scegli la lingua del programma di installazione.$\r$\nVale solo per il programma di installazione."
LangString CG_LANGDLL_INFO 1046 "Selecione o idioma do instalador.$\r$\nAplica-se apenas ao instalador."
LangString CG_LANGDLL_INFO 3082 "Selecciona el idioma del instalador.$\r$\nSolo se aplica al instalador."
!define MUI_LANGDLL_INFO "$(CG_LANGDLL_INFO)"

LangString instStartupTitle 1033 "Startup options"
LangString instStartupTitle 3082 "Opciones de inicio"
LangString instStartupTitle 1031 "Startoptionen"
LangString instStartupTitle 1036 "Options de démarrage"
LangString instStartupTitle 1040 "Opzioni di avvio"
LangString instStartupTitle 1046 "Opções de inicialização"

LangString instStartupSubtitle 1033 "Choose how CyberGo starts"
LangString instStartupSubtitle 3082 "Elige cómo se inicia CyberGo"
LangString instStartupSubtitle 1031 "Wähle, wie CyberGo startet"
LangString instStartupSubtitle 1036 "Choisissez le démarrage de CyberGo"
LangString instStartupSubtitle 1040 "Scegli come avviare CyberGo"
LangString instStartupSubtitle 1046 "Escolha como o CyberGo inicia"

LangString instStartWithWindows 1033 "Start CyberGo with Windows"
LangString instStartWithWindows 3082 "Iniciar CyberGo con Windows"
LangString instStartWithWindows 1031 "CyberGo mit Windows starten"
LangString instStartWithWindows 1036 "Lancer CyberGo avec Windows"
LangString instStartWithWindows 1040 "Avvia CyberGo con Windows"
LangString instStartWithWindows 1046 "Iniciar o CyberGo com o Windows"

LangString instStartWithWindowsDesc 1033 "Launch CyberGo in the tray when you sign in to Windows. You can change this later in Settings."
LangString instStartWithWindowsDesc 3082 "Abre CyberGo en la bandeja al iniciar sesión en Windows. Puedes cambiar esto más adelante en Configuración."
LangString instStartWithWindowsDesc 1031 "Startet CyberGo im Infobereich, wenn du dich bei Windows anmeldest. Du kannst dies später in den Einstellungen ändern."
LangString instStartWithWindowsDesc 1036 "Lance CyberGo dans la zone de notification à l'ouverture de votre session Windows. Vous pourrez modifier ce choix plus tard dans Paramètres."
LangString instStartWithWindowsDesc 1040 "Avvia CyberGo nell'area di notifica quando accedi a Windows. Puoi modificare questa scelta più tardi in Impostazioni."
LangString instStartWithWindowsDesc 1046 "Inicia o CyberGo na bandeja do sistema quando você entra no Windows. Você pode alterar isso mais tarde em Configurações."

; The login item must match Electron's registration exactly: the Run value is
; named after the AppUserModelId, and StartupApproved controls whether Windows
; launches it. Keep these in sync with LOGIN_ITEM_NAME in electron/startup.ts.
; Test harnesses may predefine these keys to keep their registry writes isolated.
!ifndef CG_RUN_KEY
!define CG_RUN_KEY "Software\Microsoft\Windows\CurrentVersion\Run"
!endif
!ifndef CG_STARTUP_APPROVED_KEY
!define CG_STARTUP_APPROVED_KEY "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run"
!endif
!ifndef CG_RUN_VALUE
!define CG_RUN_VALUE "com.cybergo.app"
!endif

; Initial Start with Windows opt-in. Fresh installs default to unchecked; an
; in-place upgrade mirrors an existing Run entry. Updates and silent installs
; skip the page and leave the current registration untouched.
!macro customPageAfterChangeDir
  Var CyberGoStartupCheckbox
  Var CyberGoStartupChecked
  Var CyberGoStartupPageShown
  Var CyberGoStartupExisting
  Var CyberGoStartupExistingHidden
  Page custom CyberGoStartupPage CyberGoStartupLeave

  Function CyberGoStartupPage
    StrCpy $CyberGoStartupPageShown 0
    ${If} ${isUpdated}
    ${OrIf} ${Silent}
      Abort
    ${EndIf}
    StrCpy $CyberGoStartupPageShown 1
    ; A fresh profile defaults to Start minimized, so a checked box writes
    ; --hidden. An existing Run entry keeps whatever shape it already had.
    StrCpy $CyberGoStartupExistingHidden 1
    ReadRegStr $CyberGoStartupExisting HKCU "${CG_RUN_KEY}" "${CG_RUN_VALUE}"
    ${If} $CyberGoStartupExisting != ""
      StrCpy $CyberGoStartupExistingHidden 0
      StrCpy $1 $CyberGoStartupExisting 9 -9
      ${If} $1 == " --hidden"
        StrCpy $CyberGoStartupExistingHidden 1
      ${EndIf}
    ${EndIf}
    !insertmacro MUI_HEADER_TEXT "$(instStartupTitle)" "$(instStartupSubtitle)"
    nsDialogs::Create 1018
    Pop $0
    ${If} $0 == error
      Abort
    ${EndIf}
    ${NSD_CreateCheckbox} 0 0 100% 12u "$(instStartWithWindows)"
    Pop $CyberGoStartupCheckbox
    ${If} $CyberGoStartupExisting != ""
      ${NSD_Check} $CyberGoStartupCheckbox
    ${EndIf}
    ${NSD_CreateLabel} 0 18u 100% 48u "$(instStartWithWindowsDesc)"
    Pop $0
    nsDialogs::Show
  FunctionEnd

  Function CyberGoStartupLeave
    ${NSD_GetState} $CyberGoStartupCheckbox $CyberGoStartupChecked
  FunctionEnd
!macroend

!macro customInstall
  ${If} $CyberGoStartupPageShown = 1
    ${If} $CyberGoStartupChecked = 1
      ${If} $CyberGoStartupExistingHidden = 1
        WriteRegStr HKCU "${CG_RUN_KEY}" "${CG_RUN_VALUE}" "$\"$INSTDIR\${APP_EXECUTABLE_FILENAME}$\" --hidden"
      ${Else}
        WriteRegStr HKCU "${CG_RUN_KEY}" "${CG_RUN_VALUE}" "$\"$INSTDIR\${APP_EXECUTABLE_FILENAME}$\""
      ${EndIf}
      DeleteRegValue HKCU "${CG_STARTUP_APPROVED_KEY}" "${CG_RUN_VALUE}"
    ${Else}
      DeleteRegValue HKCU "${CG_RUN_KEY}" "${CG_RUN_VALUE}"
      DeleteRegValue HKCU "${CG_STARTUP_APPROVED_KEY}" "${CG_RUN_VALUE}"
    ${EndIf}
  ${EndIf}
!macroend

!macro customUnInstall
  ; The old uninstaller runs with --updated during installer-driven upgrades,
  ; so only a real uninstall removes the startup registration.
  ${IfNot} ${isUpdated}
    DeleteRegValue HKCU "${CG_RUN_KEY}" "${CG_RUN_VALUE}"
    DeleteRegValue HKCU "${CG_STARTUP_APPROVED_KEY}" "${CG_RUN_VALUE}"
  ${EndIf}
!macroend
