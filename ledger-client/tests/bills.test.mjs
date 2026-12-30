import assert from 'node:assert/strict'
import test from 'node:test'
import {billsKey,occurrences,overlaps,paymentId,paymentMonth,readBills,sameBill,saveBill,validBill,validBills} from '../lib/bills.ts'
import {budgetProgress,periodSummary} from '../lib/budget.ts'
import {monthSummary,putEntry,removeEntry} from '../lib/ledger.ts'

const kr='KRW',us='USD',month='2024-02'
const rent={id:'rent-1',name:'월세',category:'주거비',amount:700000,day:31,start:'2023-01'}
const sub={id:'sub_2',name:'Music',category:'구독',amount:9000,day:7,start:'2024-01',end:'2024-03'}
const paid=(bill,when=month,date=month+'-12')=>({
  id:paymentId(bill.id,when),name:bill.name,category:bill.category,amount:bill.amount,date,place:'',note:''
})
const old=[{id:'receipt',name:'채소',category:'식비',amount:5000,date:month+'-03',place:'',note:'',receipt:'order'},
  {id:'shop',name:'신발',category:'쇼핑',amount:74500,date:month+'-01',place:'',note:''}]
const db=()=>{
  const items=new Map()
  return {getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,v)}
}

test('Month end uses the local calendar and the original day after February, with inclusive start and end',()=>{
  const due=(m,rule=rent)=>occurrences([rule],[],m,kr)[0]?.due
  assert.equal(due('2022-12'),undefined)
  assert.equal(due('2023-02'),'2023-02-28')
  assert.equal(due('2024-02'),'2024-02-29')
  assert.equal(due('2024-03'),'2024-03-31')
  assert.equal(due('2024-04'),'2024-04-30')
  assert.equal(due('2025-01'),'2025-01-31')
  assert.equal(due('2100-02'),'2100-02-28')
  assert.equal(due('2023-12',sub),undefined)
  assert.equal(due('2024-01',sub),'2024-01-07')
  assert.equal(due('2024-03',sub),'2024-03-07')
  assert.equal(due('2024-04',sub),undefined)
  assert.equal(due('2024-13'),undefined)
  assert.deepEqual(occurrences([rent,sub],[],month,kr).map(o=>o.due),['2024-02-07','2024-02-29'])
  assert.deepEqual(occurrences([rent,sub],[paid(sub)],month,kr).map(o=>o.due),['2024-02-29','2024-02-07'])
})

test('Unpaid rules never create transactions. Re-paying or editing one month replaces one row. Undo reopens only that month',()=>{
  const rules=[rent,sub],today=new Date(2024,1,29)
  const summary=rows=>periodSummary(rows,month,today,'month',kr)
  const due=rows=>occurrences(rules,rows,month,kr).reduce((s,o)=>s+(o.paid?0:o.bill.amount),0)
  const copy=structuredClone(old)
  assert.equal(due(old),709000)
  assert.equal(summary(old).total,79500)
  const first=paid(rent),rows=putEntry(putEntry(old,first),first)
  assert.equal(rows.length,3)
  assert.equal(summary(rows).total,779500)
  assert.equal(due(rows),9000)
  assert.deepEqual(budgetProgress(summary(rows).total,800000),{remaining:20500,over:0,percent:97})
  const edited=putEntry(rows,{...first,name:'변경',amount:751000,date:month+'-13'})
  assert.equal(edited.length,3)
  assert.equal(occurrences(rules,edited,month,kr).find(o=>o.paid).paid.name,'변경')
  assert.deepEqual(summary(edited).byCategory,[{category:'주거비',amount:751000},{category:'쇼핑',amount:74500},{category:'식비',amount:5000}])
  assert.equal(summary(edited).total,830500)
  assert.equal(budgetProgress(summary(edited).total,800000).over,30500)
  assert.equal(monthSummary([...edited,...edited],month,today).total,830500)
  const undone=removeEntry(edited,first.id)
  assert.equal(due(undone),709000)
  assert.deepEqual(undone,copy)
  assert.deepEqual(old,copy)
})

test('An existing manual expense can settle one due month without replacing its original ID or adding to spending',()=>{
  const manual={...paid(rent),id:'manual-1',amount:710000}
  const existing=[...old,manual]
  const linked={...manual,billRef:paymentId(rent.id,month)}
  const joined=putEntry(existing,linked)
  const summary=rows=>periodSummary(rows,month,new Date(2024,1,29),'month',kr)
  assert.equal(joined.length,existing.length)
  assert.equal(summary(existing).total,summary(joined).total)
  assert.equal(paymentMonth(linked),month)
  assert.equal(occurrences([rent],existing,month,kr)[0].paid,undefined)
  assert.equal(occurrences([rent],joined,month,kr)[0].paid.id,manual.id)
  assert.equal(occurrences([rent],joined,'2024-03',kr)[0].paid,undefined)
  const detached=putEntry(joined,manual)
  assert.equal(occurrences([rent],detached,month,kr)[0].paid,undefined)
  assert.equal(summary(detached).total,summary(existing).total)
  assert.equal(putEntry(existing,{...linked,billRef:'bill:rent-1:2024-00'}),existing)
  assert.equal(putEntry(existing,{...linked,id:paymentId(sub.id,month)}),existing)
})

