import { query } from '../db.js';
import { diaSemanaNum, hhmmParaMin } from '../utils/horas.js';

// Tolerância diária (CLT art. 58, § 1º): variações de até 10 min no dia não contam como extra nem desconto
export const TOLERANCIA_DIARIA = Number(process.env.TOLERANCIA_DIARIA_MIN ?? 10);
// Atraso só é apontado quando passa desta tolerância na entrada
export const TOLERANCIA_ATRASO = Number(process.env.TOLERANCIA_ATRASO_MIN ?? 5);

export const NOMES_DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

function montar(row) {
  const entrada = row.entrada ? row.entrada.slice(0, 5) : null;
  const saida = row.saida ? row.saida.slice(0, 5) : null;
  const previsto =
    row.trabalha && entrada && saida ? Math.max(0, hhmmParaMin(saida) - hhmmParaMin(entrada) - row.intervalo_minutos) : 0;
  return {
    dia_semana: row.dia_semana,
    nome: NOMES_DIAS[row.dia_semana],
    trabalha: row.trabalha,
    entrada,
    saida,
    intervalo_minutos: row.intervalo_minutos,
    previsto,
  };
}

// Array indexado pelo dia da semana (0 = domingo)
export async function carregarHorarios() {
  const { rows } = await query('SELECT * FROM horarios ORDER BY dia_semana');
  const lista = Array.from({ length: 7 }, (_, i) => montar({ dia_semana: i, trabalha: false, intervalo_minutos: 0 }));
  for (const r of rows) lista[r.dia_semana] = montar(r);
  return lista;
}

export async function carregarFolgas(funcionarioId, inicio, fim) {
  const { rows } = await query(
    `SELECT to_char(data, 'YYYY-MM-DD') AS data FROM folgas
      WHERE funcionario_id = $1 AND data BETWEEN $2::date AND $3::date`,
    [funcionarioId, inicio, fim]
  );
  return new Set(rows.map((r) => r.data));
}

export async function proximaFolga(funcionarioId, aPartirDe) {
  const { rows } = await query(
    `SELECT to_char(data, 'YYYY-MM-DD') AS data FROM folgas
      WHERE funcionario_id = $1 AND data >= $2::date ORDER BY data LIMIT 1`,
    [funcionarioId, aPartirDe]
  );
  return rows[0]?.data ?? null;
}

export function horarioDoDia(horarios, iso) {
  return horarios[diaSemanaNum(iso)];
}
