# Diseño Unificado «Sala de Control» · Sonido Sub-Grave, Transiciones y Cero Iconografía Simple

**Fecha:** 2026-12-04  
**Rama base:** `feat/negatoscopio` (`c5bb149`)  
**Alcance:** Aplicación completa de evaluación Black Ops (Portada, Elección de Residente, Carta de Identidad, Sala de Espera, Bloqueo/Examen en Vivo, Entrada Docente y Panel Completo de la Dra. Araceli Hernández Vargas).

---

## 1. Intención y el porqué

El commit `c5bb149` estableció la atmósfera correcta de **Sala de Control** (pared de monitores desenfocada al fondo en `.nx-room`, paneles de vidrio ahumado con brillo especular, tipografía `Space Grotesk` + `Inter`/`Manrope` + `JetBrains Mono` y acentos por grado `R1–R4` más rojo clínico `#ff4458`). Sin embargo:
1. El **Panel de la Dra. Hernández** y el **Bloqueo/Examen** aún conservan el HTML de etapas anteriores debajo de reglas `!important` (textos tipo HUD militar como `USER: ACTIVE // ID-72`, reglas graduadas, ondas y espectros falsos, lluvia *Matrix*, `calot-hero.png` y decenas de emojis).
2. Persisten **figuras geométricas e iconos simples** (anillos punteados girando, miras en las esquinas, el trazo simple de costillas `NX_XRAY`, escudos SVG básicos y emojis usados como iconos).
3. Los **sonidos actuales (`bo-sfx.js`)** usan pitidos agudos (`2093 Hz`), ondas cuadradas, *glitches* digitales y *risers* de hasta `8–12 kHz` que rompen la elegancia.
4. Los cambios entre vistas internas (Portada ↔ Lista de residentes, Menú Docente ↔ Subsecciones, paso entre preguntas) ocurren por corte seco (`hidden` o reemplazo brusco de DOM) sin **transiciones coreografiadas**.

El objetivo es consolidar **una sola estética pura de Sala de Control** en el 100% de la aplicación, con diseño sonoro profundo y elegante, transiciones fluidas en cada cambio de estado y **cero iconos simples o figuras geométricas decorativas**.

---

## 2. Metas, No-Metas y Anti-Metas

### Metas
- **Misma piel y marcado limpio en toda la app:** Tanto residentes como la Dra. Hernández ven únicamente superficies de vidrio ahumado sobre `.nx-room`, tipografía limpia y jerarquía luminosa coherente.
- **Cero iconos simples y cero figuras geométricas cualesquiera:** Toda indicación visual se resuelve mediante tipografía (`Space Grotesk` + `JetBrains Mono`), siglas/monogramas sobre cristal esmerilado, puntos/barras de luz atmosférica suave y datos reales.
- **Sonido cinematográfico cálido y contenido:** Reemplazar los agudos, ondas cuadradas y *glitches* de `bo-sfx.js` por síntesis acústica filtrada en graves y medios-bajos (`≤ 650 Hz`, sub-graves `36–140 Hz`, espacio estéreo suave), cubriendo tanto portada/acceso como transiciones del panel docente y eventos del examen.
- **Transiciones fluidas en todos los flujos:** Entrada/salida suave entre etapas de Portada, entre secciones del Panel Docente, al cambiar filtros de grado y al avanzar entre preguntas del examen.
- **Corrección de consistencia multi-grado y caché de módulos:** Usar el grado real (`R1–R4`) en fichas y exportación CSV del panel docente, y unificar todos los `?v=` de módulos ES a una sola versión (`?v=20261210f`).

### No-Metas
- No cambiar el funcionamiento del backend (`/api/examen`), claves de `localStorage`/`sessionStorage`, algoritmo de orden aleatorio (`examOrderFor`), detección anti-trampa ni el parser de archivos Word (`exam-import.js`).
- No alterar las vistas de estudio antiguas de CALOT (`aprende`, `resumenes`, `puem`, `juegos`, `hgr72`) fuera del flujo de evaluación y coordinación docente.

