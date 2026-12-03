import { useEffect, useMemo, useState } from 'react';
import { Loader2, AlertTriangle } from 'lucide-react';
import { api } from '@/lib/api';
import type { FiltrosCapacidad, TableroCapacidad } from './capacidadTipos';
import {
  Grafica, opcionArea, opcionAvance, opcionBox, opcionBurbujas, opcionBullet, opcionCalendario,
  opcionCascada, opcionCombo, opcionHeat, opcionPolar, opcionPrioridad, opcionSankey, opcionSunburst,
  opcionTiempos, opcionTreemap, opcionBump,
} from './capacidadGraficas';

const INICIAL: FiltrosCapacidad = {
  mes: '__obs', semana: '', equipo: '', cargo: '', colaborador: '', proyecto: '', estado: '', tipo: '',
};

function Rico({ text }: { text: string }) {
  const partes = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {partes.map((p, i) => (p.startsWith('**') ? <b key={i} className="font-semibold">{p.slice(2, -2)}</b> : <span key={i}>{p}</span>))}
    </>
  );
}

function consulta(f: FiltrosCapacidad) {
  const p = new URLSearchParams();
  (Object.keys(f) as (keyof FiltrosCapacidad)[]).forEach((k) => p.set(k, f[k]));
  return `/api/reports/capacidad-tablero?${p.toString()}`;
}

