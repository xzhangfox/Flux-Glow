import {useState,useSyncExternalStore} from 'react';
import {getPreferences,getServerPreferences,subscribe} from '../../flux-ui/ambient';
import {Settings} from '../../flux-ui/Settings';
import {useTheme} from '../context/ThemeContext';
import {effectsBlink,setEffectsBlink} from '../lib/effectPrefs';
import {effectsChanged} from '../lib/effects';
import SwitchRow from './Switch';
export default function SettingsSheet({onClose}:{onClose:()=>void}){
 const {theme,setTheme}=useTheme(),[blink,setBlink]=useState(effectsBlink);
 const zh=useSyncExternalStore(subscribe,getPreferences,getServerPreferences).language==='zh';
 return <Settings app="glow" theme={theme} onTheme={setTheme} onClose={onClose} description={zh?'照片与视频仅在当前设备处理；只会请求大致地区的天气。':'Photos and videos are processed on this device. Only approximate regional weather is requested.'}>
  <SwitchRow label={zh?'兽头眨眼':'Animal heads blink'} hint={zh?'双眼同步短暂眨眼；关闭后保持睁眼。':'Both eyes blink briefly together. Off: their eyes stay open.'} on={blink} onChange={value=>{setBlink(value);setEffectsBlink(value);effectsChanged();}}/>
 </Settings>;
}