### Anti-Metas (qué haría fallar este diseño aunque funcione técnicamente)
- **Ningún emoji en la interfaz** (ni `🛰 📊 ⏱ 🏆 🩺 🚨 ✉️ 🎛 📚`, ni `🔴 🟢 🔒 🔓 👁 🚪 🤖 🔀 ⏳ ⚠ ⛔ 📄 🗑 ✎`).
- **Ningún icono vectorial simple ni figura geométrica decorativa:** prohibidos SVGs básicos de escudos/ojos/carpetas/costillas (`NX_XRAY`, `icon('clipboard')`, `icon('trash')`), círculos punteados giratorios (`ring a/b`, `bo-ret-ring`, `bo-dentry-ring`), escuadras/miras en esquinas (`bo-dentry-hud b`, `bo-bracket-btn`), barras de ecualizador falsas (`hudSpectrum`, `hudWave`, `bo-hcard-streak`, `bo-hcard-tiles`) y lluvia *Matrix* (`bo-takeover-canvas`).
- **Ningún sonido estridente, metálico, tipo arcade o sirena aguda.**

---

## 3. Enfoques Considerados

1. **Parchear solo con más CSS (`!important`) sobre el HTML actual** *(Descartado)*: No elimina los emojis incrustados en cadenas de texto JS, ni el `R2` fijo, ni la lluvia *Matrix* en canvas, y mantiene dos sistemas peleándose en `negatoscopio.css`.
2. **Reescribir la capa de presentación de las vistas activas sobre el sistema `nx-*` + motor central de transiciones y audio sub-grave** *(Elegido)*: Mantiene intactos todos los `data-*` hooks, estados y llamadas a `/api/examen`, pero limpia de raíz el HTML de `adscrito.js`, `adscrito-dashboard.js`, `docente-entry.js`, `exam-lockdown.js`, `boot.js` y `espera.js`, consolidando `negatoscopio.css` en una sola fuente limpia.
3. **Rehacer la arquitectura SPA completa desde cero** *(Descartado)*: Riesgo innecesario sobre la sincronización en vivo con Redis/Vercel y el candado anti-trampa ya probados.

---

## 4. Diseño Detallado por Componente

### 4.1 Regla Visual Rectora (Sin Iconos ni Geometría Decorativa)
- **Monogramas e identificadores:** En lugar de avatares con anillos giratorios o iconos, cada residente y la Dra. Hernández se representan con su monograma tipográfico (`AH`, `MR`, etc.) sobre una placa de vidrio ahumado con borde luminoso suave y halo radial difuso (`filter: blur`) del color de su grado (`--g`) o estado.
- **Estados:** Se expresan con etiquetas tipográficas en `JetBrains Mono` acompañadas a lo sumo de una barra de luz de `2px` en el borde superior/izquierdo de la placa o luminiscencia suave de fondo (verde agua `#2fd39a` entregado/en línea, ámbar `#f5a524` atención/salida única, rojo `#ff4458` examen en vivo o bloqueo).
- **Visualización de datos:** Solo barras continuas de progreso real (porcentaje contestado, entregas del grupo, porcentaje de acierto por pregunta) con relleno animado suave. Se eliminan donas SVG circulares, trazos EKG decorativos, radares y espectros falsos.

### 4.2 Escenario de Fondo y Consolidación CSS (`js/fx/nx-room.js`, `styles/negatoscopio.css`)
- Retirar la exportación `NX_XRAY` (silueta simple de costillas) y limpiar sus usos en `boot.js`, `espera.js` y `exam-lockdown.js`.
- Activar `html.nx-on` en `nx-room.js` también cuando exista `.bo-lockdown` o `.bo-closed` (`body.is-exam-locked`), garantizando que la misma pared de monitores desenfocada acompañe el examen y la pantalla de entrega.
- Consolidar `styles/negatoscopio.css` eliminando las reglas muertas de «placas de rayos X» que eran pisadas abajo por «Sala de Control», dejando una sola definición coherente de superficies `.nx-film`, tipografía, botones `.nx-btn`, formularios, animaciones y estilos del panel docente y examen.

