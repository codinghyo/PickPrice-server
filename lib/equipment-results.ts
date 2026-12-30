import {warnedPartner} from './partner-warning.ts'
import {footwearLinkOK,footwearQuery} from './footwear.ts'
import {isGmarketLink} from './gmarket.ts'
import {sameAlternateOption} from './alternate-market.ts'
import {equipmentBrand,equipmentKey,equipmentMatches,equipmentModel,printedModel,verifiedModel,equipmentCondition} from './equipment.ts'
import type {EquipmentCard,EquipmentData} from './equipment-search.ts'
import type {ProductGroup} from './product-search.ts'
import type {Deal} from './deal-mode.ts'
import {accepted,privateQuery,sellerKey,type Match} from './live.ts'
import {currentQuote} from './value.ts'

export type EquipmentInfo={model:string;cards:EquipmentCard[];previous:Match[]}
export function equipmentOption(card?:Pick<EquipmentCard,'provider'|'url'>){
 if(!card||typeof card.url!=='string')return ''
 if(card.provider==='레이저스토어'&&card.url===new URL('https://razerstore.co.kr/product/레이저코리아-razer-바이퍼-v4-pro-블랙/5251/').href)return card.provider+':5251'
 if(card.provider==='로지텍 게이밍 스토어'&&card.url==='https://www.logitech-gamingstore.com/shop/list/item/index?no=94')return card.provider+':94'
 if(card.provider==='나이키 코리아'&&footwearLinkOK(card.url))return card.provider+':'+card.url.split('/').at(-1)
 if(isGmarketLink(card))return card.provider+':3573697220'
 const id=card.provider==='굿Buy'?card.url.match(/^https:\/\/goodbuy\.im\/product\/([1-9]\d{0,10})$/):
   card.provider==='20PERCENT'?card.url.match(/^https:\/\/20percent\.co\.kr\/i\/([1-9]\d{0,14})$/):
   card.provider==='텐바이텐'?card.url.match(/^https:\/\/www\.10x10\.co\.kr\/shopping\/category_prd\.asp\?itemid=([1-9]\d{0,14})$/i):null
 return id?card.provider+':'+id[1]:''
}

export function dealOption(d?:Deal){
 if(!d||d.kind!=='unknown')return ''
 return offerOption(d)
}
// Historical Match records have no discovery Deal.kind. Resolve their
// selected source ID, never another listing with a similar model name.
export function offerOption(d:Pick<Match,'provider'|'url'|'listing'>){
 return equipmentOption(d.provider==='굿Buy'?{provider:d.provider,url:'https://goodbuy.im/product/'+d.listing}:d)
}

export function equipmentGroupKey(title:string,source:{url:string;provider:string;listing?:string}){
   const id=equipmentKey(title)
   if(!id)return
   const model=equipmentModel(title)
   const origin=source.provider==='굿Buy'&&source.listing?'https://goodbuy.im/product/'+source.listing:source.url
   // Two listings without a model can have identical short headings.
   // Do not assign one seller's total to the other's unspecified option.
   // Peripherals can share one model heading across unlabelled colours
   // or switch types. Keep those IDs selectable and checkable separately.
   const unspecifiedPhone=/(?:갤럭시|galaxy|아이폰|iphone)/i.test(title)&&!/(?:^|\s)\d+\s*(?:GB|TB)(?![a-z])/i.test(title)
   // A watch model alone does not imply a shared band, case or connection option.
   const watch=/워치|(?:smart|galaxy|apple)\s*watch/i.test(title)
   const ambiguous=footwearQuery(title)||unspecifiedPhone||watch||/마우스|키보드|mouse|keyboard/i.test(title)&&
     !/블랙|화이트|그래파이트|핑크|실버|블루|검정색|흰색|청축|적축|갈축|저소음축|\b(?:black|white|graphite|pink|silver|blue)\b/i.test(title.replaceAll('블루투스',''))
   return 'equipment:'+JSON.stringify([id,model&&!ambiguous?'':origin])
}

