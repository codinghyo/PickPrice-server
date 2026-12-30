import type {TradeResults} from './trade-search.ts'
import {supplierPhotos} from './listing-photo.ts'

// Navigation only. A term or a multipack is never proof of a wholesale offer.
const cuts=[
   ['닭갈비','Dakgalbi'],['돼지고기','Pork'],['양지','Beef brisket'],['소고기','Beef'],['생닭','Whole chicken'],
   ['닭가슴살','Chicken breast'],['닭다리','Chicken legs'],['닭날개','Chicken wings'],['닭안심','Chicken tenderloin'],
   ['삼겹살','Pork belly'],['목살','Pork neck'],['돼지갈비','Pork ribs'],['앞다리살','Pork shoulder'],['등심','Sirloin'],['갈비살','Rib meat'],['차돌박이','Thinly sliced brisket'],['불고기','Bulgogi'],['오리고기','Duck meat']
 ] as const
export const meatChoices=cuts.map(([term,usTerm])=>({term,usTerm}))
const sections=[
 ['groceries','정육·가공육','Meat & prepared cuts',cuts],
 ['groceries','농산·수산·신선식품','Fresh food & seafood',[
   ['계란','Eggs'],['두부','Tofu'],['감자','Potatoes'],['양파','Onions'],['고구마','Sweet potatoes'],['대파','Green onions'],['마늘','Garlic'],['양배추','Cabbage'],['사과','Apples'],['참치','Tuna'],['고등어','Mackerel'],['오징어','Squid'],['냉동 새우','Frozen shrimp']
 ]],
 ['groceries','식자재·가공식품','Pantry & prepared food',[
   ['백미','White rice'],['밀가루','Flour'],['식용유','Cooking oil'],['설탕','Sugar'],['김치','Kimchi'],['고추장','Gochujang'],['간장','Soy sauce'],['라면','Ramen'],['만두','Dumplings'],['돈까스','Pork cutlets'],['어묵','Fish cakes'],['떡볶이','Tteokbokki'],['과자','Snacks'],['사탕','Candy']
 ]],
 ['groceries','음료·카페','Beverages & café',[
   ['생수','Bottled water'],['우유','Milk'],['탄산수','Sparkling water'],['탄산음료','Soft drinks'],['커피','Coffee'],['원두','Coffee beans'],['커피믹스','Instant coffee mix'],['녹차','Green tea'],['주스','Juice']
 ]],
 ['kitchen','위생·청소','Cleaning & hygiene',[
   ['화장지','Toilet paper'],['물티슈','Wet wipes'],['키친타월','Paper towels'],['주방세제','Dish soap'],['세탁세제','Laundry detergent'],['수세미','Scrub pads'],['고무장갑','Rubber gloves'],['쓰레기봉투','Trash bags'],['물걸레','Mop pads'],['치약','Toothpaste'],['칫솔','Toothbrushes'],['비누','Soap'],['샴푸','Shampoo']
 ]],
 ['business','일회용품·포장재','Disposables & packaging',[
   ['종이컵','Paper cups'],['일회용 장갑','Disposable gloves'],['나무젓가락','Wooden chopsticks'],['빨대','Straws'],['포장용기','Takeout containers'],['위생팩','Food bags'],['지퍼백','Zip bags'],['비닐봉투','Plastic bags'],['포장박스','Shipping boxes'],['포장 테이프','Packing tape'],['완충재','Packing materials']
 ]],
 ['business','사무·매장 용품','Office & store supplies',[
   ['복사용지','Copy paper'],['감열지','Thermal paper'],['가격표','Price tags'],['라벨지','Label sheets'],['명찰','Name badges'],['앞치마','Aprons'],['장바구니','Shopping baskets'],['청소포','Cleaning cloths']
 ]]
] as const
export const wholesaleSections=sections.map(([department,ko,en,pairs])=>({
 department,ko,en,items:pairs.map(([term,usTerm])=>({term,usTerm}))
}))
const fold=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[\s·_-]/g,'')
const terms=wholesaleSections.flatMap(g=>g.items)
export function wholesaleQuery(raw:string){
 const k=fold(raw)
 return terms.find(x=>fold(x.usTerm)===k||fold(x.term)===k)?.term||raw
}
export function wholesaleHints(raw:string){
 const k=fold(raw)
 if(!k)return []
 const matches=terms.filter(x=>fold(x.term).includes(k)||fold(x.usTerm).startsWith(k)).map(x=>x.term)
 const sections=wholesaleSections.filter(g=>fold(g.ko).includes(k)||fold(g.en).includes(k)||
   g.department==='groceries'&&/^(식품|식재료|먹거리|groceries|food)$/.test(k)||
   g.department==='business'&&/^(업소|업소용품|매장|business|supplies)$/.test(k)||
   g.department==='kitchen'&&/^(생활|생활용품|household)$/.test(k))
 const options:Record<string,string[]>={
   육류:['닭갈비','돼지고기','양지','소고기','생닭'],축산물:['소고기','돼지고기','닭고기','오리고기','계란'],
   닭고기:['생닭','닭가슴살','닭다리','닭날개','닭안심'],생닭:['닭가슴살','닭다리','닭날개','닭안심'],
   닭갈비:['양념 닭갈비','숯불 닭갈비','닭갈비용 정육'],돼지고기:['삼겹살','돼지 목살','돼지 앞다리살','돼지갈비','돼지 등심'],
   소고기:['소고기 양지','소고기 등심','차돌박이','소갈비','소고기 안심'],양지:['소고기 양지','양지 국거리','양지머리']
 }
 return [...new Set([...matches,...(Object.hasOwn(options,k)?options[k]:[]),...sections.flatMap(g=>g.items.map(x=>x.term))])].filter(s=>fold(s)!==k)
}

// Older servers also returned consumer bundles, photo hints and follow-up
// jobs. Never let them enter wholesale counts, comparisons or auto checks.
export function wholesaleResults(data:TradeResults):TradeResults{
 const source='도매꾹'
 const rows=data.rows.filter(r=>r?.wholesale===true&&r.provider===source&&r.seller===source&&
   /^https:\/\/www\.domeggook\.com\/[1-9]\d{3,11}$/.test(r.url)&&Number.isSafeInteger(r.minOrder)&&
   (r.minOrder??0)>0&&r.minOrder===r.quantity&&Number.isSafeInteger(r.amount)&&r.amount>0)
 const issues=data.issues?.filter(i=>i.source===source)??[]
 const blocked=data.blocked.filter(s=>s===source)
 if(!rows.length&&!issues.length){
   if(blocked.length||!data.sources.includes(source))issues.push({source,code:'unavailable'})
   else issues.push({source,code:'unverified'})
 }
 const photos=supplierPhotos(rows,data.photos)
 return {rows,sources:data.sources.filter(s=>s===source),blocked,...(photos.length?{photos}:{}),...(issues.length?{issues}:{})}
}
