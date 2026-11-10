// Cumplimiento de fábrica, leído de micro a macro: la misma barra significa
// "trabajo pendiente contra una semana" en la persona, en el proyecto y en
// toda la fábrica.
import { useMemo, useState } from 'react';
import { Calculator, Factory, FolderKanban, Search, UserRound } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { CHART_COLORS, formatHours } from '@/components/reports/ReportCharts';
import { chartColors } from '@/components/charts/chartTheme';
import { SectionHeader, LoadingState, EmptyState, ErrorState } from '@/components/shared/StoryUI';
import { ReportTabSkeleton } from '@/components/shared/Skeletons';
import { cn } from '@/lib/utils';
import { totalOccupancy } from '@/lib/capacityMetrics';
import { TotalOccupancyCard } from '@/components/reports/TotalOccupancyCard';
import { useFactoryOccupancy } from '@/hooks/useFactoryOccupancy';
import {
  useReportProjectUtilization,
  useReportProjectUtilizationDetail,
  useReportProductionCapacity,
  useReportPeopleWorkload,
  useReportCapacityForecast,
  type RiskLevel,
} from '@/hooks/useReports';

const CARD_CLASS = 'rounded-2xl border border-border bg-card shadow-card';

const LOAD_COPY: Record<RiskLevel, string> = {
  available: 'Tiene espacio',
  ok: 'Cabe esta semana',
  warning: 'Casi llena',
  over: 'No cabe en la semana',
  unknown: 'Sin dato',
};

const MONTH_COPY: Record<RiskLevel, string> = {
  available: 'Tiene espacio en el mes',
  ok: 'Cabe en el mes',
  warning: 'El mes queda justo',
  over: 'Pasa el mes',
  unknown: 'Sin dato',
};

function riskColorHex(color: string): string {
  switch (color) {
    case 'red':
      return CHART_COLORS.coral;
    case 'amber':
      return CHART_COLORS.yellow;
    case 'sky':
      return chartColors.info;
    case 'emerald':
      return CHART_COLORS.green;
    default:
      return chartColors.slate;
  }
}

function levelColor(level: RiskLevel): string {
  switch (level) {
    case 'over':
      return 'red';
    case 'warning':
      return 'amber';
    case 'available':
      return 'sky';
    case 'ok':
      return 'emerald';
    default:
      return 'slate';
  }
}

function formatLoad(hours: number): string {
  if (hours <= 0) return '0h';
  return formatHours(hours);
}

function CapacityGauge({ pct }: { pct: number }) {
  // Carga acumulada: indicador independiente, sin bandas de ocupación semanal (color neutro).
  const color = CHART_COLORS.teal;
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const progress = Math.min(Math.max(pct, 0), 100);

  return (
    <div className="relative h-32 w-32 shrink-0" role="img" aria-label={`${pct}% de ocupación total de la fábrica`}>
      <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90" aria-hidden>
        <circle cx="56" cy="56" r={radius} fill="none" stroke="hsl(var(--muted))" strokeWidth="10" />
        <circle
          cx="56"
          cy="56"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - progress / 100)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold tabular-nums">{pct}%</span>
        <span className="text-2xs font-medium text-muted-foreground">ocupación total</span>
      </div>
    </div>
  );
}

