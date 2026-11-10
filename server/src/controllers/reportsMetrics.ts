// Shared, canonical SQL fragments and helpers for the reformulated report endpoints
// (person-metrics, capacity-forecast, throughput, production-by-person).
//
// These exist so the "correct" definitions of assigned work, real completion time,
// and capacity are written ONCE and reused, instead of being re-derived (and drifting)
// in every handler — which is exactly how the previous bugs in reportsController.ts
// happened (a correct join existed in one place, a broken copy in another).
//
// IMPORTANT: fragments below contain no `$n` placeholders. Parameterised filtering
// (project_id, date_from, date_to, cargo) is applied by the caller in the outer query
// via `buildScope`, which manages placeholder numbering.

import {
  addBusinessDays as addCalendarBusinessDays,
  bogotaToday,
  businessDaysInMonth,
  businessDaysInWeek,
  holidaysInWeek,
  mondayOf,
} from '../utils/colombiaCalendar.js';

export { businessDaysInWeek };

export const REPORT_TZ = 'America/Bogota';

// Jornada: lunes a viernes, 8:00 a 17:00, 8 horas de trabajo (el almuerzo va dentro
// de esa ventana y no suma capacidad). Una semana sin festivo son 40 h.
// El 38 guardado en perfiles era la jornada anterior (7,6 h × 5) y se lee como
// tiempo completo, no como un contrato distinto.
export const WORK_SCHEDULE = {
  DAY_START: '08:00',
  DAY_END: '17:00',
  DAILY_HOURS: 8,
  MON_THU_HOURS: 8,
  FRIDAY_HOURS: 8,
  WEEKLY_HOURS: 40,
  AVG_DAILY_HOURS: 8,
  LEGACY_WEEKLY_HOURS: 38,
};

/** Semana completa según lo guardado. null, 38 y 40 = tiempo completo (40 h). */
export function contractWeeklyHours(stored: number | null | undefined): number {
  if (stored == null || Number.isNaN(Number(stored))) return WORK_SCHEDULE.WEEKLY_HOURS;
  const n = Number(stored);
  if (n === WORK_SCHEDULE.LEGACY_WEEKLY_HOURS || n === WORK_SCHEDULE.WEEKLY_HOURS) {
    return WORK_SCHEDULE.WEEKLY_HOURS;
  }
  return n;
}

export function dailyHoursFromStored(stored: number | null | undefined): number {
  const contract = contractWeeklyHours(stored);
  if (!(contract > 0)) return 0;
  return contract / 5;
}

/** Horas que esa persona puede trabajar en la semana que empieza ese lunes. */
export function hoursInWeek(stored: number | null | undefined, mondayIso: string): number {
  return Math.round(dailyHoursFromStored(stored) * businessDaysInWeek(mondayIso) * 100) / 100;
}

export function thisWeekMonday(now = new Date()): string {
  return mondayOf(bogotaToday(now));
}

const MONTH_NAMES_ES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
] as const;

/** Horas de tiempo completo en un mes, o la parte proporcional si la jornada guardada no es de 8 h. */
export function hoursInMonth(stored: number | null | undefined, year: number, month: number): number {
  return Math.round(dailyHoursFromStored(stored) * businessDaysInMonth(year, month) * 100) / 100;
}

export function currentMonthContext(now = new Date()) {
  const iso = bogotaToday(now);
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  const businessDays = businessDaysInMonth(year, month);
  return {
    year,
    month,
    label: MONTH_NAMES_ES[month - 1],
    business_days: businessDays,
    hours_full_time: businessDays * WORK_SCHEDULE.DAILY_HOURS,
  };
}

export function scheduleSnapshot(now = new Date()) {
  const monday = thisWeekMonday(now);
  const holidays = holidaysInWeek(monday);
  const days = businessDaysInWeek(monday);
  return {
    day_start: WORK_SCHEDULE.DAY_START,
    day_end: WORK_SCHEDULE.DAY_END,
    daily_hours: WORK_SCHEDULE.DAILY_HOURS,
    mon_thu_hours: WORK_SCHEDULE.MON_THU_HOURS,
    friday_hours: WORK_SCHEDULE.FRIDAY_HOURS,
    weekly_hours: WORK_SCHEDULE.WEEKLY_HOURS,
    weekly_hours_default: WORK_SCHEDULE.WEEKLY_HOURS,
    avg_daily_hours: WORK_SCHEDULE.AVG_DAILY_HOURS,
    this_week_start: monday,
    this_week_business_days: days,
    this_week_hours: days * WORK_SCHEDULE.DAILY_HOURS,
    this_week_holidays: holidays,
  };
}

