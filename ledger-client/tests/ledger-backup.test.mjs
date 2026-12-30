import assert from 'node:assert/strict'
import test from 'node:test'
import {ledgerKey,BackupError,exportLedger,previewLedger,maxBackupBytes} from '../lib/ledger-backup.ts'
import {budgetKey,readPlans,periodSummary} from '../lib/budget.ts'
import {billsKey,readBills,occurrences,paymentId} from '../lib/bills.ts'

// All reads and writes are to isolated, in-memory fixtures.
const kr=ledgerKey('KRW'),usd=ledgerKey('USD'),bp=budgetKey('KRW'),ub=budgetKey('USD')
const kb=billsKey('KRW'),usBills=billsKey('USD')
const locale='pickprice-locale-v1',prefs='pickprice-2-settings',mode='pickprice-buy-mode'
const sections=['ledgerKRW','budgetKRW','ledgerUSD','budgetUSD','settings']
const row=(id,amount,extra={})=>({id,date:'2025-12-31',name:'A',place:'store',note:'note',category:'생활용품',amount,...extra})
const pack=JSON.stringify
const rent={id:'rent',day:31,start:'2025-12',amount:500000,category:'주거비',name:'집세'}
const subscription={id:'music',day:1,start:'2025-12',end:'2026-02',amount:1099,category:'구독',name:'Music'}
const rentRef=paymentId(rent.id,'2025-12')
const linked=row('manual',rent.amount,{name:rent.name,category:rent.category,billRef:rentRef})
const withBills={
 [kb]:pack([rent]),[kr]:pack([linked,row('shop',300,{category:'쇼핑'})]),
 [usBills]:pack([subscription]),[usd]:pack([row(paymentId(subscription.id,'2025-12'),subscription.amount,{category:'구독'})])
}
const source={
 [kr]:pack([row('a',100),row('b',250,{quantity:2,itemAmount:200,receipt:'batch'})]),
 [usd]:pack([row('a',199,{currency:'USD'})]),
 [bp]:pack({'2025-12':{total:500,categories:{식비:150,생활용품:210}},'2026-01':{categories:{교통:120}}}),
 [ub]:pack({'2025-12':{total:1234,categories:{식비:729}}}),
 [locale]:pack({region:'US',language:'ko'}),[mode]:'wholesale',
 [prefs]:pack({goal:1300,place:'기타',samples:false,trend:true,learnLocal:true,extra:'ignored'}),
 'other-private-key':'secret','pickprice-2-log':'ignored'
}
const db=(seed={})=>{
 const data={...seed}
 const touched=[]
 return {getItem:k=>{touched.push(k);return data[k]??null},setItem:(k,v)=>{data[k]=v},removeItem:k=>{delete data[k]},data,touched}
}
const is=reason=>e=>e instanceof BackupError&&e.reason===reason
async function changedBackup(fn,seed=source){
 const {data}=JSON.parse(await exportLedger(db(seed)))
 fn(data)
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(pack(data)))
 return pack({data,sha256:Buffer.from(bytes).toString('hex')})
}

test('Export does not touch unrelated keys or opt-ins. Preview and empty selection do not write.',async()=>{
 const origin=db(source)
 const text=await exportLedger(origin)
 assert.ok(!origin.touched.includes('other-private-key')&&!origin.touched.includes('pickprice-2-log'))
 assert.doesNotMatch(text,/secret|ignored|learnLocal|trend/)
 assert.deepEqual(origin.data,source)
 const dest=db(),p=await previewLedger(dest,text)
 assert.deepEqual(dest.data,{})
 assert.throws(()=>p.restore([]),is('selection'))
 assert.throws(()=>p.restore(['other-private-key']),is('selection'))
 assert.deepEqual(dest.data,{})
 assert.deepEqual(p.stats.ledgerKRW,{added:2,same:0,conflicts:0})
 assert.deepEqual(p.stats.budgetKRW,{added:4,same:0,conflicts:0})
 assert.deepEqual(p.stats.settings,{added:5,same:0,conflicts:0})
 assert.deepEqual(p.amounts,{KRW:350,USD:199})
 assert.equal(p.locale.region,'US')
})

