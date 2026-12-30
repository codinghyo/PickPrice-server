import test from 'node:test'
import assert from 'node:assert/strict'
import {accessoryIntent,catalogScore} from '../../lib/catalog-intent.ts'
import {equipmentMatches} from '../../lib/equipment.ts'
import {directoryCandidates} from '../../lib/reach.ts'
import {tradeSearch} from '../../lib/trade-search.ts'

// Local synthetic titles and responses, never a price or stock assertion.
const bands=['Apple Watch 42mm 스포츠 루프','Apple Watch 46mm Sport Loop','애플워치 메탈 밴드 44mm','스마트워치 나일론 스트랩','갤럭시워치 6 44mm 호환 스포츠밴드']
const film='스마트워치 42mm 액정 보호필름'
const watches=['스마트워치 X5S','스마트워치 보조 스트랩 포함','Apple Watch 46mm GPS Sport Band']
const diaries=['A6','B6 Slim','A5'].map(size=>'MD Notebook Diary 2027 '+size)
const ram='삼성 DDR5 16GB 노트북 메모리'
const laptops=['삼성 NT370B5L 노트북','삼성 노트북 16GB DDR5 메모리 탑재','노트북 i5 SSD 256GB DDR5 16GB']
const page=items=>items.map((s,i)=>'<a class="card" href="/product/'+(765410+i)+'"><div>쿠팡</div><div class="name">'+s+'</div></a>').join('')

test('watch parts do not become watches, including branded host aliases without the generic term',()=>{
 for(const item of [...bands,film,'Apple 44mm 스포츠 루프','스마트워치 강화유리','애플워치 메탈 시계줄']){
   assert.ok(accessoryIntent('스마트워치',item),item)
   assert.equal(equipmentMatches('스마트워치',item),false,item)
   assert.equal(catalogScore('스마트워치',item),-1,item)
 }
 for(const item of watches)assert.ok(equipmentMatches('스마트워치',item),item)
 assert.equal(equipmentMatches('애플워치',bands[0]),false)
 assert.equal(equipmentMatches('스마트워치 스트랩',film),false)
 assert.equal(equipmentMatches('스마트워치 스트랩',watches[1]),false)
 assert.equal(equipmentMatches('스마트워치 스트랩 40mm',bands[3]+' 41mm'),false)
 assert.equal(equipmentMatches('애플워치 스트랩',bands[4]),false)
})
test('directory moves host accessories and stationery to related, preserving each separate listing',()=>{
 for(const [q,related,main] of [['스마트워치',[...bands,film],watches[0]],['노트북',[...diaries,ram],laptops[0]]]){
  const d=directoryCandidates(q),result={rows:[]}
  d.observe('https://goodbuy.im/search?q='+encodeURIComponent(q),page([main,...related]))
  d.apply(result)
  assert.deepEqual(result.candidates.map(c=>c.name),[main])
  assert.deepEqual(result.accessories.map(c=>c.name),related)
  assert.ok(result.accessories.every(c=>c.reason==='related'&&!c.reference))
  assert.deepEqual(result.rows,[])
 }
})
test('laptop titles distinguish hardware, stationery and memory module listings',()=>{
 for(const item of laptops)assert.ok(equipmentMatches('노트북',item),item)
 for(const item of [...diaries,ram,'노트북용 램 DDR4 8GB'])assert.equal(equipmentMatches('노트북',item),false,item)
 assert.equal(equipmentMatches('노트북 다이어리','노트북 다이어리 스티커'),false)
 assert.equal(equipmentMatches('노트북 메모리',laptops[2]),false)
})
test('synthetic vendor search returns only requested items on host and explicit part searches',async()=>{
 const all=[...laptops,...diaries,ram,'노트북 다이어리 스티커',...watches,...bands,film]
 for(const [q,alias,expected] of [
  ['노트북','노트북',laptops],['노트북 메모리','노트북 램',[ram]],
  ['노트북 다이어리','notebook diary',diaries],['스마트워치','스마트워치',watches],
  ['스마트워치 스트랩','스마트워치 밴드',bands.slice(0,4)]
 ]){
  const seen=[]
  const data=await tradeSearch(q,{text:async url=>{
    const addr=new URL(url)
    if(addr.hostname==='goodbuy.im'&&addr.pathname==='/search'){
      const word=addr.searchParams.get('q')
      seen.push(word)
      return word===alias?page(all):'검색 결과 없음'
    }
    throw Error('timeout')
  }},false)
  assert.ok(seen.includes(alias),q)
  assert.deepEqual(data.equipment.cards.map(c=>c.title).sort(),[...expected].sort(),q)
  assert.deepEqual(data.rows,[])
 }
})

