import {partnerCaution} from './partner-warning.ts'
import {restrictedPrice} from './coupang.ts'
import {matchPack,sizedQuery,type Match} from './live.ts'

// Fixed links to public unit-price lists. The category is selected locally,
// so a product name or text from an image is never placed in these URLs.
const groups:[RegExp,string][]=[
 [/물티슈/,'물티슈'],[/키친타[월올]/,'키친타올'],[/미용티슈/,'미용티슈'],[/두루마리|롤화장지|휴지|화장지/,'롤화장지'],
 [/캡슐세제/,'캡슐세제'],[/세탁세제|퍼실|테크액체|비트액체/,'세탁세제'],[/주방세제|트리오|퐁퐁/,'주방세제'],
 [/섬유유연제|다우니/,'섬유유연제'],[/샴푸/,'샴푸'],[/린스/,'린스'],[/바디워시/,'바디워시'],[/치약/,'치약'],[/칫솔/,'칫솔'],
 [/락스/,'락스'],[/건전지/,'건전지'],[/생수|삼다수|석수|아이시스|샘물/,'생수 500ml'],[/콜라제로|제로콜라/,'제로콜라'],
 [/사이다/,'사이다'],[/탄산수/,'탄산수'],[/두유/,'두유'],[/멸균우유/,'우유 멸균'],[/햇반/,'햇반'],[/즉석밥|오뚜기밥/,'즉석밥'],
 [/컵라면|사발면|라면컵/,'컵라면'],[/라면|짜파게티|안성탕면|불닭볶음면|너구리/,'라면'],[/스팸/,'스팸'],[/참치캔|동원참치/,'참치캔'],
 [/시리얼|콘푸로스트/,'시리얼'],[/커피믹스|모카골드/,'커피믹스'],[/식용유/,'식용유'],[/만두/,'냉동만두'],[/그릭요거트/,'그릭요거트']
]
const fold=(v:string)=>v.normalize('NFKC').toLowerCase().replace(/[\s,·]/g,'')
const base='https://20percent.co.kr'
export function pantryPage(q:string){
 const term=fold(q)
 let group=groups.find(([re])=>re.test(term))?.[1]
 if(group==='생수 500ml'&&/(?:2l|2000ml)/.test(term))group='생수 2L'
 return group?base+'/p/'+encodeURIComponent(group):''
}
export function pantryQuantity(q:string,title:string){
 if(/\/|박스|벌크|상품권|이상구매/.test(fold(title)))return null
 return matchPack(q,title)
}
export function pantryLinks(q:string,html:string,count?:number){
 const hits=new Set<string>()
 for(const m of html.matchAll(/<a class="(?:item|rk)" href="(\/i\/\d{5,15})">([^]*?)<\/a>/g)){
   const title=m[2].match(/class="nm">([^<>]{2,170})<\/span>/)?.[1]
   const quantity=title&&pantryQuantity(q,title)
   if(quantity&&(count===undefined||count===quantity))hits.add(base+m[1])
 }
 return [...hits].slice(0,2)
}
export function pantryPrice(q:string,url:string,html:string,now=Date.now()):Match|null{
 if(!/^https:\/\/20percent\.co\.kr\/i\/\d{5,15}$/.test(url))return null
 const title=html.match(/<h1>([^<>]{2,170})<\/h1>/)?.[1]
 if(!title||partnerCaution(html))return null
 const quantity=pantryQuantity(q,title)
 const hit=html.match(/<meta name="description" content="[^"]{0,180}?지금 ([0-9,]+)원\((\d{1,2})월 (\d{1,2})일 (\d{1,2})시 확인\)/)
 if(!hit||!quantity)return null
 const amount=Number(hit[1].replaceAll(',',''))
 if(!Number.isSafeInteger(amount)||amount<1||amount>99999999)return null
 const year=new Date(now+9*3600000).getUTCFullYear()
 const checkedAt=[year,year-1].map(y=>Date.UTC(y,+hit[2]-1,+hit[3],+hit[4]-9))
    .find(n=>n<=now&&now-n<24*3600000)
 if(!checkedAt)return null
 const summary=html.split('</h1>')[1]?.split('확인 가격')[0]?.slice(0,3200)
 if(!summary||!summary.includes('확인 기준 '+hit[1]+'원')||/품절|판매종료|일시중지/.test(summary))return null
 const badges=[...summary.matchAll(/<span class="s-([a-z]+)">([^<]{1,60})<\/span>/g)]
 if(restrictedPrice(badges.map(b=>b[2])))return null
 return {seller:'쿠팡',title,quantity,amount,url,checkedAt,provider:'20PERCENT',shipping:null,
   note:'쿠팡 파트너스 제휴처의 확인가 · 결제 전 옵션 확인'}
}
export async function pantry(q:string,text:(url:string)=>Promise<string>,partial:()=>void,count?:number){
 const url=pantryPage(q)
 if(!url||!sizedQuery(q))return []
 const links=pantryLinks(q,await text(url),count)
 return (await Promise.all(links.map(async link=>{
  try{return pantryPrice(q,link,await text(link))}catch{partial();return null}
 }))).filter((m):m is Match=>!!m&&(count===undefined||m.quantity===count))
}
