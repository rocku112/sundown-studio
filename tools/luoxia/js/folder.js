// ════════════════════════════════════════════════
//  整個資料夾
//  Pick (or drop) a folder → count what is inside → press start → results are written back into that folder.
//  Uses the File System Access API (Chrome / Edge on a computer). Rules:
//  · A source file is only ever read. Nothing that already exists is overwritten or deleted.
//  · New format (PDF→JPG, HEIC, Office 取圖): saved next to each source file.
//  · Same format (壓縮、縮放、浮水印): saved in one new folder inside the picked one, same subfolders and file names.
// ════════════════════════════════════════════════
const FB_OUT={compress:'圖片壓縮後',resize:'尺寸調整後',pdfcmp:'PDF壓縮後',pdfwm:'加浮水印後'};
const FB_OUT_RE=new RegExp(`^(${Object.values(FB_OUT).join('|')})( \\(\\d+\\))?$`);   // our own results are never picked up as sources
const isOurJpg=f=>H_EXT.test(f.name);
const pdfBase=n=>n.replace(/\.pdf$/i,'');
const fbPdf=async(file,run)=>{const doc=await openPdf(await file.arrayBuffer());try{return await run(doc);}finally{try{doc.destroy();}catch(e){}}};

// u + k: how the files are counted and called · test: which files count · done: does this name look like an earlier result of `base`
// run(file,base,opts,out): do one file. out.want(name) → false when that result already exists; out.save(name,blob)
const FB={
  pdf:{u:'份',k:'PDF',test:isPdfFile,made:'張 JPG',to:'JPG 會存在每份 PDF 旁邊。',opts:pdfOpts,
    done:(n,b)=>n===b+'.jpg'||(n.startsWith(b+'_')&&/^_(p\d+|g\d+_p\d+-\d+)\.jpg$/.test(n.slice(b.length))),
    run:(f,base,o,out)=>fbPdf(f,async doc=>{
      const plan=pdfPlan(doc.numPages,base,o);if(!plan.length)throw new Error('沒有你指定的頁');
      for(const j of plan){out.check();if(await out.want(j.name))await out.save(j.name,(await pdfDraw(doc,j,o)).blob);await batchYield();}
    })},
  heic:{u:'張',k:'HEIC、JFIF 照片',test:isOurJpg,made:'張 JPG',to:'JPG 會存在每張照片旁邊。',opts:hOpts,ready:async()=>(await ensureHeic())?'':'HEIC 轉檔元件載入失敗，請重新整理後再試',
    done:(n,b)=>n===b+'.jpg',
    run:async(f,base,o,out)=>{const n=base+'.jpg';if(await out.want(n))await out.save(n,(await hOne(f,o)).blob);}},
  officeimg:{u:'份',k:'Word、PPT、Excel',test:isOfficeFile,made:'張圖',to:'每份檔案旁邊會多一個「檔名_圖片」資料夾。',opts:()=>({}),
    done:(n,b)=>n===b+'_圖片/',
    run:async(f,base,o,out)=>{
      let ims;try{ims=await ofExtract(f,base);}catch(e){throw e&&e.name==='NotReadableError'?e:new Error('讀不出來，檔案可能損壞或有密碼');}
      if(!ims.length)return {none:'裡面沒有圖片'};
      await out.folder(base+'_圖片',ims[0].name);
      for(const im of ims)if(await out.want(im.name))await out.save(im.name,im.blob);
      const raw=ims.filter(x=>!x.ok).length;
      return raw?{info:`有 ${raw} 張不能轉 JPG（${[...new Set(ims.filter(x=>!x.ok).map(x=>x.ext.toUpperCase()))].join('、')}），存的是原檔`}:null;
    }},
  compress:{u:'張',k:'圖片',test:isImgFile,made:'張圖片',size:true,opts:cpOpts,run:async(f,b,o,out)=>{const r=await cpOne(f,o);await out.save(r.name,r.blob);return {kept:r.kept};}},
  resize:{u:'張',k:'圖片',test:isImgFile,made:'張圖片',opts:rzOpts,run:async(f,b,o,out)=>{const r=await rzOne(f,o);await out.save(r.name,r.blob);return {kept:r.small};}},
  pdfcmp:{u:'份',k:'PDF',test:isPdfFile,made:'份 PDF',size:true,opts:pcOpts,ready:fbPdfLib,
    run:(f,b,o,out)=>fbPdf(f,async doc=>{
      const r=await pcOne(doc,f.size,o,()=>out.check());await out.save(f.name,r.kept?f:new Blob([r.bytes],{type:'application/pdf'}));
      return {kept:r.kept,info:r.over?'壓到最小還是超過你設的大小':r.blurry?'縮得很小，字可能變糊，請打開看一下':''};
    })},
  pdfwm:{u:'份',k:'PDF',test:isPdfFile,made:'份 PDF',opts:()=>({cfg:wmCfg(),range:wmRangeVal()}),ready:async()=>wmCheck(wmCfg())||fbPdfLib(),peek:fbWmPeek,
    run:async(f,b,o,out)=>{
      const ab=await f.arrayBuffer();if(isEncryptedPdf(ab))throw new Error(pdfWhy(await fbPdf(f,()=>new Error('encrypted')).catch(e=>e)));
      const r=await wmStamp(ab,o.cfg,o.range);if(!r.pages)throw new Error('沒有你指定的頁');
      await out.save(f.name,new Blob([r.bytes],{type:'application/pdf'}));
    }},
};
async function fbPdfLib(){return (await ensurePdfLib())?'':'PDF 函式庫載入失敗，請重新整理後再試';}
// 浮水印: show the first PDF of the folder behind the settings, so size and position can be judged before starting
async function fbWmPeek(file){
  if(wmS.file)return;
  const wrap=document.getElementById('wmPrevWrap');wrap.style.display='flex';
  await fbPdf(file,async doc=>{if(!wmS.file)await wmBackdrop(doc);});
}

