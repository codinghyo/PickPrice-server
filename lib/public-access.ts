// Shared by the browser backend and native HTTP reader. These are rules for
// automated lookups, not a block on opening a merchant's link in the browser.
// Re-check public page paths and the default User-agent before adding a source.
const disabled = new Set([
  'catalog.11st.co.kr', 'www.11st.co.kr', 'www.lotteon.com',
  'm.oliveyoung.co.kr', 'www.aladin.co.kr'
])
const rules:Record<string, RegExp> = {
  'price.enuri.com': /^\/(?:search|catalog\/\d+)$/,
  '20percent.co.kr': /^\/(?:p\/[^/]+|i\/\d+)$/,
  'goodbuy.im': /^\/(?:search|category\/[^/]+|brand\/[^/]+|product\/\d+)$/,
  'baradur.app': /^\/(?:product-list|product\/[^/]+\/[^/]+)$/,
  'oncorner.co.kr': /^\/p(?:\/\d+)?$/,
  'razerstore.co.kr': /^\/product\/레이저코리아-razer-바이퍼-v4-pro-블랙\/5251\/$/,
  'www.logitech-gamingstore.com': /^\/shop\/list\/item\/index$/,
  'www.nike.com': /^\/kr\/t\/[가-힣A-Za-z0-9-]+(?:\/[A-Z0-9]{6}-\d{3})?$/,
  'razermall.cafe24.com': /^\/(?:sitemap\.xml|product\/detail\.html)$/,
  'nongshimmall.com': /^\/(?:sitemap\.xml|product\/detail\.html)$/,
  'hanip.net': /^\/api\/agent\/v1\/(?:find_prices|compare_prices)$/,
  'www.yes24.com': /^\/(?:Product\/Search|product\/goods\/\d+)$/,
  'www.10x10.co.kr': /^\/(?:search\/renewal\/index|shopping\/category_prd)\.asp$/,
  'wacamping.co.kr': /^\/product\/[가-힣a-zA-Z0-9.-]+\/\d+\/$/
}

function hostOf(u:URL) {
  return u.hostname.toLowerCase().replace(/\.$/, '')
}

export function blockedByPolicy(error:unknown) {
  return error instanceof Error && error.message === 'public-policy'
}

const cooldown = new Map<string, {status:number; until:number}>()
const enuriWaiters = new Set<() => void>()
export function publicStatus(url:string, status:number) {
  if (status !== 403 && status !== 429) return
  const host = hostOf(new URL(url))
  const until = Date.now() + (status === 403 ? 15 : 5) * 60000
  if ((cooldown.get(host)?.until ?? 0) < until) cooldown.set(host, {status, until})
  // One refusal applies to the whole provider, including parallel products
  // already waiting for their slot in the same search.
  if (host === 'price.enuri.com') for (const resume of enuriWaiters) resume()
}

export function checkCooldown(host:string) {
  const stop = cooldown.get(host)
  if (!stop) return
  if (stop.until > Date.now()) throw Error(stop.status + ' cooldown')
  cooldown.delete(host)
}

export async function waitForEnuri(ms:number) {
  checkCooldown('price.enuri.com')
  await new Promise<void>(resolve => {
    const timer = setTimeout(resume, ms)
    function resume() {
      clearTimeout(timer)
      enuriWaiters.delete(resume)
      resolve()
    }
    enuriWaiters.add(resume)
  })
  checkCooldown('price.enuri.com')
}

let nextEnuri = 0
export async function publicAccess(url:string) {
  const u = new URL(url)
  const host = hostOf(u)
  const path = decodeURIComponent(u.pathname)
  const allowed = Object.hasOwn(rules, host) ? rules[host] : undefined
  if (u.protocol !== 'https:' || u.username || u.password || disabled.has(host) ||
      allowed && (!allowed.test(path) || /\\|(?:^|\/)\.{1,2}(?:\/|$)/.test(path)) ||
      host === 'wacamping.co.kr' && u.search ||
      host === 'hanip.net' && ['sort','q','new','line','cheaper'].some(k => u.searchParams.has(k))) {
    throw Error('public-policy')
  }
  checkCooldown(host)
  if (host !== 'price.enuri.com') return
  // Includes image/size lookups, which do not all go through market.ts.
  // Recheck the clock and cooldown after a queued call wakes up.
  const deadline = Date.now() + 2150
  while (nextEnuri > Date.now()) {
    if (nextEnuri > deadline) throw Error('429')
    await waitForEnuri(nextEnuri - Date.now())
  }
  nextEnuri = Date.now() + 1050
}