test('binding language separates paper notebooks without rejecting real laptops',()=>{
 const paper='SPRING NOTEBOOK - 무지 (GREEN)'
 for(const name of [paper,'SPIRAL BOUND NOTEBOOK A5','스프링 노트북 줄노트','종이노트 notebook']){
   assert.equal(equipmentMatches('노트북',name),false,name)
   assert.equal(catalogScore('노트북',name),-1,name)
 }
 for(const q of ['스프링 노트북','spring notebook']){
   assert.equal(equipmentMatches(q,paper),true)
   assert.equal(equipmentMatches(q,'LG 그램 노트북 16GB DDR5'),false)
 }
 assert.ok(catalogScore('스프링 노트',paper)>0)
 assert.equal(equipmentMatches('노트북 메모리','LG 그램 노트북 16GB DDR5'),false)
 assert.equal(equipmentMatches('노트북','LG 그램 노트북 16GB DDR5'),true)
 assert.equal(equipmentMatches('노트북 메모리','마이크론 노트북용 DDR4 8GB'),true)
})

import {equipmentGroups} from '../../lib/equipment-results.ts'
import {discoveryOffers} from '../../lib/deal-mode.ts'
import {partnerWarning} from '../../lib/partner-warning.ts'
test('unresolved watch variations in different listings do not share price, warnings or photos',()=>{
 const titles=['스마트워치 X5S','스마트워치 X5S','스마트워치 X5S','Apple Watch 46mm Sport Loop']
 const cards=titles.map((title,i)=>({title,url:'https://20percent.co.kr/i/'+(123450+i),provider:'20PERCENT',examinedAt:Date.now(),checkedAt:Date.now(),reason:i<2?partnerWarning:undefined}))
 const deals=discoveryOffers(cards.map((c,i)=>({...c,reason:undefined,quantity:1,amount:1234+i,shipping:null,seller:'쿠팡'})),'retail')
 const groups=equipmentGroups('스마트워치',deals,{cards:[...cards,cards[0]],previous:[]})
 assert.equal(groups.length,3)
 assert.deepEqual(groups.flatMap(g=>g.deals.map(d=>d.url)),[cards[2].url])
 assert.deepEqual(groups.map(g=>g.equipment.cards.length),[1,1,1])
 assert.deepEqual(groups.slice(1).map(g=>g.equipment.cards[0].url).sort(),[cards[0].url,cards[1].url])
})
test('watch protection shells and functional devices with a band are distinct',()=>{
 for(const name of ['스마트 워치 액정 실리콘 보호캡 LD-1010','스마트워치 보호 커버','Apple Watch protective cap 46mm']){
    assert.ok(accessoryIntent('스마트워치',name))
    assert.equal(equipmentMatches('스마트워치',name),false)
    assert.equal(catalogScore('스마트워치',name),-1)
 }
 const full='블루투스 스마트워치 웨어러블 밴드 4색 44mm 스트랩'
 assert.ok(equipmentMatches('스마트워치',full))
 assert.equal(equipmentMatches('스마트워치 스트랩',full),false)
 assert.equal(equipmentMatches('스마트워치','블루투스 스마트워치 호환 전용 교체용 밴드'),false)
})
