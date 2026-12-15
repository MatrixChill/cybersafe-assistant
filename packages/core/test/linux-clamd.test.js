import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { ClamdUnixClient } from '../dist/clamd-linux.js';
import { ClamavBridge, clamavSlotStats, coldClamavMemoryRefusal, probeDatabaseDir } from '../dist/clamav.js';
import { LOAD_PROOF_SUMMARY } from './fixtures/clamav-load-proof.js';

async function fixture(t, reply = 'stream: OK\0', delay = 0, version = '1.5.5') {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'cs-clamd-'));
  await fs.chmod(root, 0o700);
  const socketPath = path.join(root, 'clamd.sock');
  const file = path.join(root, 'benign.txt'); await fs.writeFile(file, 'benign data');
  const sockets = new Set();
  let bytes = Buffer.alloc(0);
  let dailyVersion = 1;
  const order = [];
  const server = net.createServer(socket => {
    sockets.add(socket); socket.on('close', () => sockets.delete(socket));
    let input = Buffer.alloc(0), command = false, payload = Buffer.alloc(0);
    socket.on('data', chunk => {
      input = Buffer.concat([input, chunk]);
      if (!command) { const n = input.indexOf(0); if (n < 0) return;
      if(input.subarray(0,n).toString()==='zVERSION'){socket.end(`ClamAV ${version}/${dailyVersion}/Test\0`);return;}
        assert.equal(input.subarray(0,n).toString(), 'zINSTREAM'); input = input.subarray(n+1); command = true; }
      while (input.length >= 4) {
        const size = input.readUInt32BE(); if (input.length < size+4) return;
        payload = Buffer.concat([payload, input.subarray(4,4+size)]);
        bytes = Buffer.concat([bytes, input.subarray(4,4+size)]); input = input.subarray(4+size);
        if (!size) { order.push(payload.toString()); setTimeout(() => socket.end(reply), delay); return; }
      }
    });
  });
  await new Promise(r => server.listen(socketPath,r)); await fs.chmod(socketPath,0o600);
  const client = new ClamdUnixClient(socketPath);
  t.after(async()=>{client.dispose(); for(const s of sockets)s.destroy(); await new Promise(r=>server.close(r)); await fs.rm(root,{recursive:true,force:true});});
  return { client, file, socketPath, root, order, bytes: () => bytes, setDailyVersion: value => { dailyVersion = value; } };
}
const linux = { skip: process.platform !== 'linux' };
test('a carga fria recusa pressão de memória mesmo quando o limite total é suficiente', linux, t => {
  const GiB = 1024 ** 3;
  t.mock.method(process, 'constrainedMemory', () => 2 * GiB);
  const available = t.mock.method(process, 'availableMemory', () => 0.75 * GiB);
  assert.match(coldClamavMemoryRefusal() ?? '', /[mM]emória/);
  available.mock.mockImplementation(() => 1.25 * GiB);
  assert.equal(coldClamavMemoryRefusal(), null);
});
test('a margem transitória durante a recarga não autoriza uma segunda base num cgroup de 1,5 GiB', linux, async t => {
  const GiB = 1024 ** 3;
  t.mock.method(process, 'constrainedMemory', () => 1.5 * GiB);
  t.mock.method(process, 'availableMemory', () => 1.1 * GiB);
  assert.equal(coldClamavMemoryRefusal(), null, 'o perfil sem daemon mantém a análise a pedido');

  const f = await fixture(t);
  const binary = path.join(f.root, 'clamscan');
  await fs.writeFile(binary, '#!/bin/sh\nprintf "ClamAV 1.5.5\\n"\n', { mode: 0o700 });
  const daily = path.join(f.root, 'daily.cvd');
  const temporary = path.join(f.root, 'daily-replacement');
  const now = Math.floor(Date.now() / 1000);
  const definition = `ClamAV-VDB:Test:1:10:90:hash:sig:builder:${now}`.padEnd(512);
  await fs.writeFile(daily, definition);
  const spawn = t.mock.fn(() => null);
  const clamav = new ClamavBridge({
    datadir: f.root, requireDailyMetadata: true, linuxDaemonSocket: f.socketPath,
    linuxDaemonDatabaseDir: f.root, probeTimeoutMs: 200, spawn,
  });
  t.after(() => clamav.dispose());
  t.mock.method(clamav, 'resolveBinaryPath', async () => ({ path: binary, recusados: [] }));
  assert.equal(await clamav.isAvailable(), true);

  f.setDailyVersion(null);
  await fs.writeFile(temporary, definition);
  await fs.rename(temporary, daily);
  await clamav.refreshDatabaseIfChanged();
  const pending = await clamav.scanFiles([f.file]);
  assert.equal(pending.files[0].verdict, 'error');
  assert.equal(clamav.health.reason, 'memory-budget');
  assert.equal(clamav.databaseStatus.loadedVersion, null);
  assert.equal(spawn.mock.callCount(), 0);

  f.setDailyVersion(1);
  await clamav.refreshDatabaseIfChanged();
  const recovered = await clamav.scanFiles([f.file]);
  assert.equal(recovered.timing?.backend, 'clamd');
  assert.equal(recovered.files[0].verdict, 'clean');
  assert.equal(clamav.health.status, 'active');
  assert.equal(spawn.mock.callCount(), 0);
});
test('o daemon com assinaturas atuais continua recusado se o binário está desatualizado', linux, async t => {
  const f = await fixture(t, 'stream: OK\0', 0, '1.5.4');
  assert.equal(await f.client.databaseVersion(), null);
});
test('Unix INSTREAM transmits exact bytes and requires explicit OK', linux, async t => {
  const f = await fixture(t); const result = await f.client.scan(f.file,{timeoutMs:1000});
  assert.equal(result.outcome.verdict,'clean'); assert.deepEqual(f.bytes(),await fs.readFile(f.file));
});
test('daemon signature is mapped to the requested file, not stream', linux, async t => {
  const f=await fixture(t,'stream: Eicar-Signature FOUND\0');const r=await f.client.scan(f.file,{timeoutMs:1000});
  assert.equal(r.outcome.file,f.file);assert.equal(r.outcome.verdict,'detected');assert.equal(r.outcome.signature,'Eicar-Signature');
});
for (const reply of ['stream: Heuristics.Limits.Exceeded.MaxFileSize FOUND\0','stream: error ERROR\0','nonsense\0']) {
  test(`daemon incomplete/limited result stays inconclusive: ${reply.slice(0,45)}`,linux,async t=>{
    const f=await fixture(t,reply);assert.equal((await f.client.scan(f.file,{timeoutMs:1000})).outcome.verdict,'error');
  });
}
test('daemon maps encrypted RAR coverage to an explicit incomplete result', linux, async t => {
  const f = await fixture(t, 'stream: Heuristics.Encrypted.RAR FOUND\0');
  const r = await f.client.scan(f.file, {timeoutMs:1000});
  assert.equal(r.outcome.verdict, 'error');
  assert.equal(r.outcome.reason, 'encrypted-content');
  assert.equal(r.uncertain, false);
});
test('timeout is not proof that the daemon stopped; late terminal response confirms completion',linux,async t=>{
  const f=await fixture(t,'stream: OK\0',80);const r=await f.client.scan(f.file,{timeoutMs:25});
  assert.equal(r.outcome.reason,'timeout');assert.equal(r.uncertain,true);assert.equal(await r.completion,true);
});
test('symlink input and world-writable daemon sockets are refused',linux,async t=>{
  const f=await fixture(t);const link=path.join(f.root,'link');await fs.symlink(f.file,link);
  assert.equal((await f.client.scan(link,{timeoutMs:1000})).outcome.verdict,'error');
  await fs.chmod(f.socketPath,0o666);
  assert.equal((await f.client.scan(f.file,{timeoutMs:1000})).outcome.verdict,'error');assert.equal(f.bytes().length,0);
});
test('cancelled before admission sends no bytes',linux,async t=>{
  const f=await fixture(t);const c=new AbortController();c.abort();
  const r=await f.client.scan(f.file,{timeoutMs:1000,signal:c.signal});assert.equal(r.outcome.reason,'aborted');assert.equal(f.bytes().length,0);
});

