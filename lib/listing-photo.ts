import {footwearImageOK} from './footwear.ts'
import {officialPackPhoto} from './mart.ts'
import {allowedPhoto} from './finder.ts'
import {optionText} from './coupang.ts'
import {decodeText} from './live.ts'
import {isISBN} from './special.ts'
import type {ProductGroup} from './product-search.ts'

function catalogAsset(src:unknown){
 if(typeof src!=='string'||src.length>360||/\s/.test(src))return
 // Some cards contain the original file, not a resized thumbnail. Preserve
 // the observed URL but compare just the asset path across both host types.
 // Only recognize the static vendor inventory and retail export layouts.
 const original=src.match(/^https:\/\/image[1-9]?\.coupangcdn\.com\/image\/((?:vendor_inventory\/[a-f0-9]{4}\/[a-f0-9]{60}|retail\/images\/(?:\d{12,18}-|20\d\d\/(?:0[1-9]|1[0-2])\/(?:0[1-9]|[12]\d|3[01])\/(?:[01]?\d|2[0-3])\/[0-5]?\d\/)[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\.(?:jpe?g|png|webp))$/)
 if(original)return original[1]
 if(!allowedPhoto(src))return
 const thumb=src.match(/^https:\/\/thumbnail\.coupangcdn\.com\/thumbnails\/remote\/(\d{2,4})x(\d{2,4})[a-z0-9]*\/image\/(.+)$/i)
 if(!thumb||Number(thumb[1])<48||Number(thumb[2])<48)return
 const file=thumb[3]
 if(/^(?:vendor_inventory|retail|product|rs_quotation_api|\d+_amir_coupang_\w+)(?:\/[\w-]+)*\/[a-f0-9][a-f0-9-]{15,}(?:_[\w-]+)?\.(?:jpg|jpeg|png|webp)$/i.test(file))return file
 const isbn=file.match(/^retail-product-api\/[A-Z]\d{8}\/[1-9]\d{6,11}\/[1-9]\d{6,11}\/main\/(97[89]\d{10})_L\.jpg$/)?.[1]
 if(isbn&&isISBN(isbn))return file
}
export const isCoupangAsset=(src:unknown):src is string=>!!catalogAsset(src)
// 10x10's static basic image names encode the actual item ID, including
// leading zeroes and occasionally a numeric revision. Never derive a URL
// from an ID: both the URL and revision must be observed on the source.
export function tenPhotoID(src:unknown){
 if(typeof src!=='string'||src.length>150)return ''
 const match=src.match(/^https:\/\/webimage\.10x10\.co\.kr\/image\/basic\/(\d{1,6})\/B(\d{9,10})(?:-\d{1,3})?\.(?:jpe?g|png)$/)
 if(!match)return ''
 const id=String(Number(match[2]))
 return /^[1-9]\d{4,9}$/.test(id)&&match[1]===id.slice(0,-4)&&id.padStart(9,'0')===match[2]?id:''
}
function brandPhoto(src:unknown){
 if(typeof src!=='string'||src.length>420||src.includes('..'))return ''
 if(footwearImageOK(src))return '나이키 코리아'
 if(/^https:\/\/razerstore\.co\.kr\/web\/product\/big\/\d{6}\/[0-9a-f]{32}\.jpg$/.test(src))return '레이저스토어'
 if(/^https:\/\/www\.logitech-gamingstore\.com\/upload\/shopproduct\/options\/opt_\d+_\d{13}\.png$/.test(src))return '로지텍 게이밍 스토어'
 return ''
}
const yesPhotoID=(src:unknown)=>typeof src==='string'?src.match(/^https:\/\/image\.yes24\.com\/goods\/([1-9]\d{4,11})\/(?:xl|L)$/)?.[1]:undefined
// Domeggook stores a random asset key twice. It is not the numeric product ID.
// Never infer a URL, accept placeholders, or carry other query parameters.
export function domePhotoAsset(src:unknown){
 if(typeof src!=='string'||src.length>200)return
 return src.match(/^https:\/\/cdn1\.domeggook\.com\/\/upload\/item\/20\d{2}\/(?:0[1-9]|1[0-2])\/(?:0[1-9]|[12]\d|3[01])\/([A-F0-9]{32})\/\1_(?:stt_330\.png|img_330)\?hash=[a-f0-9]{32}$/)?.[1]
}
export const isCatalogPhoto=(src:unknown):src is string=>!!yesPhotoID(src)||!!catalogAsset(src)||!!tenPhotoID(src)||officialPackPhoto(src)||!!brandPhoto(src)||!!domePhotoAsset(src)

// A price check can reveal that the chosen GoodBuy detail advertises a
// different picture. Compare the asset without sizes, and never substitute
// a photo from the detail's recommendations or a neighbouring option.
export function matchesDetailPhoto(html:string,src?:string){
 const card=catalogAsset(src)
 if(!card)return false
 if(!html.includes('class="detail-img"'))return true
 const hero=html.match(/<div class="detail-img"><img src="([^"]{1,360})" alt="([^"<>]{1,320})"(?: referrerPolicy="no-referrer")?(?: decoding="async")?(?: fetchpriority="high")?\s*\/?><\/div>/i)
 const name=html.match(/<h1>([^<]{1,180})(?:<span class="h1-option">|<\/h1>)/)?.[1]
 return !!hero&&!!name&&html.split('class="detail-img"').length===2&&
   decodeText(hero[2]).startsWith(decodeText(name)+' 쿠팡 ')&&catalogAsset(hero[1])===card
}

// Multiple unlocked handset listings may deliberately point to one packshot
// for the same finish. Each storage SKU must supply its OWN picture; a missing
// thumbnail must never inherit an image from another capacity. Keep any
// conflicting generation, finish or hardware code out of this exception.
function handsetFamily(base:string){
 const model=base.normalize('NFKC').toLowerCase().replace(/갤럭시/g,'galaxy').replace(/아이폰/g,'iphone')
   .replace(/(fold|flip) (?=\d)/g,'$1')
 const parsed=model.match(/^((?:삼성전자 galaxy (?:[sa]\d{2}(?:\+| plus| fe| ultra| edge)?|z (?:fold|flip)\d{1,2}(?: ultra)?)|apple iphone \d{1,2}(?: pro max| pro| plus| mini| air|e)?) 자급제)(?: (sm-[a-z]\d{3}[a-z]))?$/)
 if(!parsed||parsed[2]&&model.startsWith('apple '))return
 return {model:parsed[1],hardware:parsed[2]}
}
function handset(base:string,title:string){
 const family=handsetFamily(base)
 if(!family||!title.startsWith(base+' '))return
 const parts=title.slice(base.length+1).split(' × ')
 const storage=/^(?:64GB|128GB|256GB|512GB|1TB|2TB)$/i
 if(parts.length!==2||parts.filter(p=>storage.test(p)).length!==1)return
 // Keep shade and material modifiers. A light blue listing and a blue
 // listing cannot corroborate each other, even with the same stock photo.
 const [capacity,shade]=storage.test(parts[0])?parts:[parts[1],parts[0]]
 const color=shade.toLowerCase()
 if(!/^[가-힣a-z]{2,18}(?: [가-힣a-z]{1,10}){0,2}$/.test(color))return
 const finish=color.replace(/ /g,'').replace('그래파이트','그라파이트').replace('쉐도우','섀도우')
 if(!/^(?:(?:티타늄)?(?:어썸|딥|아이스|라이트|제트|코스믹|스카이|미스트)?(?:블랙|화이트|버건디|실버|글레이셔|크림|그린|그레이|블루|핑크|옐로우|라벤더|퍼플|네이비|레드|민트|골드|그라파이트|차콜|세이지|오렌지|베이지|바이올렛)|(?:블루|블랙|화이트|내추럴)티타늄|바이올렛섀도우|black|white|blue|gray|green|silver|red|gold|pink|navy|purple|graphite|charcoal|lavender|cream|beige|sage)$/i.test(finish))return
 return {...family,finish,storage:capacity,color:shade}
}

// A merchant may split the retail part number at the slash *inside* KH/A.
// Rejoin only when the complete, independently printed product field agrees
// exactly, including colour, capacity, part number and certified model.
function handsetSpec(spec:string,base:string,title:string,field:string,model:string){
 const device=handset(base,title)
 if(!device?.model.startsWith('apple iphone '))return false
 const item=spec.match(/<dt>품목<\/dt><dd>([^<]{1,180})<\/dd>/)?.[1]
 const prefix=base+' '+device.storage+' '+device.color+' ('
 const hardware=model.match(/^A\) *\/ *모델명 *: *(A\d{4})$/)?.[1]
 if(!item?.startsWith(prefix)||!/^M[A-Z0-9]{4}KH$/.test(item.slice(prefix.length))||
    field!==item+'/'+model||!hardware||spec.split('<dt>KC 인증정보</dt>').length!==2)return false
 const cert='R-C-APA-'+hardware
 return spec.includes('<dt>KC 인증</dt><dd>'+cert+'</dd>')&&
   spec.includes('<dt>KC 인증정보</dt><dd>유/KC마크, '+cert+'</dd>')
}

const finish=/^[가-힣]{0,6}(?:화이트|블랙|레드|실버|그레이|블루|핑크|그린|옐로우|네이비|퍼플|베이지|크림)$/
// The selected SKU must appear once as the active choice. A sibling
// advertising the same option (or linking to this ID) is not corroboration.
function uniqueChoice(html:string,id:string,option:string){
 if(html.split('class="opt-table"').length!==2||html.split('class="opt-current"').length!==2)return false
 const table=html.match(/<table class="opt-table">([\s\S]{1,60000}?)<\/table>/)?.[1]
 const current=table?.match(/<tr class="opt-current" aria-current="true"><td><span class="opt-name">([^<>]{1,280})<\/span>/)
 if(!table||!current||optionText(current[1])!==option)return false
 const others=[...table.matchAll(/<a class="opt-name" href="\/product\/([1-9]\d{0,10})">([^<>]{1,280})<\/a>/g)]
 return others.length>0&&table.split('class="opt-name"').length===others.length+2&&
   others.every(([,peer,name])=>peer!==id&&optionText(name)!==option)
}

// One short-lived index for the directory and keyword replies of a single
// lookup. Observe other options before filtering so a shared photo cannot
// become "unique" just because the other colour/model was filtered out.
export function listingPhotoIndex(){
 const byId=new Map<string,{title:string;base:string;src:string;asset:string}|null>()
 const owners=new Map<string,Set<string>>()
 function observe(id:string,card:string,base:string,title:string){
   // GoodBuy uses a single leading product thumbnail with the base name
   // as alt text. Do not infer a photo from badges, ads or neighbouring rows.
   const match=card.match(/^\s*<div class="thumb">\s*<img src="([^"]{1,360})" alt="([^"<>]{1,360})"(?: loading="lazy")?(?: referrerPolicy="no-referrer")?\s*\/?>/i)
   const [,src,alt]=match||[]
   const asset=catalogAsset(src)
   if(!asset){
     byId.set(id,null)
     return
   }
   // Ignore CDN resize parameters when checking reuse across product IDs.
   const ids=owners.get(asset)??new Set<string>()
   ids.add(id)
   owners.set(asset,ids)
   const existing=byId.get(id)
   if(existing===null||existing&&(existing.title!==title||existing.base!==base||existing.asset!==asset)||
      !title||decodeText(alt)!==base||(card.match(/<img\b/gi)||[]).length!==1||
      (card.match(/class="name"/g)||[]).length!==1){
     byId.set(id,null)
     return
   }
   byId.set(id,{title,base,src,asset})
 }
 function get(id:string,title:string){
   const row=byId.get(id)
   if(!row||row.title!==title)return
   const peers=owners.get(row.asset)
   if(!peers||peers.size>16)return
   if(peers.size===1)return row.src
   const phone=handset(row.base,title)
   if(!phone)return
   const codes=new Set<string>()
   for(const owner of peers){
     const other=byId.get(owner)
     if(!other)return
     // A bare parent never receives a picture from this branch. Only allow
     // it to coexist with named SKUs under the exact same family heading.
     const peer=other.title===other.base?handsetFamily(other.base):handset(other.base,other.title)
     if(!peer||peer.model!==phone.model||'finish' in peer&&peer.finish!==phone.finish)return
     if(peer.hardware)codes.add(peer.hardware)
   }
   if(codes.size<=1)return row.src
 }
 // An exact, canonical merchant listing URL and a single seller SKU
 // corroborate the selected page's own photo, never a comparable price.
 function merchantImage(id:string,base:string,asset:string,html:string,verifyBuy=false,variant=false){
   let verified=false,page=false,crumb=false
   const url='https://goodbuy.im/product/'+id
   for(const [,raw] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)){
     try{
       const item=JSON.parse(raw)
       // A family canonical is deliberately shared between colours. In that
       // case both the page identity and last breadcrumb must independently
       // repeat the exact selected listing, in addition to the offer and SKU.
       if(variant&&item?.['@type']==='WebPage'){
         if(page||item['@id']!==url+'#webpage'||item.url!==url||item.name!==base+' 쿠팡 가격 추적')return false
         page=true
       }
       if(variant&&item?.['@type']==='BreadcrumbList'){
         const last=Array.isArray(item.itemListElement)&&item.itemListElement.at(-1)
         if(crumb||last?.['@type']!=='ListItem'||last.item!==url||last.name!==base)return false
         crumb=true
       }
       if(item?.['@type']!=='Product')continue
       const offers=item.offers?.offers
       if(verified||item.name!==base||item.offers?.url!==url||
          !Array.isArray(item.image)||item.image.length!==1||catalogAsset(item.image[0])!==asset||
          typeof item.sku!=='string'||!/^[1-9]\d{4,13}$/.test(item.sku)||item.sku!==item.productID||
          !Array.isArray(offers)||offers.length!==1||offers[0]?.seller?.name!=='쿠팡'||
          typeof offers[0]?.url!=='string'||offers[0].url.match(/^https:\/\/www\.coupang\.com\/vp\/products\/([1-9]\d{4,13})\?vendorItemId=[1-9]\d{4,14}$/)?.[1]!==item.sku)return false
       if(verifyBuy&&(html.split('class="buy-btn"').length!==2||
          !html.includes('<a class="buy-btn" href="/api/go?u='+encodeURIComponent(offers[0].url)+'"')))return false
       verified=true
     }catch{return false}
   }
   return verified&&(!variant||page&&crumb)
 }
 // The price verifier requires a single certified model. A listing can still
 // identify its own *photo* when the selected model is printed twice, or a
 // second regulatory code is also listed. Never promote a price, recover a
 // photo across SKUs, or take a different option's hero.
 function ownPortrait(id:string,title:string,html:string,reason?:string){
   const row=byId.get(id)
   if(!row||row.title!==title||html.length>4500000||owners.get(row.asset)?.size!==1||
      html.split('<h1>').length!==2||html.split('rel="canonical"').length!==2)return
   const canonical=html.match(/<link rel="canonical" href="https:\/\/goodbuy\.im\/product\/([1-9]\d{0,10})"\/>/)?.[1]
   if(!canonical)return
   const heading=html.match(/<h1>([^<]{1,180})(?:<span class="h1-option">([\s\S]{1,280}?)<\/span>)?<\/h1>/)
   if(!heading||decodeText(heading[1])!==row.base)return
   const option=title===row.base?'':title.slice(row.base.length+1)
   const named=optionText(heading[2]||'')
   const choice=html.match(/<div class="detail-option">옵션:\s*([\s\S]{1,280}?)<\/div>/)
   if((option&&title!==row.base+' '+option)||html.split('class="detail-option"').length!==(option?2:1)||
      optionText(choice?.[1]||'')!==option)return
   const hero=html.match(/<div class="detail-img"><img src="([^"<>]{1,360})"/)?.[1]
   const asset=catalogAsset(hero)
   const variant=canonical!==id
   const active=!!option&&asset===row.asset&&uniqueChoice(html,id,option)
   if(variant&&(!active||
      !html.includes('<meta property="og:url" content="https://goodbuy.im/product/'+canonical+'"/>')))return
   if(!asset||!matchesDetailPhoto(html,hero)||!merchantImage(id,row.base,asset,html,true,variant))return
   const code=/^(?=.{5,24}$)(?=.*[A-Z])(?=.*\d)[A-Z0-9-]+$/
   // Some headings omit the repeated model in the right-hand option label.
   if(reason==='목록과 상세의 상품명·옵션 불일치'&&!named&&code.test(option)&&asset===row.asset&&
      row.base.split(' ').filter(s=>code.test(s)).join(' ')===option&&!html.includes('class="spec-list"')&&
      !html.includes('class="opt-table"'))return row.src
   // The heading sometimes includes the chosen colour as a word in the
   // product name and omits only the redundant trailing option span.
   if(reason==='목록과 상세의 상품명·옵션 불일치'&&!named&&active&&finish.test(option)&&
      !/선택|랜덤|혼합|변경|또는|[+/]/.test(row.base)&&row.base.split(' ').filter(w=>finish.test(w)).join(' ')===option&&
      row.base.split(' ').filter(w=>code.test(w)).length===1&&!html.includes('class="spec-list"'))return row.src
   if(named!==option||html.split('class="spec-list"').length!==2)return
   const spec=html.match(/<dl class="spec-list">([\s\S]{1,16000}?)<\/dl>/)?.[1]
   if(!spec||spec.split('<dt>모델명</dt>').length!==2||spec.split('<dt>품명 및 모델명</dt>').length!==2)return
   const model=spec.match(/<dt>모델명<\/dt><dd>([^<]{1,150})<\/dd>/)?.[1]
   const field=spec.match(/<dt>품명 및 모델명<\/dt><dd>([^<]{1,250})<\/dd>/)?.[1]
   if(!model||!field)return
   if(reason==='규격표에 복수 모델 표기'&&active&&spec.split('<dt>품목</dt>').length===2&&spec.split('<dt>KC 인증</dt>').length===2){
     if(handsetSpec(spec,row.base,title,field,model))return row.src
     // A base unit sold with its dock/receiver can identify two distinct
     // certified components. Both ordered codes must be present in the
     // selected option and disclosures, never treated as alternatives.
     const pair=model.match(/^본(?:품|체)\s*:\s*([A-Z0-9-]+)\s*\+\s*(?:충전독|충전기|수신기|송신기|거치대|도크)\s*:\s*([A-Z0-9-]+)$/)
     const item=spec.match(/<dt>품목<\/dt><dd>([가-힣 ]{2,30})<\/dd>/)?.[1]
     const cert=spec.match(/<dt>KC 인증<\/dt><dd>([^<]{1,240})<\/dd>/)?.[1]?.split(/,\s*/)
     const parts=option.split(' × ')
     if(pair&&code.test(pair[1])&&code.test(pair[2])&&pair[1]!==pair[2]&&item&&
        field===item+' / '+model&&parts.length===2&&/^(?:블랙|화이트|그레이|실버|크림|베이지|핑크|블루|레드)$/.test(parts[0])&&
        parts[1]===pair[1]+'+'+pair[2]&&[pair[1],pair[2]].every(m=>cert?.some(v=>v.match(/^R-R-[A-Z0-9]{3}-([A-Z0-9-]+)$/)?.[1]===m)))return row.src
   }
   // Full retail name, slash, independent regulatory code. Only the exact
   // default listing with an explicit active row qualifies.
   if(!option&&reason==='선택 모델과 상품 규격 불일치'&&asset===row.asset&&code.test(model)&&
      field===row.base+' / '+model&&row.base.split(' ').filter(s=>/^[A-Z]+\d{2,5}$/.test(s)).length===1&&
      html.split('class="opt-table"').length===2&&html.split('class="opt-current"').length===2){
     const table=html.match(/<table class="opt-table">([\s\S]{1,60000}?)<\/table>/)?.[1]
     if(table?.includes('<tr class="opt-current" aria-current="true"><td><span class="opt-name">기본 옵션</span>')&&
        table.split('class="opt-name"').length===table.split('>기본 옵션<').length)return row.src
   }
   if(!option||html.includes('class="opt-table"'))return
   const parts=option.split(' ')
   if(parts.length!==2||!/^[가-힣]{2,10}$/.test(parts[0])||/참조|선택|옵션|랜덤|혼합|색상|미정/.test(parts[0])||!code.test(parts[1]))return
   const printed=field.split(/\s*\/\s*/)
   if(printed.length!==2||printed[1]!==model||/\d/.test(printed[0]))return
   const models=model.split(', ')
   if(!models.every(m=>code.test(m))||!models.includes(parts[1])||new Set(models).size!==models.length)return
   if(reason==='규격표에 복수 모델 표기'&&models.length>1&&asset===row.asset)return row.src
   // A changed hero needs two exact single-model disclosures, even when
   // the price was stale. Never use an asset linked to another card.
   if((!reason||reason==='이전 확인가')&&models.length===1&&asset!==row.asset&&!owners.has(asset))return hero
 }
 // A detail page without an option table may share its image with a
 // generic family tile. Require an explicit, model-bearing selection both
 // in the heading and in the purchase block, and a single merchant SKU.
 // This evidence never certifies the purchase terms or the family tile.
 function selectedPhoto(id:string,title:string,html:string){
   const row=byId.get(id)
   if(!row||row.title!==title||row.base===title||html.length>4500000||
      !/^[1-9]\d{0,10}$/.test(id)||html.includes('class="opt-table"'))return
   const ids=owners.get(row.asset)
   if(!ids||ids.size<2)return
   for(const owner of ids){
     const peer=byId.get(owner)
     if(peer?.base!==row.base||peer.title!==row.base&&peer.title!==title)return
   }
   const heading=html.match(/<h1>([^<]{1,180})<span class="h1-option">([\s\S]{1,280}?)<\/span><\/h1>/)
   const option=html.match(/<div class="detail-option">옵션:\s*([\s\S]{1,280}?)<\/div>/)
   if(!heading||!option||html.split('<h1>').length!==2||html.split('class="detail-option"').length!==2||
      decodeText(heading[1])!==row.base||!html.includes('class="detail-img"')||!matchesDetailPhoto(html,row.src))return
   const selected=optionText(heading[2])
   if(row.base+' '+selected!==title||optionText(option[1])!==selected||
      !selected.split(/\s+/).some(s=>/^[A-Z][A-Z0-9-]{4,24}$/.test(s)&&/\d{2}/.test(s)))return
   if(merchantImage(id,row.base,row.asset,html))return row.src
 }
 // A verified detail can disambiguate a named option sharing its picture
 // with a generic parent. Never put it on that parent, a different model,
 // multiple named options or an unrelated listing sharing a stock image.
 function confirmed(id:string,title:string,html:string){
   const row=byId.get(id)
   if(!row||row.title!==title||row.title===row.base||html.length>4500000||
      !html.includes('class="detail-img"')||!matchesDetailPhoto(html,row.src))return
   const heading=html.match(/<h1>([^<]{1,180})<span class="h1-option">([\s\S]{1,280}?)<\/span><\/h1>/)
   if(!heading||decodeText(heading[1])!==row.base)return
   const selected=optionText(heading[2])
   if(!selected||selected==='기본 옵션'||row.base+' '+selected!==title)return
   const table=html.match(/<table class="opt-table">([\s\S]{1,60000}?)<\/table>/)?.[1]
   if(!table||html.split('class="opt-table"').length!==2||table.split('class="opt-current"').length!==2)return
   const active=table.match(/<tr class="opt-current" aria-current="true"><td><span class="opt-name">([^<>]{1,280})<\/span>/)
   if(!active||optionText(active[1])!==selected)return
   const linked=[...table.matchAll(/<a class="opt-name" href="\/product\/([1-9]\d{0,10})">([^<>]{1,280})<\/a>/g)]
   const ids=owners.get(row.asset)
   if(!ids||ids.size<2)return
   for(const other of ids){
     if(other===id)continue
     const same=linked.filter(link=>link[1]===other)
     if(byId.get(other)?.title!==row.base||same.length!==1||optionText(same[0][2])!=='기본 옵션')return
   }
   let matched=false
   for(const [,raw] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)){
     try{
       const item=JSON.parse(raw)
       if(item?.['@type']!=='Product')continue
       if(matched||item.name!==row.base||item.offers?.url!=='https://goodbuy.im/product/'+id||
          !Array.isArray(item.image)||item.image.length!==1||catalogAsset(item.image[0])!==row.asset)return
       matched=true
     }catch{return}
   }
   if(matched)return row.src
 }
 // Some suppliers collapse photos for distinct default listings. Restore
 // the selected page's own main photo only, independently of price evidence.
 // Require all linked owners to name the exact same unqualified product.
 function defaultPhoto(id:string,title:string,html:string){
   const row=byId.get(id)
   if(!row||row.base!==title||row.title!==title||html.length>4500000)return
   const header=html.match(/<h1>([^<]{1,180})<\/h1>/)
   if(!header||html.split('<h1>').length!==2||decodeText(header[1])!==title)return
   const hero=html.match(/<div class="detail-img"><img src="([^"<>]{1,360})"/)?.[1]
   const asset=catalogAsset(hero)
   if(!asset||!matchesDetailPhoto(html,hero))return
   const table=html.match(/<table class="opt-table">([\s\S]{1,60000}?)<\/table>/)?.[1]
   if(!table||html.split('class="opt-table"').length!==2||table.split('class="opt-current"').length!==2||
     !table.includes('<tr class="opt-current" aria-current="true"><td><span class="opt-name">기본 옵션</span>'))return
   const links=[...table.matchAll(/<a class="opt-name" href="\/product\/([1-9]\d{0,10})">([^<]{1,180})<\/a>/g)]
   if(!links.length||table.split('class="opt-name"').length!==links.length+2||
     links.some(([,s])=>s===id)||new Set(links.map(([,s])=>s)).size!==links.length)return
   const same=owners.get(row.asset)
   if(!same||same.size<2)return
   for(const other of new Set([...same,...owners.get(asset)||[]])){
     const peer=byId.get(other)
     if(peer?.title!==title||peer.base!==title||
       other!==id&&!links.some(([,s,n])=>s===other&&n==='기본 옵션'))return
   }
   // An option table may include additional colours outside this search.
   // They never identify the image. Every observed owner must still be a
   // linked unqualified listing, plus card, hero and seller SKU must agree.
   if(links.some(([,s,n])=>n!=='기본 옵션'||byId.get(s)?.title!==title)){
     if(asset===row.asset&&!html.includes('class="detail-option"')&&merchantImage(id,title,asset,html))return hero
     return
   }
   let verified=false
   for(const [,raw] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)){
     try{
       const item=JSON.parse(raw)
       if(item?.['@type']!=='Product')continue
       if(verified||item.name!==title||item.offers?.url!=='https://goodbuy.im/product/'+id||
          !Array.isArray(item.image)||item.image.length!==1||item.image[0]!==hero)return
       verified=true
     }catch{return}
   }
   if(verified)return hero
 }
 return {observe,get,confirmed,defaultPhoto,selectedPhoto,ownPortrait}
}

