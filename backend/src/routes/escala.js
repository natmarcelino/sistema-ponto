import { Router } from 'express';
import { pool, query } from '../db.js';
import { autenticar, apenasAdmin, apenasGestor } from '../middleware/auth.js';
import { carregarFuncionario, lojaDoFiltro, podeVer } from '../services/acesso.js';
import { HttpError, h } from '../utils/http.js';
import { diaLocal, diaSemanaNum, inicioDaSemana, somarDias } from '../utils/horas.js';
import { carregarHorarios } from '../services/jornada.js';

const router = Router();
router.use(autenticar);

const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;
const RE_HORA = /^\d{2}:\d{2}$/;

// ---------- Horário de trabalho ----------

// Qualquer usuário logado pode ver o horário da empresa
router.get('/horarios', h(async (req, res) => {
  res.json(await carregarHorarios());
}));

// Admin altera o horário (array com os 7 dias)
router.put('/horarios', apenasAdmin, h(async (req, res) => {
  const lista = req.body;
  if (!Array.isArray(lista) || lista.length !== 7) throw new HttpError(400, 'Envie o horário dos 7 dias da semana.');

  for (const d of lista) {
    if (!Number.isInteger(d.dia_semana) || d.dia_semana < 0 || d.dia_semana > 6) throw new HttpError(400, 'Dia da semana inválido.');
    if (d.trabalha) {
      if (!RE_HORA.test(d.entrada || '') || !RE_HORA.test(d.saida || '')) {
        throw new HttpError(400, 'Informe entrada e saída no formato HH:MM para os dias trabalhados.');
      }
      if (d.saida <= d.entrada) throw new HttpError(400, 'A saída precisa ser depois da entrada.');
      const iv = Number(d.intervalo_minutos);
      if (!Number.isInteger(iv) || iv < 0 || iv > 240) throw new HttpError(400, 'Intervalo deve ficar entre 0 e 240 minutos.');
    }
  }

  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    for (const d of lista) {
      await cliente.query(
        `INSERT INTO horarios (dia_semana, trabalha, entrada, saida, intervalo_minutos)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (dia_semana) DO UPDATE
           SET trabalha = EXCLUDED.trabalha, entrada = EXCLUDED.entrada,
               saida = EXCLUDED.saida, intervalo_minutos = EXCLUDED.intervalo_minutos`,
        [
          d.dia_semana,
          Boolean(d.trabalha),
          d.trabalha ? d.entrada : null,
          d.trabalha ? d.saida : null,
          d.trabalha ? Number(d.intervalo_minutos) : 0,
        ]
      );
    }
    await cliente.query('COMMIT');
  } catch (e) {
    await cliente.query('ROLLBACK');
    throw e;
  } finally {
    cliente.release();
  }
  res.json(await carregarHorarios());
}));

// ---------- Escala de folgas ----------

// Semana (segunda a domingo) com a folga de cada funcionário ativo
router.get('/folgas', apenasGestor, h(async (req, res) => {
  const base = RE_DATA.test(req.query.semana || '') ? req.query.semana : diaLocal();
  const inicio = inicioDaSemana(base);
  const fim = somarDias(inicio, 6);
  const dias = Array.from({ length: 7 }, (_, i) => somarDias(inicio, i));

  const { rows } = await query(
    `SELECT f.id, f.nome, f.cargo, f.loja_id, l.nome AS loja_nome,
            to_char(fo.data, 'YYYY-MM-DD') AS folga
       FROM funcionarios f
       LEFT JOIN locais l ON l.id = f.loja_id
       LEFT JOIN folgas fo
              ON fo.funcionario_id = f.id AND fo.data BETWEEN $1::date AND $2::date
      WHERE f.ativo = TRUE AND f.bate_ponto = TRUE AND ($3::int IS NULL OR f.loja_id = $3)
      ORDER BY f.nome`,
    [inicio, fim, lojaDoFiltro(req.usuario, req.query.loja_id)]
  );

  res.json({ inicio, fim, dias, horarios: await carregarHorarios(), funcionarios: rows });
}));

// Define (ou remove, com data = null) a folga do funcionário naquela semana.
// Cada funcionário tem no máximo uma folga por semana: marcar outro dia troca a folga.
router.put('/folgas', apenasGestor, h(async (req, res) => {
  const { funcionario_id, semana, data } = req.body || {};
  if (!funcionario_id || !RE_DATA.test(semana || '')) throw new HttpError(400, 'Informe o funcionário e a semana.');
  const alvo = await carregarFuncionario(funcionario_id);
  if (!alvo) throw new HttpError(404, 'Funcionário não encontrado.');
  if (!podeVer(req.usuario, alvo)) throw new HttpError(403, 'Você só pode montar a escala da sua loja.');

  const inicio = inicioDaSemana(semana);
  const fim = somarDias(inicio, 6);

  if (data != null) {
    if (!RE_DATA.test(data) || data < inicio || data > fim) throw new HttpError(400, 'A folga precisa estar dentro da semana selecionada.');
    const horarios = await carregarHorarios();
    if (!horarios[diaSemanaNum(data)].trabalha) throw new HttpError(400, 'Esse dia já é de descanso para todos.');
  }

  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    await cliente.query(
      'DELETE FROM folgas WHERE funcionario_id = $1 AND data BETWEEN $2::date AND $3::date',
      [funcionario_id, inicio, fim]
    );
    if (data != null) {
      await cliente.query(
        'INSERT INTO folgas (funcionario_id, data, criado_por) VALUES ($1, $2, $3)',
        [funcionario_id, data, req.usuario.id]
      );
    }
    await cliente.query('COMMIT');
  } catch (e) {
    await cliente.query('ROLLBACK');
    throw e;
  } finally {
    cliente.release();
  }
  res.json({ funcionario_id, semana: inicio, folga: data ?? null });
}));

export default router;
