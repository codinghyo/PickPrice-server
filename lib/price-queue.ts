// A category is a small burst of exact lookups. Space outbound starts and
// bound both active work and waiting time without retrying store denials.
export class PriceQueue<T>{
 private jobs=new Map<string,Promise<T>>()
 private waiting:(()=>void)[]=[]
 private running=0
 private next=0
 private timer?:ReturnType<typeof setTimeout>
 private readonly interval:number
 private readonly capacity:number
 private readonly maxWaiting:number
 private readonly maxDelay:number
 constructor(interval=750,capacity=4,maxWaiting=5,maxDelay=5000){
   this.interval=interval
   this.capacity=capacity
   this.maxWaiting=maxWaiting
   this.maxDelay=maxDelay
 }
 request(key:string,work:()=>Promise<T>){
   const existing=this.jobs.get(key)
   if(existing)return existing
   if(this.waiting.length>=this.maxWaiting)return
   const expires=Date.now()+this.maxDelay
   const job=new Promise<T>((resolve,reject)=>{
     this.waiting.push(()=>{
       if(Date.now()>expires){reject(Error('queue'));return}
       this.running++
       this.next=Date.now()+this.interval
       void Promise.resolve().then(work).then(resolve,reject).finally(()=>{this.running--;this.pump()})
     })
   }).finally(()=>this.jobs.delete(key))
   this.jobs.set(key,job)
   this.pump()
   return job
 }
 private pump(){
   if(this.timer||this.running>=this.capacity||!this.waiting.length)return
   const delay=this.next-Date.now()
   if(delay>0){this.timer=setTimeout(()=>{this.timer=undefined;this.pump()},delay);return}
   this.waiting.shift()!()
   this.pump()
 }
}
