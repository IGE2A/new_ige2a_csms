# PROMPT — Análise da Arquitetura Integrada Dual CSMS e Backlog Priorizado para Operação

> Documento de PROMPT. Deve ser entregue integralmente a um agente de engenharia.
> Objetivo: produzir um relatório técnico de análise dos dois CSMS e a lista
> priorizada de tudo o que falta para a arquitetura dual estar FUNCIONAL e
> OPERACIONAL, com evidência, validação e critérios de sucesso.
>
> Base obrigatória: [ARQUITETURA_INTEGRADA_DUAL_CSMS.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/docs/ARQUITETURA_INTEGRADA_DUAL_CSMS.md)

---

## 1. Papel e objetivo

Assuma o papel de Principal Software Engineer e Tech Lead de integração de sistemas.
Produza uma **análise técnica aprofundada** da arquitetura dual CSMS e um **backlog
priorizado de ações** necessárias AGORA para que a recarga com o carregador físico
IGE2A CHARGER funcione de ponta a ponta, sem falha de integração nem inconsistência
entre os dois sistemas.

Não implemente código nesta etapa. Esta é uma tarefa de investigação e planejamento
(read-only). Qualquer alteração de código só ocorre após aprovação do relatório.

## 2. Repositórios em análise

| Sistema | Papel no modelo alvo | Repositório | Pacote | Porta (doc §0.1) |
|---|---|---|---|---|
| CSMS NOVO | Edge OCPP 1.6J + telemetria | `/Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS` | `ige2a-csms-next` | `:3100` |
| CSMS ANTIGO | Negócio + pagamento (Stripe pós-pago) + app | `/Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS` | `ige2a_csms` | `:3000` |

Ambos na mesma VM `ige2a-charger-v2` (doc §0.1, item 5). Confirme a porta em runtime
antes de afirmar qualquer coisa sobre ela.

## 3. Fontes de verdade (leia todas antes de concluir)

- [ARQUITETURA_INTEGRADA_DUAL_CSMS.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/docs/ARQUITETURA_INTEGRADA_DUAL_CSMS.md) (seções 0, 0.1, 4, 5, 7, 8, 10, 11, 12, 13).
- Contrato já implementado no NOVO: [routes.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/integration/routes.ts), [index.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/integration/index.ts), [telemetryProducer.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/integration/telemetryProducer.ts), [pushClient.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/integration/pushClient.ts), [outboxDispatcher.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/integration/outboxDispatcher.ts), [inboxRepository.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/integration/inboxRepository.ts).
- Migrations do NOVO: [001](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/db/migrations/001_ocpp_observability.sql), [002](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/db/migrations/002_charger_fleet.sql), [003](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/db/migrations/003_charger_operational_state.sql), [004](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/db/migrations/004_integration_correlation.sql), [005](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/db/migrations/005_integration_outbox.sql).
- Configuração de ambiente do NOVO: [.env.example](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/.env.example), [env.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/config/env.ts).
- Lado ANTIGO (leitura seletiva): [restAdapter.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/adapters/restAdapter.ts), [ocppService.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/application/services/ocppService.ts), [postpaidStripeService.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/application/services/postpaidStripeService.ts), [reconciliationService.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/application/services/reconciliationService.ts), [distributedChargerRouting.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/infra/distributedChargerRouting.ts), [connectionManager.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/application/connection/connectionManager.ts), [server.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/server.ts), [POSTPAID_BACKEND_RUNTIME_RUNBOOK.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/POSTPAID_BACKEND_RUNTIME_RUNBOOK.md), [POSTPAID_FLOW_PROMPT.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/POSTPAID_FLOW_PROMPT.md), [MOBILE_POSTPAID_BACKEND_READINESS.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/MOBILE_POSTPAID_BACKEND_READINESS.md).

Onde o código não provar o comportamento, marque explicitamente como **HIPÓTESE**.

