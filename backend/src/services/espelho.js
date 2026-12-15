import { query } from '../db.js';
import {
  TZ,
  calcularMinutos,
  diaDaSemana,
  diaLocal,
  diasEntre,
  formatarMinutos,
  rotuloTipo,
  hhmmParaMin,
} from '../utils/horas.js';
import { TOLERANCIA_DIARIA, TOLERANCIA_ATRASO, carregarFolgas, carregarHorarios, horarioDoDia } from './jornada.js';
import { abonosAprovados } from './justificativas.js';

export async function buscarMarcacoes(funcionarioId, inicio, fim) {
  const { rows } = await query(
    `SELECT r.id, r.data_hora, r.origem, r.justificativa,
            r.latitude, r.longitude, r.precisao_metros, r.distancia_metros, r.dentro_local,
            l.nome AS local_nome,
            to_char(r.data_hora AT TIME ZONE $4, 'YYYY-MM-DD') AS dia,
            to_char(r.data_hora AT TIME ZONE $4, 'HH24:MI')    AS hora
       FROM registros r
       LEFT JOIN locais l ON l.id = r.local_id
      WHERE r.funcionario_id = $1
        AND r.desconsiderado = FALSE
        AND (r.data_hora AT TIME ZONE $4)::date BETWEEN $2::date AND $3::date
      ORDER BY r.data_hora`,
    [funcionarioId, inicio, fim, TZ]
  );
  return rows;
}

export function marcacoesDoDia(funcionarioId, dia) {
  return buscarMarcacoes(funcionarioId, dia, dia);
}

export function formatarMarcacao(m, indice) {
  return {
    id: m.id,
    nsr: m.id,
    hora: m.hora,
    tipo: rotuloTipo(indice),
    origem: m.origem,
    justificativa: m.justificativa,
    localizacao:
      m.latitude != null
        ? {
            latitude: m.latitude,
            longitude: m.longitude,
            precisao: m.precisao_metros,
            distancia: m.distancia_metros,
            dentro: m.dentro_local,
            local: m.local_nome,
          }
        : null,
  };
}

export async function gerarEspelho(funcionario, inicio, fim) {
  const hoje = diaLocal();
  const fimEfetivo = fim > hoje ? hoje : fim;
  const temDias = inicio <= fimEfetivo;

  const [marcacoes, horarios, folgas, abonos] = await Promise.all([
    temDias ? buscarMarcacoes(funcionario.id, inicio, fimEfetivo) : [],
    carregarHorarios(),
    temDias ? carregarFolgas(funcionario.id, inicio, fimEfetivo) : new Set(),
    temDias ? abonosAprovados(funcionario.id, inicio, fimEfetivo) : new Map(),
  ]);

  const porDia = new Map();
  for (const m of marcacoes) {
    if (!porDia.has(m.dia)) porDia.set(m.dia, []);
    porDia.get(m.dia).push(m);
  }

  const dias = [];
  const totais = {
    trabalhado: 0, previsto: 0, saldo: 0, extras: 0, devidas: 0,
    faltas: 0, folgas: 0, atrasos: 0, inconsistencias: 0, foraDoLocal: 0, justificados: 0, abonado: 0,
  };

  // Dias antes do cadastro da pessoa não contam (nem falta, nem horas previstas)
  const admissao = funcionario.criado_em ? diaLocal(new Date(funcionario.criado_em)) : null;

  if (temDias) {
    for (const dia of diasEntre(inicio, fimEfetivo)) {
      const lista = porDia.get(dia) || [];
      if (admissao && dia < admissao && !lista.length) continue;
      const horario = horarioDoDia(horarios, dia);
      const folga = folgas.has(dia);
      const abono = abonos.get(dia);
      const abonoDiaInteiro = abono && abono.minutos == null;
      const diaDeTrabalho = horario.trabalha && !folga && !abonoDiaInteiro;
      const impar = lista.length % 2 === 1;
      const trabalhado = calcularMinutos(lista.map((m) => new Date(m.data_hora)));

      // O dia de hoje só entra no saldo quando a jornada já foi encerrada
      const contaNoSaldo = dia !== hoje || (lista.length > 0 && !impar);
      const previstoHorario = contaNoSaldo && horario.trabalha && !folga ? horario.previsto : 0;
      // Abono aprovado cobre só o que faltou (nunca vira hora extra):
      // dia inteiro cobre até a jornada toda; declaração de horas cobre até aquela quantidade
      const faltou = Math.max(0, previstoHorario - trabalhado);
      const abonado = !abono ? 0 : Math.min(faltou, abonoDiaInteiro ? previstoHorario : abono.minutos);
      const previsto = previstoHorario - abonado;
      let saldo = contaNoSaldo ? trabalhado - previsto : 0;
      // Tolerância diária: pequenas variações não viram extra nem desconto
      if (previsto > 0 && lista.length > 0 && !impar && Math.abs(saldo) <= TOLERANCIA_DIARIA) saldo = 0;

      const ocorrencias = [];
      if (abono && (horario.trabalha && !folga)) {
        const hh = Math.floor((abono.minutos ?? 0) / 60);
        const mm = (abono.minutos ?? 0) % 60;
        const h = abono.minutos == null ? '' : ` (${hh ? `${hh}h` : ''}${mm ? `${String(mm).padStart(hh ? 2 : 1, '0')}${hh ? '' : ' min'}` : ''})`;
        ocorrencias.push({ texto: `${abono.rotulo}${h}`, tipo: 'justificado' });
      }
      if (folga && !lista.length) ocorrencias.push({ texto: 'Folga', tipo: 'folga' });
      if (!horario.trabalha && !lista.length) ocorrencias.push({ texto: 'Descanso', tipo: 'neutra' });
      if (impar) {
        ocorrencias.push(dia === hoje
          ? { texto: 'Em andamento', tipo: 'info' }
          : { texto: 'Marcação ímpar', tipo: 'alerta' });
      }
      if (diaDeTrabalho && !lista.length) {
        ocorrencias.push(dia === hoje
          ? { texto: 'Sem marcação', tipo: 'neutra' }
          : { texto: 'Falta', tipo: 'erro' });
      }
      if (lista.length && folga) ocorrencias.push({ texto: 'Trabalho na folga', tipo: 'alerta' });
      else if (lista.length && !horario.trabalha) ocorrencias.push({ texto: `Trabalho no ${horario.nome.toLowerCase()}`, tipo: 'alerta' });

      let atraso = 0;
      if (diaDeTrabalho && !abono && lista.length && horario.entrada) {
        const diff = hhmmParaMin(lista[0].hora) - hhmmParaMin(horario.entrada);
        if (diff > TOLERANCIA_ATRASO) {
          atraso = diff;
          ocorrencias.push({ texto: `Atraso de ${diff} min`, tipo: 'alerta' });
        }
      }

      if (ocorrencias.some((o) => o.texto === 'Falta')) totais.faltas += 1;
      if (folga) totais.folgas += 1;
      if (abono && horario.trabalha && !folga) totais.justificados += 1;
      totais.abonado += abonado;
      if (atraso) totais.atrasos += 1;
      if (ocorrencias.some((o) => o.texto === 'Marcação ímpar')) totais.inconsistencias += 1;
      totais.foraDoLocal += lista.filter((m) => m.dentro_local === false).length;

      totais.trabalhado += trabalhado;
      totais.previsto += previsto;
      totais.saldo += saldo;
      if (saldo > 0) totais.extras += saldo;
      if (saldo < 0) totais.devidas += -saldo;

      dias.push({
        data: dia,
        diaSemana: diaDaSemana(dia),
        horario: diaDeTrabalho ? { entrada: horario.entrada, saida: horario.saida } : null,
        folga,
        diaDeTrabalho,
        marcacoes: lista.map(formatarMarcacao),
        trabalhado,
        previsto,
        saldo,
        atraso,
        abonado,
        ocorrencias,
      });
    }
  }

  return {
    funcionario: {
      id: funcionario.id,
      nome: funcionario.nome,
      matricula: funcionario.matricula,
      cargo: funcionario.cargo,
    },
    periodo: { inicio, fim },
    dias,
    totais,
  };
}

