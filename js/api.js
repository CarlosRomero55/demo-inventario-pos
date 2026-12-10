// Conversación con el servidor. Mismo origen: Vercel reenvía /api/* al servidor de Render.
// La sesión viaja en una cookie httpOnly que el JavaScript no puede leer.

export class ErrorApi extends Error {
  constructor(mensaje, estado) { super(mensaje); this.estado = estado; }
}

let alPerderSesion = () => {};
export const siPierdeSesion = (fn) => { alPerderSesion = fn; };

export async function api(metodo, url, cuerpo) {
  let r;
  try {
    r = await fetch(`/api${url}`, {
      method: metodo,
      credentials: 'same-origin',
      headers: { 'X-Requested-With': 'fetch', ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined
    });
  } catch {
    throw new ErrorApi('No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.', 0);
  }
  let datos = null;
  try { datos = await r.json(); } catch { /* respuesta vacía o no JSON */ }
  if (!r.ok) {
    if (r.status === 401 && url !== '/entrar') alPerderSesion(datos?.detail);
    const msg = datos?.detail || (r.status >= 500 ? 'El servidor tuvo un problema. Inténtalo de nuevo.' : 'No se pudo completar la acción.');
    throw new ErrorApi(msg, r.status);
  }
  return datos;
}

const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** El plan gratuito de Render duerme el servidor: si no responde, reintenta mientras avisa al usuario. */
export async function despertar(alEsperar, maxMs = 90000) {
  const inicio = Date.now();
  let avisado = false;
  for (let intento = 0; ; intento++) {
    const t = setTimeout(() => { if (!avisado) { avisado = true; alEsperar?.(); } }, 2500);
    try {
      const r = await fetch('/api/sesion', { credentials: 'same-origin', headers: { 'X-Requested-With': 'fetch' } });
      clearTimeout(t);
      if (r.ok) return await r.json();
      if (r.status < 500 && r.status !== 404) throw new ErrorApi('No se pudo iniciar la demo.', r.status);
    } catch (e) {
      clearTimeout(t);
      if (e instanceof ErrorApi) throw e;
    }
    if (!avisado) { avisado = true; alEsperar?.(); }
    if (Date.now() - inicio > maxMs) throw new ErrorApi('El servidor no responde. Recarga la página en un momento.', 0);
    await esperar(Math.min(1500 + intento * 1000, 5000));
  }
}
