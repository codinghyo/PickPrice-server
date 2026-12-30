import {isISBN,novel} from './special.ts'
import type {Match} from './live.ts'

const aladin='https://www.aladin.co.kr/shop/wproduct.aspx?ISBN='
const yes='https://www.yes24.com/product/goods/'
export function paperPrice(html:string,code:string,shop:'예스24'|'알라딘',id=''):Match|undefined{
 if(!isISBN(code))return
 const isYes=shop==='예스24'
 if(!isYes&&html.match(/property="books:isbn"\s+content="(\d{13})"/)?.[1]!==code)return
 for(const entry of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)){
   try{
     const data=JSON.parse(entry[1])
     const offer=data?.offers
     if(![data?.['@type']].flat().includes('Book')||offer?.['@type']!=='Offer'||offer.priceCurrency!=='KRW'||
        offer.eligibleQuantity||offer.eligibleTransactionVolume||offer.eligibleCustomerType||offer.validForMemberTier||
        offer.availability!=='https://schema.org/InStock'||offer.itemCondition!=='https://schema.org/NewCondition')continue
     if(isYes&&(data.isbn!==code||!/https:\/\/schema\.org\/(?:Paperback|Hardcover)$/.test(data.bookFormat)||
        !/^\d{1,12}$/.test(id)||offer.url?.toLowerCase()!==yes+id))continue
     if(!isYes&&!/^https:\/\/www\.aladin\.co\.kr\/shop\/wproduct\.aspx\?ItemId=\d+$/i.test(offer.url))continue
     const author=Array.isArray(data.author)?data.author[0]?.name:data.author?.name
     if(!data.name||typeof author!=='string'||typeof data.name!=='string'||/세트|전자책|e-?book|오디오북|합본/i.test(data.name))continue
     const title=(data.name+' '+author).trim().slice(0,90)
     if(code===novel.barcode&&title!==novel.name)continue
     const amount=Number(offer.price)
     if(!Number.isSafeInteger(amount)||amount<=0||amount>99999999)continue
     return {seller:shop,title,amount,quantity:1,shipping:null,checkedAt:Date.now(),provider:shop,
       note:'종이책 · ISBN '+code,url:isYes?yes+id:aladin+code}
   }catch{continue}
 }
}
export async function bookstore(code:string,shop:'예스24'|'알라딘',text:(url:string)=>Promise<string>){
 if(!isISBN(code))return []
 let id=''
 if(shop==='예스24'){
   if(code===novel.barcode)id='124235834'
   else{
     const results=await text('https://www.yes24.com/Product/Search?domain=BOOK&query='+code)
     id=results.match(/<li [^>]*data-goods-no="(\d{1,12})"[^>]+data-delvbadge="BOOK"/)?.[1]||''
     if(!id)return []
   }
 }
 const offer=paperPrice(await text(id?yes+id:aladin+code),code,shop,id)
 return offer?[offer]:[]
}
