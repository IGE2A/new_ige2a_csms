# Relatório — Conexão dos carregadores ao NEW_IGE2A_CSMS e comportamento do CSMS no handshake e nas mensagens

Escopo: OCPP 1.6J. Documento **descritivo**: explica como os carregadores se conectam ao CSMS, como o CSMS executa o handshake WebSocket e como ele reage a cada mensagem recebida.

> Natureza do documento: **análise por leitura de código**. Nenhuma linha de código foi alterada. Todo comportamento citado deriva do código-fonte deste repositório (NEW_IGE2A_CSMS), que é a implementação de referência.

---

## 1. Modelo de comunicação (fato de protocolo)

No OCPP 1.6 o **CSMS é o servidor WebSocket** e o **carregador é sempre o cliente**.

| Papel | Quem | Direção |
|---|---|---|
| Servidor WebSocket (passivo) | NEW_IGE2A_CSMS | Escuta a porta TCP e aceita o `upgrade` |
| Cliente WebSocket (ativo) | Carregador | Disca para o CSMS e inicia a conexão |

Consequências diretas (evidência: [app.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/app.ts#L285-L305), [ocppWebSocketServer.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/ocppWebSocketServer.ts#L95-L109)):

- O CSMS **nunca disca** para o carregador. Reconexão é sempre iniciativa do carregador.
- O endereço de destino (`websocketURL`) fica gravado no **firmware/config do carregador**, não no CSMS.
- Reiniciar o CSMS não apaga a URL do carregador; ao subir, o CSMS apenas volta a escutar e aceita o próximo `upgrade`.
- Comandos OCPP 1.6 (ex.: `RemoteStartTransaction`) só trafegam em **sessão já existente**.

---

## 2. Pré-requisitos para a conexão acontecer

Configuração lida de variáveis de ambiente por [env.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/config/env.ts#L72-L134).

| Item | Valor padrão | Variável |
|---|---|---|
| Porta TCP | 3100 | `PORT` |
| Interface | `0.0.0.0` (aceita a LAN) | `HOST` |
| Endpoint OCPP | `/ocpp/CentralSystemService/{chargePointId}` | fixo no código |
| Subprotocolo | OCPP 1.6 (ver §3.5) | fixo / fallback por `OCPP_LENIENT_PROTOCOL_FALLBACK` |
| Heartbeat negociado | 60 s | `OCPP_DEFAULT_HEARTBEAT_INTERVAL_SECONDS` |
| Limite de mensagem | 256 KB | `OCPP_MAX_MESSAGE_BYTES` |

Checklist de rede (lado do carregador):

1. DNS do host do CSMS resolve na rede do carregador (ou IP fixo alcançável).
2. Porta TCP aberta (firewall/whitelist/NAT); sem isolamento entre clientes no Wi-Fi.
3. URL do firmware termina **exatamente** com o `chargePointId` que o carregador enviará no `BootNotification`.
4. Em TLS (`wss://`), certificado válido e confiável para o firmware; o CSMS hoje termina TLS por proxy reverso.

O serviço deve subir com `npm run dev` (tsx watch) ou `npm start` (após `npm run build`) e loga `[CSMS] servidor iniciado` informando porta, path OCPP e total da frota ([app.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/app.ts#L318-L334)).

---

## 3. O handshake — passo a passo

O handshake tem **duas etapas**: (A) handshake WebSocket (RFC 6455 + negociação de subprotocolo) e (B) registro OCPP via `BootNotification`.

### 3.1 Roteamento do `upgrade` (porta de entrada)

Quando o carregador abre a conexão, o Node emite o evento HTTP `upgrade`. [app.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/app.ts#L285-L305) faz o roteamento por path:

| Path solicitado | Destino |
|---|---|
| `/ocpp` ou `/ocpp/...` | `wsServer.handleUpgrade` (canal OCPP) |
| `/ws/monitor` | Canal de monitoramento (UI) |
| Qualquer outro | Responde `HTTP/1.1 404` e encerra o socket |

### 3.2 Validação de rota e identidade

Em [ocppWebSocketServer.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/ocppWebSocketServer.ts#L155-L198) o CSMS executa, **nesta ordem**:

1. **Path fora de `/ocpp/CentralSystemService`** → decisão `rejected_path`, responde **HTTP 404** e registra o motivo.
2. **`chargePointId`**: extraído do último segmento do path; se vazio, tenta a query `charge_box_id` ou `id`.
3. **`chargePointId` ausente** → decisão `rejected_no_id`, responde **HTTP 400**.

Resumo das respostas de rejeição: `404 Not Found` para path errado, `400 Bad Request` para ID ausente ou subprotocolo inválido (§3.5).

### 3.3 Negociação de subprotocolo

O CSMS lê `Sec-WebSocket-Protocol` e aceita as variantes OCPP 1.6 abaixo, sem diferenciar maiúsculas/minúsculas ([ocppWebSocketServer.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/ocppWebSocketServer.ts#L70-L84)):

```
ocpp1.6j   ocpp1.6   ocpp.1.6   ocpp.1.6j
socpp1.6   socpp1.6j socpp.1.6  socpp.1.6j
```

Regras ([ocppWebSocketServer.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/ocppWebSocketServer.ts#L200-L242)):

- O valor **ecoado** ao cliente é sempre um subprotocolo **oferecido por ele** (a variante `socpp1.6` cobre firmwares Teison sob `wss`).
- Se nenhuma variante conhecida for oferecida:
  - com `OCPP_LENIENT_PROTOCOL_FALLBACK=false` → decisão `rejected_protocol`, **HTTP 400**;
  - com o fallback ligado (padrão `true`) → a conexão é aceita **sem eco de subprotocolo** (`accepted_without_protocol`), negociando internamente `ocpp1.6`.

### 3.4 Registro da sessão

Aceito o `upgrade`, o CSMS executa `onConnection` ([ocppWebSocketServer.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/ocppWebSocketServer.ts#L244-L276)):

1. Se já existir uma sessão **ativa** com o mesmo `chargePointId`, ela é **substituída** (`supersede()` → `close(1000, 'superseded by new connection')`). Vale **uma sessão ativa por carregador**.
2. `connections.onConnected(...)` gera um **`connectionId` (UUID) novo** por socket e marca:
   - `transport = CONNECTED`
   - `registration = PENDING` (o registro OCPP só completa com o `BootNotification`)
   - `reconnectCount` incrementa se já houve `connectedAt` anterior.
3. Cria a `ChargerSession`, que passa a ser dona do ciclo de vida do socket (mensagens, keepalive, watchdog).

### 3.5 Handshake OCPP — `BootNotification`

Após o socket abrir, o **carregador envia a primeira mensagem OCPP**: `BootNotification`. O CSMS responde ([handlers.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/ocpp/handlers.ts#L53-L63)):

```json
[3, "<uniqueId>", { "status": "Accepted", "currentTime": "<ISO-8601>", "interval": 60 }]
```

Nesse ponto o CSMS:

- registra a identidade (`vendor`, `model`, `serialNumber`, `firmwareVersion`, `bootAt`) via `chargers.registerBoot`;
- define o **intervalo de heartbeat negociado** da estação (`heartbeat.setNegotiatedInterval`) com o valor de `OCPP_DEFAULT_HEARTBEAT_INTERVAL_SECONDS`;
- marca `registration = ACCEPTED` e emite o evento de conexão `accepted` com `metadata.kind = 'boot'` ([chargerSession.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/chargerSession.ts#L242-L249), [connectionManager.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/connectionManager.ts#L223-L242)).

**Sequência mínima de uma conexão bem-sucedida:**

```
Carregador                          CSMS (NEW_IGE2A_CSMS)
    |  HTTP GET /ocpp/CentralSystemService/{id}  (Upgrade: websocket)
    | ------------------------------------------->
    |  HTTP 101 Switching Protocols  (Sec-WebSocket-Protocol: ocpp1.6)
    | <-------------------------------------------
    |  [2, "1", "BootNotification", {...}]
    | ------------------------------------------->
    |  [3, "1", {"status":"Accepted","currentTime":...,"interval":60}]
    | <-------------------------------------------
    |  [2, "2", "StatusNotification", {connectorId:1,status:"Available",...}]
    | ------------------------------------------->
    |  [3, "2", {}]
    | <-------------------------------------------
    |  [2, "3", "Heartbeat", {}]   (a cada ~60 s)
    | ------------------------------------------->
    |  [3, "3", {"currentTime":...}]
    | <-------------------------------------------
```

---

## 4. Como o CSMS age ao receber mensagens

### 4.1 Framing OCPP-J

O CSMS trata três tipos de frame ([protocol.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/ocpp/protocol.ts#L16-L79)):

| Tipo | Formato |
|---|---|
| CALL | `[2, uniqueId, action, payload]` |
| CALLRESULT | `[3, uniqueId, payload]` |
| CALLERROR | `[4, uniqueId, errorCode, errorDescription, errorDetails]` |

O parsing é **defensivo**: JSON inválido, estrutura incorreta, tipo não numérico ou `uniqueId` ausente resultam em frame inválido — e **nunca derrubam o socket**.

### 4.2 Tratamento de cada mensagem recebida

Fluxo em [chargerSession.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/chargerSession.ts#L174-L278):

1. Decodifica o texto; atualiza `lastActivityAt` e `connections.onMessage` (reinicia a janela de inatividade).
2. Registra o frame no motor de log (direção, `uniqueId`, ação, status).
3. **Frame inválido**: loga como `failed`; se o `uniqueId` foi recuperado, responde `CALLERROR` `ProtocolError` correlacionado; caso contrário, ignora.
4. **CALL (2)** → `handleCall`: dispara o handler da ação e responde **exatamente uma** `CALLRESULT` ou `CALLERROR` correlacionada por `uniqueId`.
5. **CALLRESULT/CALLERROR (3/4)** → `handleResponse`: casa com um comando pendente do CSMS por `uniqueId` (resolve ou rejeita a Promise).

### 4.3 Roteamento de ações

O roteador ([router.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/ocpp/router.ts#L7-L18)) mapeia o nome da ação ao handler. Ação **desconhecida** gera `CALLERROR` `NotImplemented` — **sem encerrar a conexão**.

Ações tratadas ([handlers.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/ocpp/handlers.ts#L165-L176)):

| Ação (recebida) | O que o CSMS faz | Resposta |
|---|---|---|
| `BootNotification` | Registra identidade + negocia intervalo de heartbeat | `{status:"Accepted", currentTime, interval}` |
| `Heartbeat` | Registra prova de vida e latência | `{currentTime}` |
| `StatusNotification` | Atualiza estado do conector (`connectorId`, `status`, `errorCode`) | `{}` |
| `Authorize` | Valida presença de `idTag` | `{idTagInfo:{status:"Accepted"}}` |
| `StartTransaction` | Abre transação e devolve `transactionId` | `{transactionId, idTagInfo:{status:"Accepted"}}` |
| `StopTransaction` | Encerra a transação informada | `{}` |
| `MeterValues` | Registra leituras (`measurand`, `unit`, `phase`, `timestamp`) | `{}` |
| `DataTransfer` | Valida `vendorId` | `{status:"Accepted"}` |
| `DiagnosticsStatusNotification` | Valida `status` | `{}` |
| `FirmwareStatusNotification` | Valida `status` | `{}` |

Validações de campos obrigatórios lançam `OcppError`, que vira `CALLERROR` com o código apropriado (`FormationViolation`, `PropertyConstraintViolation`, `TypeConstraintViolation`) sem derrubar o socket ([errors.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/ocpp/errors.ts#L6-L31)).

### 4.4 Comandos do CSMS → carregador

O CSMS também inicia `CALL` (ex.: `TriggerMessage` na sondagem de disponibilidade), com `uniqueId` próprio (`csms-{connectionId}-{n}`) e `timeout` configurável ([chargerSession.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/chargerSession.ts#L308-L327)). O comando só é enviado se o socket estiver aberto; timeout rejeita a Promise.

---

## 5. Máquina de estados de cada carregador

O `ConnectionManager` modela **três dimensões independentes** ([connectionManager.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/connectionManager.ts#L4-L14)):

| Dimensão | Valores |
|---|---|
| `transport` | `CONNECTING` · `CONNECTED` · `DISCONNECTING` · `DISCONNECTED` |
| `registration` | `NOT_REGISTERED` · `PENDING` · `ACCEPTED` · `REJECTED` |
| `operational` | `ONLINE` · `DEGRADED` · `OFFLINE` |

Regra derivada ([connectionManager.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/connectionManager.ts#L129-L141)):

- `transport != CONNECTED` → `operational = OFFLINE` (ex.: queda de rede/dispositivo).
- `transport == CONNECTED` mas `registration != ACCEPTED` → `operational = DEGRADED`.
- `CONNECTED` + `ACCEPTED` + atividade recente → `ONLINE`.

**Regra-chave:** `OFFLINE` decorre do **estado do socket**, nunca da ausência isolada de heartbeat ([heartbeatMonitor.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/heartbeat/heartbeatMonitor.ts#L1-L10)).

Heartbeat é classificado em `NORMAL` / `ATRASADO` / `CRITICO` / `SEM_DADOS` / `OFFLINE` com base no intervalo **negociado** por estação ([heartbeatMonitor.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/heartbeat/heartbeatMonitor.ts#L154-L162)).

Chave de identidade: `chargePointId`. Reconexão **não** cria registro duplicado; apenas troca o `connectionId` e incrementa `reconnectCount`.

---

## 6. Keepalive e detecção de socket morto

O CSMS mantém o socket saudável por três mecanismos, iniciados na criação da sessão ([chargerSession.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/chargerSession.ts#L129-L172)):

| Mecanismo | Padrão | Ação |
|---|---|---|
| Ping WebSocket | a cada `OCPP_WS_PING_INTERVAL_MS` (25 s) | envia `ping` |
| Pong timeout | `OCPP_WS_PONG_TIMEOUT_MS` (10 s) | sem `pong` → evento `pong_timeout` → `terminate()` |
| Watchdog de inatividade | `OCPP_WATCHDOG_TIMEOUT_MS` (180 s) | sem nenhuma mensagem → evento `watchdog_timeout` → `terminate()` |
| `close` do socket | — | `closed` + limpeza de timers e comandos pendentes |

`OFFLINE` é o único estado alimentado pelo socket, ligado em [app.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/app.ts#L47-L66).

---

## 7. Observabilidade (como comprovar cada passo)

| Evento | Onde aparece | Para que serve |
|---|---|---|
| Tentativa de handshake | log `[OCPP] tentativa de handshake` | Distinguir "não chegou" de "chegou e foi rejeitado" |
| Decisão do handshake | `accepted` · `accepted_without_protocol` · `rejected_path` · `rejected_no_id` · `rejected_protocol` | Diagnosticar 404/400/protocolo |
| Ciclo de conexão | log `[OCPP] carregador conectado/desconectado/registrado` | Acompanhar sessão e total conectado |
| Mensagens | motor de log (direção, ação, `uniqueId`, status) | Auditar Boot/Status/Heartbeat e falhas |
| Frota | `ReconnectionWatcher` publica `CONNECTED` / `AWAITING_RECONNECTION` / `UNKNOWN` | Responder "quem é conhecido e não voltou" |

O evento de tentativa de handshake existe porque o `upgrade` **não passa pelo logger HTTP do Fastify** ([ocppWebSocketServer.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/ocppWebSocketServer.ts#L41-L66)); sem ele, uma tentativa na URL errada (404) ficaria invisível.

Leitura operacional por API/UI: `/health`, `/api/overview`, `/api/connections`, `/api/heartbeat`, `/api/chargers/:id`, `/api/chargers/:id/diagnosis`, `/api/fleet`, `POST /api/chargers/:id/probe-status` e SSE `/api/stream` (rotas protegidas por `CSMS_API_KEY` quando configurada).

Sondagem de disponibilidade: para carregadores **já conectados e `ACCEPTED`**, o CSMS envia `TriggerMessage` (`Heartbeat`/`StatusNotification`/`MeterValues`) e observa a resposta ([availabilityProbe.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/availability/availabilityProbe.ts#L197-L216)). Firmwares podem responder `NotImplemented` — tratado como `unsupported`, não como erro.

Frota conhecida: `config/fleet.json` e/ou leitura read-only da tabela persistida semeiam a identidade **sem** marcar ninguém como conectado ([app.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/app.ts#L118-L169)).

---

## 8. Procedimento operacional — conectar um carregador novo

1. **Rede**: garantir alcançabilidade do host/porta do CSMS a partir da rede do carregador (§2).
2. **Configurar o firmware**: apontar a `websocketURL` para `ws(s)://<host>:<PORT>/ocpp/CentralSystemService/<chargePointId>`, com o **ID exato** que o carregador enviará no `BootNotification`.
3. **CSMS no ar**: subir o serviço e confirmar `[CSMS] servidor iniciado`.
4. **Observar o handshake**: acompanhar o log `[OCPP] tentativa de handshake` e a decisão. Se houver rejeição, o motivo indica a correção (path, ID ou subprotocolo).
5. **Confirmar registro**: esperar `BootNotification` aceito (`registration = ACCEPTED`) e `StatusNotification` de entrada.
6. **Confirmar vida**: verificar `Heartbeat` recorrente e classificação `NORMAL`.

---

## 9. Critérios de validação (evidência exigida)

| # | Critério | Evidência |
|---|---|---|
| 1 | Handshake aceito com subprotocolo OCPP 1.6 negociado | Evento de upgrade com protocolo negociado |
| 2 | `transport=CONNECTED` e `registration=ACCEPTED` | Resposta `Accepted` ao `BootNotification` |
| 3 | `StatusNotification` refletido no estado do conector | Mensagem recebida + `CALLRESULT` |
| 4 | `Heartbeat` `NORMAL` por N ciclos consecutivos | Status de heartbeat contínuo |
| 5 | Zero `CALLERROR`/`parseError` e zero correlações pendentes | Log filtrado por `failed` |
| 6 | Reconexão após queda: novo `connectionId`, novo Boot, Status e Heartbeat retomados | Teste de queda com reconexão observada |
| 7 | Ensaio com hardware real: URL do firmware com o ID exato, simuladores desligados | Sessão física no log ao vivo |

---

## 10. Limites e destaques

- **O CSMS não disca** para o carregador; reconexão depende da rotina do firmware. Endereço/porta/DNS/firewall/TLS do lado do carregador não são corrigíveis remotamente.
- **Estado é volátil**: `records`, `chargers` e `heartbeat` vivem em memória. A persistência (Supabase) é opcional e de observabilidade; a frota conhecida é semeada como `DISCONNECTED/OFFLINE` no restart.
- **Heartbeat não dispara reconexão**: serve para classificação/detecção. Não existe, no OCPP 1.6, mensagem do CSMS que force o carregador a reconectar.
- **Sonda `TriggerMessage`** atua só em conectados; não induz reconexão.
- Uma sessão ativa por `chargePointId`; conexões duplicadas do mesmo ID substituem a anterior.
- Frame OCPP inválido/desconhecido nunca derruba a conexão: gera `CALLERROR` correlacionado quando possível.

---

## Referências de código

- Handshake e roteamento: [ocppWebSocketServer.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/ocppWebSocketServer.ts), [app.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/app.ts#L285-L305)
- Sessão, framing e keepalive: [chargerSession.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/chargerSession.ts)
- Protocolo: [protocol.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/ocpp/protocol.ts), [errors.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/ocpp/errors.ts)
- Handlers e roteador: [handlers.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/ocpp/handlers.ts), [router.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/ocpp/router.ts)
- Estado: [connectionManager.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/connectionManager.ts), [heartbeatMonitor.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/heartbeat/heartbeatMonitor.ts), [chargerState.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/chargers/chargerState.ts)
- Frota e reconexão: [fleetRegistry.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/fleet/fleetRegistry.ts), [reconnectionWatcher.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/fleet/reconnectionWatcher.ts)
- Configuração: [env.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/config/env.ts)

> Nota de escopo: este documento **não altera** o NEW_IGE2A_CSMS. Ele descreve o comportamento atual da implementação de referência.
