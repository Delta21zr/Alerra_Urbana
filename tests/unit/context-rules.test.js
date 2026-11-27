import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { ContextRulesEngine, DEFAULT_COVERAGE_ZONE } from '../../www/js/context-rules.js';

describe('ContextRulesEngine - evaluacion de variables y reglas de decision', () => {
  const engine = new ContextRulesEngine(DEFAULT_COVERAGE_ZONE, 50);
  const INSIDE_CDMX = { latitude: 19.432608, longitude: -99.133209, accuracy: 8 };
  const OUTSIDE_GDL = { latitude: 20.659698, longitude: -103.349609, accuracy: 10 };

  test('Regla R1: dentro de zona + con Internet + GPS preciso (<= 50 m) habilita modo completo', () => {
    const res = engine.evaluate({ position: INSIDE_CDMX, isOnline: true });
    assert.equal(res.rule.id, 'R1');
    assert.equal(res.severity, 'success');
    assert.equal(res.context.inCoverageZone, true);
    assert.equal(res.context.isOnline, true);
    assert.equal(res.context.hasPreciseGps, true);
    assert.equal(res.capabilities.canSubmitReport, true);
    assert.equal(res.capabilities.canSyncImmediately, true);
    assert.equal(res.capabilities.canCapturePhoto, true);
    assert.equal(res.capabilities.canCaptureVideo, true);
    assert.equal(res.capabilities.canOpenLiveMap, true);
  });

  test('Regla R2: dentro de zona + sin Internet activa modo campo offline (sin video ni mapa)', () => {
    const res = engine.evaluate({ position: INSIDE_CDMX, isOnline: false });
    assert.equal(res.rule.id, 'R2');
    assert.equal(res.severity, 'warning');
    assert.equal(res.context.inCoverageZone, true);
    assert.equal(res.context.isOnline, false);
    assert.equal(res.capabilities.canSubmitReport, true);
    assert.equal(res.capabilities.canSyncImmediately, false);
    assert.equal(res.capabilities.canCapturePhoto, true);
    assert.equal(res.capabilities.canCaptureVideo, false);
    assert.equal(res.capabilities.canOpenLiveMap, false);
  });

  test('Regla R3: fuera de zona de cobertura bloquea envio y captura incluso con Internet', () => {
    const res = engine.evaluate({ position: OUTSIDE_GDL, isOnline: true });
    assert.equal(res.rule.id, 'R3');
    assert.equal(res.severity, 'error');
    assert.equal(res.context.inCoverageZone, false);
    assert.ok(res.context.distanceFromZoneCenterMeters > DEFAULT_COVERAGE_ZONE.radiusMeters);
    assert.equal(res.capabilities.canSubmitReport, false);
    assert.equal(res.capabilities.canCapturePhoto, false);
    assert.equal(res.capabilities.canCaptureVideo, false);
    assert.equal(res.capabilities.canOpenLiveMap, true);
  });

  test('Regla R4 (baja precision): dentro de zona + con Internet + GPS > 50 m pausa video y advierte', () => {
    const res = engine.evaluate({
      position: { ...INSIDE_CDMX, accuracy: 120 },
      isOnline: true
    });
    assert.equal(res.rule.id, 'R4');
    assert.equal(res.severity, 'warning');
    assert.equal(res.context.hasPreciseGps, false);
    assert.equal(res.capabilities.canSubmitReport, true);
    assert.equal(res.capabilities.canCapturePhoto, true);
    assert.equal(res.capabilities.canCaptureVideo, false);
    assert.equal(res.capabilities.canOpenLiveMap, true);
  });

  test('Regla R4 (sin GPS): sin coordenadas deshabilita video y mapa hasta fijar posicion', () => {
    const res = engine.evaluate({ position: null, isOnline: true });
    assert.equal(res.rule.id, 'R4');
    assert.equal(res.context.hasGps, false);
    assert.equal(res.capabilities.canCaptureVideo, false);
    assert.equal(res.capabilities.canOpenLiveMap, false);
  });

  test('setCoverageZone permite reconfigurar geocerca municipal dinamicamente', () => {
    const customEngine = new ContextRulesEngine();
    customEngine.setCoverageZone({
      name: 'Zona Guadalajara',
      centerLat: 20.659698,
      centerLng: -103.349609,
      radiusMeters: 5000
    });
    const res = customEngine.evaluate({ position: OUTSIDE_GDL, isOnline: true });
    assert.equal(res.rule.id, 'R1');
    assert.equal(res.context.inCoverageZone, true);
  });
});
