import { Router } from 'express';
import { query } from '../db.js';
import { autenticar, apenasGestor } from '../middleware/auth.js';
import { HttpError, h } from '../utils/http.js';
import { carregarFuncionario, ehAdmin, ehGestor, lojaDoFiltro, podeGerenciar, podeVer } from '../services/acesso.js';
import { TIPOS } from '../services/justificativas.js';

const router = Router();
router.use(autenticar);

const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;
const TIPOS_ARQUIVO = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const MAX_ARQUIVO = 5 * 1024 * 1024; // 5 MB

const SELECT = `
  SELECT j.id, j.funcionario_id, f.nome AS funcionario_nome, f.perfil AS funcionario_perfil, f.loja_id, l.nome AS loja_nome,
         j.tipo, to_char(j.data_inicio, 'YYYY-MM-DD') AS data_inicio, to_char(j.data_fim, 'YYYY-MM-DD') AS data_fim,
         j.minutos, to_char(j.hora_inicio, 'HH24:MI') AS hora_inicio, to_char(j.hora_fim, 'HH24:MI') AS hora_fim,
         j.observacao, j.status, j.motivo_recusa,
         (j.arquivo IS NOT NULL) AS tem_arquivo, j.arquivo_nome, j.arquivo_tipo,
         j.criado_em, c.nome AS criado_por_nome, j.criado_por,
         j.analisado_em, a.nome AS analisado_por_nome
    FROM justificativas j
    JOIN funcionarios f ON f.id = j.funcionario_id
    LEFT JOIN locais l ON l.id = f.loja_id
    LEFT JOIN funcionarios c ON c.id = j.criado_por
    LEFT JOIN funcionarios a ON a.id = j.analisado_por`;

async function buscar(id) {
  const { rows } = await query(`${SELECT} WHERE j.id = $1`, [id]);
  return rows[0];
}

function lerArquivo(arq) {
  if (!arq) return null;
  const tipo = String(arq.tipo || '');
  if (!TIPOS_ARQUIVO.includes(tipo)) throw new HttpError(400, 'Envie uma foto (JPG, PNG) ou um PDF.');
  const dados = Buffer.from(String(arq.base64 || ''), 'base64');
  if (!dados.length) throw new HttpError(400, 'Arquivo vazio.');
  if (dados.length > MAX_ARQUIVO) throw new HttpError(400, 'O arquivo passa de 5 MB.');
  const nome = String(arq.nome || 'anexo').replace(/[^\w.\- ]+/g, '_').slice(0, 120);
  return { dados, nome, tipo };
}

// Lista: funcionário vê as próprias; gestão vê as da(s) loja(s) que pode ver
router.get('/', h(async (req, res) => {
  const u = req.usuario;
  const cond = [];
  const vals = [];
  const add = (sql, v) => {
    vals.push(v);
    cond.push(sql.replace('?', `$${vals.length}`));
  };

  if (ehGestor(u) && req.query.minhas !== '1') {
    const loja = lojaDoFiltro(u, req.query.loja_id);
    if (loja != null) add('f.loja_id = ?', loja);
    if (req.query.funcionario_id) add('j.funcionario_id = ?', Number(req.query.funcionario_id));
  } else {
    add('j.funcionario_id = ?', u.id);
  }
  if (['PENDENTE', 'APROVADO', 'RECUSADO'].includes(req.query.status)) add('j.status = ?', req.query.status);

  const { rows } = await query(
    `${SELECT} ${cond.length ? `WHERE ${cond.join(' AND ')}` : ''}
     ORDER BY (j.status = 'PENDENTE') DESC, j.data_inicio DESC, j.id DESC
     LIMIT 300`,
    vals
  );
  // Gerente não vê pedidos de quem não pode ver (ex.: gerente de outra loja sem loja definida)
  res.json(rows.filter((r) => r.funcionario_id === u.id || podeVer(u, { id: r.funcionario_id, loja_id: r.loja_id })));
}));

// Quantos pedidos esperam análise (para o aviso no painel)
router.get('/pendentes', apenasGestor, h(async (req, res) => {
  const loja = lojaDoFiltro(req.usuario, req.query.loja_id);
  const { rows } = await query(
    `SELECT COUNT(*)::int AS total
       FROM justificativas j JOIN funcionarios f ON f.id = j.funcionario_id
      WHERE j.status = 'PENDENTE' AND j.funcionario_id <> $2
        AND ($1::int IS NULL OR f.loja_id = $1)
        AND ($3 OR f.perfil = 'FUNCIONARIO')`,
    [loja, req.usuario.id, ehAdmin(req.usuario)]
  );
  res.json(rows[0]);
}));

