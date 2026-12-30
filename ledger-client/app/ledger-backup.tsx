'use client'

import {useContext,useEffect,useRef,useState} from 'react'
import {Archive,Download,FileUp} from 'lucide-react'
import {BackupError,exportLedger,maxBackupBytes,previewLedger,type RestorePreview,type Section} from '../lib/ledger-backup'
import {Market,useWords} from './locale'
import {amountText} from './budget'
import {Sheet} from './scan-tools'
import './ledger-backup.css'

type Words=ReturnType<typeof useWords>
const focusHeading=(el:HTMLHeadingElement|null)=>el?.focus()
function problem(e:unknown,t:Words){
 if(e instanceof BackupError)switch(e.reason){
   case 'version':return t('이 백업 버전은 지원하지 않습니다. 원본을 보관하고 만든 앱 버전을 확인하세요.','Unsupported backup version. Keep the original and check the app version that created it.')
   case 'size':return t('파일이 12MB를 넘습니다.','Files over 12 MB are not supported.')
   case 'invalid':return t('파일 내용이나 무결성 검사가 올바르지 않습니다. 수정하지 않은 원본을 선택하세요.','File validation failed. Choose the original, unedited PickPrice backup.')
   case 'crypto':return t('이 브라우저에서는 파일 무결성을 확인할 수 없습니다.','Integrity checks are unavailable in this browser.')
   case 'storage':return t('현재 장부·예산·설정을 안전하게 읽지 못해 중단했습니다. 기존 데이터는 유지됩니다.','Stopped because local data could not be read safely. Your existing data is intact.')
   case 'changed':return t('미리보기 후 기기 데이터가 바뀌었습니다. 파일을 다시 선택하세요.','Local data changed after preview. Choose the file again.')
   case 'write':return t('저장하지 못했습니다. 기존 데이터는 유지됩니다. 저장 공간과 브라우저 설정을 확인하세요.','Could not save. Existing data is intact. Check storage space and browser settings.')
   case 'partial':return t('일부 변경을 되돌리지 못했습니다. 파일을 보관하고 현재 내역을 확인한 후 다시 미리 보세요.','Some changes could not be rolled back. Keep the file and review current records before retrying.')
   case 'selection':return t('추가할 항목을 선택하세요.','Select data to add.')
 }
 return t('파일과 브라우저의 저장 설정을 확인하세요.','Check the file and your browser storage settings.')
}
export function LedgerBackup(){
 const t=useWords()
 const [open,toggle]=useState(false)
 const title=t('백업 및 복원','Backup and restore')
 return <>
   <button className="backupOpen" type="button" onClick={()=>toggle(true)} aria-haspopup="dialog"><Archive size={17}/>{title}</button>
   {open&&<BackupSheet close={()=>toggle(false)} title={title}/>}
 </>
}
function BackupSheet({close,title}:{close:()=>void;title:string}){
 const t=useWords()
 const {language,region}=useContext(Market)
 const input=useRef<HTMLInputElement>(null)
 const [busy,wait]=useState(false)
 const [href,setUrl]=useState('')
 const [preview,show]=useState<RestorePreview>()
 const [selected,select]=useState<Section[]>([])
 const [confirm,ask]=useState(false)
 const [message,notify]=useState('')
 const [error,fail]=useState('')
 const labels:Record<Section,string>={
   ledgerKRW:t('지출·고정지출 일정','Expenses and bill schedules')+' · KRW',budgetKRW:t('월·분류별 예산','Budget limits')+' · KRW',
   ledgerUSD:t('지출·고정지출 일정','Expenses and bill schedules')+' · USD',budgetUSD:t('월·분류별 예산','Budget limits')+' · USD',
   settings:t('기본 설정','Preferences')
 }
 useEffect(()=>()=>{if(href)URL.revokeObjectURL(href)},[href])
 function reset(){
   select([]);show(undefined);ask(false);setUrl('');fail('');notify('')
 }
 async function prepare(){
   reset();wait(true)
   try{
     const text=await exportLedger(localStorage,{language,region})
     setUrl(URL.createObjectURL(new Blob([text],{type:'application/json'})))
   }catch(e){fail(problem(e,t))}
   finally{wait(false)}
 }
 async function read(file:File){
   reset();wait(true)
   try{
     if(file.size>maxBackupBytes)throw new BackupError('size')
     const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
     show(await previewLedger(localStorage,text))
   }catch(e){fail(problem(e,t))}
   finally{wait(false)}
 }
 async function apply(){
   if(!preview||!confirm||!selected.length||busy)return
   wait(true)
   const restore=()=>preview.restore(selected)
   try{
     const changed=navigator.locks?await navigator.locks.request('pickprice-ledger-merge',{ifAvailable:true},lock=>{
       if(!lock)throw new BackupError('changed')
       return restore()
     }):restore()
     reset()
     notify(t('선택한 새 항목을 추가했습니다.','Selected new items were added.')+(selected.includes('settings')?t(' 설정은 앱을 다시 열 때 적용됩니다.',' Reopen the app to apply preferences.'):''))
     for(const key of changed)window.dispatchEvent(new StorageEvent('storage',{key}))
   }catch(e){
     reset();fail(problem(e,t))
     if(e instanceof BackupError&&e.reason==='partial')window.dispatchEvent(new StorageEvent('storage'))
   }finally{wait(false)}
 }
 const sections=(Object.keys(labels) as Section[]).filter(k=>!confirm||selected.includes(k))
 const canAdd=preview&&sections.some(k=>preview.stats[k].added)
 return <Sheet title={title} variant="backupSheet" close={()=>{if(!busy)close()}}>
  <div translate="no" aria-busy={busy}>
   {error&&<p role="alert" className="warn">{error}</p>}
   {message&&<p role="status" className="backupBanner">{message}</p>}
   {busy?<p role="status">{t('이 기기에서 처리 중…','Processing on this device…')}</p>:!preview?<>
    <p>{t('내역은 브라우저·프로필·사이트 주소별로 분리됩니다. 비공개 창을 닫거나 사이트 데이터를 지우면 사라질 수 있습니다.','Records are separate for each browser, profile and site address. Closing private windows or clearing site data can erase them.')}</p>
    <p>{t('모든 기간의 KRW·USD 지출과 고정지출 일정, 예산, 언어·지역, 구매 모드, 기본 매장·절약 목표·참고 상품 설정을 담습니다. 사진·비교 기록·찜·학습 및 알림 설정은 제외합니다.','Includes all KRW and USD expenses, bill schedules, budgets, language, region, buying mode, default store, savings goal and sample display. Photos, comparisons, favorites, learning and alerts are excluded.')}</p>
    <p className="backupNotice">{t('암호화되지 않은 파일입니다. 구매처·금액·메모가 포함되므로 본인만 접근할 수 있는 곳에 저장하세요. 앱은 파일을 서버로 보내지 않습니다.','This file is unencrypted and includes stores, amounts and notes. Save it privately. The app does not upload the file.')}</p>
    {!href?<button type="button" className="secondary wide" onClick={prepare}><Download/>{t('백업 파일 만들기','Prepare backup')}</button>:<>
      <a className="primary wide" href={href} download={'PickPrice-ledger-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json'}><Download/>{t('JSON 파일 저장','Save JSON file')}</a>
      <p>{t('저장 후 다운로드 폴더에 파일이 있는지 확인하세요. 일부 앱 내 브라우저는 다운로드를 지원하지 않습니다.','Check your downloads after saving. Some in-app browsers cannot download files.')}</p>
    </>}
    <input ref={input} type="file" hidden accept=".json,application/json" onChange={e=>{
      const first=e.target.files?.[0];e.target.value=''
      if(first)void read(first)
    }}/>
    <button type="button" className="secondary wide" onClick={()=>input.current?.click()}><FileUp/>{t('복원 파일 선택 및 미리보기','Choose file to preview')}</button>
    <small>{t('본인이 만든 PickPrice JSON만 선택하세요. 확인 전에는 저장하지 않습니다.','Use only your own PickPrice JSON. Nothing is saved until you confirm.')}</small>
   </>:<>
    <h3 key={String(confirm)} tabIndex={-1} ref={focusHeading}>{confirm?t('선택한 새 항목을 추가할까요?','Add the selected new data?'):t('복원 미리보기','Restore preview')}</h3>
    <small>{t('백업 시각','Backup date')} · {new Date(preview.createdAt).toLocaleString(t('ko-KR','en-US'))} · v{preview.version}</small>
    <p>{t('기존 지출과 일정, 예산은 유지하고 새 항목만 추가합니다. 고정지출 일정은 납부 내역과 함께 복원합니다. 추가 지출 합계에는 실제 구매와 납부 내역만 반영합니다.','Only new items are added. Existing expenses, schedules and limits are kept. Schedules and payments restore together. Only actual expenses count toward the new total.')}</p>
    {preview.version===1&&<small>{t('이전 버전 파일에는 고정지출 일정이 없습니다. 이 기기의 일정은 유지됩니다.','This older file has no bill schedules. Your local schedules will be kept.')}</small>}
    {sections.some(key=>key==='ledgerKRW'&&preview.billStats.KRW.conflicts||key==='ledgerUSD'&&preview.billStats.USD.conflicts)&&
     <p className="backupNotice">{t('기존 일정과 충돌한 고정지출은 연결된 납부 내역도 건너뜁니다. 복원 후 원본과 비교해 주세요.','Conflicting schedules and their linked payments are skipped. Check them against the original after restoring.')}</p>}
    <div className="backupChoices">
     {sections.map(key=>{
       const {added,same,conflicts}=preview.stats[key]
       const checked=selected.includes(key)
       const currency=key==='ledgerKRW'?'KRW':key==='ledgerUSD'?'USD':null
       return <label key={key}>
        {!confirm&&<input type="checkbox" checked={checked} disabled={!added} onChange={()=>select(checked?selected.filter(s=>s!==key):[...selected,key])}/>}
        <span><b>{labels[key]}</b>
         {currency&&added>0&&<small>{t('지출 ','Expenses ')}{added-preview.billStats[currency].added} · {t('일정 ','Schedules ')}{preview.billStats[currency].added} · {t('추가 지출 합계 ','New expense total ')}{amountText(preview.amounts[currency],currency)}</small>}
         {key==='settings'&&<small>{[preview.locale&&preview.locale.language.toUpperCase()+' · '+preview.locale.region,preview.mode&&
           (preview.mode==='retail'?t('일반','Retail'):t('도매','Wholesale'))].filter(Boolean).join(' · ')}</small>}
         <small>{t('추가 ','New ')}{added} · {t('중복 ','Same ')}{same} · {t('충돌 제외 ','Conflicts skipped ')}{conflicts}</small>
        </span>
       </label>
     })}
    </div>
    <p>{!canAdd?t('새로 추가할 항목이 없습니다.','There is nothing new to add.'):confirm?t('다른 창의 편집을 멈추세요. 과거에 삭제한 내역이나 일정이 다시 추가될 수 있습니다.','Stop editing in other tabs. Previously deleted records or schedules can be added again.'):t('원화와 달러는 각각 복원합니다. 원하는 항목만 선택하세요.','KRW and USD remain separate. Select what to add.')}</p>
    <div className="actions">
     <button className="secondary" type="button" onClick={()=>confirm?ask(false):reset()}>{confirm?t('이전','Back'):t('취소','Cancel')}</button>
     {canAdd&&<button className="primary" type="button" disabled={!selected.length} onClick={()=>confirm?void apply():ask(true)}>{confirm?t('추가 복원 확정','Confirm merge'):t('선택 확인','Review')}</button>}
    </div>
   </>}
  </div>
 </Sheet>
}
