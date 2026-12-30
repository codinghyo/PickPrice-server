'use client'

import {useEffect,useMemo,useRef,useState} from 'react'
import {Search,X,ArrowLeft,ArrowRight,Check,ChevronLeft,ChevronRight,Plus,ReceiptText,Trash2,Wallet,TrendingDown,TrendingUp} from 'lucide-react'
import {categories,monthKey,monthSummary,shiftMonth,validEntry,type Entry} from '../lib/ledger'
import {billsKey,occurrences,paymentMonth,readBills} from '../lib/bills'
import {readEntries,paymentDraft,recordExpense,dueKey,possibleLinks,type Due} from '../lib/ledger-payments'
import {Bills} from './bills'
import {dayKey} from '../lib/calendar'
import {fullName,krw,rank,total,type Basket} from '../lib/shop'
import {bookCode} from '../lib/special'
import {prepareReceipt,type ImportResult} from '../lib/import-receipt'
import type {Receipt} from '../lib/receipt'
import {Sheet,Qty} from './scan-tools'

type Statement=ReturnType<typeof monthSummary>
import {useWords} from './locale'
import {BudgetCard,HomeLimit,Spending,amountText,cashText,categoryLabel,monthLabel,shortDay} from './budget'
import {periodSummary,moneyInput,expenseMatches,type Currency,type Range} from '../lib/budget'
import {ledgerKey as storeKey} from '../lib/ledger-backup'
import {LedgerBackup} from './ledger-backup'
const monthName=(month:string)=>Number(month.slice(5))+'월'
type Draft={entry:Entry;original?:Entry;item?:Basket;due?:Due}

function getEntries(currency:Currency):Entry[]|null{
 try{return readEntries(localStorage,currency)}catch{return null}
}
function getBills(currency:Currency){
 try{return readBills(localStorage,currency)}catch{return null}
}

