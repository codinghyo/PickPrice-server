import {createServer,type ServerResponse} from 'node:http'

const origin='http://127.0.0.1'
const allow='GET, HEAD, OPTIONS'
const transportHeaders=new Set([
 'connection','keep-alive','proxy-authenticate','proxy-authorization',
 'te','trailer','transfer-encoding','upgrade','content-length'
])

function reject(res:ServerResponse,status:number,error:string){
 if(res.destroyed||res.writableEnded)return
 if(res.headersSent){res.destroy();return}
 res.writeHead(status,{
   'Cache-Control':'private, no-store','Connection':'close',
   ...(status===405?{Allow:allow}:{'Content-Type':'application/json; charset=utf-8'})
 })
 res.end(status===405?undefined:JSON.stringify({error}))
}

// Only the query API crosses this boundary. No user cookies, proxy headers
// or client-supplied origins are needed to look up products.
export function createHttpServer(handle:(request:Request)=>Promise<Response>){
 return createServer({headersTimeout:10000,requestTimeout:15000},async(req,res)=>{
   const {method,url=''}=req
   if(method!=='GET'&&method!=='HEAD'&&method!=='OPTIONS')return reject(res,405,'Method not allowed')
   if(req.headers['transfer-encoding']!==undefined||Number(req.headers['content-length']??0)!==0)
     return reject(res,400,'Request body not supported')
   if(url.length>8192)return reject(res,414,'URI too long')
   const path=url.split('?',1)[0]
   if(!path.startsWith('/')||path.startsWith('//')||path.includes('\\')||url.includes('#')||
     /(?:^|\/)(?:\.|%2e){1,2}(?:\/|$)/i.test(path))return reject(res,400,'Invalid request target')
   if(method==='OPTIONS'){
     res.writeHead(204,{Allow:allow,'Cache-Control':'private, no-store'})
     res.end()
     return
   }

   const controller=new AbortController()
   res.once('close',()=>{if(!res.writableFinished)controller.abort()})
   try{
     const response=await handle(new Request(origin+url,{method,signal:controller.signal}))
     if(controller.signal.aborted||method==='HEAD')await response.body?.cancel()
     if(controller.signal.aborted)return
     // The handlers return finite JSON. Finish reading before committing the
     // status so a failed response can still return a generic JSON error.
     const body=method==='HEAD'?undefined:Buffer.from(await response.arrayBuffer())
     if(controller.signal.aborted)return
     const headers:Record<string,string>=Object.create(null)
     response.headers.forEach((value,name)=>{
       if(!transportHeaders.has(name))headers[name]=value
     })
     res.writeHead(response.status,headers)
     res.end(body)
   }catch{
     reject(res,500,'Internal server error')
   }
 })
}
