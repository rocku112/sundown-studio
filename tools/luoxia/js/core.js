// SD_VENDOR lets pages in subfolders (e.g. /en/) point at the shared vendor/ dir one level up.
window.SD_VENDOR = window.SD_VENDOR || 'vendor/';
pdfjsLib.GlobalWorkerOptions.workerSrc = SD_VENDOR + 'pdf.worker.min.js';


// ─── Helper: set lucide icon on a button (works after lucide replaces <i> with <svg>) ──
function setSbIcon(btn, iconName) {
  btn.innerHTML = `<i data-lucide="${iconName}" style="width:15px;height:15px;"></i>`;
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

// ─── Sidebar toggle ────────────────────────────────────────────────────────────
function toggleSidebar() {
  const isMobile = window.matchMedia('(max-width:900px)').matches;
  const btn = document.getElementById('sbToggleBtn');
  if (!btn) return;
  if (isMobile) {
    const sb = document.querySelector('.tab-panel.active .sidebar');
    if (!sb) return;
    const open = sb.classList.toggle('sb-open');
    setSbIcon(btn, open ? 'panel-right-close' : 'panel-right-open');
    btn.classList.toggle('sb-closed', !open);
  } else {
    const hidden = !!document.querySelector('.sidebar.sb-hidden');
    document.querySelectorAll('.sidebar').forEach(sb =>
      hidden ? sb.classList.remove('sb-hidden') : sb.classList.add('sb-hidden'));
    const nowHidden = !hidden;
    setSbIcon(btn, nowHidden ? 'panel-right-open' : 'panel-right-close');
    btn.classList.toggle('sb-closed', nowHidden);
    localStorage.setItem('sbPref', nowHidden ? 'hide' : 'show');
  }
}

// ─── Shared ────────────────────────────────────────────────────────────────────
function switchTab(name) {
  const valid = ['pdf','heic','compress','resize','pdfops','pdfcmp','pdfmix','pageman','pdfwm','pdfann','officeimg'];
  if (!valid.includes(name)) return;
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('panel-' + name).classList.add('active');
  document.querySelector(`.tab-btn[data-tab="${name}"]`).classList.add('active');
  history.replaceState(null, '', '#' + name);
  // the per-tool SEO heading only fits the tool it was written for
  const seo = document.querySelector('.sd-seo');
  if (seo) seo.style.display = (window.SD_TOOL && window.SD_TOOL !== name) ? 'none' : '';
  if (typeof fitLayout === 'function') fitLayout();
  // close mobile sidebar when switching tabs
  if (window.matchMedia('(max-width:900px)').matches) {
    document.querySelectorAll('.sidebar').forEach(sb => sb.classList.remove('sb-open'));
    const btn = document.getElementById('sbToggleBtn');
    if (btn) {
      setSbIcon(btn, 'panel-right-open');
      btn.classList.add('sb-closed');
    }
  }
}
let _tt;
// Errors stay longer, and several errors in a row stack up instead of replacing each other.
function toast(msg, err=false) {
  const el=document.getElementById('toast');
  if (err && el.classList.contains('err') && el.classList.contains('show')) {
    const lines=el.textContent.split('\n').filter(l=>l!==msg);
    msg=[...lines.slice(-3),msg].join('\n');
  }
  el.textContent=msg; el.className=err?'err show':'show';
  clearTimeout(_tt); _tt=setTimeout(()=>el.className='',err?7000:3500);
}
function escHtml(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function fmtSz(b) { return b<1024?b+' B':b<1048576?(b/1024).toFixed(1)+' KB':(b/1048576).toFixed(1)+' MB'; }
function tick()    { return new Promise(r=>setTimeout(r,0)); }
function dlBlob(blob,name) {
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=name;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(url);a.remove();},1000);
}
// Accept full-width digits and the separators a Chinese IME produces: １－３，５、７～９
function normRange(str){
  return String(str||'').replace(/[０-９]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xFEE0))
    .replace(/[，、；;]/g,',').replace(/[－–—~～〜至到]/g,'-').replace(/[\s　頁]/g,'');
}
// '1-3,5' → [{f:1,t:3},{f:5,t:5}] clamped to 1..total (1-based, inclusive); bad parts are dropped
function parseRanges(str,total){
  const out=[];
  normRange(str).split(',').forEach(s=>{
    const m=s.match(/^(\d+)(?:-(\d+))?$/);if(!m)return;
    let f=+m[1],t=m[2]?+m[2]:f;if(t<f)[f,t]=[t,f];
    f=Math.max(1,f);t=Math.min(total,t);if(f<=t)out.push({f,t});
  });
  return out;
}
function parsePageRange(str,total) {
  const p=new Set();
  parseRanges(str,total).forEach(({f,t})=>{for(let i=f;i<=t;i++)p.add(i);});
  return [...p].sort((a,b)=>a-b);
}
// Two outputs that end up with the same name must not overwrite each other inside one ZIP
function uniqueName(used,name){
  const m=name.match(/^(.*?)(\.[^.]*)?$/),base=m[1],e=m[2]||'';let out=name;
  for(let n=2;used.has(out.toLowerCase());n++)out=`${base} (${n})${e}`;
  used.add(out.toLowerCase());return out;
}
function nameList(a){return a.slice(0,3).join('、')+(a.length>3?` 等 ${a.length} 個`:'');}

// ── file picking ──
const isPdfFile=f=>/\.pdf$/i.test(f.name)||f.type==='application/pdf';
const isHeicFile=f=>/\.(heic|heif)$/i.test(f.name)||/^image\/hei[cf]/.test(f.type);
const isImgFile=f=>(/^image\//.test(f.type)||/\.(jpe?g|jfif|png|webp|gif|bmp|avif)$/i.test(f.name))&&!isHeicFile(f);
function pickFiles(files,test,what){
  const all=[...files],ok=all.filter(test),bad=all.filter(f=>!test(f));
  if(bad.some(isHeicFile))toast('HEIC 照片請先用「HEIC → JPG」轉檔再加進來',true);
  const other=bad.filter(f=>!isHeicFile(f));
  if(other.length)toast(`略過 ${other.length} 個不是${what}的檔案：${nameList(other.map(f=>f.name))}`,true);
  return ok;
}
// "keep adding files" bar shown under a list once the big drop zone is hidden
function addBar(gridId,show,pick){
  const grid=document.getElementById(gridId);if(!grid)return;
  let bar=document.getElementById(gridId+'Add');
  if(!bar){
    if(!show)return;
    bar=document.createElement('button');bar.type='button';bar.id=gridId+'Add';bar.className='add-bar';
    bar.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> 繼續加檔案<span>也可以直接拖進來</span>';
    bar.onclick=pick;grid.parentNode.insertBefore(bar,grid);
  }
  bar.style.display=show?'flex':'none';
}

// ── PDF opening ──
// cMaps / standard fonts are needed for PDFs that reference Chinese fonts without embedding them;
// without them those pages render blank.
function openPdf(data){
  const abs=p=>new URL(SD_VENDOR+p,document.baseURI).href;
  return pdfjsLib.getDocument({data,cMapUrl:abs('cmaps/'),cMapPacked:true,standardFontDataUrl:abs('standard_fonts/')}).promise;
}
function pdfErrMsg(e,name){
  const m=String(e&&e.message||e||'');
  if((e&&e.name==='PasswordException')||/password/i.test(m))return `「${name}」有密碼保護，打不開。請先另存一份沒有密碼的 PDF`;
  if(/encrypt/i.test(m))return `「${name}」有加密保護（限制編輯），這個功能沒辦法處理，請改用未加密的版本`;
  if((e&&e.name==='InvalidPDFException')||/Invalid PDF|structure/i.test(m))return `「${name}」檔案損壞或不是 PDF，打不開`;
  return `「${name}」讀取失敗：${m||'原因不明'}`;
}
// pdf-lib can't edit encrypted files. Look for the trailer's /Encrypt entry so we can say so up front.
function isEncryptedPdf(ab){
  const u=new Uint8Array(ab),k=[47,69,110,99,114,121,112,116];   // "/Encrypt"
  outer:for(let i=u.length-9;i>=0;i--){if(u[i]!==47)continue;for(let j=1;j<8;j++)if(u[i+j]!==k[j])continue outer;const c=u[i+8];if(c===32||c===10||c===13||c===60||(c>=48&&c<=57))return true;}
  return false;
}
async function openEditablePdf(file){
  const ab=await file.arrayBuffer();
  const enc=isEncryptedPdf(ab);           // check before pdf.js takes the buffer over
  const doc=await openPdf(ab);
  if(enc){try{doc.destroy();}catch(e){}throw new Error('encrypted');}
  return doc;
}
// Visible area of a pdf-lib page (CropBox ∩ MediaBox) — the box pdf.js and viewers show
function visBox(page){
  const m=page.getMediaBox(),c=page.getCropBox();
  const x=Math.max(m.x,c.x),y=Math.max(m.y,c.y),r=Math.min(m.x+m.width,c.x+c.width),t=Math.min(m.y+m.height,c.y+c.height);
  return (r>x&&t>y)?{x,y,width:r-x,height:t-y}:m;
}

// ── canvas helpers ──
const _iOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1);
const CV_SIDE=16000,CV_AREA=_iOS?16e6:200e6;     // stay under browser canvas limits (over them the output is blank)
function fitScale(w,h){return Math.min(1,CV_SIDE/w,CV_SIDE/h,Math.sqrt(CV_AREA/(w*h)));}
async function toBlobSafe(cv,mime,q){
  const b=await new Promise(r=>cv.toBlob(r,mime,q));
  if(!b)throw new Error('圖片太大，瀏覽器無法輸出，請調低解析度');
  return b;
}
async function renderPage(pg,scale){
  let vp=pg.getViewport({scale});const k=fitScale(vp.width,vp.height);if(k<1)vp=pg.getViewport({scale:scale*k});
  const cv=document.createElement('canvas');cv.width=Math.max(1,Math.floor(vp.width+.01));cv.height=Math.max(1,Math.floor(vp.height+.01));
  await pg.render({canvasContext:cv.getContext('2d'),viewport:vp}).promise;return cv;
}
async function loadImg(file) {
  return new Promise((res,rej)=>{const img=new Image(),url=URL.createObjectURL(file);img.onload=()=>{URL.revokeObjectURL(url);res(img);};img.onerror=()=>{URL.revokeObjectURL(url);rej(new Error('圖片讀不出來，可能損壞或格式不支援'));};img.src=url;});
}
function imgToCanvas(img,w,h,mime) {
  const cv=document.createElement('canvas'); cv.width=w; cv.height=h;
  const ctx=cv.getContext('2d');
  if(mime==='image/jpeg'){ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);}
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(img,0,0,w,h); return cv;
}
function ext(mime,orig) {
  if(mime==='image/jpeg') return '.jpg';
  if(mime==='image/png')  return '.png';
  if(mime==='image/webp') return '.webp';
  const m=orig.match(/\.[^.]+$/); return m?m[0]:'.jpg';
}
// Browsers can only write JPG / PNG / WebP. "Keep format" on GIF, BMP… becomes PNG (with a .png name).
function outMime(want,srcType){const m=want==='keep'?(srcType||'image/jpeg'):want;return /^image\/(jpeg|png|webp)$/.test(m)?m:(m==='image/jpg'?'image/jpeg':'image/png');}