// Lists that a folder is added to instead (the person checks the order before merging)
const FB_ADD={
  pdfops:{test:isPdfFile,add:f=>poMAddF(f),name:'poMName',list:()=>poMFiles,none:'這個資料夾裡沒有 PDF'},
  pdfmix:{test:f=>isPdfFile(f)||isImgFile(f),add:f=>mxHF(f),name:'mxName',list:()=>mxS.items,none:'這個資料夾裡沒有 PDF 或圖片'},
};
const FB_DZ={pdf:'pdfDZ',heic:'hDZ',compress:'cpDZ',resize:'rzDZ',officeimg:'ofDZ',pdfcmp:'pcDZ',pdfwm:'wmDZ',pdfops:'poMDZ',pdfmix:'mxDZ'};
const FB_ICON='<svg class="ic" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>';

const fbCount=(T,n)=>`${n} ${T.u}${/^[A-Z]/.test(T.k)?' ':''}${T.k}`;

// ── reading a folder ──
const fbHidden=n=>/^(\.|~\$|\$RECYCLE\.BIN$|System Volume Information$|__MACOSX$)/i.test(n);
// Every wanted file under dir. path = subfolders ("案件A/現場/", '' at the top). Unreadable subfolders are reported, not fatal.
async function fbWalk(dir,test,o={}){
  const files=[],bad=[],ours=new Set();let dirs=0;
  async function walk(d,path){
    const names=[],here=[],subs=[];
    try{for await(const e of d.values()){
      if(o.stop&&o.stop())return;
      names.push(e.kind==='directory'?e.name+'/':e.name);
      if(fbHidden(e.name))continue;
      if(e.kind==='directory'){if(FB_OUT_RE.test(e.name))ours.add(e.name);else subs.push(e);}
      else if(test({name:e.name,type:''}))here.push(e);
    }}catch(e){bad.push({path:path||dir.name,why:'這個資料夾打不開'});}
    here.sort((a,b)=>_coll.compare(a.name,b.name));subs.sort((a,b)=>_coll.compare(a.name,b.name));
    if(here.length)dirs++;
    // 1.doc and 1.docx in one folder would share a result name: keep the extension for those
    const count={};here.forEach(h=>{const b=h.name.replace(/\.[^.]+$/,'').toLowerCase();count[b]=(count[b]||0)+1;});
    here.forEach(h=>{const b=h.name.replace(/\.[^.]+$/,'');files.push({handle:h,dir:d,root:dir,path,name:h.name,base:count[b.toLowerCase()]>1?h.name:b,names});});
    if(o.onCount)o.onCount(files.length);
    for(const s of subs)await walk(s,path+s.name+'/');
  }
  await walk(dir,'');
  return {files,bad,dirs,ours:[...ours]};
}
// Never overwrite something that is already there: x.jpg → x (2).jpg
async function freeName(dir,name,isDir){
  const m=isDir?[0,name,'']:name.match(/^(.*?)(\.[^.]*)?$/);
  for(let n=1;n<10000;n++){
    const nm=n===1?name:`${m[1]} (${n})${m[2]||''}`;
    try{await (isDir?dir.getDirectoryHandle(nm):dir.getFileHandle(nm));}
    catch(e){if(e&&e.name==='NotFoundError')return nm;if(!(e&&e.name==='TypeMismatchError'))throw e;}
  }
  throw new Error('同名檔案太多');
}
async function fbWrite(dir,name,blob){
  const nm=await freeName(dir,name),h=await dir.getFileHandle(nm,{create:true});
  let w;
  try{w=await h.createWritable();await w.write(blob);await w.close();}
  catch(e){try{w&&await w.abort();}catch(x){}try{await dir.removeEntry(nm);}catch(x){}throw e;}     // only ever removes the empty file made two lines up
  return nm;
}
const FB_STOP=Symbol('stop');
function fbWhy(e,tab){
  const n=e&&e.name;
  if(isPwErr(e)&&(tab==='pdf'||tab==='pdfcmp'))return '有密碼，請把這份單獨放進來輸入密碼';
  if(n==='NotReadableError')return '讀不到，可能被其他程式開著，或雲端檔案還沒下載到電腦';
  if(e instanceof TypeError&&/not allowed/i.test(e.message))return '檔名裡有瀏覽器不接受的符號，改名後再試';
  if(n==='NotFoundError')return '檔案不見了，可能剛被移走或改名';
  return pdfWhy(e).replace('讀取失敗：','');
}
const fbFatal=e=>({QuotaExceededError:'磁碟空間不夠',NotAllowedError:'瀏覽器沒有寫入這個資料夾的權限',NoModificationAllowedError:'這個資料夾不能寫入'})[e&&e.name];

