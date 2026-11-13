// Datos 100 % ficticios para la demo. Generador determinista: misma semilla, mismos datos.

const CATEGORIAS = [
  { id: 1, nombre: 'Herramientas manuales', descripcion: 'Martillos, alicates, llaves y medición' },
  { id: 2, nombre: 'Eléctricos', descripcion: 'Cables, focos, tomas e interruptores' },
  { id: 3, nombre: 'Plomería', descripcion: 'Tubería PVC, accesorios y grifería' },
  { id: 4, nombre: 'Pinturas', descripcion: 'Pinturas, brochas, rodillos y lijas' },
  { id: 5, nombre: 'Tornillería y fijaciones', descripcion: 'Clavos, tornillos, tacos y selladores' },
  { id: 6, nombre: 'Jardín y agro', descripcion: 'Semillas, fertilizantes y herramientas agrícolas' }
];

const PROVEEDORES = [
  { id: 1, nombre: 'Distribuidora Ficticia Tornimax', ruc: '0999000001001', telefono: '04-000-1001', email: 'ventas@tornimax.example', contacto: 'Ricardo Mena' },
  { id: 2, nombre: 'Electro Demo del Pacífico', ruc: '0999000002001', telefono: '04-000-1002', email: 'pedidos@electrodemo.example', contacto: 'Gabriela Torres' },
  { id: 3, nombre: 'Hidrotubos Demo', ruc: '0999000003001', telefono: '04-000-1003', email: 'contacto@hidrotubos.example', contacto: 'Mario Cedeño' },
  { id: 4, nombre: 'Colores de Prueba S.A.', ruc: '0999000004001', telefono: '04-000-1004', email: 'ventas@colores.example', contacto: 'Diana Ruiz' },
  { id: 5, nombre: 'Agroinsumos Ejemplo', ruc: '0999000005001', telefono: '04-000-1005', email: 'info@agroejemplo.example', contacto: 'Héctor Bravo' }
];

const PROV_POR_CATEGORIA = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 1, 6: 5 };