// ════════════════════════════════════════════════
//  1. PDF → JPG
// ════════════════════════════════════════════════
const pS={files:[],conv:false,done:0,imgs:0};
const pdfDZ=document.getElementById('pdfDZ'),pdfFI=document.getElementById('pdfFI'),pdfGrid=document.getElementById('pdfGrid');
const pdfCvt=document.getElementById('pdfCvt'),pdfClr=document.getElementById('pdfClr');

document.getElementById('pdfDpi').oninput=()=>document.getElementById('pdfDpiV').textContent=document.getElementById('pdfDpi').value;
document.getElementById('pdfQual').oninput=()=>document.getElementById('pdfQualV').textContent=document.getElementById('pdfQual').value;
document.getElementById('pdfGap').oninput=()=>{document.getElementById('pdfGapV').textContent=document.getElementById('pdfGap').value+'px';pdfMP();};
document.getElementById('pdfPM').onchange=()=>document.getElementById('pdfRR').style.display=document.getElementById('pdfPM').value==='range'?'flex':'none';
document.getElementById('pdfMT').onchange=()=>{const c=document.getElementById('pdfMT').checked;const o=document.getElementById('pdfMO');o.style.opacity=c?'1':'.35';o.style.pointerEvents=c?'auto':'none';pdfMP();};
document.getElementById('pdfMC').onchange=pdfMP;
document.getElementById('pdfML').onchange=pdfMP;

function pdfMP() {
  const preview=document.getElementById('pdfMP'),n=+document.getElementById('pdfMC').value,layout=document.getElementById('pdfML').value,en=document.getElementById('pdfMT').checked;
  let cols=layout==='horizontal'?n:layout==='vertical'?1:Math.ceil(Math.sqrt(n));
  let rows=layout==='horizontal'?1:layout==='vertical'?n:Math.ceil(n/cols);
  const cw=layout==='vertical'?34:Math.max(20,Math.floor(140/cols)),ch=Math.round(cw*1.414);
  const cells=Array.from({length:n},(_,i)=>`<div class="merge-cell" style="width:${cw}px;height:${ch}px;">p${i+1}</div>`).join('');
  let ws='display:flex;gap:3px;';ws+=layout==='horizontal'?'flex-direction:row;align-items:center;':layout==='vertical'?'flex-direction:column;align-items:center;':`flex-direction:row;flex-wrap:wrap;width:${cols*(cw+3)}px;justify-content:center;`;
  let rw=layout==='horizontal'?cw*n+3*(n-1):layout==='vertical'?cw:cw*cols+3*(cols-1),rh=layout==='horizontal'?ch:layout==='vertical'?ch*n+3*(n-1):ch*rows+3*(rows-1);
  const sc=Math.min(1,110/rw);rw=Math.round(rw*sc);rh=Math.round(rh*sc);
  preview.innerHTML=`<div class="merge-cells" style="${ws}">${cells}</div><div class="merge-arrow">↓</div><div class="merge-res" style="width:${rw}px;height:${rh}px;font-size:${Math.max(8,Math.min(10,rh/3))}px;">1 JPG</div><div class="merge-desc">${en?`每${n}頁合成一張（${['橫排','直排','格狀'][['horizontal','vertical','grid'].indexOf(layout)]}）`:'停用 — 每頁單獨輸出'}</div>`;
}
pdfMP();

pdfDZ.onclick=()=>pdfFI.click();
pdfFI.onchange=e=>{pdfHF(pickFiles(e.target.files,isPdfFile,' PDF '));pdfFI.value='';};
pdfDZ.ondragover=e=>{e.preventDefault();pdfDZ.classList.add('dragover');};
pdfDZ.ondragleave=()=>pdfDZ.classList.remove('dragover');
pdfDZ.ondrop=e=>{e.preventDefault();pdfDZ.classList.remove('dragover');pdfHF(pickFiles(e.dataTransfer.files,isPdfFile,' PDF '));};

async function pdfHF(files){for(const f of files){if(pS.files.find(x=>x.name===f.name&&x.size===f.size))continue;const id='p'+Date.now()+Math.random().toString(36).slice(2);const en={name:f.name,size:f.size,id,pc:0,doc:null};pS.files.push(en);pdfAddCard(en);pdfLoad(f,en);}pdfUI();}
async function pdfLoad(file,en){const card=document.getElementById(en.id),bar=card?.querySelector('.lbar');try{const ab=await file.arrayBuffer(),pdf=await openPdf(ab);en.doc=pdf;en.pc=pdf.numPages;if(bar){bar.style.width='100%';setTimeout(()=>bar.style.display='none',400);}const pg=await pdf.getPage(1),vp=pg.getViewport({scale:.5}),cv=document.createElement('canvas');cv.width=vp.width;cv.height=vp.height;await pg.render({canvasContext:cv.getContext('2d'),viewport:vp}).promise;const prev=card?.querySelector('.prev');if(prev){prev.innerHTML='';const img=document.createElement('img');img.src=cv.toDataURL('image/jpeg',.7);prev.appendChild(img);const pg2=document.createElement('div');pg2.className='pgc';pg2.textContent=pdf.numPages+'頁';prev.appendChild(pg2);}const m=card?.querySelector('.fm');if(m)m.textContent=pdf.numPages+'頁 · '+fmtSz(file.size);pdfSt();}catch(e){if(!en.gone)toast(pdfErrMsg(e,en.name),true);pdfRm(en.id);}}
function pdfAddCard(en){pdfGrid.style.display='grid';const c=document.createElement('div');c.className='fc';c.id=en.id;const _sn=escHtml(en.name);c.innerHTML=`<div class="prev"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#d8d2c8" stroke-width="1.5"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/></svg><div class="lbar" style="width:0%"></div></div><div class="fi"><div class="fn" title="${_sn}">${_sn.replace(/\.pdf$/i,'')}</div><div class="fm">載入中…</div></div><button class="rb" onclick="pdfRm('${en.id}')"><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"10\" height=\"10\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><line x1=\"18\" y1=\"6\" x2=\"6\" y2=\"18\"/><line x1=\"6\" y1=\"6\" x2=\"18\" y2=\"18\"/></svg></button>`;pdfGrid.appendChild(c);const bar=c.querySelector('.lbar');let w=0;const iv=setInterval(()=>{w=Math.min(w+Math.random()*15,85);bar.style.width=w+'%';if(w>=85)clearInterval(iv);},100);}
function pdfRm(id){const en=pS.files.find(f=>f.id===id);if(en){en.gone=true;if(!pS.conv)try{en.doc?.destroy();}catch(e){}}pS.files=pS.files.filter(f=>f.id!==id);document.getElementById(id)?.remove();pdfUI();}

