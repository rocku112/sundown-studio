// ════════════════════════════════════════════════
//  照片共用：HEIC 解碼、拍攝時間／地點（EXIF）的保留
//  Drawing a photo on a canvas throws its metadata away, so the capture time and place are read from the
//  source (JPEG or HEIC) and written back into the JPEG we produce.
// ════════════════════════════════════════════════
const isJpegBytes=u=>u.length>3&&u[0]===0xFF&&u[1]===0xD8&&u[2]===0xFF;

// ── HEIC → JPEG ──
// One at a time: each decode needs a few hundred MB for a moment.
let _heicQ=Promise.resolve();
const _heicMemo=new WeakMap();
async function heicToJpeg(file,quality){
  // Phones and LINE sometimes save a plain JPEG under a .heic name: pass it through untouched
  const head=new Uint8Array(await file.slice(0,4).arrayBuffer());
  if(isJpegBytes(head))return {blob:new Blob([file],{type:'image/jpeg'}),lossless:true};
  if(!(await ensureHeic()))throw new Error('HEIC 轉檔元件載入失敗，請重新整理後再試');
  const run=_heicQ.then(()=>heic2any({blob:file,toType:'image/jpeg',quality}));
  _heicQ=run.catch(()=>{});
  let b;try{b=await run;}catch(e){console.warn('[HEIC]',e);throw new Error('HEIC 讀不出來，檔案可能損壞');}
  return {blob:Array.isArray(b)?b[0]:b,lossless:false};
}
// The picture the other tools work on: HEIC becomes a high-quality JPEG once, everything else stays as it is
function photoSource(file){
  if(!isHeicFile(file))return Promise.resolve(file);
  if(!_heicMemo.has(file)){
    const p=heicToJpeg(file,.95).then(r=>new File([r.blob],file.name.replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg',lastModified:file.lastModified}));
    p.catch(()=>{});_heicMemo.set(file,p);
  }
  return _heicMemo.get(file);
}

// ── EXIF ──
// Only what identifies when / where / with what the photo was taken. The orientation tag is left out on purpose
// (our pixels are already upright), and so is the embedded thumbnail (it would show the old picture).
const EX_IFD0=[0x010F,0x0110,0x0132],EX_SUB=[0x9000,0x9003,0x9004,0x9010,0x9011,0x9012,0x9290,0x9291,0x9292];
const EX_SIZE={1:1,2:1,3:2,4:4,5:8,6:1,7:1,8:2,9:4,10:8,11:4,12:8};
function exifPick(t){
  if(t.length<14)return null;
  const le=t[0]===0x49&&t[1]===0x49;if(!le&&!(t[0]===0x4D&&t[1]===0x4D))return null;
  const v=new DataView(t.buffer,t.byteOffset,t.byteLength);
  const ifd=(at,want)=>{
    const out=[];if(!at||at+2>t.length)return out;
    const n=v.getUint16(at,le);
    for(let k=0;k<n;k++){
      const e=at+2+k*12;if(e+12>t.length)break;
      const tag=v.getUint16(e,le),type=v.getUint16(e+2,le),count=v.getUint32(e+4,le),len=(EX_SIZE[type]||0)*count;
      if(!len||len>4096||(want&&!want.includes(tag)))continue;
      const o=len<=4?e+8:v.getUint32(e+8,le);if(o+len>t.length)continue;
      out.push({tag,type,count,data:t.slice(o,o+len),num:type===4?v.getUint32(o,le):0});
    }
    return out;
  };
  const top=v.getUint32(4,le),ptr=tag=>(ifd(top,[tag])[0]||{}).num||0;
  const r={le,ifd0:ifd(top,EX_IFD0),sub:ifd(ptr(0x8769),EX_SUB),gps:ifd(ptr(0x8825),null)};
  return r.ifd0.length+r.sub.length+r.gps.length?r:null;
}
function exifBuild(m){
  const size=l=>2+l.length*12+4,pad=n=>n+(n&1),extra=l=>l.reduce((s,e)=>s+(e.data.length>4?pad(e.data.length):0),0);
  const num=(tag,n)=>{const d=new Uint8Array(4);new DataView(d.buffer).setUint32(0,n,m.le);return {tag,type:4,count:1,data:d};};
  const top=[...m.ifd0];if(m.sub.length)top.push(num(0x8769,0));if(m.gps.length)top.push(num(0x8825,0));
  const a0=8,aS=a0+size(top)+extra(top),aG=aS+(m.sub.length?size(m.sub)+extra(m.sub):0),end=aG+(m.gps.length?size(m.gps)+extra(m.gps):0);
  if(end>60000)return null;
  const u=new Uint8Array(end),v=new DataView(u.buffer);
  u.set(m.le?[0x49,0x49]:[0x4D,0x4D]);v.setUint16(2,42,m.le);v.setUint32(4,8,m.le);
  const put=(at,l)=>{
    l=[...l].sort((a,b)=>a.tag-b.tag);let x=at+size(l);v.setUint16(at,l.length,m.le);
    l.forEach((e,k)=>{const o=at+2+k*12;v.setUint16(o,e.tag,m.le);v.setUint16(o+2,e.type,m.le);v.setUint32(o+4,e.count,m.le);
      if(e.data.length<=4)u.set(e.data,o+8);else{v.setUint32(o+8,x,m.le);u.set(e.data,x);x+=pad(e.data.length);}});
  };
  put(a0,top.map(e=>e.tag===0x8769?num(e.tag,aS):e.tag===0x8825?num(e.tag,aG):e));
  if(m.sub.length)put(aS,m.sub);if(m.gps.length)put(aG,m.gps);
  const seg=new Uint8Array(4+6+end);seg.set([0xFF,0xE1,(end+8)>>8,(end+8)&255,0x45,0x78,0x69,0x66,0,0]);seg.set(u,10);
  return seg;
}
function jpegExif(u){
  let i=2;
  while(i+10<u.length&&u[i]===0xFF){
    const mk=u[i+1],len=(u[i+2]<<8)|u[i+3];
    if(mk===0xE1&&u[i+4]===0x45&&u[i+5]===0x78&&u[i+6]===0x69&&u[i+7]===0x66)return u.subarray(i+10,Math.min(u.length,i+2+len));
    if(mk===0xDA||len<2)break;
    i+=2+len;
  }
  return null;
}
// HEIC keeps its Exif block as an "item": find its number in iinf, then where it sits in iloc
function heicExif(u){
  const v=new DataView(u.buffer,u.byteOffset,u.byteLength),str=o=>String.fromCharCode(u[o],u[o+1],u[o+2],u[o+3]);
  const boxes=(a,b)=>{const l=[];for(let o=a;o+8<=b;){let n=v.getUint32(o),h=8;if(n===1){n=Number(v.getBigUint64(o+8));h=16;}if(n===0)n=b-o;if(n<h||o+n>b)break;l.push({t:str(o+4),a:o+h,b:o+n});o+=n;}return l;};
  const meta=boxes(0,u.length).find(x=>x.t==='meta');if(!meta)return null;
  const kids=boxes(meta.a+4,meta.b),iinf=kids.find(x=>x.t==='iinf'),iloc=kids.find(x=>x.t==='iloc');if(!iinf||!iloc)return null;
  let id=-1;
  for(const e of boxes(iinf.a+(u[iinf.a]?8:6),iinf.b)){
    if(e.t!=='infe')continue;const ver=u[e.a];if(ver<2)continue;
    const n=ver===2?v.getUint16(e.a+4):v.getUint32(e.a+4),ty=str(e.a+4+(ver===2?2:4)+2);
    if(ty==='Exif'){id=n;break;}
  }
  if(id<0)return null;
  const ver=u[iloc.a],s=u[iloc.a+4],s2=u[iloc.a+5],oS=s>>4,lS=s&15,bS=s2>>4,iS=ver?s2&15:0;
  let p=iloc.a+6;const rd=n=>{let r=0;for(let k=0;k<n;k++)r=r*256+u[p++];return r;};
  for(let n=rd(ver<2?2:4);n>0&&p<iloc.b;n--){
    const item=rd(ver<2?2:4),how=ver?rd(2)&15:0;rd(2);const base=rd(bS),ex=rd(2);
    for(let k=0;k<ex;k++){
      rd(iS);const off=rd(oS),len=rd(lS);
      if(item===id&&how===0){const at=base+off;if(at+len>u.length||len<12)return null;return u.subarray(at+4+v.getUint32(at),at+len);}
    }
  }
  return null;
}
async function photoMeta(file){
  try{
    const u=new Uint8Array(await file.arrayBuffer());
    const t=isJpegBytes(u)?jpegExif(u):isHeicFile(file)?heicExif(u):null;
    const m=t&&exifPick(t);return m?exifBuild(m):null;
  }catch(e){return null;}      // odd metadata must never stop the picture itself
}
// Put the block right after the JPEG start marker. Other formats are returned as they are.
function withMeta(blob,seg){return seg&&blob.type==='image/jpeg'?new Blob([blob.slice(0,2),seg,blob.slice(2)],{type:'image/jpeg'}):blob;}
