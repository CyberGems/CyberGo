<p align="center">
  <img src="https://raw.githubusercontent.com/CyberGems/CyberGo/main/public/icon.png" width="120" alt="CyberGo">
</p>

## 🗓️ CyberGo {{VERSION}}: Release Notes

### 🚀 What's new in this release

<!-- IMPORTANT FOR AGENTS & MAINTAINERS: Always rewrite this entire section and highlights with the ACTUAL release notes for this specific new version before tagging. NEVER leave or copy previous version notes! Use 25-45 words for the summary, lead with user-facing changes, and do not repeat the app name or version. Keep the Spanish mirror inside the details block in sync: translate the summary and rewrite the highlights. -->
<!-- COVERAGE: list every commit since the previous tag before drafting. Give every user-facing change at least one highlight and group related commits into one. Skip internal refactors, CI, tests and dependency bumps with no visible effect; keep small visible fixes such as copy, tooltips, shortcuts, themes, icons, spacing, stability and perceptible performance. Review the draft if 15+ user-facing commits produce fewer than 6 highlights, or 40+ total commits fewer than 8. Patch releases may have 1-3 highlights or a plain maintenance-only note. -->
<!-- LENGTH: GitHub cuts release bodies around 10,000 characters on the releases list page and can split a link or table there, so keep this rendered body under 9,700 characters. `node .github/scripts/validate-release-summary.mjs` enforces it. -->
<!-- changelog-summary:start -->
Settings now has search, and you can start minimized in the tray at login. The Gray theme adds Silver and replaces Teal with Coral. The update notice lists every highlight, and the tray tip follows your accent tint.
<!-- changelog-summary:end -->

> **New to CyberGo?** A private, local-first agenda for tasks, events and reminders on Windows.

---

### ✨ Key Features & Highlights

**New features**

- 🔎 **Search inside Settings:** A field at the top of the Settings sidebar filters all four tabs as you type. Press `Ctrl+F` to focus it, `Escape` to clear it and again to close Settings, and read the result count in your language.
- 🚀 **Start minimized at login:** A new option under Start with Windows keeps the app in the tray when Windows starts it. It is also offered in the first-run wizard, and a manual launch still shows the window.

**Improvements**

- 🎨 **Accent tints in every theme:** The Gray theme now takes the accent tints. Silver keeps gray monochrome, Coral replaces teal, Cyan comes first, and the About dialog keeps its brand color. The tray pin tip follows the chosen tint.
- 🔔 **Every update highlight:** The update notice lists every highlight from the release notes instead of stopping after the first four, and the title-bar update button carries its own version tooltip that zooms on hover.

**Fixes**

- 🐛 **Small fixes that show:** The reminder window title follows a language change, the lock screen greeting wraps long dates instead of cutting them, and list shortcuts no longer catch keys meant for other controls.

<details>
<summary><b>🇪🇸 Ver notas de la versión en Español</b></summary>

### 🚀 Novedades de esta versión

Ajustes incorpora búsqueda y puedes iniciar la aplicación minimizada en la bandeja al entrar en Windows. El tema Gris añade Plata y sustituye Verde azulado por Coral. El aviso muestra todas las novedades y el consejo de la bandeja usa tu color de acento.

> **¿Nuevo en CyberGo?** Una agenda local y privada para tareas, eventos y avisos en Windows.

---

### ✨ Novedades destacadas

**Funciones nuevas**

- 🔎 **Buscar dentro de Ajustes:** Un campo al inicio de la barra lateral de Ajustes filtra las cuatro pestañas mientras escribes. Pulsa `Ctrl+F` para enfocarlo, `Escape` para limpiarlo y otra vez para cerrar Ajustes, y lee el recuento de resultados en tu idioma.
- 🚀 **Iniciar minimizado al entrar:** Una opción nueva bajo Iniciar con Windows mantiene la app en la bandeja cuando Windows la abre. También se ofrece en el asistente inicial, y una apertura manual sigue mostrando la ventana.

**Mejoras**

- 🎨 **Tintes de acento en todos los temas:** El tema Gris ahora acepta los tintes de acento. Plata mantiene el gris monocromo, Coral reemplaza al verde azulado, Cian va primero y el diálogo Acerca de conserva su color de marca. El consejo de la bandeja sigue el tinte elegido.
- 🔔 **Todos los destacados de actualización:** El aviso de actualización lista todos los destacados de las notas en vez de cortar en los cuatro primeros, y el botón de actualización de la barra de título tiene su propio tooltip con la versión que hace zoom al pasar el puntero.

