import {categories,monthKey,shiftMonth,validEntry,type Entry} from './ledger.ts'
import {dayKey,shift} from './calendar.ts'

export type Currency='KRW'|'USD'
export type Plan={total?:number;categories:Record<string,number>}
export type Plans=Record<string,Plan>
export type Range='month'|'week'|'year'

const validCurrency=(currency:Currency)=>currency==='KRW'||currency==='USD'
const validMonth=(month:string)=>typeof month==='string'&&/^[1-9]\d{3}-(?:0[1-9]|1[0-2])$/.test(month)
const validLimit=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>0&&value<=99999999
function record(value:unknown):value is Record<string,unknown>{
 if(!value||typeof value!=='object'||Array.isArray(value))return false
 const proto=Object.getPrototypeOf(value)
 return proto===Object.prototype||proto===null
}
function validPlan(value:unknown):value is Plan{
 if(!record(value)||!record(value.categories)||!Object.hasOwn(value,'categories'))return false
 if(Object.keys(value).some(name=>name!=='categories'&&name!=='total'))return false
 return (value.total===undefined||validLimit(value.total))&&
   Object.entries(value.categories).every(([key,limit])=>categories.includes(key)&&validLimit(limit))
}

// Monetary units follow the enclosing store: whole won or integer US cents.
export function budgetKey(currency:Currency):string{
 if(!validCurrency(currency))throw new RangeError('Unsupported budget currency')
 return 'pickprice-budgets-'+currency.toLowerCase()+'-1'
}
export function readPlans(storage:Pick<Storage,'getItem'>,currency:Currency):Plans|null{
 try{
   const raw=storage.getItem(budgetKey(currency))
   if(raw===null)return {}
   const plans:unknown=JSON.parse(raw)
   if(!record(plans)||!Object.entries(plans).every(([month,plan])=>validMonth(month)&&validPlan(plan)))return null
   return plans as Plans
 }catch{return null}
}
function equalPlan(a:Plan|undefined,b:Plan|undefined){
 if(!a||!b)return a===b
 return a.total===b.total&&categories.every(key=>a.categories[key]===b.categories[key])
}
export function savePlan(storage:Pick<Storage,'getItem'|'setItem'>,currency:Currency,month:string,
 previous:Plan|undefined,next:Plan):'ok'|'conflict'|'error'{
 try{
   if(!validMonth(month)||!validPlan(next)||(previous!==undefined&&!validPlan(previous)))return 'error'
   // Re-read at save time. Preserve edits to other months and avoid silently
   // overwriting a change to this month since the user opened the editor.
   const latest=readPlans(storage,currency)
   if(!latest)return 'error'
   if(!equalPlan(latest[month],previous))return 'conflict'
   if(next.total===undefined&&Object.keys(next.categories).length===0)delete latest[month]
   else latest[month]=next
   storage.setItem(budgetKey(currency),JSON.stringify(latest))
   return 'ok'
 }catch{return 'error'}
}

// A blank removes a limit. A malformed value must never look like a blank.
export function moneyInput(s:string,currency:Currency):number|undefined{
 if(typeof s!=='string'||!validCurrency(currency))return NaN
 const raw=s.trim()
 if(!raw)return
 const match=/^(\d+|[1-9]\d{0,2}(?:,\d{3})+)?(?:\.(\d{1,2}))?$/.exec(raw)
 if(!match||currency==='KRW'&&match[2]!==undefined)return NaN
 const whole=(match[1]||'0').replaceAll(',','')
 const value=Number(currency==='USD'?whole+(match[2]||'').padEnd(2,'0'):whole)
 return validLimit(value)?value:NaN
}
export function budgetProgress(spent:number,limit?:number){
 if(!validLimit(limit)||!Number.isSafeInteger(spent)||spent<0)return
 return {remaining:Math.max(0,limit-spent),over:Math.max(0,spent-limit),percent:Math.round(100*spent/limit)}
}

