import {validEntry,type Entry} from './ledger.ts'
import {budgetKey,readPlans,type Currency,type Plans} from './budget.ts'
import {billsKey,billSignature,overlaps,paymentMonth,readBills,sameBill,validBills,type Bill} from './bills.ts'

// Only this allowlist is ever read or restored. No session, history, pictures,
// learning data, notification permissions or consent flags enter the file.
const currencies=['KRW','USD'] as const
export const ledgerKey=(currency:Currency)=>currency==='USD'?'pickprice-ledger-usd-1':'pickprice-ledger-1'
const localeKey='pickprice-locale-v1',modeKey='pickprice-buy-mode',prefsKey='pickprice-2-settings'
const keys=[...currencies.flatMap(c=>[ledgerKey(c),billsKey(c),budgetKey(c)]),localeKey,modeKey,prefsKey]
type Store=Pick<Storage,'getItem'|'setItem'|'removeItem'>
type Locale={language:'ko'|'en';region:'KR'|'US'}
type Mode='retail'|'wholesale'
type Preferences={goal?:number;place?:string;samples?:boolean}
type Book={currency:Currency;unit:'won'|'cent';entries:Entry[];bills:Bill[];plans:Plans}
type Data={format:'PickPrice.ledger';version:1|2;createdAt:string;KRW:Book;USD:Book;locale:Locale|null;mode:Mode|null;preferences:Preferences}
type Issue='size'|'version'|'invalid'|'storage'|'crypto'|'changed'|'write'|'partial'|'selection'
export class BackupError extends Error {
 constructor(reason:Issue){super(reason);this.reason=reason}
 readonly reason:Issue
}
function requireValue(ok:unknown,issue:Issue='invalid'):asserts ok{if(!ok)throw new BackupError(issue)}
export const maxBackupBytes=12*1024*1024
const encode=(text:string)=>new TextEncoder().encode(text)
const parse=(s:string):unknown=>JSON.parse(s)
function object(v:unknown):v is Record<string,unknown>{
 return v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype
}
function shape(v:unknown,keys:string[]):v is Record<string,unknown>{
 return object(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k))
}
function locale(v:unknown):v is Locale{
 return shape(v,['language','region'])&&(v.language==='ko'||v.language==='en')&&(v.region==='KR'||v.region==='US')
}
function mode(v:unknown):v is Mode{return v==='retail'||v==='wholesale'}
const prefNames=['goal','place','samples'] as const
function preferences(v:unknown,fromFile:boolean):Preferences{
 requireValue(object(v))
 if(fromFile)requireValue(Object.keys(v).every(k=>prefNames.some(name=>name===k)))
 const p:Preferences={}
 if('goal' in v){requireValue(typeof v.goal==='number'&&Number.isSafeInteger(v.goal)&&v.goal>0);p.goal=v.goal}
 if('place' in v){requireValue(typeof v.place==='string'&&['마트','편의점','창고형','기타'].includes(v.place));p.place=v.place}
 if('samples' in v){requireValue(typeof v.samples==='boolean');p.samples=v.samples}
 return p
}
const entryKeys=['id','date','name','amount','itemAmount','category','place','note','quantity','receipt','currency','billRef'] as const
const paymentKey=(row:Entry)=>paymentMonth(row)?(row.billRef??row.id):''
function entries(v:unknown,currency:Currency,fromFile:boolean,version:Data['version']=2):Entry[]{
 requireValue(Array.isArray(v))
 const seen=new Set<string>(),paid=new Set<string>()
 return v.map(row=>{
   requireValue(validEntry(row)&&object(row)&&Object.keys(row).every(k=>entryKeys.some(name=>name===k)))
   requireValue(version===2||!('billRef' in row))
   requireValue(!seen.has(row.id)&&('currency' in row?row.currency===currency:!fromFile))
   seen.add(row.id)
   const key=paymentKey(row)
   if(key){
     requireValue(!paid.has(key))
     paid.add(key)
   }
   return row
 })
}
function validateBook(v:unknown,c:Currency,version:Data['version']):Book{
 const fields=['currency','unit','entries','plans']
 if(version===2)fields.push('bills')
 requireValue(shape(v,fields)&&v.currency===c&&v.unit===(c==='KRW'?'won':'cent'))
 const plans=readPlans({getItem:()=>JSON.stringify(v.plans)},c)
 const bills=version===1?[]:v.bills
 requireValue(plans&&validBills(bills))
 return {currency:c,unit:c==='KRW'?'won':'cent',entries:entries(v.entries,c,true,version),bills,plans}
}
function snapshot(storage:Pick<Store,'getItem'>){
 try{
   const raw=new Map(keys.map(k=>[k,storage.getItem(k)]))
   const getItem=(key:string)=>raw.get(key)??null
   function book(c:Currency):Book{
     const plans=readPlans({getItem},c)
     const bills=readBills({getItem},c)
     requireValue(plans&&bills)
     return {currency:c,unit:c==='KRW'?'won':'cent',entries:entries(parse(getItem(ledgerKey(c))??'[]'),c,false),bills,plans}
   }
   const loc=parse(getItem(localeKey)??'null'),buy=getItem(modeKey),settings=parse(getItem(prefsKey)??'{}')
   requireValue((getItem(localeKey)===null||locale(loc))&&(buy===null||mode(buy))&&object(settings))
   return {getItem,settings,locale:loc as Locale|null,mode:buy,preferences:preferences(settings,false),KRW:book('KRW'),USD:book('USD')}
 }catch{throw new BackupError('storage')}
}
async function checksum(value:unknown){
 const bytes=encode(JSON.stringify(value))
 requireValue(bytes.length<=maxBackupBytes,'size')
 try{
   const sum=await crypto.subtle.digest('SHA-256',bytes)
   return Array.from(new Uint8Array(sum),v=>v.toString(16).padStart(2,'0')).join('')
 }catch{throw new BackupError('crypto')}
}
export async function exportLedger(storage:Pick<Store,'getItem'>,defaultLocale?:Locale){
 const device=snapshot(storage)
 const tagged=(book:Book)=>({...book,entries:book.entries.map(row=>({...row,currency:book.currency}))})
 const data:Data={format:'PickPrice.ledger',version:2,createdAt:new Date().toISOString(),KRW:tagged(device.KRW),USD:tagged(device.USD),
   locale:device.locale??defaultLocale??null,mode:device.mode,preferences:device.preferences}
 requireValue(!data.locale||locale(data.locale))
 const text=JSON.stringify({data,sha256:await checksum(data)})
 requireValue(encode(text).length<=maxBackupBytes,'size')
 return text
}
async function decode(text:string):Promise<Data>{
 requireValue(text.length<=maxBackupBytes&&encode(text).length<=maxBackupBytes,'size')
 try{
   const file=parse(text)
   requireValue(shape(file,['data','sha256'])&&object(file.data)&&file.data.format==='PickPrice.ledger')
   const d=file.data
   requireValue(d.version===1||d.version===2,'version')
   // Exact round-trip also rejects duplicate JSON keys, numeric coercions and
   // edited structures. This checksum detects corruption, not authorship.
   requireValue(JSON.stringify(file)===text.trim()&&typeof file.sha256==='string'&&file.sha256===await checksum(d))
   requireValue(shape(d,['format','version','createdAt','KRW','USD','locale','mode','preferences']))
   requireValue(typeof d.createdAt==='string'&&new Date(d.createdAt).toISOString()===d.createdAt)
   requireValue((d.locale===null||locale(d.locale))&&(d.mode===null||mode(d.mode)))
   return {format:'PickPrice.ledger',version:d.version,createdAt:d.createdAt,KRW:validateBook(d.KRW,'KRW',d.version),USD:validateBook(d.USD,'USD',d.version),
     locale:d.locale,mode:d.mode,preferences:preferences(d.preferences,true)}
 }catch(e){if(e instanceof BackupError)throw e;throw new BackupError('invalid')}
}