// Keep variant text, including colour, installation and memory. Similar model
// numbers or a common category alone do not identify the same purchase.
export function equipmentGroups(term:string,deals:readonly Deal[],catalog?:EquipmentData,now=Date.now()):ProductGroup[]{
 const groups=new Map<string,ProductGroup & {equipment:EquipmentInfo}>()
 const linked=new Map<string,EquipmentCard>()
 const cards=catalog?.cards||[]
 const cautions=new Set(cards.filter(warnedPartner).map(c=>c.url))
 for(const card of cards){
   if(!card.sameOption||card.provider!=='텐바이텐'||!equipmentOption(card))continue
   const target=cards.find(c=>c.url===card.sameOption&&c.provider==='굿Buy')
   if(target&&equipmentOption(target)&&sameAlternateOption(target.title,card.title))linked.set(card.url,target)
 }
 function group(title:string,source:{url:string;provider:string;listing?:string}){
   if(!title||typeof title!=='string'||privateQuery(title)||!equipmentMatches(term,title))return
   const pair=linked.get(source.url)
   if(pair&&sameAlternateOption(pair.title,title)){source=pair;title=pair.title}
   const key=equipmentGroupKey(title,source)
   if(!key)return
   const model=equipmentModel(title)
   let value=groups.get(key)
   if(!value){
     value={name:title,key,kind:'related',deals:[],equipment:{model,cards:[],previous:[]}}
     groups.set(key,value)
   }
   return value
 }
 for(const d of deals){
   if(!d||cautions.has(d.url)||d.kind!=='unknown'||d.quantity!==1||!currentQuote(d,now)||!accepted({...d,shipping:null}))continue
   const primary=d.provider==='레이저몰'?cards.filter(c=>c.provider==='굿Buy'&&c.title===d.title):[]
   if(d.provider==='레이저몰'&&primary.length!==1)continue
   const g=group(d.title,primary[0]||d)
   if(!g)continue
   const model=verifiedModel(d)
   const independent=!model&&d.provider==='텐바이텐'&&d.seller===d.provider&&cards.some(c=>
     c.provider===d.provider&&c.url===d.url&&c.title===d.title&&!!equipmentOption(c)&&!c.sameOption&&
     c.fixedUnit?.amount===d.amount&&c.fixedUnit.at===d.checkedAt)
   if(!(model||independent)||equipmentCondition(g.name))continue
   g.equipment.model=model
   const index=g.deals.findIndex(r=>sellerKey(r.seller)===sellerKey(d.seller))
   if(index<0)g.deals.push(d)
   else if(g.deals[index].amount>d.amount)g.deals[index]=d
 }
 for(const r of catalog?.previous||[]){
   if(!r||cautions.has(r.url)||r.quantity!==1||!accepted({...r,reason:undefined})||r.checkedAt>now||now-r.checkedAt>7*86400000)continue
   const model=verifiedModel(r)
   if(!model||equipmentCondition(r.title))continue
   const g=group(r.title,r)
   if(g)g.equipment.model=model
   if(g&&![...g.deals,...g.equipment.previous].some(d=>sellerKey(d.seller)===sellerKey(r.seller)))g.equipment.previous.push(r)
 }
 for(const card of catalog?.cards||[]){
   if(!equipmentOption(card)||!Number.isSafeInteger(card.checkedAt)||(card.checkedAt<=0&&!(card.checkedAt===0&&isGmarketLink(card)))||card.checkedAt>now+300000)continue
   const g=group(card.title,card)
   if(g&&!g.equipment.cards.some(c=>c.url===card.url))g.equipment.cards.push(card)
 }
 for(const g of groups.values())g.deals.sort((a,b)=>a.amount-b.amount||b.checkedAt-a.checkedAt)
 return [...groups.values()].sort(compareEquipment)
}

// Only totals with live evidence enter the numeric sort. No implied ranking
// of value across models, no stale amounts and no synthetic zero prices.
export function compareEquipment(a:ProductGroup,b:ProductGroup){
 const section=(g:ProductGroup)=>g.deals.length?0:g.equipment?.previous.length?1:2
 return section(a)-section(b)||(a.deals[0]?.amount??0)-(b.deals[0]?.amount??0)||a.key.localeCompare(b.key,'ko')
}

export function deviceQuery(title:string,fallback:string,modelFromSpec?:string){
 const model=printedModel(title)||printedModel(modelFromSpec||'')
 const brand=equipmentBrand(title)
 return model?[brand,model].filter(Boolean).join(' '):fallback
}

