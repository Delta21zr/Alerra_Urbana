/**
 * context-rules.js
 * Motor de reglas dependientes del contexto para AlertaUrbana.
 *
 * Variables de contexto evaluadas:
 *   1. zonaCobertura (inCoverageZone): si la ubicacion GPS cae dentro de la geocerca municipal.
 *   2. conexionInternet (isOnline): si el dispositivo tiene conectividad activa.
 *   3. precisionGps (gpsAccuracyMeters): precision reportada por el sensor GPS en metros.
 *
 * Reglas de decision (evaluadas por prioridad):
 *   - R4 (NO_GPS): Sin lectura GPS -> requiere calibracion antes de operar.
 *   - R3 (OUT_OF_ZONE): Fuera de zona de cobertura -> bloquea envio de reportes municipales.
 *   - R2 (OFFLINE_IN_ZONE): En zona sin internet -> modo campo offline (sin video ni mapa en vivo, cola local).
 *   - R4B (LOW_ACCURACY): En zona con internet pero precision GPS > 50 m -> envio con advertencia y sin video.
 *   - R1 (FULL_ONLINE): En zona, con internet y GPS preciso (<= 50 m) -> todas las funciones habilitadas.
 */

import { GeolocationService } from './geolocation.js';

export const DEFAULT_COVERAGE_ZONE = Object.freeze({
  id: 'zona-municipal-centro',
  name: 'Zona Municipal Centro (CDMX)',
  centerLat: 19.432608,
  centerLng: -99.133209,
  radiusMeters: 15000 // 15 km de cobertura municipal
});

export const HIGH_ACCURACY_THRESHOLD_METERS = 50;

export const CONTEXT_RULES_CATALOG = Object.freeze({
  R1_FULL_ONLINE: {
    id: 'R1',
    code: 'R1_FULL_ONLINE',
    name: 'Modo Completo en Tiempo Real',
    condition: 'En zona de cobertura AND con Internet AND precision GPS <= 50 m'
  },
  R2_OFFLINE_FIELD: {
    id: 'R2',
    code: 'R2_OFFLINE_FIELD',
    name: 'Modo Campo Offline Optimizado',
    condition: 'En zona de cobertura AND sin Internet'
  },
  R3_OUT_OF_ZONE: {
    id: 'R3',
    code: 'R3_OUT_OF_ZONE',
    name: 'Modo Restringido (Fuera de Zona)',
    condition: 'Fuera de la zona de cobertura municipal'
  },
  R4_LOW_GPS_SIGNAL: {
    id: 'R4',
    code: 'R4_LOW_GPS_SIGNAL',
    name: 'Modo Calibracion / Baja Precision GPS',
    condition: 'Sin lectura GPS OR precision GPS > 50 m'
  }
});

export class ContextRulesEngine {
  constructor(coverageZone = DEFAULT_COVERAGE_ZONE, accuracyThresholdMeters = HIGH_ACCURACY_THRESHOLD_METERS) {
    this.coverageZone = { ...coverageZone };
    this.accuracyThresholdMeters = accuracyThresholdMeters;
  }

  /**
   * Permite actualizar la geocerca municipal de cobertura.
   */
  setCoverageZone(zone) {
    if (!zone || !Number.isFinite(zone.centerLat) || !Number.isFinite(zone.centerLng) || !Number.isFinite(zone.radiusMeters)) {
      return;
    }
    this.coverageZone = {
      id: zone.id || this.coverageZone.id,
      name: zone.name || this.coverageZone.name,
      centerLat: Number(zone.centerLat),
      centerLng: Number(zone.centerLng),
      radiusMeters: Math.max(100, Number(zone.radiusMeters))
    };
  }

  /**
   * Calcula las variables de contexto normalizadas a partir del estado de sensores y red.
   */
  extractContextVariables({ position = null, isOnline = true } = {}) {
    const hasGps = Boolean(
      position &&
      Number.isFinite(position.latitude) &&
      Number.isFinite(position.longitude)
    );

    const distanceFromZoneCenterMeters = hasGps
      ? Math.round(
          GeolocationService.calculateDistanceMeters(
            position.latitude,
            position.longitude,
            this.coverageZone.centerLat,
            this.coverageZone.centerLng
          )
        )
      : null;

    const inCoverageZone = hasGps
      ? distanceFromZoneCenterMeters <= this.coverageZone.radiusMeters
      : null;

    const gpsAccuracyMeters = hasGps && Number.isFinite(position.accuracy)
      ? Math.round(position.accuracy)
      : null;

    const hasPreciseGps = hasGps && (gpsAccuracyMeters === null || gpsAccuracyMeters <= this.accuracyThresholdMeters);

    return {
      hasGps,
      inCoverageZone,
      distanceFromZoneCenterMeters,
      coverageRadiusMeters: this.coverageZone.radiusMeters,
      zoneName: this.coverageZone.name,
      isOnline: Boolean(isOnline),
      gpsAccuracyMeters,
      hasPreciseGps
    };
  }

