import { HttpError } from './http.js';

export const TZ = 'America/Sao_Paulo';

const TIPOS = ['Entrada', 'Saída p/ intervalo', 'Retorno do intervalo', 'Saída'];
const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

// Rótulo da marcação pela posição dela no dia (0 = 1ª marcação)
export function rotuloTipo(indice) {
  if (indice < TIPOS.length) return TIPOS[indice];
  return indice % 2 === 0 ? 'Entrada extra' : 'Saída extra';
}

// Soma os pares (entrada → saída) do dia, em minutos
export function calcularMinutos(datas) {
  let total = 0;
  for (let i = 0; i + 1 < datas.length; i += 2) {
    total += (datas[i + 1].getTime() - datas[i].getTime()) / 60000;
  }
  return Math.floor(total);
}

// 'YYYY-MM-DD' no fuso de São Paulo
export function diaLocal(data = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(data);
}

export function dataBR(data) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, dateStyle: 'short' }).format(data);
}

export function horaBR(data) {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: TZ,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(data);
}

export function diaDaSemana(iso) {
  return DIAS_SEMANA[new Date(`${iso}T12:00:00Z`).getUTCDay()];
}

// Segunda a sexta. (Sábados e feriados podem ser tratados depois, se a empresa precisar.)
export function eDiaUtil(iso) {
  const d = new Date(`${iso}T12:00:00Z`).getUTCDay();
  return d >= 1 && d <= 5;
}

export function* diasEntre(inicio, fim) {
  const d = new Date(`${inicio}T00:00:00Z`);
  const f = new Date(`${fim}T00:00:00Z`);
  while (d <= f) {
    yield d.toISOString().slice(0, 10);
    d.setUTCDate(d.getUTCDate() + 1);
  }
}

export function formatarMinutos(min) {
  const sinal = min < 0 ? '-' : '';
  const a = Math.abs(min);
  return `${sinal}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
}

const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;

export function validarPeriodo({ inicio, fim }) {
  if (!RE_DATA.test(inicio || '') || !RE_DATA.test(fim || '')) {
    throw new HttpError(400, 'Informe o período no formato AAAA-MM-DD.');
  }
  if (Number.isNaN(Date.parse(inicio)) || Number.isNaN(Date.parse(fim))) {
    throw new HttpError(400, 'Data inválida.');
  }
  if (inicio > fim) throw new HttpError(400, 'A data inicial é maior que a final.');
  const dias = (Date.parse(fim) - Date.parse(inicio)) / 86400000;
  if (dias > 366) throw new HttpError(400, 'O período máximo é de 1 ano.');
  return { inicio, fim };
}

export function diaSemanaNum(iso) {
  return new Date(`${iso}T12:00:00Z`).getUTCDay();
}

export function somarDias(iso, n) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Segunda-feira da semana da data informada
export function inicioDaSemana(iso) {
  const dow = diaSemanaNum(iso);
  return somarDias(iso, dow === 0 ? -6 : 1 - dow);
}

export const hhmmParaMin = (s) => {
  const [h, m] = String(s).split(':').map(Number);
  return h * 60 + m;
};
