# Auditoría Técnica e Integración Final — AlertaUrbana

**Proyecto:** AlertaUrbana (Aplicación móvil híbrida de reporte ciudadano georreferenciado)  
**Stack:** Capacitor 8 (`@capacitor/android`, `@capacitor/geolocation`, `@capacitor/camera`) + HTML5 / Tailwind CSS / JavaScript ES Modules  
**Repositorio:** `https://github.com/Delta21zr/Alerra_Urbana.git` (rama `main`)  
**Fecha de auditoría:** 26 de noviembre de 2026  

---

## 1. Aplicación Integrada

La aplicación integra seis módulos funcionales desacoplados bajo `www/` empaquetados mediante Capacitor 8 hacia el proyecto nativo Android (`android/`):

| Módulo | Archivo | Responsabilidad principal |
|---|---|---|
| Controlador de UI | `www/js/app.js` | Orquestación de vistas (`Reportar`, `Cercanos`, `Sistema`), eventos, permisos, mapa embebido y flujo de envío |
| Geolocalización | `www/js/geolocation.js` | Permisos Android/Web, lectura GPS real, `watchPosition`, cálculo Haversine, rumbo y clasificación de errores |
| Motor de Proximidad | `www/js/proximity-engine.js` | Cálculo de distancias por reporte, anillos de proximidad, detector antiduplicados configurable (20–100 m) |
| Captura Multimedia | `www/js/media-capture.js` | Foto con `@capacitor/camera`, galería, video HTML5, compresión en Canvas y estampado visual de coordenadas GPS |
| Sincronización Offline | `www/js/sync-manager.js` | Persistencia en `localStorage`, cola de operaciones `CREATE_REPORT` / `CONFIRM_REPORT`, reintentos y recuperación ante cuota llena |
| Reglas de Contexto | `www/js/context-rules.js` | Evaluación determinista en tiempo real (zona de cobertura, conexión a Internet y precisión GPS) para adaptar capacidades de la UI |
| Interfaz y Estilos | `www/index.html`, `www/css/styles.css` | Panel instrumental GPS, panel de reglas de contexto, formulario de reporte, radar de cercanos y simuladores de diagnóstico |
| Contenedor Android | `android/app/src/main/AndroidManifest.xml`, `capacitor.config.json` | Permisos nativos de ubicación fina/aproximada, cámara, micrófono, medios Android 13+ y `FileProvider` |

---

## 2. Lista de Pruebas Realizadas

Las pruebas automatizadas se ejecutan con `npm test` (`node --test` + `jsdom` + mocks de plugins nativos de Capacitor). Resultado tras las correcciones de auditoría: **101 pruebas ejecutadas, 101 aprobadas, 0 fallidas (19 suites)**.

### Resumen por tipo de prueba

| Tipo | Archivos | Suites | Casos | Resultado |
|---|---|---:|---:|:---:|
| **Unitarias** | `tests/unit/context-rules.test.js`, `geolocation.test.js`, `media-capture.test.js`, `proximity-engine.test.js`, `sync-manager.test.js` | 8 | 66 | 100% Aprobadas |
| **Integración** | `tests/integration/report-flow.test.js`, `context-rules-scenarios.test.js` | 7 | 23 | 100% Aprobadas |
| **Smoke / Calidad** | `tests/smoke/smoke.test.js` | 4 | 12 | 100% Aprobadas |
| **Total** | **8 archivos de prueba** | **19** | **101** | **101 / 101 PASS** |

### Detalle de pruebas por módulo y flujo

1. **Geolocalización (`tests/unit/geolocation.test.js`)**
   - Cálculo geodésico Haversine (mismo punto = 0 m, 1° de latitud ≈ 111.2 km, distancias reales).
   - Cálculo de rumbo cardinal (`N`, `NE`, `E`, `SE`, `S`, `SO`, `O`, `NO`), formato de distancias (`m` / `km`) y URLs de Google Maps / OpenStreetMap.
   - Normalización de calidad de señal GPS (`excellent`, `good`, `moderate`, `low`, `unknown`).
   - Flujos nativos con `@capacitor/geolocation`: solicitud de permisos, primer rechazo (`PERMISSION_DENIED`), segundo rechazo (`PERMISSION_DENIED_PERMANENTLY`), GPS apagado (`LOCATION_DISABLED`), fallback de alta precisión a balanceada ante `TIMEOUT`, `startWatch` y `stopWatch`.
   - Fallback web con `navigator.geolocation` y manejo de `UNSUPPORTED`.

