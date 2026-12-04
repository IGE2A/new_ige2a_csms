/**
 * Simulador de carregador OCPP 1.6J.
 *
 * Uso como CLI (CSMS unico):
 *   npm run client -- --url ws://127.0.0.1:3100 --id TEISON-TEST-01
 *
 * Uso como CLI (dual CSMS — ANTIGO + NOVO com o MESMO chargePointId):
 *   npm run client -- --url wss://api.ige2a.app.br --url wss://csms-next.34.148.28.79.nip.io --id IGE2A-SIM-LOCAL-01
 *
 * No modo dual o carregador mantem um socket OCPP para cada CSMS. O estado de
 * sessao (conector, energia) e compartilhado, mas cada socket tem o seu proprio
 * `transactionId` (autoridade de fio de cada CSMS). As CALLs de operacao
 * (StatusNotification/StartTransaction/MeterValues/StopTransaction) sao
 * espelhadas: `RemoteStartTransaction`/`RemoteStopTransaction` podem chegar de
 * qualquer um dos CSMS e o ciclo completo e refletido nos demais.
 *
 * Reutilizavel por testes de integracao (exporta a classe OcppSimulator).
 */
import { WebSocket } from 'ws';
import { parseOcppFrame, serializeCallError, serializeCallResult } from '../src/ocpp/protocol';

/** Endpoint (CSMS) para o qual o simulador abre uma conexao OCPP. */
export interface SimulatorEndpoint {
  /** Rotulo de log (ex.: 'ANTIGO', 'NOVO'). */
  label?: string;
  /** URL base do CSMS, ex.: ws://127.0.0.1:3100 (sem o path). */
  baseUrl: string;
}

export interface SimulatorOptions {
  /** Endpoint primario (compat). Ignorado quando `endpoints` e informado. */
  baseUrl?: string;
  /** Multiplos CSMS (dual). Quando informado, sobrepoe `baseUrl`. */
  endpoints?: SimulatorEndpoint[];
  chargePointId: string;
  /** Subprotocolo oferecido no handshake (default: 'ocpp1.6'). */
  protocol?: string | null;
  /** Intervalo de heartbeat inicial (ajustado pelo BootNotification). */
  heartbeatIntervalMs?: number;
  /** Se false, mantem o intervalo local e ignora o `interval` do CSMS (testes). */
  respectServerInterval?: boolean;
  /** Reconecta automaticamente apos queda inesperada (default: true). */
  autoReconnect?: boolean;
  /** Atraso inicial antes da reconexao; cresce exponencialmente. */
  reconnectDelayMs?: number;
  /** Limite superior do atraso exponencial entre tentativas. */
  maxReconnectDelayMs?: number;
  /** Indica se o simulador implementa TriggerMessage (default: true). */
  triggerMessageSupport?: boolean;
  /** Mensagens aceitas, mas deliberadamente nao transmitidas (teste de timeout). */
  ignoreTriggeredMessages?: string[];
  /**
   * Simula o ciclo completo de recarga ao receber `RemoteStartTransaction`:
   * `StatusNotification(Preparing->Charging)` + `StartTransaction` + fluxo
   * periodico de `MeterValues`; e `StopTransaction` em `RemoteStopTransaction`.
   * Se false, apenas responde `Accepted` ao comando (default: true).
   */
  simulateCharging?: boolean;
  /** Intervalo entre amostras de MeterValues durante a recarga (default: 5000ms). */
  meterIntervalMs?: number;
  /** Potencia ativa reportada nas amostras, em W (default: 7000). */
  meterPowerW?: number;
  vendor?: string;
  model?: string;
  firmwareVersion?: string;
}

/** Estado por socket (uma conexao OCPP por CSMS). */
interface SocketState {
  label: string;
  baseUrl: string;
  ws: WebSocket | null;
  bootUniqueId: string | null;
  startTransactionCallId: string | null;
  activeTransactionId: number | null;
  heartbeatTimer: ReturnType<typeof setInterval> | null;
  heartbeatIntervalMs: number;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  reconnectAttempts: number;
  successfulReconnects: number;
  hasConnected: boolean;
}

