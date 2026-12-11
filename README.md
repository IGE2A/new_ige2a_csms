# IGE2A CSMS Next Generation

Servidor **CSMS (Central System Management System)** para carregadores de veículos
elétricos, com comunicação **OCPP 1.6J** sobre WebSocket, observabilidade completa
das mensagens de fio, monitoramento de heartbeat e reconexão automática de frota.

O projeto atua como camada de borda OCPP *edge*, expondo telemetria em tempo real
(REST + SSE + WebSocket) e integração com o CSMS de negócio (sessão, preço e
pagamento) via contratos dedicados de *start/stop* e *push* de telemetria.

---

## Funcionalidades

- **Servidor OCPP 1.6J** com handshake tolerante a variantes de subprotocolo
  (`ocpp1.6`, `socpp1.6`), supersede de conexão, keepalive ping/pong e watchdog.
- **Observabilidade de mensagens de fio**: log de 100% das mensagens (CALL,
  CALLRESULT, CALLERROR) nas duas direções, com latência, status e payload.
- **Monitor de heartbeat** com classificação `NORMAL / ATRASADO / CRÍTICO / OFFLINE`.
- **Reconexão de frota**: registro de identidade dos carregadores conhecidos e
  detecção de "quem é conhecido e não voltou" (`AWAITING_RECONNECTION`).
- **Sonda de disponibilidade**: `TriggerMessage` cíclico e sob demanda para
  `Heartbeat`, `StatusNotification` e `MeterValues`.
- **Módulo de integração** com o CSMS antigo (`/integration/v1/*`) com
  autenticação dedicada e **inbox de idempotência** para start/stop seguros.
- **Telemetria NOVO → ANTIGO** por *push* (webhook HMAC-SHA256 + *outbox*
  persistente), com retry, backoff exponencial e *circuit breaker*.
- **Central de Monitoramento** web (HTML/JS estático) servida na raiz, com SSE em
  tempo real, KPIs, diagnóstico por carregador e exportação de mensagens (JSON/CSV).
- **Persistência opcional** em Supabase (schema `orchestrator`) via *writer* em lote;
  falha de escrita nunca interrompe o OCPP.
- **Simulador de carregador** OCPP 1.6J para testes locais e E2E.

---

## Requisitos técnicos

| Requisito | Versão / Observação |
|---|---|
| Node.js | `>= 20` |
| TypeScript | `^5.9` (transpilado por `tsc` / `tsx`) |
| Runtime HTTP | Fastify `^5` |
| Supabase | Opcional — habilita a persistência em lote |
| Banco/Schema | `orchestrator` (PostgreSQL/Supabase) |

Principais dependências: `fastify`, `@fastify/cors`, `@fastify/static`, `ws`,
`zod`, `@supabase/supabase-js`, `dotenv`, `prom-client`.

---

## Instalação

```bash
# 1. Clonar o repositório
git clone git@github.com:Robetjunior/new_ige2a_csms.git
cd new_ige2a_csms

# 2. Instalar as dependências
npm install

# 3. Criar o arquivo de ambiente
cp .env.example .env
# Edite o .env conforme a seção "Configuração"
```

### Aplicar as migrations (opcional — apenas se usar persistência)

Os scripts SQL ficam em [`db/migrations/`](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/db/migrations)
e devem ser aplicados no schema `orchestrator` do Supabase, na ordem numérica:

1. `001_ocpp_observability.sql`
2. `002_charger_fleet.sql`
3. `003_charger_operational_state.sql`
4. `004_integration_correlation.sql`
5. `005_integration_outbox.sql`
6. `006_charge_meter_sample.sql`

Todas as instruções são idempotentes (`if not exists`) e podem ser reaplicadas
com segurança.

---

## Configuração

Toda a configuração é lida de variáveis de ambiente em
[env.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/config/env.ts).
As principais estão descritas abaixo; o conjunto completo (com comentários) está em
[.env.example](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/.env.example).

### Servidor HTTP / API

