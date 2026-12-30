import {privateModelMarker,shortModelTerm} from './equipment.ts'
// Do not export a photo, receipt, address or free-form OCR transcript as a search.
export function validRetailBarcode(value:string){
 if(typeof value!=='string'||!/^(?:\d{8}|\d{12,14})$/.test(value)||/^(\d)\1+$/.test(value))return false
 let sum=0
 for(let i=value.length-1;i>=0;i--)sum+=Number(value[i])*((value.length-1-i)%2?3:1)
 return sum%10===0
}

export function safeUSQuery(value:string):string {
 if(typeof value!=='string'||value.length>120||/[\x00-\x1f\x7f]/.test(value))return ''
 const term=value.replace(/[®™]/g,'').normalize('NFKC').trim().replace(/\s+/g,' ')
 if(validRetailBarcode(term))return term
 if(term.length<2||term.length>88||privateModelMarker(term)||!(/[a-z가-힣]{2}/i.test(term)||shortModelTerm(term))||
    /[<>@{}\\|$#?=:]|www\.|\b(?:gmail|https?|e-?mail|phone|tel|address|addressed|shipping|receipt|payment|order|invoice|subtotal|account|card|password|ssn|contact|cashier|visa|mastercard|tracking|deliver to|customer|street|avenue|boulevard|zip code)\b|영수증|고객명|주소|전화|송장|연락처|인증번호|사업자번호|카드번호|결제|주문번호|우편번호|계좌번호/i.test(term)||
    /\d{7,}|(?:\d[\s\-().]*){9,}|\b\d{1,6}\s+[\w ]{2,42}\s(?:st|dr|ln|ave|road|rd|apt|pl|pkwy|way|ct)\b/i.test(term))return ''
 return term
}
