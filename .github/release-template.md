<p align="center">
  <img src="https://raw.githubusercontent.com/CyberGems/CyberGo/main/public/icon.png" width="120" alt="CyberGo">
</p>

## 🗓️ CyberGo {{VERSION}}: Release Notes

### 🚀 What's new in this release

<!-- IMPORTANT FOR AGENTS & MAINTAINERS: Always rewrite this entire section and highlights with the ACTUAL release notes for this specific new version before tagging. NEVER leave or copy previous version notes! Use 25-45 words for the summary, lead with user-facing changes, and do not repeat the app name or version. Keep the Spanish mirror inside the details block in sync: translate the summary and rewrite the highlights. -->
<!-- COVERAGE: list every commit since the previous tag before drafting. Give every user-facing change at least one highlight and group related commits into one. Skip internal refactors, CI, tests and dependency bumps with no visible effect; keep small visible fixes such as copy, tooltips, shortcuts, themes, icons, spacing, stability and perceptible performance. Review the draft if 15+ user-facing commits produce fewer than 6 highlights, or 40+ total commits fewer than 8. Patch releases may have 1-3 highlights or a plain maintenance-only note. -->
<!-- changelog-summary:start -->
Speaks six languages, including Quick Add and the installer, and opens with a first-run wizard and a tray pin tip. Accent tints and a rebuilt light theme join a portable edition, a floating update notice and a GitHub star action.
<!-- changelog-summary:end -->

> **New to CyberGo?** A private, local-first agenda for tasks, events and reminders on Windows.

---

### ✨ Key Features & Highlights

- 🌍 **Six languages everywhere:** The interface, the tray menu, the native dialogs, Quick Add and the installer speak English, Spanish, German, French and Italian, plus Portuguese (Brazil), from one registry. The installer offers a language selector.

- 🧭 **A guided first run:** A wizard picks the language and the theme on the first launch, and an animated tip explains how to pin the app to the taskbar. The tip can stay hidden, and its row starts checked.

- 🎨 **Measured colours:** Three accent tints can change the accent without editing the palette, and the light theme is rebuilt on a cyan palette whose contrast was measured in both directions. The icon is redrawn and the lock screen follows the theme.

- 💼 **Portable edition:** A single executable keeps the database, the backups and the settings in a `data` folder beside it, so the whole agenda travels on a USB stick.

- 🔔 **A clearer update notice:** The floating notice previews the release notes, shows the installed and the available version, and keeps download and installation separate.

- 🐛 **Snooze that holds:** A typed snooze amount is clamped to one year, and a snooze until a past date is refused instead of bringing the reminder back on the next tick.

<details>
<summary><b>🇪🇸 Ver notas de la versión en Español</b></summary>

### 🚀 Novedades de esta versión

Habla seis idiomas, Quick Add y el instalador incluidos, y recibe al usuario con un asistente inicial y un consejo para anclar la app. Los tintes de acento y el tema claro reconstruido se suman a la edición portable, el aviso flotante de actualizaciones y la acción para dar una estrella en GitHub.

> **¿Nuevo en CyberGo?** Una agenda local y privada para tareas, eventos y avisos en Windows.

---

### ✨ Novedades destacadas

- 🌍 **Seis idiomas en todas partes:** La interfaz, el menú de la bandeja, los diálogos nativos, Quick Add y el instalador hablan inglés, español, alemán, francés e italiano, además de portugués (Brasil), desde un solo registro. El instalador ofrece un selector de idioma.

- 🧭 **Un primer inicio guiado:** Un asistente elige el idioma y el tema en el primer arranque, y un consejo animado explica cómo anclar la app a la barra de tareas. El consejo puede quedar oculto y su casilla empieza marcada.

- 🎨 **Colores medidos:** Tres tintes de acento cambian el color sin editar la paleta, y el tema claro se reconstruyó sobre una paleta cian cuyo contraste se midió en ambas direcciones. El icono se redibujó y la pantalla de bloqueo sigue el tema.

- 💼 **Edición portable:** Un solo ejecutable guarda la base de datos, las copias y los ajustes en una carpeta `data` junto a él, así que toda la agenda viaja en un USB.

- 🔔 **Un aviso de actualización más claro:** El aviso flotante muestra las notas de la versión, la versión instalada y la disponible, y separa la descarga de la instalación.

- 🐛 **Un snooze que se sostiene:** La cantidad escrita se limita a un año, y un aplazamiento a una fecha pasada se rechaza en vez de devolver el aviso en el siguiente ciclo.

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
