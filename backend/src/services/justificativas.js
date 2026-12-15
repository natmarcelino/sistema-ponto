import { query } from '../db.js';
import { diasEntre } from '../utils/horas.js';

export const TIPOS = {
  ATESTADO: 'Atestado médico',
  DECLARACAO: 'Declaração de comparecimento',
  FALTA_JUSTIFICADA: 'Falta justificada',
  FERIAS: 'Férias',
  LICENCA: 'Licença',
  OUTRO: 'Outro',
};

export const ROTULO_CURTO = {
  ATESTADO: 'Atestado',
  DECLARACAO: 'Declaração',
  FALTA_JUSTIFICADA: 'Falta justificada',
  FERIAS: 'Férias',
  LICENCA: 'Licença',
  OUTRO: 'Justificado',
};

// Mapa dia -> abono aprovado: { tipo, rotulo, minutos (null = dia inteiro) }
export async function abonosAprovados(funcionarioId, inicio, fim) {
  const { rows } = await query(
    `SELECT tipo, minutos,
            to_char(GREATEST(data_inicio, $2::date), 'YYYY-MM-DD') AS ini,
            to_char(LEAST(data_fim, $3::date), 'YYYY-MM-DD') AS fim
       FROM justificativas
      WHERE funcionario_id = $1 AND status = 'APROVADO'
        AND data_inicio <= $3::date AND data_fim >= $2::date
      ORDER BY minutos NULLS FIRST, id`,
    [funcionarioId, inicio, fim]
  );
  const mapa = new Map();
  for (const r of rows) {
    for (const dia of diasEntre(r.ini, r.fim)) {
      const atual = mapa.get(dia);
      if (!atual) {
        mapa.set(dia, { tipo: r.tipo, rotulo: ROTULO_CURTO[r.tipo], minutos: r.minutos });
      } else if (atual.minutos != null) {
        // Dia inteiro prevalece; horas de abonos diferentes se somam
        atual.minutos = r.minutos == null ? null : atual.minutos + r.minutos;
      }
    }
  }
  return mapa;
}
