'use client'
import {useEffect,useState} from 'react'
import {ArrowDownLeft,ArrowUpRight,ChevronRight,SlidersHorizontal} from 'lucide-react'
import {categories,shiftMonth,monthSummary,type Entry} from '../lib/ledger'
import {readPlans,savePlan,moneyInput,budgetProgress,budgetKey,type Plan,type Currency,type Range,type periodSummary} from '../lib/budget'
import {Sheet} from './scan-tools'
import {useWords} from './locale'
import './budget.css'

type Words=ReturnType<typeof useWords>
const enCategories:Record<string,string>={
 '식비':'Food','생활용품':'Household','교통':'Transport','쇼핑':'Shopping','건강':'Health',
 '문화·여가':'Leisure','주거비':'Housing','구독':'Subscriptions','공과금':'Utilities','기타':'Other'
}
export const categoryLabel=(category:string,t:Words)=>t(category,enCategories[category]||category)
export const amountText=(v:number,c:Currency)=>c==='USD'?(v/100).toLocaleString('en-US',{style:'currency',currency:'USD'}):'₩'+v.toLocaleString('en-US')
export const cashText=(v:number|undefined,c:Currency)=>v===undefined?'':c==='USD'?(v/100).toFixed(2):String(v)
export function monthLabel(month:string,t:Words){
 const d=new Date(Number(month.slice(0,4)),Number(month.slice(5))-1,1)
 return d.toLocaleDateString(t('ko-KR','en-US'),{year:'numeric',month:'long'})
}
export function shortDay(s:string,t:Words){
 const [y,m,d]=s.split('-').map(Number)
 return new Date(y,m-1,d).toLocaleDateString(t('ko-KR','en-US'),{month:'short',day:'numeric'})
}

export function Spending({data,today,entries,range,choose,currency}:{data:ReturnType<typeof periodSummary>;today:Date;entries:Entry[];range:Range;choose:(v:Range)=>void;currency:Currency}){
 const t=useWords()
 const m=range==='month'?monthSummary(entries,data.end.slice(0,7),today):null
 const prev=m?.previousCompared??data.previousTotal,now=m?.compared??data.total
 const delta=now-prev,fmt=(v:number)=>amountText(v,currency)
 const date=(s:string)=>s.replaceAll('-','.')
 const end=m?.current?data.end.slice(0,8)+String(m.days).padStart(2,'0'):data.end
 const pEnd=m?.current?data.previousEnd.slice(0,8)+String(m.previousDays).padStart(2,'0'):data.previousEnd
 return <section className="tile planSpending">
   <div className="periodOptions" role="group" aria-label={t('지출 기간','Period')}>
    {(['week','month','year'] as const).map((r,i)=><button key={r} aria-pressed={r===range} onClick={()=>choose(r)}>{[t('최근 7일','7 days'),t('월간','Month'),t('연간 누계','Year to date')][i]}</button>)}
   </div>
   <div className="budgetLine"><h2>{t('기록한 지출','Recorded spending')} · {currency}</h2><span>{date(data.start)} – {date(data.end)}</span></div>
   <strong className="spendNow">{fmt(data.total)}</strong>
   <div className="priorSummary">
    {now&&prev?<b className={delta>0?'higher':'lower'}>{delta>0?<ArrowUpRight/>:delta<0?<ArrowDownLeft/>:null}{delta===0?t('직전 기간과 동일','No change'):t('직전 기간보다 '+fmt(Math.abs(delta))+(delta>0?' 더 지출':' 덜 지출'),fmt(Math.abs(delta))+(delta>0?' more':' less')+' vs prior period')}</b>:<b>{t('기간 비교에 필요한 기록이 부족합니다','Not enough entries to compare')}</b>}
    <span>{date(data.previousStart)} – {date(pEnd)} · {prev?fmt(prev):t('기록 없음','No entries')}</span>
    {end!==data.end&&<span>{t('비교 기준','Compared through')} {date(end)} · {fmt(now)}</span>}
   </div>
   {m?.current&&m.previousTotal>prev&&<small className="priorWhole">{t('지난달 전체 지출','Previous month total')} · {fmt(m.previousTotal)}</small>}
 </section>
}
function plans(currency:Currency){
 try{return readPlans(localStorage,currency)}catch{return null}
}
export function HomeLimit({spent,month}:{spent:number;month:string}){
 const t=useWords()
 const [all,set]=useState(()=>plans('KRW'))
 useEffect(()=>{
   const sync=(e:StorageEvent)=>{if(!e.key||e.key===budgetKey('KRW'))set(plans('KRW'))}
   window.addEventListener('storage',sync)
   return ()=>window.removeEventListener('storage',sync)
 },[])
 const value=budgetProgress(spent,all?.[month]?.total)
 if(!value)return null
 return <span className={'homeLimit'+(value.over?' excessive':'')} translate="no">
   {t('월 예산','Budget')} · {amountText(value.over||value.remaining,'KRW')} {value.over?t('초과','over'):t('잔여','left')}
 </span>
}

