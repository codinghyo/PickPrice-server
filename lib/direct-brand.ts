import {decodeText,privateQuery,type Match} from './live.ts'
import {equipmentMatches} from './equipment.ts'

const provider='레이저몰'
const site='https://razermall.cafe24.com'
const canonical='https://razermall.kr'
type Entry={id:string;url:string;slug:string}
type Direct=Match&{sameTitle:string}
type StoreCard={title:string;url:string;provider:string;checkedAt:number;examinedAt:number;reason?:string;thumbnail?:string}
// Shopper-provided public product permalink. It locates the page only.
// Never source a price or a stock statement from its slug or a search tile.
const storePath='https://razerstore.co.kr/product/레이저코리아-razer-바이퍼-v4-pro-블랙/5251/'
const storeSeller='레이저스토어'
function postedAmount(html:string,offer:ObjectData){
 const regular=html.match(/<meta property="product:price:amount" content="([1-9]\d{0,7})"/)?.[1]
 if(!regular||html.split('property="product:price:amount"').length!==2||
   !html.includes('<meta property="product:price:currency" content="KRW"')||
   !html.includes('<span class="quantity_price">'+regular+'</span>')||
   !html.includes('(최소주문수량 1개 이상')||
   !/<a href="#none" class="btnSubmit sizeL\s*" onclick="product_submit\(1, [^"]+\)">\s*<span id="btnBuy">BUY NOW<\/span>/.test(html))return
 const amount=Number(regular),sale=offer.price
 const visible=(id:string,tag:string,value:number)=>{
   const prices=[...html.matchAll(new RegExp('<'+tag+' id="'+id+'">([^<]+)<','g'))]
   return prices.length>0&&prices.every(m=>m[1].trim()==='￦'+value.toLocaleString('en-US'))
 }
 if(typeof sale!=='number'||!Number.isSafeInteger(sale)||sale<1||sale>amount||
    !html.includes('<meta property="product:sale_price:amount" content="'+sale+'"')||
    !html.includes('<meta property="product:sale_price:currency" content="KRW"')||
    !visible('span_product_price_text','strong',amount)||
    !/class=" product_price_css xans-record-">[\s\S]{0,200}>판매가<[\s\S]{0,150}id="span_product_price_text"/.test(html))return
 // In this template the schema sale may be a lower member-only amount.
 // Require an independent, visible, non-member order price instead.
 if(sale!==amount&&(!visible('span_product_price_sale','span',sale)||
    !/class=" prd_price_sale_css xans-record-">[\s\S]{0,200}>회원가<[\s\S]{0,150}id="span_product_price_sale"[\s\S]{0,220}benefit="MG"/.test(html)))return
 for(const [key,value] of Object.entries({product_min:'1',buy_unit:'1',has_option:'F',is_soldout_icon:'F',sIsNonmemberLimit:'F',
   product_price:regular,is_selling_price:'S',add_option_name:''})){
   if(html.split('var '+key+' = ').length!==2||!html.includes("var "+key+" = '"+value+"';"))return
 }
 return amount
}
export async function brandedOptions(q:string,read:(url:string)=>Promise<string>,report:(source:string,e:unknown)=>void,
  card?:(c:StoreCard)=>void):Promise<Match[]>{
 const name='레이저코리아 RAZER 바이퍼 V4 PRO 블랙',title=name+' 무선 마우스'
 if(privateQuery(q)||!equipmentMatches(q,title)||/화이트|white|핑크|pink|에디션|edition/i.test(q))return []
 const url=new URL(storePath).href
 try{
   const html=(await read(url)).replace(/<!--[\s\S]*?-->/g,'')
   if(html.length>4500000)throw Error('format')
   const products:ObjectData[]=[]
   for(const [,raw] of html.matchAll(/<script type="application\/ld\+json">([^<]{1,250000})<\/script>/gi)){
     const value:unknown=JSON.parse(raw)
     if(obj(value)&&value['@type']==='Product')products.push(value)
   }
   const p=products[0],o=p?.offers
   if(products.length!==1||p['@id']!==storePath||p.sku!=='cafe24_webtoonshop_11_5251'||p.name!==name||
     !obj(p.brand)||p.brand.name!==storeSeller||!html.includes('<link rel="canonical" href="'+storePath+'"')||
     !html.includes('<meta property="product:productId" content="5251"')||!html.includes('<h2>'+name+'</h2>')||
     !/<meta name="keywords" content="[^"]*무선마우스/.test(html))throw Error('unverified')
   const checkedAt=Date.now()
   const photo=Array.isArray(p.image)&&typeof p.image[0]==='string'?p.image[0]:''
   const thumbnail=/^https:\/\/razerstore\.co\.kr\/web\/product\/big\/\d{6}\/[0-9a-f]{32}\.jpg$/.test(photo)&&
     html.includes('<meta property="og:image" content="'+photo+'"')?photo:undefined
   const current=obj(o)&&o['@type']==='Offer'&&o.url===storePath&&o.priceCurrency==='KRW'&&
     !p.hasVariant&&o.availability==='https://schema.org/InStock'&&
     Object.keys(o).every(k=>['@type','url','priceCurrency','price','availability'].includes(k))
   const amount=current?postedAmount(html,o):undefined
   card?.({title,url,provider:storeSeller,checkedAt,examinedAt:checkedAt,thumbnail,
     reason:amount?undefined:current?'일반 판매가·구매 조건 확인 필요':'재고·단일 옵션 미확인'})
   if(!amount){report(storeSeller,Error('unverified'));return []}
   return [{title,url,provider:storeSeller,seller:storeSeller,amount,quantity:1,shipping:null,checkedAt,
     note:'일반 판매가',evidence:{stock:'판매 옵션 재고 있음',order:'최소 주문 1 · 옵션 선택 불필요 · 비회원 주문 가능'}}]
 }catch(e){report(storeSeller,e);return []}
}
type ObjectData=Record<string,unknown>
const obj=(v:unknown):v is ObjectData=>typeof v==='object'&&v!==null&&!Array.isArray(v)
const excluded=/마우스패드|장패드|그립|스킨|보호|받침|충전|동글|리시버|번들|세트|묶음|쿠폰|제휴|회원|품절|재입고|판매중지|예약|리퍼|중고|전시|렌탈|대여|선택|증정|추가금|직구|해외|병행|무선키보드마우스|사은품|기획|체험|한정판매|세일|\d+(?:개|대|팩)|mousepad|bundle|dongle|refurbished|used|accessor|gift|[+~]/i
const aliases:Record<string,string>={
 '바이퍼':'viper','데스에더':'deathadder','오로치':'orochi','바실리스크':'basilisk','코브라':'cobra',
 '블랙위도우':'blackwidow','헌츠맨':'huntsman','크라켄':'kraken','블랙샤크':'blackshark',
 '화이트':'white','블랙':'black','그린':'green','핑크':'pink','팬텀':'phantom',
 '에디션':'edition','프로':'pro','페이커':'faker','로블록스':'roblox','헬로키티':'hellokitty',
 '마인크래프트':'minecraft','하이퍼스피드':'hyperspeed','에센셜':'essential',
 '기계식':'mechanical','미니':'mini','게이밍':'gaming','마우스':'mouse','키보드':'keyboard','헤드셋':'headset',
 '무선':'wireless','유선':'wired','블루투스':'bluetooth'
}
const tokens=new RegExp(Object.keys(aliases).join('|'),'g')
// Compare the complete printed model, generation and option. A generation
// alone never implies the base colour or a particular special edition.
function signature(name:string){
 const compact=name.normalize('NFKC').toLowerCase().replace(/[\s×‐‑–-]/g,'')
 if(!/^(레이저(?:코리아)?|razer)/.test(compact)||excluded.test(compact))return ''
 const identifier=compact.replace(/^(?:레이저(?:코리아)?|razer)/,'').replace(tokens,t=>aliases[t])
 const [local,en,...extra]=identifier.split('razer')
 const kind=local.match(/mouse|keyboard|headset/g)
 if(extra.length||kind?.length!==1||!/^[a-z0-9]+$/.test(local)||/wired.*wireless|wireless.*wired/.test(local))return ''
 const model=local.replace(/gaming|wireless|wired|bluetooth|mouse|keyboard|headset/g,'')
 if(!/[a-z]v[1-9]\d*/.test(model)||!/(?:[a-z]{2,}edition|black|white|green|pink)$/.test(model)||en!==undefined&&en!==model)return ''
 const connection=local.includes('wireless')?'wireless':local.includes('wired')?'wired':''
 return [kind[0],connection,local.includes('bluetooth')?'bt':'',model].join('|')
}
function directOffer(page:string,entry:Entry,title:string):Direct|undefined{
 const html=page.replace(/<!--[\s\S]*?-->/g,'')
 const products:ObjectData[]=[]
 for(const [,raw] of html.matchAll(/<script type="application\/ld\+json">([^<]{1,250000})<\/script>/gi)){
   const data:unknown=JSON.parse(raw)
   if(obj(data)&&data['@type']==='Product')products.push(data)
 }
 const p=products[0],o=p?.offers
 if(products.length!==1||p['@id']!==entry.url||p.sku!=='cafe24_razermall_1_'+entry.id||
    typeof p.name!=='string'||p.name.length>180||p.name.toLowerCase().replace(/\s+/g,'-')!==entry.slug||
    !signature(p.name)||signature(p.name)!==signature(title)||p.hasVariant!==undefined||
    !obj(p.brand)||p.brand.name!==provider||!obj(o)||o['@type']!=='Offer'||o.url!==entry.url||
    !obj(o.seller)||o.seller['@id']!==canonical+'/#organization'||o.priceCurrency!=='KRW'||
    o.availability!=='https://schema.org/InStock'||typeof o.price!=='number'||!Number.isSafeInteger(o.price)||o.price<=0||o.price>99999999)return
 // Fail closed when the seller changes the fixed single-price offer format.
 if(Object.keys(o).some(field=>!['@type','url','priceCurrency','price','availability','seller'].includes(field)))return
 const amount=o.price
 if(!html.includes('<link rel="canonical" href="'+entry.url+'"')||
    !html.includes('<title>'+p.name+' - '+provider+'</title>')||
    !html.includes('<span class="df-prs__name-size">'+p.name+'</span>')||
    !/<a [^>]*class="df-prd-action-item df-prd-action-item_buy\s*">\s*<span id="btnBuy" class="df-lang-prd-action_buy">바로구매<\/span>/.test(html))return
 for(const [key,value] of Object.entries({product_min:'1',buy_unit:'1',has_option:'F',is_soldout_icon:'F',sIsNonmemberLimit:'F',
   product_price:String(amount),product_name:p.name,is_selling_price:'S',add_option_name:''})){
   if(html.split('var '+key+' = ').length!==2||!html.includes("var "+key+" = '"+value+"';"))return
 }
 for(const [key,value] of Object.entries({productId:entry.id,'price:amount':amount,'sale_price:amount':amount,'price:currency':'KRW','sale_price:currency':'KRW'})){
   if(!html.includes('<meta property="product:'+key+'" content="'+value+'"'))return
 }
 const fields=new Map<string,string>()
 for(const [,label,raw] of html.matchAll(/<tr class="[^"]{1,70}_css\s+xans-record-">\s*<th scope="row">([^<]{1,30})<\/th>\s*<td>([\s\S]{1,2400}?)<\/td>/g)){
   if(fields.has(label)||!['상품명','판매가','브랜드','제조사','배송비','적립금'].includes(label))return
   fields.set(label,decodeText(raw.replace(/<[^>]+>/g,'')))
 }
 if(fields.get('상품명')!==p.name||fields.get('판매가')!==amount.toLocaleString('ko-KR')+'원'||
   fields.get('브랜드')!=='RAZER'||fields.get('제조사')!=='RAZER')return
 return {seller:provider,provider,title,sameTitle:p.name,amount,quantity:1,shipping:null,checkedAt:Date.now(),
   url:site+'/product/detail.html?product_no='+entry.id,evidence:{stock:'판매 옵션 재고 있음',order:'최소 주문 1 · 옵션 선택 불필요 · 비회원 주문 가능'}}
}