// ── where the results of one source file go ──
function fbOut(job,it){
  const side=!FB_OUT[job.tab];let dir=it.dir,fresh=false;
  return {
    check(){if(job.stop)throw FB_STOP;},
    // a result subfolder next to the source (Office 取圖)
    async folder(name,first){
      let old=null;try{old=await it.dir.getDirectoryHandle(name);}catch(e){if(e.name!=='NotFoundError'&&e.name!=='TypeMismatchError')throw e;}
      if(old&&!job.redo&&await fbNewer(old,first,it.file)!==false){dir=old;return;}
      dir=await it.dir.getDirectoryHandle(await freeName(it.dir,name,true),{create:true});fresh=true;
    },
    async want(name){
      if(fresh||job.redo||job.written.has(it.path+name)||!(await fbNewer(dir,name,it.file)))return true;
      it.had=true;return false;
    },
    async save(name,blob){
      if(!side){dir=await fbMirror(job,it);name=uniqueName(job.used[it.path]??=new Set(),name);}
      const nm=await fbWrite(dir,name,blob);
      if(side&&dir===it.dir)job.written.add(it.path+nm);
      job.made++;job.after+=blob.size;
    },
  };
}
// true: name exists and is not older than the source · false: exists but the source changed since · null: not there
async function fbNewer(dir,name,src){
  try{return (await (await dir.getFileHandle(name)).getFile()).lastModified>=src.lastModified;}
  catch(e){if(e&&(e.name==='NotFoundError'||e.name==='TypeMismatchError'))return null;throw e;}
}
// The new folder for same-format results is made when the first result is ready, with the same subfolders as the source
async function fbMirror(job,it){
  let r=job.roots.get(it.root);
  if(!r){const name=await freeName(it.root,FB_OUT[job.tab],true);r={name,'':await it.root.getDirectoryHandle(name,{create:true})};job.roots.set(it.root,r);}
  let d=r[''],p='';
  for(const seg of it.path.split('/').filter(Boolean)){p+=seg+'/';d=r[p]||(r[p]=await d.getDirectoryHandle(seg,{create:true}));}
  return d;
}