type CategoryAmount={category:string;amount:number}
type BudgetProps={currency:Currency;month:string;spent:number;byCategory:CategoryAmount[];pending?:CategoryAmount[];planning?:boolean;filter:string;choose:(s:string)=>void}
function PlanMeter({spent,limit,currency,label,pending=0}:{spent:number;limit:number;currency:Currency;label:string;pending?:number}){
 const t=useWords()
 const stats=budgetProgress(spent,limit)
 if(!stats)return null
 const {over,remaining,percent}=stats
 const forecast=pending>0?budgetProgress(spent+pending,limit):undefined
 const labelPercent=over&&percent===100?'>100':remaining&&percent===100?'<100':spent>0&&percent===0?'<1':String(percent)
 return <div className={'capMeter'+(over?' over':'')}>
  <div className="budgetLine"><b>{label}</b><strong>{amountText(over||remaining,currency)} {over?t('초과','over'):t('잔여','left')}</strong></div>
  <div className="spendingTrack" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(percent,100)} aria-valuetext={labelPercent+'%'}><div style={{width:Math.min(100,spent/limit*100)+'%'}}/></div>
  <div className="budgetLine"><span>{amountText(spent,currency)} / {amountText(limit,currency)}</span><span>{labelPercent}% {t('사용','used')}</span></div>
  {forecast&&<div className="budgetLine budgetForecast">
   <span>{t('미납 고정지출 '+amountText(pending,currency)+' 반영 시','After '+amountText(pending,currency)+' in unpaid bills')}</span>
   <span className={forecast.over?'projectedOver':''}>{amountText(forecast.over||forecast.remaining,currency)} {forecast.over?t('초과 예상','over budget'):t('잔여 예상','left')}</span>
  </div>}
 </div>
}

export function BudgetCard({currency,month,spent,byCategory,pending,planning,filter,choose}:BudgetProps){
 const t=useWords()
 const [all,set]=useState(()=>plans(currency))
 const [editing,edit]=useState<{before?:Plan}>()
 const [failure,fail]=useState<'conflict'|'error'>()
 useEffect(()=>{
   const refresh=()=>set(plans(currency))
   const sync=(e:StorageEvent)=>{if(!e.key||e.key===budgetKey(currency))refresh()}
   window.addEventListener('storage',sync);window.addEventListener('pageshow',refresh)
   return ()=>{window.removeEventListener('storage',sync);window.removeEventListener('pageshow',refresh)}
 },[currency])
 const plan=all?.[month],prior=all?.[shiftMonth(month,-1)]
 const unpaid=new Map<string,number>()
 let totalDue=0
 for(const {category,amount} of pending??[]){
   unpaid.set(category,(unpaid.get(category)??0)+amount)
   totalDue+=amount
 }
 function save(value:Plan){
   try{
     const result=savePlan(localStorage,currency,month,editing?.before,value)
     if(result!=='ok'){fail(result);return}
     set(plans(currency));edit(undefined)
   }catch{fail('error')}
 }
 return <section className="tile planCard">
   <div className="budgetLine"><h2>{t('월 예산','Monthly budget')}</h2>
    {all&&<button className="editBudget" onClick={()=>{fail(undefined);edit({before:plan})}}><SlidersHorizontal size={16}/>{plan?t('수정','Edit'):t('예산 설정','Set budget')}</button>}</div>
   {!all?<p role="alert">{t('예산을 읽을 수 없어 편집을 중단했습니다. 저장 상태를 확인하세요.','Could not read budgets. Check local storage before editing.')}</p>:
    !plan?<p>{t('월 전체 한도나 분류별 한도를 정하세요.','Choose a monthly spending limit or set limits by category.')}</p>:<>
     {plan.total!==undefined&&<PlanMeter label={t('전체','Overall')} spent={spent} pending={totalDue} limit={plan.total} currency={currency}/>}
     {categories.filter(c=>plan.categories[c]).map(c=><button key={c} disabled={planning} className="budgetCategory" aria-pressed={filter===c} onClick={()=>choose(c)}>
       <PlanMeter label={categoryLabel(c,t)} spent={byCategory.find(x=>x.category===c)?.amount||0} pending={unpaid.get(c)} limit={plan.categories[c]} currency={currency}/>
       {!planning&&<ChevronRight size={16}/>}
     </button>)}
   </>}
   {editing&&<PlanForm month={month} prior={prior} current={editing.before} currency={currency} save={save} failure={failure} close={()=>{edit(undefined);set(plans(currency))}}/>}
 </section>
}

