'use client';
import {useState,type ReactNode} from 'react';
import {Settings} from './Settings';
import {useTheme} from './ThemeContext';
import type {Language} from './ambient';
export function Launcher({app,language,onLanguage,admin}:{app:string;language?:Language;onLanguage?:(language:Language)=>void;admin?:ReactNode}){
 const {theme,setTheme}=useTheme(),[open,setOpen]=useState(false);
 return <><button type="button" className="fx-launcher" aria-label={language==='zh'?'设置':'Settings'} aria-haspopup="dialog" aria-expanded={open} onClick={()=>setOpen(true)}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="m9 3-1 3-3 1 1 3-2 2 2 2-1 3 3 1 1 3h6l1-3 3-1-1-3 2-2-2-2 1-3-3-1-1-3Z"/><circle cx="12" cy="12" r="3"/></svg></button>{open&&<Settings app={app} language={language} onLanguage={onLanguage} theme={theme} onTheme={setTheme} admin={admin} onClose={()=>setOpen(false)}/>}</>;
}
