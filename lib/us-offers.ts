import {isEquipment,equipmentModel,equipmentMatches} from './equipment.ts'
import { safeUSQuery, validRetailBarcode } from './us-query.ts'

type Obj = Record<string, unknown>
type Reply = {status:number;data:unknown;retryAfter?:number}
export type USLoader = (url:string,ms:number)=>Promise<Reply>
type Status = 'ok'|'empty'|'limit'|'blocked'|'error'|'invalid'
export type USQuote = {
 seller:string;title:string;url:string;price:number;currency:'USD'
 size?:string;quantity?:number;unitPrice?:number
 observedAt?:number;source:string;stale:boolean
 match:'barcode'|'title'|'related'
}
export type USResult = {
 offers:USQuote[];status:Status;checkedAt:number;name?:string;source:string
}

const day=86400000
const provider='UPCitemdb'
const UPC='https://api.upcitemdb.com/prod/trial/'
const object=(value:unknown):Obj=>value&&typeof value==='object'&&!Array.isArray(value)?value as Obj:{}
const rows=(value:unknown):Obj[]=>Array.isArray(value)?value.slice(0,100).map(object):[]
const plain=(value:unknown,max=150)=>typeof value==='string'?value.replace(/\s+/g,' ').trim().slice(0,max):''
const canonical=(code:string)=>code.replace(/^0+/,'')
const fail=(code:number):Status=>code===429?'limit':code===401||code===403?'blocked':code===404?'empty':'error'

export function createUSLoader(send:(url:string,init:RequestInit)=>Promise<Response>):USLoader{
 return async (url,ms)=>{
  const abort=new AbortController()
  const timer=setTimeout(()=>abort.abort(),ms)
  try{
    const res=await send(url,{headers:{Accept:'application/json','User-Agent':'PickPrice/0.34 (local-review)'},signal:abort.signal,redirect:'manual',cache:'no-store'})
    return {status:res.status,data:res.ok?await res.json():null,retryAfter:Number(res.headers.get('retry-after'))||undefined}
  }catch{return {status:503,data:null}}
  finally{clearTimeout(timer)}
 }
}
const remote=createUSLoader((url,init)=>globalThis.fetch(url,init))

// Shared per-runtime request gate for barcode scans and U.S. price references.
// UPCitemdb Explorer limits https://www.upcitemdb.com/wp/docs/main/development/plan/
// Only raw responses are cached. Recompute relevance and age on every view.
type State={
 cache:Map<string,{until:number;reply:Reply}>;pending:Map<string,Promise<Reply>>
 upc:number;searches:number[];requests:number[];blocked:number
}
const makeState=():State=>({cache:new Map(),pending:new Map(),upc:0,searches:[],requests:[],blocked:0})
const shared=makeState()
const isolated=new WeakMap<USLoader,State>()
function clientState(loader:USLoader){
 if(loader===remote)return shared
 let state=isolated.get(loader)
 if(!state){state=makeState();isolated.set(loader,state)}
 return state
}

async function request(url:string,load:USLoader,state:State):Promise<Reply>{
 const now=Date.now(),cached=state.cache.get(url)
 if(cached&&cached.until>now)return cached.reply
 const active=state.pending.get(url)
 if(active)return active
 const limit={status:429,data:null}
 if(state.upc>now)return state.blocked===403?{status:403,data:null}:limit
 state.blocked=0
 const search=url.startsWith(UPC+'search?')
 state.searches=state.searches.filter(ts=>ts>now-day)
 state.requests=state.requests.filter(ts=>ts>now-day)
 if(state.requests.length>=100||search&&(state.searches.length>=20||state.searches.filter(ts=>ts>now-30000).length>=2))return limit
 state.requests.push(now)
 if(search)state.searches.push(now)
 state.upc=now+10050
 const promise=Promise.resolve().then(()=>load(url,5000)).then(reply=>{
   if(reply.status===200){
     if(state.cache.size>=40)state.cache.delete(state.cache.keys().next().value!)
     state.cache.set(url,{until:now+900000,reply})
   }else if(reply.status===429||reply.status===403){
     const delay=Math.max(reply.status===403?900:60,reply.retryAfter||0)
     state.upc=Date.now()+delay*1000
     state.blocked=reply.status
   }
   return reply
 }).catch(()=>({status:503,data:null})).finally(()=>state.pending.delete(url))
 state.pending.set(url,promise)
 return promise
}
export function upcReply(query:string,code:boolean,load:USLoader,scope:USLoader=remote){
 return request(UPC+(code?'lookup?upc=':'search?s=')+encodeURIComponent(query),load,clientState(scope))
}

