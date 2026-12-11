/* ==========================================================================
   Anfiteatro · Vista Portada (Grupos R1–R4 + Panel Dra. Hernández)
   ========================================================================== */

import * as S from '../scroll.js?v=20261211hold';
import { renderBootPortadaHTML, wireBootPortada, docenteFormRequested } from '../fx/boot.js?v=20261211hold';
import { isAdscrito } from '../perfil.js?v=20261211hold';

export const section = 'portada';

export function render() {
  return renderBootPortadaHTML({ showDocente: docenteFormRequested() });
}

export function mount(root) {
  const cleanup = wireBootPortada(root, () => {
    const target = isAdscrito() ? '#/adscrito' : '#/espera';
    if (location.hash !== target) {
      location.hash = target;
    } else {
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
  });
  S.onCleanup(cleanup);
}
