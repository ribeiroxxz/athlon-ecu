import { useCallback, useEffect, useRef, useState } from 'react';
import { createDefaultCalibration, DEFAULT_CONFIG, VEHICLE_PROFILES } from '../../../shared/defaults';
import type { ApiMethod, ApiSpec, Calibration, LogSession, MapPreset, ResourceConfig, Telemetry, VehicleContext } from '../../../shared/types';
import { enableAudio, playExhaust } from '../services/audio';
import { gameRpc, isGame, nui, type LoggerState } from '../services/nui';
const copy=<T,>(value:T):T=>JSON.parse(JSON.stringify(value));
const profile=VEHICLE_PROFILES[0];
const preview:VehicleContext={vehicleId:'preview',netId:0,profile,calibration:createDefaultCalibration(profile),locked:false,canConfigure:true,revision:0,activeMap:'Original'};
const storage=<T,>(key:string,fallback:T):T=>{try{return JSON.parse(localStorage.getItem(key)||'null')??fallback;}catch{return fallback;}};
export function useEcu() {
  const [visible,setVisible]=useState(!isGame);
  const [context,setContext]=useState<VehicleContext>(copy(preview));
  const [config,setConfig]=useState<ResourceConfig>(DEFAULT_CONFIG);
  const [draft,setDraft]=useState<Calibration>(copy(preview.calibration));
  const [telemetry,setTelemetry]=useState<Telemetry|null>(null);
  const [history,setHistory]=useState<Telemetry[]>([]);
  const [demo,setDemo]=useState(false);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [maps,setMaps]=useState<MapPreset[]>([]);
  const [sessions,setSessions]=useState<LogSession[]>([]);
  const [logger,setLogger]=useState<LoggerState>({state:'idle',samples:[]});
  const demoMaps=useRef<MapPreset[]>(storage('athlon.demo.maps',[]));
  const demoSessions=useRef<LogSession[]>(storage('athlon.demo.sessions',[]));
  const loggerRef=useRef(logger); loggerRef.current=logger;
  const contextRef=useRef(context); contextRef.current=context;
  const [connection,setConnection]=useState(isGame?'waiting':'offline');
  const dirty=JSON.stringify(draft)!==JSON.stringify(context.calibration);
  const notify=useCallback((message:string)=>setNotice(message),[]);
  const accept=useCallback((next:VehicleContext)=>{setContext(copy(next));setDraft(copy(next.calibration));},[]);
  useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(''),6500);return()=>clearTimeout(timer);},[notice]);
  useEffect(()=>{
    const listener=(event:MessageEvent)=>{
      const message=event.data;
      if(!message||typeof message!=='object')return;
      if(message.type==='open'&&message.context){accept(message.context);if(message.config)setConfig(message.config);setVisible(true);setConnection('connected');setTelemetry(null);setHistory([]);}
      if(message.type==='close'){setVisible(false);setTelemetry(null);setHistory([]);setConnection('waiting');}
      if(message.type==='context'&&message.context)accept(message.context);
      if(message.type==='telemetry'&&message.telemetry){setTelemetry(message.telemetry);setHistory(rows=>[...rows.slice(-119),message.telemetry]);}
      if(message.type==='notice')notify(String(message.message));
      if(message.type==='audio')playExhaust(message.profile,message.volume,message.intensity);
    };
    window.addEventListener('message',listener);return()=>window.removeEventListener('message',listener);
  },[accept,notify]);
  useEffect(()=>{
    if(!demo||isGame)return;
    const started=performance.now();
    const interval=setInterval(()=>{
      const t=(performance.now()-started)/1000; const c=contextRef.current;
      const rpm=Math.round(1500+(Math.sin(t*0.42)+1)*2400); const tps=Math.round(16+(Math.sin(t*0.42)+1)*30);
      const torque=+(c.profile.stockTorque*(0.4+tps/170)).toFixed(2);
      const sample:Telemetry={timestamp:Date.now(),rpm,tps,speed:Math.round(Math.max(0,(rpm-1400)/64)),gear:Math.min(c.profile.gears,Math.max(1,Math.ceil((rpm-1300)/1200))),temperature:83.6+Math.sin(t*.2)*1.2,torque,power:+(torque*rpm/9549).toFixed(2),fuel:100,advance:22+Math.sin(t*.4)*2,lambda:1+Math.sin(t)*.018,correction:Math.sin(t)*.012,load:tps/100,pressure:101.3,limiter:rpm>=c.calibration.limiter.rpm,twoStep:false,quickshifter:false,launch:false};
      setTelemetry(sample);setHistory(rows=>[...rows.slice(-119),sample]);
      if(loggerRef.current.state==='recording')setLogger(l=>({...l,samples:[...l.samples,sample].slice(-config.maxSamples)}));
    },Math.max(100,1000/config.sampleHz));
    return()=>clearInterval(interval);
  },[demo,config.maxSamples,config.sampleHz]);
  const close=useCallback(async()=>{enableAudio();if(isGame){try{await nui('close');setVisible(false);}catch(e){notify((e as Error).message);}}else{setDemo(false);setTelemetry(null);setHistory([]);notify('Demonstração encerrada. O painel permanece disponível para inspeção.');}},[notify]);
  useEffect(()=>{const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape'&&visible){event.preventDefault();void close();}};window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey);},[visible,close]);
  const rpc=useCallback(async<M extends ApiMethod,>(method:M,payload:Partial<ApiSpec[M]['request']>):Promise<ApiSpec[M]['response']>=>{
    enableAudio();
    if(isGame)return gameRpc(method,payload);
    if(!demo)throw new Error('Inicie a demonstração para testar esta ação.');
    const p=payload as Record<string,any>;const c=contextRef.current;
    let result:unknown;
    switch(method){
      case 'connect':result=c;break;
      case 'saveCalibration':result={...c,calibration:copy(p.calibration),revision:c.revision+1,activeMap:'Calibração personalizada'};break;
      case 'setLock':result={...c,locked:p.locked};break;
      case 'grantAccess':result=null;break;
      case 'listMaps':result=demoMaps.current.filter(m=>m.model===c.profile.model);break;
      case 'saveMap':{const old=demoMaps.current.find(m=>m.id===p.id); const preset:MapPreset={id:old?.id??crypto.randomUUID(),name:p.name,description:p.description,calibration:copy(p.calibration),model:c.profile.model,creator:'Demonstração local',createdAt:old?.createdAt??new Date().toISOString(),shared:p.shared};demoMaps.current=[...demoMaps.current.filter(m=>m.id!==preset.id),preset];localStorage.setItem('athlon.demo.maps',JSON.stringify(demoMaps.current));result=preset;break;}
      case 'deleteMap':demoMaps.current=demoMaps.current.filter(m=>m.id!==p.id);localStorage.setItem('athlon.demo.maps',JSON.stringify(demoMaps.current));result=null;break;
      case 'loadMap':{const map=demoMaps.current.find(m=>m.id===p.id);if(!map)throw new Error('Mapa não encontrado.');result={...c,calibration:copy(map.calibration),activeMap:map.name,revision:c.revision+1};break;}
      case 'listSessions':result=demoSessions.current;break;
      case 'getSession':result=demoSessions.current.find(s=>s.id===p.id);if(!result)throw new Error('Sessão não encontrada.');break;
      case 'saveSession':{const session:LogSession={id:crypto.randomUUID(),vehicleId:c.vehicleId,model:c.profile.model,name:p.name,createdAt:new Date().toISOString(),samples:copy(p.samples)};demoSessions.current=[session,...demoSessions.current].slice(0,config.maxSessions);localStorage.setItem('athlon.demo.sessions',JSON.stringify(demoSessions.current));result=session;break;}
    }
    return copy(result) as ApiSpec[M]['response'];
  },[demo,config.maxSessions]);
  const perform=useCallback(async<T,>(work:()=>Promise<T>,success?:string):Promise<T|undefined>=>{setBusy(true);try{const result=await work();if(success)notify(success+(demo?' • apenas neste navegador':''));return result;}catch(e){notify((e as Error).message);return undefined;}finally{setBusy(false);}},[notify,demo]);
  const save=useCallback(()=>perform(async()=>{const result=await rpc('saveCalibration',{calibration:draft,revision:context.revision});accept(result);},'Calibração salva e aplicada'),[perform,rpc,draft,context.revision,accept]);
  const refreshMaps=useCallback(async()=>{const result=await rpc('listMaps',{});setMaps(result);},[rpc]);
  const refreshSessions=useCallback(async()=>{const result=await rpc('listSessions',{});setSessions(result);},[rpc]);
  const loggerAction=useCallback(async(action:'start'|'pause'|'stop'|'clear'|'status')=>{
    if(isGame){const result=await nui<LoggerState>('logger',{action});setLogger(result);return result;}
    if(!demo)throw new Error('Inicie a demonstração antes de gravar.');
    let next=loggerRef.current;
    if(action==='start')next={state:'recording',samples:next.samples};
    if(action==='pause')next={...next,state:'paused'};
    if(action==='stop')next={...next,state:'stopped'};
    if(action==='clear')next={state:'idle',samples:[]};
    setLogger(next);return next;
  },[demo]);
  const toggleDemo=()=>{enableAudio();setDemo(v=>!v);setTelemetry(null);setHistory([]);setLogger({state:'idle',samples:[]});setConnection(demo?'offline':'demo');};
  return {visible,context,config,draft,setDraft,telemetry,history,demo,toggleDemo,busy,notice,notify,dirty,connection,close,save,rpc,perform,accept,maps,refreshMaps,sessions,refreshSessions,logger,loggerAction};
}
export type EcuState=ReturnType<typeof useEcu>;