// [prefijo, nombre, categoría, unidad, costo, precio, grava IVA, stock final, mínimo, popularidad, [cant mín, cant máx], stock bajo]
const PRODUCTOS = [
  ['HER', 'Martillo de uña 16 oz', 1, 'unidad', 5.20, 8.50, true, 18, 5, 3, [1, 1]],
  ['HER', 'Destornillador plano 6"', 1, 'unidad', 1.80, 3.20, true, 34, 8, 4, [1, 2]],
  ['HER', 'Destornillador estrella 6"', 1, 'unidad', 1.80, 3.20, true, 29, 8, 4, [1, 2]],
  ['HER', 'Alicate universal 8"', 1, 'unidad', 4.10, 6.90, true, 15, 5, 3, [1, 1]],
  ['HER', 'Flexómetro 5 m', 1, 'unidad', 2.60, 4.50, true, 22, 6, 4, [1, 1]],
  ['HER', 'Llave inglesa 10"', 1, 'unidad', 6.30, 10.50, true, 11, 4, 2, [1, 1]],
  ['HER', 'Sierra de arco', 1, 'unidad', 5.80, 9.75, true, 9, 3, 1.5, [1, 1]],
  ['HER', 'Nivel de aluminio 24"', 1, 'unidad', 6.90, 11.90, true, 8, 3, 1.2, [1, 1]],
  ['ELE', 'Foco LED 9 W', 2, 'unidad', 1.10, 2.25, true, 6, 15, 9, [1, 4], true],
  ['ELE', 'Cable THHN #12', 2, 'metro', 0.38, 0.65, true, 340, 100, 6, [5, 25]],
  ['ELE', 'Tomacorriente doble', 2, 'unidad', 1.40, 2.60, true, 41, 10, 5, [1, 3]],
  ['ELE', 'Interruptor simple', 2, 'unidad', 1.20, 2.30, true, 37, 10, 5, [1, 3]],
  ['ELE', 'Cinta aislante 18 m', 2, 'unidad', 0.55, 1.10, true, 5, 12, 7, [1, 2], true],
  ['ELE', 'Extensión eléctrica 3 m', 2, 'unidad', 3.20, 5.75, true, 14, 5, 2.5, [1, 1]],
  ['ELE', 'Breaker 20 A', 2, 'unidad', 4.80, 8.20, true, 2, 5, 2, [1, 2], true],
  ['PLO', 'Tubo PVC 1/2" x 6 m', 3, 'unidad', 2.90, 4.80, true, 48, 12, 5, [1, 4]],
  ['PLO', 'Codo PVC 1/2"', 3, 'unidad', 0.18, 0.40, true, 210, 50, 6, [2, 8]],
  ['PLO', 'Llave de paso 1/2"', 3, 'unidad', 3.40, 5.90, true, 17, 5, 2.5, [1, 1]],
  ['PLO', 'Teflón 1/2"', 3, 'unidad', 0.25, 0.60, true, 4, 20, 8, [1, 3], true],
  ['PLO', 'Pegamento PVC 125 ml', 3, 'unidad', 2.10, 3.75, true, 23, 6, 3.5, [1, 1]],
  ['PLO', 'Grifo de lavabo', 3, 'unidad', 9.80, 16.50, true, 7, 3, 1, [1, 1]],
  ['PLO', 'Sifón flexible', 3, 'unidad', 2.40, 4.30, true, 19, 5, 2, [1, 1]],
  ['PIN', 'Pintura látex blanca (galón)', 4, 'galón', 11.50, 18.90, true, 26, 8, 4, [1, 2]],
  ['PIN', 'Esmalte negro 1/4 galón', 4, 'unidad', 5.60, 9.40, true, 16, 5, 2, [1, 1]],
  ['PIN', 'Brocha 2"', 4, 'unidad', 1.30, 2.60, true, 3, 10, 5, [1, 2], true],
  ['PIN', 'Rodillo 9"', 4, 'unidad', 3.10, 5.50, true, 13, 5, 2.5, [1, 1]],
  ['PIN', 'Diluyente 1 litro', 4, 'unidad', 2.20, 3.90, true, 21, 6, 3, [1, 2]],
  ['PIN', 'Lija #120', 4, 'unidad', 0.22, 0.50, true, 140, 30, 5, [2, 6]],
  ['PIN', 'Empaste interior 5 kg', 4, 'unidad', 6.40, 10.90, true, 12, 4, 1.8, [1, 2]],
  ['TOR', 'Clavos 2"', 5, 'libra', 0.85, 1.60, true, 95, 25, 6, [1, 4]],
  ['TOR', 'Tornillo drywall 1" (caja x100)', 5, 'caja', 1.90, 3.40, true, 31, 8, 3.5, [1, 2]],
  ['TOR', 'Taco fisher #8 (bolsa x50)', 5, 'bolsa', 1.20, 2.30, true, 27, 8, 3.5, [1, 2]],
  ['TOR', 'Perno hexagonal 3/8"', 5, 'unidad', 0.20, 0.45, true, 180, 40, 4, [2, 12]],
  ['TOR', 'Arandela plana 3/8"', 5, 'unidad', 0.04, 0.10, true, 420, 80, 4, [4, 20]],
  ['TOR', 'Silicona transparente 280 ml', 5, 'unidad', 2.30, 4.20, true, 24, 6, 3, [1, 1]],
  ['JAR', 'Semillas de césped 1 kg', 6, 'unidad', 4.50, 7.20, false, 14, 4, 1.5, [1, 2]],
  ['JAR', 'Fertilizante 10-30-10 2 kg', 6, 'unidad', 3.80, 6.10, false, 19, 5, 2, [1, 2]],
  ['JAR', 'Machete 18"', 6, 'unidad', 4.20, 7.50, false, 10, 3, 1.5, [1, 1]],
  ['JAR', 'Manguera 15 m', 6, 'unidad', 8.40, 13.90, true, 8, 3, 1.2, [1, 1]],
  ['JAR', 'Pala cuadrada', 6, 'unidad', 7.10, 11.80, false, 6, 2, 0.8, [1, 1]]
];

