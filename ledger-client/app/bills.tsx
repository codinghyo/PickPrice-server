'use client'

import {useState} from 'react'
import {CalendarDays,Check,ChevronRight,Pencil,Plus,Trash2} from 'lucide-react'
import {type Bill,type Occurrence,saveBill,validBill} from '../lib/bills'
import {categories,type Entry} from '../lib/ledger'
import {moneyInput,type Currency} from '../lib/budget'
import {amountText,cashText,categoryLabel,shortDay} from './budget'
import {Sheet} from './scan-tools'
import {useWords} from './locale'
import './bills.css'

type Props={
 currency:Currency; month:string; today:string; bills:Bill[]|null; rows:Occurrence[]
 pay:(row:Occurrence)=>void; edit:(row:Entry)=>void; refresh:()=>void; go:(month:string)=>void
}
export function Bills({currency,month,today,bills,rows,pay,edit,refresh,go}:Props){
 const t=useWords()
 const [draft,set]=useState<Bill|null>()
 const [all,show]=useState(false)
 const pending=rows.filter(r=>!r.paid)
 const left=pending.reduce((n,r)=>n+r.bill.amount,0)
 const amount=(v:number)=>amountText(v,currency)
 const late=pending.filter(r=>r.due<today).length
 function finish(next:Bill|null){
   refresh();set(undefined)
   if(next&&(next.start>month||next.end&&next.end<month))go(next.start>month?next.start:next.end!)
 }
 return <section className="tile billCard" aria-label={t('고정지출','Recurring bills')}>
  <div className="budgetLine"><h2><CalendarDays size={19}/>{t('고정지출','Recurring bills')}</h2>
    {bills&&<button className="addBill" onClick={()=>set(null)}><Plus size={16}/>{t('일정 추가','Add bill')}</button>}</div>
  {!bills?<p role="alert">{t('일정을 읽지 못해 편집을 중단했습니다. 저장 상태를 확인하세요.','Unable to read schedules. Check local storage before editing.')}</p>:
   !rows.length?<p>{t('이달 일정이 없습니다. 월세나 구독료를 등록하고 실제로 낸 날에 기록하세요.','No bills due this month. Schedule rent or subscriptions and record them when paid.')}</p>:<>
    <div className="billStats">
      <div><span>{t('납부 예정','Unpaid')} · {pending.length}</span><strong>{amount(left)}</strong></div>
      <div><span>{t('이달 일정','Due this month')}</span><b>{t('납부 완료','Paid')} {rows.length-pending.length}/{rows.length}</b></div>
    </div>
    {late>0&&<p className="lateBill">{t('예정일이 지난 '+late+'건의 납부 여부를 확인하세요.',late+' past due. Check whether you paid.')}</p>}
    {rows.slice(0,all?rows.length:4).map(row=>{
     const {bill,due,paid}=row
     const status=paid?t('납부 완료','Paid'):due<today?t('기한 지남','Past due'):due===today?t('오늘 예정','Due today'):t('예정','Due')
     return <div className="billRow" key={bill.id}>
       <button className="billName" onClick={()=>set(bill)} aria-label={bill.name+' '+t('일정 수정','Edit schedule')}>
        <span><b>{bill.name}</b> <Pencil size={13}/></span>
        <small>{shortDay(due,t)} · {categoryLabel(paid?.category??bill.category,t)}</small>
        {paid&&paid.name!==bill.name&&<small>{t('기록','Entry')} · {paid.name}</small>}
        {paid&&<small>{t('결제일','Paid on')} {paid.date}</small>}
       </button>
       <button className={'billAction'+(paid?' isPaid':due<today?' isLate':'')} onClick={()=>paid?edit(paid):pay(row)}
         aria-label={bill.name+' '+(paid?t('납부 내역 수정','Edit payment'):t('납부 기록','Record payment'))}>
        <b>{amount(paid?.amount??bill.amount)}</b>
        <span>{paid&&<Check size={14}/>}{status}{!paid&&t(' · 납부 기록',' · Record')}<ChevronRight size={14}/></span>
       </button>
     </div>
    })}
    {rows.length>4&&<button className="moreExpenses" onClick={()=>show(!all)}>{all?t('접기','Show less'):t('일정 전체 보기','Show all bills')+' · '+rows.length}</button>}
    <p>{t('납부를 기록한 금액만 실제 결제일에 집계합니다.','Only recorded payments count, on the date paid.')}</p>
   </>}
  {draft!==undefined&&<BillForm original={draft} currency={currency} month={month} close={()=>{set(undefined);refresh()}} finish={finish}/>}
 </section>
}

