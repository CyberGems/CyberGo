import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { compareChecksums, findReleaseForTag, inspectAssets, newestPublishedRelease, parseChecksums } from './check-release-assets.mjs';

const INSTALLER = 'CyberGo.Setup.0.1.0-alpha.10.exe';
const PORTABLE = 'CyberGo-Portable-0.1.0-alpha.10.exe';
const hash = (letter) => letter.repeat(64);

function publishedAssets(installerHash, portableHash) {
  return [
    { name: INSTALLER, digest: `sha256:${installerHash}` },
    { name: PORTABLE, digest: `sha256:${portableHash}` },
    { name: 'SHA256SUMS.txt', digest: `sha256:${hash('c')}` },
  ];
}

describe('release asset guard', () => {
  it('accepts a checksum file that matches the uploaded digests', () => {
    const parsed = parseChecksums(`${hash('a')}  ${INSTALLER}\n${hash('b')}  ${PORTABLE}\n`);
    const assets = inspectAssets(publishedAssets(hash('a'), hash('b')));
    assert.equal(assets.problems.length, 0);
    assert.deepEqual(compareChecksums(parsed, assets), []);
  });

  it('reads both sha256sum separators, text and binary', () => {
    const parsed = parseChecksums(`${hash('a')}  ${INSTALLER}\n${hash('b')} *${PORTABLE}\n`);
    assert.equal(parsed.problems.length, 0);
    assert.equal(parsed.entries.get(INSTALLER), hash('a'));
    assert.equal(parsed.entries.get(PORTABLE), hash('b'));
  });

  it('normalizes an uppercase digest', () => {
    const parsed = parseChecksums(`${hash('A')}  ${INSTALLER}\n${hash('B')}  ${PORTABLE}\n`);
    assert.equal(parsed.entries.get(INSTALLER), hash('a'));
  });

  it('reports a line it cannot read', () => {
    const parsed = parseChecksums('not a checksum line\n');
    assert.equal(parsed.entries.size, 0);
    assert.match(parsed.problems[0], /cannot read line/);
  });

  it('reports a file listed twice', () => {
    const parsed = parseChecksums(`${hash('a')}  ${INSTALLER}\n${hash('b')}  ${INSTALLER}\n`);
    assert.match(parsed.problems[0], /listed more than once/);
    assert.equal(parsed.entries.get(INSTALLER), hash('a'));
  });

  it('catches a hash that drifted from the uploaded asset', () => {
    const parsed = parseChecksums(`${hash('a')}  ${INSTALLER}\n${hash('f')}  ${PORTABLE}\n`);
    const assets = inspectAssets(publishedAssets(hash('a'), hash('b')));
    const problems = compareChecksums(parsed, assets);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /uploaded asset is/);
  });

  it('catches a missing installer, portable or checksum asset', () => {
    const noPortable = inspectAssets([{ name: INSTALLER, digest: `sha256:${hash('a')}` }, { name: 'SHA256SUMS.txt' }]);
    assert.ok(noPortable.problems.some((problem) => /no CyberGo-Portable/.test(problem)));

    const nothing = inspectAssets([]);
    assert.ok(nothing.problems.some((problem) => /no CyberGo\.Setup/.test(problem)));
    assert.ok(nothing.problems.some((problem) => /no SHA256SUMS/.test(problem)));
  });

  it('catches an uploaded asset GitHub reports without a digest', () => {
    const assets = inspectAssets([{ name: INSTALLER }, { name: PORTABLE, digest: `sha256:${hash('b')}` }, { name: 'SHA256SUMS.txt' }]);
    assert.ok(assets.problems.some((problem) => /no SHA-256 digest/.test(problem)));
  });

  it('catches a checksum entry for a file that is not an uploaded build', () => {
    const parsed = parseChecksums(
      `${hash('a')}  ${INSTALLER}\n${hash('b')}  ${PORTABLE}\n${hash('c')}  something-else.exe\n`,
    );
    const assets = inspectAssets(publishedAssets(hash('a'), hash('b')));
    const problems = compareChecksums(parsed, assets);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /not an uploaded installer or portable build/);
  });

  it('requires both builds in the checksum file', () => {
    const parsed = parseChecksums(`${hash('a')}  ${INSTALLER}\n`);
    const assets = inspectAssets(publishedAssets(hash('a'), hash('b')));
    const problems = compareChecksums(parsed, assets);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /does not list/);
  });

  it('finds a draft release by tag in the release list', () => {
    const releases = [
      { tag_name: 'v0.1.0-alpha.11', draft: true },
      { tag_name: 'v0.1.0-alpha.10', draft: false },
    ];
    assert.equal(findReleaseForTag(releases, 'v0.1.0-alpha.11')?.draft, true);
    assert.equal(findReleaseForTag(releases, 'v0.1.0-alpha.99'), null);
  });

  it('picks the newest published release and skips drafts', () => {
    const releases = [
      { tag_name: 'v0.1.0-alpha.11', draft: true },
      { tag_name: 'v0.1.0-alpha.10', draft: false },
      { tag_name: 'v0.1.0-alpha.9', draft: false },
    ];
    assert.equal(newestPublishedRelease(releases)?.tag_name, 'v0.1.0-alpha.10');
    assert.equal(newestPublishedRelease([releases[0]]), null);
  });
});
