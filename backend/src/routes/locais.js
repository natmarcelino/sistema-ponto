import { Router } from 'express';
import { query } from '../db.js';
import { autenticar, apenasAdmin } from '../middleware/auth.js';
import { HttpError, h } from '../utils/http.js';

const router = Router();
router.use(autenticar, apenasAdmin);

function validar(d) {
  const erros = [];
  if (!String(d.nome || '').trim()) erros.push('Informe o nome do local.');
  const lat = Number(d.latitude);
  const lng = Number(d.longitude);
  if (d.latitude == null || !Number.isFinite(lat) || lat < -90 || lat > 90) erros.push('Latitude inválida.');
  if (d.longitude == null || !Number.isFinite(lng) || lng < -180 || lng > 180) erros.push('Longitude inválida.');
  const raio = Number(d.raio_metros);
  if (!Number.isInteger(raio) || raio < 20 || raio > 5000) erros.push('O raio deve ficar entre 20 e 5000 metros.');
  if (erros.length) throw new HttpError(400, erros.join(' '));
  return { nome: d.nome.trim(), latitude: lat, longitude: lng, raio_metros: raio, ativo: d.ativo !== false };
}

router.get('/', h(async (req, res) => {
  const { rows } = await query(
    `SELECT l.*, (SELECT COUNT(*)::int FROM registros r WHERE r.local_id = l.id) AS marcacoes
       FROM locais l ORDER BY l.ativo DESC, l.nome`
  );
  res.json(rows);
}));

router.post('/', h(async (req, res) => {
  const d = validar(req.body || {});
  const { rows } = await query(
    `INSERT INTO locais (nome, latitude, longitude, raio_metros, ativo)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [d.nome, d.latitude, d.longitude, d.raio_metros, d.ativo]
  );
  res.status(201).json(rows[0]);
}));

router.put('/:id', h(async (req, res) => {
  const d = validar(req.body || {});
  const { rows } = await query(
    `UPDATE locais SET nome = $1, latitude = $2, longitude = $3, raio_metros = $4, ativo = $5
      WHERE id = $6 RETURNING *`,
    [d.nome, d.latitude, d.longitude, d.raio_metros, d.ativo, Number(req.params.id)]
  );
  if (!rows[0]) throw new HttpError(404, 'Local não encontrado.');
  res.json(rows[0]);
}));

export default router;
