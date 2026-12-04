# Relatório consolidado — Logs obtidos dos carregadores 0435 e 0529 (para reportar ao CSMS antigo)

**Data:** 2026-11-17
**Fonte:** consolidação de todas as evidências registradas nos relatórios do CSMS antigo (`IGE2A_CSMS`) e nos ensaios dos CSMS novos (referência de comparação).
**Alvo do relato:** CSMS antigo (sistema legado em produção).

> Nota de integridade: **não existe log de conexão dos carregadores físicos 0435 e 0529**. Todos os registros abaixo são de **sondas de engenharia e simuladores** que reutilizaram os IDs de produção, ou de ensaios dos CSMS novos como referência. Isto é o que os logs efetivamente mostram — e é o ponto que precisa ser reportado ao CSMS antigo.

Identificadores:

| Apelido | Charge Box ID | Equipamento | Observação |
|---|---|---|---|
| **0435** | `0312209102324230435` | Teison `TeisonMe@7KW` (serial myTeison `TM_324230435`) | físico, AC 7 kW, sem tela |
| **0529** | `0312209102324230529` | Teison `TM_324230529` (previsto) | PIN de engenharia pendente |

---

## 1. Logs do CSMS antigo — ocorrências do ID 0435

### 1.1 Evento de rejeição (única ocorrência com o ID completo)

Fonte: [RELATORIO_DIAGNOSTICO_RAIZ_REJEICAO_0435_2026-11-09.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/RELATORIO_DIAGNOSTICO_RAIZ_REJEICAO_0435_2026-11-09.md) §2.2 e §8.

```json
{"ts":"2026-11-06T17:03:57.601Z","scope":"ocpp.event","event":"ocpp.connection.rejected",
 "chargeBoxId":"0312209102324230435","reason":"invalid_subprotocol_1.6",
 "protocol":"","remoteIp":"201.87.50.179"}
```

| Campo | Valor |
|---|---|
| Timestamp | `2026-11-06T17:03:57.601Z` |
| Evento | `ocpp.connection.rejected` |
| reason | `invalid_subprotocol_1.6` (HTTP 400, antes do WebSocket) |
| protocol | `""` (header `Sec-WebSocket-Protocol` ausente) |
| remoteIp | `201.87.50.179` (não é a VM `34.148.28.79`) |

### 1.2 Bateria de sondas no mesmo emissor (`201.87.50.179`)

Fonte: §3.1 e §8 do mesmo relatório. Sequência em ~40 min no mesmo IP — evidência de que o evento do 0435 é sonda, não firmware:

```
2026-11-06T17:02:57.163  connection.rejected  chargeBoxId=TESTE_0435            reason=invalid_subprotocol_1.6  protocol=""  remoteIp=201.87.50.179
2026-11-06T17:03:57.335  connection.rejected  chargeBoxId=TESTE_0435            reason=invalid_subprotocol_1.6  protocol=""  remoteIp=201.87.50.179
2026-11-06T17:03:57.601  connection.rejected  chargeBoxId=0312209102324230435   reason=invalid_subprotocol_1.6  protocol=""  remoteIp=201.87.50.179
2026-11-06T17:04:34.843  connection.rejected  chargeBoxId=ID_NAO_CADASTRADO_XPTO reason=invalid_subprotocol_1.6  protocol=""  remoteIp=201.87.50.179
2026-11-06T17:22:54.939  connection.rejected  chargeBoxId=XPTO_NAO_EXISTE       reason=invalid_subprotocol_1.6  protocol=""  remoteIp=201.87.50.179
2026-11-06T17:44:47.969  connection.rejected  chargeBoxId=PROBE_MYTEISON_DIAG   reason=invalid_subprotocol_1.6  protocol=""  remoteIp=::ffff:201.87.50.179
2026-11-06T17:45:31.716  connection.rejected  chargeBoxId=PROBE_SOCPP_NOVO_9    reason=invalid_subprotocol_1.6  protocol="socpp1.6"  remoteIp=::ffff:201.87.50.179
2026-11-06T19:25:57.376  connection.rejected  chargeBoxId=(vazio)               reason=missing_charge_box_id    protocol="ocpp1.6"   remoteIp=201.87.50.179
```

Contexto ampliado (2026-11-04 a 11-06, 20 eventos recuperados via `zgrep`): todos com IDs sintéticos (`P05-CHECK-*`, `EXT-TLS-CHECK-*`, `HS-VALID-*`, `HS201-VALID-*`, `PROBE_*`, `IGE2A-TEISON-SIM-7KW-001`, `TESTE_0435`).