| Variável | Default | Descrição |
|---|---|---|
| `NODE_ENV` | `development` | Ambiente de execução. |
| `PORT` | `3100` | Porta do servidor HTTP/WS. |
| `HOST` | `0.0.0.0` | Interface de bind. Use `127.0.0.1` atrás de proxy reverso. |
| `LOG_LEVEL` | `info` | Nível de log do Pino/Fastify. |
| `TZ` | `America/Sao_Paulo` | Define o horário **local** de registro. |
| `CSMS_API_KEY` | *(vazio)* | Chave do header `x-api-key` para `/api/*`. Vazio desabilita a checagem. |

### Integração (NOVO ↔ CSMS ANTIGO)

| Variável | Default | Descrição |
|---|---|---|
| `INTEGRATION_API_KEY` | *(vazio)* | Chave dedicada do header `x-integration-key` (`/integration/v1/*`). Vazio desabilita a integração (503). |
| `INTEGRATION_PUSH_ENABLED` | `false` | Habilita o push de telemetria NOVO → ANTIGO. |
| `INTEGRATION_TARGET_URL` | *(vazio)* | Base do CSMS antigo (ex.: `http://127.0.0.1:3000`). |
| `INTEGRATION_HMAC_SECRET` | *(vazio)* | Segredo compartilhado do HMAC-SHA256 (`x-signature`). |

### OCPP 1.6J

| Variável | Default | Descrição |
|---|---|---|
| `OCPP_LENIENT_PROTOCOL_FALLBACK` | `true` | Ecoa o subprotocolo oferecido mesmo fora de `ocpp1.6`. |
| `OCPP_DEFAULT_HEARTBEAT_INTERVAL_SECONDS` | `60` | Intervalo de heartbeat sugerido. |
| `OCPP_WATCHDOG_TIMEOUT_MS` | `180000` | Inatividade que marca o socket como morto. |
| `OCPP_WS_PING_INTERVAL_MS` / `OCPP_WS_PONG_TIMEOUT_MS` | `25000` / `10000` | Keepalive WebSocket. |
| `OCPP_STATUS_PROBE_ENABLED` | `true` | Dispara `TriggerMessage` ciclicamente. |
| `OCPP_FLEET_ENABLED` | `true` | Ativa o registro de frota/reconexão. |
| `OCPP_FLEET_FILE` | *(vazio)* | JSON opcional com a frota esperada. |
| `OCPP_PUBLIC_STATUS_IDS` | *(vazio)* | Allowlist do painel público read-only. |

### Persistência (Supabase)

| Variável | Default | Descrição |
|---|---|---|
| `SUPABASE_URL` | *(vazio)* | URL do projeto Supabase. |
| `SUPABASE_SERVICE_ROLE_KEY` | *(vazio)* | Service role key. |
| `SUPABASE_SCHEMA` | `orchestrator` | Schema das tabelas. |
| `OCPP_LOG_PERSIST_ENABLED` | `true` | Persiste o log OCPP em lote. |

> Sem `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`, a persistência fica
> desabilitada e o CSMS opera apenas em memória.

---

## Guia de uso

### Scripts disponíveis

| Comando | Descrição |
|---|---|
| `npm run dev` | Executa em modo desenvolvimento com *watch* (`tsx`). |
| `npm run build` | Compila TypeScript para `dist/`. |
| `npm start` | Executa o build (`node dist/index.js`). |
| `npm run typecheck` | Verificação de tipos sem emitir arquivos. |
| `npm test` | Executa a suíte de testes (`node --test` + `tsx`). |
| `npm run client -- --url <ws> --id <chargePointId>` | Simulador de carregador OCPP 1.6J. |

### Executar localmente

```bash
# Desenvolvimento
npm run dev

# Produção
npm run build && npm start
```

Após subir o servidor:

- **Central de Monitoramento (UI):** `http://localhost:3100/`
- **Healthcheck:** `http://localhost:3100/health`
- **Stream em tempo real (SSE):** `http://localhost:3100/api/stream`

