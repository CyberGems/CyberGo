/**
 * Reads the release notes written by the suite's bilingual GitHub template.
 *
 * The template groups the English body at the top and the Spanish translation
 * inside a `<details><summary>Español</summary>` block. The update notice shows
 * the highlights for the language the app is in, and falls back to whichever
 * body is present, so a release that only carries English still previews.
 *
 * Keys end at the first instructions heading (`Before you install`,
 * `Antes de instalar`, downloads, checksums), because those lines are release
 * page chrome, not changelog text.
 */
export function releaseNotesPeek(body: string | undefined, language: 'en' | 'es'): string[] {
  if (!body) return [];
  const details = /<details\b[^>]*>\s*<summary\b[^>]*>(.*?)<\/summary>(.*?)<\/details>/gis;
  const blocks = Array.from(body.matchAll(details));
  const spanish = blocks.find((block) => /español|spanish/i.test(block[1]));
  const local = (language === 'es' && spanish ? spanish[2]?.trim() : body.replace(details, ''))
    .replace(/<!--.*?-->|<p\b[^>]*>.*?<\/p>|\x60{3}.*?\x60{3}/gis, '')
    .split(/^#{2,6}[^\S\r\n]+[^\r\n]*(?:Before you install|Antes de instalar|Downloads|Descargas|VirusTotal|Checksums)/im)[0];
  const paragraphs: string[] = [];
  const bullets: string[] = [];
  for (const line of local.split(/\r?\n/).map((value) => value.trim())) {
    if (!line || /^[#>|<]/.test(line) || /^-{3,}$|^\*Crafted with precision|^Full changelog:/i.test(line)) continue;
    const bullet = /^[-*+•]\s+/.test(line);
    const cleaned = line.replace(/^[-*+•]\s+/, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/^\p{Extended_Pictographic}[\ufe0f\s]*/u, '')
      .replace(/\*\*|__|\x60/g, '').trim();
    if (cleaned) (bullet ? bullets : paragraphs).push(cleaned);
  }
  return Array.from(new Set(bullets.length ? bullets : paragraphs)).slice(0, 4);
}
