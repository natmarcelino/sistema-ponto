import { Router } from 'express';
import { query } from '../db.js';
import { autenticar, apenasGestor } from '../middleware/auth.js';
import { HttpError, h } from '../utils/http.js';
import { TZ, validarPeriodo } from '../utils/horas.js';
import { espelhoParaCsv, gerarEspelho } from '../services/espelho.js';
import { carregarHorarios, horarioDoDia } from '../services/jornada.js';
import { diaLocal } from '../utils/horas.js';
import { ROTULO_CURTO } from '../services/justificativas.js';
import { carregarFuncionario, lojaDoFiltro, podeVer } from '../services/acesso.js';

const router = Router();
router.use(autenticar);

// Funcionário vê só o próprio espelho; gerente vê a equipe da loja; admin geral vê todos
async function espelhoDaRequisicao(req) {
  const { inicio, fim } = validarPeriodo(req.query);
  let funcionarioId = req.usuario.id;

  if (req.query.funcionario_id && Number(req.query.funcionario_id) !== req.usuario.id) {
    const alvo = await carregarFuncionario(req.query.funcionario_id);
    if (!alvo) throw new HttpError(404, 'Funcionário não encontrado.');
    if (!podeVer(req.usuario, alvo)) throw new HttpError(403, 'Você não tem acesso ao espelho desta pessoa.');
    funcionarioId = alvo.id;
  }

  const { rows } = await query(
    'SELECT id, nome, matricula, cargo, criado_em FROM funcionarios WHERE id = $1',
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
router.get('/resumo', apenasGestor, h(async (req, res) => {
  const { inicio, fim } = validarPeriodo(req.query);
  const { rows } = await query(
    `SELECT id, nome, matricula, cargo, criado_em
       FROM funcionarios
      WHERE ativo = TRUE AND bate_ponto = TRUE AND ($1::int IS NULL OR loja_id = $1)
      ORDER BY nome`,
    [lojaDoFiltro(req.usuario, req.query.loja_id)]
  );
  const resultado = [];
  for (const f of rows) {
    const e = await gerarEspelho(f, inicio, fim);
    resultado.push({ ...e.funcionario, totais: e.totais });
  }
  res.json(resultado);
}));

// Quem está trabalhando agora
router.get('/presenca', apenasGestor, h(async (req, res) => {
  const { rows } = await query(
    `SELECT f.id, f.nome, f.cargo, f.loja_id,
            COUNT(r.id)::int AS qtd,
            to_char(MAX(r.data_hora) AT TIME ZONE $1, 'HH24:MI') AS ultima,
            COUNT(r.id) FILTER (WHERE r.dentro_local = FALSE)::int AS fora,
            EXISTS (SELECT 1 FROM folgas fo
                     WHERE fo.funcionario_id = f.id
                       AND fo.data = (NOW() AT TIME ZONE $1)::date) AS folga,
            (SELECT j.tipo FROM justificativas j
              WHERE j.funcionario_id = f.id AND j.status = 'APROVADO' AND j.minutos IS NULL
                AND (NOW() AT TIME ZONE $1)::date BETWEEN j.data_inicio AND j.data_fim
              LIMIT 1) AS justificativa
       FROM funcionarios f
       LEFT JOIN registros r
              ON r.funcionario_id = f.id
             AND r.desconsiderado = FALSE
             AND (r.data_hora AT TIME ZONE $1)::date = (NOW() AT TIME ZONE $1)::date
      WHERE f.ativo = TRUE AND f.bate_ponto = TRUE AND ($2::int IS NULL OR f.loja_id = $2)
      GROUP BY f.id
      ORDER BY f.nome`,
    [TZ, lojaDoFiltro(req.usuario, req.query.loja_id)]
  );
  const trabalhaHoje = horarioDoDia(await carregarHorarios(), diaLocal()).trabalha;
  res.json(
    rows.map((r) => ({
      ...r,
      status:
        r.qtd === 0 && !trabalhaHoje ? 'Descanso'
        : r.qtd === 0 && r.justificativa ? ROTULO_CURTO[r.justificativa]
        : r.qtd === 0 && r.folga ? 'Folga'
        : r.qtd === 0 ? 'Sem registro'
        : r.qtd % 2 === 1 ? 'Trabalhando'
        : r.qtd === 2 ? 'Em intervalo'
        : 'Encerrado',
    }))
  );
}));

export default router;