### Simulador de carregador

```bash
# CSMS único
npm run client -- --url ws://127.0.0.1:3100 --id TEISON-TEST-01

# Modo dual (ANTIGO + NOVO com o mesmo chargePointId)
npm run client -- \
  --url wss://<host-do-csms-antigo> \
  --url wss://<host-do-csms-novo> \
  --id IGE2A-SIM-LOCAL-01
```

No modo dual o simulador mantém um socket OCPP por CSMS, compartilhando o estado
de sessão e espelhando as CALLs de operação.

### Exemplo: acionar `RemoteStartTransaction` via API

```bash
curl -X POST http://localhost:3100/api/chargers/0312209102324230435/commands \
  -H 'content-type: application/json' \
  -H 'x-api-key: <CSMS_API_KEY>' \
  -d '{"action":"RemoteStartTransaction","payload":{"connectorId":1,"idTag":"USER-123"}}'
```

---

## API HTTP

### Rotas públicas

| Método | Rota | Descrição |
|---|---|---|
| `GET` | `/health` | Estado de saúde, uptime e contagem de carregadores conectados. |
| `GET` | `/api/public/status` | Status mínimo read-only (somente IDs em `OCPP_PUBLIC_STATUS_IDS`). |
| `GET` | `/api/stream` | **SSE**: `snapshot`, `ocpp-message`, `connection`, `charger-state`, `heartbeat`, `fleet-status`, `availability-probe`. |

### Rotas de monitoramento (protegidas por `x-api-key`)

| Método | Rota | Descrição |
|---|---|---|
| `GET` | `/api/overview` | Visão geral consolidada + estatísticas de mensagens + resumo de frota. |
| `GET` | `/api/chargers` | Lista de carregadores com estado e resumo de frota. |
| `GET` | `/api/fleet` | Frota conhecida e status de reconexão. |
| `GET` | `/api/chargers/:chargePointId` | Detalhe do carregador (conexão, heartbeat, conectores, mensagens). |
| `GET` | `/api/chargers/:chargePointId/diagnosis` | Diagnóstico interpretado. |
| `GET` | `/api/heartbeat` | Snapshot do monitor de heartbeat. |
| `GET` | `/api/connections` | Snapshot das conexões WebSocket. |
| `GET` | `/api/messages` | Consulta de mensagens com filtros. |
| `GET` | `/api/messages/stats` | Estatísticas do log de mensagens. |
| `GET` | `/api/messages/export` | Exportação em `json` (default) ou `csv` (`?format=csv`). |
| `GET` | `/api/availability-probes` | Sondas ativas e eventos recentes. |
| `POST` | `/api/chargers/:chargePointId/probe` | Agenda uma sondagem de disponibilidade. |
| `POST` | `/api/chargers/:chargePointId/probe-status` | Sonda direcionada de `StatusNotification`. |
| `POST` | `/api/chargers/:chargePointId/commands` | Executa um comando OCPP arbitrário (`action` + `payload`). |

### Rotas de integração (protegidas por `x-integration-key`)

| Método | Rota | Descrição |
|---|---|---|
| `POST` | `/integration/v1/sessions/start` | Inicia uma sessão de recarga (idempotente via inbox). |
| `POST` | `/integration/v1/sessions/stop` | Encerra uma sessão de recarga por `integrationSessionId`. |

### WebSockets

| Path | Descrição |
|---|---|
| `/ocpp/CentralSystemService/{chargePointId}` | Endpoint OCPP 1.6J do carregador. |
| `/ws/monitor` | Canal de monitoramento em tempo real para a UI. |

---

## Arquitetura

