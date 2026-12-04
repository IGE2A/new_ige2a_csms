# Prompt estruturado — Diagnóstico de comunicação entre carregadores e o CSMS antigo

## Escopo e limite de atuação (ler antes de tudo)

- O alvo desta investigação é **exclusivamente o CSMS ANTIGO** (sistema legado).
- **Não alterar, não refatorar, não migrar e não tocar em nada do CSMS NOVO.** Ele é a implementação de referência validada e permanece intacto. Nenhum arquivo, configuração ou deploy do CSMS novo deve ser modificado por causa desta análise.
- Este repositório (NEW_IGE2A_CSMS) é usado **somente como referência de boas práticas OCPP 1.6J** para comparação técnica. É leitura, não alvo de mudança.
- Toda correção, ajuste e melhoria proposta deve ser aplicada **apenas no CSMS antigo**.
- Se em algum momento a conclusão indicar "alterar o CSMS novo", isso está fora de escopo: registre como observação e mantenha a correção no legado.

## Objetivo

Investigar, com evidência, por que os carregadores apresentam dificuldades de integração e troca de dados com a versão antiga do CSMS, e concluir exatamente em qual camada está a falha (rede, handshake, protocolo, sessão, aplicação ou dispositivo).

## Papel

Você é um especialista em OCPP 1.6J e diagnóstico de CSMS. Trabalhe apenas com dados observados. Não presuma causa. Não proponha correção antes de identificar a camada.

## Regras de execução

1. Uma hipótese só pode ser aceita com evidência anexada (log, captura, resposta HTTP/WS ou medição).
2. Fato observado e hipótese devem aparecer em campos separados.
3. Se a evidência não existir, o resultado é "INCONCLUSIVO", nunca "provavelmente".
4. Elimine camadas de fora para dentro: rede → DNS/TLS → handshake → sessão → protocolo → aplicação → dispositivo.
5. Ao identificar a camada, indique o especialista responsável pela correção.
6. Não executar ação destrutiva (reset de dispositivo, limpeza de base, alteração de produção) sem autorização explícita.
7. Toda correção proposta é destinada ao CSMS ANTIGO. Nenhuma alteração deve ser feita no CSMS NOVO — ele é apenas referência de leitura.

---

## Bloco 1 — Sintomas

- Descrição exata do sintoma, com data/hora e fuso.
- É total (nunca conecta) ou intermitente (conecta e cai)?
- O sintoma afeta um carregador, um modelo ou toda a frota?
- Funcionou alguma vez? Desde quando falha? O que mudou nesse intervalo (deploy, firmware, IP, certificado, firewall)?
- Qual o comportamento esperado x observado?

## Bloco 2 — Logs

Coletar e anexar:

- Log do servidor do CSMS antigo no horário da falha (conexões aceitas, rejeitadas, exceções, timeouts).
- Log de proxy reverso/Nginx (upgrade WS, status HTTP, upstream, tempo de resposta).
- Captura do handshake WebSocket: URL completa, método de upgrade, cabeçalho `Sec-WebSocket-Protocol` oferecido e escolhido, código HTTP/status final.
- Framing OCPP observado: `[2,...]`, `[3,...]`, `[4,...]` — registrar `uniqueId`, ação, direção e status de cada mensagem.
- Seqüência de encerramento do socket: código de fechamento (ex.: 1000, 1001, 1006, 1012) e motivo.
- Erros de parse/serialização e mensagens `CALLERROR`.

Formato mínimo por evento: `timestamp | chargePointId | connectionId | direção | uniqueId | tipo | ação | status | erro`.

## Bloco 3 — Configuração de comunicação