2. **Motor de Proximidad (`tests/unit/proximity-engine.test.js`)**
   - Desplazamiento de coordenadas por metros (`offsetCoordinatesByMeters`).
   - Ordenamiento ascendente por distancia real y comportamiento sin GPS.
   - Detección de duplicados dentro del radio configurado, exclusión de reportes resueltos y filtrado por categoría exacta.
   - Validación de límites del radio (10–500 m) y generación de semillas contextuales (~18 m, ~62 m, ~195 m).

3. **Captura Multimedia (`tests/unit/media-capture.test.js`)**
   - Construcción de registros multimedia con cálculo de tamaño (KB) y sello GPS (`gpsSnapshot`).
   - Captura de foto con solicitud de permisos nativos, cancelación de usuario (`{ cancelled: true }`), errores de hardware (`CAPTURE_ERROR`) y limpieza de evidencia.
   - **Prueba de regresión de auditoría:** rechazo explícito cuando el permiso de cámara es denegado aunque el permiso de galería esté concedido.

4. **Sincronización Offline/Online (`tests/unit/sync-manager.test.js`)**
   - Creación de reportes en modo online (sincronización inmediata) y offline (cola `CREATE_REPORT`).
   - Procesamiento de cola al recuperar conectividad y retención en cola ante errores HTTP 500 en `apiEndpoint`.
   - Confirmación `+1` de reportes cercanos (online y encolado `CONFIRM_REPORT` offline), borrado de reportes, semillas sin duplicación y tolerancia a JSON corrupto.
   - **Pruebas de regresión de auditoría:** generación de IDs únicos en creaciones concurrentes/consecutivas y recuperación controlada ante `QuotaExceededError` en `localStorage`.

5. **Reglas Dependientes del Contexto (`tests/unit/context-rules.test.js` y `tests/integration/context-rules-scenarios.test.js`)**
   - **Escenario R1 (Modo Completo):** En zona + Online + GPS <= 50 m → habilita foto, video, mapa en vivo y envío inmediato.
   - **Escenario R2 (Campo Offline):** En zona + Sin Internet → deshabilita video y mapa en vivo; habilita foto y cola offline.
   - **Escenario R3 (Fuera de Zona):** Coordenadas en Guadalajara (> 15 km del centro CDMX) → bloquea envío de reporte y captura multimedia.
   - **Escenario R4 (Baja Precisión / Sin GPS):** Precisión > 50 m o ausencia de coordenadas → pausa video, emite advertencia y restaura `R1` al volver a sensores reales.
   - Reconfiguración dinámica de geocerca municipal (`setCoverageZone`).

6. **Flujo Completo End-to-End en DOM (`tests/integration/report-flow.test.js`)**
   - Arranque con permiso concedido, detección de duplicados (<= 35 m), confirmación `+1`, bloqueo de envío sin confirmación de duplicado o sin evidencia, flujo completo de registro, sincronización diferida tras modo offline, captura de foto, radar continuo, navegación de pestañas y simulación de errores.
   - Escenarios de permiso de ubicación rechazado (1er y 2do rechazo), GPS desactivado, timeout y cámara rechazada.

7. **Pruebas Smoke y Calidad (`tests/smoke/smoke.test.js`)**
   - Verificación de archivos esenciales, referencias de `<script>` y `<link>` en `index.html`, `capacitor.config.json` y dependencias Capacitor 8.
   - Validación de `AndroidManifest.xml`: permisos de ubicación sin `maxSdkVersion` restrictivo, cámara, micrófono, internet, medios Android 13+, `MainActivity` exportada y `FileProvider`.
   - Integridad de selectores: todos los `id`, clases y `data-*` usados en `app.js` existen en `index.html`; módulos ES válidos y arranque web sin errores.

---

## 3. Tabla de Errores Encontrados

