// Compare printed detail, not just an embedding of the whole scene. These
// samples only exist during one capture and are not part of a network request.
export type Area={x:number;y:number;w:number;h:number;tilt:number}
export type Artwork={ratio:number;rgb:Float32Array}
export type Agreement={pattern:number;colorError:number;outliers:number;details:number;aspect:number}
const W=24,H=48,S=224
const valid=(area:Area)=>[area.x,area.y,area.w,area.h,area.tilt].every(Number.isFinite)&&
 area.x>=0&&area.y>=0&&area.w>.045&&area.h>.06&&area.x+area.w<=1.001&&area.y+area.h<=1.001&&Math.abs(area.tilt)<.42

// Infer the light studio border of a seller photo. A busy or cropped
// thumbnail cannot provide independent geometric confirmation.
function studio(p:Uint8ClampedArray):Area|undefined {
 const rows=new Uint16Array(S),cols=new Uint16Array(S)
 let rim=0,count=0
 for(let y=0;y<S;y++)for(let x=0;x<S;x++){
   const k=4*(y*S+x)
   if(p[k+3]<220)continue
   const lo=Math.min(p[k],p[k+1],p[k+2]),hi=Math.max(p[k],p[k+1],p[k+2])
   if(lo>223||hi-lo<12&&lo>210)continue
   if(!x||!y||x===S-1||y===S-1)rim++
   count++;rows[y]++;cols[x]++
 }
 if(count<600||rim>45)return
 function span(hist:Uint16Array){
   let start=0,end=S-1
   for(let n=0;n+hist[start]<count*.007;start++)n+=hist[start]
   for(let n=0;n+hist[end]<count*.007;end--)n+=hist[end]
   return [start/S,(end-start+1)/S]
 }
 const [x,w]=span(cols),[y,h]=span(rows)
 return {x,y,w,h,tilt:0}
}

export function artwork(p:Uint8ClampedArray,aspect=1,box?:Area):Artwork|undefined{
 if(p?.length!==S*S*4||!Number.isFinite(aspect)||aspect<.25||aspect>4)return
 const area=box||studio(p)
 if(!area||!valid(area))return
 const {tilt,w,h,x,y}=area
 const cos=1/Math.sqrt(1+tilt*tilt),sin=tilt*cos
 const spanY=(h-Math.abs(sin)*w*aspect)/cos
 const spanX=(w*aspect-Math.abs(sin)*h)/cos
 if(spanY<.065||spanX<=.04||spanX/spanY<.085||spanX/spanY>2.5)return
 const cx=(x+w/2)*S-.5,cy=(y+h/2)*S-.5
 const rgb=new Float32Array(W*H*3)
 for(let row=0;row<H;row++)for(let col=0;col<W;col++){
   const k=3*(row*W+col)
   // Ignore the outermost boundary. A shared silhouette should never
   // count as matching type, artwork or printed volume.
   for(const a of [.25,.75])for(const b of [.25,.75]){
     const tx=((col+a)/W-.5)*S*spanX*.86,ty=((row+b)/H-.5)*S*spanY*.93
     const u=cx+(tx*cos+ty*sin)/aspect,v=cy+ty*cos-tx*sin
     if(u<0||v<0||u>=223||v>=223)return
     const i=Math.floor(u),j=Math.floor(v),off=4*(j*S+i)
     const dx=u-i,dy=v-j
     for(let ch=0;ch<3;ch++){
       const s=off+ch
       rgb[k+ch]+=.25*((1-dy)*((1-dx)*p[s]+dx*p[s+4])+dy*((1-dx)*p[s+896]+dx*p[s+900]))
     }
   }
 }
 return {ratio:spanX/spanY,rgb}
}

// Search small integer registration shifts, constrained in both axes.
// Scores are measured on the same common interior, so shifting cannot
// artificially improve them by discarding half the design.
export function compareArt(a?:Artwork,b?:Artwork):Agreement|undefined{
 if(!a||!b)return
 const aspect=Math.abs(Math.log(a.ratio/b.ratio))
 if(!Number.isFinite(aspect)||aspect>.29)return
 const primary=register(a.rgb,b.rgb,aspect)
 if(aspect<.045||primary&&primary.pattern>=.9)return primary
 // Foreground masks on thin packages may include a narrow border.
 // Align only the wider image, scaling by the measured ratio difference.
 const [wide,other]=a.ratio>b.ratio?[a.rgb,b.rgb]:[b.rgb,a.rgb]
 const aligned=new Float32Array(wide.length)
 const factor=Math.exp(-Math.min(.16,aspect))
 for(let x=0;x<W;x++){
   const p=(x+.5-W/2)*factor+W/2-.5,start=Math.floor(p),weight=p-start
   for(let y=0;y<H;y++)for(let c=0;c<3;c++){
     const i=3*(y*W+start)+c
     aligned[3*(y*W+x)+c]=wide[i]*(1-weight)+wide[i+3]*weight
   }
 }
 const corrected=register(aligned,other,aspect)
 return corrected&&(!primary||corrected.pattern>primary.pattern&&corrected.colorError<primary.colorError)?corrected:primary
}
function register(u:Float32Array,v:Float32Array,aspect:number){
 let best:Agreement|undefined
 for(let dy=-2;dy<=2;dy++)for(let dx=-1;dx<=1;dx++){
   let count=0,light=0
   const shift=3*(dy*W+dx)
   for(let y=4;y<H-4;y++)for(let x=3;x<W-3;x++){
     const i=3*(y*W+x)
     light+=u[i+1]-v[i+1+shift];count++
   }
   light=Math.max(-28,Math.min(28,light/count))
   let aa=0,bb=0,ab=0,error=0,bad=0,detail=0,tiles=0
   for(let y=4;y<H-4;y++)for(let x=3;x<W-3;x++){
     const i=3*(y*W+x),j=i+shift
     let diff=0,peak=0
     for(let c=0;c<3;c++){
       const s=i+c,t=j+c
       diff+=Math.abs(u[s]-v[t]-light)
       for(const d of [6,W*6]){
         const da=u[s-d]-u[s+d],db=v[t-d]-v[t+d]
         aa+=da*da;bb+=db*db;ab+=da*db
         if(da*db>0)peak=Math.max(peak,Math.min(Math.abs(da),Math.abs(db)))
       }
     }
     error+=diff/3
     if(diff>210)bad++
     if(peak>32){detail++;tiles|=1<<((y>>3)*3+Math.floor(x/8))}
   }
   const pattern=ab/Math.sqrt(aa*bb)
   if(!Number.isFinite(pattern))continue
   const details=tiles.toString(2).replaceAll('0','').length>=5?detail:0
   if(!best||best.pattern<pattern)best={pattern,colorError:error/count,outliers:bad/count,details,aspect}
 }
 return best
}