**Correcciones**

- 🐛 **Arreglos que se notan:** El título de la ventana de avisos sigue el cambio de idioma, el saludo de la pantalla de bloqueo envuelve las fechas largas en vez de cortarlas, y los atajos de la lista ya no capturan teclas destinadas a otros controles.

### ℹ️ Antes de instalar

- **Windows:** esta alpha aún no está firmada digitalmente. SmartScreen puede avisar antes de ejecutarla: **Más información › Ejecutar de todas formas**. Cuando Smart App Control está activado, Windows rechaza programas sin firmar; consulta la [política de firma de código](https://github.com/CyberGems/.github/blob/main/CODE_SIGNING.md). Las funciones y los formatos de datos pueden seguir cambiando, así que haz una copia reciente antes de actualizar. Verifica la descarga con el checksum SHA-256 que aparece más abajo.

</details>

---

### ℹ️ Before you install

- **Windows:** this alpha is not code-signed yet. SmartScreen may ask before it runs: **More info › Run anyway**. Where Smart App Control is on, Windows refuses unsigned programs; see the [code signing policy](https://github.com/CyberGems/.github/blob/main/CODE_SIGNING.md). Features and data formats may still change, so keep a recent backup before upgrading. Verify the download with the SHA-256 checksum below.

---

### 📦 Downloads & Packages

> ⬇️ **Direct download:** click a file name to download it now. Same files as in **Assets** at the bottom of this page.

| File | Description | Platform |
| :--- | :--- | :--- |
| **[`CyberGo.Setup.{{VERSION_NUM}}.exe`](https://github.com/CyberGems/CyberGo/releases/download/{{VERSION}}/CyberGo.Setup.{{VERSION_NUM}}.exe)** | 🚀 **Alpha installer** (NSIS with Start Menu & Desktop shortcuts) | Windows 10 / 11 (x64) |
| **[`CyberGo-Portable-{{VERSION_NUM}}.exe`](https://github.com/CyberGems/CyberGo/releases/download/{{VERSION}}/CyberGo-Portable-{{VERSION_NUM}}.exe)** | 💼 **Alpha portable edition** (single executable, keeps its data in a `data` folder beside it, no installation) | Windows 10 / 11 (x64) |

---

### 🔐 VirusTotal and SHA256

> 🇺🇸 🛡️ The report opens on VirusTotal and does not download anything. Sometimes one or two antivirus providers flag a safe file while the rest clear it; that is usually a false alarm. Our software is threat-free and the [source code is public](https://github.com/CyberGems/CyberGo), so anyone can check it. Compare the SHA-256 below with your download and use only the links on this page.
> 🇪🇸 🛡️ El informe se abre en VirusTotal y no descarga nada. A veces uno o dos proveedores de antivirus marcan un archivo seguro como amenaza, mientras los demás lo dan por limpio; suele ser una falsa alarma. Nuestro software está libre de amenazas y el [código es público](https://github.com/CyberGems/CyberGo), cualquiera puede comprobarlo. Compara el SHA-256 de abajo con tu descarga y usa solo los enlaces de esta página.

**Installer**: [View VirusTotal report](https://www.virustotal.com/gui/file/{{INSTALLER_HASH}})

```text
{{INSTALLER_HASH}}
```

**Portable**: [View VirusTotal report](https://www.virustotal.com/gui/file/{{PORTABLE_HASH}})

```text
{{PORTABLE_HASH}}
```

The checksums are also available as a downloadable [SHA256SUMS.txt](https://github.com/CyberGems/CyberGo/releases/download/{{VERSION}}/SHA256SUMS.txt).

---

📜 **Full changelog:** browse every version in [CHANGELOG.md](https://github.com/CyberGems/CyberGo/blob/main/CHANGELOG.md).

*Crafted with precision by [CyberGems](https://cybergems.org) · 🇺🇸 Support the project: [Donate](https://cybergems.org/donate) · 🇪🇸 Apoya el proyecto: [Donar](https://cybergems.org/donate)*
