// Grafici (Chart.js caricato a richiesta). Colori dal tema CSS, distrutti al cambio pagina.
let ChartLib = null;
const live = new Set();

async function lib() {
  if (!ChartLib) {
    const m = await import('chart.js');
    m.Chart.register(...m.registerables);
    ChartLib = m.Chart;
  }
  return ChartLib;
}

const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

export function destroyCharts() { for (const c of live) c.destroy(); live.clear(); }

/** Crea un grafico nel canvas indicato. type: line | bar | doughnut. */
export async function chart(canvas, { type, labels, datasets, yLabel = '', stacked = false, legend = null, tooltipFmt = null, horizontal = false }) {
  if (!canvas) return null;
  const Chart = await lib();
  if (!canvas.isConnected) return null;
  const text = css('--muted'); const grid = css('--line');
  Chart.defaults.font.family = css('--font');
  Chart.defaults.color = text;
  Chart.defaults.locale = 'it-IT';
  const round = type === 'doughnut';
  const c = new Chart(canvas, {
    type,
    data: { labels, datasets: datasets.map((d) => ({ borderWidth: type === 'line' ? 2 : 0, pointRadius: type === 'line' ? (labels.length > 60 ? 0 : 2.5) : 0, tension: 0.25, borderRadius: type === 'bar' ? 4 : 0, ...d })) },
    options: {
      responsive: true, maintainAspectRatio: false, animation: { duration: 350 },
      indexAxis: horizontal ? 'y' : 'x',
      interaction: { mode: round ? 'nearest' : 'index', intersect: round },
      plugins: {
        legend: { display: legend ?? (datasets.length > 1 || round), position: round ? 'right' : 'bottom', labels: { boxWidth: 12, usePointStyle: true } },
        tooltip: tooltipFmt ? { callbacks: { label: (ctx) => `${ctx.dataset.label ? ctx.dataset.label + ': ' : ''}${tooltipFmt(ctx.parsed?.y ?? ctx.parsed?.x ?? ctx.parsed)}` } } : {},
      },
      scales: round ? {} : {
        x: { stacked, grid: { display: horizontal, color: grid }, ticks: { maxRotation: 0, autoSkipPadding: 12 } },
        y: { stacked, grid: { color: grid, display: !horizontal }, title: { display: !!yLabel, text: yLabel }, beginAtZero: type === 'bar' },
      },
    },
  });
  live.add(c);
  return c;
}
