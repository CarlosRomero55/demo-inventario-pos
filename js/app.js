// Arranque, sesión y router por hash (#/dashboard, #/pos, ...).
import * as S from './store.js';
import { h, limpiar, boton, campo, aviso, marcarError, limpiarErrores, money } from './ui.js';
import { abrirTurno, turnoAbierto, registrarVenta, calcularTotales } from './domain.js';
import { iniciarKit } from './demo-kit.js';

import dashboard from './modules/dashboard.js';
import pos from './modules/pos.js';
import productos from './modules/productos.js';
import categorias from './modules/categorias.js';
import proveedores from './modules/proveedores.js';
import compras from './modules/compras.js';
import kardex from './modules/kardex.js';
import pedido from './modules/pedido.js';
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
  pedido: { titulo: 'Pedido sugerido', grupo: 'Inventario', roles: ADMIN, modulo: pedido },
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

// ---------- Kit de demo: recorrido, escenarios y simulación en vivo ----------
function entrarComo(usuario, ruta) {
  const u = S.get('usuarios').find((x) => x.usuario === usuario);
  const actual = usuarioActual();
  if (!actual || actual.id !== u.id) {
    S.set('sesion', { usuarioId: u.id, desde: new Date().toISOString() });
    if (!turnoAbierto(u.id)) abrirTurno(u, Number(S.get('config').fondoCaja) || 0);
  }
  if (location.hash === `#/${ruta}`) render(); else navegar(ruta);
}

const PASO_FINAL = {
  selector: '.kit-barra__cta',
  titulo: '¿Te sirve algo así?',
  texto: 'Este sistema se adapta a tu negocio: tus productos, tu forma de cobrar y tus reportes. Escríbeme y lo conversamos sin compromiso.',
  boton: 'Seguir explorando'
};
const PASOS_VENTA = [
  { preparar: () => entrarComo('cajero', 'pos'), selector: '#pos-buscar', titulo: 'Vender es rápido', texto: 'El cajero escribe el nombre o el código. Prueba con "foco" y presiona Enter: el producto entra a la venta con su IVA.' },
  { selector: '.btn-scan', titulo: 'O con la cámara del celular', texto: 'Toca Escanear y apunta al código de barras: el producto entra solo. En "Códigos de prueba" tienes etiquetas para probarlo desde otro dispositivo.' },
  { selector: '.cart', titulo: 'La venta se arma sola', texto: 'Subtotal, IVA 15 %, descuentos con límite para cajeros y cobro en efectivo, tarjeta o transferencia. Al cobrar, el stock baja al instante.' },
  { selector: '.cart .btn-block.mt', titulo: '¿El cliente solo quiere precio?', texto: 'Arma la proforma con los mismos productos y envíala en PDF o por WhatsApp, sin registrar la venta.' }
];
const PASOS_CIERRE = [
  { preparar: () => entrarComo('cajero', 'cierre'), selector: '.summary', titulo: 'Cierre de caja sin calculadora', texto: 'Al terminar el turno, el sistema suma lo vendido por método de pago y te dice cuánto efectivo debería haber en caja.' },
  { selector: '#contado, [name="contado"]', titulo: 'Cuenta y compara', texto: 'Escribe el efectivo contado: al instante ves si la caja cuadra, sobra o falta. Si hay diferencia, pide una observación.' }
];
const PASOS_DASHBOARD = [
  { preparar: () => entrarComo('admin', 'dashboard'), selector: '.kpis', titulo: 'Tu negocio en una mirada', texto: 'Ventas del día y del mes, ticket promedio y margen. Todo se calcula con las ventas reales del sistema.' },
  { selector: '.preg-chips', titulo: 'Pregúntale a tu negocio', texto: 'Toca una pregunta: qué se vende más, a qué hora, cuánto ganaste o qué reponer. La respuesta sale de tus propias ventas.' },
  { selector: '.alert-list, .grid-3 .card:last-child', titulo: 'Te avisa antes de quedarte sin stock', texto: 'Los productos bajo el mínimo aparecen aquí, con un acceso directo para registrar la compra.' }
];
const PASOS_PEDIDO = [
  { preparar: () => entrarComo('admin', 'pedido'), selector: '.pedido-prov', titulo: 'El pedido se arma solo', texto: 'Según lo que vendes cada día, el sistema calcula cuánto pedir a cada proveedor y deja el mensaje de WhatsApp listo para enviar.' }
];

