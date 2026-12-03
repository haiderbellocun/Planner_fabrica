import { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import type { TableroCapacidad } from './capacidadTipos';

type Opt = echarts.EChartsCoreOption;
type Bloques = TableroCapacidad['bloques'];

const FUENTE = '"Segoe UI", "Source Sans 3", Roboto, Arial, sans-serif';
const TXT = '#1C2733';
const SUAVE = '#5B6B7C';
const nf = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });

function n(v: number) { return nf.format(v); }
function p1(v: number | null) { return v == null ? '—' : `${nf1.format(v)} %`; }

function hexA(hex: string, a: number) {
  const x = parseInt(hex.slice(1), 16);
  return `rgba(${(x >> 16) & 255},${(x >> 8) & 255},${x & 255},${a})`;
}

function base(meta: { pregunta: string; hallazgo: string; fuente: string; nota?: string }, leyenda = false): Opt {
  return {
    backgroundColor: '#ffffff',
    animationDuration: 280,
    textStyle: { fontFamily: FUENTE, color: TXT },
    title: {
      text: meta.pregunta,
      subtext: meta.hallazgo,
      left: 4,
      top: 2,
      itemGap: 4,
      textStyle: { fontSize: 14, fontWeight: 600, color: TXT, width: 560, overflow: 'break' },
      subtextStyle: { fontSize: 12, color: SUAVE, width: 560, overflow: 'break', lineHeight: 16 },
    },
    graphic: [{
      type: 'text', left: 6, bottom: 4,
      style: { text: `Fuente: ${meta.fuente}${meta.nota ? `. ${meta.nota}` : ''}`, fill: '#8796A6', fontSize: 11, fontFamily: FUENTE },
    }],
    tooltip: { confine: true, textStyle: { fontSize: 12 } },
    grid: { left: 8, right: 24, top: leyenda ? 112 : 92, bottom: 42, containLabel: true },
    ...(leyenda ? { legend: { top: 68, left: 4, textStyle: { fontSize: 11 } } } : {}),
  };
}

function ejeH(nombre = 'horas', extra: Record<string, unknown> = {}) {
  return {
    type: 'value', min: 0, name: nombre, nameTextStyle: { color: SUAVE, fontSize: 11 },
    axisLabel: { color: SUAVE, fontSize: 11, formatter: (v: number) => n(v) },
    splitLine: { lineStyle: { color: '#E3E8EE' } }, axisLine: { show: false }, ...extra,
  };
}

function vacio(meta: { pregunta: string; hallazgo: string; fuente: string }, mensaje: string): Opt {
  return {
    ...base(meta),
    xAxis: { show: false }, yAxis: { show: false }, series: [],
    graphic: [
      { type: 'text', left: 'center', top: 'middle', style: { text: mensaje, fill: SUAVE, fontSize: 13, fontFamily: FUENTE } },
      { type: 'text', left: 6, bottom: 4, style: { text: `Fuente: ${meta.fuente}`, fill: '#8796A6', fontSize: 11, fontFamily: FUENTE } },
    ],
  };
}

export function opcionCascada(g: Bloques['capacidad']['cascada']): Opt {
  return {
    ...base(g),
    tooltip: { trigger: 'axis', formatter: (ps: { dataIndex: number }[]) => {
      const p = g.pasos[ps[1]?.dataIndex ?? ps[0].dataIndex];
      return `<b>${p.nombre}</b><br>${p.total ? '' : '−'}${n(p.valor)} h`;
    } },
    xAxis: { type: 'category', data: g.pasos.map((p) => p.nombre), axisTick: { show: false }, axisLabel: { interval: 0, fontSize: 11, color: TXT } },
    yAxis: ejeH('horas'),
    series: [
      { type: 'bar', stack: 'w', silent: true, itemStyle: { color: 'transparent' }, data: g.pasos.map((p) => p.base), tooltip: { show: false } },
      { type: 'bar', stack: 'w', barWidth: '52%', data: g.pasos.map((p) => ({ value: p.valor, itemStyle: { color: p.color } })),
        label: { show: true, position: 'top', fontSize: 11, color: TXT, formatter: (p: { dataIndex: number; value: number }) => `${g.pasos[p.dataIndex].total ? '' : '−'}${n(p.value)}` } },
    ],
  };
}

