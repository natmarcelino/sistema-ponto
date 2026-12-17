-- Pontely — sistema de ponto eletrônico
-- Estrutura do banco (PostgreSQL). Pode rodar de novo com segurança:
-- "npm run db:setup" também atualiza bancos criados em versões anteriores.

CREATE TABLE IF NOT EXISTS funcionarios (
  id               SERIAL PRIMARY KEY,
  nome             VARCHAR(120) NOT NULL,
  email            VARCHAR(160) NOT NULL UNIQUE,
  matricula        VARCHAR(30) UNIQUE,
  cargo            VARCHAR(80),
  senha_hash       TEXT NOT NULL,
  perfil           VARCHAR(12) NOT NULL DEFAULT 'FUNCIONARIO'
                   CHECK (perfil IN ('ADMIN', 'GERENTE', 'FUNCIONARIO')),
  jornada_minutos  INTEGER NOT NULL DEFAULT 480
                   CHECK (jornada_minutos BETWEEN 0 AND 720),
  ativo            BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Locais de trabalho (cerca virtual): um ponto no mapa + raio permitido
CREATE TABLE IF NOT EXISTS locais (
  id           SERIAL PRIMARY KEY,
  nome         VARCHAR(100) NOT NULL,
  latitude     DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude    DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  raio_metros  INTEGER NOT NULL DEFAULT 200 CHECK (raio_metros BETWEEN 20 AND 5000),
  ativo        BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Cada linha é uma marcação. Marcações nunca são apagadas:
-- correções entram como AJUSTE (com justificativa) e marcações erradas
-- são "desconsideradas" (com motivo), mantendo o histórico completo.
-- O id funciona como NSR (Número Sequencial de Registro).
CREATE TABLE IF NOT EXISTS registros (
  id                      SERIAL PRIMARY KEY,
  funcionario_id          INTEGER NOT NULL REFERENCES funcionarios(id),
  data_hora               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  origem                  VARCHAR(10) NOT NULL DEFAULT 'APP'
                          CHECK (origem IN ('APP', 'AJUSTE')),
  justificativa           TEXT,
  ajustado_por            INTEGER REFERENCES funcionarios(id),
  desconsiderado          BOOLEAN NOT NULL DEFAULT FALSE,
  motivo_desconsideracao  TEXT,
  desconsiderado_por      INTEGER REFERENCES funcionarios(id),
  desconsiderado_em       TIMESTAMPTZ,
  ip                      VARCHAR(60),
  criado_em               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Localização da marcação (só é capturada no momento da batida)
ALTER TABLE registros ADD COLUMN IF NOT EXISTS latitude         DOUBLE PRECISION;
ALTER TABLE registros ADD COLUMN IF NOT EXISTS longitude        DOUBLE PRECISION;
ALTER TABLE registros ADD COLUMN IF NOT EXISTS precisao_metros  INTEGER;
ALTER TABLE registros ADD COLUMN IF NOT EXISTS local_id         INTEGER REFERENCES locais(id);
ALTER TABLE registros ADD COLUMN IF NOT EXISTS distancia_metros INTEGER;
ALTER TABLE registros ADD COLUMN IF NOT EXISTS dentro_local     BOOLEAN;

CREATE INDEX IF NOT EXISTS idx_registros_funcionario_data
  ON registros (funcionario_id, data_hora);

-- Horário de trabalho da empresa por dia da semana (0 = domingo ... 6 = sábado)
CREATE TABLE IF NOT EXISTS horarios (
  dia_semana         SMALLINT PRIMARY KEY CHECK (dia_semana BETWEEN 0 AND 6),
  trabalha           BOOLEAN NOT NULL DEFAULT TRUE,
  entrada            TIME,
  saida              TIME,
  intervalo_minutos  INTEGER NOT NULL DEFAULT 0 CHECK (intervalo_minutos BETWEEN 0 AND 240)
);

-- Padrão: seg a sex 08:30-18:00 (1h de intervalo), sábado 08:00-14:00, domingo folga
INSERT INTO horarios (dia_semana, trabalha, entrada, saida, intervalo_minutos) VALUES
  (0, FALSE, NULL,    NULL,    0),
  (1, TRUE,  '08:30', '18:00', 60),
  (2, TRUE,  '08:30', '18:00', 60),
  (3, TRUE,  '08:30', '18:00', 60),
  (4, TRUE,  '08:30', '18:00', 60),
  (5, TRUE,  '08:30', '18:00', 60),
  (6, TRUE,  '08:00', '14:00', 0)
ON CONFLICT (dia_semana) DO NOTHING;

-- Folga semanal de cada funcionário, definida pelo administrador na escala
CREATE TABLE IF NOT EXISTS folgas (
  id              SERIAL PRIMARY KEY,
  funcionario_id  INTEGER NOT NULL REFERENCES funcionarios(id),
  data            DATE NOT NULL,
  criado_por      INTEGER REFERENCES funcionarios(id),
  criado_em       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (funcionario_id, data)
);

-- ---------- Lojas (v2) ----------
-- Cada funcionário pode ficar ligado a uma loja (um dos locais cadastrados).
-- Perfis: ADMIN = administrador geral (todas as lojas), GERENTE = só a própria loja, FUNCIONARIO.
ALTER TABLE funcionarios ADD COLUMN IF NOT EXISTS loja_id INTEGER REFERENCES locais(id);
ALTER TABLE funcionarios DROP CONSTRAINT IF EXISTS funcionarios_perfil_check;
ALTER TABLE funcionarios ADD CONSTRAINT funcionarios_perfil_check
  CHECK (perfil IN ('ADMIN', 'GERENTE', 'FUNCIONARIO'));
CREATE INDEX IF NOT EXISTS idx_funcionarios_loja ON funcionarios (loja_id);

-- ---------- Justificativas / atestados (v3) ----------
-- Enviadas pelo funcionário (ficam PENDENTES) ou lançadas pela gestão (já APROVADAS).
-- Só as APROVADAS abonam: minutos NULL = dia inteiro; senão abona só aquela quantidade por dia.
CREATE TABLE IF NOT EXISTS justificativas (
  id              SERIAL PRIMARY KEY,
  funcionario_id  INTEGER NOT NULL REFERENCES funcionarios(id),
  tipo            VARCHAR(20) NOT NULL
                  CHECK (tipo IN ('ATESTADO', 'DECLARACAO', 'FALTA_JUSTIFICADA', 'FERIAS', 'LICENCA', 'OUTRO')),
  data_inicio     DATE NOT NULL,
  data_fim        DATE NOT NULL,
  minutos         INTEGER CHECK (minutos IS NULL OR minutos BETWEEN 1 AND 720),
  observacao      TEXT,
  status          VARCHAR(10) NOT NULL DEFAULT 'PENDENTE'
                  CHECK (status IN ('PENDENTE', 'APROVADO', 'RECUSADO')),
  motivo_recusa   TEXT,
  arquivo         BYTEA,
  arquivo_nome    TEXT,
  arquivo_tipo    TEXT,
  criado_por      INTEGER REFERENCES funcionarios(id),
  criado_em       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  analisado_por   INTEGER REFERENCES funcionarios(id),
  analisado_em    TIMESTAMPTZ,
  CHECK (data_fim >= data_inicio)
);

CREATE INDEX IF NOT EXISTS idx_justificativas_func_periodo
  ON justificativas (funcionario_id, data_inicio, data_fim);
CREATE INDEX IF NOT EXISTS idx_justificativas_status ON justificativas (status);

-- ---------- Contas que não registram ponto (v4) ----------
-- Ex.: o administrador geral do sistema. Não aparecem no painel, na escala nem levam falta.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name = 'funcionarios' AND column_name = 'bate_ponto') THEN
    ALTER TABLE funcionarios ADD COLUMN bate_ponto BOOLEAN NOT NULL DEFAULT TRUE;
    -- A conta criada na instalação é só de administração
    UPDATE funcionarios SET bate_ponto = FALSE
     WHERE perfil = 'ADMIN' AND cargo = 'Administrador do sistema';
  END IF;
END $$;

-- ---------- Atestado de horas (v5) ----------
-- Guarda o horário que consta no atestado (ex.: das 14:00 às 16:00); minutos = duração
ALTER TABLE justificativas ADD COLUMN IF NOT EXISTS hora_inicio TIME;
ALTER TABLE justificativas ADD COLUMN IF NOT EXISTS hora_fim TIME;

-- ---------- Exclusão de funcionários (v6) ----------
-- Quem tem histórico não é apagado: sai das listas e perde o acesso, mas as batidas ficam guardadas.
ALTER TABLE funcionarios ADD COLUMN IF NOT EXISTS excluido_em TIMESTAMPTZ;