### 4.3 Portada, Credencial y Sala de Espera (`js/fx/boot.js`, `js/views/espera.js`)
- **Portada (`boot.js`):** Conservar la disposición limpia actual de `nx-portal`. En el sello `AH` de la Dra. Hernández y en la carta de confirmación `nx-idcard`, sustituir los anillos giratorios (`nx-seal::before`, `.ring`, `.ring.a`) y `NX_XRAY` por un **resplandor atmosférico suave sobre vidrio esmerilado** y un destello especular limpio al abrirse.
- **Transición Portada ↔ Lista de Residentes:** En lugar de conmutar `hidden` en seco entre `[data-grades-stage]` y `[data-roster-stage]`, aplicar una transición coordinada de salida (`opacity + blur(8px) + translateY`) de `220 ms` seguida de la entrada escalonada (`nx-rv`) de la nueva etapa.
- **Sala de Espera (`espera.js`):** Sustituir `.nx-core` con 3 anillos giratorios, `NX_XRAY` y el SVG `.nx-ekg` por un **monolito/panel central de vidrio ahumado con halo respirando en el color del grado (`--g`)**, las iniciales grandes en `Space Grotesk` peso ligero, nombre completo, frase de sincronización con fundido suave (sin cursor parpadeante tipo terminal) y una **línea fina de pulso luminoso horizontal** sobre el bloque de hora y tiempo en espera.

### 4.4 Entrada Cinematográfica y Panel Completo de la Dra. Hernández (`js/fx/docente-entry.js`, `js/views/adscrito.js`, `js/views/adscrito-dashboard.js`)
- **Entrada (`docente-entry.js`):**
  - Eliminar la cuadrícula `.bo-dentry-grid`, las 4 escuadras de mira `.bo-dentry-hud` (`NIVEL 5 · COORDINACIÓN`) y los 3 anillos `.bo-dentry-ring`.
  - Mantener la pared de monitores desenfocada encendiéndose suavemente al fondo, el barrido horizontal de luz blanca/carmesí, las barras cinemascope superior e inferior que se abren al final, el monograma `AH` emergiendo sobre cristal translúcido y la revelación limpia de *Coordinación Docente · Cirugía General HGR 72 — Dra. Araceli Hernández* con pastillas tipográficas (`41 Residentes · R1–R4 · Control de Evaluación`).
- **Cabecera unificada en todas las vistas del panel (`adscrito.js`):**
  - Eliminar `.bo-hud` (`USER: ACTIVE // ID-72`, `MANDO // COR. DOCENTE`, `.bo-hud-ruler`, `.bo-hud-flare`, `hudWave`, `hudSpectrum`, `hudEkg`, `hudSpark`) y eliminar también `.wing-hero` de las subsecciones.
  - Usar una **única cabecera `.nx-doc-head`** presente tanto en `inicio` (versión amplia con 4 tarjetas KPI limpias de vidrio ahumado: *Conectados*, *Residentes en filtro*, *Estado de sesión*, *Bloqueados*) como en cualquier subsección (versión compacta con navegación integrada `← Menú principal`, selector rápido de las demás secciones y filtro `Todos · R1–R4`).
- **Menú principal en 3 pasos (`Preparar · En vivo · Resultados`):**
  - Mantener los 3 grupos claros (`01 Preparar`, `02 En vivo`, `03 Resultados`) y las mismas 8 secciones funcionales (`consola`, `mensajes`, `panorama`, `progreso`, `vigilancia`, `perfiles`, `stats`, `ranking`), pero cada tarjeta `.nx-mcard` es vidrio ahumado puro sin emoji, sin círculo de icono y sin barras de ecualizador falsas: lleva línea superior luminosa de acento, título limpio, descripción breve, **dato real en grande** y barra fina de proporción real cuando aplica.
  - Retirar la tarjeta vieja `📚 Tratado de Cirugía General y Schwartz` con emoji; dejar únicamente una nota editorial discreta en texto limpio al pie de la ficha de respuestas donde está el botón `Ver en la app`.
