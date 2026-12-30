import assert from 'node:assert/strict'
import test from 'node:test'
import {budgetKey,budgetProgress,filterRows,moneyInput,periodSummary,readPlans,savePlan} from '../lib/budget.ts'
import {categories} from '../lib/ledger.ts'

const empty={categories:{}}
const plan={total:90000,categories:{식비:20500,교통:2300}}
const other={categories:{건강:1200}}
const month='2026-02',kr='KRW',us='USD'
function storage(){
 const data=new Map()
 return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)}
}
const item=(id,date,amount,category='식비',extra={})=>({id,date,name:'농심 신라면',place:'My Market',note:'Weekend snack',amount,category,...extra})
const dates=s=>[s.start,s.end,s.previousStart,s.previousEnd]

test('Won and cents are parsed as integers with strict grouping and distinct blank and error states',()=>{
 for(const unit of [kr,us]){
   for(const raw of ['','  '])assert.equal(moneyInput(raw,unit),undefined)
   for(const raw of ['0','000','-1','+55','NaN','1e2','1 000','1..5','1.220','1.','1,23',',100','2,000,','01,000','1,0000','0123,400','1,000.000','$4','3원','3\n2',null,1]){
     assert.ok(Number.isNaN(moneyInput(raw,unit)),String(raw))
   }
 }
 assert.equal(moneyInput(' 1,234 ',kr),1234)
 assert.equal(moneyInput('99,999,999',kr),99999999)
 for(const raw of ['1.00','.2','1.0','100000000'])assert.ok(Number.isNaN(moneyInput(raw,kr)))
 assert.equal(moneyInput('1,234',us),123400)
 assert.equal(moneyInput('0.29',us),29)
 assert.equal(moneyInput('.01',us),1)
 assert.equal(moneyInput('1,203.5',us),120350)
 assert.equal(moneyInput('999,999.99',us),99999999)
 for(const raw of ['0.00','1,000,000','1000000.01'])assert.ok(Number.isNaN(moneyInput(raw,us)))
 assert.ok(Number.isNaN(moneyInput('10','EUR')))
})

test('Budget meter is rounded without capping overspend or inferring a missing limit',()=>{
 assert.deepEqual(budgetProgress(0,10),{remaining:10,over:0,percent:0})
 assert.deepEqual(budgetProgress(1,8),{remaining:7,over:0,percent:13})
 assert.deepEqual(budgetProgress(99,99),{remaining:0,over:0,percent:100})
 assert.deepEqual(budgetProgress(1000,300),{remaining:0,over:700,percent:333})
 for(const args of [[0],[2,0],[2,-1],[-1,2],[.1,1],[3,4.2],[NaN,4],[5,Infinity]])assert.equal(budgetProgress(...args),undefined)
})

test('Separate month and currency plans preserve other edits and an empty plan clears only that month',()=>{
 const db=storage()
 assert.notEqual(budgetKey(kr),budgetKey(us))
 assert.deepEqual(readPlans(db,kr),{})
 assert.equal(savePlan(db,kr,month,undefined,plan),'ok')
 assert.equal(savePlan(db,kr,'2026-01',undefined,other),'ok')
 assert.equal(savePlan(db,us,month,undefined,other),'ok')
 assert.deepEqual(readPlans(db,kr),{[month]:plan,'2026-01':other})
 assert.deepEqual(readPlans(db,us),{[month]:other})
 const reordered={categories:{교통:2300,식비:20500},total:90000}
 assert.equal(savePlan(db,kr,month,reordered,{categories:{},total:undefined}),'ok')
 assert.deepEqual(readPlans(db,kr),{'2026-01':other})
 assert.deepEqual(readPlans(db,us),{[month]:other})
})