### 1.3 Conexões aceitas do ID 0435 (2026-11-09 — simulador, não firmware)

Fonte: [RELATORIO_DIAGNOSTICO_CONEXAO_OCPP_2026-11-09.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/RELATORIO_DIAGNOSTICO_CONEXAO_OCPP_2026-11-09.md) §5.1, §7.3.

```
2026-11-06T17:04:18.687  connection.accepted  chargeBoxId=0312209102324230435  protocol=ocpp1.6  usedFallback=true
2026-11-06T17:04:26.620  connection.accepted  chargeBoxId=0312209102324230435  protocol=ocpp1.6  usedFallback=false
```

Contraprova verbatim (mesmo relatório, §8 do RCA):

```
[ocpp.event] {"event":"ocpp.connection.accepted","chargeBoxId":"0312209102324230435","protocol":"ocpp1.6","remoteIp":"34.148.28.79","usedFallback":false}
{"userAgent":"ocpp-fw-sim/1.0","msg":"[OCPP-WS] connection accepted"}
[ocpp.event] {"event":"ocpp.connection.closed","chargeBoxId":"0312209102324230435","reason":"1000:probe-fim"}
```

Registro do fallback leniente aplicado:

```json
{"level":40,"pathname":"/ocpp/CentralSystemService","chargeBoxId":"0312209102324230435","receivedProtocols":"","remoteIp":"34.148.28.79","userAgent":"ocpp-fw-sim/1.0","msg":"[OCPP-WS] invalid Sec-WebSocket-Protocol for OCPP 1.6; fallback leniente desabilitado por padrao (P05)"}
{"level":30,"chargeBoxId":"0312209102324230435","reason":"chargeBoxId found in inventory","negotiated":"ocpp1.6","echoed":null,"msg":"[OCPP-WS] applying lenient Sec-WebSocket-Protocol fallback for known charger (sem eco de subprotocolo: o cliente nao ofereceu nenhum)"}
```

### 1.4 Conexão curta do 0435 (monitoramento 2026-11-09)

Fonte: [RELATORIO_MONITORAMENTO_WEBSOCKET_2026-11-09.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/RELATORIO_MONITORAMENTO_WEBSOCKET_2026-11-09.md) §3.

| chargeBoxId | Origem | Início | Fim | Fechamento |
|---|---|---|---|---|
| `0312209102324230435` | Sonda local reutilizando ID real (IP da VM) | `2026-11-09T14:11:35.394Z` | `2026-11-09T14:11:35.399Z` | `1000:fim` |

Anomalia A2 registrada: o ID de produção foi reutilizado por sondas a partir do IP da própria VM (`34.148.28.79`), contaminando `ws_online`/`last_heartbeat_at` do equipamento real.

### 1.5 Handshake pela rota do ID 0435 (validação de deploy 2026-11-09)

Fonte: [RELATORIO_DEPLOY_PRODUCAO_WEBSOCKET_OCPP_2026-11-09.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/RELATORIO_DEPLOY_PRODUCAO_WEBSOCKET_OCPP_2026-11-09.md). Rota testada: `/ocpp/CentralSystemService/0312209102324230435`.

| Request | Resposta |
|---|---|
| Sem subprotocolo | **101 Switching Protocols** (sem eco) |
| `Sec-WebSocket-Protocol: ocpp1.6` | **101** |
| `Sec-WebSocket-Protocol: socpp1.6` | **101** |
| Lista `ocpp1.6, ocpp1.6j` | **101** |
| Protocolo inválido (`chat`) | **101** (fallback; nenhum header ecoado) |

### 1.6 Estado do 0435 no inventário do CSMS antigo

Fonte: [chargers_dump.json](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/chargers_dump.json) (dump 2026-11-10) e [RELATORIO_MONITORAMENTO_WEBSOCKET_2026-11-09.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/RELATORIO_MONITORAMENTO_WEBSOCKET_2026-11-09.md) §2.

Estado no dump (metadados corrompidos por simulador/sonda):

```json
{ "charge_box_id": "0312209102324230435", "ws_online": true,
  "last_heartbeat_at": "2026-08-07T16:28:10.536-03:00",
  "vendor": "IGE2A-SIM", "model": "OCPP16-SMART-SIM", "status": "Available" }
```

Estado no monitor (após restauração):

| chargeBoxId | Fabricante/Modelo | ws_online | Status | Último heartbeat (UTC) | Saúde |
|---|---|---|---|---|---|
| `0312209102324230435` | Teison / TeisonMe@7KW | `false` | Unavailable | `2026-11-09T12:33:18Z` | OFFLINE |

