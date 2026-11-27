# Reglas Dependientes del Contexto — AlertaUrbana

Este documento describe el diseño, diagrama de decisión, implementación y evidencia de pruebas del motor de reglas contextuales integrado en **AlertaUrbana** (`www/js/context-rules.js`).

---

## 1. Variables de Contexto

La aplicación evalúa en tiempo real **tres variables de contexto** a partir de los sensores y estado de red del dispositivo:

| # | Variable | Identificador en código | Tipo | Fuente | Descripción |
|---|---|---|---|---|---|
| 1 | **Zona de cobertura municipal** | `inCoverageZone` | `boolean \| null` | `GeolocationService` (Haversine contra geocerca municipal) | Determina si la ubicación actual está dentro del radio de cobertura (por defecto: Centro CDMX `19.432608, -99.133209`, radio `15 km`). |
| 2 | **Conexión a Internet** | `isOnline` | `boolean` | `SyncManager.isOnline()` / `navigator.onLine` | Indica si el dispositivo cuenta con conectividad activa o está en modo offline. |
| 3 | **Precisión de la señal GPS** | `gpsAccuracyMeters` | `number \| null` | `GeolocationService.currentPosition.accuracy` | Margen de error del GPS en metros. Se considera confiable cuando es `<= 50 m`. |

---

## 2. Reglas de Decisión

Las reglas se evalúan en orden de prioridad determinista para evitar conflictos entre estados:

1. **Regla R1 — Modo Completo en Tiempo Real (`R1_FULL_ONLINE`)**
   - **Condición:** `inCoverageZone === true` **Y** `isOnline === true` **Y** `gpsAccuracyMeters <= 50 m`
   - **Comportamiento:** Habilita todas las funciones de la aplicación: captura de **foto y video**, **mapa interactivo en vivo**, detección de duplicados y **envío con sincronización inmediata**.

2. **Regla R2 — Modo Campo Offline Optimizado (`R2_OFFLINE_FIELD`)**
   - **Condición:** `inCoverageZone === true` **Y** `isOnline === false`
   - **Comportamiento:** Habilita captura de **fotografía** y registro de reportes en **cola local offline** para sincronizar al reconectar. Deshabilita **video** (para proteger la cuota de almacenamiento local) y el **mapa en vivo** (requiere conexión para cargar mosaicos de OpenStreetMap).

3. **Regla R3 — Modo Restringido / Fuera de Zona (`R3_OUT_OF_ZONE`)**
   - **Condición:** `hasGps === true` **Y** `inCoverageZone === false`
   - **Comportamiento:** **Bloquea el envío de nuevos reportes municipales** y la captura de evidencia, mostrando la distancia al centro de cobertura. Permite consultar el mapa (si hay red) y refrescar GPS.

4. **Regla R4 — Modo Calibración / Baja Precisión GPS (`R4_LOW_GPS_SIGNAL`)**
   - **Condición:** `hasGps === false` **O** (`inCoverageZone === true` **Y** `isOnline === true` **Y** `gpsAccuracyMeters > 50 m`)
   - **Comportamiento:** Emite una advertencia de señal GPS ausente o degradada. Pausa la captura de **video** hasta mejorar la precisión y cambia la etiqueta del botón de envío para informar al ciudadano del riesgo de ubicación imprecisa.

### Tabla de decisión

| Regla | ¿Tiene GPS? | ¿En zona (<= 15 km)? | ¿Con Internet? | ¿GPS preciso (<= 50 m)? | Foto | Video | Mapa en vivo | Envío de reporte |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---|
| **R4 (sin GPS)** | No | — | Cualquiera | — | Sí | No | No | Solicita GPS primero |
| **R3** | Sí | No | Cualquiera | Cualquiera | No | No | Solo si Online | **Bloqueado** |
| **R2** | Sí | Sí | No | Cualquiera | Sí | **No** | **No** | **En cola offline** |
| **R4 (impreciso)** | Sí | Sí | Sí | No (`> 50 m`) | Sí | **No** | Sí | Permitido con advertencia |
| **R1** | Sí | Sí | Sí | Sí (`<= 50 m`) | **Sí** | **Sí** | **Sí** | **Inmediato (Online)** |

---

## 3. Diagrama de Reglas

```mermaid
flowchart TD
    START([Evaluar Contexto]) --> Q1{¿Tiene lectura GPS?}
    Q1 -- No --> R4A["Regla R4: Sin GPS<br/>Deshabilitar video y mapa<br/>Solicitar calibracion GPS"]
    Q1 -- Sí --> Q2{¿Dentro de zona de cobertura?<br/>distancia <= 15 km}
    Q2 -- No --> R3["Regla R3: Fuera de Zona<br/>Bloquear envio de reportes<br/>y captura de evidencia"]
    Q2 -- Sí --> Q3{¿Existe conexion a Internet?}
    Q3 -- No --> R2["Regla R2: Modo Campo Offline<br/>Solo foto + cola local<br/>Deshabilitar video y mapa"]
    Q3 -- Sí --> Q4{¿Precision GPS <= 50 m?}
    Q4 -- No --> R4B["Regla R4: Baja Precision GPS<br/>Pausar video + mostrar alerta<br/>Envio con advertencia"]
    Q4 -- Sí --> R1["Regla R1: Modo Completo<br/>Habilitar foto, video, mapa<br/>y sincronizacion inmediata"]
```