function CapacityExplanation({
  pendingHours,
  weekHours,
  pct,
  weeks,
}: {
  pendingHours: number;
  weekHours: number;
  pct: number;
  weeks: number;
}) {
  const levels = [
    { icon: UserRound, title: 'Persona', description: 'Sus tareas sin finalizar ÷ las horas hábiles del mes' },
    { icon: FolderKanban, title: 'Proyecto', description: 'Horas del proyecto ÷ capacidad de su equipo' },
    { icon: Factory, title: 'Fábrica', description: 'Todo lo pendiente ÷ capacidad de todo el personal' },
  ];

  return (
    <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-card">
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_auto] gap-6 p-5 bg-gradient-to-br from-primary/10 via-card to-card">
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
              <Calculator className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold">¿Cómo calculamos la capacidad?</h2>
              <p className="text-xs text-muted-foreground mt-1">
                Comparamos el trabajo que falta por entregar con las horas disponibles en una semana.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-center">
            <div className="rounded-xl border border-border bg-background px-4 py-2.5">
              <p className="text-2xs text-muted-foreground">Horas pendientes</p>
              <p className="text-lg font-bold tabular-nums">{formatLoad(pendingHours)}</p>
            </div>
            <span className="text-xl font-semibold text-muted-foreground">÷</span>
            <div className="rounded-xl border border-border bg-background px-4 py-2.5">
              <p className="text-2xs text-muted-foreground">Capacidad semanal</p>
              <p className="text-lg font-bold tabular-nums">{formatLoad(weekHours)}</p>
            </div>
            <span className="text-xl font-semibold text-muted-foreground">× 100 =</span>
            <div className="rounded-xl bg-primary px-4 py-2.5 text-primary-foreground shadow-card" data-testid="ocupacion-total-formula">
              <p className="text-2xs opacity-75">Ocupación total</p>
              <p className="text-lg font-bold tabular-nums">{pct}% <span className="text-xs font-medium">≈ {weeks} {weeks === 1 ? 'semana' : 'semanas'}</span></p>
            </div>
          </div>

          <div className="rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs leading-relaxed text-warning-strong">
            <span className="font-semibold">Importante:</span> la ocupación total incluye todo el backlog sin completar,
            aunque venza después, frente a la capacidad de una semana. Por eso 200% significa aproximadamente dos semanas de
            trabajo acumulado. No es la ocupación de esta semana y no se clasifica con las bandas de ocupación semanal.
          </div>
        </div>

        <div className="flex items-center justify-center xl:px-6">
          <CapacityGauge pct={pct} />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 border-t border-border">
        {levels.map(({ icon: Icon, title, description }, index) => (
          <div key={title} className={cn('p-4 flex gap-3', index > 0 && 'md:border-l border-border')}>
            <div className="h-8 w-8 rounded-lg bg-muted flex items-center justify-center shrink-0">
              <Icon className="h-4 w-4 text-primary" />
            </div>
            <div>
              <p className="text-xs font-semibold">{index + 1} · {title}</p>
              <p className="text-2xs text-muted-foreground mt-0.5 leading-relaxed">{description}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="border-t border-border px-5 py-3 space-y-2.5">
        <div className="grid grid-cols-[5fr_4fr_1fr_1fr] h-2.5 overflow-hidden rounded-full">
          <div className="bg-info" />
          <div className="bg-success" />
          <div className="bg-warning" />
          <div className="bg-destructive" />
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-2xs text-muted-foreground">
          <span><b className="text-info-strong">&lt; 50%</b> tiene espacio</span>
          <span><b className="text-success-strong">50–89%</b> cabe esta semana</span>
          <span><b className="text-warning-strong">90–99%</b> casi llena</span>
          <span><b className="text-destructive-strong">≥ 100%</b> necesita más de una semana</span>
        </div>
        <p className="text-2xs text-muted-foreground">
          Los porcentajes de proyectos no se suman: una misma persona puede participar en varios proyectos.
          Las tareas sin horas estimadas no aumentan el porcentaje.
        </p>
      </div>
    </div>
  );
}

function initials(name: string | null): string {
  return (name || 'U').split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase() || 'U';
}

function LoadMeter({
  pct,
  pendingHours,
  weekHours,
  level,
  note,
  period = 'semana',
  periodName,
  detail,
}: {
  pct: number | null;
  pendingHours: number;
  weekHours: number;
  /** `neutral` = carga acumulada de la fábrica: sin banda de estado, solo su equivalencia en semanas (`note`). */
  level: RiskLevel | 'neutral';
  note?: string;
  period?: 'semana' | 'mes';
  /** Nombre del período, por ejemplo «noviembre». */
  periodName?: string;
  detail?: string;
}) {
  const known = pct != null && weekHours > 0;
  const fill = known ? Math.min(pct, 100) : 0;
  const overflow = known && pendingHours > weekHours ? pendingHours - weekHours : 0;
  const gives = periodName
    ? `${periodName} da ${formatLoad(weekHours)}`
    : period === 'mes'
      ? `el mes da ${formatLoad(weekHours)}`
      : `la semana da ${formatLoad(weekHours)}`;
  const copy = level === 'neutral'
    ? note
    : (period === 'mes' ? MONTH_COPY[level] : LOAD_COPY[level]);
  const overflowCopy = overflow > 0
    ? (period === 'mes'
      ? ` · sobran ${formatLoad(overflow)} para otro mes`
      : ` · sobran ${formatLoad(overflow)} para otra semana`)
    : '';
  return (
    <div className="space-y-1.5 min-w-0">
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <span className="text-muted-foreground">
          {known
            ? `${formatLoad(pendingHours)} sin finalizar · ${gives}`
            : 'Sin horas de referencia'}
        </span>
        <span className="font-semibold tabular-nums shrink-0">{known ? `${pct}%` : '—'}</span>
      </div>
      <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden" aria-hidden>
        <div
          className="h-full rounded-full"
          style={{ width: `${fill}%`, backgroundColor: level === 'neutral' ? CHART_COLORS.teal : riskColorHex(levelColor(level)) }}
        />
      </div>
      <p className="text-2xs font-medium">
        {known ? copy : 'No hay horas de equipo para comparar'}
        {known ? overflowCopy : ''}
      </p>
      {detail && <p className="text-2xs text-muted-foreground">{detail}</p>}
    </div>
  );
}

function AvatarStack({ people, max = 5 }: { people: { id: string; full_name: string; avatar_url: string | null }[]; max?: number }) {
  if (people.length === 0) return null;
  const shown = people.slice(0, max);
  const extra = people.length - shown.length;
  return (
    <div className="flex items-center -space-x-2">
      {shown.map(p => (
        <Avatar key={p.id} className="h-6 w-6 border-2 border-card shrink-0" title={p.full_name}>
          <AvatarImage src={p.avatar_url || ''} />
          <AvatarFallback className="text-2xs">{initials(p.full_name)}</AvatarFallback>
        </Avatar>
      ))}
      {extra > 0 && (
        <span className="h-6 min-w-6 px-1 rounded-full border-2 border-card bg-muted text-2xs font-semibold flex items-center justify-center text-muted-foreground">
          +{extra}
        </span>
      )}
    </div>
  );
}

export function CapacidadFabricaTab() {
  const { data, isLoading, isError, error, refetch, isFetching } = useReportProjectUtilization();
  const factory = useFactoryOccupancy();
  // Mismo endpoint y misma clave de caché que Reportes › Equipo y Capacidad Operativa (sin filtros).
  const { data: forecast, isLoading: loadingForecast, isError: errorForecast, error: errForecast, refetch: refetchForecast, isFetching: fetchingForecast } = useReportCapacityForecast({ weeks: 4 });
  const { data: production, isLoading: loadingProduction, isError: errorProduction, error: errProduction, refetch: refetchProduction, isFetching: fetchingProduction } = useReportProductionCapacity();
  const { data: workload, isLoading: loadingWorkload, isError: errorWorkload, error: errWorkload, refetch: refetchWorkload, isFetching: fetchingWorkload } = useReportPeopleWorkload();
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { data: detail, isLoading: loadingDetail } = useReportProjectUtilizationDetail(selectedProjectId);
  const [search, setSearch] = useState('');

  const openProject = (id?: string | null) => {
    if (!id) return;
    setSelectedProjectId(id);
    setDrawerOpen(true);
  };

  const teamByProject = useMemo(() => {
    const map = new Map<string, { id: string; full_name: string; avatar_url: string | null; horas_pendientes: number }[]>();
    for (const person of workload?.people ?? []) {
      for (const proj of person.projects) {
        const list = map.get(proj.project_id) ?? [];
        list.push({ id: person.id, full_name: person.full_name, avatar_url: person.avatar_url, horas_pendientes: proj.horas_pendientes });
        map.set(proj.project_id, list);
      }
    }
    for (const list of map.values()) list.sort((a, b) => b.horas_pendientes - a.horas_pendientes);
    return map;
  }, [workload]);

  const filteredPeople = useMemo(() => {
    const people = workload?.people ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return people;
    return people.filter(
      p =>
        p.full_name.toLowerCase().includes(q) ||
        (p.cargo ?? '').toLowerCase().includes(q) ||
        p.projects.some(pr => pr.project_name.toLowerCase().includes(q)),
    );
  }, [workload, search]);

  const filteredProjects = useMemo(() => {
    const projects = (data?.projects ?? []).filter(p => p.status === 'active');
    const q = search.trim().toLowerCase();
    return projects
      .filter(p => {
        if (!q) return true;
        if (p.name.toLowerCase().includes(q)) return true;
        return (teamByProject.get(p.id) ?? []).some(m => m.full_name.toLowerCase().includes(q));
      })
      .sort((a, b) => (b.utilization_pct ?? -1) - (a.utilization_pct ?? -1));
  }, [data, search, teamByProject]);

  if (isLoading || loadingProduction || loadingWorkload || loadingForecast) {
    return <ReportTabSkeleton />;
  }

  // Cualquiera de las tres consultas fallidas sin datos deja la pestaña sin base de cálculo: se explica y se reintenta.
  if ((isError && !data) || (errorProduction && !production) || (errorWorkload && !workload) || (errorForecast && !forecast)) {
    return (
      <ErrorState
        message="No se pudo cargar la capacidad de fábrica."
        error={error ?? errProduction ?? errWorkload ?? errForecast}
        onRetry={() => { if (isError) refetch(); if (errorProduction) refetchProduction(); if (errorWorkload) refetchWorkload(); if (errorForecast) refetchForecast(); }}
        retrying={isFetching || fetchingProduction || fetchingWorkload || fetchingForecast}
      />
    );
  }

  if (!data || !forecast) {
    return <EmptyState message="No hay información de capacidad para mostrar." />;
  }

  const { summary } = data;
  const direct = production?.direct;
  const indirect = production?.indirect;
  // Población común (personas activas con cargo) para la ocupación total; lo pendiente de
  // personas inactivas, sin cargo o sin responsable se conserva aparte en `fueraDeCapacidad`.
  // Misma fuente que Capacidad Operativa (hook compartido); el respaldo solo cubre el instante previo a tener datos.
  const acc = factory.total ?? totalOccupancy([]);
  const busyPeople = filteredPeople.filter(p => p.projects.length > 0);
  const freePeople = filteredPeople.filter(p => p.projects.length === 0);

  return (
    <div className="space-y-8">
      <TotalOccupancyCard total={acc} />

      <CapacityExplanation
        pendingHours={acc.horasActivas}
        weekHours={acc.capacidadSemanal}
        pct={acc.pct}
        weeks={acc.semanas}
      />

      <div className="relative w-full sm:w-80">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
        <Input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Buscar persona, cargo o proyecto..."
          className="pl-8 h-9 text-xs"
        />
      </div>

      <section id="cumplimiento-persona" className="scroll-mt-4">
        <SectionHeader tag="1 · Micro" title="Cada persona y el mes" />
        <p className="text-xs text-muted-foreground -mt-3 mb-4">
          Horas de tareas que todavía no están en Finalizado, contra {workload?.month?.label ?? 'el mes'}
          {workload?.month ? ` (${formatLoad(workload.month.hours_full_time)}, ${workload.month.business_days} días hábiles)` : ''}.
          El chip agrupa esas tareas por proyecto: no es el proyecto entero. Abajo, lo que sí vence esta semana.
        </p>
        {busyPeople.length === 0 && freePeople.length === 0 && (
          <EmptyState message="No hay personas que coincidan con la búsqueda." />
        )}
        <div className="space-y-2">
          {busyPeople.map(p => (
            <Card key={p.id} className={CARD_CLASS}>
              <CardContent className="py-3 px-4 grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-3 items-center">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar className="h-9 w-9 shrink-0">
                    <AvatarImage src={p.avatar_url || ''} />
                    <AvatarFallback className="text-xs">{initials(p.full_name)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{p.full_name}</p>
                    <p className="text-xs text-muted-foreground truncate">{p.cargo || 'Sin cargo'}</p>
                  </div>
                </div>
                <div className="space-y-2 min-w-0">
                  <LoadMeter
                    pct={p.utilization_pct}
                    pendingHours={p.horas_pendientes_total}
                    weekHours={p.month_hours_capacity ?? p.weekly_hours_capacity}
                    level={p.risk_level}
                    period="mes"
                    periodName={workload?.month?.label}
                    detail={
                      (p.horas_esta_semana ?? 0) > 0
                        ? `Esta semana, vencidas o con fecha: ${formatLoad(p.horas_esta_semana ?? 0)} de ${formatLoad(p.weekly_hours_capacity)}.`
                        : 'Esta semana no tiene horas con fecha. Lo abierto vence después o no tiene fecha.'
                    }
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {p.projects.map(proj => (
                      <button
                        key={proj.project_id}
                        type="button"
                        onClick={() => openProject(proj.project_id)}
                        className="text-2xs px-2 py-1 rounded-full border border-border bg-background hover:bg-primary/10 hover:border-primary/40 transition-colors text-left"
                        title={`${proj.tareas_pendientes} tareas pendientes`}
                      >
                        <span className="font-medium">{proj.project_name}</span>
                        <span className="text-muted-foreground"> · {formatLoad(proj.horas_pendientes)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
        {freePeople.length > 0 && (
          <p className="text-xs text-muted-foreground mt-3 leading-relaxed">
            <span className="font-medium text-foreground">Sin tareas abiertas: </span>
            {freePeople.map(p => p.full_name).join(', ')}.
          </p>
        )}
      </section>

      <section id="cumplimiento-proyecto" className="scroll-mt-4">
        <SectionHeader tag="2 · Proyecto" title="Esas personas, juntas en cada proyecto" />
        <p className="text-xs text-muted-foreground -mt-3 mb-4">
          Horas pendientes del proyecto contra la semana de todo su equipo. Clic en la fila para ver quién y qué tareas.
        </p>
        {filteredProjects.length === 0 ? (
          <EmptyState message="No hay proyectos que coincidan con la búsqueda." />
        ) : (
          <div className="space-y-2">
            {filteredProjects.map(p => (
              <button key={p.id} type="button" onClick={() => openProject(p.id)} className="w-full text-left">
                <Card className={`${CARD_CLASS} hover:border-primary/40`}>
                  <CardContent className="py-3 px-4 grid grid-cols-1 lg:grid-cols-[220px_1fr_auto] gap-3 items-center">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{p.name}</p>
                      <p className="text-xs text-muted-foreground">{p.n_personas} {p.n_personas === 1 ? 'persona' : 'personas'}</p>
                    </div>
                    <LoadMeter
                      pct={p.utilization_pct}
                      pendingHours={p.horas_pendientes}
                      weekHours={p.capacidad_semanal}
                      level={p.risk_level}
                    />
                    <AvatarStack people={teamByProject.get(p.id) ?? []} />
                  </CardContent>
                </Card>
              </button>
            ))}
          </div>
        )}
      </section>

      <section id="cumplimiento-fabrica" className="scroll-mt-4">
        <SectionHeader tag="3 · Macro" title="Todos los proyectos son la fábrica" />
        <p className="text-xs text-muted-foreground -mt-3 mb-4">
          La misma cuenta, sumada: ocupación total ({acc.pct}% ≈ {acc.semanas} {acc.semanas === 1 ? 'semana' : 'semanas'} de trabajo). {summary.personas_con_pendientes} de {summary.n_personas_fabrica} personas tienen trabajo pendiente.
        </p>
        <Card className={CARD_CLASS}>
          <CardContent className="py-4 px-4 space-y-4">
            <LoadMeter
              pct={acc.pct}
              pendingHours={acc.horasActivas}
              weekHours={acc.capacidadSemanal}
              level="neutral"
              note={`≈ ${acc.semanas} ${acc.semanas === 1 ? 'semana' : 'semanas'} de trabajo acumulado frente a la capacidad de una semana`}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-border p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">Quién fabrica</p>
                  <span className="text-xs text-muted-foreground">{direct?.pct_of_total ?? 0}% de la semana</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${direct?.pct_of_total ?? 0}%`, backgroundColor: CHART_COLORS.teal }} />
                </div>
                <p className="text-xs text-muted-foreground">
                  {formatLoad(direct?.capacidad_semanal ?? 0)} por semana · {direct?.n_personas ?? 0} personas de diseño, video y realización.
                </p>
                {direct && direct.by_cargo.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {direct.by_cargo.map(c => (
                      <Badge key={c.cargo} variant="outline" className="text-2xs">
                        {c.cargo} · {c.n_personas}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
              <div className="rounded-xl border border-border p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">Quién apoya</p>
                  <span className="text-xs text-muted-foreground">{indirect?.pct_of_total ?? 0}% de la semana</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${indirect?.pct_of_total ?? 0}%`, backgroundColor: chartColors.slate }} />
                </div>
                <p className="text-xs text-muted-foreground">
                  {formatLoad(indirect?.capacidad_semanal ?? 0)} por semana · {indirect?.n_personas ?? 0} personas de soporte, coordinación y otros cargos.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </section>

      <Dialog open={drawerOpen} onOpenChange={setDrawerOpen}>
        <DialogContent className="sm:max-w-[520px] sm:ml-auto sm:mr-4 w-full h-[90vh] flex flex-col p-0 border-l shadow-floating">
          <DialogHeader className="px-4 pt-4 pb-2 border-b">
            <DialogTitle className="text-base">{detail?.project.name || 'Detalle de proyecto'}</DialogTitle>
            <DialogDescription className="text-xs">La semana del equipo y las tareas que la ocupan.</DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-auto px-4 py-3 space-y-5">
            {loadingDetail && <LoadingState label="Cargando detalle del proyecto..." />}

            {!loadingDetail && detail && (
              <>
                <LoadMeter
                  pct={detail.summary.utilization_pct}
                  pendingHours={detail.summary.horas_pendientes}
                  weekHours={detail.summary.capacidad_semanal}
                  level={detail.summary.risk_level}
                />

                <div>
                  <h4 className="text-xs font-semibold text-muted-foreground mb-2">Personas de este proyecto</h4>
                  <div className="space-y-3">
                    {detail.team.map(m => (
                      <div key={m.id} className="p-2 rounded-lg border border-border/60 space-y-2">
                        <div className="flex items-center gap-2.5">
                          <Avatar className="h-7 w-7 shrink-0">
                            <AvatarImage src={m.avatar_url || ''} />
                            <AvatarFallback className="text-xs">{initials(m.full_name)}</AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">{m.full_name}</p>
                            <p className="text-xs text-muted-foreground truncate">{m.cargo || 'Sin cargo'}</p>
                          </div>
                        </div>
                        <LoadMeter
                          pct={m.utilization_pct}
                          pendingHours={m.horas_pendientes}
                          weekHours={m.weekly_hours_capacity}
                          level={m.risk_level}
                        />
                      </div>
                    ))}
                    {detail.team.length === 0 && (
                      <p className="text-xs text-muted-foreground">Sin personas con trabajo asignado en este proyecto.</p>
                    )}
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-muted-foreground mb-2">Tareas que arman esas horas</h4>
                  <div className="space-y-1.5">
                    {detail.tasks.map(t => (
                      <div key={t.id} className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-border/50 last:border-0">
                        <div className="min-w-0">
                          <p className="font-medium truncate">{t.title}</p>
                          <p className="text-muted-foreground truncate">
                            {t.assignee_name || 'Sin asignar'} · {t.status_name}
                            {t.due_date
                              ? ` · vence ${new Date(`${t.due_date}T12:00:00`).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}`
                              : ''}
                          </p>
                        </div>
                        <span className="shrink-0 font-medium" style={{ color: CHART_COLORS.teal }}>
                          {t.horas_estimadas != null ? formatLoad(t.horas_estimadas) : '—'}
                        </span>
                      </div>
                    ))}
                    {detail.tasks.length === 0 && <p className="text-xs text-muted-foreground">No hay tareas pendientes.</p>}
                  </div>
                </div>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