- **Subsecciones internas limpias y sin emojis (`adscrito.js` + `adscrito-dashboard.js`):**
  - Retirar todos los emojis en botones, etiquetas de estado, alertas, selector de archivo Word, mensajes y vigilancia (`Entregado`, `En examen`, `Bloqueado`, `Sin entrar`, `Autorizar desbloqueo`, `Guardar examen`, `Enviar alerta`, etc.).
  - En `adscrito-dashboard.js`, reemplazar los gráficos circulares (`donut` SVG) por tarjetas de vidrio ahumado con cifra grande en `Space Grotesk` y barra horizontal luminosa suave, conservando intactos la matriz en vivo residente × pregunta (con marcas tipográficas limpias), el desglose de respuestas por pregunta, el podio/ranking y la línea de tiempo de salidas.
  - **Corrección multi-grado:** En `rosterCardHTML` mostrar `${r.grade} · #${r.num}` en lugar de `EXP · R2-01`, y en `downloadCSV` exportar `r.grade || 'R2'` y nombrar el archivo según el filtro/grado evaluado.

### 4.5 Bloqueo, Examen y Entrega del Residente (`js/fx/exam-lockdown.js`, `js/fx/exam-review.js`)
- **Secuencia previa al examen unificada *(Propuesta del diseñador)*:** Sustituir las 3 fases heredadas de ~25 s (`runPrelock` de 10.5 s pensada para la antigua voz de CALOT + `startTakeover` de 8 s con lluvia *Matrix* + `runEvalPhase` de 6.5 s con alarmas de `1400 Hz` y pistas MP3 sueltas) por **una sola secuencia fluida en 2 tiempos (~7 s en total)** sobre `.nx-room` y vidrio ahumado:
  1. **Sello remoto (~2.5 s):** Cortinas ópticas oscuras, barrido horizontal de luz, monograma del residente y aviso de intervención de la Dra. Araceli Hernández Vargas.
  2. **Pliego de reglas y arranque (~4.5 s):** Reglas numeradas tipográficamente (`01`–`04`, cero emojis ni escudos SVG) y barra limpia de cuenta regresiva hacia la Pregunta 1.
  - Todo el audio de evaluación pasa exclusivamente por `bo-sfx.js` (sub-grave filtrado `≤ 650 Hz`, respetando silencio), retirando el subsistema `examBed` de MP3 estridentes y los pitidos de `playUiSfx` dentro de `exam-lockdown.js`.
- **Transición entre reactivos:** Deslizamiento/fundido óptico corto (`220 ms`) al avanzar, retroceder o saltar desde el mapa de preguntas, y eliminación del botón con círculo simple en «Marcar para revisar» (queda etiqueta tipográfica limpia).
- **Entrega y repaso personalizado sin romper vistas antiguas *(Propuesta del diseñador)*:**
  - En `finishAndEvaluate` (`exam-lockdown.js`), dejar de invocar `playCalotEvaluation` (`eval-cinematic.js` se conserva intacto para no afectar `juegos.js` ni `puem.js`, pero ya no interviene en el examen Black Ops donde metía lluvia *Matrix*, 3 anillos punteados y MP3 sin respetar silencio).
  - En su lugar, ejecutar una **revelación propia de Sala de Control (~3.2 s)** en vidrio ahumado con conteo animado del porcentaje de aciertos + acorde sub-grave de cierre en `bo-sfx.js`, pasando con transición suave a `.bo-closed` (sin el SVG geométrico de `.bo-closed-seal`).
  - Limpiar `js/fx/exam-review.js` y sus estilos en `negatoscopio.css` para retirar todos los emojis (`🎯`, `📖`, `📕`) y vestir las tarjetas de repaso y el lector de temas (`.bo-reader`, `.bo-myerrors`) con el mismo vidrio ahumado `.nx-film`.

