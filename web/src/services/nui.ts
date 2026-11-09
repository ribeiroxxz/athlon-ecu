import type { ApiMethod, ApiSpec } from '../../../shared/types';
declare global { interface Window { GetParentResourceName?: () => string } }
export const isGame = typeof window.GetParentResourceName === 'function';
export async function nui<T>(method: string, payload: unknown = {}): Promise<T> {
  if (!isGame) throw new Error('Esta ação requer uma conexão FiveM. Inicie a demonstração para testar localmente.');
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(`https://${window.GetParentResourceName!()}/${method}`, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:controller.signal});
    if (!response.ok) throw new Error(`A NUI respondeu com HTTP ${response.status}.`);
    const result = await response.json() as {ok:boolean;data?:T;error?:string};
    if (!result.ok) throw new Error(result.error || 'Não foi possível concluir a operação.');
    return result.data as T;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw new Error('A ECU não respondeu. Tente novamente.');
    throw error;
  } finally { window.clearTimeout(timeout); }
}
export function gameRpc<M extends ApiMethod>(method:M, payload:Partial<ApiSpec[M]['request']>):Promise<ApiSpec[M]['response']> { return nui('rpc',{method,payload}); }
export type LoggerState = {state:'recording'|'paused'|'stopped'|'idle';samples:import('../../../shared/types').Telemetry[]};
export function exportCsv(name:string, samples:import('../../../shared/types').Telemetry[]) {
  const columns = ['timestamp','rpm','tps','speed','gear','temperature','torque','power','fuel','advance','lambda','correction','load','pressure','limiter','twoStep','quickshifter','launch'] as const;
  const csv = '\uFEFF' + columns.join(',') + '\n' + samples.map(s => columns.map(k=>String(s[k])).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
  const a = document.createElement('a'); a.href=url; a.download=name.replace(/[^\p{L}\p{N}_-]/gu,'_')+'.csv'; a.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