const kit = iniciarKit({
  id: 'pos',
  contacto: 'https://carlosromeroportafolio.vercel.app/es/contacto?desde=demo-pos',
  venta: '¿Quieres uno así? Hablemos',
  recorrido: [
    { titulo: `Bienvenido a ${S.get('config').negocio}`, texto: 'Un negocio ficticio con 3 meses de ventas. En 1 minuto te muestro lo que hace el sistema; puedes cerrar el recorrido cuando quieras.' },
    ...PASOS_DASHBOARD, ...PASOS_PEDIDO, ...PASOS_VENTA, ...PASOS_CIERRE, PASO_FINAL
  ],
  escenarios: {
    venta: { pasos: [...PASOS_VENTA, PASO_FINAL] },
    'cierre-de-caja': { pasos: [...PASOS_CIERRE, PASO_FINAL] },
    dashboard: { pasos: [...PASOS_DASHBOARD, PASO_FINAL] },
    pedido: { pasos: [...PASOS_PEDIDO, PASO_FINAL] },
    escaner: { pasos: [...PASOS_VENTA, PASO_FINAL] }
  },
  restablecer: () => { S.reset(); location.hash = ''; render(); },
  simulacion: { cadaMs: [18000, 32000], tick: simularVenta }
});

// Otra cajera vende en su propia caja: el inventario y el dashboard cambian solos.
const VISTAS_EN_VIVO = new Set(['dashboard', 'ventas', 'stock', 'kardex', 'reportes', 'productos']);
function simularVenta() {
  if (!usuarioActual()) return null;
  const vendedora = S.get('usuarios').find((u) => u.usuario === 'cajero2');
  if (!vendedora) return null;
  const turno = turnoAbierto(vendedora.id) || abrirTurno(vendedora, Number(S.get('config').fondoCaja) || 0);
  const candidatos = S.get('productos').filter((p) => p.activo && p.stock >= 2);
  if (!candidatos.length) return null;
  const elegidos = [...candidatos].sort(() => Math.random() - 0.5).slice(0, 1 + Math.floor(Math.random() * 2));
  const lineas = elegidos.map((p) => ({ productoId: p.id, nombre: p.nombre, cant: Math.min(p.stock, 1 + Math.floor(Math.random() * 3)), descPct: 0 }));
  const conPrecio = lineas.map((l) => { const p = elegidos.find((x) => x.id === l.productoId); return { ...l, precio: p.precio, grava: p.grava }; });
  const { total } = calcularTotales(conPrecio, 0);
  const antes = new Map(elegidos.map((p) => [p.id, p.stock]));
  const venta = registrarVenta({ lineas: conPrecio, descGlobalPct: 0, metodo: 'efectivo', pagos: { efectivo: total }, recibido: Math.ceil(total), usuario: vendedora, turnoId: turno.id });

  const ruta = location.hash.replace(/^#\/?/, '').split('?')[0];
  if (VISTAS_EN_VIVO.has(ruta) && !document.querySelector('dialog[open]')) {
    render();
    // Resalta lo que cambió: la venta nueva en el historial o las ventas de hoy en el dashboard.
    requestAnimationFrame(() => {
      const n = ruta === 'ventas' ? document.querySelector('.table-wrap tbody tr') : ruta === 'dashboard' ? document.querySelector('.kpis > :first-child') : null;
      n?.classList.add('kit-nuevo');
    });
  }

  const bajo = S.get('productos').find((p) => antes.has(p.id) && antes.get(p.id) > p.minimo && p.stock <= p.minimo);
  if (bajo) {
    setTimeout(() => kit.avisar(`Stock bajo: ${bajo.nombre} (quedan ${bajo.stock})`, {
      tipo: 'warn',
      accion: usuarioActual()?.rol === 'admin' ? { texto: 'Ver', ir: () => navegar('dashboard') } : null
    }), 1200);
  }
  const resumen = venta.lineas.map((l) => `${l.cant} × ${l.nombre}`).join(', ');
  return { mensaje: `${vendedora.nombre} (caja 2) vendió ${resumen}: ${money(venta.total)}` };
}