export function CapacidadFabricaBoard() {
  const [filtros, setFiltros] = useState<FiltrosCapacidad>(INICIAL);
  const [data, setData] = useState<TableroCapacidad | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const clave = JSON.stringify(filtros);

  useEffect(() => {
    let vivo = true;
    setCargando(true);
    setError(null);
    api.get<TableroCapacidad>(consulta(filtros))
      .then((tablero) => { if (vivo) setData(tablero); })
      .catch((err: Error) => { if (vivo) setError(err.message || 'No se pudo cargar el tablero'); })
      .finally(() => { if (vivo) setCargando(false); });
    return () => { vivo = false; };
    // La clave serializa los filtros; el objeto se recrea en cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);

  const o = useMemo(() => {
    if (!data) return null;
    const b = data.bloques;
    return {
      cascada: opcionCascada(b.capacidad.cascada),
      area: opcionArea(b.capacidad.area),
      calendario: opcionCalendario(b.capacidad.calendario),
      polar: opcionPolar(b.capacidad.polar),
      bullet: opcionBullet(b.presion.bullet),
      sunburst: opcionSunburst(b.presion.sunburst),
      burbujas: opcionBurbujas(b.presion.burbujas),
      box: opcionBox(b.presion.box),
      sankey: opcionSankey(b.proyectos.sankey),
      bump: opcionBump(b.proyectos.bump),
      prioridad: opcionPrioridad(b.proyectos.prioridad),
      tiempos: opcionTiempos(b.proyectos.tiempos),
      avance: opcionAvance(b.produccion.avance),
      treemap: opcionTreemap(b.produccion.treemap),
      combo: opcionCombo(b.plan.combo),
      heat: opcionHeat(b.plan.heatmap),
    };
  }, [data]);

  const set = (parcial: Partial<FiltrosCapacidad>) => setFiltros((f) => ({ ...f, ...parcial }));

  if (error && !data) {
    return (
      <div className="rounded-2xl border border-border bg-card p-8 text-center">
        <AlertTriangle className="mx-auto mb-3 h-8 w-8 text-warning-strong" />
        <p className="font-semibold">No se pudo cargar el tablero de capacidad</p>
        <p className="mt-1 text-sm text-muted-foreground">{error}</p>
      </div>
    );
  }

  return (
    <section className="overflow-hidden rounded-md border border-[#DDE3EA] bg-[#F4F6F9] text-[#1C2733]" style={{ fontFamily: '"Segoe UI", "Source Sans 3", Roboto, Arial, sans-serif' }}>
      <header className="flex flex-wrap items-center gap-6 bg-[#0B3A75] px-6 py-3 text-white">
        <div>
          <h2 className="text-[19px] font-semibold leading-tight">Capacidad operativa de la Fábrica de Contenidos</h2>
          <p className="mt-0.5 text-[12.5px] text-white/85">Dirección de Operaciones, Business Intelligence</p>
        </div>
        <div className="ml-auto flex flex-wrap gap-5 text-[12.5px]">
          <div className="flex flex-col"><span className="text-[11.5px] text-white/75">Periodo analizado</span><b>{data?.encabezado.periodo || '…'}</b></div>
          <div className="flex flex-col"><span className="text-[11.5px] text-white/75">Datos actualizados al</span><b>{data?.encabezado.datosAl || '…'}</b></div>
          <div className="flex flex-col"><span className="text-[11.5px] text-white/75">Última lectura</span><b>{data?.encabezado.ultimaLectura || '…'}</b></div>
        </div>
      </header>

      <div className="border-b border-[#DDE3EA] bg-white px-6 py-2.5">
        <div className="flex flex-wrap items-end gap-2.5">
          <Campo label="Mes">
            <select value={filtros.mes} onChange={(e) => set({ mes: e.target.value, semana: '' })}>
              {(data?.catalogos.meses || [{ id: '__obs', label: 'Observado' }]).map((m) => <option key={m.id || 'todo'} value={m.id}>{m.label}</option>)}
            </select>
          </Campo>
          <Campo label="Semana">
            <select value={filtros.semana} onChange={(e) => set({ semana: e.target.value })}>
              {(data?.catalogos.semanas || [{ id: '', label: 'Todas' }]).map((s) => <option key={s.id || 'todas'} value={s.id}>{s.label}</option>)}
            </select>
          </Campo>
          <Campo label="Equipo">
            <select value={filtros.equipo} onChange={(e) => set({ equipo: e.target.value })}>
              <option value="">Todos</option>
              {data?.catalogos.equipos.map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </Campo>
          <Campo label="Cargo">
            <select value={filtros.cargo} onChange={(e) => set({ cargo: e.target.value })}>
              <option value="">Todos</option>
              {data?.catalogos.cargos.map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </Campo>
          <Campo label="Colaborador">
            <select value={filtros.colaborador} onChange={(e) => set({ colaborador: e.target.value })}>
              <option value="">Todos</option>
              {data?.catalogos.colaboradores.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
            </select>
          </Campo>
          <Campo label="Proyecto">
            <select value={filtros.proyecto} onChange={(e) => set({ proyecto: e.target.value })}>
              <option value="">Todos</option>
              {data?.catalogos.proyectos.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
            </select>
          </Campo>
          <Campo label="Estado de tarea">
            <select value={filtros.estado} onChange={(e) => set({ estado: e.target.value })}>
              <option value="">Todos</option>
              {data?.catalogos.estados.map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </Campo>
          <Campo label="Tipo de material">
            <select value={filtros.tipo} onChange={(e) => set({ tipo: e.target.value })}>
              <option value="">Todos</option>
              {data?.catalogos.tipos.map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </Campo>
          <span className="mb-0.5 inline-flex h-8 items-center rounded-md bg-[#164C91] px-3 text-[13px] text-white">
            Proyectos incluidos: {data ? `${data.catalogos.proyectosIncluidos} de ${data.catalogos.proyectosTotal}` : '…'}
          </span>
          <button type="button" onClick={() => setFiltros(INICIAL)} className="mb-0.5 h-8 rounded-md border border-[#DDE3EA] bg-white px-3 text-[13px] hover:border-[#164C91]">
            Restablecer filtros
          </button>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-[#5B6B7C]">
          <span className="rounded-full bg-[#F4F6F9] px-2.5 py-0.5">Periodo: {data?.encabezado.periodo || '…'}</span>
          {filtros.equipo && <Chip onClear={() => set({ equipo: '' })}>Equipo: {filtros.equipo}</Chip>}
          {filtros.cargo && <Chip onClear={() => set({ cargo: '' })}>Cargo: {filtros.cargo}</Chip>}
          {filtros.colaborador && <Chip onClear={() => set({ colaborador: '' })}>Colaborador: {data?.catalogos.colaboradores.find((c) => c.id === filtros.colaborador)?.nombre}</Chip>}
          {filtros.proyecto && <Chip onClear={() => set({ proyecto: '' })}>Proyecto: {data?.catalogos.proyectos.find((c) => c.id === filtros.proyecto)?.nombre}</Chip>}
          {filtros.estado && <Chip onClear={() => set({ estado: '' })}>Estado: {filtros.estado}</Chip>}
          {filtros.tipo && <Chip onClear={() => set({ tipo: '' })}>Material: {filtros.tipo}</Chip>}
          {data?.notas.map((n) => <span key={n}>{n}</span>)}
          {cargando && <span className="inline-flex items-center gap-1"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Actualizando</span>}
        </div>
      </div>

      {!data || !o ? (
        <div className="flex items-center justify-center gap-2 py-24 text-sm text-[#5B6B7C]">
          <Loader2 className="h-5 w-5 animate-spin" /> Calculando capacidad con los datos de Planner…
        </div>
      ) : (
        <div className={cargando ? 'opacity-70' : undefined}>
          <div className="grid grid-cols-2 gap-3 px-6 py-3.5 md:grid-cols-3 xl:grid-cols-5">
            {data.kpis.map((k) => (
              <article key={k.etiqueta} className="min-h-[104px] rounded-md border border-[#DDE3EA] bg-white px-3.5 py-3">
                <p className="text-[12.5px] text-[#5B6B7C]">{k.etiqueta}</p>
                <p className="my-0.5 text-[28px] font-semibold leading-tight" style={{ color: k.tono === 'critico' ? '#B3261E' : k.tono === 'alerta' ? '#C98A00' : k.tono === 'ok' ? '#2E7D32' : '#1C2733' }}>
                  {k.valor}{k.unidad && <small className="ml-1 text-sm font-medium text-[#5B6B7C]">{k.unidad}</small>}
                </p>
                <p className="text-xs text-[#5B6B7C]">{k.contexto}</p>
              </article>
            ))}
          </div>

          <nav className="flex flex-wrap gap-1.5 px-6 pb-2">
            {[['b1', 'Capacidad'], ['b2', 'Equipos y personas'], ['b3', 'Proyectos'], ['b4', 'Producción'], ['b5', 'Planeación']].map(([id, label]) => (
              <a key={id} href={`#${id}`} className="rounded-full border border-[#DDE3EA] bg-white px-3 py-0.5 text-[12.5px] text-[#0B3A75]">{label}</a>
            ))}
          </nav>

          <div className="space-y-6 px-6 pb-8">
            <Bloque id="b1" titulo={data.bloques.capacidad.titulo} lectura={data.bloques.capacidad.lectura}>
              <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
                <Panel><Grafica option={o.cascada} height={360} /></Panel>
                <Panel><Grafica option={o.area} height={360} /></Panel>
              </div>
              <div className="mt-3.5 grid grid-cols-1 gap-3.5 lg:grid-cols-[3fr_2fr]">
                <Panel><Grafica option={o.calendario} height={420} /></Panel>
                <Panel><Grafica option={o.polar} height={420} /></Panel>
              </div>
            </Bloque>

            <Bloque id="b2" titulo={data.bloques.presion.titulo} lectura={data.bloques.presion.lectura}>
              <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
                <Panel><Grafica option={o.bullet} height={360} onClick={(e) => { const eq = data.bloques.presion.bullet.equipos[e.dataIndex]?.equipo; if (eq) set({ equipo: eq }); }} /></Panel>
                <Panel><Grafica option={o.sunburst} height={360} /></Panel>
                <Panel><Grafica option={o.burbujas} height={380} onClick={(e) => { if (e.data?.id) set({ colaborador: e.data.id }); }} /></Panel>
                <Panel><Grafica option={o.box} height={380} onClick={(e) => { if (e.data?.id) set({ colaborador: e.data.id }); }} /></Panel>
              </div>
            </Bloque>

            <Bloque id="b3" titulo={data.bloques.proyectos.titulo} lectura={data.bloques.proyectos.lectura}>
              <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-[3fr_2fr]">
                <Panel><Grafica option={o.sankey} height={480} /></Panel>
                <Panel><Grafica option={o.bump} height={480} /></Panel>
              </div>
              <div className="mt-3.5 grid grid-cols-1 gap-3.5 lg:grid-cols-2">
                <Panel><Grafica option={o.prioridad} height={380} /></Panel>
                <Panel><Grafica option={o.tiempos} height={380} /></Panel>
              </div>
            </Bloque>

            <Bloque id="b4" titulo={data.bloques.produccion.titulo} lectura={data.bloques.produccion.lectura}>
              <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
                <Panel><Grafica option={o.avance} height={Math.max(460, data.bloques.produccion.avance.tipos.length * 22 + 150)} onClick={(e) => { const tipo = data.bloques.produccion.avance.tipos[e.dataIndex]?.tipo; if (tipo) set({ tipo }); }} /></Panel>
                <Panel><Grafica option={o.treemap} height={Math.max(460, data.bloques.produccion.avance.tipos.length * 22 + 150)} /></Panel>
              </div>
            </Bloque>

            <Bloque id="b5" titulo={data.bloques.plan.titulo} lectura={data.bloques.plan.lectura}>
              <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
                <Panel><Grafica option={o.combo} height={420} /></Panel>
                <Panel><Grafica option={o.heat} height={Math.max(440, data.bloques.plan.heatmap.personas.length * 22 + 160)} onClick={(e) => { if (e.data?.id) set({ colaborador: e.data.id }); }} /></Panel>
              </div>
            </Bloque>
          </div>
        </div>
      )}
    </section>
  );
}

function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex min-w-[130px] flex-col gap-0.5 text-[11.5px] text-[#5B6B7C]">
      {label}
      <span className="[&_select]:h-8 [&_select]:max-w-[230px] [&_select]:rounded-md [&_select]:border [&_select]:border-[#DDE3EA] [&_select]:bg-white [&_select]:px-2 [&_select]:text-[13px] [&_select]:text-[#1C2733]">
        {children}
      </span>
    </label>
  );
}

function Chip({ children, onClear }: { children: React.ReactNode; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#DDE3EA] bg-white px-2 py-0.5">
      {children}
      <button type="button" onClick={onClear} aria-label="Quitar filtro" className="text-[#5B6B7C]">×</button>
    </span>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return <div className="min-w-0 rounded-md border border-[#DDE3EA] bg-white">{children}</div>;
}

function Bloque({ id, titulo, lectura, children }: { id: string; titulo: string; lectura: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-[#DDE3EA] pt-4">
      <h3 className="text-[17px] font-semibold text-[#0B3A75]">{titulo}</h3>
      <p className="mb-3 max-w-[110ch] text-sm"><Rico text={lectura} /></p>
      {children}
    </section>
  );
}
