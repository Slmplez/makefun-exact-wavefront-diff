// Independent source generator for a standard WebAssembly line-token module.
// Encoding follows the public Wasm binary instruction specification:
// https://webassembly.github.io/spec/core/binary/instructions.html
// No imported code, native addons, opaque binary, or external runtime dependency.
const I32=0x7f;
const OPCODES={
  'unreachable':0x00,'return':0x0f,'drop':0x1a,
  'i32.eqz':0x45,'i32.eq':0x46,'i32.ne':0x47,'i32.lt_u':0x49,
  'i32.gt_u':0x4b,'i32.le_u':0x4d,'i32.ge_u':0x4f,
  'i64.ne':0x52,'i32.ctz':0x68,'i32.popcnt':0x69,'i32.add':0x6a,'i32.sub':0x6b,
  'i32.mul':0x6c,'i32.div_u':0x6e,'i32.rem_u':0x70,'i32.and':0x71,'i32.or':0x72,'i32.xor':0x73,
  'i32.shl':0x74,'i32.shr_u':0x76,'i32.rotl':0x77
};
const MEM={'i32.load':0x28,'i64.load':0x29,'i32.load8_u':0x2d,'i32.load16_u':0x2f,'i32.store':0x36,'i32.store16':0x3b};
const SIMD={'v128.load':0,'i16x8.splat':16,'i16x8.eq':45,'i16x8.bitmask':132};
const funcs={findEnd:0,hash:1,equal:2,tokenize:3,lineCount:4,offsets:5,trim:6,emitRuns:7,writeNum:8,emitRange:9,emitFull:10};
function u(n){const a=[];do{let x=n&127;n>>>=7;if(n)x|=128;a.push(x);}while(n);return a;}
function si(n){n|=0;const a=[];for(;;){let x=n&127;n>>=7;const done=n===0&&!(x&64)||n===-1&&Boolean(x&64);a.push(x|(done?0:128));if(done)return a;}}
function vec(xs){return [...u(xs.length),...xs.flat()];}
function section(id,bytes){return [id,...u(bytes.length),...bytes];}
function name(s){return [...u(s.length),...Array.from(s,c=>c.charCodeAt(0))];}
function type(n){return [0x60,...u(n),...Array(n).fill(I32),1,I32];}
function body(params,locals,source){
  const variables=new Map([...params,...locals].map((x,i)=>[x,i])),labels=[],out=[];
  for(const line of source.split('\n')){
    const a=line.replace(/;.*/,'').trim().split(/\s+/);if(!a[0])continue;
    const [op,x,y]=a;
    if(Object.hasOwn(OPCODES,op)){out.push(OPCODES[op]);continue;}
    if(op==='memory.copy'){out.push(0xfc,10,0,0);continue;}
    if(Object.hasOwn(MEM,op)){out.push(MEM[op],...u(Number(x??0)),...u(Number(y??0)));continue;}
    if(Object.hasOwn(SIMD,op)){out.push(0xfd,...u(SIMD[op]));if(op==='v128.load')out.push(...u(Number(x??0)),...u(Number(y??0)));continue;}
    if(op==='i32.const'){out.push(0x41,...si(Number(x)));continue;}
    if(op==='local.get'||op==='local.set'||op==='local.tee'){
      if(!variables.has(x))throw Error('unknown local '+x);
      out.push(op==='local.get'?0x20:op==='local.set'?0x21:0x22,...u(variables.get(x)));continue;
    }
    if(op==='call'){out.push(0x10,...u(funcs[x]));continue;}
    if(op==='block'||op==='loop'||op==='if'){
      labels.push(x??Symbol());out.push(op==='block'?2:op==='loop'?3:4,0x40);continue;
    }
    if(op==='else'){out.push(5);continue;}
    if(op==='end'){if(!labels.length)throw Error('unbalanced end');labels.pop();out.push(0x0b);continue;}
    if(op==='br'||op==='br_if'){
      const i=labels.lastIndexOf(x);if(i<0)throw Error('unknown label '+x);
      out.push(op==='br'?0x0c:0x0d,...u(labels.length-i-1));continue;
    }
    throw Error('unknown instruction '+line);
  }
  if(labels.length)throw Error('unclosed blocks');
  const decl=locals.length?[1,...u(locals.length),I32]:[0];
  const all=[...decl,...out,0x0b];return [...u(all.length),...all];
}
function findEndBody(simd){
  const vector=simd?`
    block tail
      loop words
        local.get end
        local.get p
        i32.sub
        i32.const 16
        i32.lt_u
        br_if tail
        local.get p
        v128.load 0 0
        i32.const 10
        i16x8.splat
        i16x8.eq
        i16x8.bitmask
        local.tee mask
        if
          local.get p
          local.get mask
          i32.ctz
          i32.const 1
          i32.shl
          i32.add
          i32.const 2
          i32.add
          return
        end
        local.get p
        i32.const 16
        i32.add
        local.set p
        br words
      end
    end
  `:'';
  return body(['p','end'],['mask'],vector+`
    block done
      loop bytes
        local.get p
        local.get end
        i32.ge_u
        br_if done
        local.get p
        i32.load16_u
        i32.const 10
        i32.eq
        if
          local.get p
          i32.const 2
          i32.add
          return
        end
        local.get p
        i32.const 2
        i32.add
        local.set p
        br bytes
      end
    end
    local.get p
  `);
}
function hashBody(){
  // 32-bit filter only. All possible hash matches are verified byte for byte.
  return body(['p','len'],['h','k'],`
    local.get len
    i32.const 0x811c9dc5
    i32.xor
    local.set h
    i32.const 0x9e3779b9
    local.set k
    block short
      loop blocks16
        local.get len
        i32.const 16
        i32.lt_u
        br_if short
        local.get h
        local.get p
        i32.load 0 0
        i32.xor
        i32.const 16777619
        i32.mul
        local.set h
        local.get k
        local.get p
        i32.load 0 4
        i32.xor
        i32.const 16777619
        i32.mul
        local.set k
        local.get h
        local.get p
        i32.load 0 8
        i32.xor
        i32.const 16777619
        i32.mul
        local.set h
        local.get k
        local.get p
        i32.load 0 12
        i32.xor
        i32.const 16777619
        i32.mul
        local.set k

        local.get p
        i32.const 16
        i32.add
        local.set p
        local.get len
        i32.const 16
        i32.sub
        local.set len
        br blocks16
      end
    end
    local.get h
    local.get k
    i32.const 17
    i32.rotl
    i32.xor
    local.set h
    block tail
      loop words
        local.get len
        i32.const 4
        i32.lt_u
        br_if tail
        local.get h
        local.get p
        i32.load 0 0
        i32.xor
        i32.const 16777619
        i32.mul
        local.set h
        local.get p
        i32.const 4
        i32.add
        local.set p
        local.get len
        i32.const 4
        i32.sub
        local.set len
        br words
      end
    end
    block done
      loop bytes
        local.get len
        i32.eqz
        br_if done
        local.get h
        local.get p
        i32.load8_u
        i32.xor
        i32.const 16777619
        i32.mul
        local.set h
        local.get p
        i32.const 1
        i32.add
        local.set p
        local.get len
        i32.const 1
        i32.sub
        local.set len
        br bytes
      end
    end
    local.get h
    local.get h
    i32.const 16
    i32.shr_u
    i32.xor
    i32.const 0x85ebca6b
    i32.mul
    local.tee h
    local.get h
    i32.const 13
    i32.shr_u
    i32.xor
  `);
}
function equalBody(){
  return body(['a','b','len'],[],`
    block tail
      loop words
        local.get len
        i32.const 8
        i32.lt_u
        br_if tail
        local.get a
        i64.load 0 0
        local.get b
        i64.load 0 0
        i64.ne
        if
          i32.const 0
          return
        end
        local.get a
        i32.const 8
        i32.add
        local.set a
        local.get b
        i32.const 8
        i32.add
        local.set b
        local.get len
        i32.const 8
        i32.sub
        local.set len
        br words
      end
    end
    block done
      loop bytes
        local.get len
        i32.eqz
        br_if done
        local.get a
        i32.load8_u
        local.get b
        i32.load8_u
        i32.ne
        if
          i32.const 0
          return
        end
        local.get a
        i32.const 1
        i32.add
        local.set a
        local.get b
        i32.const 1
        i32.add
        local.set b
        local.get len
        i32.const 1
        i32.sub
        local.set len
        br bytes
      end
    end
    i32.const 1
  `);
}
function tokenizeBody(){
  const params=['os','oe','ns','ne','prefix','n','m','A','B','aPos','bPos','meta','table','mask','flag'];
  const locals=['i','end','len','h','slot','id','ptr','tries','next','has','start'];
  // Small source macros expand ordinary address arithmetic and probe loops.
  const idx=(base,i,scale=2)=>`
    local.get ${base}
    local.get ${i}
    i32.const ${scale}
    i32.shl
    i32.add
  `;
  const meta=`
    local.get meta
    local.get id
    i32.const 12
    i32.mul
    i32.add
    local.set ptr
  `;
  const advanceProbe=`
    local.get tries
    i32.const 1
    i32.add
    local.tee tries
    i32.const 64
    i32.ge_u
    if
      i32.const 0
      return
    end
    local.get slot
    i32.const 1
    i32.add
    local.get mask
    i32.and
    local.set slot
  `;
  // os/ns are pointers to the first trimmed line offset. Reuse the
  // offset pass, so every text byte is scanned for LF only once.
  const prepare=offsetBase=>`
    ${idx(offsetBase,'i')}
    local.tee ptr
    i32.load 2 0
    local.set start
    local.get ptr
    i32.load 2 4
    local.tee end
    local.get start
    i32.sub
    local.tee len
    i32.eqz
    if
      i32.const 0
      return
    end
    local.get start
    local.get len
    call hash
    local.tee h
    local.get mask
    i32.and
    local.set slot
    i32.const 0
    local.set tries
  `;
  const matches=start=>`
    local.get ptr
    i32.load 2 8
    local.get h
    i32.eq
    local.get ptr
    i32.load 2 4
    local.get len
    i32.eq
    i32.and
    if
      local.get ${start}
      local.get ptr
      i32.load 2 0
      local.get len
      call equal
      if
  `;
  return body(params,locals,`
    i32.const 1
    local.set next
    i32.const 0
    local.set i
    block oldDone
      loop oldLine
        local.get i
        local.get n
        i32.ge_u
        br_if oldDone
        ${prepare('os')}
        block oldFound
          loop oldProbe
            ${idx('table','slot')}
            i32.load 2 0
            local.tee id
            i32.eqz
            if
              local.get next
              local.set id
              local.get next
              i32.const 1
              i32.add
              local.set next
              ${idx('table','slot')}
              local.get id
              i32.store 2 0
              ${meta}
              local.get ptr
              local.get start
              i32.store 2 0
              local.get ptr
              local.get len
              i32.store 2 4
              local.get ptr
              local.get h
              i32.store 2 8
              ${idx('aPos','id')}
              local.get i
              i32.const 1
              i32.add
              i32.store 2 0
              br oldFound
            end
            ${meta}
            ${matches('start')}
                ${idx('aPos','id')}
                i32.const -1
                i32.store 2 0
                br oldFound
              end
            end
            ${advanceProbe}
            br oldProbe
          end
        end
        ${idx('A','i')}
        local.get id
        i32.store 2 0
        local.get i
        i32.const 1
        i32.add
        local.set i
        br oldLine
      end
    end
    i32.const 0
    local.set i
    i32.const 0
    local.set has
    block newDone
      loop newLine
        local.get i
        local.get m
        i32.ge_u
        br_if newDone
        ${prepare('ns')}
        block newFound
          loop newProbe
            ${idx('table','slot')}
            i32.load 2 0
            local.tee id
            i32.eqz
            br_if newFound
            ${meta}
            ${matches('start')}
                ${idx('bPos','id')}
                i32.load 2 0
                i32.eqz
                if
                  ${idx('bPos','id')}
                  local.get i
                  i32.const 1
                  i32.add
                  i32.store 2 0
                else
                  ${idx('bPos','id')}
                  i32.const -1
                  i32.store 2 0
                end
                i32.const 1
                local.set has
                br newFound
              end
            end
            ${advanceProbe}
            br newProbe
          end
        end
        ${idx('B','i')}
        local.get id
        i32.store 2 0
        local.get i
        i32.const 1
        i32.add
        local.set i
        br newLine
      end
    end
    local.get flag
    local.get has
    i32.store 2 0
    local.get next
  `);
}

