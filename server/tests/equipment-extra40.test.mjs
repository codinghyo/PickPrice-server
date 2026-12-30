import test from 'node:test'
import assert from 'node:assert/strict'
import {equipmentExtra} from '../../lib/equipment-extra.ts'

// Deliberately synthetic fixtures. No prices or product IDs are compiled
// into the app. Successful cases require the independent product page.
const title='테스트 안마의자 TEST-5612 그레이'
const shop='https://www.10x10.co.kr/shopping/category_prd.asp?itemid='
const affiliate='https://20percent.co.kr/i/'
const block=o=>'<script type="application/ld+json">'+JSON.stringify(o)+'</script>'
function list(name=title,n=1){
 return '<title>텐바이텐</title>'+block({'@type':'ItemList',itemListElement:Array.from({length:n},(_,i)=>({
    '@type':'ListItem',name,url:shop+(20000+i),price:'2'
 }))})
}
function detail(name=title,id='20000',ten=true){
 const url=(ten?shop:affiliate)+id
 const record={'@type':'Product',name,sku:id,url,productID:'10x10:'+id,
   offers:{'@type':'Offer',price:'675000',priceCurrency:'KRW',itemCondition:'https://schema.org/NewCondition',availability:'https://schema.org/InStock',url}}
 return block(record)
}
function store(name=title,id='20000'){
 return detail(name,id)+'<title>'+name+' | 텐바이텐</title>'+
 '<dl><dt>판매가</dt><dd><strong>675,000원</strong></dd></dl><div>월 5,000원 할부 시</div>'+
 '<dt>주문수량</dt><dd><script>$("#itemea").numSpinner({min:1,max:100,step:1,value:1});</script></dd>'+
 '<span>상품코드 '+id+'</span><a>바로구매</a>'
}
function partner(t=Date.now()-3600000){
 const local=new Date(t+9*3600000)
 const time=(local.getUTCMonth()+1)+'월 '+local.getUTCDate()+'일 '+local.getUTCHours()+'시'
 return detail(title,'30000',false)+'<meta name="description" content="지금 675,000원('+time+' 확인)">'+
  '<h1>'+title+'</h1><p class="sum">가격은 '+time+' 확인 기준 675,000원입니다.</p><div class="pr">675,000원</div><p>확인 가격</p>'
}
const partnerList='<title>20PERCENT</title><a class="item" href="/i/30000"><span class="nm">'+title+'</span><span class="pr">123원</span></a>'
async function run(html,{query='안마 의자',sale=list(),directory='',alternative='',focus}={}){
 const calls=[],cards=[],issues=[]
 const results=await equipmentExtra(query,async url=>{
   calls.push(url)
   if(url.includes('/search/'))return sale
   if(url.includes('/p/'))return directory
   if(url.startsWith(shop))return typeof html==='function'?html(url):html
   if(url.startsWith(affiliate))return alternative
   throw Error('unexpected URL')
 },(p,e)=>issues.push([p,e.message]),c=>cards.push(c),focus)
 return {results,calls,cards,issues}
}
test('Equipment provider prices require in-stock, matching item, metadata, KRW and full sale price',async()=>{
 const html=store()
 const {results,issues}=await run(html)
 assert.equal(results.length,1)
 assert.equal(results[0].amount,675000)
 assert.equal(results[0].seller,'텐바이텐')
 assert.equal(results[0].quantity,1)
 assert.equal(results[0].url,shop+'20000')
 assert.ok(results[0].checkedAt<=Date.now())
 assert.ok(issues.some(x=>x[0]==='20PERCENT'))
 for(const [a,b] of [['InStock','OutOfStock'],['KRW','USD'],['NewCondition','UsedCondition'],['675000','575000'],
    ['675,000원','875,000원'],['TEST-5612','TEST-5613'],['상품코드 20000','상품코드 20001'],
    ['min:1','min:4'],['바로구매','일시 품절'],['<dd><script>','<dd><select></select><script>']]){
   const rejected=await run(html.replace(a,b))
   assert.equal(rejected.results.length,0,a)
   assert.ok(rejected.issues.some(x=>x[1]==='unverified'))
   assert.equal(rejected.cards.length,1)
   assert.equal(rejected.cards[0].amount,undefined)
 }
})
test('Never turn accessories, returns, rentals, untrusted links or different models into product prices',async()=>{
 for(const suffix of [' 렌탈',' 교체용 커버',' 사은품',' 월납',' 2개',' 회원가',' 보호필름',' 중고']){
   const r=await run(store(title+suffix),{sale:list(title+suffix)})
   assert.equal(r.cards.length,0,suffix)
 }
 assert.equal((await run(store(),{query:'안마의자 TEST-5611'})).results.length,0)
 assert.equal((await run(store(),{sale:list().replace('www.10x10.co.kr','example.invalid')})).cards.length,0)
 for(const query of ['안마의자 010-1234-5678','신라면 120g','고객주소 TV','https://example.invalid']){
   assert.deepEqual((await run(store(),{query})).calls,[])
 }
})
test('Fresh 20PERCENT product detail uses the source observation time, excluding conditionals, mismatches and stale records',async()=>{
 const now=Date.now(),valid=partner(now-7200000)
 const {results}=await run('',{directory:partnerList,alternative:valid})
 assert.equal(results.length,1)
 assert.equal(results[0].amount,675000)
 assert.equal(results[0].seller,'쿠팡')
 assert.equal(results[0].provider,'20PERCENT')
 assert.equal(results[0].checkedAt,Math.floor((now-7200000)/3600000)*3600000)
 for(const alternative of [partner(now-26*3600000),partner(now+2*3600000),valid.replace('675,000원','75,000원'),valid.replace('가격은','회원전용 가격은'),valid.replace('InStock','OutOfStock'),valid.replace('30000','30001')]){
   assert.deepEqual((await run('',{directory:partnerList,alternative})).results,[])
 }
})
test('Focus validates the selected ID on the matching page and never substitutes a different product',async()=>{
 for(const focus of ['텐바이텐:20004','텐바이텐:49999','https://other.invalid']){
   const r=await run(u=>store(title,u.slice(shop.length)),{sale:list(title,5),focus})
   const present=focus==='텐바이텐:20004'
   assert.deepEqual(r.results.map(r=>r.url),present?[shop+'20004']:[])
   assert.equal(r.cards.length,present?1:0)
   assert.equal(r.calls.filter(u=>u.startsWith(shop)).length,present?1:0)
   assert.ok(!r.calls.some(u=>u.includes('49999')||u.includes('other.invalid')))
 }
})
test('Cold model families route to the existing category, but only full exact models can produce an offer',async()=>{
 for(const [query,category] of [['CMC-A7890','안마의자'],['QRSE42TEST9','냉장고'],['WN653UHD4K','TV'],['MMW-24TEST','전자레인지']]){
   const named='테스트 '+category+' '+query+' 블랙'
   const directory=partnerList.replaceAll(title,named),alternative=partner().replaceAll(title,named)
   const found=await run('',{query,directory,alternative})
   assert.ok(found.calls.includes('https://20percent.co.kr/p/'+encodeURIComponent(category)),query)
   assert.deepEqual(found.results.map(r=>r.title),[named])
   const other=await run('',{query:query+'Z',directory,alternative})
   assert.deepEqual(other.results,[])
   assert.ok(other.calls.every(url=>!url.startsWith(affiliate)))
 }
})
test('Only a public product label can seed a hint. The next standalone query must still read fresh price evidence',async()=>{
 const model='ZXQ-71388'
 const named='테스트 안마의자 '+model
 const directory=partnerList.replaceAll(title,named),alternative=partner().replaceAll(title,named)
 assert.equal((await run('',{query:model,directory,alternative})).results.length,0)
 assert.equal((await run('',{query:'안마의자',directory,alternative})).results.length,1)
 const hit=await run('',{query:model,directory,alternative})
 assert.equal(hit.results[0].amount,675000)
 assert.ok(hit.calls.includes(affiliate+'30000'))
 assert.equal((await run('',{query:model,directory,alternative:alternative.replace('InStock','OutOfStock')})).results.length,0)
 assert.equal((await run('',{query:model,directory:'20PERCENT',alternative})).results.length,0)
})

