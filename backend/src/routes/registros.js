import { Router } from 'express';
import { query } from '../db.js';
import { autenticar, apenasGestor } from '../middleware/auth.js';
import { carregarFuncionario, podeGerenciar, podeVer } from '../services/acesso.js';
import { HttpError, h } from '../utils/http.js';
import { TZ } from '../utils/horas.js';

const router = Router();
router.use(autenticar, apenasGestor);

// Inclui uma marcação esquecida. Fica registrado quem incluiu e por quê.
router.post('/ajuste', h(async (req, res) => {
  const { funcionario_id, data_hora, justificativa } = req.body || {};

  if (!funcionario_id) throw new HttpError(400, 'Informe o funcionário.');
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(data_hora || ''))) {
    throw new HttpError(400, 'Informe data e hora no formato AAAA-MM-DDTHH:MM.');
  }
  if (String(justificativa || '').trim().length < 5) {
    throw new HttpError(400, 'Escreva uma justificativa para o ajuste (mínimo 5 caracteres).');
  }

  const alvo = await carregarFuncionario(funcionario_id);
  if (!alvo) throw new HttpError(404, 'Funcionário não encontrado.');
  if (!podeGerenciar(req.usuario, alvo)) throw new HttpError(403, 'Você não pode ajustar as batidas desta pessoa.');

  // data_hora chega no horário de Brasília e é convertida para timestamptz
  const { rows } = await query(
    `INSERT INTO registros (funcionario_id, data_hora, origem, justificativa, ajustado_por, ip)
     SELECT $1, ($2::timestamp AT TIME ZONE $5), 'AJUSTE', $3, $4, $6
      WHERE ($2::timestamp AT TIME ZONE $5) <= NOW()
     RETURNING id, data_hora`,
    [funcionario_id, data_hora, justificativa.trim(), req.usuario.id, TZ, req.ip]
  );
  if (!rows[0]) throw new HttpError(400, 'Não é possível incluir marcação no futuro.');

  res.status(201).json(rows[0]);
}));

// Marcação errada não é apagada: fica desconsiderada, com motivo e responsável.
router.patch('/:id/desconsiderar', h(async (req, res) => {
  const motivo = String(req.body?.motivo || '').trim();
  if (motivo.length < 5) throw new HttpError(400, 'Informe o motivo (mínimo 5 caracteres).');

  const reg = await query('SELECT funcionario_id FROM registros WHERE id = $1', [Number(req.params.id)]);
  if (!reg.rows[0]) throw new HttpError(404, 'Marcação não encontrada.');
  const alvo = await carregarFuncionario(reg.rows[0].funcionario_id);
  if (!podeGerenciar(req.usuario, alvo)) throw new HttpError(403, 'Você não pode alterar as batidas desta pessoa.');

  const { rows } = await query(
    `UPDATE registros
        SET desconsiderado = TRUE,
            motivo_desconsideracao = $1,
            desconsiderado_por = $2,
            desconsiderado_em = NOW()
      WHERE id = $3 AND desconsiderado = FALSE
      RETURNING id`,
    [motivo, req.usuario.id, Number(req.params.id)]
  );
  if (!rows[0]) throw new HttpError(404, 'Marcação não encontrada ou já desconsiderada.');
  res.json({ mensagem: 'Marcação desconsiderada.' });
}));

// Histórico de marcações desconsideradas de um funcionário (auditoria)
router.get('/desconsiderados', h(async (req, res) => {
  const alvo = await carregarFuncionario(req.query.funcionario_id);
  if (!podeVer(req.usuario, alvo)) throw new HttpError(403, 'Você não tem acesso aos dados desta pessoa.');
  const { rows } = await query(
    `SELECT r.id AS nsr,
            to_char(r.data_hora AT TIME ZONE $2, 'DD/MM/YYYY HH24:MI') AS marcacao,
            r.motivo_desconsideracao AS motivo,
            a.nome AS responsavel,
            to_char(r.desconsiderado_em AT TIME ZONE $2, 'DD/MM/YYYY HH24:MI') AS em
       FROM registros r
       LEFT JOIN funcionarios a ON a.id = r.desconsiderado_por
      WHERE r.funcionario_id = $1 AND r.desconsiderado = TRUE
      ORDER BY r.data_hora DESC`,
    [Number(req.query.funcionario_id), TZ]
  );
  res.json(rows);
}));

export default router;