function countBody(){
  return body(['p','end'],['count'],`
    local.get p
    local.get end
    i32.ge_u
    if
      i32.const 0
      return
    end
    local.get end
    i32.const 2
    i32.sub
    i32.load16_u
    i32.const 10
    i32.ne
    local.set count
    block tail
      loop vectors
        local.get end
        local.get p
        i32.sub
        i32.const 16
        i32.lt_u
        br_if tail
        local.get count
        local.get p
        v128.load 0 0
        i32.const 10
        i16x8.splat
        i16x8.eq
        i16x8.bitmask
        i32.popcnt
        i32.add
        local.set count
        local.get p
        i32.const 16
        i32.add
        local.set p
        br vectors
      end
    end
    block done
      loop units
        local.get p
        local.get end
        i32.ge_u
        br_if done
        local.get count
        local.get p
        i32.load16_u
        i32.const 10
        i32.eq
        i32.add
        local.set count
        local.get p
        i32.const 2
        i32.add
        local.set p
        br units
      end
    end
    local.get count
  `);
}

function offsetsBody(){
  const append=value=>`
    local.get i
    i32.const 1
    i32.add
    local.tee i
    i32.const 2
    i32.shl
    local.get out
    i32.add
    ${value}
    i32.store 2 0
  `;
  return body(['p','end','out'],['i','mask'],`
    local.get out
    local.get p
    i32.store 2 0
    i32.const 0
    local.set i
    block tail
      loop vectors
        local.get end
        local.get p
        i32.sub
        i32.const 16
        i32.lt_u
        br_if tail
        local.get p
        v128.load 0 0
        i32.const 10
        i16x8.splat
        i16x8.eq
        i16x8.bitmask
        local.set mask
        block hitDone
          loop hits
            local.get mask
            i32.eqz
            br_if hitDone
            ${append(`
              local.get p
              local.get mask
              i32.ctz
              i32.const 1
              i32.shl
              i32.add
              i32.const 2
              i32.add
            `)}
            local.get mask
            local.get mask
            i32.const 1
            i32.sub
            i32.and
            local.set mask
            br hits
          end
        end
        local.get p
        i32.const 16
        i32.add
        local.set p
        br vectors
      end
    end
    block done
      loop units
        local.get p
        local.get end
        i32.ge_u
        br_if done
        local.get p
        i32.load16_u
        i32.const 10
        i32.eq
        if
          ${append('local.get p\ni32.const 2\ni32.add')}
        end
        local.get p
        i32.const 2
        i32.add
        local.set p
        br units
      end
    end
    local.get out
    local.get i
    i32.const 2
    i32.shl
    i32.add
    i32.load 2 0
    local.get end
    i32.ne
    if
      ${append('local.get end')}
    end
    local.get i
  `);
}
function trimBody(){
  const arr=(base,i)=>`
    local.get ${base}
    local.get ${i}
    i32.const 2
    i32.shl
    i32.add
  `;
  const compare=(exitLabel)=>`
    ${arr('ao','i')}
    local.tee x
    i32.load 2 0
    local.set a
    local.get x
    i32.load 2 4
    local.get a
    i32.sub
    local.set len
    ${arr('bo','j')}
    local.tee y
    i32.load 2 0
    local.set b
    local.get y
    i32.load 2 4
    local.get b
    i32.sub
    local.get len
    i32.ne
    br_if ${exitLabel}
    local.get a
    local.get b
    local.get len
    call equal
    i32.eqz
    br_if ${exitLabel}
  `;
  return body(['ao','bo','N','M','result'],['p','s','i','j','x','y','a','b','len'],`
    i32.const 0
    local.set p
    block prefDone
      loop pref
        local.get p
        local.get N
        i32.ge_u
        local.get p
        local.get M
        i32.ge_u
        i32.or
        br_if prefDone
        local.get p
        local.set i
        local.get p
        local.set j
        ${compare('prefDone')}
        local.get p
        i32.const 1
        i32.add
        local.set p
        br pref
      end
    end
    i32.const 0
    local.set s
    block sufDone
      loop suf
        local.get s
        local.get N
        local.get p
        i32.sub
        i32.ge_u
        local.get s
        local.get M
        local.get p
        i32.sub
        i32.ge_u
        i32.or
        br_if sufDone
        local.get N
        i32.const 1
        i32.sub
        local.get s
        i32.sub
        local.set i
        local.get M
        i32.const 1
        i32.sub
        local.get s
        i32.sub
        local.set j
        ${compare('sufDone')}
        local.get s
        i32.const 1
        i32.add
        local.set s
        br suf
      end
    end
    local.get result
    local.get p
    i32.store 2 0
    local.get result
    local.get s
    i32.store 2 4
    local.get p
  `);
}
// Each descriptor points to bytes or a consecutive run of exact UTF-16 lines.
function emitRunsBody(){
  return body(['desc','nr','out'],['ptr','cnt','op','bare','start','len'],`
    block done
      loop runs
        local.get nr
        i32.eqz
        br_if done
        local.get desc
        i32.load 2 0
        local.set ptr
        local.get desc
        i32.load 2 4
        local.set cnt
        local.get desc
        i32.load 2 8
        local.set op
        local.get desc
        i32.load 2 12
        local.set bare
        local.get op
        i32.eqz
        if raw
          local.get out
          local.get ptr
          local.get cnt
          memory.copy
          local.get out
          local.get cnt
          i32.add
          local.set out
        else
          block linesDone
            loop lines
              local.get cnt
              i32.eqz
              br_if linesDone
              local.get out
              local.get op
              i32.store16 1 0
              local.get out
              i32.const 2
              i32.add
              local.set out
              local.get ptr
              i32.load 2 0
              local.set start
              local.get ptr
              i32.load 2 4
              local.get start
              i32.sub
              local.set len
              local.get out
              local.get start
              local.get len
              memory.copy
              local.get out
              local.get len
              i32.add
              local.set out
              local.get ptr
              i32.const 4
              i32.add
              local.set ptr
              local.get cnt
              i32.const 1
              i32.sub
              local.set cnt
              br lines
            end
          end
          local.get bare
          if bareLine
            local.get out
            i32.const 10
            i32.store16 1 0
            local.get out
            i32.const 37
            i32.store16 1 2
            local.get out
            i32.const 10
            i32.store16 1 4
            local.get out
            i32.const 6
            i32.add
            local.set out
          end
        end
        local.get desc
        i32.const 16
        i32.add
        local.set desc
        local.get nr
        i32.const 1
        i32.sub
        local.set nr
        br runs
      end
    end
    local.get out
  `);
}