// Pictures are display-only. No thumbnail data enters a quote, alert or purchase.
export type ListingPhoto={provider?:'농심몰'|'텐바이텐'|'예스24'|'도매꾹';id:string;title:string;quantity:number;src:string}
type SupplierRow={provider:string;seller:string;title:string;quantity:number|null;url:string}
// A repeated query may find a listing twice. Drop ambiguous pictures, not
// prices, if two cards claim one asset or a listing changed its picture.
export function supplierPhotos(rows:readonly SupplierRow[],photos?:readonly ListingPhoto[]){
 if(!Array.isArray(photos))return []
 const accepted=new Map<string,ListingPhoto>(),owners=new Map<string,string>(),bad=new Set<string>()
 const offers=new Map(rows.filter(r=>r.provider==='도매꾹'&&r.seller==='도매꾹').map(r=>[r.url,r]))
 for(const p of photos){
   if(p?.provider!=='도매꾹'||typeof p.id!=='string'||!/^[1-9]\d{3,11}$/.test(p.id))continue
   const asset=domePhotoAsset(p.src)
   if(!asset)continue
   const owner=owners.get(asset)
   if(owner&&owner!==p.id){bad.add(owner);bad.add(p.id)}
   owners.set(asset,p.id)
   const row=offers.get('https://www.domeggook.com/'+p.id)
   if(!row||p.title!==row.title||p.quantity!==row.quantity)continue
   if(accepted.has(p.id)&&accepted.get(p.id)?.src!==p.src)bad.add(p.id)
   accepted.set(p.id,{provider:'도매꾹',id:p.id,title:p.title,quantity:p.quantity,src:p.src})
 }
 return [...accepted.values()].filter(p=>!bad.has(p.id))
}
const identity=(s:string)=>s.normalize('NFKC').toLowerCase().trim()
 .replace(/([가-힣])\s+(?=[가-힣])/g,'$1').replace(/([^\d.\s])\s+(?=\d+(?:\.\d+)?\s*(?:ml|kg|mg|g|l)\b)/g,'$1')
 .replace(/(\d)\s+(?=(?:ml|kg|mg|g|l)\b)/g,'$1').replace(/\s+/g,' ')

