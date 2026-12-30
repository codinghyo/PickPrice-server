import type {Match} from './live.ts'

const provider='나이키 코리아'
const origin='https://www.nike.com'
// Only the family permalink is configured. Discover styles, pictures and prices
// from the public page, never a constructed style URL or a search snippet.
const familyPath='/kr/t/나이키-에어-포스-1-07-남성-신발-qdjlTENZ'
const familyURL=new URL(origin+familyPath).href
const style=/^[A-Z0-9]{6}-\d{3}$/
export function footwearLinkOK(value:string){
 return value===familyURL||value.startsWith(familyURL+'/')&&style.test(value.slice(familyURL.length+1))
}
export function footwearImageOK(value:string){
 return /^https:\/\/static\.nike\.com\/a\/images\/t_default\/u_[a-f0-9-]{36},c_scale,fl_relative,w_1\.0,h_1\.0,fl_layer_apply\/[a-f0-9-]{36}\/AIR\+FORCE\+1\+%2707(?:\+TECH\+ESS)?\.png$/.test(value)
}

const types=/신발|운동화|러닝화|워킹화|농구화|등산화|축구화|골프화|테니스화|트레킹화|스니커즈|슬리퍼|구두|샌들|부츠|로퍼|에어포스|에어맥스|에어조던|덩크로우|울트라부스트|슈퍼스타운동화|스탠스미스/
const unrelated=/신발장|신발끈|운동화끈|슈레이스|장식|클리너|세척|신발건조|신발가방|정리대|신발주머니|수선|키링|키홀더|미니어처|블록|모형|레고|인형|양말|깔창|인솔|뒤꿈치패드|슈트리|케이스|커버|세탁|교체용|끈세트|액세서리|shoelace|laces|shoehorn|insole|cleaner|repair|socks|keyring|case|cover|toy|lego|피규어|향수/
const code=/(?:^|[^a-z0-9])([a-z]{2}\d{4})[ -]?(\d{3})(?![a-z0-9])/i
const limited=/중고|리퍼|렌탈|대여|랜덤|세트상품|택[1일]|색상선택|색상혼합|품절|재입고|입고예정|직구|구매대행|사은품|증정품|할인쿠폰|교환권|used|resale|preowned|refurbished|preorder/
function words(value:string){
 return value.normalize('NFKC').toLowerCase()
  .replace(/['’‘]/g,'').replace(/([a-z]{2}\d{4})[ -](\d{3})/g,'$1$2')
  .replace(/nike|나이\s*키/g,'나이키').replace(/adidas/g,'아디다스').replace(/new\s*balance/g,'뉴발란스')
  .replace(/air\s*force|에어\s*포스/g,'에어포스').replace(/에어포스\s*(?:원|one)/g,'에어포스1')
  .replace(/(?:\baf[\s-]*1\b|^포스\s*1\b)/g,'에어포스1')
  .replace(/에어포스\s*07\b/g,'에어포스107')
  .replace(/에어포스\s*1(?!\d{3})/g,'에어포스1').replace(/에어포스1\s*07/g,'에어포스107')
  .replace(/air\s*max|에어\s*맥스/g,'에어맥스').replace(/air\s*jordan|에어\s*조던/g,'에어조던')
  .replace(/ultra\s*boost/g,'울트라부스트').replace(/stan\s*smith/g,'스탠스미스')
  .replace(/running\s*shoes?|런닝화/g,'러닝화').replace(/sneakers?|스니커(?!즈)/g,'스니커즈')
  .replace(/\b(?:shoes?|footwear)\b/g,'신발').replace(/여성용?|여자|우먼스|women(?:s)?/g,'여성')
  .replace(/남성용?|남자|맨즈|men(?:s)?/g,'남성').replace(/키즈|주니어|아동|kids?|junior/g,'아동')
  .replace(/white|흰색|올백|올화이트/g,'화이트').replace(/black|검정색?|검은색|올검|올블랙/g,'블랙')
  .replace(/\blow\b/g,'로우').replace(/\bhigh\b/g,'하이').replace(/\bmid\b/g,'미드')
  .replace(/[^가-힣a-z0-9]+/g,' ').trim()
}
export function footwearQuery(q:string){
 if(typeof q!=='string'||q.length<2||q.length>100||/[\x00-\x1f@<>{}]|https?:|(?:^|\D)01[016789][\s.-]?\d{3,4}[\s.-]?\d{4}|(?:\d[\s-]?){13,}|주소|전화|영수증|카드번호|인증번호/i.test(q))return false
 const name=words(q).replaceAll(' ','')
 return !unrelated.test(name)&&(types.test(name)||/^(?:나이키)?[a-z]{2}\d{7}$/.test(name))
}
// Candidate relevance only. Never use a family match to combine offers:
// model code, size and variant still have to match independently.
export function footwearMatches(q:string,title:string){
 if(!footwearQuery(q)||!title||title.length>240)return false
 const t=words(title).replaceAll(' ',''), s=words(q)
 const requested=code.exec(q)
 if(unrelated.test(t)||limited.test(t)||(!types.test(t)&&!requested))return false
 if(requested){
   const id=code.exec(title)
   if(!id||(id[1]+id[2]).toLowerCase()!==(requested[1]+requested[2]).toLowerCase())return false
 }
 if(/운동화|스니커즈/.test(s)&&/슬리퍼|샌들|로퍼|워커|부츠|구두/.test(t))return false
 if(/에어포스1/.test(s)&&!/에어포스1(?:07)?(?!\d)/.test(t))return false
 if(/에어포스107/.test(s)&&/lv8|럭스|미드|하이|플랫폼|프리미엄|세이지|넥스트네이처/.test(t)&&
    !/lv8|럭스|미드|하이|플랫폼|프리미엄|세이지|넥스트네이처/.test(s))return false
 if(/화이트|블랙/.test(s)){
   const color=title.split(' - ')[1]?.split(/\s+[A-Z]{2}\d{4}-\d{3}/i)[0]
   if(color&&/^(?:화이트|블랙)$/.test(s.replace(/나이키|에어포스(?:107|1)?|남성|여성|신발|운동화|스니커즈|[a-z]{2}\d{7}|\s/g,''))&&
      color.split('/').some(part=>!s.includes(words(part))))return false
   if(/화이트/.test(s)!==/화이트/.test(t)||/블랙/.test(s)!==/블랙/.test(t))return false
 }
 // Do not silently drop a requested color, model suffix, width or size.
 const rest=s.replace(/신발|운동화|스니커즈/g,' ')
 const sizes=s.match(/(?:^|\s)(\d{3})(?:mm|밀리)?(?:$|\s)/)
 if(sizes&&!new RegExp('(?:^|\\s)'+sizes[1]+'(?:mm|밀리)?(?:$|\\s)').test(words(title)))return false
 return rest.split(/\s+/).filter(Boolean).every(part=>t.includes(part))
}

type Card={title:string;url:string;provider:string;checkedAt:number;examinedAt:number;reason:string;thumbnail?:string}
type Data=Record<string,unknown>
const obj=(v:unknown):v is Data=>!!v&&typeof v==='object'&&!Array.isArray(v)
function readFamily(raw:string){
 if(!raw||raw.length>4500000)throw Error('format')
 const html=raw.replace(/<!--[\s\S]*?-->/g,'')
 const blocks=[...html.matchAll(/<script type="application\/ld\+json" data-lu-target="product-schema">([^<]{1,300000})<\/script>/g)]
 if(blocks.length!==1)throw Error('format')
 const decoded:unknown=JSON.parse(blocks[0][1])
 const group=Array.isArray(decoded)&&decoded.length===1?decoded[0] as unknown:null
 const title=html.match(/<h1 [^>]*id="pdp_product_title"[^>]*>([^<]+)<\/h1>/)?.[1]?.replace(/&#x27;|&#39;/g,"'")
 const subtitle=html.match(/<h2 [^>]*id="pdp_product_subtitle"[^>]*>([^<]+)<\/h2>/)?.[1]
 if(!obj(group)||group['@type']!=='ProductGroup'||group.productGroupID!=='qdjlTENZ'||
   group.url!==origin+familyPath||group['@id']!==group.url+'#group'||!obj(group.brand)||group.brand.name!=='Nike'||
   !title||!subtitle||group.name!==title+' '+subtitle||!Array.isArray(group.hasVariant)||group.hasVariant.length>80||
   !html.includes('<link rel="canonical" href="'+group.url+'"'))throw Error('unverified')
 const variants=group.hasVariant.filter(obj) as Data[]
 const amounts=[...html.matchAll(/<span [^>]*data-testid="currentPrice-container"[^>]*>\s*([\d,]+)\s*원\s*<\/span>/g)]
 const now=Date.now(), cards:Card[]=[]
 for(const v of variants){
   const o=v.offers,mpn=v.mpn
   if(v['@type']!=='Product'||typeof mpn!=='string'||!style.test(mpn)||variants.filter(other=>other.mpn===mpn).length!==1||
     typeof v.color!=='string'||!/^[가-힣A-Za-z0-9 /]{1,80}$/.test(v.color)||v.name!==group.name+' - '+v.color||
     !obj(o)||o['@type']!=='Offer'||o.url!==group.url+'/'+mpn||v['@id']!==o.url+'#color')continue
   const url=new URL(o.url).href
   const selector='<a href="'+familyPath+'/'+mpn+'" data-testid="colorway-link-'+mpn+'"'
   const start=html.indexOf(selector),end=html.indexOf('</a>',start)
   if(!footwearLinkOK(url)||start<0||end<0||end-start>12000)continue
   const link=html.slice(start,end)
   if(/aria-disabled="true"|sold-out-slash/.test(link))continue
   const chip=link.match(/<img data-testid="colorway-chip-([^"]+)"[^>]*alt="([^"]+)" src="([^"]+)"/)
   if(!chip||chip[1]!==mpn||chip[2]!==v.color)continue
   const thumbnail=typeof v.image==='string'&&footwearImageOK(v.image)&&chip[3]===
     'https://static.nike.com/a/images/t_PDP_144_v1/f_auto,q_auto:eco/'+v.image.split('/').slice(-2).join('/')?v.image:undefined
   // The displayed price belongs only to the active color, not all sibling SKUs.
   const visible=html.includes('<meta property="og:url" content="'+o.url+'"')&&
     html.includes('data-testid="product-description-style-color">스타일 번호: '+mpn+'</li>')&&
     html.includes('data-testid="product-description-color-description">현재 컬러: '+v.color+'</li>')&&
     o.priceCurrency==='KRW'&&o.itemCondition==='https://schema.org/NewCondition'&&
     typeof o.price==='number'&&Number.isSafeInteger(o.price)&&o.price>0&&o.price<=99999999&&
     amounts.length>0&&amounts.every(m=>m[1]===Number(o.price).toLocaleString('en-US'))
   const reason=(visible?'공식 표시가 '+amounts[0][1]+'원 · ':'')+'사이즈별 재고·구매 조건 미확인'
   cards.push({title:v.name+' '+mpn,provider,url,thumbnail,reason,checkedAt:now,examinedAt:now})
 }
 if(!cards.length)throw Error('unverified')
 return cards
}
export async function footwearOptions(q:string,read:(url:string)=>Promise<string>,report:(source:string,e:unknown)=>void,
 card?:(value:Card)=>void):Promise<Match[]>{
 if(!footwearQuery(q))return []
 const s=words(q),specific=/에어포스/.test(s)||code.test(q)
 // A generic color query may match a sibling SKU. Apply the actual color
 // constraint to the row below, not to the colorless family heading.
 if(!specific&&!footwearMatches(s.replace(/화이트|블랙/g,' ').trim(),'나이키 에어 포스 1 남성 신발'))return []
 try{
   const cards=readFamily(await read(familyURL)).filter(c=>footwearMatches(q,c.title))
   for(const c of cards.slice(0,specific?cards.length:4))card?.(c)
   if(cards.length)report(provider,Error('unverified'))
 }catch(e){
   report(provider,e)
   const title="나이키 에어 포스 1 '07 남성 신발"
   if(footwearMatches(q,title)){
     const now=Date.now()
     card?.({provider,title,url:familyURL,checkedAt:now,examinedAt:now,reason:'공식 페이지 연결만 제공 · 상품 옵션·가격 미확인'})
   }
 }
 // No per-size availability/order evidence. Never return a ranked price.
 return []
}
