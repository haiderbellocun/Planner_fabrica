// Cálculos puros de Capacidad Operativa (sin React) para poder probarlos.
//
// Dos lentes distintas, que NO deben mezclarse en una misma fila de indicadores:
//  - Carga del período: horas asignadas a las semanas del período elegido frente a la
//    capacidad de ESAS semanas (capacidad semanal × nº de semanas).
//  - Backlog total: todo lo pendiente, sin importar vencimiento, frente a UNA semana de
//    capacidad (misma lente que Capacidad de Fábrica). Se expresa en semanas equivalentes.
import type { CapacityForecastMember } from '@/hooks/useReports';
import {
  addCalendarDays, businessDaysInWeek, formatISODate, holidaysForYear, isBusinessDay,
  localISODate, mondayOf, remainingBusinessDaysFrom,
} from '../../server/src/utils/colombiaCalendar';

export type PeriodKey = 'current' | 'next' | 'next4';
export type Tone = 'available' | 'good' | 'warning' | 'critical';

export interface PeriodSnapshot {
  horas: number;
  capacidad: number;
  holgura: number;
  pct: number;
  /** % real (sin redondear): es el que clasifica la banda. */
  pctExact: number;
}

type MemberCapacity = Pick<CapacityForecastMember, 'weekly_hours_capacity' | 'current' | 'weeks'>;

const round2 = (n: number) => Math.round(n * 100) / 100;

// ---------------------------------------------------------------------------------------------
// OCUPACIÓN SEMANAL — definición única para Reportes › Equipo, Capacidad y Capacidad Operativa:
//   ocupación (%) = horas comprometidas de la semana ÷ capacidad semanal del equipo × 100
//  · horas comprometidas = horas ESTIMADAS de tareas sin completar vencidas o con vencimiento esta
//    semana (carga_semana_actual del backend). Las tareas sin horas estimadas NO suman horas.
//  · población = personas activas con cargo (la que devuelve capacity-forecast).
//  · se calcula con precisión completa y solo se redondea al mostrarla (entero).
// Cualquier tarjeta de ocupación semanal debe salir de estas funciones; no se calcula por separado.
// ---------------------------------------------------------------------------------------------

/** Porcentaje con precisión completa (`exact`) y entero para mostrar (`pct`). Capacidad ≤ 0 → 0. */
export function occupancyPct(horas: number, capacidad: number): { exact: number; pct: number } {
  // horas × 100 ÷ capacidad (y no horas ÷ capacidad × 100): evita errores de coma flotante justo en los límites.
  const exact = capacidad > 0 ? (horas * 100) / capacidad : 0;
  return { exact, pct: Math.round(exact) };
}

type WeeklyMember = Pick<CapacityForecastMember, 'weekly_hours_capacity'> & {
  current: Pick<CapacityForecastMember['current'], 'carga_semana_actual'> &
    Partial<Pick<CapacityForecastMember['current'], 'capacidad' | 'carga_semana_actual_aprox' | 'unidades_semana_actual_sin_estimacion'>>;
};

export interface WeeklyOccupancy {
  horas: number;
  capacidad: number;
  holgura: number;
  /** Indicador oficial: solo horas realmente estimadas. */
  pctExact: number;
  pct: number;
  /** Tareas activas de la semana sin horas: la ocupación real podría ser mayor. */
  tareasSinEstimar: number;
  /** Estado de la ocupación semanal oficial (escala única, clasificada con el % real). */
  band: OccupancyBand;
  /** Estimación referencial (promedio de las tareas con horas). Nunca sustituye al indicador oficial. */
  estimacion: { horas: number; pctExact: number; pct: number } | null;
}

export function weeklyOccupancy(members: WeeklyMember[]): WeeklyOccupancy {
  let horas = 0, capacidad = 0, aprox = 0, sinEstimar = 0, hayAprox = false;
  for (const m of members) {
    horas += m.current.carga_semana_actual;
    capacidad += m.current.capacidad ?? m.weekly_hours_capacity;
    sinEstimar += m.current.unidades_semana_actual_sin_estimacion ?? 0;
    if (m.current.carga_semana_actual_aprox != null) { aprox += m.current.carga_semana_actual_aprox; hayAprox = true; }
  }
  const oficial = occupancyPct(horas, capacidad);
  const est = occupancyPct(aprox, capacidad);
  return {
    horas: round2(horas),
    capacidad: round2(capacidad),
    holgura: round2(capacidad - horas),
    pctExact: oficial.exact,
    pct: oficial.pct,
    tareasSinEstimar: sinEstimar,
    band: occupancyBand(oficial.exact),
    estimacion: sinEstimar > 0 && hayAprox ? { horas: round2(aprox), pctExact: est.exact, pct: est.pct } : null,
  };
}