function bridge(t,f,timeout=1000) {
  const b=new ClamavBridge({linuxDaemonSocket:f.socketPath,linuxDaemonDatabaseDir:f.root,scanTimeoutMs:timeout});
  // Transport/scheduler contract test, not a DB load proof. Real bases are
  // exercised separately by the opt-in benchmark.
  b.isAvailable=async()=>{b.selectedDatabase ??= await probeDatabaseDir(f.root, 'explicit', true); return true;};
  b._hasSignatures=true;b._health={status:'active'};b._databaseHealth={status:'active'};b._dbDir=f.root;
  t.after(()=>b.dispose());return b;
}
test('persistent backend: realtime overtakes 30 admitted jobs; all background finishes',linux,async t=>{
  const f=await fixture(t,'stream: OK\0',15);const b=bridge(t,f);
  await fs.writeFile(path.join(f.root,'daily.cvd'),'ClamAV-VDB:Test:1:10:90:hash:sig:builder:1'.padEnd(512));
  const jobs=Array.from({length:30},()=>b.scanFiles([f.file],{priority:'background'}));
  while(clamavSlotStats().waitingBackground<29)await new Promise(r=>setTimeout(r,1));
  const urgent=path.join(f.root,'new-download');await fs.writeFile(urgent,'new-download');
  const result=await b.scanFiles([urgent],{priority:'realtime'});
  assert.equal(result.files[0].verdict,'clean');assert.ok(f.order.indexOf('new-download')<3);
  assert.ok((await Promise.all(jobs)).every(r=>r.errorCount===0));assert.equal(clamavSlotStats().active,0);
  assert.equal(result.timing.backend,'clamd');
});
test('persistent timeout poisons admission until a real late terminal response',linux,async t=>{
  const f=await fixture(t,'stream: OK\0',100);const b=bridge(t,f,30);
  await fs.writeFile(path.join(f.root,'daily.cvd'),'ClamAV-VDB:Test:1:10:90:hash:sig:builder:1'.padEnd(512));
  const r=await b.scanFiles([f.file]);assert.equal(r.files[0].reason,'timeout');assert.equal(clamavSlotStats().poisoned,1);
  assert.equal((await b.scanFiles([f.file])).errorCount,1);
  await new Promise(r=>setTimeout(r,130));assert.equal(clamavSlotStats().poisoned,0);assert.equal(clamavSlotStats().active,0);
});