export function useLedger(today:Date,notify:(message:string)=>void,currency:Currency='KRW'){
 const key=storeKey(currency)
 const t=useWords()
 const [entries,setEntries]=useState(()=>getEntries(currency))
 const [bills,setBills]=useState(()=>getBills(currency))
 const [selected,setSelected]=useState('')
 const [receipt,startScan]=useState<{file?:File}>()
 const [draft,setDraft]=useState<Draft>()
 const [error,setError]=useState('')
 const current=monthKey(today)
 const month=selected||current
 useEffect(()=>{
   const refresh=()=>{setEntries(getEntries(currency));setBills(getBills(currency))}
   const storage=(event:StorageEvent)=>{if(!event.key||event.key===key||event.key===billsKey(currency))refresh()}
   window.addEventListener('storage',storage);window.addEventListener('pageshow',refresh)
   return ()=>{window.removeEventListener('storage',storage);window.removeEventListener('pageshow',refresh)}
 },[currency,key])
 function add(item?:Basket,date=dayKey(today)){
   if(item&&currency!=='KRW')return
   const id=Array.from(crypto.getRandomValues(new Uint32Array(4)),v=>v.toString(16).padStart(8,'0')).join('')
   const name=item?fullName(item).slice(0,100):''
   const category=bookCode(item?.barcode||name)||/문제집|참고서|교재|도서|장편소설/.test(name)?'문화·여가':
     /세제|티슈|화장지|기저귀|샴푸|치약|칫솔|비누|건전지|유연제|락스/.test(name)?'생활용품':item&&/아이폰|에어팟|맥북|아이패드/.test(name)?'쇼핑':'식비'
   setError('')
   setDraft({entry:{id,name,date,category,quantity:item?.count||undefined,amount:item?.store||0,itemAmount:item?.store||undefined,place:item?.place||'',note:''},item})
 }
 function edit(entry:Entry){setDraft({entry,original:entry});setError('')}
 function pay(due:Due){
   setError('')
   setDraft({entry:paymentDraft(due,dayKey(today)),due})
 }
 function save(entry:Entry,remove=false){
   if(!draft||entry.id!==draft.entry.id)return
   submit(entry,remove,draft.original)
 }
 function link(existing:Entry){
   if(draft?.due)submit({...existing,billRef:dueKey(draft.due)},false,existing)
 }
 function submit(entry:Entry,remove:boolean,original?:Entry){
   if(!draft)return
   let next
   try{next=recordExpense(localStorage,currency,dayKey(today),{entry,original,remove,due:draft.due})}
   catch{next='storage'}
   if(!Array.isArray(next)){
     setEntries(getEntries(currency));setBills(getBills(currency))
     setError(next==='changed'?t('일정이나 지출이 바뀌었습니다. 닫고 다시 열어 주세요.','Schedule or expense changed. Close and reopen.'):
       t('저장하지 못했습니다. 입력값과 기기 저장 상태를 확인하세요.','Could not save. Check the values and local storage.'))
     return
   }
   setEntries(next);setDraft(undefined)
   if(draft.due){
     notify(original?t('기존 지출에 연결했습니다.','Linked to the existing expense.'):t('납부를 기록했습니다.','Payment recorded.'))
     return
   }
   const backfill=month===current&&entry.date.slice(0,7)===shiftMonth(month,-1)&&!draft.original
   if(!remove&&!backfill)setSelected(entry.date.slice(0,7)===current?'':entry.date.slice(0,7))
   if(currency==='USD')notify(remove?t('지출을 삭제했습니다.','Expense removed'):t('지출을 저장했습니다.','Expense saved'))
   else notify(remove?'지출을 삭제했어요.':draft.original?'지출을 수정했어요.':'가계부에 '+krw(entry.amount)+' 지출을 기록했어요.')
 }
 function saveReceipt(value:Receipt,id:string):ImportResult{
   const failure:ImportResult={state:'failed',message:'가계부를 저장하지 못했어요. 기기 저장 공간과 설정을 확인해 주세요.'}
   const latest=getEntries(currency)
   if(!latest)return failure
   if(currency!=='KRW')return failure
   const result=prepareReceipt(value,latest,id,dayKey(new Date()))
   if(result.state!=='ready')return result
   const next=[...result.batch,...latest]
   try{localStorage.setItem(key,JSON.stringify(next))}catch{return failure}
   setEntries(next);setSelected(value.date.slice(0,7))
   return {state:'saved',batch:result.batch}
 }
 return {currency,entries,month,receipt,scan:(file?:File)=>startScan({file}),cancel:()=>startScan(undefined),saveReceipt,select:(next:string)=>setSelected(next===current?'':next),edit,add,
   bills,pay,refreshBills:()=>setBills(getBills(currency)),
   editor:draft?<ExpenseEditor currency={currency} key={draft.entry.id} draft={draft} today={today} error={error} save={save} entries={entries||[]} link={link} close={()=>setDraft(undefined)}/>:null}
}

type Book=ReturnType<typeof useLedger>

function Change({data}:{data:Statement}){
 const {savings,current,previousMonth}=data
 if(savings===null)return <span className="change muted">{!data.compared?'지출을 기록하면 전월과 비교해요':monthName(previousMonth)+' 비교 기간에 지출 기록이 없어요'}</span>
 return <span className={'change '+(savings>0?'less':savings<0?'more':'')}>
   {savings>0?<TrendingDown/>:savings<0?<TrendingUp/>:null}
   {current?'지난달 같은 기간':monthName(previousMonth)}{savings===0?'과 지출이 같아요':'보다 '+krw(Math.abs(savings))+(savings>0?' 덜 썼어요':' 더 썼어요')}
 </span>
}