// Decimal output and contiguous line emission, from exact integer change runs.
function writeNumBody(){return body(['v','out'],['div'],`
 i32.const 1
 local.set div
 block digits
  loop advance
   local.get v
   local.get div
   i32.div_u
   i32.const 10
   i32.lt_u
   br_if digits
   local.get div
   i32.const 10
   i32.mul
   local.set div
   br advance
  end
 end
 block done
  loop digit
   local.get div
   i32.eqz
   br_if done
   local.get out
   local.get v
   local.get div
   i32.div_u
   i32.const 48
   i32.add
   i32.store16 1 0
   local.get out
   i32.const 2
   i32.add
   local.set out
   local.get v
   local.get div
   i32.rem_u
   local.set v
   local.get div
   i32.const 10
   i32.div_u
   local.set div
   br digit
  end
 end
 local.get out
`);}
function emitRangeBody(){return body(['ptr','cnt','op','bare','out'],['start','len'],`
 block empty
  local.get cnt
  i32.eqz
  br_if empty
  block done
   loop lines
    local.get cnt
    i32.eqz
    br_if done
    local.get out
    local.get op
    i32.store16 1 0
    local.get out
    i32.const 2
    i32.add
    local.set out
    local.get ptr
    i32.load 2 0
    local.set start
    local.get ptr
    i32.load 2 4
    local.get start
    i32.sub
    local.set len
    local.get out
    local.get start
    local.get len
    memory.copy
    local.get out
    local.get len
    i32.add
    local.set out
    local.get ptr
    i32.const 4
    i32.add
    local.set ptr
    local.get cnt
    i32.const 1
    i32.sub
    local.set cnt
    br lines
   end
  end
  local.get bare
  if bareLine
   local.get out
   i32.const 10
   i32.store16 1 0
   local.get out
   i32.const 37
   i32.store16 1 2
   local.get out
   i32.const 10
   i32.store16 1 4
   local.get out
   i32.const 6
   i32.add
   local.set out
  end
 end
 local.get out
`);}
function emitFullBody(){
 const chr=c=>`local.get out
 i32.const ${c}
 i32.store16 1 0
 local.get out
 i32.const 2
 i32.add
 local.set out`;
 const num=expr=>`${expr}
 local.get out
 call writeNum
 local.set out`;
 const range=(side,start,end,op)=>`local.get ${side?'ob':'oa'}
 local.get ${start}
 i32.const 4
 i32.mul
 i32.add
 local.get ${end}
 local.get ${start}
 i32.sub
 i32.const ${op}
 local.get ${end}
 local.get ${side?'M':'N'}
 i32.eq
 local.get ${side?'bareB':'bareA'}
 i32.and
 local.get out
 call emitRange
 local.set out`;
 return body(['changes','count','oa','ob','N','M','bareA','bareB','out'],['i','e','f','l','q','os','ns','after','oe','ne','at','start','end'],`
 i32.const 0
 local.set i
 block done
 loop hunks
  local.get i
  local.get count
  i32.ge_u
  br_if done
  local.get changes
  local.get i
  i32.const 16
  i32.mul
  i32.add
  local.set f
  local.get i
  i32.const 1
  i32.add
  local.set e
  block endHunk
  loop grow
   local.get e
   local.get count
   i32.ge_u
   br_if endHunk
   local.get changes
   local.get e
   i32.const 16
   i32.mul
   i32.add
   local.set q
   local.get q
   i32.const 16
   i32.sub
   local.set l
   local.get q
   i32.load 2 0
   local.get l
   i32.load 2 0
   i32.sub
   local.get l
   i32.load 2 8
   i32.sub
   i32.const 6
   i32.gt_u
   br_if endHunk
   local.get e
   i32.const 1
   i32.add
   local.set e
   br grow
  end
  end
  local.get changes
  local.get e
  i32.const 1
  i32.sub
  i32.const 16
  i32.mul
  i32.add
  local.set l
  i32.const 0
  local.set os
  local.get f
  i32.load 2 0
  i32.const 3
  i32.gt_u
  if left
   local.get f
   i32.load 2 0
   i32.const 3
   i32.sub
   local.set os
  end
  local.get f
  i32.load 2 4
  local.get f
  i32.load 2 0
  local.get os
  i32.sub
  i32.sub
  local.set ns
  local.get N
  local.get l
  i32.load 2 0
  i32.sub
  local.get l
  i32.load 2 8
  i32.sub
  local.set after
  local.get after
  i32.const 3
  i32.gt_u
  if right
   i32.const 3
   local.set after
  end
  local.get l
  i32.load 2 0
  local.get l
  i32.load 2 8
  i32.add
  local.get after
  i32.add
  local.set oe
  local.get l
  i32.load 2 4
  local.get l
  i32.load 2 12
  i32.add
  local.get after
  i32.add
  local.set ne
  ${chr(64)}
  ${chr(32)}
  ${num('local.get os\ni32.const 1\ni32.add')}
  ${chr(32)}
  ${num('local.get oe\nlocal.get os\ni32.sub')}
  ${chr(32)}
  ${num('local.get ns\ni32.const 1\ni32.add')}
  ${chr(32)}
  ${num('local.get ne\nlocal.get ns\ni32.sub')}
  ${chr(10)}
  local.get os
  local.set at
  block endChanges
  loop edits
   local.get i
   local.get e
   i32.ge_u
   br_if endChanges
   local.get changes
   local.get i
   i32.const 16
   i32.mul
   i32.add
   local.set q
   local.get q
   i32.load 2 0
   local.set end
   ${range(0,'at','end',61)}
   local.get end
   local.set start
   local.get start
   local.get q
   i32.load 2 8
   i32.add
   local.set end
   ${range(0,'start','end',45)}
   local.get end
   local.set at
   local.get q
   i32.load 2 4
   local.set start
   local.get start
   local.get q
   i32.load 2 12
   i32.add
   local.set end
   ${range(1,'start','end',43)}
   local.get i
   i32.const 1
   i32.add
   local.set i
   br edits
  end
  end
  ${range(0,'at','oe',61)}
  br hunks
 end
 end
 local.get out
 `);
}
export function generateModule(simd=false){
  const bodies=[findEndBody(simd),hashBody(),equalBody(),tokenizeBody(),countBody(),offsetsBody(),trimBody(),emitRunsBody(),writeNumBody(),emitRangeBody(),emitFullBody()];
  return Uint8Array.from([
    0,97,115,109,1,0,0,0,
    ...section(1,vec([type(2),type(3),type(15),type(5),type(9)])),
    ...section(3,vec([0,0,1,2,0,1,3,1,0,3,4])),
    ...section(5,[1,1,...u(1),...u(1024)]),
    ...section(7,vec([[...name('memory'),2,0],[...name('tokenize'),0,3],[...name('lineCount'),0,4],[...name('offsets'),0,5],[...name('trim'),0,6],[...name('emitRuns'),0,7],[...name('emitFull'),0,10]])),
    ...section(10,vec(bodies))
  ]);
}

