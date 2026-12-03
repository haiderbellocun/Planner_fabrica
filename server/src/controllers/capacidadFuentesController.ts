// Fuentes del tablero de capacidad operativa.
// El contrato de columnas es el de capacidad-fabrica (Q1–Q5B): el motor del
// tablero suma horas por task_id y capacidad por profile_id, sin multiplicar joins.
import type { Response } from 'express';
import type { AuthRequest } from '../middleware/auth.js';
import { query } from '../config/database.js';

const TS = (col: string) =>
  `to_char(${col} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

const HORAS_TAREA = `
  CASE
    WHEN t.horas_estimadas IS NOT NULL THEN t.horas_estimadas::text
    WHEN mh.horas IS NOT NULL THEN mh.horas::text
    ELSE ''
  END
`;

const HORAS_LATERAL = `
  LEFT JOIN LATERAL (
    SELECT SUM(tma.horas_estimadas) AS horas
    FROM public.task_material_assignees tma
    WHERE tma.task_id = t.id
  ) mh ON true
`;

export const getCapacidadFuentes = async (_req: AuthRequest, res: Response) => {
  try {
    // Q3 no alimenta el tablero ni el detalle (la UI de entrega no lo muestra).
    // Q5A se agrega por tipo y completado: el motor suma cantidades, no necesita 36 mil filas.
    const [oferta, carga, plan, demanda, estandares] = await Promise.all([
      query(`
        SELECT
          p.id::text AS profile_id,
          COALESCE(p.full_name, '') AS colaborador,
          COALESCE(p.email, '') AS email,
          COALESCE(p.cargo, '') AS cargo,
          COALESCE(p.weekly_hours_capacity::text, '') AS horas_capacidad_semanal,
          CASE WHEN COALESCE(u.is_active, false) THEN 'true' ELSE 'false' END AS activo,
          COALESCE(e.id::text, '') AS equipo_id,
          COALESCE(e.name, '') AS equipo,
          COALESCE(e.slot::text, '') AS equipo_slot,
          ${TS('p.created_at')} AS perfil_creado_en
        FROM public.profiles p
        LEFT JOIN public.users u ON u.id = p.user_id
        LEFT JOIN public.equipo_members em ON em.profile_id = p.id
        LEFT JOIN public.equipos e ON e.id = em.equipo_id
      `),
      query(`
        SELECT
          t.id::text AS task_id,
          COALESCE(t.task_number::text, '') AS task_number,
          COALESCE(t.title, '') AS tarea,
          COALESCE(t.priority::text, '') AS prioridad,
          ${HORAS_TAREA} AS horas_estimadas,
          COALESCE(to_char(t.due_date, 'YYYY-MM-DD'), '') AS fecha_limite,
          ${TS('t.created_at')} AS tarea_creada_en,
          ${TS('t.updated_at')} AS tarea_actualizada_en,
          COALESCE(ts.name, '') AS estado,
          CASE WHEN COALESCE(ts.is_completed, false) THEN 'true' ELSE 'false' END AS estado_finalizado,
          t.project_id::text AS project_id,
          COALESCE(pr.name, '') AS proyecto,
          COALESCE(pr.status, '') AS proyecto_estado,
          COALESCE(pr.category, '') AS proyecto_categoria,
          COALESCE(t.assignee_id::text, '') AS profile_id,
          COALESCE(asg.full_name, '') AS responsable,
          COALESCE(asg.cargo, '') AS responsable_cargo,
          COALESCE(eq.name, '') AS responsable_equipo,
          COALESCE(asig.name, '') AS asignatura,
          COALESCE(ep.title, '') AS epica,
          COALESCE(t.material_requerido_id::text, '') AS material_requerido_id,
          COALESCE(mt.name, '') AS tipo_material
        FROM public.tasks t
        JOIN public.task_statuses ts ON ts.id = t.status_id
        JOIN public.projects pr ON pr.id = t.project_id
        LEFT JOIN public.profiles asg ON asg.id = t.assignee_id
        LEFT JOIN public.equipo_members em ON em.profile_id = asg.id
        LEFT JOIN public.equipos eq ON eq.id = em.equipo_id
        LEFT JOIN public.asignaturas asig ON asig.id = t.asignatura_id
        LEFT JOIN public.epics ep ON ep.id = t.epic_id
        LEFT JOIN public.materiales_requeridos mr ON mr.id = t.material_requerido_id
        LEFT JOIN public.material_types mt ON mt.id = mr.material_type_id
        ${HORAS_LATERAL}
      `),
      query(`
        SELECT
          epi.id::text AS plan_id,
          to_char(epi.week_start, 'YYYY-MM-DD') AS semana,
          COALESCE(e.name, '') AS equipo,
          epi.profile_id::text AS profile_id,
          COALESCE(p.full_name, '') AS colaborador,
          COALESCE(p.cargo, '') AS cargo,
          epi.task_id::text AS task_id,
          COALESCE(t.title, '') AS tarea,
          ${HORAS_TAREA} AS horas_estimadas,
          COALESCE(t.project_id::text, '') AS project_id,
          COALESCE(pr.name, '') AS proyecto,
          COALESCE(ts.name, '') AS estado,
          ${TS('epi.created_at')} AS plan_creado_en
        FROM public.equipo_plan_items epi
        JOIN public.profiles p ON p.id = epi.profile_id
        LEFT JOIN public.equipos e ON e.id = epi.equipo_id
        JOIN public.tasks t ON t.id = epi.task_id
        JOIN public.projects pr ON pr.id = t.project_id
        JOIN public.task_statuses ts ON ts.id = t.status_id
        ${HORAS_LATERAL}
      `),
      query(`
        SELECT
          md5(COALESCE(mt.name, 'sin_tipo') || '|' || mr.completado::text) AS material_requerido_id,
          '' AS tema_id,
          '' AS tema,
          COALESCE(MIN(mr.material_type_id::text), '') AS material_type_id,
          COALESCE(mt.name, 'sin_tipo') AS tipo_material,
          SUM(mr.cantidad)::text AS cantidad,
          CASE WHEN mr.completado THEN 'true' ELSE 'false' END AS completado,
          COUNT(*)::text AS registros,
          ${TS('MIN(mr.created_at)')} AS created_at,
          ${TS('MAX(mr.updated_at)')} AS updated_at
        FROM public.materiales_requeridos mr
        LEFT JOIN public.material_types mt ON mt.id = mr.material_type_id
        GROUP BY mt.name, mr.completado
      `),
      query(`
        SELECT
          te.id::text AS estandar_id,
          COALESCE(te.producto, '') AS producto,
          COALESCE(te.cargo, '') AS cargo,
          COALESCE(te.cantidad_descripcion, '') AS cantidad_descripcion,
          COALESCE(te.cantidad_valor::text, '') AS cantidad_valor,
          COALESCE(te.cantidad_unidad, '') AS cantidad_unidad,
          te.horas::text AS horas_estandar,
          COALESCE(te.material_type_id::text, '') AS material_type_id,
          COALESCE(mt.name, '') AS tipo_material
        FROM public.tiempos_estimados te
        LEFT JOIN public.material_types mt ON mt.id = te.material_type_id
      `),
    ]);

    res.json({
      oferta: oferta.rows,
      carga: carga.rows,
      ejecucion: [],
      plan: plan.rows,
      demanda: demanda.rows,
      estandares: estandares.rows,
      generado_en: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Capacidad fuentes error:', error);
    res.status(500).json({ error: 'No se pudieron leer las fuentes de capacidad' });
  }
};