export function LedgerCard({book,today,open}:{book:Book;today:Date;open:()=>void}){
 const report=monthSummary(book.entries||[],monthKey(today),today)
 return <section className="tile ledgerCard">
   <button className="ledgerLink" onClick={open} aria-label="가계부 열기">
    <span><Wallet/>가계부 · 이번 달 지출<ChevronRight/></span>
    <b>{book.entries?krw(report.total):'저장 상태 확인'}</b>
    {book.entries&&<><Change data={report}/><HomeLimit spent={report.total} month={report.month}/></>}
   </button>
   <div className="entryActions"><button onClick={()=>book.add()}><Plus/>직접 기록</button><button onClick={()=>book.scan()}><ReceiptText/>영수증 스캔</button></div>
 </section>
}
export function LedgerPage({book,today,back}:{book:Book;today:Date;back:()=>void}){
 const t=useWords()
 const {currency,month,entries,bills}=book
 const due=useMemo(()=>occurrences(bills||[],entries||[],month,currency),[bills,entries,month,currency])
 const [range,setRange]=useState<Range>('month')
 const [term,setTerm]=useState(''),[filter,setFilter]=useState('')
 const [shown,limit]=useState(30)
 const details=useRef<HTMLElement>(null)
 const search=useRef<HTMLInputElement>(null)
 const data=useMemo(()=>periodSummary(entries||[],month,today,range,currency),[entries,month,today,range,currency])
 const matches=useMemo(()=>expenseMatches(data,term),[data,term])
 const rows=useMemo(()=>filter?matches.rows.filter(row=>row.category===filter):matches.rows,[matches,filter])
 const narrowed=!!filter||!!term.trim()
 const amount=(v:number)=>amountText(v,currency)
 const now=monthKey(today),current=month===now,future=month>now
 function reset(){setFilter('');setTerm('');limit(30)}
 function changeMonth(m:string){if(m>now)setRange('month');book.select(m);limit(30)}
 function select(value:string){setFilter(value===filter?'':value);limit(30)}
 function add(){reset();book.add(undefined,current?dayKey(today):data.end)}
 return <div className="library ledgerPage" translate="no">
  <div className="pageTitle">
   <button className="back" aria-label={t('홈으로','Home')} onClick={back}><ArrowLeft/></button><h1>{t('가계부','Ledger')}</h1>
   <button className="quiet" disabled={!entries||future} onClick={add}><Plus/>{t('지출 기록','Add expense')}</button>
  </div>
  <div className="monthNav">
   <button className="icon" aria-label={t('이전 달','Previous month')} disabled={month<='2000-01'} onClick={()=>changeMonth(shiftMonth(month,-1))}><ChevronLeft/></button>
   <button onClick={()=>changeMonth(now)} aria-label={t('이번 달로 이동','Go to this month')}>{monthLabel(month,t)}{!current&&<small>{t('이번 달로','This month')}</small>}</button>
   <button className="icon" aria-label={t('다음 달','Next month')} disabled={month==='9999-12'} onClick={()=>changeMonth(shiftMonth(month,1))}><ChevronRight/></button>
  </div>
  <LedgerBackup/>
  {!entries?<section className="tile spending"><h2>{t('지출 내역을 불러오지 못했어요','Could not read expenses')}</h2><p>{t('기존 내역은 덮어쓰지 않았습니다. 기기의 저장 설정을 확인하세요.','Your records have not been overwritten. Check local storage.')}</p></section>:<>
   {future?<p className="futureLedger">{t('예정된 고정지출과 예산을 미리 봅니다. 실제 지출은 결제일에 집계됩니다.','Planning ahead. Spending counts on the actual payment date.')}</p>:
    <Spending data={data} entries={entries} today={today} currency={currency} range={range} choose={v=>{setRange(v);limit(30)}}/>}
   {range==='month'&&<>
    <Bills key={currency+month} month={month} today={dayKey(today)} currency={currency} bills={bills} rows={due}
      refresh={book.refreshBills} pay={book.pay} edit={book.edit} go={changeMonth}/>
    <BudgetCard key={month} currency={currency} month={month} spent={data.total} byCategory={data.byCategory} filter={future?'':filter}
      pending={bills?due.filter(r=>!r.paid).map(r=>r.bill):undefined} planning={future}
      choose={c=>{select(c);details.current?.scrollIntoView({block:'start'})}}/>
   </>}
   {!future&&<>
   {currency==='KRW'&&<button className="primary wide scanEntry" onClick={()=>book.scan()}><ReceiptText/>{t('영수증 스캔','Scan receipt')}</button>}
   {range==='month'&&current&&data.total>0&&!data.previousTotal&&<button className="priorAdd" onClick={()=>book.add(undefined,data.previousStart)}>{t('지난달 지출 추가하기','Add an expense for last month')}<ArrowRight/></button>}
   <section ref={details} className="ledgerDetails">
    <div className="line ledgerHeading"><h2>{t('지출 내역','Expenses')} <span>{rows.length}</span></h2>
     {narrowed&&<button className="quiet" onClick={reset}>{t('필터 해제','Clear filters')}</button>}</div>
    {(data.rows.length>0||narrowed)&&<>
     <div className="ledgerSearch">
      <label><Search size={18}/><input ref={search} type="search" aria-label={t('지출 검색','Search expenses')} placeholder={t('지출 내용, 구매처, 메모 검색','Search item, store or note')} value={term} maxLength={100} onChange={e=>{setTerm(e.target.value);limit(30)}}/></label>
      {term&&<button type="button" aria-label={t('검색어만 지우기','Clear search text')} onClick={()=>{setTerm('');limit(30);search.current?.focus()}}><X size={18}/></button>}
     </div>
     <div className="expenseFilters" role="group" aria-label={t('분류 필터','Category filter')}>
      <button aria-pressed={!filter} onClick={()=>select('')}>{t('전체','All')}</button>
      {matches.byCategory.map(({category,amount:v})=><button key={category} disabled={!v&&filter!==category} aria-pressed={filter===category} onClick={()=>select(category)}>{categoryLabel(category,t)} <span>{amount(v)}</span></button>)}
      {filter&&!matches.byCategory.some(row=>row.category===filter)&&<button aria-pressed="true" onClick={()=>select('')}>{categoryLabel(filter,t)} <span>{amount(0)}</span></button>}
     </div>
     {narrowed&&<div className="matchSpend">
      <div className="budgetLine" role="status"><b>{t('검색 결과 합계','Filtered total')}</b><b>{amount(rows.reduce((sum,e)=>sum+e.amount,0))}</b></div>
      <div className="budgetLine"><span>{t('선택 기간 전체 지출','All spending this period')}</span><span>{amount(data.total)}</span></div>
      {range==='month'&&<small>{t('필터를 바꿔도 예산 사용액은 그대로입니다.','Filters do not change spending counted toward your budgets.')}</small>}
     </div>}
    </>}
    {!rows.length?<button onClick={narrowed?reset:add} className="tile emptyLedger"><ReceiptText/><b>{narrowed?t('일치하는 내역이 없습니다','No matching expenses'):t('이 기간에 기록한 지출이 없습니다','No expenses for this period')}</b><span>{narrowed?t('필터 해제','Clear filters'):t('첫 지출 기록하기','Add an expense')}</span></button>:
    <div className="tile expenseList">{rows.slice(0,shown).map(e=><button key={e.id} className="expenseRow" onClick={()=>book.edit(e)}>
      <span><b>{e.name}{e.quantity?' · '+t(e.quantity+'개','× '+e.quantity):''}</b><small>{shortDay(e.date,t)} · {categoryLabel(e.category,t)}{e.place?' · '+e.place:''}{e.receipt?t(' · 영수증',' · Receipt'):''}{paymentMonth(e)&&t(' · 고정지출',' · Bill')}</small>{e.note&&<small>{e.note}</small>}</span>
      <b>{amount(e.amount)}</b><ChevronRight/>
    </button>)}
    {rows.length>shown&&<button className="moreExpenses" onClick={()=>limit(shown+30)}>{t('더 보기','Show more')} · {shown}/{rows.length}</button>}</div>}
   </section>
   </>}
   <p className="note">{t('결제한 금액만 이 기기에 기록합니다. 예상 절약액과 다른 통화의 장부는 포함하지 않습니다.','Only recorded payments on this device count. Estimated savings and other currencies are excluded.')}</p>
  </>}
 </div>
}

