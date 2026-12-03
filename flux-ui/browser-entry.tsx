import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Settings, type Theme } from './Settings';
import type { Language } from './ambient';
export { createSky, PHASES, WEATHERS } from './sky';
export { createFrost } from './frost';
type Options = { app: string; language: Language; theme: Theme; onLanguage: (language: Language) => void; onTheme: (theme: Theme) => void; onClose?: () => void };
let closeCurrent: (() => void) | null = null;
function TrendUsage({language}:{language:Language}){
 const [usage,setUsage]=useState<{today:number;daily:number;month:number;monthly:number}|null>(null),[done,setDone]=useState(false);
 useEffect(()=>{const abort=new AbortController();fetch('/api/status',{signal:abort.signal}).then(r=>r.ok?r.json():null).then(value=>{if([value?.today,value?.daily,value?.month,value?.monthly].every(Number.isFinite))setUsage(value);}).catch(()=>{}).finally(()=>{if(!abort.signal.aborted)setDone(true);});return()=>abort.abort();},[]);
 const zh=language==='zh';
 return <div><h3>{zh?'AI 用量':'AI usage'}</h3>{usage?<><p>{zh?'今天':'Today'}: {usage.today.toLocaleString()} / {usage.daily.toLocaleString()}</p><p>{zh?'本月':'This month'}: {usage.month.toLocaleString()} / {usage.monthly.toLocaleString()}</p></>:<p className="fx-note">{done?(zh?'用量暂不可用':'Usage temporarily unavailable'):(zh?'正在读取用量…':'Loading usage…')}</p>}</div>;
}
export function openFluxSettings(options: Options) {
  closeCurrent?.();
  const container = document.createElement('div'); document.body.append(container);
  const root = createRoot(container);
  const close = () => { root.unmount(); container.remove(); closeCurrent = null; options.onClose?.(); };
  closeCurrent = close;
  function Widget() {
    const [language,setLanguage] = useState(options.language), [theme,setTheme] = useState(options.theme);
    return <Settings app={options.app} language={language} theme={theme} onLanguage={value => {setLanguage(value);options.onLanguage(value);}} onTheme={value => {setTheme(value);options.onTheme(value);}} onClose={close}>{options.app==='trends'?<TrendUsage language={language}/>:null}</Settings>;
  }
  root.render(<Widget/>);
}