export type Section='ledgerKRW'|'ledgerUSD'|'budgetKRW'|'budgetUSD'|'settings'
type Counts={added:number;same:number;conflicts:number}
const counts=():Counts=>({added:0,same:0,conflicts:0})
type Check={key:string;before:string|null}
type Write=Check&{section:Section;after:string}
function commit(storage:Store,writes:Write[],guards:Check[]){
 requireValue(writes.length,'selection')
 const pending:Write[]=[]
 function check(w:Check){requireValue(storage.getItem(w.key)===w.before,'changed')}
 try{
   guards.forEach(check)
   writes.forEach(check)
   for(const w of writes){
     check(w)
     storage.setItem(w.key,w.after)
     pending.push(w)
     requireValue(storage.getItem(w.key)===w.after,'write')
   }
   guards.forEach(check)
   for(const w of writes)requireValue(storage.getItem(w.key)===w.after,'changed')
 }catch(e){
   // localStorage is atomic only per key. Never undo another tab's edit.
   let partial=false
   for(const w of pending.reverse()){
     try{
       const now=storage.getItem(w.key)
       if(now===w.before)continue
       if(now!==w.after){partial=true;continue}
       if(w.before===null)storage.removeItem(w.key)
       else storage.setItem(w.key,w.before)
       if(storage.getItem(w.key)!==w.before)partial=true
     }catch{partial=true}
   }
   throw new BackupError(partial?'partial':e instanceof BackupError?e.reason:'write')
 }
}
// A valid book has disjoint periods for each signature. Search the first
// period ending on or after the incoming start, even for large backups.
function overlapLookup(bills:Bill[]){
 const groups=new Map<string,Bill[]>()
 for(const bill of bills){
   const key=billSignature(bill),rows=groups.get(key)
   if(rows)rows.push(bill)
   else groups.set(key,[bill])
 }
 for(const rows of groups.values())rows.sort((a,b)=>a.start.localeCompare(b.start))
 return (bill:Bill)=>{
   const rows=groups.get(billSignature(bill))
   if(!rows)return false
   let lo=0,hi=rows.length
   while(lo<hi){
     const mid=Math.floor((lo+hi)/2),end=rows[mid].end
     if(end&&end<bill.start)lo=mid+1
     else hi=mid
   }
   return lo<rows.length&&overlaps(bill,rows[lo])
 }
}
export async function previewLedger(storage:Store,text:string){
 const backup=await decode(text),device=snapshot(storage)
 const stats:Record<Section,Counts>={ledgerKRW:counts(),budgetKRW:counts(),ledgerUSD:counts(),budgetUSD:counts(),settings:counts()}
 const billStats={KRW:counts(),USD:counts()}
 const amounts={KRW:0,USD:0}
 const writes:Write[]=[]
 const plan=(section:Section,key:string,after:string)=>writes.push({section,key,before:device.getItem(key),after})
 for(const c of currencies){
   const current=device[c],incoming=backup[c]
   const ledgerSection=`ledger${c}` as const,budgetSection=`budget${c}` as const
   const ledger=stats[ledgerSection],limits=stats[budgetSection]
   const ids=new Map(current.entries.map(e=>[e.id,e]))
   const receipts=new Set(current.entries.map(e=>e.receipt).filter(Boolean))
   const paid=new Set(current.entries.map(paymentKey).filter(Boolean))
   // An old unlinked expense may be the very row linked in the backup.
   // Skipping its new rule avoids presenting that known charge as unpaid.
   const blocked=new Set<string>()
   for(const row of incoming.entries){
     const ref=paymentKey(row)
     if(ref&&!paid.has(ref)&&(ids.has(row.id)||row.receipt&&receipts.has(row.receipt)))blocked.add(ref.split(':')[1])
   }
   // One restore choice covers a schedule and its payments. A different local
   // rule with the same ID (or an overlapping duplicate) stays untouched.
   const localBills=new Map(current.bills.map(b=>[b.id,b]))
   const overlapsLocal=overlapLookup(current.bills)
   const rejected=new Set<string>(),newBills:Bill[]=[]
   const schedules=billStats[c]
   for(const bill of incoming.bills){
     const old=localBills.get(bill.id)
     if(old&&sameBill(old,bill))schedules.same++
     else if(old||blocked.has(bill.id)||overlapsLocal(bill)){
       schedules.conflicts++
       rejected.add(bill.id)
     }else newBills.push(bill)
   }
   schedules.added=newBills.length
   const add:Entry[]=[]
   for(const row of incoming.entries){
     const old=ids.get(row.id),ref=paymentKey(row)
     if(old){
       if(entryKeys.every(k=>k==='currency'||old[k]===row[k]))ledger.same++
       else ledger.conflicts++
     }else if((row.receipt&&receipts.has(row.receipt))||(ref&&(paid.has(ref)||rejected.has(ref.split(':')[1]))))ledger.conflicts++
     else add.push(row)
   }
   ledger.added=add.length+schedules.added
   ledger.same+=schedules.same
   ledger.conflicts+=schedules.conflicts
   amounts[c]=add.reduce((sum,row)=>sum+row.amount,0)
   if(add.length)plan(ledgerSection,ledgerKey(c),JSON.stringify([...add,...current.entries]))
   if(newBills.length)plan(ledgerSection,billsKey(c),JSON.stringify([...current.bills,...newBills]))
   const plans=current.plans
   for(const [month,source] of Object.entries(incoming.plans)){
     const dest=plans[month]??{categories:{}}
     function merge(previous:number|undefined,value:number,set:(v:number)=>void){
       if(previous===undefined){set(value);limits.added++}
       else if(previous===value)limits.same++
       else limits.conflicts++
     }
     if(source.total!==undefined)merge(dest.total,source.total,v=>{dest.total=v})
     for(const [name,value] of Object.entries(source.categories))merge(dest.categories[name],value,v=>{dest.categories[name]=v})
     if(dest.total!==undefined||Object.keys(dest.categories).length)plans[month]=dest
   }
   if(limits.added)plan(budgetSection,budgetKey(c),JSON.stringify(plans))
 }
 const pref=stats.settings
 function setting(exists:boolean,equal:boolean,add:()=>void){
   if(!exists){add();pref.added++}
   else if(equal)pref.same++
   else pref.conflicts++
 }
 if(backup.locale){
   const loc=backup.locale
   setting(!!device.locale,device.locale?.language===loc.language&&device.locale.region===loc.region,()=>plan('settings',localeKey,JSON.stringify(loc)))
 }
 if(backup.mode){
   const buy=backup.mode
   setting(!!device.mode,device.mode===buy,()=>plan('settings',modeKey,buy))
 }
 let changed=false
 for(const k of prefNames){
   const value=backup.preferences[k]
   if(value!==undefined)setting(k in device.settings,device.settings[k]===value,()=>{device.settings[k]=value;changed=true})
 }
 if(changed)plan('settings',prefsKey,JSON.stringify(device.settings))
 // The UI can select sections but cannot supply values or destination keys.
 function restore(selected:Section[]){
   const chosen=new Set(selected)
   requireValue(selected.every(s=>Object.hasOwn(stats,s)),'selection')
   const changes=writes.filter(w=>chosen.has(w.section))
   // Either key may have influenced the merge even when only its sibling
   // needs a write. Guard the other key without re-saving it.
   const guards:Check[]=[]
   for(const c of currencies){
     if(!changes.some(w=>w.section===`ledger${c}`))continue
     for(const key of [ledgerKey(c),billsKey(c)]){
       if(!changes.some(w=>w.key===key))guards.push({key,before:device.getItem(key)})
     }
   }
   commit(storage,changes,guards)
   return changes.map(w=>w.key)
 }
 return {createdAt:backup.createdAt,version:backup.version,locale:backup.locale,mode:backup.mode,stats,billStats,amounts,restore}
}
export type RestorePreview=Awaited<ReturnType<typeof previewLedger>>
