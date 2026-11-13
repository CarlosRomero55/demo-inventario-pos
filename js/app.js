// Arranque, sesión y router por hash (#/dashboard, #/pos, ...).
import * as S from './store.js';
import { h, limpiar, boton, campo, aviso, marcarError, limpiarErrores } from './ui.js';
import { abrirTurno, turnoAbierto } from './domain.js';

import dashboard from './modules/dashboard.js';
import pos from './modules/pos.js';
import productos from './modules/productos.js';
import categorias from './modules/categorias.js';
import proveedores from './modules/proveedores.js';
import compras from './modules/compras.js';
import kardex from './modules/kardex.js';
import stock from './modules/stock.js';
import ventas from './modules/ventas.js';
import cierre from './modules/cierre.js';
import reportes from './modules/reportes.js';
import configuracion from './modules/configuracion.js';

const ADMIN = ['admin'];
const TODOS = ['admin', 'cajero'];

const RUTAS = {
  dashboard: { titulo: 'Dashboard', grupo: 'General', roles: ADMIN, modulo: dashboard },
  pos: { titulo: 'Punto de venta', grupo: 'Caja', roles: TODOS, modulo: pos },
  cierre: { titulo: 'Cierre de turno', grupo: 'Caja', roles: TODOS, modulo: cierre },
  stock: { titulo: 'Consulta de stock', grupo: 'Caja', roles: TODOS, modulo: stock },
  ventas: { titulo: 'Historial de ventas', grupo: 'Caja', roles: ADMIN, modulo: ventas },
  productos: { titulo: 'Productos', grupo: 'Inventario', roles: ADMIN, modulo: productos },
  categorias: { titulo: 'Categorías', grupo: 'Inventario', roles: ADMIN, modulo: categorias },
  proveedores: { titulo: 'Proveedores', grupo: 'Inventario', roles: ADMIN, modulo: proveedores },
  compras: { titulo: 'Compras', grupo: 'Inventario', roles: ADMIN, modulo: compras },
  kardex: { titulo: 'Kardex y ajustes', grupo: 'Inventario', roles: ADMIN, modulo: kardex },
  reportes: { titulo: 'Reportes', grupo: 'Análisis', roles: ADMIN, modulo: reportes },
  configuracion: { titulo: 'Configuración', grupo: 'Análisis', roles: ADMIN, modulo: configuracion }
};

const raiz = document.getElementById('app');
let limpiarVista = null;

export function usuarioActual() {
  const ses = S.get('sesion');
  return ses.usuarioId ? S.get('usuarios').find((u) => u.id === ses.usuarioId) || null : null;
}

const rutaInicio = (u) => (u.rol === 'admin' ? 'dashboard' : 'pos');
export const navegar = (ruta) => { location.hash = `#/${ruta}`; };

function crearContexto(usuario) {
  return {
    usuario,
    esAdmin: usuario.rol === 'admin',
    navegar,
    turno: () => turnoAbierto(usuario.id),
    abrirTurno: (fondo) => abrirTurno(usuario, fondo),
    refrescar: () => render()
  };
}

// ---------- Login ----------
function pantallaLogin() {
  const cfg = S.get('config');
  const form = h('form', { class: 'login-form', novalidate: true },
    campo({ label: 'Usuario', name: 'usuario', required: true, attrs: { autocomplete: 'username', autocapitalize: 'none' } }),
    campo({ label: 'Contraseña', name: 'clave', type: 'password', required: true, attrs: { autocomplete: 'current-password' } }),
    boton('Ingresar', null, { type: 'submit', class: 'btn btn-primary btn-block' }));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    limpiarErrores(form);
    const usuario = form.elements.usuario.value.trim().toLowerCase();
    const clave = form.elements.clave.value;
    const u = S.get('usuarios').find((x) => x.usuario === usuario && x.clave === clave);
    if (!u) { marcarError(form, 'clave', 'Usuario o contraseña incorrectos.'); return; }
    iniciarSesion(u);
  });

  const credencial = (usuario, rol, desc) => h('li', { class: 'cred' },
    h('div', {}, h('strong', {}, rol), h('p', { class: 'muted small' }, desc)),
    h('div', { class: 'cred-data' }, h('code', {}, usuario), ' / ', h('code', {}, 'demo123')),
    boton(`Entrar como ${rol.toLowerCase()}`, () => iniciarSesion(S.get('usuarios').find((x) => x.usuario === usuario)), { variante: 'ghost', class: 'btn btn-ghost btn-sm' }));

  return h('main', { class: 'login', id: 'contenido' },
    h('div', { class: 'login-card' },
      h('div', { class: 'brand brand-lg' }, h('span', { class: 'brand-mark', 'aria-hidden': 'true' }, 'ET'), h('span', {}, cfg.negocio)),
      h('h1', {}, 'Inventario y punto de venta'),
      h('p', { class: 'muted' }, 'Ingresa con una de las cuentas de prueba. Cada rol ve un menú distinto.'),
      form,
      h('ul', { class: 'cred-list', 'aria-label': 'Cuentas de prueba' },
        credencial('admin', 'Administrador', 'Acceso total: inventario, compras, reportes y anulaciones.'),
        credencial('cajero', 'Cajero', 'POS, cierre de turno y consulta de stock.'))));
}

