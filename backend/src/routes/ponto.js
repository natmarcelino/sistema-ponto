import { Router } from 'express';
import { query } from '../db.js';
import { autenticar } from '../middleware/auth.js';
import { HttpError, h } from '../utils/http.js';
import { calcularMinutos, dataBR, diaLocal, horaBR, rotuloTipo } from '../utils/horas.js';
import {
  bloquearForaDoLocal,
  exigirLocalizacao,
  fmtDistancia,
  lerLocalizacao,
  verificarLocal,
} from '../utils/geo.js';
import { formatarMarcacao, marcacoesDoDia } from '../services/espelho.js';
import { carregarFolgas, carregarHorarios, horarioDoDia, proximaFolga } from '../services/jornada.js';
import { abonosAprovados } from '../services/justificativas.js';

const router = Router();
router.use(autenticar);

// Contas só de administração não registram ponto
router.use((req, res, next) => {
  if (req.usuario.bate_ponto === false) return next(new HttpError(403, 'Esta conta é só de administração e não registra ponto.'));
  next();
});

// Registra uma marcação com o horário do SERVIDOR (o funcionário não escolhe a hora)
// Corpo opcional: { latitude, longitude, precisao } vindos do GPS do aparelho
router.post('/bater', h(async (req, res) => {
  const geo = lerLocalizacao(req.body);

  if (!geo && exigirLocalizacao()) {
    throw new HttpError(400, 'Não foi possível obter sua localização. Permita o acesso à localização no navegador e tente de novo.');
  }

  let verificacao = { local: null, distancia: null, dentro: null };
  if (geo) {
    // Funcionário ligado a uma loja: vale só a loja dele.
    // Sem loja definida (ou loja desativada): vale qualquer local ativo.
    let { rows: locais } = await query(
      'SELECT * FROM locais WHERE ativo = TRUE AND id = $1',
      [req.usuario.loja_id ?? -1]
    );
    if (!locais.length) ({ rows: locais } = await query('SELECT * FROM locais WHERE ativo = TRUE'));
    verificacao = verificarLocal(geo, locais);
  }

  if (verificacao.dentro === false && bloquearForaDoLocal()) {
    throw new HttpError(
      403,
      `Você está a ${fmtDistancia(verificacao.distancia)} de ${verificacao.local.nome}. ` +
        'O ponto só pode ser registrado dentro do local de trabalho.'
    );
  }

  const { rows } = await query(
    `INSERT INTO registros
       (funcionario_id, origem, ip, latitude, longitude, precisao_metros, local_id, distancia_metros, dentro_local)
     VALUES ($1, 'APP', $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, data_hora`,
    [
      req.usuario.id,
      req.ip,
      geo?.latitude ?? null,
      geo?.longitude ?? null,
      geo?.precisao ?? null,
      verificacao.local?.id ?? null,
      verificacao.distancia,
      verificacao.dentro,
    ]
  );
  const registro = rows[0];
  const dataHora = new Date(registro.data_hora);

  const doDia = await marcacoesDoDia(req.usuario.id, diaLocal(dataHora));
  const indice = doDia.findIndex((m) => m.id === registro.id);

  let local = 'Sem localização';
  if (geo) local = 'Localização registrada';
  if (verificacao.local) {
    local = verificacao.dentro
      ? verificacao.local.nome
      : `Fora do local — ${fmtDistancia(verificacao.distancia)} de ${verificacao.local.nome}`;
  }

  res.status(201).json({
    comprovante: {
      nsr: registro.id,
      funcionario: req.usuario.nome,
      matricula: req.usuario.matricula,
      data: dataBR(dataHora),
      hora: horaBR(dataHora),
      tipo: rotuloTipo(indice),
      dataHora: registro.data_hora,
      local,
      dentroLocal: verificacao.dentro,
      latitude: geo?.latitude ?? null,
      longitude: geo?.longitude ?? null,
      precisao: geo?.precisao ?? null,
    },
  });
}));

// Situação do dia atual do usuário logado
router.get('/hoje', h(async (req, res) => {
  const dia = diaLocal();
  const marcacoes = await marcacoesDoDia(req.usuario.id, dia);
  const datas = marcacoes.map((m) => new Date(m.data_hora));

  const emAndamento = datas.length % 2 === 1;
  let trabalhado = calcularMinutos(datas);
  if (emAndamento) trabalhado += Math.floor((Date.now() - datas.at(-1).getTime()) / 60000);

  const [horarios, folgasHoje, proxima, abonos] = await Promise.all([
    carregarHorarios(),
    carregarFolgas(req.usuario.id, dia, dia),
    proximaFolga(req.usuario.id, dia),
    abonosAprovados(req.usuario.id, dia, dia),
  ]);
  const horario = horarioDoDia(horarios, dia);
  const folga = folgasHoje.has(dia);
  const abono = abonos.get(dia) ?? null;
  const diaDeTrabalho = horario.trabalha && !folga && !(abono && abono.minutos == null);
  const jornada = diaDeTrabalho ? Math.max(0, horario.previsto - (abono?.minutos ?? 0)) : 0;

  res.json({
    data: dia,
    marcacoes: marcacoes.map(formatarMarcacao),
    ultimaMarcacao: marcacoes.at(-1)?.data_hora ?? null,
    trabalhadoMinutos: trabalhado,
    jornadaMinutos: jornada,
    justificativa: abono && horario.trabalha && !folga ? abono : null,
    horario: diaDeTrabalho
      ? { entrada: horario.entrada, saida: horario.saida, intervalo: horario.intervalo_minutos }
      : null,
    folga,
    descanso: !horario.trabalha,
    proximaFolga: proxima,
    proximoTipo: rotuloTipo(marcacoes.length),
    emAndamento,
  });
}));

export default router;
