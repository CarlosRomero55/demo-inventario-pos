// Envoltura mínima de Chart.js (cargado desde CDN con SRI). Si no carga, muestra un aviso.
import { h, money } from './ui.js';

const ACENTO = '#6e5f33';
const ACENTO_HOVER = '#564a26';
const TINTA_2 = '#4a4436';
const GRID = '#ece7da';

export function graficoBarras(contenedor, { etiquetas, valores, horizontal = false, nombre = 'Ventas', formato = money }) {
  const caja = h('div', { class: `chart-box${horizontal ? ' short' : ''}` });
  contenedor.append(caja);
  if (!window.Chart) {
    caja.append(h('p', { class: 'chart-fallback' }, 'No se pudo cargar la librería de gráficos. Los datos están en la tabla de abajo.'));
    return () => {};
  }
  const canvas = h('canvas', { role: 'img', 'aria-label': `${nombre}: gráfico de barras` });
  caja.append(canvas);
  const ejeValor = {
    beginAtZero: true,
    grid: { color: GRID, drawTicks: false },
    border: { display: false },
    ticks: { color: TINTA_2, padding: 6, callback: (v) => formato(v).replace('.00', '') }
  };
  const ejeCategoria = { grid: { display: false }, border: { color: GRID }, ticks: { color: TINTA_2, autoSkip: !horizontal, maxRotation: 0 } };
  const chart = new window.Chart(canvas, {
    type: 'bar',
    data: {
      labels: etiquetas,
      datasets: [{
        label: nombre, data: valores, backgroundColor: ACENTO, hoverBackgroundColor: ACENTO_HOVER,
        borderRadius: 4, borderSkipped: 'start', maxBarThickness: horizontal ? 22 : 26, categoryPercentage: 0.8, barPercentage: 0.9
      }]
    },
    options: {
      indexAxis: horizontal ? 'y' : 'x',
      responsive: true, maintainAspectRatio: false, animation: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#26221a', padding: 10, displayColors: false,
          callbacks: { label: (ctx) => `${nombre}: ${formato(horizontal ? ctx.parsed.x : ctx.parsed.y)}` }
        }
      },
      scales: horizontal ? { x: ejeValor, y: ejeCategoria } : { x: ejeCategoria, y: ejeValor }
    }
  });
  return () => chart.destroy();
}
