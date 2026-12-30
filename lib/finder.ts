import {decodeText,listingCount,privateQuery,searchableQuery,sizedQuery} from './live.ts'
import {optionText} from './coupang.ts'
import {marketSuggestions} from './market.ts'
import {privateModelMarker,shortModelTerm} from './equipment.ts'

export type SearchImage={title:string;source:'굿Buy'|'에누리';id?:string;detailId?:string;previewOnly?:boolean;sharedImage?:boolean;src:string}
type Entry=Omit<SearchImage,'src'>&{image:string}
export type Similar=SearchImage&{score:number;print?:import('./artwork.ts').Agreement}
export const keyOf=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[^a-z가-힣0-9]/g,'')
// Preserve decimal points, model hyphens and token boundaries for identity.
// The loose search key would merge 1.5 L and 15 L into the same option.
const identityKey=(s:string)=>s.normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ')
export function validTerm(q:string){
 return !privateQuery(q)&&!privateModelMarker(q)&&q.length<=55&&(/[a-z가-힣]{2}/i.test(q)||shortModelTerm(q))&&
  !/[^\sa-zA-Z가-힣0-9().%+-]|(?:\d[- .]?){8}|계좌|주소|이름|고객|카드번호|신용카드|체크카드|결제|택배|수취|학교|진료|병원|처방|성명|연락처|거래|회원|인증|비밀번호|주문번호|일련번호|제조일|보험|유통기한|생년월일|여권|아파트|사번|비밀|영수증|이메일|우편번호|사업자|주민등록|환자|[가-힣]+(?:로|길)\s*\d|https?|www\./i.test(q.replace(/제로(?=\s*\d+(?:\.\d+)?\s*(?:ml|l|g|kg)(?![a-z]))/gi,'제로맛'))
}
// Limit automatic image requests to product thumbnail hosts. No photo,
// vector, source URL or tracking query is ever accepted by this endpoint.
export function allowedPhoto(url:string){
 return url.length<=360&&!url.includes('..')&&/^https:\/\/(?:thumbnail\.coupangcdn\.com\/thumbnails\/remote\/[a-z0-9]+\/image|img\.danuri\.io\/catalog-image|photo[0-9]?\.enuri\.info\/data\/images)\/[a-z0-9_./-]+\.(?:jpg|png|webp|jpeg)$/i.test(url)
}
// A brand and a shopping noun may be on separate lines, while the public
// title places a variant or flavour between them. Never split queries that
// include numbers, model codes, colours or additional purchase conditions.
function brandAndGroup(q:string){
 const [brand,category,rest]=q.trim().split(/\s+/)
 if(!rest&&brand?.length>=3&&validBrand(brand)&&nouns.has(category)&&category.length>=2)
   return {brand,category}
}
function candidates(html:string,q:string){
 const out:Entry[]=[]
 const pair=brandAndGroup(q)
 for(const [,id,card] of html.matchAll(/<a class="card" href="\/product\/([1-9]\d{0,10})">([\s\S]*?)<\/a>/g)){
   if(!card.includes('>쿠팡<')||/품절|판매종료|구매불가/.test(card))continue
   const image=card.match(/<img src="([^"]+)"/)?.[1]
   const parts=card.match(/<div class="name">([^<]{1,180})(?:<span class="opt">([\s\S]{1,280}?)<\/span>)?<\/div>/)
   if(!image||!allowedPhoto(image)||!parts)continue
   const name=decodeText(parts[1]).trim()
   const option=optionText(parts[2]||'').replace(/^-\s*/,'')
   if(!keyOf(name+option).includes(keyOf(q))&&
     (!pair||keyOf(name.trim().split(/\s/)[0])!==keyOf(pair.brand)||!keyOf(name+option).includes(pair.category)))continue
   const single=option.match(/^(.*?)(?:\s*×\s*)?1(?:개|봉|병|팩|통|캔|포|개입|입)$/)
   if(/세트|랜덤|증정|사은품|택[0-9]|배송|[+]|미니어처|미니어쳐|더블팩|트윈팩|멀티팩|기획팩|듀오팩|묶음|골라담기|본품\s*및\s*리필/.test(name+option)||
      single&&/\d$/.test(single[1])||!single&&/\d+\s*(?:개|봉|병|팩|캔|통|포|입)/.test(option))continue
   const title=(name+' '+(single?single[1]:option)).trim().replace(/\s+/g,' ')
   if(privateQuery(title)||title.length>90||/(?:^|\s)\d+\s*(개|봉|병|팩|통|캔|개입|입)(?:\s|$)/.test(name))continue
   const verified=!!single&&searchableQuery(title)&&listingCount(title,name+' '+option)===1
   out.push({...(verified?{id}:{previewOnly:true,detailId:searchableQuery(title)?id:undefined}),title,source:'굿Buy',image})
 }
 return out.sort((a,b)=>Number(!!a.previewOnly)-Number(!!b.previewOnly))
}
export function photoCandidates(q:string,good:string,market:string){
 if(!validTerm(q))return []
 const a=candidates(good,q)
 const b:Entry[]=market?marketSuggestions(market,q).filter(row=>allowedPhoto(row.image)&&searchableQuery(row.title)).map(v=>({...v,source:'에누리' as const})):[]
 const seen=new Set<string>(),out:Entry[]=[]
 const shared=new Set<string>(),images=new Map<string,string>()
 for(const {image,title} of [...a,...b]){
   const key=identityKey(title)
   if(images.has(image)&&images.get(image)!==key)shared.add(image)
   else images.set(image,key)
 }
 for(let i=0;i<Math.max(a.length,b.length)&&out.length<8;i++){
   for(const row of [a[i],b[i]]){
     if(!row||out.length===8||seen.has(identityKey(row.title))||seen.has(row.image))continue
     seen.add(identityKey(row.title));seen.add(row.image)
     out.push(shared.has(row.image)?{...row,sharedImage:true}:row)
   }
 }
 return out
}
// Only use brand names from matching public product cards. A weak first
// page is often a different size or colour from the same product family.
export function validBrand(name:string){
 return validTerm(name)&&/^[a-z가-힣]{2,18}$/i.test(name)&&!/쿠팡|정품|무료|최저가|용량|인기|단독|신형|판촉|사은품|슬림|프리미엄|대용량|초경량|신상품|할인/.test(name)
}
export function brandsToCheck(q:string,rows:Similar[]){
 const out=new Set<string>()
 for(const row of rows){
   if(row.source!=='굿Buy'||row.score<.60||!Number.isFinite(row.score))continue
   const brand=row.title.trim().split(/\s/)[0]
   if(validBrand(brand)&&keyOf(brand)!==keyOf(q)&&keyOf(row.title).includes(keyOf(q)))out.add(brand)
 }
 return [...out].slice(0,2)
}
// Targeted recheck for an on-device candidate. A cached ID by itself
// never identifies the product or its quantity. Only accept the lead photo
// of an identical single option from the normal thumbnail allowlist.
export function singlePhoto(html:string,q:string,id:string):Entry|undefined{
 if(!/^[1-9]\d{0,10}$/.test(id)||!validTerm(q)||!searchableQuery(q))return
 const head=html.match(/<h1>([^<]{1,180})<span class="h1-option">([\s\S]{1,280}?)<\/span><\/h1>/)
 const photo=html.match(/<img src="([^"]+)" alt="([^"]{1,240})"/)
 if(!head||!photo||!allowedPhoto(photo[1]))return
 const name=decodeText(head[1]).trim(),option=optionText(head[2])
 if(!name||!decodeText(photo[2]).startsWith(name+' 쿠팡')||
    !/(?:^|\s|×)1(?:개|병|팩|봉|통|캔|포)$/.test(option)||
    listingCount(q,name+' '+option)!==1||!sameOption(q,[]))return
 return {title:q,image:photo[1],source:'굿Buy',id}
}
export async function findImages(q:string,text:(url:string)=>Promise<string>,picture:(url:string)=>Promise<string>,brand='',item='',fill:''|'single'|'market'=''):Promise<SearchImage[]>{
 if(!validTerm(q)||brand&&!validBrand(brand))return []
 if(fill){
   if(brand||item||!sizedQuery(q))return []
   const term=encodeURIComponent(q)
   // A supplemental image never needs an unrelated option's bytes or a price.
   const match=(row:Entry)=>!row.previewOnly&&!row.sharedImage&&
     row.title.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ')===q.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ')
   const market=await text('https://price.enuri.com/search?keyword='+term).catch(()=>'')
   const choice=photoCandidates(q,'',market).filter(match)
   if(choice.length===1){
     const photos=await readPhotos(choice,picture)
     if(photos.length)return photos
   }
   if(fill==='market')return []
   const source=await text('https://goodbuy.im/search?q='+term).catch(()=>'')
   const singles=photoCandidates(q,source,'').filter(row=>row.id&&match(row))
   return singles.length===1?readPhotos(singles,picture):[]
 }
 if(item){
   if(brand||!/^[1-9]\d{0,10}$/.test(item)||!searchableQuery(q))return []
   const found=singlePhoto(await text('https://goodbuy.im/product/'+item).catch(()=>''),q,item)
   return found?readPhotos([found],picture):[]
 }
 const term=encodeURIComponent(q)
 const label=brand||brandAndGroup(q)?.brand
 const [good,market,brandList]=brand?[await text('https://goodbuy.im/brand/'+encodeURIComponent(brand)).catch(()=>''),'','']:await Promise.all([
   text('https://goodbuy.im/search?q='+term).catch(()=>''),
   text('https://price.enuri.com/search?keyword='+term).catch(()=>''),
   label?text('https://goodbuy.im/brand/'+encodeURIComponent(label)).catch(()=>''):''
 ])
 const rows=photoCandidates(q,brandList+good,market).filter(row=>!brand||keyOf(row.title).startsWith(keyOf(brand)))
 return readPhotos(rows,picture)
}
async function readPhotos(rows:Entry[],picture:(url:string)=>Promise<string>){
 const out:(SearchImage|undefined)[]=[]
 let next=0
 const download=async()=>{
   while(next<rows.length){
     const pos=next++
     const {image,...meta}=rows[pos]
     try{
       const raw=await picture(image)
       if(typeof raw!=='string'||raw.length>250000)continue
       // Capacitor on Android uses Base64.DEFAULT and inserts line breaks.
       const src=raw.replace(/[\r\n]/g,'')
       if(src.length<240000&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(src))out[pos]={...meta,src}
     }catch{continue}
   }
 }
 await Promise.all(Array.from({length:Math.min(rows.length,4)},download))
 return out.filter((m):m is SearchImage=>!!m)
}
export function photoMatch(sorted:Similar[]){
 const best=sorted[0]
 return best&&!best.previewOnly&&!best.sharedImage&&best.score>=.86&&(!sorted[1]||best.score-sorted[1].score>=.055)?best:undefined
}
// OCR suggestions remain local until a shopper taps one.
export function localTerms(lines:string[]){
 const rows=lines.slice(0,55).map(line=>line.normalize('NFKC').replace(/\s+/g,' ').trim())
 if(rows.some(s=>/사업자|영수증|주문번호|성명|배송지|환자|신분증|진료|처방|주민등록|직원번호|회원번호|카드번호/.test(s)))return []
 const out=new Set<string>()
 for(const row of rows){
   if(row.length<3||row.length>42||!validTerm(row)||/부가세|제품명|내용량|성분|함유|구매|할인|이상|[0-9]\s*원|매장|칼로리|kcal|냉장|사용법|제조|고객|품질|문의|주의|판매|성인|신고|배달|식품유형|판매원|보관|대한민국|배송|수량|나트륨|탄수화물|단백질|지방|영양|당류|반품|교환|made in/i.test(row))continue
   if(searchableQuery(row)||/^[가-힣a-z]{2,12}(?: [가-힣a-z]{2,12}){0,3}$/i.test(row))out.add(row)
 }
 return [...out].sort((a,b)=>Number(searchableQuery(b))-Number(searchableQuery(a))).slice(0,3)
}

