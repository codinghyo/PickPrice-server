import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {request} from 'node:http'
import {createHttpServer} from '../node-http.ts'

async function local(t,handle){
 const server=createHttpServer(handle)
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 t.after(()=>new Promise(resolve=>{
   server.close(resolve)
   server.closeAllConnections()
 }))
 return {host:'127.0.0.1',port:server.address().port,agent:false}
}
function send(address,path,method='GET',headers={},body=''){
 return new Promise((resolve,reject)=>{
   const req=request({...address,path,method,headers},response=>{
     response.setEncoding('utf8')
     let text=''
     response.on('data',chunk=>{text+=chunk})
     response.on('error',reject)
     response.on('end',()=>resolve({status:response.statusCode,headers:response.headers,text}))
   })
   req.on('error',reject)
   req.end(body)
 })
}

test('Node adapter preserves query parameters and rate-limit response metadata',async t=>{
 let input
 const address=await local(t,async req=>{
   input=req
   return Response.json({error:'잠시 후 다시 시도해 주세요.'},{status:429,headers:{
     'Cache-Control':'no-store, private','Retry-After':'2'
   }})
 })
 const path='/api/prices?trade=retail&q='+encodeURIComponent('우산 + A&B')+'&option=1%2C2'
 const result=await send(address,path,'GET',{host:'example.invalid','x-forwarded-host':'other.invalid'})
 assert.equal(input.url,'http://127.0.0.1'+path)
 assert.equal(new URL(input.url).searchParams.get('q'),'우산 + A&B')
 assert.equal(input.headers.has('x-forwarded-host'),false)
 assert.equal(result.status,429)
 assert.equal(result.headers['cache-control'],'no-store, private')
 assert.equal(result.headers['retry-after'],'2')
 assert.match(result.headers['content-type'],/^application\/json/)
 assert.deepEqual(JSON.parse(result.text),{error:'잠시 후 다시 시도해 주세요.'})
})

test('HEAD preserves status and headers without sending the body',async t=>{
 const address=await local(t,async req=>Response.json({rows:[]},{status:200,headers:{'X-Method':req.method}}))
 const result=await send(address,'/api/us?q=sample','HEAD')
 assert.equal(result.status,200)
 assert.equal(result.headers['x-method'],'HEAD')
 assert.equal(result.text,'')
})

test('invalid targets, oversized URLs, bodies and unsupported methods do not invoke lookups',async t=>{
 let calls=0
 const address=await local(t,async()=>{calls++;return Response.json({})})
 for(const path of ['//example.invalid/api/us','http://example.invalid/api/us','/other/../api/us','/api/%2e%2E/us','/api/us#extra']){
   assert.equal((await send(address,path)).status,400,path)
 }
 assert.equal((await send(address,'/api/us?q='+'x'.repeat(8192))).status,414)
 assert.equal((await send(address,'/api/prices','GET',{'Content-Length':'1'},'a')).status,400)
 assert.equal((await send(address,'/api/prices','GET',{'Transfer-Encoding':'chunked'},'a')).status,400)
 const result=await send(address,'/api/offers','POST')
 assert.equal(result.status,405)
 assert.equal(result.text,'')
 assert.equal(result.headers.allow,'GET, HEAD, OPTIONS')
 const options=await send(address,'/api/offers','OPTIONS')
 assert.equal(options.status,204)
 assert.equal(options.headers.allow,result.headers.allow)
 assert.equal(options.text,'')
 assert.equal(calls,0)
})

test('an internal exception exposes no request details and the next request works',async t=>{
 const address=await local(t,async req=>{
   if(req.url.includes('?'))throw Error(req.url)
   return Response.json({ok:true})
 })
 const failure=await send(address,'/api/prices?q=example')
 assert.equal(failure.status,500)
 assert.deepEqual(JSON.parse(failure.text),{error:'Internal server error'})
 assert.match(failure.headers['cache-control'],/no-store/)
 assert.equal((await send(address,'/api/prices')).status,200)
})

test('closing a client connection aborts its Web request', {timeout:5000},async t=>{
 const started=Promise.withResolvers()
 const aborted=Promise.withResolvers()
 const address=await local(t,async req=>{
   req.signal.addEventListener('abort',()=>aborted.resolve(),{once:true})
   started.resolve()
   await aborted.promise
   return Response.json({ok:true})
 })
 const client=request({...address,path:'/api/offers?q=sample'})
 client.on('error',()=>{})
 client.end()
 await started.promise
 client.destroy()
 await aborted.promise
})
