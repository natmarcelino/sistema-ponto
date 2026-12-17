# Pontely

Sistema de ponto eletrônico. Cliente desta instalação: **Poly Plast** (definido em `EMPRESA_NOME`).

Registro de ponto pelo celular com **React (Vite)**, **Node.js/Express** e **PostgreSQL**.

## Funcionalidades

**Funcionário**
- Bate o ponto com um clique: o sistema identifica sozinho se é *Entrada*, *Saída p/ intervalo*, *Retorno do intervalo* ou *Saída*
- O horário gravado é o do **servidor** (o funcionário não consegue escolher a hora)
- Recebe um **comprovante** a cada marcação (com NSR — número sequencial do registro), que pode ser impresso
- Acompanha as horas do dia com uma barra de progresso
- Consulta o próprio **espelho de ponto** por período, com banco de horas, e exporta em CSV ou imprime
- Altera a própria senha

**Atestados e justificativas**
- O funcionário envia pelo celular (aba *Atestados*): tipo, **dia inteiro** (um ou vários dias) ou **algumas horas** ("das 14:00 às 16:00", como vem no atestado), observação e foto/PDF (a foto é reduzida antes de enviar)
- O gestor recebe o aviso no painel, vê o anexo e **aprova** ou **recusa** com motivo; dá para retirar um abono depois
- A gestão também pode **lançar direto** (já aprovado) — pela tela *Justificativas* ou pelo botão *Justificar* nos dias de falta/atraso do espelho
- Tipos: atestado médico, declaração de comparecimento, falta justificada, férias, licença e outro
- Aprovado, o abono cobre o que faltou no dia (nunca vira hora extra): sem falta, sem atraso e sem horas devidas no banco

**Empresa cliente e contas de administração**
- O nome da empresa exibido no sistema vem da variável `EMPRESA_NOME` (ex.: `Poly Plast`): para outro cliente, basta outra instalação com outro nome e outro banco
- Contas marcadas como *não registra ponto* (como o administrador do sistema) não batem ponto, não aparecem no painel, na escala nem nos espelhos e entram direto no Painel

**Perfis de acesso**
- **Administrador geral:** vê e gerencia todas as lojas, cadastra lojas, gerentes e o horário da empresa
- **Gerente da loja:** vê painel, espelhos e escala só da equipe da loja dele, e cadastra/edita os funcionários dela (não altera horário, lojas nem outros gerentes)
- **Funcionário:** bate o ponto e vê apenas os próprios dados
- Cada funcionário pode ser ligado a uma loja e passa a bater ponto só dentro do raio dela; sem loja definida, vale qualquer loja

**Administrador / RH**
- Painel: quem está trabalhando agora, quem não registrou e o resumo do mês de todos
- Cadastro de funcionários (nome, e-mail de login, matrícula, cargo, jornada diária, perfil)
- Espelho de qualquer funcionário, com:
  - **Ajuste**: inclui marcação esquecida, com justificativa obrigatória
  - **Desconsiderar**: tira uma marcação errada do cálculo, com motivo obrigatório
- Exportação do espelho em CSV (abre direto no Excel) e impressão

**Localização (cerca virtual)**
- Cada batida grava latitude, longitude e precisão do GPS do aparelho (só no momento da batida, sem rastreamento contínuo)
- O RH cadastra os **locais de trabalho** em *Locais* (coordenadas + raio), colando do Google Maps ou usando o GPS do celular no local
- O sistema calcula a distância até o local mais próximo e marca a batida como **dentro** ou **fora do local**; a precisão do GPS entra como folga de até 100 m
- Marcações fora do local aparecem com borda vermelha no espelho, com contador no painel e `(fora)` no CSV; o 📍 abre a posição no Google Maps
- Configuração no `.env` da API:
  - `EXIGIR_LOCALIZACAO=true` → sem permissão de localização, o ponto não é registrado
  - `BLOQUEAR_FORA_DO_LOCAL=false` → fora da cerca, registra e sinaliza (padrão). Com `true`, recusa a batida

**Jornada e escala de folgas**
- Horário da empresa configurável em *Escala* (padrão já cadastrado):
  - Segunda a sexta: 08:30 às 18:00, com 1h de intervalo (8h30)
  - Sábado: 08:00 às 14:00 (6h)
  - Domingo: descanso para todos
- **Uma folga por semana** para cada funcionário, marcada pelo administrador numa grade semanal (clicar em outro dia troca a folga; botão para repetir a escala da semana anterior)
- O funcionário vê o horário do dia, a próxima folga e um aviso quando está de folga

