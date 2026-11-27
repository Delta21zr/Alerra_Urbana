# AlertaUrbana

App móvil híbrida (Capacitor 8 + HTML/Tailwind/JS modular) de reporte ciudadano georreferenciado: GPS real, detección de duplicados por proximidad, captura de foto/video con sello GPS, motor de reglas dependientes del contexto y cola de sincronización offline.

## Desarrollo y Pruebas

```bash
npm install
npm test               # ejecuta las 101 pruebas (unitarias, integración y smoke)
npm run serve          # web en http://localhost:3000
npm run sync           # sincroniza www/ hacia Android
npm run open:android   # abre el proyecto en Android Studio
```

Para compilar el APK preliminar de depuración desde terminal:

```bash
npm run sync
cd android && ./gradlew assembleDebug
# Salida: android/app/build/outputs/apk/debug/app-debug.apk
```

## Estructura

- `www/js/geolocation.js`: permisos, GPS real, clasificación de errores y cálculo geodésico (Haversine/rumbo)
- `www/js/proximity-engine.js`: distancia, anillos de proximidad y detector antiduplicados
- `www/js/media-capture.js`: foto y video con compresión y sello GPS
- `www/js/sync-manager.js`: persistencia local y cola de sincronización offline/online
- `www/js/context-rules.js`: motor de reglas dependientes del contexto (zona, red y precisión GPS)
- `www/js/app.js`: controlador principal de la interfaz
- `tests/`: pruebas unitarias (`unit/`), de integración (`integration/`) y smoke (`smoke/`)
- `docs/auditoria-integracion-final.md`: informe de integración final, pruebas, auditoría de errores y código generado con IA
- `docs/reglas-de-contexto.md`: especificación y diagrama de reglas dependientes del contexto