pdfCvt.onclick=async()=>{
  if(pS.conv||!pS.files.length)return;
  const ready=pS.files.filter(f=>f.doc);if(!ready.length){toast('PDF 尚未載入完成',true);return;}
  pS.conv=true;pS.done=0;pS.imgs=0;pdfCvt.disabled=true;pdfClr.disabled=true;
  document.getElementById('pdfPW').style.display='block';
  try{
  const dpi=+document.getElementById('pdfDpi').value,qual=+document.getElementById('pdfQual').value/100,scale=dpi/72;
  const doZip=document.getElementById('pdfZip').checked,mode=document.getElementById('pdfPM').value;
  const doMerge=document.getElementById('pdfMT').checked,mN=+document.getElementById('pdfMC').value,mL=document.getElementById('pdfML').value,mG=+document.getElementById('pdfGap').value,mBG=document.getElementById('pdfBG').value;
  const jobs=ready.map(en=>{let pages=mode==='all'?Array.from({length:en.pc},(_,i)=>i+1):mode==='first'?[1]:parsePageRange(document.getElementById('pdfRI').value,en.pc);return{en,pages};});
  if(!jobs.some(j=>j.pages.length)){toast('頁面範圍沒有對到任何一頁，請檢查範圍（例：1-3,5）',true);document.getElementById('pdfPW').style.display='none';return;}
  let tot=jobs.reduce((s,{pages})=>s+(doMerge?Math.ceil(pages.length/mN):pages.length),0);
  const zip=doZip?new JSZip():null,used=new Set();let out=0,shrunk=false;
  document.querySelectorAll('#pdfGrid .sbadge').forEach(b=>b.remove());

  for(const{en,pages}of jobs){const card=document.getElementById(en.id);const bg=document.createElement('div');bg.className='sbadge working';bg.textContent='轉換中';card?.querySelector('.prev')?.appendChild(bg);const base=en.name.replace(/\.pdf$/i,'');
    if(!doMerge){for(const pn of pages){document.getElementById('pdfPT').textContent=`${en.name} — 第${pn}頁`;const cv=await renderPage(await en.doc.getPage(pn),scale);const blob=await toBlobSafe(cv,'image/jpeg',qual);cv.width=cv.height=0;const fn=uniqueName(used,pages.length===1?`${base}.jpg`:`${base}_p${String(pn).padStart(3,'0')}.jpg`);if(doZip)zip.file(fn,blob);else{dlBlob(blob,fn);await new Promise(r=>setTimeout(r,140));}out++;pS.imgs++;pdfProg(out,tot);await tick();}}
    else{for(let i=0;i<pages.length;i+=mN){const chunk=pages.slice(i,i+mN);document.getElementById('pdfPT').textContent=`${en.name} — 合併第${chunk[0]}–${chunk[chunk.length-1]}頁`;const cvs=[];for(const pn of chunk){cvs.push(await renderPage(await en.doc.getPage(pn),scale));await tick();}
      // cell = largest page in the group, so mixed page sizes never overlap; each page is centred in its cell
      const cw=Math.max(...cvs.map(c=>c.width)),ch=Math.max(...cvs.map(c=>c.height)),cols=mL==='horizontal'?cvs.length:mL==='vertical'?1:Math.ceil(Math.sqrt(cvs.length)),rows=mL==='horizontal'?1:mL==='vertical'?cvs.length:Math.ceil(cvs.length/cols);
      const fw=cols*cw+(cols-1)*mG,fh=rows*ch+(rows-1)*mG,k=fitScale(fw,fh);if(k<1)shrunk=true;
      const mc=document.createElement('canvas');mc.width=Math.max(1,Math.floor(fw*k));mc.height=Math.max(1,Math.floor(fh*k));const ctx=mc.getContext('2d');ctx.imageSmoothingQuality='high';ctx.fillStyle=mBG;ctx.fillRect(0,0,mc.width,mc.height);cvs.forEach((c,j)=>{const x=(j%cols)*(cw+mG)+(cw-c.width)/2,y=Math.floor(j/cols)*(ch+mG)+(ch-c.height)/2;ctx.drawImage(c,x*k,y*k,c.width*k,c.height*k);c.width=c.height=0;});const blob=await toBlobSafe(mc,'image/jpeg',qual);const gi=Math.floor(i/mN)+1;const fn=uniqueName(used,pages.length<=mN?`${base}.jpg`:`${base}_g${String(gi).padStart(3,'0')}_p${chunk[0]}-${chunk[chunk.length-1]}.jpg`);if(doZip)zip.file(fn,blob);else{dlBlob(blob,fn);await new Promise(r=>setTimeout(r,140));}out++;pS.imgs++;pdfProg(out,tot);await tick();}}
    pS.done++;pdfSt();const b=card?.querySelector('.sbadge');if(b){b.className='sbadge done';b.textContent='完成';}}

  if(doZip&&zip){document.getElementById('pdfPT').textContent='打包 ZIP…';const zb=await zip.generateAsync({type:'blob'},m=>pdfProg(Math.round(m.percent),100,true));dlBlob(zb,`converted_${Date.now()}.zip`);}
  document.getElementById('pdfPT').textContent='完成 ✓';toast(`已輸出 ${pS.imgs} 張`+(shrunk?'（拼圖太大，已自動縮小到瀏覽器能輸出的上限）':''));showChain('pdf');
  }catch(e){toast('轉換失敗：'+(e.message||e),true);}
  finally{pS.conv=false;pdfUI();}
};
function pdfProg(d,t,raw=false){const p=raw?d:Math.round(d/t*100);document.getElementById('pdfPF').style.width=p+'%';document.getElementById('pdfPP').textContent=p+'%';document.getElementById('ps4').textContent=pS.imgs;}
pdfClr.onclick=()=>{pS.files.forEach(f=>{f.gone=true;try{f.doc?.destroy();}catch(e){}});pS.files=[];pdfGrid.innerHTML='';pdfGrid.style.display='none';pS.done=0;pS.imgs=0;document.getElementById('pdfPW').style.display='none';document.getElementById('pdfPF').style.width='0%';pdfSt();pdfUI();};
function pdfUI(){const h=pS.files.length>0;pdfCvt.disabled=!h;pdfClr.disabled=!h;pdfDZ.style.display=h?'none':'flex';pdfGrid.style.display=h?'grid':'none';addBar('pdfGrid',h,()=>pdfFI.click());pdfSt();}
function pdfSt(){document.getElementById('ps1').textContent=pS.files.length;document.getElementById('ps2').textContent=pS.files.reduce((s,f)=>s+(f.pc||0),0);document.getElementById('ps3').textContent=pS.done;document.getElementById('ps4').textContent=pS.imgs;}

// ── Folder batch (File System Access API, Chromium): convert every PDF in a picked
//    folder tree to JPG and write the images back into each PDF's own folder (in place) ──
// When the tab is hidden, background tabs throttle setTimeout to >=1s (and eventually freeze
// it), which stalls the batch. So yield WITHOUT a timer while hidden — pdf.js render + file
// writes are worker/IO-driven and aren't visibility-throttled, so the batch keeps running.
const batchYield=()=>document.hidden?Promise.resolve():new Promise(r=>setTimeout(r,0));
async function pdfCollectPdfs(dirHandle){
  const out=[];
  async function walk(dh){
    for await(const e of dh.values()){
      if(e.kind==='directory')await walk(e);
      else if(e.kind==='file'&&/\.pdf$/i.test(e.name))out.push({handle:e,dir:dh,name:e.name});
    }
  }
  await walk(dirHandle);
  return out;
}
async function pdfRenderToJpgs(ab,base,scale,qual){
  const pdf=await openPdf(ab),single=pdf.numPages===1,out=[];
  for(let pn=1;pn<=pdf.numPages;pn++){
    const cv=await renderPage(await pdf.getPage(pn),scale);
    out.push({name:single?`${base}.jpg`:`${base}_p${String(pn).padStart(3,'0')}.jpg`,blob:await toBlobSafe(cv,'image/jpeg',qual)});
    cv.width=cv.height=0;
    await batchYield();
  }
  if(pdf.destroy)pdf.destroy();
  return out;
}
// Never overwrite something that is already in the user's folder: x.jpg → x (2).jpg
async function freeFileName(dir,name){
  const dot=name.lastIndexOf('.'),base=name.slice(0,dot),e=name.slice(dot);
  for(let n=1;n<1000;n++){
    const nm=n===1?name:`${base} (${n})${e}`;
    try{await dir.getFileHandle(nm);}
    catch(err){if(err&&err.name==='NotFoundError')return nm;if(!(err&&err.name==='TypeMismatchError'))throw err;}
  }
  throw new Error('同名檔案太多');
}
async function pdfBatchFolder(){
  if(pS.conv)return;
  if(!window.showDirectoryPicker){toast('此瀏覽器不支援資料夾批次，請改用 Chrome 或 Edge',true);return;}
  let dir;try{dir=await window.showDirectoryPicker({mode:'readwrite'});}catch(e){return;}   // user cancelled
  pS.conv=true;pS.done=0;pS.imgs=0;pdfCvt.disabled=true;pdfClr.disabled=true;
  document.getElementById('pdfBatch').disabled=true;
  document.getElementById('pdfPW').style.display='block';document.getElementById('pdfPT').textContent='掃描資料夾…';
  const failed=[];let renamed=0;
  try{
    const dpi=+document.getElementById('pdfDpi').value,qual=+document.getElementById('pdfQual').value/100,scale=dpi/72;
    const pdfs=await pdfCollectPdfs(dir);
    if(!pdfs.length){toast('這個資料夾（含子資料夾）裡沒有 PDF',true);return;}
    for(let i=0;i<pdfs.length;i++){
      const p=pdfs[i];document.getElementById('pdfPT').textContent=`${p.name}（${i+1}/${pdfs.length}）`;
      try{
        const ab=await (await p.handle.getFile()).arrayBuffer();
        const jpgs=await pdfRenderToJpgs(ab,p.name.replace(/\.pdf$/i,''),scale,qual);
        for(const j of jpgs){
          const nm=await freeFileName(p.dir,j.name);if(nm!==j.name)renamed++;
          const fh=await p.dir.getFileHandle(nm,{create:true});
          const w=await fh.createWritable();await w.write(j.blob);await w.close();
          pS.imgs++;
        }
        pS.done++;
      }catch(e){failed.push(p.name);}
      pdfProg(i+1,pdfs.length);await batchYield();
    }
    toast(`批次完成：${pS.done} 個 PDF，就地輸出 ${pS.imgs} 張 JPG`+(renamed?`（${renamed} 張因為同名檔已存在，改名加上編號）`:'')+(failed.length?`\n${failed.length} 個失敗：${nameList(failed)}`:''),failed.length>0);
  }catch(e){toast('批次失敗：'+(e.message||e),true);}
  finally{pS.conv=false;pdfUI();document.getElementById('pdfBatch').disabled=false;setTimeout(()=>document.getElementById('pdfPW').style.display='none',900);}
}
// only show the batch button where the API exists (Chromium)
if(window.showDirectoryPicker){const _b=document.getElementById('pdfBatch');if(_b)_b.style.display='';}