/** Horas de un día. 38 y 40 (o null) son tiempo completo: 8 h. Un valor distinto se reparte en 5 días. */
export function dailyHoursSql(column: string): string {
  return `CASE WHEN ${column} IS NULL OR ${column} IN (${WORK_SCHEDULE.LEGACY_WEEKLY_HOURS}, ${WORK_SCHEDULE.WEEKLY_HOURS}) THEN ${WORK_SCHEDULE.DAILY_HOURS}::numeric ELSE ${column} / 5.0 END`;
}

/** Semana completa en SQL. null, 38 y 40 quedan en 40 h. */
export function contractWeeklySql(column: string): string {
  return `CASE WHEN ${column} IS NULL OR ${column} IN (${WORK_SCHEDULE.LEGACY_WEEKLY_HOURS}, ${WORK_SCHEDULE.WEEKLY_HOURS}) THEN ${WORK_SCHEDULE.WEEKLY_HOURS}::numeric ELSE ${column} END`;
}

export const RISK_BANDS = {
  OVER: 100,
  WARNING: 90,
  AVAILABLE: 50,
};

/**
 * Canonical per-person assigned-work unit.
 *
 * Verified against production data (Phase 0): tasks do NOT form a real
 * parent/copy/leaf hierarchy (only 1 of 3480 tasks has parent_task_id set), and the
 * join `tma.task_id = t.parent_task_id` used by the original getTeamCapacity/
 * getProjectsTimeline/getUserMiniReport matches ZERO rows in practice — those
 * endpoints have been silently returning 0 hours for everyone.
 *
 * The real relationship: `task_material_assignees.task_id` points DIRECTLY at the
 * task. A single task (usually one per asignatura) can have many materials, each
 * assigned to a different person via `tma.assignee_id`, each with its own
 * `horas_estimadas`. Due date / status / completion are tracked at the task level
 * (task_status_history has no material-level granularity), so every material row
 * within a task shares that task's due_date and completion event.
 *
 * Only ~114 of 3480 tasks (all with asignatura_id) currently have any
 * task_material_assignees rows — "desarrollo" project tasks have no material
 * breakdown and therefore no hours dimension there. Those tasks fall back to
 * `tasks.horas_estimadas` (a plain hand-entered estimate on the task itself,
 * independent of the material/preset-catalog system) when it's set, and show
 * up as `sin_estimacion` only when neither source has an hours value.
 */
export const ASSIGNED_WORK_CTE = `
  assigned_work AS (
    -- Material-level work: hours-weighted, attributed to whoever the material was assigned to
    SELECT
      tma.assignee_id       AS profile_id,
      t.id                  AS task_id,
      tma.material_id,
      tma.horas_estimadas,
      tma.horas_estimadas IS NULL AS sin_estimacion,
      t.project_id, t.due_date, t.status_id, ts.name AS status_name, ts.is_completed, t.created_at
    FROM public.task_material_assignees tma
    JOIN public.tasks t ON t.id = tma.task_id
    JOIN public.task_statuses ts ON ts.id = t.status_id

    UNION ALL

    -- Tasks with no material breakdown at all: fall back to the task's own
    -- assignee and its own hand-entered horas_estimadas (never invent a
    -- number that wasn't actually entered somewhere).
    SELECT
      t.assignee_id         AS profile_id,
      t.id                  AS task_id,
      NULL::uuid            AS material_id,
      t.horas_estimadas,
      t.horas_estimadas IS NULL AS sin_estimacion,
      t.project_id, t.due_date, t.status_id, ts.name AS status_name, ts.is_completed, t.created_at
    FROM public.tasks t
    JOIN public.task_statuses ts ON ts.id = t.status_id
    WHERE t.assignee_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM public.task_material_assignees x WHERE x.task_id = t.id)
  )
`;

/**
 * Canonical real completion timestamp, generalised from the one query that already
 * got this right (getOntimeByEquipo): the transition INTO a completed status,
 * using task_status_history.started_at — NOT tasks.updated_at (a mutable
 * last-modified column that multiple existing endpoints wrongly treat as
 * "when the task was finished").
 */
export const TASK_COMPLETION_CTE = `
  task_completion AS (
    SELECT
      tsh.task_id,
      MIN(tsh.started_at) AS first_completed_at,
      MAX(tsh.started_at) AS completed_at,
      COUNT(*)            AS completion_events
    FROM public.task_status_history tsh
    JOIN public.task_statuses ts_c ON ts_c.id = tsh.to_status_id AND ts_c.is_completed = true
    GROUP BY tsh.task_id
  )
`;

/**
 * How many distinct people are assigned somewhere within a task (across its materials).
 * task_status_history tracks time-in-status at the TASK level, not per material — so
 * when a task has several assignees (common: tasks average multiple materials split
 * across different people), effort-hours cannot be attributed to any one of them.
 * Any effort-hours rollup MUST restrict to n_assignees = 1, or it silently charges
 * every co-assignee the task's full active time (verified empirically: charging all
 * co-assignees inflated per-person "horas reales" into the thousands).
 */