// Currency "" is the provider's documented USD default, but never infer US
// geography from currency. Require a known US store domain and a trusted URL.
const sellers=new Map(Object.entries({
 'walmart.com':'Walmart','target.com':'Target','walgreens.com':'Walgreens','kroger.com':'Kroger',
 'costco.com':'Costco','samsclub.com':"Sam’s Club",'cvs.com':'CVS','meijer.com':'Meijer',
 'safeway.com':'Safeway','albertsons.com':'Albertsons','wegmans.com':'Wegmans','iherb.com':'iHerb',
 'bestbuy.com':'Best Buy','newegg.com':'Newegg','homedepot.com':'The Home Depot','lowes.com':"Lowe’s",
 'vitacost.com':'Vitacost','bjs.com':"BJ’s",'walmartmarketplace.com':'Walmart Marketplace',
 'sephora.com':'Sephora','ulta.com':'Ulta Beauty','macys.com':"Macy’s",'kohls.com':"Kohl’s",
 'staples.com':'Staples','officedepot.com':'Office Depot','petsmart.com':'PetSmart','chewy.com':'Chewy',
 'petco.com':'Petco','wholefoodsmarket.com':'Whole Foods Market','harristeeter.com':'Harris Teeter',
 'dollargeneral.com':'Dollar General','dollartree.com':'Dollar Tree','herbspro.com':'HerbsPro',
 'unbeatablesale.com':'UnbeatableSale','barnesandnoble.com':'Barnes & Noble','bhphotovideo.com':'B&H Photo',
 'rei.com':'REI','zappos.com':'Zappos','nordstrom.com':'Nordstrom','wal-mart.com':'Walmart'
}))
function link(value:unknown,store:string){
 try{
   if(typeof value!=='string'||value.length>2048)return ''
   const u=new URL(value),host=u.hostname.replace(/^www\./,'')
   if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash)return ''
   if(host===store||host==='upcitemdb.com'&&u.pathname==='/norob/alink/'&&u.searchParams.has('id'))return u.href
 }catch{}
 return ''
}

const units=/(\d+(?:\.\d+)?)\s*(fl\.?\s*oz|fluid\s*ounces?|ounces?|oz|lbs?|pounds?|grams?|kg|g|mg|ml|liters?|l)\b/gi
function measure(text:string){
 const sizes=[...text.matchAll(units)]
 if(sizes.length!==1)return
 const [,number,raw]=sizes[0],unit=raw.toLowerCase().replace(/[.\s]/g,'')
 const volume=/^(fl|ml|l(?!b))/.test(unit)
 const factor=unit.startsWith('fl')?29.57353:/^(oz|ounce)/.test(unit)?28.34952:/^(lb|pound)/.test(unit)?453.59237:
   unit==='kg'||volume&&unit.startsWith('l')?1000:unit==='mg'?0.001:1
 return {label:sizes[0][0],amount:Number(number)*factor,volume}
}