type Summary={
 rows:Entry[];total:number;start:string;end:string;previousStart:string;previousEnd:string
 previousTotal:number;byCategory:{category:string;amount:number}[]
}
// Use the device's calendar, including during daylight-saving transitions.
function lastDay(month:string,day?:number){
 const [year,m]=month.split('-').map(Number)
 const end=new Date(year,m,0,12)
 if(day&&day<end.getDate())end.setDate(day)
 return end
}
export function periodSummary(entries:Entry[],month:string,today:Date,range:Range,currency:Currency='KRW'):Summary{
 const out:Summary={rows:[],total:0,start:'',end:'',previousStart:'',previousEnd:'',previousTotal:0,byCategory:[]}
 const current=monthKey(today)
 if(!current||!validCurrency(currency)||!validMonth(month)||month>current||!['month','week','year'].includes(range))return out
 const through=month===current?today.getDate():undefined
 const end=lastDay(month,through)
 out.end=dayKey(end)
 if(range==='week'){
   out.start=dayKey(shift(end,-6))
   out.previousStart=dayKey(shift(end,-13))
   out.previousEnd=dayKey(shift(end,-7))
 }else{
   const previous=shiftMonth(month,range==='year'?-12:-1)
   out.start=range==='year'?month.slice(0,4)+'-01-01':month+'-01'
   if(previous){
     out.previousStart=range==='year'?previous.slice(0,4)+'-01-01':previous+'-01'
     out.previousEnd=dayKey(lastDay(previous,through))
   }
 }
 const seen=new Set<string>(),totals=new Map<string,number>()
 for(const row of entries){
   if(!validEntry(row)||seen.has(row.id)||row.date>out.end)continue
   // Legacy rows are untagged. A tagged row must match its storage currency.
   if('currency' in row&&row.currency!==currency)continue
   seen.add(row.id)
   if(row.date>=out.start){
     out.rows.push(row)
     out.total+=row.amount
     totals.set(row.category,(totals.get(row.category)||0)+row.amount)
   }else if(row.date>=out.previousStart&&row.date<=out.previousEnd)out.previousTotal+=row.amount
 }
 out.rows.sort((a,b)=>b.date.localeCompare(a.date))
 out.byCategory=Array.from(totals,([category,amount])=>({category,amount})).sort((a,b)=>b.amount-a.amount)
 return out
}

const aliases:Record<string,string[]>={
 '식비':['food','groceries','dining'],'생활용품':['household','household supplies'],
 '교통':['transportation','transit'],'쇼핑':['shopping'],'건강':['healthcare'],
 '문화·여가':['culture','leisure','entertainment'],'기타':['other','miscellaneous'],
 '주거비':['housing','rent','월세','집세'],'구독':['subscription','subscriptions'],'공과금':['utilities','utility']
}
const compact=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[\s·]/g,'')
export function filterRows(rows:Entry[],term:string,category:string):Entry[]{
 if(category!==''&&!categories.includes(category))return []
 const words=term.split(/\s+/).map(compact).filter(Boolean)
 return rows.filter(row=>{
   if(!validEntry(row)||category&&row.category!==category)return false
   if(!words.length)return true
   const fields=[row.name,row.place,row.note,row.category,...(aliases[row.category]||[])].map(compact)
   return words.every(word=>fields.some(field=>field.includes(word)))
 })
}

// Start with the already validated period and currency. Category buttons show
// what selecting each category would return for the current search text.
export function expenseMatches(period:Pick<Summary,'rows'|'byCategory'>,term:string){
 if(!term.trim())return {rows:period.rows,byCategory:period.byCategory}
 const rows=filterRows(period.rows,term,'')
 const sums=new Map<string,number>()
 for(const row of rows)sums.set(row.category,(sums.get(row.category)||0)+row.amount)
 // Preserve button order while typing, even when a category has no matches.
 const byCategory=period.byCategory.map(({category})=>({category,amount:sums.get(category)||0}))
 return {rows,byCategory}
}
