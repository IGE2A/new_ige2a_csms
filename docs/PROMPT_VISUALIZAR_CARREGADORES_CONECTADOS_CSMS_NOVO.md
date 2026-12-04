# Prompt de instruções: CSMS ANTIGO visualizando os carregadores conectados ao CSMS NOVO

## 0. Escopo e limite de atuação (ler antes de tudo)

- O alvo desta implementação é **exclusivamente o CSMS ANTIGO** (`IGE2A_CSMS`).
- O **CSMS NOVO** (`NEW_IGE2A_CSMS`) é **fonte de leitura**. Não alterar, não refatorar, não migrar e não reiniciar nada do CSMS NOVO por causa deste trabalho.
- Este repositório (`NEW_IGE2A_CSMS`) é usado **somente como referência de contrato** (rotas, campos, autenticação). É leitura, não alvo de mudança.
- Toda implementação e toda correção acontecem **apenas no CSMS ANTIGO**.
- Se em algum momento a conclusão indicar "alterar o CSMS NOVO", isso está fora de escopo: registre como observação e resolva do lado do ANTIGO.

## 1. Objetivo

Permitir que o **CSMS ANTIGO** visualize, de forma **somente leitura** e em tempo quase real, **quais carregadores estão conectados (socket OCPP ativo) ao CSMS NOVO**, sem interferir na comunicação OCPP nem reabrir o canal OCPP no legado.

## 2. Papel

Você é um engenheiro backend atuando no CSMS ANTIGO. Trabalhe apenas com dados observados no código e no runtime. Não presuma comportamento de endpoint, não invente campo e não proponha correção no NOVO. Primeiro comprove o contrato; depois implemente a leitura.

## 3. Fatos de referência (contratos reais do CSMS NOVO)

Tudo abaixo foi conferido no código do NOVO. Use como fonte de verdade.

### 3.1 Endpoints disponíveis