## 4. Estado atual verificado (baseline) — não re-derive, confirme e complemente

Fatos já observados. Você deve tratá-los como ponto de partida, reconfirmá-los por
leitura e detectar qualquer divergência:

1. **NOVO (aditivo, sem tocar o núcleo OCPP).** Existe o módulo `src/integration/` com:
   inbox (idempotência do start), correlator de sessão, produtor de telemetria, outbox,
   dispatcher com backoff e cliente de push HMAC-SHA256.
2. **Rotas já expostas pelo NOVO (F2), exatamente:**
   - `POST /integration/v1/sessions/start` — auth por header `x-integration-key`;
     corpo `{ integrationSessionId, idempotencyKey, chargePointId, connectorId, idTag }`;
     respostas 202/200/400/401/409(`duplicate_in_progress`|`not_connected`|`hash_mismatch`)/500(`inbox_error`)/502/503.
   - `POST /integration/v1/sessions/stop` — corpo `{ integrationSessionId }`; 202/404/409/502/503.
3. **Telemetria por PUSH (F3), no NOVO:** o `pushClient` envia
   `POST {INTEGRATION_TARGET_URL}/v1/integration/ocpp/events` com header
   `x-signature` = HMAC-SHA256 hex do corpo e `x-request-id` = `eventId`. O push só
   liga com `INTEGRATION_PUSH_ENABLED=true` + `INTEGRATION_TARGET_URL` + `INTEGRATION_HMAC_SECRET`.
4. **Migrations 004 e 005 do NOVO existem no repositório, mas NÃO foram aplicadas**
   no Supabase (nem em nenhum ambiente) por este trabalho.
5. **Lacuna crítica confirmada por busca no ANTIGO:** NÃO existe, no código do ANTIGO,
   nenhuma ocorrência de `v1/integration`, `integration/ocpp`, `x-signature`,
   `integration_session_id`, `ocpp_transaction_id` nem `ocpp_edge`. Ou seja, o ANTIGO
   ainda:
   - não tem endpoint de ingresso de telemetria;
   - não valida HMAC;
   - não deduplica por `eventId`;
   - não possui cliente de saída para chamar o NOVO;
   - não possui as colunas de correlação na entidade de sessão.
6. **O ANTIGO ainda é o edge OCPP atual** (possui `ocppWsAdapter`/
   `connectionManager` próprios) e usa `session.transaction_id` como
   `transactionId` de fio OCPP (ver `ocppService.ts`), o que caracteriza o conflito de
   identidade descrito no doc §4.3 e o ADR-02.
7. **NOVO:** `npm run typecheck` verde e suíte de testes verde (108/108) após a F3.
   `IMPLEMENTADO` localmente; nada publicado.

## 5. Escopo da análise

Cubra, para os DOIS repositórios, com evidência:

### 5.1 Inventário de componentes
Liste, por camada, os componentes de cada sistema e o papel no modelo alvo:
- **Transporte/OCPP (NOVO):** `src/transport/*`, `src/ocpp/*`, `src/chargers/*`, `src/logging/*`, `src/heartbeat/*`, `src/availability/*`.
- **HTTP/UI (NOVO):** `src/http/routes.ts`, `src/http/monitorWebSocket.ts`, `public/`, SSE `/api/stream`, `/ws/monitor`.
- **Integração (NOVO):** `src/integration/*` (todos os arquivos) + migrations 004/005.
- **Negócio/pagamento (ANTIGO):** `src/application/services/*` (ocppService, billingService, idleBilling, postpaidStripeService, postpaidOutstanding, reconciliationService, paymentsStatusService, webhookDispatcher), `src/adapters/*` (restAdapter, paymentsRoutes, ocppWsAdapter, appWsAdapter, sseAdapter, supabaseRepoAdapter), `src/infra/*` (stripe, distributedChargerRouting, supabaseClient/Repo, config, netTrust, ocppRateLimiter, metrics), `src/application/connection/*`, `src/application/ownership/*`, `src/usecases/*`.
- **Persistência:** tabelas/schemas de cada lado (NOVO: `orchestrator.ocpp_message_logs`, `charger_fleet`, `integration_*`; ANTIGO: sessões, pagamentos, events, wallets — identifique nomes reais).
- **Jobs/cron:** `ownerExpirationJob`, `reconciliationService`, `idleBilling`, `node-cron` no ANTIGO; verify o que roda hoje.

