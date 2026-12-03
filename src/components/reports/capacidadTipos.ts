export interface FiltrosCapacidad {
  mes: string;
  semana: string;
  equipo: string;
  cargo: string;
  colaborador: string;
  proyecto: string;
  estado: string;
  tipo: string;
}

export interface MetaGrafica {
  pregunta: string;
  hallazgo: string;
  fuente: string;
  nota?: string;
}

export interface TableroCapacidad {
  generadoEn: string;
  encabezado: { periodo: string; datosAl: string; ultimaLectura: string };
  filtros: FiltrosCapacidad;
  notas: string[];
  catalogos: {
    meses: { id: string; label: string }[];
    semanas: { id: string; label: string }[];
    equipos: string[];
    cargos: string[];
    colaboradores: { id: string; nombre: string }[];
    proyectos: { id: string; nombre: string }[];
    estados: string[];
    tipos: string[];
    proyectosIncluidos: number;
    proyectosTotal: number;
  };
  kpis: { etiqueta: string; valor: string; unidad: string; contexto: string; tono: string }[];
  bloques: {
    capacidad: {
      titulo: string;
      lectura: string;
      cascada: MetaGrafica & { pasos: { nombre: string; valor: number; color: string; total: boolean; base: number }[] };
      area: MetaGrafica & {
        etiquetas: string[];
        libre: number[];
        exceso: number[];
        detalle: { fecha: string; capA: number; carga: number; libre: number; exceso: number; util: number | null; alTope: boolean; personas: number }[];
        franja: [string, string] | null;
      };
      calendario: MetaGrafica & { desde: string; hasta: string; puntos: [string, number][]; capDia: number; max: number };
      polar: MetaGrafica & {
        etiquetas: string[];
        cap: number[];
        carga: number[];
        detalle: { fecha: string; capA: number; carga: number; util: number | null; alTope: boolean }[];
      };
    };
    presion: {
      titulo: string;
      lectura: string;
      bullet: MetaGrafica & {
        umbral: number;
        equipos: { equipo: string; util: number; color: string; alTope: number; personas: number; exceso: number; utilReal: number | null }[];
      };
      sunburst: MetaGrafica & { nodos: { name: string; value: number; color: string; children: { name: string; value: number; color: string }[] }[] };
      burbujas: MetaGrafica & {
        capRef: number;
        series: { equipo: string; color: string; puntos: { x: number; y: number; z: number; nombre: string; id: string }[] }[];
      };
      box: MetaGrafica & { equipos: string[]; cajas: number[][]; puntos: { x: number; y: number; nombre: string; id: string; color: string }[] };
    };
    proyectos: {
      titulo: string;
      lectura: string;
      sankey: MetaGrafica & { nodos: { name: string; color: string }[]; links: { source: string; target: string; value: number }[] };
      bump: MetaGrafica & {
        etiquetas: string[];
        fechas: string[];
        series: { nombre: string; color: string; puestos: (number | null)[]; horas: number[] }[];
      };
      prioridad: MetaGrafica & {
        estados: string[];
        detalle: { n: number; vencidas: number }[];
        series: { nombre: string; color: string; claro: boolean; datos: number[] }[];
      };
      tiempos: MetaGrafica & { corte: string; etiquetas: string[]; valores: number[]; horas: number[] };
    };
    produccion: {
      titulo: string;
      lectura: string;
      avance: MetaGrafica & {
        tipos: { tipo: string; etiqueta: string; completados: number; pendientes: number; completadosN: number; pendientesN: number; requeridos: number; hPend: number; conEstandar: boolean }[];
      };
      treemap: MetaGrafica & {
        nodos: { name: string; value: number; children: { name: string; value: number; color: string }[] }[];
        leyenda: { nombre: string; color: string }[];
      };
    };
    plan: {
      titulo: string;
      lectura: string;
      combo: MetaGrafica & {
        etiquetas: string[];
        detalle: { fecha: string; plan: number; capA: number; util: number | null; utilReal: number | null }[];
        horas: number[];
        pct: number[];
      };
      heatmap: MetaGrafica & {
        umbral: number;
        semanas: string[];
        fechas: string[];
        personas: { id: string; nombre: string; celdas: ({ pct: number; real: number; horas: number; tareas: number } | null)[] }[];
      };
    };
  };
}
