import { upcReply, type USLoader } from './us-offers.ts'
import { isCode, overseasName, type Candidate, type Lookup } from './shop.ts'

type Obj = Record<string,unknown>
const plain=(x:unknown,max=120)=>typeof x==='string'?x.trim().slice(0,max):''
const list=(x:unknown):Obj[]=>Array.isArray(x)?x.filter(v=>v&&typeof v==='object'):[]

export type LookupLoader=(url:string,ms?:number)=>Promise<{status:number;data:Obj|null}>

export function createOverseasLookup(load:LookupLoader,scope?:USLoader){
 const cache=new Map<string,{until:number,value:Lookup}>()
 const ongoing=new Map<string,Promise<Lookup>>()
 let rates:{at:number; data:Map<string,number>;date:string}|undefined
 async function exchange(){
   if(rates&&rates.at>Date.now()-60*60*1000) return rates
   const fx=await load('https://api.frankfurter.dev/v2/rates?base=USD&quotes=EUR,GBP,CAD,SEK,KRW',3900)
   const values=new Map([['USD',1]])
   let date=''
   for (const row of list(fx.data)) {
     if(row.base==='USD'&&Number(row.rate)>0&&Number.isFinite(Number(row.rate))){
       values.set(plain(row.quote),Number(row.rate)); date=plain(row.date,10)
     }
   }
   if(values.has('KRW')) rates={at:Date.now(),data:values,date}
   return values.has('KRW')?rates:undefined
 }
 async function lookup(q:string):Promise<Lookup>{
   const code=isCode(q)
   const query=code?q:overseasName(q)
   const [reply,food] = await Promise.all([
     upcReply(query,code,load,scope) as Promise<{status:number;data:Obj|null}>,
     code?load('https://world.openfoodfacts.org/api/v2/product/'+q+'.json?fields=product_name_ko,product_name,brands,quantity'):null
   ])
   const item=food?.data?.product as Obj|undefined
   const title=plain(item?.product_name_ko)||plain(item?.product_name)
   const brand=plain(item?.brands,55).split(',')[0]
   const offName=title?[brand&&!title.toLowerCase().includes(brand.toLowerCase())?brand:'',title,plain(item?.quantity,30)].filter(Boolean).join(' '):''
   const items=list(reply.data?.items).filter(v=>!code||[v.ean,v.upc,v.gtin].some(s=>plain(s).replace(/^0+/,'')===q.replace(/^0+/,'')))
   const name=code?(offName||plain(items[0]?.title,96)):''
   const source=offName?'Open Food Facts':name?'UPCitemdb':''
   const raw=items.flatMap(i=>list(i.offers).map(o=>({...o,title:o.title||i.title}) as Obj))
   const rate=raw.length?await exchange():undefined
   const offers:Candidate[]=[]
   const keys=new Set<string>()
   for(const o of raw) {
     const merchant=plain(o.merchant,60)
     const price=Number(o.price)
     const currency=plain(o.currency,3).toUpperCase()||'USD'
     if(!merchant||!Number.isFinite(price)||price<=0||price>1e8||!/^[A-Z]{3}$/.test(currency))continue
     if(/out of stock|unavailable|sold out/i.test(plain(o.availability))||/used|refurbished/i.test(plain(o.condition)))continue
     let link=''
     try{const u=new URL(plain(o.link,2048));if(u.protocol==='https:'&&!u.username&&!u.password)link=u.href}catch{}
     const key=[merchant,plain(o.title),currency,price].join('-')
     if(!link||keys.has(key))continue
     keys.add(key)
     const base=rate?.data.get(currency)
     const krw=currency==='KRW'?price:base&&rate?Math.round(price*rate.data.get('KRW')!/base):null
     const updated=Number(o.updated_t)
     offers.push({merchant,title:plain(o.title,150),price,currency,link,krw,fxDate:rate?.date,updated:Number.isFinite(updated)&&updated>0&&updated<1e11?updated:undefined})
   }
   offers.sort((a,b)=>(a.krw??Infinity)-(b.krw??Infinity))
   const status=offers.length?'ok':reply.status===429?'limit':reply.status>=500||reply.status===403?'error':'empty'
   return {name,source,query,offers:offers.slice(0,12),status}
 }
 return async function lookupProduct(input:string):Promise<Lookup|undefined>{
   const q=input.replace(/\s+/g,' ').trim()
   if(q.length<1||q.length>120||/[\x00-\x1f]/.test(q))return
   const hit=cache.get(q)
   if(hit&&hit.until>Date.now())return hit.value
   let pending=ongoing.get(q)
   if(!pending) {
     pending=lookup(q).then(value=>{
       if(value.status==='ok'||value.status==='empty'){
         if(cache.size>=50)cache.delete(cache.keys().next().value!)
         cache.set(q,{until:Date.now()+15*60*1000,value})
       }
       return value
     }).finally(()=>ongoing.delete(q))
     ongoing.set(q,pending)
   }
   return await pending
 }
}