// ════════════════════════════════════════════════
//  2. HEIC → JPG
// ════════════════════════════════════════════════
// heic2any is 1.3 MB — load it only when a real HEIC shows up
let _heicP=null;
function ensureHeic(){
  if(typeof heic2any!=='undefined')return Promise.resolve(true);
  if(!_heicP)_heicP=new Promise(r=>{const s=document.createElement('script');s.src=SD_VENDOR+'heic2any.min.js';s.onload=()=>r(true);s.onerror=()=>{_heicP=null;s.remove();r(false);};document.head.appendChild(s);});
  return _heicP;
}
let hFiles=[],hConv=false;
const H_EXT=/\.(heic|heif|jfif|jpe|jif)$/i, H_JFIF=/\.(jfif|jpe|jif)$/i;   // JFIF/JPE/JIF are just JPEG in a different extension
const hDZ=document.getElementById('hDZ'),hFI=document.getElementById('hFI'),hCvt=document.getElementById('hCvt'),hAdd=document.getElementById('hAdd'),hClr=document.getElementById('hClr');
document.getElementById('hQual').oninput=()=>document.getElementById('hQualV').textContent=document.getElementById('hQual').value+'%';
hDZ.onclick=()=>hFI.click();hAdd.onclick=()=>hFI.click();
hDZ.ondragover=e=>{e.preventDefault();hDZ.classList.add('dragover');};hDZ.ondragleave=()=>hDZ.classList.remove('dragover');
hDZ.ondrop=e=>{e.preventDefault();hDZ.classList.remove('dragover');hAddF([...e.dataTransfer.files]);};
hFI.onchange=()=>{hAddF([...hFI.files]);hFI.value='';};
function hAddF(fs){const v=fs.filter(f=>H_EXT.test(f.name));const sk=fs.length-v.length;if(sk){hLog(`跳過 ${sk} 個非 HEIC / JFIF 檔案`,'info');toast(`略過 ${sk} 個不是 HEIC / JFIF 的檔案`,true);}if(v.some(isHeicFile))ensureHeic();v.forEach(f=>{if(!hFiles.find(x=>x.file.name===f.name&&x.file.size===f.size))hFiles.push({file:f,name:f.name,status:'pending',blob:null});});hRL();hUB();if(v.length)hLog(`已加入 ${v.length} 個`,'info');}
function hRL(){const el=document.getElementById('hRows');if(!hFiles.length){el.innerHTML='<div style="font-size:13px;color:var(--muted);font-weight:600;text-align:center;padding:10px;">尚未選取任何檔案</div>';return;}el.innerHTML=hFiles.map((f,i)=>`<div class="frow ${f.status}" id="hr${i}"><span class="fidx">${String(i+1).padStart(2,'0')}</span><span class="fname" title="${escHtml(f.name)}">${escHtml(f.name)}</span><span class="fsize">${fmtSz(f.file.size)}</span><span class="fst ${f.status}" id="hs${i}">${hSL(f.status)}</span></div>`).join('');}
function hSL(s){return{pending:'等待中',converting:'⟳ 轉換中',done:'完成',error:'失敗'}[s]||s;}
function hUR(i){const f=hFiles[i],r=document.getElementById('hr'+i),s=document.getElementById('hs'+i);if(!r||!s)return;r.className='frow '+f.status;s.className='fst '+f.status;if(f.status==='converting')s.innerHTML='<span class="spinning">⟳</span> 轉換中';else s.textContent=hSL(f.status);}
hCvt.onclick=async()=>{
  if(hConv||!hFiles.length)return;
  const needsHeic=hFiles.some(f=>f.status!=='done'&&!H_JFIF.test(f.name));   // JFIF needs no library — only block if real HEIC is queued
  if(needsHeic&&!(await ensureHeic())){hLog('HEIC 轉檔元件載入失敗','err');toast('HEIC 轉檔元件載入失敗，請重新整理後再試',true);return;}
  if(hConv)return;
  hConv=true;const quality=+document.getElementById('hQual').value/100,dl=document.querySelector('input[name="hDL"]:checked').value;
  hCvt.disabled=true;hClr.disabled=true;document.getElementById('hPW').style.display='block';document.getElementById('hLog').style.display='block';document.getElementById('hSt').classList.remove('show');
  try{
  let done=0,fail=0,bytes=0;const t0=Date.now(),pending=hFiles.filter(f=>f.status!=='done');
  for(let i=0;i<hFiles.length;i++){const f=hFiles[i];if(f.status==='done')continue;f.status='converting';hUR(i);document.getElementById('hPC').textContent=`${done}/${pending.length}`;
    try{let blob;
      // JFIF is literally a JPEG stream, and phones / LINE sometimes save a JPEG under a .heic name: pass both through untouched.
      const ab=await f.file.arrayBuffer(),u=new Uint8Array(ab,0,Math.min(3,ab.byteLength)),isJpeg=u[0]===0xFF&&u[1]===0xD8&&u[2]===0xFF;
      f.lossless=isJpeg;
      if(isJpeg)blob=new Blob([ab],{type:'image/jpeg'});
      else if(H_JFIF.test(f.name)){
        {const img=await loadImg(f.file);const cv=imgToCanvas(img,img.naturalWidth,img.naturalHeight,'image/jpeg');blob=await new Promise(r=>cv.toBlob(r,'image/jpeg',quality));}
      }else{const b=await heic2any({blob:f.file,toType:'image/jpeg',quality});blob=Array.isArray(b)?b[0]:b;}
      f.blob=blob;f.status='done';bytes+=f.blob.size;done++;hLog(`✓ ${f.name} → ${f.name.replace(H_EXT,'.jpg')} (${fmtSz(f.blob.size)})${f.lossless?' · 無損保留':''}`,'ok');}
    catch(e){f.status='error';fail++;hLog(`${f.name}：轉換失敗，檔案可能損壞或不是 HEIC`,'err');console.warn('[HEIC]',e);}
    hUR(i);const p=done+fail;document.getElementById('hPF').style.width=(p/pending.length*100)+'%';document.getElementById('hPC').textContent=`${p}/${pending.length}`;await tick();}
  const el=((Date.now()-t0)/1000).toFixed(1);hLog(`── 完成 ${done} 成功 · ${fail} 失敗 · ${el}s ──`,'info');
  document.getElementById('hs1').textContent=done;document.getElementById('hs2').textContent=fail;document.getElementById('hs3').textContent=el;document.getElementById('hs4').textContent=fmtSz(bytes);document.getElementById('hSt').classList.add('show');
  if(done>0){if(dl==='zip'){hLog('打包 ZIP…','info');const zip=new JSZip(),used=new Set();hFiles.filter(f=>f.status==='done'&&f.blob).forEach(f=>zip.file(uniqueName(used,f.name.replace(H_EXT,'.jpg')),f.blob));const zb=await zip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:1}});saveAs(zb,`heic2jpg_${Date.now()}.zip`);hLog('⬇ ZIP 完成','ok');}else{for(const f of hFiles.filter(f=>f.status==='done'&&f.blob)){saveAs(f.blob,f.name.replace(H_EXT,'.jpg'));await new Promise(r=>setTimeout(r,200));}}}
  toast(`已轉換 ${done} 張`+(fail?`，${fail} 張失敗（看下方紀錄）`:''),fail>0);if(done)showChain('heic');
  }catch(e){hLog('處理失敗：'+(e.message||e),'err');toast('處理失敗',true);}
  finally{hConv=false;hUB();}
};
hClr.onclick=()=>{hFiles=[];document.getElementById('hLog').innerHTML='';document.getElementById('hLog').style.display='none';document.getElementById('hPW').style.display='none';document.getElementById('hPF').style.width='0%';document.getElementById('hSt').classList.remove('show');hRL();hUB();};
function hUB(){const hp=hFiles.some(f=>f.status!=='done');hCvt.disabled=!hFiles.length||!hp;hClr.disabled=!hFiles.length;}
function hLog(msg,type='info'){const el=document.getElementById('hLog'),s=document.createElement('span');s.className='log-'+type;s.textContent='['+new Date().toLocaleTimeString('zh-TW',{hour12:false})+'] '+msg+'\n';el.appendChild(s);el.scrollTop=el.scrollHeight;}