test('daemon loaded daily version is observable for freshness gating',linux,async t=>{
 const f=await fixture(t);assert.equal(await f.client.databaseVersion(),1);
});

test('a prova de saúde usa o daemon com as assinaturas corretas sem duplicar a carga local', linux, async t => {
  const f = await fixture(t);
  const versionOnly = path.join(f.root, 'clamscan');
  await fs.writeFile(versionOnly, '#!/bin/sh\nprintf "ClamAV 1.5.5\\n"\n', { mode: 0o700 });
  const now = Math.floor(Date.now() / 1000);
  await fs.writeFile(path.join(f.root, 'daily.cvd'), `ClamAV-VDB:Test:1:10:90:hash:sig:builder:${now}`.padEnd(512));
  let coldStarts = 0;
  const b = new ClamavBridge({ datadir: f.root, requireDailyMetadata: true,
    linuxDaemonSocket: f.socketPath, linuxDaemonDatabaseDir: f.root,
    spawn: () => { coldStarts++; return null; } });
  t.after(() => b.dispose());
  t.mock.method(b, 'resolveBinaryPath', async () => ({ path: versionOnly, recusados: [] }));
  assert.equal(await b.isAvailable(), true);
  assert.equal(coldStarts, 0);
  assert.equal(b.databaseStatus.loadedVersion, '1');
  assert.equal(f.order.length, 1);
});

test('a base substituída aguarda nova prova antes de voltar a mostrar o ClamAV ativo', {...linux,timeout:5000}, async t => {
  const f = await fixture(t);
  const binary = path.join(f.root, 'clamscan');
  await fs.writeFile(binary, '#!/bin/sh\nprintf "ClamAV 1.5.5\\n"\n', {mode:0o700});
  const daily = path.join(f.root, 'daily.cvd');
  const now = Math.floor(Date.now() / 1000);
  const writeDaily = version => fs.writeFile(daily, `ClamAV-VDB:Test:${version}:10:90:hash:sig:builder:${now}`.padEnd(512));
  await writeDaily(1);
  const bridge = new ClamavBridge({datadir:f.root, requireDailyMetadata:true,
    linuxDaemonSocket:f.socketPath, linuxDaemonDatabaseDir:f.root, probeTimeoutMs:250});
  t.after(() => bridge.dispose());
  t.mock.method(bridge, 'resolveBinaryPath', async () => ({path:binary, recusados:[]}));
  assert.equal(await bridge.isAvailable(), true);
  assert.equal(bridge.databaseStatus.loadedVersion, '1');
  assert.equal(bridge.health.status, 'active');

  await writeDaily(2);
  let releaseProof;
  const proofStarted = new Promise(resolve => {
    t.mock.method(bridge, 'runLoadProof', async () => {
      const proof = new Promise(release => { releaseProof = release; });
      resolve();
      return proof;
    });
  });
  const probe = bridge.isAvailable(true);
  try {
    await proofStarted;
    assert.equal(bridge.databaseStatus.diskVersion, '2');
    assert.equal(bridge.databaseStatus.loadedVersion, null);
    assert.notEqual(bridge.health.status, 'active');
    assert.equal(bridge.health.busy, true);
  } finally {
    releaseProof({stdout:LOAD_PROOF_SUMMARY, stderr:'', exitCode:0});
    await probe;
  }
  assert.equal(bridge.health.status, 'active');
  assert.equal(bridge.databaseStatus.loadedVersion, '2');
});

