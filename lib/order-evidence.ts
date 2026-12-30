// Each statement is independent. A seller can expose its shipping tariff
// without disclosing stock or the minimum order. Never infer either.
export type OrderEvidence={stock?:string;order?:string;shipping?:string}
type RecordValue=Record<string,unknown>
const fields=(v:unknown):RecordValue=>v&&typeof v==='object'&&!Array.isArray(v)?v as RecordValue:{}

export function orderFacts(m:{shipping:number|null;evidence?:OrderEvidence;reason?:string;channel?:string}){
 if(!m.evidence||m.channel||m.reason)return {}
 const text=(s?:string)=>typeof s==='string'&&s.length<=100&&!/[<>\x00-\x1f]/.test(s)?s.trim():''
 const evidence:OrderEvidence={}
 const stock=text(m.evidence.stock),order=text(m.evidence.order),fee=text(m.evidence.shipping)
 if(stock)evidence.stock=stock
 if(order)evidence.order=order
 const n=m.shipping
 if(fee&&typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=99999999)evidence.shipping=fee
 if(!Object.keys(evidence).length)return {}
 return {evidence,...(stock&&order&&evidence.shipping&&typeof n==='number'?{shipping:n}:{})}
}

// Only an explicit KRW flat fee for a single Korean shipping zone is
// comparable. Destination alone and free returns never imply free delivery.
export function domesticShipping(sale:RecordValue):number|null{
 const items=Array.isArray(sale.shippingDetails)?sale.shippingDetails:[sale.shippingDetails]
 if(items.length!==1||'eligibleTransactionVolume' in sale||'eligibleQuantity' in sale||
    'eligibleRegion' in sale||'ineligibleRegion' in sale)return null
 const detail=fields(items[0])
 if(detail['@type']!=='OfferShippingDetails'||Object.keys(detail).some(k=>
   !['@type','shippingDestination','shippingRate','deliveryTime'].includes(k)))return null
 const target=fields(detail.shippingDestination)
 if(target['@type']!=='DefinedRegion'||target.addressCountry!=='KR'||
    Object.keys(target).some(k=>k!=='@type'&&k!=='addressCountry'))return null
 const fee=fields(detail.shippingRate)
 if(fee['@type']!=='MonetaryAmount'||fee.currency!=='KRW'||
    Object.keys(fee).some(k=>k!=='@type'&&k!=='currency'&&k!=='value'))return null
 const rate=fee.value
 if(typeof rate==='string'&&/^(?:0|[1-9]\d{0,7})$/.test(rate))return Number(rate)
 return typeof rate==='number'&&Number.isSafeInteger(rate)&&rate>=0&&rate<=99999999?rate:null
}

// Evaluate the threshold only against this complete order's item price.
// A second product, membership, or an unspecified rate is never assumed.
export function statedFee(policy:string,amount:number){
 const raw=policy.replace(/\s+/g,'')
 if(!Number.isSafeInteger(amount)||amount<=0||amount>99999999)return
 if(/^(?:(?:업체|텐바이텐|기본)?무료배송|무료|0원|배송비0원)$/.test(raw))
   return {shipping:0,basis:'무료배송 명시'}
 // A vendor-specific allowance is for this SKU alone. Both labels must
 // name the same vendor. Do not add other purchases to meet the minimum.
 const named=raw.match(/^업체조건배송배송비안내([가-힣a-zA-Z0-9()_-]{2,40})제품으로만([1-9]\d{0,2}(?:,\d{3}){0,2})원이상구매시무료배송됩니다\.배송비\(([1-9]\d{0,2}(?:,\d{3}){0,2})원\)\1상품더보기$/)
 const conditional=raw.match(/^업체조건배송([1-9]\d{0,2}(?:,\d{3}){0,2})원이상구매시무료배송(?:됩니다\.?)?배송비\(([1-9]\d{0,2}(?:,\d{3}){0,2})원\)$/)
 const normalized=named?named[3]+'원('+named[2]+'원이상구매시무료)':conditional?conditional[2]+'원('+conditional[1]+'원이상구매시무료)':raw
 const match=normalized.match(/^(?:배송비)?([1-9]\d{0,2}(?:,\d{3}){0,2})원(?:\(([1-9]\d{0,2}(?:,\d{3}){0,2})원이상구매시무료(?:배송)?\))?$/)
 if(!match)return
 const fee=Number(match[1].replaceAll(',','')),threshold=Number(match[2]?.replaceAll(',',''))
 if(fee>99999999||threshold>99999999)return
 if(!match[2])return {shipping:fee,basis:'기본 배송비 명시'}
 return {shipping:amount>=threshold?0:fee,basis:(named?'같은 업체 ':'')+match[2]+'원 이상 무료 · 미만 '+match[1]+'원'}
}
