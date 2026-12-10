// Copia en memoria de los datos de la tienda. La fuente de la verdad es el servidor:
// al entrar se descarga todo (GET /api/estado) y cada acción devuelve las filas que cambiaron.
// Así las pantallas siguen leyendo con S.get('productos') igual que antes, sin esperar a la red.

const COLECCIONES = ['config', 'usuarios', 'categorias', 'proveedores', 'productos', 'clientes', 'compras', 'ventas', 'kardex', 'turnos'];
const OBJETOS = new Set(['config']);

let cache = {};

const vacio = (col) => (OBJETOS.has(col) ? {} : []);

export function get(col) {
  if (!COLECCIONES.includes(col)) throw new Error(`Colección desconocida: ${col}`);
  return cache[col] ?? vacio(col);
}

export function cargar(estado) {
  cache = {};
  for (const col of COLECCIONES) cache[col] = estado[col] ?? vacio(col);
}

export function vaciar() { cache = {}; }

/** Aplica la respuesta de una acción: reemplaza por id las filas cambiadas y quita las eliminadas. */
export function aplicar(respuesta) {
  const { cambios = {}, eliminados = {} } = respuesta || {};
  for (const [col, items] of Object.entries(cambios)) {
    if (OBJETOS.has(col)) { cache[col] = items[0] ?? items; continue; }
    const lista = [...get(col)];
    for (const it of items) {
      const i = lista.findIndex((x) => x.id === it.id);
      if (i >= 0) lista[i] = it; else lista.push(it);
    }
    cache[col] = lista;
  }
  for (const [col, ids] of Object.entries(eliminados)) cache[col] = get(col).filter((x) => !ids.includes(x.id));
  return respuesta;
}
