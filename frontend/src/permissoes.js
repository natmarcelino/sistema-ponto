// Mesmas regras do servidor (o servidor é quem garante; aqui só decide o que mostrar)
export const ehAdmin = (u) => u?.perfil === 'ADMIN';
export const ehGestor = (u) => u?.perfil === 'ADMIN' || u?.perfil === 'GERENTE';

export function podeGerenciar(u, alvo) {
  if (!alvo) return false;
  if (ehAdmin(u)) return true;
  return u?.perfil === 'GERENTE' && u.loja_id != null && alvo.loja_id === u.loja_id && alvo.perfil === 'FUNCIONARIO';
}

export const NOMES_PERFIL = {
  ADMIN: 'Administrador geral',
  GERENTE: 'Gerente da loja',
  FUNCIONARIO: 'Funcionário',
};
