// ════════════════════════════════════════════════
//  11. Office 取圖 — extract embedded images from Office docs
//  .docx/.pptx/.xlsx = clean zip extraction; .doc/.ppt/.xls = rebuild the OLE streams, then find images in them
// ════════════════════════════════════════════════
let ofItems=[];   // {id,src,name,blob,thumbUrl,w,h,ok,converted,best,ext}
let ofSrcs=[];    // one per Office file: {id,name,size,base,note} — base is unique, so output names never collide
let ofQueue=Promise.resolve();   // files dropped while others are still being read wait their turn
const ofDZ=document.getElementById('ofDZ'),ofFI=document.getElementById('ofFI'),ofGrid=document.getElementById('ofGrid');
const OF_ZIP_EXT=/\.(docx|pptx|xlsx|docm|pptm|xlsm|dotx|potx|ppsx)$/i, OF_BIN_EXT=/\.(doc|ppt|xls|pps|dot)$/i;
const ofUID=()=>'of'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);

ofDZ.onclick=()=>ofFI.click();
ofFI.onchange=e=>{ofHandle([...e.target.files]);ofFI.value='';};
ofDZ.ondragover=e=>{e.preventDefault();ofDZ.classList.add('dragover');};
ofDZ.ondragleave=()=>ofDZ.classList.remove('dragover');
ofDZ.ondrop=e=>{e.preventDefault();ofDZ.classList.remove('dragover');ofHandle([...e.dataTransfer.files]);};

function ofHandle(files){return ofQueue=ofQueue.then(()=>ofRead(files)).catch(e=>console.warn('[Office]',e));}
async function ofRead(files){
  // Word keeps a hidden "~$…" lock file next to an open document; dropping a whole folder selection brings those along
  const real=files.filter(f=>!/^~\$/.test(f.name));
  const valid=real.filter(f=>OF_ZIP_EXT.test(f.name)||OF_BIN_EXT.test(f.name));
  const skipped=real.length-valid.length;
  if(skipped)toast(`略過 ${skipped} 個不是 Word / PowerPoint / Excel 的檔案`,true);
  const todo=valid.filter(f=>!ofSrcs.some(s=>s.name===f.name&&s.size===f.size&&s.time===f.lastModified));
  if(!todo.length)return;
  ofDZ.style.display='none';addBar('ofGrid',true,()=>ofFI.click());
  const n0=ofItems.length,used=new Set(ofSrcs.map(s=>s.base.toLowerCase())),failed=[],empty=[];
  let k=0;
  for(const f of todo){
    k++;ofGrid.innerHTML=`<div class="of-loading">讀取中 ${k} / ${todo.length}：${escHtml(f.name)}</div>`;await tick();
    const src={id:ofUID(),name:f.name,size:f.size,time:f.lastModified,base:uniqueName(used,f.name.replace(/\.[^.]+$/,'')+'.x').replace(/\.x$/,''),note:''};
    ofSrcs.push(src);
    const before=ofItems.length;
    try{
      const best=!OF_ZIP_EXT.test(f.name);
      const raws=best?await ofCarve(f):await ofFromZip(f);
      for(const r of raws)await ofAddImage(r,src,best);
      if(ofItems.length===before){src.note='裡面沒有圖片';empty.push(f.name);}
    }catch(err){src.note='讀不出來，檔案可能損壞或有密碼';failed.push(f.name);}
  }
  ofRender();ofUI();
  const got=ofItems.length-n0;
  toast(`讀完 ${todo.length} 份檔案，找到 ${got} 張圖`+(empty.length?`\n${empty.length} 份沒有圖片：${nameList(empty)}`:'')+(failed.length?`\n${failed.length} 份讀不出來：${nameList(failed)}`:''),failed.length>0);
}

// ── clean extraction from OOXML zip (word/ppt/xl media) ──
async function ofFromZip(file){
  const zip=await JSZip.loadAsync(await file.arrayBuffer());
  const paths=Object.keys(zip.files).filter(p=>/(word|ppt|xl)\/media\/[^\/]+\.(png|jpe?g|jfif|gif|bmp|webp|emf|wmf|tiff?)$/i.test(p))
    .sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));   // image2 before image10
  const out=[];
  for(const p of paths){
    const bytes=await zip.files[p].async('uint8array');
    out.push({bytes,ext:((p.match(/\.([a-z0-9]+)$/i)||[])[1]||'').toLowerCase()});
  }
  return out;
}

