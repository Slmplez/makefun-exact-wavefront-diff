// Exact line diff: interned tokens, typed-array Myers frontier, admissible bounds.
export function run(input) {
  if (!input || typeof input.old !== 'string' || typeof input.new !== 'string') throw new TypeError('Expected old/new strings');
  const a=input.old.split('\n'),b=input.new.split('\n');
  const bareA=a[a.length-1]!=='',bareB=b[b.length-1]!=='';
  if(!bareA)a.pop();if(!bareB)b.pop();
  const N=a.length,M=b.length;
  const same=(i,j)=>a[i]===b[j]&&(bareA&&i===N-1)===(bareB&&j===M-1);
  let prefix=0,suffix=0;
  while(prefix<N&&prefix<M&&same(prefix,prefix))prefix++;
  while(suffix<N-prefix&&suffix<M-prefix&&same(N-1-suffix,M-1-suffix))suffix++;
  if(prefix===N&&prefix===M)return `makefun-diff/1 old=${N} new=${M} hunks=0 deleted=0 inserted=0\n`;
  const n=N-prefix-suffix,m=M-prefix-suffix;
  const A=new Int32Array(n+1),B=new Int32Array(m+1),dict=new Map();A[n]=-1;B[m]=-2;
  let next=1,bareId=0;
  for(let i=0;i<n;i++){
    const s=a[prefix+i];
    if(bareA&&prefix+i===N-1){bareId=next++;A[i]=bareId;}
    else {let id=dict.get(s);if(id===undefined){id=next++;dict.set(s,id);}A[i]=id;}
  }
  let hasMatch=false;
  for(let i=0;i<m;i++){
    const s=b[prefix+i];
    B[i]=bareB&&prefix+i===M-1?(bareId&&a[N-1]===s?bareId:0):(dict.get(s)??0);
    if(B[i])hasMatch=true;
  }
  // An increasing chain of unique matches, plus matches in its disjoint gaps,
  // is a valid common subsequence. Its cost bounds the optimal edit distance.
  // It is NOT substituted for the canonical edit script.
  const progressA=new Uint32Array(n+1),progressB=new Uint32Array(m+1);
  function bound(){
    const aPos=new Int32Array(next),bPos=new Int32Array(next);
    for(let i=0;i<n;i++){const v=A[i];aPos[v]=aPos[v]===0?i+1:-1;}
    for(let i=0;i<m;i++){const v=B[i];if(v)bPos[v]=bPos[v]===0?i+1:-1;}
    const tails=new Int32Array(n),which=new Int32Array(n),prev=new Int32Array(n);
    let len=0;
    for(let i=0;i<n;i++){
      const v=A[i],p=bPos[v];if(aPos[v]<=0||p<=0)continue;
      let l=0,h=len;while(l<h){const q=(l+h)>>>1;if(tails[q]<p)l=q+1;else h=q;}
      tails[l]=p;prev[i]=l?which[l-1]:-1;which[l]=i;if(l===len)len++;
    }
    const anchors=new Int32Array(len);let pos=len?which[len-1]:-1;
    for(let i=len-1;i>=0;i--){anchors[i]=pos;pos=prev[pos];}
    for(let z=0;z<len;z++){progressA[anchors[z]+1]=1;progressB[bPos[A[anchors[z]]]]=1;}
    for(let i=1;i<=n;i++)progressA[i]+=progressA[i-1];
    for(let i=1;i<=m;i++)progressB[i]+=progressB[i-1];
    let x=0,y=0,matched=len;
    for(let z=0;z<=len;z++){
      let ex=z<len?anchors[z]:n,ey=z<len?bPos[A[ex]]-1:m;
      const nx=ex+1,ny=ey+1;
      while(x<ex&&y<ey&&A[x]===B[y]){x++;y++;matched++;}
      while(x<ex&&y<ey&&A[ex-1]===B[ey-1]){ex--;ey--;matched++;}
      const cols=ey-y,rows=ex-x;
      if(cols&&rows&&cols*rows<=10000){
        const dp=new Uint16Array(cols+1);
        for(let i=x;i<ex;i++){let diag=0;for(let j=1;j<=cols;j++){const v=dp[j];dp[j]=A[i]===B[y+j-1]?diag+1:Math.max(v,dp[j-1]);diag=v;}}
        matched+=dp[cols];
      }
      x=nx;y=ny;
    }
    return n+m-2*matched;
  }
  const changes=[];
  if(n===0||m===0||!hasMatch)changes.push({o:prefix,p:prefix,dels:n,ins:m});
  else {
    const cap=bound(),target=n-m,left=(target-cap)/2,right=(target+cap)/2;
    const present=new Uint8Array(next);
    for(let i=0;i<m;i++)present[B[i]]=1;
    const needA=new Uint32Array(n+1),needB=new Uint32Array(m+1);
    for(let i=n-1;i>=0;i--)needA[i]=needA[i+1]+(present[A[i]]?0:1);
    for(let i=m-1;i>=0;i--)needB[i]=needB[i+1]+(B[i]===0?1:0);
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
    if(!endD)throw new Error('No edit path');
    const edits=new Array(endD);let j=endJ;
    for(let d=endD;d>0;d--){
      const prev=rows[d-1],po=offsets[d-1],k=2*j-d,dv=prev[j-po],iv=prev[j-po+1];
      const del=dv>0&&dv<=n?dv:-1,ins=iv>0&&iv<=m+k+1?iv-1:-1;
      const bit=del>=ins?0:1,pj=j-(bit===0?1:0);
      const x=prev[pj-po+1]-1,y=x-(2*pj-(d-1));
      edits[d-1]=[x+prefix,y+prefix,bit];j=pj;
    }
    let last=null;
    for(const [o,p,bit] of edits){
      if(!last||last.o+last.dels!==o||last.p+last.ins!==p){last={o,p,dels:0,ins:0};changes.push(last);}
      if(bit)last.ins++;else last.dels++;
    }
  }
  let deleted=0,inserted=0;
  for(const c of changes){deleted+=c.dels;inserted+=c.ins;}
  const out=[''];let h=0;
  const oldLine=(op,i)=>out.push(op+a[i]+(bareA&&i===N-1?'\n%\n':'\n'));
  const newLine=(i)=>out.push('+'+b[i]+(bareB&&i===M-1?'\n%\n':'\n'));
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
