; CyberGo NSIS customizations (electron-builder include)
;
; Skips the welcome page when the installer runs as an update, so the user
; lands directly on the options that matter for an upgrade.

!macro customWelcomePage
  !insertmacro skipPageIfUpdated
  !insertmacro MUI_PAGE_WELCOME
!macroend

; The language dialog line. electron-builder emits MUI_LANGDLL_DISPLAY from
; .onInit when displayLanguageSelector is true, and reads MUI_LANGDLL_INFO
; for the label under the title. LangDLL draws it on one line, so it stays
; short. Spanish is 3082 here, not 1034: electron-builder maps `es` to
; SpanishInternational.
LangString CG_LANGDLL_INFO 1033 "Applies to the installer only"
LangString CG_LANGDLL_INFO 3082 "Solo se aplica al instalador"
LangString CG_LANGDLL_INFO 1031 "Gilt nur für den Installer"
LangString CG_LANGDLL_INFO 1036 "S'applique uniquement à l'installateur"
LangString CG_LANGDLL_INFO 1040 "Vale solo per il programma di installazione"
LangString CG_LANGDLL_INFO 1046 "Aplica-se apenas ao instalador"
!define MUI_LANGDLL_INFO "$(CG_LANGDLL_INFO)"