test('Selective restore and reopening keep won, cents, receipt fields, budgets and settings separate',async()=>{
 const text=await exportLedger(db(source)),dest=db()
 const p=await previewLedger(dest,text)
 assert.deepEqual(p.restore(['ledgerUSD','budgetUSD']),[usd,ub])
 assert.deepEqual(Object.keys(dest.data),[usd,ub])
 assert.deepEqual(JSON.parse(dest.data[usd]),JSON.parse(source[usd]))
 assert.deepEqual(JSON.parse(dest.data[ub]),JSON.parse(source[ub]))
 const reopened=db(dest.data)
 const next=await previewLedger(reopened,text)
 assert.equal(next.stats.ledgerUSD.same,1)
 next.restore(sections)
 assert.deepEqual(JSON.parse(reopened.data[kr]),JSON.parse(source[kr]).map(e=>({...e,currency:'KRW'})))
 assert.deepEqual(readPlans(reopened,'KRW'),JSON.parse(source[bp]))
 assert.deepEqual(readPlans(reopened,'USD'),JSON.parse(source[ub]))
 assert.deepEqual(JSON.parse(reopened.data[locale]),JSON.parse(source[locale]))
 assert.equal(reopened.data[mode],'wholesale')
 assert.deepEqual(JSON.parse(reopened.data[prefs]),{goal:1300,place:'기타',samples:false})
 const copy=await previewLedger(db(reopened.data),await exportLedger(reopened))
 assert.ok(Object.values(copy.stats).every(x=>x.added===0&&x.conflicts===0))
 assert.throws(()=>copy.restore(sections),is('selection'))
})

test('Local changes, old untagged IDs, repeated receipts and conflicting preferences are kept',async()=>{
 const text=await exportLedger(db(source))
 const existing={
   [kr]:pack([row('a',777),row('kept',11,{receipt:'batch'})]),
   [bp]:pack({'2025-12':{total:777,categories:{식비:150,건강:666}}}),
   [locale]:pack({language:'en',region:'KR'}),[mode]:'retail',[prefs]:pack({goal:2200,trend:true,learnLocal:false})
 }
 const dest=db(existing),p=await previewLedger(dest,text)
 assert.deepEqual(p.stats.ledgerKRW,{added:0,same:0,conflicts:2})
 assert.deepEqual(p.stats.budgetKRW,{added:2,same:1,conflicts:1})
 assert.deepEqual(p.stats.settings,{added:2,same:0,conflicts:3})
 p.restore(sections)
 assert.equal(dest.data[kr],existing[kr])
 assert.equal(dest.data[locale],existing[locale])
 assert.equal(dest.data[mode],existing[mode])
 assert.deepEqual(JSON.parse(dest.data[prefs]),{goal:2200,trend:true,learnLocal:false,place:'기타',samples:false})
 assert.deepEqual(readPlans(dest,'KRW')['2025-12'],{total:777,categories:{식비:150,건강:666,생활용품:210}})
 assert.equal((await previewLedger(db(source),text)).stats.ledgerKRW.same,2)
})

test('Bad JSON, unsupported versions, checksum mismatch, duplicate keys and oversized input fail closed',async()=>{
 const text=await exportLedger(db(source)),dest=db(source)
 for(const bad of ['',text.slice(0,-1),text.replace('"amount":100','"amount":500'),text.replace('"version":2','"version":2,"version":2')]){
   await assert.rejects(previewLedger(dest,bad),is('invalid'))
 }
 await assert.rejects(previewLedger(dest,text.replace('"version":2','"version":0')),is('version'))
 await assert.rejects(previewLedger(dest,text.replace('"version":2','"version":3')),is('version'))
 await assert.rejects(previewLedger(dest,'x'.repeat(maxBackupBytes+1)),is('size'))
 assert.deepEqual(dest.data,source)
})

test('Even with a fresh checksum, unknown fields, invalid budgets, duplicate IDs and currency errors are rejected',async()=>{
 const dest=db(source)
 for(const mutate of [
   d=>{d.KRW.entries[0].currency='USD'},d=>{delete d.USD.entries[0].currency},d=>{d.KRW.unit='cent'},
   d=>{d.USD.entries[0].amount=1.1},d=>{d.KRW.entries.push(d.KRW.entries[0])},
   d=>{d.USD.entries[0].date='2025-02-29'},d=>{d.KRW.entries[0].unknown='foo'},
   d=>{d.USD.plans['2025-12'].categories.unknown=123},d=>{d.USD.plans['2025-12'].total=0},
   d=>{d.locale.language='xx'},d=>{d.preferences.trend=true},d=>{d.mode='other'},
   d=>{d.settings='x'},d=>{d.preferences=JSON.parse('{"__proto__":123}')}
 ]){
   await assert.rejects(previewLedger(dest,await changedBackup(mutate)),is('invalid'))
 }
 assert.deepEqual(dest.data,source)
})

test('Unreadable local storage and damaged existing records cannot be replaced by an import',async()=>{
 const text=await exportLedger(db(source))
 for(const bad of [db({[kr]:'bad'}),db({[ub]:'null'}),db({[prefs]:'[]'}),db({[kr]:pack([row('a',1,{currency:'USD'})])}),{getItem(){throw Error()}}]){
   await assert.rejects(exportLedger(bad),is('storage'))
   await assert.rejects(previewLedger(bad,text),is('storage'))
 }
})

