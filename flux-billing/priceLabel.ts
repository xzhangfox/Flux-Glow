/** Retire authored flat-fee labels without touching balance/top-up amounts,
 * provider token counts, user content, or saved model responses. */
export function usageLabel(text:string,language:'en'|'zh',original=text){
 const number='(?:\\{\\w+\\}|[0-9]+)';
 const authored=new RegExp(`(?:[·—(]\\s*${number}\\s*(?:Flux|tokens?)|${number}\\s*(?:Flux|tokens?)\\s*(?:a |per |each|/)|costs?\\s+${number}\\s+tokens?|for ${number} tokens?)`,'i');
 if(!authored.test(original)&&!new RegExp(`^${number} (?:Flux|tokens?)$`,'i').test(original))return text;
 const label=language==='zh'?'按实际用量':'usage-based';
 return text
  .replace(new RegExp(`${number}\\s*(?:Flux|tokens?)(?:\\{\\w+\\})?\\s*(?:a |per |each|/)(?:photo|message|scan|call)?`,'gi'),label)
  .replace(new RegExp(`(?:costs?\\s+|for\\s+)?${number}\\s*(?:Flux|tokens?)(?:\\{\\w+\\})?`,'gi'),label)
  .replace(new RegExp(`(?:需要|需|扣除|消耗)?\\s*${number}\\s*(?:积分|代币|点数|点券)(?:[／/]?(?:次|条消息|条|张|张照片))?`,'g'),label)
  .replace(/每(?:次|条消息|条|张照片)\s*按实际用量/g,label).replace(/([·—])按实际用量/g,'$1 按实际用量');
}