---

## 4. Código Funcional

El motor y su integración en la aplicación se encuentran en:

- **Motor de reglas:** `www/js/context-rules.js` (`ContextRulesEngine`, `DEFAULT_COVERAGE_ZONE`, `CONTEXT_RULES_CATALOG`)
- **Integración en controlador:** `www/js/app.js` (`evaluateAndApplyContextRules`, `triggerSimulatedContext` y validaciones en `handleSubmitReport`, `handleCapturePhoto`, `handleCaptureVideo`, `toggleMapPreview`)
- **Interfaz visual y simulador en vivo:** `www/index.html` (panel `#context-rules-panel` y simulador en la pestaña **Sistema**)

---

## 5. Evidencia de Escenarios de Prueba

Se implementaron pruebas automatizadas unitarias (`tests/unit/context-rules.test.js`) y de integración sobre el DOM real de la aplicación (`tests/integration/context-rules-scenarios.test.js`) cubriendo **4 escenarios de prueba**:

### Escenarios verificados

1. **Escenario 1 (Regla R1 — Modo Completo):**
   - **Entrada:** Lat `19.432608`, Lng `-99.133209` (Zócalo CDMX, 0 m del centro), `isOnline = true`, `accuracy = 8 m`.
   - **Resultado verificado:** Badge `R1`, zona `En cobertura`, red `En linea`, botones de foto, video, mapa y envío habilitados; texto de envío *"Registrar y sincronizar reporte"*.

2. **Escenario 2 (Regla R2 — Modo Campo Offline):**
   - **Entrada:** Misma ubicación dentro de cobertura, `isOnline = false` (modo offline activado).
   - **Resultado verificado:** Badge `R2`, red `Sin red`, foto habilitada, botones de **video** y **mapa en vivo** deshabilitados (`disabled = true`), envío habilitado con etiqueta *"Guardar reporte en cola offline"* y apertura del mapa bloqueada.

3. **Escenario 3 (Regla R3 — Fuera de Zona de Cobertura):**
   - **Entrada:** Lat `20.659698`, Lng `-103.349609` (Guadalajara, > 460 km fuera de cobertura), `isOnline = true`.
   - **Resultado verificado:** Badge `R3`, zona `Fuera de zona`, botones de envío, foto y video deshabilitados; al invocar `handleSubmitReport()` no se crea ningún reporte nuevo.

4. **Escenario 4 (Regla R4 — Precisión GPS Degradada + Restauración):**
   - **Entrada:** Dentro de cobertura, `isOnline = true`, `accuracy = 120 m` (> umbral de 50 m).
   - **Resultado verificado:** Badge `R4`, GPS `+/- 120 m`, video deshabilitado, foto y envío permitidos con advertencia *"Registrar reporte (baja precision GPS)"*. Al pulsar **Restaurar real**, la app regresa dinámicamente a `R1` y reactiva video.

### Salida de ejecución (`node --test`)

```text
▶ Integracion: escenarios de prueba de reglas dependientes del contexto
  ✔ Escenario 1 (R1 - Modo Completo): En zona + Online + GPS preciso habilita video, mapa y envio inmediato
  ✔ Escenario 2 (R2 - Campo Offline): En zona + Sin Internet deshabilita video y mapa, pero permite reporte en cola
  ✔ Escenario 3 (R3 - Fuera de Zona): Usuario en Guadalajara bloquea envio de reporte municipal
  ✔ Escenario 4 (R4 - GPS Impreciso): En zona + Online + 120 m pausa video y advierte baja precision
✔ Integracion: escenarios de prueba de reglas dependientes del contexto

▶ ContextRulesEngine - evaluacion de variables y reglas de decision
  ✔ Regla R1: dentro de zona + con Internet + GPS preciso (<= 50 m) habilita modo completo
  ✔ Regla R2: dentro de zona + sin Internet activa modo campo offline (sin video ni mapa)
  ✔ Regla R3: fuera de zona de cobertura bloquea envio y captura incluso con Internet
  ✔ Regla R4 (baja precision): dentro de zona + con Internet + GPS > 50 m pausa video y advierte
  ✔ Regla R4 (sin GPS): sin coordenadas deshabilita video y mapa hasta fijar posicion
  ✔ setCoverageZone permite reconfigurar geocerca municipal dinamicamente
✔ ContextRulesEngine - evaluacion de variables y reglas de decision
```
