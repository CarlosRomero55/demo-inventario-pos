// Escáner de códigos de barras con la cámara (funciona también en iPhone):
// usa el lector nativo del navegador si existe y, si no, uno en WebAssembly servido desde esta misma demo.
// También dibuja códigos EAN-13 en SVG para poder probarlo desde otra pantalla.
import { h, modal, boton } from '../ui.js';

let cargaLector = null;

function cargarScript(src) {
  return new Promise((ok, mal) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => mal(new Error('No se pudo cargar el lector'));
    document.head.append(s);
  });
}

async function crearDetector() {
  const formatos = ['ean_13', 'ean_8', 'upc_a', 'code_128', 'qr_code'];
  if ('BarcodeDetector' in window) {
    try {
      const soportados = await window.BarcodeDetector.getSupportedFormats();
      if (soportados.includes('ean_13')) return new window.BarcodeDetector({ formats: formatos });
    } catch { /* se usa el lector propio */ }
  }
  cargaLector ||= cargarScript(new URL('js/vendor/barcode-detector.js', document.baseURI).href);
  await cargaLector;
  const api = window.BarcodeDetectionAPI;
  api.prepareZXingModule({
    overrides: {
      locateFile: (ruta, prefijo) => (ruta.endsWith('.wasm') ? new URL('js/vendor/zxing_reader.wasm', document.baseURI).href : prefijo + ruta)
    }
  });
  return new api.BarcodeDetector({ formats: formatos });
}

function pitido() {
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const o = ac.createOscillator(); const g = ac.createGain();
    o.frequency.value = 1760; g.gain.value = 0.08; o.connect(g).connect(ac.destination);
    o.start(); o.stop(ac.currentTime + 0.09); o.onended = () => ac.close();
  } catch { /* sin sonido */ }
  navigator.vibrate?.(60);
}

/** Abre la cámara y llama a alLeer(codigo) con el primer código leído. */
export function abrirEscaner(alLeer) {
  const video = h('video', { class: 'esc-video', playsinline: true, muted: true, autoplay: true });
  const estado = h('p', { class: 'esc-estado', role: 'status' }, 'Encendiendo la cámara…');
  const marco = h('div', { class: 'esc-visor' }, video, h('div', { class: 'esc-marco', 'aria-hidden': 'true' }, h('span', { class: 'esc-laser' })));
  const manual = h('input', { type: 'text', inputmode: 'numeric', placeholder: 'O escribe el código', 'aria-label': 'Código de barras', class: 'esc-manual' });
  let flujo = null; let activo = true;

  const m = modal({
    titulo: 'Escanear producto',
    cuerpo: h('div', { class: 'esc' }, marco, estado,
      h('form', { class: 'esc-form', onsubmit: (e) => { e.preventDefault(); if (manual.value.trim()) terminar(manual.value.trim()); } }, manual, boton('Agregar', null, { type: 'submit', variante: 'ghost' }))),
    acciones: [boton('Cancelar', () => m.cerrar(), { variante: 'ghost' })]
  });
  m.dlg.classList.add('modal-escaner');
  m.dlg.addEventListener('close', () => { activo = false; flujo?.getTracks().forEach((t) => t.stop()); });

  function terminar(codigo) {
    if (!activo) return;
    activo = false; pitido(); marco.classList.add('esc-ok');
    setTimeout(() => { m.cerrar(); alLeer(codigo); }, 250);
  }

  (async () => {
    if (!navigator.mediaDevices?.getUserMedia) { estado.textContent = 'Este navegador no permite usar la cámara. Escribe el código abajo.'; return; }
    try {
      flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false });
      if (!activo) { flujo.getTracks().forEach((t) => t.stop()); return; }
      video.srcObject = flujo; await video.play();
      estado.textContent = 'Apunta al código de barras del producto.';
    } catch {
      estado.textContent = 'No se pudo usar la cámara (permiso denegado o sin cámara). Escribe el código abajo.';
      return;
    }
    let detector;
    try { detector = await crearDetector(); } catch { estado.textContent = 'No se pudo cargar el lector. Escribe el código abajo.'; return; }
    while (activo) {
      try {
        if (video.readyState >= 2) {
          const r = await detector.detect(video);
          if (r.length) { terminar(r[0].rawValue); break; }
        }
      } catch { /* cuadro ilegible: se intenta con el siguiente */ }
      await new Promise((ok) => setTimeout(ok, 180));
    }
  })();
  return m;
}

// ---------- EAN-13 en SVG ----------
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
const PARIDAD = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

export function codigoBarrasSVG(codigo, { alto = 60 } = {}) {
  if (!/^\d{13}$/.test(codigo)) return h('span', { class: 'muted' }, codigo);
  const d = codigo.split('').map(Number);
  let bits = '101';
  for (let i = 1; i <= 6; i++) bits += (PARIDAD[d[0]][i - 1] === 'L' ? L : G)[d[i]];
  bits += '01010';
  for (let i = 7; i <= 12; i++) bits += R[d[i]];
  bits += '101';
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const ancho = bits.length + 22;
  svg.setAttribute('viewBox', `0 0 ${ancho} ${alto + 14}`);
  svg.setAttribute('class', 'barcode');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `Código de barras ${codigo}`);
  const fondo = document.createElementNS(ns, 'rect');
  fondo.setAttribute('width', ancho); fondo.setAttribute('height', alto + 14); fondo.setAttribute('fill', '#fff');
  svg.append(fondo);
  [...bits].forEach((b, i) => {
    if (b !== '1') return;
    const r = document.createElementNS(ns, 'rect');
    r.setAttribute('x', 11 + i); r.setAttribute('y', 2); r.setAttribute('width', 1); r.setAttribute('height', alto);
    svg.append(r);
  });
  const t = document.createElementNS(ns, 'text');
  t.setAttribute('x', ancho / 2); t.setAttribute('y', alto + 12); t.setAttribute('text-anchor', 'middle'); t.setAttribute('font-size', '10'); t.setAttribute('font-family', 'monospace');
  t.textContent = codigo;
  svg.append(t);
  return svg;
}

/** Hoja de etiquetas para probar el escáner desde otro dispositivo. */
export function verEtiquetas(productos) {
  modal({
    titulo: 'Códigos para probar el escáner',
    ancho: 'ancho',
    cuerpo: h('div', {},
      h('p', { class: 'muted' }, 'Abre esta demo en tu celular, toca "Escanear" y apunta a uno de estos códigos en esta pantalla (o imprímelos).'),
      h('div', { class: 'etiquetas' }, productos.map((p) => h('figure', { class: 'etiqueta' }, codigoBarrasSVG(p.codigo), h('figcaption', {}, p.nombre))))),
    acciones: [boton('Imprimir', () => {
      // Se imprime solo el área de impresión (ver @media print en styles.css).
      const area = document.getElementById('print-area');
      area.replaceChildren(h('div', { class: 'etiquetas etiquetas-imp' }, productos.map((p) => h('figure', { class: 'etiqueta' }, codigoBarrasSVG(p.codigo), h('figcaption', {}, p.nombre)))));
      window.print();
    }, { variante: 'ghost' })]
  });
}
