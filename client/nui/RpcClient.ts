import { EVENTS, type ApiMethod, type ApiSpec, type RpcResponse } from '../../shared/types';

export class RpcClient {
  private stopped = false;
  private sequence = 0;
  private pending = new Map<string, { resolve: (value: unknown) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  private receive = (response: RpcResponse): void => {
    if (this.stopped || !response || typeof response.id !== 'string' || typeof response.ok !== 'boolean') return;
    const request = this.pending.get(response.id);
    if (!request) return;
    clearTimeout(request.timer); this.pending.delete(response.id);
    response.ok ? request.resolve(response.data) : request.reject(new Error(response.error));
  };
  constructor() { onNet(EVENTS.response, this.receive); }
  request<M extends ApiMethod>(method: M, payload: ApiSpec[M]['request']): Promise<ApiSpec[M]['response']> {
    if (this.stopped) return Promise.reject(new Error('Resource encerrado.'));
    if (this.pending.size >= 8) return Promise.reject(new Error('Aguarde as operações em andamento.'));
    const id = `${GetGameTimer()}:${++this.sequence}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('O servidor não respondeu. Tente novamente.')); }, method === 'saveSession' ? 60000 : 10000);
      this.pending.set(id, { resolve: value => resolve(value as ApiSpec[M]['response']), reject, timer });
      try {
        if (method === 'saveSession') TriggerLatentServerEvent(EVENTS.request, 256000, { id, method, payload });
        else emitNet(EVENTS.request, { id, method, payload });
      } catch (error) {
        clearTimeout(timer); this.pending.delete(id);
        reject(error instanceof Error ? error : new Error('Falha ao enviar solicitação à ECU.'));
      }
    });
  }
  stop(): void {
    this.stopped = true;
    removeEventListener(EVENTS.response, this.receive);
    for (const request of this.pending.values()) { clearTimeout(request.timer); request.reject(new Error('Resource encerrado.')); }
    this.pending.clear();
  }
}
