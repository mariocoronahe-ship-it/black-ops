# Sala de Control Unificada · Plan de Implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dejar toda la evaluación Black Ops (portada → examen → panel de la Dra. Hernández) con una sola estética «Sala de control», sonido sub-grave cálido, transiciones coreografiadas y cero emojis/iconos simples/figuras geométricas decorativas.

**Architecture:** SPA estática con ES modules nativos (sin build). Se reescribe solo la capa de presentación de las vistas de evaluación manteniendo todos los hooks `data-*`, estados y llamadas a `/api/examen`. Un guardián (`scripts/check-sala-control.mjs`) actúa como prueba automática: falla mientras queden emojis, patrones prohibidos o versiones `?v=` desfasadas.

**Tech Stack:** HTML/CSS/JS vanilla, Web Audio API, GSAP disponible en `vendor/` (opcional), Node ≥ 18 solo para el guardián y `node --check`.

**Spec:** `docs/superpowers/specs/2026-12-04-sala-de-control-unificada-design.md`

## Global Constraints
- Rama de trabajo: `feat/negatoscopio` (base `c5bb149`).
- Versión única de caché en todo lo tocado: `?v=20261210d`.
- Sonido: nada de `type: 'square'`, samples `glitch`, ruido `highpass`, ni tonos > 650 Hz sin paso-bajo; cuerpo sub-grave 36–140 Hz. Siempre respetar `getAudioState().muted`.
- Cero emojis y cero figuras decorativas (anillos giratorios, miras/escuadras, `NX_XRAY`, EKG, donas SVG, espectros falsos, canvas Matrix, `calot-hero.png`) en: `boot.js`, `espera.js`, `docente-entry.js`, `adscrito.js`, `adscrito-dashboard.js`, `exam-lockdown.js`, `exam-review.js`, `negatoscopio.css`.
- No tocar: `/api/*`, claves de storage, `examOrderFor`, detección anti-trampa, `exam-import.js`, `eval-cinematic.js`, vistas de estudio (`aprende`, `resumenes`, `puem`, `juegos`, `hgr72`).
- Transiciones: 160–420 ms, respetan `prefers-reduced-motion`, nunca se disparan en el refresco automático (polling 3 s).
- Copia de interfaz en español, sentence case, sin `→` decorativo añadido en botones nuevos.

## Review Focus
- **Polling del panel cada 3 s:** la vista no debe parpadear ni re-ejecutar transiciones/escalonados; solo al cambiar sección, grado o pregunta. → prueba manual en Task 7, paso de verificación.
- **Silencio global activado:** ningún cue nuevo suena con mute (incluye revelación de calificación). → assert en guardián (Task 1) de que `bo-sfx.js` consulta `muted()` en `boSfx`.
- **Dispositivo de la Dra. (`isDocenteSilentDevice`)**: no debe sonar audio del examen de residentes al usar "Ver examen en vivo". → verificación manual Task 8.
- **Filtro por grado R1/R3/R4:** fichas y CSV deben mostrar el grado real, no `R2`. → assert de guardián (Task 1) sobre ausencia de `'R2',` literal en `downloadCSV` y `EXP · R2-`.
- **Reanudar examen tras recarga (`resuming`)**: con la nueva secuencia de 2 tiempos, un residente que recarga debe ir directo a su pregunta sin repetir la intro. → verificación manual Task 8.

---

### Task 1: Guardián de estética (prueba automática)

**Files:**
- Create: `scripts/check-sala-control.mjs`

**Interfaces:**
- Produces: `node scripts/check-sala-control.mjs` → exit 0 si todo pasa; exit 1 listando `archivo:línea · regla`.

