import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db.js';
import { autenticar, apenasAdmin } from '../middleware/auth.js';
import { HttpError, h, usuarioPublico } from '../utils/http.js';

const router = Router();
router.use(autenticar, apenasAdmin);

const CAMPOS = 'id, nome, email, matricula, cargo, perfil, jornada_minutos, ativo, criado_em';

function validar(dados, { criando }) {
  const erros = [];
  if (criando || dados.nome !== undefined) {
    if (!String(dados.nome || '').trim()) erros.push('Informe o nome.');
  }
  if (criando || dados.email !== undefined) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(dados.email || ''))) erros.push('E-mail inválido.');
  }
  if (criando || dados.senha) {
    if (String(dados.senha || '').length < 6) erros.push('A senha precisa ter pelo menos 6 caracteres.');
  }
  if (dados.perfil !== undefined && !['ADMIN', 'FUNCIONARIO'].includes(dados.perfil)) {
    erros.push('Perfil inválido.');
  }
  if (dados.jornada_minutos !== undefined) {
    const j = Number(dados.jornada_minutos);
    if (!Number.isInteger(j) || j < 0 || j > 720) erros.push('Jornada diária deve ficar entre 0 e 12 horas.');
  }
  if (erros.length) throw new HttpError(400, erros.join(' '));
}

router.get('/', h(async (req, res) => {
  const { rows } = await query(`SELECT ${CAMPOS} FROM funcionarios ORDER BY ativo DESC, nome`);
  res.json(rows);
}));

router.post('/', h(async (req, res) => {
  const d = req.body || {};
  validar(d, { criando: true });
  const hash = await bcrypt.hash(String(d.senha), 10);
  const { rows } = await query(
    `INSERT INTO funcionarios (nome, email, matricula, cargo, senha_hash, perfil, jornada_minutos)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING ${CAMPOS}`,
    [
      d.nome.trim(),
      d.email.trim().toLowerCase(),
      d.matricula?.trim() || null,
      d.cargo?.trim() || null,
      hash,
      d.perfil || 'FUNCIONARIO',
      d.jornada_minutos ?? 480,
    ]
  );
  res.status(201).json(rows[0]);
}));

router.put('/:id', h(async (req, res) => {
  const id = Number(req.params.id);
  const d = req.body || {};
  validar(d, { criando: false });

  if (id === req.usuario.id && (d.ativo === false || (d.perfil && d.perfil !== 'ADMIN'))) {
    throw new HttpError(400, 'Você não pode desativar nem remover o perfil de administrador da sua própria conta.');
  }

  const sets = [];
  const valores = [];
  const add = (coluna, valor) => {
    valores.push(valor);
    sets.push(`${coluna} = $${valores.length}`);
  };

  if (d.nome !== undefined) add('nome', d.nome.trim());
  if (d.email !== undefined) add('email', d.email.trim().toLowerCase());
  if (d.matricula !== undefined) add('matricula', d.matricula?.trim() || null);
  if (d.cargo !== undefined) add('cargo', d.cargo?.trim() || null);
  if (d.perfil !== undefined) add('perfil', d.perfil);
  if (d.jornada_minutos !== undefined) add('jornada_minutos', Number(d.jornada_minutos));
  if (d.ativo !== undefined) add('ativo', Boolean(d.ativo));
  if (d.senha) add('senha_hash', await bcrypt.hash(String(d.senha), 10));

  if (!sets.length) throw new HttpError(400, 'Nada para atualizar.');

  valores.push(id);
  const { rows } = await query(
    `UPDATE funcionarios SET ${sets.join(', ')} WHERE id = $${valores.length} RETURNING ${CAMPOS}`,
    valores
  );
  if (!rows[0]) throw new HttpError(404, 'Funcionário não encontrado.');
  res.json(usuarioPublico(rows[0]));
}));

export default router;
