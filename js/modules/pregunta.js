// "Pregúntale a tu negocio": preguntas frecuentes del dueño respondidas con los datos del sistema.
// Cada respuesta es un cálculo directo (sin inteligencia artificial) y dice de dónde sale el número.
import * as S from '../store.js';
import { h, money, num, pct, round2, tarjeta } from '../ui.js';
import { ventasEmitidas } from '../domain.js';
import { calcularPedido } from './pedido.js';

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MES = new Intl.DateTimeFormat('es-EC', { month: 'long' });

function ventasDesde(dias) {
  const desde = Date.now() - dias * 864e5;
  return ventasEmitidas().filter((v) => new Date(v.fecha).getTime() >= desde);
}
function ventasDelMes() {
  const hoy = new Date(); const ini = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  return ventasEmitidas().filter((v) => new Date(v.fecha) >= ini);
}

const PREGUNTAS = [
  {
    texto: '¿Qué se vendió más este mes?',
    responder() {
      const ventas = ventasDelMes();
      const por = new Map();
      for (const v of ventas) for (const l of v.lineas) {
        const x = por.get(l.productoId) || { nombre: l.nombre, cant: 0, monto: 0 };
        x.cant += l.cant; x.monto += l.cant * l.precio * (1 - (l.descPct || 0) / 100); por.set(l.productoId, x);
      }
      const top = [...por.values()].sort((a, b) => b.monto - a.monto);
      if (!top.length) return 'Todavía no hay ventas este mes.';
      const total = top.reduce((s, x) => s + x.monto, 0);
      const [a, b, c] = top;
      return [`En ${MES.format(new Date())} lo que más dinero dejó fue `, h('strong', {}, a.nombre), `: ${num(round2(a.cant))} unidades por ${money(round2(a.monto))} sin IVA (${pct(a.monto / total * 100)} de lo vendido).`,
        b ? ` Le siguen ${b.nombre}${c ? ` y ${c.nombre}` : ''}.` : ''];
    }
  },
  {
    texto: '¿Qué día se vende más?',
    responder() {
      const ventas = ventasDesde(28);
      const suma = Array(7).fill(0);
      for (const v of ventas) suma[new Date(v.fecha).getDay()] += v.total;
      const prom = suma.map((s) => s / 4);
      const mejor = prom.indexOf(Math.max(...prom)); const peor = prom.indexOf(Math.min(...prom.filter((x) => x > 0)));
      return ['En las últimas 4 semanas, el mejor día es el ', h('strong', {}, DIAS[mejor]), ` con ${money(round2(prom[mejor]))} en promedio. El más flojo es el ${DIAS[peor]} (${money(round2(prom[peor]))}): buen día para promociones.`];
    }
  },
  {
    texto: '¿Qué debo reponer esta semana?',
    responder(ctx) {
      const f = calcularPedido();
      if (!f.length) return 'Nada urgente: todos los productos cubren más de 10 días de venta y están sobre el mínimo.';
      const urg = f.slice(0, 3).map((x) => `${x.p.nombre} (quedan ${num(x.p.stock)})`).join(', ');
      return [`Hay ${f.length} productos por reponer. Los más urgentes: `, h('strong', {}, urg), '. ',
        h('a', { href: '#/pedido', onclick: (e) => { e.preventDefault(); ctx.navegar('pedido'); } }, 'Ver el pedido sugerido por proveedor')];
    }
  },
  {
    texto: '¿Cuánto gané este mes?',
    responder() {
      const ventas = ventasDelMes();
      const neto = ventas.reduce((s, v) => s + v.sub0 + v.sub15, 0);
      const costo = ventas.reduce((s, v) => s + v.lineas.reduce((a, l) => a + l.cant * l.costo, 0), 0);
      if (!neto) return 'Todavía no hay ventas este mes.';
      return ['Ganancia bruta del mes: ', h('strong', {}, money(round2(neto - costo))), ` (margen ${pct((neto - costo) / neto * 100)}), sobre ${money(round2(neto))} vendidos sin IVA. No incluye gastos como arriendo o sueldos.`];
    }
  },
  {
    texto: '¿A qué hora vendo más?',
    responder() {
      const ventas = ventasDesde(30);
      const porHora = Array(24).fill(0);
      for (const v of ventas) porHora[new Date(v.fecha).getHours()] += v.total;
      const total = porHora.reduce((a, b) => a + b, 0);
      if (!total) return 'Todavía no hay ventas suficientes.';
      // Mejor franja de dos horas seguidas
      let mejor = 0;
      for (let hr = 1; hr < 23; hr++) if (porHora[hr] + porHora[hr + 1] > porHora[mejor] + porHora[mejor + 1]) mejor = hr;
      const parte = (porHora[mejor] + porHora[mejor + 1]) / total * 100;
      return ['La franja más fuerte es de ', h('strong', {}, `${mejor}:00 a ${mejor + 2}:00`), `: concentra el ${pct(parte)} de lo vendido en los últimos 30 días. Conviene tener dos cajeros a esa hora.`];
    }
  }
];

export function tarjetaPregunta(ctx) {
  const respuesta = h('div', { class: 'preg-respuesta', 'aria-live': 'polite' }, h('p', { class: 'muted' }, 'Toca una pregunta: la respuesta sale de las ventas, compras e inventario del sistema.'));
  const chips = h('div', { class: 'preg-chips' }, PREGUNTAS.map((q) => h('button', {
    type: 'button', class: 'preg-chip', 'aria-pressed': 'false',
    onclick: (e) => {
      chips.querySelectorAll('.preg-chip').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
      respuesta.replaceChildren(h('p', { class: 'preg-p' }, h('span', { class: 'preg-q' }, q.texto), h('span', { class: 'preg-a' }, q.responder(ctx))));
    }
  }, q.texto)));
  return tarjeta('Pregúntale a tu negocio', chips, respuesta);
}
