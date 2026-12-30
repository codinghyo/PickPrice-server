import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {createApi} from '../api.ts'
import {createHttpServer} from '../node-http.ts'

const ean='8801043014809'
const direct=(handler,path,method='GET')=>handler(new Request('https://pickprice.invalid'+path,{method}))

// All upstream data below is synthetic. Only the loopback listener receives real HTTP.
function fixture(){
 const calls=[]
 const api=createApi({env:{DISABLE_PERSONAL_SOURCES:'1'},fetch:async(url,init)=>{
  const host=new URL(url).hostname
  calls.push(host)
  assert.equal(init.redirect,'manual')
  if(host==='world.openfoodfacts.org')return Response.json({product:{product_name_ko:'테스트 라면'}})
  if(host==='api.frankfurter.dev')return Response.json([{base:'USD',quote:'KRW',rate:1000,date:'2025-01-01'}])
  if(host==='api.upcitemdb.com')return Response.json({code:'OK',items:[{
   ean,title:'Nongshim Shin Ramyun 120g',offers:[{
    title:'Nongshim Shin Ramyun 120g',merchant:'Walmart',domain:'walmart.com',
    link:'https://www.walmart.com/ip/test',condition:'New',price:1.23,currency:'USD',
    updated_t:Math.floor(Date.now()/1000)
   }]
  }]})
  throw Error('Unexpected mock URL')
 }})
 return {api,calls}
}

test('unknown routes, methods, malformed options and disabled sources cannot trigger upstream calls',async()=>{
 const {api,calls}=fixture()
 for(const [path,method,status] of [
  ['/api/us/internal','GET',404],['/api/prices','POST',405],['/api/us','OPTIONS',204],
  ['/api/prices?q=mouse&count=0','GET',400],['/api/prices?q=mouse&trade=unknown','GET',400],
  ['/api/offers?q=%00','GET',400],['/api/offers','HEAD',400]
 ]){
  const response=await direct(api,path,method)
  assert.equal(response.status,status,path)
  assert.match(response.headers.get('cache-control'),/no-store/)
  if(method!=='GET')assert.equal(await response.text(),'')
 }
 const value=await (await direct(api,'/api/prices/?q=mouse&trade=retail')).json()
 assert.deepEqual(value,{rows:[],sources:[],blocked:['공개 판매처']})
 assert.deepEqual(calls,[])
})

test('barcode and US routes share one upstream quota and cache, even with concurrent requests',async()=>{
 const {api,calls}=fixture()
 const [us,first,second]=await Promise.all(['/api/us?q='+ean,'/api/offers?q='+ean,'/api/offers?q='+ean]
  .map(path=>direct(api,path).then(response=>response.json())))
 assert.equal(us.status,'ok')
 assert.equal(us.offers[0].currency,'USD')
 assert.equal(first.name,'테스트 라면')
 assert.equal(first.offers[0].krw,1230)
 assert.deepEqual(first,second)
 const cached=await direct(api,'/api/offers?q='+ean)
 assert.deepEqual(await cached.json(),first)
 assert.match(cached.headers.get('cache-control'),/no-store/)
 assert.equal((await (await direct(api,'/api/us?q=coffee')).json()).status,'limit')
 assert.deepEqual(calls.sort(),['api.frankfurter.dev','api.upcitemdb.com','world.openfoodfacts.org'])
})

test('a denied provider remains blocked across both routes, without automatic retry',async()=>{
 let count=0
 const api=createApi({env:{},fetch:async()=>{count++;return new Response(null,{status:403})}})
 assert.equal((await (await direct(api,'/api/us?q=coffee')).json()).status,'blocked')
 assert.equal((await (await direct(api,'/api/offers?q=tea')).json()).status,'error')
 assert.equal(count,1)
})

test('the standalone HTTP server and the web handler agree on all three endpoints',async t=>{
 const web=fixture(),node=fixture()
 const server=createHttpServer(node.api)
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 t.after(()=>new Promise(resolve=>server.close(resolve)))
 const base='http://127.0.0.1:'+server.address().port
 for(const path of ['/api/prices?q=mouse&trade=retail','/api/offers?q='+ean,'/api/us?barcode='+ean,'/api/prices?q=mouse&count=0','/api/offers','/private']){
  const [a,b]=await Promise.all([direct(web.api,path),fetch(base+path)])
  assert.equal(a.status,b.status,path)
  for(const key of ['content-type','cache-control'])assert.equal(a.headers.get(key),b.headers.get(key))
  const [left,right]=await Promise.all([a.json(),b.json()])
  // Different processes may have different clocks.
  for(const value of [left,right]){
   if(value.checkedAt)delete value.checkedAt
   for(const offer of value.offers||[]){delete offer.observedAt;delete offer.updated}
  }
  assert.deepEqual(left,right,path)
 }
 assert.deepEqual(node.calls,web.calls)
})
