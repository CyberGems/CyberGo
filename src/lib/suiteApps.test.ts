import assert from 'node:assert/strict';
import test from 'node:test';
import { pickSuiteApps, suiteApps } from './suiteApps';

test('the suite list has unique slugs and https sites', () => {
  const slugs = suiteApps.map((app) => app.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  for (const app of suiteApps) {
    assert.match(app.site, /^https:\/\/cybergems\.org\/apps\/[a-z]+\/$/);
  }
});

test('picking apps returns the requested amount without repeats', () => {
  const picked = pickSuiteApps(5);
  assert.equal(picked.length, 5);
  assert.equal(new Set(picked.map((app) => app.slug)).size, 5);
  for (const app of picked) assert.ok(suiteApps.includes(app));
});

test('asking for more apps than exist returns the whole list', () => {
  assert.equal(pickSuiteApps(suiteApps.length + 10).length, suiteApps.length);
});