// Count only explicit, unambiguous packaging. A lone "4.23 oz" may be a
// bundle's *per-bag* weight. Never silently assign quantity=1 to such a label.
export function usPack(title:string){
 const size=measure(title)?.label
 const ambiguous={size,quantity:undefined}
 if(/\b(?:variety|combo|assorted|mix(?:ed)?|assortment|bundle of|bonus|free|plus)\b|\+|\d\s*[-–]\s*\d/i.test(title))return ambiguous
 const countPattern=/\b(?:pack|box|carton|case|set)\s+of\s+(\d+)\b|(?:^|[^\d.])(\d+)[\s-]*(?:p[ck]s?|counts?|ct|packs?|packages?|bags?|bottles?|cans?|rolls?|bars?|pouches?|packets?|pieces?|cups?)\b|\bsingle\s+(pack|bag|bottle|can|cup)\b/gi
 const hits=[...title.matchAll(countPattern)]
 const mult=[...title.matchAll(/(?:^|[^\w.])(\d+)\s*[x×]\s*(?=\d)|(?:oz|ounce|g|ml|lb|l)\s*[x×]\s*(\d+)\b/gi)]
 if(hits.length>1||mult.length>1)return ambiguous
 const count=hits[0],factor=mult[0]
 const qty=count?Number(count[1]||count[2]||1):0
 const multiplier=factor?Number(factor[1]||factor[2]):0
 if(factor&&(!size||count&&qty!==multiplier))return ambiguous
 const quantity=qty||multiplier
 if(!Number.isSafeInteger(quantity)||quantity<1||quantity>999)return ambiguous
 return {size,quantity}
}
const money=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>0&&x<1000000&&Math.abs(x*100-Math.round(x*100))<1e-6
function words(text:string){
 return text.toLowerCase().replace(units,' ').replace(/nong\s*shim/g,'nongshim').replace(/ramy[ue][nm]|ramen/g,'ramen')
    .replace(/[^a-z0-9]+/g,' ').split(' ').filter(w=>w.length>1&&!/^(?:noodles?|soup|instant|spicy|hot|gourmet|the|and|packs?|packets?|packaging|of|food|bag|bottle|cup|count|ct|ramen|flavou?r)$/.test(w))
}
function titleMatch(query:string,title:string,barcode:boolean,quantity?:number):USQuote['match']|null{
 if(isEquipment(query)){
   if(!equipmentMatches(query,title))return null
   return barcode?'barcode':equipmentModel(query)?'title':'related'
 }
 const t=words(title), q=words(query), size=measure(query), found=measure(title)
 if(!barcode){
   const strict=q.length>0?q:query.toLowerCase().replace(units,' ').split(/\W+/).filter(w=>w.length>=3)
   if(!strict.length||!strict.some(w=>q.length?t.includes(w):title.toLowerCase().includes(w)))return null
   if(q.length>=2&&!q.slice(1).some(w=>t.includes(w)))return null
 }
 if(size&&(!found||found.volume!==size.volume||Math.abs(found.amount-size.amount)>size.amount*.01))return 'related'
 if(size&&quantity&&quantity>1&&!/(?:each|\bea\b|per\s+(?:bag|pack)|\d\s*[×x]\s*\d)/i.test(title))return 'related'
 if(barcode&&!q.length)return 'barcode'
 if(!q.length||q.some(w=>!t.includes(w))||/\b(?:cup|bowl)\b/i.test(title)!==/\b(?:cup|bowl)\b/i.test(query))return 'related'
 if(t.some(w=>!q.includes(w)&&!/^(?:original|classic|flavor|noodle|sauce|beef|korean|picante|korea|rice|style|traditional|meal|ramyeon|made|in|dry|usa|oz|ea|pk|each|case|of|\d+)$/.test(w)))return 'related'
 return barcode?'barcode':'title'
}