const USUARIOS = [
  { id: 1, usuario: 'admin', clave: 'demo123', nombre: 'Andrea Salazar', rol: 'admin' },
  { id: 2, usuario: 'cajero', clave: 'demo123', nombre: 'Luis Andrade', rol: 'cajero' },
  { id: 3, usuario: 'cajero2', clave: 'demo123', nombre: 'Paola Vera', rol: 'cajero' }
];

export const CONFIG_INICIAL = {
  negocio: 'Ferretería El Tornillo',
  ruc: '0999999999001',
  direccion: 'Calle Ficticia 101 y Av. Demo, Guayaquil',
  telefono: '04-000-0000',
  mensajeTicket: '¡Gracias por su compra!',
  iva: 15,
  stockMinimo: 5,
  descMaxCajero: 10,
  fondoCaja: 50
};

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

function ean13(n) {
  const base = '200' + String(n).padStart(9, '0');
  let s = 0;
  for (let i = 0; i < 12; i++) s += Number(base[i]) * (i % 2 ? 3 : 1);
  return base + ((10 - (s % 10)) % 10);
}

function totales(lineas, iva) {
  let sub0 = 0, sub15 = 0, desc = 0;
  for (const l of lineas) {
    const b = l.cant * l.precio;
    const d = b * l.descPct / 100;
    desc += d;
    if (l.grava) sub15 += b - d; else sub0 += b - d;
  }
  sub0 = r2(sub0); sub15 = r2(sub15);
  const vIva = r2(sub15 * iva / 100);
  return { descuento: r2(desc), sub0, sub15, iva: vIva, total: r2(sub0 + sub15 + vIva) };
}

