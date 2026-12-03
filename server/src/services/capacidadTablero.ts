// Tablero de capacidad operativa.
// Misma regla que el tablero de referencia: 6 h por día hábil, prorrateo entre
// creación y fecha límite, tope de 100 % por persona y vista de fábrica al 100 %
// cuando 5 o más personas superan su capacidad. Festivos 2026 fijos para que
// noviembre siga en 19 días hábiles.
import { query } from '../config/database.js';

function sql<T>(text: string): Promise<{ rows: T[] }> {
  return query(text) as Promise<{ rows: T[] }>;
}

const MS = 86_400_000;
const OFFSET_BOGOTA = 5 * 3_600_000;
const HORAS_DIA = 6;
const UMBRAL = 85;
const TOPE_FABRICA = 5;
const SIN_EQUIPO = 'Sin equipo';
const SIN_CARGO = 'Sin cargo';
const SIN_RESP = 'Sin responsable';
const FESTIVOS = [
  '2026-01-01', '2026-01-12', '2026-03-23', '2026-04-02', '2026-04-03', '2026-05-01',
  '2026-05-18', '2026-06-08', '2026-06-15', '2026-06-29', '2026-07-20', '2026-08-07',
  '2026-08-17', '2026-10-12', '2026-11-02', '2026-11-16', '2026-12-08', '2026-12-25',
];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_C = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const EQUIPOS: Record<string, string> = {
  Analistas: '#3B5B7E', Audiovisual: '#6F9A7C', Desarrolladores: '#A07855', GIF: '#C2A35A',
};
const CARGOS: Record<string, string> = {
  'Analista de diseño': '#3E6FA8', GIF: '#5C946E', Presentadora: '#B08D57', 'Experto Temático': '#8E7CC3',
};
const PRIOR = ['urgent', 'high', 'medium', 'low'] as const;
const ETQ_PRIOR: Record<string, string> = { urgent: 'Urgente', high: 'Alta', medium: 'Media', low: 'Baja' };
const PAL_PRIOR: Record<string, string> = { urgent: '#16325C', high: '#3E6FA8', medium: '#8FB0D6', low: '#CBD8E8' };
const PAL_SERIE = ['#16325C', '#1B8A8F', '#D9822B', '#6A4C93', '#8E9AAB'];
const COL = { capacidad: '#1F4E8C', carga: '#D9822B', plan: '#6A4C93', demanda: '#1B8A8F', completado: '#7D8A99', ok: '#2E7D32', alerta: '#C98A00', critico: '#B3261E', neutro: '#C3CBD5' };

const nf0 = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });

export interface FiltrosTablero {
  mes: string;
  semana: string;
  equipo: string;
  cargo: string;
  colaborador: string;
  proyecto: string;
  estado: string;
  tipo: string;
}

interface Persona {
  id: string;
  nombre: string;
  cargo: string;
  equipo: string;
  activo: boolean;
  ingreso: number | null;
}
interface Tarea {
  id: string;
  prioridad: string;
  horas: number | null;
  fechaLimite: number | null;
  creada: number | null;
  estado: string;
  finalizado: boolean;
  projectId: string;
  proyecto: string;
  proyectoEstado: string;
  profileId: string | null;
  responsable: string;
  cargo: string;
  equipo: string;
  respActivo: boolean;
  h: number;
  hpd: number;
  dias: number[];
  sinFecha: boolean;
}
interface PlanFila {
  semana: number | null;
  profileId: string;
  colaborador: string;
  cargo: string;
  equipo: string;
  taskId: string;
  horas: number | null;
  projectId: string;
  estado: string;
}
interface Demanda {
  tipo: string;
  cantidad: number;
  completado: boolean;
  registros: number;
}
interface Estandar {
  tipo: string | null;
  producto: string;
  cargo: string;
  valor: number;
  horas: number;
  plantilla: boolean;
}
interface StdTipo { total: number; porCargo: Record<string, number> }
interface Calendario {
  esHabil: (d: number) => boolean;
  diasHabiles: (a: number, b: number) => number;
  diasSemana: (a: number, b: number) => number;
  listaHabiles: (a: number, b: number) => number[];
  sumarHabiles: (desde: number, n: number) => number;
}
interface Modelo {
  people: Persona[];
  peopleById: Record<string, Persona>;
  tasks: Tarea[];
  plan: PlanFila[];
  demanda: Demanda[];
  std: Record<string, StdTipo>;
  inicio: number;
  corte: number;
  diaMin: number;
  diaMax: number;
  fechaDatosTs: number;
  cal: Calendario;
  cat: {
    equipos: string[];
    cargos: string[];
    estados: string[];
    tipos: string[];
    proyectos: { id: string; nombre: string }[];
    personas: { id: string; nombre: string }[];
  };
}

interface Alcance {
  desde: number;
  hasta: number;
  equipo: string;
  cargo: string;
  colaborador: string;
  proyecto: string;
  estado: string;
  tipo: string;
}

interface PersonaCalc {
  id: string;
  nombre: string;
  cargo: string;
  equipo: string;
  capA: number;
  capT: number;
  carga: number;
  cargaEf: number;
  exceso: number;
  tareas: number;
  nProyectos: number;
  util: number | null;
  estado: string;
}

