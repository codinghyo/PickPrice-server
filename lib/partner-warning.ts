// A source-specific advisory, never inferred from the size of a price change.
// Only the current product's badge or verdict counts. Ignore global CSS,
// FAQ text, charts, footers and other products on the same page.
export const partnerWarning='제휴처 가격 확인 필요'
export function warnedPartner(card:{provider:string;reason?:string}){
 return card.provider==='20PERCENT'&&card.reason===partnerWarning
}
export function partnerCaution(html:string){
 const start=html.indexOf('<h1>')
 if(start<0)return false
 const local=html.slice(Math.max(0,start-1800),start+7200)
   .replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'')
 const match=local.match(/<h1>[^<>]{2,180}<\/h1>/)
 if(!match||match.index===undefined)return false
 const badge=local.slice(0,match.index).match(/<div class="badge-row">([\s\S]*?)<\/div>\s*$/)?.[1]||''
 const hero=local.slice(match.index+match[0].length).split(/<h[12]\b|<section\b|<footer\b|<a\b[^>]*href="\/i\/|<div class="(?:acard|three|trust|related)\b/i,1)[0]
 const verdict=hero.match(/<div class="judge(?: [\w-]+)*">[\s\S]{0,600}?<div class="v(?: [\w-]+)*">([\s\S]{1,200}?)<\/div>/)?.[1]||''
 const plain=(s:string)=>s.replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;|\s/g,'')
 return [badge,verdict].some(s=>/가격(?:재)?확인필요/.test(plain(s)))
}