// ════════════════════════════════════════════════
//  3. 圖片壓縮
// ════════════════════════════════════════════════
const cpS={files:[],conv:false,done:0,savedBytes:0};
const cpDZ=document.getElementById('cpDZ'),cpFI=document.getElementById('cpFI'),cpGrid=document.getElementById('cpGrid'),cpCvt=document.getElementById('cpCvt'),cpClr=document.getElementById('cpClr');
document.getElementById('cpQual').oninput=()=>document.getElementById('cpQualV').textContent=document.getElementById('cpQual').value;
document.getElementById('cpMode').onchange=()=>{const m=document.getElementById('cpMode').value;document.getElementById('cpQR').style.display=m==='quality'?'flex':'none';document.getElementById('cpTR').style.display=m==='target'?'flex':'none';};
cpDZ.onclick=()=>cpFI.click();cpFI.onchange=e=>{cpHF(pickFiles(e.target.files,isImgFile,'圖片'));cpFI.value='';};
cpDZ.ondragover=e=>{e.preventDefault();cpDZ.classList.add('dragover');};cpDZ.ondragleave=()=>cpDZ.classList.remove('dragover');
cpDZ.ondrop=e=>{e.preventDefault();cpDZ.classList.remove('dragover');cpHF(pickFiles(e.dataTransfer.files,isImgFile,'圖片'));};
function cpHF(files){files.forEach(f=>{if(cpS.files.find(x=>x.name===f.name&&x.size===f.size))return;const id='c'+Date.now()+Math.random().toString(36).slice(2);const en={name:f.name,size:f.size,id,file:f};cpS.files.push(en);cpAddCard(en);});cpUI();}
function cpAddCard(en){cpGrid.style.display='grid';const c=document.createElement('div');c.className='fc';c.id=en.id;en._url=URL.createObjectURL(en.file);c.innerHTML=`<div class="prev" style="aspect-ratio:4/3;"><img src="${en._url}"></div><div class="fi"><div class="fn" title="${escHtml(en.name)}">${escHtml(en.name)}</div><div class="fm">${fmtSz(en.size)}</div></div><button class="rb" onclick="cpRm('${en.id}')"><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"10\" height=\"10\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><line x1=\"18\" y1=\"6\" x2=\"6\" y2=\"18\"/><line x1=\"6\" y1=\"6\" x2=\"18\" y2=\"18\"/></svg></button>`;cpGrid.appendChild(c);}
function cpRm(id){const en=cpS.files.find(f=>f.id===id);if(en?._url)URL.revokeObjectURL(en._url);cpS.files=cpS.files.filter(f=>f.id!==id);document.getElementById(id)?.remove();cpUI();}
cpCvt.onclick=async()=>{
  if(cpS.conv||!cpS.files.length)return;cpS.conv=true;cpS.done=0;cpS.savedBytes=0;cpCvt.disabled=true;cpClr.disabled=true;
  document.getElementById('cpPW').style.display='block';
  try{
  const mode=document.getElementById('cpMode').value,qual=+document.getElementById('cpQual').value/100,targetB=Math.max(5,+document.getElementById('cpTKB').value||500)*1024,fmtOpt=document.getElementById('cpFmt').value,doZip=document.getElementById('cpZip').checked;
  const zip=doZip?new JSZip():null,used=new Set(),failed=[];let kept=0;
  document.querySelectorAll('#cpGrid .sbadge').forEach(b=>b.remove());
  for(let i=0;i<cpS.files.length;i++){const en=cpS.files[i];const card=document.getElementById(en.id);const bg=document.createElement('div');bg.className='sbadge working';bg.textContent='處理中';card?.querySelector('.prev')?.appendChild(bg);
    document.getElementById('cpPT').textContent=en.name;
    try{
    let mime=outMime(fmtOpt,en.file.type);
    if(mode==='target'&&mime==='image/png')mime='image/jpeg';   // PNG ignores quality → can't hit a KB target; use JPEG
    const img=await loadImg(en.file);let blob,note='';
    if(mode==='quality'){blob=await toBlobSafe(imgToCanvas(img,img.width,img.height,mime),mime,qual);}
    else{
      // lower the quality first; if even low quality is over the limit, shrink the picture until it fits
      let w=img.width,h=img.height;
      for(let round=0;round<12;round++){
        const cv=imgToCanvas(img,w,h,mime);let lo=.2,hi=1,best=null;
        const low=await toBlobSafe(cv,mime,lo);
        if(low.size<=targetB){best=low;for(let k=0;k<9;k++){const mid=(lo+hi)/2;const b=await toBlobSafe(cv,mime,mid);if(b.size<=targetB){best=b;lo=mid;}else hi=mid;}}
        blob=best||low;cv.width=cv.height=0;
        if(best||Math.min(w,h)<=32)break;
        const k=Math.min(.9,Math.sqrt(targetB/low.size)*.95);w=Math.max(1,Math.round(w*k));h=Math.max(1,Math.round(h*k));
      }
      if(w!==img.width)note=` · 縮為 ${w}×${h}`;
    }
    let outName=en.name.replace(/\.[^.]+$/,'')+ext(mime,en.name);
    // Compressing an already small picture can make it bigger — then hand back the original
    if(blob.size>=en.size&&(mode==='quality'||en.size<=targetB)){blob=en.file;outName=en.name;note=' · 已是最小，保留原檔';kept++;}
    outName=uniqueName(used,outName);
    const saved=en.size-blob.size;cpS.savedBytes+=Math.max(0,saved);en._outBlob=blob;en._outName=outName;card?.classList.add('card-done');if(doZip)zip.file(outName,blob);else{dlBlob(blob,outName);await new Promise(r=>setTimeout(r,140));}
      const prev=card?.querySelector('.prev');if(prev){if(en._prevUrl)URL.revokeObjectURL(en._prevUrl);const nb=URL.createObjectURL(blob);en._prevUrl=nb;const img2=prev.querySelector('img');if(img2)img2.src=nb;}
      const fm=card?.querySelector('.fm');if(fm){const pct=saved>0?` (-${Math.round(saved/en.size*100)}%)`:'';fm.innerHTML=`${fmtSz(en.size)} → <span class="sav">${fmtSz(blob.size)}${pct}</span>${note}`;}
    cpS.done++;bg.className='sbadge done';bg.textContent='完成';
    }catch(e){failed.push(en.name);bg.className='sbadge err';bg.textContent='失敗';const fm=card?.querySelector('.fm');if(fm)fm.textContent=e.message||'處理失敗';}
    document.getElementById('cps2').textContent=cpS.done;document.getElementById('cpSaved').textContent=fmtSz(cpS.savedBytes);
    const pct=Math.round((i+1)/cpS.files.length*100);document.getElementById('cpPF').style.width=pct+'%';document.getElementById('cpPP').textContent=pct+'%';await tick();}
  if(doZip&&zip&&cpS.done){const zb=await zip.generateAsync({type:'blob'});dlBlob(zb,`compressed_${Date.now()}.zip`);}
  document.getElementById('cpPT').textContent='完成 ✓';toast(`已壓縮 ${cpS.done} 張，節省 ${fmtSz(cpS.savedBytes)}`+(kept?`（${kept} 張本來就夠小，保留原檔）`:'')+(failed.length?`\n${failed.length} 張失敗：${nameList(failed)}`:''),failed.length>0);if(cpS.done)showChain('compress');
  }catch(e){toast('壓縮失敗：'+(e.message||e),true);}
  finally{cpS.conv=false;cpUI();}
};
cpClr.onclick=()=>{cpS.files.forEach(en=>{if(en._url)URL.revokeObjectURL(en._url);if(en._prevUrl)URL.revokeObjectURL(en._prevUrl);});cpS.files=[];cpGrid.innerHTML='';cpGrid.style.display='none';cpS.done=0;cpS.savedBytes=0;document.getElementById('cpPW').style.display='none';document.getElementById('cpPF').style.width='0%';document.getElementById('cpSaved').textContent='—';document.getElementById('cps1').textContent='0';document.getElementById('cps2').textContent='0';cpUI();};
function cpUI(){const h=cpS.files.length>0;cpCvt.disabled=!h;cpClr.disabled=!h;cpDZ.style.display=h?'none':'flex';cpGrid.style.display=h?'grid':'none';addBar('cpGrid',h,()=>cpFI.click());document.getElementById('cps1').textContent=cpS.files.length;}

// ════════════════════════════════════════════════
//  4. 尺寸調整
// ════════════════════════════════════════════════
const rzS={files:[],conv:false,done:0};
const rzDZ=document.getElementById('rzDZ'),rzFI=document.getElementById('rzFI'),rzGrid=document.getElementById('rzGrid'),rzCvt=document.getElementById('rzCvt'),rzClr=document.getElementById('rzClr');
document.getElementById('rzQual').oninput=()=>document.getElementById('rzQualV').textContent=document.getElementById('rzQual').value;
document.getElementById('rzPct').oninput=()=>document.getElementById('rzPctV').textContent=document.getElementById('rzPct').value+'%';
document.getElementById('rzMode').onchange=()=>{const m=document.getElementById('rzMode').value;document.getElementById('rzWR').style.display=m==='width'?'flex':'none';document.getElementById('rzHR').style.display=m==='height'?'flex':'none';document.getElementById('rzPR').style.display=m==='percent'?'flex':'none';document.getElementById('rzCR').style.display=m==='custom'?'block':'none';};
document.getElementById('rzCW').oninput=()=>{if(document.getElementById('rzLock').checked){const f=rzS.files[0];if(f&&f.w){document.getElementById('rzCH').value=Math.round(+document.getElementById('rzCW').value*f.h/f.w);}}};
document.getElementById('rzCH').oninput=()=>{if(document.getElementById('rzLock').checked){const f=rzS.files[0];if(f&&f.h)document.getElementById('rzCW').value=Math.round(+document.getElementById('rzCH').value*f.w/f.h);}};
rzDZ.onclick=()=>rzFI.click();rzFI.onchange=e=>{rzHF(pickFiles(e.target.files,isImgFile,'圖片'));rzFI.value='';};
rzDZ.ondragover=e=>{e.preventDefault();rzDZ.classList.add('dragover');};rzDZ.ondragleave=()=>rzDZ.classList.remove('dragover');
rzDZ.ondrop=e=>{e.preventDefault();rzDZ.classList.remove('dragover');rzHF(pickFiles(e.dataTransfer.files,isImgFile,'圖片'));};
async function rzHF(files){for(const f of files){if(rzS.files.find(x=>x.name===f.name&&x.size===f.size))continue;const id='r'+Date.now()+Math.random().toString(36).slice(2);const en={name:f.name,size:f.size,id,file:f,w:0,h:0};rzS.files.push(en);rzAddCard(en);rzLoadDim(f,en);}rzUI();}
async function rzLoadDim(file,en){try{const img=await loadImg(file);en.w=img.width;en.h=img.height;const m=document.getElementById(en.id)?.querySelector('.fm');if(m)m.textContent=`${img.width} × ${img.height} · ${fmtSz(file.size)}`;}catch(e){const m=document.getElementById(en.id)?.querySelector('.fm');if(m)m.textContent=e.message;}}
function rzAddCard(en){rzGrid.style.display='grid';const c=document.createElement('div');c.className='fc';c.id=en.id;en._url=URL.createObjectURL(en.file);c.innerHTML=`<div class="prev" style="aspect-ratio:4/3;"><img src="${en._url}"></div><div class="fi"><div class="fn" title="${escHtml(en.name)}">${escHtml(en.name)}</div><div class="fm">載入中…</div></div><button class="rb" onclick="rzRm('${en.id}')"><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"10\" height=\"10\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><line x1=\"18\" y1=\"6\" x2=\"6\" y2=\"18\"/><line x1=\"6\" y1=\"6\" x2=\"18\" y2=\"18\"/></svg></button>`;rzGrid.appendChild(c);}
function rzRm(id){const en=rzS.files.find(f=>f.id===id);if(en?._url)URL.revokeObjectURL(en._url);rzS.files=rzS.files.filter(f=>f.id!==id);document.getElementById(id)?.remove();rzUI();}
rzCvt.onclick=async()=>{
  if(rzS.conv||!rzS.files.length)return;rzS.conv=true;rzS.done=0;rzCvt.disabled=true;rzClr.disabled=true;
  document.getElementById('rzPW').style.display='block';
  try{
  const mode=document.getElementById('rzMode').value,fmt=document.getElementById('rzFmt').value,qual=+document.getElementById('rzQual').value/100,doZip=document.getElementById('rzZip').checked;
  const zip=doZip?new JSZip():null,used=new Set(),failed=[];
  document.querySelectorAll('#rzGrid .sbadge').forEach(b=>b.remove());
  for(let i=0;i<rzS.files.length;i++){const en=rzS.files[i];
    const card=document.getElementById(en.id);const bg=document.createElement('div');bg.className='sbadge working';bg.textContent='處理中';card?.querySelector('.prev')?.appendChild(bg);
    document.getElementById('rzPT').textContent=en.name;
    try{
    const img=await loadImg(en.file);en.w=img.width;en.h=img.height;
    let nw,nh;
    if(mode==='width'){nw=+document.getElementById('rzW').value;nh=Math.round(nw*en.h/en.w);}
    else if(mode==='height'){nh=+document.getElementById('rzH').value;nw=Math.round(nh*en.w/en.h);}
    else if(mode==='percent'){const p=+document.getElementById('rzPct').value/100;nw=Math.round(en.w*p);nh=Math.round(en.h*p);}
    else{nw=+document.getElementById('rzCW').value;nh=document.getElementById('rzLock').checked?Math.round(nw*en.h/en.w):+document.getElementById('rzCH').value;}
    nw=Math.max(1,Math.round(nw)||en.w);nh=Math.max(1,Math.round(nh)||en.h);   // guard empty/NaN fields
    if(fitScale(nw,nh)<1)throw new Error('輸出尺寸太大，請改小一點');
    const mime=outMime(fmt,en.file.type);
    const blob=await toBlobSafe(imgToCanvas(img,nw,nh,mime),mime,qual);
    const outName=uniqueName(used,en.name.replace(/\.[^.]+$/,'')+ext(mime,en.name));
    en._outBlob=blob;en._outName=outName;card?.classList.add('card-done');
    if(doZip)zip.file(outName,blob);else{dlBlob(blob,outName);await new Promise(r=>setTimeout(r,140));}
    const prev=card?.querySelector('.prev');if(prev){if(en._prevUrl)URL.revokeObjectURL(en._prevUrl);const nb=URL.createObjectURL(blob);en._prevUrl=nb;const im2=prev.querySelector('img');if(im2)im2.src=nb;}
    const fm=card?.querySelector('.fm');if(fm)fm.textContent=`${en.w}×${en.h} → ${nw}×${nh} · ${fmtSz(blob.size)}`;
    rzS.done++;bg.className='sbadge done';bg.textContent='完成';
    }catch(e){failed.push(en.name);bg.className='sbadge err';bg.textContent='失敗';const fm=card?.querySelector('.fm');if(fm)fm.textContent=e.message||'處理失敗';}
    document.getElementById('rzs2').textContent=rzS.done;
    const pct=Math.round((i+1)/rzS.files.length*100);document.getElementById('rzPF').style.width=pct+'%';document.getElementById('rzPP').textContent=pct+'%';await tick();}
  if(doZip&&zip&&rzS.done){const zb=await zip.generateAsync({type:'blob'});dlBlob(zb,`resized_${Date.now()}.zip`);}
  document.getElementById('rzPT').textContent='完成 ✓';toast(`已縮放 ${rzS.done} 張`+(failed.length?`\n${failed.length} 張失敗：${nameList(failed)}`:''),failed.length>0);if(rzS.done)showChain('resize');
  }catch(e){toast('縮放失敗：'+(e.message||e),true);}
  finally{rzS.conv=false;rzUI();}
};
rzClr.onclick=()=>{rzS.files.forEach(en=>{if(en._url)URL.revokeObjectURL(en._url);if(en._prevUrl)URL.revokeObjectURL(en._prevUrl);});rzS.files=[];rzGrid.innerHTML='';rzGrid.style.display='none';rzS.done=0;document.getElementById('rzPW').style.display='none';document.getElementById('rzPF').style.width='0%';document.getElementById('rzs1').textContent='0';document.getElementById('rzs2').textContent='0';rzUI();};
function rzUI(){const h=rzS.files.length>0;rzCvt.disabled=!h;rzClr.disabled=!h;rzDZ.style.display=h?'none':'flex';rzGrid.style.display=h?'grid':'none';addBar('rzGrid',h,()=>rzFI.click());document.getElementById('rzs1').textContent=rzS.files.length;}