export function opcionArea(g: Bloques['capacidad']['area']): Opt {
  return {
    ...base(g, true),
    tooltip: { trigger: 'axis', formatter: (ps: { dataIndex: number }[]) => {
      const w = g.detalle[ps[0].dataIndex];
      return `<b>Semana del ${w.fecha}</b><br>Capacidad: ${n(w.capA)} h<br>Carga: ${n(w.carga)} h<br>Libre: ${n(w.libre)} h<br>Sobreasignado: ${n(w.exceso)} h<br>Utilización: ${p1(w.util)}${w.alTope ? ` (al tope: ${w.personas} pers.)` : ''}`;
    } },
    xAxis: { type: 'category', boundaryGap: false, data: g.etiquetas, axisTick: { show: false }, axisLabel: { fontSize: 10, color: SUAVE } },
    yAxis: ejeH('horas', { min: null }),
    series: [
      { name: 'Capacidad libre', type: 'line', symbol: 'none', color: '#1F4E8C', lineStyle: { width: 1.5 }, areaStyle: { color: hexA('#1F4E8C', 0.28) }, data: g.libre,
        markArea: g.franja ? { silent: true, itemStyle: { color: 'rgba(28,39,51,0.05)' }, data: [[{ xAxis: g.franja[0] }, { xAxis: g.franja[1] }]] } : undefined },
      { name: 'Horas sobreasignadas', type: 'line', symbol: 'none', color: '#D9822B', lineStyle: { width: 1.5 }, areaStyle: { color: hexA('#D9822B', 0.45) }, data: g.exceso,
        markLine: { silent: true, symbol: 'none', lineStyle: { color: '#5B6B7C' }, label: { show: false }, data: [{ yAxis: 0 }] } },
    ],
  };
}