| ID | Módulo / Archivo | Descripción del error | Severidad | Origen | Estado |
|---|---|---|---|---|---|
| **ERR-01** | `www/js/geolocation.js` | Doble incremento de `denialCount` (en `requestPermissions()` y luego en `classifyError()`), provocando que el **primer rechazo** se clasificara erróneamente como bloqueo permanente (`PERMISSION_DENIED_PERMANENTLY`). | Alta | Código inicial asistido por IA | Corregido (`e3d53b7`) |
| **ERR-02** | `www/js/geolocation.js` | `checkPermissions()` sobrescribía `this.permissionState` con `'denied'` devuelto por Android, degradando y perdiendo el estado `'denied_permanently'`. | Alta | Código inicial asistido por IA | Corregido (`e3d53b7`) |
| **ERR-03** | `www/js/geolocation.js` | En el `catch (fallbackErr)` del reintento por timeout, `classifyError(fallbackErr)` reclasificaba un error ya clasificado sin `.code`, convirtiendo `TIMEOUT` en `UNKNOWN`. | Alta | Código inicial asistido por IA | Corregido (`e3d53b7`) |
| **ERR-04** | `www/js/media-capture.js` | En `capturePhoto()`, si `photos` estaba concedido pero `camera` era denegado, `req.granted` resultaba `true` (`camera === 'granted' \|\| photos === 'granted'`) y no bloqueaba `Camera.getPhoto()`; además no rechazaba explícitamente cuando `sourceMode === 'PHOTOS'` era denegado. | Alta | Auditoría técnica final | Corregido |
| **ERR-05** | `www/js/sync-manager.js` | Colisión de identificadores `reportId` (`AU-${Date.now().slice(-6)}`) y `queueId` (`Q-${Date.now()}`) al crear dos reportes en el mismo milisegundo. | Media | Auditoría técnica final | Corregido |
| **ERR-06** | `www/js/sync-manager.js` | En `saveReportsList()`, el bloque `catch` ante `QuotaExceededError` ejecutaba una segunda escritura a `localStorage` sin `try/catch` y solo purgaba índices `> 6`, provocando excepción no controlada si un reporte reciente excedía la cuota. | Media | Auditoría técnica final | Corregido |
| **ERR-07** | `www/js/app.js` | `handleSubmitReport()` carecía de bloqueo de concurrencia (`isSubmitting`), permitiendo envíos duplicados al pulsar dos veces rápido durante la sincronización asíncrona. | Media | Auditoría técnica final | Corregido |
| **ERR-08** | `www/js/app.js` | `renderNearbyReportsList()` interpolaba `r.media.dataUrl` sin validar esquema `data:(image\|video)/...;base64,` y `r.id` sin escapar en `data-confirm-id`, creando un vector potencial de inyección HTML/XSS desde almacenamiento local. | Media | Auditoría técnica final | Corregido |
| **ERR-09** | `www/js/app.js` | `toggleMapPreview()` leía solo `this.geoService.currentPosition` ignorando `this.simulatedContext.position`, impidiendo previsualizar el mapa en escenarios simulados sin lectura GPS previa; además `handleCaptureVideo()` omitía `refreshPermissionBadges()` en su `catch`. | Baja | Auditoría técnica final | Corregido |
| **ERR-10** | `android/app/src/main/assets/public/` y APK | Los assets nativos de Android y `app-debug.apk` (del 14/11) estaban desactualizados respecto a `www/` (sin `context-rules.js` ni las correcciones de auditoría). | Alta | Integración final | Corregido (`npm run sync` + Gradle) |

---

## 4. Correcciones Aplicadas

1. **Permisos estrictos por origen en `www/js/media-capture.js` (ERR-04):**
   Se reemplazó la validación ambigua de `req.granted` por una verificación específica del permiso solicitado (`camera` para `'CAMERA'`, `photos` con soporte `'granted'` o `'limited'` para `'PHOTOS'`), lanzando `PERMISSION_DENIED` antes de invocar `Camera.getPhoto()`.

2. **IDs únicos y persistencia resiliente en `www/js/sync-manager.js` (ERR-05, ERR-06):**
   - Se incorporó un sufijo alfanumérico aleatorio de 3 caracteres en `reportId` y `queueId` (`AU-<ts>-<rand>`, `Q-<ts>-<rand>`).
   - Se protegió `saveReportsList()` con degradación progresiva en doble `try/catch`: primero purga `dataUrl` pesados en reportes antiguos (`idx >= 6`) y, si aún excede la cuota de `localStorage`, purga `dataUrl` en todos los reportes preservando los metadatos y la bandera `purgedForSpace: true`.

