# Cómo la Inteligencia Artificial Ayudó a Diseñar las Reglas de Contexto

## 1. Propósito del uso de la IA

Para implementar el comportamiento adaptable al contexto en **AlertaUrbana**, se utilizó un asistente de Inteligencia Artificial como apoyo en el análisis del dominio, el diseño formal del motor de reglas, la detección de casos borde y la generación de pruebas automatizadas.

## 2. Aportes clave de la IA durante el diseño

1. **Identificación de variables de contexto relevantes al proyecto real:**
   Al analizar la arquitectura existente de AlertaUrbana (`geolocation.js`, `sync-manager.js`, `media-capture.js`), la IA propuso aprovechar los sensores ya disponibles en la app en lugar de inventar variables desconectadas. Además de las dos variables base (**zona geográfica** y **conexión a Internet**), sugirió incorporar una tercera variable crítica para aplicaciones móviles en campo: la **precisión del GPS (`accuracy`)**.

2. **Detección de casos borde y prevención de conflictos entre reglas:**
   Inicialmente, combinar múltiples condiciones (zona, red y precisión) puede producir ambigüedades (por ejemplo: *¿qué ocurre si el usuario está fuera de zona pero sí tiene Internet?* o *¿qué pasa si no hay red pero intenta grabar video pesado?*). La IA ayudó a estructurar un **orden de prioridad determinista** (`Sin GPS -> Fuera de zona -> Sin Internet -> Baja precisión -> Modo completo`) y a deshabilitar la captura de video en modo offline para evitar exceder la cuota de `localStorage`.

3. **Separación de responsabilidades (arquitectura limpia):**
   En lugar de dispersar condicionales `if/else` por toda la interfaz, la IA propuso encapsular la lógica en un módulo puro e independiente (`www/js/context-rules.js`) que recibe las variables de contexto y devuelve un objeto de capacidades (`capabilities`). Esto facilitó conectar las reglas con `app.js` y `index.html` sin romper las 88 pruebas existentes del proyecto.

4. **Diseño del diagrama de decisión y pruebas verificables:**
   La IA generó la tabla de verdad, el diagrama de flujo en formato Mermaid y los cuatro escenarios de prueba automatizados (unitarios y de integración sobre DOM), además de un simulador interactivo dentro de la pestaña **Sistema** para demostrar cada regla en vivo sin necesidad de desplazarse físicamente fuera de la ciudad.

## 3. Conclusión

La colaboración con la IA aceleró la transición desde una idea general (*"cambiar el comportamiento según el contexto"*) hasta un sistema completo, trazable y verificable: con reglas sin contradicciones, protección ante fallos reales de dispositivos móviles y evidencia reproducible mediante pruebas automatizadas.