```
                   +-------------------------------+
                   |   Central de Monitoramento    |
                   |  (UI estática + SSE + WS)     |
                   +---------------▲---------------+
                                   │ SSE /api/stream
                                   │ WS /ws/monitor
   +-------------------+   HTTP    +-------------------------------+
   |   CSMS ANTIGO     │◄─────────►|          CSMS NOVO            |
   | (negócio/pagto)   │  start/   |  transport / ocpp / chargers  |
   |  sessão, preço,   │  stop +   |  logging / persistence        |
   |  Stripe, usuário  │  push     |  + módulo de integração       |
   +-------------------+           +---------------▲---------------+
                                                   │ OCPP 1.6J (WebSocket)
                                                   ▼
                                           +----------------+
                                           |  Carregador    |
                                           |  (NeoCharge /  |
                                           |   MyTeison)    |
                                           +----------------+
```

O CSMS NOVO é a **autoridade do `ocppTransactionId`** (valor de fio) e o dono único
do socket OCPP; o CSMS ANTIGO permanece responsável por sessão de negócio, preço e
pagamento. A correlação entre os dois é feita por `integrationSessionId`.

A documentação detalhada de arquitetura, decisões (ADRs), riscos e plano de
evolução está em [`docs/`](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/docs),
com destaque para
[ARQUITETURA_INTEGRADA_DUAL_CSMS.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/docs/ARQUITETURA_INTEGRADA_DUAL_CSMS.md).

### Estrutura do projeto

```
src/
├── app.ts               # Composição da aplicação (Fastify + WS + upgrade routing)
├── index.ts             # Ponto de entrada e shutdown gracioso
├── components.ts        # Agregador de componentes (injeção de dependências)
├── transport/           # Servidor WebSocket OCPP, sessão e gerenciador de conexões
├── ocpp/                # Protocolo, router, handlers e erros OCPP 1.6J
├── chargers/            # Estado operacional do carregador/conector/transações
├── heartbeat/           # Monitor de heartbeat
├── availability/        # Sonda de disponibilidade (TriggerMessage)
├── fleet/               # Registro de frota, sincronização e watcher de reconexão
├── logging/             # Motor de log de mensagens, sanitização e horário
├── persistence/         # Persistência em lote no Supabase
├── integration/         # Integração NOVO↔ANTIGO (inbox, outbox, push, correlação)
├── http/                # Rotas REST, SSE e WebSocket de monitoramento
└── config/              # Leitura de configuração por variáveis de ambiente

public/                  # Central de Monitoramento (HTML/CSS/JS estáticos)
db/migrations/           # Migrations SQL (schema `orchestrator`)
scripts/                 # Simulador de carregador OCPP
tests/                   # Suíte de testes unitários e de integração
docs/                    # Arquitetura, auditorias e roteiros de teste
```

---

## Testes

A suíte cobre unidade e integração (transporte, protocolo, heartbeat, frota,
integração, persistência e reconexão):

```bash
npm run typecheck
npm test
```

---

## Contribuição

1. Crie um *branch* a partir de `main`:
   ```bash
   git checkout -b feat/minha-feature
   ```
2. Implemente seguindo o estilo existente e mantenha o núcleo OCPP
   (`src/transport/*` e `src/ocpp/*`) intacto em mudanças não relacionadas.
3. Garanta que a validação esteja verde antes de abrir o PR:
   ```bash
   npm run typecheck && npm test
   ```
4. Abra um *Pull Request* descrevendo o contexto, a mudança e as evidências de
   validação.
5. Nunca versione o arquivo `.env` nem credenciais; use `.env.example` como
   referência de configuração.

Convenções:

- Código, comentários e documentação em **português**.
- Commits no formato `tipo(escopo): descrição` (ex.: `fix(transport): ...`).
- Diferencie claramente **implementado** (código) de **validado** (comportamento
  verificado) no texto do PR.

---

## Autor e contato

**José Roberto** — Desenvolvedor

- LinkedIn: [linkedin.com/in/joseroberto-dev](https://www.linkedin.com/in/joseroberto-dev/)
- Repositório: [github.com/Robetjunior/new_ige2a_csms](https://github.com/Robetjunior/new_ige2a_csms)

---

## Licença

Projeto **privado** (`"private": true`). Todos os direitos reservados.
