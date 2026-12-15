// Regras de quem pode ver e gerenciar quem.
//  ADMIN    -> administrador geral: vê e gerencia todas as lojas
//  GERENTE  -> vê a equipe da própria loja e gerencia os funcionários dela
//  FUNCIONARIO -> só os próprios dados
import { query } from '../db.js';

export const ehAdmin = (u) => u?.perfil === 'ADMIN';
export const ehGestor = (u) => u?.perfil === 'ADMIN' || u?.perfil === 'GERENTE';

export async function carregarFuncionario(id) {
  const { rows } = await query(
    `SELECT id, nome, matricula, cargo, perfil, loja_id, ativo FROM funcionarios WHERE id = $1`,
    [Number(id)]
  );
  return rows[0] ?? null;
}

// Pode ver os dados (espelho, folgas) desta pessoa?
export function podeVer(u, alvo) {
  if (!alvo) return false;
  if (ehAdmin(u) || alvo.id === u.id) return true;
  return u.perfil === 'GERENTE' && u.loja_id != null && alvo.loja_id === u.loja_id;
}

// Pode alterar cadastro e batidas desta pessoa?
export function podeGerenciar(u, alvo) {
  if (!alvo) return false;
  if (ehAdmin(u)) return true;
  return u.perfil === 'GERENTE' && u.loja_id != null && alvo.loja_id === u.loja_id && alvo.perfil === 'FUNCIONARIO';
}

// Loja usada para filtrar listagens: null = todas (só o admin geral).
export function lojaDoFiltro(u, lojaPedida) {
  if (ehAdmin(u)) return lojaPedida ? Number(lojaPedida) : null;
  return u.loja_id ?? -1; // gerente sem loja não vê ninguém
}