// A second recognition pass must agree on a full retail specification.
// An uncertain OCR string, serial number or loose category is never enough.
export function repeatedLabel(groups:string[][]){
 if(!localTerms(groups.flat()).length)return
 const matches=new Map<string,{term:string;hits:number}>()
 for(const lines of groups){
   const seen=new Set<string>()
   for(const term of localTerms(lines)){
     if(!searchableQuery(term)||!validTerm(term)||term.length>38||term.split(/\s+/).length<3)continue
     if(!/^[a-z가-힣][a-z가-힣0-9 -.]{2,32} (?:\d{1,4}(?:\.\d{1,2})?(?:mg|ml|kg|g|l|매|장|롤)|[a-z]{1,6}-?\d{2,5}[a-z]{0,3})$/i.test(term))continue
     if(/수신|문의|등록|고유|병동|이용|식별|주문|시리얼|고객|계정|번호|학번|이력|발급|생산|사용|접수|제품코드|제조|시각|날짜|serial|license|phone|email|address/i.test(term))continue
     const key=identityKey(term)
     if(seen.has(key))continue
     seen.add(key)
     matches.set(key,{term,hits:(matches.get(key)?.hits||0)+1})
   }
 }
 if(matches.size===1){
   const found=[...matches.values()][0]
   if(found.hits>=2&&sameOption(found.term,groups.flat()))return found.term
 }
}

