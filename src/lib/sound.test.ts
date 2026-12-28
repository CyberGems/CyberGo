import assert from 'node:assert/strict';
import test from 'node:test';
import { fileUrl } from './sound';

test('a local path becomes an encoded file URL', () => {
  assert.equal(fileUrl('C:\\Users\\Ana\\My Music\\chime.wav'), 'file:///C:/Users/Ana/My%20Music/chime.wav');
  assert.equal(fileUrl('/tmp/chime.wav'), 'file:///tmp/chime.wav');
});

test('an existing file or http URL passes through untouched', () => {
  assert.equal(fileUrl('file:///tmp/chime.wav'), 'file:///tmp/chime.wav');
  assert.equal(fileUrl('https://example.com/chime.wav'), 'https://example.com/chime.wav');
  assert.equal(fileUrl('http://example.com/chime.wav'), 'http://example.com/chime.wav');
});

test('a string that only starts like a URL is still treated as a path', () => {
  assert.equal(fileUrl('httpx://example.com/chime.wav'), 'file:///httpx://example.com/chime.wav');
});