function ExpenseEditor({draft,save,today,close,error,currency,entries,link}:{currency:Currency;draft:Draft;save:(entry:Entry,remove?:boolean)=>void;today:Date;close:()=>void;error:string;entries:Entry[];link:(e:Entry)=>void}){
 const t=useWords()
 const [text,type]=useState(()=>cashText(draft.entry.amount||undefined,currency))
 const [form,set]=useState(draft.entry)
 const [deleting,confirm]=useState(false)
 const [linking,setLinking]=useState(false)
 const [chosen,choose]=useState<Entry>()
 const [term,search]=useState('')
 const [max,show]=useState(10)
 const [duplicate,allow]=useState(false)
 const {due}=draft
 const period=paymentMonth(draft.entry)
 const options=useMemo(()=>due?possibleLinks(entries,due,dayKey(today)):[],[entries,due,today])
 const matches=linking?options.filter(e=>(e.name+' '+e.date+' '+e.place+' '+e.note).toLowerCase().includes(term.trim().toLowerCase())):[]
 const update=(values:Partial<Entry>)=>{
   if(values.amount!==undefined&&values.itemAmount!==undefined)type(cashText(values.amount,currency))
   allow(false)
   set(current=>({...current,...values}))
 }
 const value={...form,name:form.name.trim(),place:form.place.trim(),note:form.note.trim()}
 const similar=options.some(e=>e.date.slice(0,7)===form.date.slice(0,7)&&e.amount===form.amount&&
    (e.name.trim().toLowerCase()===value.name.toLowerCase()||e.date===form.date&&e.category===form.category))
 const valid=validEntry(value)&&form.date<=dayKey(today)&&form.date>='2000-01-01'&&(!similar||duplicate)
 const item=draft.item
 const offers=item?rank(item.store,item.count,item.offers).rows:[]
 if(due&&linking)return <Sheet title={t('기존 지출 연결','Link an expense')} close={close} variant="expenseSheet billSheet">
   <p>{due.bill.name} · {due.due}<br/>{t('이미 기록한 지출 한 건을 선택하세요. 결제일·금액·분류와 지출 합계는 유지됩니다.','Choose a recorded expense. Its date, amount, category and the spending total stay unchanged.')}</p>
   <label className="field">{t('내역 찾기','Find expense')}<input type="search" value={term} placeholder={t('이름, 날짜, 메모','Name, date, note')} onChange={e=>{search(e.target.value);show(10);choose(undefined)}}/></label>
   {matches.slice(0,max).map(e=><button type="button" className="linkOption" key={e.id} aria-pressed={chosen?.id===e.id} onClick={()=>choose(e)}>
     <span>{e.name}<small>{e.date} · {categoryLabel(e.category,t)} {e.place}</small></span><b>{amountText(e.amount,currency)}</b></button>)}
   {matches.length>max&&<button className="moreExpenses" onClick={()=>show(max+20)}>{t('더 보기','Show more')}</button>}
   {!matches.length&&<p>{t('일치하는 내역이 없습니다.','No matching expenses.')}</p>}
   {error&&<p role="alert" className="warn">{error}</p>}
   <div className="actions"><button className="secondary" onClick={()=>setLinking(false)}>{t('뒤로','Back')}</button>
   <button className="primary" disabled={!chosen} onClick={()=>chosen&&link(chosen)}>{t('연결 확인','Confirm link')}</button></div>
 </Sheet>
 return <Sheet title={deleting?t('이 지출을 삭제할까요?','Remove expense?'):due?t('납부 기록','Record payment'):draft.original?t('지출 수정','Edit expense'):t('지출 기록','Add expense')} close={close} variant="expenseSheet">
  {deleting?<><p>{draft.entry.name} · {amountText(draft.entry.amount,currency)} {t('내역을 삭제합니다.','will be removed from your ledger.')}</p>
   {period&&<p>{t('해당 월의 반복 일정이 남아 있으면 다시 미납으로 표시됩니다.','An active bill for that month will become unpaid again.')}</p>}
   {draft.entry.billRef&&<button className="secondary wide" onClick={()=>{const copy={...draft.entry};delete copy.billRef;save(copy)}}>{t('지출을 남기고 연결만 해제','Unlink and keep expense')}</button>}
   <div className="actions"><button className="secondary" onClick={()=>confirm(false)}>{t('취소','Cancel')}</button><button className="primary" onClick={()=>save(draft.entry,true)}>{t('삭제하기','Remove')}</button></div></>:
   <form onSubmit={event=>{event.preventDefault();if(valid)save(value)}}>
    {period&&<div className="paymentIntro">
     <b>{monthLabel(period,t)} · {t('고정지출','Bill')}{due&&' · '+shortDay(due.due,t)}</b>
     <p>{t('실제 결제일에 한 번만 집계합니다. 반복 일정은 유지됩니다.','Counts once on the date paid. The schedule stays unchanged.')}</p>
     {options.length>0&&<button type="button" className="linkBill" onClick={()=>setLinking(true)}>{t('이미 기록했다면 기존 지출 연결','Already recorded? Link an expense')}</button>}
    </div>}
    {item&&<><p>실제로 구매한 경우에만 결제일, 구매처와 결제액을 확인하고 저장하세요. 비교 기록은 따로 관리돼요.</p>
    <div className="chips">{item.store>0&&<button type="button" className={form.amount===item.store&&form.place===item.place?'selected':''} onClick={()=>update({amount:item.store,itemAmount:item.store,quantity:item.count,place:item.place||'매장'})}>{item.place||'매장'} {krw(item.store)}</button>}
    {offers.slice(0,6).map((o,i)=><button key={i} type="button" className={form.amount===total(o)&&form.place===o.seller?'selected':''} onClick={()=>update({amount:total(o),itemAmount:total(o),quantity:o.quantity,place:o.seller})}>{o.seller} {o.quantity}개 {krw(total(o))}</button>)}</div></>}
    <label className="field">{t('실제 결제 금액','Amount paid')} · {currency}
      <input type="text" required inputMode={currency==='USD'?'decimal':'numeric'} value={text} maxLength={14} placeholder={currency==='USD'?'0.00':'0'} onChange={e=>{type(e.target.value);update({amount:moneyInput(e.target.value,currency)||0,itemAmount:undefined})}}/>
      {text&&!form.amount&&<small className="warn">{t('금액을 확인하세요. 최대 ','Check the amount. Maximum ')}{amountText(99999999,currency)}</small>}
    </label>
    {form.quantity!==undefined&&<Qty value={form.quantity} onChange={quantity=>update({quantity,itemAmount:undefined})}/>}
    <label className="field">{t('지출 내용','Item')}<input type="text" maxLength={100} value={form.name} placeholder={t('예) 저녁 장보기','Groceries')} required onChange={e=>update({name:e.target.value,itemAmount:undefined})}/></label>
    <div className="expenseMeta">
     <label className="field">{t('결제일','Date')}<input type="date" value={form.date} min="2000-01-01" max={dayKey(today)} required onChange={e=>update({date:e.target.value})}/></label>
     <label className="field">{t('구매처 (선택)','Store (optional)')}<input type="text" value={form.place} maxLength={100} placeholder={t('예) 편의점','Store name')} onChange={e=>update({place:e.target.value,itemAmount:undefined})}/></label>
    </div>
    <span className="field">{t('분류','Category')}</span>
    <div role="group" aria-label={t('지출 분류','Expense category')} className="chips">{categories.map(category=><button type="button" key={category} className={category===form.category?'selected':''} aria-pressed={form.category===category} onClick={()=>update({category})} >{categoryLabel(category,t)}</button>)}</div>
    <label className="field">{t('메모 (선택)','Note (optional)')}<input type="text" maxLength={500} value={form.note} onChange={e=>update({note:e.target.value})} placeholder={t('기억할 내용을 적어 주세요','Add a note')}/></label>
    {similar&&<label className="billCheck"><input type="checkbox" checked={duplicate} onChange={e=>allow(e.target.checked)}/>{t('비슷한 지출이 있습니다. 별도 결제가 맞습니다.','A similar expense exists. This is a separate payment.')}</label>}
    <div className="actions">{draft.original&&<button type="button" className="secondary danger" onClick={()=>confirm(true)}><Trash2/>{t('삭제','Delete')}</button>}
    <button className="primary" disabled={!valid}><Check/>{due?t('납부 완료로 저장','Save as paid'):draft.original?t('수정 완료','Save changes'):t('가계부에 저장','Save expense')}</button></div>
   </form>}
   {error&&<p className="warn" role="alert">{error}</p>}
 </Sheet>
}