- [ ] **Step 1: Escribir el guardián** con estas reglas sobre los 8 archivos de Global Constraints:
  - Emoji: regex `/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{23F0}-\u{23FF}]/u` (excluir `·`, `—`, `→`, `←`, `✓` solo si está dentro de `aria-label`… no: prohibir también `✓ ✗ ⚠ ⛔ ⏻ ⚑ ◆ ★`).
  - Patrones prohibidos: `NX_XRAY`, `bo-takeover-canvas`, `calot-hero.png`, `bo-ret-ring`, `bo-dentry-ring`, `bo-dentry-hud`, `hudSpectrum(`, `hudWave(`, `hudEkg(`, `hudSpark(`, `bo-hcard-streak`, `bo-hcard-tiles`, `ID-72`, `EXP · R2-`, `function donut(`, `playCalotEvaluation(`, `icon('`.
  - En `bo-sfx.js`: prohibir `'square'`, `'glitch'`, `highpass`; exigir que `boSfx` contenga `muted()`.
  - En `adscrito.js` `downloadCSV`: prohibir la línea literal `'R2',`.
  - Versiones: todo `import ... ?v=` y `<link|script ... ?v=` en `index.html` y en `js/` que apunte a los 12 módulos del spec §4.8 debe ser `?v=20261210d`.
  - `node --check` de cada `.js` tocado (spawn).
- [ ] **Step 2: Ejecutar y confirmar que falla**
  Run: `node scripts/check-sala-control.mjs`
  Expected: FAIL con decenas de hallazgos (emojis en `adscrito.js`, `NX_XRAY`, `'square'` en `bo-sfx.js`, versiones mixtas).
- [ ] **Step 3: Commit** `git add scripts/check-sala-control.mjs && git commit -m "test(black-ops): guardián de estética Sala de control"`

### Task 2: Sonido sub-grave «Sala de control»

**Files:**
- Modify: `js/fx/bo-sfx.js` (CUES completas, helpers `tone`/`noise`/`sample`)

**Interfaces:**
- Produces: `boSfx(kind, arg)` con kinds existentes `hover, grade, back, pick, reveal(grade), confirm, cancel, docenteOpen, denied, granted` + nuevos `tab, launch, unlock, alertSoft, lockSeal, examStep, scoreReveal(pct)`.
- Produces: `boSfxAllowed()` → `false` cuando `isDocenteSilentDevice()` y el cue es de examen (`lockSeal, examStep, scoreReveal`).

- [ ] **Step 1:** Añadir un bus de sala (2 delays 0.19/0.27 s, feedback 0.26, lowpass 900 Hz) y paso-bajo por defecto 650 Hz en `tone`; `noise` solo `lowpass`/`bandpass` ≤ 900 Hz; samples MP3 siempre con `cutoff ≤ 420`.
- [ ] **Step 2:** Reescribir cues con los valores del spec §4.7 (hover 130→64 Hz 36 ms gain 0.028; tab/grade/back aire 180–520 Hz + 96→44 Hz; pick 72→128 Hz lp 420; reveal/confirm 98→36 Hz + `impacto` lp 420 + intervalo MIDI 45–64; docenteOpen/granted acorde Re2–La2–Mi3 lp 540; denied/alertSoft 146→110 Hz triángulo lp 380; unlock Sol2→Re3 seno; launch/lockSeal 92→34 Hz; examStep soplo 40 ms gain 0.03; scoreReveal(pct) acorde mayor grave si pct ≥ 80, menor si < 60).
- [ ] **Step 3:** Run `node scripts/check-sala-control.mjs` → reglas de `bo-sfx.js` en verde (el resto sigue fallando).
- [ ] **Step 4: Commit** `feat(black-ops): sonido sub-grave Sala de control`

### Task 3: Motor de transiciones

**Files:**
- Create: `js/fx/nx-transition.js`
- Modify: `styles/negatoscopio.css` (bloque `/* Transiciones */`)

**Interfaces:**
- Produces: `nxSwap(outEl, inEl, { sound = 'tab' } = {}) → Promise<void>` (oculta `outEl` con clase `nx-leave` 160 ms, muestra `inEl` y aplica `nx-enter` con escalonado `--i` en hijos `[data-nx-stagger]`).
- Produces: `nxTransition(container, renderFn, { sound, key }) → Promise<void>` (no anima si `key` no cambió desde la última llamada — evita animar en polling).
- Produces: clases CSS `.nx-leave`, `.nx-enter`, `.nx-sheen` (barrido de reflejo 420 ms) y `@media (prefers-reduced-motion)` que las anula.

- [ ] **Step 1:** Implementar ambos helpers; `nxTransition` guarda `container.dataset.nxKey`.
- [ ] **Step 2:** `node --check js/fx/nx-transition.js` → sin errores.
- [ ] **Step 3: Commit** `feat(black-ops): motor de transiciones nx`

