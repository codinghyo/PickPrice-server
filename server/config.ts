// Only the composition root reads process.env. The API accepts a transport so
// pricing, source policies and request coalescing can run in either runtime.
export type ApiOptions = {
  fetch: (url:string, init:RequestInit) => Promise<Response>
  env: Readonly<Partial<Record<
    'DISABLE_PERSONAL_SOURCES' | 'KOR_DATA_FEED_ENABLED' | 'KOR_DATA_FEED_KEY' |
    'SERPAPI_KEY' | 'SERPAPI_PRODUCT_DETAILS', string
  >>>
}
