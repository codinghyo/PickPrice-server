// Keep the two existing detail slots busy when their response times differ.
// Preserve ranking by input index. The caller still checks provider-specific
// restrictions before starting each item. No retries or extra candidates.
export async function detailPool<T,R>(
 items:readonly T[],check:(item:T)=>Promise<R>,stop:()=>boolean=()=>false
){
 const ordered:R[]=[]
 let next=0,failed=false
 async function worker(){
   while(!failed&&next<items.length&&!stop()){
     const i=next++
     try{ordered[i]=await check(items[i])}
     catch(error){failed=true;throw error}
   }
 }
 await Promise.all([worker(),worker()])
 return ordered
}