// ── old binary Office (.doc/.ppt/.xls) ──
// These are OLE containers: the file is cut into sectors whose order is kept in a table, so a photo is
// normally NOT one continuous run of bytes. Put each stream back together first, then look for images.
function ofOleStreams(d){
  const v=new DataView(d.buffer,d.byteOffset,d.byteLength);
  if(d.length<512||v.getUint32(0)!==0xD0CF11E0)return null;
  const ss=1<<v.getUint16(30,true),ms=1<<v.getUint16(32,true),per=ss/4,END=0xFFFFFFFA;
  const off=n=>(n+1)*ss,maxSec=Math.ceil(d.length/ss);
  const fatSecs=[];
  for(let i=0;i<109;i++){const n=v.getUint32(76+i*4,true);if(n<END)fatSecs.push(n);}
  for(let dif=v.getUint32(68,true),g=0;dif<END&&off(dif)+ss<=d.length&&g<maxSec;g++){
    for(let i=0;i<per-1;i++){const n=v.getUint32(off(dif)+i*4,true);if(n<END)fatSecs.push(n);}
    dif=v.getUint32(off(dif)+(per-1)*4,true);
  }
  const fat=new Uint32Array(fatSecs.length*per).fill(0xFFFFFFFF);
  fatSecs.forEach((n,k)=>{if(off(n)+ss<=d.length)for(let i=0;i<per;i++)fat[k*per+i]=v.getUint32(off(n)+i*4,true);});
  const chain=(n,size)=>{const parts=[];let got=0;for(let g=0;n<END&&g<=maxSec&&got<size;g++){const o=off(n);if(o>=d.length)break;const p=d.subarray(o,Math.min(o+ss,d.length));parts.push(p);got+=p.length;n=fat[n]??0xFFFFFFFE;}
    const out=new Uint8Array(Math.min(got,size));let w=0;for(const p of parts){const q=p.subarray(0,out.length-w);out.set(q,w);w+=q.length;}return out;};
  const dir=chain(v.getUint32(48,true),d.length),dv=new DataView(dir.buffer);
  const cutoff=v.getUint32(56,true),mfb=chain(v.getUint32(60,true),d.length),mv=new DataView(mfb.buffer);
  let mini=null;const out=[];
  for(let e=0;e+128<=dir.length;e+=128){
    const type=dir[e+66],nl=dv.getUint16(e+64,true);let name='';for(let i=0;i<nl-2&&i<62;i+=2)name+=String.fromCharCode(dv.getUint16(e+i,true));
    const start=dv.getUint32(e+116,true),size=dv.getUint32(e+120,true);
    if(type===5)mini=chain(start,size);
    else if(type===2&&size>0){
      if(size>=cutoff)out.push({name,data:chain(start,size)});
      else if(mini){const b=new Uint8Array(size);let w=0,n=start;while(n<END&&w<size){const p=mini.subarray(n*ms,Math.min(n*ms+ms,n*ms+size-w));b.set(p,w);w+=ms;n=n*4+4<=mfb.length?mv.getUint32(n*4,true):0xFFFFFFFE;}out.push({name,data:b});}
    }
  }
  return out;
}
// Excel cuts its drawing data into records of about 8 KB, each with a 4-byte header: join them back
function ofXlsDrawings(d){
  const v=new DataView(d.buffer,d.byteOffset,d.byteLength),parts=[];let on=false,len=0;
  for(let i=0;i+4<=d.length;){
    const id=v.getUint16(i,true),n=v.getUint16(i+2,true);
    if(id===0xEB)on=true;else if(id!==0x3C)on=false;          // MSODRAWINGGROUP / CONTINUE
    if(on){const p=d.subarray(i+4,Math.min(i+4+n,d.length));parts.push(p);len+=p.length;}
    i+=4+n;
  }
  const out=new Uint8Array(len);let w=0;for(const p of parts){out.set(p,w);w+=p.length;}return out;
}
// End offset of the JPEG starting at i. Walks the segments, so a thumbnail inside EXIF isn't mistaken for the end.
function ofJpegEnd(d,i){
  let p=i+2;const n=d.length;
  while(p+4<=n){
    if(d[p]!==0xFF)return -1;
    while(p<n&&d[p+1]===0xFF)p++;
    const m=d[p+1];
    if(m===0xD9)return p+2;
    if(m===0x01||(m>=0xD0&&m<=0xD8)){p+=2;continue;}
    p+=2+((d[p+2]<<8)|d[p+3]);
    if(m===0xDA){while(p+1<n&&!(d[p]===0xFF&&d[p+1]!==0&&!(d[p+1]>=0xD0&&d[p+1]<=0xD7)))p++;}
  }
  return -1;
}
function ofPngEnd(d,i){
  const v=new DataView(d.buffer,d.byteOffset,d.byteLength);let p=i+8;
  while(p+12<=d.length){const n=v.getUint32(p),t=v.getUint32(p+4);p+=12+n;if(t===0x49454E44)return p<=d.length?p:-1;}
  return -1;
}
function ofScan(d,out){
  for(let i=0;i<d.length-8;i++){
    let end=-1,ext='';
    if(d[i]===0xFF&&d[i+1]===0xD8&&d[i+2]===0xFF){end=ofJpegEnd(d,i);ext='jpg';}
    else if(d[i]===0x89&&d[i+1]===0x50&&d[i+2]===0x4E&&d[i+3]===0x47&&d[i+4]===0x0D){end=ofPngEnd(d,i);ext='png';}
    if(end>i+200){out.push({bytes:d.slice(i,end),ext});i=end-1;}
  }
}
async function ofCarve(file){
  const d=new Uint8Array(await file.arrayBuffer()),out=[];
  let streams=null;try{streams=ofOleStreams(d);}catch(e){console.warn('[Office]',e);}
  if(streams)for(const st of streams)ofScan(/^(Workbook|Book)$/i.test(st.name)?ofXlsDrawings(st.data):st.data,out);
  if(!out.length)ofScan(d,out);          // not an OLE file, or nothing found: scan the raw bytes
  const seen=new Set();                  // the same picture can sit in more than one stream
  return out.filter(r=>{let h=r.bytes.length;for(let i=0;i<r.bytes.length;i+=Math.max(1,r.bytes.length>>8))h=(h*31+r.bytes[i])|0;const k=r.bytes.length+':'+h;return seen.has(k)?false:seen.add(k);});
}

