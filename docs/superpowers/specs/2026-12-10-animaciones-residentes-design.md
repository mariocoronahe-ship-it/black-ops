# Diseño: Animaciones Cinemáticas para Residentes (Black Ops / Anfiteatro)

**Fecha:** 2026-12-10  
**Alcance:** 3 momentos clave del flujo del residente (Entrada, Inicio de examen y Cierre/Calificación) + silencio total de audio para residentes.

---

## 1. Intención y Criterios
- Elevar las 3 transiciones del residente a una experiencia **cinemática, llamativa y espectacular** (estilo tráiler/cine, no atada obligatoriamente a metáforas quirúrgicas).
- Incluir **temblor físico de pantalla (*camera shake*)** en los impactos clave, ondas de choque y partículas en `<canvas>` 2D ligero a 60 fps en celulares.
- **Audio en residentes: silencio total (Opción A).** Cero ruido en el salón; el impacto recae 100% en lo visual + vibración háptica sutil (`navigator.vibrate`). El audio de la consola docente (`entrance`, etc.) no se toca.
- Compatible con **Modo Claro**, **Negro OLED** (`anf-dark`), los 4 colores de grado (`R1`–`R4`) y `prefers-reduced-motion: reduce`.
- No alterar la lógica anti-trampa (`exam-guard.js`), el servidor (`/api/examen`) ni el orden aleatorio de reactivos.

---

## 2. Enfoque Técnico Elegido
- **Módulo dedicado:** `js/fx/resident-cine.js` + `styles/resident-cine.css` (cargado desde `index.html`).
- **Motor:** GSAP (ya incluido en `vendor/gsap.min.js`, con fallback limpio a Web Animations API si GSAP aún no carga) + `<canvas>` 2D efímero para partículas, ondas de choque y rayos de luz.
- **Integración mínima en archivos existentes:**
  1. `js/fx/bo-sfx.js`: silenciar todos los cues de residente (`residentCues` y `pick`/`reveal`/`confirm`/`cancel`/`grade`/`back`/`hover` cuando no es docente) para garantizar silencio total en dispositivos de residentes.
  2. `js/fx/boot.js`: reemplazar el corte seco de 650 ms en `confirmResident()` por `playResidentEntrance(prof, go)` (~2.4 s).
  3. `js/views/espera.js`: añadir fondo ambiental ligero de partículas en la sala de espera para dar continuidad con la entrada.
  4. `js/fx/exam-lockdown.js`:
     - Reemplazar `runLockIntro()` por `playExamLaunchCine()` (~5.5 s: onda de choque + *shake* + franjas *letterbox* + sello con peso físico + reglas en cascada + conteo gigante `3 · 2 · 1` con *shake* creciente).
     - Mejorar `showScoreReveal()` (~8 s: remolino de partículas en tensión + anillo multicapa + apagón breve + **golpe con *shake* fuerte** y ambientación diferenciada para `≥90%`, `60–89%` y `<60%`).
     - Mejorar `showClosedScreen()` con caída de sello `SESIÓN CERRADA` + micro-temblor al entrar.

---

## 3. Coreografía y Tiempos

| Momento | Duración | Hitos visuales y *shake* |
|---|---|---|
| **1. Entrada** (`confirmResident` → `#/espera`) | ~2.4 s | Destello diagonal en credencial → partículas convergen en la gema del grado → implosión + explosión radial con **micro-shake** + nombre expandiéndose → apertura de iris revelando la sala de espera. |
| **2. Inicio de examen** (`runLockIntro` → P1) | ~5.5 s | Onda de choque + **shake** + viñeta → franjas *letterbox* + caída del sello de grado con peso físico (**shake**) → 4 reglas en cascada → conteo gigante **`3 · 2 · 1`** con **micro-shake creciente** → destello que revela Pregunta 1. |
| **3. Fin y calificación** (`showScoreReveal` → `showClosedScreen`) | ~8 s + cierre | Remolino de partículas hacia el centro + anillo multicapa acelerando + cifras borrosas → apagón total (0.45 s) → **EL GOLPE (shake fuerte + onda + partículas en canvas)** diferenciado por nota (`≥90%` dorado/rayos, `60–89%` onda limpia del grado, `<60%` golpe denso vino/ceniza) → al pulsar *Continuar*, cae el timbre `SESIÓN CERRADA` con micro-shake. |

---

## 4. Verificación
- Probar en navegador (vista móvil y escritorio, Modo Claro y Negro OLED) los 3 flujos completos:
  1. Selección de residente → confirmación → entrada a `#/espera`.
  2. Previsualización/lanzamiento de examen → intro cinemática → transición a Pregunta 1.
  3. Entrega de examen → revelación de calificación (probando los 3 rangos: ≥90%, 60–89%, <60%) → pantalla `SESIÓN CERRADA`.
- Verificar que `prefers-reduced-motion: reduce` salte las animaciones pesadas sin bloquear el examen.
- Verificar en consola que no haya errores JS y que `boSfx` no emita audio en modo residente.
