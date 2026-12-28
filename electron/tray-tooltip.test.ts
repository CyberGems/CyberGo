import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TRAY_TOOLTIP_MAX_LENGTH, formatTrayTooltip } from './tray-tooltip';

test('the tray tooltip uses the suite format with a single shortcut segment', () => {
  assert.equal(formatTrayTooltip('Alt+G'), 'CyberGo · Alt+G');
});

test('the tray tooltip falls back to the bare app name without a shortcut', () => {
  assert.equal(formatTrayTooltip(undefined), 'CyberGo');
  assert.equal(formatTrayTooltip(''), 'CyberGo');
  assert.equal(formatTrayTooltip('   '), 'CyberGo');
  assert.equal(formatTrayTooltip(null), 'CyberGo');
});

test('the tray tooltip trims the segment before formatting', () => {
  assert.equal(formatTrayTooltip('  Alt+G  '), 'CyberGo · Alt+G');
});

test('the tray tooltip is capped at 63 characters with an ellipsis', () => {
  const tooltip = formatTrayTooltip('X'.repeat(80));
  assert.equal(tooltip.length, TRAY_TOOLTIP_MAX_LENGTH);
  assert.ok(tooltip.endsWith('…'));
  assert.ok(tooltip.startsWith('CyberGo · '));
});

test('the attention line takes the segment while something is waiting', () => {
  assert.equal(formatTrayTooltip('Alt+G', 'Pending events or tasks'), 'CyberGo · Pending events or tasks');
});

test('the attention line falls back to the shortcut when it is blank', () => {
  assert.equal(formatTrayTooltip('Alt+G', ''), 'CyberGo · Alt+G');
  assert.equal(formatTrayTooltip('Alt+G', '   '), 'CyberGo · Alt+G');
  assert.equal(formatTrayTooltip('Alt+G', null), 'CyberGo · Alt+G');
  assert.equal(formatTrayTooltip('Alt+G', undefined), 'CyberGo · Alt+G');
});

test('the attention line alone still carries the app name', () => {
  assert.equal(formatTrayTooltip(null, 'Pending events or tasks'), 'CyberGo · Pending events or tasks');
});

test('a long attention line is capped like every other segment', () => {
  const tooltip = formatTrayTooltip('Alt+G', 'X'.repeat(80));
  assert.equal(tooltip.length, TRAY_TOOLTIP_MAX_LENGTH);
  assert.ok(tooltip.endsWith('…'));
});