// Suggestions generated by the optional phone model are untrusted. Never send
// arbitrary model output or an OCR block as a query. Allow category words, and
// only consider name/model/size fields independently present in local OCR.
const nouns=new Set(('텀블러 물병 물통 보온병 컵 머그컵 립밤 립스틱 틴트 크림 화장품 선크림 세럼 로션 향수 샴푸 샤워젤 바디워시 면도기 치약 칫솔 비누 세제 물티슈 휴지 화장지 키친타월 면봉 기저귀 수건 마스크 손세정제 탈취제 섬유유연제 주방세제 '+
 '라면 컵라면 스낵 과자 우유 생수 두유 탄산수 탄산음료 음료수 에너지음료 주스 커피 원두 초콜릿 젤리 껌 캔디 쿠키 감자칩 요거트 요구르트 아이스크림 과일 바나나 사과 레몬 오렌지 소스 식용유 즉석밥 쌀 두부 치즈 계란 참치 통조림 빵 시리얼 견과류 소금 설탕 김치 '+
 '가방 백팩 지갑 벨트 선글라스 안경 우산 모자 운동화 신발 슬리퍼 양말 장갑 티셔츠 재킷 옷 손목시계 시계 스마트워치 책 소설 도서 노트 수첩 볼펜 연필 지우개 장난감 인형 블록 공 축구공 테니스공 배구공 자전거 라켓 유모차 '+
 '휴대폰 스마트폰 태블릿 노트북 마우스 키보드 헤드폰 헤드셋 이어폰 스피커 마이크 모니터 카메라 충전기 충전케이블 전선 케이블 배터리 보조배터리 건전지 리모컨 계산기 손전등 전구 선풍기 헤어드라이어 드라이기 토스터 토스터기 전기포트 밥솥 믹서기 커피머신 가습기 청소기 세탁기 전자레인지 냄비 프라이팬 그릇 접시 물컵 유리컵 도시락통 밀폐용기 가위 칼 수저 숟가락 포크 병따개 망치 공구 베개').split(' '))
