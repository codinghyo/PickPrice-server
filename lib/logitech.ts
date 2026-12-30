import {equipmentMatches} from './equipment.ts'
import {decodeText,privateQuery,type Match} from './live.ts'

const origin='https://www.logitech-gamingstore.com'
const url=origin+'/shop/list/item/index?no=94'
const provider='로지텍 게이밍 스토어'
type StoreCard={title:string;provider:string;url:string;checkedAt:number;examinedAt:number;reason:string;thumbnail?:string}

// User-supplied product permalink only. Verify the storefront heading, the
// single visible option and its native selector against the same item ID.
// The OG image is the shop favicon; use the selected option's own photo.
function option(page:string,q:string):StoreCard|undefined{
 const html=page.replace(/<!--[\s\S]*?-->/g,'')
   .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/\s+/g,' ')
 const start=html.indexOf('<div class="pd_buy_card">')
 const end=html.indexOf('<input type="hidden" name="product_fk" value="94"',start)
 if(start<0||end<=start||end-start>18000||html.lastIndexOf('<div class="pd_buy_card">')!==start)return
 const view=html.slice(start,end)
 const title=decodeText(view.match(/<div class="tit_box"> <div class="tit">([^<>]{2,100})<\/div>/)?.[1]||'')
 if(title!=='로지텍코리아 PRO X2 SUPERSTRIKE 무선 게이밍 마우스 지슈스'||!equipmentMatches(q,title)||
    !html.includes('<title>Logitech 게이밍 스토어 - '+title+'</title>')||
    view.split('class="option_card ').length!==2||view.split('class="options_detail_option"').length!==2)return
 const primary=view.match(/<button type="button" class="option_card " data-fk="([1-9]\d{0,8})" data-name="PRO X2 SUPERSTRIKE" data-price="0" data-out="([12])" *> <span class="option_card_thumb"><img src="(\/upload\/shopproduct\/options\/opt_\1_\d{13}\.png)" alt="PRO X2 SUPERSTRIKE"[^>]*><\/span> <span class="option_card_name">PRO X2 SUPERSTRIKE<\/span>/)
 if(!primary||!view.includes('<select class="shop_prd_info_select01 option_select" data-option="134" data-product="94">')||
    !view.includes('<option class="options_detail_option" value="'+primary[1]+'" data-optionname="PRO X2 SUPERSTRIKE" data-price="0" data-out="'+primary[2]+'" data-image="'+primary[3]+'"> PRO X2 SUPERSTRIKE </option>'))return
 const at=Date.now()
 const sale=view.match(/class="option_box01 border_box01 pd_price_row"> <div class="tit">판매금액<\/div> <div class="option_alt"> (?:<div class="discount01">[\d,]+<\/div> <div class="percent01">\d{1,2}%<\/div> )?<div class="price01"> <b>([1-9]\d{0,2}(?:,\d{3}){0,2})<\/b> <span>원<\/span>/)?.[1]
 const login=view.includes('class="login_chk_btn01 buy_now_btn">바로구매</a>')
 // A displayed discount and a selectable option do not prove stock or
 // that the price applies to guests. Never emit a quote, even when the
 // list displays a rate, a full amount and a crossed-out reference price.
 const reason=primary[2]==='2'?'판매처 품절 표시':
   (sale?'표시가 '+sale+'원 · ':'')+(login?'로그인 필요 · ':'')+'재고·일반가 미확인'
 return {provider,url,title,thumbnail:origin+primary[3],checkedAt:at,examinedAt:at,reason}
}
export async function logitechOptions(q:string,read:(url:string)=>Promise<string>,report:(source:string,e:unknown)=>void,
 card?:(c:StoreCard)=>void):Promise<Match[]>{
 if(privateQuery(q)||!equipmentMatches(q,'로지텍코리아 PRO X2 SUPERSTRIKE 무선 게이밍 마우스 지슈스'))return []
 try{
   const page=await read(url)
   if(page.length>4500000)throw Error('format')
   const found=option(page,q)
   if(found)card?.(found)
   report(provider,Error(found?'unverified':'format'))
 }catch(e){report(provider,e)}
 return []
}
