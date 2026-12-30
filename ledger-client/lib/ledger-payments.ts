import {putEntry,removeEntry,validDate,validEntry,type Entry} from './ledger.ts'
import {occurrences,paymentId,paymentMonth,readBills,sameBill,type Bill} from './bills.ts'
import {ledgerKey} from './ledger-backup.ts'
import type {Currency} from './budget.ts'

type Store=Pick<Storage,'getItem'|'setItem'>
export type Due={bill:Bill;due:string}
export const dueKey=({bill,due}:Due)=>paymentId(bill.id,due.slice(0,7))
export function readEntries(store:Pick<Store,'getItem'>,currency:Currency):Entry[]|null{
 if(currency!=='KRW'&&currency!=='USD')return null
 try{
   const rows:unknown=JSON.parse(store.getItem(ledgerKey(currency))??'[]')
   if(!Array.isArray(rows)||!rows.every(e=>validEntry(e)&&(!('currency' in e)||e.currency===currency)))return null
   // Do not rewrite ambiguous older data. One transaction and one payment per installment.
   if(new Set(rows.map(e=>e.id)).size!==rows.length||
      new Set(rows.map(e=>e.billRef??e.id)).size!==rows.length)return null
   return rows
 }catch{return null}
}

export function paymentDraft(due:Due,today:string):Entry{
 const {bill}=due
 return {id:dueKey(due),date:due.due>today?today:due.due,amount:bill.amount,
   name:bill.name,category:bill.category,place:'',note:''}
}

export function possibleLinks(entries:Entry[],due:Due,today:string){
 const name=(s:string)=>s.replaceAll(' ','').normalize('NFKC').toLowerCase()
 const score=(e:Entry)=>(name(e.name)===name(due.bill.name)?4:0)+(e.amount===due.bill.amount?2:0)+
   (e.date.slice(0,7)===due.due.slice(0,7)?1:0)
 return entries.filter(e=>!paymentMonth(e)&&e.date<=today)
   .sort((a,b)=>score(b)-score(a)||b.date.localeCompare(a.date))
}

export type Change={entry:Entry;original?:Entry;due?:Due;remove?:boolean}
export function recordExpense(store:Store,currency:Currency,today:string,change:Change){
 const {entry,original,due,remove}=change
 if(currency!=='KRW'&&currency!=='USD')return 'invalid'
 const latest=readEntries(store,currency)
 if(!latest)return 'storage'
 if(!validDate(today)||!validEntry(entry)||(!remove&&entry.date>today)||
    (original&&entry.id!==original.id)||(remove&&(!original||due)))return 'invalid'
 const found=latest.find(e=>e.id===entry.id)
 if(JSON.stringify(found)!==JSON.stringify(original))return 'changed'
 if('currency' in entry&&entry.currency!==currency)return 'invalid'
 if(due){
   const bills=readBills(store,currency)
   if(!bills)return 'storage'
   const scheduled=occurrences(bills,latest,due.due.slice(0,7),currency)
     .find(x=>x.due===due.due&&sameBill(x.bill,due.bill))
   if(!scheduled||scheduled.paid)return 'changed'
   if((entry.billRef??entry.id)!==dueKey(due))return 'invalid'
   if(!original&&(entry.id!==dueKey(due)||entry.billRef!==undefined))return 'invalid'
   // Linking an existing expense only attaches the reference. Keep the amount,
   // actual date, category, receipt and original identity intact.
   if(original&&(paymentMonth(original)||JSON.stringify({...original,billRef:dueKey(due)})!==JSON.stringify(entry)))return 'invalid'
 }else if(!original?!!paymentMonth(entry):entry.billRef!==original.billRef&&entry.billRef!==undefined)return 'invalid'
 const rows=remove?removeEntry(latest,entry.id):putEntry(latest,entry)
 try{store.setItem(ledgerKey(currency),JSON.stringify(rows))}catch{return 'write'}
 return rows
}