export class OcppSimulator {
  private readonly opts: Required<Omit<SimulatorOptions, 'protocol' | 'baseUrl' | 'endpoints'>> & {
    protocol: string | null;
  };
  private readonly sockets: SocketState[];
  private callSequence = 0;
  private intentionalStop = false;
  /** Timer do fluxo periodico de MeterValues (compartilhado entre os sockets). */
  private meterTimer: ReturnType<typeof setInterval> | null = null;
  /** Conector em uso pela transacao ativa (estado fisico compartilhado). */
  private activeConnectorId: number | null = null;
  /** True enquanto houver uma sessao de recarga em andamento. */
  private sessionActive = false;
  /** Energia acumulada reportada (Wh), cresce conforme meterPowerW. */
  private energyWh = 0;
  heartbeatIntervalMs: number;

  constructor(options: SimulatorOptions) {
    const endpoints: SimulatorEndpoint[] =
      options.endpoints && options.endpoints.length > 0
        ? options.endpoints
        : options.baseUrl
          ? [{ baseUrl: options.baseUrl }]
          : [];
    if (endpoints.length === 0) {
      throw new Error('OcppSimulator: informe `baseUrl` ou `endpoints` com pelo menos um CSMS');
    }
    this.opts = {
      chargePointId: options.chargePointId,
      protocol: options.protocol === undefined ? 'ocpp1.6' : options.protocol,
      heartbeatIntervalMs: options.heartbeatIntervalMs ?? 60_000,
      respectServerInterval: options.respectServerInterval ?? true,
      autoReconnect: options.autoReconnect ?? true,
      reconnectDelayMs: options.reconnectDelayMs ?? 1000,
      maxReconnectDelayMs: options.maxReconnectDelayMs ?? 30_000,
      triggerMessageSupport: options.triggerMessageSupport ?? true,
      ignoreTriggeredMessages: options.ignoreTriggeredMessages ?? [],
      simulateCharging: options.simulateCharging ?? true,
      meterIntervalMs: options.meterIntervalMs ?? 5000,
      meterPowerW: options.meterPowerW ?? 7000,
      vendor: options.vendor ?? 'IGE2A',
      model: options.model ?? 'TEISON-7KW',
      firmwareVersion: options.firmwareVersion ?? '1.0.0-sim',
    };
    this.heartbeatIntervalMs = this.opts.heartbeatIntervalMs;
    this.sockets = endpoints.map((endpoint, index) => ({
      label: endpoint.label ?? `csms-${index + 1}`,
      baseUrl: endpoint.baseUrl,
      ws: null,
      bootUniqueId: null,
      startTransactionCallId: null,
      activeTransactionId: null,
      heartbeatTimer: null,
      heartbeatIntervalMs: this.opts.heartbeatIntervalMs,
      reconnectTimer: null,
      reconnectAttempts: 0,
      successfulReconnects: 0,
      hasConnected: false,
    }));
  }

  private urlFor(sock: SocketState): string {
    return `${sock.baseUrl}/ocpp/CentralSystemService/${encodeURIComponent(this.opts.chargePointId)}`;
  }

  /** URL do primeiro endpoint (compat). */
  get url(): string {
    return this.urlFor(this.sockets[0]);
  }

  /** Subprotocolo efetivamente negociado no primeiro socket. */
  get negotiatedProtocol(): string {
    return this.sockets[0]?.ws?.protocol ?? '';
  }

  /** True se houver ao menos um socket aberto. */
  get isConnected(): boolean {
    return this.sockets.some((sock) => sock.ws?.readyState === WebSocket.OPEN);
  }

  /** Soma das reconexoes bem-sucedidas em todos os endpoints. */
  get reconnectCount(): number {
    return this.sockets.reduce((total, sock) => total + sock.successfulReconnects, 0);
  }

  connect(): Promise<void> {
    this.intentionalStop = false;
    return Promise.all(this.sockets.map((sock) => this.connectSocket(sock))).then(() => undefined);
  }

  private connectSocket(sock: SocketState): Promise<void> {
    if (sock.ws?.readyState === WebSocket.OPEN) return Promise.resolve();
    if (sock.ws?.readyState === WebSocket.CONNECTING) {
      return Promise.reject(new Error('Conexao do simulador ja esta em andamento'));
    }
    return this.openSocket(sock);
  }

