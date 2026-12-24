// ════════════════════════════════════════════════
//  12. 個資遮蔽 — find ID / phone / plate numbers, blacken only what the user ticks
//  Nothing is ticked by default. A page with a ticked box is rebuilt as a flat picture, so the covered
//  text and the pixels under it are gone. Every other page is copied with only what it displays.
//  Needs core.js. Uses no storage: found values must never be written to localStorage.
// ════════════════════════════════════════════════
const rdS={file:null,doc:null,pc:0,cur:0,tool:'pick',conv:false,enc:false,layers:false,busy:false,run:0};
let rdPages=[];     // per page {vw,vh,vt,seqs,chars,imgArea,off,annots,boxes}
let rdDraft=null;   // box being drawn
const RD_TYPES={id:'身分證字號',tel:'電話',plate:'車牌',find:'你找的字',hand:'手動框'};
const rdUID=()=>'rd'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const rdEl=id=>document.getElementById(id);
const rdQ=document.querySelector('#panel-redact [data-rd-find]');   // has no id, so saveSettings() skips it

// ── 1. Read every glyph with its exact position ──────────────────────────────
// getTextContent() merges glyphs into runs and skips form fields, so walk the drawing commands instead.
function rdFontOf(pg,id){return new Promise(res=>{let t=setTimeout(()=>res(null),8000);try{pg.commonObjs.get(id,f=>{clearTimeout(t);res(f);});}catch(e){clearTimeout(t);res(null);}});}
async function rdReadPage(pg){
  const O=pdfjsLib.OPS,mul=pdfjsLib.Util.transform,vp=pg.getViewport({scale:1}),W=vp.width,H=vp.height;
  const ol=await pg.getOperatorList(),fonts={},glyphs=[];
  for(let i=0;i<ol.fnArray.length;i++){
    const f=ol.fnArray[i],a=ol.argsArray[i];
    const id=f===O.setFont?a[0]:null;if(id&&!(id in fonts))fonts[id]=await rdFontOf(pg,id);
    if(f===O.setGState)for(const [k,v] of a[0])if(k==='Font'&&v&&!(v[0] in fonts))fonts[v[0]]=await rdFontOf(pg,v[0]);
  }
  const fresh=m=>({m,font:null,size:0,dir:1,cs:0,ws:0,hs:1,lead:0,rise:0,tm:[1,0,0,1,0,0],x:0,y:0,lx:0,ly:0});
  let s=fresh(vp.transform),st=[],imgArea=0,imgs=0,paths=0,off=0;
  const push=()=>st.push({...s}),pop=()=>{if(st.length)s=st.pop();};
  const setFont=(id,sz)=>{s.font=fonts[id]||null;s.dir=sz<0?-1:1;s.size=Math.abs(sz);};
  const move=(x,y)=>{s.x=s.lx+=x;s.y=s.ly+=y;};
  const at=(m,x,y)=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];
  const image=()=>{
    const c=[[0,0],[1,0],[0,1],[1,1]].map(p=>at(s.m,p[0],p[1])),xs=c.map(p=>p[0]),ys=c.map(p=>p[1]);
    const w=Math.min(W,Math.max(...xs))-Math.max(0,Math.min(...xs)),h=Math.min(H,Math.max(...ys))-Math.max(0,Math.min(...ys));
    if(w>0&&h>0){imgArea+=w*h/(W*H);imgs++;}
  };
  const show=list=>{
    const F=s.font,sz=s.size;if(!sz||!list)return;
    const T=mul(s.m,s.tm),fm=(F&&F.fontMatrix)||[.001,0,0,.001,0,0],b=sz*fm[0],hs=s.hs*s.dir,vert=!!(F&&F.vertical);
    const px=Math.hypot(T[2],T[3])*sz;let E=0;
    const P=(lx,ly)=>at(T,s.x+lx*hs,s.y+s.rise+ly*s.dir);
    for(const g of list){
      if(typeof g==='number'){E+=(vert?1:-1)*g*sz/1000;continue;}
      const sp=(g.isSpace?s.ws:0)+s.cs;let w=g.width||0,q,o,e;
      if(vert){
        const vm=g.vmetric||(F&&F.defaultVMetrics)||[-1000,500,880],ox=-(g.vmetric?vm[1]:.5*w)*b,adv=-vm[0]*b;
        const top=-(E);q=[P(ox,top),P(ox+w*b,top),P(ox,top-adv),P(ox+w*b,top-adv)];o=P(0,top);e=P(0,top-adv);
        E+=adv-sp*s.dir;
      }else{
        const adv=w*b,x0=E,x1=E+adv;
        q=[P(x0,-.24*sz),P(x1,-.24*sz),P(x0,.94*sz),P(x1,.94*sz)];o=P(x0,0);e=P(x1,0);
        E+=adv+sp*s.dir;
      }
      const u=(g.unicode||'').normalize('NFKC').replace(/[\u0000-\u001f\u200b-\u200f\ufeff]/g,'');
      if(!u.trim())continue;
      const xs=q.map(p=>p[0]),ys=q.map(p=>p[1]);
      const box=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
      if(box[2]<=0||box[3]<=0||box[0]>=W||box[1]>=H)off++;
      let ang=Math.atan2(e[1]-o[1],e[0]-o[0]);if(Math.hypot(e[1]-o[1],e[0]-o[0])<1e-6)ang=Math.atan2(T[1],T[0]);
      glyphs.push({u,box,o,e,ang,px});
    }
    if(vert)s.y-=E;else s.x+=E*hs;
  };
  for(let i=0;i<ol.fnArray.length;i++){
    const a=ol.argsArray[i];
    switch(ol.fnArray[i]){
      case O.save:push();break;
      case O.restore:pop();break;
      case O.transform:s.m=mul(s.m,a);break;
      case O.paintFormXObjectBegin:push();if(Array.isArray(a[0])&&a[0].length===6)s.m=mul(s.m,a[0]);break;
      case O.paintFormXObjectEnd:pop();break;
      case O.beginGroup:push();if(a[0]&&a[0].matrix)s.m=mul(s.m,a[0].matrix);break;
      case O.endGroup:pop();break;
      case O.beginAnnotation:push();s=fresh(vp.transform);if(a[2])s.m=mul(s.m,a[2]);if(a[3])s.m=mul(s.m,a[3]);break;
      case O.endAnnotation:pop();break;
      case O.beginText:s.tm=[1,0,0,1,0,0];s.x=s.y=s.lx=s.ly=0;break;
      case O.setFont:setFont(a[0],a[1]);break;
      case O.setGState:for(const [k,v] of a[0])if(k==='Font'&&v)setFont(v[0],v[1]);break;
      case O.setCharSpacing:s.cs=a[0];break;
      case O.setWordSpacing:s.ws=a[0];break;
      case O.setHScale:s.hs=a[0]/100;break;
      case O.setLeading:s.lead=-a[0];break;
      case O.setTextRise:s.rise=a[0];break;
      case O.moveText:move(a[0],a[1]);break;
      case O.setLeadingMoveText:s.lead=a[1];move(a[0],a[1]);break;
      case O.setTextMatrix:s.tm=a.length===6?Array.from(a):Array.from(a[0]);s.x=s.y=s.lx=s.ly=0;break;
      case O.nextLine:move(0,s.lead);break;
      case O.showText:case O.showSpacedText:show(a[0]);break;
      case O.nextLineShowText:move(0,s.lead);show(a[0]);break;
      case O.nextLineSetSpacingShowText:s.ws=a[0];s.cs=a[1];move(0,s.lead);show(a[2]);break;
      case O.paintImageXObject:case O.paintImageMaskXObject:case O.paintInlineImageXObject:image();break;
      case O.paintImageXObjectRepeat:case O.paintImageMaskXObjectRepeat:case O.paintImageMaskXObjectGroup:case O.paintInlineImageXObjectGroup:imgs++;break;
      case O.constructPath:paths++;break;
    }
  }
  const garbled=glyphs.filter(g=>/[\ue000-\uf8ff\ufffd]/.test(g.u)).length;
  return {W,H,vt:vp.transform,glyphs,imgArea,imgs,paths,off,garbled};
}

