import {prepareWasm,emitFullWasm} from './wasm-intern.js';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
let wasmPlan;
function rowSearch(A,B,n,m,cap,left,right,needA,needB,progressA,progressB){
    const target=n-m;
    const maxDelete=right,maxInsert=-left;
    // At depth d, j deletions imply k=2*j-d. Endpoints are x+1 (0 means
    // unreachable). Store compact rows for canonical tie-breaking on traceback.
    const Row=n<65535?Uint16Array:Uint32Array;
    const first=new Row(3);first[1]=1;
    const rows=[first],offsets=[0];
    let endD=0,endJ=0,prevLo=0,prevHi=0;
    for(let d=1;d<=cap;d++){
      const prev=rows[d-1],po=offsets[d-1];
      const lo=Math.max(prevLo,0,d-m,d+left),hi=Math.min(prevHi+1,d,n,right);
      if(hi<lo)break;
      const cur=new Row(hi-lo+3);rows.push(cur);offsets.push(lo);
      let k=2*lo-d;
      for(let j=lo;j<=hi;j++,k+=2){
        const dv=prev[j-po],iv=prev[j-po+1];
        let x=dv>0&&dv<=n?dv:-1;
        const alt=iv-1;if(alt>x&&alt-k<=m)x=alt;
        if(x<0)continue;
        let y=x-k;
        while(A[x]===B[y]){x++;y++;}
        // Impossible-to-finish paths only: globally absent suffix lines and
        // unique anchors already crossed on just one side force remaining edits.
        const da=maxDelete-j-needA[x],ib=maxInsert-(d-j)-needB[y];
        const delta=progressA[x]-progressB[y];
        if(da<0||ib<0||delta>ib||-delta>da)continue;
        cur[j-lo+1]=x+1;
      }
      let firstAt=1,lastAt=hi-lo+1;
      while(firstAt<=lastAt&&!cur[firstAt])firstAt++;
      while(lastAt>=firstAt&&!cur[lastAt])lastAt--;
      prevLo=lo+firstAt-1;prevHi=lo+lastAt-1;
      const last=d+target;
      if((last&1)===0){const j=last/2;if(j>=lo&&j<=hi&&cur[j-lo+1]===n+1){endD=d;endJ=j;break;}}
    }
    return {rows,offsets,endD,endJ};
}
function flatSearch(A,B,n,m,cap,left,right,size,needA,needB,progressA,progressB){
    const target=n-m;
    const maxDelete=right,maxInsert=-left;
    // At depth d, j deletions imply k=2*j-d. Endpoints are x+1 (0 means
    // unreachable). Store compact rows for canonical tie-breaking on traceback.
    const Row=n<65535?Uint16Array:Uint32Array;
    const trace=new Row(size);trace[1]=1;
    const offsets=new Int32Array(cap+1),starts=new Int32Array(cap+1);let at=3;
    let endD=0,endJ=0,prevLo=0,prevHi=0;
    for(let d=1;d<=cap;d++){
      const po=offsets[d-1],ps=starts[d-1];
      const lo=Math.max(prevLo,0,d-m,d+left),hi=Math.min(prevHi+1,d,n,right);
      if(hi<lo)break;
      const start=at;at+=hi-lo+3;starts[d]=start;offsets[d]=lo;
      let k=2*lo-d;
      for(let j=lo;j<=hi;j++,k+=2){
        const dv=trace[ps+j-po],iv=trace[ps+j-po+1];
        let x=dv>0&&dv<=n?dv:-1;
        const alt=iv-1;if(alt>x&&alt-k<=m)x=alt;
        if(x<0)continue;
        let y=x-k;
        while(A[x]===B[y]){x++;y++;}
        trace[start+j-lo+1]=x+1;
      }
      let firstAt=1,lastAt=hi-lo+1;
      // Retaining interior states is safe; only trim impossible edge states.
      // This avoids doing four unrelated memory reads on every wavefront cell.
      while(firstAt<=lastAt){
        const v=trace[start+firstAt],j=lo+firstAt-1,x=v-1,y=x-2*j+d;
        if(v){const da=maxDelete-j-needA[x],ib=maxInsert-d+j-needB[y],delta=progressA[x]-progressB[y];if(da>=0&&ib>=0&&delta<=ib&&-delta<=da)break;}
        trace[start+firstAt++]=0;
      }
      while(lastAt>=firstAt){
        const v=trace[start+lastAt],j=lo+lastAt-1,x=v-1,y=x-2*j+d;
        if(v){const da=maxDelete-j-needA[x],ib=maxInsert-d+j-needB[y],delta=progressA[x]-progressB[y];if(da>=0&&ib>=0&&delta<=ib&&-delta<=da)break;}
        trace[start+lastAt--]=0;
      }
      prevLo=lo+firstAt-1;prevHi=lo+lastAt-1;
      const last=d+target;
      if((last&1)===0){const j=last/2;if(j>=lo&&j<=hi&&trace[start+j-lo+1]===n+1){endD=d;endJ=j;break;}}
    }
    return {trace,offsets,starts,endD,endJ};
}
// Sparse exact LCS (Hunt–Szymanski thresholds), with rollback per old
// row. The canonical shortest script is reverse lexicographic maximum of
// (old coordinate after edit before snake, deletion preferred). Hence at a
// prefix endpoint, prefer an optimal deletion, then an optimal insertion;
// otherwise match. This selects the same greedy-snake path as the reference.
// No sparse match is assumed mandatory or used heuristically.
function sparseCanonical(A,B,n,m,next,cap,prefix){
  const offsets=new Int32Array(next+1);
  for(let j=0;j<m;j++){const id=B[j];if(id)offsets[id]++;}
  let pairs=0;
  const limit=Math.min(750000,Math.floor(cap*cap*.35/(Math.ceil(Math.log2(Math.min(n,m)+1))+2)));
  for(let i=0;i<n;i++){pairs+=offsets[A[i]];if(pairs>limit)return null;}
  let total=0;
  for(let id=1;id<next;id++){const count=offsets[id];offsets[id]=total;total+=count;}
  offsets[next]=total;
  const fill=offsets.slice(0,next),pos=new Int32Array(total);
  for(let j=0;j<m;j++){const id=B[j];if(id)pos[fill[id]++]=j;}
  const tails=new Int32Array(Math.min(n,m)),rowLog=new Int32Array(n+1),
    logRank=new Int32Array(pairs),logOld=new Int32Array(pairs);
  let len=0,p=0;
  for(let i=0;i<n;i++){
    const id=A[i],from=offsets[id],to=offsets[id+1];
    // Descending positions avoid counting two matches in the same old row.
    for(let at=to-1;at>=from;at--){
      const j=pos[at];let l=len;
      if(len&&tails[len-1]>=j){l=0;let h=len-1;while(l<h){const q=(l+h)>>>1;if(tails[q]<j)l=q+1;else h=q;}}
      if(l<len&&tails[l]===j)continue;
      logRank[p]=l;logOld[p++]=l===len?-1:tails[l];tails[l]=j;
      if(l===len)len++;
    }
    rowLog[i+1]=p;
  }
  // tails[L-1] is the earliest possible final B position of an L-length
  // common subsequence of the current old prefix. Roll back its last row
  // once to test deletion. If that is not optimal, all B positions
  // after this earliest threshold must be inserted before the forced
  // match in reverse traversal; decreasing y cannot make deletion optimal.
  const rev=[];
  function add(o,p,dels,ins){
    if(!dels&&!ins)return;
    o+=prefix;p+=prefix;const last=rev[rev.length-1];
    if(last&&o+dels===last.o&&p+ins===last.p){last.o=o;last.p=p;last.dels+=dels;last.ins+=ins;}
    else rev.push({o,p,dels,ins});
  }
  let x=n,y=m,L=len;
  while(x&&L){
    const t=tails[L-1];
    for(let at=rowLog[x]-1,end=rowLog[x-1];at>=end;at--){
      const k=logRank[at],old=logOld[at];if(old===-1)len--;else tails[k]=old;
    }
    if(len>=L&&tails[L-1]<y){x--;add(x,y,1,0);continue;}
    if(y>t+1)add(x,t+1,0,y-t-1);
    x--;y=t;L--;
  }
  add(0,0,x,y);
  return rev.reverse();
}
function fallbackChanges(A,B,n,m,next,cap,left,right,progressA,progressB,prefix){
  const changes=[];
    // Certified hot path above has already returned. Sparse matching is
    // considered only for the unresolved rectangle before wavefront fallback.
    if(cap>=256&&n+m>=512){
      const sparse=sparseCanonical(A,B,n,m,next,cap,prefix);
      if(sparse!==null)return sparse;
    }
    const size=(right+1)*(1-left)+3*(cap+1)+4;
    const present=new Uint8Array(next);
    for(let i=0;i<m;i++)present[B[i]]=1;
    const needA=new Uint32Array(n+1),needB=new Uint32Array(m+1);
    for(let i=n-1;i>=0;i--)needA[i]=needA[i+1]+(present[A[i]]?0:1);
    for(let i=m-1;i>=0;i--)needB[i]=needB[i+1]+(B[i]===0?1:0);
    // Narrow searches do not amortize the larger flat buffer. Keep compact
    // per-row pruning there; use the branch-light flat search for wide frontiers.
    const flat=size>=150000&&size<=40000000;
    const result=flat?flatSearch(A,B,n,m,cap,left,right,size,needA,needB,progressA,progressB):rowSearch(A,B,n,m,cap,left,right,needA,needB,progressA,progressB);
    const {trace,rows,offsets,starts,endD,endJ}=result;
    if(!endD)throw new Error('No edit path');
    const edits=new Array(endD);let j=endJ;
    for(let d=endD;d>0;d--){
      const ps=flat?starts[d-1]:0,prev=flat?trace:rows[d-1],po=offsets[d-1],k=2*j-d,dv=prev[ps+j-po],iv=prev[ps+j-po+1];
      const del=dv>0&&dv<=n?dv:-1,ins=iv>0&&iv<=m+k+1?iv-1:-1;
      const bit=del>=ins?0:1,pj=j-(bit===0?1:0);
      const x=prev[ps+pj-po+1]-1,y=x-(2*pj-(d-1));
      edits[d-1]=[x+prefix,y+prefix,bit];j=pj;
    }
    let last=null;
    for(const [o,p,bit] of edits){
      if(!last||last.o+last.dels!==o||last.p+last.ins!==p){last={o,p,dels:0,ins:0};changes.push(last);}
      if(bit)last.ins++;else last.dels++;
    }
  return changes;
}
// Exact line diff: interned tokens, typed-array Myers frontier, admissible bounds.
export function run(input) {
  if (!input || typeof input.old !== 'string' || typeof input.new !== 'string') throw new TypeError('Expected old/new strings');
  const prep=prepareWasm(input.old,input.new);
  let a,b,bareA,bareB,N,M,same,prefix=0,suffix=0;
  if(prep){
    ({bareA,bareB,N,M,prefix,suffix}=prep);
    same=(i,j)=>prep.A[i-prefix]===prep.B[j-prefix];
  }else{
    a=input.old.split('\n');b=input.new.split('\n');
    bareA=a[a.length-1]!=='';bareB=b[b.length-1]!=='';
    if(!bareA)a.pop();if(!bareB)b.pop();
    N=a.length;M=b.length;
    same=(i,j)=>a[i]===b[j]&&(bareA&&i===N-1)===(bareB&&j===M-1);
    while(prefix<N&&prefix<M&&same(prefix,prefix))prefix++;
    while(suffix<N-prefix&&suffix<M-prefix&&same(N-1-suffix,M-1-suffix))suffix++;
  }
  if(prefix===N&&prefix===M)return `makefun-diff/1 old=${N} new=${M} hunks=0 deleted=0 inserted=0\n`;
  const n=N-prefix-suffix,m=M-prefix-suffix;
  // Sparse changes can be solved directly on strings before interning.
  // If the shallow exact wavefront fails, discard it and use the full search.
  if(n&&m&&n+m>=300&&Math.abs(n-m)<=128){
    const Row=n<65535?Uint16Array:Uint32Array,first=new Row(3);first[1]=1;
    const rows=[first],offsets=[0],target=n-m;
    let endD=0,endJ=0;
    for(let d=1;d<=256;d++){
      const prev=rows[d-1],po=offsets[d-1],lo=Math.max(0,d-m),hi=Math.min(d,n);
      if(hi<lo)break;
      const cur=new Row(hi-lo+3);rows.push(cur);offsets.push(lo);
      let k=2*lo-d;
      for(let j=lo;j<=hi;j++,k+=2){
        const dv=prev[j-po],iv=prev[j-po+1];
        let x=dv>0&&dv<=n?dv:-1;const alt=iv-1;if(alt>x&&alt-k<=m)x=alt;
        if(x<0)continue;
        let y=x-k;
        while(x<n&&y<m&&same(prefix+x,prefix+y)){x++;y++;}
        cur[j-lo+1]=x+1;
      }
      const last=d+target;if(!(last&1)){const j=last/2;if(j>=lo&&j<=hi&&cur[j-lo+1]===n+1){endD=d;endJ=j;break;}}
    }
    if(endD){
      const edits=new Array(endD);let j=endJ;
      for(let d=endD;d>0;d--){
        const prev=rows[d-1],po=offsets[d-1],k=2*j-d,dv=prev[j-po],iv=prev[j-po+1];
        const del=dv>0&&dv<=n?dv:-1,ins=iv>0&&iv<=m+k+1?iv-1:-1;
        const bit=del>=ins?0:1,pj=j-(bit===0?1:0);
        const x=prev[pj-po+1]-1,y=x-(2*pj-(d-1));
        edits[d-1]=[x+prefix,y+prefix,bit];j=pj;
      }
      const changes=[];let last=null;
      for(const [o,p,bit] of edits){
        if(!last||last.o+last.dels!==o||last.p+last.ins!==p){last={o,p,dels:0,ins:0};changes.push(last);}
        if(bit)last.ins++;else last.dels++;
      }
      return emit(changes,a,b,N,M,bareA,bareB,prep,input);
    }
  }
  const {A,B,aPos,bPos,next,hasMatch}=prep??intern(a,b,N,M,prefix,n,m,bareA,bareB);
  // An increasing chain of unique matches, plus matches in its disjoint gaps,
  // is a valid common subsequence. Its cost bounds the optimal edit distance.
  // It is NOT substituted for the canonical edit script.
  let progressA,progressB,wasmChanges;
  let certX,certY,certCap,certCount=0,maxCap=0,work=0,useCert=false;
  function bound(){
    if(n+m>=8192&&n+m<=1000000&&next*4>=n){
      // Numeric plan computed by standard runtime-generated WebAssembly.
      // Keep the exact JavaScript plan for small/unsupported inputs.
      let plan;try{if(!wasmPlan)wasmPlan=require('./kernel.js').wasmPlan;plan=wasmPlan(A,B,aPos,bPos,n,m,prefix);}catch{}
      if(plan){
        if(plan.changes){wasmChanges=plan.changes;return plan.cap;}
        const {cap,anchors}=plan;
        certX=plan.certX;certY=plan.certY;certCap=plan.certCap;certCount=plan.certCount;maxCap=plan.maxCap;work=plan.work;
        useCert=certCount>0&&maxCap<=2000&&work<cap*cap*.9;
        if(!useCert){
          progressA=new Uint32Array(n+1);progressB=new Uint32Array(m+1);
          for(let z=0;z<anchors.length;z++){progressA[anchors[z]+1]=1;progressB[bPos[A[anchors[z]]]]=1;}
          for(let i=1;i<=n;i++)progressA[i]+=progressA[i-1];
          for(let i=1;i<=m;i++)progressB[i]+=progressB[i-1];
        }
        return cap;
      }
    }
    const tails=new Int32Array(n),which=new Int32Array(n),prev=new Int32Array(n);
    let len=0;
    for(let i=0;i<n;i++){
      const v=A[i],p=bPos[v];if(aPos[v]<=0||p<=0)continue;
      let l=len;if(len&&tails[len-1]>=p){l=0;let h=len-1;while(l<h){const q=(l+h)>>>1;if(tails[q]<p)l=q+1;else h=q;}}
      tails[l]=p;prev[i]=l?which[l-1]:-1;which[l]=i;if(l===len)len++;
    }
    const anchors=new Int32Array(len);let pos=len?which[len-1]:-1;
    for(let i=len-1;i>=0;i--){anchors[i]=pos;pos=prev[pos];}
    let x=0,y=0,matched=len; let dp=new Uint16Array(16); const wA=new Int32Array(len+1),wB=new Int32Array(len+1),costs=new Int32Array(len+2);
    for(let z=0;z<=len;z++){
      let ex=z<len?anchors[z]:n,ey=z<len?bPos[A[ex]]-1:m;const gapCost=ex-x+ey-y+2*matched;
      const nx=ex+1,ny=ey+1;
      while(x<ex&&y<ey&&A[x]===B[y]){x++;y++;matched++;}
      while(x<ex&&y<ey&&A[ex-1]===B[ey-1]){ex--;ey--;matched++;}
      const cols=ey-y,rows=ex-x;
      // Only tokens present on the opposite side can participate in an
      // alternative matching. Already matched prefix/suffix lines cancel.
      let potentialA=0,potentialB=0,before=matched;
      for(let i=x;i<ex;i++)if(bPos[A[i]])potentialA++;
      for(let j=y;j<ey;j++)if(B[j])potentialB++;
      if(rows===1){for(let j=y;j<ey;j++)if(A[x]===B[j]){matched++;break;}}
      else if(cols===1){for(let i=x;i<ex;i++)if(A[i]===B[y]){matched++;break;}}
      else if(cols&&rows&&cols*rows<=10000){
        if(dp.length<=cols)dp=new Uint16Array(cols+1);else dp.fill(0,0,cols+1);
        for(let i=x;i<ex;i++){let diag=0;for(let j=1;j<=cols;j++){const v=dp[j];dp[j]=A[i]===B[y+j-1]?diag+1:Math.max(v,dp[j-1]);diag=v;}}
        matched+=dp[cols];
      }
      wA[z]=potentialA-(matched-before)-1;wB[z]=potentialB-(matched-before)-1;costs[z+1]=costs[z]+gapCost-2*matched;x=nx;y=ny;
    }
    // Mandatory-anchor certificate. A maximal run of t skipped chain
    // anchors lies between two retained chain anchors (or the ends).
    // As chain tokens are unique, that rectangle can match only its
    // non-chain tokens. Replacing its matches by the skipped chain
    // anchors and the feasible common subsequences in its t+1 gaps
    // strictly improves the path if either sum(w) < -1.
    // Every interval containing skipped anchor c includes gaps c,c+1.
    // Maximum suffix ending c plus maximum prefix starting c+1 bounds
    // every such interval, so < -1 certifies c in every optimal path.
    const backA=new Int32Array(len+1),backB=new Int32Array(len+1);
    let rA=0,rB=0;
    for(let z=len;z>=0;z--){rA=wA[z]+Math.max(0,rA);rB=wB[z]+Math.max(0,rB);backA[z]=rA;backB[z]=rB;}
    let fA=0,fB=0,prevX=0,prevY=0,prevGap=0;
    certX=new Int32Array(len);certY=new Int32Array(len);certCap=new Int32Array(len+1);
    for(let z=0;z<len;z++){
      fA=wA[z]+Math.max(0,fA);fB=wB[z]+Math.max(0,fB);
      if(fA+backA[z+1]<-1||fB+backB[z+1]<-1){
        const xx=anchors[z],yy=bPos[A[xx]]-1;
        const segCost=costs[z+1]-costs[prevGap];
        certX[certCount]=xx;certY[certCount]=yy;certCap[certCount++]=segCost;
        if(xx>prevX&&yy>prevY){maxCap=Math.max(maxCap,segCost);work+=segCost*segCost;}
        prevX=xx+1;prevY=yy+1;prevGap=z+1;
      }
    }
    const segCost=costs[len+1]-costs[prevGap];certCap[certCount]=segCost;
    if(n>prevX&&m>prevY){maxCap=Math.max(maxCap,segCost);work+=segCost*segCost;}
    const cap=n+m-2*matched;
    useCert=certCount>0&&maxCap<=2000&&work<cap*cap*.9;
    if(!useCert){
      progressA=new Uint32Array(n+1);progressB=new Uint32Array(m+1);
      for(let z=0;z<len;z++){progressA[anchors[z]+1]=1;progressB[bPos[A[anchors[z]]]]=1;}
      for(let i=1;i<=n;i++)progressA[i]+=progressA[i-1];
      for(let i=1;i<=m;i++)progressB[i]+=progressB[i-1];
    }
    return cap;
  }
  const changes=[];
  if(n===0||m===0||!hasMatch)changes.push({o:prefix,p:prefix,dels:n,ins:m});
  else {
    const cap=bound(),target=n-m,left=(target-cap)/2,right=(target+cap)/2;
    if(wasmChanges)return emit(wasmChanges,a,b,N,M,bareA,bareB,prep,input);
    if(useCert){
      // Each certified point belongs to every shortest global path.
      // Solve rectangles separately using the same greedy tie rule.
      // Only trim their initial equal snake, never a local suffix:
      // moving suffix matches can change the canonical script.
      let trace=new Int32Array(Math.max(16,Math.floor((maxCap+1)*(maxCap+6)/2)));
      const editX=new Int32Array(maxCap),editY=new Int32Array(maxCap),editBit=new Uint8Array(maxCap);
      let ax=0,by=0;
      for(let c=0;c<=certCount;c++){
        const ex=c<certCount?certX[c]:n,ey=c<certCount?certY[c]:m;
        while(ax<ex&&by<ey&&A[ax]===B[by]){ax++;by++;}
        const nn=ex-ax,mm=ey-by;
        if(!nn||!mm){if(nn||mm)changes.push({o:ax+prefix,p:by+prefix,dels:nn,ins:mm});}
        else {
          const shift=nn-mm,cap2=certCap[c],maxDel=(cap2+shift)/2,maxIns=(cap2-shift)/2;trace[0]=0;trace[1]=1;trace[2]=0;
          let end=0,endJ=0;
          for(let d=1;d<=cap2;d++){
            const po=(d-1)*(d+4)/2,co=d*(d+5)/2;
            const lo=Math.max(0,d-maxIns,d-mm),hi=Math.min(d,maxDel,nn);
            trace[co+lo]=0;trace[co+hi+2]=0;
            let k=2*lo-d;
            for(let j=lo;j<=hi;j++,k+=2){
              const dv=trace[po+j],iv=trace[po+j+1];
              let x=dv>0&&dv<=nn?dv:-1;
              const alt=iv-1;if(alt>x&&alt-k<=mm)x=alt;
              if(x<0){trace[co+j+1]=0;continue;}
              let y=x-k;
              while(x<nn&&y<mm&&A[ax+x]===B[by+y]){x++;y++;}
              trace[co+j+1]=x+1;
            }
            const q=d+shift;
            if(!(q&1)&&q>=2*lo&&q<=2*hi&&trace[co+(q>>1)+1]===nn+1){end=d;endJ=q>>1;break;}
          }
          if(!end)throw new Error('No segment edit path');
          let j=endJ;
          for(let d=end;d>0;d--){
            const po=(d-1)*(d+4)/2,k=2*j-d,dv=trace[po+j],iv=trace[po+j+1];
            const del=dv>0&&dv<=nn?dv:-1,ins=iv>0&&iv<=mm+k+1?iv-1:-1;
            const bit=del>=ins?0:1,pj=j-(bit===0?1:0);
            const x=trace[po+pj+1]-1,y=x-(2*pj-(d-1));
            editX[d-1]=ax+x+prefix;editY[d-1]=by+y+prefix;editBit[d-1]=bit;j=pj;
          }
          let last=null;
          for(let i=0;i<end;i++){
            const o=editX[i],p=editY[i],bit=editBit[i];
            if(!last||last.o+last.dels!==o||last.p+last.ins!==p){last={o,p,dels:0,ins:0};changes.push(last);}
            if(bit)last.ins++;else last.dels++;
          }
        }
        ax=ex+1;by=ey+1;
      }
      return emit(changes,a,b,N,M,bareA,bareB,prep,input);
    }
    return emit(fallbackChanges(A,B,n,m,next,cap,left,right,progressA,progressB,prefix),a,b,N,M,bareA,bareB,prep,input);
  }
  return emit(changes,a,b,N,M,bareA,bareB,prep,input);
}
function emit(changes,a,b,N,M,bareA,bareB,prep,input){
  if(prep){const s=emitFullWasm(changes,prep);if(s!==null)return s;}
  let deleted=0,inserted=0;
  for(const c of changes){deleted+=c.dels;inserted+=c.ins;}
  const out=[''];let h=0;
  const oldLine=prep
    ?(op,i)=>out.push(op+input.old.slice((prep.offsetsA[i]-prep.os)>>>1,(prep.offsetsA[i+1]-prep.os)>>>1)+(bareA&&i===N-1?'\n%\n':''))
    :(op,i)=>out.push(op+a[i]+(bareA&&i===N-1?'\n%\n':'\n'));
  const newLine=prep
    ?(i)=>out.push('+'+input.new.slice((prep.offsetsB[i]-prep.ns)>>>1,(prep.offsetsB[i+1]-prep.ns)>>>1)+(bareB&&i===M-1?'\n%\n':''))
    :(i)=>out.push('+'+b[i]+(bareB&&i===M-1?'\n%\n':'\n'));
  for(let i=0;i<changes.length;){
    let e=i+1;while(e<changes.length&&changes[e].o-changes[e-1].o-changes[e-1].dels<=6)e++;
    const f=changes[i],l=changes[e-1];
    const os=Math.max(0,f.o-3),ns=f.p-(f.o-os),after=Math.min(3,N-l.o-l.dels);
    const oe=l.o+l.dels+after,ne=l.p+l.ins+after;
    out.push(`@ ${os+1} ${oe-os} ${ns+1} ${ne-ns}\n`);h++;
    let at=os;
    for(;i<e;i++){
      const c=changes[i];for(;at<c.o;at++)oldLine('=',at);
      for(let z=0;z<c.dels;z++)oldLine('-',c.o+z);
      for(let z=0;z<c.ins;z++)newLine(c.p+z);
      at=c.o+c.dels;
    }
    for(;at<oe;at++)oldLine('=',at);
  }
  out[0]=`makefun-diff/1 old=${N} new=${M} hunks=${h} deleted=${deleted} inserted=${inserted}\n`;
  return out.join('');
  }

function intern(a,b,N,M,prefix,n,m,bareA,bareB){
  const A=new Int32Array(n+1),B=new Int32Array(m+1),dict=new Map();A[n]=-1;B[m]=-2;
  const aPos=new Int32Array(n+1),bPos=new Int32Array(n+1);
  let next=1,bareId=0;
  for(let i=0;i<n;i++){
    const s=a[prefix+i];
    if(bareA&&prefix+i===N-1){bareId=next++;A[i]=bareId;}
    else {let id=dict.get(s);if(id===undefined){id=next++;dict.set(s,id);}A[i]=id;}
    const v=A[i];aPos[v]=aPos[v]===0?i+1:-1;
  }
  let hasMatch=false;
  for(let i=0;i<m;i++){
    const s=b[prefix+i];
    B[i]=bareB&&prefix+i===M-1?(bareId&&a[N-1]===s?bareId:0):(dict.get(s)??0);
    const v=B[i];if(v){hasMatch=true;bPos[v]=bPos[v]===0?i+1:-1;}
  }
  return {A,B,aPos,bPos,next,hasMatch};
}