export function opcionCalendario(g: Bloques['capacidad']['calendario']): Opt {
  return {
    ...base(g),
    tooltip: { trigger: 'item', formatter: (p: { data: [string, number] }) => `<b>${p.data[0]}</b><br>${nf1.format(p.data[1])} h comprometidas<br>Capacidad diaria: ${n(g.capDia)} h` },
    visualMap: {
      min: 0, max: g.max, calculable: false, orient: 'horizontal', left: 'center', bottom: 22,
      itemWidth: 12, itemHeight: 120, textStyle: { fontSize: 10.5 },
      text: [`${n(g.max)} h`, '0 h'], inRange: { color: ['#FBF1E6', '#F0C08E', '#D9822B', '#8A4A10'] },
    },
    calendar: {
      top: 108, left: 34, right: 12, bottom: 64, range: [g.desde, g.hasta], cellSize: ['auto', 16],
      splitLine: { lineStyle: { color: '#8796A6', width: 1 } },
      itemStyle: { borderColor: '#fff', borderWidth: 1.5, color: '#F4F6F9' }, yearLabel: { show: false },
      dayLabel: { firstDay: 1, nameMap: ['D', 'L', 'M', 'X', 'J', 'V', 'S'], fontSize: 10, color: SUAVE },
      monthLabel: { nameMap: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'], fontSize: 11, color: SUAVE },
    },
    series: [{ type: 'heatmap', coordinateSystem: 'calendar', data: g.puntos }],
  };
}

export function opcionPolar(g: Bloques['capacidad']['polar']): Opt {
  return {
    ...base(g, true),
    tooltip: { trigger: 'axis', formatter: (ps: { dataIndex: number }[]) => {
      const w = g.detalle[ps[0].dataIndex];
      return `<b>Semana del ${w.fecha}</b><br>Capacidad: ${n(w.capA)} h<br>Carga de fábrica: ${n(w.carga)} h<br>Utilización: ${p1(w.util)}${w.alTope ? ' (al tope)' : ''}`;
    } },
    polar: { radius: ['10%', '62%'], center: ['50%', '58%'] },
    angleAxis: { type: 'category', data: g.etiquetas, startAngle: 90, axisLabel: { fontSize: 9, color: TXT }, axisTick: { show: false } },
    radiusAxis: { min: 0, axisLabel: { show: false }, splitLine: { lineStyle: { color: '#EEF1F5' } }, axisLine: { show: false } },
    series: [
      { name: 'Capacidad ajustada', type: 'bar', coordinateSystem: 'polar', barGap: '-100%', itemStyle: { color: hexA('#1F4E8C', 0.18), borderColor: '#1F4E8C', borderWidth: 0.6 }, data: g.cap },
      { name: 'Carga de la fábrica', type: 'bar', coordinateSystem: 'polar', itemStyle: { color: '#D9822B' }, data: g.carga },
    ],
  };
}

export function opcionBullet(g: Bloques['presion']['bullet']): Opt {
  if (!g.equipos.length) return vacio(g, 'Sin equipos para los filtros seleccionados');
  return {
    ...base(g),
    tooltip: { trigger: 'axis', formatter: (ps: { dataIndex: number }[]) => {
      const x = g.equipos[ps[0].dataIndex];
      return `<b>${x.equipo}</b><br>Utilización estimada: ${p1(x.util)}<br>Real sin tope: ${p1(x.utilReal)}<br>${x.personas} personas, ${x.alTope} al tope<br>Exceso: ${n(x.exceso)} h`;
    } },
    xAxis: ejeH('% utilización', { max: 100, name: '% utilización estimada' }),
    yAxis: { type: 'category', inverse: true, data: g.equipos.map((x) => x.equipo), axisTick: { show: false }, axisLabel: { color: TXT, fontSize: 12 } },
    grid: { left: 8, right: 120, top: 92, bottom: 42, containLabel: true },
    series: [
      { type: 'bar', stack: 'r', silent: true, barWidth: 22, itemStyle: { color: '#EEF1F5' }, data: g.equipos.map(() => g.umbral) },
      { type: 'bar', stack: 'r', silent: true, barWidth: 22, itemStyle: { color: '#D5DCE4' }, data: g.equipos.map(() => 100 - g.umbral) },
      { type: 'bar', barWidth: 8, barGap: '-100%', z: 5, data: g.equipos.map((x) => ({ value: x.util, itemStyle: { color: x.color } })),
        label: { show: true, position: 'right', fontSize: 11, color: TXT, formatter: (p: { dataIndex: number; value: number }) => `${p1(p.value)}${g.equipos[p.dataIndex].alTope ? `  ${g.equipos[p.dataIndex].alTope} al tope` : ''}` } },
    ],
  };
}

export function opcionSunburst(g: Bloques['presion']['sunburst']): Opt {
  if (!g.nodos.length) return vacio(g, 'Sin carga para los filtros seleccionados');
  return {
    ...base(g),
    tooltip: { trigger: 'item', formatter: (p: { treePathInfo?: { name: string }[]; value: number }) => {
      const ruta = (p.treePathInfo || []).map((x) => x.name).filter(Boolean).join(' › ');
      return `<b>${ruta}</b><br>${n(p.value)} h comprometidas`;
    } },
    series: [{
      type: 'sunburst', center: ['50%', '58%'], radius: ['12%', '72%'], data: g.nodos.map((x) => ({
        name: x.name, value: x.value, itemStyle: { color: x.color },
        children: x.children.map((c) => ({ name: c.name, value: c.value, itemStyle: { color: hexA(x.color, 0.55) } })),
      })),
      sort: 'desc', nodeClick: false, itemStyle: { borderColor: '#fff', borderWidth: 2 },
      label: { fontSize: 11, color: '#fff' },
    }],
  };
}

export function opcionBurbujas(g: Bloques['presion']['burbujas']): Opt {
  return {
    ...base(g, true),
    tooltip: { trigger: 'item', formatter: (p: { data: { name: string }; seriesName: string; value: number[] }) => `<b>${p.data.name}</b> (${p.seriesName})<br>${p.value[0]} tareas, ${nf1.format(p.value[1])} h<br>${p.value[2]} proyecto(s)` },
    xAxis: { type: 'value', min: 0, name: 'tareas en el periodo', minInterval: 1, nameLocation: 'middle', nameGap: 28, nameTextStyle: { color: SUAVE, fontSize: 11 }, splitLine: { lineStyle: { color: '#EEF1F5' } }, axisLabel: { fontSize: 11, color: SUAVE } },
    yAxis: ejeH('horas asignadas'),
    series: g.series.map((s, i) => ({
      name: s.equipo, type: 'scatter', color: s.color, itemStyle: { opacity: 0.85, borderColor: '#fff', borderWidth: 1 },
      symbolSize: (v: number[]) => 8 + Math.sqrt(v[2] || 0) * 7,
      data: s.puntos.map((x) => ({ value: [x.x, x.y, x.z], name: x.nombre, id: x.id })),
      markLine: i === 0 ? { silent: true, symbol: 'none', lineStyle: { color: TXT, type: 'dashed' }, label: { formatter: `capacidad individual ${n(g.capRef)} h`, fontSize: 10 }, data: [{ yAxis: g.capRef }] } : undefined,
    })),
  };
}

export function opcionBox(g: Bloques['presion']['box']): Opt {
  if (!g.equipos.length) return vacio(g, 'Se necesitan al menos dos personas por equipo');
  return {
    ...base(g),
    tooltip: { trigger: 'item', formatter: (p: { seriesType: string; data: number[] | { name: string; value: number[] }; dataIndex: number; name?: string }) => {
      if (p.seriesType === 'boxplot') {
        const d = Array.isArray(p.data) && p.data.length === 6 ? p.data.slice(1) : (p.data as number[]);
        return `<b>${g.equipos[p.dataIndex]}</b><br>Mediana: ${p1(d[2])}<br>Q1–Q3: ${p1(d[1])} – ${p1(d[3])}`;
      }
      const punto = p.data as { name: string; value: number[] };
      return `<b>${punto.name}</b><br>${p1(punto.value[1])}`;
    } },
    xAxis: [
      { type: 'category', data: g.equipos, axisTick: { show: false }, axisLabel: { fontSize: 11, interval: 0, color: TXT } },
      { type: 'value', min: -0.5, max: Math.max(0, g.equipos.length - 0.5), show: false },
    ],
    yAxis: ejeH('% utilización estimada', { max: 100 }),
    series: [
      { type: 'boxplot', data: g.cajas, boxWidth: [18, 48], itemStyle: { color: 'rgba(31,78,140,0.08)', borderColor: '#1F4E8C' } },
      { type: 'scatter', xAxisIndex: 1, data: g.puntos.map((x) => ({ value: [x.x, x.y], name: x.nombre, id: x.id, itemStyle: { color: x.color } })), symbolSize: 7 },
    ],
  };
}

export function opcionSankey(g: Bloques['proyectos']['sankey']): Opt {
  if (!g.links.length) return vacio(g, 'Sin flujo de horas para los filtros seleccionados');
  return {
    ...base(g),
    tooltip: { trigger: 'item', formatter: (p: { dataType: string; data: { source?: string; target?: string; value?: number }; name: string; value: number }) => p.dataType === 'edge' ? `${p.data.source} → ${p.data.target}: <b>${n(p.data.value || 0)} h</b>` : `<b>${p.name}</b>: ${n(p.value)} h` },
    series: [{
      type: 'sankey', top: 100, bottom: 28, left: 8, right: 160, nodeWidth: 12, nodeGap: 10, draggable: false,
      data: g.nodos.map((x) => ({ name: x.name, itemStyle: { color: x.color } })),
      links: g.links,
      lineStyle: { color: 'source', opacity: 0.3, curveness: 0.5 },
      label: { fontSize: 11, color: TXT, formatter: (p: { name: string; value: number }) => `${p.name.length > 28 ? `${p.name.slice(0, 27)}…` : p.name}  ${n(p.value)} h` },
    }],
  };
}

export function opcionBump(g: Bloques['proyectos']['bump']): Opt {
  if (!g.series.length) return vacio(g, 'Sin proyectos con horas en estas semanas');
  return {
    ...base(g),
    tooltip: { trigger: 'item', formatter: (p: { seriesName: string; seriesIndex: number; dataIndex: number; value: number }) => {
      const s = g.series[p.seriesIndex];
      return `<b>${s.nombre}</b><br>Semana del ${g.fechas[p.dataIndex]}: puesto ${p.value}<br>${n(s.horas[p.dataIndex])} h`;
    } },
    grid: { right: 130, left: 16, top: 92, bottom: 42, containLabel: true },
    xAxis: { type: 'category', data: g.etiquetas, boundaryGap: false, axisTick: { show: false }, axisLabel: { fontSize: 10, color: SUAVE } },
    yAxis: { type: 'value', inverse: true, min: 1, max: 10, interval: 1, axisLabel: { fontSize: 11, color: SUAVE, formatter: '{value}°' }, splitLine: { show: false } },
    series: g.series.map((s) => ({
      name: s.nombre, type: 'line', smooth: 0.3, symbol: 'circle', symbolSize: 13, color: s.color, lineStyle: { width: 3 },
      data: s.puestos,
      label: { show: true, position: 'inside', fontSize: 9, color: '#fff', formatter: (p: { value: number }) => String(p.value) },
      endLabel: { show: true, fontSize: 11, color: s.color, formatter: () => (s.nombre.length > 22 ? `${s.nombre.slice(0, 21)}…` : s.nombre) },
    })),
  };
}

export function opcionPrioridad(g: Bloques['proyectos']['prioridad']): Opt {
  if (!g.estados.length) return vacio(g, 'Sin tareas pendientes en el periodo');
  return {
    ...base(g, true),
    tooltip: { trigger: 'axis', formatter: (ps: { dataIndex: number; marker: string; seriesName: string; value: number }[]) => {
      const d = g.detalle[ps[0].dataIndex];
      let t = `<b>${g.estados[ps[0].dataIndex]}</b>: ${d.n} tareas (${d.vencidas} vencidas)`;
      ps.forEach((p) => { if (p.value) t += `<br>${p.marker}${p.seriesName}: ${p1(p.value)}`; });
      return t;
    } },
    xAxis: ejeH('% de las tareas', { max: 100 }),
    yAxis: { type: 'category', inverse: true, data: g.estados, axisTick: { show: false }, axisLabel: { color: TXT, fontSize: 11 } },
    series: g.series.map((s) => ({
      name: s.nombre, type: 'bar', stack: 'p', barWidth: 18, color: s.color, data: s.datos,
      label: { show: true, fontSize: 10, color: s.claro ? TXT : '#fff', formatter: (p: { value: number }) => (p.value >= 12 ? `${Math.round(p.value)} %` : '') },
    })),
  };
}

export function opcionTiempos(g: Bloques['proyectos']['tiempos']): Opt {
  if (!g.valores.some((v) => v > 0)) return vacio(g, 'Sin tareas pendientes con fecha límite');
  const colores = g.valores.map((_, i) => (i < 2 ? '#B3261E' : i < 4 ? '#C98A00' : '#C3CBD5'));
  return {
    ...base(g),
    tooltip: { trigger: 'axis', formatter: (ps: { dataIndex: number }[]) => {
      const i = ps[0].dataIndex;
      return `<b>${g.etiquetas[i]}</b><br>${g.valores[i]} tareas pendientes<br>${n(g.horas[i])} h estimadas`;
    } },
    xAxis: { type: 'category', data: g.etiquetas, axisTick: { show: false }, axisLabel: { fontSize: 10, interval: 0, color: TXT } },
    yAxis: ejeH('tareas pendientes', { minInterval: 1 }),
    series: [{
      type: 'bar', data: g.valores.map((v, i) => ({ value: v, itemStyle: { color: colores[i] } })),
      label: { show: true, position: 'top', fontSize: 11, color: TXT, formatter: (p: { value: number; dataIndex: number }) => (p.value ? `${p.value}\n${n(g.horas[p.dataIndex])} h` : '') },
      markLine: { silent: true, symbol: 'none', lineStyle: { color: TXT, type: 'dashed' }, label: { formatter: `corte ${g.corte}`, fontSize: 10 }, data: [{ xAxis: 'Hoy' }] },
    }],
  };
}

export function opcionAvance(g: Bloques['produccion']['avance']): Opt {
  if (!g.tipos.length) return vacio(g, 'Sin materiales para el filtro');
  return {
    ...base(g, true),
    tooltip: { trigger: 'axis', formatter: (ps: { dataIndex: number }[]) => {
      const x = g.tipos[ps[0].dataIndex];
      return `<b>${x.tipo}</b><br>${n(x.completadosN)} completados de ${n(x.requeridos)}<br>${n(x.pendientesN)} pendientes${x.conEstandar ? `, ${n(x.hPend)} h` : ' (sin estándar)'}`;
    } },
    xAxis: ejeH('% de los materiales', { max: 100 }),
    yAxis: { type: 'category', inverse: true, data: g.tipos.map((x) => x.etiqueta), axisTick: { show: false }, axisLabel: { color: TXT, fontSize: 10.5 } },
    series: [
      { name: 'Completados', type: 'bar', stack: 'a', barWidth: 12, color: '#7D8A99', data: g.tipos.map((x) => x.completados),
        label: { show: true, fontSize: 10, color: '#fff', formatter: (p: { value: number }) => (p.value >= 10 ? `${Math.round(p.value)} %` : '') } },
      { name: 'Pendientes', type: 'bar', stack: 'a', color: hexA('#1B8A8F', 0.75), data: g.tipos.map((x) => x.pendientes) },
    ],
  };
}

export function opcionTreemap(g: Bloques['produccion']['treemap']): Opt {
  if (!g.nodos.length) return vacio(g, 'Sin horas estándar pendientes');
  return {
    ...base(g),
    legend: { top: 68, left: 4, data: g.leyenda.map((l) => l.nombre), textStyle: { fontSize: 11 }, selectedMode: false },
    tooltip: { trigger: 'item', formatter: (p: { treePathInfo?: { name: string }[]; value: number }) => {
      const ruta = (p.treePathInfo || []).map((x) => x.name).filter(Boolean).join(' › ');
      return `<b>${ruta}</b><br>${n(p.value)} h estándar pendientes`;
    } },
    series: [{
      type: 'treemap', top: 108, bottom: 28, left: 4, right: 4, roam: false, nodeClick: false, breadcrumb: { show: false },
      data: g.nodos.map((x) => ({
        name: x.name, value: x.value,
        children: x.children.map((c) => ({ name: c.name, value: c.value, itemStyle: { color: c.color } })),
      })),
      levels: [
        {},
        { itemStyle: { borderColor: '#fff', borderWidth: 3, gapWidth: 3 }, upperLabel: { show: true, height: 18, color: TXT, fontSize: 11, fontWeight: 600 } },
        { itemStyle: { borderColor: '#fff', borderWidth: 1, gapWidth: 1 }, label: { fontSize: 10, color: '#fff' } },
      ],
    }, ...g.leyenda.map((l) => ({ name: l.nombre, type: 'bar', data: [], color: l.color }))],
    xAxis: { show: false }, yAxis: { show: false },
  };
}

export function opcionCombo(g: Bloques['plan']['combo']): Opt {
  if (!g.etiquetas.length) return vacio(g, 'No hay semanas planificadas');
  return {
    ...base(g, true),
    tooltip: { trigger: 'axis', formatter: (ps: { dataIndex: number }[]) => {
      const w = g.detalle[ps[0].dataIndex];
      return `<b>Semana del ${w.fecha}</b><br>Planificado: ${n(w.plan)} h<br>Capacidad: ${n(w.capA)} h<br>Utilización planificada: ${p1(w.util)} (real ${p1(w.utilReal)})`;
    } },
    xAxis: { type: 'category', data: g.etiquetas, axisTick: { show: false }, axisLabel: { color: SUAVE, fontSize: 11 } },
    yAxis: [
      ejeH(''),
      ejeH('', { max: 100, splitLine: { show: false }, position: 'right', axisLabel: { formatter: (v: number) => `${v} %`, color: SUAVE, fontSize: 11 } }),
    ],
    series: [
      { name: 'Horas planificadas', type: 'bar', barWidth: '46%', color: '#6A4C93', data: g.horas,
        label: { show: true, position: 'insideBottom', fontSize: 11, color: '#fff', formatter: (p: { value: number }) => (p.value >= 300 ? `${n(p.value)} h` : '') } },
      { name: '% de capacidad (tope 100 %)', type: 'line', yAxisIndex: 1, symbol: 'circle', symbolSize: 8, color: '#16325C', data: g.pct,
        label: { show: true, position: 'top', fontSize: 11, color: '#16325C', formatter: (p: { value: number }) => `${Math.round(p.value)} %` } },
    ],
  };
}

export function opcionHeat(g: Bloques['plan']['heatmap']): Opt {
  if (!g.personas.length) return vacio(g, 'Sin personas planificadas para los filtros');
  const data: { value: number[]; id: string }[] = [];
  g.personas.forEach((p, i) => {
    p.celdas.forEach((c, j) => {
      if (!c) return;
      data.push({ value: [j, i, c.pct, c.horas, c.tareas, c.real], id: p.id });
    });
  });
  return {
    ...base(g),
    tooltip: { trigger: 'item', formatter: (p: { data: { value: number[] } }) => {
      const d = p.data.value;
      const persona = g.personas[d[1]];
      return `<b>${persona.nombre}</b><br>Semana del ${g.fechas[d[0]]}<br>${nf1.format(d[3])} h, ${d[4]} tarea(s)<br>Ocupación: ${d[2]} %${d[5] > 100 ? ` (real ${d[5]} %, al tope)` : ''}`;
    } },
    grid: { left: 8, right: 16, top: 100, bottom: 64, containLabel: true },
    xAxis: { type: 'category', data: g.semanas, axisTick: { show: false }, axisLabel: { color: SUAVE, fontSize: 11 } },
    yAxis: { type: 'category', data: g.personas.map((p) => p.nombre), inverse: true, axisTick: { show: false }, axisLabel: { fontSize: 10.5, color: TXT } },
    visualMap: {
      type: 'piecewise', orient: 'horizontal', left: 'center', bottom: 22, itemWidth: 14, itemHeight: 10,
      textStyle: { fontSize: 10.5 }, dimension: 2,
      pieces: [
        { lt: 50, label: '< 50 %', color: '#E6E0EF' },
        { gte: 50, lt: g.umbral, label: `50–${g.umbral} %`, color: '#BFAED6' },
        { gte: g.umbral, lt: 100, label: `${g.umbral}–99 %`, color: '#8C6BB8' },
        { gte: 100, label: '100 % (al tope)', color: '#3E2466' },
      ],
    },
    series: [{
      type: 'heatmap', data,
      itemStyle: { borderColor: '#fff', borderWidth: 1 },
      label: { show: true, fontSize: 10, formatter: (p: { data: { value: number[] } }) => `${p.data.value[2]} %` },
    }],
  };
}

export function Grafica({ option, height, onClick }: { option: Opt; height: number; onClick?: (evento: { dataIndex: number; data?: { id?: string } }) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);
  const click = useRef(onClick);
  click.current = onClick;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const c = echarts.init(el, undefined, { renderer: 'canvas' });
    chart.current = c;
    c.on('click', (evento) => {
      const data = evento.data && typeof evento.data === 'object' ? evento.data as { id?: string } : undefined;
      click.current?.({ dataIndex: evento.dataIndex ?? 0, data });
    });
    const ro = new ResizeObserver(() => c.resize());
    ro.observe(el);
    return () => { ro.disconnect(); c.dispose(); chart.current = null; };
  }, []);

  useEffect(() => { chart.current?.setOption(option, true); }, [option]);
  return <div ref={ref} style={{ height, width: '100%' }} />;
}
