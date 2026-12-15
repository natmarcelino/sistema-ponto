// Cria as tabelas e o primeiro administrador manualmente.
// Uso: npm run db:setup   (o servidor também faz isso sozinho ao iniciar)
import 'dotenv/config';
import { pool } from './db.js';
import { migrar } from './migrar.js';

await migrar();
await pool.end();