type BacklogMember = Pick<CapacityForecastMember, 'weekly_hours_capacity'> & {
  backlog: Pick<CapacityForecastMember['backlog'], 'horas_total'> & Partial<Pick<CapacityForecastMember['backlog'], 'unidades_sin_estimacion'>>;
};

export interface TotalOccupancy {
  /** Todo lo pendiente (sin importar el vencimiento) de la capacidad activa. */
  horasActivas: number;
  capacidadSemanal: number;
  pctExact: number;
  /** Con un decimal (puede superar 100 %: 200 % ≈ dos semanas de trabajo acumulado). */
  pct: number;
  /** Semanas de trabajo acumulado con la capacidad actual (un decimal). */
  semanas: number;
  /** Horas pendientes de personas inactivas, sin cargo o sin responsable: no entran en la capacidad activa. */
  fueraDeCapacidad: number;
  tareasSinEstimar: number;
}

/**
 * Ocupación total (antes «carga acumulada») = todo el trabajo pendiente de la población activa con cargo ÷ su capacidad de UNA semana.
 * `horasPendientesTotales` (opcional) es el total pendiente de la fábrica; la diferencia con las horas de la
 * población activa se conserva aparte como «fuera de la capacidad activa» (no desaparece de los reportes).
 */
export function totalOccupancy(members: BacklogMember[], horasPendientesTotales?: number): TotalOccupancy {
  let horas = 0, capacidad = 0, sinEstimar = 0;
  for (const m of members) {
    horas += m.backlog.horas_total;
    capacidad += m.weekly_hours_capacity;
    sinEstimar += m.backlog.unidades_sin_estimacion ?? 0;
  }
  const { exact } = occupancyPct(horas, capacidad);
  const fuera = horasPendientesTotales == null ? 0 : Math.max(0, horasPendientesTotales - horas);
  return {
    horasActivas: round2(horas),
    capacidadSemanal: round2(capacidad),
    pctExact: exact,
    pct: Math.round(exact * 10) / 10,
    semanas: capacidad > 0 ? Math.round((horas / capacidad) * 10) / 10 : 0,
    fueraDeCapacidad: fuera < 0.05 ? 0 : Math.round(fuera * 10) / 10,
    tareasSinEstimar: sinEstimar,
  };
}

/**
 * Tareas sin horas estimadas que NO están en la ocupación del período elegido y podrían aumentarla:
 * esta semana = las activas con vencimiento hasta fin de semana; próxima semana y próximas 4 semanas
 * = todas las pendientes sin horas (el reparto semanal solo usa horas estimadas).
 */
export function unestimatedTasksForPeriod(
  rows: (Pick<CapacityForecastMember, 'current' | 'backlog'>)[],
  period: PeriodKey,
): number {
  return rows.reduce(
    (s, r) => s + (period === 'current' ? r.current.unidades_semana_actual_sin_estimacion : r.backlog.unidades_sin_estimacion),
    0,
  );
}

// ---------------------------------------------------------------------------------------------
// BANDAS DE OCUPACIÓN SEMANAL — escala institucional única (se clasifica con el % real, sin redondear):
//   < 50 %            Baja carga       (capacidad disponible; no es subutilización por defecto)
//   50 % – 85 %       Disponible
//   > 85 % – 100 %    Alta ocupación
//   > 100 %           Sobrecarga
// Solo aplica a ocupación semanal/proyectada. La «Carga acumulada» y el riesgo de proyectos NO usan estas bandas.
// `tone` conecta con los tokens semánticos: available = info (azul suave), good = success (verde),
// warning = ámbar, critical = destructivo.
// ---------------------------------------------------------------------------------------------
export type OccupancyLevel = 'low' | 'available' | 'high' | 'over';

export const OCCUPANCY_THRESHOLDS = { AVAILABLE_FROM: 50, HIGH_ABOVE: 85, OVER_ABOVE: 100 } as const;

export interface OccupancyBand {
  level: OccupancyLevel;
  tone: Tone;
  label: string;
}

const OCCUPANCY_BANDS: Record<OccupancyLevel, OccupancyBand> = {
  low: { level: 'low', tone: 'available', label: 'Baja carga' },
  available: { level: 'available', tone: 'good', label: 'Disponible' },
  high: { level: 'high', tone: 'warning', label: 'Alta ocupación' },
  over: { level: 'over', tone: 'critical', label: 'Sobrecarga' },
};