// ── the card ──
let fbJob=null;                    // the one folder being worked on
const fbEl=(tab,html)=>{
  let c=document.getElementById('fb-'+tab);
  if(!c){c=document.createElement('div');c.id='fb-'+tab;c.className='fb';document.getElementById(FB_DZ[tab]).before(c);}
  c.hidden=!html;c.innerHTML=html||'';
  return c;
};
function fbClose(tab){
  fbJob=null;fbEl(tab,'');
  if(tab==='pdfwm'&&!wmS.file)wmClearAll();
}
const fbHead=t=>`<div class="fb-h">${FB_ICON}<span>${escHtml(t)}</span></div>`;
const fbBtn=(c,sel,f)=>{const b=c.querySelector(sel);if(b)b.onclick=f;};

async function fbOpen(tab,roots){
  if(fbJob){toast('還有一個資料夾沒處理完，請先做完或按取消',true);return;}
  const T=FB[tab],title=roots[0].name+(roots.length>1?` 等 ${roots.length} 個資料夾`:'');
  const job=fbJob={tab,title,stop:false,items:[],made:0,after:0,before:0,kept:0,skipped:0,written:new Set(),used:{},roots:new Map(),notes:[]};
  let c=fbEl(tab,fbHead(title)+'<p class="sub">正在看裡面有什麼…</p><div class="fb-act"><button class="btn btn-s" data-x>取消</button></div>');
  fbBtn(c,'[data-x]',()=>{job.stop=true;fbClose(tab);});
  const ours=new Set();let dirs=0;
  for(const r of roots){
    const w=await fbWalk(r,T.test,{stop:()=>job.stop,onCount:n=>{if(fbJob===job)c.querySelector('.sub').textContent=`正在看裡面有什麼…找到 ${fbCount(T,job.items.length+n)}`;}});
    if(fbJob!==job)return;
    job.items.push(...w.files);job.notes.push(...w.bad.map(b=>({...b,bad:true})));dirs+=w.dirs;w.ours.forEach(n=>ours.add(n));
  }
  const n=job.items.length;
  if(!n){
    fbJob=null;
    c=fbEl(tab,fbHead(title)+`<p>裡面沒有${T.k}${ours.size?`（之前輸出的「${escHtml([...ours].join('」「'))}」不算）`:''}。</p>${fbNotes(job)}<div class="fb-act"><button class="btn btn-s" data-x>關閉</button></div>`);
    fbBtn(c,'[data-x]',()=>{if(!fbJob||fbJob.tab!==tab)fbClose(tab);});return;
  }
  const old=T.done?job.items.filter(it=>it.names.some(x=>T.done(x,it.base))).length:0;
  c=fbEl(tab,fbHead(title)
    +`<p><b>${fbCount(T,n)}</b>${dirs>1?`，分在 ${dirs} 個資料夾`:''}</p>`
    +`<p class="sub">${T.to||`結果會放進裡面新開的「${FB_OUT[tab]}」資料夾，子資料夾和檔名都一樣。`}原檔不會動。</p>`
    +(old?`<label><input type="checkbox" data-redo>${old===n?'全部都':`其中 ${old} ${T.u}`}已經有轉好的檔案，勾了才重新轉</label>`:'')
    +fbNotes(job)
    +'<div class="fb-act"><button class="btn btn-p" data-go>開始</button><button class="btn btn-s" data-x>取消</button></div>');
  fbBtn(c,'[data-x]',()=>fbClose(tab));
  fbBtn(c,'[data-go]',()=>{const r=c.querySelector('[data-redo]');fbRun(job,!!(r&&r.checked),roots);});
  if(T.peek)job.items[0].handle.getFile().then(T.peek).catch(()=>{});
}