let instance=null,unavailable=false;
const MAX_BYTES=64*1024*1024;
export function prepareWasm(old,neu){
  // Work entirely on exact UTF-16 code units. Buffer.write into ordinary
  // Wasm memory preserves even unpaired surrogates; no Unicode normalization.
  const units=old.length+neu.length;
  if(units<16000||units>16_000_000||unavailable)return null;
  const align=x=>Math.ceil(x/8)*8;
  const os=0,ns=align(old.length*2),ao=align(ns+neu.length*2);
  if(ao+8>MAX_BYTES)return null;
  try{
    if(!instance)instance=new WebAssembly.Instance(new WebAssembly.Module(generateModule(true))).exports;
    const memory=instance.memory;
    function grow(size){if(memory.buffer.byteLength<size)memory.grow(Math.ceil((size-memory.buffer.byteLength)/65536));}
    grow(ao+8);
    let buffer=memory.buffer;
    const a=Buffer.from(buffer,os,old.length*2).write(old,0,old.length*2,'utf16le');
    const b=Buffer.from(buffer,ns,neu.length*2).write(neu,0,neu.length*2,'utf16le');
    if(a!==old.length*2||b!==neu.length*2)return null;
    const N=instance.lineCount(os,os+a),M=instance.lineCount(ns,ns+b);
    if(N+M<1000||N>old.length||M>neu.length)return null;
    const bo=align(ao+(N+1)*4),trimResult=align(bo+(M+1)*4),ap=align(trimResult+8);
    if(ap>MAX_BYTES)return null;
    grow(ap);buffer=memory.buffer;
    if(instance.offsets(os,os+a,ao)!==N||instance.offsets(ns,ns+b,bo)!==M)return null;
    const prefix=instance.trim(ao,bo,N,M,trimResult);
    const suffix=new Int32Array(buffer,trimResult,2)[1];
    if(prefix<0||suffix<0||prefix+suffix>N||prefix+suffix>M)return null;
    const n=N-prefix-suffix,m=M-prefix-suffix;
    const bp=align(ap+(n+1)*4),apos=align(bp+(m+1)*4),bpos=align(apos+(n+1)*4);
    const meta=align(bpos+(n+1)*4),table=align(meta+(n+1)*12);
    let capacity=4;while(capacity<2*n)capacity*=2;
    const flag=table+capacity*4,size=flag+4;
    if(size>MAX_BYTES)return null;
    grow(size);buffer=memory.buffer;
    const offsetsA=new Int32Array(buffer,ao,N+1),offsetsB=new Int32Array(buffer,bo,M+1);
    const A=new Int32Array(buffer,ap,n+1),B=new Int32Array(buffer,bp,m+1);
    const aPos=new Int32Array(buffer,apos,n+1),bPos=new Int32Array(buffer,bpos,n+1);
    aPos.fill(0);bPos.fill(0);new Int32Array(buffer,table,capacity).fill(0);
    let next=1,hasMatch=false;
    if(n&&m){
      next=instance.tokenize(ao+prefix*4,0,bo+prefix*4,0,0,n,m,ap,bp,apos,bpos,meta,table,capacity-1,flag);
      if(next<=0||next>n+1)return null;
      hasMatch=new Int32Array(buffer,flag,1)[0]!==0;
    }
    A[n]=-1;B[m]=-2;
    const bareA=old.length>0&&old.charCodeAt(old.length-1)!==10,bareB=neu.length>0&&neu.charCodeAt(neu.length-1)!==10;
    return {A,B,aPos,bPos,next,hasMatch,N,M,prefix,suffix,n,m,bareA,bareB,offsetsA,offsetsB,os,ns,size,instance};
  }catch{
    unavailable=true;return null;
  }
}