test('Preflight rejects another tab’s edit before writing any selected keys',async()=>{
 const dest=db(),p=await previewLedger(dest,await exportLedger(db(source)))
 dest.data[mode]='retail'
 assert.throws(()=>p.restore(sections),is('changed'))
 assert.deepEqual(dest.data,{[mode]:'retail'})
})

test('Each possible quota failure restores absent keys and existing raw data exactly',async()=>{
 const text=await exportLedger(db(source))
 for(let n=1;n<=7;n++){
   const seed={[kr]:pack([row('unrelated',1)]),[ub]:'{}',[prefs]:'{"learnLocal":false}'}
   const dest=db(seed)
   const write=dest.setItem
   let calls=0
   dest.setItem=(k,v)=>{if(++calls===n)throw Error('quota');write(k,v)}
   const p=await previewLedger(dest,text)
   assert.throws(()=>p.restore(sections),is('write'))
   assert.deepEqual(dest.data,seed)
 }
})

test('Concurrent changes during rollback are preserved and reported as partial',async()=>{
 const dest=db(),write=dest.setItem
 dest.setItem=(key,value)=>{
   if(key===bp){write(kr,'[]');throw Error('quota')}
   write(key,value)
 }
 const p=await previewLedger(dest,await exportLedger(db(source)))
 assert.throws(()=>p.restore(sections),is('partial'))
 assert.deepEqual(dest.data,{[kr]:'[]'})
})

test('Original v1 schema restores tagged transactions and limits while keeping local bill schedules',async()=>{
 const text=await changedBackup(d=>{d.version=1;delete d.KRW.bills;delete d.USD.bills})
 const dest=db({[kb]:pack([rent])}),p=await previewLedger(dest,text)
 assert.equal(p.version,1)
 assert.equal(p.billStats.KRW.added,0)
 p.restore(sections)
 assert.deepEqual(readBills(dest,'KRW'),[rent])
 assert.equal(dest.data[usBills],undefined)
 assert.deepEqual(readPlans(dest,'KRW'),JSON.parse(source[bp]))
 assert.deepEqual(JSON.parse(dest.data[kr]),JSON.parse(source[kr]).map(e=>({...e,currency:'KRW'})))
 const saved=JSON.parse(await exportLedger(dest)).data
 assert.equal(saved.version,2)
 assert.deepEqual(saved.KRW.bills,[rent])
 assert.deepEqual(saved.USD.bills,[])
})

test('V2 schedules and actual expenses restore together, only paid amounts count, repeat imports are idempotent',async()=>{
 const text=await exportLedger(db(withBills)),dest=db()
 const p=await previewLedger(dest,text)
 assert.equal(p.version,2)
 assert.deepEqual(p.amounts,{KRW:500300,USD:1099})
 assert.equal(p.stats.ledgerKRW.added,3)
 assert.equal(p.billStats.KRW.added,1)
 assert.deepEqual(p.restore(['ledgerKRW']),[kr,kb])
 assert.deepEqual(Object.keys(dest.data),[kr,kb])
 const reopen=db(dest.data),q=await previewLedger(reopen,text)
 assert.deepEqual(q.stats.ledgerKRW,{added:0,same:3,conflicts:0})
 assert.deepEqual(q.amounts,{KRW:0,USD:1099})
 assert.deepEqual(q.restore(['ledgerUSD']),[usd,usBills])
 for(const [currency,expected] of [['KRW',500300],['USD',1099]]){
   const bills=readBills(reopen,currency),entries=JSON.parse(reopen.data[ledgerKey(currency)])
   assert.equal(occurrences(bills,entries,'2025-12',currency)[0].paid.id,entries[0].id)
   assert.equal(occurrences(bills,entries,'2026-01',currency)[0].paid,undefined)
   assert.equal(periodSummary(entries,'2025-12',new Date(2026,3,1),'month',currency).total,expected)
   assert.equal(periodSummary(entries,'2026-01',new Date(2026,3,1),'month',currency).total,0)
 }
 const repeat=await previewLedger(reopen,text)
 assert.throws(()=>repeat.restore(sections),is('selection'))
})

test('Deleted rule does not destroy the payment in the next export and schedule-only backups add no expense',async()=>{
 const dest=db()
 const old=await previewLedger(dest,await exportLedger(db({[kr]:pack([linked])})))
 old.restore(['ledgerKRW'])
 assert.equal(dest.data[kb],undefined)
 assert.equal(JSON.parse(dest.data[kr])[0].billRef,rentRef)
 const later=await previewLedger(dest,await exportLedger(db({[kb]:pack([rent])})))
 assert.equal(later.amounts.KRW,0)
 assert.deepEqual(later.restore(['ledgerKRW']),[kb])
 assert.equal(occurrences(readBills(dest,'KRW'),JSON.parse(dest.data[kr]),'2025-12','KRW')[0].paid.id,linked.id)
})

