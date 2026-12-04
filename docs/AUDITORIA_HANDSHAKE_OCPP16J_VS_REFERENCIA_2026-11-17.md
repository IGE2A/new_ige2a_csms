# Auditoria — Handshake OCPP 1.6J: Operacional vs. Referência (NOVO)

**Objetivo:** executar o checklist da seção 5 do relatório de estado do CSMS operacional, comparando o comportamento observado no código do **CSMS operacional** (`IGE2A_CSMS`) com o **CSMS NOVO** (`NEW_IGE2A_CSMS`), atuando este como implementação de referência/auditor.

**Data:** 2026-11-17
**Método:** leitura direta de código-fonte (read-only) em ambos os repositórios, com extração de trechos e números de linha. Nenhum arquivo foi alterado.

**Nível de evidência:**
- **Implementação** — código existe e foi lido (evidência direta nesta auditoria).
- **Runtime/produção** — observado em ambiente real (logs da VM, sonda 101, contadores). Esses dados vêm do relatório de entrada e **não** foram reproduzidos nesta auditoria.

> **Regra de escopo vigente:** correções aplicam-se **somente ao CSMS operacional**. O CSMS NOVO é referência e **não deve ser alterado**.

---

## 1. Matriz de conformidade (checklist seção 5)

Legenda de classificação: **CONFORME** (operacional alinhado à referência) · **DIVERGENTE** (comportamento difere) · **N/A** (não aplicável).

| # | Critério | Operacional (`IGE2A_CSMS`) | Referência (`NEW_IGE2A_CSMS`) | Classificação |
|---|---|---|---|---|
| 1 | **Path** | 400 `Bad Request` sem ID (motivo `missing_charge_box_id`); 404 `Not Found` fora da rota; ID por último segmento ou query `charge_box_id`/`id` | 400 `rejected_no_id`; 404 `rejected_path`; mesma extração de ID | **CONFORME** |
| 2 | **Subprotocolo** | 24 variantes (inclui `ocpp1_6`, `ocpp-1.6`, caixa alta, família `socpp*`); case-insensitive; eco exato | 8 variantes (`ocpp1.6(j)`, `ocpp.1.6(j)`, `socpp1.6(j)`, `socpp.1.6(j)`); case-insensitive; eco exato | **DIVERGENTE** (conjunto de variantes; eco/case iguais) |
| 3 | **Fallback** | `OCPP_LENIENT_PROTOCOL_FALLBACK`; default `'1'` (ligado); aceita **sem eco**; não exige ID no inventário (só audita) | Mesma flag; default `true`; aceita **sem eco** | **CONFORME** (op. faz auditoria de inventário a mais) |
| 4 | **Framing OCPP-J** | `return` silencioso em JSON inválido e em `msgType !== 2` — **sem `CALLERROR`** (G1) | `CALLERROR` correlacionado quando `uniqueId` é recuperável; nunca derruba o socket | **DIVERGENTE** |
| 5 | **Boot** | `Accepted` + `currentTime` ISO + `interval: 60` **hardcoded** (G2) | `Accepted` + `currentTime` ISO + `interval` configurável (default 60), propagado ao monitor | **DIVERGENTE (parcial)** |
| 6 | **Heartbeat** | Janela **global fixa** (`OPERATIONAL_STALE_MS=300000`); sem classificação (G2) | Janela **derivada do intervalo negociado** + tolerância/crítico; classificação `NORMAL/ATRASADO/CRITICO/SEM_DADOS/OFFLINE` | **DIVERGENTE** |
| 7 | **Keepalive/watchdog** | ping 30s (piso = intervalo de heartbeat); deadline de pong = 30s; watchdog 5 min | ping 25s; pong timeout dedicado 10s; watchdog 3 min | **DIVERGENTE (parcial)** — capacidade equivalente, parâmetros/semântica distintos |
| 8 | **Supersede** | 1 sessão por ID; `close(1000,'superseded by new connection')`; guarda `isCurrentSocket()` | 1 sessão por ID; `supersede()` com `close(1000,'superseded by new connection')` | **CONFORME** |
| 9 | **Observabilidade** | `[WS-UPGRADE]` (path/IP/UA/protocolos oferecidos/host) + `[OCPP-WS] accepted` + eventos `ocpp.*` | `UpgradeAttemptEvent` com `decision` (enum) + `ConnectionEvent` + `resolveRemoteIp` (X-Forwarded-For) | **CONFORME** |
| 10 | **Robustez** | Sem `maxPayload` → default `ws` v8 (**100 MiB**); erro de socket não derruba processo (G3) | `maxMessageBytes` **definido mas não aplicado** → também default `ws`; erro não derruba processo | **CONFORME** (lacuna **compartilhada**) |