function content(reply:Reply){
 const body=object(reply.data)
 if(reply.status!==200)return fail(reply.status)
 if(body.code==='EXCEED_LIMIT'||body.code==='TOO_FAST')return 'limit'
 return Array.isArray(body.items)?'ok':'error'
}
// A matched model number or GTIN is not sufficient when the listing is
// only an accessory, financing quote or conditional acquisition price.
const limitedDeviceOffer=/\b(?:lease|rent|rentals?|monthly|per\s+month|installments?|down\s+payment|trade[ -]?in|activation\s+required|with\s+(?:new\s+)?(?:line|activation|plan|contract)|after\s+(?:rebate|coupon)|members?\s+only|parts?\s+only|for\s+parts|compatible\s+with|protective\s+case|screen\s+protector|charger\s+for|mount\s+for|remote\s+for)\b|\/\s*(?:mo|month)\b/i
function references(reply:Reply,query:string,code:string,now:number){
 const offers:USQuote[]=[]
 let name:string|undefined
 const status=content(reply)
 if(status!=='ok')return {offers,status,name}
 for(const item of rows(object(reply.data).items)){
   if(code&&![item.ean,item.upc,item.gtin].some(c=>validRetailBarcode(plain(c))&&canonical(plain(c))===canonical(code)))continue
   if(code&&!name)name=plain(item.title,100)||undefined
   for(const row of rows(item.offers)){
     const domain=plain(row.domain).toLowerCase().replace(/^www\./,'')
     const seller=sellers.get(domain),price=row.price,title=plain(row.title,210),url=link(row.link,domain)
     if(!seller||!money(price)||!title||!url||row.currency!==''&&row.currency!=='USD')continue
     if(/(?:out of stock|unavailable|sold out|discontinued|not available|backorder|preorder)/i.test(plain(row.availability))||
       !/^(new)?$/i.test(plain(row.condition))||/\b(?:replacement|refurbished|used|pre[- ]owned|open box|accessories|sleeve for)\b/i.test(title))continue
     const itemName=code?plain(item.title,100):''
     const device=isEquipment(query)||isEquipment(title)||isEquipment(itemName)
     if(device&&(limitedDeviceOffer.test(title)||limitedDeviceOffer.test(itemName)))continue
     const {size,quantity}=device?{size:undefined,quantity:undefined}:usPack(title)
     const deviceId=isEquipment(itemName)?equipmentModel(itemName):''
     if(deviceId&&!equipmentMatches(deviceId,title))continue
     const match=titleMatch(query||deviceId,title,!!code,quantity)
     if(!match)continue
     const observedAt=typeof row.updated_t==='number'&&row.updated_t>0?row.updated_t*1000:undefined
     if(observedAt&&(observedAt>now+300000||now-observedAt>365*day))continue
     offers.push({seller,title,url,price,currency:'USD',size,quantity,unitPrice:quantity?price/quantity:undefined,
       observedAt,source:provider,stale:!observedAt||now-observedAt>day,match})
   }
 }
 // Exactness, freshness and explicit counts come before price. Different
 // sizes/unknown counts are never ranked as though they are single items.
 offers.sort((a,b)=>Number(a.match==='related')-Number(b.match==='related')||Number(a.stale)-Number(b.stale)||
   Number(!a.quantity)-Number(!b.quantity)||(b.observedAt||0)-(a.observedAt||0))
 const unique=offers.filter((o,i)=>offers.findIndex(v=>v.seller===o.seller)===i).slice(0,10)
 return {offers:unique,status:unique.length?'ok' as const:'empty' as const,name}
}

export async function usOffers(query:string,barcode='',load:USLoader=remote):Promise<USResult>{
 const invalid:USResult={offers:[],source:provider,status:'invalid',checkedAt:Date.now()}
 const term=safeUSQuery(query)
 if(typeof query!=='string'||typeof barcode!=='string'||query.trim()&&!term||barcode&&!validRetailBarcode(barcode))return invalid
 const digits=validRetailBarcode(term)
 if(digits&&barcode&&canonical(term)!==canonical(barcode))return invalid
 const code=barcode||(digits?term:'')
 const title=digits?'':term
 const search=isEquipment(title)?title:title.replace(units,' ').replace(/\s+/g,' ').trim()
 const lookup=!!code&&(!code.startsWith('880')||!/[a-z]{2}/i.test(search))
 if(!lookup&&!/[a-z]{2}/i.test(search))return invalid
 const state=clientState(load)
 const online=await request(UPC+(lookup?'lookup?upc=':'search?s=')+encodeURIComponent(lookup?code:search),load,state)
 const checkedAt=Date.now()
 return {source:provider,checkedAt,...references(online,title,lookup?code:'',checkedAt)}
}

