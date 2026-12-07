# Auditoría documental de CyberGo

Fecha: 2026-12-07. Idioma del informe: español. alcance: solo lectura, sin correcciones aplicadas.

No se modificó código, no se abrió la app y no se aplicó ninguno de los textos propuestos. El único archivo creado es este informe. En `C:/CyberGems/_Website` no se editó nada; existía un cambio previo en `src/data/apps/cyberclock.json` que se dejó intacto.

## Alcance y método

Se ejecutó `git fetch --all --prune` en `CyberGo` y en `CyberGo.wiki` antes de empezar. Se leyeron las fuentes de verdad indicadas: `package.json`, `LICENSE`, `shared/languages.json`, los seis catálogos de `src/i18n/locales/`, workflows y guards, `electron/main.ts`, `preload.ts`, `updater.ts`, `github-star.ts`, `portable.ts`, `src/lib/releaseNotes.ts`, `public/suite/suite.json` y `../SUITE-I18N.md`. `CyberGo-MIGRATION-PROMPT.md` no se usó como fuente de verdad.

Se ejecutaron, sin modificar archivos, `npm run i18n:check` y `npm run installer:check`. La API de GitHub se consultó para `releases/latest`, tags, assets, metadatos del repositorio y checks. Se comprobó `https://cybergems.org/apps/cybergo/` desde fuera del repositorio. No se buscó ni se aplicó nada de WinGet más allá de documentar su ausencia.

Estado de cada hallazgo: **Confirmado** cuando la divergencia está demostrada con código, configuración o API. **Necesita decisión de Carlos** cuando el texto correcto depende de una decisión de producto, todavía pendiente.

Resumen: 20 hallazgos, 17 confirmados y 3 que requieren decisión. Los hallazgos web se agrupan en «Ficha en _Website». Ninguno está corregido.

## Hallazgos por prioridad

### P-01. Alta. La documentación de red contradice las conexiones automáticas reales

**Estado:** Confirmado.
**Archivos:línea:** `FAQ.md:15`, `FAQ-es.md:15`, `README.md:95`, `README.es.md:95`, `PRIVACY.md:3`, `PRIVACY.es.md:3`, `Home.md:9`, `Home-es.md:9`.

**Cita exacta (EN, FAQ.md:15):** «The only time the app reaches the network is when you click a link that opens in your browser.»
**Cita exacta (ES, FAQ-es.md:15):** «La única vez que la aplicación accede a la red es cuando haces clic en un enlace que se abre en tu navegador.»
También aparece «no telemetry» en `README.md:95` y `PRIVACY.md:3`, y «sin telemetría» en `README.es.md:95`, `PRIVACY.es.md:3` y `FAQ-es.md:7`. `Home.md:9` y `Home-es.md:9` afirman «no tracking» y «sin rastreo».

**Evidencia:** `electron/main.ts:933` define la lista pública de releases; `main.ts:2387-2388` la consulta 20 segundos después del arranque y después cada seis horas; `main.ts:1009-1032` hace `net.fetch` y lee el cuerpo del release; `main.ts:1702-1708` permite una comprobación a petición desde About; `updater.ts:71-98` descarga checksums e instaladores solo tras una acción del usuario; `github-star.ts:10-18` usa `gh api` solo cuando se pulsa la acción de dar una estrella, con apertura del navegador como alternativa. `src/lib/releaseNotes.ts` solo analiza el cuerpo ya descargado. Las peticiones no incluyen datos de la agenda, pero el servidor ve la IP, como ya dice `PRIVACY.md:9`.

**Propuesta EN (FAQ):** «No. Your agenda, settings and backups stay on your PC. CyberGo checks the public GitHub releases list 20 seconds after launch and then every six hours to show update information. That request carries no agenda data, but GitHub sees your IP address. Files are downloaded only after you choose Update now. Opening a link in the app uses your browser and is your own action. The full list is in PRIVACY.md.»
**Propuesta ES (FAQ):** «No. Tu agenda, tus ajustes y tus copias se quedan en tu PC. CyberGo consulta la lista pública de versiones de GitHub 20 segundos después del arranque y luego cada seis horas para mostrar información de actualizaciones. Esa petición no incluye datos de tu agenda, pero GitHub ve tu dirección IP. Los archivos se descargan solo cuando eliges Actualizar ahora. Abrir un enlace en la app usa tu navegador y es una acción tuya. La lista completa está en PRIVACY.es.md.»

**Propuesta EN (PRIVACY.md:3):** «CyberGo runs on your PC and keeps your data on your PC. It has **no account, no analytics SDK and no ads**. It never sends your appointments, settings or backups to its author or to anyone else.»
**Propuesta ES (PRIVACY.es.md:3):** «CyberGo funciona en tu PC y guarda tus datos en tu PC. **No tiene cuenta, SDK de analítica ni anuncios.** Nunca envía tus citas, ajustes o copias de seguridad a su autor ni a nadie más.»