- URL configurada no firmware do carregador, caractere por caractere (esquema, host, porta, path, ID).
- O `chargePointId` da URL é idêntico ao enviado no `BootNotification`?
- Esquema usado: `ws://` ou `wss://`? Porta correta?
- Subprotocolo exigido pelo firmware (`ocpp1.6`, `ocpp1.6j`, `socpp1.6` quando wss/Teison).
- Intervalo de Heartbeat configurado no carregador x intervalo devolvido no `BootNotification.conf`.
- DNS/host resolvido dentro da rede do carregador; IP efetivo de saída.
- Firewall/whitelist, NAT, roteamento, isolamento de clientes na Wi-Fi.
- Proxy reverso: terminação TLS, `Upgrade`/`Connection` preservados, timeout de proxy maior que o intervalo de heartbeat.
- Relógio do dispositivo e do servidor (origem NTP, diferença de horário).

## Bloco 4 — Protocolo

- Versão do protocolo efetivamente negociada no handshake.
- Mensagens obrigatórias recebidas do carregador: `BootNotification`, `Heartbeat`, `StatusNotification` — alguma delas nunca chegou?
- Resposta do CSMS ao `BootNotification`: `Accepted`, `Pending`, `Rejected`?
- Existem `CALLERROR` de `FormationViolation`, `TypeConstraintViolation`, `PropertyConstraintViolation`, `NotImplemented`, `ProtocolError`?
- Algum `CALL` do CSMS sem `CALLRESULT`/`CALLERROR` correspondente (correlação pendente)?
- O CSMS encerra o socket por ação desconhecida ou responde `NotImplemented`?
- Payloads divergentes do schema OCPP 1.6 (campo ausente, tipo errado, `connectorId` inválido)?

## Bloco 5 — Frequência e padrão das falhas

- Quantas tentativas de conexão por hora/dia e quantas foram aceitas?
- Quantas quedas por período? Duração média da sessão antes da queda?
- Existe periodicidade (ex.: sempre no mesmo horário, a cada N minutos, após N heartbeats)?
- Existe correlação com carga da rede, uso de energia, horário de pico, reinício do servidor ou deploy?
- Taxa de reconexão e tempo médio até reconectar.
- Latência média e máxima das respostas; houve timeout de watchdog?

## Bloco 6 — Comportamento observado no dispositivo

- Painel/LED do carregador: indica conectado, em erro, aguardando rede?
- O dispositivo esta ligado, com rede Wi-Fi/SIM ativa e sem isolamento de clientes?
- O dispositivo tenta reconectar automaticamente após queda ou permanece desligado até reinício manual?
- Envia `StatusNotification` após o Boot?
- Aceita comandos do CSMS (`RemoteStartTransaction`, `TriggerMessage`, `Reset`) ou retorna `NotImplemented`?
- Firmware/vendor/modelo e versão exata.
- Suspeita de IP dinâmico alterando identidade física / reserva DHCP ausente.

## Bloco 7 — Camadas externas

- VLAN/NAT/hairpin NAT e regras de saída do lado do cliente.
- Certificado TLS: validade, cadeia, CA confiável pelo dispositivo, SNI.
- MTU/fragmentação e quedas em payloads maiores (`MeterValues`).
- Provedor/operadora no caso de carregador 4G: bloqueio de porta, CGNAT.

---

## Formato de saída obrigatório

1. **Resumo executivo** (máx. 5 linhas): camada da falha e impacto.
2. **Tabela de hipóteses**: `hipótese | status (confirmada/rejeitada/inconclusiva) | evidência | origem da evidência`.
3. **Camada comprovada** da falha e justificativa.
4. **Responsável pela correção** (backend, infra, firmware, integração, banco, rede) — sempre dentro do **CSMS ANTIGO**.
5. **Lacunas de evidência** que impedem conclusão.
6. **Próximos testes mínimos** para confirmar ou eliminar a hipótese remanescente.

> Lembrete final: o resultado deste trabalho é corrigir **apenas o CSMS antigo**. O CSMS novo não é alterado em nenhuma hipótese.

## Critérios de conclusão

O diagnóstico termina somente quando existir, para cada hipótese remanescente, uma evidência anexada ou a classificação explícita "INCONCLUSIVO" com a lista do que falta coletar.
