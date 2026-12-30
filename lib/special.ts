export const novel={name:'수족관 유래혁',size:'',barcode:'9791198547514'}
export const balms=[
 ...['에센셜 케어','모이스춰 케어','체리 샤인','스트로베리 샤인','피치 샤인','메드 리페어','오리지널 케어'].map(variant=>({name:'니베아 립케어 '+variant,size:'4.8g',barcode:''})),
 {name:'바세린 립테라피 스틱 오리지널',size:'4.8g',barcode:'8801619047552'},
 {name:'바세린 립테라피 스틱 로지립스',size:'4.8g',barcode:'8801619047545'},
 {name:'바세린 립테라피 오리지널',size:'7g',barcode:''},
 {name:'바세린 립테라피 로지립스',size:'7g',barcode:''},
 {name:'바이오더마 아토덤 립스틱',size:'4g',barcode:''},
 {name:'버츠비 비즈왁스 립밤',size:'4.25g',barcode:''},
 {name:'유리아쥬 스틱레브르',size:'4g',barcode:''},
 {name:'카멕스 클래식 립밤 스틱',size:'4.25g',barcode:''},
 {name:'멘소래담 메디케이티드 립밤',size:'3.5g',barcode:''},
 {name:'라네즈 립 글로이 밤 베리',size:'10g',barcode:''},
 {name:'토리든 솔리드인 세라마이드 립 에센스',size:'11ml',barcode:''},
 {name:'닥터브로너스 베이비 마일드 립밤',size:'4g',barcode:''}
]
export const lipPattern=/립밤|립케어|립테라피|립스틱|스틱레브르|립 글로이|립 에센스/
export const lipBrands=/니베아|바세린|바이오더마|버츠비|유리아쥬|카멕스|멘소래담|라네즈|토리든|닥터브로너스|nivea|vaseline|bioderma|burtsbees|uriage|carmex|mentholatum|laneige|torriden|bronner/i
export function balmChoices(term:string){
 const q=trim(term).replace(/^올리브영|^올영/,'')
 if(!q&&!/올리브영|올영/.test(term))return []
 const key=q.replace(/립밤|립케어|립테라피/,'')
 return [...balms.slice(11),...balms.slice(0,11)].filter(p=>!key||trim(p.name+p.size).includes(key))
}
export function isISBN(s:string){
 if(s==='9791198547538')return false // 수족관 전자책
 if(!/^97[89]\d{10}$/.test(s))return false
 return [...s].reduce((sum,d,i)=>sum+Number(d)*(i%2?3:1),0)%10===0
}
export function bookCode(term:string){
 const k=term.normalize('NFKC').replace(/[\s『』·|,-]/g,'').replace(/^ISBN(?:13)?:?/i,'')
 if(isISBN(k))return k
 if(/^(?:1198547510|(?:유래혁(?:의)?(?:장편소설)?수족관|수족관(?:유래혁(?:장편소설)?|장편소설|포스터샵)))$/.test(k))return novel.barcode
 return ''
}
const trim=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[^a-z가-힣0-9.]/g,'')
export function specialProduct(s:string){
 const isbn=bookCode(s)
 if(isbn)return isbn===novel.barcode?novel:{name:isbn,size:'',barcode:isbn}
 const q=trim(s).replace(/^올리브영|^올영/,'').replace(/^니베아립밤/,'니베아립케어').replace('모이스처','모이스춰')
 return balms.find(b=>q===trim(b.name+b.size)||b.barcode&&s===b.barcode)
}
export function specialLabel(lines:string[]){
 const raw=lines.join(' ').normalize('NFKC')
 const body=trim(raw)
 const isbn=raw.match(/ISBN(?:[\s-]*13)?\s*[:：]?\s*(97[89](?:[\s-]*\d){10})(?!\d)/i)?.[1]?.replace(/\D/g,'')
 if(/전자책|e-?book|오디오북|중고도서/i.test(raw))return null
 if(isbn&&!isISBN(isbn))return null
 if(isbn&&isISBN(isbn))return {...specialProduct(isbn)!,confident:true}
 if(body.includes('수족관')&&/유래혁|포스터샵|장편소설/.test(body))return {...novel,confident:body.includes('유래혁')}
 const nivea=/니베아|nivea/.test(body),vaseline=/바세린|vaseline/.test(body)
 const grams=new Set([...raw.replace(/(\d),(\d)/g,'$1.$2').matchAll(/(\d+(?:\.\d+)?)\s*(?:g(?![a-z])|그램)/gi)].map(m=>Number(m[1])+'g'))
 if(grams.size>1)return null
 const size=[...grams][0]||''
 const olive=[
  /바이오더마|bioderma/.test(body)&&/아토덤|atoderm/.test(body)&&/립스틱|sticklevres|lipstick|stickl[eè]vres/.test(body),
  /버츠비|burtsbees/.test(body)&&/비즈왁스|beeswax/.test(body),
  /유리아쥬|uriage/.test(body)&&/스틱레브르|sticklevres/.test(body)&&!/시카|cica/.test(body),
  /카멕스|carmex/.test(body)&&/클래식|classic/.test(body)&&(/스틱|stick/.test(body)||size==='4.25g'),
  /멘소래담|mentholatum/.test(body)&&/메디케이티드|medicated/.test(body)&&/lip|립밤/.test(body),
  /라네즈|laneige/.test(body)&&/글로이|glowy/.test(body)&&/베리|berry/.test(body)&&!/블루베리|blueberry|strawberry/.test(body),
  /토리든|torriden/.test(body)&&/솔리드인|solidin/.test(body)&&/립에센스|lipessence/.test(body),
  /닥터브로너스|bronner/.test(body)&&/베이비마일드|babymild/.test(body)&&/립밤|lipbalm/.test(body)
 ]
 if(olive.some(Boolean)){
   if(nivea||vaseline||olive.filter(Boolean).length>1||/색상선택|틴티드|tinted|withspf|spf\d/.test(body))return null
   const balm=balms[11+olive.indexOf(true)]
   const measured=raw.match(/(\d+(?:\.\d+)?)\s*ml\b/i)?.[1]
   const value=measured?measured+'ml':size
   if((measured&&size)||value&&value!==balm.size)return null
   return {name:balm.name,size:value,confident:false}
 }
 if(nivea===vaseline)return null
 const variants=[/에센셜|essential/,/모이스[춰처]|moisture/,/체리|cherry/,/스트로베리|딸기|strawberry/,/피치|복숭아|peach/,/메드리페어|medrepair/,/오리지널|original/]
 let index=-1
 if(nivea){
   const hits=variants.flatMap((re,i)=>re.test(body)?[i]:[])
   if(hits.length!==1||!(/립밤|립케어|lip|샤인|케어|shine|care|medrepair/.test(body)||size==='4.8g'))return null
   index=hits[0]
 }else{
   const rosy=/로지립스|rosylips/.test(body)
   if(rosy===/오리지널|original/.test(body)||!/립테라피|립밤|liptherapy|rosylips/.test(body))return null
   const stick=/스틱|stick/.test(body)||size==='4.8g'
   if(!stick&&size!=='7g')return null
   index=(stick?7:9)+Number(rosy)
 }
 const balm=balms[index]
 if(size&&size!==balm.size)return null
 return {name:balm.name,size,confident:false}
}