// ── 2. Glyphs → searchable strings (each char remembers its box) ─────────────
function rdSeqOf(list,geo){         // list: glyphs of one line, in reading order
  const seq={s:'',g:[]};let prev=null;
  for(const g of list){
    if(prev){
      const gap=geo(g).a-geo(prev).b,em=Math.max(prev.px,g.px)||10;
      if(g.u===prev.u&&Math.abs(geo(g).a-geo(prev).a)<em*.12){prev.dup=(prev.dup||[]);prev.dup.push(g.box);continue;}   // fake bold: same glyph printed twice
      if(gap>em*3){seq.s+='\t';seq.g.push(null);}else if(gap>em*.18){seq.s+=' ';seq.g.push(null);}
    }
    for(const c of g.u){seq.s+=c;seq.g.push(g);}
    prev=g;
  }
  return seq;
}
function rdSequences(glyphs){
  const out=[],by={};
  glyphs.forEach((g,i)=>{const k=Math.round(g.ang*180/Math.PI/3)*3;(by[k===-180?180:k]??=[]).push(g);g.i=i;});
  for(const k in by){
    const t=k*Math.PI/180,c=Math.cos(t),n=Math.sin(t);
    const geo=g=>g.k===k?g.geo:(g.k=k,g.geo={a:g.o[0]*c+g.o[1]*n,b:g.e[0]*c+g.e[1]*n,v:-g.o[0]*n+g.o[1]*c});
    // a) by position on the page
    const L=[...by[k]].sort((p,q)=>geo(p).v-geo(q).v);let cur=[],v0=0;
    const flush=()=>{if(cur.length)out.push(rdSeqOf(cur.sort((p,q)=>geo(p).a-geo(q).a||p.i-q.i),geo));cur=[];};
    for(const g of L){if(cur.length&&geo(g).v-v0>g.px*.35)flush();if(!cur.length)v0=geo(g).v;cur.push(g);}
    flush();
    // b) in drawing order — still right when two text layers lie on top of each other
    let run=[];const end=()=>{if(run.length>1)out.push(rdSeqOf(run,geo));run=[];};
    for(const g of by[k]){const p=run[run.length-1];if(p&&(g.i!==p.i+1||Math.abs(geo(g).v-geo(p).v)>g.px*.35||geo(g).a<geo(p).a-g.px*.1))end();run.push(g);}
    end();
  }
  return out;
}