test('Conflicting creation, edits and deletion leave the latest value intact',()=>{
 const db=storage()
 assert.equal(savePlan(db,kr,month,undefined,plan),'ok')
 assert.equal(savePlan(db,kr,month,undefined,empty),'conflict')
 assert.equal(savePlan(db,kr,month,plan,other),'ok')
 assert.equal(savePlan(db,kr,month,plan,empty),'conflict')
 assert.equal(savePlan(db,kr,month,{categories:{건강:1300}},plan),'conflict')
 assert.deepEqual(readPlans(db,kr),{[month]:other})
 assert.equal(savePlan(db,kr,month,other,empty),'ok')
 assert.equal(savePlan(db,kr,month,other,plan),'conflict')
 assert.deepEqual(readPlans(db,kr),{})
})

test('Malformed saved data, invalid new limits or blocked storage cannot be overwritten',()=>{
 const invalid=[null,[],{},true,{total:1},{total:0,categories:{}},{total:100000000,categories:{}},
   {categories:null},{categories:[]},{categories:{unknown:22}},{categories:{식비:'10'}},
   {categories:{식비:-4}},{categories:{교통:1.2}},{categories:{},currency:'USD'}]
 for(const value of invalid){
   const db=storage()
   assert.equal(savePlan(db,kr,month,undefined,value),'error')
   assert.equal(db.getItem(budgetKey(kr)),null)
   const raw=JSON.stringify({'2026-01':value})
   db.setItem(budgetKey(kr),raw)
   assert.equal(readPlans(db,kr),null)
   assert.equal(savePlan(db,kr,month,undefined,plan),'error')
   assert.equal(db.getItem(budgetKey(kr)),raw)
 }
 for(const raw of ['','[','null','true','[]','{"2026-13":{"categories":{}}}','{"__proto__":{"categories":{}}}']){
   const db=storage()
   db.setItem(budgetKey(kr),raw)
   assert.equal(readPlans(db,kr),null)
   assert.equal(savePlan(db,kr,month,undefined,plan),'error')
   assert.equal(db.getItem(budgetKey(kr)),raw)
 }
 const db=storage(),blocked=()=>{throw Error('Storage blocked')}
 assert.equal(savePlan(db,kr,'2026-2',undefined,plan),'error')
 assert.equal(savePlan(db,'EUR',month,undefined,plan),'error')
 assert.equal(readPlans(db,'EUR'),null)
 assert.equal(readPlans({getItem:blocked},us),null)
 assert.equal(savePlan({...db,getItem:blocked},us,month,undefined,plan),'error')
 assert.equal(savePlan({...db,setItem:blocked},us,month,undefined,plan),'error')
})

test('Period rows use only valid local purchases, dedupe by ID, and count payment totals once',()=>{
 const today=new Date(2026,1,10,0,1)
 const entries=[
   item('a','2026-02-01',1100,'식비',{quantity:3,itemAmount:1000}),
   item('b','2026-02-10',2000,'교통'),item('c','2026-02-10',2000,'식비',{receipt:'batch'}),
   item('a','2026-02-03',999),item('d','2026-01-01',110),item('e','2026-01-10',220),
   item('f','2026-01-11',123),item('g','2026-02-11',101),item('h','2026-02-00',99),
   item('i','2026-02-04',55,'x'),item('j','2026-02-09',0),null
 ]
 const snapshot=structuredClone(entries)
 const s=periodSummary(entries,month,today,'month')
 assert.deepEqual(dates(s),['2026-02-01','2026-02-10','2026-01-01','2026-01-10'])
 assert.equal(s.total,5100)
 assert.equal(s.previousTotal,330)
 assert.deepEqual(s.rows.map(row=>row.id),['b','c','a'])
 assert.deepEqual(s.byCategory,[{category:'식비',amount:3100},{category:'교통',amount:2000}])
 assert.deepEqual(entries,snapshot)
})

