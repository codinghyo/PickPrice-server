import {validTerm} from './finder.ts'
import {publicAccess} from './public-access.ts'

type Read=(url:string)=>Promise<string>
type Entry={at:number;list:string;next?:boolean}
const pages=new Map<string,Entry>()
const ttl=90000,entryLimit=24,maxChars=1500000

// Only public list URLs actually emitted by the search modules. Detail
// reads (including all price evidence) always go to the original reader.
function kind(url:string){
 if(url.length>660)return
 if(/^https:\/\/goodbuy\.im\/category\/(?:digital|food|living|sports|beauty|kitchen|fashion|interior|health|baby|pet|toys|car|office|books|fresh)\?c=[1-9]\d{0,8}(?:&page=[1-4])?$/.test(url))return 'good'
 const route=url.match(/^https:\/\/(goodbuy\.im\/search\?q=|goodbuy\.im\/brand\/|www\.10x10\.co\.kr\/search\/renewal\/index\.asp\?rect=|20percent\.co\.kr\/p\/)([^/?#&]+)([?&]page=[1-4])?$/)
 if(!route||route[3]&&!(route[1]==='goodbuy.im/brand/'&&route[3].startsWith('?')||route[1]==='goodbuy.im/search?q='&&route[3]==='&page=1'))return
 try{
   const term=decodeURIComponent(route[2])
   if(!validTerm(term)||encodeURIComponent(term)!==route[2])return
 }catch{return}
 return route[1].startsWith('goodbuy')?'good':route[1].startsWith('20percent')?'partner':'ten'
}

// Keep the original catalogue markup, including option labels, conditions,
// photo evidence, duplicate IDs and directory links. Discard the page shell,
// search boxes and any scripts except the merchant's public item schema.
function catalogue(source:NonNullable<ReturnType<typeof kind>>,html:string){
 if(!html||html.length>4500000||/Too Many Requests|요청 횟수 초과|접근이 제한|접근이 차단|<title[^>]*>\s*(?:40[13]\b|429\b|5\d\d\b|Access Denied|Forbidden|Redirect|Just a moment)|<meta\b[^>]{0,500}\bhttp-equiv\s*=\s*["']?refresh/i.test(html))return
 let list=''
 if(source==='good'){
   const cards=html.match(/<a class="card" href="\/product\/[1-9]\d{0,10}">[\s\S]*?<\/a>/g)
   if(!cards?.length||!cards.some(card=>card.includes('class="name"')&&card.includes('>쿠팡<')))return
   const links=html.match(/href="\/(?:category|brand)\/[^"<>]{1,600}(?:\?|&|&amp;)page=[1-4]"/g)||[]
   const navigation=html.match(/<a class="subcat-chip" href="\/category\/[a-z]+\?c=[1-9]\d{1,8}">[^<]{2,50}<span class="cnt">/g)||[]
   list=[...cards,...links,...navigation,''].join('\n')
 }else if(source==='partner'){
   const cards=html.match(/<a class="(?:item|rk)" href="\/i\/[1-9]\d{4,14}">[\s\S]{1,8000}?<\/a>/g)
   if(!html.includes('20PERCENT')||!cards?.length||!cards.some(c=>c.includes('class="nm"')))return
   list=['20PERCENT',...cards].join('\n')
 }else{
   if(!html.includes('텐바이텐'))return
   const lists:string[]=[]
   for(const [tag,json] of html.matchAll(/<script\b[^>]{0,350}\stype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
     if(json.length>350000)continue
     try{
       const schema=JSON.parse(json)
       if(schema?.['@type']==='ItemList'&&Array.isArray(schema.itemListElement)&&schema.itemListElement.length)lists.push(tag)
     }catch{continue}
   }
   const cards=html.match(/<a href="\/shopping\/category_prd\.asp\?itemid=([1-9]\d{4,9})" target="_blank" rel="opener" data-ssr-item="\1">[\s\S]{1,4500}?<\/a>/g)||[]
   if(!lists.length&&!cards.length)return
   list=['텐바이텐',...lists,...cards].join('\n')
 }
 if(list.length>400000||/<(?:form|input|textarea)\b|\b(?:access_token|sessionid|csrf|authorization)\b/i.test(list))return
 return list
}

function trim(now:number){
 let size=0
 for(const [key,entry] of pages){
   if(now<entry.at||now-entry.at>=ttl)pages.delete(key)
   else size+=entry.list.length
 }
 for(const [key,entry] of pages){
   if(size<=maxChars&&pages.size<=entryLimit)break
   pages.delete(key)
   size-=entry.list.length
 }
}

// Process-local, non-sliding window. Never store the keyword URL, a user
// identifier or the request function. New searches ignore any previous hit.
export function directoryReader(read:Read,continuation:boolean):Read{
 return async url=>{
   const source=kind(url)
   if(!source||!globalThis.crypto?.subtle)return read(url)
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(url))
   const key=String.fromCharCode(...new Uint8Array(digest))
   await publicAccess(url)
   trim(Date.now())
   const cached=pages.get(key)
   if(continuation&&cached?.list)return cached.next?cached.list+'\nhref="'+new URL(url).pathname+new URL(url).search+'&amp;page=1"':cached.list
   // The newest initial search wins, even if an older fetch finishes late.
   const entry:Entry={at:Date.now(),list:''}
   pages.delete(key)
   pages.set(key,entry)
   trim(entry.at)
   try{
     const html=await read(url)
     if(pages.get(key)===entry){
       const list=catalogue(source,html)
       if(list){
         // Only remember the presence of a same-query next link, never the search URL.
         const path=url.slice('https://goodbuy.im'.length)
         if(source==='good'&&path.startsWith('/search?q=')&&!path.includes('&'))
           entry.next=html.includes('href="'+path+'&amp;page=1"')||html.includes('href="'+path+'&page=1"')
         entry.list=list
         trim(Date.now())
       }
     }
     return html
   }finally{
     if(!entry.list&&pages.get(key)===entry)pages.delete(key)
   }
 }
}