test('stale daemon uses the explicit cold fallback, never reports it as persistent coverage',linux,async t=>{
 const f=await fixture(t);const b=bridge(t,f);let fallback=0;
 await fs.writeFile(path.join(f.root,'daily.cvd'),'ClamAV-VDB:Test:2:10:90:hash:sig:builder:1'.padEnd(512));
 b.options.spawn=()=>{fallback++;return {pid:undefined,killTree(){},outcome:Promise.resolve({code:0,stdout:`${f.file}: OK\n`,stderr:'',killed:false})};};
 const r=await b.scanFiles([f.file]);assert.equal(fallback,1);assert.equal(f.bytes().length,0);assert.equal(r.timing,undefined);
 assert.equal(b.databaseStatus.daemonVersion,'1');
 assert.equal(b.databaseStatus.reloadPending,true);
});

const inspectionCases = [
  [1, 20_750],
  [1_048_576, 20_750],
  [40_897_557, 50_000],
  [67_108_864, 68_000],
];

test('clamscan applies the inspection budget after a confirmed cold fallback', linux, async t => {
  const f = await fixture(t);
  const b = bridge(t, f);
  // The fake daemon has daily version 1. Version 2 forces the normal fallback.
  await fs.writeFile(path.join(f.root, 'daily.cvd'), 'ClamAV-VDB:Test:2:10:90:hash:sig:builder:1'.padEnd(512));
  const deadlines = [];
  b.options.spawn = (_command, _args, { timeoutMs }) => {
    deadlines.push(timeoutMs);
    return { pid: undefined, killTree() {}, outcome: Promise.resolve({
      code: 0, stdout: `${f.file}: OK\n`, stderr: '', killed: false,
    }) };
  };
  delete b.options.scanTimeoutMs;
  for (const [inspectionBytes] of inspectionCases) {
    assert.equal((await b.scanFile(f.file, { inspectionBytes })).verdict, 'clean');
  }
  for (const inspectionBytes of [undefined, 0, 1.5, 67_108_865]) {
    assert.equal((await b.scanFile(f.file, { inspectionBytes })).verdict, 'clean');
  }
  b.options.scanTimeoutMs = 7_000;
  await b.scanFile(f.file, { inspectionBytes: 67_108_864 });
  b.options.scanTimeoutMs = 2_000_000;
  await b.scanFile(f.file, { inspectionBytes: 67_108_864 });
  assert.deepEqual(deadlines, [...inspectionCases.map(([, ms]) => ms), 20_000, 20_000, 20_000, 20_000, 7_000, 1_800_000]);
  assert.equal(f.bytes().length, 0);
});

test('clamd takes the greater of the configured and inspected deadlines', linux, async t => {
  const f = await fixture(t);
  const b = bridge(t, f);
  await fs.writeFile(path.join(f.root, 'daily.cvd'), 'ClamAV-VDB:Test:1:10:90:hash:sig:builder:1'.padEnd(512));
  const deadlines = [];
  const scan = b.daemon.scan.bind(b.daemon);
  t.mock.method(b.daemon, 'scan', (file, options) => {
    deadlines.push(options.timeoutMs);
    return scan(file, options);
  });
  delete b.options.scanTimeoutMs;
  for (const [inspectionBytes] of inspectionCases) {
    assert.equal((await b.scanFile(f.file, { inspectionBytes })).verdict, 'clean');
  }
  b.options.scanTimeoutMs = 5_000;
  await b.scanFile(f.file, { inspectionBytes: 1 });
  b.options.scanTimeoutMs = 75_000;
  await b.scanFile(f.file, { inspectionBytes: 67_108_864 });
  assert.deepEqual(deadlines, [30_000, 30_000, 50_000, 68_000, 20_750, 75_000]);
  assert.equal(f.order.length, deadlines.length);
});