// ════════════════════════════════════════════════
//  5. PDF 合併/拆分
// ════════════════════════════════════════════════
let poMode='merge',poMFiles=[],poSPdf=null,poConv=false,_pdfLibLoaded=false;

async function ensurePdfLib() {
  if (_pdfLibLoaded && typeof PDFLib!=='undefined') return true;
  return new Promise(resolve=>{
    // self-hosted only: no third-party script ever runs next to the user's files
    const s=document.createElement('script');s.src=SD_VENDOR+'pdf-lib.min.js';s.onload=()=>{_pdfLibLoaded=true;resolve(true);};s.onerror=()=>{s.remove();resolve(false);};document.head.appendChild(s);
  });
}

function poSetMode(m){poMode=m;document.getElementById('poMBtn').classList.toggle('active',m==='merge');document.getElementById('poSBtn').classList.toggle('active',m==='split');document.getElementById('poMC').style.display=m==='merge'?'flex':'none';document.getElementById('poSC').style.display=m==='split'?'flex':'none';document.getElementById('poMSB').style.display=m==='merge'?'block':'none';document.getElementById('poSSB').style.display=m==='split'?'block':'none';}

// Merge
const poMDZ=document.getElementById('poMDZ'),poMFI=document.getElementById('poMFI');
poMDZ.onclick=()=>poMFI.click();poMFI.onchange=e=>{poMAddF(pickFiles(e.target.files,isPdfFile,' PDF '));poMFI.value='';};
poMDZ.ondragover=e=>{e.preventDefault();poMDZ.classList.add('dragover');};poMDZ.ondragleave=()=>poMDZ.classList.remove('dragover');
poMDZ.ondrop=e=>{e.preventDefault();poMDZ.classList.remove('dragover');poMAddF(pickFiles(e.dataTransfer.files,isPdfFile,' PDF '));};
async function poMAddF(files){
  for(const f of files){if(poMFiles.find(x=>x.name===f.name&&x.size===f.size))continue;const id='m'+Date.now()+Math.random().toString(36).slice(2);const en={name:f.name,size:f.size,id,file:f,pc:0};poMFiles.push(en);
    try{const pdf=await openEditablePdf(f);en.pc=pdf.numPages;if(pdf.destroy)pdf.destroy();}catch(e){toast(pdfErrMsg(e,f.name),true);poMFiles=poMFiles.filter(x=>x!==en);}
    poMRender();}poMUI();
}
function poMRender(){const el=document.getElementById('poMList');if(!poMFiles.length){el.innerHTML='';document.getElementById('poMDZ').style.display='flex';addBar('poMList',false);document.getElementById('poms1').textContent='0';document.getElementById('poms2').textContent='0';return;}addBar('poMList',true,()=>poMFI.click());document.getElementById('poMDZ').style.display='none';
  el.innerHTML=poMFiles.map((f,i)=>`<div class="pdfo-item" id="poi${f.id}"><span class="pdfo-ix">${String(i+1).padStart(2,'0')}</span><span class="pdfo-nm" title="${escHtml(f.name)}">${escHtml(f.name.replace(/\.pdf$/i,''))}</span><span class="pdfo-pg">${f.pc||'?'}頁</span><button class="reord" onclick="poMMove(${i},-1)" ${i===0?'disabled':''}><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"10\" height=\"10\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><polyline points=\"18 15 12 9 6 15\"/></svg></button><button class="reord" onclick="poMMove(${i},1)" ${i===poMFiles.length-1?'disabled':''}><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"10\" height=\"10\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><polyline points=\"6 9 12 15 18 9\"/></svg></button><button class="pdfo-rm" onclick="poMRm('${f.id}')"><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"10\" height=\"10\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><line x1=\"18\" y1=\"6\" x2=\"6\" y2=\"18\"/><line x1=\"6\" y1=\"6\" x2=\"18\" y2=\"18\"/></svg></button></div>`).join('');
  document.getElementById('poms1').textContent=poMFiles.length;document.getElementById('poms2').textContent=poMFiles.reduce((s,f)=>s+(f.pc||0),0);}
function poMMove(i,d){const j=i+d;if(j<0||j>=poMFiles.length)return;[poMFiles[i],poMFiles[j]]=[poMFiles[j],poMFiles[i]];poMRender();}
function poMRm(id){poMFiles=poMFiles.filter(f=>f.id!==id);poMRender();poMUI();}
document.getElementById('poMClr').onclick=()=>{poMFiles=[];poMRender();poMUI();};
function poMUI(){const h=poMFiles.length>0;document.getElementById('poMCvt').disabled=!h;document.getElementById('poMClr').disabled=!h;}

document.getElementById('poMCvt').onclick=async()=>{
  if(poConv||!poMFiles.length)return;poConv=true;document.getElementById('poMCvt').disabled=true;document.getElementById('poMClr').disabled=true;
  const ok=await ensurePdfLib();if(!ok){toast('PDF 處理函式庫載入失敗，請重新整理後再試',true);poConv=false;document.getElementById('poMCvt').disabled=false;document.getElementById('poMClr').disabled=false;return;}
  try{const{PDFDocument}=PDFLib;const merged=await PDFDocument.create();
    for(const en of poMFiles){try{const ab=await en.file.arrayBuffer();const src=await PDFDocument.load(ab);const pages=await merged.copyPages(src,src.getPageIndices());pages.forEach(p=>merged.addPage(p));}catch(e){throw new Error(pdfErrMsg(e,en.name));}}
    const bytes=await merged.save();const blob=new Blob([bytes],{type:'application/pdf'});const name=(document.getElementById('poMName').value||'merged')+'.pdf';dlBlob(blob,name);
    toast(`合併完成：${merged.getPageCount()} 頁`);}catch(e){toast('合併失敗：'+(e.message||e),true);}
  finally{poConv=false;document.getElementById('poMCvt').disabled=false;document.getElementById('poMClr').disabled=false;}
};