// ── 3. Detectors ─────────────────────────────────────────────────────────────
const RD_IDMAP='ABCDEFGHJKLMNPQRSTUVXYWZIO';     // index + 10 = official letter value
function rdIdValid(v){
  const n=RD_IDMAP.indexOf(v[0])+10;if(n<10)return false;
  const second=/\d/.test(v[1])?+v[1]:(RD_IDMAP.indexOf(v[1])+10)%10;
  let sum=Math.floor(n/10)+(n%10)*9+second*8;for(let i=2;i<9;i++)sum+=+v[i]*(9-i);
  return (sum+ +v[9])%10===0;
}
function rdFind(raw){
  const s=raw.toUpperCase().replace(/[‐‑‒–—−﹣ー─]/g,'-'),hits=[];
  if(s.length!==raw.length)return hits;
  const taken=(a,b)=>hits.some(h=>a<h.b&&b>h.a);
  const run=(re,fn)=>{for(const m of s.matchAll(re)){const r=fn(m);if(!r)continue;const a=m.index+(r.skip||0),b=m.index+m[0].length;if(taken(a,b))continue;hits.push({type:r.type,key:r.key,weak:!!r.weak,a,b});}};
  // 身分證／居留證：檢查碼不符仍列出，標「疑似」
  run(/(?<![A-Z0-9])[A-Z] ?[1289A-D](?: ?\d){8}(?!\d)/g,m=>{const v=m[0].replace(/ /g,'');return {type:'id',key:v,weak:!rdIdValid(v)};});
  const digits=t=>{const d=t.replace(/\D/g,'');return d.startsWith('886')?'0'+d.slice(3).replace(/^0/,''):d;};
  const X='(?:[ ]{0,2}(?:#|分機|轉|EXT\\.?)[ :]{0,2}\\d{1,6})?',S='[ \\-().]{0,2}';
  const tel=weak=>m=>{const d=digits(m[0].replace(/(#|分機|轉|EXT).*$/,''));return d.length>=9&&d.length<=10?{type:'tel',key:d,weak}:null;};
  run(new RegExp(`(?<![\\dA-Z])(?:\\(?\\+?886\\)?${S}(?:0\\)?)?${S}9|\\(?0 ?9)(?:${S}\\d){8}(?!\\d)`,'g'),tel(false));
  run(new RegExp(`(?<![\\dA-Z])\\(? ?0[2-8]\\d{0,2} ?\\)[ \\-]{0,2}\\d{3,4}[ \\-]{0,2}\\d{3,4}(?!\\d)${X}`,'g'),tel(false));
  run(new RegExp(`(?<![\\dA-Z.\\-])0[2-8]\\d{0,2}[ \\-]{1,2}\\d{3,4}[ \\-]{0,2}\\d{3,4}(?![\\d\\-])${X}`,'g'),tel(false));
  run(new RegExp(`(?<![\\dA-Z])\\+?886[ \\-]{0,2}\\(?0?\\)?[2-8]\\d{0,2}[ \\-]{0,2}\\d{3,4}[ \\-]{0,2}\\d{3,4}(?!\\d)${X}`,'g'),tel(false));
  const telWord=/電話|手機|TEL|PHONE|傳真|FAX|聯絡/.test(s);
  run(new RegExp(`(?<![\\dA-Z.\\-])0[2-8]\\d{7,8}(?![\\dA-Z\\-])${X}`,'g'),tel(!telWord));
  run(/(?:電話|TEL|PHONE|傳真|FAX)[^\dA-Z]{0,4}\d{3,4}[ -]?\d{4}(?![\d-])/g,m=>{const n=m[0].match(/\d{3,4}[ -]?\d{4}$/)[0];return {type:'tel',key:n.replace(/\D/g,''),weak:true,skip:m[0].length-n.length};});
  // 車牌
  const car=/車牌|車號|牌照|牌號|號牌/.test(s),L=/[A-Z]/;
  const plate=(weak,test)=>m=>{const v=m[0].replace(/[^A-Z0-9]/g,'');return !test||test(m)?{type:'plate',key:v,weak}:null;};
  const D=' ?[-·‧•∙] ?',B='(?<![A-Z0-9\\-.])',Z='(?![A-Z0-9\\-])';
  run(new RegExp(`${B}(?!ISO|CNS|NTD|TWD|USD)[A-Z]{3}${D}\\d{4}${Z}`,'g'),plate(false));
  run(new RegExp(`${B}\\d{4}${D}([A-Z0-9]{2})${Z}`,'g'),plate(!car,m=>L.test(m[1])));
  run(new RegExp(`${B}([A-Z0-9]{2})${D}\\d{4}${Z}`,'g'),plate(!car,m=>L.test(m[1])));
  run(new RegExp(`${B}([A-Z0-9]{3})${D}\\d{3}${Z}`,'g'),plate(!car,m=>L.test(m[1])));
  run(new RegExp(`${B}\\d{3}${D}([A-Z0-9]{3})${Z}`,'g'),plate(!car,m=>L.test(m[1])));
  run(new RegExp(`${B}(?:[A-Z]{2}${D}\\d{3}|\\d{3}${D}[A-Z]{2})${Z}`,'g'),plate(!car));
  run(new RegExp(`${B}[A-Z]{3} ?\\d{4}${Z}`,'g'),plate(!car));
  if(car)run(new RegExp(`${B}(?:[A-Z]{3} ?\\d{3}|[A-Z]{2} ?\\d{4}|\\d{4} ?[A-Z]{2}|\\d{3} ?[A-Z]{3})${Z}`,'g'),plate(false));
  return hits;
}
function rdBoxFrom(seq,a,b,W,H){
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9,em=0;
  for(let i=a;i<b;i++){const g=seq.g[i];if(!g)continue;em=Math.max(em,g.px);for(const q of [g.box,...(g.dup||[])]){x0=Math.min(x0,q[0]);y0=Math.min(y0,q[1]);x1=Math.max(x1,q[2]);y1=Math.max(y1,q[3]);}}
  const p=em*.08;x0-=p;y0-=p*.5;x1+=p;y1+=p*.5;
  return {x:x0/W,y:y0/H,w:(x1-x0)/W,h:(y1-y0)/H};
}
const rdSame=(a,b)=>{const w=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x),h=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);return w>0&&h>0&&w*h>.6*Math.min(a.w*a.h,b.w*b.h);};
function rdMatchPage(pi,find){       // → boxes for one page; find = a string the user typed, or empty for the three built-in types
  const P=rdPages[pi],out=[];
  for(const seq of P.seqs){
    let hits;
    if(find){
      let t='',ix=[];for(let i=0;i<seq.s.length;i++)if(seq.g[i]){t+=seq.s[i];ix.push(i);}
      t=t.toUpperCase();hits=[];if(t.length===ix.length)for(let p=t.indexOf(find);p>=0;p=t.indexOf(find,p+find.length))hits.push({type:'find',key:find,a:ix[p],b:ix[p+find.length-1]+1});
    }else hits=rdFind(seq.s);
    for(const h of hits){
      const b={id:rdUID(),type:h.type,key:h.key,weak:h.weak,on:false,text:h.type==='find'?find:seq.s.slice(h.a,h.b).replace(/\s+/g,' ').trim(),...rdBoxFrom(seq,h.a,h.b,P.vw,P.vh)};
      const dup=out.find(o=>o.type===b.type&&rdSame(o,b));
      if(dup){if(dup.weak&&!b.weak){dup.weak=false;dup.key=b.key;dup.text=b.text;}continue;}
      out.push(b);
    }
  }
  return out;
}

// ── 4. Load & scan ───────────────────────────────────────────────────────────
rdEl('rdDZ').onclick=()=>rdEl('rdFI').click();
rdEl('rdFI').onchange=e=>{if(e.target.files[0])rdLoad(e.target.files[0]);e.target.value='';};
rdEl('rdDZ').ondragover=e=>{e.preventDefault();rdEl('rdDZ').classList.add('dragover');};
rdEl('rdDZ').ondragleave=()=>rdEl('rdDZ').classList.remove('dragover');
rdEl('rdDZ').ondrop=e=>{e.preventDefault();rdEl('rdDZ').classList.remove('dragover');const f=pickFiles(e.dataTransfer.files,isPdfFile,' PDF ')[0];if(f)rdLoad(f);};

function rdProg(p,t){const w=rdEl('rdPW');w.style.display=p==null?'none':'block';if(p!=null){rdEl('rdPF').style.width=p+'%';rdEl('rdPP').textContent=Math.round(p)+'%';if(t)rdEl('rdPT').textContent=t;}}
async function rdLoad(file){
  rdClear();const run=++rdS.run;rdS.file=file;
  rdEl('rdDZ').style.display='none';rdEl('rdStage').style.display='block';rdEl('rdNote').textContent='正在找個資…';
  rdEl('rdClr').disabled=false;
  try{
    const ab=await file.arrayBuffer(),enc=isEncryptedPdf(ab),doc=await openPdf(ab);
    if(rdS.run!==run){doc.destroy();return;}
    rdS.doc=doc;rdS.pc=doc.numPages;rdS.enc=enc;
    // hidden layers must stay hidden, so such files are always turned into pictures
    try{const oc=await doc.getOptionalContentConfig();rdS.layers=!!(oc&&oc.getGroups&&oc.getGroups());}catch(e){rdS.layers=true;}
    rdPages=[];
    for(let i=0;i<rdS.pc;i++){
      rdProg(i/rdS.pc*100,`正在找第 ${i+1} 頁`);
      const pg=await doc.getPage(i+1),R=await rdReadPage(pg);
      let ann=[];try{ann=await pg.getAnnotations();}catch(e){}
      if(rdS.run!==run)return;
      const P={vw:R.W,vh:R.H,vt:R.vt,seqs:rdSequences(R.glyphs),chars:R.glyphs.length,imgArea:R.imgArea,imgs:R.imgs,paths:R.paths,off:R.off,garbled:R.garbled,annots:ann.some(a=>!/^(Link|Popup)$/.test(a.subtype||'')),boxes:[]};
      rdPages.push(P);P.boxes=rdMatchPage(i,'');
      if(i>0)try{pg.cleanup();}catch(e){}
      await tick();
    }
    rdProg(null);
    await rdGo(0);
    if(rdS.run!==run)return;
    rdUI();
  }catch(e){if(rdS.run!==run)return;rdProg(null);toast(pdfErrMsg(e,file.name),true);rdClear();}
}
function rdClear(){
  rdS.run++;if(rdS.doc)try{rdS.doc.destroy();}catch(e){}
  Object.assign(rdS,{file:null,doc:null,pc:0,cur:0,conv:false,enc:false,layers:false,busy:false});rdPages=[];rdDraft=null;
  rdEl('rdDZ').style.display='flex';rdEl('rdStage').style.display='none';rdEl('rdClr').disabled=true;rdQ.value='';
  rdEl('rdDone').style.display='none';rdProg(null);rdTool('pick');rdUI();
}
rdEl('rdClr').onclick=()=>rdClear();

// ── 5. Page view ─────────────────────────────────────────────────────────────
async function rdGo(i){
  if(!rdS.doc||i<0||i>=rdS.pc||rdS.busy)return;
  rdS.busy=true;const run=rdS.run;
  try{
    rdS.cur=i;const pg=await rdS.doc.getPage(i+1),v1=pg.getViewport({scale:1});
    const wrap=rdEl('rdHost').parentNode,room=wrap.clientWidth?wrap.clientWidth-34:820;
    const S=Math.min(2,Math.min(820,Math.max(240,room))/v1.width),vp=pg.getViewport({scale:S}),cv=rdEl('rdCv'),ov=rdEl('rdOv');
    cv.width=ov.width=Math.round(vp.width);cv.height=ov.height=Math.round(vp.height);
    rdEl('rdHost').style.width=cv.width+'px';rdEl('rdHost').style.height=cv.height+'px';
    await pg.render({canvasContext:cv.getContext('2d'),viewport:vp}).promise;
  }catch(e){if(rdS.run===run)toast('這一頁顯示不出來：'+(e.message||e),true);}
  if(rdS.run!==run)return;
  rdS.busy=false;rdDraw();rdNav();
}
function rdNav(){rdEl('rdPg').textContent=rdS.pc?`${rdS.cur+1} / ${rdS.pc}`:'';rdEl('rdPrev').disabled=rdS.cur<=0;rdEl('rdNext').disabled=rdS.cur>=rdS.pc-1;}
function rdDraw(){
  const ov=rdEl('rdOv'),c=ov.getContext('2d'),W=ov.width,H=ov.height,P=rdPages[rdS.cur];c.clearRect(0,0,W,H);if(!P)return;
  for(const b of [...P.boxes,...(rdDraft?[rdDraft]:[])]){
    const x=b.x*W,y=b.y*H,w=b.w*W,h=b.h*H;c.save();
    if(b.on){c.fillStyle='rgba(0,0,0,.84)';c.fillRect(x,y,w,h);}      // slightly see-through here only; the output is solid black
    else{c.fillStyle='rgba(232,184,75,.22)';c.fillRect(x,y,w,h);c.strokeStyle='#B03020';c.lineWidth=1.5;c.setLineDash([5,3]);c.strokeRect(x-1,y-1,w+2,h+2);}
    c.restore();
  }
}
function rdTool(t){rdS.tool=t;document.querySelectorAll('#panel-redact [data-rd]').forEach(b=>b.classList.toggle('active',b.dataset.rd===t));rdEl('rdOv').className=t==='draw'?'rd-draw':'';}
const rdXY=e=>{const r=rdEl('rdOv').getBoundingClientRect(),k=v=>Math.min(1,Math.max(0,v));return {x:k((e.clientX-r.left)/(r.width||1)),y:k((e.clientY-r.top)/(r.height||1))};};
(function(){
  const ov=rdEl('rdOv');let o=null;
  ov.addEventListener('pointerdown',e=>{if(rdS.tool!=='draw'||!rdPages[rdS.cur])return;o=rdXY(e);rdDraft={x:o.x,y:o.y,w:0,h:0,on:true};try{ov.setPointerCapture(e.pointerId);}catch(_){}} );
  ov.addEventListener('pointermove',e=>{if(!rdDraft)return;const p=rdXY(e);rdDraft.x=Math.min(p.x,o.x);rdDraft.y=Math.min(p.y,o.y);rdDraft.w=Math.abs(p.x-o.x);rdDraft.h=Math.abs(p.y-o.y);rdDraw();});
  const up=()=>{if(!rdDraft)return;const d=rdDraft;rdDraft=null;if(d.w>.004&&d.h>.004)rdPages[rdS.cur].boxes.push({...d,id:rdUID(),type:'hand',key:rdUID(),text:'第 '+(rdS.cur+1)+' 頁'});rdChanged();};
  ov.addEventListener('pointerup',up);
  ov.addEventListener('pointercancel',()=>{rdDraft=null;rdDraw();});
  ov.addEventListener('click',e=>{
    if(rdS.tool!=='pick'||!rdPages[rdS.cur])return;const p=rdXY(e),tx=5/(ov.width||1),ty=5/(ov.height||1);
    const hit=rdPages[rdS.cur].boxes.filter(b=>p.x>=b.x-tx&&p.x<=b.x+b.w+tx&&p.y>=b.y-ty&&p.y<=b.y+b.h+ty).sort((a,b)=>a.w*a.h-b.w*b.h)[0];
    if(hit){hit.on=!hit.on;rdChanged();}
  });
})();

// ── 6. List ──────────────────────────────────────────────────────────────────
function rdGroups(){
  const m=new Map();
  rdPages.forEach((P,i)=>P.boxes.forEach(b=>{const k=b.type+'|'+b.key;let g=m.get(k);if(!g)m.set(k,g={k,type:b.type,text:b.text,weak:true,boxes:[],pages:[]});g.boxes.push(b);if(!b.weak)g.weak=false;if(!g.pages.includes(i+1))g.pages.push(i+1);}));
  return [...m.values()];
}
function rdChanged(){rdEl('rdDone').style.display='none';rdDraw();rdUI();}
const rdOn=()=>rdPages.reduce((n,P)=>n+P.boxes.filter(b=>b.on).length,0);
function rdPageList(a){return a.length>6?`${a.slice(0,6).join('、')}… 等 ${a.length} 頁`:`${a.join('、')} 頁`;}
function rdUI(){
  const G=rdGroups(),n=rdOn(),box=rdEl('rdList');
  box.innerHTML=Object.keys(RD_TYPES).map(t=>{
    const L=G.filter(g=>g.type===t).sort((a,b)=>a.weak-b.weak);if(!L.length)return '';
    const all=L.every(g=>g.boxes.every(b=>b.on));
    return `<div class="rd-h"><b>${RD_TYPES[t]}</b><span>${L.length}</span><button type="button" data-all="${t}">${all?'全不選':'全選'}</button></div>`+L.map(g=>{
      const on=g.boxes.filter(b=>b.on).length;
      return `<div class="rd-row" data-k="${escHtml(g.k)}"><label><input type="checkbox"${on===g.boxes.length?' checked':''}${on&&on<g.boxes.length?' data-part="1"':''}><span class="rd-v">${escHtml(g.text)}</span></label>${g.weak&&t!=='hand'&&t!=='find'?'<i>疑似</i>':''}<button type="button" class="rd-pg" title="看第 ${rdPageList(g.pages)}">${t==='hand'?'看':g.boxes.length>1?g.boxes.length+' 處':'第 '+g.pages[0]+' 頁'}</button>${t==='hand'?'<button type="button" class="rd-x" aria-label="刪除這個框"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>':''}</div>`;
    }).join('');
  }).join('')||(rdS.pc?'<p class="rd-none">沒找到。可以自己框。</p>':'');
  box.querySelectorAll('[data-part]').forEach(c=>{c.indeterminate=true;});
  const b=rdEl('rdExport');b.disabled=!n||rdS.conv;rdEl('rdBtnT').textContent=n?`遮蔽 ${n} 處並輸出`:'遮蔽並輸出';
  if(rdS.pc)rdNote(G,n);
}
function rdNote(G,n){
  const c=t=>G.filter(g=>g.type===t).length,parts=['id','tel','plate'].filter(c).map(t=>`${RD_TYPES[t]} ${c(t)}`);
  const pg=f=>rdPages.map((P,i)=>f(P)?i+1:0).filter(Boolean),noText=P=>P.chars<5&&(P.imgArea>.03||P.paths>20||P.imgs>0);
  const scan=pg(noText),pic=pg(P=>!noText(P)&&P.imgArea>.03),bad=pg(P=>P.chars>=5&&P.garbled>P.chars*.3);
  const L=[`<b>${parts.length?'找到 '+parts.join('、'):'沒有自動找到個資'}</b>${n?`，已選 ${n} 處`:parts.length?'，都還沒遮，勾了才會遮':''}`];
  if(scan.length)L.push(`第 ${rdPageList(scan)}是掃描或圖片，讀不到字，請自己框。`);
  if(pic.length)L.push(`第 ${rdPageList(pic)}裡有圖片，圖片裡的字也要自己框。`);
  if(bad.length)L.push(`第 ${rdPageList(bad)}的字讀出來是亂碼，請自己檢查。`);
  rdEl('rdNote').innerHTML=L.map(x=>`<div>${x}</div>`).join('')+'<button type="button" class="rd-open" onclick="toggleSidebar()">看清單</button>';
}
rdEl('rdList').addEventListener('change',e=>{const r=e.target.closest('.rd-row');if(!r)return;const k=r.dataset.k,v=e.target.checked;rdGroups().find(g=>g.k===k)?.boxes.forEach(b=>b.on=v);rdChanged();[...rdEl('rdList').querySelectorAll('.rd-row')].find(x=>x.dataset.k===k)?.querySelector('input').focus({preventScroll:true});});
rdEl('rdList').addEventListener('click',e=>{
  const all=e.target.closest('[data-all]');
  if(all){const L=rdGroups().filter(g=>g.type===all.dataset.all),v=!L.every(g=>g.boxes.every(b=>b.on));L.forEach(g=>g.boxes.forEach(b=>b.on=v));rdChanged();return;}
  const r=e.target.closest('.rd-row');if(!r)return;const g=rdGroups().find(x=>x.k===r.dataset.k);if(!g)return;
  if(e.target.closest('.rd-x')){rdPages.forEach(P=>P.boxes=P.boxes.filter(b=>!g.boxes.includes(b)));rdChanged();}
  else if(e.target.closest('.rd-pg')){const next=g.pages.find(p=>p-1>rdS.cur)||g.pages[0];rdGo(next-1);}
});
function rdSearch(){
  const q=rdQ.value.normalize('NFKC').replace(/\s/g,'').toUpperCase();if(!q||!rdPages.length)return;
  let n=0;rdPages.forEach((P,i)=>{P.boxes=P.boxes.filter(b=>!(b.type==='find'&&b.key===q));const m=rdMatchPage(i,q);n+=m.length;P.boxes.push(...m);});
  toast(n?`找到 ${n} 處，勾選才會遮`:'找不到這個字',!n);if(n)rdQ.value='';rdChanged();
}
rdQ.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();rdSearch();}};
rdEl('rdQB').onclick=rdSearch;

