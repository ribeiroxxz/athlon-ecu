import type { ResourceConfig, VehicleContext } from '../../shared/types';
import { sendNui } from '../utils/NativeWrapper';

type Callback = (response: { ok: true; data: unknown } | { ok: false; error: string }) => void;
export class NuiController {
  visible = false;
  private stopped = false;
  private handlers: [string, (data: unknown, cb: Callback) => void][] = [];
  register(name: string, action: (data: unknown) => unknown | Promise<unknown>): void {
    RegisterNuiCallbackType(name);
    const event = `__cfx_nui:${name}`;
    const handler = (data: unknown, cb: Callback): void => {
      Promise.resolve().then(() => {
        if (this.stopped) throw new Error('Resource encerrado.');
        return action(data);
      }).then(value => {
        if (this.stopped) cb({ ok: false, error: 'Resource encerrado.' });
        else cb({ ok: true, data: value });
      }).catch(error => cb({ ok: false, error: error instanceof Error ? error.message : 'Operação inválida.' }));
    };
    this.handlers.push([event, handler]); on(event, handler);
  }
  open(context: VehicleContext, config: ResourceConfig): void {
    if (this.stopped) return;
    this.visible = true; sendNui({ type: 'open', context, config }); SetNuiFocusKeepInput(false); SetNuiFocus(true, true);
  }
  close(): void { this.visible = false; SetNuiFocus(false, false); SetNuiFocusKeepInput(false); sendNui({ type: 'close' }); }
  stop(): void { this.stopped = true; this.close(); for (const [event, handler] of this.handlers) removeEventListener(event, handler); this.handlers = []; }
}
