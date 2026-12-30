import {normalizeTradeQuery} from '../lib/trade-search.ts'
import {expandedSearch as tradeSearch} from '../lib/expanded-search.ts'
import {directoryReader} from '../lib/directory-window.ts'
import {decodeKorean} from '../lib/kr-codec.ts'
import {searchBooks,validBookQuery} from '../lib/book-search.ts'
import {productPrices} from '../lib/delivery.ts'
import {findImages,validTerm,allowedPhoto} from '../lib/finder.ts'
import {isISBN} from '../lib/special.ts'
import {discoverSizes} from '../lib/market.ts'
import {lookupPrices} from '../lib/connect.ts'
import {retailPrices} from '../lib/retail-prices.ts'
import {commerceSearch,privateQuery,requested,type Prices} from '../lib/live.ts'
import {PriceQueue} from '../lib/price-queue.ts'
import {equipmentSelection} from '../lib/equipment.ts'
import {publicAccess,publicStatus} from '../lib/public-access.ts'
import type {ApiOptions} from './config.ts'

export function createPriceHandler({fetch:send,env}:ApiOptions){
 const queue=new PriceQueue<Prices>()
 const headers={'Cache-Control':'no-store, private'}
 let nextSize=0
 const tradeJobs=new Map<string,ReturnType<typeof tradeSearch>>()
 let tradeCalls:number[]=[]
 let imageCalls:number[]=[],bookCalls:number[]=[]
 async function thumbnail(url:string){
  if(!allowedPhoto(url))throw Error('invalid source')
  const signal=AbortSignal.timeout(3200)
  const r=await send(url,{signal,redirect:'manual',headers:{'Accept':'image/jpeg,image/png,image/webp','User-Agent':'PickPrice/0.12 (product image match; local-review)'}})
  const type=r.headers.get('content-type')?.split(';')[0].trim()
  if(!r.ok||!r.body||!type||!/^image\/(jpeg|png|webp)$/.test(type)||Number(r.headers.get('content-length'))>175000){
    await r.body?.cancel()
    throw Error('invalid image')
  }
  const reader=r.body.getReader()
  let encoded=''
  for(;;){
    const {done,value}=await reader.read()
    if(done)break
    if(encoded.length+value.length>175000){await reader.cancel();throw Error('image size')}
    for(let i=0;i<value.length;i+=4096)encoded+=String.fromCharCode(...value.subarray(i,i+4096))
  }
  return 'data:'+type+';base64,'+btoa(encoded)
 }
 async function request(url:string,body?:Record<string,unknown>,plain=false){
  await publicAccess(url)
  const ac=new AbortController()
  const timer=setTimeout(()=>ac.abort(),5500)
  try{
    const r=await send(url,{signal:ac.signal,cache:'no-store',method:body?'POST':'GET',
      headers:{'User-Agent':'PickPrice/0.12 (product price check; local-review)',
        Accept:plain?'text/html':'application/json',...(body?{'Content-Type':'application/json'}:{})},
      ...(body?{body:JSON.stringify(body)}:{}),redirect:'manual'})
    publicStatus(url,r.status)
    if(!r.ok)throw Error(String(r.status))
    if(Number(r.headers.get('content-length'))>4500000)throw Error('large')
    const data=plain&&new URL(url).hostname==='www.domeggook.com'?
      decodeKorean(new Uint8Array(await r.arrayBuffer())):await r.text()
    if(data.length>4500000)throw Error('large')
    return plain?data:JSON.parse(data)
  }finally{clearTimeout(timer)}
 }
 async function prices(q:string,count:number,listing:string,watchOnly:boolean){
  const key=env.SERPAPI_KEY?.trim()
  const feed=env.KOR_DATA_FEED_ENABLED==='1'?env.KOR_DATA_FEED_KEY?.trim():''
  const extra:Record<string,(term:string,partial:()=>void)=>Promise<import('../lib/live.ts').Match[]>>={}
  if(feed)extra.KorDataFeed=term=>retailPrices(term,count,async body=>{
    const r=await send('https://api.kordatafeed.com/api/v1/naver/search',{method:'POST',redirect:'error',cache:'no-store',
      headers:{'X-API-Key':feed,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(7500)})
    if(!r.ok||!r.headers.get('content-type')?.startsWith('application/json')||Number(r.headers.get('content-length'))>1500000)throw Error('price provider')
    const json=await r.text()
    if(json.length>1500000)throw Error('large')
    return JSON.parse(json)
  })
  if(key)extra['Google 쇼핑']=(term,partial)=>commerceSearch(term,count,params=>
     request('https://serpapi.com/search.json?'+new URLSearchParams({...params,api_key:key})),
     env.SERPAPI_PRODUCT_DETAILS==='1',partial)
  return lookupPrices(q,{
   text:url=>request(url,undefined,true),json:request,
   listing,watchOnly,includeBundles:!watchOnly,personal:env.DISABLE_PERSONAL_SOURCES!=='1',
   extra
  },count)
 }
 return async function pricesRequest(req:Request){
  const params=new URL(req.url).searchParams
  const q=(params.get('q')||'').normalize('NFKC').trim().replace(/\s+/g,' ')
  if(privateQuery(q)&&!isISBN(q))return Response.json({error:'상품명과 용량을 확인해 주세요.'},{status:400,headers})
  const tradeMode=params.get('trade')
  if(tradeMode!==null){
    const term=normalizeTradeQuery(q)
    if(!validTerm(term)||!['wholesale','retail'].includes(tradeMode))return Response.json({error:'상품 이름을 확인해 주세요.'},{status:400,headers})
    if(env.DISABLE_PERSONAL_SOURCES==='1')return Response.json({rows:[],sources:[],blocked:['공개 판매처']},{headers})
    const item=params.get('option')||''
    if(item&&(!equipmentSelection(item).length||tradeMode==='wholesale'&&equipmentSelection(item).some(id=>!id.startsWith('굿Buy:'))))return Response.json({error:'Invalid option'},{status:400,headers})
    const k=JSON.stringify([tradeMode,term,item]),now=Date.now()
    let job=tradeJobs.get(k)
    if(!job){
      tradeCalls=tradeCalls.filter(t=>now-t<4000)
      if(tradeJobs.size>=5||tradeCalls.length>=6)return Response.json({error:'잠시 후 다시 시도해 주세요.'},{status:429,headers})
      tradeCalls.push(now)
      job=tradeSearch(term,{text:directoryReader(url=>request(url,undefined,true),!!item),json:request},tradeMode==='wholesale',item).finally(()=>tradeJobs.delete(k))
      tradeJobs.set(k,job)
    }
    try{return Response.json(await job,{headers})}
    catch{return Response.json({error:'판매처 연결 실패'},{status:503,headers})}
  }
  if(params.get('books')==='1'){
    if(env.DISABLE_PERSONAL_SOURCES==='1'||!validTerm(q)||!validBookQuery(q))return Response.json([],{headers})
    const now=Date.now()
    bookCalls=bookCalls.filter(t=>now-t<3500)
    if(bookCalls.length>=4)return Response.json([],{status:429,headers})
    bookCalls.push(now)
    return Response.json(await searchBooks(q,url=>request(url,undefined,true)),{headers})
  }
  if(params.get('photos')==='1'){
    if(env.DISABLE_PERSONAL_SOURCES==='1'||!validTerm(q))return Response.json([],{headers})
    const started=Date.now()
    imageCalls=imageCalls.filter(t=>started-t<2500)
    if(imageCalls.length>=3)return Response.json([],{status:429,headers})
    imageCalls.push(started)
    const brand=params.get('brand')||''
    const item=params.get('item')||''
    if(item&&!/^[1-9]\d{0,10}$/.test(item))return Response.json([],{status:400,headers})
    const fill=params.get('fill')||''
    if(fill!==''&&fill!=='market'&&fill!=='single')return Response.json([],{status:400,headers})
    return Response.json(await findImages(q,url=>request(url,undefined,true),thumbnail,brand,item,fill),{headers})
  }
  if(params.get('sizes')==='1'){
    if(env.DISABLE_PERSONAL_SOURCES==='1')return Response.json([],{headers})
    if(nextSize>Date.now())return Response.json([],{status:429,headers})
    nextSize=Date.now()+1050
    try{return Response.json(await discoverSizes(q,url=>request(url,undefined,true)),{headers})}
    catch(error){
      const msg=error instanceof Error?error.message:''
      const status=/^403\b/.test(msg)?403:/^429\b/.test(msg)?429:503
      return Response.json([],{status,headers})
    }
  }
  const raw=params.get('count')??String(requested(q).count)
  if(!/^[1-9]\d{0,3}$/.test(raw))return Response.json({error:'수량을 확인해 주세요.'},{status:400,headers})
  const listing=params.get('listing')||''
  if(listing&&!/^[1-9]\d{0,10}$/.test(listing))return Response.json({error:'invalid listing'},{status:400,headers})
  const watchOnly=params.get('watch')==='1'&&raw==='1'
  const count=Number(raw),cacheKey=Number(watchOnly)+'|'+listing+'|'+count+'|'+q
  const promise=queue.request(cacheKey,()=>prices(q,count,listing,watchOnly))
  try{
    if(promise)return Response.json(productPrices(await promise),{headers})
  }catch(error){
    if(!(error instanceof Error)||error.message!=='queue')return Response.json({error:'조회 실패'},{status:503,headers})
  }
  return Response.json({error:'잠시 후 다시 시도해 주세요.'},{status:429,headers:{...headers,'Retry-After':'2'}})
 }
}
