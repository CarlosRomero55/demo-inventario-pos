// Proforma (cotización) a partir de la venta en curso: vista previa, PDF (imprimir → Guardar como PDF)
// y mensaje de WhatsApp listo para enviar al cliente. No descuenta stock ni registra una venta.
import * as S from '../store.js';
import { h, money, num, modal, boton, campo, aviso } from '../ui.js';
import { calcularTotales, netoLinea, ivaPct, numeroProforma as siguienteNumero } from '../domain.js';

const VALIDEZ_DIAS = 7;

// El número lo asigna el servidor: dos cajas nunca entregan la misma proforma.
async function numeroProforma() {
  const n = await siguienteNumero();
  return `PRO-${String(n).padStart(5, '0')}`;
}

function documento({ numero, cliente, lineas, descGlobal, fecha }) {
  const cfg = S.get('config');
  const t = calcularTotales(lineas, descGlobal);
  const vence = new Date(fecha); vence.setDate(vence.getDate() + VALIDEZ_DIAS);
  const f = new Intl.DateTimeFormat('es-EC', { dateStyle: 'long' });
  return h('article', { class: 'proforma' },
    h('header', { class: 'proforma-cab' },
      h('div', {}, h('p', { class: 'proforma-negocio' }, cfg.negocio), h('p', {}, `RUC ${cfg.ruc}`), h('p', {}, cfg.direccion), h('p', {}, `Tel. ${cfg.telefono}`)),
      h('div', { class: 'proforma-num' }, h('p', { class: 'proforma-tit' }, 'Proforma'), h('p', {}, numero), h('p', {}, f.format(fecha)))),
    h('p', { class: 'proforma-cliente' }, h('strong', {}, 'Cliente: '), cliente || 'Consumidor final'),
    h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Cant.'), h('th', {}, 'Descripción'), h('th', { class: 'num' }, 'P. unit.'), h('th', { class: 'num' }, 'Total'))),
      h('tbody', {}, lineas.map((l) => h('tr', {},
        h('td', {}, num(l.cant)),
        h('td', {}, l.nombre, l.grava ? '' : ' (IVA 0 %)', l.descPct ? ` · desc. ${l.descPct} %` : ''),
        h('td', { class: 'num' }, money(l.precio)),
        h('td', { class: 'num' }, money(netoLinea(l, descGlobal))))))),
    h('dl', { class: 'proforma-tot' },
      t.descuento > 0 ? [h('dt', {}, 'Descuentos'), h('dd', {}, `-${money(t.descuento)}`)] : null,
      h('dt', {}, 'Subtotal 0 %'), h('dd', {}, money(t.sub0)),
      h('dt', {}, `Subtotal ${ivaPct()} %`), h('dd', {}, money(t.sub15)),
      h('dt', {}, `IVA ${ivaPct()} %`), h('dd', {}, money(t.iva)),
      h('dt', { class: 'total' }, 'Total'), h('dd', { class: 'total' }, money(t.total))),
    h('p', { class: 'proforma-pie' }, `Precios válidos hasta el ${f.format(vence)}, sujetos a disponibilidad. Documento de demostración sin validez tributaria.`));
}

function textoWhatsApp({ numero, cliente, lineas, descGlobal }) {
  const cfg = S.get('config');
  const t = calcularTotales(lineas, descGlobal);
  const items = lineas.map((l) => `• ${num(l.cant)} × ${l.nombre}: ${money(netoLinea(l, descGlobal))}`).join('\n');
  return `Hola${cliente ? ` ${cliente}` : ''}, te envío la proforma ${numero} de ${cfg.negocio}:\n\n${items}\n\nTotal con IVA: ${money(t.total)}\nVálida por ${VALIDEZ_DIAS} días. ¿Te la separo?`;
}

export async function abrirProforma(lineas, descGlobal, cliente = '') {
  const copia = lineas.map((l) => ({ ...l }));
  let numero;
  try { numero = await numeroProforma(); } catch (e) { aviso(e.message, 'error'); return; }
  const datos = { numero, cliente: cliente || '', lineas: copia, descGlobal, fecha: new Date() };
  const vista = h('div', { class: 'proforma-vista' }, documento(datos));
  const inCliente = campo({ label: 'Nombre del cliente (opcional)', name: 'cliente', value: datos.cliente, attrs: { maxlength: 60, autocomplete: 'off' } });
  inCliente.querySelector('input').addEventListener('input', (e) => { datos.cliente = e.target.value.trim(); vista.replaceChildren(documento(datos)); });
  const wa = h('a', { class: 'btn btn-wa', target: '_blank', rel: 'noopener' }, 'Enviar por WhatsApp');
  const actualizarWa = () => { wa.href = `https://wa.me/?text=${encodeURIComponent(textoWhatsApp(datos))}`; };
  wa.addEventListener('pointerdown', actualizarWa); wa.addEventListener('focus', actualizarWa); actualizarWa();
  modal({
    titulo: `Proforma ${datos.numero}`,
    ancho: 'ancho',
    cuerpo: h('div', {}, inCliente, vista),
    acciones: [
      boton('Descargar PDF', () => {
        const area = document.getElementById('print-area');
        area.replaceChildren(documento(datos));
        window.print();
      }, { variante: 'ghost' }),
      wa
    ]
  });
}