export const TASK_ASSIGNEE_COUNT_CTE = `
  task_assignee_counts AS (
    SELECT task_id, COUNT(DISTINCT profile_id) AS n_assignees
    FROM assigned_work
    WHERE profile_id IS NOT NULL
    GROUP BY task_id
  )
`;

/** Active-effort hours per task, corrected for the to_status_id/from_status_id mislabeling
 * found elsewhere on the page (out of scope to fix there — this is a fresh, correct
 * computation for the new endpoints only). duration_seconds is dwell time in `to_status_id`.
 */
export const EFFORT_HOURS_CTE = `
  effort_hours AS (
    SELECT
      tsh.task_id,
      SUM(tsh.duration_seconds) FILTER (WHERE ts_to.name = 'En proceso') / 3600.0 AS h_proceso,
      SUM(tsh.duration_seconds) FILTER (WHERE ts_to.name = 'Ajustes')    / 3600.0 AS h_ajustes,
      SUM(tsh.duration_seconds) FILTER (WHERE ts_to.name = 'En revisión') / 3600.0 AS h_revision,
      SUM(tsh.duration_seconds) FILTER (WHERE ts_to.name = 'Sin iniciar') / 3600.0 AS h_espera,
      SUM(tsh.duration_seconds) / 3600.0 AS h_total
    FROM public.task_status_history tsh
    JOIN public.task_statuses ts_to ON ts_to.id = tsh.to_status_id
    WHERE tsh.duration_seconds IS NOT NULL AND tsh.duration_seconds > 0
    GROUP BY tsh.task_id
  )
`;

export interface ScopeFilters {
  project_id?: string;
  date_from?: string;
  date_to?: string;
  cargo?: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Returns the value if it's a well-formed UUID, else null — safe to bind as `$n::uuid`. */
export function validUuidOrNull(value: unknown): string | null {
  return typeof value === 'string' && UUID_RE.test(value) ? value : null;
}

/** Returns the value if it's a well-formed YYYY-MM-DD date, else null — safe to bind as `$n::date`. */
export function validDateOrNull(value: unknown): string | null {
  return typeof value === 'string' && DATE_RE.test(value) ? value : null;
}

/**
 * Builds a parameterised WHERE-fragment array for the common report filters, sharing
 * placeholder numbering with whatever the caller already built. Never interpolates
 * user input directly — every accepted value is bound.
 */
export function buildScope(
  filters: ScopeFilters,
  startIndex: number,
  columns: { projectId: string; completedAt?: string; cargo?: string }
): { conditions: string[]; params: unknown[]; nextIndex: number } {
  const conditions: string[] = [];
  const params: unknown[] = [];
  let i = startIndex;

  if (filters.project_id && UUID_RE.test(filters.project_id)) {
    conditions.push(`${columns.projectId} = $${i++}::uuid`);
    params.push(filters.project_id);
  }
  if (columns.completedAt && filters.date_from && DATE_RE.test(filters.date_from)) {
    conditions.push(`${columns.completedAt} >= $${i++}::date`);
    params.push(filters.date_from);
  }
  if (columns.completedAt && filters.date_to && DATE_RE.test(filters.date_to)) {
    conditions.push(`${columns.completedAt} < ($${i++}::date + INTERVAL '1 day')`);
    params.push(filters.date_to);
  }
  if (columns.cargo && filters.cargo) {
    conditions.push(`${columns.cargo} = $${i++}`);
    params.push(filters.cargo);
  }

  return { conditions, params, nextIndex: i };
}

/** Avanza días hábiles en Colombia: lunes a viernes, sin festivo. */
export function addBusinessDays(from: Date, days: number): Date {
  return addCalendarBusinessDays(from, days, false);
}

export type RiskLevel = 'available' | 'ok' | 'warning' | 'over';

export function riskBand(utilizationPct: number, includeAvailable = false): {
  level: RiskLevel;
  label: string;
  color: 'sky' | 'emerald' | 'amber' | 'red';
} {
  if (utilizationPct >= RISK_BANDS.OVER) return { level: 'over', label: 'SOBRECARGADO', color: 'red' };
  if (utilizationPct >= RISK_BANDS.WARNING) return { level: 'warning', label: 'RIESGO', color: 'amber' };
  if (includeAvailable && utilizationPct < RISK_BANDS.AVAILABLE) {
    return { level: 'available', label: 'DISPONIBLE', color: 'sky' };
  }
  return { level: 'ok', label: 'OK', color: 'emerald' };
}

export function assertEnum<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}
