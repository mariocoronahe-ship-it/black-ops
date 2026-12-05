/* Animaciones ligeras de "tinta" para Anfiteatro.
   El panel se redibuja cada pocos segundos, así que aquí se recuerda lo que ya se animó
   y solo se anima lo nuevo: el bloquecito recién contestado, la fila que acaba de terminar,
   el número que cambió. Todo con transform/opacity; nada corre si el usuario pidió menos movimiento. */
const reduce = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const filledBy = new Map();   // id de residente → bloques llenos la última vez
const doneSet = new Set();    // residentes que ya hicieron su ola de "terminó"
const numSeen = new Map();    // etiqueta del número → último valor mostrado
const SETTLE = ['.ex-roster', '.ex-res', '.ex-lanes', '.anf-tabs', '.bx-door-art', '.fx-exams', '.ex-kpis'];
let present = new Set();

function countUp(el, from, to) {
  const dec = (String(el.textContent).split('.')[1] || '').replace(/\D.*/, '').length;
  const suffix = String(el.textContent).replace(/^[\d.,\s-]+/, '');
  const t0 = performance.now(), dur = 700;
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    el.textContent = (from + (to - from) * e).toFixed(dec) + suffix;
    if (k < 1) requestAnimationFrame(step); else delete el.dataset.counting;
  };
  el.dataset.counting = '1';
  requestAnimationFrame(step);
}

function scan(root) {
  splitTitles(root);
  // Entradas (revelado, dibujo de tinta, escalonado) solo la primera vez que aparece cada bloque:
  // si ya estaba en el redibujado anterior, se marca "asentado" y no se vuelve a animar.
  const now = new Set();
  for (const sel of SETTLE) {
    const els = root.querySelectorAll?.(sel) || [];
    if (!els.length) continue;
    now.add(sel);
    if (present.has(sel)) els.forEach((el) => el.classList.add('is-settled'));
  }
  present = now;

  root.querySelectorAll?.('.ex-row[data-rid]').forEach((row) => {
    const id = row.dataset.rid;
    const on = row.querySelectorAll('.ex-blocks i.is-on');
    const prev = filledBy.get(id);
    if (prev != null && on.length > prev && !reduce()) {
      for (let i = prev; i < on.length; i++) on[i].classList.add('is-drop');
    }
    filledBy.set(id, on.length);
    if (row.classList.contains('s-done')) {
      if (!doneSet.has(id) && prev != null && !reduce()) row.classList.add('is-wave');
      doneSet.add(id);
    }
  });

  // Números grandes: cuentan desde 0 la primera vez y "giran" cuando cambian
  root.querySelectorAll?.('.ex-kpi b, .ex-donut-center b, [data-count]').forEach((el) => {
    if (el.dataset.counting) return;
    const txt = el.textContent.trim();
    const n = parseFloat(txt.replace(',', '.'));
    if (!Number.isFinite(n)) return;
    const key = ((el.closest('.ex-kpi')?.querySelector('span') || el.closest('.ex-donut-center')?.querySelector('small'))?.textContent || el.dataset.count || el.className) + '|' + location.hash;
    const last = numSeen.get(key);
    numSeen.set(key, n);
    if (reduce() || last === n) return;
    if (last == null) countUp(el, 0, n);
    else { el.classList.remove('is-flip'); void el.offsetWidth; el.classList.add('is-flip'); }
  });
}

// Títulos de cada pantalla: se escriben letra por letra la primera vez que aparecen.
// El panel se redibuja cada pocos segundos; un título ya visto se pinta quieto.
const seenTitles = new Set();
const TITLE_SEL = '#view :is(h1, h2):not(.anf-split):not(:is(.bx-card, .nx-pcard, .ex-row, .ex-card, .bx-door, li, td, button) *)';
function splitTitles(root) {
  root.querySelectorAll?.(TITLE_SEL).forEach((h) => {
    const text = h.textContent.trim();
    if (!text || text.length > 48 || h.querySelector('input, svg, img, [data-scramble]')) return;
    const seen = seenTitles.has(text) || reduce();
    seenTitles.add(text);
    let n = 0;
    const walk = (node) => {
      for (const child of [...node.childNodes]) {
        if (child.nodeType === 3) {
          const frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach((word) => {
            if (!word) return;
            if (/^\s+$/.test(word)) { frag.append(word); return; }
            const w = document.createElement('span');
            w.className = 'anf-w';
            for (const ch of word) {
              const l = document.createElement('span');
              l.className = 'anf-l';
              l.style.setProperty('--l', n++);
              l.textContent = ch;
              w.append(l);
            }
            frag.append(w);
          });
          child.replaceWith(frag);
        } else if (child.nodeType === 1) walk(child);
      }
    };
    if (!h.hasAttribute('aria-label')) h.setAttribute('aria-label', text);
    walk(h);
    h.classList.add('anf-split');
    if (seen) h.classList.add('is-seen');
  });
}

function ripple(e) {
  const btn = e.target.closest?.('.nx-btn, .anf-tb, .ex-step, .bx-door, .anf-grade');
  if (!btn || reduce()) return;
  const r = btn.getBoundingClientRect();
  // Una capa que cubre el botón (inset:0) con un círculo que crece desde el clic: nunca se sale del borde
  const s = document.createElement('span');
  s.className = 'ink-ripple';
  s.style.setProperty('--x', `${e.clientX - r.left}px`);
  s.style.setProperty('--y', `${e.clientY - r.top}px`);
  if (getComputedStyle(btn).position === 'static') btn.style.position = 'relative';
  btn.appendChild(s);
  setTimeout(() => s.remove(), 650);
}

let started = false;
export function startInkFx() {
  if (started) return; started = true;
  const view = document.getElementById('view') || document.body;
  let queued = false;
  // El observer corre antes del siguiente pintado: las clases llegan sin parpadeo
  new MutationObserver(() => { if (!queued) { queued = true; queueMicrotask(() => { queued = false; scan(document); }); } })
    .observe(view, { childList: true, subtree: true });
  scan(document);
  document.addEventListener('pointerdown', ripple, { passive: true });
  // El fondo de tinta se detiene cuando la pestaña no se ve
  document.addEventListener('visibilitychange', () => document.documentElement.classList.toggle('is-hidden-tab', document.hidden));
}