---

## 2. Logs do CSMS antigo — ocorrências do ID 0529

**Nenhuma.** O ID `0312209102324230529` **não aparece em nenhum log** de conexão, rejeição, aceite, heartbeat ou inventário do CSMS antigo.

Fonte: [relatorio_rca_conectividade_carregadores_7kw.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/relatorio_rca_conectividade_carregadores_7kw.md) §3.2 e §4 (D1.1):

> "**Não existe nenhum registro de `0312209102324230435` nem de `0312209102324230529`.** O serial `0435` aparece no log apenas 9 vezes, e todas são eventos `qr.resolve.debug` (leitura de QR Code pelo app mobile), nunca uma conexão OCPP."

| Item | 0435 | 0529 |
|---|---|---|
| Tentativas de connexão OCPP no CSMS antigo | 0 (nenhuma do físico) | 0 |
| Eventos com o ID completo | 1 (rejeição 2026-11-06, sonda) | 0 |
| Presença no inventário (`chargers`) | sim (metadados corrompidos) | **não consta** |

---

## 3. Diagnóstico de handshake do CSMS antigo (sensibilidade a maiúsculas/minúsculas)

Fonte: [EXPLICACAO_SIMPLES_DIFICULDADE_CONVERSA_CSMS_ANTIGO.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/docs/EXPLICACAO_SIMPLES_DIFICULDADE_CONVERSA_CSMS_ANTIGO.md) (teste local, 2026-11-15).

| Subprotocolo enviado | CSMS antigo confirmou de volta? |
|---|---|
| `ocpp1.6` | Sim |
| `OCPP1.6J` | Sim |
| `ocpp1.6J` | **Não** |
| `Ocpp1.6` | **Não** |
| `SOcpp1.6` | **Não** |
| `OCPp1.6j` | **Não** |

Defeito comprovado: o CSMS antigo compara o subprotocolo diferenciando maiúsculas/minúsculas, quando deveria ignorar. Firmware estrito que não recebe o eco do nome aborta a conexão.

---

## 4. Logs dos CSMS novos (referência de comparação — não são do CSMS antigo)

Registrados apenas para contraste técnico no relato.

### 4.1 Simuladores no NEW_IGE2A_CSMS

Fonte: [DIAGNOSTICO_CONEXAO_SIMULADORES_2026-11-13.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/docs/DIAGNOSTICO_CONEXAO_SIMULADORES_2026-11-13.md).

- Sessões antigas pertenciam aos simuladores `TEISON-0435` e `TEISON-0529` — `firmwareVersion = 1.0.0-sim`, desconexão `1000:simulator stopped`.
- Ensaio LAN com os IDs completos (`0312209102324230529` e `0312209102324230435`): ambos negociaram `ocpp1.6`, ficaram `CONNECTED` e `ACCEPTED`; `BootNotification` + `StatusNotification` de entrada com `CALLRESULT` de saída; 60 s contínuos (7 amostras); Heartbeats 4→10→11; **13 mensagens recebidas / 13 enviadas** por carregador; zero `failed`, zero correlações pendentes.
- Teste de reconexão: fechamento forçado com código `1012` → reconexão com novo `connectionId`, novo Boot, novo status, Heartbeat retomado.

### 4.2 Ensaio LAN no 2_NEW_IGE2A_CSMS

Fonte: [RELATORIO_VALIDACAO_CONEXAO_LAN_2026-11-13.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/2_NEW_IGE2A_CSMS/RELATORIO_VALIDACAO_CONEXAO_LAN_2026-11-13.md).

| ID de teste | Handshake | Boot | Heartbeats | Respostas | Janela |
|---|---|---|---|---|---|
| `CSMS2-LAN-TEST-0435` | `socpp1.6` + frames | `Accepted`, intervalo 60 s | 2 (60 s) | Boot + 2 Heartbeats com CALLRESULT | 15:39:20–15:41:20 UTC |
| `CSMS2-LAN-TEST-0529` | `socpp1.6` + frames | `Accepted`, intervalo 60 s | 2 (60 s) | Boot + 2 Heartbeats com CALLRESULT | 15:39:20–15:41:20 UTC |

6 registros OCPP por ID (3 de entrada + 3 de saída); latências ~0,05–0,38 ms; `protocolErrors: 0`.

---

## 5. Leitura consolidada (o que reportar ao CSMS antigo)

