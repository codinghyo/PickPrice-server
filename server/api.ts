import {createPriceHandler} from './prices.ts'
import {createOffersHandler} from './offers.ts'
import {createUSLoader,usOffers} from '../lib/us-offers.ts'
import type {ApiOptions} from './config.ts'

const allow='GET, HEAD, OPTIONS'
const headers={'Cache-Control':'private, no-store'}

// One factory per running API, not per request. The two UPC routes share a
// loader identity, so one search cannot spend the same quota twice.
export function createApi(options:ApiOptions){
 const prices=createPriceHandler(options)
 const loadUS=createUSLoader(options.fetch)
 const offers=createOffersHandler(options.fetch,loadUS)
 const routes=new Map<string,(request:Request)=>Promise<Response>>([
  ['/api/prices',prices],
  ['/api/offers',offers],
  ['/api/us',async request=>{
   const params=new URL(request.url).searchParams
   const data=await usOffers(params.get('q')||'',params.get('barcode')||'',loadUS)
   return Response.json(data,{headers})
  }]
 ])
 return async function handle(request:Request):Promise<Response>{
  const route=routes.get(new URL(request.url).pathname.replace(/\/$/,''))
  if(!route)return Response.json({error:'Not found'},{status:404,headers})
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,Allow:allow}})
  if(request.method!=='GET'&&request.method!=='HEAD')
   return new Response(null,{status:405,headers:{...headers,Allow:allow}})
  try{
   const response=await route(request)
   if(request.method!=='HEAD')return response
   await response.body?.cancel()
   return new Response(null,{status:response.status,headers:response.headers})
  }catch{
   return Response.json({error:'Internal server error'},{status:500,headers})
  }
 }
}
