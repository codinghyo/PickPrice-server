import {equipmentBrand,equipmentCategory,equipmentModel,equipmentTerms,modelSearch,peripheralHint,modelSection} from './equipment.ts'
import {equipmentDirectory} from './equipment-offer.ts'
import {validTerm} from './finder.ts'

const base='https://goodbuy.im'
const digital=base+'/category/digital?c='

// Use the catalogue's own Korean manufacturer names, never a user-provided
// path. A directory is only for discovery; every title still has to match.
export function equipmentPages(q:string):string[]{
 if(!modelSearch(q))return []
 const label=equipmentCategory(q)||peripheralHint(q)||modelSection(q)
 const terms=equipmentTerms(q).filter(validTerm)
 const brand=equipmentBrand(q)||equipmentBrand(terms[0]||'')
 const peripheral=label==='마우스'||label==='키보드'
 const appliance=brand&&(!!modelSection(q)||/^(청소기|로봇청소기|헤어드라이어|세탁기|냉장고|공기청정기|선풍기|에어컨|안마의자)$/.test(label)||!label&&equipmentModel(q))
 const brandPage=(peripheral||appliance||!label&&/^(로지텍|레이저)$/.test(brand))&&brand&&validTerm(brand)?
   base+'/brand/'+encodeURIComponent(brand):undefined
 const parent=/^(마이크|홈시어터|보이스레코더)$/.test(label)?178399:
   label==='마우스'?497144:label==='키보드'?(/기계식|mechanical/i.test(q)?564327:497142):
   !label&&brand==='로지텍'?497143:
   /^(보풀제거기|비디오폰|초인종|도어락|칫솔살균기|구강세정기)$/.test(label)?178627:
   label==='에그찜기'?445736:0
 const secondary=brandPage||(parent?digital+parent:undefined)
 const keyword=terms.map(s=>base+'/search?q='+encodeURIComponent(s))
 return [...new Set([equipmentDirectory(q),secondary,...keyword].filter((s):s is string=>!!s))].slice(0,3)
}

// For non-peripherals sample the next two linked pages if the primary
// page lacks enough relevant items. No unlinked page URLs are inferred.
export function moreCategoryPages(q:string,pages:ReadonlyArray<{url:string;html:string}>,hits:number){
 const label=equipmentCategory(q)||peripheralHint(q)||modelSection(q)
 if(!label||label==='마우스'||label==='키보드'||hits>=12)return []
 const requested=equipmentPages(q).find(u=>u.startsWith(digital))
 const page=pages.find(p=>p.url===requested&&p.html.length<=4500000)
 return page?numbered(page.url,page.html).slice(0,2):[]
}

// GoodBuy's first page links to several numbered pages. Read only the
// same directory's exact, bounded pagination links. Never follow HTML URLs.
function numbered(url:string,html:string){
 const result:string[]=[]
 const path=url.slice(base.length)
 const separator=url.includes('?')?'&':'?'
 for(let page=1;page<=4;page++){
   const suffix=separator+'page='+page
   const href=path+suffix
   if(html.includes('href="'+href+'"')||html.includes('href="'+href.replace('&','&amp;')+'"'))
     result.push(url+suffix)
 }
 return result
}

export function extraEquipmentPages(q:string,pages:ReadonlyArray<{url:string;html:string}>):string[]{
 const label=equipmentCategory(q)||peripheralHint(q)||modelSection(q)
 if(label!=='마우스'&&label!=='키보드'&&(label||!/^(로지텍|레이저)$/.test(equipmentBrand(q))))return []
 const byUrl=new Map(pages.map(({url,html})=>[url,html]))
 const linked=equipmentPages(q).flatMap(url=>{
   const html=byUrl.get(url)
   if(!html||html.length>4500000||url.startsWith(base+'/search?'))return []
   const links=numbered(url,html)
   return links.length?[links]:[]
 })
 // The mouse and wireless directories often overlap almost completely.
 // Sample near and far pages of the primary index. A manufacturer may
 // also link to options absent from both, so allow one more page there.
 const [primary,other]=linked
 if(!primary)return []
 const extra=[...new Set([primary[0],primary[primary.length-1]])]
 if(other&&(extra.length<2||other[0].startsWith(base+'/brand/')))extra.push(other[0])
 return extra
}