| Método e rota | Autenticação | Papel para este trabalho |
|---|---|---|
| `GET /health` | nenhuma | Sinal barato de vida. Devolve `connectedChargers` (contagem). Ver [routes.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/http/routes.ts#L169-L175). |
| `GET /api/chargers` | `x-api-key` | **Fonte principal** da lista. Devolve todos os IDs conhecidos com o campo booleano `connected`. Ver [routes.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/http/routes.ts#L218-L221) e a montagem em [mergeOverview](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/http/routes.ts#L117-L138). |
| `GET /api/overview` | `x-api-key` | Mesma lista de `/api/chargers` mais `messageStats` e `fleetSummary`. Ver [routes.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/http/routes.ts#L211-L216). |
| `GET /api/fleet` | `x-api-key` | Frota conhecida e status de reconexao (`CONNECTED` x `AWAITING_RECONNECTION`). Ver [routes.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/http/routes.ts#L224-L232). |
| `GET /api/chargers/:chargePointId` | `x-api-key` | Detalhe de um carregador (estado, heartbeat, conector, mensagens recentes). `404` quando o ID e desconhecido. Ver [routes.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/http/routes.ts#L234-L253). |
| `GET /api/connections` | `x-api-key` | Snapshot do gerenciador de conexoes (transporte, registro, operacao). Ver [routes.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/http/routes.ts#L296). |
| `GET /api/public/status` | **nenhuma** | Visao minima read-only **sem API key**. Ver [routes.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/http/routes.ts#L179-L209). **ATENCAO:** lista apenas os IDs configurados em `OCPP_PUBLIC_STATUS_IDS`; nao e a frota inteira. Ver [env.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/config/env.ts#L100-L107). |
| `GET /api/stream` | `x-api-key` | Stream SSE em tempo real. Ver secao 3.3. |
| `GET /ws/monitor` | upgrade cru (sem o hook de API key de `/api/*`) | Canal WebSocket de monitoramento. Ver [app.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/app.ts#L303-L313). |

### 3.2 Formato de `GET /api/chargers`

Cada item da lista `chargers[]` tem os campos abaixo (montados em [mergeOverview](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/http/routes.ts#L127-L137)):

```json
{
  "chargePointId": "IGE2A-0435",
  "connected": true,
  "connection": { "registration": "REGISTERED", "operational": "AVAILABLE", "lastMessageAt": "2026-11-17T14:03:21.000Z" },
  "heartbeat": { "classification": "NORMAL", "connectionStatus": "ONLINE", "lastHeartbeatAt": "2026-11-17T14:03:10.000Z" },
  "charger": { "vendor": "...", "model": "...", "connectors": [], "meterReadings": [], "activeTransactions": [] },
  "fleet": null,
  "availabilityProbe": null
}
```

Regra de leitura: o campo **`connected`** e a fonte direta de "esta conectado agora" (equivale a `wsServer.isConnected(chargePointId)`). Os campos `connection.registration` e `connection.operational` sao complementares. As classificacoes de heartbeat validas sao `NORMAL | ATRASADO | CRITICO | OFFLINE | SEM_DADOS` e `connectionStatus` e `ONLINE | OFFLINE`, conforme [types.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/domain/types.ts#L84-L100).

O envelope de `/api/chargers` inclui ainda:

```json
{
  "fleetSummary": { "enabled": true, "total": 2, "awaitingReconnection": 0, "connected": 2 }
}
```

`fleetSummary` e util como contador de cabecalho ("X de TOTAL conectados"). Ver [fleetSummary](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/http/routes.ts#L140-L153).

### 3.3 Stream SSE em tempo quase real

`GET /api/stream` emite eventos nomeados. Ver [routes.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/http/routes.ts#L344-L407).

| Evento | Quando | Conteudo util |
|---|---|---|
| `snapshot` | na abertura | `chargers[]` (mesma forma de 3.2), `fleet`, `heartbeat`, `messageStats`. |
| `connection` | conexao/desconexao/rejeicao/substituicao | `chargePointId`, `eventType` (`accepted` / `closed` / `rejected` / `replaced` ...). |
| `charger-state` | mudanca de estado do carregador | `chargePointId` + `charger` atualizado. |
| `fleet-status` | mudanca de status de reconexao | membro e novo status. |
| `heartbeat` | a cada 5 s | lista de heartbeat por carregador. |

### 3.4 Autenticacao

- Rotas `/api/*` exigem o header **`x-api-key`** com o valor de `CSMS_API_KEY`, exceto `/api/public/status`. Ver [routes.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/http/routes.ts#L158-L167).
- As rotas `/integration/v1/*` usam uma chave **dedicada** `x-integration-key` (`INTEGRATION_API_KEY`), distinta de `CSMS_API_KEY`. Ver [routes.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/integration/routes.ts#L95-L107).
- Para visualizacao (somente leitura) use `CSMS_API_KEY` em `/api/*`. Nao reutilize a `INTEGRATION_API_KEY` para isto.

### 3.5 Topologia (dispensa exposicao publica)

Os dois CSMS rodam na **mesma VM** (`ige2a-charger-v2`): ANTIGO em `:3000`, NOVO em `:3100`, conforme [ARQUITETURA_INTEGRADA_DUAL_CSMS.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/docs/ARQUITETURA_INTEGRADA_DUAL_CSMS.md#L40-L42). Portanto a chamada do ANTIGO ao NOVO e **interna** (`http://127.0.0.1:3100`), sem firewall nem TLS. Nao exponha a porta 3100 na internet para este fim.

## 4. Abordagem recomendada

**PULL (o ANTIGO consulta o NOVO).** E a opcao com menor risco e menor superficie: nao altera nada no NOVO, usa endpoints ja existentes e ja validados, e entrega a lista de conectados com o campo `connected`.

- Fonte principal: `GET /api/chargers` (roster completo, com `connected` por carregador).
- Atualizacao em tempo quase real: `GET /api/stream` (SSE) para reagir a `connection` e `charger-state`; ou **poll** de `/api/chargers` em intervalo curto (ex.: 5 s) se preferir nao manter conexao persistente.
- Alternativa sem credencial: `GET /api/public/status` **somente** se os IDs desejados estiverem em `OCPP_PUBLIC_STATUS_IDS`; caso contrario, nao e um roster completo e nao serve para a visao geral.

Nao e necessario implementar push para esta finalidade. O push existente (F3) cobre `connector.status`/`session.*` e e complementar, nao a fonte de "quem tem socket aberto" (ver secao 9).

## 5. Blocos de execução (no CSMS ANTIGO)

### Bloco 1, Descoberta e confirmacao
- Localizar no ANTIGO onde o status de carregadores e exibido hoje (painel, endpoint de leitura, tela admin).
- Confirmar a configuracao de saida HTTP para o NOVO: base `http://127.0.0.1:3100`, `CSMS_API_KEY`.
- Confirmar que o ANTIGO ja possui cliente HTTP reutilizavel (evitar criar um segundo padrao de rede).

### Bloco 2, Endpoint alvo
- Consumir `GET {NOVO}/api/chargers`.
- Se o consumo for do detalhe, usar `GET {NOVO}/api/chargers/:chargePointId`.
- Reconhecer `404` no detalhe como "ID desconhecido" (nao como "desconectado").

### Bloco 3, Contrato de dados
- Ler `chargePointId`, `connected`, `connection.registration`, `connection.operational`, `connection.lastMessageAt`, `heartbeat.classification`, `heartbeat.connectionStatus` e `charger.connectors[]`.
- Derivar o resumo do cabecalho de `fleetSummary` (`connected` / `total`).
- Nao depender de campo nao documentado na secao 3.

### Bloco 4, Autenticacao
- Enviar `x-api-key: <CSMS_API_KEY>` em toda chamada a `/api/*`.
- Nunca enviar a `INTEGRATION_API_KEY` neste fluxo.
- Nunca embutir a chave no frontend do ANTIGO; a chamada parte do backend.

### Bloco 5, Atualizacao
- Opcao A (recomendada para simplicidade): poll de `GET /api/chargers` a cada 5 s.
- Opcao B (tempo real): manter `GET /api/stream` aberto e reagir a `connection` e `charger-state`, reconciliando o roster pelo `snapshot` inicial.
- Tratar reconexao do stream com backoff; nunca bloquear a thread principal do ANTIGO.

### Bloco 6, Erros e resiliencia
- GET nao deve lancar para a camada de UI: cada falha vira estado "edge indisponivel" ou ultimo valor conhecido com marcacao de "desatualizado".
- Tratar `401` (chave invalida), `404` (ID desconhecido no detalhe), timeout e erro de rede.
- Preservar o funcionamento do ANTIGO quando o NOVO estiver fora.

### Bloco 7, Identidade
- O `chargePointId` do NOVO deve ser o **mesmo valor normalizado** (mesmo casing e sem espacos) do `chargeBoxId` do ANTIGO, conforme [ARQUITETURA_INTEGRADA_DUAL_CSMS.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/docs/ARQUITETURA_INTEGRADA_DUAL_CSMS.md#L342-L354).
- Se houver divergencia de chave, registrar como pendencia de mapeamento; nao renomear dados em producao sem autorizacao.

### Bloco 8, Visualizacao minima
Exibir, por carregador, no minimo:
- `chargePointId`
- status conectado x desconectado (de `connected`)
- registro (`connection.registration`) e operacao (`connection.operational`)
- ultima comunicacao (`connection.lastMessageAt`)
- classificacao do heartbeat (`heartbeat.classification`)

## 6. Regras de execução

1. Comprovar o contrato antes de consumir: uma chamada real ao NOVO (ver secao 8.1) e evidencia obrigatoria.
2. Fato observado e hipotese em campos separados. Sem evidencia, o resultado e "INCONCLUSIVO", nunca "provavelmente".
3. Nenhuma alteracao no CSMS NOVO. Ele e referencia de leitura.
4. Nao executar acao destrutiva (limpar base, resetar dispositivo, alterar producao) sem autorizacao explicita.
5. Toda correcao e implementada apenas no ANTIGO.
6. Tratar chamadas ao NOVO como nao criticas: falha de leitura nunca derruba o ANTIGO.
7. Nao expor `CSMS_API_KEY` nem `INTEGRATION_API_KEY` em respostas HTTP, logs publicos ou frontend.

## 7. Formato de saida obrigatorio

1. **Resumo executivo** (max. 5 linhas): o que foi implementado e onde.
2. **Evidencia de contrato**: comando de verificacao executado e resposta resumida (sem vazar a chave).
3. **Arquivos alterados no ANTIGO** com caminho e linha.
4. **Contrato consumido**: rota, metodo, header, campos lidos.
5. **Classificacao**: IMPLEMENTADO (codigo alterado) x VALIDADO (comportamento comprovado) x PUBLICADO (em ambiente).
6. **Pendencias e riscos** (ex.: divergencia de `chargeBoxId`, ausencia de credencial, timeout).

## 8. Criterios de aceite e validacao

### 8.1 Verificacao do contrato (executar na VM, loopback)

```bash
curl -s -H "x-api-key: $CSMS_API_KEY" http://127.0.0.1:3100/api/chargers | head -c 800
curl -s http://127.0.0.1:3100/health
```

Nota de rede: VMs GCP nao possuem hairpin NAT; teste pelo loopback/VM, nao pelo IP externo.

### 8.2 Aceite
- A tela/endpoint do ANTIGO lista os mesmos `chargePointId` que o NOVO reporta e marca como conectados exatamente os que tem `connected = true`.
- Desconectar um carregador no NOVO reflete no ANTIGO no intervalo escolhido (poll) ou imediatamente (SSE `connection`).
- NOVO indisponivel: o ANTIGO nao quebra e sinaliza "indisponivel/desatualizado".
- Nenhum arquivo do NOVO alterado.
- `typecheck` e build do ANTIGO verdes; testes existentes do ANTIGO sem regressao.

## 9. Alternativa complementar (nao obrigatoria)

O NOVO ja possui o push de telemetria F3 (outbox + webhook HMAC) que envia `connector.status` e `session.*` ao endpoint de ingresso do ANTIGO (`POST /v1/integration/ocpp/events`, header `x-signature` HMAC-SHA256), conforme [types.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/integration/types.ts#L55-L82) e [telemetryProducer.ts](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/integration/telemetryProducer.ts#L329-L348).

Limite importante: esse push e orientado a evento OCPP (`StatusNotification`, `MeterValues`, transacao). Ele **nao** substitui a leitura de "socket conectado", pois nao emite um evento dedicado de abertura/fecho de socket. Para "quem esta conectado agora", a fonte autoritativa continua sendo o PULL em `/api/chargers` (`connected`). Use o push apenas como enriquecimento (status do conector, sessao), nunca como roster.

## 10. Lembrete final

O resultado deste trabalho e dar visibilidade no **CSMS ANTIGO**. O CSMS NOVO permanece intacto em qualquer hipotese.