// CSV separado por ";" com BOM, para abrir direto no Excel em português
export function espelhoParaCsv(espelho) {
  const maxMarc = Math.max(4, ...espelho.dias.map((d) => d.marcacoes.length));
  const cab = ['Data', 'Dia'];
  for (let i = 0; i < maxMarc; i++) cab.push(rotuloTipo(i));
  cab.push('Trabalhado', 'Previsto', 'Saldo', 'Ocorrência');

  const esc = (v) => {
    const s = String(v ?? '');
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const dataBR = (iso) => iso.split('-').reverse().join('/');

  const linhas = [
    ['Pontely — Espelho de ponto'],
    [`Funcionário: ${espelho.funcionario.nome}`],
    [`Matrícula: ${espelho.funcionario.matricula || '-'}`],
    [`Período: ${dataBR(espelho.periodo.inicio)} a ${dataBR(espelho.periodo.fim)}`],
    [],
    cab,
  ];

  for (const d of espelho.dias) {
    const marc = [];
    for (let i = 0; i < maxMarc; i++) {
      const m = d.marcacoes[i];
      const marcas = [];
      if (m?.origem === 'AJUSTE') marcas.push('aj');
      if (m?.localizacao?.dentro === false) marcas.push('fora');
      marc.push(m ? `${m.hora}${marcas.length ? ` (${marcas.join(', ')})` : ''}` : '');
    }
    linhas.push([
      dataBR(d.data),
      d.diaSemana,
      ...marc,
      formatarMinutos(d.trabalhado),
      formatarMinutos(d.previsto),
      formatarMinutos(d.saldo),
      d.ocorrencias.map((o) => o.texto).join(' / '),
    ]);
  }

  const t = espelho.totais;
  linhas.push([]);
  linhas.push(['Total trabalhado', formatarMinutos(t.trabalhado)]);
  linhas.push(['Total previsto', formatarMinutos(t.previsto)]);
  linhas.push(['Horas extras', formatarMinutos(t.extras)]);
  linhas.push(['Horas devidas', formatarMinutos(t.devidas)]);
  linhas.push(['Saldo (banco de horas)', formatarMinutos(t.saldo)]);
  linhas.push(['Faltas', t.faltas]);
  linhas.push(['Folgas', t.folgas]);
  linhas.push(['Atrasos', t.atrasos]);
  linhas.push(['Dias justificados', t.justificados]);
  linhas.push(['Horas abonadas', formatarMinutos(t.abonado)]);
  linhas.push(['Marcações fora do local', t.foraDoLocal]);
  linhas.push([]);
  linhas.push(['Legenda: (aj) = incluída por ajuste; (fora) = registrada fora do local de trabalho']);

  return '﻿' + linhas.map((l) => l.map(esc).join(';')).join('\r\n');
}
