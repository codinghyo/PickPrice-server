import {createApi} from './api.ts'
import type {ApiOptions} from './config.ts'

export function runtimeOptions():ApiOptions{
 return {
  fetch:(url,init)=>globalThis.fetch(url,init),
  env:{
   DISABLE_PERSONAL_SOURCES:process.env.DISABLE_PERSONAL_SOURCES,
   KOR_DATA_FEED_ENABLED:process.env.KOR_DATA_FEED_ENABLED,
   KOR_DATA_FEED_KEY:process.env.KOR_DATA_FEED_KEY,
   SERPAPI_KEY:process.env.SERPAPI_KEY,
   SERPAPI_PRODUCT_DETAILS:process.env.SERPAPI_PRODUCT_DETAILS
  }
 }
}

// First request rather than module evaluation, so Worker bindings are ready.
let active:ReturnType<typeof createApi>|undefined
export function handleApi(request:Request){
 active??=createApi(runtimeOptions())
 return active(request)
}
