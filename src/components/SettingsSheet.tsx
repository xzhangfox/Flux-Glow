import {useState,useSyncExternalStore} from 'react';
import {getPreferences,getServerPreferences,subscribe} from '../../flux-ui/ambient';
import {Settings} from '../../flux-ui/Settings';
import {BillingPanel} from '../../flux-billing/client';
import {useTheme} from '../context/ThemeContext';
import {effectsBlink,setEffectsBlink} from '../lib/effectPrefs';
import {effectsChanged} from '../lib/effects';
import SwitchRow from './Switch';
import AccountSheet from './AccountSheet';
import {currentUser,subscribeAccount} from '../lib/account';
// Laid out like Nutrition's: the account and what the AI has cost up front
// (`primary`), the app's own switches under App options.
export default function SettingsSheet({onClose}:{onClose:()=>void}){
 const {theme,setTheme}=useTheme(),[blink,setBlink]=useState(effectsBlink);
 const zh=useSyncExternalStore(subscribe,getPreferences,getServerPreferences).language==='zh';
 const user=useSyncExternalStore(subscribeAccount,currentUser),[account,setAccount]=useState(false);
 return <Settings app="glow" theme={theme} onTheme={setTheme} onClose={onClose} description={zh?'照片与视频仅在当前设备处理；只会请求大致地区的天气。':'Photos and videos are processed on this device. Only approximate regional weather is requested.'}
  primary={<section><h3>{zh?'Flux 账号':'Flux account'}</h3>
   <button type="button" onClick={()=>setAccount(true)} className="fx-share" style={{minHeight:64}}>
    <span style={{flex:1,minWidth:0}}><b style={{display:'block',color:'var(--fx-text)',fontSize:14}}>{user?user.email:(zh?'未登录':'Not signed in')}</b><small style={{display:'block',color:'var(--fx-muted)',fontSize:12,lineHeight:1.5}}>{user?(zh?'AI 剪辑、AI 初审按实际用量扣 Flux Tokens。':'The AI edit and AI check are charged by actual usage.'):(zh?'登录后可用 Gemini 自动剪辑和 AI 初审，其他功能无需登录。':'Sign in for the Gemini auto edit and AI check; everything else works without it.')}</small></span>
    <span style={{fontSize:13,fontWeight:600}}>{user?(zh?'管理':'Manage'):(zh?'登录':'Sign in')}</span>
   </button>
   {user&&<div style={{marginTop:14}}><BillingPanel language={zh?'zh':'en'}/></div>}
   {account&&<AccountSheet onClose={()=>setAccount(false)}/>}
  </section>}>
  <SwitchRow label={zh?'兽头眨眼':'Animal heads blink'} hint={zh?'双眼同步短暂眨眼；关闭后保持睁眼。':'Both eyes blink briefly together. Off: their eyes stay open.'} on={blink} onChange={value=>{setBlink(value);setEffectsBlink(value);effectsChanged();}}/>
 </Settings>;
}