export function buildSeed(now = new Date()) {
  const rnd = mulberry32(20261113);
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const iva = CONFIG_INICIAL.iva;

  const productos = PRODUCTOS.map((p, i) => {
    const [pref, nombre, categoriaId, unidad, costo, precio, grava, stockFinal, minimo] = p;
    const n = PRODUCTOS.slice(0, i + 1).filter((q) => q[0] === pref).length;
    return {
      id: i + 1,
      sku: `${pref}-${String(n).padStart(3, '0')}`,
      codigo: ean13(i + 1),
      nombre, categoriaId, unidad, costo, precio, grava,
      stock: stockFinal, minimo, activo: true
    };
  });
  const meta = PRODUCTOS.map((p) => ({ peso: p[9], rango: p[10], bajo: !!p[11] }));
  const pesoTotal = meta.reduce((s, m) => s + m.peso, 0);

  const hoy = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const DIAS = 60;
  const ventas = [];
  const vendidoPorDia = productos.map(() => new Array(DIAS).fill(0));

  const elegir = (excluir) => {
    for (let intento = 0; intento < 20; intento++) {
      let x = rnd() * pesoTotal;
      for (let i = 0; i < meta.length; i++) {
        x -= meta[i].peso;
        if (x <= 0) { if (!excluir.has(i)) return i; break; }
      }
    }
    return -1;
  };

  let numVenta = 0;
  for (let d = DIAS - 1; d >= 0; d--) {
    const dia = new Date(hoy); dia.setDate(hoy.getDate() - d);
    const idx = DIAS - 1 - d;
    const dow = dia.getDay();
    const dom = dia.getDate();
    const ultimo = new Date(dia.getFullYear(), dia.getMonth() + 1, 0).getDate();
    let factor = { 0: 0.6, 1: 0.95, 2: 1, 3: 1, 4: 1.05, 5: 1.2, 6: 1.5 }[dow];
    if ([1, 2, 15, 16].includes(dom) || dom >= ultimo - 1) factor *= 1.35;
    let n = Math.round(18 * factor * (0.8 + rnd() * 0.4));
    const apertura = dow === 0 ? 9 : 8;
    const cierre = dow === 0 ? 14 : 18.5;
    const horas = [];
    for (let k = 0; k < n; k++) horas.push(apertura + rnd() * (cierre - apertura));
    horas.sort((a, b) => a - b);
    for (const hDec of horas) {
      const fecha = new Date(dia);
      fecha.setHours(Math.floor(hDec), Math.floor((hDec % 1) * 60), ri(0, 59));
      if (fecha > now) continue;
      const nLineas = 1 + Math.floor(Math.pow(rnd(), 1.6) * 4);
      const usados = new Set();
      const lineas = [];
      for (let k = 0; k < nLineas; k++) {
        const i = elegir(usados);
        if (i < 0) continue;
        usados.add(i);
        const p = productos[i];
        const cant = ri(meta[i].rango[0], meta[i].rango[1]);
        lineas.push({
          productoId: p.id, sku: p.sku, nombre: p.nombre, cant,
          precio: p.precio, costo: p.costo, grava: p.grava,
          descPct: rnd() < 0.07 ? (rnd() < 0.6 ? 5 : 10) : 0
        });
        vendidoPorDia[i][idx] += cant;
      }
      if (!lineas.length) continue;
      const t = totales(lineas, iva);
      const r = rnd();
      const pagos = { efectivo: 0, tarjeta: 0, transferencia: 0 };
      let metodo, recibido = 0;
      if (r < 0.55) {
        metodo = 'efectivo'; pagos.efectivo = t.total;
        const opciones = [t.total, Math.ceil(t.total / 5) * 5, Math.ceil(t.total / 10) * 10, Math.ceil(t.total / 20) * 20];
        recibido = r2(opciones[ri(0, 3)]);
      } else if (r < 0.8) { metodo = 'tarjeta'; pagos.tarjeta = t.total; }
      else if (r < 0.95) { metodo = 'transferencia'; pagos.transferencia = t.total; }
      else {
        metodo = 'mixto'; pagos.tarjeta = r2(t.total / 2); pagos.efectivo = r2(t.total - pagos.tarjeta);
        recibido = r2(Math.ceil(pagos.efectivo));
      }
      const hora = fecha.getHours() + fecha.getMinutes() / 60;
      const usuarioId = rnd() < 0.1 ? 1 : (hora < 13.5 ? 2 : 3);
      numVenta++;
      ventas.push({
        id: numVenta, numero: 'V-' + String(numVenta).padStart(6, '0'),
        fecha: fecha.toISOString(), usuarioId, turnoId: null,
        lineas, descGlobalPct: 0, ...t, metodo, pagos, recibido,
        vuelto: metodo === 'efectivo' || metodo === 'mixto' ? r2(recibido - pagos.efectivo) : 0,
        estado: 'emitida', anulacion: null
      });
    }
  }

  // Una venta anulada de ejemplo (hace 3 días)
  const objetivoAnulada = new Date(hoy); objetivoAnulada.setDate(hoy.getDate() - 3);
  const anulada = ventas.find((v) => new Date(v.fecha) >= objetivoAnulada && v.lineas.length === 2);
  if (anulada) {
    const f = new Date(anulada.fecha); f.setMinutes(f.getMinutes() + 12);
    anulada.estado = 'anulada';
    anulada.anulacion = { motivo: 'Cliente desistió de la compra', usuarioId: 1, fecha: f.toISOString() };
    for (const l of anulada.lineas) {
      const idx = DIAS - 1 - Math.round((hoy - new Date(new Date(anulada.fecha).toDateString())) / 86400000);
      vendidoPorDia[l.productoId - 1][idx] -= l.cant;
    }
  }

  // Compras: cada proveedor dos veces, con ventanas que no se cruzan
  const plan = [[54, 1], [47, 2], [40, 3], [33, 4], [26, 5], [19, 1], [12, 2], [5, 3]];
  const compras = [];
  const compradoTotal = productos.map(() => 0);
  plan.forEach(([diasAtras, provId], k) => {
    const fecha = new Date(hoy); fecha.setDate(hoy.getDate() - diasAtras); fecha.setHours(9, 15, 0);
    const idx = DIAS - 1 - diasAtras;
    const lineas = [];
    productos.forEach((p, i) => {
      if (PROV_POR_CATEGORIA[p.categoriaId] !== provId || meta[i].bajo) return;
      const ventana = vendidoPorDia[i].slice(idx, idx + 14).reduce((s, x) => s + x, 0);
      const cant = Math.floor(ventana * 0.9);
      if (cant <= 0) return;
      lineas.push({ productoId: p.id, nombre: p.nombre, cant, costo: p.costo });
      compradoTotal[i] += cant;
    });
    if (!lineas.length) return;
    compras.push({
      id: compras.length + 1, numero: 'C-' + String(compras.length + 1).padStart(5, '0'),
      fecha: fecha.toISOString(), proveedorId: provId, factura: `001-002-${String(4100 + k * 37).padStart(9, '0')}`,
      lineas, total: r2(lineas.reduce((s, l) => s + l.cant * l.costo, 0)), usuarioId: 1
    });
  });

  // Kardex: inventario inicial + compras + ventas + anulación, en orden cronológico
  const inicio = new Date(hoy); inicio.setDate(hoy.getDate() - DIAS); inicio.setHours(8, 0, 0);
  const eventos = [];
  for (const c of compras) for (const l of c.lineas) {
    eventos.push({ fecha: c.fecha, productoId: l.productoId, tipo: 'entrada', ref: `Compra ${c.numero}`, cant: l.cant, costo: l.costo, usuarioId: 1, motivo: '' });
  }
  for (const v of ventas) {
    for (const l of v.lineas) {
      eventos.push({ fecha: v.fecha, productoId: l.productoId, tipo: 'salida', ref: `Venta ${v.numero}`, cant: -l.cant, costo: l.costo, usuarioId: v.usuarioId, motivo: '' });
      if (v.estado === 'anulada') {
        eventos.push({ fecha: v.anulacion.fecha, productoId: l.productoId, tipo: 'entrada', ref: `Anulación ${v.numero}`, cant: l.cant, costo: l.costo, usuarioId: 1, motivo: v.anulacion.motivo });
      }
    }
  }
  eventos.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));

  // Stock inicial tal que nunca haya saldo negativo y el final coincida con el objetivo
  const iniciales = productos.map((p, i) => {
    let saldo = 0, minimo = 0;
    for (const e of eventos) if (e.productoId === p.id) { saldo += e.cant; minimo = Math.min(minimo, saldo); }
    return Math.max(p.stock - saldo, -minimo);
  });

  const kardex = [];
  const saldos = {};
  productos.forEach((p, i) => {
    saldos[p.id] = iniciales[i];
    kardex.push({ id: kardex.length + 1, fecha: inicio.toISOString(), productoId: p.id, tipo: 'entrada', ref: 'Inventario inicial', cant: iniciales[i], saldo: iniciales[i], costo: p.costo, usuarioId: 1, motivo: '' });
  });
  for (const e of eventos) {
    saldos[e.productoId] += e.cant;
    kardex.push({ id: kardex.length + 1, ...e, saldo: saldos[e.productoId] });
  }
  productos.forEach((p) => { p.stock = saldos[p.id]; });

  return {
    config: { ...CONFIG_INICIAL },
    usuarios: USUARIOS.map((u) => ({ ...u })),
    categorias: CATEGORIAS.map((c) => ({ ...c })),
    proveedores: PROVEEDORES.map((p) => ({ ...p })),
    productos, compras, ventas, kardex,
    turnos: [],
    contadores: {
      producto: productos.length, categoria: CATEGORIAS.length, proveedor: PROVEEDORES.length,
      venta: ventas.length, compra: compras.length, kardex: kardex.length, turno: 0
    },
    sesion: {}
  };
}
