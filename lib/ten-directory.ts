import {decodeText,privateQuery} from './live.ts'
import {tenPhotoID} from './listing-photo.ts'

type Item={title:string;url:string;thumbnail?:string}
type Status='ok'|'empty'|'format'|'blocked'|'limit'
type Page={items:Item[];state:Status}
type Json=Record<string,unknown>
const object=(v:unknown):v is Json=>!!v&&typeof v==='object'&&!Array.isArray(v)
const itemID=(url:unknown)=>typeof url==='string'?url.match(/^https:\/\/www\.10x10\.co\.kr\/shopping\/category_prd\.asp\?itemid=([1-9]\d{4,9})$/)?.[1]:undefined
const clean=(value:unknown)=>typeof value==='string'?decodeText(value).normalize('NFKC').trim():''
const stopped=/판매\s*(?:종료|중지)|품절|판매\s*불가|일시\s*중단|sold\s*out/i

function unavailable(html:string):Status|undefined{
 if(typeof html!=='string'||!html||html.length>4500000)return 'format'
 if(/Too Many Requests|요청 횟수 초과|<title[^>]*>\s*429\b/i.test(html))return 'limit'
 if(/접근이 (?:제한|차단)|<title[^>]*>\s*(?:40[13]\b|Access Denied|Forbidden|Just a moment)/i.test(html))return 'blocked'
 if(!html.includes('텐바이텐')||/<title[^>]*>\s*(?:40[48]\b|5\d\d\b|Redirect)|<meta\b[^>]{0,500}\bhttp-equiv\s*=\s*["']?refresh/i.test(html))return 'format'
}

// Remove non-catalogue scripts and comments before looking for visible cards.
// A directory can publish only its first few results in structured data.
function parse(html:string,kind:string){
 const data:Json[]=[]
 const visible=html.replace(/<!--[\s\S]*?-->/g,'').replace(/<script\b([^>]*?)>([\s\S]*?)<\/script>/gi,(_,tag:string,body:string)=>{
   if(body.length<=350000&&/\stype=["']application\/ld\+json["']/i.test(tag)){
     try{
       const json:unknown=JSON.parse(body)
       if(object(json)&&json['@type']===kind)data.push(json)
     }catch{ /* malformed metadata cannot supply a listing */ }
   }
   return ''
 })
 return {data,visible}
}

function cardPhoto(card:string,title:string,id:string){
 // The real image is either the first src or a lazy data-ssr-src next
 // to the store's transparent placeholder. Never follow badge icons.
 if(card.split('data-product-media').length!==2)return
 const img=card.match(/^\s*<div class="itemImgWrap" data-product-media>\s*<img src="([^"]{1,160})" (?:data-ssr-src="([^"]{1,160})"|loading="(?:lazy|eager)"(?: fetchpriority="high")?) alt="([^"<>]{1,500})" width="215" height="215" decoding="async"\s*\/?>/)
 if(!img||clean(img[3])!==title)return
 if(img[2]&&img[1]!=='data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==')return
 const src=img[2]||img[1]
 if(tenPhotoID(src)===id)return src
}

// Returns title/image evidence only. No stock, amount or option inference.
// Link, item identity, caption and image must all belong to the same tile.
export function tenDirectory(html:string):Page{
 const rejected=unavailable(html)
 if(rejected)return {items:[],state:rejected}
 const {data,visible}=parse(html,'ItemList')
 const rows=new Map<string,Item>(),conflicts=new Set<string>(),unavailableIDs=new Set<string>()
 const seenImages=new Map<string,string|undefined>()
 let empty=false,malformed=false
 function add(url:string,id:string,title:string,thumbnail?:string){
   if(!title||privateQuery(title)||stopped.test(title)){
     if(stopped.test(title))unavailableIDs.add(id)
     else conflicts.add(id)
     return
   }
   const prior=rows.get(id)
   if(prior&&prior.title!==title){conflicts.add(id);return}
   rows.set(id,{title,url,...(thumbnail?{thumbnail}:{})})
 }
 for(const list of data){
   const entries=list.itemListElement
   if(!Array.isArray(entries)||entries.length>150){malformed=true;continue}
   if(!entries.length&&list.numberOfItems===0)empty=true
   for(const row of entries){
     if(!object(row)||row['@type']!=='ListItem'||typeof row.url!=='string'){malformed=true;continue}
     const id=itemID(row.url)
     if(!id){malformed=true;continue}
     add(row.url,id,clean(row.name))
   }
 }
 const anchors=visible.matchAll(/<a href="(\/shopping\/category_prd\.asp\?itemid=([1-9]\d{4,9}))" target="_blank" rel="opener" data-ssr-item="([1-9]\d{4,9})">([\s\S]{1,4500}?)<\/a>/g)
 for(const [,href,id,owner,card] of anchors){
   if(id!==owner||/<a\b|<template\b|<form\b/i.test(card)){conflicts.add(id);continue}
   if(/isSoldout|data-product-soldout|soldoutMark/i.test(card)){unavailableIDs.add(id);continue}
   const names=[...card.matchAll(/<h3 class="itemNm productCardTitle" data-product-title>([^<>]{1,500})<\/h3>/g)]
   if(names.length!==1){conflicts.add(id);continue}
   const title=clean(names[0][1]),photo=cardPhoto(card,title,id)
   if(seenImages.has(id)&&seenImages.get(id)!==photo)seenImages.set(id,undefined)
   else seenImages.set(id,photo)
   add(new URL(href,'https://www.10x10.co.kr').href,id,title,seenImages.get(id))
 }
 const items=[...rows].flatMap(([id,item])=>conflicts.has(id)||unavailableIDs.has(id)?[]:[item])
 if(items.length)return {items,state:'ok'}
 // Some zero-result pages only carry BreadcrumbList metadata. Require
 // independent agreement on the exact term, never just a loose '0개'.
 if(!data.length&&!/data-ssr-item|data-product-title/.test(visible)){
   const term=visible.match(/<title>([^<>]{1,200}) 추천 0개 - 디자인 편집숍 텐바이텐<\/title>/)?.[1]
   if(term&&visible.includes('<meta name="description" content="'+term+' 관련 상품 0개를 ')&&
      visible.includes('class="seo-page-title">'+term+' 검색결과</h1>'))empty=true
 }
 // An empty SPA shell, partial records, or a denied response cannot prove
 // that a query had zero matches. An explicit zero or an entirely sold-out
 // set of valid listings leaves no purchasable results from this page.
 if(!malformed&&!conflicts.size&&(unavailableIDs.size||empty||/검색\s*결과(?:가)?\s*(?:없(?:습니다|어요)|0\s*건)/.test(visible)))return {items:[],state:'empty'}
 return {items:[],state:'format'}
}

// For schema-only directories a detail page can corroborate the image.
// Keep selections with unresolved variant controls out of this fallback.
export function tenDetailPhoto(html:string,title:string,url:string):string|undefined{
 const id=itemID(url)
 if(!id||unavailable(html)||privateQuery(title))return
 const {data,visible}=parse(html,'Product')
 const product=data[0]
 if(data.length!==1||product.sku!==id||product.productID!=='10x10:'+id||product.hasVariant!==undefined||
    clean(product.name)!==clean(title)||!object(product.offers)||product.offers['@type']!=='Offer'||product.offers.url!==url||
    /<select\b[^>]*\bname=["']item_option|<dt>\s*(?:필수\s*)?옵션|<input\b[^>]*\btype=["'](?:radio|checkbox)["'][^>]*\bname=["']item_option/i.test(visible))return
 const headings=[...visible.matchAll(/<h1 class="pdtName">([^<]{1,500})<\/h1>/gi)]
 if(headings.length!==1||clean(headings[0][1])!==clean(title))return
 const tags=visible.match(/<meta\b[^>]{0,500}\bproperty="og:image"[^>]{0,500}>/gi)
 const src=tags?.[0]?.match(/^<meta property="og:image" id="meta_og_image" content="([^"]{1,150})"\s*\/?>$/)?.[1]
 if(tags?.length!==1||!src||tenPhotoID(src)!==id)return
 const basic=src.split('/image/basic/')[1]
 if(product.image==='https://thumbnail.10x10.co.kr/webimage/image/basic600/'+basic+'?cmd=thumb&w=1200&h=1200&fit=true&ws=false')return src
}