async function ofAddImage(raw,src,best){
  const ext=raw.ext,isJpg=/^(jpe?g|jfif)$/.test(ext),rawBlob=new Blob([raw.bytes]);
  const no=String(ofItems.filter(x=>x.src===src.id).length+1).padStart(2,'0'),base=src.base;
  if(/^(png|jpe?g|jfif|gif|bmp|webp)$/i.test(ext)){
    try{
      const img=await loadImg(rawBlob);
      if(best&&(img.naturalWidth<48||img.naturalHeight<48))return;   // drop tiny carve junk (icons)
      let blob,converted;
      if(isJpg){blob=rawBlob;converted=false;}
      else{const cv=imgToCanvas(img,img.naturalWidth,img.naturalHeight,'image/jpeg');blob=await toBlobSafe(cv,'image/jpeg',0.92);converted=true;}
      ofItems.push({id:ofUID(),src:src.id,name:`${base}_${no}.jpg`,blob,thumbUrl:URL.createObjectURL(blob),w:img.naturalWidth,h:img.naturalHeight,ok:true,converted,best});
      return;
    }catch(e){if(best)return;}   // carve false-positive → skip; zip decode-fail → list as unsupported below
  }
  ofItems.push({id:ofUID(),src:src.id,name:`${base}_${no}.${ext||'bin'}`,blob:rawBlob,thumbUrl:null,ok:false,ext,best});
}

const ofCard=it=>`<div class="of-card">
    <div class="of-thumb">${it.thumbUrl?`<img src="${it.thumbUrl}" alt="">`:`<div class="of-noimg"><span>無法轉換</span><small>${escHtml((it.ext||'').toUpperCase())}${/^(emf|wmf)$/.test(it.ext||'')?' 向量圖':' 格式'}</small></div>`}</div>
    <div class="of-meta">${it.ok?`${it.w}×${it.h} · ${it.converted?'轉 JPG':'原 JPG'}`:'瀏覽器無法轉'}${it.best?' · 盡力擷取':''}</div>
    <button class="btn btn-s of-dl" onclick="ofDownload('${it.id}')"><i data-lucide="download" style="width:12px;height:12px;"></i> ${it.ok?'下載 JPG':'下載原檔'}</button>
  </div>`;
