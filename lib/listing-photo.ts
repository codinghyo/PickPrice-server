import {footwearImageOK} from './footwear.ts'
import {officialPackPhoto} from './mart.ts'
import {allowedPhoto} from './finder.ts'
import {optionText} from './coupang.ts'
import {decodeText} from './live.ts'
import type {ProductGroup} from './product-search.ts'

function catalogAsset(src:unknown){
 if(typeof src!=='string'||!allowedPhoto(src))return
 const asset=src.match(/^https:\/\/thumbnail\.coupangcdn\.com\/thumbnails\/remote\/(\d{2,4})x(\d{2,4})[a-z0-9]*\/image\/((?:vendor_inventory|retail|product|rs_quotation_api|\d+_amir_coupang_\w+)(?:\/[\w-]+)*\/[a-f0-9][a-f0-9-]{15,}(?:_[\w-]+)?\.(?:jpg|jpeg|png|webp))$/i)
 if(asset&&Number(asset[1])>=48&&Number(asset[2])>=48)return asset
}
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
export const isCatalogPhoto=(src:unknown):src is string=>!!yesPhotoID(src)||!!catalogAsset(src)||!!tenPhotoID(src)||officialPackPhoto(src)||!!brandPhoto(src)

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
   decodeText(hero[2]).startsWith(decodeText(name)+' 쿠팡 ')&&catalogAsset(hero[1])?.[3]===card[3]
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
   const ids=owners.get(asset[3])??new Set<string>()
   ids.add(id)
   owners.set(asset[3],ids)
   const existing=byId.get(id)
   if(existing===null||existing&&(existing.title!==title||existing.base!==base||existing.src!==src)||
      !title||decodeText(alt)!==base||(card.match(/<img\b/gi)||[]).length!==1||
      (card.match(/class="name"/g)||[]).length!==1){
     byId.set(id,null)
     return
   }
   byId.set(id,{title,base,src,asset:asset[3]})
 }
 function get(id:string,title:string){
   const row=byId.get(id)
   return row?.title===title&&owners.get(row.asset)?.size===1?row.src:undefined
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
          !Array.isArray(item.image)||item.image.length!==1||catalogAsset(item.image[0])?.[3]!==row.asset)return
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
     links.some(([,s,n])=>s===id||n!=='기본 옵션'||byId.get(s)?.title!==title))return
   const same=owners.get(row.asset)
   if(!same||same.size<2)return
   for(const other of new Set([...same,...owners.get(asset[3])||[]])){
     if(other!==id&&!links.some(([,s])=>s===other))return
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
 return {observe,get,confirmed,defaultPhoto}
}

// Pictures are display-only. No thumbnail data enters a quote, alert or purchase.
export type ListingPhoto={provider?:'농심몰'|'텐바이텐'|'예스24';id:string;title:string;quantity:number;src:string}
const identity=(s:string)=>s.normalize('NFKC').toLowerCase().trim()
 .replace(/([가-힣])\s+(?=[가-힣])/g,'$1').replace(/([^\d.\s])\s+(?=\d+(?:\.\d+)?\s*(?:ml|kg|mg|g|l)\b)/g,'$1')
 .replace(/(\d)\s+(?=(?:ml|kg|mg|g|l)\b)/g,'$1').replace(/\s+/g,' ')

export function listingPhoto(group:ProductGroup,photos?:readonly ListingPhoto[]){
 const key=identity(group.name)
 if(group.equipment){
   const card=group.equipment.cards.find(c=>{
     if(identity(c.title)!==key&&!group.equipment?.cards.some(primary=>primary.url===c.sameOption&&identity(primary.title)===key))return false
     if(c.provider==='굿Buy')return /^https:\/\/goodbuy\.im\/product\/[1-9]\d{0,10}$/.test(c.url)&&!!catalogAsset(c.thumbnail)
     if(c.provider&&brandPhoto(c.thumbnail)===c.provider)return true
     const id=tenPhotoID(c.thumbnail)
     return c.provider==='텐바이텐'&&!!id&&c.url==='https://www.10x10.co.kr/shopping/category_prd.asp?itemid='+id
   })
   return card?.thumbnail
 }
 if(!Array.isArray(photos))return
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
