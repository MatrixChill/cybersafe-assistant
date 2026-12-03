import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ProtectionEngineService } from '../../service/dist/engine.js';


test('Nigor v1 reads the real service over authenticated Unix IPC', { skip: process.platform !== 'linux' }, async () => {
  const { readNigorStatus, readNigorProcesses, startNigorScan, startNigorScheduledScan, cancelNigorScan, inspectNigorExecutable } = await import("../dist/nigor-client.js");
  const dir = await mkdtemp(join(tmpdir(), 'cs-nigor-'));
  const token = randomBytes(32).toString('hex');
  const previous = process.env.CYBERSAFE_PIPE_TOKEN;
  let engine;
  try {
    process.env.CYBERSAFE_PIPE_TOKEN = token;
    engine = new ProtectionEngineService(dir);
  } finally {
    if (previous === undefined) delete process.env.CYBERSAFE_PIPE_TOKEN;
    else process.env.CYBERSAFE_PIPE_TOKEN = previous;
  }
  try {
    const socket = join(dir, 'engine.sock');
    await engine.startPipeServer(socket);
    await assert.rejects(readNigorStatus(socket, randomBytes(32).toString('hex')));
    const snapshot = await readNigorStatus(socket, token);
    assert.equal(snapshot.version, 1);
    assert.equal(typeof snapshot.serviceRunning, 'boolean');
    assert.equal(snapshot.protection.enabled, false);
    assert.ok(Array.isArray(snapshot.history));
    assert.doesNotMatch(JSON.stringify(snapshot), /engine.sock/);
    await assert.rejects(readNigorProcesses(socket, randomBytes(32).toString('hex')));
    const processes = await readNigorProcesses(socket, token);
    assert.equal(processes.version, 1);
    assert.equal(processes.state, 'ok');
    assert.ok(processes.total > 0);
    assert.ok(processes.processes.length > 0);
    await stat('/proc/' + processes.processes[0].pid);
    assert.ok(processes.processes.length <= 50);
    assert.doesNotMatch(JSON.stringify(processes), /commandLine|\/home\/|--token/);
    const file = join(dir, "benign.txt");
    await writeFile(file, "CyberSafe consented Nigor scan fixture");
    await assert.rejects(startNigorScan(socket, token, file, false));
    await assert.rejects(startNigorScan(socket, randomBytes(32).toString("hex"), file, true));
    const start = await startNigorScan(socket, token, file, true);
    assert.equal(start.accepted, true);
    assert.equal(start.version, 1);
    assert.doesNotMatch(JSON.stringify(start), /benign|engine.sock/);
    const cancelled = await cancelNigorScan(socket, token, start.scanId, true);
    assert.equal(cancelled.version, 1);
    for (let i = 0; i < 120; i++) {
      const history = await engine.dispatch("scan.history", { limit: 5 });
      if (history.entries.some(entry => entry.id === start.scanId)) break;
      if (i === 119) assert.fail("No terminal scan history after consented scan/cancel");
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    await engine.scanManager.currentScanPromise;
    await assert.rejects(startNigorScheduledScan(socket, randomBytes(32).toString('hex'), 'quick', true));
    const fixtures = [file, ...Array.from({ length: 64 }, (_, i) => join(dir, `scheduled-${i}.txt`))];
    await Promise.all(fixtures.slice(1).map(target => writeFile(target, 'benign scheduled scan fixture')));
    const activeProbe = join(dir, 'active-clamav-health-probe.txt');
    await writeFile(activeProbe, 'benign internal health probe fixture');
    engine.clamav.activeProbePaths.add(activeProbe);
    engine.scanManager.resolvePathsForScan = async () => [...fixtures, activeProbe];
    const batches = [];
    engine.clamav.scanFiles = async (files, options) => {
      batches.push({ size: files.length, priority: options.priority });
      return { files: files.map(file => ({ file, verdict: 'clean' })), status: { status: 'active' } };
    };
    const scheduledCalls = [];
    engine.scanArtifact = async (target, _source, options) => {
      scheduledCalls.push({ target, readOnly: options.readOnly, scheduled: engine.scanManager.isScheduledScan(options.scanId) });
      return { results: [{ verdict: 'safe', analysisState: 'completed' }], highRiskCount: 0, overallSeverity: 'low' };
    };
    engine.beginProgressiveStart();
    const request = { type: 'quick', scheduled: true };
    const serviceStarting = await engine.dispatch('scan.start', request);
    assert.equal(serviceStarting.deferred, 'service-starting');
    engine.settleStartup('ready');
    engine.clamav._health = { status: 'unavailable', reason: 'starting' };
    const clamavStarting = await engine.dispatch('scan.start', request);
    assert.equal(clamavStarting.deferred, 'clamav-starting');
    assert.equal(scheduledCalls.length, 0);
    engine.clamav._health = { status: 'active' };
    engine.updater.activeOperations = 1;
    assert.equal((await engine.dispatch('scan.start', request)).deferred, 'definitions-updating');
    const ready = setTimeout(() => { engine.updater.activeOperations = 0; }, 250);
    const scheduled = await startNigorScheduledScan(socket, token, 'quick', true);
    clearTimeout(ready);
    assert.equal(scheduled.accepted, true);
    await engine.scanManager.currentScanPromise;
    assert.deepEqual(scheduledCalls.map(call => call.target).sort(), fixtures.sort());
    assert.ok(scheduledCalls.every(call => call.readOnly && call.scheduled));
    assert.deepEqual(batches, [32, 32, 1].map(size => ({ size, priority: 'background' })));
    assert.equal(engine.scanManager.isScheduledScan(scheduled.scanId), false);
    const scheduledHistory = await engine.dispatch('scan.history', { limit: 5 });
    const entry = scheduledHistory.entries.find(({ id }) => id === scheduled.scanId);
    assert.equal(entry?.status, 'completed');
    assert.equal(entry?.filesAnalyzed, 65);
    assert.equal(entry?.filesExcluded, 1);
    const executable = join(dir, 'benign executable fixture.exe');
    await writeFile(executable, 'Text fixture; never executed');
    await assert.rejects(inspectNigorExecutable(socket, token, executable, false));
    await assert.rejects(inspectNigorExecutable(socket, randomBytes(32).toString('hex'), executable, true));
    const processed = await inspectNigorExecutable(socket, token, executable, true);
    assert.deepEqual(processed, { version: 1, verdict: 'inconclusive', launchAuthorised: false, reason: 'coverage-incomplete' });
  } finally {
    await engine.dispose();
    await rm(dir, { recursive: true, force: true });
  }
});
