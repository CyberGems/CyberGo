import assert from 'node:assert/strict';
import test from 'node:test';
import { loginItemArgs, startsHidden } from './startup';

test('a launch from the login item starts hidden', () => {
  assert.equal(startsHidden(['C:\\CyberGo\\CyberGo.exe', '--hidden']), true);
});

test('a manual launch shows the window', () => {
  assert.equal(startsHidden(['C:\\CyberGo\\CyberGo.exe']), false);
  assert.equal(startsHidden([]), false);
});

test('the login item carries the hidden flag in both builds', () => {
  assert.deepEqual(loginItemArgs('C:\\project', true), ['--hidden']);
  assert.deepEqual(loginItemArgs('C:\\project', false), ['C:\\project', '--hidden']);
});
