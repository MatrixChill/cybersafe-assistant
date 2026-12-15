import {describe,it} from 'node:test';import assert from 'node:assert/strict';import {renderToStaticMarkup} from 'react-dom/server';import React from 'react';import ProtectionDetails from '../src/components/ProtectionDetails';
import { AppLanguageContext } from "../src/contexts/AppLanguageContext";
const render=(fields:Record<string,unknown>)=>renderToStaticMarkup(React.createElement(ProtectionDetails,{open:true,onClose:()=>{},level:'degraded',engine:{serviceRunning:true,osLayerHealthy:true,degradedReasons:[],monitoredPaths:['C:\\fixture'],...fields}}));
const loss={queueRejections:9,queueDistinctPaths:3,queuePathsCapped:true,watcherSignals:4,watcherNamelessCallbacks:1,watcherCallbacksIndeterminate:true,raizesComPerda:['C:\\fixture\\one','C:\\fixture\\two']};

it("English protection details distinguish queue events, coverage, ClamAV degradation and firewall state", () => {
  const html = renderToStaticMarkup(React.createElement(AppLanguageContext.Provider, {
    value: { language: "en", setLanguage: () => {} },
  }, React.createElement(ProtectionDetails, {
    open: true, onClose: () => {}, level: "degraded",
    engine: {
      serviceRunning: true, osLayerHealthy: true, anyEngineDegraded: true, degradedReasons: [], monitoredPaths: [],
      realtimeLoss: loss,
      yara: { status: "degraded", coverage: "limited" },
      clamav: { status: "degraded", detail: "ClamAV timeout" },
    },
  })));
  assert.match(html, /Scan attempts rejected by the queue: 9/);
  assert.match(html, /Distinct paths affected by queue rejections: at least 3/);
  assert.match(html, /number of affected files is unknown/);
  assert.match(html, /test canary rules only/);
  assert.match(html, /ClamAV reported limited functionality/);
  assert.doesNotMatch(html, /signature database is not yet available|All profiles active/);
  assert.match(html, /Windows Firewall operates independently/);
});
describe('ProtectionDetails — contadores de cobertura honestos',()=>{
 it('separa categorias, mostra limite de caminhos e quantidade desconhecida',()=>{const html=render({realtimeLoss:loss,realtimeDroppedEvents:2493});for(const text of ['Tentativas de análise rejeitadas pela fila: 9','Sinais de possível lacuna do watcher: 4','Notificações do watcher sem nome: 1','Estas categorias não se somam','Caminhos distintos afetados pela fila: pelo menos 3','lacuna de cobertura possível','quantidade de ficheiros afetados é desconhecida','Raízes com possível lacuna: C:\\fixture\\one, C:\\fixture\\two'])assert.ok(html.includes(text),text);assert.doesNotMatch(html,/2493|9 ficheiros|perda confirmada|N ficheiros/)});
 it('gap de raiz não é apresentado como callback sem nome',()=>{const html=render({realtimeLoss:{...loss,watcherSignals:2,watcherNamelessCallbacks:0,watcherCallbacksIndeterminate:false}});assert.ok(html.includes('Sinais de possível lacuna do watcher: 2'));assert.ok(html.includes('Notificações do watcher sem nome: 0'));assert.ok(html.includes('Raízes com possível lacuna:'));assert.ok(!html.includes('Sinais do watcher sem nome de ficheiro: 2'))});
 it('contagem de caminhos sem cap é exata',()=>{const html=render({realtimeLoss:{...loss,queuePathsCapped:false}});assert.ok(html.includes('Caminhos distintos afetados pela fila: 3'));assert.ok(!html.includes('pelo menos 3'))});
 it('sem resumo novo preserva contador legado e indeterminação',()=>{const html=render({realtimeDroppedEvents:2493});assert.ok(html.includes('Contador agregado legado: 2493 eventos reportados'));assert.ok(html.includes('quantidade de ficheiros afetados é desconhecida'));assert.ok(!html.includes('Tentativas de análise rejeitadas pela fila'));assert.doesNotMatch(html,/2493 ficheiros|perda confirmada|N ficheiros/)});
 it('sem leitura ou NaN não fabrica zero',()=>{for(const fields of [{},{realtimeDroppedEvents:NaN}]){const html=render(fields);assert.ok(html.includes('Contagem de eventos indisponível'));assert.ok(!html.includes('Contador agregado legado:'));assert.ok(!html.includes('Tentativas de análise rejeitadas pela fila'))}});
});