3. **Protección contra doble envío, XSS y consistencia UI en `www/js/app.js` (ERR-07, ERR-08, ERR-09):**
   - Se añadió la bandera `this.isSubmitting` con bloque `try/finally` en `handleSubmitReport()`.
   - Se validó el formato `^data:(image|video)\/[a-zA-Z0-9.+-]+;base64,` antes de inyectar `src` en `<img>`/`<video>` y se escapó `r.id` con `this.escapeHtml()`.
   - Se actualizó `toggleMapPreview()` para considerar `this.simulatedContext?.position || this.geoService.currentPosition` y se agregó `await this.refreshPermissionBadges()` en el `catch` de `handleCaptureVideo()`.

4. **Pruebas de regresión y sincronización nativa (ERR-10):**
   - Se agregaron 3 nuevas pruebas unitarias en `tests/unit/media-capture.test.js` y `tests/unit/sync-manager.test.js` (pasando de 98 a **101 pruebas aprobadas**).
   - Se sincronizó `www/` hacia Android (`npm run sync`) y se recompiló el APK preliminar (`android/app/build/outputs/apk/debug/app-debug.apk`).

---

## 5. Identificación de Código Generado con IA

A continuación se detalla qué partes del repositorio fueron generadas con apoyo de IA y el tipo de intervención humana / auditoría aplicada:

| Archivo / Módulo | Participación de IA | Qué generó la IA | Revisión y ajustes manuales / auditoría |
|---|---|---|---|
| `www/js/geolocation.js` | Alta (base generada con IA) | Estructura de clase `GeolocationService`, wrapper Capacitor + Web API, Haversine, rumbo y `classifyError()` | Se auditaron y corrigieron 3 bugs lógicos críticos en permisos y fallback de timeout (ERR-01 a ERR-03). |
| `www/js/proximity-engine.js` | Alta (base generada con IA) | Catálogo de categorías, evaluación de anillos de proximidad, antiduplicados y semillas contextuales | Validación de fórmulas geodésicas y pruebas de bordes (`setDuplicateRadius`, reportes resueltos). |
| `www/js/media-capture.js` | Alta (base generada con IA) | Integración `@capacitor/camera`, fallback `<input type="file">`, compresión en Canvas y estampado GPS | Auditoría de permisos cruzados cámara/galería y corrección de validación estricta por `sourceMode` (ERR-04). |
| `www/js/sync-manager.js` | Alta (base generada con IA) | Persistencia `localStorage`, cola offline/online y `processSyncQueue()` | Corrección de colisión de IDs y manejo seguro de `QuotaExceededError` (ERR-05, ERR-06). |
| `www/js/context-rules.js` | Alta (diseño y código asistido por IA) | Motor `ContextRulesEngine`, tabla de prioridad `R4 -> R3 -> R2 -> R4B -> R1` y objeto `capabilities` | Verificación de determinismo, ajuste de umbral GPS (50 m) y geocerca municipal (15 km). |
| `www/js/app.js` y `www/index.html` | Media-Alta (asistido por IA + integración iterativa) | Plantilla inicial de interfaz, enlaces de eventos, panel de reglas y simuladores | Exportación de `AlertaUrbanaApp` para pruebas, guarda `isSubmitting`, saneamiento de `dataUrl` y soporte de mapa en modo simulado (ERR-07 a ERR-09). |
| `tests/**/*.test.js` | Alta (asistido por IA) | Suites unitarias, de integración sobre `jsdom` y pruebas smoke | Ajuste de mocks de Capacitor/Storage y adición de pruebas de regresión específicas de la auditoría. |
| `android/app/src/main/AndroidManifest.xml` | Media (revisado manualmente) | Declaración base de permisos Capacitor | Verificación manual de permisos Android 13+ (`READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO`) y ausencia de `maxSdkVersion` en ubicación. |

---

## 6. Ejemplo de Código Incorrecto Sugerido por IA y Cómo Fue Corregido

### Caso 1 (Principal): Doble conteo de rechazos de permiso y pérdida de estado permanente (`www/js/geolocation.js`)

**Contexto:** Al generar el manejo de permisos de ubicación en Android con IA, se buscaba detectar cuándo el usuario rechazaba el permiso dos veces (momento en que Android deja de mostrar el diálogo del sistema). Sin embargo, el código sugerido contenía dos fallos acoplados:

#### Código incorrecto sugerido por IA (antes)

