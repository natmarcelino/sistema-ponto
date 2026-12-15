import jwt from 'jsonwebtoken';
import { query } from '../db.js';
import { HttpError, h } from '../utils/http.js';
import { ehAdmin, ehGestor } from '../services/acesso.js';

export const autenticar = h(async (req, res, next) => {
  const [tipo, token] = (req.headers.authorization || '').split(' ');
  if (tipo !== 'Bearer' || !token) throw new HttpError(401, 'Faça login para continuar.');

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    throw new HttpError(401, 'Sessão expirada. Faça login novamente.');
  }

  const { rows } = await query(
    `SELECT f.id, f.nome, f.email, f.matricula, f.cargo, f.perfil, f.jornada_minutos, f.ativo, f.bate_ponto,
            f.loja_id, l.nome AS loja_nome
       FROM funcionarios f
       LEFT JOIN locais l ON l.id = f.loja_id
      WHERE f.id = $1`,
    [payload.sub]
  );
  if (!rows[0] || !rows[0].ativo) throw new HttpError(401, 'Usuário inativo ou inexistente.');

  req.usuario = rows[0];
  next();
});

// Só o administrador geral
export function apenasAdmin(req, res, next) {
  if (!ehAdmin(req.usuario)) return next(new HttpError(403, 'Acesso restrito ao administrador geral.'));
  next();
}

// Administrador geral ou gerente de loja
export function apenasGestor(req, res, next) {
  if (!ehGestor(req.usuario)) return next(new HttpError(403, 'Acesso restrito à gestão.'));
  next();
}
