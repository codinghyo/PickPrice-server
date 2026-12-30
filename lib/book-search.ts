import {isISBN} from './special.ts'

export type BookHit={isbn:string;title:string;author:string;publisher?:string;unavailableAt?:string}
type Reader=(url:string)=>Promise<string>
type Listing={url:string;title:string;rank:number}
const yes='https://www.yes24.com'
const aladin='https://www.aladin.co.kr'
const excluded=/세트|합본|전자책|전자도서|\be[- ]?book\b|오디오북|audio[- ]?book|\[중고\]/i
const compact=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[^가-힣a-z0-9]/g,'')

// Send only short title fragments, never a raw block of OCR or a URL.
export function validBookQuery(query:string){
 if(typeof query!=='string'||query.length>80)return false
 const q=query.normalize('NFKC')
 return compact(q).length>=2&&/[가-힣a-z]/i.test(q)&&
   !/[\u0000-\u001f<>@\\/=?%#]|(?:\d[.\s-]*){7}|www\.|https?:/i.test(q)
}

function plain(s:unknown){
 if(typeof s!=='string')return ''
 return s.replace(/<[^>]*>/g,' ').replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&')
   .replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/\s+/g,' ').trim()
}

// Title + author searches need not put the author's name first or last.
function relevance(q:string,title:string,credits:string){
 const t=compact(title),key=compact(q)
 if(!t||excluded.test(title))return 0
 if(t===key)return 4
 if(t.includes(key))return t.startsWith(key)?3:2
 const words=q.split(/\s+/).map(compact).filter(Boolean),extra=compact(credits)
 return words.some(w=>w.length>=2&&t.includes(w))&&words.every(w=>t.includes(w)||extra.includes(w))?1:0
}

function listings(html:string,q:string,isYes:boolean){
 const items=new Map<string,Listing>()
 const rows=html.split(isYes?/<li\b(?=[^>]*\bdata-goods-no=)/i:/<div\b(?=[^>]*class="ss_book_box")/i)
 for(const row of rows.slice(1,41)){
   const tag=row.slice(0,row.indexOf('>'))
   const id=tag.match(isYes?/\bdata-goods-no="(\d{1,12})"/i:/\bitemId="(\d{1,12})"/i)?.[1]
   if(!id||(isYes?!/\bdata-delvbadge="BOOK"/i.test(tag):!row.includes('[국내도서]')))continue
   const path=isYes?'/product/goods/'+id:'/shop/wproduct.aspx?ItemId='+id
   const url=(isYes?yes:aladin)+path
   const anchor=row.match(isYes?/<a\b([^>]*\bclass="gd_name"[^>]*)>([\s\S]*?)<\/a>/i:
     /<a\b([^>]*\bclass="bo3"[^>]*)>([\s\S]*?)<\/a>/i)
   const href=anchor?.[1].match(/\shref="([^"]+)"/i)?.[1].toLowerCase()
   if(!anchor||(href!==path.toLowerCase()&&href!==url.toLowerCase()))continue
   const title=plain(anchor[2])
   const credits=isYes?row.match(/class="info_row info_pubGrp">([\s\S]*?)<\/div>/i)?.[1]:
     row.match(/<li>([^<]*<a [^>]*AuthorSearch=[\s\S]*?)<\/li>/i)?.[1]
   const rank=relevance(q,title,plain(credits))
   if(rank)items.set(url,{url,title,rank})
 }
 return [...items.values()].sort((a,b)=>b.rank-a.rank).slice(0,3)
}

// A search hit is only a hint. Require the linked detail's paper edition and ISBN.
function detail(html:string,item:Listing,q:string,isYes:boolean):BookHit|undefined{
 for(const entry of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)){
   try{
     const data=JSON.parse(entry[1])
     if(![data?.['@type']].flat().includes('Book')||
        data.offers?.url?.toLowerCase()!==item.url.toLowerCase()||
        (data.url&&data.url.toLowerCase()!==item.url.toLowerCase()))continue
     const title=plain(data.name),author=plain((Array.isArray(data.author)?data.author[0]:data.author)?.name)
     const publisher=plain(data.publisher?.name)
     if(!author||author.length>100||title.length>180||compact(title)!==compact(item.title)||
        !relevance(q,title,author+' '+publisher))continue
     const isbn=isYes?data.isbn:html.match(/property="books:isbn"\s+content="(\d{13})"/i)?.[1]
     if(typeof isbn!=='string'||!isISBN(isbn))continue
     const editions=isYes?[data]:[data.workExample].flat()
     if(!editions.some(edition=>edition?.isbn===isbn&&
        /^https:\/\/schema\.org\/(?:Paperback|Hardcover)$/.test(edition.bookFormat)))continue
     // Keep catalogue references available for edition selection without
     // implying that an out-of-print book has an active offer.
     const status=data.offers.availability
     const reason=status==='https://schema.org/Discontinued'?'판매 중단':
       /^https:\/\/schema\.org\/(SoldOut|OutOfStock)$/.test(status)?'품절':''
     const unavailableAt=reason?(isYes?'예스24 ':'알라딘 ')+reason:''
     return {isbn,title,author,...(publisher?{publisher}:{}),...(unavailableAt?{unavailableAt}:{})}
   }catch{continue}
 }
}

export async function searchBooks(query:string,text:Reader):Promise<BookHit[]>{
 if(!validBookQuery(query))return []
 const q=query.normalize('NFKC').trim().replace(/\s+/g,' ')
 for(const isYes of [true,false]){
   const search=isYes?yes+'/Product/Search?domain=BOOK&query=':
     aladin+'/search/wsearchresult.aspx?SearchTarget=Book&SearchWord='
   try{
     const items=listings(await text(search+encodeURIComponent(q)),q,isYes)
     const results=await Promise.allSettled(items.map(async item=>detail(await text(item.url),item,q,isYes)))
     const unique=new Map<string,BookHit>()
     for(const result of results)if(result.status==='fulfilled'&&result.value)unique.set(result.value.isbn,result.value)
     if(unique.size)return [...unique.values()]
   }catch{continue}
 }
 return []
}
