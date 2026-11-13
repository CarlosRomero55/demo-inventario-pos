// Capa de persistencia: todo vive en localStorage del navegador. Nada sale del equipo.
import { buildSeed } from './seed.js';

const PREFIX = 'invpos:';
export const SCHEMA_VERSION = 1;

const COLECCIONES = ['config', 'usuarios', 'categorias', 'proveedores', 'productos', 'compras', 'ventas', 'kardex', 'turnos', 'contadores', 'sesion'];
const OBJETOS = new Set(['config', 'contadores', 'sesion']);

// Migraciones: clave = versión destino. Ejemplo para el futuro:
// 2: () => { const p = get('productos'); p.forEach(x => { x.marca ??= ''; }); set('productos', p); }
const MIGRACIONES = {};

let cache = {};
let persistente = true;

function lsGet(k) { try { return window.localStorage.getItem(k); } catch { return null; } }
function lsSet(k, v) { try { window.localStorage.setItem(k, v); return true; } catch { return false; } }
function lsDel(k) { try { window.localStorage.removeItem(k); } catch { /* sin almacenamiento */ } }

const vacio = (col) => (OBJETOS.has(col) ? {} : []);

function validar(col) {
  if (!COLECCIONES.includes(col)) throw new Error(`Colección desconocida: ${col}`);
}

export function get(col) {
  validar(col);
  if (!(col in cache)) {
    const raw = lsGet(PREFIX + col);
    let val = vacio(col);
    if (raw) {
      try { val = JSON.parse(raw); } catch { val = vacio(col); }
    }
    cache[col] = val;
  }
  return cache[col];
}

export function set(col, val) {
  validar(col);
  cache[col] = val;
  if (!lsSet(PREFIX + col, JSON.stringify(val))) persistente = false;
}

export const esPersistente = () => persistente;

export function nextId(nombre) {
  const c = { ...get('contadores') };
  c[nombre] = (c[nombre] || 0) + 1;
  set('contadores', c);
  return c[nombre];
}

function cargarSemilla() {
  const datos = buildSeed(new Date());
  for (const col of COLECCIONES) set(col, datos[col] ?? vacio(col));
  lsSet(PREFIX + 'schema', String(SCHEMA_VERSION));
}

export function init() {
  const version = Number(lsGet(PREFIX + 'schema') || 0);
  if (!version || !lsGet(PREFIX + 'productos') || version > SCHEMA_VERSION) {
    cargarSemilla();
    return;
  }
  for (let v = version + 1; v <= SCHEMA_VERSION; v++) MIGRACIONES[v]?.();
  lsSet(PREFIX + 'schema', String(SCHEMA_VERSION));
}

export function reset() {
  for (const col of COLECCIONES) lsDel(PREFIX + col);
  lsDel(PREFIX + 'schema');
  cache = {};
  persistente = true;
  cargarSemilla();
}