**Propuesta EN (README.md:95):** `| Keep your agenda private | Local storage: no account, no cloud, no data upload |`
**Propuesta ES (README.es.md:95):** `| Mantener tu agenda privada | Almacenamiento local: sin cuenta, sin nube, sin envío de datos |`

**Propuesta EN (Home.md:9):** sustituir «with no cloud, no accounts, and no tracking» por «with no cloud and no accounts. The only automatic request is the public releases check described in PRIVACY.md.»
**Propuesta ES (Home-es.md:9):** sustituir «sin nube, sin cuentas y sin rastreo» por «sin nube y sin cuentas. La única petición automática es la consulta pública de versiones descrita en PRIVACY.es.md.»

**Riesgo:** una afirmación de privacidad falsa y el uso de una palabra ambigua en texto visible. El riesgo no es el envío de agenda, sino la expectativa del usuario sobre cualquier conexión.

### P-02. Alta. Enlaces a una galería y a una ficha web que no existen

**Estado:** Necesita decisión de Carlos. La rotura del enlace está confirmada; la solución depende de si se publica la ficha.

**Archivos:línea:** `README.md:85`, `README.es.md:85`, `Home.md:74-79`, `Home-es.md:74-79`, `Languages-and-Localization.md:35`, `Languages-and-Localization-es.md:35`. En la web: `_Website/src/data/apps/cybergo.json:3`, `:247`; `_Website/docs/screenshots.md:49,118`; `_Website/docs/screenshots-log.md:3`.