test('a recarga confirmada reutiliza o daemon sem arrancar um clamscan frio', {...linux, timeout:5000}, async t => {
  const f = await fixture(t);
  const binary = path.join(f.root, 'clamscan');
  await fs.writeFile(binary, '#!/bin/sh\nprintf "ClamAV 1.5.5\\n"\n', {mode:0o700});
  const daily = path.join(f.root, 'daily.cvd');
  const now = Math.floor(Date.now() / 1000);
  const writeDaily = version => fs.writeFile(daily, `ClamAV-VDB:Test:${version}:10:90:hash:sig:builder:${now}`.padEnd(512));
  await writeDaily(1);
  const coldStarts = [];
  const bridge = new ClamavBridge({datadir:f.root, requireDailyMetadata:true,
    linuxDaemonSocket:f.socketPath, linuxDaemonDatabaseDir:f.root, probeTimeoutMs:1000,
    spawn: () => { coldStarts.push('scan'); return null; }});
  t.after(() => bridge.dispose());
  t.mock.method(bridge, 'resolveBinaryPath', async () => ({path:binary, recusados:[]}));
  t.mock.method(bridge, 'runLoadProof', async () => {
    coldStarts.push('probe');
    return {stdout:LOAD_PROOF_SUMMARY, stderr:'', exitCode:0};
  });
  assert.equal(await bridge.isAvailable(), true);
  assert.deepEqual(coldStarts, []);
  await writeDaily(2);
  const reload = setTimeout(() => f.setDailyVersion(2), 50);
  t.after(() => clearTimeout(reload));
  const result = await bridge.scanFiles([f.file]);
  assert.deepEqual(coldStarts, []);
  assert.equal(result.timing?.backend, 'clamd');
  assert.equal(result.files[0].verdict, 'clean');
  assert.equal(bridge.databaseStatus.loadedVersion, '2');
});

test('a base confirmada pelo daemon recuperado não fica presa ao resultado de memória anterior', {...linux, timeout:5000}, async t => {
  const f = await fixture(t);
  const binary = path.join(f.root, 'clamscan');
  await fs.writeFile(binary, '#!/bin/sh\nprintf "ClamAV 1.5.5\\n"\n', {mode:0o700});
  const now = Math.floor(Date.now() / 1000);
  await fs.writeFile(path.join(f.root, 'daily.cvd'), `ClamAV-VDB:Test:1:10:90:hash:sig:builder:${now}`.padEnd(512));
  const bridge = new ClamavBridge({datadir:f.root, requireDailyMetadata:true,
    linuxDaemonSocket:f.socketPath, linuxDaemonDatabaseDir:f.root, probeTimeoutMs:1000});
  t.after(() => bridge.dispose());
  t.mock.method(bridge, 'resolveBinaryPath', async () => ({path:binary, recusados:[]}));
  t.mock.method(process, 'availableMemory', () => 512 * 1024 ** 2);
  f.setDailyVersion(null);
  await bridge.isAvailable();
  assert.equal(bridge.health.reason, 'memory-budget');
  assert.equal(bridge.databaseStatus.loadedVersion, null);

  f.setDailyVersion(1);
  await bridge.refreshDatabaseIfChanged();
  assert.equal(bridge.health.status, 'active');
  assert.equal(bridge.databaseStatus.loadedVersion, '1');
});

test('a primeira prova aguarda o daemon configurado antes de duplicar a carga de memória', {...linux, timeout:5000}, async t => {
  const f = await fixture(t);
  const binary = path.join(f.root, 'clamscan');
  await fs.writeFile(binary, '#!/bin/sh\nprintf "ClamAV 1.5.5\\n"\n', {mode:0o700});
  const now = Math.floor(Date.now() / 1000);
  await fs.writeFile(path.join(f.root,'daily.cvd'), `ClamAV-VDB:Test:1:10:90:hash:sig:builder:${now}`.padEnd(512));
  const bridge = new ClamavBridge({datadir:f.root, requireDailyMetadata:true,
    linuxDaemonSocket:f.socketPath, linuxDaemonDatabaseDir:f.root, probeTimeoutMs:1000});
  t.after(() => bridge.dispose());
  t.mock.method(bridge, 'resolveBinaryPath', async () => ({path:binary, recusados:[]}));
  const cold = t.mock.method(bridge, 'runLoadProof', async () => ({stdout:LOAD_PROOF_SUMMARY, stderr:'', exitCode:0}));
  f.setDailyVersion(null);
  const ready = setTimeout(() => f.setDailyVersion(1), 50);
  t.after(() => clearTimeout(ready));
  assert.equal(await bridge.isAvailable(), true);
  assert.equal(cold.mock.callCount(), 0);
  assert.equal(bridge.databaseStatus.loadedVersion, '1');
});
