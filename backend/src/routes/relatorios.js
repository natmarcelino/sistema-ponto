import { Router } from 'express';
import { query } from '../db.js';
import { autenticar, apenasAdmin } from '../middleware/auth.js';
import { HttpError, h } from '../utils/http.js';
import { TZ, validarPeriodo } from '../utils/horas.js';
import { espelhoParaCsv, gerarEspelho } from '../services/espelho.js';
import { carregarHorarios, horarioDoDia } from '../services/jornada.js';
import { diaLocal } from '../utils/horas.js';

const router = Router();
router.use(autenticar);

// Funcionário vê só o próprio espelho; admin pode ver o de qualquer um
async function espelhoDaRequisicao(req) {
  const { inicio, fim } = validarPeriodo(req.query);
  let funcionarioId = req.usuario.id;

  if (req.query.funcionario_id && Number(req.query.funcionario_id) !== req.usuario.id) {
    if (req.usuario.perfil !== 'ADMIN') throw new HttpError(403, 'Você só pode ver o seu próprio espelho.');
    funcionarioId = Number(req.query.funcionario_id);
  }

  const { rows } = await query(
    'SELECT id, nome, matricula, cargo FROM funcionarios WHERE id = $1',
    [funcionarioId]
  );
  if (!rows[0]) throw new HttpError(404, 'Funcionário não encontrado.');
  return gerarEspelho(rows[0], inicio, fim);
}

router.get('/espelho', h(async (req, res) => {
  res.json(await espelhoDaRequisicao(req));
}));

router.get('/espelho.csv', h(async (req, res) => {
  const espelho = await espelhoDaRequisicao(req);
  const nome = `espelho-${espelho.funcionario.nome.replace(/\s+/g, '-').toLowerCase()}-${espelho.periodo.inicio}-a-${espelho.periodo.fim}.csv`
    .normalize('NFD').replace(/[̀-ͯ]/g, '');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${nome}"`);
  res.send(espelhoParaCsv(espelho));
}));

// Resumo do período para todos os funcionários ativos
router.get('/resumo', apenasAdmin, h(async (req, res) => {
  const { inicio, fim } = validarPeriodo(req.query);
  const { rows } = await query(
    `SELECT id, nome, matricula, cargo
       FROM funcionarios WHERE ativo = TRUE ORDER BY nome`
  );
  const resultado = [];
  for (const f of rows) {
    const e = await gerarEspelho(f, inicio, fim);
    resultado.push({ ...e.funcionario, totais: e.totais });
  }
  res.json(resultado);
}));

// Quem está trabalhando agora
router.get('/presenca', apenasAdmin, h(async (req, res) => {
  const { rows } = await query(
    `SELECT f.id, f.nome, f.cargo,
            COUNT(r.id)::int AS qtd,
            to_char(MAX(r.data_hora) AT TIME ZONE $1, 'HH24:MI') AS ultima,
            COUNT(r.id) FILTER (WHERE r.dentro_local = FALSE)::int AS fora,
            EXISTS (SELECT 1 FROM folgas fo
                     WHERE fo.funcionario_id = f.id
                       AND fo.data = (NOW() AT TIME ZONE $1)::date) AS folga
       FROM funcionarios f
       LEFT JOIN registros r
              ON r.funcionario_id = f.id
             AND r.desconsiderado = FALSE
             AND (r.data_hora AT TIME ZONE $1)::date = (NOW() AT TIME ZONE $1)::date
      WHERE f.ativo = TRUE
      GROUP BY f.id
      ORDER BY f.nome`,
    [TZ]
  );
  const trabalhaHoje = horarioDoDia(await carregarHorarios(), diaLocal()).trabalha;
  res.json(
    rows.map((r) => ({
      ...r,
      status:
        r.qtd === 0 && !trabalhaHoje ? 'Descanso'
        : r.qtd === 0 && r.folga ? 'Folga'
        : r.qtd === 0 ? 'Sem registro'
        : r.qtd % 2 === 1 ? 'Trabalhando'
        : r.qtd === 2 ? 'Em intervalo'
        : 'Encerrado',
    }))
  );
}));

export default router;