test('Legacy entries are untagged, explicit mismatches and unknown currencies are excluded from both periods',()=>{
 const today=new Date(2026,1,10)
 const rows=[item('a','2026-02-03',10),item('b','2026-02-03',20,'교통',{currency:'USD'}),
   item('c','2026-02-03',30,'식비',{currency:'KRW'}),item('d','2026-02-03',40,'식비',{currency:'EUR'}),
   item('e','2026-01-03',55,'식비',{currency:'USD'}),item('f','2026-01-03',44,'식비',{currency:null})]
 const a=periodSummary(rows,month,today,'month')
 const b=periodSummary(rows,month,today,'month',us)
 assert.deepEqual([a.total,a.previousTotal,b.total,b.previousTotal],[40,0,30,55])
 assert.equal(periodSummary(rows,month,today,'month','EUR').total,0)
})

test('Seven local dates and their prior week can cross calendar months, years, or daylight-saving transitions',()=>{
 const today=new Date(2026,0,2,23,58)
 const rows=['2025-12-19','2025-12-20','2025-12-26','2025-12-27','2026-01-02','2026-01-03'].map((d,i)=>item(String(i),d,2**i))
 const s=periodSummary(rows,'2026-01',today,'week')
 assert.deepEqual(dates(s),['2025-12-27','2026-01-02','2025-12-20','2025-12-26'])
 assert.deepEqual([s.total,s.previousTotal],[24,6])
 assert.deepEqual(dates(periodSummary([],'2024-02',today,'week')),['2024-02-23','2024-02-29','2024-02-16','2024-02-22'])
 assert.deepEqual(dates(periodSummary([],'2026-03',new Date(2026,2,9),'week')),['2026-03-03','2026-03-09','2026-02-24','2026-03-02'])
})

test('Current YTD compares the same date in the prior year, with leap-day clamping and closed-month boundaries',()=>{
 const today=new Date(2024,1,29)
 const entries=[item('a','2023-02-28',12),item('b','2023-03-01',14),item('c','2024-01-01',21),item('d','2024-02-29',26)]
 const y=periodSummary(entries,'2024-02',today,'year')
 assert.deepEqual(dates(y),['2024-01-01','2024-02-29','2023-01-01','2023-02-28'])
 assert.deepEqual([y.total,y.previousTotal],[47,12])
 assert.deepEqual(dates(periodSummary([],'2025-02',new Date(2026,2,31),'year')),['2025-01-01','2025-02-28','2024-01-01','2024-02-29'])
 assert.deepEqual(dates(periodSummary([],'2026-03',new Date(2026,2,31),'month')),['2026-03-01','2026-03-31','2026-02-01','2026-02-28'])
 for(const [key,date,range] of [['2024-03',today,'month'],['2024-14',today,'week'],['2024-02',new Date(NaN),'year'],['2024-02',today,'day']]){
   const empty=periodSummary(entries,key,date,range)
   assert.deepEqual(dates(empty),['','','',''])
   assert.equal(empty.total,0)
   assert.deepEqual(empty.rows,[])
 }
})

test('Search matches every word across fields and English category aliases, with an exact category filter',()=>{
 const rows=categories.map((name,i)=>item(String(i),'2026-01-01',400,name))
 const en=['food','household','transport','shopping','health','leisure','housing','subscriptions','utilities','other']
 assert.equal(en.length,categories.length)
 for(const [i,term] of en.entries()){
   assert.deepEqual(filterRows(rows,' MYmarket   '+term.toUpperCase()+'  농심신라면 snack ',''),[rows[i]])
   assert.deepEqual(filterRows(rows,'weekend',categories[i]),[rows[i]])
 }
 assert.deepEqual(filterRows(rows,'문화여가',''),[rows[5]])
 assert.deepEqual(filterRows(rows,'Food','교통'),[])
 assert.deepEqual(filterRows(rows,'','Food'),[])
 assert.deepEqual(filterRows(rows,'market missing',''),[])
 assert.deepEqual(filterRows(rows,' ',''),rows)
})
