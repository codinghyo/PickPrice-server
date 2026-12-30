import assert from 'node:assert/strict'
import test from 'node:test'
import {billsKey,occurrences,readBills,saveBill} from '../lib/bills.ts'
import {budgetProgress,periodSummary,readPlans,savePlan} from '../lib/budget.ts'
import {exportLedger,ledgerKey,previewLedger} from '../lib/ledger-backup.ts'
import {dueKey,paymentDraft,possibleLinks,readEntries,recordExpense} from '../lib/ledger-payments.ts'

const kr='KRW',us='USD',month='2024-02',today='2024-03-12'
function storage(){
  const map=new Map()
  return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}
}
const food={id:'food',date:'2024-02-10',name:'점심',amount:7000,category:'식비',place:'식당',note:'메모',receipt:'r1',quantity:2,itemAmount:3500}
const shop={id:'shop',date:'2024-02-14',name:'스피커',amount:25000,category:'쇼핑',place:'가게',note:''}
const rent={id:'housing',name:'집세',amount:600000,category:'주거비',start:'2024-01',day:31}
const streaming={id:'tv',name:'Stream TV',amount:1599,category:'구독',start:'2024-01',day:31}
const readDue=(db,c=kr,m=month)=>occurrences(readBills(db,c),readEntries(db,c),m,c)[0]
const payChange=due=>({entry:paymentDraft(due,today),due})
const total=(db,c=kr,m=month)=>periodSummary(readEntries(db,c),m,new Date(2024,2,12),'month',c).total
function save(db,c,change){
  const rows=recordExpense(db,c,today,change)
  assert.ok(Array.isArray(rows),String(rows))
  assert.deepEqual(readEntries(db,c),rows)
  return rows
}
function setup(){
  const db=storage()
  // An older untagged KRW ledger, independently tagged US cents and no rules yet.
  db.setItem('pickprice-ledger-1',JSON.stringify([food,shop]))
  db.setItem('pickprice-ledger-usd-1',JSON.stringify([{...shop,amount:3500,currency:us}]))
  assert.equal(saveBill(db,kr,null,rent),'ok')
  assert.equal(saveBill(db,us,null,streaming),'ok')
  return db
}

test('A saved installment changes actual spending once. Editing and deleting it preserve legacy purchases and reopen the due month',()=>{
  const db=setup(),due=readDue(db),payment=payChange(due)
  const usd=db.getItem(ledgerKey(us))
  assert.equal(due.due,'2024-02-29')
  assert.equal(payment.entry.id,'bill:housing:2024-02')
  assert.equal(total(db),32000)
  save(db,kr,payment)
  assert.equal(total(db),632000)
  assert.deepEqual(readDue(db).paid,payment.entry)
  assert.equal(recordExpense(db,kr,today,payment),'changed')
  const adjusted={...payment.entry,amount:625000,date:'2024-02-28'}
  save(db,kr,{entry:adjusted,original:payment.entry})
  assert.equal(total(db),657000)
  assert.equal(readDue(db).paid.amount,625000)
  assert.equal(recordExpense(db,kr,today,{entry:payment.entry,original:payment.entry,remove:true}),'changed')
  save(db,kr,{original:adjusted,entry:adjusted,remove:true})
  assert.equal(readDue(db).paid,undefined)
  assert.deepEqual(readEntries(db,kr),[food,shop])
  assert.equal(total(db),32000)
  assert.equal(db.getItem(ledgerKey(us)),usd)
  save(db,kr,payment)
  assert.equal(saveBill(db,kr,rent,null),'ok')
  assert.equal(readDue(db),undefined)
  assert.equal(total(db),632000)
})

test('An early payment and a late payment use their actual month for spending and their due months for status',()=>{
  const db=setup(),jan=readDue(db,us,'2024-01'),mar=readDue(db,us,'2024-03')
  const late={...paymentDraft(jan,today),date:'2024-02-05'}
  const early=paymentDraft(mar,'2024-02-28')
  assert.equal(early.date,'2024-02-28')
  save(db,us,{entry:late,due:jan})
  save(db,us,{entry:early,due:mar})
  assert.equal(total(db,us,'2024-01'),0)
  assert.equal(total(db,us),3500+1599*2)
  assert.equal(total(db,us,'2024-03'),0)
  assert.deepEqual(readDue(db,us,'2024-01').paid,late)
  assert.deepEqual(readDue(db,us,'2024-03').paid,early)
  assert.equal(readDue(db,us).paid,undefined)
  save(db,us,{entry:{...early,date:'2024-03-01',amount:1999},original:early})
  assert.equal(total(db,us),5099)
  assert.equal(total(db,us,'2024-03'),1999)
  assert.equal(total(db),32000)
})

test('Explicit linking preserves the receipt, identity and amount. Unlinking does not delete or duplicate an expense',()=>{
  const db=setup(),due=readDue(db),entry={...food,billRef:dueKey(due)}
  const likely={...shop,id:'manual',name:'집 세',date:'2024-01-30',amount:rent.amount}
  const future={...likely,id:'future',date:'2024-04-30'}
  assert.deepEqual(possibleLinks([shop,likely,future,entry,paymentDraft(due,today)],due,today),[likely,shop])
  assert.equal(recordExpense(db,kr,today,{entry,original:food}),'invalid')
  assert.equal(recordExpense(db,kr,today,{entry:{...entry,amount:rent.amount},original:food,due}),'invalid')
  save(db,kr,{entry,original:food,due})
  assert.deepEqual(readDue(db).paid,entry)
  assert.equal(total(db),32000)
  assert.equal(recordExpense(db,kr,today,payChange(due)),'changed')
  assert.equal(recordExpense(db,kr,today,{entry:{...shop,billRef:entry.billRef},original:shop,due}),'changed')
  assert.equal(recordExpense(db,kr,today,{entry:{...entry,billRef:'bill:housing:2024-01'},original:entry}),'invalid')
  save(db,kr,{entry:food,original:entry})
  assert.deepEqual(readEntries(db,kr),[food,shop])
  assert.equal(readDue(db).paid,undefined)
  assert.equal(total(db),32000)
})