// Split
const poSDZ=document.getElementById('poSDZ'),poSFI=document.getElementById('poSFI');
poSDZ.onclick=()=>poSFI.click();poSFI.onchange=e=>{if(e.target.files[0])poSLoad(e.target.files[0]);poSFI.value='';};
poSDZ.ondragover=e=>{e.preventDefault();poSDZ.classList.add('dragover');};poSDZ.ondragleave=()=>poSDZ.classList.remove('dragover');
poSDZ.ondrop=e=>{e.preventDefault();poSDZ.classList.remove('dragover');const f=pickFiles(e.dataTransfer.files,isPdfFile,' PDF ')[0];if(f)poSLoad(f);};

document.getElementById('poSMode').onchange=()=>{const m=document.getElementById('poSMode').value;document.getElementById('poSNR').style.display=m==='n'?'flex':'none';document.getElementById('poSRR').style.display=m==='range'?'block':'none';poSUpdateEst();};
document.getElementById('poSN').oninput=poSUpdateEst;
document.getElementById('poSRange').oninput=poSUpdateEst;

async function poSLoad(file){
  poSPdf={name:file.name,file,pc:0,pdfDoc:null};
  const info=document.getElementById('poSInfo'),grid=document.getElementById('poSThumbGrid');
  info.style.display='block';document.getElementById('poSFName').textContent=file.name;document.getElementById('poSFMeta').textContent='載入中…';poSDZ.style.display='none';grid.innerHTML='';
  const me=poSPdf;try{const doc=await openEditablePdf(file);if(poSPdf!==me)return;poSPdf.pdfDoc=doc;poSPdf.pc=poSPdf.pdfDoc.numPages;
    document.getElementById('poSFMeta').textContent=`${poSPdf.pc} 頁 · ${fmtSz(file.size)}`;
    document.getElementById('poss1').textContent=poSPdf.pc;document.getElementById('poSCvt').disabled=false;poSUpdateEst();
    // Render thumbnails (max 40)
    const n=Math.min(poSPdf.pc,40);
    for(let i=1;i<=n;i++){const th=document.createElement('div');th.className='pgth';th.innerHTML=`<div class="pgth-img" id="pgt${i}"><div style="width:100%;height:100%;background:var(--bg);display:flex;align-items:center;justify-content:center;"><span style="font-family:var(--mono);font-size:9px;color:var(--muted);">${i}</span></div></div><div class="pgth-lbl">第 ${i} 頁</div>`;grid.appendChild(th);}
    if(poSPdf.pc>40){const more=document.createElement('div');more.style.cssText='grid-column:1/-1;text-align:center;font-size:12px;color:var(--muted);font-weight:600;padding:8px;';more.textContent=`+${poSPdf.pc-40} 頁未顯示`;grid.appendChild(more);}
    // Render thumbs async
    for(let i=1;i<=n;i++){if(poSPdf!==me)return;const pg=await me.pdfDoc.getPage(i),vp=pg.getViewport({scale:.3}),cv=document.createElement('canvas');cv.width=vp.width;cv.height=vp.height;await pg.render({canvasContext:cv.getContext('2d'),viewport:vp}).promise;const box=document.getElementById('pgt'+i);if(box){box.innerHTML='';box.appendChild(cv);}await tick();}
  }catch(e){if(poSPdf!==me)return;toast(pdfErrMsg(e,file.name),true);poSClear();}
}
function poSClear(){try{poSPdf?.pdfDoc?.destroy();}catch(e){}poSPdf=null;document.getElementById('poSInfo').style.display='none';document.getElementById('poSThumbGrid').innerHTML='';document.getElementById('poSDZ').style.display='flex';document.getElementById('poSCvt').disabled=true;document.getElementById('poss1').textContent='0';document.getElementById('poss2').textContent='0';}
function poSUpdateEst(){if(!poSPdf)return;const m=document.getElementById('poSMode').value,pc=poSPdf.pc;let est=pc;if(m==='n'){const n=Math.max(1,Math.floor(+document.getElementById('poSN').value)||1);est=Math.ceil(pc/n);}else if(m==='range'){est=parseRanges(document.getElementById('poSRange').value,pc).length;}document.getElementById('poss2').textContent=est;}

document.getElementById('poSCvt').onclick=async()=>{
  if(poConv||!poSPdf?.pdfDoc)return;poConv=true;document.getElementById('poSCvt').disabled=true;
  const ok=await ensurePdfLib();if(!ok){toast('PDF 處理函式庫載入失敗，請重新整理後再試',true);poConv=false;document.getElementById('poSCvt').disabled=false;return;}
  try{const{PDFDocument}=PDFLib;const ab=await poSPdf.file.arrayBuffer();const src=await PDFDocument.load(ab);const total=src.getPageCount();
    const m=document.getElementById('poSMode').value,doZip=document.getElementById('poSZip').checked,base=poSPdf.name.replace(/\.pdf$/i,'');
    const zip=doZip?new JSZip():null;let outFiles=[];
    if(m==='all'){for(let i=0;i<total;i++){const d=await PDFDocument.create();const[p]=await d.copyPages(src,[i]);d.addPage(p);outFiles.push({bytes:await d.save(),name:`${base}_p${String(i+1).padStart(3,'0')}.pdf`});}}
    else if(m==='n'){const n=Math.max(1,Math.floor(+document.getElementById('poSN').value)||1);for(let i=0;i<total;i+=n){const chunk=Array.from({length:Math.min(n,total-i)},(_,j)=>i+j);const d=await PDFDocument.create();const ps=await d.copyPages(src,chunk);ps.forEach(p=>d.addPage(p));const g=Math.floor(i/n)+1;outFiles.push({bytes:await d.save(),name:`${base}_g${String(g).padStart(3,'0')}_p${i+1}-${Math.min(i+n,total)}.pdf`});}}
    else{const ranges=parseRanges(document.getElementById('poSRange').value,total).map(r=>({f:r.f-1,t:r.t-1}));for(let i=0;i<ranges.length;i++){const{f,t}=ranges[i];const d=await PDFDocument.create();const idx=Array.from({length:t-f+1},(_,j)=>f+j);const ps=await d.copyPages(src,idx);ps.forEach(p=>d.addPage(p));outFiles.push({bytes:await d.save(),name:`${base}_split${String(i+1).padStart(3,'0')}_p${f+1}-${t+1}.pdf`});}}
    if(!outFiles.length){toast('沒有可輸出的頁面，請檢查範圍格式',true);return;}
    if(doZip&&zip){outFiles.forEach(o=>zip.file(o.name,o.bytes));const zb=await zip.generateAsync({type:'blob'});dlBlob(zb,`${base}_split_${Date.now()}.zip`);}
    else{for(const o of outFiles){dlBlob(new Blob([o.bytes],{type:'application/pdf'}),o.name);await new Promise(r=>setTimeout(r,150));}}
    toast(`已拆分為 ${outFiles.length} 個 PDF`);}
  catch(e){toast(pdfErrMsg(e,poSPdf?.name||'PDF'),true);}
  finally{poConv=false;document.getElementById('poSCvt').disabled=false;}
};

// ════════════════════════════════════════════════
//  6. PDF 壓縮
// ════════════════════════════════════════════════
const pcS={files:[],conv:false};
const pcDZ=document.getElementById('pcDZ'),pcFI=document.getElementById('pcFI'),pcGrid=document.getElementById('pcGrid');
const pcCvt=document.getElementById('pcCvt'),pcClr=document.getElementById('pcClr');

document.getElementById('pcQual').oninput=()=>document.getElementById('pcQualV').textContent=document.getElementById('pcQual').value;

pcDZ.onclick=()=>pcFI.click();
pcFI.onchange=e=>{pcHF(pickFiles(e.target.files,isPdfFile,' PDF '));pcFI.value='';};
pcDZ.ondragover=e=>{e.preventDefault();pcDZ.classList.add('dragover');};
pcDZ.ondragleave=()=>pcDZ.classList.remove('dragover');
pcDZ.ondrop=e=>{e.preventDefault();pcDZ.classList.remove('dragover');pcHF(pickFiles(e.dataTransfer.files,isPdfFile,' PDF '));};

async function pcHF(files){
  for(const f of files){
    if(pcS.files.find(x=>x.name===f.name&&x.size===f.size))continue;
    const id='pc'+Date.now()+Math.random().toString(36).slice(2);
    const en={name:f.name,size:f.size,id,file:f,pc:0,doc:null};
    pcS.files.push(en);pcAddCard(en);pcLoad(f,en);
  }
  pcUI();
}

async function pcLoad(file,en){
  const card=document.getElementById(en.id),bar=card?.querySelector('.lbar');
  try{
    const ab=await file.arrayBuffer();
    const pdf=await openPdf(ab);
    en.doc=pdf;en.pc=pdf.numPages;
    if(bar){bar.style.width='100%';setTimeout(()=>bar.style.display='none',400);}
    const pg=await pdf.getPage(1),vp=pg.getViewport({scale:.5}),cv=document.createElement('canvas');
    cv.width=vp.width;cv.height=vp.height;
    await pg.render({canvasContext:cv.getContext('2d'),viewport:vp}).promise;
    const prev=card?.querySelector('.prev');
    if(prev){prev.innerHTML='';const img=document.createElement('img');img.src=cv.toDataURL('image/jpeg',.7);prev.appendChild(img);const pgb=document.createElement('div');pgb.className='pgc';pgb.textContent=en.pc+'頁';prev.appendChild(pgb);}
    const fm=card?.querySelector('.fm');if(fm)fm.textContent=en.pc+'頁 · '+fmtSz(file.size);
    pcStatUI();
  }catch(e){if(!en.gone)toast(pdfErrMsg(e,en.name),true);pcRm(en.id);}
}