### 5.2 Integrações e contratos
- Canal **ANTIGO -> NOVO** (start/stop): rota, auth, payload, códigos de erro, idempotência, timeout.
- Canal **NOVO -> ANTIGO** (telemetria): rota de ingresso, HMAC, `eventId`, anti-replay, formato de `data.samples[]`.
- Contratos internos consumidos: `wsServer.sendCall/isConnected`, `chargers.subscribe`, `messageLog.subscribe`.
- Mapa de identidade (doc §4.3): `chargeBoxId/chargePointId`, `integrationSessionId`, `ocppTransactionId`.

### 5.3 Dependências e infraestrutura
- Portas e bind de cada processo; como o NOVO alcança o ANTIGO na mesma VM.
- Variáveis de ambiente exigidas por cada lado (compare `.env.example` real x o que a integração nova precisa).
- Serviços externos: Supabase (URL/schema/keys), Stripe, Redis (o que o ANTIGO usa de Redis hoje), e-mail.
- Rede/IAM/firewall internos da VM.

### 5.4 Dados, correlação e consistência
- Onde está a verdade de cada dado (doc §5.1).
- Como reconstruir a correlação; classes de divergência (doc §7.2).
- O que falta persistir (série temporal — doc §5.3/ADR-04; hoje o NOVO guarda só a última amostra, limite 256).

## 6. Método e regras (obrigatórias)

1. **Read-only.** Não execute migrations, não escreva em banco, não faça deploy, não altere código.
2. **Evidência antes de hipótese.** Toda afirmação sobre comportamento deve citar arquivo e linha (use links `file:///...#Lx-Ly`). Sem evidência = marcar HIPÓTESE.
3. **Não fabrique.** Não invente arquivos, rotas, tabelas, colunas, variáveis ou resultados de teste.
4. **Convenção de estado:** diferencie `IMPLEMENTADO` (código existe), `VALIDADO` (comportamento verificado com evidência), `PUBLICADO` (em ambiente).
5. **Escopo:** classifique cada descoberta como `NECESSÁRIO` (obrigatório para operar), `RECOMENDADO` (importante, não bloqueante) ou `OPCIONAL` (melhoria futura).
6. **Não duplique análise** entre seções.
7. **Não confunda hipótese com causa.** Se houver defeito de causa desconhecida, isole-o e proponha investigação, não a correção.
8. Comandos permitidos para confirmar estado: `npm run typecheck` e `npm test` em cada repositório (rodam localmente, sem efeito colateral). Reporte o resultado real.

## 7. Entregáveis (estrutura do relatório de saída)

Produza o relatório com esta estrutura:

### 7.1 Sumário executivo
Veredito sobre o que falta para operar, em 1 bloco objetivo, dizendo explicitamente o
que está `IMPLEMENTADO`, `VALIDADO` e `PUBLICADO` hoje.

### 7.2 Inventário comparativo de componentes
Tabela: `Componente | CSMS NOVO | CSMS ANTIGO | Papel no alvo | Evidência (arquivo:linha) | Estado`.

### 7.3 Matriz de integração e contratos
Tabela de contratos (rota/direção/auth/payload/erros/idempotência) com o estado real de cada ponta
(existe / existe parcial / ausente), citando evidência.

### 7.4 Mapa de dependências e infraestrutura
Portas, env vars, serviços externos, redis, supabase, rede interna. Marque o que é pré-requisito de operação.

