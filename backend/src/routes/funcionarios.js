import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { pool, query } from '../db.js';
import { autenticar, apenasGestor } from '../middleware/auth.js';
import { HttpError, h } from '../utils/http.js';
import { carregarFuncionario, ehAdmin, lojaDoFiltro, podeGerenciar } from '../services/acesso.js';

const router = Router();
router.use(autenticar, apenasGestor);

const PERFIS = ['ADMIN', 'GERENTE', 'FUNCIONARIO'];

const SELECT = `
  SELECT f.id, f.nome, f.email, f.matricula, f.cargo, f.perfil, f.jornada_minutos, f.ativo, f.bate_ponto, f.criado_em,
         f.loja_id, l.nome AS loja_nome
    FROM funcionarios f
    LEFT JOIN locais l ON l.id = f.loja_id`;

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
  if (dados.perfil !== undefined && !PERFIS.includes(dados.perfil)) erros.push('Perfil inválido.');
  if (erros.length) throw new HttpError(400, erros.join(' '));
}

async function validarLoja(lojaId) {
  if (lojaId == null) return null;
  const { rows } = await query('SELECT id FROM locais WHERE id = $1', [Number(lojaId)]);
  if (!rows[0]) throw new HttpError(400, 'Loja não encontrada.');
  return rows[0].id;
}

async function buscar(id) {
  const { rows } = await query(`${SELECT} WHERE f.id = $1`, [id]);
  return rows[0];
}

// Lista: o admin geral vê todos (ou filtra por ?loja_id=); o gerente vê só a própria loja
router.get('/', h(async (req, res) => {
  const loja = lojaDoFiltro(req.usuario, req.query.loja_id);
  const { rows } = await query(
    `${SELECT} WHERE f.excluido_em IS NULL AND ($1::int IS NULL OR f.loja_id = $1) ORDER BY f.ativo DESC, f.nome`,
    [loja]
  );
  res.json(rows);
}));

router.post('/', h(async (req, res) => {
  const d = req.body || {};
  validar(d, { criando: true });

  let perfil = d.perfil || 'FUNCIONARIO';
  let lojaId = d.loja_id ?? null;

  // O gerente só cadastra funcionários comuns, sempre na própria loja
  if (!ehAdmin(req.usuario)) {
    perfil = 'FUNCIONARIO';
    lojaId = req.usuario.loja_id;
  }
  lojaId = await validarLoja(lojaId);
  if (perfil === 'GERENTE' && !lojaId) throw new HttpError(400, 'Escolha a loja do gerente.');

  const hash = await bcrypt.hash(String(d.senha), 10);
  const { rows } = await query(
    `INSERT INTO funcionarios (nome, email, matricula, cargo, senha_hash, perfil, loja_id, bate_ponto)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
    [
      d.nome.trim(), d.email.trim().toLowerCase(), d.matricula?.trim() || null, d.cargo?.trim() || null, hash, perfil, lojaId,
      ehAdmin(req.usuario) ? d.bate_ponto !== false : true,
    ]
  );
  res.status(201).json(await buscar(rows[0].id));
}));

router.put('/:id', h(async (req, res) => {
  const id = Number(req.params.id);
  const d = req.body || {};
  validar(d, { criando: false });

  const alvo = await carregarFuncionario(id);
  if (!alvo) throw new HttpError(404, 'Funcionário não encontrado.');
  if (!podeGerenciar(req.usuario, alvo)) throw new HttpError(403, 'Você não pode alterar o cadastro desta pessoa.');

  const admin = ehAdmin(req.usuario);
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
  if (d.ativo !== undefined) add('ativo', Boolean(d.ativo));
  if (d.senha) add('senha_hash', await bcrypt.hash(String(d.senha), 10));

  // Perfil e loja: só o administrador geral muda
  if (admin) {
    const perfil = d.perfil ?? alvo.perfil;
    const lojaId = d.loja_id !== undefined ? await validarLoja(d.loja_id) : alvo.loja_id;
    if (perfil === 'GERENTE' && !lojaId) throw new HttpError(400, 'Escolha a loja do gerente.');
    if (d.perfil !== undefined) add('perfil', d.perfil);
    if (d.loja_id !== undefined) add('loja_id', lojaId);
    if (d.bate_ponto !== undefined) add('bate_ponto', Boolean(d.bate_ponto));
  }

  if (!sets.length) throw new HttpError(400, 'Nada para atualizar.');

  valores.push(id);
  await query(`UPDATE funcionarios SET ${sets.join(', ')} WHERE id = $${valores.length}`, valores);
  res.json(await buscar(id));
}));

// Excluir: sem histórico, apaga de vez; com histórico (batidas, atestados...), arquiva.
// Arquivado = some das listas, perde o acesso e libera o e-mail/matrícula; os registros ficam guardados.
router.delete('/:id', h(async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.usuario.id) throw new HttpError(400, 'Você não pode excluir a sua própria conta.');
  const alvo = await carregarFuncionario(id);
  if (!alvo) throw new HttpError(404, 'Funcionário não encontrado.');
  if (!podeGerenciar(req.usuario, alvo)) throw new HttpError(403, 'Você não pode excluir esta pessoa.');

  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    await cliente.query('SAVEPOINT apagar');
    try {
      await cliente.query('DELETE FROM folgas WHERE funcionario_id = $1', [id]);
      await cliente.query('DELETE FROM funcionarios WHERE id = $1', [id]);
      await cliente.query('COMMIT');
      return res.json({ modo: 'apagado', mensagem: `${alvo.nome} foi excluído.` });
    } catch (e) {
      if (e.code !== '23503') throw e; // 23503 = ainda há registros ligados a esta pessoa
      await cliente.query('ROLLBACK TO SAVEPOINT apagar');
    }
    await cliente.query(
      `UPDATE funcionarios
          SET ativo = FALSE,
              excluido_em = NOW(),
              email = 'excluido.' || id || '.' || email,
              matricula = NULL
        WHERE id = $1`,
      [id]
    );
    await cliente.query('COMMIT');
    res.json({
      modo: 'arquivado',
      mensagem: `${alvo.nome} foi excluído. As batidas e atestados dele continuam guardados no histórico.`,
    });
  } catch (e) {
    await cliente.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    cliente.release();
  }
}));

export default router;
