import jwt from 'jsonwebtoken';
import { query } from '../db.js';
import { HttpError, h } from '../utils/http.js';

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
    `SELECT id, nome, email, matricula, cargo, perfil, jornada_minutos, ativo
       FROM funcionarios WHERE id = $1`,
    [payload.sub]
  );
  if (!rows[0] || !rows[0].ativo) throw new HttpError(401, 'Usuário inativo ou inexistente.');

  req.usuario = rows[0];
  next();
});

export function apenasAdmin(req, res, next) {
  if (req.usuario?.perfil !== 'ADMIN') {
    return next(new HttpError(403, 'Acesso restrito ao administrador.'));
  }
  next();
}
