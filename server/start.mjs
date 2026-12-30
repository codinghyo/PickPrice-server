import {createHttpServer} from './node-http.ts'
import {createApi} from './api.ts'
import {handleApi} from './runtime.ts'

const port=process.env.PICKPRICE_PORT??'8951'
if(!/^\d{1,5}$/.test(port)||Number(port)>65535)throw Error('Invalid PICKPRICE_PORT')
const args=process.argv.slice(2)
if(args.length>1||args.length===1&&args[0]!=='--offline')throw Error('Usage: node server/start.mjs [--offline]')
const offline=args.includes('--offline')
const handler=offline?createApi({
 env:{DISABLE_PERSONAL_SOURCES:'1'},
 fetch:async()=>new Response(null,{status:503})
}):handleApi
const server=createHttpServer(handler)
server.on('error',error=>{
 console.error('PickPrice HTTP error',error.code)
 process.exitCode=1
})
server.listen(Number(port),'127.0.0.1',()=>{
 console.log('PickPrice API http://127.0.0.1:'+server.address().port+(offline?' (offline)':''))
})
function shutdown(){
 const timeout=setTimeout(()=>server.closeAllConnections(),15000)
 timeout.unref()
 server.close(()=>clearTimeout(timeout))
}
process.once('SIGINT',shutdown)
process.once('SIGTERM',shutdown)
