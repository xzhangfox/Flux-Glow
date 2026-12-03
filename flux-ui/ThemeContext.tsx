'use client';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
export type ThemeName = 'sky' | 'dark' | 'nature' | 'attention';
export type Theme = ThemeName;
export const THEMES: {id:ThemeName;label:string;swatch:string}[] = [
  {id:'sky',label:'Depends',swatch:'#8bc7ef'}, {id:'dark',label:'Dark Luxury',swatch:'#cba35c'},
  {id:'nature',label:'Zen Nature',swatch:'#59c0ab'}, {id:'attention',label:'Attention',swatch:'#ef8fc9'},
];
export function readTheme(): ThemeName {
  try { const value = localStorage.getItem('flux_theme'); return THEMES.some(t=>t.id===value) ? value as ThemeName : 'sky'; }
  catch { return 'sky'; }
}
export function applyTheme(theme: ThemeName) {
  if(typeof document==='undefined')return;
  if(theme==='dark')document.documentElement.removeAttribute('data-theme');
  else document.documentElement.dataset.theme=theme;
  const color={sky:'#4589c2',dark:'#19150e',nature:'#284b43',attention:'#483454'}[theme];
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',color);
}
export function useStoredTheme() {
  const [theme,setValue]=useState<ThemeName>('sky');
  useEffect(()=>{const saved=readTheme();applyTheme(saved);setValue(saved);},[]);
  const setTheme=(next:ThemeName)=>{applyTheme(next);setValue(next);try{localStorage.setItem('flux_theme',next);}catch{}};
  return {theme,setTheme};
}
const Context=createContext<{theme:ThemeName;setTheme:(theme:ThemeName)=>void}|null>(null);
export function ThemeProvider({children}:{children:React.ReactNode}) {
  const [theme,setValue]=useState<ThemeName>(()=>{const value=readTheme();applyTheme(value);return value;});
  const setTheme=(next:ThemeName)=>{applyTheme(next);setValue(next);try{localStorage.setItem('flux_theme',next);}catch{}};
  return <Context.Provider value={{theme,setTheme}}>{children}</Context.Provider>;
}
export function useTheme(){const state=useContext(Context);if(!state)throw new Error('ThemeProvider is required');return state;}
export function useThemeColors(){const {theme}=useTheme();return useMemo(()=>{
  const style=getComputedStyle(document.documentElement),v=(key:string)=>style.getPropertyValue(key).trim(),primaryRgb=v('--primary-rgb');
  return {primary:v('--primary'),primaryRgb,alpha:(a:number)=>`rgba(${primaryRgb},${a})`,grad:[1,2,3,4,5].map(i=>v(`--grad-${i}`)),textMain:v('--text-main'),textSecondary:v('--text-secondary')};
},[theme]);}