### 4.6 Sistema de Transiciones (`js/fx/nx-transition.js`)
- Módulo ligero reutilizable `nxTransition(container, renderFn, opts)`:
  - Ejecuta salida rápida (`160 ms`: atenúa y desenfoca suavemente el bloque saliente) + barrido sutil de reflejo en vidrio + entrada escalonada (`nx-rv`) del nuevo contenido, respetando `prefers-reduced-motion` y **sin ejecutarse durante los refrescos automáticos de polling cada 3 s** (solo cuando el usuario cambia de sección, de grado o de pregunta).

### 4.7 Diseño Sonoro Sub-Grave «Sala de Control» (`js/fx/bo-sfx.js`)
- Rediseñar `bo-sfx.js` manteniendo su `AudioContext` independiente con compresor suave y compatibilidad con todos los nombres actuales (`hover`, `grade`, `back`, `pick`, `reveal`, `confirm`, `cancel`, `docenteOpen`, `denied`, `granted`) más nuevas señales para el panel y transiciones (`tab`, `launch`, `unlock`, `alertSoft`):
  - **Prohibición de agudos estridentes:** Ningún oscilador cuadrado (`square`), ningún sample `glitch`, ningún ruido `highpass` de `6–12 kHz` ni tonos de `2 kHz`. Todo pasa por filtros paso-bajo suaves (`180–680 Hz`) con envolventes redondeadas y bus estéreo corto de sala oscura:
    - `hover`: micro-pulso táctil grave (`130 → 64 Hz`, `36 ms`, ganancia muy sutil `0.028`).
    - `tab` / `grade` / `back`: soplo de aire grave filtrado (`180–520 Hz`) + pulso cálido de cristal (`96 → 44 Hz`).
    - `pick`: pulso magnético suave ascendente (`72 → 128 Hz`, seno/triángulo filtrado a `420 Hz`).
    - `reveal(grade)` y `confirm`: golpe profundo sub-grave (`98 → 36 Hz` + capa suave de `impacto-st.mp3` pasada por `lowpass 420 Hz`) con intervalo armónico cálido grave en octava baja (`MIDI 45–64`, `≤ 520 Hz`).
    - `docenteOpen` y `granted`: barrido grave cinematográfico limpio + acorde profundo de Sala de Control (`Re2–La2–Mi3` filtrado suave a `540 Hz` con caída larga y cálida, cero `glitch`).
    - `denied` / `alertSoft`: doble pulso grave amortiguado (`146 Hz → 110 Hz`, triángulo filtrado a `380 Hz`).
    - `unlock`: intervalo ascendente cálido (`Sol2 → Re3`, seno puro con cola espacial suave).
    - `launch`: sello sub-grave profundo (`92 → 34 Hz`) al iniciar el examen desde la consola.
  - Respetar en todo momento el estado de silencio (`audio.js`) y asegurar que en el dispositivo de la Dra. Hernández solo suenen sus interacciones directas de consola/entrada (nunca sonidos de examen de residentes).

### 4.8 Unificación de Versiones de Módulos (`?v=20261210f`) y Limpieza
- Actualizar de manera uniforme el parámetro `?v=20261210f` en `index.html` y en **todos** los `import` internos de `perfil.js`, `boot.js`, `nx-room.js`, `nx-transition.js`, `bo-sfx.js`, `docente-entry.js`, `exam-lockdown.js`, `exam-review.js`, `portada.js`, `espera.js`, `adscrito.js` y `adscrito-dashboard.js` para evitar instancias duplicadas en memoria.
- Agregar `docs/superpowers` a `.vercelignore`.

---

## 5. Decisiones que quedan al implementador
- Valores exactos de curvas `cubic-bezier` y tiempos finos entre `160 ms` y `420 ms` mientras se sientan inmediatos y respeten `prefers-reduced-motion`.
- Organización interna de selectores dentro de `styles/negatoscopio.css` siempre que no queden bloques duplicados ni selectores huérfanos.