// Neither the search term nor a product name is sent to the store. Look up
// IDs exclusively through the public store sitemap and follow at most two.
export async function directBrand(titles:readonly string[],read:(url:string)=>Promise<string>,report:(source:string,e:unknown)=>void):Promise<Direct[]>{
 const wanted=new Map<string,string|null>(),products=new Map<string,Entry|null>(),ids=new Set<string>()
 for(const title of titles){
   if(typeof title!=='string'||privateQuery(title))continue
   const key=signature(title)
   if(key)wanted.set(key,wanted.has(key)?null:title)
 }
 if(![...wanted.values()].some(Boolean))return []
 const rows:Direct[]=[]
 try{
   const xml=await read(site+'/sitemap.xml')
   if(xml.length>4500000||!xml.includes('<urlset')||!xml.includes('<loc>'+canonical+'/product/'))throw Error('format')
   for(const [,url,slug,id] of xml.matchAll(/<loc>(https:\/\/razermall\.kr\/product\/([가-힣a-z0-9-]{4,180})\/([1-9]\d{0,7})\/)<\/loc>/g)){
     if(ids.has(id))throw Error('format')
     ids.add(id)
     const key=signature(slug)
     if(key&&wanted.get(key))products.set(key,products.has(key)?null:{id,url,slug})
   }
   for(const [key,item] of [...products].slice(0,2)){
     if(!item)continue
     const page=await read(site+'/product/detail.html?product_no='+item.id)
     if(page.length>4500000)throw Error('format')
     const row=directOffer(page,item,wanted.get(key)!)
     if(row)rows.push(row)
   }
   if(products.size&&!rows.length)report(provider,Error('unverified'))
 }catch(e){report(provider,e)}
 return rows
}
