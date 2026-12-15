// Cria/atualiza as tabelas e garante o primeiro administrador.
// Roda sozinho toda vez que o servidor sobe (é seguro rodar várias vezes).
import fs from 'node:fs/promises';
import bcrypt from 'bcryptjs';
import { pool } from './db.js';

export async function migrar({ log = console.log } = {}) {
  const sql = await fs.readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  await pool.query(sql);
  log('✔ Banco de dados pronto.');

  const { ADMIN_NOME = 'Administrador', ADMIN_EMAIL, ADMIN_SENHA } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_SENHA) {
    log('• ADMIN_EMAIL/ADMIN_SENHA não definidos — nenhum administrador criado.');
    return;
  }

  const { rows } = await pool.query('SELECT id FROM funcionarios WHERE lower(email) = lower($1)', [ADMIN_EMAIL]);
  if (rows.length) return;

  const hash = await bcrypt.hash(ADMIN_SENHA, 10);
  await pool.query(
    `INSERT INTO funcionarios (nome, email, senha_hash, perfil, cargo, bate_ponto)
     VALUES ($1, $2, $3, 'ADMIN', 'Administrador do sistema', FALSE)`,
    [ADMIN_NOME, ADMIN_EMAIL.toLowerCase(), hash]
  );
  log(`✔ Administrador criado: ${ADMIN_EMAIL}`);
}