function ofRender(){
  if(!ofItems.length&&!ofSrcs.length){ofGrid.innerHTML='';return;}
  if(!ofItems.length)ofDZ.style.display='flex';
  const note=ofItems.some(x=>x.best)?'<div class="of-note">舊格式（.doc/.ppt/.xls）是盡力擷取，張數可能不完整。請核對一下，有缺的話在 Office 另存為 .docx/.pptx/.xlsx 再試。</div>':'';
  ofGrid.innerHTML=note+ofSrcs.map(s=>{
    const its=ofItems.filter(x=>x.src===s.id),ok=its.filter(x=>x.ok).length;
    return `<div class="of-src${its.length?'':' none'}"><span class="of-src-nm" title="${escHtml(s.name)}">${escHtml(s.name)}</span><span class="of-src-n">${its.length?`${its.length} 張`:escHtml(s.note||'沒有圖片')}</span>${ok&&ofSrcs.length>1?`<button onclick="ofZipOne('${s.id}')">下載這份</button>`:''}<button onclick="ofRm('${s.id}')">移除</button></div>`+its.map(ofCard).join('');
  }).join('');
  if(typeof lucide!=='undefined')try{lucide.createIcons();}catch(e){}
}
function ofRm(id){
  ofItems.filter(x=>x.src===id).forEach(it=>it.thumbUrl&&URL.revokeObjectURL(it.thumbUrl));
  ofItems=ofItems.filter(x=>x.src!==id);ofSrcs=ofSrcs.filter(x=>x.id!==id);
  if(!ofSrcs.length)ofDZ.style.display='flex';
  ofRender();ofUI();
}
// Several files → one folder per file inside the ZIP; a single file stays flat
async function ofMakeZip(items,zipName){
  const zip=new JSZip(),many=new Set(items.map(x=>x.src)).size>1;
  items.forEach(it=>zip.file((many?ofSrcs.find(s=>s.id===it.src).base+'/':'')+it.name,it.blob));
  dlBlob(await zip.generateAsync({type:'blob'}),zipName);
}
async function ofZipOne(id){
  const ok=ofItems.filter(x=>x.ok&&x.src===id),s=ofSrcs.find(x=>x.id===id);if(!ok.length||!s)return;
  await ofMakeZip(ok,`${s.base}_圖片.zip`);toast(`已下載「${s.name}」的 ${ok.length} 張圖`);
}

function ofDownload(id){const it=ofItems.find(x=>x.id===id);if(it)dlBlob(it.blob,it.name);}

document.getElementById('ofAll').onclick=async()=>{
  const ok=ofItems.filter(x=>x.ok);
  if(!ok.length){toast('沒有可下載的圖片',true);return;}
  for(const it of ok){dlBlob(it.blob,it.name);await new Promise(r=>setTimeout(r,180));}   // spaced so the browser doesn't block the batch
  toast(`已下載 ${ok.length} 張 JPG`);
};
document.getElementById('ofZip').onclick=async()=>{
  const ok=ofItems.filter(x=>x.ok);
  if(!ok.length){toast('沒有可打包的圖片',true);return;}
  await ofMakeZip(ok,`office_images_${Date.now()}.zip`);
  const no=ofItems.length-ok.length;
  const nf=new Set(ok.map(x=>x.src)).size;
  toast(`已打包 ${nf>1?`${nf} 份檔案、共 `:''}${ok.length} 張圖片`+(no?`（另有 ${no} 個無法轉成 JPG，沒放進 ZIP，可個別下載原檔）`:''));
  if(typeof showChain==='function')showChain('officeimg');
};
document.getElementById('ofClr').onclick=ofClear;
function ofClear(){ofItems.forEach(it=>it.thumbUrl&&URL.revokeObjectURL(it.thumbUrl));ofItems=[];ofSrcs=[];ofGrid.innerHTML='';ofDZ.style.display='flex';ofUI();}
function ofUI(){const anyOk=ofItems.some(x=>x.ok);document.getElementById('ofAll').disabled=!anyOk;document.getElementById('ofZip').disabled=!anyOk;document.getElementById('ofClr').disabled=!ofSrcs.length;addBar('ofGrid',ofItems.length>0,()=>ofFI.click());}
