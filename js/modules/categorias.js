import * as S from '../store.js';
import { num } from '../ui.js';
import { crudSimple, nombreUnico } from './crud.js';

export default function categorias(main) {
  const cuenta = (c) => S.get('productos').filter((p) => p.categoriaId === c.id).length;
  crudSimple(main, {
    coleccion: 'categorias', contador: 'categoria', titulo: 'Categorías', singular: 'categoría',
    subtitulo: 'Agrupan los productos en reportes y filtros.',
    campos: [
      { name: 'nombre', label: 'Nombre', required: true, max: 60, validar: nombreUnico('una categoría') },
      { name: 'descripcion', label: 'Descripción', max: 140, ancho: true }
    ],
    columnas: [
      { label: 'Nombre', render: (c) => c.nombre },
      { label: 'Descripción', render: (c) => c.descripcion || '—' },
      { label: 'Productos', class: 'num', render: (c) => num(cuenta(c)) }
    ],
    enUso: (c) => (cuenta(c) ? `tiene ${cuenta(c)} producto(s) asignados.` : null)
  });
}