async function fbRun(job,redo,roots){
  if(job.running)return;job.running=true;job.redo=redo;
  const T=FB[job.tab],n=job.items.length;
  try{
    const bad=T.ready&&await T.ready();if(bad){toast(bad,true);job.running=false;return;}
    // a dropped folder is read-only until the person allows writing; a picked one was allowed already
    for(const r of roots)if(r.requestPermission&&await r.requestPermission({mode:'readwrite'})!=='granted'){toast('要按「允許」才能把結果存進這個資料夾',true);job.running=false;return;}
  }catch(e){toast(fbFatal(e)||String(e.message||e),true);job.running=false;return;}
  const o=T.opts(),c=fbEl(job.tab,fbHead(job.title)+'<div class="fb-now"></div><div class="pt"><div class="pf"></div></div><p class="sub" data-n></p><div class="fb-act"><button class="btn btn-s" data-x>停止</button></div>');
  const now=c.querySelector('.fb-now'),bar=c.querySelector('.pf'),num=c.querySelector('[data-n]');
  fbBtn(c,'[data-x]',e=>{job.stop=true;e.target.disabled=true;e.target.textContent='做完手上這份就停';});
  let i=0,fatal='';
  for(;i<n&&!job.stop;i++){
    const it=job.items[i];now.textContent=it.path+it.name;bar.style.width=i/n*100+'%';num.textContent=`${i} / ${n}`;
    await batchYield();
    const made=job.made;
    try{
      it.file=await it.handle.getFile();if(!it.file.size)throw new Error('檔案是空的');
      const r=await T.run(it.file,it.base,o,fbOut(job,it))||{};
      job.before+=it.file.size;if(r.kept)job.kept++;
      if(it.had&&job.made===made)job.skipped++;
      if(r.none)job.notes.push({path:it.path+it.name,why:r.none});
      if(r.info)job.notes.push({path:it.path+it.name,why:r.info});
    }catch(e){
      if(e===FB_STOP){if(job.made>made)job.notes.push({path:it.path+it.name,why:'做到一半停下來，這份還不完整',bad:true});break;}
      fatal=fbFatal(e);if(fatal)break;
      console.warn('[資料夾]',it.path+it.name,e);job.notes.push({path:it.path+it.name,why:fbWhy(e,job.tab),bad:true});
    }
    it.file=null;                 // let go of the bytes before the next file
  }
  fbDone(job,i,fatal);
}
function fbNotes(job){
  const l=[...job.notes].sort((a,b)=>(b.bad?1:0)-(a.bad?1:0));
  return l.length?`<div class="fb-list">${l.map(x=>`<div class="${x.bad?'bad':''}">${escHtml(x.path)}<small>${escHtml(x.why)}</small></div>`).join('')}</div>`:'';
}
function fbDone(job,i,fatal){
  const T=FB[job.tab],n=job.items.length,u=T.u,bad=job.notes.filter(x=>x.bad).length,same=FB_OUT[job.tab],where=[...job.roots.values()].map(r=>r.name);
  const saved=job.before-job.after,l=[];
  if(same&&job.made)l.push(`放在「${where[0]}」資料夾`);
  if(T.size&&job.made&&saved>0)l.push(`省下 ${fmtSz(saved)}（${Math.round(saved/job.before*100)}%）`);
  if(job.kept)l.push(job.tab==='resize'?`${job.kept} 張本來就比較小，沒放大`:`${job.kept} ${u}本來就夠小，放的是原檔`);
  if(job.skipped)l.push(`${job.skipped} ${u}旁邊已經有轉好的檔案，略過`);
  if(i<n)l.push(`還有 ${n-i} ${u}沒做`);
  const head=fatal?`${fatal}，已停下來。`:i<n?'已停止，':'完成，';
  const c=fbEl(job.tab,fbHead(job.title)
    +`<p><b>${head}${job.made?`存了 ${job.made} ${T.made}`:'沒有新的檔案'}${bad?`，${bad} ${u}失敗`:''}</b></p>`
    +(l.length?`<p class="sub">${l.map(escHtml).join('<br>')}</p>`:'')+fbNotes(job)
    +'<div class="fb-act"><button class="btn btn-s" data-x>關閉</button></div>');
  fbJob=null;
  fbBtn(c,'[data-x]',()=>{if(!fbJob||fbJob.tab!==job.tab)fbClose(job.tab);});
}
window.addEventListener('beforeunload',e=>{if(fbJob&&fbJob.running)e.preventDefault();});   // closing the tab would stop the work half way

