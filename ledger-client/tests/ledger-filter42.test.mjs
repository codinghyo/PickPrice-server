import assert from 'node:assert/strict'
import test from 'node:test'
import {budgetProgress,expenseMatches,filterRows,periodSummary} from '../lib/budget.ts'

// In-memory inputs to pure selectors. No access to the device ledger.
const today=new Date(2026,1,10)
const rows=[
 {id:'a',date:'2026-02-01',name:'A',place:'shop',note:'',category:'식비',amount:1100},
 {id:'b',date:'2026-02-10',name:'B',place:'market',note:'',category:'식비',amount:100},
 {id:'c',date:'2026-02-10',name:'C',place:'market',note:'',category:'생활용품',amount:300},
 {id:'d',date:'2026-02-10',name:'D',place:'market',note:'',category:'교통',amount:400,currency:'USD'}
]

test('Text filters change category amounts but never the order or budget base',()=>{
 const period=periodSummary(rows,'2026-02',today,'month','KRW')
 const snapshot=structuredClone(period)
 const result=expenseMatches(period,'  MARKET ')
 assert.deepEqual(result.rows.map(e=>e.id),['b','c'])
 assert.deepEqual(result.byCategory,[{category:'식비',amount:100},{category:'생활용품',amount:300}])
 for(const chip of result.byCategory){
   const list=filterRows(period.rows,'market',chip.category)
   assert.equal(chip.amount,list.reduce((n,e)=>n+e.amount,0))
 }
 assert.deepEqual(period,snapshot)
 assert.equal(budgetProgress(period.total,1000).over,500)
})

test('Zero matches keep the category buttons. Clearing search restores the period amounts',()=>{
 const month=periodSummary(rows,'2026-02',today,'month','KRW')
 const empty=expenseMatches(month,'unknown')
 assert.deepEqual(empty.rows,[])
 assert.deepEqual(empty.byCategory,[{category:'식비',amount:0},{category:'생활용품',amount:0}])
 for(const term of ['', '  ']){
   const restored=expenseMatches(month,term)
   assert.deepEqual(restored.byCategory,month.byCategory)
   assert.deepEqual(restored.rows,month.rows)
 }
})

test('The same English or Korean query respects a new date range and keeps dollars separate',()=>{
 const month=periodSummary(rows,'2026-02',today,'month','KRW')
 const week=periodSummary(rows,'2026-02',today,'week','KRW')
 const usd=periodSummary(rows.filter(e=>e.currency==='USD'),'2026-02',today,'week','USD')
 for(const term of ['food','식비']){
   assert.equal(expenseMatches(month,term).rows.length,2)
   assert.equal(expenseMatches(week,term).rows.length,1)
 }
 assert.deepEqual(expenseMatches(usd,'market').byCategory,[{category:'교통',amount:400}])
 assert.deepEqual(expenseMatches(week,'market transport').rows,[])
})
