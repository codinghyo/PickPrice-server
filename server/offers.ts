import {createOverseasLookup} from '../lib/overseas-lookup.ts'
import type {USLoader} from '../lib/us-offers.ts'
import type {ApiOptions} from './config.ts'

type Obj = Record<string,unknown>
export function createOffersHandler(send:ApiOptions['fetch'],scope:USLoader){
 const headers={'User-Agent':'PickPrice/1.0 (local-review)','Accept':'application/json'}
 async function load(url:string,ms=6500) {
   const abort=new AbortController()
   const timer=setTimeout(()=>abort.abort(),ms)
   try{
     const r=await send(url,{headers,signal:abort.signal,redirect:'manual'})
     return {status:r.status, data:r.ok?await r.json() as Obj:null}
   }catch{return {status:503,data:null}}
   finally{clearTimeout(timer)}
 }
 const lookup=createOverseasLookup(load,scope)
 return async function offersRequest(request:Request){
  const q=new URL(request.url).searchParams.get('q')||''
  const result=await lookup(q)
  if(!result)return Response.json({error:'상품명 또는 바코드를 입력해 주세요.'},{status:400,headers:{'Cache-Control':'private, no-store'}})
  return Response.json(result,{headers:{'Cache-Control':'private, no-store'}})
 }
}
