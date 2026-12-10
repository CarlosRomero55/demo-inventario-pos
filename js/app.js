// Arranque, sesión y router por hash (#/dashboard, #/pos, ...).
// Los datos y los permisos viven en el servidor; aquí solo se dibuja y se llama a la API.
import * as S from './store.js';
import { api, despertar, siPierdeSesion } from './api.js';
import { h, limpiar, boton, campo, aviso, marcarError, limpiarErrores } from './ui.js';
import { abrirTurno, turnoAbierto } from './domain.js';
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
import clientes from './modules/clientes.js';

const ADMIN = ['admin'];
const GERENCIA = ['admin', 'supervisor'];
const TODOS = ['admin', 'supervisor', 'cajero'];
const ROLES = { admin: 'Administrador', supervisor: 'Supervisor', cajero: 'Cajero' };

const RUTAS = {
  dashboard: { titulo: 'Dashboard', grupo: 'General', roles: GERENCIA, modulo: dashboard },
  pos: { titulo: 'Punto de venta', grupo: 'Caja', roles: TODOS, modulo: pos },
  cierre: { titulo: 'Cierre de turno', grupo: 'Caja', roles: TODOS, modulo: cierre },
  stock: { titulo: 'Consulta de stock', grupo: 'Caja', roles: TODOS, modulo: stock },
  clientes: { titulo: 'Clientes', grupo: 'Caja', roles: TODOS, modulo: clientes },
  ventas: { titulo: 'Historial de ventas', grupo: 'Caja', roles: GERENCIA, modulo: ventas },
  productos: { titulo: 'Productos', grupo: 'Inventario', roles: ADMIN, modulo: productos },
  categorias: { titulo: 'Categorías', grupo: 'Inventario', roles: ADMIN, modulo: categorias },
  proveedores: { titulo: 'Proveedores', grupo: 'Inventario', roles: ADMIN, modulo: proveedores },
  compras: { titulo: 'Compras', grupo: 'Inventario', roles: GERENCIA, modulo: compras },
  kardex: { titulo: 'Kardex y ajustes', grupo: 'Inventario', roles: GERENCIA, modulo: kardex },
  pedido: { titulo: 'Pedido sugerido', grupo: 'Inventario', roles: GERENCIA, modulo: pedido },
  reportes: { titulo: 'Reportes', grupo: 'Análisis', roles: GERENCIA, modulo: reportes },
  configuracion: { titulo: 'Configuración', grupo: 'Análisis', roles: ADMIN, modulo: configuracion }
};

const raiz = document.getElementById('app');
let limpiarVista = null;
let sesion = { usuario: null, cuentas: [], claveDemo: null, demo: true, tienda: null };

export function usuarioActual() {
  if (!sesion.usuario) return null;
  return S.get('usuarios').find((u) => u.id === sesion.usuario.id) || sesion.usuario;
}

const rutaInicio = (u) => (u.rol === 'cajero' ? 'pos' : 'dashboard');
export const navegar = (ruta) => { location.hash = `#/${ruta}`; };

function crearContexto(usuario) {
  return {
    usuario,
    esAdmin: usuario.rol === 'admin',
    // Admin y supervisor ven todo el negocio y no tienen tope de descuento (el servidor lo vuelve a validar).
    esGerencia: usuario.rol !== 'cajero',
    navegar,
    turno: () => turnoAbierto(usuario.id),
    abrirTurno: (fondo) => abrirTurno(usuario, fondo),
    refrescar: () => render()
  };
}

// ---------- Login ----------
const DESCRIPCION = {
  admin: 'Acceso total: inventario, catálogo, compras, reportes y configuración.',
  supervisor: 'Supervisa la caja: anulaciones, descuentos sin tope, compras y reportes.',
  cajero: 'POS, clientes, cierre de turno y consulta de stock.'
};