// ── adding a folder to a list (合併、混合合併, or any tool where writing back isn't possible) ──
async function fbAddFiles(tab,files,folder){
  const A=FB_ADD[tab],T=FB[tab],test=A?A.test:T.test;
  const ok=files.filter(f=>!fbHidden(f.name)&&!(f._path||'').split('/').some(s=>s&&(fbHidden(s)||FB_OUT_RE.test(s)))&&test(f)).sort(byPath);
  if(!ok.length){toast(A?A.none:`這個資料夾裡沒有${T.k}`,true);return;}
  if(A){
    const nm=document.getElementById(A.name);
    if(!A.list().length&&folder&&nm.value==='merged')nm.value=folder;      // the merged file is named after the folder
    toast('正在加入…');loadErr.clear();await A.add(ok);
    while(A.list().some(x=>x.busy))await new Promise(r=>setTimeout(r,80));
    // what is missing from the list must stay visible until the person has seen it
    const bad=ok.filter(f=>loadErr.has(fileKey(f))).map(f=>({path:f._path+f.name,why:loadErr.get(fileKey(f)),bad:true}));
    toast(`加入 ${ok.length-bad.length} 個檔案，依檔名排好了，合併前請確認順序`);
    if(bad.length)fbBtn(fbEl(tab,`<p><b>${bad.length} 個檔案沒有加進來</b></p>${fbNotes({notes:bad})}<div class="fb-act"><button class="btn btn-s" data-x>知道了</button></div>`),'[data-x]',()=>fbEl(tab,''));
    return;
  }
  toast(`加入 ${ok.length} 個檔案`);
  await {pdf:pdfHF,heic:hAddF,compress:cpHF,resize:rzHF,pdfcmp:pcHF,officeimg:ofHandle}[tab](ok);
}
const fbTag=(f,path)=>{try{Object.defineProperty(f,'_path',{value:path,configurable:true});}catch(e){}return f;};
async function fbPick(tab){
  if(FB[tab]&&fbJob){toast('還有一個資料夾沒處理完，請先做完或按取消',true);return;}
  if(!window.showDirectoryPicker){fbInput(tab);return;}
  let dir;try{dir=await window.showDirectoryPicker({id:'luoxia',mode:FB[tab]?'readwrite':'read'});}catch(e){if(e&&e.name!=='AbortError')toast('這個資料夾打不開，請換一個試試',true);return;}   // AbortError: cancelled
  if(FB[tab])return fbOpen(tab,[dir]);
  const w=await fbWalk(dir,FB_ADD[tab].test),files=[];
  for(const it of w.files)try{files.push(fbTag(await it.handle.getFile(),it.path));}catch(e){toast(`「${it.name}」${fbWhy(e)}`,true);}
  await fbAddFiles(tab,files,dir.name);
}
// Browsers without the API can still hand over a folder's files for reading
function fbInput(tab){
  const i=document.createElement('input');i.type='file';i.multiple=true;i.webkitdirectory=true;
  i.onchange=()=>{const l=[...i.files];if(!l.length)return;const top=(l[0].webkitRelativePath||'').split('/')[0];
    fbAddFiles(tab,l.map(f=>fbTag(f,(f.webkitRelativePath||'').split('/').slice(1,-1).map(s=>s+'/').join(''))),top);};
  i.click();
}