**Cita exacta (EN, README.md:85):** «See the full screenshot gallery on [cybergems.org](https://cybergems.org/apps/cybergo#screenshots).»
**Cita exacta (ES, README.es.md:85):** «Consulta la galería completa de capturas en [cybergems.org](https://cybergems.org/es/apps/cybergo#capturas).»
**Cita exacta (EN, Languages-and-Localization.md:35):** «Screenshots in the README and wiki stay in English and Spanish.»

**Evidencia:** `cybergo.json:3` declara `"published": false` y `:247` declara `"screenshot": null`. No existe `public/screenshots/cybergo/`. La petición a `https://cybergems.org/apps/cybergo/` devuelve una página 404. `docs/screenshots.md:118` confirma que solo 10 apps publicadas tienen capturas y `docs/screenshots-log.md:3` confirma que CyberGo no tiene capturas. Los seis enlaces de compartir de `Home.md` apuntan a la misma URL inexistente. Además, `electron/main.ts:927` abre `https://cybergems.org/apps/cybergo/` desde la opción del menú de bandeja «Official Website», que también lleva al 404.

**Propuesta EN (README):** «Screenshots are not published yet. The CyberGo page on cybergems.org is not live during the alpha. See the wiki guides for text documentation.»
**Propuesta ES (README.es):** «Todavía no hay capturas publicadas. La página de CyberGo en cybergems.org no está activa durante la alpha. Consulta las guías de la wiki para ver la documentación en texto.»
**Propuesta EN (Languages wiki):** eliminar la frase sobre capturas y sustituirla por «Screenshots are not shipped in the README or wiki yet. The shipped languages are listed above.»
**Propuesta ES (Languages wiki):** «Todavía no se incluyen capturas en el README ni en la wiki. Los idiomas incluidos se enumeran arriba.»
Para los enlaces de compartir de Home, la alternativa textual es usar `https://github.com/CyberGems/CyberGo` como URL compartida mientras la ficha siga sin publicarse. El cambio de `published` queda fuera de esta propuesta.

**Riesgo:** enlaces muertos, capturas anunciadas que no existen y una acción dentro de la app que abre una página 404. Publicar la ficha sin capturas no resolvería por sí solo los enlaces a `#screenshots`.

### P-03. Alta. Nombres de secciones de Ajustes incorrectos en EN y ES

**Estado:** Confirmado.
**Archivos:línea:** EN: `FAQ.md:43,47,51`, `Settings.md:23,66`, `Installation-and-Setup.md:52`, `Reminders.md:98`, `Backup.md:5,26,38`, `How-Do-You-Use.md:61`. ES: `FAQ-es.md:43,47,51`, `Installation-and-Setup-es.md:52`, `Reminders-es.md:98`, `Backup-es.md:5,26,38`, `How-Do-You-Use-es.md:61`.

**Cita exacta (EN, FAQ.md:43):** «Go to **Settings**, then **Notifications**, and either pick a specific monitor...»
**Cita exacta (ES, FAQ-es.md:47):** «Sí. **Configuración**, luego **Datos**, exporta tu agenda a CSV...»

**Evidencia:** `src/i18n/locales/en.json` define `notifications: "Reminders"` y `data: "Backup & data"`. `es.json` define `notifications: "Avisos"` y `data: "Backup y datos"`. `src/components/SettingsModal.tsx:47,185-188` muestra exactamente cuatro pestañas con esas etiquetas. `Settings.md:5` y `Settings-es.md:5` ya usan las etiquetas correctas, por lo que las otras páginas contradicen a la propia wiki.

**Propuesta EN:** usar `Settings > Reminders` y `Settings > Backup & data` en todas las referencias de las páginas EN.
**Propuesta ES:** usar `Configuración > Avisos` y `Configuración > Backup y datos` en todas las referencias de las páginas ES. En `Settings-es.md:23` el encabezado «Notificaciones» también debe pasar a «Avisos» y en `:66` «Datos» debe pasar a «Backup y datos».

**Riesgo:** el usuario busca una sección con un nombre que no aparece en la interfaz. Es una divergencia visible en ambos idiomas.

### P-04. Media. La guía de uso dice que hay dos niveles de bloqueo, pero hay tres

**Estado:** Confirmado.
**Archivos:línea:** `How-Do-You-Use.md:65-68`, `How-Do-You-Use-es.md:65-68`.

**Cita exacta (EN):** «Two lock levels are available:»
**Cita exacta (ES):** «Hay dos niveles de bloqueo:»

**Evidencia:** `Settings.md:51` y `Settings-es.md:51` describen Visible, Soft y Hard. `CHANGELOG.md:137` documenta el nivel Visible desde `0.1.0-alpha.5`. Los catálogos contienen `lockVisible`, `lockSoft` y `lockHard` en los seis idiomas.

**Propuesta EN:** «Three lock levels are available: **Visible** shows reminders and their content, **Soft** lets the alert through without its content, and **Hard** keeps reminders silent until you unlock.»
**Propuesta ES:** «Hay tres niveles de bloqueo: **Visible** muestra los recordatorios y su contenido, **Suave** deja pasar el aviso sin su contenido y **Duro** mantiene los avisos en silencio hasta que desbloquees.»

**Riesgo:** un usuario con el nivel Visible configurado no encuentra su opción en la guía.

### P-05. Media. La página de idiomas inventa el nombre del ajuste y un reinicio

**Estado:** Confirmado.
**Archivos:línea:** `Languages-and-Localization.md:5,13-15`, `Languages-and-Localization-es.md:5,13-15`.

**Cita exacta (EN):** «2. Select **Interface language** and choose the language you want.» y «If the app asks for a restart, accept it.»
**Cita exacta (ES):** «2. Selecciona **Idioma de la interfaz** y elige el idioma que quieras.» y «Si la app pide reiniciarse, acéptalo.»

**Evidencia:** el ajuste se llama `language: "Language"` en `en.json` e `idioma: "Idioma"` en `es.json`. `electron/main.ts:1885-1888` actualiza el menú de bandeja con el nuevo idioma sin reiniciar. `Languages-and-Localization.md:5` además dice «several languages» cuando la propia página enumera seis en la línea 7.

**Propuesta EN:** «CyberGo ships in six languages. Open **Settings**, select **Language** and choose one. The change applies immediately, including the tray menu, and stays active after the app closes.»
**Propuesta ES:** «CyberGo se distribuye en seis idiomas. Abre **Configuración**, selecciona **Idioma** y elige uno. El cambio se aplica enseguida, incluido el menú de bandeja, y sigue activo después de cerrar la app.»

**Riesgo:** instrucciones que no coinciden con la interfaz y una expectativa de reinicio innecesaria.

### P-06. Media. Texto de otra aplicación en la página de idiomas

**Estado:** Confirmado.
**Archivos:línea:** `Languages-and-Localization.md:27`, `Languages-and-Localization-es.md:27`.

**Cita exacta (EN):** «Article titles, notes, file names and clipboard items keep the language they were created in.»
**Cita exacta (ES):** «Los títulos de artículos, notas, nombres de archivo y elementos del portapapeles conservan el idioma en que se crearon.»

**Evidencia:** CyberGo es una agenda de tareas y eventos (`package.json:8`, `README.md:27`). No hay artículos, archivos ni historial del portapapeles en el código; el portapapeles solo se lee para pegar en campos (`main.ts:1751-1757`). La redacción parece heredada de otra app de la suite.

**Propuesta EN:** «User content is not translated. Titles, notes and group names you write stay in the language you used.»
**Propuesta ES:** «El contenido que escribes no se traduce. Los títulos, las notas y los nombres de grupo conservan el idioma en que los escribiste.»

**Riesgo:** el lector deduce funciones que CyberGo no tiene.

### P-07. Media. Quick Add dice «ambos idiomas» cuando son seis

**Estado:** Confirmado.
**Archivos:línea:** `Quick-Add.md:25`, `Quick-Add-es.md:25`.

**Cita exacta (EN):** «Recurring phrases are recognized in both languages.»
**Cita exacta (ES):** «Las frases repetitivas se reconocen en ambos idiomas.»

**Evidencia:** la propia página dice seis idiomas en `Quick-Add.md:46` y `Quick-Add-es.md:46`. `shared/quick.ts` y `CHANGELOG.md:8` confirman la cobertura de los seis catálogos.

**Propuesta EN:** «Recurring phrases are recognized in all six interface languages.»
**Propuesta ES:** «Las frases repetitivas se reconocen en los seis idiomas de la interfaz.»

**Riesgo:** contradicción interna y herencia de la etapa bilingüe documentada en `CHANGELOG.md:313`.

### P-08. Media. La página de bandeja describe ajustes inexistentes

**Estado:** Confirmado.
**Archivos:línea:** `System-Tray.md:20,62`, `System-Tray-es.md:20,62`.

**Cita exacta (EN):** «Hidden when suite recommendations are turned off.» y «**Start minimized** keeps sign-in launches in the tray.»
**Cita exacta (ES):** «Se oculta cuando las recomendaciones del suite están desactivadas.» y «**Iniciar minimizado** mantiene los arranques por inicio de sesión en la bandeja.»

**Evidencia:** no existe ningún ajuste `startMinimized` en catálogos ni en `SettingsModal.tsx`. Existen `startWithWindows` y `closeToTray`, pero no un inicio minimizado. `public/tray/tray-menu.js:319,495,519` lee `showSuiteRecommendations`, pero ningún proceso principal ni pantalla de ajustes escribe esa propiedad, así que no hay forma de desactivarla desde la app. `main.ts:923-929` y `main.ts:1491-1518` muestran las acciones reales del menú.

**Propuesta EN (fila):** «**More from CyberGems** | Opens the suite flyout.» y, en Related Settings, «**Minimize to tray** keeps CyberGo in the background when you close the window. **Start with Windows** launches it at sign-in. There is no start-minimized setting.»
**Propuesta ES (fila):** «**Más de CyberGems** | Abre el panel del suite.» y, en Configuración relacionada, «**Minimizar a la bandeja** mantiene CyberGo en segundo plano al cerrar la ventana. **Iniciar con Windows** lo lanza al iniciar sesión. No hay un ajuste de inicio minimizado.»

**Riesgo:** el usuario busca dos opciones que no existen.

### P-09. Media. La introducción de atajos contradice la propia tabla

**Estado:** Confirmado.
**Archivos:línea:** `Keyboard-Shortcuts.md:5`, `Keyboard-Shortcuts-es.md:5`.

**Cita exacta (EN):** «Every key on this page takes a single modifier plus a key»
**Cita exacta (ES):** «Todas las teclas de esta página llevan un solo modificador más una tecla»

**Evidencia:** la misma página incluye `F1` (sin modificador, verificado en `src/App.tsx:185-186`), `Space`, `Delete`, doble clic y arrastrar un rectángulo. La regla de la suite en `AGENTS.md:329-335` permite esas excepciones cuando ya están documentadas.

**Propuesta EN:** «Local shortcuts use one modifier at most. A few documented actions use a function key, a single key or a pointer gesture. Alt+G is the global quick-capture hotkey.»
**Propuesta ES:** «Los atajos locales usan como máximo un modificador. Algunas acciones documentadas usan una tecla de función, una tecla suelta o un gesto del puntero. Alt+G es el atajo global de captura rápida.»

**Riesgo:** contradicción visible en la primera línea de la página de atajos.

### P-10. Media. AI-DISCLOSURE generaliza «on every push»

**Estado:** Confirmado.
**Archivos:línea:** `AI-DISCLOSURE.md:9-11`, `AI-DISCLOSURE.es.md:10-12`.

**Cita exacta (EN):** «Automated checks (builds, tests and repository conventions) run in CI on every push»
**Cita exacta (ES):** «Las comprobaciones automatizadas (compilaciones, pruebas y convenciones del repositorio) se ejecutan en CI en cada push»

**Evidencia:** `.github/workflows/localization.yml:3-6`, `shortcut-check.yml:3-6`, `smoke.yml:3-5` y `tray-tooltip-check.yml:3-6` se disparan con push y pull request. `readme-sync.yml:4-7` y `verify-suite-icons.yml:4-17` se disparan con push a `main` con filtros de ruta, además de pull request o dispatch. `ai-signature-check.yml:3-5` solo con `pull_request`. `release.yml:3-7` con tags `v*`. `translation-pr.yml:3-5` con `pull_request_target`. No existe `ci.yml`.

**Propuesta EN:** «Automated checks (builds, tests, localization guards and repository conventions) run in CI on pushes, pull requests and release tags; they complement, not replace, human review.»
**Propuesta ES:** «Las comprobaciones automatizadas (compilaciones, pruebas, guardias de localización y convenciones del repositorio) se ejecutan en CI con pushes, pull requests y etiquetas de versión; complementan, pero no sustituyen, la revisión humana.»

**Riesgo:** afirmación demasiado amplia sobre cuándo se ejecuta cada comprobación.

### P-11. Media. El identificador SPDX no aparece en el texto visible

**Estado:** Confirmado.
**Archivos:línea:** `README.md:20,355`, `README.es.md:20,355`, `FAQ.md:7`, `FAQ-es.md:7`, `CyberGo.wiki/_Footer.md:1`. En la web, `_Website/src/data/apps/cybergo.json:9`.

**Cita exacta (EN, README.md:355):** «CyberGo is distributed under the terms of the GNU General Public License v3.0.»
**Cita exacta (ES, README.es.md:355):** «CyberGo se distribuye bajo los términos de la Licencia Pública General GNU v3.0.»
Los badges dicen `License-GPL--3.0` y la ficha web dice `"license": "GPLv3"`.

**Evidencia:** `package.json:6` usa `GPL-3.0-only`. `LICENSE` coincide con el canónico de la suite: 35.149 bytes, 674 líneas, sha256 `3972dc9744f6499f...`. La API de GitHub devuelve `license.spdx_id: "GPL-3.0"` en el objeto del repositorio. No hay problema en el archivo de licencia; la ambigüedad está en el texto visible. Parte de la suite ya usa el identificador exacto, por ejemplo `CyberViewer/README.md:17` y `_Website/src/data/apps/cyberpaste.json`.

**Propuesta EN:** badge `License-GPL--3.0--only` y texto «CyberGo is distributed under the GNU General Public License v3.0 only (SPDX: GPL-3.0-only). See LICENSE for the full license text.»
**Propuesta ES:** badge `Licencia-GPL--3.0--only` y texto «CyberGo se distribuye bajo la Licencia Pública General GNU v3.0 solo (SPDX: GPL-3.0-only). Consulta LICENSE para leer el texto completo.»
**Propuesta _Footer:** «licensed under [GPL-3.0-only](...)» y «con licencia [GPL-3.0-only](...)».
**Propuesta web:** `"license": "GPL-3.0-only"`.

**Riesgo:** `GPLv3` no distingue entre `only` y `or later`. Es una ambigüedad legal en texto visible, no un cambio de licencia.

### P-12. Media. El badge de descarga no sigue el patrón dinámico de la suite

**Estado:** Confirmado.
**Archivos:línea:** `README.md:12`, `README.es.md:12`.

**Cita exacta (EN):** `<img src="https://img.shields.io/badge/Download%20latest%20pre--release-0891B2?style=for-the-badge" alt="Download latest CyberGo pre-release" />`
**Cita exacta (ES):** `<img src="https://img.shields.io/badge/Descargar%20pre--release%20m%C3%A1s%20reciente-0891B2?style=for-the-badge" alt="Descargar la pre-release más reciente de CyberGo" />`

**Evidencia:** CyberFeeds, CyberLauncher, CyberNotes, CyberTray y CyberViewer usan un badge `dynamic/json` que lee el campo `version` de `package.json` desde `raw.githubusercontent.com`. CyberGo enlaza bien a `releases/latest` y no fija una versión, así que cumple la regla de `AGENTS.md:75-81`, pero diverge del patrón visual y deja de mostrar el número cuando hay una nueva release.

**Propuesta EN y ES (idéntica en ambos README):** `<img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2FCyberGems%2FCyberGo%2Fmain%2Fpackage.json&query=%24.version&prefix=%20Download%20v&suffix=%20&style=for-the-badge&label=&labelColor=0891B2&color=0891B2" alt="Download latest CyberGo release" />`. En el README.es, el `alt` queda «Descargar la versión más reciente de CyberGo».

**Riesgo:** baja. Es coherencia de suite y actualización manual del badge, no información falsa.

### P-13. Media. Nombres de descarga y descripción de `release:pre` no coinciden con los archivos publicados

**Estado:** Confirmado.
**Archivos:línea:** `README.md:173,186,236,239`, `README.es.md:173,186,236,239`, `CyberGo.wiki/Installation-and-Setup.md:82,86`, `CyberGo.wiki/Installation-and-Setup-es.md:82,86`, `.github/release-template.md:78-79`.

**Cita exacta (EN, README.md:173):** «Download `CyberGo-Portable-x.x.x.exe`»
**Cita exacta (EN, README.md:186):** «Run the `CyberGo-Setup.exe` installer.»
**Cita exacta (EN, README.md:236):** «Run validation and build a versioned Windows NSIS installer»

**Evidencia:** `releases/latest` publica `CyberGo.Setup.0.1.0-alpha.10.exe`, `CyberGo-Portable-0.1.0-alpha.10.exe` y `SHA256SUMS.txt`. `release.yml:76-89` renombra el artefacto NSIS de `CyberGo-<version>-setup.exe` a `CyberGo.Setup.<version>.exe`. `updater.ts:20` busca ese mismo nombre. `scripts/build-release.mjs:12` ejecuta electron-builder sin restringir el objetivo, por lo que genera NSIS y portable. El release template sí usa los nombres correctos con `{{VERSION_NUM}}`.

**Propuesta EN:** «Download `CyberGo-Portable-{version}.exe`» y «Run the `CyberGo.Setup.{version}.exe` installer.». Fila de scripts: «Run validation and build the Windows NSIS installer and portable executable in a temporary directory.»
**Propuesta ES:** «Descarga `CyberGo-Portable-{version}.exe`» y «Ejecuta el instalador `CyberGo.Setup.{version}.exe`.». Fila: «Ejecuta la validación y compila el instalador NSIS y el ejecutable portable de Windows en un directorio temporal.»
La misma fila se propone para la tabla de scripts de `Installation-and-Setup.md` y su versión ES.

**Riesgo:** el usuario busca un archivo con un nombre que nunca se publica. El marcador `{version}` evita fijar la versión corriente.

### P-14. Baja. El recuento de claves de i18n está desactualizado en las dos copias de SUITE-I18N

**Estado:** Confirmado.
**Archivos:línea:** `../SUITE-I18N.md:22`, `_Website/src/data/suite-i18n.md:22`.

**Cita exacta:** «574 keys in `src/i18n/locales/*.json`.»

**Evidencia:** `npm run i18n:check` imprime `en.json covers all 583 keys` y lo mismo para los otros cinco idiomas. La tabla indica que los recuentos se verificaron el 2026-12-03. La fila tampoco menciona la salvedad de revisión nativa que `AGENTS.md:37` exige.

**Propuesta (fila técnica, sin traducción):** «Registry `shared/languages.json` read by TS and Node. 583 keys in `src/i18n/locales/*.json`. Guard runs in `localization.yml` and `release.yml`. It also fails a per-language table that misses a shipped language. `UpdateNotice` falls back to English for the release notes on purpose: the GitHub release template only publishes an English body and a Spanish block. German, French, Italian and Portuguese (Brazil) have no native reviewer.»

**Riesgo:** un recuento viejo puede hacer creer que no entraron claves nuevas. Es documentación de estado, no comportamiento de la app.

### P-15. Baja. Ejemplo de comando con una versión fija en la wiki

**Estado:** Confirmado.
**Archivos:línea:** `Installation-and-Setup.md:90`, `Installation-and-Setup-es.md:90`.

**Cita exacta (EN):** `npm run release:check -- v0.1.0-alpha.10` checks one tag; without a tag it checks the newest published release.
**Cita exacta (ES):** `npm run release:check -- v0.1.0-alpha.10` comprueba una etiqueta; sin etiqueta comprueba la release publicada más reciente.

**Evidencia:** `AGENTS.md:75-81` prohíbe fijar la versión corriente en documentación de usuario y pide marcadores. `release-check.yml:9-13` permite dejar el parámetro vacío.

**Propuesta EN:** `npm run release:check -- {version-tag}` checks one tag; with no tag it checks the newest published release.
**Propuesta ES:** `npm run release:check -- {version-tag}` comprueba una etiqueta; sin etiqueta comprueba la release publicada más reciente.

**Riesgo:** el ejemplo queda anticuado en cuanto sale una release.

### P-16. Baja. La declaración de privacidad omite la ruta portable

**Estado:** Confirmado.
**Archivos:línea:** `PRIVACY.md:5`, `PRIVACY.es.md:5`.

**Cita exacta (EN):** «Everything it knows (appointments, settings or backups) stays in `%APPDATA%\cybergo.db` and the `backups\` folder.»
**Cita exacta (ES):** «Todo lo que sabe (citas, ajustes o copias de seguridad) se queda en `%APPDATA%\cybergo.db` y la carpeta `backups\`.»

**Evidencia:** `electron/portable.ts:16-19` devuelve `<directorio del ejecutable>/data`, `main.ts:40-51` aplica esa ruta antes de leer `userData` y `main.ts:2338` crea `cybergo.db` dentro de `userData`. La edición portable se documenta en `README.md:173`.

**Propuesta EN:** «In the installed edition, data stays in `%APPDATA%\cybergo.db` and the `backups\` folder. In the portable edition, it stays in a `data` folder beside the executable. The installer keeps app data (`deleteAppDataOnUninstall: false`). Remove those files manually if you want them gone.»
**Propuesta ES:** «En la edición instalada, los datos están en `%APPDATA%\cybergo.db` y la carpeta `backups\`. En la edición portable, están en una carpeta `data` junto al ejecutable. El instalador conserva los datos (`deleteAppDataOnUninstall: false`). Borra esos archivos manualmente si quieres eliminarlos.»

**Riesgo:** un usuario de la edición portable no sabe dónde están sus copias.

### P-17. Baja. «Siempre se conserva el archivo dañado» es demasiado absoluto

**Estado:** Confirmado.
**Archivos:línea:** `FAQ.md:29`, `FAQ-es.md:29`.

**Cita exacta (EN):** «The damaged file is always kept aside, next to the database, so the bytes it held are never thrown away.»
**Cita exacta (ES):** «El archivo dañado siempre se conserva al lado, junto a la base de datos, así que los bytes que contenía nunca se desechan.»

**Evidencia:** `electron/db.ts:440-457` intenta renombrar y luego copiar, y devuelve `null` si ambas operaciones fallan. `db.ts:498-507` distingue el caso `kept` del caso `unreadable`. El catálogo tiene `recoveryUnreadable` en los seis idiomas.

**Propuesta EN:** «CyberGo tries to keep the damaged file next to the database before recovering. If the file cannot be read or copied, the app starts an empty agenda and says so in the notice.»
**Propuesta ES:** «CyberGo intenta conservar el archivo dañado junto a la base de datos antes de recuperarse. Si no puede leerlo ni copiarlo, inicia una agenda vacía y lo indica en el aviso.»

**Riesgo:** expectativa de conservación garantizada en un caso en que el sistema de archivos puede impedirla.

## Ficha en _Website

Solo lectura. No se editó ningún archivo de este repositorio.

### P-18. Media. Falta la entrada de CyberGo en translation-status.json

**Estado:** Necesita decisión de Carlos. La ausencia está confirmada; tiene sentido mientras la ficha no se publique.

**Archivo:línea:** `_Website/src/data/translation-status.json:1-145` (lista completa de apps, sin `cybergo`).

**Cita exacta:** «"slug": "cyberwall"» es la última entrada; no aparece `"slug": "cybergo"`.

**Evidencia:** `cybergo.json:3` declara `published: false`. Las diez apps publicadas en el sitio sí tienen entrada. `SUITE-I18N.md:22` confirma seis idiomas y los guards correspondientes.

**Propuesta EN/ES (bloque técnico, sin texto visible):** si la ficha se publica, añadir `{"name": "CyberGo", "slug": "cybergo", "languages": 6, "published": true, "nativeReview": "pending", "visualReview": "unspecified", "reviewIssues": []}`. La salvedad de `nativeReview` refleja que de, fr, it y pt-BR no tienen revisor nativo.

**Riesgo:** al publicar la ficha sin este bloque, la tabla de estado de traducciones del sitio no tendrá una fila para CyberGo.

### P-19. Baja. Estado de capturas con una versión antigua

**Estado:** Confirmado.
**Archivo:línea:** `_Website/docs/screenshots.md:23,169`.

**Cita exacta:** «CyberGo (`published: false`, `v0.1.0-alpha.9`)»

**Evidencia:** `releases/latest` devuelve `v0.1.0-alpha.10`, publicada el 2026-12-06. El documento está fechado el 2026-12-01, así que el dato era correcto entonces, pero la tabla de estado se lee como información vigente.

**Propuesta (documento en español):** «CyberGo (`published: false`, pre-release en el momento de esa revisión; consultar `releases/latest` para la versión actual).» Aplicar la misma redacción en la línea 169.

**Riesgo:** un número de versión que parece corriente y deja de serlo.

### P-20. Baja. El banner dice «offline» mientras la app hace comprobaciones automáticas

**Estado:** Necesita decisión de Carlos. El contraste está confirmado; el texto alternativo depende de qué quiera destacar la ficha.

**Archivos:línea:** `_Website/src/data/apps/cybergo.json:15-16`, `README.md:7`, `README.es.md:7`.

**Cita exacta (EN):** «Tasks, events and reminders, offline»
**Cita exacta (ES):** «Tareas, eventos y recordatorios, sin conexión»

**Evidencia:** `main.ts:2387-2388` consulta GitHub 20 segundos después del arranque y cada seis horas. La agenda funciona sin conexión, pero la frase «offline» sugiere que la app nunca se conecta. `PRIVACY.md:11-13` ya enumera la conexión.

**Propuesta EN:** «Tasks, events and reminders, on your PC»
**Propuesta ES:** «Tareas, eventos y recordatorios, en tu equipo»
Esto también actualizaría el `alt` del banner en ambos README.

**Riesgo:** solicitud de IP no mencionada en el eslogan, misma inconsistencia que P-01 pero en un lugar de más visibilidad.

### Verificado como correcto en la ficha web

- `stack` y `description` coinciden con Electron + React + TypeScript y con la agenda de tareas, eventos y recordatorios del README. No se inventó una agenda que la app no tiene.
- `published: false`, `screenshot: null`, la ausencia de `public/screenshots/cybergo/`, la ausencia de CyberGo en `public/suite.json` y el aplazamiento registrado en `docs/screenshots.md:29,49` y `docs/screenshots-log.md:3` son coherentes entre sí.
- `docs/screenshots-log.md` está fechado el 2026-12-06, mismo día de `releases/latest`, y no registra capturas de CyberGo. No hay una build de capturas incoherente con la release publicada.
- No hay manifiestos de WinGet, workflow de envío a WinGet ni assets con manifiestos en `releases/latest` (solo los dos ejecutables y `SHA256SUMS.txt`). No se propone acción de WinGet.

## Lo verificado como correcto en repo y wiki

- `package.json:4` declara `0.1.0-alpha.10`; `releases/latest` es `v0.1.0-alpha.10` con sus dos ejecutables y `SHA256SUMS.txt`. `CHANGELOG.md:1` usa esa versión solo como entrada histórica. No hay sección `[Unreleased]`.
- `README.md:12,13` y `README.es.md:12,13` enlazan a `releases/latest` y a la lista de releases, sin números fijos. El badge es estático, pero no pinned (P-12).
- El LICENSE canónico coincide byte a byte con el de la suite y la API de GitHub identifica el repositorio como GPL-3.0. Solo falta el SPDX en texto visible (P-11).
- `shared/languages.json` es el único registro, con seis idiomas; los seis catálogos están completos y los guards pasan. `installerLanguages` coincide con el registro y `installer:check` pasa con los seis LCIDs. La salvedad de de/fr/it/pt-BR sin revisor nativa debe mantenerse si se reescribe la fila de estado (P-14).
- Las descripciones de Quick Add, recurrencia, vistas lista/calendario, recordatorios, copias, bloqueo, filtros y columnas redimensionables coinciden con el código y con `CHANGELOG.md`.
- `Ctrl+K`, `Alt+G`, `F1`, `Enter`, `Escape`, `Space`, `Delete`, `Ctrl+A`, `Shift+flechas` y el redimensionado con flechas en el asa de columna existen en `src/App.tsx`, `src/components/ItemTable.tsx` y `electron/main.ts:2379-2380`. Solo está mal la frase general de la introducción (P-09).
- `AI-DISCLOSURE.md:13-14` y su versión ES describen correctamente que la app no hace llamadas a modelos en tiempo de ejecución.
- `.github/release-template.md:78-100` usa `{{VERSION}}`, `{{VERSION_NUM}}` y los hashes, y sus nombres de archivo coinciden con los assets publicados. La salvedad está en los README y la wiki (P-13).
- No existe `docs/screenshots/` en CyberGo. Las imágenes en `artifacts/` son borradores locales protegidos, no una galería distribuida.

## Decisiones pendientes

1. **Publicar o no la ficha web de CyberGo.** Mientras `published` siga en `false`, los enlaces a `cybergems.org/apps/cybergo/` están rotos. La alternativa es cambiar los enlaces del README y de Home, sin tocar `published`.
2. **Publicar o no capturas.** La web ya decidió aplazarlas hasta una versión estable. La wiki no debería afirmar que hay parejas EN/ES hasta que existan.
3. **Redactar el banner como «offline» o como «on your PC».** La primera opción exige matizar la privacidad en la ficha; la segunda evita la contradicción sin tocar la declaración completa.
4. **Añadir o no la entrada de `translation-status.json` ahora.** Tiene sentido cuando la ficha se publique; hoy la ausencia es coherente con `published: false`.

## Lo que necesito de ti

Autorízame a aplicar las correcciones de documentación que apruebes, en los seis idiomas cuando toque una superficie visible, y a ejecutar de nuevo los guards de i18n y del instalador antes de dar el trabajo por terminado. No voy a tocar `published`, `suite.json`, `translation-status.json`, assets ni capturas de `_Website` sin una orden explícita. Tampoco voy a proponer cambios de WinGet hasta nueva orden.

Si prefieres un lote más pequeño, dime qué IDs aplicar y dejo el resto pendiente.

## Propuestas

1. Aplicar primero P-01, P-02 y P-03, que son las tres divergencias con impacto directo para el usuario. Requieren tu decisión sobre la ficha web antes de tocar enlaces.
2. Alinear después P-11, P-13 y P-14 con una sola pasada de consistencia de suite, y actualizar las dos copias de `SUITE-I18N.md` cuando lo autorices.