**Regras de cálculo**
- Horas trabalhadas = soma dos pares (entrada → saída) do dia
- Previsto do dia = horário do dia da semana; na folga e no domingo o previsto é zero (o que for trabalhado vira extra)
- Saldo do dia = trabalhado − previsto → soma no **banco de horas**
- Tolerância de 10 min por dia (`TOLERANCIA_DIARIA_MIN`): variações pequenas não viram extra nem desconto
- Atraso apontado quando a entrada passa 5 min do horário (`TOLERANCIA_ATRASO_MIN`)
- Ocorrências: *Falta*, *Folga*, *Descanso*, *Atraso*, *Marcação ímpar*, *Em andamento*, *Trabalho na folga / no domingo*
- Fuso horário fixo em `America/Sao_Paulo`

**Segurança e auditoria**
- Senhas com bcrypt, autenticação com JWT, limite de tentativas de login, Helmet
- Marcações **nunca são apagadas**: ajustes ficam marcados como `AJUSTE` (com quem fez e por quê) e marcações removidas ficam como `desconsiderado` (com motivo, responsável e data)
- Funcionário só vê os próprios dados; rotas de gestão exigem perfil ADMIN
- Funcionário afastado pode ser **desativado** (perde o acesso, mas continua nas listas)
- **Excluir** funcionário: sem histórico, é apagado; com batidas ou atestados, sai das listas e perde o acesso, mas os registros ficam guardados (e-mail e matrícula ficam livres para reuso)

## Como rodar

Pré-requisitos: **Node.js 18.18+** e **Docker** (ou um PostgreSQL já instalado).

```bash
# Rodar no seu computador (desenvolvimento)

# 1. Banco de dados
docker compose up -d

# 2. API
cd backend
cp .env.example .env        # ajuste JWT_SECRET e a senha do admin
npm install
npm run db:setup            # cria as tabelas e o administrador (o servidor também faz isso ao iniciar)
npm run dev                 # http://localhost:3333

# 3. Front-end (em outro terminal)
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

Entre com o admin definido no `.env` (padrão `admin@empresa.com.br` / `Admin@123`) e **troque a senha** em *Minha conta*.

## Estrutura

```
sistema-ponto/
├── package.json             # build/start usados no Render
├── render.yaml              # Blueprint do Render (banco + serviço)
├── docker-compose.yml
├── backend/
│   └── src/
│       ├── server.js            # Express + rotas + tratamento de erros
│       ├── db.js                # Pool do PostgreSQL
│       ├── schema.sql           # Tabelas funcionarios e registros
│       ├── setup.js             # npm run db:setup
│       ├── middleware/auth.js   # JWT e permissão de admin
│       ├── routes/
│       │   ├── auth.js          # login, /me, troca de senha
│       │   ├── ponto.js         # bater ponto, situação de hoje
│       │   ├── funcionarios.js  # CRUD (admin)
│       │   ├── registros.js     # ajustes e desconsiderações (admin)
│       │   ├── locais.js        # locais de trabalho / cerca virtual (admin)
│       │   ├── escala.js        # horário da empresa e folgas semanais
│       │   ├── justificativas.js # atestados, férias, abonos
│       │   └── relatorios.js    # espelho, CSV, resumo, presença
│       ├── services/espelho.js  # cálculo de horas e banco de horas
│       ├── services/jornada.js  # horários, folgas e tolerâncias
│       └── utils/               # datas/fuso, geolocalização, erros HTTP
└── frontend/
    └── src/
        ├── api.js, auth.jsx, App.jsx
        ├── components/          # Layout, Modal, Espelho
        └── pages/               # Login, BaterPonto, MeuEspelho, MinhaConta, admin/*