  private openSocket(sock: SocketState): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const ws = this.opts.protocol
        ? new WebSocket(this.urlFor(sock), this.opts.protocol, { handshakeTimeout: 10_000 })
        : new WebSocket(this.urlFor(sock), { handshakeTimeout: 10_000 });
      sock.ws = ws;
      let opened = false;

      ws.on('open', () => {
        opened = true;
        if (sock.hasConnected) sock.successfulReconnects += 1;
        sock.hasConnected = true;
        sock.reconnectAttempts = 0;
        sock.bootUniqueId = this.sendCall(sock, 'BootNotification', {
          chargePointVendor: this.opts.vendor,
          chargePointModel: this.opts.model,
          firmwareVersion: this.opts.firmwareVersion,
        });
        if (!this.opts.respectServerInterval) this.scheduleHeartbeat(sock, this.opts.heartbeatIntervalMs);
        // Reconexao durante recarga ativa: reprojeta status e retoma o fluxo de MeterValues.
        if (this.sessionActive) {
          this.sendStatusNotification(this.activeConnectorId ?? 1, 'Charging');
          this.startMeterStream();
        }
        resolve();
      });
      ws.on('message', (data) => this.onMessage(sock, data.toString()));
      ws.on('error', (err) => {
        if (!opened) reject(err);
      });
      ws.on('close', (code, reason) => {
        if (sock.ws !== ws) return;
        sock.ws = null;
        sock.bootUniqueId = null;
        this.clearHeartbeat(sock);
        if (!this.intentionalStop && this.opts.autoReconnect) this.scheduleReconnect(sock, code, reason.toString());
      });
    });
  }

  private scheduleReconnect(sock: SocketState, code: number, reason: string): void {
    if (sock.reconnectTimer || this.intentionalStop) return;
    sock.reconnectAttempts += 1;
    const delay = Math.min(
      this.opts.reconnectDelayMs * 2 ** Math.min(sock.reconnectAttempts - 1, 10),
      this.opts.maxReconnectDelayMs,
    );
    // eslint-disable-next-line no-console
    console.warn(
      `[SIM][${sock.label}] conexao encerrada (${code}${reason ? `:${reason}` : ''}); tentativa ${sock.reconnectAttempts} em ${delay}ms`,
    );
    sock.reconnectTimer = setTimeout(() => {
      sock.reconnectTimer = null;
      void this.openSocket(sock).catch((err: unknown) => {
        // O evento close agenda a proxima tentativa; este log preserva a causa do handshake falho.
        // eslint-disable-next-line no-console
        console.warn(`[SIM][${sock.label}] tentativa de reconexao falhou: ${String((err as Error)?.message ?? err)}`);
      });
    }, delay);
  }

  private nextUniqueId(): string {
    this.callSequence += 1;
    return `${this.opts.chargePointId}-${this.callSequence}`;
  }

  /** Envia uma CALL para um socket especifico; retorna o uniqueId. */
  private sendCall(sock: SocketState, action: string, payload: unknown): string {
    const uniqueId = this.nextUniqueId();
    this.sendToSocket(sock, [2, uniqueId, action, payload]);
    return uniqueId;
  }

  /** Envia uma CALL espelhada para todos os sockets conectados; retorna o uniqueId. */
  private broadcastCall(action: string, payload: unknown): string {
    const uniqueId = this.nextUniqueId();
    this.broadcast([2, uniqueId, action, payload]);
    return uniqueId;
  }

  private sendToSocket(sock: SocketState, frame: unknown): void {
    if (sock.ws && sock.ws.readyState === WebSocket.OPEN) sock.ws.send(JSON.stringify(frame));
  }

  private broadcast(frame: unknown): void {
    for (const sock of this.sockets) this.sendToSocket(sock, frame);
  }

  private scheduleHeartbeat(sock: SocketState, intervalMs: number): void {
    this.clearHeartbeat(sock);
    sock.heartbeatIntervalMs = intervalMs;
    this.heartbeatIntervalMs = intervalMs;
    sock.heartbeatTimer = setInterval(() => this.sendCall(sock, 'Heartbeat', {}), intervalMs);
  }

  private clearHeartbeat(sock: SocketState): void {
    if (sock.heartbeatTimer) clearInterval(sock.heartbeatTimer);
    sock.heartbeatTimer = null;
  }

  private onMessage(sock: SocketState, raw: string): void {
    const parsed = parseOcppFrame(raw);
    if (!parsed.ok) return;
    const frame = parsed.frame;

    if (frame.messageTypeId === 3) {
      // Resposta a um CALL nosso (BootNotification/Heartbeat/StartTransaction/StopTransaction).
      const result = frame.payload as Record<string, unknown> | null;
      if (frame.uniqueId === sock.bootUniqueId) {
        sock.bootUniqueId = null;
        if (result && (result as { status?: string }).status === 'Accepted') {
          this.sendStatusNotification(1, 'Available');
        }
      }
      if (frame.uniqueId === sock.startTransactionCallId) {
        sock.startTransactionCallId = null;
        const transactionId = result?.transactionId;
        // Ignora CALLRESULT tardio se a sessao ja foi encerrada (conector liberado).
        if (typeof transactionId === 'number' && this.sessionActive) {
          sock.activeTransactionId = transactionId;
          // eslint-disable-next-line no-console
          console.log(
            `[SIM][${sock.label}] recarga iniciada: transactionId=${transactionId} conector=${this.activeConnectorId ?? 1}`,
          );
          this.startMeterStream();
        } else if (typeof transactionId === 'number') {
          this.sendCall(sock, 'StopTransaction', {
            transactionId,
            meterStop: 0,
            timestamp: new Date().toISOString(),
            reason: 'Other',
          });
        } else {
          // eslint-disable-next-line no-console
          console.warn(`[SIM][${sock.label}] StartTransaction nao retornou transactionId: ${JSON.stringify(result)}`);
        }
      }
      if (
        result &&
        typeof result.interval === 'number' &&
        result.interval > 0 &&
        sock.heartbeatTimer === null
      ) {
        this.scheduleHeartbeat(sock, (result.interval as number) * 1000);
      }
      return;
    }

    if (frame.messageTypeId === 4) return;

    if (frame.messageTypeId === 2) {
      // CALL iniciado pelo CSMS: responde com CALLRESULT adequado no mesmo socket.
      const response = this.handleCsmsCall(sock, frame.action ?? '', frame.payload);
      this.sendToSocket(sock, [3, frame.uniqueId, response]);
    }
  }

  private handleCsmsCall(sock: SocketState, action: string, payload: unknown): unknown {
    switch (action) {
      case 'RemoteStartTransaction': {
        if (!this.opts.simulateCharging) return { status: 'Accepted' };
        const request = this.asRecord(payload);
        const connectorId = typeof request.connectorId === 'number' ? request.connectorId : 1;
        const idTag =
          typeof request.idTag === 'string' && request.idTag.length > 0 ? request.idTag : this.opts.chargePointId;
        queueMicrotask(() => this.beginChargeSession(connectorId, idTag, sock.label));
        return { status: 'Accepted' };
      }
      case 'RemoteStopTransaction':
        if (this.opts.simulateCharging) queueMicrotask(() => this.endChargeSession('Remote'));
        return { status: 'Accepted' };
      case 'Reset':
      case 'UnlockConnector':
      case 'ChangeAvailability':
        return { status: 'Accepted' };
      case 'ChangeConfiguration':
        return { status: 'Accepted' };
      case 'GetConfiguration':
        return { configurationKey: [], unknownKey: [] };
      case 'GetDiagnostics':
        return { fileName: `diagnostics-${this.opts.chargePointId}.log` };
      case 'TriggerMessage': {
        if (!this.opts.triggerMessageSupport) return { status: 'NotImplemented' };
        const request =
          payload !== null && typeof payload === 'object' && !Array.isArray(payload)
            ? (payload as Record<string, unknown>)
            : {};
        const requestedMessage = typeof request.requestedMessage === 'string' ? request.requestedMessage : '';
        if (!['Heartbeat', 'StatusNotification', 'MeterValues'].includes(requestedMessage)) {
          return { status: 'NotImplemented' };
        }
        if (!this.opts.ignoreTriggeredMessages.includes(requestedMessage)) {
          const connectorId = typeof request.connectorId === 'number' ? request.connectorId : 1;
          queueMicrotask(() => this.sendTriggeredMessage(requestedMessage, connectorId));
        }
        return { status: 'Accepted' };
      }
      default:
        return {};
    }
  }

  private sendTriggeredMessage(action: string, connectorId: number): void {
    switch (action) {
      case 'Heartbeat':
        this.broadcastCall('Heartbeat', {});
        break;
      case 'StatusNotification':
        this.sendStatusNotification(connectorId, 'Available');
        break;
      case 'MeterValues':
        this.sendMeterValues(connectorId);
        break;
      default:
        break;
    }
  }

  /** Envia um StatusNotification para todos os CSMS conectados (util para testes). */
  sendStatusNotification(connectorId: number, status = 'Available'): void {
    this.broadcastCall('StatusNotification', {
      connectorId,
      status,
      errorCode: 'NoError',
      timestamp: new Date().toISOString(),
    });
  }

  sendMeterValues(connectorId = 1): void {
    this.broadcastCall('MeterValues', {
      connectorId,
      meterValue: [
        {
          timestamp: new Date().toISOString(),
          sampledValue: [
            { value: '7000', measurand: 'Power.Active.Import', unit: 'W' },
            { value: '28.5', measurand: 'Temperature', unit: 'Celsius' },
          ],
        },
      ],
    });
  }

  /** Inicia a recarga: Preparing -> Charging -> StartTransaction (espelhado). */
  private beginChargeSession(connectorId: number, idTag: string, originLabel: string): void {
    if (!this.isConnected || this.sessionActive) return;
    this.sessionActive = true;
    this.activeConnectorId = connectorId;
    this.energyWh = 0;
    // eslint-disable-next-line no-console
    console.log(`[SIM] RemoteStart aceito (origem=${originLabel}); iniciando recarga no conector ${connectorId}`);
    this.sendStatusNotification(connectorId, 'Preparing');
    this.sendStatusNotification(connectorId, 'Charging');
    const uniqueId = this.broadcastCall('StartTransaction', {
      connectorId,
      idTag,
      meterStart: 0,
      timestamp: new Date().toISOString(),
    });
    for (const sock of this.sockets) {
      if (sock.ws?.readyState === WebSocket.OPEN) sock.startTransactionCallId = uniqueId;
    }
  }

  /** Encerra a recarga: StopTransaction (por socket) + StatusNotification(Available). */
  private endChargeSession(reason: string): void {
    const connectorId = this.activeConnectorId ?? 1;
    this.stopMeterStream();
    const meterStop = Math.round(this.energyWh);
    for (const sock of this.sockets) {
      if (sock.activeTransactionId !== null) {
        this.sendCall(sock, 'StopTransaction', {
          transactionId: sock.activeTransactionId,
          meterStop,
          timestamp: new Date().toISOString(),
          reason,
        });
        // eslint-disable-next-line no-console
        console.log(
          `[SIM][${sock.label}] recarga encerrada: transactionId=${sock.activeTransactionId} energia=${meterStop}Wh motivo=${reason}`,
        );
        sock.activeTransactionId = null;
      }
    }
    this.sessionActive = false;
    this.activeConnectorId = null;
    this.sendStatusNotification(connectorId, 'Available');
  }

  /** Inicia o envio periodico de MeterValues enquanto houver transacao ativa. */
  private startMeterStream(): void {
    if (!this.isConnected || !this.sessionActive) return;
    this.stopMeterStream();
    this.sendChargingMeterValues();
    this.meterTimer = setInterval(() => this.sendChargingMeterValues(), this.opts.meterIntervalMs);
  }

  private stopMeterStream(): void {
    if (this.meterTimer) clearInterval(this.meterTimer);
    this.meterTimer = null;
  }

  private sendChargingMeterValues(): void {
    if (!this.sessionActive) return;
    const active = this.sockets.filter((sock) => sock.activeTransactionId !== null);
    if (active.length === 0) return;
    this.energyWh += (this.opts.meterPowerW * this.opts.meterIntervalMs) / 3_600_000;
    const meterValue = [
      {
        timestamp: new Date().toISOString(),
        sampledValue: [
          { value: String(Math.round(this.energyWh)), measurand: 'Energy.Active.Import.Register', unit: 'Wh' },
          { value: String(this.opts.meterPowerW), measurand: 'Power.Active.Import', unit: 'W' },
          { value: '28.5', measurand: 'Temperature', unit: 'Celsius' },
        ],
      },
    ];
    for (const sock of active) {
      this.sendCall(sock, 'MeterValues', {
        connectorId: this.activeConnectorId ?? 1,
        transactionId: sock.activeTransactionId,
        meterValue,
      });
    }
  }

  private asRecord(payload: unknown): Record<string, unknown> {
    return payload !== null && typeof payload === 'object' && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : {};
  }

  /** Envia um frame bruto invalido (teste de robustez/parse). */
  sendRaw(raw: string): void {
    for (const sock of this.sockets) {
      if (sock.ws && sock.ws.readyState === WebSocket.OPEN) sock.ws.send(raw);
    }
  }

  /** Espera ate o primeiro socket fechar. */
  waitClose(timeoutMs = 5000): Promise<boolean> {
    const sock = this.sockets[0];
    return new Promise((resolve) => {
      if (!sock?.ws) {
        resolve(false);
        return;
      }
      const timer = setTimeout(() => resolve(false), timeoutMs);
      sock.ws.once('close', () => {
        clearTimeout(timer);
        resolve(true);
      });
    });
  }

  stop(): void {
    this.intentionalStop = true;
    for (const sock of this.sockets) {
      if (sock.reconnectTimer) clearTimeout(sock.reconnectTimer);
      sock.reconnectTimer = null;
      this.clearHeartbeat(sock);
      const ws = sock.ws;
      sock.ws = null;
      sock.bootUniqueId = null;
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close(1000, 'simulator stopped');
      }
    }
    this.stopMeterStream();
  }
}