// Batch patch output within the same ordinary Wasm memory. Capacity is bounded;
// failure uses the original exact string emitter.
export function emitWasm(changes,prep){
  const {N,M,bareA,bareB,size,instance}=prep;
  const memory=instance.memory, aoff=prep.offsetsA.byteOffset,boff=prep.offsetsB.byteOffset;
  const oa=prep.offsetsA,ob=prep.offsetsB;
  try{
    let deleted=0,inserted=0,h=0,outBytes=0,headerBytes=0;
    const ops=[0,0,0,0],headers=[];
    function raw(s){ops.push(headerBytes,s.length*2,0,0);headers.push(s);headerBytes+=s.length*2;outBytes+=s.length*2;}
    function lines(side,start,end,op){
      if(end<=start)return;
      const offs=side?ob:oa, base=side?boff:aoff, bare=Number(end===(side?M:N)&&(side?bareB:bareA));
      const cnt=end-start;
      ops.push(base+start*4,cnt,op,bare);
      outBytes+=offs[end]-offs[start]+cnt*2+bare*6;
    }
    for(let i=0;i<changes.length;){
      let e=i+1;while(e<changes.length&&changes[e].o-changes[e-1].o-changes[e-1].dels<=6)e++;
      const f=changes[i],l=changes[e-1],os=Math.max(0,f.o-3),ns=f.p-(f.o-os),after=Math.min(3,N-l.o-l.dels);
      const oe=l.o+l.dels+after,ne=l.p+l.ins+after;
      raw('@ '+(os+1)+' '+(oe-os)+' '+(ns+1)+' '+(ne-ns)+'\n');h++;
      let at=os;
      for(;i<e;i++){
        const c=changes[i];lines(0,at,c.o,61);
        lines(0,c.o,c.o+c.dels,45);lines(1,c.p,c.p+c.ins,43);
        at=c.o+c.dels;deleted+=c.dels;inserted+=c.ins;
      }
      lines(0,at,oe,61);
    }
    const head='makefun-diff/1 old='+N+' new='+M+' hunks='+h+' deleted='+deleted+' inserted='+inserted+'\n';
    ops[0]=headerBytes;ops[1]=head.length*2;headers.push(head);headerBytes+=head.length*2;outBytes+=head.length*2;
    const align=x=>Math.ceil(x/8)*8, dp=align(size), hp=align(dp+ops.length*4), dst=align(hp+headerBytes), end=dst+outBytes;
    if(end>MAX_BYTES||!Number.isSafeInteger(end))return null;
    if(end>memory.buffer.byteLength)memory.grow(Math.ceil((end-memory.buffer.byteLength)/65536));
    const buffer=memory.buffer;
    prep.offsetsA=new Int32Array(buffer,aoff,N+1);
    prep.offsetsB=new Int32Array(buffer,boff,M+1);
    const desc=new Int32Array(buffer,dp,ops.length);
    for(let i=0;i<ops.length;i+=4){
      desc[i]=ops[i+2]===0?hp+ops[i]:ops[i];
      desc[i+1]=ops[i+1];desc[i+2]=ops[i+2];desc[i+3]=ops[i+3];
    }
    if(Buffer.from(buffer,hp,headerBytes).write(headers.join(''),0,headerBytes,'utf16le')!==headerBytes)return null;
    const got=instance.emitRuns(dp,ops.length/4,dst);
    if(got!==end)return null;
    return Buffer.from(buffer,dst,outBytes).toString('utf16le');
  }catch{
    prep.offsetsA=new Int32Array(memory.buffer,aoff,N+1);
    prep.offsetsB=new Int32Array(memory.buffer,boff,M+1);
    return null;
  }
}