```

## Endpoints da API

| Método | Rota | Acesso | Descrição |
|---|---|---|---|
| POST | `/api/auth/login` | público | Login (e-mail + senha) → token |
| GET | `/api/auth/me` | logado | Dados do usuário |
| PUT | `/api/auth/senha` | logado | Trocar a própria senha |
| POST | `/api/ponto/bater` | logado | Registrar marcação `{ latitude, longitude, precisao }` → comprovante |
| GET | `/api/ponto/hoje` | logado | Marcações e horas de hoje |
| GET | `/api/relatorios/espelho?inicio&fim[&funcionario_id]` | logado* | Espelho de ponto |
| GET | `/api/relatorios/espelho.csv?...` | logado* | Espelho em CSV |
| GET | `/api/relatorios/resumo?inicio&fim` | admin | Totais de todos os ativos |
| GET | `/api/relatorios/presenca` | admin | Situação de hoje |
| GET/POST | `/api/funcionarios` | gestão* | Listar / cadastrar |
| PUT | `/api/funcionarios/:id` | admin | Editar / desativar |
| POST | `/api/registros/ajuste` | admin | Incluir marcação com justificativa |
| PATCH | `/api/registros/:id/desconsiderar` | admin | Desconsiderar marcação com motivo |
| GET | `/api/registros/desconsiderados?funcionario_id` | admin | Histórico de desconsiderações |
| GET/PUT | `/api/escala/horarios` | logado / admin | Ver / alterar o horário da empresa |
| GET/PUT | `/api/escala/folgas?semana` | admin | Ver / definir a folga da semana |
| GET/POST | `/api/justificativas` | logado | Listar / enviar atestado (gestão lança já aprovado) |
| PATCH | `/api/justificativas/:id/status` | gestão | Aprovar ou recusar |
| GET | `/api/justificativas/:id/arquivo` | logado* | Anexo do atestado |
| GET/POST | `/api/locais` | admin | Listar / cadastrar locais de trabalho |
| PUT | `/api/locais/:id` | admin | Editar / desativar local |

\* Funcionário comum só acessa o próprio espelho.

## Publicação no Render

Em produção, o próprio servidor Node entrega o site (pasta `frontend/dist`) e a API em **um único endereço**. As tabelas e o administrador são criados automaticamente quando o serviço sobe.

### Opção 1 — Blueprint (recomendado, cria tudo de uma vez)

1. Suba este projeto para um repositório no GitHub.
2. No Render: **New → Blueprint** e escolha o repositório. O Render lê o `render.yaml` e cria:
   - o banco **ponto-db** (PostgreSQL);
   - o serviço web **ponto-polyplast**, já ligado ao banco e com `JWT_SECRET` gerado automaticamente.
3. Ele vai pedir `ADMIN_NOME`, `ADMIN_EMAIL` e `ADMIN_SENHA`: é o seu login de administrador.
4. Clique em **Apply** e aguarde o primeiro deploy (alguns minutos).
5. Abra a URL `https://ponto-polyplast.onrender.com` (ou a que o Render mostrar), entre com o admin e troque a senha em *Minha conta*.

### Opção 2 — Manual

1. **New → Postgres** (copie a *Internal Database URL*).
2. **New → Web Service** → escolha o repositório:
   - Build Command: `npm run build`
   - Start Command: `npm start`
   - Variáveis: `DATABASE_URL` (a URL interna), `JWT_SECRET` (texto grande e aleatório), `ADMIN_NOME`, `ADMIN_EMAIL`, `ADMIN_SENHA`, `NODE_VERSION=22`

### Atenção ao plano gratuito

- O **banco gratuito expira 30 dias após ser criado** (depois disso há 14 dias para migrar para um plano pago antes de os dados serem apagados). Para usar de verdade, com registros de ponto que precisam ser guardados, use um plano pago no banco.
- O **serviço gratuito "dorme" após 15 minutos sem acesso** e leva cerca de 1 minuto para acordar. Para o ponto, isso significa a primeira batida do dia demorando. O plano pago não tem isso.
- Para testar e mostrar o sistema, o gratuito serve bem.

### Atualizar o sistema

Cada `git push` na branch `main` dispara um novo deploy automático.

## Localização: cuidados importantes

- **HTTPS é obrigatório**: os navegadores só liberam o GPS em sites `https://` (ou em `localhost`, durante o desenvolvimento). Render, Railway e similares já entregam HTTPS.
- **Celular é bem mais preciso que computador**: no PC a posição costuma vir pela rede/Wi-Fi, com erro de centenas de metros. Se o ponto for batido em um computador fixo da portaria, considere um raio maior.
- **Galpões atrapalham o GPS**: por isso existe a folga baseada na precisão informada pelo aparelho.
- **LGPD**: localização é dado pessoal. Informe os funcionários (finalidade: comprovar o local da marcação), registre isso na política interna e restrinja o acesso aos administradores, como o sistema já faz.
- **Bloqueio**: antes de ligar `BLOQUEAR_FORA_DO_LOCAL=true`, alinhe com o RH/jurídico — recusar a marcação pode ser problemático em trabalho externo, visitas a clientes ou falha de GPS. O padrão (registrar e sinalizar) é o mais seguro.

## Antes de usar como ponto oficial

A Portaria MTP nº 671/2021 regula o ponto eletrônico. Um sistema próprio usado como controle **oficial** de jornada se encaixa como REP-P e precisa cumprir requisitos que este projeto **ainda não implementa**, entre eles: registro do programa no INPI, geração do AFD (Arquivo Fonte de Dados) e do AEJ (Arquivo Eletrônico de Jornada) no leiaute oficial, assinatura eletrônica dos arquivos e do comprovante, e alta disponibilidade. Como está, o sistema serve bem para **controle interno, conferência e piloto**; para substituir o ponto oficial, valide com o RH/jurídico da empresa.

## Próximos passos sugeridos

- Cadastro de feriados
- Horários diferentes por funcionário ou setor (turnos, 12x36, noturno)
- Solicitação de ajuste pelo próprio funcionário, com aprovação do gestor
- Geração do AFD/AEJ no leiaute da Portaria 671
- Vincular funcionários a locais específicos (ex.: cada um só pode bater no seu setor/filial)
- Restrição adicional por rede da empresa (IP/Wi-Fi)
