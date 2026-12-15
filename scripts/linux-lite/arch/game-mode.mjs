import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';

const execute = promisify(execFile);
const busName = 'com.feralinteractive.GameMode';
const intervalMs = 30_000;

/** Observe existing sessions. Never activate GameMode or identify games by name. */
export async function readGameMode(run = execute) {
  try {
    const { stdout } = await run('/usr/bin/busctl', [
      '--user', '--auto-start=no', '--allow-interactive-authorization=no',
      'call', busName, '/com/feralinteractive/GameMode',
      'org.freedesktop.DBus.Properties', 'Get', 'ss', busName, 'ClientCount',
    ], { timeout: 2000, maxBuffer: 1024 });
    const count = /^v i (\d{1,10})$/.exec(stdout.trim());
    return count !== null && Number(count[1]) > 0 && Number(count[1]) <= 2147483647;
  } catch {
    return false;
  }
}

export async function waitForGameMode({
  read = readGameMode, now = () => performance.now(), sleep = delay,
  waitMs = 2 * 60 * 60 * 1000,
} = {}) {
  const deadline = now() + waitMs;
  while (now() < deadline) {
    const active = await read();
    const remaining = deadline - now();
    if (remaining <= 0) return false;
    if (!active) return true;
    await sleep(Math.min(intervalMs, remaining));
  }
  return false;
}