test('Stale dialogs cannot overwrite a changed rule or expense. Unrelated transactions survive a payment',()=>{
  const db=setup(),draft=payChange(readDue(db)),changed={...rent,amount:650000}
  assert.equal(saveBill(db,kr,rent,changed),'ok')
  assert.equal(recordExpense(db,kr,today,draft),'changed')
  const refreshed=payChange(readDue(db))
  const edited={...shop,note:'수정'}
  save(db,kr,{entry:edited,original:shop})
  assert.equal(recordExpense(db,kr,today,{entry:{...shop,billRef:dueKey(refreshed.due)},original:shop,due:refreshed.due}),'changed')
  assert.equal(readDue(db).paid,undefined)
  save(db,kr,refreshed)
  assert.deepEqual(readEntries(db,kr),[refreshed.entry,edited,food])
  const removed=payChange(readDue(db,us))
  assert.equal(saveBill(db,us,streaming,null),'ok')
  assert.equal(recordExpense(db,us,today,removed),'changed')
  assert.equal(total(db,us),3500)
})

test('Invalid changes and a failed storage write leave the saved ledger and due status untouched',()=>{
  const db=setup(),{entry,due}=payChange(readDue(db)),before=db.getItem(ledgerKey(kr))
  assert.equal(readEntries(db,'EUR'),null)
  assert.equal(recordExpense(db,'EUR',today,{entry:{...shop,id:'new'}}),'invalid')
  for(const change of [
    {entry}, {entry,due,remove:true}, {entry:{...entry,date:'2024-02-30'},due},
    {entry:{...entry,date:'2024-03-13'},due}, {entry:{...entry,amount:0},due},
    {entry:{...entry,currency:us},due}, {entry:{...entry,id:'bill:housing:2024-01'},due},
    {entry:{...entry,id:'new',billRef:dueKey(due)},due},
    {entry:food,original:shop}
  ])assert.equal(recordExpense(db,kr,today,change),'invalid')
  const blocked=()=>{throw Error('unavailable')}
  assert.equal(recordExpense({...db,getItem:blocked},kr,today,{entry,due}),'storage')
  assert.equal(recordExpense({...db,setItem:blocked},kr,today,{entry,due}),'write')
  assert.equal(readDue(db).paid,undefined)
  db.setItem(billsKey(kr),'bad')
  assert.equal(recordExpense(db,kr,today,{entry,due}),'storage')
  assert.equal(db.getItem(ledgerKey(kr)),before)
})

test('Unreadable ledgers, duplicate ids and duplicate installment references are preserved for recovery',()=>{
  const db=setup(),payment=payChange(readDue(db)),ref=payment.entry.id
  for(const text of ['','bad','{}','null',...[
    [food,food],[{...food,currency:us}],[{...food,billRef:'bad'}],
    [payment.entry,{...food,billRef:ref}],[{...food,billRef:ref},{...shop,billRef:ref}]
  ].map(rows=>JSON.stringify(rows))]){
    db.setItem(ledgerKey(kr),text)
    assert.equal(readEntries(db,kr),null)
    assert.equal(recordExpense(db,kr,today,payment),'storage')
    assert.equal(db.getItem(ledgerKey(kr)),text)
    assert.equal(total(db,us),3500)
  }
})

test('Backup and explicit restore carry payments, manual links and budgets independently per currency',async()=>{
  const db=setup(),dest=storage(),due=readDue(db,us),manual=readEntries(db,us)[0]
  save(db,kr,payChange(readDue(db)))
  save(db,us,{entry:{...manual,billRef:dueKey(due)},original:manual,due})
  assert.equal(savePlan(db,kr,month,undefined,{total:650000,categories:{주거비:600000}}),'ok')
  assert.equal(savePlan(db,us,month,undefined,{total:3000,categories:{구독:1599}}),'ok')
  const backup=await exportLedger(db)
  const preview=await previewLedger(dest,backup)
  assert.deepEqual(readEntries(dest,kr),[])
  assert.deepEqual(readBills(dest,us),[])
  preview.restore(['ledgerKRW','budgetKRW'])
  assert.equal(total(dest),632000)
  assert.equal(budgetProgress(total(dest),readPlans(dest,kr)[month].total).remaining,18000)
  assert.equal(total(dest,us),0)
  assert.equal(readDue(dest,us),undefined)
  const next=await previewLedger(dest,backup)
  assert.equal(next.stats.ledgerKRW.added,0)
  next.restore(['ledgerUSD','budgetUSD'])
  assert.equal(total(dest,us),3500)
  assert.equal(budgetProgress(total(dest,us),readPlans(dest,us)[month].total).over,500)
  assert.equal(readDue(dest,us).paid.id,manual.id)
  assert.equal(readDue(dest).paid.id,dueKey(readDue(db)))
  assert.equal(recordExpense(dest,us,today,payChange(due)),'changed')
  assert.equal(recordExpense(dest,kr,today,payChange(readDue(db))),'changed')
  const repeat=await previewLedger(dest,backup)
  assert.ok(Object.values(repeat.stats).every(s=>s.added===0&&s.conflicts===0))
  assert.equal(total(dest),632000)
})