function pcAddCard(en){
  pcGrid.style.display='grid';
  const c=document.createElement('div');c.className='fc';c.id=en.id;
  const _sn=escHtml(en.name);c.innerHTML=`<div class="prev"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#d8d2c8" stroke-width="1.5"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/></svg><div class="lbar" style="width:0%"></div></div><div class="fi"><div class="fn" title="${_sn}">${_sn.replace(/\.pdf$/i,'')}</div><div class="fm">載入中…</div></div><button class="rb" onclick="pcRm('${en.id}')"><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"10\" height=\"10\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><line x1=\"18\" y1=\"6\" x2=\"6\" y2=\"18\"/><line x1=\"6\" y1=\"6\" x2=\"18\" y2=\"18\"/></svg></button>`;
  pcGrid.appendChild(c);
  const bar=c.querySelector('.lbar');let w=0;
  const iv=setInterval(()=>{w=Math.min(w+Math.random()*15,85);bar.style.width=w+'%';if(w>=85)clearInterval(iv);},100);
}

function pcRm(id){const en=pcS.files.find(f=>f.id===id);if(en){en.gone=true;if(!pcS.conv)try{en.doc?.destroy();}catch(e){}}pcS.files=pcS.files.filter(f=>f.id!==id);document.getElementById(id)?.remove();pcUI();pcStatUI();}

function pcUI(){
  const h=pcS.files.length>0;
  pcCvt.disabled=!h;pcClr.disabled=!h;
  pcDZ.style.display=h?'none':'flex';
  pcGrid.style.display=h?'grid':'none';addBar('pcGrid',h,()=>pcFI.click());
  document.getElementById('pcs1').textContent=pcS.files.length;
}

function pcStatUI(){
  const total=pcS.files.reduce((s,f)=>s+f.pc,0);
  const totalSize=pcS.files.reduce((s,f)=>s+f.size,0);
  document.getElementById('pcs2').textContent=total;
  document.getElementById('pcs3').textContent=totalSize>0?fmtSz(totalSize):'—';
}

pcCvt.onclick=async()=>{
  if(pcS.conv)return;
  const ready=pcS.files.filter(f=>f.doc);
  if(!ready.length){toast('PDF 尚未載入完成',true);return;}
  pcS.conv=true;pcCvt.disabled=true;pcClr.disabled=true;
  // Reset progress on every run
  document.getElementById('pcPW').style.display='block';
  document.getElementById('pcPF').style.width='0%';
  document.getElementById('pcPP').textContent='0%';
  document.getElementById('pcPT').textContent='準備中...';

  const ok=await ensurePdfLib();
  if(!ok){toast('PDF 函式庫載入失敗，請重新整理後再試',true);pcS.conv=false;pcCvt.disabled=false;pcClr.disabled=false;return;}

  try{
  const qual=+document.getElementById('pcQual').value/100;
  const colorMode=document.getElementById('pcColor').value;
  const maxPx=+document.getElementById('pcMaxPx').value;
  const whiteBg=document.getElementById('pcWhite').checked;
  const {PDFDocument}=PDFLib;

  let totalOrigSize=0,totalOutSize=0;
  let doneFiles=0,made=0;const kept=[],failed=[],used=new Set();
  document.querySelectorAll('#pcGrid .sbadge').forEach(b=>b.remove());
  const totalFiles=ready.length;

  for(let fi=0;fi<ready.length;fi++){
    const en=ready[fi];
    const card=document.getElementById(en.id);
    const badge=document.createElement('div');badge.className='sbadge working';badge.textContent='壓縮中';card?.querySelector('.prev')?.appendChild(badge);

    try{
      const outPdf=await PDFDocument.create();
      const numPages=en.doc.numPages;

      for(let pi=1;pi<=numPages;pi++){
        // Update progress
        const globalDone=fi*100/totalFiles+((pi-1)/numPages)*(100/totalFiles);
        document.getElementById('pcPF').style.width=Math.round(globalDone)+'%';
        document.getElementById('pcPP').textContent=Math.round(globalDone)+'%';
        document.getElementById('pcPT').textContent=`${en.name.replace(/\.pdf$/i,'')} · 第${pi}/${numPages}頁`;

        const page=await en.doc.getPage(pi);
        const origVP=page.getViewport({scale:1});
        // Longest side = chosen pixel cap, but never above 300 dpi (more only adds size)
        const longPt=Math.max(origVP.width,origVP.height);
        let effectiveScale=Math.min(300/72, maxPx>0 ? maxPx/longPt : Infinity);
        effectiveScale*=fitScale(origVP.width*effectiveScale,origVP.height*effectiveScale);
        const renderVP=page.getViewport({scale:effectiveScale});
        const cv=document.createElement('canvas');
        cv.width=Math.round(renderVP.width);
        cv.height=Math.round(renderVP.height);
        const ctx=cv.getContext('2d');

        if(whiteBg){ctx.fillStyle='#ffffff';ctx.fillRect(0,0,cv.width,cv.height);}

        await page.render({canvasContext:ctx,viewport:renderVP}).promise;

        // Grayscale: auto-detect by sampling colour variance, forced, or keep colour
        let doGray=(colorMode==='gray');
        if(colorMode==='auto'){
          const sd=ctx.getImageData(0,0,cv.width,cv.height).data;
          // Count clearly coloured pixels instead of averaging: a red seal or blue signature covers
          // a tiny part of the page and must keep the page in colour.
          let hot=0,n=0;
          for(let j=0;j<sd.length;j+=8){const r=sd[j],g=sd[j+1],b=sd[j+2];if(Math.max(r,g,b)-Math.min(r,g,b)>60)hot++;n++;}
          doGray=(hot/n)<0.0002;
        }
        if(doGray){
          const imgData=ctx.getImageData(0,0,cv.width,cv.height);
          const d=imgData.data;
          for(let j=0;j<d.length;j+=4){
            const g=Math.round(0.299*d[j]+0.587*d[j+1]+0.114*d[j+2]);
            d[j]=d[j+1]=d[j+2]=g;
          }
          ctx.putImageData(imgData,0,0);
        }

        // Encode as JPEG
        const blob=await toBlobSafe(cv,'image/jpeg',qual);cv.width=cv.height=0;
        const imgBytes=new Uint8Array(await blob.arrayBuffer());
        const embImg=await outPdf.embedJpg(imgBytes);

        // Add page at original PDF dimensions (DPI is metadata in image resolution)
        const newPage=outPdf.addPage([origVP.width,origVP.height]);
        newPage.drawImage(embImg,{x:0,y:0,width:origVP.width,height:origVP.height});
        await tick();
      }

      const outBytes=await outPdf.save();
      const outSize=outBytes.byteLength;
      if(outSize>=en.size){          // vector / already-optimised PDFs grow when turned into images
        totalOrigSize+=en.size;totalOutSize+=en.size;kept.push(en.name);
        const fm0=card?.querySelector('.fm');if(fm0)fm0.textContent=`${fmtSz(en.size)} · 已經夠小，壓了反而變大，沒有輸出`;
        badge.className='sbadge done';badge.textContent='不用壓';
        doneFiles++;continue;
      }
      made++;totalOrigSize+=en.size;totalOutSize+=outSize;
      const saved=en.size-outSize;
      const pct=en.size>0?Math.round(saved/en.size*100):0;

      const outName=uniqueName(used,en.name.replace(/\.pdf$/i,'')+'_compressed.pdf');
      const outBlob=new Blob([outBytes],{type:'application/pdf'});
      en._outBlob=outBlob;en._outName=outName;card?.classList.add('card-done');
      dlBlob(outBlob,outName);await new Promise(r=>setTimeout(r,140));

      const fm=card?.querySelector('.fm');
      if(fm)fm.innerHTML=`${fmtSz(en.size)} → <span class="sav">${fmtSz(outSize)} (-${pct}%)</span>`;
      if(badge){badge.className='sbadge done';badge.textContent='完成';}

    }catch(e){
      failed.push(en.name);toast(`壓縮失敗：${en.name}（${e.message||e}）`,true);
      if(badge){badge.className='sbadge';badge.textContent='失敗';badge.style.background='var(--danger-bg)';badge.style.color='var(--danger)';}
    }

    doneFiles++;
    const finalPct=Math.round(doneFiles/totalFiles*100);
    document.getElementById('pcPF').style.width=finalPct+'%';
    document.getElementById('pcPP').textContent=finalPct+'%';
  }

  // Show overall compression rate
  if(totalOrigSize>0){
    const overallPct=Math.round((totalOrigSize-totalOutSize)/totalOrigSize*100);
    document.getElementById('pcs4').textContent=`-${overallPct}%`;
  }

  document.getElementById('pcPT').textContent='完成 ✓';
  const saved=totalOrigSize-totalOutSize;
  const pctSaved=totalOrigSize>0?Math.round(saved/totalOrigSize*100):0;
  if(made)toast(`壓縮完成！節省 ${fmtSz(Math.max(0,saved))}（${pctSaved}%）`+(kept.length?`\n${kept.length} 個本來就夠小，沒有輸出：${nameList(kept)}`:'')+(failed.length?`\n${failed.length} 個失敗：${nameList(failed)}`:''),failed.length>0);
  else if(kept.length)toast(`${nameList(kept)} 已經夠小，壓了反而變大，沒有輸出新檔`);
  if(made)showChain('pdfcmp');
  }catch(err){
    document.getElementById('pcPT').textContent='發生錯誤';
    toast('壓縮過程發生錯誤：'+err.message,true);
  }finally{
    pcS.conv=false;pcUI();
  }
};

pcClr.onclick=()=>{
  pcS.files.forEach(f=>{f.gone=true;try{f.doc?.destroy();}catch(e){}});pcS.files=[];pcGrid.innerHTML='';pcGrid.style.display='none';
  document.getElementById('pcPW').style.display='none';
  document.getElementById('pcPF').style.width='0%';
  document.getElementById('pcs1').textContent='0';document.getElementById('pcs2').textContent='0';
  document.getElementById('pcs3').textContent='—';document.getElementById('pcs4').textContent='壓完後顯示';document.getElementById('pcs4').style.fontSize='13px';
  pcUI();
};