const modelNumber=/^(?=[a-z0-9-]{3,20}$)[a-z]{1,6}-?\d{2,5}[a-z]{0,3}$/i
const size=/^\d{1,4}(?:\.\d{1,2})?\s*(?:ml|mg|kg|g|l|매|롤)$/i
// Compare exact base-unit decimals, never a rounded display value.
function measure(n:string,u:string){
 const shift=u==='kg'?6:u==='g'||u==='l'?3:0
 const [whole,frac='']=n.replace(',','.').split('.')
 const digits=whole+frac.padEnd(shift,'0'),cut=whole.length+shift
 const tail=digits.slice(cut).replace(/0+$/,'')
 const unit=['kg','g','mg'].includes(u)?'mg':['l','ml','cc'].includes(u)?'ml':u
 return digits.slice(0,cut).replace(/^0+(?=\d)/,'')+(tail?'.'+tail:'')+unit
}
// Keep decimal points and quantity boundaries. A label like "1.5 L"
// cannot support a 15 L or 5 L variant, even when OCR breaks before L.
function markedSizes(lines:string[],catalogue=false){
 const sizes=new Set<string>()
 const simple=lines.map(line=>line.normalize('NFKC').trim().toLowerCase()
   .replace(/(\d),(?=\d{3}(?!\d))/g,'$1')
   .replace(/밀리리터/g,'ml').replace(/리터/g,'l').replace(/밀리그램/g,'mg').replace(/킬로그램/g,'kg').replace(/그램/g,'g'))
 for(const [i,row] of simple.entries()){
   // Names can contain words like 단백질바 or 무지방. Ignore a nutrition
   // panel when reading the label, never when parsing the catalogue name.
   if(!catalogue&&/영양(?:정보|성분)|나트륨|탄수화물|(?:^|\s)(?:지방|단백질|당류)(?:\s|:|\d)|권장량|함유량|성분표/.test(row))continue
   const next=simple[i+1]||''
   const text=/(?:^|\s)\d{1,5}(?:\.\d+)?$/.test(row)&&/^(?:ml|mg|kg|g|l|cc|매|장|롤)$/.test(next)?row+next:row
   for(const m of text.matchAll(/(?:^|[^\d.])(\d+(?:[.,]\d+)?)\s*(ml|mg|kg|g|l|cc|매|장|롤)(?![a-wyz])/g)){
     sizes.add(measure(m[1],m[2]))
   }
 }
 return sizes
}
export function visibleSize(title:string,lines:string[]){
 const read=markedSizes(lines),spec=markedSizes([title],true)
 return read.size===1&&spec.size===1&&[...read][0]===[...spec][0]
}
export function uniqueSize(title:string){return markedSizes([title],true).size===1}
export function compatibleSizes(title:string,lines:string[]){
 const sizes=markedSizes([title],true)
 return [...markedSizes(lines.slice(0,150))].every(v=>sizes.has(v))
}
// The photo flow compares one item. A printed bundle or a different model
// should stay in review even when its image is identical to a single item.
const models=(s:string)=>s.normalize('NFKC').toLowerCase().split(/[^a-z0-9-]+/).filter(w=>/^[a-z]{1,6}(?:-[a-z]{1,5})?-?\d{2,5}[a-z]{0,3}(?:\d{1,2})?$/.test(w))
function multiple(s:string){
 const text=s.normalize('NFKC').toLowerCase()
 if(/더블팩|트윈팩|멀티팩|기획팩|듀오팩|묶음|골라담기|본품\s*및\s*리필|증정|랜덤|\d\s*\+\s*\d/.test(text))return true
 for(const m of text.matchAll(/(?:^|[^\d.])(\d{1,4})\s*(?:개입|개|입|봉지|봉|팩|병|캔|통|포)(?![가-힣])|(?:[×*]|\d\s*(?:ml|mg|kg|cc|g|l)\s*x|(?:^|\s)x\s+)\s*(\d{1,4})(?=$|[\s),\]])/g)){
   if(Number(m[1]||m[2])>1)return true
 }
 return false
}
export function sameOption(title:string,lines:string[]){
 const printed=lines.slice(0,150)
 if(multiple(title)||!compatibleSizes(title,printed))return false
 const listed=new Set(models(title))
 return printed.every(s=>!multiple(s)&&(/영양|나트륨|탄수화물|지방|권장|함유|단백질|당류|성분/.test(s)||models(s).every(model=>listed.has(model))))
}
export function deviceClues(answer:string,groups:string[][]){
 const empty={terms:[] as string[],spec:''}
 const lines=groups.flatMap(g=>g.slice(0,55)).map(s=>s.normalize('NFKC').trim().slice(0,125))
 if(lines.some(s=>/거래|영수증|성명|인증|사업자|처방|진료|회원|신분증|주민|학생증|휴대폰번호|전화|배송지|승인번호|카드번호|@|01[016789][- ]?\d{3,4}[- ]?\d{4}/.test(s)))return empty
 const terms:string[]=[]
 const current=answer.trim().split('|').map(x=>x.trim())
 let spec=''
 if(current.length===4&&answer.length<=150&&!/[\n\r]/.test(answer)){
   const [kind,brand,name,unit]=current
   const category=kind.split(/\s+/).reverse().find(word=>nouns.has(word))
   if(category)terms.push(category)
   const printed=(value:string)=>validTerm(value)&&lines.some(s=>{
     const text=keyOf(s),part=keyOf(value),idx=text.indexOf(part)
     if(idx<0)return false
     if(/\d/.test(value)&&(/\d/.test(text[idx-1]||'')||/\d/.test(text[idx+part.length]||'')))return false
     return true
   })
   if(category&&brand.length>=2&&brand.length<=15&&/^[가-힣a-z ]+$/i.test(brand)&&printed(brand)){
     if(name.length>=3&&name.length<=28&&printed(name)){
       const complete=[brand,name].join(' ')
       const label=unit&&size.test(unit)&&markedSizes(lines).size===1?complete+' '+unit:!unit&&modelNumber.test(name)?complete:''
       if(label&&validTerm(label)&&searchableQuery(label)&&sameOption(label,lines))spec=label
       if(modelNumber.test(name))terms.unshift(name)
     }
     terms.push(brand)
   }
 }
 // A repeated model number is more selective than camera object classes.
 const counts=new Map<string,number>()
 for(const group of groups){
   const codes=group.flatMap(v=>v.normalize('NFKC').split(/[\s,()]+/)).filter(w=>modelNumber.test(w)&&validTerm(w)).map(v=>v.toUpperCase())
   for(const code of new Set(codes))counts.set(code,(counts.get(code)||0)+1)
 }
 const repeated=[...counts.entries()].filter(([,n])=>n>1)
 if(repeated.length===1&&lines.some(line=>/[a-z가-힣]{3}/i.test(line)))terms.unshift(repeated[0][0])
 return {terms:[...new Set(terms)].filter(validTerm).slice(0,3),spec}
}
export function searchTerms(categories:string[],clues:string[]){
 const inputs=[clues[0],categories[0],clues[1],...categories.slice(1),clues[2]]
 return [...new Set(inputs.filter(q=>q&&validTerm(q)))].slice(0,3)
}
export function mergePhotos(sets:Similar[][]){
 const best=new Map<string,Similar>()
 for(const row of sets.flat()){
   if(!Number.isFinite(row.score))continue
   const id=row.title.toLowerCase().normalize('NFKC').replace(/\s+/g,'')
   const before=best.get(id)
   if(!before||before.score<row.score||before.score===row.score&&before.previewOnly&&!row.previewOnly)best.set(id,row)
 }
 return [...best.values()].sort((a,b)=>b.score-a.score).slice(0,4)
}
export function autoPhotoChoice(rows:Similar[],confident:boolean,lines:string[]){
 const top=rows[0]
 if(!top||top.sharedImage||!Number.isFinite(top.score)||top.score<(confident ? .86 : .93))return
 if(!sameOption(top.title,lines))return
 if(rows[1]&&top.score-rows[1].score<.055){
   // Only break a visual tie when both candidates explicitly state a size
   // and printed evidence rules out every competing size of this product.
   if(markedSizes(lines).size!==1||markedSizes([top.title],true).size!==1)return
   const stem=(s:string)=>identityKey(s).replace(/\d+(?:[.,]\d+)?\s*(?:ml|mg|kg|cc|g|l|매|장|롤)(?![a-z])/g,'#')
   if(rows.slice(1).some(r=>top.score-r.score<.055&&(stem(r.title)!==stem(top.title)||compatibleSizes(r.title,lines))))return
 }
 // If the catalog card omitted count, only use an almost identical
 // thumbnail to open a provisional comparison. Detail verification
 // remains mandatory before it can produce any price.
 if(top.previewOnly&&(!top.detailId||top.score<.96||!searchableQuery(top.title)))return
 return top
}
