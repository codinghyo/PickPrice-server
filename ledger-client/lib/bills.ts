import {categories,monthLength,validEntry,type Entry} from './ledger.ts'
import type {Currency} from './budget.ts'

// A rule has an inclusive range of local calendar months. Amounts are in the
// enclosing book's minor unit. Only an explicit payment creates a ledger row.
export type Bill={
  id:string
  name:string
  amount:number
  category:string
  day:number
  start:string
  end?:string
}
export type Occurrence={bill:Bill;due:string;paid?:Entry}
type Store=Pick<Storage,'getItem'|'setItem'>
const fields=['id','name','amount','category','day','start','end'] as const
const validCurrency=(currency:Currency)=>currency==='KRW'||currency==='USD'
const validMonth=(month:unknown):month is string=>typeof month==='string'&&monthLength(month)>0
const idPattern=/^[a-zA-Z0-9_-]{1,64}$/

export function validBill(x:unknown):x is Bill{
  if(!x||typeof x!=='object'||Array.isArray(x)||Object.getPrototypeOf(x)!==Object.prototype)return false
  if(!Object.keys(x).every(k=>fields.some(key=>k===key))||
    !fields.every(key=>key==='end'||Object.hasOwn(x,key)))return false
  const b=x as Bill
  return typeof b.id==='string'&&idPattern.test(b.id)&&typeof b.name==='string'&&!!b.name.trim()&&b.name.length<=100&&
    Number.isSafeInteger(b.amount)&&b.amount>0&&b.amount<=99999999&&categories.includes(b.category)&&
    Number.isInteger(b.day)&&b.day>=1&&b.day<=31&&validMonth(b.start)&&
    (b.end===undefined||validMonth(b.end)&&b.end>=b.start)
}
export const sameBill=(a:Bill,b:Bill)=>fields.every(k=>a[k]===b[k])
const signature=(b:Bill)=>b.day+'|'+b.amount+'|'+b.name.normalize('NFKC').toLowerCase().replace(/\s+/g,'')
export {signature as billSignature}
export function overlaps(a:Bill,b:Bill):boolean{
  return (!a.end||b.start<=a.end)&&(!b.end||a.start<=b.end)&&signature(a)===signature(b)
}
export function validBills(x:unknown):x is Bill[]{
  if(!Array.isArray(x))return false
  const ids=new Set<string>(),groups=new Map<string,Bill[]>()
  for(const bill of x){
    if(!validBill(bill)||ids.has(bill.id))return false
    ids.add(bill.id)
    const key=signature(bill)
    const group=groups.get(key)
    if(group)group.push(bill)
    else groups.set(key,[bill])
  }
  // Check adjacent date ranges without reordering the user's saved list.
  for(const group of groups.values()){
    group.sort((a,b)=>a.start.localeCompare(b.start))
    for(let i=1;i<group.length;i++)if(overlaps(group[i-1],group[i]))return false
  }
  return true
}
export function billsKey(currency:Currency){
  if(!validCurrency(currency))throw new RangeError('Unsupported bill currency')
  return 'pickprice-bills-'+currency.toLowerCase()+'-1'
}
export function readBills(storage:Pick<Store,'getItem'>,currency:Currency):Bill[]|null{
  try{
    const raw=storage.getItem(billsKey(currency))
    if(raw===null)return []
    const bills:unknown=JSON.parse(raw)
    return validBills(bills)?bills:null
  }catch{return null}
}
export function saveBill(storage:Store,currency:Currency,original:Bill|null,next:Bill|null):
  'ok'|'changed'|'duplicate'|'invalid'|'storage'{
  if(!validCurrency(currency)||(!original&&!next)||(original!==null&&!validBill(original))||
    (next!==null&&!validBill(next))||(original&&next&&original.id!==next.id))return 'invalid'
  try{
    const latest=readBills(storage,currency)
    if(!latest)return 'storage'
    const index=latest.findIndex(b=>b.id===(original?.id??next?.id))
    if(original?index<0||!sameBill(original,latest[index]):index>=0)return 'changed'
    if(next){
      if(latest.some((b,i)=>i!==index&&overlaps(b,next)))return 'duplicate'
      if(index<0)latest.push(next)
      else latest[index]=next
    }else latest.splice(index,1)
    storage.setItem(billsKey(currency),JSON.stringify(latest))
    return 'ok'
  }catch{return 'storage'}
}

// Identity follows the due month, even if paid early/late or the rule changes.
// A previously recorded expense keeps its own ID and references the occurrence.
export const paymentId=(id:string,month:string)=>'bill:'+id+':'+month
export function paymentMonth(entry:Entry):string{
  const match=/^bill:([a-zA-Z0-9_-]{1,64}):(\d{4}-\d{2})$/.exec(entry.billRef??entry.id)
  return match&&validMonth(match[2])?match[2]:''
}
export function occurrences(bills:Bill[],entries:Entry[],month:string,currency:Currency):Occurrence[]{
  if(!validCurrency(currency)||!validMonth(month))return []
  const paid=new Map<string,Entry>()
  for(const entry of entries){
    if(!validEntry(entry)||('currency' in entry&&entry.currency!==currency))continue
    const ref=entry.billRef??entry.id
    if(!paid.has(ref)&&paymentMonth(entry)===month)paid.set(ref,entry)
  }
  const last=monthLength(month),seen=new Set<string>(),rows:Occurrence[]=[]
  for(const bill of bills){
    if(!validBill(bill)||bill.start>month||(bill.end&&bill.end<month)||seen.has(bill.id))continue
    seen.add(bill.id)
    const due=month+'-'+String(Math.min(last,bill.day)).padStart(2,'0')
    const payment=paid.get(paymentId(bill.id,month))
    rows.push(payment?{bill,due,paid:payment}:{bill,due})
  }
  return rows.sort((a,b)=>Number(!!a.paid)-Number(!!b.paid)||a.due.localeCompare(b.due))
}
