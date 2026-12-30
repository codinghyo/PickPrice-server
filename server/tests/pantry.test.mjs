import test from 'node:test'
import assert from 'node:assert/strict'
import {pantry,pantryLinks,pantryPrice,pantryQuantity} from '../../lib/pantry.ts'
import {accepted} from '../../lib/live.ts'
import {recognizePackage} from '../../lib/package.ts'
import {rank} from '../../lib/shop.ts'

const title='부르르 제로콜라, 250ml, 30개',q='부르르 제로콜라 250ml'
const link='https://20percent.co.kr/i/123456'
const card='<a class="item" href="/i/123456"><span class="nm">'+title+'</span></a>'
const now=Date.parse('2026-12-20T16:22:00+09:00')
const page='<meta name="description" content="음료 지금 12,900원(12월 20일 10시 확인)"><h1>'+title+'</h1><p>12월 20일 10시 확인 기준 12,900원</p><span class="s-free">무료배송</span>'

test('포장만 읽고 쿠팡 판매가와 매장의 동일 수량 상품가을 비교한다',()=>{
 const pkg=recognizePackage(['부르르 제로콜라','250ml'])
 assert.equal(pkg.confident,true)
 assert.deepEqual(pantryLinks(pkg.name+' '+pkg.size,card+card),[link])
 const row=pantryPrice(q,link,page,now)
 assert.equal(row.checkedAt,Date.parse('2026-12-20T10:00:00+09:00'))
 const offer=accepted(row)
 assert.equal(offer.seller,'쿠팡')
 assert.equal(rank(0,1,[offer]).winner,'')
 assert.equal(rank(990,1,[offer]).winner,'')
 assert.equal(rank(29700,30,[offer]).delta,16800)
 assert.equal(rank(12000,30,[offer]).winner,'store')
})
test('용량·맛·수량·판매조건이 불명확하거나 다르면 자동 비교하지 않는다',()=>{
 for(const x of ['250ml','250ml, 0개','250ml, 2개 3팩','250ml, 2개 + 1개','250ml, 3개입 5팩','350ml, 30개','라임 250ml, 30개','250ml, 30개 쿠폰'])assert.equal(pantryQuantity(q,'부르르 제로콜라 '+x),null)
 assert.equal(pantryQuantity('브랜드 물티슈 캡형 100매','브랜드 물티슈 캡형, 100매, 10개'),10)
 assert.equal(pantryQuantity('브랜드 물티슈 캡형 100매','브랜드 물티슈 캡형, 50g, 100매, 10개'),null)
 assert.equal(pantryQuantity('허글리 초고농축 액상 세탁세제 코튼캔디 3L','허글리 초고농축 액상 세탁세제 코튼캔디, 3개, 3L'),3)
 assert.equal(accepted(pantryPrice(q,link,page.replace('무료배송','로켓배송'),now)).amount,12900)
 assert.equal(pantryPrice(q,link,page,now+86400000),null)
 assert.equal(pantryPrice(q,link,page.replace('12,900원','10,900원'),now),null)
 assert.equal(pantryPrice(q,link.replace('20percent.co.kr','evil.example'),page,now),null)
})
test('묶음 목록에 낱개가 뒤에 있어도 요청 수량부터 골라 상세 페이지를 연다',()=>{
 const multiple=card+card.replace('123456','123457')
 const single=card.replace('123456','123458').replace('30개','x1')
 assert.deepEqual(pantryLinks(q,multiple+single,1),[link.replace('123456','123458')])
 assert.equal(pantryQuantity('농심 신라면 120g','농심 신라면 120g 1봉지'),1)
 assert.equal(pantryQuantity('농심 신라면 120g','농심 신라면 120g'),null)
})
test('배송 배지는 필요하지 않지만 회원 전용·최소 구매·쿠폰 조건이 붙은 가격은 제외한다',()=>{
 assert.equal(accepted(pantryPrice(q,link,page.split('<span')[0],now)).amount,12900)
 for(const condition of ['로켓프레시','회원 전용','최소구매 3개','쿠폰 적용가']){
  assert.equal(pantryPrice(q,link,page.replace('무료배송',condition),now),null)
 }
})
test('다른 분류는 조회하지 않고 외부 링크를 따라가지 않는다',async()=>{
 assert.deepEqual(pantryLinks(q,card.replace('/i/123456','https://evil.example')),[])
 assert.deepEqual(await pantry('아이폰 17',async()=>assert.fail(),()=>assert.fail()),[])
})

test('food prices with an explicit partner advisory remain excluded',()=>{
 const check='<div class="judge check"><div class="v v-check">가격 확인 필요</div></div>'
 assert.equal(pantryPrice(q,link,page+check,now),null)
 assert.equal(pantryPrice(q,link,page+check.replace('가격 확인 필요','평소 가격'),now)?.amount,12900)
})
