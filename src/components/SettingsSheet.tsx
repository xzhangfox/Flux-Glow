import {useState,useSyncExternalStore} from 'react';
import {getPreferences,getServerPreferences,subscribe} from '../../flux-ui/ambient';
import {Settings} from '../../flux-ui/Settings';
import {useTheme} from '../context/ThemeContext';
import {effectsBlink,setEffectsBlink} from '../lib/effectPrefs';
import {effectsChanged} from '../lib/effects';
import SwitchRow from './Switch';
import AccountSheet from './AccountSheet';
import {currentUser,subscribeAccount} from '../lib/account';
export default function SettingsSheet({onClose}:{onClose:()=>void}){
 const {theme,setTheme}=useTheme(),[blink,setBlink]=useState(effectsBlink);
 const zh=useSyncExternalStore(subscribe,getPreferences,getServerPreferences).language==='zh';
 const user=useSyncExternalStore(subscribeAccount,currentUser),[account,setAccount]=useState(false);
 return <Settings app="glow" theme={theme} onTheme={setTheme} onClose={onClose} description={zh?'照片与视频仅在当前设备处理；只会请求大致地区的天气。':'Photos and videos are processed on this device. Only approximate regional weather is requested.'}>
  <button type="button" onClick={()=>setAccount(true)} className="w-full flex items-center justify-between gap-3 py-2 text-left">
   <span><span className="block text-[14px] font-semibold">{zh?'Flux 账号':'Flux account'}</span><span className="block text-[12px] opacity-70">{user?user.email:zh?'登录后可用 Gemini 自动剪辑，其他功能无需登录。':'Sign in for the Gemini auto edit; everything else works without it.'}</span></span>
   <span className="text-[13px] font-semibold opacity-80">{user?(zh?'管理':'Manage'):(zh?'登录':'Sign in')}</span>
  </button>
  {account&&<AccountSheet onClose={()=>setAccount(false)}/>}
  <SwitchRow label={zh?'兽头眨眼':'Animal heads blink'} hint={zh?'双眼同步短暂眨眼；关闭后保持睁眼。':'Both eyes blink briefly together. Off: their eyes stay open.'} on={blink} onChange={value=>{setBlink(value);setEffectsBlink(value);effectsChanged();}}/>
 </Settings>;
}