import {partnerCaution,partnerWarning} from '../../lib/partner-warning.ts'
import {equipmentGroups} from '../../lib/equipment-results.ts'
import {discoveryOffers} from '../../lib/deal-mode.ts'
test('partner price-check verdict suppresses only the flagged listing, including a residual quote',async()=>{
 const normal='<div class="judge plain"><p>평소 가격</p><div class="v v-plain"><i></i>평소 가격</div></div>'
 const alert='<div class="judge check"><p>지금 사도 될까?</p><div class="v v-check"><i></i>가격 확인 필요</div></div>'
 const input=partner()
 for(const tail of [normal,normal.replaceAll('평소 가격','평소보다 비쌈'),normal.replaceAll('평소 가격','평소보다 쌈'),'<style>.v-check{}</style>', '<!--'+alert+'-->',normal+'<section>'+alert+'</section>']){
   assert.equal(partnerCaution(input+tail),false)
   assert.equal((await run('',{directory:partnerList,alternative:input+tail})).results.length,1)
 }
 for(const html of [input+alert,input.replace('<h1>', '<div class="badge-row"><span>가격 확인 필요</span></div><h1>')]){
   const logs=[]
   const results=await equipmentExtra('안마 의자',async url=>url.includes('/p/')?partnerList:html,()=>{},()=>{},'20PERCENT:30000',(u,s)=>logs.push([u,s]))
   assert.deepEqual(results,[])
   assert.ok(logs.some(([u,s])=>u===affiliate+'30000'&&s===partnerWarning))
 }
 const {results}=await run('',{directory:partnerList,alternative:input})
 const now=Date.now()
 const one=results[0],two={...one,url:affiliate+'30001',amount:one.amount+100}
 const cards=[one,two].map(({url,provider,title},i)=>({url,provider,title,checkedAt:now,examinedAt:now,reason:i?undefined:partnerWarning}))
 const groups=(offers)=>equipmentGroups('안마의자',discoveryOffers(offers,'retail'),{cards,previous:[one]},now)
 assert.equal(groups([one]).flatMap(g=>g.deals).length,0)
 assert.equal(groups([one]).flatMap(g=>g.equipment.previous).length,0)
 assert.deepEqual(groups([one,two]).flatMap(g=>g.deals.map(d=>d.url)),[two.url])
})