### Task 4: Sala de fondo y CSS consolidado

**Files:**
- Modify: `js/fx/nx-room.js` (quitar `NX_XRAY`; `sync()` también activa `nx-on` si `document.body.classList.contains('is-exam-locked')` o existe `.bo-closed`)
- Modify: `styles/negatoscopio.css` (borrar el bloque «placas de rayos X» líneas 1–604 que queda pisado; dejar una sola definición de tokens, `.nx-room`, `.nx-film`, botones, inputs, chips, monograma `.nx-mono`, `.nx-halo`)

**Interfaces:**
- Produces: clases `.nx-mono` (monograma tipográfico sobre vidrio) y `.nx-halo` (resplandor difuso `filter: blur(28px)` con `--g`) usadas en Tasks 5–8.
- Consumes: `nx-transition` CSS de Task 3.

- [ ] **Step 1:** Reescribir el CSS consolidado sin `!important` donde no sea necesario contra estilos heredados (`adscrito.css`, `blackops-portal.css`).
- [ ] **Step 2:** Servir local `python3 -m http.server 5173` y abrir `#/portada`: fondo de monitores visible, sin regresiones de color.
- [ ] **Step 3: Commit** `refactor(black-ops): sala y CSS Sala de control consolidados`

### Task 5: Portada, credencial y sala de espera

**Files:**
- Modify: `js/fx/boot.js` (`renderBootPortadaHTML`, `renderRevealCardHTML`, `wireBootPortada` cambio de etapa)
- Modify: `js/views/espera.js` (`render`, `mount`)

**Interfaces:**
- Consumes: `nxSwap` (Task 3), `.nx-mono/.nx-halo` (Task 4), `boSfx('grade'|'back'|'pick'|'reveal'|'confirm')` (Task 2).

- [ ] **Step 1:** Sello `AH` y credencial: reemplazar anillos y `NX_XRAY` por `.nx-mono` + `.nx-halo`.
- [ ] **Step 2:** Grados ↔ lista: sustituir el `hidden` seco por `nxSwap(gradesStage, rosterStage)` y su inverso en `data-grade-back`.
- [ ] **Step 3:** Espera: quitar `.nx-core` con anillos, `NX_XRAY`, `.nx-ekg` y cursor de terminal; poner panel central con `.nx-halo` respirando, iniciales grandes, frase con fundido (reusar `LINES`) y línea fina de pulso luminoso sobre el bloque de hora. Estado `is-armed` cambia halo a rojo.
- [ ] **Step 4:** Probar en navegador: R2 → elegir residente → «Soy yo» → espera. Transiciones visibles, sin figuras.
- [ ] **Step 5: Commit** `feat(black-ops): portada y espera sin figuras, con transiciones`

### Task 6: Entrada de la Dra. Hernández

**Files:**
- Modify: `js/fx/docente-entry.js`

- [ ] **Step 1:** Quitar `.bo-dentry-grid`, `.bo-dentry-hud`, `.bo-dentry-ring` y su CSS; conservar monitores, barrido, barras cinemascope, monograma sobre vidrio y pastillas tipográficas; `boSfx('granted')` del nuevo paquete.
- [ ] **Step 2:** Probar desde portada con clave; omitir con toque funciona.
- [ ] **Step 3: Commit** `feat(black-ops): entrada docente limpia`

### Task 7: Panel completo de la Dra.

**Files:**
- Modify: `js/views/adscrito.js` (`hudHeroHTML`→`docHeadHTML(rows, ex, { compact })`, `menuHTML`, `secHeadHTML` eliminado, `stateBadgeHTML`, `browserChipHTML`, `antiCheatHTML`, `rosterCardHTML`, `panoramaHTML`, `messagesHTML`, `customExamCardHTML`, `importEditorHTML`, `vigilanceSummaryHTML`, consola, `downloadCSV`, `tratadoCardHTML` → nota de texto, `render`, `mount`)
- Modify: `js/views/adscrito-dashboard.js` (`donut` → `meterCardHTML(label, pct, sub, status)`; marcas tipográficas en matriz)
- Modify: `styles/negatoscopio.css` (bloque panel: `.nx-doc-head`, `.nx-mcard`, `.nx-meter`)

