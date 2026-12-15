import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { query } from '../db.js';
import { autenticar } from '../middleware/auth.js';
import { HttpError, h, usuarioPublico } from '../utils/http.js';

const router = Router();

// Freia tentativas de senha por força bruta
const limiteLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { erro: 'Muitas tentativas de login. Tente novamente em alguns minutos.' },
});

router.post('/login', limiteLogin, h(async (req, res) => {
  const { email, senha } = req.body || {};
  if (!email || !senha) throw new HttpError(400, 'Informe e-mail e senha.');

  const { rows } = await query(
    `SELECT f.*, l.nome AS loja_nome
       FROM funcionarios f
       LEFT JOIN locais l ON l.id = f.loja_id
      WHERE lower(f.email) = lower($1)`,
    [
    String(email).trim(),
  ]);
  const u = rows[0];
  const ok = u && u.ativo && (await bcrypt.compare(String(senha), u.senha_hash));
  if (!ok) throw new HttpError(401, 'E-mail ou senha inválidos.');

  const token = jwt.sign({ sub: String(u.id), perfil: u.perfil }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '12h',
  });
  res.json({ token, usuario: usuarioPublico(u) });
}));

router.get('/me', autenticar, (req, res) => {
  res.json(req.usuario);
});

router.put('/senha', autenticar, h(async (req, res) => {
  const { senhaAtual, novaSenha } = req.body || {};
  if (!senhaAtual || !novaSenha) throw new HttpError(400, 'Informe a senha atual e a nova senha.');
  if (String(novaSenha).length < 6) throw new HttpError(400, 'A nova senha precisa ter pelo menos 6 caracteres.');

  const { rows } = await query('SELECT senha_hash FROM funcionarios WHERE id = $1', [req.usuario.id]);
  if (!(await bcrypt.compare(String(senhaAtual), rows[0].senha_hash))) {
    throw new HttpError(400, 'Senha atual incorreta.');
  }
  const hash = await bcrypt.hash(String(novaSenha), 10);
  await query('UPDATE funcionarios SET senha_hash = $1 WHERE id = $2', [hash, req.usuario.id]);
  res.json({ mensagem: 'Senha alterada com sucesso.' });
}));

export default router;