// ── 7. Which pages may stay as they are? ─────────────────────────────────────
// A kept page must not carry anything of a redacted page with it (shared scans, links back to the page,
// hidden halves of a picture…). When in doubt the page becomes a picture too.
const RD_DROP=['Metadata','PieceInfo','LastModified','StructParent','StructParents','Alternates','OPI','Ref'];
function rdTokens(u,cb){       // minimal content-stream reader: cb(operator, operands)
  const L=u.length,ws=c=>c===32||c===10||c===13||c===9||c===12||c===0,dl=c=>c===40||c===41||c===60||c===62||c===91||c===93||c===123||c===125||c===47||c===37;
  let i=0,args=[],depth=0;const put=v=>{if(!depth)args.push(v);else if(v&&v.name)args.push({name:v.name,deep:true});};
  while(i<L){
    const c=u[i];
    if(ws(c)){i++;continue;}
    if(c===37){while(i<L&&u[i]!==10&&u[i]!==13)i++;continue;}
    if(c===40){let d=1;i++;while(i<L&&d){if(u[i]===92)i++;else if(u[i]===40)d++;else if(u[i]===41)d--;i++;}put({str:1});continue;}
    if(c===60&&u[i+1]===60){depth++;i+=2;continue;}
    if(c===62&&u[i+1]===62){depth--;i+=2;continue;}
    if(c===60){while(i<L&&u[i]!==62)i++;i++;put({str:1});continue;}
    if(c===91){depth++;i++;continue;}
    if(c===93){depth--;i++;continue;}
    let j=i+1;while(j<L&&!ws(u[j])&&!dl(u[j]))j++;
    let t='';for(let k=i;k<j;k++)t+=String.fromCharCode(u[k]);
    if(c===47){const b=t.slice(1).replace(/#([0-9a-fA-F]{2})/g,(_,h)=>String.fromCharCode(parseInt(h,16)));put({name:b});i=j;continue;}
    if(/^[+\-.\d]/.test(t)){put(parseFloat(t));i=j;continue;}
    if(c===41||c===62||c===123||c===125){throw new Error('content');}
    if(t==='true'||t==='false'||t==='null'){put(t);i=j;continue;}
    if(depth!==0)throw new Error('content');
    if(t==='ID'){       // inline picture: skip its bytes
      j++;while(j<L&&!(u[j]===69&&u[j+1]===73&&ws(u[j-1])&&(j+2>=L||ws(u[j+2]))))j++;if(j>=L)throw new Error('content');j+=2;t='EI';
    }
    cb(t,args);args=[];i=j;
  }
}
function rdWalker(doc){
  const P=PDFLib,cx=doc.context,N=s=>P.PDFName.of(s),look=o=>cx.lookup(o),mul=pdfjsLib.Util.transform;
  const bytes=o=>{const st=look(o);if(!st)return new Uint8Array();if(st instanceof P.PDFRawStream)return P.decodePDFRawStream(st).decode();throw new Error('stream');};
  const kids=d=>d instanceof P.PDFStream?d.dict:d;
  const nums=(a,n)=>{a=look(a);if(!(a instanceof P.PDFArray)||a.size()!==n)return null;return Array.from({length:n},(_,i)=>{const v=look(a.get(i));if(!(v instanceof P.PDFNumber))throw new Error('num');return v.asNumber();});};
  function pageBytes(node){
    const c=look(node.get(N('Contents')));if(!c)return new Uint8Array();
    const L=c instanceof P.PDFArray?c.asArray().map(bytes):[bytes(node.get(N('Contents')))],n=L.reduce((s,a)=>s+a.length+1,0),out=new Uint8Array(n);
    let k=0;for(const a of L){out.set(a,k);k+=a.length;out[k++]=10;}return out;
  }
  // Draws are reported as draw(refKey, bbox in user space, dict). Returns every name the stream mentions.
  function walk(u,res,ctm,draw,seen,used){
    let m=ctm;const st=[];res=look(res);const xo=res&&look(res.get(N('XObject')));
    rdTokens(u,(op,a)=>{
      a.forEach(v=>{if(v&&v.name)used.add(v.name);});
      if(op==='q')st.push(m);else if(op==='Q'){if(st.length)m=st.pop();}
      else if(op==='cm')m=mul(m,a.filter(v=>typeof v==='number').slice(-6));
      else if(op==='BI')draw(null,area(m,[0,0,1,1]),null);
      else if((op==='BDC'||op==='DP')&&a.some(v=>v&&v.name==='OC'))throw new Error('layer');
      else if(op==='Do'){
        const nm=a[a.length-1];if(!nm||!nm.name)throw new Error('do');
        let ref=null;if(xo)for(const [k,v] of xo.entries())if(k.decodeText()===nm.name)ref=v;
        const x=ref&&look(ref);if(!x)return;
        if(x.dict.get(N('OC')))throw new Error('layer');
        const key=ref instanceof P.PDFRef?ref.toString():null,sub=String(look(x.dict.get(N('Subtype')))||'');
        if(sub==='/Form'){
          const fm=nums(x.dict.get(N('Matrix')),6)||[1,0,0,1,0,0],bb=nums(x.dict.get(N('BBox')),4)||[0,0,1,1],m2=mul(m,fm);
          draw(key,area(m2,bb),x.dict);
          if(key&&seen.includes(key))throw new Error('loop');
          const own=x.dict.get(N('Resources')),u2=new Set();
          walk(bytes(ref),own||res,m2,draw,[...seen,key],u2);
          if(own)prune.set(x.dict,merge(prune.get(x.dict),u2));else u2.forEach(n=>used.add(n));
        }else draw(key,area(m,[0,0,1,1]),x.dict);
      }
    });
  }
  const prune=new Map(),merge=(a,b)=>{const s=new Set(a||[]);b.forEach(x=>s.add(x));return s;};
  const area=(m,b)=>{const c=[[b[0],b[1]],[b[2],b[1]],[b[0],b[3]],[b[2],b[3]]].map(([x,y])=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]]);return [Math.min(...c.map(p=>p[0])),Math.min(...c.map(p=>p[1])),Math.max(...c.map(p=>p[0])),Math.max(...c.map(p=>p[1]))];};
  // Keep only the resources that are really named; the same names are kept in every category.
  function trim(res,used){
    res=look(res);const out=cx.obj({});if(!res)return out;
    for(const [k,v] of res.entries()){
      const n=k.decodeText();if(n==='ProcSet'||n==='Properties')continue;
      const d=look(v);if(!(d instanceof P.PDFDict)){out.set(k,v);continue;}
      const nd=cx.obj({});for(const [k2,v2] of d.entries())if(used.has(k2.decodeText()))nd.set(k2,v2);
      out.set(k,nd);
    }
    return out;
  }
  // Everything reachable from an object. Throws when it leads back into the document (pages, notes, …).
  function reach(o,keys,seen,strip){
    if(o instanceof P.PDFRef){const k=o.toString();if(seen.has(k))return;seen.add(k);const t=look(o);if(t instanceof P.PDFStream&&/^\/(Image|Form)$/.test(String(look(t.dict.get(N('Subtype')))||'')))keys.add(k);o=t;}
    if(o instanceof P.PDFArray){o.asArray().forEach(v=>reach(v,keys,seen,strip));return;}
    const d=o&&kids(o);if(!(d instanceof P.PDFDict))return;
    if(strip&&o instanceof P.PDFStream)RD_DROP.forEach(k=>d.delete(N(k)));   // stream dictionaries only: elsewhere these can be resource names
    if(/^\/(Page|Pages|Catalog|Annot|Filespec|StructElem|Action)$/.test(String(look(d.get(N('Type')))||'')))throw new Error('back');
    for(const [,v] of d.entries())reach(v,keys,seen,strip);
  }
  return {pageBytes,walk,trim,reach,prune,area,N,look};
}
// plan[i] = 'img' | 'keep'; returns the prepared source document
async function rdPlan(ab,plan){
  const P=PDFLib,src=await P.PDFDocument.load(ab,{updateMetadata:false}),W=rdWalker(src),pages=src.getPages(),info=[];
  if(pages.length!==rdS.pc)throw new Error('pages');
  for(let i=0;i<pages.length;i++){
    const node=pages[i].node,I=info[i]={draws:[],used:new Set(),ok:true};
    try{W.walk(W.pageBytes(node),node.Resources(),[1,0,0,1,0,0],(key,box)=>I.draws.push({key,box}),[],I.used);}
    catch(e){I.ok=false;}
    if(!I.ok)plan[i]='img';
  }
  // trim every form once, after all pages were walked
  const formUsed=new Map(W.prune);formUsed.forEach((used,d)=>{const r=d.get(W.N('Resources'));if(r)d.set(W.N('Resources'),W.trim(r,used));});
  // drawn position → fraction of the visible page
  const norm=(i,b)=>{const a=W.area(rdPages[i].vt,b),{vw,vh}=rdPages[i];return {x:a[0]/vw,y:a[1]/vh,w:(a[2]-a[0])/vw,h:(a[3]-a[1])/vh};};
  // a picture or form that lies under a ticked box on some page
  const hot=new Set();let hotAll=false;
  rdPages.forEach((R,i)=>{
    const on=R.boxes.filter(b=>b.on);if(!on.length)return;
    if(!info[i].ok){hotAll=true;return;}
    const under=new Set();info[i].draws.forEach(d=>{const q=norm(i,d.box);if(on.some(b=>q.x<b.x+b.w&&q.x+q.w>b.x&&q.y<b.y+b.h&&q.y+q.h>b.y)&&d.key)under.add(d.key);});
    under.forEach(k=>hot.add(k));
    // used through patterns or masks, so the position is unknown: treat as covered
    const deep=new Set();try{W.reach(W.trim(pages[i].node.Resources(),info[i].used),deep,new Set(),false);}catch(e){hotAll=true;}
    info[i].draws.forEach(d=>deep.delete(d.key));deep.forEach(k=>hot.add(k));
  });
  for(let i=0;i<pages.length;i++){
    if(plan[i]!=='keep')continue;
    try{
      if(info[i].draws.some(d=>{const q=norm(i,d.box),ix=Math.min(1,q.x+q.w)-Math.max(0,q.x),iy=Math.min(1,q.y+q.h)-Math.max(0,q.y);return q.w*q.h>.02&&Math.max(0,ix)*Math.max(0,iy)<q.w*q.h*.85;}))throw new Error('hidden part');
      const node=pages[i].node,res=W.trim(node.Resources(),info[i].used),keep=new Set(['Type','Parent','MediaBox','CropBox','Rotate','Contents','UserUnit','Group']);
      const inh={};['MediaBox','CropBox','Rotate'].forEach(k=>{const v=node.getInheritableAttribute(W.N(k));if(v)inh[k]=v;});
      for(const [k] of [...node.entries()])if(!keep.has(k.decodeText()))node.delete(k);
      for(const k in inh)node.set(W.N(k),inh[k]);
      node.set(W.N('Resources'),res);
      const keys=new Set();W.reach(res,keys,new Set(),true);const g=node.get(W.N('Group'));if(g)W.reach(g,keys,new Set(),true);
      if(keys.size&&(hotAll||[...keys].some(k=>hot.has(k))))throw new Error('shared');
    }catch(e){plan[i]='img';}
  }
  return src;
}

