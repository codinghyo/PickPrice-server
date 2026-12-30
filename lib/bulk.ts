import {coupangBundles} from './coupang.ts'
import {elevenBundles} from './eleven.ts'
import {blockedByPolicy} from './public-access.ts'
import {marketBundles,type MarketSearch} from './market.ts'
import {accepted,matchPack,privateQuery,sizedQuery,tenItems,tenPrice,type Match} from './live.ts'

type Read=(url:string)=>Promise<string>
async function tenBundles(q:string,text:Read,partial:()=>void){
 const html=await text('https://www.10x10.co.kr/search/renewal/index.asp?rect='+encodeURIComponent(q))
 const links=tenItems(html,q).slice(0,2)
 const results=await Promise.allSettled(links.map(async link=>tenPrice(await text(link),q,link)))
 return results.flatMap(result=>{
   if(result.status==='rejected'){partial();return []}
   return result.value?[result.value]:[]
 })
}

// A bundle is always a separate offer for the complete purchase. Never
// substitute a divided amount into exact-count search, history or receipts.
export async function bulk(q:string,text:Read,partial:()=>void,pending?:MarketSearch,conditional?:(row:Match)=>void):Promise<Match[]>{
 if(privateQuery(q)||!sizedQuery(q)||matchPack(q,q+' 2개')!==2)return []
 const results=await Promise.allSettled([
  elevenBundles(q,text,partial),coupangBundles(q,text,partial,conditional),
  marketBundles(q,text,partial,pending),tenBundles(q,text,partial)
 ])
 return results.flatMap(group=>{
  if(group.status==='rejected'){if(!blockedByPolicy(group.reason))partial();return []}
  return group.value.filter(row=>{
   if(!row.quantity||row.quantity<2||matchPack(q,row.title)!==row.quantity)return false
   return !!accepted(row)
  })
 })
}