function pantallaLogin() {
  const negocio = sesion.tienda?.negocio || 'Ferretería El Tornillo';
  const estado = h('p', { class: 'muted small', role: 'status', 'aria-live': 'polite' });
  const form = h('form', { class: 'login-form', novalidate: true },
    campo({ label: 'Usuario', name: 'usuario', required: true, attrs: { autocomplete: 'username', autocapitalize: 'none' } }),
    campo({ label: 'Contraseña', name: 'clave', type: 'password', required: true, attrs: { autocomplete: 'current-password' } }),
    boton('Ingresar', null, { type: 'submit', class: 'btn btn-primary btn-block' }));

  const ocupado = (si) => { raiz.querySelectorAll('.login button').forEach((b) => { b.disabled = si; }); };
  const preparando = () => { estado.textContent = sesion.tienda ? 'Entrando…' : 'Preparando tu tienda de prueba con 2 meses de ventas…'; };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    limpiarErrores(form);
    const usuario = form.elements.usuario.value.trim().toLowerCase();
    const clave = form.elements.clave.value;
    if (!usuario || !clave) { marcarError(form, usuario ? 'clave' : 'usuario', 'Campo obligatorio.'); return; }
    ocupado(true); preparando();
    try {
      await entrar(await api('POST', '/entrar', { usuario, clave }));
    } catch (er) {
      estado.textContent = '';
      marcarError(form, 'clave', er.message);
    } finally { ocupado(false); }
  });

  const unToque = async (usuario) => {
    ocupado(true); preparando();
    try { await entrar(await api('POST', '/demo/entrar', { usuario })); } catch (er) { estado.textContent = ''; aviso(er.message, 'error'); } finally { ocupado(false); }
  };
  const orden = { admin: 0, supervisor: 1, cajero: 2 };
  const visibles = sesion.cuentas.filter((c) => c.usuario !== 'cajero2').sort((a, b) => orden[a.rol] - orden[b.rol]);
  const credencial = (c) => h('li', { class: 'cred' },
    h('div', {}, h('strong', {}, ROLES[c.rol]), h('p', { class: 'muted small' }, DESCRIPCION[c.rol])),
    h('div', { class: 'cred-data' }, h('code', {}, c.usuario), ' / ', h('code', {}, sesion.claveDemo || '••••')),
    sesion.demo ? boton(`Entrar como ${ROLES[c.rol].toLowerCase()}`, () => unToque(c.usuario), { variante: 'ghost', class: 'btn btn-ghost btn-sm' }) : null);

  return h('main', { class: 'login', id: 'contenido' },
    h('div', { class: 'login-card' },
      h('div', { class: 'brand brand-lg' }, h('span', { class: 'brand-mark', 'aria-hidden': 'true' }, 'ET'), h('span', {}, negocio)),
      h('h1', {}, 'Inventario y punto de venta'),
      h('p', { class: 'muted' }, 'Ingresa con una de las cuentas de prueba. Cada rol ve un menú distinto y el servidor valida cada permiso.'),
      form, estado,
      h('ul', { class: 'cred-list', 'aria-label': 'Cuentas de prueba' }, visibles.map(credencial)),
      h('p', { class: 'muted small mt' }, 'Tu tienda de prueba es solo tuya y se borra sola a las 24 horas. Todos los datos son ficticios.')));
}

async function entrar(respuesta) {
  sesion.usuario = respuesta.usuario;
  S.cargar(await api('GET', '/estado'));
  sesion.tienda = { negocio: S.get('config').negocio };
  const u = usuarioActual();
  if (location.hash === `#/${rutaInicio(u)}`) render(); else navegar(rutaInicio(u));
}

async function cerrarSesion() {
  try { await api('POST', '/salir'); } catch { /* aunque falle, se sale en la pantalla */ }
  sesion.usuario = null;
  S.vaciar();
  location.hash = '';
  render();
}

siPierdeSesion((mensaje) => {
  if (!sesion.usuario) return;
  sesion.usuario = null;
  S.vaciar();
  aviso(mensaje || 'Tu sesión terminó. Vuelve a entrar.', 'warn');
  location.hash = '';
  render();
});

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
      h('span', { class: `badge badge-${usuario.rol === 'cajero' ? 'neutral' : 'accent'}` }, ROLES[usuario.rol]),
      boton('Salir', cerrarSesion, { variante: 'ghost', class: 'btn btn-ghost btn-sm' })));

  const main = h('main', { class: 'content', id: 'contenido', tabindex: '-1' });
  return { shell: h('div', { class: 'shell' }, header, nav, main), main };
}

