/** Standard paid API rates in USD per million model tokens, verified 2026-12-03.
 * Never substitute another model's price. Retain this version on every receipt.
 * Sources: https://ai.google.dev/gemini-api/docs/pricing
 * https://platform.claude.com/docs/en/about-claude/pricing
 * Invoice credits, tier discounts and shared tool allowances are reconciled separately. */
export const PRICE_VERSION = '2026-12-21.1';
export const CREDITS_PER_USD = 1000;
export const nanoUsd = (usd:number) => Math.round(usd * 1e9);
export const creditsOf = (nanos:number) => nanos / 1e6;
export const chargedCreditsOf = (nanos:number) => nanos > 0 ? Math.max(1, nanos / 1e6) : 0;
export type Rate = {input:number;cached:number;output:number;audio?:number;audioCached?:number;write5?:number;write60?:number};
export const rates:Record<string,Rate>={
 'gemini-3-flash-preview':{input:.5,cached:.05,output:3,audio:1,audioCached:.1},
 'gemini-3.6-flash':{input:.75,cached:.075,output:3.75},
 'gemini-3.7-flash':{input:.75,cached:.075,output:3.75},
 'gemini-3.8-flash':{input:.75,cached:.075,output:3.75},
 'gemini-3.1-pro-preview':{input:2,cached:.2,output:12},
 'gemini-3-pro-preview':{input:2,cached:.2,output:12},
 'gemini-2.5-flash':{input:.3,cached:.03,output:2.5,audio:1,audioCached:.1},
 'gemini-2.5-flash-lite':{input:.1,cached:.01,output:.4,audio:.3,audioCached:.03},
 'gemini-2.5-pro':{input:1.25,cached:.125,output:10},
 'gemini-2.5-pro-preview-tts':{input:1,cached:1,output:20},
 'gemini-2.5-flash-preview-tts':{input:.5,cached:.5,output:10},
 'claude-opus-5':{input:5,cached:.5,output:25,write5:6.25,write60:10},
 'claude-sonnet-5':{input:2,cached:.2,output:10,write5:2.5,write60:4},
 'claude-sonnet-4-6':{input:3,cached:.3,output:15,write5:3.75,write60:6},
 'claude-haiku-4-5':{input:1,cached:.1,output:5,write5:1.25,write60:2},
};
export function rateFor(model:string,input=0,at=new Date()):Rate{
 const id=model.replace(/^models\//,'');
 // Only known dated aliases of explicitly priced models are accepted.
 const key=rates[id]?id:Object.keys(rates).find(k=>id.startsWith(k+'-')&&/^\d{8}$/.test(id.slice(k.length+1)));
 if(!key)throw new Error(`Unpriced AI model: ${id}. Configure its verified price before use.`);
 let rate={...rates[key]};
 if(/^gemini-3\.[678]-flash$/.test(key)&&at>=new Date('2027-01-01T00:00:00Z'))rate={input:1.5,cached:.15,output:7.5};
 if(input>200000&&/^gemini-3(?:\.1)?-pro-preview$/.test(key))rate={input:4,cached:.4,output:18};
 if(input>200000&&key==='gemini-2.5-pro')rate={input:2.5,cached:.25,output:15};
 return rate;
}
const n=(x:unknown)=>typeof x==='number'&&Number.isFinite(x)&&x>=0?Math.floor(x):0;
const audio=(items:any)=>Array.isArray(items)?items.filter(x=>String(x.modality).toUpperCase()==='AUDIO').reduce((v,x)=>v+n(x.tokenCount),0):0;
export type Meter={input:number;cached:number;output:number;thinking:number;audioInput:number;audioCached:number;write5:number;write60:number;searches:number};
export function googleUsage(meta:any,response?:any):Meter|null{
 if(!meta||typeof meta!=='object'||typeof meta.promptTokenCount!=='number')return null;
 if(['promptTokenCount','cachedContentTokenCount','toolUsePromptTokenCount','candidatesTokenCount','thoughtsTokenCount'].some(k=>meta[k]!=null&&(!Number.isFinite(meta[k])||meta[k]<0)))return null;
 if(meta.candidatesTokenCount==null&&n(meta.totalTokenCount)>n(meta.promptTokenCount)+n(meta.toolUsePromptTokenCount)+n(meta.thoughtsTokenCount))return null;
 const input=n(meta.promptTokenCount)+n(meta.toolUsePromptTokenCount);
 return {input,cached:Math.min(input,n(meta.cachedContentTokenCount)),output:n(meta.candidatesTokenCount),thinking:n(meta.thoughtsTokenCount),
 audioInput:Math.min(input,audio(meta.promptTokensDetails)+audio(meta.toolUsePromptTokensDetails)),audioCached:audio(meta.cacheTokensDetails),write5:0,write60:0,
 searches:response?.candidates?.reduce((sum:number,c:any)=>sum+(c.groundingMetadata?.webSearchQueries?.length||0),0)||0};
}
const zeroUsage=():Meter=>({input:0,cached:0,output:0,thinking:0,audioInput:0,audioCached:0,write5:0,write60:0,searches:0});
/** Google's billing FAQ distinguishes reported usage from billable usage.
 * https://aistudio.google.com/docs/billing#am-i-charged-for-failed-requests */
export function googleBillableUsage(response:any,previous?:any,earlierChunks=0):Meter|null{
 if(response?.promptFeedback?.blockReason&&!response?.candidates?.length)return zeroUsage();
 const reasons=(response?.candidates||[]).map((c:any)=>c.finishReason).filter(Boolean);
 const stopped=reasons.some((r:string)=>!['STOP','MAX_TOKENS','CONTINUATION'].includes(r));
 if(stopped){
  if(earlierChunks>0)return previous?.usageMetadata?googleUsage(previous.usageMetadata,previous):null;
  if(reasons.every((r:string)=>r==='SAFETY')){const u=googleUsage(response?.usageMetadata,response);return u?{...u,output:0,thinking:0}:null;}
  return zeroUsage();
 }
 return googleUsage(response?.usageMetadata,response);
}
export function anthropicUsage(meta:any):Meter|null{
 if(!meta||typeof meta.input_tokens!=='number'||typeof meta.output_tokens!=='number')return null;
 if(['input_tokens','output_tokens','cache_read_input_tokens','cache_creation_input_tokens'].some(k=>meta[k]!=null&&(!Number.isFinite(meta[k])||meta[k]<0)))return null;
 const write60=n(meta.cache_creation?.ephemeral_1h_input_tokens),write5=n(meta.cache_creation?.ephemeral_5m_input_tokens)||Math.max(0,n(meta.cache_creation_input_tokens)-write60);
 return {input:n(meta.input_tokens)+n(meta.cache_read_input_tokens)+write5+write60,cached:n(meta.cache_read_input_tokens),output:n(meta.output_tokens),thinking:0,audioInput:0,audioCached:0,write5,write60,searches:n(meta.server_tool_use?.web_search_requests)};
}
export function priceUsage(model:string,u:Meter,at=new Date()){
 const p=rateFor(model,u.input,at),cached=Math.min(u.input,u.cached),ac=Math.min(cached,u.audioCached),a=Math.max(0,Math.min(u.input,u.audioInput)-ac);
 const write5=Math.min(u.input-cached,u.write5),write60=Math.min(u.input-cached-write5,u.write60);
 const text=Math.max(0,u.input-cached-a-write5-write60);
 const tokenNanos=Math.round((text*p.input+(cached-ac)*p.cached+a*(p.audio??p.input)+ac*(p.audioCached??p.cached)+(u.output+u.thinking)*p.output+write5*(p.write5??p.input)+write60*(p.write60??p.input))*1000);
 // Search free allowances are shared across apps/API keys and cannot be known
 // from a GenerateContent response. Keep a separate provisional tool line.
 return {tokenNanos,toolListNanos:u.searches*(model.startsWith('claude')?10_000_000:14_000_000),priceVersion:PRICE_VERSION,rate:p};
}