export function listingPhoto(group:ProductGroup,photos?:readonly ListingPhoto[]){
 const key=identity(group.name)
 if(group.equipment){
   const card=group.equipment.cards.find(c=>{
     if(identity(c.title)!==key&&!group.equipment?.cards.some(primary=>primary.url===c.sameOption&&identity(primary.title)===key))return false
     if(c.provider==='굿Buy')return /^https:\/\/goodbuy\.im\/product\/[1-9]\d{0,10}$/.test(c.url)&&!!catalogAsset(c.thumbnail)
     if(c.provider==='20PERCENT')return /^https:\/\/20percent\.co\.kr\/i\/[1-9]\d{4,14}$/.test(c.url)&&isCoupangAsset(c.thumbnail)
     if(c.provider&&brandPhoto(c.thumbnail)===c.provider)return true
     const id=tenPhotoID(c.thumbnail)
     return c.provider==='텐바이텐'&&!!id&&c.url==='https://www.10x10.co.kr/shopping/category_prd.asp?itemid='+id
   })
   return card?.thumbnail
 }
 if(!Array.isArray(photos))return
 if(group.deals[0]?.kind==='wholesale'){
   const offer=group.deals[0]
   return photos.find(p=>p?.provider==='도매꾹'&&typeof p.id==='string'&&/^[1-9]\d{3,11}$/.test(p.id)&&
     offer.provider==='도매꾹'&&offer.seller==='도매꾹'&&offer.url==='https://www.domeggook.com/'+p.id&&
     p.quantity===offer.quantity&&p.title===offer.title&&domePhotoAsset(p.src))?.src
 }
 const pack=photos.find(p=>p?.provider==='농심몰'&&typeof p.title==='string'&&identity(p.title)===key&&
   officialPackPhoto(p.src)&&/^[1-9]\d{1,8}$/.test(p.id)&&group.deals.some(d=>d.provider==='농심몰'&&
   d.url==='https://nongshimmall.com/product/detail.html?product_no='+p.id&&p.quantity===d.quantity))
 if(pack)return pack.src
 const gift=photos.find(p=>p?.provider==='예스24'&&p.quantity===1&&p.title===group.name&&
   p.id&&yesPhotoID(p.src)===p.id&&group.deals.some(d=>d.provider==='예스24'&&
    d.url==='https://www.yes24.com/product/goods/'+p.id&&d.quantity===1&&d.title===p.title))
 if(gift)return gift.src
 const direct=photos.find(p=>p?.provider==='텐바이텐'&&p.quantity>=1&&(p.quantity===1?p.title===group.name:group.kind==='related'&&group.deals.length===1)&&
   p.id&&tenPhotoID(p.src)===p.id&&group.deals.some(d=>d.provider==='텐바이텐'&&
    d.url==='https://www.10x10.co.kr/shopping/category_prd.asp?itemid='+p.id&&d.quantity===p.quantity&&d.title===p.title))
 if(direct)return direct.src
 const rows=photos.filter(p=>p&&typeof p.title==='string'&&identity(p.title)===key&&
   /^[1-9]\d{0,10}$/.test(p.id)&&!!catalogAsset(p.src))
 // Prefer one clearly named single option. A multipack may have a different
 // front; use it only on its own related row, never as a single pack photo.
 const singles=rows.filter(p=>p.quantity===1)
 if(group.kind==='exact'&&singles.length===1)return singles[0].src
 if(group.kind==='related'&&group.deals.length===1){
   const offer=group.deals[0]
   return rows.find(p=>offer.provider==='굿Buy'&&offer.listing===p.id&&offer.quantity===p.quantity)?.src
 }
}
