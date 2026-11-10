/**
 * Festivos de Colombia y días hábiles.
 * Ley 51 de 1983 (Ley Emiliani): algunos festivos se corren al lunes siguiente.
 * Año Nuevo, Trabajo, Independencia, Boyacá, Inmaculada y Navidad se quedan en su fecha.
 * Jueves y Viernes Santo también. Ascensión, Corpus y Sagrado Corazón se celebran el lunes.
 */

export interface Holiday {
  date: string;
  name: string;
}

function parseISODate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function formatISODate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addCalendarDays(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

/** Domingo de Pascua (algoritmo gregoriano anónimo). */
export function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

function fixed(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}

/** El mismo día si ya es lunes; si no, el lunes siguiente. */
export function observedMonday(date: Date): Date {
  const dow = date.getUTCDay();
  if (dow === 1) return date;
  const add = dow === 0 ? 1 : 8 - dow;
  return addCalendarDays(date, add);
}

const cache = new Map<number, Holiday[]>();

export function holidaysForYear(year: number): Holiday[] {
  const cached = cache.get(year);
  if (cached) return cached;
  const easter = easterSunday(year);
  const moved = (month: number, day: number, name: string): Holiday => ({
    date: formatISODate(observedMonday(fixed(year, month, day))),
    name,
  });
  const on = (date: Date, name: string): Holiday => ({ date: formatISODate(date), name });
  const list: Holiday[] = [
    on(fixed(year, 1, 1), 'Año Nuevo'),
    moved(1, 6, 'Reyes Magos'),
    moved(3, 19, 'San José'),
    on(addCalendarDays(easter, -3), 'Jueves Santo'),
    on(addCalendarDays(easter, -2), 'Viernes Santo'),
    on(fixed(year, 5, 1), 'Día del Trabajo'),
    on(addCalendarDays(easter, 43), 'Ascensión del Señor'),
    on(addCalendarDays(easter, 64), 'Corpus Christi'),
    on(addCalendarDays(easter, 71), 'Sagrado Corazón'),
    moved(6, 29, 'San Pedro y San Pablo'),
    on(fixed(year, 7, 20), 'Independencia de Colombia'),
    on(fixed(year, 8, 7), 'Batalla de Boyacá'),
    moved(8, 15, 'Asunción de la Virgen'),
    moved(10, 12, 'Día de la Raza'),
    moved(11, 1, 'Todos los Santos'),
    moved(11, 11, 'Independencia de Cartagena'),
    on(fixed(year, 12, 8), 'Inmaculada Concepción'),
    on(fixed(year, 12, 25), 'Navidad'),
  ];
  list.sort((a, b) => a.date.localeCompare(b.date));
  cache.set(year, list);
  return list;
}

export function holidayOn(iso: string): Holiday | null {
  const year = Number(iso.slice(0, 4));
  if (!Number.isInteger(year)) return null;
  return holidaysForYear(year).find((h) => h.date === iso.slice(0, 10)) ?? null;
}

export function isWeekendDate(date: Date): boolean {
  const dow = date.getUTCDay();
  return dow === 0 || dow === 6;
}

export function isBusinessDay(date: Date): boolean {
  if (isWeekendDate(date)) return false;
  return holidayOn(formatISODate(date)) == null;
}

/** Lunes (YYYY-MM-DD) de la semana que contiene `iso`. */
export function mondayOf(iso: string): string {
  const date = parseISODate(iso);
  const dow = date.getUTCDay();
  const delta = dow === 0 ? -6 : 1 - dow;
  return formatISODate(addCalendarDays(date, delta));
}

/** Días hábiles del mes (1–12): lunes a viernes, sin festivo. */
export function businessDaysInMonth(year: number, month: number): number {
  const start = new Date(Date.UTC(year, month - 1, 1));
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  let count = 0;
  for (let i = 0; i < length; i++) {
    if (isBusinessDay(addCalendarDays(start, i))) count++;
  }
  return count;
}

export function businessDaysInWeek(mondayIso: string): number {
  const monday = parseISODate(mondayOf(mondayIso));
  let count = 0;
  for (let i = 0; i < 5; i++) {
    if (isBusinessDay(addCalendarDays(monday, i))) count++;
  }
  return count;
}

export function holidaysInWeek(mondayIso: string): Holiday[] {
  const monday = parseISODate(mondayOf(mondayIso));
  const found: Holiday[] = [];
  for (let i = 0; i < 5; i++) {
    const iso = formatISODate(addCalendarDays(monday, i));
    const holiday = holidayOn(iso);
    if (holiday) found.push(holiday);
  }
  return found;
}

export function bogotaToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Fecha de calendario local (el reloj del navegador), sin corrimiento UTC. */
export function localISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Avanza `days` días hábiles (lunes a viernes, sin festivo).
 * `from` se lee en America/Bogota, salvo `useLocal` para el reloj del navegador.
 */
function atNoonUtc(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 12, 0, 0));
}

export function addBusinessDays(from: Date, days: number, useLocal = false): Date {
  const iso = useLocal ? localISODate(from) : bogotaToday(from);
  let current = parseISODate(iso);
  let remaining = Math.ceil(days);
  if (!(remaining > 0)) return atNoonUtc(current);
  while (remaining > 0) {
    current = addCalendarDays(current, 1);
    if (isBusinessDay(current)) remaining--;
  }
  return atNoonUtc(current);
}

/** Días hábiles desde `iso` hasta el viernes de esa semana, inclusive. Sábado y domingo = 0. */
export function remainingBusinessDaysFrom(iso: string): number {
  const monday = parseISODate(mondayOf(iso));
  const day = iso.slice(0, 10);
  let count = 0;
  for (let i = 0; i < 5; i++) {
    const cursor = addCalendarDays(monday, i);
    const cursorIso = formatISODate(cursor);
    if (cursorIso < day) continue;
    if (isBusinessDay(cursor)) count++;
  }
  return count;
}