  /**
   * Evalua las reglas de decision sobre el contexto actual y retorna
   * la regla activa junto con las capacidades habilitadas/deshabilitadas.
   */
  evaluate(input = {}) {
    const ctx = this.extractContextVariables(input);

    // Regla R4 (caso sin GPS): no hay coordenadas para validar zona
    if (!ctx.hasGps) {
      return {
        rule: CONTEXT_RULES_CATALOG.R4_LOW_GPS_SIGNAL,
        severity: 'warning',
        context: ctx,
        summary: 'Esperando lectura GPS para evaluar zona de cobertura y habilitar funciones completas.',
        recommendation: 'Pulsa Actualizar GPS para obtener tus coordenadas antes de levantar un reporte.',
        capabilities: {
          canSubmitReport: true, // app.js intentara obtener GPS si el usuario envia
          canSyncImmediately: false,
          canCapturePhoto: true,
          canCaptureVideo: false,
          canOpenLiveMap: false,
          allowDuplicateCheck: false,
          submitButtonLabel: 'Obtener GPS y registrar'
        }
      };
    }

    // Regla R3: Fuera de la zona de cobertura municipal (prioridad sobre conectividad)
    if (!ctx.inCoverageZone) {
      const distText = GeolocationService.formatDistance(ctx.distanceFromZoneCenterMeters);
      const radiusText = GeolocationService.formatDistance(ctx.coverageRadiusMeters);
      return {
        rule: CONTEXT_RULES_CATALOG.R3_OUT_OF_ZONE,
        severity: 'error',
        context: ctx,
        summary: `Ubicacion fuera de ${ctx.zoneName} (${distText} del centro; limite ${radiusText}).`,
        recommendation: 'El envio de reportes municipales esta deshabilitado fuera de la zona de cobertura.',
        capabilities: {
          canSubmitReport: false,
          canSyncImmediately: false,
          canCapturePhoto: false,
          canCaptureVideo: false,
          canOpenLiveMap: ctx.isOnline,
          allowDuplicateCheck: true,
          submitButtonLabel: 'Fuera de zona de cobertura'
        }
      };
    }

    // Regla R2: Dentro de zona pero sin conexion a Internet
    if (!ctx.isOnline) {
      return {
        rule: CONTEXT_RULES_CATALOG.R2_OFFLINE_FIELD,
        severity: 'warning',
        context: ctx,
        summary: 'Dentro de zona de cobertura sin conexion a Internet: modo campo offline activo.',
        recommendation: 'Solo foto habilitada (video y mapa en vivo pausados para ahorrar almacenamiento). Los reportes se encolaran localmente.',
        capabilities: {
          canSubmitReport: true,
          canSyncImmediately: false,
          canCapturePhoto: true,
          canCaptureVideo: false,
          canOpenLiveMap: false,
          allowDuplicateCheck: true,
          submitButtonLabel: 'Guardar reporte en cola offline'
        }
      };
    }

    // Regla R4 (caso GPS impreciso): dentro de zona y con Internet, pero precision > 50 m
    if (!ctx.hasPreciseGps) {
      return {
        rule: CONTEXT_RULES_CATALOG.R4_LOW_GPS_SIGNAL,
        severity: 'warning',
        context: ctx,
        summary: `Precision GPS degradada (+/- ${ctx.gpsAccuracyMeters} m, umbral ${this.accuracyThresholdMeters} m).`,
        recommendation: 'Se recomienda recalibrar el GPS en espacio abierto. Video pausado hasta mejorar precision.',
        capabilities: {
          canSubmitReport: true,
          canSyncImmediately: true,
          canCapturePhoto: true,
          canCaptureVideo: false,
          canOpenLiveMap: true,
          allowDuplicateCheck: true,
          submitButtonLabel: 'Registrar reporte (baja precision GPS)'
        }
      };
    }

    // Regla R1: Dentro de zona + con Internet + GPS preciso
    return {
      rule: CONTEXT_RULES_CATALOG.R1_FULL_ONLINE,
      severity: 'success',
      context: ctx,
      summary: `Dentro de ${ctx.zoneName}, con Internet y GPS preciso (+/- ${ctx.gpsAccuracyMeters ?? '?'} m).`,
      recommendation: 'Todas las funciones activas: envio inmediato, mapa en vivo, foto y video.',
      capabilities: {
        canSubmitReport: true,
        canSyncImmediately: true,
        canCapturePhoto: true,
        canCaptureVideo: true,
        canOpenLiveMap: true,
        allowDuplicateCheck: true,
        submitButtonLabel: 'Registrar y sincronizar reporte'
      }
    };
  }
}