| Camada | Situação provada pelos logs |
|---|---|
| Rede / TLS / portas | Sem falha: TCP 3000/443 abertos, `readiness 200`, handshake `101` pela internet |
| Handshake do CSMS antigo | Falha comprovada: HTTP 400 `invalid_subprotocol_1.6` quando o cliente não envia `Sec-WebSocket-Protocol`; sensível a maiúsculas/minúsculas |
| Protocolo OCPP | Sem falha no caminho aceito: Boot/Heartbeat/Status respondidos com CALLRESULT |
| Sessão | Sem falha: supersede, keepalive, watchdog operacionais |
| **Dispositivo físico 0435/0529** | **Nenhuma conexão registrada** — bloqueio é de campo (provisionamento) |
| 0529 | Bloqueado por PIN de engenharia do MyTeison (nunca gravou a URL; ausente do inventário) |
| 0435 | URL de provisionamento nunca gravada com sucesso; metadados do inventário corrompidos por simulador/sonda |

**Conclusão:** o CSMS antigo tem um defeito real e comprovado **no handshake** (comparação de subprotocolo sensível a maiúsculas/minúsculas + rejeição 400 quando ausente). Porém, **nenhum carregador físico 0435/0529 chegou ao CSMS** — o bloqueio remanescente é de provisionamento de campo. Esses dois fatos precisam ser reportados juntos, para não atribuir ao dispositivo uma falha que é do servidor nem ao servidor uma falha que é de campo.

---

## 6. Lacunas de evidência (o que ainda falta coletar)

1. **Log de conexão de um 0435 ou 0529 físico** no CSMS antigo (hoje: zero).
2. **Subprotocolo exato** que o firmware Teison envia em campo (só há teste simulado: `socpp1.6`/`ocpp1.6`).
3. **URL provisionada no firmware** de cada equipamento, caractere por caractere.
4. **Access log do Caddy** para o vhost `api.ige2a.app.br` (para ver tentativas TLS que não completam o handshake).
5. **Configuração/estado do 0529** (PIN de engenharia e associação Wi-Fi 2,4 GHz).

---

## 7. Fontes

- [RELATORIO_DIAGNOSTICO_RAIZ_REJEICAO_0435_2026-11-09.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/RELATORIO_DIAGNOSTICO_RAIZ_REJEICAO_0435_2026-11-09.md)
- [RELATORIO_DIAGNOSTICO_CONEXAO_OCPP_2026-11-09.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/RELATORIO_DIAGNOSTICO_CONEXAO_OCPP_2026-11-09.md)
- [RELATORIO_MONITORAMENTO_WEBSOCKET_2026-11-09.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/RELATORIO_MONITORAMENTO_WEBSOCKET_2026-11-09.md)
- [RELATORIO_DEPLOY_PRODUCAO_WEBSOCKET_OCPP_2026-11-09.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/RELATORIO_DEPLOY_PRODUCAO_WEBSOCKET_OCPP_2026-11-09.md)
- [relatorio_rca_conectividade_carregadores_7kw.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/relatorio_rca_conectividade_carregadores_7kw.md)
- [relatorio_analise_myteison_conectividade_csms.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/relatorio_analise_myteison_conectividade_csms.md)
- [AUDITORIA_HANDSHAKE_OCPP_1.6J_TEISON_2026-11-09.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/AUDITORIA_HANDSHAKE_OCPP_1.6J_TEISON_2026-11-09.md)
- [chargers_dump.json](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/chargers_dump.json)
- [IGE2A_CHARGER_LEVANTAMENTO_EXECUTIVO_ECOSSISTEMA.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/IGE2A_CSMS/IGE2A_CHARGER_LEVANTAMENTO_EXECUTIVO_ECOSSISTEMA.md)
- [DIAGNOSTICO_CONEXAO_SIMULADORES_2026-11-13.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/docs/DIAGNOSTICO_CONEXAO_SIMULADORES_2026-11-13.md)
- [RELATORIO_VALIDACAO_CONEXAO_LAN_2026-11-13.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/2_NEW_IGE2A_CSMS/RELATORIO_VALIDACAO_CONEXAO_LAN_2026-11-13.md)
- [EXPLICACAO_SIMPLES_DIFICULDADE_CONVERSA_CSMS_ANTIGO.md](file:///Users/joseroberto/Documents/trae_projects/Work_HOME/IGE2A/repositorios/NEW_IGE2A_CSMS/docs/EXPLICACAO_SIMPLES_DIFICULDADE_CONVERSA_CSMS_ANTIGO.md)

> Este documento é consolidativo: **não altera** nenhum sistema. Apenas reúne os logs já registrados para relato ao CSMS antigo.