```javascript
// En checkPermissions():
const status = await window.Capacitor.Plugins.Geolocation.checkPermissions();
const locState = status.location || status.coarseLocation || 'prompt';
this.permissionState = locState; // BUG 1: sobrescribe 'denied_permanently' con 'denied'

// En requestPermissions():
this.denialCount += 1; // BUG 2: primer incremento
const isPermanent = (beforeCheck.location === 'denied' && elapsedMs < 250) || this.denialCount >= 2;
this.permissionState = isPermanent ? 'denied_permanently' : 'denied';
const classified = this.classifyError({
  code: isPermanent ? 'PERMISSION_DENIED_PERMANENTLY' : 1,
  message: '...'
});
// Dentro de classifyError() para code === 1:
// this.denialCount += 1;  <-- BUG 2: segundo incremento en el mismo rechazo
// const isPermanent = this.denialCount >= 2 || ...  <-- ¡Se volvía true en el 1er rechazo!
```

**Por qué era incorrecto:**
1. En el **primer rechazo** del usuario, `requestPermissions()` subía `denialCount` de `0` a `1` y llamaba a `classifyError({ code: 1 })`, que volvía a sumar `1` (`denialCount === 2`). El sistema marcaba erróneamente el permiso como **bloqueado permanentemente** desde el primer intento.
2. En la siguiente llamada a `checkPermissions()`, Android reportaba `'denied'` (no existe un valor `'denied_permanently'` nativo en el plugin), lo que sobrescribía `this.permissionState` y hacía perder el estado de bloqueo permanente en la UI.

#### Código corregido (después)

```javascript
// En checkPermissions():
const status = await window.Capacitor.Plugins.Geolocation.checkPermissions();
const locState = status.location || status.coarseLocation || 'prompt';
// Android sigue reportando "denied" aunque el bloqueo sea permanente: no degradar ese estado.
if (!(this.permissionState === 'denied_permanently' && locState === 'denied')) {
  this.permissionState = locState;
}

// En requestPermissions():
// classifyError suma el rechazo actual; aquí solo se evalúan rechazos previos.
const isPermanent = (beforeCheck.location === 'denied' && elapsedMs < 250) || this.denialCount >= 1;
this.permissionState = isPermanent ? 'denied_permanently' : 'denied';
const classified = this.classifyError({
  code: isPermanent ? 'PERMISSION_DENIED_PERMANENTLY' : 1,
  message: isPermanent
    ? 'Permiso de ubicación bloqueado permanentemente en Android.'
    : 'Permiso de ubicación rechazado por el usuario.'
});
```

**Validación:** Cubierto por las pruebas unitarias en `tests/unit/geolocation.test.js` y de integración en `tests/integration/report-flow.test.js` (*"un segundo rechazo se trata como permanente y ofrece abrir Ajustes"*).

---

### Caso 2 (Adicional de auditoría): Bypass de permiso de cámara en `www/js/media-capture.js`

#### Código incorrecto sugerido por IA (antes)

```javascript
const perms = await this.checkPermissions();
const neededPerm = sourceMode === 'CAMERA' ? perms.camera : perms.photos;
if (neededPerm !== 'granted') {
  const req = await this.requestPermissions();
  // BUG: req.granted es true si photos === 'granted' aunque camera === 'denied'
  if (!req.granted && sourceMode === 'CAMERA' && req.camera === 'denied') {
    throw new Error('PERMISSION_DENIED: Permiso de cámara rechazado en Android.');
  }
}
```

#### Código corregido (después)

```javascript
const perms = await this.checkPermissions();
const neededPerm = sourceMode === 'CAMERA' ? perms.camera : perms.photos;
const isPermOk = (val) => val === 'granted' || (sourceMode === 'PHOTOS' && val === 'limited');
if (!isPermOk(neededPerm)) {
  const req = await this.requestPermissions();
  const grantedPerm = sourceMode === 'CAMERA' ? req.camera : req.photos;
  if (!isPermOk(grantedPerm)) {
    throw new Error(
      sourceMode === 'CAMERA'
        ? 'PERMISSION_DENIED: Permiso de cámara rechazado en Android.'
        : 'PERMISSION_DENIED: Permiso de galería rechazado en Android.'
    );
  }
}
```

**Validación:** Cubierto por la prueba de regresión *"capturePhoto rechaza si cámara es denegada aunque galería esté concedida"* en `tests/unit/media-capture.test.js`.

---

## 7. APK Preliminar y Repositorio

- **APK preliminar compilado:** `android/app/build/outputs/apk/debug/app-debug.apk` (sincronizado con `npm run sync` y compilado con `./gradlew assembleDebug`).
- **Verificación reproducible:**
  ```bash
  npm test
  npm run sync
  cd android && ./gradlew assembleDebug
  ```