/** Cria uma CALLERROR serializada (helper de teste). */
export function buildCallError(uniqueId: string, code: string, description: string): string {
  return serializeCallError(uniqueId, code, description);
}

/** Cria uma CALLRESULT serializada (helper de teste). */
export function buildCallResult(uniqueId: string, payload: unknown): string {
  return serializeCallResult(uniqueId, payload);
}

async function runCli(): Promise<void> {
  const args = process.argv.slice(2);
  const get = (name: string, fallback: string): string => {
    const index = args.indexOf(`--${name}`);
    return index >= 0 && args[index + 1] ? String(args[index + 1]) : fallback;
  };
  const getAll = (name: string): string[] => {
    const values: string[] = [];
    for (let i = 0; i < args.length; i += 1) {
      if (args[i] === `--${name}` && args[i + 1]) {
        values.push(String(args[i + 1]));
        i += 1;
      }
    }
    return values;
  };
  const urls = getAll('url');
  const baseUrls = urls.length > 0 ? urls : ['ws://127.0.0.1:3100'];
  const chargePointId = get('id', 'TEISON-SIM-01');
  const protocolArg = get('protocol', 'ocpp1.6');
  const protocol = protocolArg === 'none' ? null : protocolArg;

  const simulator = new OcppSimulator({
    endpoints: baseUrls.map((baseUrl, index) => ({
      baseUrl,
      label: baseUrls.length > 1 ? (index === 0 ? 'ANTIGO' : index === 1 ? 'NOVO' : `csms-${index + 1}`) : undefined,
    })),
    chargePointId,
    protocol,
  });
  // eslint-disable-next-line no-console
  console.log(
    `[SIM] conectando em ${baseUrls.join(', ')} (chargePointId=${chargePointId}, subprotocolo=${protocol ?? 'nenhum'})`,
  );
  const shutdown = (): void => {
    simulator.stop();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  try {
    await simulator.connect();
    // eslint-disable-next-line no-console
    console.log(`[SIM] conectado; BootNotification, StatusNotification e Heartbeats ativos`);
  } catch (err) {
    // A rotina de close agenda a reconexao automatica mesmo se a primeira tentativa falhar.
    // eslint-disable-next-line no-console
    console.warn(`[SIM] conexao inicial falhou; tentando novamente: ${String((err as Error)?.message ?? err)}`);
  }
}

if (typeof require !== 'undefined' && require.main === module) {
  void runCli().catch((err) => {
    // eslint-disable-next-line no-console
    console.error('[SIM] falha:', err);
    process.exit(1);
  });
}