export const OCCUPANCY_LEVELS: OccupancyLevel[] = ['low', 'available', 'high', 'over'];

export function occupancyLevel(pctExact: number): OccupancyLevel {
  if (pctExact > OCCUPANCY_THRESHOLDS.OVER_ABOVE) return 'over';
  if (pctExact > OCCUPANCY_THRESHOLDS.HIGH_ABOVE) return 'high';
  if (pctExact >= OCCUPANCY_THRESHOLDS.AVAILABLE_FROM) return 'available';
  return 'low';
}

/** Estado (nivel, etiqueta y tono) de una ocupación semanal. Recibe el % REAL, no el redondeado. */
export function occupancyBand(pctExact: number): OccupancyBand {
  return OCCUPANCY_BANDS[occupancyLevel(pctExact)];
}

export function occupancyBandByLevel(level: OccupancyLevel): OccupancyBand {
  return OCCUPANCY_BANDS[level];
}

/**
 * Texto del % para mostrarlo junto a su estado. Es entero, salvo cuando redondear lo pondría en otra banda
 * (p. ej. 100,4 % es Sobrecarga y no puede leerse «100 %»): entonces añade los decimales mínimos necesarios.
 */
export function formatOccupancyPct(pctExact: number): string {
  const level = occupancyLevel(pctExact);
  if (occupancyLevel(Math.round(pctExact)) === level) return `${Math.round(pctExact)}%`;
  for (let d = 1; d <= 3; d++) {
    const t = pctExact.toFixed(d);
    if (occupancyLevel(Number(t)) === level) return `${t}%`;
  }
  return `${pctExact.toFixed(3)}%`;
}

/** Ocupación semanal real de una persona (carga de la semana ÷ horas hábiles de esa semana). */
export function memberWeeklyPctExact(m: WeeklyMember): number {
  const capacidad = m.current.capacidad ?? m.weekly_hours_capacity;
  return occupancyPct(m.current.carga_semana_actual, capacidad).exact;
}

export interface OccupancyCounts extends Record<OccupancyLevel, number> {
  /** Personas con capacidad semanal 0: no se pueden clasificar y no entran en ningún contador. */
  sinCapacidad: number;
}

/** Colaboradores por estado, a partir de su % real individual (no de los risk_counts del backend). */
export function occupancyCounts(members: WeeklyMember[]): OccupancyCounts {
  const counts: OccupancyCounts = { low: 0, available: 0, high: 0, over: 0, sinCapacidad: 0 };
  for (const m of members) {
    if (!(m.weekly_hours_capacity > 0)) { counts.sinCapacidad++; continue; }
    counts[occupancyLevel(memberWeeklyPctExact(m))]++;
  }
  return counts;
}

// Días hábiles que quedan en la semana, contando hoy. Festivos de Colombia no cuentan. Sábado y domingo = 0.
export function remainingBusinessDays(date: Date): number {
  return remainingBusinessDaysFrom(localISODate(date));
}

function businessDaysOf(date: Date): number {
  return businessDaysInWeek(mondayOf(localISODate(date)));
}

export function remainingWeekCapacity(weeklyCapacity: number, date: Date = new Date()): number {
  const inWeek = businessDaysOf(date);
  if (inWeek <= 0) return 0;
  return round2((weeklyCapacity / inWeek) * remainingBusinessDays(date));
}

// Lo que queda de la semana. `totalWeekly` es la capacidad de ESA semana (ya sin festivos).
// Si ya no queda ningún día hábil se usa la capacidad de la semana completa, para no mostrar 0 %.
export function currentWeekCapacityForTrend(totalWeekly: number, date: Date = new Date()): number {
  const remaining = remainingWeekCapacity(totalWeekly, date);
  return remaining > 0 ? remaining : totalWeekly;
}

