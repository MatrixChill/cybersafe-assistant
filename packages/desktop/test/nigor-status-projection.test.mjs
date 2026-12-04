import test from 'node:test';
import assert from 'node:assert/strict';
import { projectNigorStatus } from '../src/nigor-status.ts';

const base = (events, engine = {}) => ({
  protection: {
    status: 'degraded', protectionEnabled: true,
    engine: { serviceRunning: true, clamav: { status: 'unavailable', reason: 'not-installed', detail: 'spawn clamscan ENOENT' },
      yara: { status: 'active' }, hashDb: { status: 'active' }, nativeEngine: { status: 'active' }, ...engine },
  },
  scans: { entries: [{ status: 'completed', endedAt: '2026-11-14T10:00:00Z', filesAnalyzed: 3, filesFailed: 0, filesInconclusive: 1, threatsFound: 1 }] },
  events,
  hardware: { cpu: { usage: 12, usageStatus: 'available' }, ram: { usagePercent: 40, usageStatus: 'available' } },
});

const ev = (n, type = 'threat.detected') => ({ type, severity: 'high', timestamp: new Date(Date.UTC(2026, 10, 14, 0, n)).toISOString() });

test('alertas: os cinco MAIS RECENTES do replay (que chega do mais antigo ao mais recente)', () => {
  const events = [...Array(8)].map((_, i) => ev(i));
  const s = projectNigorStatus(base(events));
  assert.equal(s.alerts.length, 5);
  assert.equal(s.alerts[0].timestamp, ev(7).timestamp);
  assert.equal(s.alerts[4].timestamp, ev(3).timestamp);
});

test('mantém o identificador do evento real e não aceita dados privados no seu lugar', () => {
  const alert = { ...ev(1), id: 'evt-1796399670139-7', scanId: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa' };
  const invalid = { ...ev(2), id: 'evt-1796399670139-/home/private', scanId: alert.id };
  const snapshot = projectNigorStatus(base([alert, invalid]));
  assert.equal(snapshot.alerts[0].id, null);
  assert.equal(snapshot.alerts[0].scanId, null);
  assert.equal(snapshot.alerts[1].id, alert.id);
  assert.equal(snapshot.alerts[1].scanId, alert.scanId);
  assert.doesNotMatch(JSON.stringify(snapshot), /home\/private/);
});

test('motivo do motor é exposto sem o detalhe técnico; desconhecido fica null', () => {
  const s = projectNigorStatus(base([], { yara: { status: 'unavailable', reason: 'invented' } }));
  assert.equal(s.engines.clamav, 'unavailable');
  assert.equal(s.engineReasons.clamav, 'not-installed');
  assert.equal(s.engineReasons.yara, null);
  assert.equal(s.engineReasons.hashDb, null);
  assert.doesNotMatch(JSON.stringify(s), /ENOENT|clamscan/);
});

test('Nigor transmite causas conhecidas de degradação ClamAV sem caminhos nem mensagens do processo', () => {
  for (const reason of ['definitions-stale', 'definitions-unreadable', 'definitions-age-unknown', 'definitions-incomplete', 'load-failed', 'timeout', 'termination-unconfirmed', 'memory-budget', 'unsupported-version']) {
    const snapshot = projectNigorStatus(base([], {
      clamav: { status: 'degraded', reason, detail: '/private/signatures/daily.cvd' },
    }));
    assert.equal(snapshot.engineReasons.clamav, reason);
    assert.doesNotMatch(JSON.stringify(snapshot), /private|daily\.cvd/);
  }
});

test('ameaça no histórico sem alertas é explicada pelo âmbito dos alertas', () => {
  const s = projectNigorStatus(base([ev(1, 'scan.completed')]));
  assert.equal(s.latestScan.threatsFound, 1);
  assert.equal(s.latestScan.filesInconclusive, 1);
  assert.deepEqual(s.alerts, []);
  assert.equal(s.alertsScope, 'service-session');
});

test('diagnóstico Nigor mantém as definições e o histórico úteis sem publicar detalhes privados', () => {
  const source = base([], { monitoredPaths: ['/private/root'] });
  source.protection.protectionEnabled = false;
  source.protection.stats = { quarantinedCount: 2 };
  source.scans.entries[0].type = 'quick';
  source.definitions = { fontes: [{
    fonte: 'clamav', estado: 'desactualizado', gestao: { state: 'managed', unit: '/private/unit' },
    identificadorBase: '28185', ultimaBemSucedidaAtMs: 2000, ultimaTentativaAtMs: 3000,
    proximaVerificacaoAtMs: 4000, basePublicadaAtMs: 1000, ultimoErro: '/private/binary',
  }] };
  const s = projectNigorStatus(source);
  assert.equal(s.monitoring.mode, 'disabled');
  assert.equal(s.monitoring.preventionConfirmed, false);
  assert.equal(s.definitions.clamav.databaseVersion, '28185');
  assert.equal(s.definitions.clamav.publishedAt, new Date(1000).toISOString());
  assert.equal(s.definitions.clamav.management, 'managed');
  assert.equal(s.definitions.clamav.lastSuccessAt, new Date(2000).toISOString());
  assert.equal(s.definitions.clamav.lastAttemptAt, new Date(3000).toISOString());
  assert.equal(s.definitions.clamav.nextCheckAt, new Date(4000).toISOString());
  assert.equal(s.recentScans.quick, s.latestScan);
  assert.equal(s.recentScans.full, null);
  assert.equal(s.quarantine.count, 2);
  assert.doesNotMatch(JSON.stringify(s), /private/);
});

test('Nigor distinguishes quarantine outcomes and reports post-write coverage without paths',()=>{
 const source=base([ev(1,'quarantine.added'),ev(2,'quarantine.failed')],{realtimeQueueDepth:3,monitoredPaths:['/private/user/Downloads']});
 source.scans.entries[0].id='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
 const s=projectNigorStatus(source);
 assert.equal(s.monitoring.mode,'post-write');assert.equal(s.monitoring.preventionConfirmed,false);
 assert.equal(s.monitoring.queueDepth,3);assert.equal(s.monitoring.rootCount,1);
 assert.equal(s.latestScan.id,source.scans.entries[0].id);
 assert.deepEqual(s.alerts.map(e=>e.type),['quarantine.failed','quarantine.added']);
 assert.doesNotMatch(JSON.stringify(s),/private\/user/);
});

test('Nigor usa o mesmo snapshot de saúde e apresenta a versão em memória separada da do disco', () => {
  const source = base([], { clamav: { status: 'degraded', reason: 'timeout' } });
  source.definitions = { fontes: [{
    fonte: 'clamav', estado: 'actualizado', identificadorBase: '28199',
    clamavDatabase: {
      source: 'clamconf', executableVersion: '1.5.5', loadedVersion: '28199', daemonVersion: '28185',
      loadedAtMs: 2000, checkedAtMs: 3000, reloadPending: true, engineStatus: 'active',
    },
  }] };
  const status = projectNigorStatus(source);
  assert.equal(status.engines.clamav, 'active');
  assert.equal(status.engineReasons.clamav, null);
  assert.equal(status.definitions.clamav.loadedVersion, '28199');
  assert.equal(status.definitions.clamav.executableVersion, '1.5.5');
  assert.equal(status.definitions.clamav.daemonVersion, '28185');
  assert.equal(status.definitions.clamav.reloadPending, true);
});