// ── 8. Output ────────────────────────────────────────────────────────────────
async function rdFlat(i,scale){       // page → canvas with solid boxes
  const cv=await renderPage(await rdS.doc.getPage(i+1),scale),c=cv.getContext('2d');c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.globalCompositeOperation='source-over';c.fillStyle='#000';
  for(const b of rdPages[i].boxes)if(b.on){const x=Math.floor(b.x*cv.width),y=Math.floor(b.y*cv.height);c.fillRect(x,y,Math.ceil((b.x+b.w)*cv.width)-x,Math.ceil((b.y+b.h)*cv.height)-y);}
  return cv;
}
async function rdLooksSame(a,b){      // small renders of the original and the copied page
  const S=Math.min(1,420/Math.max(a.getViewport({scale:1}).width,a.getViewport({scale:1}).height)),p=await renderPage(a,S),q=await renderPage(b,S);
  if(p.width!==q.width||p.height!==q.height)return false;
  const x=p.getContext('2d').getImageData(0,0,p.width,p.height).data,y=q.getContext('2d').getImageData(0,0,p.width,p.height).data;let n=0;
  for(let i=0;i<x.length;i+=4)if(Math.abs(x[i]-y[i])+Math.abs(x[i+1]-y[i+1])+Math.abs(x[i+2]-y[i+2])>90)n++;
  return n<=x.length/4*.0002;
}
async function rdBuild(plan,scale,prog){
  const P=PDFLib,out=await P.PDFDocument.create(),keep=[];let src=null;
  if(plan.includes('keep')){src=await rdPlan(await rdS.file.arrayBuffer(),plan);plan.forEach((p,i)=>{if(p==='keep')keep.push(i);});}
  const copied=keep.length?await out.copyPages(src,keep):[];
  for(let i=0;i<plan.length;i++){
    prog(i/plan.length*85,`第 ${i+1} 頁`);
    if(plan[i]==='keep'){out.addPage(copied[keep.indexOf(i)]);continue;}
    const cv=await rdFlat(i,scale),b=await toBlobSafe(cv,'image/jpeg',.92);cv.width=cv.height=0;
    const im=await out.embedJpg(await b.arrayBuffer()),{vw,vh}=rdPages[i];
    out.addPage([vw,vh]).drawImage(im,{x:0,y:0,width:vw,height:vh});
    await tick();
  }
  return out.save();
}
async function rdCheck(bytes,plan){   // reopen the result and look for what should be gone
  const doc=await openPdf(bytes.slice()),R={bad:[],left:[]};
  try{
    if(doc.numPages!==plan.length)throw new Error('輸出檢查沒過，沒有給檔案');
    const want=rdGroups().filter(g=>g.type!=='hand'&&g.boxes.some(b=>b.on));
    for(let i=0;i<plan.length;i++){
      const pg=await doc.getPage(i+1),t=await rdReadPage(pg);
      if(plan[i]==='img'){if(t.glyphs.length||(await pg.getTextContent()).items.length)throw new Error('輸出檢查沒過，沒有給檔案');continue;}
      if(!await rdLooksSame(await rdS.doc.getPage(i+1),pg)){R.bad.push(i);continue;}
      for(const s of rdSequences(t.glyphs)){const z=s.s.replace(/[^\p{L}\p{N}]/gu,'').toUpperCase();want.forEach(g=>{const k=g.boxes[0].key.replace(/[^\p{L}\p{N}]/gu,'');if(k&&z.includes(k)&&!R.left.some(l=>l.t===g.text&&l.p===i+1))R.left.push({t:g.text,p:i+1});});}
    }
  }finally{doc.destroy();}
  return R;
}
rdEl('rdExport').onclick=async()=>{
  if(rdS.conv||!rdS.doc||rdS.pc!==rdPages.length)return;
  const n=rdOn();if(!n){toast('還沒選要遮的地方',true);return;}
  rdS.conv=true;const run=rdS.run;rdUI();rdEl('rdDone').style.display='none';rdProg(0,'準備中');
  try{
    if(!await ensurePdfLib())throw new Error('PDF 函式庫載入失敗，請重新整理後再試');
    const flat=rdEl('rdAll').checked||rdS.enc||rdS.layers,scale=(+rdEl('rdDpi').value||200)/72;
    let plan=rdPages.map(P=>flat||P.annots||P.off||P.boxes.some(b=>b.on)?'img':'keep'),bytes,chk;
    for(let k=0;;k++){
      try{bytes=await rdBuild(plan,scale,rdProg);}
      catch(e){if(!plan.includes('keep'))throw e;plan=plan.map(()=>'img');bytes=await rdBuild(plan,scale,rdProg);}
      rdProg(88,'檢查輸出檔');chk=await rdCheck(bytes,plan);
      if(!chk.bad.length)break;
      chk.bad.forEach(i=>plan[i]='img');if(k>2)plan=plan.map(()=>'img');
    }
    if(rdS.run!==run)return;
    const base=rdS.file.name.replace(/\.pdf$/i,'');
    dlBlob(new Blob([bytes],{type:'application/pdf'}),base+'_遮蔽.pdf');
    const img=plan.map((p,i)=>p==='img'?i+1:0).filter(Boolean),L=[`<b>已遮 ${n} 處</b>，遮住的內容已從檔案刪掉。`,img.length===plan.length?'整份變成圖片，字不能再選取。':`第 ${rdPageList(img)}變成圖片，其他頁的字照樣能選。`];
    chk.left.forEach(l=>L.push(`<span class="rd-warn">「${escHtml(l.t)}」還留在第 ${l.p} 頁，那一處沒有勾。</span>`));
    const fn=rdFind(base.normalize('NFKC').replace(/_/g,' '));if(fn.some(h=>!h.weak))L.push('<span class="rd-warn">檔名裡也有個資，傳出去前記得改。</span>');
    rdEl('rdDone').innerHTML=L.map(x=>`<div>${x}</div>`).join('');rdEl('rdDone').style.display='block';
    toast(`已輸出，遮了 ${n} 處`);showChain('redact');
  }catch(e){if(rdS.run===run)toast('輸出失敗：'+(e.message||e),true);}
  finally{if(rdS.run===run){rdS.conv=false;rdProg(null);rdUI();}}
};
rdNav();rdUI();