function BillForm({original,currency,month,close,finish}:{original:Bill|null;currency:Currency;month:string;close:()=>void;finish:(b:Bill|null)=>void}){
 const t=useWords()
 const [id]=useState(()=>original?.id??Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,'0')).join(''))
 const [name,rename]=useState(original?.name??'')
 const [money,change]=useState(cashText(original?.amount,currency))
 const [category,choose]=useState(original?.category??'주거비')
 const [day,setDay]=useState(String(original?.day??1))
 const [start,setStart]=useState(original?.start??month)
 const [end,setEnd]=useState(original?.end??'')
 const [deleting,confirm]=useState(false)
 const [failure,fail]=useState<ReturnType<typeof saveBill>>()
 const amount=moneyInput(money,currency)
 const value:Bill={id,name:name.trim(),amount:amount||0,category,day:Number(day),start,...(end?{end}:{})}
 const valid=validBill(value)&&start>='2000-01'&&/^\d{1,2}$/.test(day)
 function save(next:Bill|null){
   let result:ReturnType<typeof saveBill>
   try{result=saveBill(localStorage,currency,original,next)}catch{result='storage'}
   if(result==='ok')finish(next)
   else fail(result)
 }
 return <Sheet title={deleting?t('반복 일정을 삭제할까요?','Delete this schedule?'):original?t('고정지출 수정','Edit schedule'):t('고정지출 추가','New recurring bill')} variant="expenseSheet billSheet" close={close}>
  <div translate="no">
   {deleting?<><p><b>{original?.name}</b></p><p>{t('모든 달의 반복 일정을 삭제합니다. 이미 기록한 납부 내역과 지출 합계는 유지됩니다.','Removes the schedule for all months. Recorded payments and spending totals stay intact.')}</p>
     <div className="actions"><button className="secondary" onClick={()=>confirm(false)}>{t('취소','Cancel')}</button><button className="primary" onClick={()=>save(null)}>{t('일정 삭제','Delete schedule')}</button></div></>:
   <form onSubmit={e=>{e.preventDefault();if(valid)save(value)}} onChange={()=>fail(undefined)}>
    <label className="field">{t('항목 이름','Bill name')}<input required maxLength={100} value={name} onChange={e=>rename(e.target.value)} placeholder={t('예) 월세, 음악 구독','Rent, music subscription')}/></label>
    <div className="billFields">
     <label className="field">{t('월 금액','Monthly amount')} · {currency}<input required inputMode={currency==='USD'?'decimal':'numeric'} value={money} maxLength={16} placeholder={currency==='USD'?'0.00':'0'} onChange={e=>change(e.target.value)}/></label>
     <label className="field">{t('매월 납부일','Day of month')}<input required inputMode="numeric" maxLength={2} value={day} onFocus={e=>e.target.select()} onChange={e=>setDay(e.target.value)}/></label>
    </div>
    {money&&!amount&&<p className="warn">{t('양수로 입력하세요. 최대 ','Enter a positive amount. Maximum ')}{amountText(99999999,currency)}</p>}
    <p className={day&&(!/^\d{1,2}$/.test(day)||Number(day)<1||Number(day)>31)?'warn':''}>{t('1~31일 중 선택하세요. 해당 날짜가 없는 달은 말일에 납부합니다.','Choose 1–31. Shorter months use their last day.')}</p>
    <span className="field">{t('분류','Category')}</span>
    <div className="chips" role="group" aria-label={t('고정지출 분류','Bill category')}>{categories.map(c=>
      <button key={c} type="button" className={category===c?'selected':''} aria-pressed={category===c} onClick={()=>choose(c)}>{categoryLabel(c,t)}</button>)}</div>
    <div className="billDates">
     <label className="field">{t('시작 월','First month')}<input required type="month" min="2000-01" max="9999-12" placeholder="YYYY-MM" value={start} onChange={e=>setStart(e.target.value)}/></label>
     <label className="field">{t('종료 월 (선택)','Last month (optional)')}<input type="month" min={start} max="9999-12" value={end} placeholder="YYYY-MM" onChange={e=>setEnd(e.target.value)}/></label>
    </div>
    {end&&end<start&&<p className="warn">{t('종료 월은 시작 월보다 빠를 수 없습니다.','The last month must be on or after the first.')}</p>}
    <p>{original?t('수정은 반복 기간 전체에 적용됩니다. 이미 기록한 결제 내역은 유지됩니다.','Changes apply to the whole schedule. Recorded expenses are preserved.'):t('종료 월을 비우면 매월 반복합니다. 납부는 직접 확인해 주세요.','Leave the last month blank to repeat monthly. Record payments manually.')}</p>
    <div className="actions">
     {original&&<button type="button" className="secondary danger" onClick={()=>confirm(true)}><Trash2 size={18}/>{t('삭제','Delete')}</button>}
     <button className="primary" disabled={!valid}>{t('일정 저장','Save schedule')}</button>
    </div>
   </form>}
   {failure&&<p role="alert" className="warn">{failure==='duplicate'?t('같은 이름·금액·납부일의 일정이 겹칩니다. 기존 일정을 확인하세요.','A bill with this name, amount and day already overlaps.'):failure==='changed'?t('다른 화면에서 일정이 바뀌었습니다. 닫고 다시 확인하세요.','This schedule changed. Close and reopen it.'):t('저장하지 못했습니다. 입력값과 기기 저장 상태를 확인하세요.','Check your entries and local storage.')}</p>}
  </div>
 </Sheet>
}