**Interfaces:**
- Consumes: `nxTransition(root, …, { key: sec + gradeFilter })` (Task 3), `boSfx('tab'|'launch'|'unlock'|'alertSoft')` (Task 2).
- Produces: `SECTIONS` sin campo `ico`.

- [ ] **Step 1:** Cabecera única `docHeadHTML` (amplia en `inicio`, compacta en subsecciones con `← Menú principal`, selector de secciones y filtro `Todos · R1–R4`). Borrar `hudMeter/hudSpark/hudEkg/hudWave/hudSpectrum`.
- [ ] **Step 2:** Menú `.nx-mcard`: línea superior de acento, título, descripción, dato real grande, barra de proporción real; sin emoji ni viz falsa.
- [ ] **Step 3:** Quitar todos los emojis de textos/botones/badges/toasts; `rosterCardHTML` muestra `${r.grade} · #${r.num}`; `downloadCSV` usa `r.grade` y nombra el archivo con `gradeFilter`.
- [ ] **Step 4:** Dashboard: `meterCardHTML` en lugar de `donut`; ✓/✗ de la matriz → etiquetas `Bien`/`Mal`/`—` con color de fondo.
- [ ] **Step 5:** Transición solo al cambiar `sec` o `gradeFilter` (polling no anima).
- [ ] **Step 6:** `node scripts/check-sala-control.mjs` → reglas de `adscrito*.js` en verde. Navegador: abrir cada una de las 8 secciones, cambiar grado, esperar 10 s sin parpadeo.
- [ ] **Step 7: Commit** `feat(black-ops): panel docente Sala de control sin emojis`

### Task 8: Examen, entrega y repaso

**Files:**
- Modify: `js/fx/exam-lockdown.js` (`launchLockdownOverlay`, sustituir `runPrelock`+takeover+`runEvalPhase` por `runLockIntro(root, exam, p, timers)`; borrar canvas Matrix, `makeSfxAudio`, `playSynthTakeoverAudio`, `examBed*`, `synthBlip`, `collectLockPieces`; `playUiSfx` → `boSfx`; cambio de pregunta con `nxSwap`; `finishAndEvaluate` sin `playCalotEvaluation` → `showScoreReveal(pct, onDone)`; `showClosedScreen` sin `.bo-closed-seal` SVG)
- Modify: `js/fx/exam-review.js` (sin emojis)
- Modify: `styles/negatoscopio.css` (bloque examen, `.nx-lock-intro`, `.nx-score`, repaso `.bo-review*`, `.bo-reader`, `.bo-myerrors` en vidrio)

**Interfaces:**
- Consumes: `boSfx('lockSeal'|'examStep'|'alertSoft'|'scoreReveal')`, `nxSwap`.
- Produces: `runLockIntro(...) → Promise<void>` (~2.5 s sello + ~4.5 s reglas `01–04` con barra; resuelve inmediatamente si `resuming`).

- [ ] **Step 1:** Implementar `runLockIntro` y conectarlo; borrar el código muerto listado.
- [ ] **Step 2:** Transición entre preguntas y botón «Marcar para revisar» tipográfico.
- [ ] **Step 3:** `showScoreReveal` (~3.2 s, conteo animado del %) → `showClosedScreen`.
- [ ] **Step 4:** Limpiar `exam-review.js`.
- [ ] **Step 5:** Navegador (Vercel preview o local con API mock): lanzar examen R2 desde el panel en una pestaña y entrar como residente en otra; recargar a mitad (debe saltar intro); entregar; ver repaso. Verificar que la pestaña docente no suena.
- [ ] **Step 6: Commit** `feat(black-ops): examen y entrega Sala de control`

### Task 9: Versiones, despliegue y cierre

**Files:**
- Modify: `index.html`, todos los imports listados en spec §4.8, `.vercelignore` (+`docs/superpowers`)

- [ ] **Step 1:** Unificar `?v=20261210d`.
- [ ] **Step 2:** Run `node scripts/check-sala-control.mjs` → Expected: `OK · 0 hallazgos`, exit 0.
- [ ] **Step 3:** Recorrido completo en navegador (portada → espera → examen → entrega; entrada docente → 8 secciones) en escritorio y 390 px.
- [ ] **Step 4: Commit** `chore(black-ops): versión única 20261210d`
