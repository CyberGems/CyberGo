; CyberGo NSIS customizations (electron-builder include)
;
; Skips the welcome page when the installer runs as an update, so the user
; lands directly on the options that matter for an upgrade.

!macro customWelcomePage
  !insertmacro skipPageIfUpdated
  !insertmacro MUI_PAGE_WELCOME
!macroend

; The installer language dialog. MUI defaults the title to "Installer
; Language" and the text to a single English line, so both are set here
; for every shipped locale. The text uses two lines because LangDLL
; reserves a 140x27 box above the dropdown and draws at its top, which
; leaves a visible gap with one short line.
LangString CG_LANGDLL_TITLE 1033 "CyberGo Setup"
LangString CG_LANGDLL_TITLE 1031 "CyberGo-Installation"
LangString CG_LANGDLL_TITLE 1036 "Installation de CyberGo"
LangString CG_LANGDLL_TITLE 1040 "Installazione di CyberGo"
LangString CG_LANGDLL_TITLE 1046 "Instalador do CyberGo"
LangString CG_LANGDLL_TITLE 3082 "Instalador de CyberGo"
!define MUI_LANGDLL_WINDOWTITLE "$(CG_LANGDLL_TITLE)"

LangString CG_LANGDLL_INFO 1033 "Select the installer language.$\r$\nIt applies to the installer only."
LangString CG_LANGDLL_INFO 1031 "Wählen Sie die Sprache des Installers.$\r$\nSie gilt nur für den Installer."
LangString CG_LANGDLL_INFO 1036 "Choisissez la langue de l'installateur.$\r$\nElle s'applique uniquement à l'installateur."
LangString CG_LANGDLL_INFO 1040 "Scegli la lingua del programma di installazione.$\r$\nVale solo per il programma di installazione."
LangString CG_LANGDLL_INFO 1046 "Selecione o idioma do instalador.$\r$\nAplica-se apenas ao instalador."
LangString CG_LANGDLL_INFO 3082 "Selecciona el idioma del instalador.$\r$\nSolo se aplica al instalador."
!define MUI_LANGDLL_INFO "$(CG_LANGDLL_INFO)"