function iniciarSesion(u) {
  if (!u) return;
  S.set('sesion', { usuarioId: u.id, desde: new Date().toISOString() });
  if (!turnoAbierto(u.id)) abrirTurno(u, Number(S.get('config').fondoCaja) || 0);
  if (location.hash === `#/${rutaInicio(u)}`) render(); else navegar(rutaInicio(u));
}

function cerrarSesion() {
  S.set('sesion', {});
  location.hash = '';
  render();
}

// ---------- Layout ----------
function layout(usuario, rutaActiva) {
  const cfg = S.get('config');
  const grupos = {};
  for (const [clave, r] of Object.entries(RUTAS)) {
    if (!r.roles.includes(usuario.rol)) continue;
    (grupos[r.grupo] ||= []).push([clave, r]);
  }
  const nav = h('nav', { class: 'sidebar', 'aria-label': 'Menú principal' },
    Object.entries(grupos).map(([g, items]) => h('div', { class: 'nav-group' },
      h('p', { class: 'nav-title' }, g),
      h('ul', {}, items.map(([clave, r]) => h('li', {},
        h('a', { href: `#/${clave}`, class: clave === rutaActiva ? 'active' : null, 'aria-current': clave === rutaActiva ? 'page' : null }, r.titulo)))))));

  const header = h('header', { class: 'topbar' },
    h('div', { class: 'brand' }, h('span', { class: 'brand-mark', 'aria-hidden': 'true' }, 'ET'), h('span', {}, cfg.negocio)),
    h('div', { class: 'user' },
      h('span', { class: 'user-name' }, usuario.nombre),
      h('span', { class: `badge badge-${usuario.rol === 'admin' ? 'accent' : 'neutral'}` }, usuario.rol === 'admin' ? 'Administrador' : 'Cajero'),
      boton('Salir', cerrarSesion, { variante: 'ghost', class: 'btn btn-ghost btn-sm' })));

  const main = h('main', { class: 'content', id: 'contenido', tabindex: '-1' });
  return { shell: h('div', { class: 'shell' }, header, nav, main), main };
}

function vistaBloqueada(main, usuario) {
  main.append(h('div', { class: 'card blocked' },
    h('h1', {}, 'Acceso restringido'),
    h('p', {}, 'Tu rol no tiene permiso para esta sección. En la versión de producción este bloqueo también se valida en el servidor.'),
    boton('Ir a mi inicio', () => navegar(rutaInicio(usuario)))));
}

// ---------- Render ----------
function render() {
  if (typeof limpiarVista === 'function') { try { limpiarVista(); } catch { /* noop */ } }
  limpiarVista = null;
  limpiar(raiz);

  const usuario = usuarioActual();
  if (!usuario) {
    raiz.append(pantallaLogin());
    document.title = 'Ingresar · Demo Inventario + POS';
    return;
  }
  const ruta = (location.hash.replace(/^#\/?/, '').split('?')[0]) || rutaInicio(usuario);
  const def = RUTAS[ruta];
  if (!def) { navegar(rutaInicio(usuario)); return; }

  const { shell, main } = layout(usuario, ruta);
  raiz.append(shell);
  document.title = `${def.titulo} · Demo Inventario + POS`;

  if (!def.roles.includes(usuario.rol)) { vistaBloqueada(main, usuario); return; }
  try {
    limpiarVista = def.modulo(main, crearContexto(usuario)) || null;
  } catch (err) {
    console.error(err);
    main.append(h('div', { class: 'card' }, h('h1', {}, 'Ocurrió un error'), h('p', {}, String(err.message || err))));
  }
  if (!main.contains(document.activeElement)) main.querySelector('#titulo-pagina')?.focus({ preventScroll: true });
}

// ---------- Inicio ----------
S.init();
if (!S.esPersistente()) aviso('Tu navegador no permite guardar datos: la demo funcionará solo mientras la pestaña esté abierta.', 'warn');
window.addEventListener('hashchange', render);
render();
