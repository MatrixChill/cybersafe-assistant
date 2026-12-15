import assert from 'node:assert/strict';
import test from 'node:test';
import { readGameMode, waitForGameMode } from '../linux-lite/arch/game-mode.mjs';

test('reads the session GameMode client count without starting a service', async () => {
  const command = async (binary, args, options) => {
    assert.equal(binary, '/usr/bin/busctl');
    assert.ok(args.includes('--user'));
    assert.ok(args.includes('--auto-start=no'));
    assert.deepEqual(args.slice(-7), [
      'com.feralinteractive.GameMode', '/com/feralinteractive/GameMode',
      'org.freedesktop.DBus.Properties', 'Get', 'ss',
      'com.feralinteractive.GameMode', 'ClientCount',
    ]);
    assert.ok(options.timeout <= 3000);
    return { stdout: 'v i 2\n' };
  };
  assert.equal(await readGameMode(command), true);
  assert.equal(await readGameMode(async () => ({ stdout: 'v i 0\n' })), false);
  assert.equal(await readGameMode(async () => ({ stdout: 'v s "2"\n' })), false);
  assert.equal(await readGameMode(async () => { throw new Error('D-Bus name has no owner'); }), false);
});

test('a scheduled request resumes on exit from GameMode', async () => {
  let now = 0;
  const delays = [];
  const permitted = await waitForGameMode({
    read: async () => now < 60_000,
    now: () => now,
    sleep: async ms => { delays.push(ms); now += ms; },
  });
  assert.equal(permitted, true);
  assert.deepEqual(delays, [30_000, 30_000]);
});

test('a long gaming session expires the scheduled request without submitting it', async () => {
  let now = 0;
  const permitted = await waitForGameMode({
    read: async () => true,
    now: () => now,
    sleep: async ms => { now += ms; },
    waitMs: 65_000,
  });
  assert.equal(permitted, false);
  assert.equal(now, 65_000);
});

test('a session ending at the deadline does not start the expired scan', async () => {
  let now = 0;
  const permitted = await waitForGameMode({
    read: async () => now < 65_000,
    now: () => now,
    sleep: async ms => { now += ms; },
    waitMs: 65_000,
  });
  assert.equal(permitted, false);
  assert.equal(now, 65_000);
});

test('a GameMode reading that arrives after the deadline cannot permit a scan', async () => {
  let now = 0;
  const permitted = await waitForGameMode({
    read: async () => { now = 65_200; return false; },
    now: () => now,
    sleep: async () => { assert.fail('an expired request must never sleep'); },
    waitMs: 65_000,
  });
  assert.equal(permitted, false);
});
