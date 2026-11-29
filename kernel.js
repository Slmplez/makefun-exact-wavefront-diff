// Transparent source-only prototype. The symbolic instructions below are
// assembled to standard WebAssembly at process runtime; no binary artifact,
// compiler executable, native module, or network dependency is shipped.
const u=n=>{const out=[];do{let x=n&127;n>>>=7;out.push(x|(n?128:0));}while(n);return out;};
const si=n=>{const out=[];for(;;){const v=n&127;n>>=7;const done=(n===0&&!(v&64))||(n===-1&&(v&64));out.push(v|(done?0:128));if(done)return out;}};
const txt=s=>{const a=Array.from(new TextEncoder().encode(s));return [...u(a.length),...a];};
const sec=(id,data)=>[id,...u(data.length),...data];
const vt={i32:0x7f,f64:0x7c};
const ops={
 'i32.eqz':0x45,'i32.eq':0x46,'i32.ne':0x47,'i32.lt_s':0x48,'i32.lt_u':0x49,'i32.gt_s':0x4a,'i32.gt_u':0x4b,
 'i32.le_s':0x4c,'i32.le_u':0x4d,'i32.ge_s':0x4e,'i32.ge_u':0x4f,
 'i32.add':0x6a,'i32.sub':0x6b,'i32.mul':0x6c,'i32.div_s':0x6d,'i32.div_u':0x6e,'i32.rem_s':0x6f,'i32.and':0x71,'i32.or':0x72,'i32.xor':0x73,'i32.shl':0x74,'i32.shr_s':0x75,'i32.shr_u':0x76,
 'f64.add':0xa0,'f64.sub':0xa1,'f64.mul':0xa2,'f64.convert_i32_s':0xb7,'f64.convert_i32_u':0xb8,
 'select':0x1b,'drop':0x1a,'return':0x0f,'nop':0x01
};
function assemble(source){
 const tokens=source.replace(/;;[^\n]*/g,'').match(/\(|\)|[^\s()]+/g)||[];let at=0;
 function read(){const t=tokens[at++];if(t!=='(')return t;const a=[];while(tokens[at]!==')')a.push(read());at++;return a;}
 const funcs=[];while(at<tokens.length)funcs.push(read());const ids=new Map(funcs.map((f,i)=>[f[1],i]));
 const types=[],codes=[];
 for(const f of funcs){
  if(f[0]!=='func')throw Error('expected func');
  const names=new Map(),params=[],results=[],locals=[];let k=2;
  while(Array.isArray(f[k])&&['param','local','result'].includes(f[k][0])){
   const [kind,...v]=f[k++];
   if(kind==='result'){results.push(vt[v[0]]);continue;}
   const list=kind==='param'?params:locals;
   if(vt[v[1]]===undefined)throw Error('type');
   names.set(v[0],params.length+locals.length);list.push(vt[v[1]]);
  }
  types.push([0x60,...u(params.length),...params,...u(results.length),...results]);
  const out=[],labels=[];
  const emit=(...x)=>out.push(...x);
  function compile(e){
   if(!Array.isArray(e))throw Error('expression '+e);
   const op=e[0];
   if(op==='local.get'||op==='local.set'||op==='local.tee'){if(op!=='local.get')compile(e[2]);const id=names.get(e[1]);if(id===undefined)throw Error('local '+e[1]);emit(op==='local.get'?0x20:op==='local.set'?0x21:0x22,...u(id));return;}
   if(op==='i32.const'){emit(0x41,...si(Number(e[1])));return;}
   if(op==='f64.const'){const a=new Uint8Array(8);new DataView(a.buffer).setFloat64(0,Number(e[1]),true);emit(0x44,...a);return;}
   if(op==='get'||op==='put'){
    // Array address macro, base and index are explicit expressions.
    compile(e[1]);compile(e[2]);emit(0x41,2,0x74,0x6a);
    if(op==='put'){compile(e[3]);emit(0x36,2,0);}else emit(0x28,2,0);
    return;
   }
   if(op==='f64.store'){compile(e[1]);compile(e[2]);emit(0x39,3,0);return;}
   if(op==='imax'||op==='imin'){
    compile(e[1]);compile(e[2]);compile(e[1]);compile(e[2]);emit(op==='imax'?0x4a:0x48,0x1b);return;
   }
   if(op==='block'||op==='loop'){
    emit(op==='block'?0x02:0x03,0x40);labels.push(e[1]);for(let i=2;i<e.length;i++)compile(e[i]);labels.pop();emit(0x0b);return;
   }
   if(op==='if'){
    compile(e[1]);emit(0x04,0x40);labels.push(null);
    if(e[2][0]!=='then')throw Error('then');for(let i=1;i<e[2].length;i++)compile(e[2][i]);
    if(e[3]){emit(0x05);if(e[3][0]!=='else')throw Error('else');for(let i=1;i<e[3].length;i++)compile(e[3][i]);}
    labels.pop();emit(0x0b);return;
   }
   if(op==='br'||op==='br_if'){
    if(op==='br_if')compile(e[2]);const d=labels.length-1-labels.lastIndexOf(e[1]);if(d>=labels.length)throw Error('label '+e[1]);emit(op==='br'?0x0c:0x0d,...u(d));return;
   }
   if(op==='call'){for(let i=2;i<e.length;i++)compile(e[i]);emit(0x10,...u(ids.get(e[1])));return;}
   if(ops[op]!==undefined){for(let i=1;i<e.length;i++)compile(e[i]);emit(ops[op]);return;}
   throw Error('opcode '+op);
  }
  for(;k<f.length;k++)compile(f[k]);emit(0x0b);
  const groups=[];for(const t of locals){const l=groups[groups.length-1];if(l&&l[1]===t)l[0]++;else groups.push([1,t]);}
  const body=[...u(groups.length),...groups.flatMap(([n,t])=>[...u(n),t]),...out];codes.push([...u(body.length),...body]);
 }
 const exports=[...u(3),...txt('memory'),2,0,...txt('plan'),0,...u(ids.get('$plan')),...txt('segments'),0,...u(ids.get('$segments'))];
 return new Uint8Array([0,97,115,109,1,0,0,0,
  ...sec(1,[...u(types.length),...types.flat()]),
  ...sec(3,[...u(funcs.length),...funcs.flatMap((_,i)=>u(i))]),
  ...sec(5,[1,0,1]),...sec(7,exports),...sec(10,[...u(codes.length),...codes.flat()])]);
}
const source=String.raw`
(func $plan
(param $n i32) (param $m i32)
(param $A i32) (param $B i32) (param $aPos i32) (param $bPos i32)
(param $tails i32) (param $which i32) (param $prev i32) (param $anchors i32)
(param $wA i32) (param $wB i32) (param $costs i32) (param $backA i32) (param $backB i32)
(param $certX i32) (param $certY i32) (param $certCap i32) (param $dp i32) (param $meta i32)
(local $i i32) (local $j i32) (local $z i32) (local $v i32) (local $p i32) (local $l i32) (local $h i32) (local $q i32)
(local $len i32) (local $x i32) (local $y i32) (local $ex i32) (local $ey i32) (local $nx i32) (local $ny i32)
(local $matched i32) (local $gapCost i32) (local $rows i32) (local $cols i32)
(local $potentialA i32) (local $potentialB i32) (local $before i32) (local $diag i32) (local $old i32)
(local $ra i32) (local $rb i32) (local $fa i32) (local $fb i32) (local $prevX i32) (local $prevY i32) (local $prevGap i32)
(local $count i32) (local $maxCap i32) (local $segCost i32) (local $work f64)
;; Build increasing chain of unique equal-token pairs using exact LIS.
(block $iend (loop $iloop
 (br_if $iend (i32.ge_s (local.get $i) (local.get $n)))
 (local.set $v (get (local.get $A) (local.get $i)))
 (local.set $p (get (local.get $bPos) (local.get $v)))
 (if (i32.and (i32.gt_s (get (local.get $aPos) (local.get $v)) (i32.const 0)) (i32.gt_s (local.get $p) (i32.const 0)))
 (then
  (local.set $l (local.get $len))
  (if (local.get $len) (then
   (if (i32.ge_s (get (local.get $tails) (i32.sub (local.get $len) (i32.const 1))) (local.get $p)) (then
    (local.set $l (i32.const 0))
    (local.set $h (i32.sub (local.get $len) (i32.const 1)))
    (block $bend (loop $bloop
     (br_if $bend (i32.ge_s (local.get $l) (local.get $h)))
     (local.set $q (i32.shr_u (i32.add (local.get $l) (local.get $h)) (i32.const 1)))
     (if (i32.lt_s (get (local.get $tails) (local.get $q)) (local.get $p))
      (then (local.set $l (i32.add (local.get $q) (i32.const 1))))
      (else (local.set $h (local.get $q))))
     (br $bloop)
    ))
   ))
  ))
  (put (local.get $tails) (local.get $l) (local.get $p))
  (if (local.get $l)
   (then (put (local.get $prev) (local.get $i) (get (local.get $which) (i32.sub (local.get $l) (i32.const 1)))))
   (else (put (local.get $prev) (local.get $i) (i32.const -1))))
  (put (local.get $which) (local.get $l) (local.get $i))
  (if (i32.eq (local.get $l) (local.get $len)) (then (local.set $len (i32.add (local.get $len) (i32.const 1)))))
 ))
 (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $iloop)
))
(if (local.get $len)
 (then (local.set $p (get (local.get $which) (i32.sub (local.get $len) (i32.const 1)))))
 (else (local.set $p (i32.const -1))))
(local.set $i (i32.sub (local.get $len) (i32.const 1)))
(block $aend (loop $aloop
 (br_if $aend (i32.lt_s (local.get $i) (i32.const 0)))
 (put (local.get $anchors) (local.get $i) (local.get $p))
 (local.set $p (get (local.get $prev) (local.get $p)))
 (local.set $i (i32.sub (local.get $i) (i32.const 1))) (br $aloop)
))
;; Gap feasible subsequence and potential alternative counts.
(local.set $matched (local.get $len))
(put (local.get $costs) (i32.const 0) (i32.const 0))
(block $gend (loop $gloop
 (br_if $gend (i32.gt_s (local.get $z) (local.get $len)))
 (if (i32.lt_s (local.get $z) (local.get $len))
  (then (local.set $ex (get (local.get $anchors) (local.get $z)))
        (local.set $ey (i32.sub (get (local.get $bPos) (get (local.get $A) (local.get $ex))) (i32.const 1))))
  (else (local.set $ex (local.get $n)) (local.set $ey (local.get $m))))
 (local.set $gapCost (i32.add (i32.add (i32.sub (local.get $ex) (local.get $x)) (i32.sub (local.get $ey) (local.get $y))) (i32.mul (i32.const 2) (local.get $matched))))
 (local.set $nx (i32.add (local.get $ex) (i32.const 1)))
 (local.set $ny (i32.add (local.get $ey) (i32.const 1)))
 (block $pend (loop $ploop
  (br_if $pend (i32.or (i32.ge_s (local.get $x) (local.get $ex)) (i32.ge_s (local.get $y) (local.get $ey))))
  (br_if $pend (i32.ne (get (local.get $A) (local.get $x)) (get (local.get $B) (local.get $y))))
  (local.set $x (i32.add (local.get $x) (i32.const 1))) (local.set $y (i32.add (local.get $y) (i32.const 1)))
  (local.set $matched (i32.add (local.get $matched) (i32.const 1))) (br $ploop)
 ))
 (block $seend (loop $seloop
  (br_if $seend (i32.or (i32.ge_s (local.get $x) (local.get $ex)) (i32.ge_s (local.get $y) (local.get $ey))))
  (br_if $seend (i32.ne (get (local.get $A) (i32.sub (local.get $ex) (i32.const 1))) (get (local.get $B) (i32.sub (local.get $ey) (i32.const 1)))))
  (local.set $ex (i32.sub (local.get $ex) (i32.const 1))) (local.set $ey (i32.sub (local.get $ey) (i32.const 1)))
  (local.set $matched (i32.add (local.get $matched) (i32.const 1))) (br $seloop)
 ))
 (local.set $rows (i32.sub (local.get $ex) (local.get $x)))
 (local.set $cols (i32.sub (local.get $ey) (local.get $y)))
 (local.set $potentialA (i32.const 0)) (local.set $potentialB (i32.const 0))
 (local.set $before (local.get $matched))
 (local.set $i (local.get $x))
 (block $paend (loop $paloop
  (br_if $paend (i32.ge_s (local.get $i) (local.get $ex)))
  (if (get (local.get $bPos) (get (local.get $A) (local.get $i))) (then (local.set $potentialA (i32.add (local.get $potentialA) (i32.const 1)))))
  (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $paloop)
 ))
 (local.set $j (local.get $y))
 (block $pbend (loop $pbloop
  (br_if $pbend (i32.ge_s (local.get $j) (local.get $ey)))
  (if (get (local.get $B) (local.get $j)) (then (local.set $potentialB (i32.add (local.get $potentialB) (i32.const 1)))))
  (local.set $j (i32.add (local.get $j) (i32.const 1))) (br $pbloop)
 ))
 (if (i32.eq (local.get $rows) (i32.const 1)) (then
  (local.set $j (local.get $y))
  (block $oneaend (loop $onealoop
   (br_if $oneaend (i32.ge_s (local.get $j) (local.get $ey)))
   (if (i32.eq (get (local.get $A) (local.get $x)) (get (local.get $B) (local.get $j))) (then
     (local.set $matched (i32.add (local.get $matched) (i32.const 1))) (br $oneaend)))
   (local.set $j (i32.add (local.get $j) (i32.const 1))) (br $onealoop)
  ))
 ) (else
  (if (i32.eq (local.get $cols) (i32.const 1)) (then
   (local.set $i (local.get $x))
   (block $onebend (loop $onebloop
    (br_if $onebend (i32.ge_s (local.get $i) (local.get $ex)))
    (if (i32.eq (get (local.get $A) (local.get $i)) (get (local.get $B) (local.get $y))) (then
      (local.set $matched (i32.add (local.get $matched) (i32.const 1))) (br $onebend)))
    (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $onebloop)
   ))
  ) (else
   ;; cols*rows <= 10000, written division first to avoid overflow.
   (if (i32.and (i32.gt_s (local.get $cols) (i32.const 0)) (i32.gt_s (local.get $rows) (i32.const 0))) (then
    (if (i32.le_u (local.get $rows) (i32.div_u (i32.const 10000) (local.get $cols))) (then
     (local.set $j (i32.const 0))
     (block $dpend (loop $dploop
      (br_if $dpend (i32.gt_s (local.get $j) (local.get $cols)))
      (put (local.get $dp) (local.get $j) (i32.const 0))
      (local.set $j (i32.add (local.get $j) (i32.const 1))) (br $dploop)
     ))
     (local.set $i (local.get $x))
     (block $dpierend (loop $dpierloop
      (br_if $dpierend (i32.ge_s (local.get $i) (local.get $ex)))
      (local.set $diag (i32.const 0)) (local.set $j (i32.const 1))
      (block $dpjend (loop $dpjloop
       (br_if $dpjend (i32.gt_s (local.get $j) (local.get $cols)))
       (local.set $old (get (local.get $dp) (local.get $j)))
       (if (i32.eq (get (local.get $A) (local.get $i)) (get (local.get $B) (i32.sub (i32.add (local.get $y) (local.get $j)) (i32.const 1))))
        (then (put (local.get $dp) (local.get $j) (i32.add (local.get $diag) (i32.const 1))))
        (else (put (local.get $dp) (local.get $j) (imax (local.get $old) (get (local.get $dp) (i32.sub (local.get $j) (i32.const 1)))))))
       (local.set $diag (local.get $old))
       (local.set $j (i32.add (local.get $j) (i32.const 1))) (br $dpjloop)
      ))
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $dpierloop)
     ))
     (local.set $matched (i32.add (local.get $matched) (get (local.get $dp) (local.get $cols))))
    ))
   ))
  ))
 ))
 (put (local.get $wA) (local.get $z) (i32.sub (i32.sub (local.get $potentialA) (i32.sub (local.get $matched) (local.get $before))) (i32.const 1)))
 (put (local.get $wB) (local.get $z) (i32.sub (i32.sub (local.get $potentialB) (i32.sub (local.get $matched) (local.get $before))) (i32.const 1)))
 (put (local.get $costs) (i32.add (local.get $z) (i32.const 1)) (i32.add (get (local.get $costs) (local.get $z)) (i32.sub (local.get $gapCost) (i32.mul (i32.const 2) (local.get $matched)))))
 (local.set $x (local.get $nx)) (local.set $y (local.get $ny))
 (local.set $z (i32.add (local.get $z) (i32.const 1))) (br $gloop)
))
;; Maximum interval sums establish mandatory chain anchors.
(local.set $z (local.get $len))
(block $rend (loop $rloop
 (br_if $rend (i32.lt_s (local.get $z) (i32.const 0)))
 (local.set $ra (i32.add (get (local.get $wA) (local.get $z)) (imax (i32.const 0) (local.get $ra))))
 (local.set $rb (i32.add (get (local.get $wB) (local.get $z)) (imax (i32.const 0) (local.get $rb))))
 (put (local.get $backA) (local.get $z) (local.get $ra)) (put (local.get $backB) (local.get $z) (local.get $rb))
 (local.set $z (i32.sub (local.get $z) (i32.const 1))) (br $rloop)
))
(local.set $z (i32.const 0))
(block $fend (loop $floop
 (br_if $fend (i32.ge_s (local.get $z) (local.get $len)))
 (local.set $fa (i32.add (get (local.get $wA) (local.get $z)) (imax (i32.const 0) (local.get $fa))))
 (local.set $fb (i32.add (get (local.get $wB) (local.get $z)) (imax (i32.const 0) (local.get $fb))))
 (if (i32.or (i32.lt_s (i32.add (local.get $fa) (get (local.get $backA) (i32.add (local.get $z) (i32.const 1)))) (i32.const -1))
             (i32.lt_s (i32.add (local.get $fb) (get (local.get $backB) (i32.add (local.get $z) (i32.const 1)))) (i32.const -1))) (then
  (local.set $ex (get (local.get $anchors) (local.get $z)))
  (local.set $ey (i32.sub (get (local.get $bPos) (get (local.get $A) (local.get $ex))) (i32.const 1)))
  (local.set $segCost (i32.sub (get (local.get $costs) (i32.add (local.get $z) (i32.const 1))) (get (local.get $costs) (local.get $prevGap))))
  (put (local.get $certX) (local.get $count) (local.get $ex)) (put (local.get $certY) (local.get $count) (local.get $ey))
  (put (local.get $certCap) (local.get $count) (local.get $segCost))
  (local.set $count (i32.add (local.get $count) (i32.const 1)))
  (if (i32.and (i32.gt_s (local.get $ex) (local.get $prevX)) (i32.gt_s (local.get $ey) (local.get $prevY))) (then
   (local.set $maxCap (imax (local.get $maxCap) (local.get $segCost)))
   (local.set $work (f64.add (local.get $work) (f64.mul (f64.convert_i32_u (local.get $segCost)) (f64.convert_i32_u (local.get $segCost)))))
  ))
  (local.set $prevX (i32.add (local.get $ex) (i32.const 1))) (local.set $prevY (i32.add (local.get $ey) (i32.const 1)))
  (local.set $prevGap (i32.add (local.get $z) (i32.const 1)))
 ))
 (local.set $z (i32.add (local.get $z) (i32.const 1))) (br $floop)
))
(local.set $segCost (i32.sub (get (local.get $costs) (i32.add (local.get $len) (i32.const 1))) (get (local.get $costs) (local.get $prevGap))))
(put (local.get $certCap) (local.get $count) (local.get $segCost))
(if (i32.and (i32.gt_s (local.get $n) (local.get $prevX)) (i32.gt_s (local.get $m) (local.get $prevY))) (then
 (local.set $maxCap (imax (local.get $maxCap) (local.get $segCost)))
 (local.set $work (f64.add (local.get $work) (f64.mul (f64.convert_i32_u (local.get $segCost)) (f64.convert_i32_u (local.get $segCost)))))
))
(put (local.get $meta) (i32.const 0) (i32.sub (i32.add (local.get $n) (local.get $m)) (i32.mul (i32.const 2) (local.get $matched))))
(put (local.get $meta) (i32.const 1) (local.get $len))
(put (local.get $meta) (i32.const 2) (local.get $count))
(put (local.get $meta) (i32.const 3) (local.get $maxCap))
(f64.store (i32.add (local.get $meta) (i32.const 16)) (local.get $work))
)

;; Solve certified rectangles by the same local greedy Myers recurrence.
;; No local suffix trim. All scratch and output are per current case.
(func $segments
(param $n i32) (param $m i32) (param $A i32) (param $B i32)
(param $certX i32) (param $certY i32) (param $certCap i32) (param $certCount i32)
(param $trace i32) (param $editX i32) (param $editY i32) (param $editBit i32)
(param $out i32) (param $cap i32) (param $prefix i32) (result i32)
(local $c i32) (local $ax i32) (local $by i32) (local $ex i32) (local $ey i32) (local $nn i32) (local $mm i32)
(local $shift i32) (local $cap2 i32) (local $maxDel i32) (local $maxIns i32)
(local $d i32) (local $j i32) (local $k i32) (local $lo i32) (local $hi i32) (local $po i32) (local $co i32)
(local $dv i32) (local $iv i32) (local $x i32) (local $y i32) (local $alt i32) (local $q i32)
(local $end i32) (local $endJ i32) (local $del i32) (local $ins i32) (local $bit i32) (local $pj i32)
(local $i i32) (local $o i32) (local $p i32) (local $count i32) (local $last i32) (local $at i32)
(block $cend (loop $cloop
 (br_if $cend (i32.gt_s (local.get $c) (local.get $certCount)))
 (if (i32.lt_s (local.get $c) (local.get $certCount))
  (then (local.set $ex (get (local.get $certX) (local.get $c))) (local.set $ey (get (local.get $certY) (local.get $c))))
  (else (local.set $ex (local.get $n)) (local.set $ey (local.get $m))))
 (block $preend (loop $preloop
  (br_if $preend (i32.or (i32.ge_s (local.get $ax) (local.get $ex)) (i32.ge_s (local.get $by) (local.get $ey))))
  (br_if $preend (i32.ne (get (local.get $A) (local.get $ax)) (get (local.get $B) (local.get $by))))
  (local.set $ax (i32.add (local.get $ax) (i32.const 1))) (local.set $by (i32.add (local.get $by) (i32.const 1)))
  (br $preloop)
 ))
 (local.set $nn (i32.sub (local.get $ex) (local.get $ax))) (local.set $mm (i32.sub (local.get $ey) (local.get $by)))
 (if (i32.or (i32.eqz (local.get $nn)) (i32.eqz (local.get $mm))) (then
  (if (i32.or (local.get $nn) (local.get $mm)) (then
   (if (i32.ge_s (local.get $count) (local.get $cap)) (then (return (i32.const -1))))
   (local.set $at (i32.shl (local.get $count) (i32.const 2)))
   (put (local.get $out) (local.get $at) (i32.add (local.get $ax) (local.get $prefix)))
   (put (local.get $out) (i32.add (local.get $at) (i32.const 1)) (i32.add (local.get $by) (local.get $prefix)))
   (put (local.get $out) (i32.add (local.get $at) (i32.const 2)) (local.get $nn))
   (put (local.get $out) (i32.add (local.get $at) (i32.const 3)) (local.get $mm))
   (local.set $count (i32.add (local.get $count) (i32.const 1)))
  ))
 ) (else
  (local.set $shift (i32.sub (local.get $nn) (local.get $mm)))
  (local.set $cap2 (get (local.get $certCap) (local.get $c)))
  (local.set $maxDel (i32.div_s (i32.add (local.get $cap2) (local.get $shift)) (i32.const 2)))
  (local.set $maxIns (i32.div_s (i32.sub (local.get $cap2) (local.get $shift)) (i32.const 2)))
  (put (local.get $trace) (i32.const 0) (i32.const 0))
  (put (local.get $trace) (i32.const 1) (i32.const 1))
  (put (local.get $trace) (i32.const 2) (i32.const 0))
  (local.set $end (i32.const 0)) (local.set $endJ (i32.const 0)) (local.set $d (i32.const 1))
  (block $dend (loop $dloop
   (br_if $dend (i32.gt_s (local.get $d) (local.get $cap2)))
   (local.set $po (i32.div_s (i32.mul (i32.sub (local.get $d) (i32.const 1)) (i32.add (local.get $d) (i32.const 4))) (i32.const 2)))
   (local.set $co (i32.div_s (i32.mul (local.get $d) (i32.add (local.get $d) (i32.const 5))) (i32.const 2)))
   (local.set $lo (imax (imax (i32.const 0) (i32.sub (local.get $d) (local.get $maxIns))) (i32.sub (local.get $d) (local.get $mm))))
   (local.set $hi (imin (imin (local.get $d) (local.get $maxDel)) (local.get $nn)))
   (put (local.get $trace) (i32.add (local.get $co) (local.get $lo)) (i32.const 0))
   (put (local.get $trace) (i32.add (i32.add (local.get $co) (local.get $hi)) (i32.const 2)) (i32.const 0))
   (local.set $k (i32.sub (i32.mul (i32.const 2) (local.get $lo)) (local.get $d)))
   (local.set $j (local.get $lo))
   (block $jend (loop $jloop
    (br_if $jend (i32.gt_s (local.get $j) (local.get $hi)))
    (local.set $dv (get (local.get $trace) (i32.add (local.get $po) (local.get $j))))
    (local.set $iv (get (local.get $trace) (i32.add (i32.add (local.get $po) (local.get $j)) (i32.const 1))))
    (local.set $x (select (local.get $dv) (i32.const -1)
      (i32.and (i32.gt_s (local.get $dv) (i32.const 0)) (i32.le_s (local.get $dv) (local.get $nn)))))
    (local.set $alt (i32.sub (local.get $iv) (i32.const 1)))
    (if (i32.and (i32.gt_s (local.get $alt) (local.get $x)) (i32.le_s (i32.sub (local.get $alt) (local.get $k)) (local.get $mm)))
      (then (local.set $x (local.get $alt))))
    (if (i32.lt_s (local.get $x) (i32.const 0))
     (then (put (local.get $trace) (i32.add (i32.add (local.get $co) (local.get $j)) (i32.const 1)) (i32.const 0)))
     (else
      (local.set $y (i32.sub (local.get $x) (local.get $k)))
      (block $send (loop $sloop
       (br_if $send (i32.or (i32.ge_s (local.get $x) (local.get $nn)) (i32.ge_s (local.get $y) (local.get $mm))))
       (br_if $send (i32.ne (get (local.get $A) (i32.add (local.get $ax) (local.get $x))) (get (local.get $B) (i32.add (local.get $by) (local.get $y)))))
       (local.set $x (i32.add (local.get $x) (i32.const 1))) (local.set $y (i32.add (local.get $y) (i32.const 1))) (br $sloop)
      ))
      (put (local.get $trace) (i32.add (i32.add (local.get $co) (local.get $j)) (i32.const 1)) (i32.add (local.get $x) (i32.const 1)))
    ))
    (local.set $j (i32.add (local.get $j) (i32.const 1))) (local.set $k (i32.add (local.get $k) (i32.const 2))) (br $jloop)
   ))
   (local.set $q (i32.add (local.get $d) (local.get $shift)))
   (if (i32.eqz (i32.and (local.get $q) (i32.const 1))) (then
    (if (i32.and (i32.ge_s (local.get $q) (i32.mul (i32.const 2) (local.get $lo))) (i32.le_s (local.get $q) (i32.mul (i32.const 2) (local.get $hi)))) (then
     (if (i32.eq (get (local.get $trace) (i32.add (i32.add (local.get $co) (i32.shr_s (local.get $q) (i32.const 1))) (i32.const 1))) (i32.add (local.get $nn) (i32.const 1))) (then
      (local.set $end (local.get $d)) (local.set $endJ (i32.shr_s (local.get $q) (i32.const 1))) (br $dend)
     ))
    ))
   ))
   (local.set $d (i32.add (local.get $d) (i32.const 1))) (br $dloop)
  ))
  (if (i32.eqz (local.get $end)) (then (return (i32.const -1))))
  (local.set $j (local.get $endJ)) (local.set $d (local.get $end))
  (block $tend (loop $tloop
   (br_if $tend (i32.le_s (local.get $d) (i32.const 0)))
   (local.set $po (i32.div_s (i32.mul (i32.sub (local.get $d) (i32.const 1)) (i32.add (local.get $d) (i32.const 4))) (i32.const 2)))
   (local.set $k (i32.sub (i32.mul (i32.const 2) (local.get $j)) (local.get $d)))
   (local.set $dv (get (local.get $trace) (i32.add (local.get $po) (local.get $j))))
   (local.set $iv (get (local.get $trace) (i32.add (i32.add (local.get $po) (local.get $j)) (i32.const 1))))
   (local.set $del (select (local.get $dv) (i32.const -1) (i32.and (i32.gt_s (local.get $dv) (i32.const 0)) (i32.le_s (local.get $dv) (local.get $nn)))))
   (local.set $ins (select (i32.sub (local.get $iv) (i32.const 1)) (i32.const -1)
      (i32.and (i32.gt_s (local.get $iv) (i32.const 0)) (i32.le_s (local.get $iv) (i32.add (i32.add (local.get $mm) (local.get $k)) (i32.const 1))))))
   (local.set $bit (select (i32.const 0) (i32.const 1) (i32.ge_s (local.get $del) (local.get $ins))))
   (local.set $pj (i32.sub (local.get $j) (i32.eqz (local.get $bit))))
   (local.set $x (i32.sub (get (local.get $trace) (i32.add (i32.add (local.get $po) (local.get $pj)) (i32.const 1))) (i32.const 1)))
   (local.set $y (i32.sub (local.get $x) (i32.sub (i32.mul (i32.const 2) (local.get $pj)) (i32.sub (local.get $d) (i32.const 1)))))
   (put (local.get $editX) (i32.sub (local.get $d) (i32.const 1)) (i32.add (i32.add (local.get $ax) (local.get $x)) (local.get $prefix)))
   (put (local.get $editY) (i32.sub (local.get $d) (i32.const 1)) (i32.add (i32.add (local.get $by) (local.get $y)) (local.get $prefix)))
   (put (local.get $editBit) (i32.sub (local.get $d) (i32.const 1)) (local.get $bit))
   (local.set $j (local.get $pj)) (local.set $d (i32.sub (local.get $d) (i32.const 1))) (br $tloop)
  ))
  (local.set $last (i32.const -1)) (local.set $i (i32.const 0))
  (block $eend (loop $eloop
   (br_if $eend (i32.ge_s (local.get $i) (local.get $end)))
   (local.set $o (get (local.get $editX) (local.get $i))) (local.set $p (get (local.get $editY) (local.get $i))) (local.set $bit (get (local.get $editBit) (local.get $i)))
   ;; start a new change run if the previous one is not contiguous
   (if (i32.ge_s (local.get $last) (i32.const 0)) (then
    (if (i32.or
      (i32.ne (i32.add (get (local.get $out) (local.get $last)) (get (local.get $out) (i32.add (local.get $last) (i32.const 2)))) (local.get $o))
      (i32.ne (i32.add (get (local.get $out) (i32.add (local.get $last) (i32.const 1))) (get (local.get $out) (i32.add (local.get $last) (i32.const 3)))) (local.get $p)))
      (then (local.set $last (i32.const -1))))
   ))
   (if (i32.lt_s (local.get $last) (i32.const 0)) (then
    (if (i32.ge_s (local.get $count) (local.get $cap)) (then (return (i32.const -1))))
    (local.set $last (i32.shl (local.get $count) (i32.const 2)))
    (put (local.get $out) (local.get $last) (local.get $o))
    (put (local.get $out) (i32.add (local.get $last) (i32.const 1)) (local.get $p))
    (put (local.get $out) (i32.add (local.get $last) (i32.const 2)) (i32.const 0))
    (put (local.get $out) (i32.add (local.get $last) (i32.const 3)) (i32.const 0))
    (local.set $count (i32.add (local.get $count) (i32.const 1)))
   ))
   (local.set $at (i32.add (i32.add (local.get $last) (i32.const 2)) (local.get $bit)))
   (put (local.get $out) (local.get $at) (i32.add (get (local.get $out) (local.get $at)) (i32.const 1)))
   (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $eloop)
  ))
 ))
 (local.set $ax (i32.add (local.get $ex) (i32.const 1))) (local.set $by (i32.add (local.get $ey) (i32.const 1)))
 (local.set $c (i32.add (local.get $c) (i32.const 1))) (br $cloop)
))
(local.get $count)
)

`;
let kernel;
export function wasmPlan(A,B,aPos,bPos,n,m,prefix=0){
 if(!kernel)kernel=new WebAssembly.Instance(new WebAssembly.Module(assemble(source))).exports;
 const sizes=[n+1,m+1,n+1,n+1,n,n,n,n,n+1,n+1,n+2,n+1,n+1,n,n,n+1,10001,6];
 const ptr=[];let bytes=0;for(const k of sizes){ptr.push(bytes);bytes+=k*4;}
 const mem=kernel.memory;if(bytes>mem.buffer.byteLength)mem.grow(Math.ceil((bytes-mem.buffer.byteLength)/65536));
 let v=new Int32Array(mem.buffer);
 for(let i=0;i<4;i++)v.set([A,B,aPos,bPos][i],ptr[i]>>>2);
 kernel.plan(n,m,...ptr);
 const meta=ptr[17]>>>2,cap=v[meta],len=v[meta+1],certCount=v[meta+2],maxCap=v[meta+3],work=new DataView(mem.buffer).getFloat64(ptr[17]+16,true);
 if(len<0||len>n||certCount<0||certCount>len||cap<0||cap>n+m)throw Error('invalid plan');
 const useCert=certCount>0&&maxCap<=2000&&work<cap*cap*.9;
 if(useCert){
   const scratch=[Math.max(16,Math.floor((maxCap+1)*(maxCap+6)/2)),maxCap,maxCap,maxCap,cap*4];
   const extra=[];for(const k of scratch){extra.push(bytes);bytes+=k*4;}
   if(bytes>mem.buffer.byteLength)mem.grow(Math.ceil((bytes-mem.buffer.byteLength)/65536));
   const count=kernel.segments(n,m,ptr[0],ptr[1],ptr[13],ptr[14],ptr[15],certCount,...extra,cap,prefix);
   if(count<0||count>cap)throw Error('invalid segment path');
   v=new Int32Array(mem.buffer);
   const changes=new Array(count);let at=extra[4]>>>2;
   for(let i=0;i<count;i++,at+=4)changes[i]={o:v[at],p:v[at+1],dels:v[at+2],ins:v[at+3]};
   return {cap,changes,certCount,maxCap,work};
 }
 const cut=(i,k)=>v.slice(ptr[i]>>>2,(ptr[i]>>>2)+k);
 return {cap,anchors:cut(7,len),certX:cut(13,certCount),certY:cut(14,certCount),certCap:cut(15,certCount+1),certCount,maxCap,work};
}
