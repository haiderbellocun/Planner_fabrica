import type { Response } from 'express';
import type { AuthRequest } from '../middleware/auth.js';
import { construirTablero } from '../services/capacidadTablero.js';

function texto(v: unknown): string {
  return typeof v === 'string' ? v.slice(0, 120) : '';
}

export const getCapacidadTablero = async (req: AuthRequest, res: Response) => {
  try {
    const q = req.query;
    const tablero = await construirTablero({
      mes: q.mes === undefined ? '__obs' : texto(q.mes),
      semana: texto(q.semana),
      equipo: texto(q.equipo),
      cargo: texto(q.cargo),
      colaborador: texto(q.colaborador),
      proyecto: texto(q.proyecto),
      estado: texto(q.estado),
      tipo: texto(q.tipo),
    });
    res.json(tablero);
  } catch (error) {
    console.error('Capacidad tablero error:', error);
    res.status(500).json({ error: 'No se pudo calcular el tablero de capacidad' });
  }
};