**Resumo:** 5 CONFORME · 5 DIVERGENTE (2 dos quais parciais). As divergências concentram-se em **framing (G1)**, **janela de heartbeat/Boot (G2)**, **parâmetros de keepalive** e **conjunto de subprotocolos**.

### 1.1 Evidências por item

**1 — Path**
- Operacional: [ocppWsAdapter.ts L718-L733](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/adapters/ocppWsAdapter.ts#L718-L733) · [L815-L816](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/adapters/ocppWsAdapter.ts#L815-L816).
- Referência: [ocppWebSocketServer.ts L68](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/ocppWebSocketServer.ts#L68) · [L165-L198](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/ocppWebSocketServer.ts#L165-L198) · [app.ts L285-L305](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/app.ts#L285-L305).

**2 — Subprotocolo**
- Operacional: [ocppWsAdapter.ts L168-L179 (Set com 8 grupos, 24 valores literais)](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/adapters/ocppWsAdapter.ts#L168-L179) · [L738 (find case-insensitive)](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/adapters/ocppWsAdapter.ts#L738) · [L780-L786 (eco exato)](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/adapters/ocppWsAdapter.ts#L780-L786).
- Referência: [ocppWebSocketServer.ts L70-L84 (Set com 8 valores)](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/ocppWebSocketServer.ts#L70-L84) · [L103-L108](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/ocppWebSocketServer.ts#L103-L108) · [L238-L242 (eco exato)](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/ocppWebSocketServer.ts#L238-L242).
- **Observação de risco:** a referência **não reconhece** `ocpp1_6`, `ocpp1_6j`, `ocpp-1.6`, `ocpp-1.6j`. Como o fallback está ligado na referência, um firmware Teison que ofereça `ocpp1_6` ainda conecta — porém **sem eco** do subprotocolo. Alinhar o operacional à lista da referência **reduziria** a compatibilidade; a divergência aqui é intencional no operacional.

**4 — Framing (G1)**
- Operacional: [ocppService.ts L807-L811 (`catch { return; }` e `if (msgType !== 2) return;`)](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/application/services/ocppService.ts#L807-L811) · [ocppWsAdapter.ts L554-L567 (evento `ocpp.message.invalid`, sem resposta ao cliente)](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/adapters/ocppWsAdapter.ts#L554-L567).
- Referência: [protocol.ts L16-L79 (`parseOcppFrame`)](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/ocpp/protocol.ts#L16-L79) · [chargerSession.ts L174-L199 (`CALLERROR` correlacionado)](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/chargerSession.ts#L174-L199) · [L218-L265 (`handleCall`)](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/chargerSession.ts#L218-L265).

**5/6 — Boot e Heartbeat (G2)**
- Operacional: [ocppService.ts L830 (`interval: 60`)](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/application/services/ocppService.ts#L830) · [L887 (Heartbeat — só `currentTime`)](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/application/services/ocppService.ts#L887) · [connectionManager.ts L73 e L132-L144 (`OPERATIONAL_STALE_MS`, `ONLINE/DEGRADED/OFFLINE`)](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/application/connection/connectionManager.ts#L132-L144).
- Referência: [handlers.ts L53-L65 (Boot + heartbeat)](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/ocpp/handlers.ts#L53-L65) · [heartbeatMonitor.ts L154-L162 (`classify`)](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/heartbeat/heartbeatMonitor.ts#L154-L162) · [env.ts L96-L109](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/config/env.ts#L96-L109).

**7 — Keepalive/watchdog**
- Operacional: [ocppWsAdapter.ts L435-L467](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/adapters/ocppWsAdapter.ts#L435-L467) (ping `OCPP_WS_PING_INTERVAL_MS` default 30000; pong deadline = `pingIntervalMs`; watchdog `OCPP_WATCHDOG_TIMEOUT_MS` default 300000).
- Referência: [chargerSession.ts L129-L172](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/chargerSession.ts#L129-L172) (ping 25000; pong timeout dedicado 10000; watchdog 180000 via [env.ts L104-L106](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/config/env.ts#L104-L106)).
- **Nota:** no operacional o *deadline* de pong é o próprio intervalo de ping (30s), enquanto a referência separa ping (25s) de pong timeout (10s). A referência detecta pong ausente mais rápido.

**8 — Supersede**
- Operacional: [ocppWsAdapter.ts L225-L234](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/adapters/ocppWsAdapter.ts#L225-L234) · [L587-L609 (`isCurrentSocket`)](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/adapters/ocppWsAdapter.ts#L587-L609).
- Referência: [ocppWebSocketServer.ts L249-L276](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/ocppWebSocketServer.ts#L249-L276) · [chargerSession.ts L337-L349 (`supersede`)](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/chargerSession.ts#L337-L349).

**9 — Observabilidade**
- Operacional: [server.ts L303-L307 (`[WS-UPGRADE]`)](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/server.ts#L303-L307) · [ocppWsAdapter.ts L413-L426 (`[OCPP-WS] accepted`)](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/adapters/ocppWsAdapter.ts#L413-L426).
- Referência: [ocppWebSocketServer.ts L49-L66 (`UpgradeAttemptEvent`)](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/ocppWebSocketServer.ts#L49-L66) · [app.ts L225-L273](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/app.ts#L225-L273).

**10 — Robustez (G3)**
- Operacional: [ocppWsAdapter.ts L134 (`new WebSocketServer({ noServer: true })` — sem `maxPayload`)](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/adapters/ocppWsAdapter.ts#L134) · [server.ts L57-L65 (handlers globais não fatais)](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/server.ts#L57-L65).
- Referência: [env.ts L107 (`maxMessageBytes`, default 262144)](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/config/env.ts#L107) · [ocppWebSocketServer.ts L103-L108 (não recebe `maxPayload`)](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/transport/ocppWebSocketServer.ts#L103-L108) · [index.ts L28-L33 (handlers globais)](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/src/index.ts#L28-L33).
- Ambos usam `ws ^8.18.3`; o default efetivo dessa lib é **100 MiB**.

---

## 2. Avaliação das divergências registradas (G1–G7)

| ID | Sev. (report) | Status na auditoria | Evidência / nota |
|---|---|---|---|
| **G1** | Média | **CONFIRMADO** | `return` silencioso em [ocppService.ts L807-L811](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/application/services/ocppService.ts#L807-L811). Divergência real vs referência, que emite `CALLERROR` correlacionado. |
| **G2** | Média | **CONFIRMADO** | Janela global fixa e `interval: 60` constante ([connectionManager.ts L73/L132-L144](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/application/connection/connectionManager.ts#L132-L144), [ocppService.ts L830](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/application/services/ocppService.ts#L830)); referência deriva do intervalo negociado e classifica. |
| **G3** | Baixa | **CONFIRMADO — porém compartilhado** | Operacional sem `maxPayload` ([L134](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/adapters/ocppWsAdapter.ts#L134)). **A referência também não aplica** o teto (`maxMessageBytes` definido e não usado). O "padrão" não cobre este item. |
| **G4** | **Alta** | **PARCIALMENTE CONFIRMADO (nuance)** | `src/scripts/ocpp16_simulator.ts` **não existe** no repositório; porém `dist/scripts/ocpp16_simulator.js` **existe** localmente. `pm2 start` funciona enquanto o `dist` pré-existir; um build limpo (sem a fonte) **não** gera o artefato. Risco real = **deploy frágil/dívida**, não falha imediata. |
| **G5** | Média | **CONFIRMADO** | `HOST=0.0.0.0` em [ecosystem.config.js L14](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/ecosystem.config.js#L14) — decisão explícita, bypassa o Caddy. |
| **G6** | Baixa | **CONFIRMADO** | `ocpp.ping.timeout`/`pong_timeout` coerente com o deadline de pong = `pingIntervalMs` (30000) em [ocppWsAdapter.ts L444-L467](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/adapters/ocppWsAdapter.ts#L444-L467). |
| **G7** | Baixa | **CONFIRMADO** | Rota 2.0.1 sem fallback e sem checagem de ID vazio — [ocppWsAdapter.ts L798-L813](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/src/adapters/ocppWsAdapter.ts#L798-L813). |

**Observação de classificação:** o relatório atribuiu **Alta** ao G4. A auditoria mantém a severidade como **Alta para robustez de deploy** (o `src` ausente é dívida estrutural), mas o impacto imediato é menor do que "script inexistente" sugere, pois o artefato `dist` existe.

---

## 3. Divergências priorizadas (alvo: CSMS operacional)

1. **G1 — Framing sem `CALLERROR`** (Média, protocolo). Alinhar ao comportamento da referência: parse inválido com `uniqueId` recuperável deve gerar `CALLERROR` correlacionado, sem derrubar o socket. É o item de maior aderência a OCPP-J.
2. **G2 — Janela de heartbeat e intervalo do Boot** (Média). Derivar a janela do `interval` negociado (por estação) e classificar `NORMAL/ATRASADO/CRITICO/SEM_DADOS`; tornar o `interval` configurável/propagado.
3. **G4 — `ecosystem.config.js` × `dist/scripts/ocpp16_simulator.js`** (Alta para deploy). Restaurar a fonte (`src/scripts/ocpp16_simulator.ts`) **ou** remover/ajustar o app do PM2, para eliminar o risco de build limpo.
4. **G5 — Exposição da porta 3000 em `0.0.0.0`** (Média, infra/segurança). Avaliar bind em loopback atrás do Caddy.
5. **G3 — `maxPayload`** (Baixa, **compartilhado**). Definir teto explícito no operacional (a referência também carece disso; não é, portanto, critério coberto pelo "padrão").
6. **Item 7 — parâmetros de keepalive** (parcial). Avaliar separar pong timeout (10s) do intervalo de ping para detecção mais rápida, como na referência.
7. **G6 / G7** (Baixa). Diagnóstico do simulador (não responde a ping) e padronização/validação da rota 2.0.1.

**Não corrigir às cegas:** o item 2 (conjunto de subprotocolos) é **DIVERGENTE por intenção** — o operacional é mais permissivo (família `socpp*` e variantes underscore/hífen) para firmwares Teison. Alinhar à referência reduziria compatibilidade.

---

## 4. Lacunas compartilhadas (referência também afetada)

- **`maxPayload`** (G3): nem o operacional nem a referência aplicam teto explícito de frame. A referência possui a configuração `maxMessageBytes`, mas ela é **morta** (definida e não utilizada). Consequência: o "padrão de referência" **não** cobre este critério e não deve ser usado como base de conformidade para ele.

---

## 5. Conclusão

- No handshake puro (path, negociação/eco de subprotocolo, fallback, supersede, observabilidade e robustez a erro de socket), o operacional está **CONFORME** à referência.
- As divergências materiais estão no **pós-handshake e framing**: **G1** (ausência de `CALLERROR` correlacionado) e **G2** (janela de heartbeat fixa e `interval` constante) — confirmadas por código e alinhadas ao que a referência já implementa.
- **G4** foi **parcialmente confirmado**: é dívida de deploy (fonte ausente, artefato `dist` presente), com severidade Alta de robustez, mas impacto imediato menor.
- **G3** é **lacuna compartilhada**: a referência também não aplica `maxPayload`; não serve de base de conformidade para esse critério.
- Itens de divergência por **intenção** (conjunto ampliado de subprotocolos) **não** devem ser "corrigidos" para igualar a referência.

**Limites desta auditoria (evidência ≠ validação):**
- Tudo acima é **evidência de código** (implementação). Não foram reproduzidos runtime/produção: sonda 101, contadores de log, sessões físicas e `pm2` na VM — esses dados constam apenas no relatório de entrada.
- O relatório de entrada afirma que os defeitos históricos (case-sensitivity e rejeição por ausência de header) estão corrigidos e em produção (`a498866`, `56eade2`). A auditoria confirma **no código atual** a comparação case-insensitive e o eco exato; a confirmação em produção permanece **não reproduzida aqui**.