test('Early and late payments count only on the actual payment date and stay linked to the due month',()=>{
  const early=paid(rent,month,'2024-01-31'),late=paid(rent,'2024-01','2024-02-02')
  const rows=[early,late],today=new Date(2024,2,31)
  assert.equal(paymentMonth(early),month)
  assert.equal(paymentMonth(late),'2024-01')
  assert.equal(occurrences([rent],rows,month,kr)[0].paid,early)
  assert.equal(occurrences([rent],rows,'2024-01',kr)[0].paid,late)
  assert.equal(occurrences([rent],rows,'2024-03',kr)[0].paid,undefined)
  assert.deepEqual(periodSummary(rows,'2024-01',today,'month',kr).rows,[early])
  assert.deepEqual(periodSummary(rows,month,today,'month',kr).rows,[late])
  assert.equal(periodSummary(rows,'2024-03',today,'year',kr).total,1400000)
  for(const id of ['legacy','bill:rent-1:2024-13','bill::2024-02','bill:other:foo:2024-02'])assert.equal(paymentMonth({id}),'')
})

test('Changing and deleting a rule preserves completed payments and other rules across reads',()=>{
  const store=db()
  const payment=paid(rent)
  store.setItem('pickprice-ledger-1',JSON.stringify([payment,...old]))
  const saved=store.getItem('pickprice-ledger-1')
  assert.deepEqual(readBills(store,kr),[])
  assert.equal(saveBill(store,kr,null,rent),'ok')
  assert.equal(saveBill(store,kr,null,sub),'ok')
  const changed={...rent,amount:720000,name:'임대료',day:23}
  assert.equal(saveBill(store,kr,rent,changed),'ok')
  const reload=readBills(store,kr)
  assert.deepEqual(reload,[changed,sub])
  assert.equal(occurrences(reload,[payment],month,kr).find(o=>o.paid).paid.amount,700000)
  assert.equal(occurrences(reload,[payment],'2024-03',kr)[1].bill.amount,720000)
  assert.equal(saveBill(store,kr,changed,null),'ok')
  assert.deepEqual(readBills(store,kr),[sub])
  assert.equal(store.getItem('pickprice-ledger-1'),saved)
})

test('USD cents and KRW stay separate even for the same rule id and month',()=>{
  const store=db(),usd={...sub,amount:1099}
  assert.notEqual(billsKey(kr),billsKey(us))
  assert.equal(saveBill(store,kr,null,sub),'ok')
  assert.equal(saveBill(store,us,null,usd),'ok')
  const rows=[{...paid(usd),currency:us},{...paid(sub),currency:kr}]
  for(const [c,b] of [[kr,sub],[us,usd]]){
    const rules=readBills(store,c)
    assert.deepEqual(rules,[b])
    assert.equal(occurrences(rules,rows,month,c)[0].paid.amount,b.amount)
    assert.equal(occurrences(rules,rows.filter(e=>e.currency!==c),month,c)[0].paid,undefined)
    assert.equal(periodSummary(rows,month,new Date(2024,1,29),'month',c).total,b.amount)
  }
  assert.equal(saveBill(store,us,usd,null),'ok')
  assert.deepEqual(readBills(store,kr),[sub])
})

test('Strict rule validation and unchanged storage for corrupt, duplicate or inaccessible data',()=>{
  const store=db()
  for(const v of [null,[],{}, {...rent,unknown:'0'},...[
    ['id',''],['id','x:y'],['id','x'.repeat(65)],['name',' '],['name','x'.repeat(101)],['day',0],['day',32],
    ['day',1.1],['day','1'],['amount',0],['amount',NaN],['amount',-1],['amount',1.2],['amount',100000000],
    ['start','2023-13'],['start','2024-1'],['end','2022-12'],['end',''],['category','unknown']
  ].map(([key,val])=>({...rent,[key]:val}))]){
    assert.equal(validBill(v),false)
    assert.equal(saveBill(store,kr,null,v),'invalid')
    assert.equal(store.getItem(billsKey(kr)),null)
  }
  for(const text of ['','null','{bad','{}',JSON.stringify([rent,rent]),JSON.stringify([rent,{...rent,id:'dup'}])]){
    store.setItem(billsKey(kr),text)
    assert.equal(readBills(store,kr),null)
    assert.equal(saveBill(store,kr,null,sub),'storage')
    assert.equal(store.getItem(billsKey(kr)),text)
  }
  assert.equal(saveBill(db(),'EUR',null,sub),'invalid')
  const bad=()=>{throw Error('blocked')}
  assert.equal(saveBill({getItem:bad},kr,null,sub),'storage')
  assert.equal(saveBill({getItem:()=>null,setItem:bad},kr,null,sub),'storage')
})

test('Overlapping duplicate schedules and stale edits fail without replacing newer state',()=>{
  const store=db()
  const copy={...sub,id:'second',category:'기타',name:'Ｍ USic ',start:'2024-03'}
  const later={...copy,start:'2024-04',end:'2024-12'}
  assert.equal(overlaps(copy,sub),true)
  assert.equal(overlaps(later,sub),false)
  assert.equal(sameBill(sub,{...sub}),true)
  assert.equal(validBills([later,sub]),true)
  assert.equal(validBills([sub,later,copy]),false)
  assert.equal(saveBill(store,kr,null,sub),'ok')
  assert.equal(saveBill(store,kr,null,sub),'changed')
  assert.equal(saveBill(store,kr,null,copy),'duplicate')
  assert.equal(saveBill(store,kr,null,later),'ok')
  assert.equal(saveBill(store,kr,later,copy),'duplicate')
  assert.equal(saveBill(store,kr,sub,copy),'invalid')
  const updated={...sub,day:19}
  assert.equal(saveBill(store,kr,sub,updated),'ok')
  assert.equal(saveBill(store,kr,sub,{...sub,day:13}),'changed')
  assert.equal(saveBill(store,kr,sub,null),'changed')
  assert.deepEqual(readBills(store,kr),[updated,later])
  assert.equal(saveBill(store,kr,updated,null),'ok')
  assert.equal(saveBill(store,kr,updated,sub),'changed')
})
