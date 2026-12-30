import {listingCount,requested,sizedQuery} from './live.ts'

// Compare a single net weight or volume, independently of where the shop
// placed it. Keep every other word (including refills, scents and models).
// Use integer micrograms/microlitres so nearby decimal sizes stay distinct.
function measured(raw:string){
 if(!raw||raw.length>170)return
 const text=raw.normalize('NFKC').trim().toLowerCase()
  .replace(/(\d)\s*(밀리리터|밀리그램|킬로그램|리터|그램)/g,(_,n,u)=>n+({
    밀리리터:'ml',밀리그램:'mg',킬로그램:'kg',리터:'l',그램:'g'
  } as Record<string,string>)[u])
  .replace(/(\d),(\d{3})(?=\s*(?:ml|kg|mg|g|cc|l)\b)/g,'$1$2')
  .replace(/([가-힣a-z])\s+×\s+(?=\d+(?:\.\d+)?\s*(?:ml|kg|mg|g|cc|l)\b)/g,'$1 ')
 if(!sizedQuery(text)||/\d,\d|[+~×*]|(?:^|\s)x\s*\d|할인|골라|사은품|기획|할인가|한정|증정|특가|최소주문/.test(text))return
 const size=/(\d{1,5})(?:\.(\d{1,3}))?\s*(ml|kg|mg|g|cc|l)(?![a-z])/.exec(text)
 if(!size)return
 const before=text.slice(0,size.index).trim(),after=text.slice(size.index+size[0].length).trim()
 if(/[\d.]$/.test(before)||/^[\d.]/.test(after))return
 const label=(before+' '+after).replace(/[\s·,()[\]]/g,'').replace(/립케어립밤/,'립케어')
 const [,whole,part='',unit]=size
 const amount=Number(whole+part.padEnd(3,'0'))
 const scale=unit==='kg'?1e6:unit==='l'||unit==='g'?1e3:1
 if(!label||!amount)return
 return [label,amount*scale,/^(?:cc|l|ml)$/.test(unit)?'volume':'weight'] as const
}
export function equivalentProduct(query:string,title:string){
 const a=measured(query),b=measured(title)
 return !!(a&&b&&a.every((v,i)=>v===b[i]))
}

// Never derive a count from a size, a unit price or a missing count.
// Return the original caption if an explicit pack cannot be reconciled.
export function equivalentCaption(query:string,title:string){
 if(!title||title.length>170)return title
 const original=title.normalize('NFKC').trim().replace(/\s+/g,' ')
 const {name,count}=requested(original)
 if(name===original||!equivalentProduct(query,name))return title
 const result=query+' '+count+'개'
 return listingCount(query,result)===count?result:title
}