function PlanForm({month,prior,current,currency,save,failure,close}:{month:string;prior?:Plan;current?:Plan;currency:Currency;save:(p:Plan)=>void;failure?:'conflict'|'error';close:()=>void}){
 const t=useWords()
 const keys=['total',...categories]
 const fields=(p?:Plan)=>keys.map((k,i)=>cashText(i?p?.categories[k]:p?.total,currency))
 const [values,change]=useState(()=>fields(current))
 const amounts=values.map(v=>moneyInput(v.trim(),currency))
 const invalid=amounts.some(n=>Number.isNaN(n))
 const total=amounts[0],sum=amounts.slice(1).reduce<number>((n,v)=>n+(v||0),0)
 const empty=!total&&!sum
 const [confirm,ask]=useState(false)
 function submit(){
   if(invalid)return
   if(empty&&current&&!confirm){ask(true);return}
   const next:Plan={categories:{}}
   if(total)next.total=total
   amounts.slice(1).forEach((v,i)=>{if(v)next.categories[categories[i]]=v})
   save(next)
 }
 return <Sheet title={monthLabel(month,t)+' · '+t('예산','Budget')} close={close} variant="budgetSheet">
  <form onSubmit={e=>{e.preventDefault();submit()}}>
   <p>{t('비운 항목은 예산을 설정하지 않습니다. 분류 한도는 전체 예산에 더하지 않습니다.','Leave limits blank to unset them. Category limits do not add to the overall budget.')}</p>
   {prior&&<button className="copyPlan" type="button" onClick={()=>{change(fields(prior));ask(false)}}>{t('지난달 예산 불러오기','Copy previous month')}</button>}
   {keys.map((key,i)=><label key={key} className="planField">
    <span>{i?categoryLabel(key,t):t('월 전체','Overall')}</span>
    <span><input inputMode={currency==='USD'?'decimal':'numeric'} aria-invalid={Number.isNaN(amounts[i])} value={values[i]} placeholder={t('미설정','No limit')} maxLength={16}
    onChange={e=>{change(values.map((s,j)=>j===i?e.target.value:s));ask(false)}}/>{currency}</span>
   </label>)}
   {sum>0&&<div className="budgetLine"><span>{t('분류별 한도 합계','Category limits')}</span><b>{amountText(sum,currency)}</b></div>}
   {!!total&&sum>total&&<p className="warn">{t('분류별 한도 합계가 월 전체 한도보다 큽니다.','Category limits exceed the overall limit.')}</p>}
   {invalid&&<p className="warn" role="alert">{t('0보다 큰 금액을 입력하거나 비워 주세요. 최대 ','Enter a positive amount or leave it blank. Maximum ')}{amountText(99999999,currency)}</p>}
   {empty&&confirm&&<p role="alert">{t('이 달의 예산만 삭제합니다. 지출 내역은 유지됩니다.','Only this month’s limits will be removed. Expenses stay unchanged.')}</p>}
   {failure&&<p role="alert" className="warn">{failure==='conflict'?t('다른 화면에서 예산을 수정했습니다. 닫고 다시 열어 주세요.','Budget changed elsewhere. Close and reopen it.'):t('저장하지 못했습니다. 기기 저장 상태를 확인하세요.','Could not save. Check local storage.')}</p>}
   <div className="actions"><button className="secondary" type="button" onClick={close}>{t('취소','Cancel')}</button>
    <button className="primary" disabled={invalid||(!current&&empty)||failure==='conflict'}>{empty&&current?(confirm?t('삭제 확인','Confirm removal'):t('예산 삭제','Remove limits')):t('저장','Save')}</button>
   </div>
  </form>
 </Sheet>
}