export function periodSnapshot(member: MemberCapacity, period: PeriodKey): PeriodSnapshot {
  const capacidadSemana = member.weekly_hours_capacity;
  if (period === 'current') {
    const capacidad = member.current.capacidad ?? capacidadSemana;
    return {
      horas: member.current.carga_semana_actual,
      capacidad,
      holgura: member.current.holgura_horas,
      pct: member.current.utilizacion_pct,
      pctExact: occupancyPct(member.current.carga_semana_actual, capacidad).exact,
    };
  }
  if (period === 'next') {
    // weeks[0] es siempre la semana actual (es_semana_actual): "próxima" es la primera después.
    const w = member.weeks.find((w) => !w.es_semana_actual) ?? member.weeks[1];
    if (!w) return { horas: 0, capacidad: capacidadSemana, holgura: capacidadSemana, pct: 0, pctExact: 0 };
    const capacidad = w.capacidad ?? capacidadSemana;
    return {
      horas: w.horas, capacidad, holgura: w.holgura_horas, pct: w.utilizacion_pct,
      pctExact: occupancyPct(w.horas, capacidad).exact,
    };
  }
  // 'next4' = toda la ventana del pronóstico (semana actual + siguientes).
  const ws = member.weeks;
  const horas = ws.reduce((s, w) => s + w.horas, 0);
  const capacidad = ws.some((w) => typeof w.capacidad === 'number')
    ? ws.reduce((s, w) => s + (w.capacidad ?? capacidadSemana), 0)
    : capacidadSemana * (ws.length || 1);
  const { exact, pct } = occupancyPct(horas, capacidad);
  return { horas, capacidad, holgura: round2(capacidad - horas), pct, pctExact: exact };
}

export interface PeriodKpis {
  capacidad: number;
  comprometidas: number;
  disponible: number;
  ocupacion: number;
  /** % real de la ocupación del equipo (clasifica la banda). */
  ocupacionExact: number;
  sobrecargadas: number;
}

// Todos los indicadores salen del MISMO snapshot por persona, así comparten período.
export function aggregatePeriodKpis(rows: MemberCapacity[], period: PeriodKey): PeriodKpis {
  let capacidad = 0, comprometidas = 0, sobrecargadas = 0;
  for (const r of rows) {
    const snap = periodSnapshot(r, period);
    capacidad += snap.capacidad;
    comprometidas += snap.horas;
    if (occupancyLevel(snap.pctExact) === 'over') sobrecargadas++;
  }
  return {
    capacidad: round2(capacidad),
    comprometidas: round2(comprometidas),
    disponible: round2(capacidad - comprometidas),
    ocupacion: occupancyPct(comprometidas, capacidad).pct,
    ocupacionExact: occupancyPct(comprometidas, capacidad).exact,
    sobrecargadas,
  };
}

// Capacidad de UNA semana del equipo en el alcance, independiente del período elegido.
export function weeklyTeamCapacity(rows: Pick<CapacityForecastMember, 'weekly_hours_capacity'>[]): number {
  return round2(rows.reduce((s, r) => s + r.weekly_hours_capacity, 0));
}

export interface BacklogHeadroom {
  capacidadSemanal: number;
  backlogTotal: number;
  semanasEquivalentes: number;
  ocupacionBacklogPct: number;
  tone: Tone;
  verdict: string;
}

export function backlogHeadroom(capacidadSemanal: number, backlogTotal: number): BacklogHeadroom {
  const semanasEquivalentes = capacidadSemanal > 0 ? Math.round((backlogTotal / capacidadSemanal) * 10) / 10 : 0;
  const ocupacionBacklogPct = capacidadSemanal > 0 ? Math.round((backlogTotal / capacidadSemanal) * 100) : 0;
  let tone: Tone;
  let verdict: string;
  if (capacidadSemanal === 0) {
    tone = 'warning';
    verdict = 'Sin datos de capacidad en este alcance';
  } else if (semanasEquivalentes <= 1) {
    tone = 'good';
    verdict = 'Hay espacio para más proyectos';
  } else if (semanasEquivalentes <= 2) {
    tone = 'warning';
    verdict = 'Espacio limitado';
  } else {
    tone = 'critical';
    verdict = 'Sin espacio — equipo saturado';
  }
  return { capacidadSemanal, backlogTotal, semanasEquivalentes, ocupacionBacklogPct, tone, verdict };
}

// Etiqueta de una semana del pronóstico según su posición respecto de la semana actual.
export function forecastWeekLabel(week: { es_semana_actual: boolean }, index: number): string {
  if (week.es_semana_actual) return 'Esta semana';
  return index === 1 ? 'Próxima semana' : `Semana +${index}`;
}

// Proyección de Capacidad Operativa: este mes (lo que queda) y el siguiente,
// con la jornada real (lunes a viernes, festivos fuera) y los cuatro equipos.
const MONTH_NAMES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
] as const;

export type OperativeTeamId = 'gif' | 'audiovisual' | 'analistas' | 'desarrollo' | 'otros';

