import {balms,bookCode,specialLabel,specialProduct} from './special.ts'
import {recognizePackage} from './package.ts'
import {packages} from './catalog8.ts'
import {privateQuery,searchableQuery} from './live.ts'

type Product={name:string;size:string}
type Photo=Product&{personal:boolean;score:number}
type Read=Product&{confident:boolean}
const normalized=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[^가-힣a-z0-9%]/g,'').replace(/^cj스팸/,'스팸')
const one=(s:string)=>s.replace(/^[0]+(?=880\d{10}$)/,'')
const manualSizes:Record<string,string[]>={
 '팬틴 프레스티지 데미지 리페어 트리트먼트':['750ml'], '종가 일상행복 포기김치 배추김치':['10kg'],
 '종가 행복이온 전라도 포기김치 배추김치':['10kg'], '하기스 퓨어 그린 생분해 아기물티슈':['72매'],
 '유한락스 후로랄':['2L'], '농심 신라면':['120g'], '농심 새우깡':['90g','180g'], '농심 짜파게티':['140g'],
 '빙그레 바나나맛우유':['240ml'], '농심 안성탕면':['125g'], 'CJ 햇반':['210g'],
 '코카콜라 제로':['250ml','355ml','500ml','1.5L'], '제주삼다수':['330ml','500ml','1.5L','2L'],
 '프링글스 오리지널':['53g','110g'], '오리온 포카칩 오리지널':['66g','137g'],
 '깨끗한나라 페퍼민트 물티슈 캡형':['70매'], '농심 육개장사발면':['86g'],
 '농심 짜파게티 큰사발면':['123g'], '오뚜기 진라면 매운맛':['120g'],
 '칠성사이다':['500ml','1.5L','1.8L'], '농심 신라면 건면':['97g'],
 '농심 매운 새우깡':['90g','400g'], '농심 새우깡 블랙':['105g'],
 '농심 얼큰한 너구리':['120g'], '유한락스 레귤러':['1L','2L'], '포카리스웨트':['245ml','340ml','500ml','1.5L']
}
// Local examples are only ever selectable hints. They are not evidence of stock or price.
export function sizeHints(name:string){
 const key=normalized(name)
 const found=Object.entries(manualSizes).find(([n])=>normalized(n)===key)?.[1]||[]
 return Array.from(new Set([...found,...balms.filter(b=>normalized(b.name)===key).map(b=>b.size),...packages.flatMap(([,n,s])=>s&&normalized(n)===key?[s]:[])]))
}
export function needsSize(name:string){
 return !bookCode(name)&&!privateQuery(name)&&!searchableQuery(name)&&!/\d\s*(?:ml|mg|kg|g|l|cc|tb|리터|그램|매|롤|개|입|봉|팩|병|캔|통|포|원)|(?:아이폰|아이패드|맥북|애플워치|에어팟|갤럭시|iphone|ipad|macbook|airpods|apple watch|galaxy)/i.test(name)
}
export function byCode(raw:string):Read|null{
 const code=one(raw)
 const special=specialProduct(code)
 if(special)return {name:special.name,size:special.size,confident:true}
 const known=recognizePackage([],code)
 if(known)return known
 const found=packages.find(([id])=>id===code)
 return found?{name:found[1],size:found[2],confident:!!found[2]}:null
}
const clean=(text:string)=>text.normalize('NFKC').replace(/(\d+)\s*㎖/g,'$1ml').replace(/\s+/g,' ').trim()
const isBundle=/(?:[×x*+]\s*\d|\d\s*\+|\d+\s*(?:개입|입|개|봉|병|팩|통|캔|박스|세트)|세트|묶음|멀티팩|기획(?!\s*(?:부터|에서|하고|과|을|자))|증정|혼합|골라담기)/i
const incompatible=(a:Product,b:Product)=>normalized(a.name)!==normalized(b.name)||
 !!(a.size&&b.size&&a.size.toLowerCase()!==b.size.toLowerCase())
function recognize(lines:string[]):Read|null{
 const specific=specialLabel(lines)
 if(specific)return specific
 const base=recognizePackage(lines)
 // Additional distinctive labels from the image library. Never infer the size
 // from the reference photograph or the most common size for a brand.
 const body=normalized(lines.join(''))
 const extra=packages.filter(([,n])=>normalized(n).length>=4&&body.includes(normalized(n)))
 if(!extra.length)return base
 const keys=new Set(extra.map(([,n])=>normalized(n)))
 if(keys.size>1||base&&base.name!==extra[0][1]&&!normalized(extra[0][1]).includes(normalized(base.name)))return base
 const name=extra[0][1]
 if(base&&normalized(name)===normalized(base.name))return base
 const sizes=new Set(lines.filter(l=>!/영양|나트륨|단백질|당류|지방|당\s*\d|원재료|원\s*\//.test(l)).flatMap(l=>
   [...l.matchAll(/\d+(?:\.\d+)?\s*(?:ml|kg|g|l|매|롤)(?![a-z]|\s*당)/gi)].map(x=>x[0].replace(/\s/g,'').toLowerCase())))
 return {name,size:sizes.size===1?[...sizes][0]:'',confident:false}
}
export function readPackage(groups:string[][],barcode=''){
 const lists=groups.map(rows=>rows.slice(0,50).map(clean).filter(Boolean)).filter(rows=>rows.length)
 const lines=[...new Set(lists.flat())].slice(0,50)
 const bundle=isBundle.test(lines.join(' ').replace(/(\d\s*m)\s*[×x*]\s*(?=\d+\s*롤)/ig,'$1 '))
 const code=byCode(barcode)
 const combined=recognize(lines)
 const readings=lists.map(recognize).filter((x):x is Read=>!!x)
 const all=[...readings,...(combined?[combined]:[])]
 const seen=code||combined||readings[0]||null
 const conflict=!!(seen&&all.some(p=>incompatible(p,seen)))||
   new Set(all.map(p=>p.size.toLowerCase()).filter(Boolean)).size>1
 const multiple=!combined&&lines.length>1&&new Set(lines.map(l=>recognizePackage([l])?.name).filter(Boolean)).size>1
 const risky=lines.some(l=>/영수증|승인번호|신용카드|카드번호|주문번호|거래번호|주소|고객명/.test(l))
 const blocked=conflict||bundle||multiple||risky
 const item=seen&&{...seen,confident:seen.confident&&!blocked}
 return {item,code,blocked,conflict:conflict||multiple,bundle}
}
// Every appearance-based identification needs confirmation, even for an
// exact reference image. A different printed size always takes precedence.
export function likelyPhoto(hits:Photo[],read:Product|null){
 const [first,next]=hits
 if(!first||first.score<.85||next&&first.score-next.score<.05)return
 if(read&&normalized(read.name)!==normalized(first.name))return
 if(privateQuery([first.name,first.size].join(' ').trim()))return
 return first
}