### 7.5 Análise de lacunas (gap analysis)
Tabela priorizada: `# | Lacuna | Lado (NOVO/ANTIGO/ambos) | Classe (NECESSÁRIO/RECOMENDADO/OPCIONAL) | Risco se não resolver | Evidência`.

### 7.6 Backlog priorizado de ações
Tabela: `ID | Ação | Tipo (implementação/ajuste/configuração/migração/validação) | Lado | Arquivo(s)-alvo | Depende de | Critério de Pronto (DoD) | Classe`. Ordene por prioridade de execução.

### 7.7 Requisitos técnicos e configuração
Checklist do que precisa estar configurado para operar: variáveis por lado, segredos
(HMAC, chaves dedicadas), portas/bind, aplicação das migrations 004/005, criação do
endpoint de ingresso, colunas de correlação no ANTIGO, dedupe `eventId`, anti-replay,
job de reconciliação, circuit breaker, métricas.

### 7.8 Plano de validação
Para cada item `NECESSÁRIO`: como validar (teste, curl, evidência em `ocpp_message_logs`, log de integração, `typecheck`/suíte). Use o mapa de fases F0–F7 do doc §12.

### 7.9 Passos de implementação sequenciais
Ordem recomendada, respeitando dependências (ex.: migrations antes do push ligado; endpoint de ingresso antes de habilitar `INTEGRATION_PUSH_ENABLED`).

### 7.10 Critérios de sucesso E2E (recarga IGE2A CHARGER)
Defina o aceite de ponta a ponta, no formato verificável:
- App -> ANTIGO -> NOVO -> carregador; `RemoteStartTransaction` aceito;
- `StartTransaction` chega ao NOVO e o `ocppTransactionId` é correlacionado;
- `MeterValues` fluem e aparecem nos dois lados;
- `session.stopped` fecha a sessão e dispara a cobrança pós-paga;
- `summary` com `billingModel=postpaid` e `status=succeeded` (critério do runbook);
- correlação comprovada em ambos os lados; nenhum evento duplicado.

### 7.11 Riscos, premissas e perguntas em aberto
Inclua os riscos R1–R11 do doc §11 que ainda valem, e as perguntas §13.2 ainda não resolvidas (ex.: onde residirá a série temporal; o firmware envia `SoC`; formato estável do `idempotencyKey` no ANTIGO).

## 8. Restrições e proibições

- NÃO alterar `src/transport/*` nem `src/ocpp/*` do NOVO (ADR-05, doc §0.1).
- NÃO executar `DROP`, `TRUNCATE`, `DELETE` massivo, migration irreversível ou deploy.
- NÃO expor segredos; NÃO colocar credenciais no relatório.
- NÃO declarar validação/publicação sem evidência.
- NÃO transformar item OPCIONAL em requisito.

## 9. Checklist final de qualidade do relatório

1. Cada afirmativa tem evidência (arquivo:linha) ou está marcada HIPÓTESE?
2. O inventário cobre as quatro camadas dos dois lados?
3. A matriz de integração mostra o estado real de CADA ponta?
4. Toda lacuna está classificada (NECESSÁRIO/RECOMENDADO/OPCIONAL)?
5. O backlog está ordenado e tem DoD por item?
6. Os passos de implementação respeitam as dependências?
7. Os critérios de sucesso E2E são verificáveis (comandos/evidências)?
8. `IMPLEMENTADO`, `VALIDADO` e `PUBLICADO` estão distintos?
9. As perguntas em aberto estão listadas e marcadas?
10. O relatório não propõe nada que contrarie as restrições da seção 8?

---

## 10. Formato de entrega

Responda em **Português (Brasil)**, em Markdown, seguindo a estrutura da seção 7.
Anexe, ao final, uma **tabela-resumo executiva** com a ordem recomendada de execução
(1, 2, 3, ...) e o que cada passo destrava.