function vistaBloqueada(main, usuario) {
  main.append(h('div', { class: 'card blocked' },
    h('h1', {}, 'Acceso restringido'),
    h('p', {}, 'Tu rol no tiene permiso para esta sección. El servidor también rechaza estas acciones aunque se intente desde fuera de la pantalla.'),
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
function pantallaCarga(texto, detalle) {
  limpiar(raiz);
  raiz.append(h('main', { class: 'login', id: 'contenido' },
    h('div', { class: 'login-card cargando', role: 'status', 'aria-live': 'polite' },
      h('div', { class: 'brand brand-lg' }, h('span', { class: 'brand-mark', 'aria-hidden': 'true' }, 'ET'), h('span', {}, 'Ferretería El Tornillo')),
      h('p', { class: 'cargando-texto' }, texto),
      detalle ? h('p', { class: 'muted small' }, detalle) : null)));
}

async function iniciar() {
  pantallaCarga('Conectando…');
  try {
    sesion = await despertar(() => pantallaCarga('Despertando el servidor…', 'La demo usa un servidor gratuito que se duerme cuando nadie lo usa. Puede tardar hasta un minuto la primera vez.'));
    if (sesion.usuario) S.cargar(await api('GET', '/estado'));
  } catch (e) {
    pantallaCarga('No se pudo abrir la demo.', e.message);
    return;
  }
  window.addEventListener('hashchange', render);
  render();
  marcarLista();
}

// ---------- Kit de demo: recorrido, escenarios y simulación en vivo ----------
async function entrarComo(usuario, ruta) {
  const actual = usuarioActual();
  if (!actual || actual.usuario !== usuario) {
    if (actual) await api('POST', '/salir');
    sesion.usuario = (await api('POST', '/demo/entrar', { usuario })).usuario;
    S.cargar(await api('GET', '/estado'));
  }
  const u = usuarioActual();
  if (!turnoAbierto(u.id)) await abrirTurno(u, Number(S.get('config').fondoCaja) || 0);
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

let marcarLista;
const appLista = new Promise((ok) => { marcarLista = ok; });

const kit = iniciarKit({
  id: 'pos',
  nota: 'tu tienda de prueba, solo para ti',
  listo: appLista,
  contacto: 'https://carlosromeroportafolio.vercel.app/es/contacto?desde=demo-pos',
  venta: '¿Quieres uno así? Hablemos',
  recorrido: [
    { titulo: 'Bienvenido a Ferretería El Tornillo', texto: 'Un negocio ficticio con 2 meses de ventas, solo para ti. En 1 minuto te muestro lo que hace el sistema; puedes cerrar el recorrido cuando quieras.' },
    ...PASOS_DASHBOARD, ...PASOS_PEDIDO, ...PASOS_VENTA, ...PASOS_CIERRE, PASO_FINAL
  ],
  escenarios: {
    venta: { pasos: [...PASOS_VENTA, PASO_FINAL] },
    'cierre-de-caja': { pasos: [...PASOS_CIERRE, PASO_FINAL] },
    dashboard: { pasos: [...PASOS_DASHBOARD, PASO_FINAL] },
    pedido: { pasos: [...PASOS_PEDIDO, PASO_FINAL] },
    escaner: { pasos: [...PASOS_VENTA, PASO_FINAL] }
  },
  restablecer: async () => {
    try { await api('POST', '/demo/restablecer'); } catch (e) { aviso(e.message, 'error'); return; }
    sesion.usuario = null; sesion.tienda = null; S.vaciar(); location.hash = ''; render();
  },
  simulacion: { cadaMs: [18000, 32000], tick: simularVenta }
});

// Otra cajera vende en su propia caja (en el servidor): el inventario y el dashboard cambian solos.
const VISTAS_EN_VIVO = new Set(['dashboard', 'ventas', 'stock', 'kardex', 'reportes', 'productos']);
async function simularVenta() {
  if (!usuarioActual() || document.hidden) return null;
  const antes = new Map(S.get('productos').map((p) => [p.id, p.stock]));
  let r;
  try { r = S.aplicar(await api('POST', '/demo/simular-venta')); } catch { return null; }
  if (!r?.mensaje) return null;

  const ruta = location.hash.replace(/^#\/?/, '').split('?')[0];
  if (VISTAS_EN_VIVO.has(ruta) && !document.querySelector('dialog[open]')) {
    render();
    // Resalta lo que cambió: la venta nueva en el historial o las ventas de hoy en el dashboard.
    requestAnimationFrame(() => {
      const n = ruta === 'ventas' ? document.querySelector('.table-wrap tbody tr') : ruta === 'dashboard' ? document.querySelector('.kpis > :first-child') : null;
      n?.classList.add('kit-nuevo');
    });
  }

  const bajo = (r.cambios.productos || []).find((p) => antes.get(p.id) > p.minimo && p.stock <= p.minimo);
  if (bajo) {
    setTimeout(() => kit.avisar(`Stock bajo: ${bajo.nombre} (quedan ${bajo.stock})`, {
      tipo: 'warn',
      accion: usuarioActual()?.rol !== 'cajero' ? { texto: 'Ver', ir: () => navegar('dashboard') } : null
    }), 1200);
  }
  return { mensaje: r.mensaje };
}

iniciar();
