import test from 'node:test';
import assert from 'node:assert/strict';
import { startNigorScan, startNigorScheduledScan } from '../dist/nigor-client.js';

test('Nigor scan rejects missing consent or relative paths before connecting', async () => {
  for (const [path, consent] of [['/tmp/fixture', false], ['relative', true], ['/tmp/fixture', 'true']]) {
    await assert.rejects(startNigorScan(undefined, 'a'.repeat(64), path, consent));
  }
});

test('scheduled scans accept only configured quick and full plans', async () => {
  for (const [type, consent] of [['quick', false], ['custom', true], ['full', 'true']]) {
    await assert.rejects(startNigorScheduledScan(undefined, 'a'.repeat(64), type, consent));
  }
});