// ── dropping a folder ──
async function fbEntryFiles(entry,path){
  if(entry.isFile)return [fbTag(await new Promise((r,j)=>entry.file(r,j)),path)];
  const rd=entry.createReader(),kids=[],out=[];
  for(;;){const l=await new Promise((r,j)=>rd.readEntries(r,j));if(!l.length)break;kids.push(...l);}   // comes in portions of 100
  for(const k of kids)try{out.push(...await fbEntryFiles(k,k.isDirectory?path+k.name+'/':path));}catch(e){}
  return out;
}
document.addEventListener('drop',async e=>{
  const its=[...(e.dataTransfer?.items||[])].filter(i=>i.kind==='file'),ents=its.map(i=>i.webkitGetAsEntry?i.webkitGetAsEntry():null);
  if(!ents.some(x=>x&&x.isDirectory))return;               // plain files: the drop zones take them as before
  e.preventDefault();e.stopImmediatePropagation();document.querySelectorAll('.dragover').forEach(d=>d.classList.remove('dragover'));
  if(document.getElementById('app-wrap').classList.contains('hidden')){toast('請先選一個工具，再把資料夾拖進來',true);return;}
  const tab=document.querySelector('.tab-btn.active')?.dataset.tab,loose=ents.filter(x=>x&&!x.isDirectory).length;
  if((!FB[tab]&&!FB_ADD[tab])||(tab==='pdfops'&&poMode==='split')){toast('這個功能一次只能放一份 PDF，不能放資料夾',true);return;}
  if(FB[tab]&&window.showDirectoryPicker&&its[0].getAsFileSystemHandle){
    const ask=its.filter((x,i)=>ents[i]&&ents[i].isDirectory).map(x=>x.getAsFileSystemHandle());      // must be asked for before the first await
    if(loose)toast(`只處理資料夾，另外 ${loose} 個檔案請分開放`,true);
    const dirs=(await Promise.all(ask.map(p=>p.catch(()=>null)))).filter(h=>h&&h.kind==='directory');
    if(dirs.length){fbOpen(tab,dirs);return;}
  }
  if(tab==='pdfwm'){toast('這個瀏覽器不能整個資料夾處理，請改用電腦版 Chrome 或 Edge',true);return;}
  const files=[],one=ents.length===1;
  for(const x of ents)if(x)files.push(...await fbEntryFiles(x,x.isDirectory&&!one?x.name+'/':''));
  await fbAddFiles(tab,files,one?ents[0].name:'');
},true);

// ── buttons: only where the browser can do it ──
(function(){
  const touch=window.matchMedia('(hover:none)').matches,api=!!window.showDirectoryPicker;
  const make=(tab,cls)=>{const b=document.createElement('button');b.type='button';b.className='fb-btn'+(cls||'');b.innerHTML=FB_ICON+(cls?'加整個資料夾':'選整個資料夾');b.onclick=e=>{e.stopPropagation();fbPick(tab);};return b;};
  Object.keys(FB_DZ).forEach(tab=>{
    if(FB[tab]?!api:(!api&&(touch||!('webkitdirectory' in document.createElement('input')))))return;
    document.querySelector('#'+FB_DZ[tab]+' .drop-btn').after(make(tab));
    if(FB_ADD[tab])window.fbListBtn=t=>make(t,' bar');         // the lists show one too, to add more folders
  });
})();
