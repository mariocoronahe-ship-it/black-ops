/* Anfiteatro · Bloqueos básicos del examen (copiar, pegar, menú, arrastrar, imprimir, atajos).

   Lo que SÍ hace, mientras el examen está en curso:
   · Cancela copiar, cortar y pegar, el menú del clic derecho o del toque largo, seleccionar texto,
     arrastrar imágenes y soltar archivos.
   · Cancela atajos de teclado de copiar, pegar, buscar, imprimir, guardar, ver código y herramientas
     de desarrollo (Ctrl/⌘ + C V X A F P U S K, F12, Ctrl/⌘ + Mayús + I J C).
   · Si alguien intenta imprimir, la hoja sale en blanco (el estilo de impresión oculta el examen).

   Lo que NO puede hacer un navegador, y por eso no se intenta:
   · Impedir capturas o grabación de pantalla del sistema, ni otra cámara apuntando al celular.
   · Impedir que el sistema abra Gemini, Siri, Círculo para buscar o el lector de pantalla.
     Eso se vigila aparte (foco, pestaña y audio en exam-lockdown.js): se tapa la pregunta y cuenta
     como salida, pero no se puede evitar.
   · Bloquear las herramientas de desarrollo de una computadora conectada al celular.
   Estos eventos se pueden cancelar, pero no son una barrera de seguridad: solo quitan el atajo fácil. */

const BLOCKED_EVENTS = ['copy', 'cut', 'paste', 'contextmenu', 'selectstart', 'dragstart', 'drop'];
const KEY_COMBOS = ['c', 'v', 'x', 'a', 'f', 'g', 'p', 'u', 's', 'k'];
const DEVTOOLS_SHIFT = ['i', 'j', 'c'];

/**
 * Activa los bloqueos. `isActive()` dice si el examen está en curso (fuera del examen no se bloquea nada).
 * Devuelve la función que los quita.
 */
export function installExamGuard(isActive) {
  const block = (e) => {
    if (!isActive()) return;
    e.preventDefault();
    e.stopPropagation();
  };
  const onKey = (e) => {
    if (!isActive()) return;
    const k = String(e.key || '').toLowerCase();
    const mod = e.metaKey || e.ctrlKey;
    if (e.key === 'F12' || e.key === 'PrintScreen'
      || (mod && KEY_COMBOS.includes(k))
      || (mod && e.shiftKey && DEVTOOLS_SHIFT.includes(k))) {
      e.preventDefault();
      e.stopPropagation();
    }
  };
  // Imprimir: la hoja sale en blanco
  const onBeforePrint = () => { if (isActive()) document.documentElement.classList.add('bo-no-print'); };
  const onAfterPrint = () => document.documentElement.classList.remove('bo-no-print');

  BLOCKED_EVENTS.forEach((t) => document.addEventListener(t, block, true));
  document.addEventListener('keydown', onKey, true);
  window.addEventListener('beforeprint', onBeforePrint);
  window.addEventListener('afterprint', onAfterPrint);
  document.documentElement.classList.add('bo-guarded');

  return () => {
    BLOCKED_EVENTS.forEach((t) => document.removeEventListener(t, block, true));
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('beforeprint', onBeforePrint);
    window.removeEventListener('afterprint', onAfterPrint);
    document.documentElement.classList.remove('bo-guarded', 'bo-no-print');
  };
}
