import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { setupDom, loadIndexHtml, makeNativeCapacitor } from '../helpers/env.js';

describe('Integracion: escenarios de prueba de reglas dependientes del contexto', () => {
  let env;
  let app;
  let $;

  async function boot(nativeOpts = {}) {
    const native = makeNativeCapacitor(nativeOpts);
    env = setupDom({ html: loadIndexHtml(), capacitor: native.capacitor });
    $ = (id) => document.getElementById(id);
    const { AlertaUrbanaApp } = await import('../../www/js/app.js');
    app = new AlertaUrbanaApp();
    app.mediaService.compressAndStampPhoto = async (d) => d;
    await app.init();
  }

  afterEach(() => env?.teardown());

  test('Escenario 1 (R1 - Modo Completo): En zona + Online + GPS preciso habilita video, mapa y envio inmediato', async () => {
    await boot();

    assert.equal($('ctx-rule-badge').textContent, 'R1');
    assert.equal($('ctx-var-zone').textContent, 'En cobertura');
    assert.equal($('ctx-var-net').textContent, 'En linea');
    assert.equal($('btn-capture-photo').disabled, false);
    assert.equal($('btn-capture-video').disabled, false);
    assert.equal($('btn-toggle-map').disabled, false);
    assert.equal($('btn-submit-report').disabled, false);
    assert.match($('btn-submit-report').textContent, /sincronizar/i);
  });

  test('Escenario 2 (R2 - Campo Offline): En zona + Sin Internet deshabilita video y mapa, pero permite reporte en cola', async () => {
    await boot();
    app.toggleOfflineSimulation();

    assert.equal($('ctx-rule-badge').textContent, 'R2');
    assert.equal($('ctx-var-zone').textContent, 'En cobertura');
    assert.equal($('ctx-var-net').textContent, 'Sin red');
    assert.equal($('btn-capture-photo').disabled, false);
    assert.equal($('btn-capture-video').disabled, true);
    assert.equal($('btn-toggle-map').disabled, true);
    assert.equal($('btn-submit-report').disabled, false);
    assert.match($('btn-submit-report').textContent, /cola offline/i);

    // Intentar abrir mapa estando offline no abre el contenedor
    app.toggleMapPreview();
    assert.equal($('map-preview-container').classList.contains('hidden'), true);
  });

  test('Escenario 3 (R3 - Fuera de Zona): Usuario en Guadalajara bloquea envio de reporte municipal', async () => {
    await boot();
    document.querySelector('[data-sim-context="R3"]').click();

    assert.equal($('ctx-rule-badge').textContent, 'R3');
    assert.equal($('ctx-var-zone').textContent, 'Fuera de zona');
    assert.equal($('btn-submit-report').disabled, true);
    assert.equal($('btn-capture-photo').disabled, true);
    assert.equal($('btn-capture-video').disabled, true);
    assert.equal($('ctx-sim-indicator').classList.contains('hidden'), false);

    // Aunque se intente invocar handleSubmitReport programaticamente, la regla bloquea la creacion
    $('input-title').value = 'Bache fuera de municipio';
    $('input-description').value = 'No debe registrarse fuera de cobertura';
    $('chk-duplicate-override').checked = true;
    app.mediaService.currentMedia = app.mediaService.buildMediaRecord(
      'photo', 'data:image/jpeg;base64,AAAA', 'image/jpeg', app.simulatedContext.position
    );
    const beforeCount = app.syncManager.getReports().length;
    await app.handleSubmitReport();
    assert.equal(app.syncManager.getReports().length, beforeCount);
  });

  test('Escenario 4 (R4 - GPS Impreciso): En zona + Online + 120 m pausa video y advierte baja precision', async () => {
    await boot();
    document.querySelector('[data-sim-context="R4"]').click();

    assert.equal($('ctx-rule-badge').textContent, 'R4');
    assert.equal($('ctx-var-gps').textContent, '+/- 120 m');
    assert.equal($('btn-capture-photo').disabled, false);
    assert.equal($('btn-capture-video').disabled, true);
    assert.equal($('btn-submit-report').disabled, false);
    assert.match($('btn-submit-report').textContent, /baja precision/i);

    // Restaurar a sensores reales vuelve a R1
    $('btn-reset-context-sim').click();
    assert.equal($('ctx-rule-badge').textContent, 'R1');
    assert.equal($('btn-capture-video').disabled, false);
  });
});
