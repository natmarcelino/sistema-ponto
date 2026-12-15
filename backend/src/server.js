import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { migrar } from './migrar.js';
import authRoutes from './routes/auth.js';
import pontoRoutes from './routes/ponto.js';
import funcionariosRoutes from './routes/funcionarios.js';
import registrosRoutes from './routes/registros.js';
import relatoriosRoutes from './routes/relatorios.js';
import locaisRoutes from './routes/locais.js';
import escalaRoutes from './routes/escala.js';
import justificativasRoutes from './routes/justificativas.js';

if (!process.env.JWT_SECRET) {
  console.error('Defina JWT_SECRET nas variáveis de ambiente (arquivo .env em desenvolvimento).');
  process.exit(1);
}

const app = express();
app.set('trust proxy', 1);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        // blob: permite mostrar a foto do atestado baixada pelo app
        'img-src': ["'self'", 'data:', 'blob:'],
        'frame-src': ["'self'", 'blob:'],
      },
    },
  })
);
// Em produção o site é servido pelo próprio servidor (mesmo endereço), então CORS só importa em desenvolvimento
if (process.env.CORS_ORIGIN) app.use(cors({ origin: process.env.CORS_ORIGIN.split(',') }));
// Atestados podem trazer anexo (foto ou PDF), então essa rota aceita corpo maior
app.use('/api/justificativas', express.json({ limit: '8mb' }), justificativasRoutes);
app.use(express.json({ limit: '100kb' }));

app.get('/api/health', (req, res) => res.json({ status: 'ok', horario: new Date().toISOString() }));

// Nome do sistema e da empresa cliente (cada instalação define EMPRESA_NOME)
app.get('/api/config', (req, res) =>
  res.json({ sistema: 'Pontely', empresa: process.env.EMPRESA_NOME || 'Poly Plast' })
);

app.use('/api/auth', authRoutes);
app.use('/api/ponto', pontoRoutes);
app.use('/api/funcionarios', funcionariosRoutes);
app.use('/api/registros', registrosRoutes);
app.use('/api/relatorios', relatoriosRoutes);
app.use('/api/locais', locaisRoutes);
app.use('/api/escala', escalaRoutes);
app.use('/api', (req, res) => res.status(404).json({ erro: 'Rota não encontrada.' }));

// ---------- Site (front-end compilado) ----------
const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/dist');
if (fs.existsSync(path.join(dist, 'index.html'))) {
  app.use(
    express.static(dist, {
      index: false,
      setHeaders(res, arquivo) {
        // Arquivos com hash no nome podem ficar em cache por muito tempo
        if (arquivo.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    })
  );
  // Qualquer outra rota abre o app (o React Router cuida da navegação)
  app.get('*', (req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(dist, 'index.html'));
  });
  console.log('• Servindo o site a partir de frontend/dist');
}

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.code === '23505') {
    return res.status(409).json({ erro: 'Já existe um cadastro com esse e-mail ou matrícula.' });
  }
  if (err.status) return res.status(err.status).json({ erro: err.message });
  console.error(err);
  res.status(500).json({ erro: 'Erro interno do servidor.' });
});

try {
  await migrar();
} catch (e) {
  console.error('Não foi possível preparar o banco de dados:', e.message);
  process.exit(1);
}

const PORT = process.env.PORT || 3333;
app.listen(PORT, () => console.log(`Pontely rodando na porta ${PORT}`));
