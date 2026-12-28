import {GoogleGenAI as Base} from '@google/genai';
import {billingContext,billingId,reserve,settle,wallet,retainBilling,billingFailure,BillingError} from './ledger.js';
import {googleBillableUsage,priceUsage,rateFor,PRICE_VERSION,type Meter} from './pricing.js';
import {APP_CONFIG} from './app.js';
export * from '@google/genai';
/** Intercept each provider attempt, including retries, fallback, blocked output
 * and streams. Parsing happens afterwards, so malformed JSON is still measured. */
export class GoogleGenAI extends Base{
 constructor(options:ConstructorParameters<typeof Base>[0]){
  super(options);
  const generate=this.models.generateContent.bind(this.models),stream=this.models.generateContentStream.bind(this.models),count=this.models.countTokens.bind(this.models);
  const prepare=async(params:any)=>{
   const s=billingContext();if(s?.failure instanceof BillingError)throw s.failure;if(!s)throw new BillingError(503,'AI request has no billing context.');
   const resolveUser=(APP_CONFIG as any).resolveUser;
   if(!s.uid&&resolveUser)s.uid=await resolveUser();
   if(!s.uid&&!APP_CONFIG.platform)throw billingFailure(new BillingError(401,'Sign in before using AI.'));
   const balance=s.uid?await wallet(s.uid):null;
   if(balance?.consentRequired)throw billingFailure(new BillingError(428,'Please accept the AI usage policy before using AI.'));
   const model=String(params.model),id=billingId();rateFor(model);
   // countTokens is free and is never itself billed. Reserve a bounded output
   // budget; cached inputs conservatively reserve at the uncached rate.
   // Developer API countTokens rejects the SDK's systemInstruction/tools
   // config fields (they are Vertex-only). Count multimedia contents normally;
   // count textual framing separately, with a small structural allowance.
   // The final debit always uses the actual GenerateContent usageMetadata.
   const framing=JSON.stringify({systemInstruction:params.config?.systemInstruction,tools:params.config?.tools,responseSchema:params.config?.responseSchema});
   const [counted,frame]=await Promise.all([count({model,contents:params.contents,config:{abortSignal:params.config?.abortSignal}} as any),count({model,contents:framing,config:{abortSignal:params.config?.abortSignal}} as any)]);
   if([counted.totalTokens,frame.totalTokens].some(n=>typeof n!=='number'||!Number.isFinite(n)||n<0))throw billingFailure(new BillingError(503,'AI input budget could not be verified. No paid request was sent.'));
   if(params.config?.abortSignal?.aborted)throw Object.assign(new Error('Request stopped before generation.'),{name:'AbortError'});
   const input=Math.max(0,counted.totalTokens||0)+Math.max(0,frame.totalTokens||0)+128;
   let max=params.config?.maxOutputTokens??8192;
   if(!Number.isFinite(max)||max<1||max>65536)throw new BillingError(400,'Invalid AI output budget.');
   const high=rateFor(model,input),inputBudget=input*Math.max(high.input,high.audio??0)*1000;
   const toolBudget=params.config?.tools?.some((t:any)=>t.googleSearch||t.googleSearchRetrieval)?56_000_000:0;
   if(balance){max=Math.min(max,Math.floor((balance.availableTokens*1e6-inputBudget-toolBudget)/(high.output*1000)));if(max<128)throw billingFailure(new BillingError(402,'Insufficient Flux Tokens for the input and a useful answer.'));}
   const amount=Math.ceil(inputBudget+max*high.output*1000+toolBudget);
   await reserve(id,model,amount);
   // A browser-supplied config must never redirect a server API key, replace
   // authorization headers, or silently change retry behavior.
   const timeout=Number(params.config?.httpOptions?.timeout);
   return {id,params:{...params,config:{...params.config,maxOutputTokens:max,httpOptions:{...(Number.isFinite(timeout)?{timeout:Math.min(300000,Math.max(1000,timeout))}:{}),retryOptions:{attempts:1}}}},started:Date.now()};
  };
  const finish=async(call:any,response:any,outcome:string,error?:any,measured?:Meter|null)=>{
   const usage=measured===undefined?googleBillableUsage(response):measured;let cost:ReturnType<typeof priceUsage>|null=null;
   const actualModel=response?.modelVersion||String(call.params.model);
   try{if(usage)cost=priceUsage(actualModel,usage);}catch{/* Unrecognized provider model: reconcile; never guess its price. */}
   return settle(call.id,{provider:'google',providerResponseId:response?.responseId||null,actualModel,usage,reportedUsage:response?.usageMetadata||null,tokenNanos:cost?.tokenNanos??null,toolListNanos:cost?.toolListNanos??0,rate:cost?.rate,priceVersion:PRICE_VERSION,outcome,httpStatus:typeof error?.status==='number'?error.status:null,ms:Date.now()-call.started});
  };
  const metered=async(params:any)=>{
   const call=await prepare(params);let response:any;
   try{response=await generate(call.params);}catch(e){await finish(call,null,'failed',e);throw e;}
   await finish(call,response,'ok');return response;
  };
  (this.models as any).generateContent=(params:any)=>{const promise=metered(params);retainBilling(promise);return promise;};
  (this.models as any).generateContentStream=async(params:any)=>{
   const call=await prepare(params);let source:AsyncGenerator<any>;
   try{source=await stream(call.params) as AsyncGenerator<any>;}catch(e){await finish(call,null,'failed',e);throw e;}
   return (async function*(){let last:any,previous:any,measured:Meter|null|undefined,chunks=0,outcome='stopped';try{for await(const chunk of source){if(chunk.usageMetadata||chunk.promptFeedback?.blockReason||chunk.candidates?.some((c:any)=>c.finishReason)){measured=googleBillableUsage(chunk,previous,chunks);last=chunk;}if(chunk.usageMetadata)previous=chunk;chunks++;yield chunk;}outcome='ok';}catch(e:any){/* (stopped by us — its time ran out — after usage arrived: billed for what it wrote, and its reservation released, instead of left pending) */outcome=(e?.name==='AbortError'||/abort/i.test(String(e?.message)))&&measured?'stopped':'failed';throw e;}finally{try{await source.return?.(undefined);}finally{await finish(call,last,outcome,undefined,measured);}}})();
  };
 }
}
