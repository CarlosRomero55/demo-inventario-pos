import * as S from '../store.js';
import { num } from '../ui.js';
import { crudSimple, nombreUnico } from './crud.js';

export default function proveedores(main) {
  const compras = (p) => S.get('compras').filter((c) => c.proveedorId === p.id).length;
  crudSimple(main, {
    coleccion: 'proveedores', contador: 'proveedor', titulo: 'Proveedores', singular: 'proveedor',
    subtitulo: 'Datos de contacto de quienes abastecen la ferretería.',
    campos: [
      { name: 'nombre', label: 'Razón social', required: true, max: 80, ancho: true, validar: nombreUnico('un proveedor') },
      { name: 'ruc', label: 'RUC', required: true, max: 13, ayuda: '13 dígitos, termina en 001.', attrs: { inputmode: 'numeric' },
        validar: (v, todos, item) => (!/^\d{10}001$/.test(v) ? 'El RUC debe tener 13 dígitos y terminar en 001.' : todos.some((x) => x.ruc === v && x.id !== item?.id) ? 'RUC ya registrado.' : '') },
      { name: 'contacto', label: 'Persona de contacto', max: 60 },
      { name: 'telefono', label: 'Teléfono', max: 20, validar: (v) => (/^[0-9 +()-]{7,20}$/.test(v) ? '' : 'Teléfono no válido.') },
      { name: 'email', label: 'Correo', max: 80, type: 'email', validar: (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : 'Correo no válido.') }
    ],
    columnas: [
      { label: 'Razón social', render: (p) => p.nombre },
      { label: 'RUC', render: (p) => p.ruc },
      { label: 'Contacto', render: (p) => p.contacto || '—' },
      { label: 'Teléfono', render: (p) => p.telefono || '—' },
      { label: 'Correo', render: (p) => p.email || '—' },
      { label: 'Compras', class: 'num', render: (p) => num(compras(p)) }
    ],
    enUso: (p) => (compras(p) ? `tiene ${compras(p)} compra(s) registradas.` : null)
  });
}