router.post('/', h(async (req, res) => {
  const u = req.usuario;
  const d = req.body || {};
  const alvoId = d.funcionario_id ? Number(d.funcionario_id) : u.id;

  const alvo = await carregarFuncionario(alvoId);
  if (!alvo) throw new HttpError(404, 'Funcionário não encontrado.');

  // Pedido próprio fica pendente; lançado pela gestão para alguém da equipe já entra aprovado
  let status;
  if (alvoId === u.id) status = 'PENDENTE';
  else if (podeGerenciar(u, alvo)) status = 'APROVADO';
  else throw new HttpError(403, 'Você não pode lançar justificativas para esta pessoa.');

  if (!TIPOS[d.tipo]) throw new HttpError(400, 'Escolha o tipo de justificativa.');
  if (!RE_DATA.test(d.data_inicio || '') || !RE_DATA.test(d.data_fim || '')) throw new HttpError(400, 'Informe as datas.');
  if (d.data_fim < d.data_inicio) throw new HttpError(400, 'A data final é anterior à inicial.');
  if ((Date.parse(d.data_fim) - Date.parse(d.data_inicio)) / 86400000 > 180) {
    throw new HttpError(400, 'O período máximo é de 180 dias.');
  }
  let minutos = null;
  let horaInicio = null;
  let horaFim = null;
  const RE_HORA = /^\d{2}:\d{2}$/;
  if (d.hora_inicio || d.hora_fim) {
    // Atestado de horas: "das 14:00 às 16:00" — vale para um único dia
    if (!RE_HORA.test(d.hora_inicio || '') || !RE_HORA.test(d.hora_fim || '')) throw new HttpError(400, 'Informe o horário de início e de fim.');
    const [h1, m1] = d.hora_inicio.split(':').map(Number);
    const [h2, m2] = d.hora_fim.split(':').map(Number);
    minutos = h2 * 60 + m2 - (h1 * 60 + m1);
    if (minutos < 1) throw new HttpError(400, 'O horário final precisa ser depois do inicial.');
    if (d.data_fim !== d.data_inicio) throw new HttpError(400, 'Atestado de horas vale para um dia só.');
    horaInicio = d.hora_inicio;
    horaFim = d.hora_fim;
  } else if (d.minutos != null && d.minutos !== '') {
    minutos = Number(d.minutos);
    if (!Number.isInteger(minutos) || minutos < 1 || minutos > 720) throw new HttpError(400, 'Horas abonadas inválidas.');
  }
  const arq = lerArquivo(d.arquivo);

  const { rows } = await query(
    `INSERT INTO justificativas
       (funcionario_id, tipo, data_inicio, data_fim, minutos, observacao, status,
        arquivo, arquivo_nome, arquivo_tipo, criado_por, analisado_por, analisado_em, hora_inicio, hora_fim)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
     RETURNING id`,
    [
      alvoId, d.tipo, d.data_inicio, d.data_fim, minutos, String(d.observacao || '').trim() || null, status,
      arq?.dados ?? null, arq?.nome ?? null, arq?.tipo ?? null, u.id,
      status === 'APROVADO' ? u.id : null, status === 'APROVADO' ? new Date() : null,
      horaInicio, horaFim,
    ]
  );
  res.status(201).json(await buscar(rows[0].id));
}));

// Aprovar / recusar (ou retirar um abono já aprovado, recusando com motivo)
router.patch('/:id/status', apenasGestor, h(async (req, res) => {
  const j = await buscar(Number(req.params.id));
  if (!j) throw new HttpError(404, 'Justificativa não encontrada.');
  const alvo = await carregarFuncionario(j.funcionario_id);
  if (!podeGerenciar(req.usuario, alvo)) throw new HttpError(403, 'Você não pode analisar esta justificativa.');

  const { status } = req.body || {};
  const motivo = String(req.body?.motivo || '').trim();
  if (!['APROVADO', 'RECUSADO'].includes(status)) throw new HttpError(400, 'Status inválido.');
  if (status === 'RECUSADO' && motivo.length < 3) throw new HttpError(400, 'Informe o motivo da recusa.');

  await query(
    `UPDATE justificativas
        SET status = $1, motivo_recusa = $2, analisado_por = $3, analisado_em = NOW()
      WHERE id = $4`,
    [status, status === 'RECUSADO' ? motivo : null, req.usuario.id, j.id]
  );
  res.json(await buscar(j.id));
}));

// Quem enviou pode apagar enquanto ainda está pendente
router.delete('/:id', h(async (req, res) => {
  const j = await buscar(Number(req.params.id));
  if (!j) throw new HttpError(404, 'Justificativa não encontrada.');
  if (j.criado_por !== req.usuario.id || j.status !== 'PENDENTE') {
    throw new HttpError(403, 'Só dá para apagar um pedido seu que ainda não foi analisado.');
  }
  await query('DELETE FROM justificativas WHERE id = $1', [j.id]);
  res.json({ mensagem: 'Pedido apagado.' });
}));

router.get('/:id/arquivo', h(async (req, res) => {
  const { rows } = await query(
    `SELECT j.funcionario_id, j.arquivo, j.arquivo_nome, j.arquivo_tipo, f.loja_id
       FROM justificativas j JOIN funcionarios f ON f.id = j.funcionario_id
      WHERE j.id = $1`,
    [Number(req.params.id)]
  );
  const r = rows[0];
  if (!r || !r.arquivo) throw new HttpError(404, 'Sem anexo.');
  if (!podeVer(req.usuario, { id: r.funcionario_id, loja_id: r.loja_id })) throw new HttpError(403, 'Sem acesso a este anexo.');
  res.setHeader('Content-Type', r.arquivo_tipo);
  res.setHeader('Content-Disposition', `inline; filename="${r.arquivo_nome}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(r.arquivo);
}));

export default router;
