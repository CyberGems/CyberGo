#!/usr/bin/env node
/**
 * Release asset guard: proves the published checksums match the deployed bytes.
 *
 * GitHub computes a SHA-256 digest for every uploaded asset and reports it
 * through the API. The release notes advertise the hashes from `SHA256SUMS.txt`,
 * so a mismatch between that file and the server-side digest means a download
 * would not match what the page promises. The workflow already writes the file,
 * but nothing read it back against the uploaded assets.
 *
 * Electron builds are not byte-reproducible, so comparing this against a local
 * build would fail for reasons that are not bugs. The server digest is the one
 * comparable source of truth: it is what a user actually downloads.
 *
 * It verifies:
 *  - the release has both the installer and the portable executable
 *  - `SHA256SUMS.txt` names exactly those two files, nothing else
 *  - each listed hash equals the digest GitHub reports for the uploaded asset
 *
 * Network access goes through `gh api` instead of a token, so the guard reuses
 * whatever authentication the maintainer already has.
 *
 * Usage:
 *   node scripts/check-release-assets.mjs v0.1.0-alpha.10
 *   node scripts/check-release-assets.mjs            (newest non-draft release)
 */

import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = 'CyberGems/CyberGo';

/** Parse a `sha256sum` file into a name -> hash map. */
export function parseChecksums(text) {
  const entries = new Map();
  const problems = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    // `sha256sum` writes "<hash>  <name>" (two spaces) or "<hash> *<name>" (binary).
    const match = line.match(/^([0-9a-fA-F]{64})\s+\*?(.+)$/);
    if (!match) {
      problems.push(`SHA256SUMS.txt: cannot read line "${line}"`);
      continue;
    }
    const hash = match[1].toLowerCase();
    const name = match[2].trim();
    if (entries.has(name)) {
      problems.push(`SHA256SUMS.txt: "${name}" is listed more than once`);
      continue;
    }
    entries.set(name, hash);
  }
  return { entries, problems };
}

/** Split a GitHub asset list into the expected pair and the checksum file. */
export function inspectAssets(assets) {
  const problems = [];
  const byName = new Map();
  for (const asset of assets ?? []) {
    if (!asset || typeof asset.name !== 'string') continue;
    byName.set(asset.name, asset);
  }

  const installer = [...byName.keys()].find((name) => /^CyberGo\.Setup\..+\.exe$/.test(name));
  const portable = [...byName.keys()].find((name) => /^CyberGo-Portable-.+\.exe$/.test(name));
  const checksums = byName.get('SHA256SUMS.txt');

  if (!installer) problems.push('the release has no CyberGo.Setup.<version>.exe asset');
  if (!portable) problems.push('the release has no CyberGo-Portable-<version>.exe asset');
  if (!checksums) problems.push('the release has no SHA256SUMS.txt asset');

  // A digest is reported as "sha256:<hex>". Without it there is nothing to compare.
  for (const name of [installer, portable]) {
    if (!name) continue;
    const digest = byName.get(name)?.digest;
    if (typeof digest !== 'string' || !/^sha256:[0-9a-f]{64}$/i.test(digest)) {
      problems.push(`${name}: GitHub reports no SHA-256 digest for the uploaded asset`);
    }
  }

  return { problems, installer, portable, checksums, byName };
}

/** Cross-check the checksum file against the server-side digests. */
export function compareChecksums({ entries, problems: parseProblems }, { installer, portable, byName }) {
  const problems = [...parseProblems];
  const expected = [installer, portable].filter(Boolean);
  const serverHash = (name) => byName.get(name).digest.slice('sha256:'.length).toLowerCase();

  for (const name of expected) {
    const listed = entries.get(name);
    if (!listed) {
      problems.push(`SHA256SUMS.txt does not list "${name}"`);
      continue;
    }
    const server = serverHash(name);
    if (listed !== server) {
      problems.push(
        `SHA256SUMS.txt lists ${listed} for "${name}" but the uploaded asset is ${server}`,
      );
    }
  }

  for (const name of entries.keys()) {
    if (!expected.includes(name)) {
      problems.push(`SHA256SUMS.txt lists "${name}", which is not an uploaded installer or portable build`);
    }
  }

  return problems;
}

function gh(args) {
  return execFileSync('gh', args, { encoding: 'utf8', windowsHide: true });
}

/**
 * Read the checksum file from the release itself. The asset API works for a
 * draft release too, which the public download URL does not, so the same guard
 * runs inside the workflow before the draft is published.
 */
function downloadChecksums(assetId) {
  return execFileSync(
    'gh',
    ['api', '-H', 'Accept: application/octet-stream', `repos/${REPO}/releases/assets/${assetId}`],
    { encoding: 'utf8', windowsHide: true },
  );
}

/**
 * Find a release by tag inside the release list. The list includes draft
 * releases for an authenticated maintainer, while the by-tag endpoint answers
 * 404 for a draft; the release workflow verifies its own draft before it is
 * published.
 */
export function findReleaseForTag(releases, tag) {
  return (releases ?? []).find((row) => row && row.tag_name === tag) ?? null;
}

/** Pick the newest published release from the release list. */
export function newestPublishedRelease(releases) {
  return (releases ?? []).find((row) => row && row.draft !== true && typeof row.tag_name === 'string') ?? null;
}

function fetchRelease(tag) {
  const raw = gh(['api', `repos/${REPO}/releases?per_page=100`, '--method', 'GET']);
  const releases = JSON.parse(raw);
  const release = tag ? findReleaseForTag(releases, tag) : newestPublishedRelease(releases);
  if (!release) {
    throw new Error(tag ? `no release found for tag ${tag}` : 'no published release found');
  }
  return release;
}

function main() {
  const release = fetchRelease(process.argv[2]);
  const tag = release.tag_name;
  const { problems: assetProblems, ...assets } = inspectAssets(release.assets);

  const checksumAsset = assets.byName.get('SHA256SUMS.txt');
  if (!checksumAsset) {
    for (const problem of assetProblems) console.error(`  - ${problem}`);
    console.error(`\nRelease ${tag}: cannot verify without SHA256SUMS.txt`);
    process.exitCode = 1;
    return;
  }

  // Read the file as published, not as built: that is what a downloader gets.
  const text = downloadChecksums(checksumAsset.id);
  const parsed = parseChecksums(text);
  const problems = [...assetProblems, ...compareChecksums(parsed, assets)];

  if (problems.length) {
    for (const problem of problems) console.error(`  - ${problem}`);
    console.error(`\nRelease ${tag}: ${problems.length} problem(s) found`);
    process.exitCode = 1;
    return;
  }

  for (const name of [assets.installer, assets.portable]) {
    console.log(`release:check ${tag}: ${name} ${parsed.entries.get(name)}`);
  }
  console.log(`release:check passed for ${tag} (installer, portable and SHA256SUMS.txt agree)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
