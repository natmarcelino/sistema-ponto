import pg from 'pg';

// DATABASE_SSL=true é necessário ao usar a URL EXTERNA de bancos na nuvem
// (no Render, a URL interna dispensa SSL).
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
});

export function query(text, params) {
  return pool.query(text, params);
}