export const OPERATIVE_TEAMS: { id: Exclude<OperativeTeamId, 'otros'>; label: string }[] = [
  { id: 'gif', label: 'GIF' },
  { id: 'audiovisual', label: 'Audiovisual' },
  { id: 'analistas', label: 'Analistas' },
  { id: 'desarrollo', label: 'Desarrollo' },
];

export function operativeTeamId(equipoName: string | null | undefined): OperativeTeamId {
  const name = (equipoName ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (name.includes('gif')) return 'gif';
  if (name.includes('audiovisual')) return 'audiovisual';
  if (name.includes('analista')) return 'analistas';
  if (name.includes('desarroll')) return 'desarrollo';
  return 'otros';
}

export function operativeTeamLabel(id: OperativeTeamId): string {
  return OPERATIVE_TEAMS.find((t) => t.id === id)?.label ?? 'Otros';
}

function parseUtc(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function shiftIso(iso: string, days: number): string {
  return formatISODate(addCalendarDays(parseUtc(iso), days));
}

function monthEnd(year: number, month: number): string {
  return formatISODate(new Date(Date.UTC(year, month, 0)));
}

function eachDate(fromIso: string, toIso: string): string[] {
  const dates: string[] = [];
  let cursor = fromIso.slice(0, 10);
  const end = toIso.slice(0, 10);
  while (cursor <= end) {
    dates.push(cursor);
    cursor = shiftIso(cursor, 1);
  }
  return dates;
}

function businessDates(fromIso: string, toIso: string): string[] {
  return eachDate(fromIso, toIso).filter((iso) => isBusinessDay(parseUtc(iso)));
}

export interface ProjectionHorizon {
  weeks: number;
  /** Primer día que ya NO entra (el 1 del mes posterior al siguiente). */
  through: string;
  months: { year: number; month: number; label: string; from: string; to: string }[];
}

/** Semanas desde el lunes actual hasta la semana que cierra el mes siguiente. */
export function projectionHorizon(todayIso: string): ProjectionHorizon {
  const year = Number(todayIso.slice(0, 4));
  const month = Number(todayIso.slice(5, 7));
  const months = [0, 1].map((add) => {
    const date = new Date(Date.UTC(year, month - 1 + add, 1));
    const y = date.getUTCFullYear();
    const m = date.getUTCMonth() + 1;
    const from = add === 0 ? todayIso.slice(0, 10) : formatISODate(date);
    return { year: y, month: m, label: MONTH_NAMES[m - 1], from, to: monthEnd(y, m) };
  });
  const after = new Date(Date.UTC(year, month - 1 + 2, 1));
  const through = formatISODate(after);
  const startMonday = mondayOf(todayIso);
  const endMonday = mondayOf(monthEnd(months[1].year, months[1].month));
  const span = Math.round((parseUtc(endMonday).getTime() - parseUtc(startMonday).getTime()) / 86400000);
  return { weeks: Math.min(12, Math.max(1, span / 7 + 1)), through, months };
}

export interface ProjectionSlice {
  key: string;
  label: string;
  horas: number;
  capacidad: number;
  pctExact: number;
  pct: number;
  holidays: string[];
}

export interface MemberProjection {
  teamId: OperativeTeamId;
  sinFecha: number;
  weeks: ProjectionSlice[];
  months: ProjectionSlice[];
}

interface ProjectableMember {
  id?: string;
  equipo_name?: string | null;
  weekly_hours_capacity: number;
  weeks: { week_start: string; horas: number; capacidad?: number }[];
  backlog?: { horas_sin_fecha?: number };
}

function dailyHoursOf(member: ProjectableMember): number {
  const first = member.weeks[0];
  if (!first) return member.weekly_hours_capacity > 0 ? member.weekly_hours_capacity / 5 : 0;
  const days = businessDaysInWeek(first.week_start);
  const cap = first.capacidad ?? member.weekly_hours_capacity;
  return days > 0 ? cap / days : 0;
}

function holidaysNamed(fromIso: string, toIso: string): string[] {
  const years = new Set([Number(fromIso.slice(0, 4)), Number(toIso.slice(0, 4))]);
  const named = new Map<string, string>();
  for (const year of years) {
    for (const holiday of holidaysForYear(year)) {
      if (holiday.date >= fromIso.slice(0, 10) && holiday.date <= toIso.slice(0, 10)) named.set(holiday.date, holiday.name);
    }
  }
  return [...named.values()];
}

/** Horas con fecha repartidas en los días hábiles que faltan, y capacidad del mes sin festivos. */
export function projectMember(member: ProjectableMember, todayIso: string): MemberProjection {
  const horizon = projectionHorizon(todayIso);
  const today = todayIso.slice(0, 10);
  const daily = dailyHoursOf(member);
  const monthHours = new Map<string, number>();
  for (const month of horizon.months) monthHours.set(`${month.year}-${month.month}`, 0);

  const weeks: ProjectionSlice[] = member.weeks.map((week) => {
    const open = businessDates(week.week_start, shiftIso(week.week_start, 4)).filter((iso) => iso >= today);
    if (open.length > 0 && week.horas > 0) {
      const slice = week.horas / open.length;
      for (const iso of open) {
        const key = `${Number(iso.slice(0, 4))}-${Number(iso.slice(5, 7))}`;
        if (monthHours.has(key)) monthHours.set(key, (monthHours.get(key) ?? 0) + slice);
      }
    }
    const cap = week.capacidad ?? member.weekly_hours_capacity;
    const pct = occupancyPct(week.horas, cap);
    return {
      key: week.week_start.slice(0, 10),
      label: week.week_start.slice(0, 10),
      horas: round2(week.horas),
      capacidad: round2(cap),
      pctExact: pct.exact,
      pct: pct.pct,
      holidays: holidaysNamed(week.week_start, shiftIso(week.week_start, 4)),
    };
  });

  const months: ProjectionSlice[] = horizon.months.map((month) => {
    const days = businessDates(month.from, month.to);
    const capacidad = round2(daily * days.length);
    const horas = round2(monthHours.get(`${month.year}-${month.month}`) ?? 0);
    const pct = occupancyPct(horas, capacidad);
    const title = month.label.charAt(0).toUpperCase() + month.label.slice(1);
    return {
      key: `${month.year}-${month.month}`,
      label: title,
      horas,
      capacidad,
      pctExact: pct.exact,
      pct: pct.pct,
      holidays: holidaysNamed(month.from, month.to),
    };
  });

  return {
    teamId: operativeTeamId(member.equipo_name),
    sinFecha: round2(member.backlog?.horas_sin_fecha ?? 0),
    weeks,
    months,
  };
}

export interface TeamProjection {
  id: OperativeTeamId;
  label: string;
  people: number;
  sinFecha: number;
  weeks: ProjectionSlice[];
  months: ProjectionSlice[];
  memberIds: string[];
}

function sumSlices(slices: ProjectionSlice[][]): ProjectionSlice[] {
  if (slices.length === 0) return [];
  return slices[0].map((base, index) => {
    let horas = 0;
    let capacidad = 0;
    for (const row of slices) {
      horas += row[index]?.horas ?? 0;
      capacidad += row[index]?.capacidad ?? 0;
    }
    const pct = occupancyPct(horas, capacidad);
    return {
      key: base.key,
      label: base.label,
      horas: round2(horas),
      capacidad: round2(capacidad),
      pctExact: pct.exact,
      pct: pct.pct,
      holidays: base.holidays,
    };
  });
}

/** Los cuatro equipos, en ese orden. «Otros» solo si hay alguien fuera de ellos. */
export function projectTeams(members: ProjectableMember[], todayIso: string): TeamProjection[] {
  const projected = members.map((member) => ({ member, projection: projectMember(member, todayIso) }));
  const ids: OperativeTeamId[] = [...OPERATIVE_TEAMS.map((t) => t.id), 'otros'];
  const teams: TeamProjection[] = [];
  for (const id of ids) {
    const rows = projected.filter((row) => row.projection.teamId === id);
    if (id === 'otros' && rows.length === 0) continue;
    const sample = rows[0]?.projection;
    const empty = projectMember({ weekly_hours_capacity: 0, weeks: members[0]?.weeks.map((w) => ({ ...w, horas: 0, capacidad: 0 })) ?? [] }, todayIso);
    const base = sample ?? empty;
    teams.push({
      id,
      label: operativeTeamLabel(id),
      people: rows.length,
      sinFecha: round2(rows.reduce((sum, row) => sum + row.projection.sinFecha, 0)),
      weeks: rows.length ? sumSlices(rows.map((row) => row.projection.weeks)) : base.weeks,
      months: rows.length ? sumSlices(rows.map((row) => row.projection.months)) : base.months,
      memberIds: rows.map((row) => row.member.id).filter((id): id is string => !!id),
    });
  }
  return teams;
}