function num(v: number | null | undefined, dec = 0): string {
  if (v == null || !Number.isFinite(v)) return '—';
  return (dec === 1 ? nf1 : nf0).format(v);
}
function pct(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  return `${nf1.format(v)} %`;
}
function titulo(s: string): string {
  const t = String(s || '').trim();
  if (t && t === t.toUpperCase()) return t.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
  return t;
}
function norm(s: string): string {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}
function diaDeFecha(s: string | null | undefined): number | null {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s).trim());
  if (!m) return null;
  return Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / MS);
}
function diaDeTimestamp(s: string | null | undefined): number | null {
  if (!s) return null;
  const t = Date.parse(String(s).trim());
  if (Number.isNaN(t)) return null;
  return Math.floor((t - OFFSET_BOGOTA) / MS);
}
function tsMs(s: string | null | undefined): number | null {
  if (!s) return null;
  const t = Date.parse(String(s));
  return Number.isNaN(t) ? null : t;
}
function iso(d: number): string {
  return new Date(d * MS).toISOString().slice(0, 10);
}
function dow(d: number): number { return ((d + 4) % 7 + 7) % 7; }
function esFin(d: number): boolean { const w = dow(d); return w === 0 || w === 6; }
function lunes(d: number): number { return d - ((dow(d) + 6) % 7); }
function mesKey(d: number): string { return iso(d).slice(0, 7); }
function inicioMes(key: string): number { return diaDeFecha(`${key}-01`) ?? 0; }
function finMes(key: string): number {
  const y = +key.slice(0, 4);
  const m = +key.slice(5, 7);
  return Math.floor(Date.UTC(y, m, 0) / MS);
}
function fechaCorta(d: number | null): string {
  if (d == null) return '—';
  const s = iso(d);
  return `${+s.slice(8, 10)} ${MESES_C[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;
}
function semanaLabel(d: number): string {
  const s = iso(d);
  return `${+s.slice(8, 10)} ${MESES_C[+s.slice(5, 7) - 1]}`;
}
function nombreMes(key: string): string {
  return `${MESES[+key.slice(5, 7) - 1]} ${key.slice(0, 4)}`;
}
function capital(s: string): string { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
function contarEnRango(arr: number[], a: number, b: number): number {
  const lb = (x: number) => {
    let lo = 0, hi = arr.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < x) lo = m + 1; else hi = m; }
    return lo;
  };
  return lb(b + 1) - lb(a);
}
function semanasDe(d1: number, d2: number): number[] {
  const r: number[] = [];
  if (d2 < d1) return r;
  for (let w = lunes(d1); w <= d2; w += 7) r.push(w);
  return r;
}
function sinEquipo(eq: string): boolean {
  if (!eq) return true;
  return eq === SIN_EQUIPO || norm(eq) === norm(SIN_EQUIPO);
}
function colEquipo(n: string): string { return EQUIPOS[n] || '#8E9AAB'; }
function colCargo(n: string): string { return CARGOS[n] || '#A3ABB5'; }
function colorEstado(est: string): string {
  if (est === 'ok') return COL.ok;
  if (est === 'alerta') return COL.alerta;
  if (est === 'critico') return COL.critico;
  return '#8796A6';
}

function crearCalendario(festivos: string[]): Calendario {
  const set = new Set<number>();
  festivos.forEach((f) => { const d = diaDeFecha(f); if (d != null) set.add(d); });
  const habil = (d: number) => !esFin(d) && !set.has(d);
  return {
    esHabil: habil,
    diasHabiles: (a, b) => { let n = 0; for (let d = a; d <= b; d++) if (habil(d)) n++; return n; },
    diasSemana: (a, b) => { let n = 0; for (let d = a; d <= b; d++) if (!esFin(d)) n++; return n; },
    listaHabiles: (a, b) => { const r: number[] = []; for (let d = a; d <= b; d++) if (habil(d)) r.push(d); return r; },
    sumarHabiles: (desde, n) => {
      let d = desde, c = 0;
      if (n <= 0) return desde;
      while (c < n) { if (habil(d)) c++; if (c >= n) return d; d++; if (d - desde > 3650) return d; }
      return d;
    },
  };
}

const CAL = crearCalendario(FESTIVOS);

function semaforo(u: number | null): string {
  if (u == null) return 'sin';
  if (u >= 99.95) return 'critico';
  if (u >= UMBRAL) return 'alerta';
  return 'ok';
}

function capPersona(p: Persona, a: number, b: number) {
  const teorica = HORAS_DIA * CAL.diasSemana(a, b);
  const ini = Math.max(a, p.ingreso != null ? p.ingreso : a);
  const hab = ini <= b ? CAL.diasHabiles(ini, b) : 0;
  return { teorica, ajustada: HORAS_DIA * Math.max(0, hab), dias: Math.max(0, hab) };
}
function cargaTarea(t: Tarea, a: number, b: number): number {
  return t.hpd ? t.hpd * contarEnRango(t.dias, a, b) : 0;
}
function vistaFabrica(capA: number, cargaEf: number, personasAlTope: number, util: number | null) {
  const forzada = personasAlTope >= TOPE_FABRICA;
  if (util == null && capA <= 0) return { util: null as number | null, forzada: false, cargaEf, restante: 0 };
  if (forzada) return { util: 100, forzada: true, cargaEf: capA, restante: 0 };
  const u = util != null ? Math.min(100, util) : (capA > 0 ? Math.min(100, cargaEf / capA * 100) : null);
  return { util: u, forzada: false, cargaEf, restante: Math.max(0, capA - cargaEf) };
}

function personasEnAlcance(M: Modelo, F: Alcance): Persona[] {
  return M.people.filter((p) => {
    if (!p.activo || sinEquipo(p.equipo)) return false;
    if (F.equipo && p.equipo !== F.equipo) return false;
    if (F.cargo && p.cargo !== F.cargo) return false;
    if (F.colaborador && p.id !== F.colaborador) return false;
    return true;
  });
}
function tareasEnAlcance(M: Modelo, F: Alcance, todas = false): Tarea[] {
  return M.tasks.filter((t) => {
    if (sinEquipo(t.equipo)) return false;
    if (!todas && !t.respActivo) return false;
    if (F.equipo && t.equipo !== F.equipo) return false;
    if (F.cargo && t.cargo !== F.cargo) return false;
    if (F.colaborador && t.profileId !== F.colaborador) return false;
    if (F.proyecto && t.projectId !== F.proyecto) return false;
    if (F.estado && t.estado !== F.estado) return false;
    return true;
  });
}
function planEnAlcance(M: Modelo, F: Alcance): PlanFila[] {
  return M.plan.filter((r) => {
    if (sinEquipo(r.equipo)) return false;
    if (F.equipo && r.equipo !== F.equipo) return false;
    if (F.cargo && r.cargo !== F.cargo) return false;
    if (F.colaborador && r.profileId !== F.colaborador) return false;
    if (F.proyecto && r.projectId !== F.proyecto) return false;
    if (F.estado && r.estado !== F.estado) return false;
    return true;
  });
}

function calcularPersonas(M: Modelo, F: Alcance, personas: Persona[], tareas: Tarea[]): PersonaCalc[] {
  const m = new Map<string, PersonaCalc & { proyectos: Record<string, string> }>();
  personas.forEach((p) => {
    const c = capPersona(p, F.desde, F.hasta);
    m.set(p.id, {
      id: p.id, nombre: p.nombre, cargo: p.cargo, equipo: p.equipo,
      capA: c.ajustada, capT: c.teorica, carga: 0, cargaEf: 0, exceso: 0,
      tareas: 0, nProyectos: 0, util: null, estado: 'sin', proyectos: {},
    });
  });
  tareas.forEach((t) => {
    if (!t.profileId) return;
    const x = m.get(t.profileId);
    if (!x) return;
    const c = cargaTarea(t, F.desde, F.hasta);
    const relevante = c > 0 || (t.fechaLimite != null && t.fechaLimite >= F.desde && t.fechaLimite <= F.hasta);
    if (!relevante) return;
    x.carga += c;
    x.tareas++;
    x.proyectos[t.projectId] = t.proyecto;
  });
  return [...m.values()].map((x) => {
    x.cargaEf = Math.min(x.carga, x.capA);
    x.exceso = Math.max(0, x.carga - x.capA);
    x.util = x.capA > 0 ? (x.cargaEf / x.capA) * 100 : null;
    x.nProyectos = Object.keys(x.proyectos).length;
    x.estado = x.carga === 0 && x.capA > 0 ? 'vacio' : semaforo(x.util);
    return x;
  });
}

function serieSemanal(M: Modelo, F: Alcance, personas: Persona[], tareas: Tarea[], plan: PlanFila[], semanas: number[]) {
  const porPer = new Map<string, Tarea[]>();
  tareas.forEach((t) => {
    if (!t.profileId) return;
    const arr = porPer.get(t.profileId);
    if (arr) arr.push(t); else porPer.set(t.profileId, [t]);
  });
  return semanas.map((w) => {
    const a = w, b = w + 6;
    let capA = 0, carga = 0, ef = 0, hp = 0, hpEf = 0, alTope = 0;
    const pp: Record<string, number> = {};
    plan.forEach((r) => {
      if (r.semana === w && r.horas != null) {
        hp += r.horas;
        pp[r.profileId] = (pp[r.profileId] || 0) + r.horas;
      }
    });
    personas.forEach((p) => {
      const c = capPersona(p, a, b);
      let l = 0;
      capA += c.ajustada;
      (porPer.get(p.id) || []).forEach((t) => { l += cargaTarea(t, a, b); });
      carga += l;
      ef += Math.min(l, c.ajustada);
      hpEf += Math.min(pp[p.id] || 0, c.ajustada);
      if (l > c.ajustada + 1e-9) alTope++;
    });
    const util = capA > 0 ? (ef / capA) * 100 : null;
    const vista = vistaFabrica(capA, ef, alTope, util);
    return {
      semana: w, etiqueta: semanaLabel(w), fecha: fechaCorta(w),
      capA, carga, cargaEf: ef, cargaEfVista: vista.cargaEf, restanteVista: vista.restante,
      exceso: carga - ef, plan: hp, utilVista: vista.util, alTope: vista.forzada, personasAlTope: alTope,
      utilPlan: capA > 0 ? Math.min(100, (hpEf / capA) * 100) : null,
      utilPlanReal: capA > 0 ? (hp / capA) * 100 : null,
    };
  });
}

function mismoCargo(a: string, b: string) { return norm(a) === norm(b); }

function produccion(M: Modelo, F: Alcance) {
  const tipos: Record<string, {
    tipo: string; requeridos: number; completados: number; pendientes: number;
    conEstandar: boolean; hPend: number; porCargo: Record<string, number>;
  }> = {};
  M.demanda.forEach((d) => {
    if (F.tipo && d.tipo !== F.tipo) return;
    const x = tipos[d.tipo] || (tipos[d.tipo] = {
      tipo: d.tipo, requeridos: 0, completados: 0, pendientes: 0,
      conEstandar: !!M.std[d.tipo], hPend: 0, porCargo: {},
    });
    x.requeridos += d.cantidad;
    if (d.completado) x.completados += d.cantidad; else x.pendientes += d.cantidad;
  });
  const cargosH: Record<string, number> = {};
  Object.values(tipos).forEach((x) => {
    const s = M.std[x.tipo];
    if (!s) return;
    x.hPend = x.pendientes * s.total;
    Object.entries(s.porCargo).forEach(([c, horas]) => {
      if (F.cargo && !mismoCargo(c, F.cargo)) return;
      const hp = x.pendientes * horas;
      x.porCargo[c] = hp;
      cargosH[c] = (cargosH[c] || 0) + hp;
    });
  });
  const listaCargos = Object.keys(cargosH).map((c) => {
    const ps = M.people.filter((p) => p.activo && !sinEquipo(p.equipo) && mismoCargo(p.cargo, c)
      && (!F.equipo || p.equipo === F.equipo) && (!F.colaborador || p.id === F.colaborador));
    const semanal = ps.length * HORAS_DIA * 5;
    return { cargo: c, personas: ps.length, semanas: semanal > 0 ? cargosH[c] / semanal : null };
  }).sort((a, b) => (b.semanas == null ? 1e9 : b.semanas) - (a.semanas == null ? 1e9 : a.semanas));
  const lista = Object.values(tipos).sort((a, b) => b.pendientes - a.pendientes);
  const tot = lista.reduce((s, x) => {
    s.req += x.requeridos; s.comp += x.completados; s.pend += x.pendientes; s.hPend += x.hPend;
    return s;
  }, { req: 0, comp: 0, pend: 0, hPend: 0 });
  return { tipos: lista, cargos: listaCargos, total: tot };
}

const HORAS_LATERAL = `
  LEFT JOIN LATERAL (
    SELECT SUM(tma.horas_estimadas)::float8 AS horas
    FROM public.task_material_assignees tma
    WHERE tma.task_id = t.id
  ) mh ON true
`;
const HORAS = `
  CASE
    WHEN t.horas_estimadas IS NOT NULL THEN t.horas_estimadas::float8
    ELSE mh.horas
  END
`;

let cache: { at: number; model: Modelo } | null = null;
const TTL = 120_000;

async function modelo(): Promise<Modelo> {
  if (cache && Date.now() - cache.at < TTL) return cache.model;
  const oferta = await sql<{ profile_id: string; colaborador: string; cargo: string; activo: boolean; equipo: string; perfil_creado_en: string }>(`
      SELECT DISTINCT ON (p.id)
        p.id::text AS profile_id,
        COALESCE(p.full_name, '') AS colaborador,
        COALESCE(p.cargo, '') AS cargo,
        COALESCE(u.is_active, false) AS activo,
        COALESCE(e.name, '') AS equipo,
        to_char(p.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS perfil_creado_en
      FROM public.profiles p
      LEFT JOIN public.users u ON u.id = p.user_id
      LEFT JOIN public.equipo_members em ON em.profile_id = p.id
      LEFT JOIN public.equipos e ON e.id = em.equipo_id
      ORDER BY p.id, (CASE WHEN COALESCE(e.name, '') = '' THEN 1 ELSE 0 END), e.name
    `);
  const carga = await sql<{
      task_id: string; prioridad: string; horas: number | null; fecha_limite: string;
      tarea_creada_en: string; tarea_actualizada_en: string; estado: string; finalizado: boolean;
      project_id: string; proyecto: string; proyecto_estado: string; profile_id: string; responsable: string;
    }>(`
      SELECT
        t.id::text AS task_id,
        COALESCE(t.priority::text, '') AS prioridad,
        ${HORAS} AS horas,
        COALESCE(to_char(t.due_date, 'YYYY-MM-DD'), '') AS fecha_limite,
        to_char(t.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS tarea_creada_en,
        to_char(t.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS tarea_actualizada_en,
        COALESCE(ts.name, '') AS estado,
        COALESCE(ts.is_completed, false) AS finalizado,
        t.project_id::text AS project_id,
        COALESCE(pr.name, '') AS proyecto,
        COALESCE(pr.status, '') AS proyecto_estado,
        COALESCE(t.assignee_id::text, '') AS profile_id,
        COALESCE(asg.full_name, '') AS responsable
      FROM public.tasks t
      JOIN public.task_statuses ts ON ts.id = t.status_id
      JOIN public.projects pr ON pr.id = t.project_id
      LEFT JOIN public.profiles asg ON asg.id = t.assignee_id
      ${HORAS_LATERAL}
    `);
  const plan = await sql<{
      semana: string; profile_id: string; colaborador: string; cargo: string; equipo: string;
      task_id: string; horas: number | null; project_id: string; estado: string; plan_creado_en: string;
    }>(`
      SELECT
        to_char(epi.week_start, 'YYYY-MM-DD') AS semana,
        epi.profile_id::text AS profile_id,
        COALESCE(p.full_name, '') AS colaborador,
        COALESCE(p.cargo, '') AS cargo,
        COALESCE(e.name, '') AS equipo,
        epi.task_id::text AS task_id,
        ${HORAS} AS horas,
        COALESCE(t.project_id::text, '') AS project_id,
        COALESCE(ts.name, '') AS estado,
        to_char(epi.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS plan_creado_en
      FROM public.equipo_plan_items epi
      JOIN public.profiles p ON p.id = epi.profile_id
      LEFT JOIN public.equipos e ON e.id = epi.equipo_id
      JOIN public.tasks t ON t.id = epi.task_id
      JOIN public.task_statuses ts ON ts.id = t.status_id
      ${HORAS_LATERAL}
    `);
  const demanda = await sql<{ tipo: string; cantidad: string; completado: boolean; registros: string; updated_at: string }>(`
      SELECT
        COALESCE(mt.name, 'sin_tipo') AS tipo,
        SUM(mr.cantidad)::text AS cantidad,
        mr.completado,
        COUNT(*)::text AS registros,
        to_char(MAX(mr.updated_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS updated_at
      FROM public.materiales_requeridos mr
      LEFT JOIN public.material_types mt ON mt.id = mr.material_type_id
      GROUP BY mt.name, mr.completado
    `);
  const estandares = await sql<{ producto: string; cargo: string; cantidad_valor: string | null; horas: string; tipo: string }>(`
      SELECT
        COALESCE(te.producto, '') AS producto,
        COALESCE(te.cargo, '') AS cargo,
        te.cantidad_valor::text AS cantidad_valor,
        te.horas::text AS horas,
        COALESCE(mt.name, '') AS tipo
      FROM public.tiempos_estimados te
      LEFT JOIN public.material_types mt ON mt.id = te.material_type_id
    `);

  const peopleById: Record<string, Persona> = {};
  const people: Persona[] = oferta.rows.map((r) => {
    const p: Persona = {
      id: r.profile_id,
      nombre: titulo(r.colaborador),
      cargo: (r.cargo || '').trim() || SIN_CARGO,
      activo: !!r.activo,
      equipo: (r.equipo || '').trim() || SIN_EQUIPO,
      ingreso: diaDeTimestamp(r.perfil_creado_en),
    };
    peopleById[p.id] = p;
    return p;
  });

  let maxTs = 0;
  const tasksAll: Tarea[] = carga.rows.map((r) => {
    const p = r.profile_id ? peopleById[r.profile_id] : undefined;
    const ac = tsMs(r.tarea_actualizada_en);
    if (ac && ac > maxTs) maxTs = ac;
    const horas = r.horas == null || Number.isNaN(Number(r.horas)) ? null : Number(r.horas);
    return {
      id: r.task_id,
      prioridad: r.prioridad || 'sin prioridad',
      horas,
      fechaLimite: diaDeFecha(r.fecha_limite),
      creada: diaDeTimestamp(r.tarea_creada_en),
      estado: r.estado || 'Sin estado',
      finalizado: !!r.finalizado,
      projectId: r.project_id,
      proyecto: (r.proyecto || '').trim() || '(sin nombre)',
      proyectoEstado: r.proyecto_estado || '',
      profileId: r.profile_id || null,
      responsable: p ? p.nombre : (r.responsable ? titulo(r.responsable) : SIN_RESP),
      cargo: p ? p.cargo : SIN_CARGO,
      equipo: p ? p.equipo : SIN_EQUIPO,
      respActivo: p ? p.activo : false,
      h: 0, hpd: 0, dias: [], sinFecha: false,
    };
  });

  const porSemana: Record<number, { n: number; h: number }> = {};
  tasksAll.forEach((t) => {
    if (t.creada == null) return;
    const w = lunes(t.creada);
    const s = porSemana[w] || (porSemana[w] = { n: 0, h: 0 });
    s.n++;
    if (t.horas != null) s.h++;
  });
  const ws = Object.keys(porSemana).map(Number).sort((a, b) => a - b);
  const ok = (w: number) => { const s = porSemana[w]; return !!s && s.n >= 20 && s.h / s.n >= 0.85; };
  let inicio = ws[0] ?? 0;
  for (let i = 0; i < ws.length - 1; i++) if (ok(ws[i]) && ok(ws[i] + 7)) { inicio = ws[i]; break; }

  const tasks = tasksAll.filter((t) => !(t.horas == null) && !(t.fechaLimite != null && t.fechaLimite < inicio));
  const tasksById = new Set(tasks.map((t) => t.id));
  tasks.forEach((t) => {
    t.h = t.horas ?? 0;
    t.sinFecha = t.fechaLimite == null;
    if (!t.h || t.sinFecha || t.fechaLimite == null) return;
    const fin = t.fechaLimite;
    const ini = t.creada != null ? Math.max(t.creada, inicio) : fin;
    const dias = ini > fin ? [fin] : CAL.listaHabiles(ini, fin);
    t.dias = dias.length ? dias : [fin];
    t.hpd = t.h / t.dias.length;
  });

  plan.rows.forEach((r) => { const t = tsMs(r.plan_creado_en); if (t && t > maxTs) maxTs = t; });
  demanda.rows.forEach((r) => { const t = tsMs(r.updated_at); if (t && t > maxTs) maxTs = t; });
  const corte = maxTs ? Math.floor((maxTs - OFFSET_BOGOTA) / MS) : Math.floor((Date.now() - OFFSET_BOGOTA) / MS);
  const lunesIni = lunes(inicio);

  const planFilas: PlanFila[] = [];
  plan.rows.forEach((r) => {
    const sem = diaDeFecha(r.semana);
    if (sem == null || sem < lunesIni || !tasksById.has(r.task_id)) return;
    const p = peopleById[r.profile_id];
    planFilas.push({
      semana: sem,
      profileId: r.profile_id,
      colaborador: p ? p.nombre : titulo(r.colaborador),
      cargo: p ? p.cargo : (r.cargo || SIN_CARGO),
      equipo: p ? p.equipo : ((r.equipo || '').trim() || SIN_EQUIPO),
      taskId: r.task_id,
      horas: r.horas == null || Number.isNaN(Number(r.horas)) ? null : Number(r.horas),
      projectId: r.project_id,
      estado: r.estado || '',
    });
  });

  const dem: Demanda[] = demanda.rows.map((r) => ({
    tipo: (r.tipo || '').trim() || 'sin_tipo',
    cantidad: Number(r.cantidad) || 0,
    completado: !!r.completado,
    registros: Number(r.registros) || 1,
  }));
  const tiposPorNorm: Record<string, string> = {};
  dem.forEach((d) => { tiposPorNorm[norm(d.tipo)] = d.tipo; });
  const ests: Estandar[] = estandares.rows.map((r) => {
    let tipo = (r.tipo || '').trim();
    if (!tipo) tipo = tiposPorNorm[norm(r.producto)] || '';
    return {
      tipo: tipo || null,
      producto: (r.producto || '').trim(),
      cargo: (r.cargo || '').trim(),
      valor: r.cantidad_valor == null || r.cantidad_valor === '' ? 0 : Number(r.cantidad_valor),
      horas: Number(r.horas) || 0,
      plantilla: /^plantilla/i.test((r.producto || '').trim()),
    };
  });
  const grupos: Record<string, Estandar[]> = {};
  ests.forEach((s) => {
    if (!s.tipo || s.plantilla) return;
    const k = `${s.tipo}|${s.producto}|${s.cargo}`;
    (grupos[k] = grupos[k] || []).push(s);
  });
  const std: Record<string, StdTipo> = {};
  Object.values(grupos).forEach((v) => {
    const ord = v.slice().sort((a, b) => (a.valor - b.valor) || (a.horas - b.horas));
    const elegido = ord[0];
    if (!elegido.tipo) return;
    const tp = std[elegido.tipo] || (std[elegido.tipo] = { total: 0, porCargo: {} });
    tp.porCargo[elegido.cargo] = (tp.porCargo[elegido.cargo] || 0) + elegido.horas;
    tp.total += elegido.horas;
  });

  const dias: number[] = [];
  tasksAll.forEach((t) => { if (t.fechaLimite != null) dias.push(t.fechaLimite); if (t.creada != null) dias.push(t.creada); });
  plan.rows.forEach((r) => { const s = diaDeFecha(r.semana); if (s != null) dias.push(s); });
  const diaMinOriginal = dias.length ? Math.min(...dias) : inicio;
  const diaMax = dias.length ? Math.max(...dias) : corte;

  const uniq = (arr: string[]) => [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  const conEquipo = (eq: string) => !sinEquipo(eq);
  const peopleEq = people.filter((p) => conEquipo(p.equipo));
  const tasksEq = tasks.filter((t) => conEquipo(t.equipo));
  const proyMap = new Map<string, string>();
  tasks.forEach((t) => { if (!proyMap.has(t.projectId)) proyMap.set(t.projectId, t.proyecto); });

  const model: Modelo = {
    people, peopleById, tasks, plan: planFilas, demanda: dem, std,
    inicio, corte, diaMin: Math.max(diaMinOriginal, inicio), diaMax,
    fechaDatosTs: maxTs || Date.now(), cal: CAL,
    cat: {
      equipos: uniq(peopleEq.map((p) => p.equipo).concat(tasksEq.map((t) => t.equipo))),
      cargos: uniq(peopleEq.map((p) => p.cargo).concat(tasksEq.map((t) => t.cargo))),
      estados: uniq(tasks.map((t) => t.estado)),
      tipos: uniq(dem.map((d) => d.tipo)),
      proyectos: [...proyMap.entries()].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
      personas: peopleEq.filter((p) => p.activo).slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map((p) => ({ id: p.id, nombre: p.nombre })),
    },
  };
  cache = { at: Date.now(), model };
  return model;
}

function mesesDisponibles(M: Modelo): { id: string; label: string }[] {
  const m1 = mesKey(M.diaMin);
  const m2 = mesKey(Math.max(M.diaMax, M.corte));
  const out: { id: string; label: string }[] = [];
  let k = m1;
  while (k <= m2 && out.length < 36) {
    out.push({ id: k, label: capital(nombreMes(k)) });
    let y = +k.slice(0, 4);
    let mm = +k.slice(5, 7) + 1;
    if (mm > 12) { mm = 1; y++; }
    k = `${y}-${mm < 10 ? '0' : ''}${mm}`;
  }
  return out;
}

function periodoDe(M: Modelo, mes: string, semana: string) {
  if (semana) {
    const w = +semana;
    return { desde: Math.max(w, M.inicio), hasta: w + 6 };
  }
  if (mes === '__obs' || !mes) {
    if (mes === '') return { desde: M.diaMin, hasta: M.diaMax };
    return { desde: M.inicio, hasta: M.corte };
  }
  return { desde: Math.max(inicioMes(mes), M.inicio), hasta: finMes(mes) };
}

function etiquetaPeriodo(mes: string, semana: string, desde: number, hasta: number): string {
  if (semana) return `Semana del ${fechaCorta(desde)} al ${fechaCorta(hasta)}`;
  if (mes === '__obs') return `Observado: ${fechaCorta(desde)} – ${fechaCorta(hasta)}`;
  if (mes) return capital(nombreMes(mes));
  return `${fechaCorta(desde)} – ${fechaCorta(hasta)}`;
}

function lecturaHora(ts: number): string {
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota', day: '2-digit', month: '2-digit', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  }).format(new Date(ts));
}

export async function construirTablero(entrada: Partial<FiltrosTablero>) {
  const M = await modelo();
  const meses = mesesDisponibles(M);
  let mes = entrada.mes ?? '__obs';
  if (mes !== '__obs' && mes !== '' && !meses.some((m) => m.id === mes)) mes = '__obs';
  const semsBase = mes === '__obs'
    ? semanasDe(M.inicio, M.corte)
    : semanasDe(mes ? Math.max(inicioMes(mes), M.inicio) : M.diaMin, mes ? finMes(mes) : M.diaMax);
  let semana = entrada.semana || '';
  if (semana && !semsBase.includes(+semana)) semana = '';
  const equipo = entrada.equipo && M.cat.equipos.includes(entrada.equipo) ? entrada.equipo : '';
  const cargo = entrada.cargo && M.cat.cargos.includes(entrada.cargo) ? entrada.cargo : '';
  const colaborador = entrada.colaborador && M.cat.personas.some((p) => p.id === entrada.colaborador) ? entrada.colaborador : '';
  const proyecto = entrada.proyecto && M.cat.proyectos.some((p) => p.id === entrada.proyecto) ? entrada.proyecto : '';
  const estado = entrada.estado && M.cat.estados.includes(entrada.estado) ? entrada.estado : '';
  const tipo = entrada.tipo && M.cat.tipos.includes(entrada.tipo) ? entrada.tipo : '';

  const per = periodoDe(M, mes, semana);
  const F: Alcance = { ...per, equipo, cargo, colaborador, proyecto, estado, tipo };
  const personas = personasEnAlcance(M, F);
  const tareas = tareasEnAlcance(M, { ...F, tipo: '' });
  const tareasTodas = tareasEnAlcance(M, { ...F, tipo: '' }, true);
  const plan = planEnAlcance(M, { ...F, tipo: '' });
  const porPCarga = calcularPersonas(M, F, personas, tareas);

  let capT = 0, capA = 0;
  personas.forEach((p) => { const c = capPersona(p, F.desde, F.hasta); capT += c.teorica; capA += c.ajustada; });
  let carga = 0, nTareasPeriodo = 0, conHoras = 0;
  tareas.forEach((t) => {
    const enPeriodo = t.fechaLimite != null && t.fechaLimite >= F.desde && t.fechaLimite <= F.hasta;
    if (enPeriodo) { nTareasPeriodo++; if (t.horas != null) conHoras++; }
    carga += cargaTarea(t, F.desde, F.hasta);
  });
  let ef = 0, exceso = 0, alTope = 0;
  porPCarga.forEach((x) => { ef += x.cargaEf; exceso += x.exceso; if (x.exceso > 0) alTope++; });
  const util = capA > 0 ? (ef / capA) * 100 : null;
  const vista = vistaFabrica(capA, ef, alTope, util);
  const diasHabiles = CAL.diasHabiles(F.desde, F.hasta);
  const cobertura = nTareasPeriodo ? (conHoras / nTareasPeriodo) * 100 : null;
  const indiv = HORAS_DIA * diasHabiles;
  const activosTot = M.people.filter((p) => p.activo && !sinEquipo(p.equipo)).length;
  const etiqueta = etiquetaPeriodo(mes, semana, F.desde, F.hasta);
  const libre = vista.restante;
  const utilCard = vista.util;

  const estFab = semaforo(utilCard);
  const etqEstado: Record<string, string> = { ok: 'Con capacidad', alerta: 'Alerta', critico: 'Al tope', sin: 'Sin capacidad', vacio: 'Sin horas asignadas' };

  const kpis = [
    {
      etiqueta: 'Colaboradores activos', valor: num(personas.length), unidad: 'personas', tono: 'neutro',
      contexto: (personas.length === activosTot ? 'Total de activos.' : `De ${activosTot} activos, según filtros.`) + ' Inactivos no suman capacidad.',
    },
    {
      etiqueta: 'Capacidad disponible', valor: num(capA), unidad: 'h', tono: 'neutro',
      contexto: `${etiqueta}: ${diasHabiles} días hábiles × ${num(HORAS_DIA, 1)} h. Teórica ${num(capT)} h.`,
    },
    {
      etiqueta: 'Horas comprometidas', valor: num(carga), unidad: 'h', tono: 'neutro',
      contexto: (vista.forzada
        ? `La fábrica está al 100 %: ${num(vista.cargaEf)} h de capacidad ocupadas.`
        : `${num(ef)} h caben en la capacidad de cada persona.`)
        + (exceso > 0 ? ` Exceso individual: ${num(exceso)} h.` : '')
        + (cobertura != null ? ` ${pct(cobertura)} de tareas del periodo con horas.` : ''),
    },
    {
      etiqueta: 'Utilización de la fábrica', valor: utilCard != null ? num(utilCard, 1) : '—', unidad: '%',
      tono: estFab === 'critico' ? 'critico' : estFab === 'alerta' ? 'alerta' : 'ok',
      contexto: `${utilCard != null ? pct(utilCard) : '—'} ${etqEstado[estFab] || ''}. Nunca supera 100 %. `
        + (vista.forzada
          ? `Fábrica al tope: ${alTope} persona(s) superan su capacidad (≥ ${TOPE_FABRICA}).`
          : `Ponderada por persona (tope individual 100 %).${alTope ? ` ${alTope} persona(s) al tope.` : ''}`),
    },
    {
      etiqueta: 'Capacidad libre', valor: num(libre), unidad: 'h', tono: vista.forzada ? 'critico' : 'ok',
      contexto: vista.forzada
        ? `0 h: con ${alTope} personas al tope la holgura de otras no cuenta para la fábrica.`
        : (indiv > 0 ? `Equivale a ${num(libre / indiv, 1)} persona(s) de tiempo completo (${num(indiv)} h c/u).` : 'Periodo sin días hábiles.'),
    },
  ];

  const lectura1 = `De **${num(capT)} h** teóricas quedan **${num(capA)} h** disponibles tras festivos e ingresos. La utilización de la fábrica es **${pct(utilCard)}**`
    + (vista.forzada
      ? ` (al tope: ${alTope} persona(s) superan su capacidad, umbral ≥ ${TOPE_FABRICA}). Capacidad libre de fábrica: **0 h**.`
      : ` (ponderada, tope 100 % por persona). Capacidad libre: **${num(libre)} h**.`)
    + (exceso > 0 ? ` Exceso individual no cabido: **${num(exceso)} h** en ${alTope} persona(s).` : '');

  const pasos = [
    { nombre: 'Capacidad ajustada', valor: Math.round(capA), color: COL.capacidad, total: true },
    { nombre: 'Carga de la fábrica', valor: Math.round(vista.cargaEf), color: COL.carga, total: false },
    { nombre: 'Capacidad libre', valor: Math.round(libre), color: '#5E86B8', total: true },
  ];
  let nivel = 0;
  const cascada = pasos.map((p) => {
    if (p.total) { nivel = p.valor; return { ...p, base: 0 }; }
    const base = Math.round(nivel - p.valor);
    nivel -= p.valor;
    return { ...p, base: Math.max(0, base) };
  });

  const semArea = semanasDe(M.diaMin, Math.min(M.diaMax, M.corte + 70));
  const serieA = serieSemanal(M, F, personas, tareas, plan, semArea);
  const semExc = serieA.filter((w) => w.exceso > 0.5).length;
  const semTope = serieA.filter((w) => w.alTope).length;
  const i0 = serieA.findIndex((w) => w.semana >= lunes(F.desde));
  const i1 = [...serieA].reverse().findIndex((w) => w.semana <= lunes(F.hasta));
  const franja: [string, string] | null = serieA.length
    ? [serieA[Math.max(0, i0)].etiqueta, serieA[i1 < 0 ? serieA.length - 1 : serieA.length - 1 - i1].etiqueta]
    : null;

  const d1 = inicioMes(mesKey(M.diaMin));
  const d2 = finMes(mesKey(Math.min(M.diaMax, M.corte + 90)));
  const diaria: Record<number, number> = {};
  tareas.forEach((t) => {
    if (!t.hpd) return;
    t.dias.forEach((d) => { if (d >= d1 && d <= d2) diaria[d] = (diaria[d] || 0) + t.hpd; });
  });
  const puntos = Object.keys(diaria).map((d) => [iso(+d), Math.round(diaria[+d] * 10) / 10] as [string, number]);
  const maxD = puntos.reduce((m, p) => Math.max(m, p[1]), 0);
  const capDia = personas.length * HORAS_DIA;
  const pico = puntos.slice().sort((a, b) => b[1] - a[1])[0];

  const semP = semanasDe(M.diaMin, Math.min(M.diaMax, M.corte + 56));
  const serieP = serieSemanal(M, F, personas, tareas, plan, semP);
  const mxP = serieP.slice().sort((a, b) => (b.utilVista || 0) - (a.utilVista || 0))[0];

  const eqMap = new Map<string, { equipo: string; personas: number; capA: number; carga: number; cargaEf: number; exceso: number; alTope: number; util: number | null; estado: string; porCargo: Record<string, number> }>();
  const g = (k: string) => {
    let x = eqMap.get(k);
    if (!x) { x = { equipo: k, personas: 0, capA: 0, carga: 0, cargaEf: 0, exceso: 0, alTope: 0, util: null, estado: 'sin', porCargo: {} }; eqMap.set(k, x); }
    return x;
  };
  personas.forEach((p) => { const c = capPersona(p, F.desde, F.hasta); const x = g(p.equipo); x.personas++; x.capA += c.ajustada; });
  tareas.forEach((t) => {
    const c = cargaTarea(t, F.desde, F.hasta);
    if (!c) return;
    const x = g(t.equipo);
    x.carga += c;
    x.porCargo[t.cargo] = (x.porCargo[t.cargo] || 0) + c;
  });
  porPCarga.forEach((p) => {
    const x = g(p.equipo);
    x.cargaEf += p.cargaEf; x.exceso += p.exceso; if (p.exceso > 0) x.alTope++;
  });
  const eqs = [...eqMap.values()].map((x) => {
    x.util = x.capA > 0 ? (x.cargaEf / x.capA) * 100 : null;
    x.estado = x.carga === 0 && x.capA > 0 ? 'vacio' : semaforo(x.util);
    return x;
  }).filter((x) => x.capA > 0 || x.carga > 0).sort((a, b) => b.carga - a.carga);

  const topEq = eqs.filter((x) => x.util != null).sort((a, b) => (b.util || 0) - (a.util || 0))[0];
  const alTopePers = porPCarga.filter((x) => x.exceso > 0);
  const sinCarga = porPCarga.filter((x) => x.carga === 0).length;
  const lectura2 = (topEq ? `**${topEq.equipo}** es el equipo más exigido (${pct(topEq.util)}). ` : '')
    + `**${alTopePers.length}** de ${porPCarga.length} personas están al tope (100 %) con ${num(alTopePers.reduce((s, x) => s + x.exceso, 0))} h que no les caben; ${sinCarga} no tienen horas estimadas asignadas.`;

  const capRef = porPCarga.length
    ? porPCarga.map((x) => x.capA).sort((a, b) => a - b)[Math.floor(porPCarga.length / 2)]
    : 0;
  const gruposB: Record<string, PersonaCalc[]> = {};
  porPCarga.forEach((x) => { (gruposB[x.equipo] = gruposB[x.equipo] || []).push(x); });

  const porEqBox: Record<string, PersonaCalc[]> = {};
  porPCarga.forEach((x) => { if (x.util != null) (porEqBox[x.equipo] = porEqBox[x.equipo] || []).push(x); });
  const eqB = Object.keys(porEqBox).filter((k) => porEqBox[k].length >= 2).sort((a, b) => a.localeCompare(b, 'es'));
  const qtl = (arr: number[], p: number) => {
    const i = (arr.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
    return arr[lo] + (arr[hi] - arr[lo]) * (i - lo);
  };
  const cajas = eqB.map((k) => {
    const a = porEqBox[k].map((x) => x.util || 0).sort((x, y) => x - y);
    return [a[0], qtl(a, 0.25), qtl(a, 0.5), qtl(a, 0.75), a[a.length - 1]].map((v) => +v.toFixed(1));
  });
  const puntosBox: { x: number; y: number; nombre: string; id: string; color: string }[] = [];
  eqB.forEach((k, i) => {
    porEqBox[k].forEach((x, j) => {
      puntosBox.push({ x: i + ((j % 7) - 3) * 0.045, y: +(x.util || 0).toFixed(1), nombre: x.nombre, id: x.id, color: colorEstado(x.estado) });
    });
  });

  const proy = new Map<string, { id: string; proyecto: string; horas: number; tareas: number; vencidas: number }>();
  tareasTodas.forEach((t) => {
    const c = cargaTarea(t, F.desde, F.hasta);
    const relevante = c > 0 || (t.fechaLimite != null && t.fechaLimite >= F.desde && t.fechaLimite <= F.hasta);
    if (!relevante) return;
    const x = proy.get(t.projectId) || { id: t.projectId, proyecto: t.proyecto, horas: 0, tareas: 0, vencidas: 0 };
    x.horas += c; x.tareas++;
    if (!t.finalizado && t.fechaLimite != null && t.fechaLimite < M.corte) x.vencidas++;
    proy.set(t.projectId, x);
  });
  const proyectos = [...proy.values()].sort((a, b) => b.horas - a.horas);
  const totH = proyectos.reduce((s, x) => s + x.horas, 0);
  const venc = tareasTodas.filter((t) => !t.finalizado && t.fechaLimite != null && t.fechaLimite < M.corte).length;
  const lectura3 = `**${proyectos.length}** proyectos con tareas en el periodo. `
    + (proyectos[0] ? `**${proyectos[0].proyecto}** concentra ${pct(proyectos[0].horas / (totH || 1) * 100)} de las horas. ` : '')
    + `**${venc}** tareas vencidas a la fecha de corte.`;

  const porProyH: Record<string, number> = {};
  tareas.forEach((t) => { const c = cargaTarea(t, F.desde, F.hasta); if (c) porProyH[t.projectId] = (porProyH[t.projectId] || 0) + c; });
  const topIds = Object.keys(porProyH).sort((a, b) => porProyH[b] - porProyH[a]).slice(0, 8);
  const esTop = new Set(topIds);
  const nombreProy = new Map(proyectos.map((p) => [p.id, p.proyecto]));
  const linksM: Record<string, number> = {};
  const eqNombres = new Set(eqs.map((e) => e.equipo));
  tareas.forEach((t) => {
    const c = cargaTarea(t, F.desde, F.hasta);
    if (!c) return;
    let dst = esTop.has(t.projectId) ? (nombreProy.get(t.projectId) || t.proyecto) : 'Otros proyectos';
    if (eqNombres.has(dst)) dst = `${dst} (proyecto)`;
    const k = `${t.equipo}|${dst}`;
    linksM[k] = (linksM[k] || 0) + c;
  });
  const links = Object.entries(linksM).map(([k, value]) => {
    const [source, target] = k.split('|');
    return { source, target, value: Math.round(value * 10) / 10 };
  });
  const nodoTipo = new Map<string, 'e' | 'p'>();
  links.forEach((l) => { nodoTipo.set(l.source, 'e'); if (!nodoTipo.has(l.target)) nodoTipo.set(l.target, 'p'); });

  let semB = semanasDe(Math.max(M.diaMin, F.hasta - 7 * 9), Math.min(F.hasta, M.diaMax));
  if (semB.length < 3) semB = semanasDe(M.diaMin, Math.min(M.diaMin + 7 * 9, M.diaMax));
  const horasSem: Record<string, { proyecto: string; total: number; s: Record<number, number> }> = {};
  tareasTodas.forEach((t) => {
    if (!t.hpd) return;
    semB.forEach((w) => {
      const c = cargaTarea(t, w, w + 6);
      if (!c) return;
      const x = horasSem[t.projectId] || (horasSem[t.projectId] = { proyecto: t.proyecto, total: 0, s: {} });
      x.s[w] = (x.s[w] || 0) + c;
      x.total += c;
    });
  });
  const idsB = Object.keys(horasSem);
  const top5 = idsB.slice().sort((a, b) => horasSem[b].total - horasSem[a].total).slice(0, 5);
  const rank: Record<string, Record<number, number>> = {};
  semB.forEach((w) => {
    idsB.filter((id) => horasSem[id].s[w]).sort((a, b) => horasSem[b].s[w] - horasSem[a].s[w])
      .forEach((id, i) => { (rank[id] = rank[id] || {})[w] = i + 1; });
  });

  const estP: Record<string, { n: number; v: number; pri: Record<string, number> }> = {};
  tareasTodas.forEach((t) => {
    const c = cargaTarea(t, F.desde, F.hasta);
    const rel = c > 0 || (t.fechaLimite != null && t.fechaLimite >= F.desde && t.fechaLimite <= F.hasta);
    if (!rel || t.finalizado) return;
    const e = estP[t.estado] || (estP[t.estado] = { n: 0, v: 0, pri: {} });
    e.n++;
    e.pri[t.prioridad] = (e.pri[t.prioridad] || 0) + 1;
    if (t.fechaLimite != null && t.fechaLimite < M.corte) e.v++;
  });
  const le = Object.keys(estP).sort((a, b) => estP[b].n - estP[a].n);

  const bins = [
    { l: 'Vencida +14 d', a: -1e9, b: -15 }, { l: 'Vencida 1–14 d', a: -14, b: -1 },
    { l: 'Hoy', a: 0, b: 0 }, { l: '1–7 d', a: 1, b: 7 }, { l: '8–14 d', a: 8, b: 14 },
    { l: '15–30 d', a: 15, b: 30 }, { l: '31–60 d', a: 31, b: 60 }, { l: '> 60 d', a: 61, b: 1e9 },
  ];
  const pend = tareasTodas.filter((t) => !t.finalizado && t.fechaLimite != null);
  const cnt = bins.map((bn) => {
    let n = 0, h = 0;
    pend.forEach((t) => {
      const d = (t.fechaLimite as number) - M.corte;
      if (d >= bn.a && d <= bn.b) { n++; h += t.h || 0; }
    });
    return { n, h: Math.round(h) };
  });

  const P = produccion(M, F);
  const tP = P.total;
  const conPers = P.cargos.filter((c) => c.personas > 0);
  const sinPers = P.cargos.filter((c) => c.personas === 0);
  const lectura4 = `**${num(tP.pend)}** de ${num(tP.req)} materiales están pendientes (${pct(tP.req ? (tP.comp / tP.req) * 100 : 0)} de avance), equivalentes a **${num(tP.hPend)} h** estándar. `
    + (conPers[0]?.semanas != null ? `El cargo con personal que más tarda es **${conPers[0].cargo}**: ${num(conPers[0].semanas, 1)} semanas. ` : '')
    + (sinPers.length ? `${sinPers.map((c) => c.cargo).join(', ')} no tiene personal activo. ` : '')
    + 'Esta demanda se calcula aparte de las tareas.';

  const tiposAv = P.tipos.slice().sort((a, b) => (b.completados / (b.requeridos || 1)) - (a.completados / (a.requeridos || 1)) || b.requeridos - a.requeridos);

  const semPlan = [...new Set(M.plan.map((r) => r.semana).filter((x): x is number => x != null))].sort((a, b) => a - b);
  const seriePlan = semPlan.length ? serieSemanal(M, F, personas, tareas, plan, semPlan) : [];
  const picoPlan = seriePlan.slice().sort((a, b) => b.plan - a.plan)[0];
  const heatPersonas = new Map<string, { id: string; nombre: string; total: number; celdas: Record<number, { horas: number; tareas: number }> }>();
  plan.forEach((r) => {
    if (r.semana == null || !semPlan.includes(r.semana)) return;
    const p = heatPersonas.get(r.profileId) || { id: r.profileId, nombre: r.colaborador, total: 0, celdas: {} };
    const c = p.celdas[r.semana] || { horas: 0, tareas: 0 };
    c.tareas++;
    if (r.horas != null) c.horas += r.horas;
    p.celdas[r.semana] = c;
    p.total += r.horas || 0;
    heatPersonas.set(r.profileId, p);
  });
  const heat = [...heatPersonas.values()].sort((a, b) => b.total - a.total).map((p) => {
    const per = M.peopleById[p.id];
    return {
      id: p.id,
      nombre: p.nombre,
      celdas: semPlan.map((w) => {
        const c = p.celdas[w];
        if (!c) return null;
        const cap = per ? capPersona(per, w, w + 6).ajustada : HORAS_DIA * 5;
        const real = cap > 0 ? (c.horas / cap) * 100 : 0;
        return { pct: Math.round(Math.min(100, real)), real: Math.round(real), horas: Math.round(c.horas * 10) / 10, tareas: c.tareas };
      }),
    };
  });
  const alTopePlan = new Set<string>();
  heat.forEach((p) => p.celdas.forEach((c) => { if (c && c.real > 100) alTopePlan.add(p.id); }));
  const lectura5 = semPlan.length
    ? `El plan cubre **${semPlan.length}** semanas. La más cargada es la del ${picoPlan ? picoPlan.fecha : '—'}: **${num(picoPlan?.plan || 0)} h** planificadas, ${pct(picoPlan?.utilPlan)} de la capacidad con tope por persona. **${alTopePlan.size}** persona(s) quedaron al tope en alguna semana.`
    : 'No hay semanas planificadas.';

  const notas: string[] = [];
  if (proyecto) notas.push('El proyecto filtra la carga, no la capacidad');
  if (estado) notas.push('El estado solo filtra tareas');
  if (tipo) notas.push('El tipo de material solo aplica a producción');

  return {
    generadoEn: new Date(cache?.at || Date.now()).toISOString(),
    encabezado: {
      periodo: etiqueta,
      datosAl: fechaCorta(M.corte),
      ultimaLectura: lecturaHora(cache?.at || Date.now()),
    },
    filtros: { mes, semana, equipo, cargo, colaborador, proyecto, estado, tipo },
    notas,
    catalogos: {
      meses: [
        { id: '__obs', label: `Observado: ${fechaCorta(M.inicio)} – ${fechaCorta(M.corte)}` },
        { id: '', label: `Todo el rango (${fechaCorta(M.diaMin)} – ${fechaCorta(M.diaMax)})` },
        ...meses,
      ],
      semanas: [{ id: '', label: 'Todas' }, ...semsBase.map((w) => ({ id: String(w), label: `Del ${fechaCorta(w)} al ${fechaCorta(w + 6)}` }))],
      equipos: M.cat.equipos,
      cargos: M.cat.cargos,
      colaboradores: M.cat.personas,
      proyectos: M.cat.proyectos,
      estados: M.cat.estados,
      tipos: M.cat.tipos,
      proyectosIncluidos: M.cat.proyectos.length,
      proyectosTotal: M.cat.proyectos.length,
    },
    kpis,
    bloques: {
      capacidad: {
        titulo: '¿La Fábrica tiene suficiente capacidad para atender su carga?',
        lectura: lectura1,
        cascada: {
          pregunta: '¿Dónde se va la capacidad del periodo?',
          hallazgo: `Misma lectura que las tarjetas: utilización de fábrica ${pct(utilCard)}, libre ${num(libre)} h.${exceso > 0 ? ` Exceso individual (no cabe): ${num(exceso)} h.` : ''}`,
          fuente: 'Oferta de personas y carga de tareas',
          pasos: cascada,
        },
        area: {
          pregunta: '¿Qué semanas tienen holgura y cuáles sobreasignación?',
          hallazgo: `Arriba: libre según vista de fábrica (0 si ≥ ${TOPE_FABRICA} personas al tope esa semana; ${semTope} sem. así). Abajo: exceso individual (${semExc} sem. con exceso). Franja gris: periodo seleccionado.`,
          fuente: 'Oferta y carga',
          etiquetas: serieA.map((w) => w.etiqueta),
          libre: serieA.map((w) => Math.round(w.restanteVista)),
          exceso: serieA.map((w) => -Math.round(w.exceso)),
          detalle: serieA.map((w) => ({ fecha: w.fecha, capA: Math.round(w.capA), carga: Math.round(w.carga), libre: Math.round(w.restanteVista), exceso: Math.round(w.exceso), util: w.utilVista, alTope: w.alTope, personas: w.personasAlTope })),
          franja,
        },
        calendario: {
          pregunta: '¿Qué días concentran la carga comprometida?',
          hallazgo: pico ? `Día de mayor carga: ${fechaCorta(diaDeFecha(pico[0]))} con ${num(pico[1], 1)} h, frente a ${num(capDia)} h de capacidad diaria.` : 'Sin carga diaria en el rango.',
          fuente: 'Carga de tareas',
          nota: 'Prorrateo por días hábiles',
          desde: iso(d1), hasta: iso(d2), puntos, capDia, max: Math.max(capDia, maxD) || 1,
        },
        polar: {
          pregunta: '¿En qué semanas la carga llena la capacidad?',
          hallazgo: mxP ? `Cada pétalo es una semana. Pico: semana del ${mxP.fecha} con ${pct(mxP.utilVista)} (vista fábrica, máx. 100 %).` : '',
          fuente: 'Oferta y carga',
          etiquetas: serieP.map((w) => w.etiqueta),
          cap: serieP.map((w) => Math.round(w.capA)),
          carga: serieP.map((w) => Math.round(w.cargaEfVista)),
          detalle: serieP.map((w) => ({ fecha: w.fecha, capA: Math.round(w.capA), carga: Math.round(w.cargaEfVista), util: w.utilVista, alTope: w.alTope })),
        },
      },
      presion: {
        titulo: '¿Qué equipos y personas están bajo presión?',
        lectura: lectura2,
        bullet: {
          pregunta: '¿Qué equipos están cerca del tope de su capacidad?',
          hallazgo: `Franja clara: con capacidad (< ${UMBRAL} %); franja oscura: alerta (${UMBRAL}–100 %). Clic para filtrar por equipo.`,
          fuente: 'Oferta y carga',
          umbral: UMBRAL,
          equipos: eqs.map((x) => ({
            equipo: x.equipo, util: +(x.util || 0).toFixed(1), color: colorEstado(x.estado),
            alTope: x.alTope, personas: x.personas, exceso: Math.round(x.exceso),
            utilReal: x.capA > 0 ? (x.carga / x.capA) * 100 : null,
          })),
        },
        sunburst: {
          pregunta: '¿Qué cargos absorben la carga de cada equipo?',
          hallazgo: 'Anillo interior: equipos; exterior: cargos. El tamaño es proporcional a las horas comprometidas.',
          fuente: 'Carga y cargo de la oferta',
          nodos: eqs.filter((x) => x.carga > 0).map((x) => ({
            name: x.equipo, value: Math.round(x.carga), color: colEquipo(x.equipo),
            children: Object.entries(x.porCargo).map(([c, v]) => ({ name: c, value: Math.round(v), color: colEquipo(x.equipo) })),
          })),
        },
        burbujas: {
          pregunta: '¿Más tareas implica más horas asignadas?',
          hallazgo: `Cada burbuja es una persona; tamaño = proyectos. La línea marca la capacidad individual de referencia (${num(capRef)} h). Clic para ver la persona.`,
          fuente: 'Oferta y carga',
          capRef: Math.round(capRef),
          series: Object.entries(gruposB).map(([eq, lista]) => ({
            equipo: eq, color: colEquipo(eq),
            puntos: lista.map((x) => ({ x: x.tareas, y: +x.carga.toFixed(1), z: x.nProyectos, nombre: x.nombre, id: x.id })),
          })),
        },
        box: {
          pregunta: '¿Qué tan pareja está la carga dentro de cada equipo?',
          hallazgo: 'Caja: 50 % central de las personas; puntos: cada persona. Los puntos en 100 % están al tope.',
          fuente: 'Oferta y carga',
          equipos: eqB.map((k) => `${k} (n=${porEqBox[k].length})`),
          cajas, puntos: puntosBox,
        },
      },
      proyectos: {
        titulo: '¿Qué proyectos consumen la capacidad operativa?',
        lectura: lectura3,
        sankey: {
          pregunta: '¿Hacia qué proyectos fluyen las horas de cada equipo?',
          hallazgo: 'Ancho del flujo proporcional a las horas del periodo. Se muestran los 8 proyectos con más horas; el resto se agrupa.',
          fuente: 'Carga de tareas',
          nodos: [...nodoTipo.entries()].map(([name, tipoN]) => ({
            name,
            color: tipoN === 'e' ? colEquipo(name) : (name === 'Otros proyectos' ? '#C3CBD5' : '#7D8A99'),
          })),
          links,
        },
        bump: {
          pregunta: '¿Cómo cambia semana a semana el ranking de los proyectos?',
          hallazgo: `Puesto por horas comprometidas de los 5 proyectos con más horas en las últimas ${semB.length} semanas del periodo.`,
          fuente: 'Carga de tareas',
          etiquetas: semB.map(semanaLabel),
          fechas: semB.map((w) => fechaCorta(w)),
          series: top5.map((id, i) => ({
            nombre: horasSem[id].proyecto,
            color: PAL_SERIE[i],
            puestos: semB.map((w) => { const r = rank[id]?.[w]; return r && r <= 10 ? r : null; }),
            horas: semB.map((w) => Math.round(horasSem[id].s[w] || 0)),
          })),
        },
        prioridad: {
          pregunta: '¿Con qué prioridad están las tareas pendientes en cada estado?',
          hallazgo: 'Composición por prioridad. Entre paréntesis, el número de tareas no finalizadas del estado.',
          fuente: 'Carga de tareas',
          estados: le.map((k) => `${k} (${estP[k].n})`),
          detalle: le.map((k) => ({ n: estP[k].n, vencidas: estP[k].v })),
          series: PRIOR.map((pk) => ({
            nombre: ETQ_PRIOR[pk], color: PAL_PRIOR[pk], claro: pk === 'medium' || pk === 'low',
            datos: le.map((k) => +(((estP[k].pri[pk] || 0) / estP[k].n) * 100).toFixed(1)),
          })),
        },
        tiempos: {
          pregunta: '¿Qué tan cerca están las fechas límite de las tareas pendientes?',
          hallazgo: `${cnt[0].n + cnt[1].n} vencidas y ${cnt[2].n + cnt[3].n} por vencer en 7 días o menos.`,
          fuente: 'Carga de tareas',
          corte: fechaCorta(M.corte),
          etiquetas: bins.map((b) => b.l),
          valores: cnt.map((c) => c.n),
          horas: cnt.map((c) => c.h),
        },
      },
      produccion: {
        titulo: '¿Cuántos materiales puede producir la Fábrica con su capacidad actual?',
        lectura: lectura4,
        avance: {
          pregunta: '¿Qué tipos de material van más avanzados?',
          hallazgo: 'Ordenado por avance. Entre paréntesis, unidades requeridas. Clic para filtrar el tipo.',
          fuente: 'Demanda de materiales',
          tipos: tiposAv.map((x) => ({
            tipo: x.tipo,
            etiqueta: `${x.tipo} (${num(x.requeridos)})`,
            completados: x.requeridos ? +((x.completados / x.requeridos) * 100).toFixed(1) : 0,
            pendientes: x.requeridos ? +((x.pendientes / x.requeridos) * 100).toFixed(1) : 0,
            completadosN: Math.round(x.completados),
            pendientesN: Math.round(x.pendientes),
            requeridos: Math.round(x.requeridos),
            hPend: Math.round(x.hPend),
            conEstandar: x.conEstandar,
          })),
        },
        treemap: {
          pregunta: '¿Qué cargos deben producir las horas pendientes de cada material?',
          hallazgo: 'Bloques: tipos de material; colores: cargo que aporta las horas según el estándar.',
          fuente: 'Demanda × estándares',
          nodos: P.tipos.filter((x) => x.hPend > 0).map((x) => ({
            name: x.tipo, value: Math.round(x.hPend),
            children: Object.entries(x.porCargo).filter(([, v]) => v > 0).map(([c, v]) => ({ name: c, value: Math.round(v), color: colCargo(c) })),
          })),
          leyenda: Object.keys(CARGOS).map((c) => ({ nombre: c, color: CARGOS[c] })),
        },
      },
      plan: {
        titulo: '¿Cómo evoluciona la capacidad frente a la carga planificada?',
        lectura: lectura5,
        combo: {
          pregunta: '¿Cuánto se planifica cada semana y qué parte de la capacidad ocupa?',
          hallazgo: 'Columnas: horas planificadas (eje izquierdo). Línea: % de la capacidad ocupada, con tope de 100 % por persona (eje derecho).',
          fuente: 'Oferta y plan semanal',
          etiquetas: seriePlan.map((w) => w.etiqueta),
          detalle: seriePlan.map((w) => ({ fecha: w.fecha, plan: Math.round(w.plan), capA: Math.round(w.capA), util: w.utilPlan, utilReal: w.utilPlanReal })),
          horas: seriePlan.map((w) => Math.round(w.plan)),
          pct: seriePlan.map((w) => +(w.utilPlan || 0).toFixed(1)),
        },
        heatmap: {
          pregunta: '¿Quién quedó al tope en el plan semanal?',
          hallazgo: 'Horas planificadas como % de la capacidad semanal de cada persona, con tope de 100 %. Clic en una celda para ver la persona.',
          fuente: 'Oferta y plan semanal',
          umbral: UMBRAL,
          semanas: semPlan.map(semanaLabel),
          fechas: semPlan.map((w) => fechaCorta(w)),
          personas: heat,
        },
      },
    },
  };
}

export type TableroCapacidad = Awaited<ReturnType<typeof construirTablero>>;
