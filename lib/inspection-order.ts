import {equipmentModel,mouseSeries} from './equipment.ts'

export type ListingJob={id:string;name:string;at:number;orderHint?:number}

// Directory amounts can be stale, restricted or for another option. Use
// them to diversify the initial checks. A separate, coarse scheduling slot
// can prioritize follow-up requests. It never participates in price filtering.
export function inspectionOrder(input:ListingJob[],peripheral:boolean){
 const queues=new Map<number,ListingJob[]>()
 const used=new Set<string>()
 const ranked=input.map(job=>{
   const model=equipmentModel(job.name),series=peripheral?mouseSeries(job.name):''
   const explicit=/×|블랙|화이트|검정색|흰색|블루|그래파이트|핑크|레드|실버|\b(?:black|white|blue|pink|red|silver)\b/i.test(job.name)
   const rank=series?0:model?(!peripheral||explicit?1:2):3
   return {job,rank,key:series?series+(job.name.match(/(?:V|마스터\s*|MASTER\s*|LIGHT\s*)[0-9]+/i)?.[0].replace(/\D/g,'')||''):model||job.name}
 }).sort((a,b)=>a.rank-b.rank)
 if(!peripheral)return ranked.slice(0,32).map(x=>x.job)
 // Within a price bucket, check one variant per family before spending
 // limited requests on additional versions of the same device.
 const repeats:ListingJob[]=[]
 function enqueue(job:ListingJob){
   const hint=job.orderHint
   const band=!hint?4:hint<=50000?0:hint<100000?1:hint<=150000?2:3
   if(!queues.has(band))queues.set(band,[])
   queues.get(band)!.push(job)
 }
 for(const {key,job} of ranked){
   if(used.has(key))repeats.push(job)
   else {used.add(key);enqueue(job)}
 }
 for(const job of repeats)enqueue(job)
 const out:ListingJob[]=[]
 // Keep the low end represented even when some expensive devices have
 // many options. Also sample titles with no usable list amount.
 while(out.length<Math.min(120,input.length)){
   for(const band of [0,2,1,3,4,0]){
     const next=queues.get(band)?.shift()
     if(next)out.push(next)
   }
 }
 return out.slice(0,120)
}
