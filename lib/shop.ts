import {orderCost,purchaseOrder} from './checkout.ts'
import {specialProduct} from './special.ts'
import {sellerKey} from './live.ts'
export type Price = {
  channel?:'store'|'survey'|'regional'; seller:string; amount:number; quantity:number; shipping?:number; evidence?:import('./order-evidence.ts').OrderEvidence;
  url?:string; asOf?:string; note?:string; provider?:string;checkedAt?:number;title?:string;
}
export type Product = {
  name:string; id:string; size:string; listing?:string; icon?:string; barcode?:string; query?:string;
}
export type Basket = Product & {
  store:number; count:number; offers:Price[]; time?:number; place?:string;
}
export type Candidate = {
  merchant:string; title:string; link:string; price:number; currency:string;
  krw:number|null; updated?:number; fxDate?:string;
}
export type Lookup = {name?:string; source?:string; offers:Candidate[]; status:string; query?:string}

export function listing(seller:string,amount:number,quantity:number,url:string,shipping=0,note=''):Price{
  return {seller,amount,quantity,url,shipping,note,asOf:'2026.12.20'}
}
export const catalog:Basket[] = [
  {id:'ramen',icon:'ramen',barcode:'8801043014809',name:'농심 신라면',size:'120g',query:'Nongshim Shin Ramyun',store:0,count:1,offers:[]},
  {id:'milk',icon:'milk',barcode:'88002798',name:'빙그레 바나나맛우유',size:'240ml',query:'Binggrae banana milk',store:0,count:1,offers:[]},
  {id:'cola',icon:'cola',name:'코카콜라 제로',size:'355ml',query:'Coca Cola Zero',store:0,count:1,offers:[]},
  {id:'chips',icon:'chips',name:'프링글스 오리지널',size:'110g',query:'Pringles Original',store:0,count:1,offers:[]}
]
export const platforms = [
  {name:'쿠팡',mark:'C',bg:'#1865d9',url:'https://www.coupang.com/np/search?q='},
  {name:'네이버쇼핑',mark:'N',bg:'#00b65b',url:'https://search.shopping.naver.com/search/all?query='},
  {name:'11번가',mark:'11',bg:'#ef303e',url:'https://search.11st.co.kr/Search.tmall?kwd='},
  {name:'G마켓',mark:'G',bg:'#008a49',url:'https://www.gmarket.co.kr/n/search?keyword='},
  {name:'옥션',mark:'A',bg:'#cf2929',url:'https://www.auction.co.kr/n/search?keyword='},
  {name:'롯데ON',mark:'L',bg:'#d22c46',url:'https://www.lotteon.com/search/search/search.ecn?render=search&platform=pc&q='},
  {name:'아마존',mark:'a',bg:'#1f2b3b',url:'https://www.amazon.com/s?k='},
  {name:'테무',mark:'T',bg:'#f47715',url:'https://www.temu.com/search_result.html?search_key='}
]
export const krw = (x:number) => Math.round(x).toLocaleString('ko-KR')+'원'
export const fullName = (item:Product) => [item.name,item.size].filter(Boolean).join(' ')
// Amount is the full merchandise price for the specified number of units.
// Older local records can also have a separate fee. Never add it to this value.
export const total = (o:Price) => orderCost(o)??o.amount
export const unit = (o:Price) => total(o)/o.quantity
export const isCode = (q:string) => /^(?:\d{8}|\d{12,14})$/.test(q.trim())
export function product(input:string):Basket {
  const term=input.trim().slice(0,100)
  const compact=term.toLowerCase().replace(/\s/g,'')
  const special=specialProduct(term)
  if(special)return {...special,id:'q-'+(special.barcode||special.name+special.size),store:0,count:1,offers:[]}
  const known=catalog.find(p=>(p.barcode&&p.barcode===compact.replace(/^0+(?=88002798$)/,''))||
    [fullName(p),p.name,p.name.replace(/^(농심|빙그레) /,''),fullName(p).replace(/^(농심|빙그레) /,'')].some(s=>s.toLowerCase().replace(/\s/g,'')===compact))
  if(known) return {...known, offers:known.offers.slice()}
  return {id:'q-'+compact, name:term, size:'', store:0,count:1,offers:[],barcode:isCode(term)?term:undefined}
}
// Only the product price for exactly this quantity is comparable.
// A multi-pack cannot be bought one unit at a time.
export function rank(store:number,count:number,offers:Price[]) {
  const cheapest=new Map<string,Price>()
  if(Number.isSafeInteger(count)&&count>0)for(const o of offers){
    if(!o||o.channel==='survey'||o.channel==='regional'||typeof o.seller!=='string'||o.quantity!==count||!Number.isSafeInteger(o.amount)||o.amount<=0||
      o.asOf)continue
    const key=sellerKey(o.seller),prev=cheapest.get(key)
    if(key&&(!prev||(purchaseOrder(o,prev)||o.amount-prev.amount)<0))cheapest.set(key,o)
  }
  const rows=[...cheapest.values()].sort((a,b)=>total(a)-total(b))
  const best=rows[0],local=store
  const diff=best&&Number.isSafeInteger(store)&&store>0?store-total(best):null
  return {rows,local,best,diff,delta:diff===null?0:Math.abs(diff),winner:diff===null?'':diff===0?'tie':diff>0?'online':'store'}
}
export const sellerUrl=(shop:typeof platforms[number], item:Product,count?:number) =>
  shop.url+encodeURIComponent((shop.name==='아마존'&&item.query?item.query+' '+item.size:fullName(item))+
    (count?(shop.name==='아마존'?' pack of '+count:' '+count+'개'):''))
export function overseasName(name:string) {
  const q=name.toLowerCase().replace(/\s+/g,'')
  const dictionary:[RegExp,string][]=[
    [/^(농심)?신라면(120g)?$/,'Nongshim Shin Ramyun'],[/^(빙그레)?바나나맛우유(240ml)?$/,'Binggrae banana milk'],
    [/^코카콜라제로(슈거)?(355ml)?$/,'Coca Cola Zero'],[/^프링글스(오리지널)?(110g)?$/,'Pringles Original'],
    [/^(삼양)?불닭볶음면(140g)?$/,'Samyang Buldak'],[/^(농심)?짜파게티(140g)?$/,'Nongshim Chapagetti'],
    [/^누텔라(400g)?$/,'Nutella'],[/^오레오$/,'Oreo'],[/^코카콜라$/,'Coca Cola'],[/^스팸(클래식)?$/,'Spam Classic']
  ]
  return dictionary.find(([pattern])=>pattern.test(q))?.[1] || name
}
