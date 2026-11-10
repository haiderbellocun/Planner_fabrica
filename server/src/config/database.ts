import { runInTransaction, type TxClient, type TxPool } from '../utils/transaction.js';
import pg from 'pg';
import { env } from './env.js';

const { Pool } = pg;

const sharedPool: Pick<pg.PoolConfig, 'max' | 'idleTimeoutMillis' | 'connectionTimeoutMillis' | 'keepAlive' | 'keepAliveInitialDelayMillis'> = {
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
  // La base está en un host remoto: sin keepalive el firewall corta conexiones
  // ociosas y el pool recibe ECONNRESET.
  keepAlive: true,
  keepAliveInitialDelayMillis: 10000,
};

const poolConfig: pg.PoolConfig = env.DATABASE_URL
  ? {
      connectionString: env.DATABASE_URL,
      ...sharedPool,
    }
  : {
      host: env.PGHOST!,
      port: env.PGPORT!,
      database: env.PGDATABASE!,
      user: env.PGUSER!,
      password: env.PGPASSWORD!,
      ...sharedPool,
    };

export const pool = new Pool(poolConfig);

// Test connection
pool.on('connect', () => {
  if (env.NODE_ENV !== 'production') {
    console.log('✅ Connected to PostgreSQL database');
  }
});

pool.on('error', (err) => {
  // El pool ya descarta el cliente roto. Salir aquí apagaba toda la API
  // (el navegador veía "Failed to fetch") cada vez que la red cortaba una conexión ociosa.
  console.error('❌ Unexpected error on idle client', err);
});

export const query = async (text: string, params?: any[]) => {
  const start = Date.now();
  try {
    const res = await pool.query(text, params);
    if (env.NODE_ENV !== 'production') {
      const duration = Date.now() - start;
      console.log('📊 Executed query', { text, duration, rows: res.rowCount });
    }
    return res;
  } catch (error) {
    console.error('❌ Query error:', error);
    throw error;
  }
};

export const withTransaction = <T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> =>
  runInTransaction(pool as unknown as TxPool, fn as (client: TxClient) => Promise<T>);

export default pool;