test('Rule ID conflict, overlapping equivalent rule or unlinked old row never introduces a second payable charge',async()=>{
 const text=await exportLedger(db(withBills))
 const seedManual={...linked}
 delete seedManual.billRef
 for(const seed of [{[kb]:pack([{...rent,amount:10}])},{[kb]:pack([{...rent,name:'집 세',id:'other'}])},{[kr]:pack([seedManual])}]){
   const dest=db(seed),p=await previewLedger(dest,text)
   assert.equal(p.billStats.KRW.conflicts,1)
   assert.deepEqual(p.stats.ledgerKRW,{added:1,same:0,conflicts:2})
   assert.equal(p.amounts.KRW,300)
   p.restore(['ledgerKRW'])
   assert.equal(dest.data[kb],seed[kb])
   assert.deepEqual(JSON.parse(dest.data[kr]).map(e=>e.id),seed[kr]?['shop','manual']:['shop'])
 }
})

test('A payment cannot be restored twice under different IDs, even when linked to a manual entry',async()=>{
 for(const [local,incoming] of [[linked,row(rentRef,400000)],[row(rentRef,400000),linked],[linked,{...linked,id:'second'}]]){
   const seed={[kr]:pack([local]),[kb]:pack([rent])}
   const dest=db(seed),p=await previewLedger(dest,await exportLedger(db({[kr]:pack([incoming]),[kb]:pack([rent])})))
   assert.deepEqual(p.stats.ledgerKRW,{added:0,same:1,conflicts:1})
   assert.equal(p.amounts.KRW,0)
   assert.throws(()=>p.restore(['ledgerKRW']),is('selection'))
   assert.deepEqual(dest.data,seed)
 }
})

test('Only overlapping ranges for the same recurring bill are skipped, including shared boundary months',async()=>{
 const term=(id,start,end)=>({...rent,id,start,end})
 const local=[term('fall','2026-09','2026-11'),term('spring','2026-03','2026-05')]
 const incoming=[term('winter','2026-12','2027-02'),term('mid','2026-06','2026-08'),term('shared','2026-02','2026-03')]
 const dest=db({[kb]:pack(local)})
 const p=await previewLedger(dest,await exportLedger(db({[kb]:pack(incoming)})))
 assert.deepEqual(p.billStats.KRW,{added:2,same:0,conflicts:1})
 p.restore(['ledgerKRW'])
 assert.deepEqual(readBills(dest,'KRW'),[...local,...incoming.slice(0,2)])
})

test('Damaged bills, duplicated links and wrong file versions cannot be imported or overwrite local schedules',async()=>{
 const dest=db(source)
 for(const mutate of [
   d=>{d.version=1},d=>{delete d.USD.bills},d=>{d.KRW.bills[0].day=32},d=>{d.KRW.bills[0].unknown=true},
   d=>{d.USD.bills[0].amount=1.2},d=>{d.USD.bills[0].end='2024-12'},
   d=>{d.KRW.bills.push({...rent,name:'another'})},d=>{d.KRW.bills.push({...rent,id:'different'})},
   d=>{d.KRW.entries[0].billRef='bill:rent:2026-13'},
   d=>{d.KRW.entries.push(row(rentRef,10,{currency:'KRW'}))},
   d=>{d.version=1;delete d.KRW.bills;delete d.USD.bills}
 ])await assert.rejects(previewLedger(dest,await changedBackup(mutate,withBills)),is('invalid'))
 assert.deepEqual(dest.data,source)
 for(const seed of [{[kb]:pack([rent,rent])},{[usBills]:'bad'},{[kr]:pack([linked,row(rentRef,10)])}]){
   const bad=db(seed)
   await assert.rejects(exportLedger(bad),is('storage'))
   await assert.rejects(previewLedger(bad,await exportLedger(db(withBills))),is('storage'))
   assert.deepEqual(bad.data,seed)
 }
})

test('Paired-key guards catch concurrent edits and roll back quota failures for expenses and schedules',async()=>{
 for(const [key,other] of [[kr,kb],[kb,kr]]){
   const dest=db(),p=await previewLedger(dest,await exportLedger(db({[key]:withBills[key]})))
   dest.data[other]=withBills[other]
   assert.throws(()=>p.restore(['ledgerKRW']),is('changed'))
   assert.deepEqual(dest.data,{[other]:withBills[other]})
 }
 const text=await exportLedger(db(withBills))
 for(const key of [kr,kb,usd,usBills]){
   const seed={[kr]:pack([row('existing',10)]),[usBills]:'[]'}
   const dest=db(seed),write=dest.setItem
   dest.setItem=(k,v)=>{if(k===key)throw Error('quota');write(k,v)}
   const p=await previewLedger(dest,text)
   assert.throws(()=>p.restore(['ledgerKRW','ledgerUSD']),is('write'))
   assert.deepEqual(dest.data,seed)
 }
})