export function emitFullWasm(changes,prep){
 const {N,M,bareA,bareB,size,instance}=prep;
 const memory=instance.memory,aoff=prep.offsetsA.byteOffset,boff=prep.offsetsB.byteOffset;
 try{
  let d=0,i=0,h=0,prev;
  for(const c of changes){d+=c.dels;i+=c.ins;if(!prev||c.o-prev.o-prev.dels>6)h++;prev=c;}
  const head='makefun-diff/1 old='+N+' new='+M+' hunks='+h+' deleted='+d+' inserted='+i+'\n';
  const align=x=>Math.ceil(x/8)*8, cp=align(size), dst=align(cp+changes.length*16);
  const limit=dst+(prep.offsetsA[N]-prep.offsetsA[0])+(prep.offsetsB[M]-prep.offsetsB[0])+2*(N+M)+100*changes.length+16;
  if(limit>MAX_BYTES||!Number.isSafeInteger(limit))return null;
  if(limit>memory.buffer.byteLength)memory.grow(Math.ceil((limit-memory.buffer.byteLength)/65536));
  const buf=memory.buffer;
  prep.offsetsA=new Int32Array(buf,aoff,N+1);prep.offsetsB=new Int32Array(buf,boff,M+1);
  const v=new Int32Array(buf,cp,changes.length*4);
  for(let j=0,k=0;j<changes.length;j++){const c=changes[j];v[k++]=c.o;v[k++]=c.p;v[k++]=c.dels;v[k++]=c.ins;}
  const got=instance.emitFull(cp,changes.length,aoff,boff,N,M,Number(bareA),Number(bareB),dst);
  if(got<dst||got>limit||got%2)return null;
  return head+Buffer.from(buf,dst,got-dst).toString('utf16le');
 }catch{prep.offsetsA=new Int32Array(memory.buffer,aoff,N+1);prep.offsetsB=new Int32Array(memory.buffer,boff,M+1);return null;}
}
