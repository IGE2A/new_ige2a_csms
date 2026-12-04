# Relatório técnico — Requisitos mínimos de um CSMS para comunicação confiável com carregadores

Escopo: OCPP 1.6J. Somente o que é necessário para comunicação funcional.

> **Escopo de atuação:** este relatório serve para corrigir e melhorar **exclusivamente o CSMS ANTIGO**. O **CSMS NOVO não deve ser alterado em nada** — ele é a implementação de referência validada e permanece intacto. As referências de código deste repositório (NEW_IGE2A_CSMS) são usadas apenas como padrão técnico de comparação (leitura), nunca como alvo de modificação.

---

## 1. Requisitos mínimos de comunicação

| # | Requisito | Evidência de referência |
|---|---|---|
| 1.1 | Servidor WebSocket (RFC 6455) escutando em porta TCP acessível à rede do carregador. O CSMS é servidor; o carregador é sempre o cliente e inicia a conexão. | [ocppWebSocketServer.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/ocppWebSocketServer.ts#L95-L109) |
| 1.2 | Endpoint estável com a identidade no path: `/ocpp/CentralSystemService/{chargePointId}`. Sem ID → HTTP 400; path fora da rota → HTTP 404, ambos com motivo registrado. | [ocppWebSocketServer.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/ocppWebSocketServer.ts#L165-L198) |
| 1.3 | `chargePointId` da URL idêntico ao ident de sessão; colisão de ID substitui a sessão anterior (uma sessão ativa por carregador). | [ocppWebSocketServer.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/ocppWebSocketServer.ts#L249-L276) |
| 1.4 | Negociação de subprotocolo (`Sec-WebSocket-Protocol`) com as variantes OCPP 1.6 aceitas; o valor ecoado deve ser sempre um dos oferecidos pelo cliente. Política de fallback leniente explícita e configurável. | [ocppWebSocketServer.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/ocppWebSocketServer.ts#L70-L84) |
| 1.5 | Framing OCPP-J: `CALL [2,uid,action,payload]`, `CALLRESULT [3,uid,payload]`, `CALLERROR [4,uid,code,desc,details]`, validado com parsing defensivo. | [protocol.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/ocpp/protocol.ts#L16-L79) |
| 1.6 | Toda `CALL` recebida gera exatamente uma resposta correlacionada por `uniqueId`; frame inválido gera `CALLERROR` correlacionado quando o `uniqueId` é recuperável e nunca derruba o socket. | [chargerSession.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/chargerSession.ts#L180-L216) |
| 1.7 | `BootNotification` respondido com `{"status":"Accepted","currentTime":"<ISO-8601>","interval":<s>}`; o `interval` é o heartbeat negociado por estação. | [handlers.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/ocpp/handlers.ts#L53-L65) |
| 1.8 | Heartbeat com CALLRESULT contendo `currentTime`; janela de avaliação derivada do intervalo efetivamente negociado, não de valor global. | [heartbeatMonitor.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/heartbeat/heartbeatMonitor.ts#L107-L142) |
| 1.9 | Keepalive WebSocket (ping/pong) e watchdog de inatividade, com valores maiores que o intervalo de heartbeat do carregador. | [chargerSession.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/chargerSession.ts#L129-L172) |
| 1.10 | Limite de tamanho de mensagem e timeout em comandos CSMS → carregador. | [env.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/config/env.ts#L104-L109) |
| 1.11 | Todas as mensagens (entrada e saída) registradas em log com `id`, direção, `uniqueId`, ação, status e erro. | [chargerSession.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/chargerSession.ts#L281-L306) |
| 1.12 | Observabilidade do handshake: registrar path solicitado, IP de origem, `User-Agent`, subprotocolos oferecidos, protocolo negociado e decisão (aceito/rejeitado) — sem isso não se distingue "não chegou" de "chegou e foi rejeitado". | [ocppWebSocketServer.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/ocppWebSocketServer.ts#L41-L66) |
| 1.13 | TLS (`wss://`) terminado por proxy reverso com `Upgrade`/`Connection` preservados e timeout de proxy maior que o heartbeat. | [env.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/config/env.ts#L86-L93) |
| 1.14 | Relógio sincronizado (NTP) no CSMS e no carregador; timestamps ISO-8601. | [handlers.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/ocpp/handlers.ts#L53-L65) |

## 2. Funcionalidades essenciais para troca de dados em tempo real

**Recebidas do carregador (obrigatórias para operação):**
- `BootNotification` — identidade e intervalo de heartbeat.
- `Heartbeat` — prova de vida do socket e negociação de intervalo.
- `StatusNotification` — estado por conector (`connectorId`, `status`, `errorCode`).
- `Authorize` — validação de `idTag`.
- `StartTransaction` / `StopTransaction` — ciclo de transação com `transactionId` correlacionado.
- `MeterValues` — leituras de energia com `measurand`, `unit`, `phase`, `timestamp`.

**Enviadas pelo CSMS:**
- `RemoteStartTransaction` / `RemoteStopTransaction` — controle de sessão de carga (`RemoteStopTransaction` exige `transactionId` válido).
- `TriggerMessage` — solicitação direcionada de `Heartbeat`, `StatusNotification` ou `MeterValues`.
- `Reset` e `UnlockConnector` — operação básica de campo.

**Comportamento obrigatório do sistema:**
- Estado por conector e por transação mantido em memória e sincronizado a cada evento (conexão, desconexão, heartbeat, mudança de status).
- Sessão única ativa por `chargePointId`; nova conexão do mesmo ID substitui a anterior com fechamento limpo.
- `OFFLINE` determinado pelo estado do socket WebSocket, nunca pela ausência isolada de heartbeat.
- Classificação de heartbeat em `NORMAL` / `ATRASADO` / `CRITICO` / `SEM_DADOS` com base no intervalo negociado.
- Diagnóstico automático por carregador com severidade (`OK`, `ATENCAO`, `CRITICO`) e evidência associada.
- Rejeição de ação desconhecida com `NotImplemented`, sem encerrar a conexão.

Referências: [handlers.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/ocpp/handlers.ts#L165-L176), [router.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/ocpp/router.ts#L7-L18), [heartbeatMonitor.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/heartbeat/heartbeatMonitor.ts#L154-L185), [diagnosis.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/diagnostics/diagnosis.ts#L44-L176).

## 3. Pontos de verificação obrigatórios para diagnóstico de falhas de conexão

Executar na ordem; o primeiro ponto que falhar é o ponto de parada:

1. **Alcançabilidade**: DNS do host resolve na rede do carregador; porta TCP acessível; firewall/whitelist/NAT liberados; sem isolamento de clientes na Wi-Fi.
2. **Chegada do handshake**: existe registro da tentativa de upgrade (path, IP, `User-Agent`, subprotocolos)? Ausência total = problema de rede/rota no carregador.
3. **Decisão do handshake**: `accepted`, `accepted_without_protocol`, `rejected_path` (404), `rejected_no_id` (400) ou `rejected_protocol` (400). Rejeição comprova que o carregador chegou e a configuração está errada.
4. **Sessão**: `connectionId` criado, `registration` = `ACCEPTED` após `BootNotification`.
5. **Mensagens obrigatórias**: `BootNotification` recebido e aceito; `StatusNotification` de entrada recebido; `Heartbeat` recorrente.
6. **Erros de protocolo**: `CALLERROR`, `parseError` e `CALL` sem resposta correlacionada (correlação pendente).
7. **Latência e reconexões**: latência média/máxima de heartbeat; contagem de reconexões da sessão.
8. **Socket vivo x heartbeat**: socket aberto sem heartbeat = `SEM_DADOS`/`ATRASADO` (firmware ou janela de envio); socket fechado = `OFFLINE` (rede ou dispositivo).
9. **Persistência**: se o estado é persistido, verificar se a falha de escrita não interrompeu o fluxo OCPP e se o estado em memória e banco estão coerentes.
10. **Ambiente**: certificado TLS válido e confiável pelo firmware; relógio sincronizado; MTU/fragmentação; timeout do proxy maior que o heartbeat.

Referências: [ocppWebSocketServer.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/ocppWebSocketServer.ts#L33-L66) (decisões de upgrade), [diagnosis.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/diagnostics/diagnosis.ts#L57-L161) (findings consolidados).

## 4. Critérios de validação de funcionamento adequado

Uma integração só é considerada validada quando **todos** os critérios abaixo forem comprovados por evidência:

| # | Critério | Evidência exigida |
|---|---|---|
| 4.1 | Handshake aceito com subprotocolo OCPP 1.6 negociado. | Registro do evento de upgrade com protocolo negociado. |
| 4.2 | Sessão `CONNECTED` e `registration = ACCEPTED`. | Registro de conexão + resposta `Accepted` ao `BootNotification`. |
| 4.3 | `StatusNotification` recebido e refletido no estado do conector. | Mensagem recebida com CALLRESULT correspondente. |
| 4.4 | Heartbeat `NORMAL` por N ciclos consecutivos, com `delayedCount` estável. | Status de heartbeat por carregador em janela contínua. |
| 4.5 | Zero `CALLERROR`/`parseError` e zero correlações pendentes na janela avaliada. | Log de mensagens filtrado por status `failed`. |
| 4.6 | Reconexão após queda forçada: novo `connectionId`, novo Boot, Status e Heartbeat retomados. | Teste de queda com código 1012 e reconexão observada. |
| 4.7 | Comandos CSMS → carregador com resposta dentro do timeout. | Par `CALL`/`CALLRESULT` correlacionado e tempo de resposta. |
| 4.8 | Estado coerente após restart do CSMS (quando há persistência). | Comparação pré/pós-restart de identidade, status e última atividade. |
| 4.9 | Ensaio com **hardware real**: dispositivo ligado, URL do firmware com o ID exato, simuladores desligados. | Sessão física observada no log ao vivo. |

Referência dos limiares usados: [env.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/config/env.ts#L95-L123) — heartbeat 60 s, tolerância 15 s, crítico 120 s, ping 25 s, pong 10 s, watchdog 180 s, mensagem máx. 256 KB, sonda 60 s / timeout 5 s.

## 5. Itens NÃO necessários para o funcionamento básico da comunicação

- Interface de monitoramento web/SSE e dashboards de KPI.
- Persistência em banco (Supabase/PostgreSQL): a comunicação OCPP funciona em memória.
- Sonda de disponibilidade via `TriggerMessage` (firmwares como Teison podem rejeitar — não é pré-requisito de comunicação).
- Frota pré-cadastrada (`fleet.json`) e watcher de reconexão.
- Atualização de firmware/OTA, `DiagnosticsStatusNotification`, `FirmwareStatusNotification`.
- `DataTransfer` e integrações de fornecedor.
- Smart charging / perfis de carga, OCPP 2.0.1, Plug & Charge (ISO 15118), reservas de conector.
- Tarifação, faturamento, pagamento e integração com gateway.
- Multi-tenancy, RBAC avançado, alertas externos, retenção de log de longo prazo.
- Ajuste fino de tolerâncias, métricas de latência e classificação de reconexão.

---

> **Lembrete final:** todos os requisitos deste relatório devem ser aplicados **somente no CSMS ANTIGO**. O **CSMS NOVO não deve ser modificado em nada**; ele serve apenas como padrão de referência técnica para comparação.
