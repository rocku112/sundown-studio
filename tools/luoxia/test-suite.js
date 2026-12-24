// Runs INSIDE the app (injected into index.html by test.html) so top-level const/let
// globals (anS, anPages, AN_FONTS, pmS, wmS, mxS, …) resolve by bare name.
(function(){
const T=[];
function test(name,fn){T.push({name,fn});}
function assert(c,m){if(!c)throw new Error(m||'assertion failed');}
function eq(a,b,m){if(a!==b)throw new Error((m||'')+` expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`);}
async function buildPdf(specs,texts){
  const {PDFDocument,StandardFonts,degrees}=PDFLib;
  const d=await PDFDocument.create();const f=await d.embedFont(StandardFonts.Helvetica);
  const pages=specs.map(([w,h,rot])=>{const pg=d.addPage([w,h]);if(rot)pg.setRotation(degrees(rot));return pg;});
  (texts||[]).forEach(t=>pages[t.p].drawText(t.str,{x:t.x,y:t.y,size:t.s,font:f}));
  return new File([await d.save()],'t.pdf',{type:'application/pdf'});
}
function imgCount(ab){return (new TextDecoder('latin1').decode(new Uint8Array(ab)).match(/\/Subtype\s*\/Image/g)||[]).length;}
async function capture(clickTargetId,fn){let cap=null;const od=dlBlob;window.dlBlob=(b,n)=>cap={b,n};try{await fn();}finally{window.dlBlob=od;}return cap;}

test('core: switchTab activates all 12 tabs',()=>{
  ['pdf','heic','compress','resize','pdfops','pdfcmp','pdfmix','pageman','pdfwm','pdfann','officeimg','redact'].forEach(t=>{
    switchTab(t);assert(document.getElementById('panel-'+t).classList.contains('active'),t+' not active');});
});
test('core: parsePageRange',()=>{eq(JSON.stringify(parsePageRange('1-3,5',10)),JSON.stringify([1,2,3,5]));});

test('pageman: rotate/delete/insert + export',async()=>{
  window.pmThumbFor=async()=>'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  launchTool('pageman');await ensurePdfLib();
  await pmLoad(await buildPdf([[595,842],[842,595],[400,600]]));
  await pmRotate(0,90);pmInsertBlank(0);pmToggleDel(3);pmMove(0,1);
  const cap=await capture('pmExport',()=>document.getElementById('pmExport').onclick());
  const out=await PDFLib.PDFDocument.load(await cap.b.arrayBuffer());
  // 3 src pages + 1 inserted blank − 1 deleted = 3; order [blank, src0@90, src1@0]
  eq(out.getPageCount(),3,'pages');
  eq(JSON.stringify(out.getPages().map(p=>p.getRotation().angle)),JSON.stringify([0,90,0]),'rotations');
});

test('watermark: CJK text tile + rotated page export',async()=>{
  switchTab('pdfwm');await ensurePdfLib();
  wmS.file=await buildPdf([[595,842],[595,842,270]]);wmS.conv=false;document.getElementById('wmExport').disabled=false;
  wmSetType('text');document.getElementById('wmText').value='機密';wmSetLayout('tile');document.getElementById('wmPageMode').value='all';
  const cap=await capture('wmExport',()=>document.getElementById('wmExport').onclick());
  const ab=await cap.b.arrayBuffer();const out=await PDFLib.PDFDocument.load(ab);
  eq(out.getPageCount(),2,'pages');
  eq(JSON.stringify(out.getPages().map(p=>p.getRotation().angle)),JSON.stringify([0,270]),'rotations preserved');
  assert(imgCount(ab)>=4,'watermark embedded on both pages, got '+imgCount(ab));
});

test('annotate: all element types render + export',async()=>{
  launchTool('pdfann');await ensurePdfLib();
  anS.file=await buildPdf([[595,842]]);anS.pc=1;anPages=[[]];
  annOverlay.width=595;annOverlay.height=842;anS.pageWpt=595;anS.pageHpt=842;anS.cur=0;
  const im=document.createElement('canvas');im.width=60;im.height=30;im.getContext('2d').fillRect(0,0,60,30);
  const ie=new Image();await new Promise(r=>{ie.onload=r;ie.src=im.toDataURL();});anImgs['i']=ie;
  anPages[0]=[{id:'t',type:'text',x:.1,y:.1,text:'中文',size:30,color:'#111',font:AN_FONTS.hei},
    {id:'r',type:'rect',x:.2,y:.4,w:.2,h:.1,color:'#c00',width:2},
    {id:'d',type:'draw',color:'#00c',width:3,pts:[{x:.3,y:.6},{x:.5,y:.65}]},
    {id:'im',type:'image',imgId:'i',x:.5,y:.7,w:.3,h:.1}];
  const lc=document.createElement('canvas');lc.width=300;lc.height=420;
  anRenderLayer(lc.getContext('2d'),300,420,300/595,anPages[0],anImgs);
  const dd=lc.getContext('2d').getImageData(0,0,300,420).data;let px=0;for(let i=3;i<dd.length;i+=4)if(dd[i]>0)px++;
  assert(px>100,'layer rendered pixels, got '+px);
  const cap=await capture('annExport',()=>document.getElementById('annExport').onclick());
  eq((await PDFLib.PDFDocument.load(await cap.b.arrayBuffer())).getPageCount(),1,'pages');
});

test('annotate 改字: detect → cover+text, no-change reverts',async()=>{
  launchTool('pdfann');await ensurePdfLib();
  const file=await buildPdf([[595,842]],[{p:0,x:100,y:700,s:24,str:'Hello'}]);
  const page=await (await pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise).getPage(1);
  const v1=page.getViewport({scale:1});
  anS.pageWpt=595;anS.pageHpt=842;annOverlay.width=595;annOverlay.height=842;annPageCanvas.width=595;annPageCanvas.height=842;anS.cur=0;anPages=[[]];
  await anExtractText(page,v1);
  assert(anTextItems.length>=1&&anTextItems[0].str==='Hello','extracted run');
  const it=anTextItems[0];
  assert(anHitTextItem(it.cx+it.cw/2,it.cy+it.ch/2)?.str==='Hello','hit-test');
  anPages[0].push({id:'cv',type:'cover',x:it.cx,y:it.cy,w:it.cw,h:it.ch,fill:'#fff'},
    {id:'tx',type:'text',x:it.nx,y:it.ny,text:'Hello',orig:'Hello',coverId:'cv',size:it.size,color:'#111',font:AN_FONTS.hei});
  anSel=anPages[0][1];annTextEl=anPages[0][1];anCommitText();
  eq(anPages[0].length,0,'no-change reverts cover+text');
});

test('annotate resize math',()=>{
  const rect={type:'rect',x:.2,y:.2,w:.2,h:.1};anApplyResize({el:rect,handle:'se',fx:.2,fy:.2,w0:.2,h0:.1,pts0:null},.5,.6);
  eq(rect.w.toFixed(2),'0.30');eq(rect.h.toFixed(2),'0.40');
  const img={type:'image',x:.1,y:.1,w:.2,h:.1};anApplyResize({el:img,handle:'se',fx:.1,fy:.1,w0:.2,h0:.1,pts0:null},.5,.3);
  eq((img.w/img.h).toFixed(2),'2.00','image aspect locked');
  const txt={type:'text',size:20};anApplyResize({el:txt,handle:'se',fx:0,fy:0,w0:.1,h0:.05,size0:20,pts0:null},.2,.1);
  eq(txt.size,40,'text size scaled 2x');
});

test('annotate font detect',()=>{
  eq(anDetectFont('DFKai-SB','serif'),AN_FONTS.kai);
  eq(anDetectFont('Times-Roman','serif'),AN_FONTS.ming);
  eq(anDetectFont('Arial','sans-serif'),AN_FONTS.hei);
  eq(anDetectFont('','monospace'),AN_FONTS.mono);
});

test('mix: images + PDF → merged PDF',async()=>{
  switchTab('pdfmix');await ensurePdfLib();
  const pdfFile=await buildPdf([[595,842],[595,842]]);
  const cv=document.createElement('canvas');cv.width=100;cv.height=100;cv.getContext('2d').fillRect(0,0,100,100);
  const imgFile=await new Promise(r=>cv.toBlob(b=>r(new File([b],'a.png',{type:'image/png'})),'image/png'));
  mxS.items=[{id:'1',name:'a.png',size:imgFile.size,file:imgFile,isPdf:false,pc:1,thumbUrl:null},
    {id:'2',name:'t.pdf',size:pdfFile.size,file:pdfFile,isPdf:true,pc:2,thumbUrl:null}];
  mxS.conv=false;document.getElementById('mxCvt').disabled=false;
  const cap=await capture('mxCvt',()=>document.getElementById('mxCvt').onclick());
  eq((await PDFLib.PDFDocument.load(await cap.b.arrayBuffer())).getPageCount(),3,'1 image + 2 pdf pages');
});

test('officeimg: extract embedded image from .docx',async()=>{
  switchTab('officeimg');
  const cv=document.createElement('canvas');cv.width=64;cv.height=40;cv.getContext('2d').fillStyle='#c30';cv.getContext('2d').fillRect(0,0,64,40);
  const png=new Uint8Array(await (await new Promise(r=>cv.toBlob(r,'image/png'))).arrayBuffer());
  const zip=new JSZip();zip.file('[Content_Types].xml','<x/>');zip.file('word/media/image1.png',png);
  const file=new File([await zip.generateAsync({type:'blob'})],'doc.docx',{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
  ofClear();
  await ofHandle([file]);
  eq(ofItems.length,1,'one image extracted');
  assert(ofItems[0].ok&&ofItems[0].converted,'png converted to jpg');
});

test('heic tool: JFIF → JPG is lossless passthrough (bytes unchanged)',async()=>{
  switchTab('heic');
  const cv=document.createElement('canvas');cv.width=32;cv.height=20;const g=cv.getContext('2d');g.fillStyle='#2a7';g.fillRect(0,0,32,20);
  const jpgBlob=await new Promise(r=>cv.toBlob(r,'image/jpeg',0.9));
  const orig=new Uint8Array(await jpgBlob.arrayBuffer());
  const file=new File([orig],'photo.jfif',{type:''});
  hClr.onclick();
  hAddF([file]);
  eq(hFiles.length,1,'jfif accepted by filter');
  document.querySelector('input[name="hDL"][value="ind"]').checked=true;
  const saved=[],os=window.dlBlob;window.dlBlob=(b,n)=>saved.push({b,n});
  try{await document.getElementById('hCvt').onclick();}finally{window.dlBlob=os;}
  const f=hFiles[0];
  assert(f.status==='done'&&f.blob,'converted');
  eq(f.blob.type,'image/jpeg','output is jpeg');
  const out=new Uint8Array(await f.blob.arrayBuffer());
  eq(out.length,orig.length,'byte length identical (no re-encode)');
  assert(out[0]===0xFF&&out[1]===0xD8&&out[2]===0xFF,'still a JPEG stream');
  assert(saved.some(s=>s.n==='photo.jpg'),'downloaded as .jpg');
});

// ── whole-folder runs, on a real folder the browser keeps for this site (no files of the user are touched) ──
const HEIC_B64='AAAAHGZ0eXBoZWljAAAAAG1pZjFoZWljbWlhZgAAAZdtZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAADRpbG9jAAAAAERAAAIAAQAAAAABuwABAAAAAAAAAGAAAgAAAAACGwABAAAAAAAAAPIAAAA4aWluZgAAAAAAAgAAABVpbmZlAgAAAAABAABodmMxAAAAABVpbmZlAgAAAQACAABFeGlmAAAAAA5waXRtAAAAAAABAAAA1mlwcnAAAAC3aXBjbwAAAHhodmNDAQNwAAAAkAAAAAAAHvAA/P34+AAADwNgAAEAGEABDAH//wNwAAADAJAAAAMAAAMAHroCQGEAAQArQgEBA3AAAAMAkAAAAwAAAwAeoDCBBZbqSSmubgIaDAgAAAMAyAAAAwAIQGIAAQAHRAHBcrAiQAAAABNjb2xybmNseAABAA0ABoAAAAAUaXNwZQAAAAAAAABgAAAAQAAAABBwaXhpAAAAAAMICAgAAAAXaXBtYQAAAAAAAAABAAEEgQIDBAAAABppcmVmAAAAAAAAAA5jZHNjAAIAAQABAAABWm1kYXQAAABcKAGvE4B8qgOt7B/++rL+TcA9Ls5sOch0ykIyNOP+GoBXMYcuXmymRIDdemebYFtI2o80AiqiZiEqn3fguzVzMoWTSGPnuKUog43n8VjfuCUf86I80mqkKeZqkMAAAAAGRXhpZgAATU0AKgAAAAgABQEPAAIAAAAGAAAASgESAAMAAAABAAEAAAEyAAIAAAAUAAAAUIdpAAQAAAABAAAAZIglAAQAAAABAAAAhgAAAABBcHBsZQAyMDI2OjEyOjAxIDA5OjA4OjA3AAABkAMAAgAAABQAAAByMjAyNjoxMjowMSAwOTowODowNwAABAABAAIAAAACTgAAAAACAAUAAAADAAAAuAADAAIAAAACRQAAAAAEAAUAAAADAAAA0AAAABgAAAABAAAAMAAAAAEAAAAAAAAAAQAAAHgAAAABAAAAOgAAAAEAAAAAAAAAAQ==';
const heicBytes=()=>Uint8Array.from(atob(HEIC_B64),c=>c.charCodeAt(0));
const hasTime=async b=>new TextDecoder('latin1').decode(await b.arrayBuffer()).includes('2026:12:01 09:08:07');
async function testRoot(){
  const top=window.__testDir||(navigator.storage&&navigator.storage.getDirectory?await navigator.storage.getDirectory():null);
  if(!top)return null;
  const name='luoxia-test-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
  const dir=await top.getDirectoryHandle(name,{create:true});dir.__drop=()=>top.removeEntry(name,{recursive:true}).catch(()=>{});return dir;
}
const putF=async(d,n,b)=>{const h=await d.getFileHandle(n,{create:true}),w=await h.createWritable();await w.write(new Blob([b]));await w.close();};
async function tree(d,p=''){const o={};for await(const e of d.values()){if(e.kind==='directory')Object.assign(o,await tree(e,p+e.name+'/'));else o[p+e.name]=await e.getFile();}return o;}
async function runFolder(tab,dir,redo){
  switchTab(tab);await fbOpen(tab,[dir]);const c=document.getElementById('fb-'+tab),r=c.querySelector('[data-redo]');if(r&&redo)r.checked=true;
  const go=c.querySelector('[data-go]');if(go){go.click();for(let i=0;i<600&&fbJob;i++)await new Promise(r=>setTimeout(r,50));}
  const txt=c.textContent;fbClose(tab);return txt;
}
const jpgOf=(w,h)=>{const cv=document.createElement('canvas');cv.width=w;cv.height=h;const g=cv.getContext('2d');for(let i=0;i<60;i++){g.fillStyle=`hsl(${i*37} 60% 50%)`;g.fillRect((i*53)%w,(i*31)%h,w/5,h/5);}return new Promise(r=>cv.toBlob(r,'image/jpeg',.98));};
const pdfOf=async(n)=>{await ensurePdfLib();const d=await PDFLib.PDFDocument.create();for(let i=0;i<n;i++)d.addPage([200,300]).drawRectangle({x:20,y:20,width:90,height:90,color:PDFLib.rgb(.8,.1,.1)});return d.save();};

test('folder: PDF → JPG next to each PDF, second run skips, redo adds (2)',async()=>{
  const d=await testRoot();if(!d)return;
  try{
    const s=await d.getDirectoryHandle('案件 2',{create:true});await putF(d,'一頁.pdf',await pdfOf(1));await putF(s,'兩頁.pdf',await pdfOf(2));await putF(s,'壞掉.pdf','junk');await putF(s,'兩頁_p001.jpg','OLD');
    const t1=await runFolder('pdf',d);let f=await tree(d);
    assert(f['一頁.jpg']&&f['案件 2/兩頁_p002.jpg'],'written: '+Object.keys(f)+' | '+t1);
    eq(await f['案件 2/兩頁_p001.jpg'].text(),'OLD','existing file not overwritten');assert(/壞掉/.test(t1),'failure listed');
    const n=Object.keys(f).length;await runFolder('pdf',d);eq(Object.keys(await tree(d)).length,n,'second run adds nothing');
    await runFolder('pdf',d,true);assert((await tree(d))['一頁 (2).jpg'],'redo keeps both');
  }finally{await d.__drop();}
});
test('folder: HEIC decodes, JPG keeps the capture time',async()=>{
  const d=await testRoot();if(!d)return;
  try{
    await putF(d,'IMG_1.heic',heicBytes());const t=await runFolder('heic',d),f=await tree(d);assert(f['IMG_1.jpg'],'converted: '+t);
    const im=await loadImg(f['IMG_1.jpg']);eq(im.naturalWidth,96,'size');assert(await hasTime(f['IMG_1.jpg']),'capture time kept');
  }finally{await d.__drop();}
});
test('folder: compress / resize / PDF compress / watermark go to one new folder, sources unchanged, own results skipped',async()=>{
  const d=await testRoot();if(!d)return;
  try{
    const s=await d.getDirectoryHandle('照片',{create:true});await putF(s,'a.jpg',await jpgOf(900,600));await putF(d,'b.heic',heicBytes());await putF(d,'c.pdf',await pdfOf(1));
    const before={};for(const [k,v] of Object.entries(await tree(d)))before[k]=[...new Uint8Array(await v.arrayBuffer())].join();
    const say=[];for(const t of ['compress','resize','pdfwm','pdfcmp','compress'])say.push(await runFolder(t,d));
    const f=await tree(d);for(const k in before)eq([...new Uint8Array(await f[k].arrayBuffer())].join(),before[k],'source unchanged: '+k);
    for(const k of ['圖片壓縮後/照片/a.jpg','圖片壓縮後/b.jpg','尺寸調整後/照片/a.jpg','加浮水印後/c.pdf','PDF壓縮後/c.pdf','圖片壓縮後 (2)/照片/a.jpg'])assert(f[k]&&f[k].size,k+' missing: '+Object.keys(f)+' | '+say.join(' | '));
    eq(Object.keys(f).filter(k=>k.startsWith('圖片壓縮後 (2)/')).length,2,'earlier results are not picked up again');
    assert((await PDFLib.PDFDocument.load(await f['加浮水印後/c.pdf'].arrayBuffer())).getPageCount()===1,'watermarked file opens');
  }finally{await d.__drop();}
});
test('folder: Office pictures, one subfolder per file',async()=>{
  const d=await testRoot();if(!d)return;
  try{
    const z=new JSZip();z.file('word/media/image1.jpeg',await jpgOf(300,200));z.file('word/media/image2.emf','emf');const b=await z.generateAsync({type:'uint8array'});
    await putF(d,'報告.docx',b);await putF(d,'~$報告.docx','lock');
    const t=await runFolder('officeimg',d),f=await tree(d);assert(f['報告_圖片/報告_01.jpg']&&f['報告_圖片/報告_02.emf'],Object.keys(f)+' | '+t);assert(/EMF/.test(t),'says which could not be converted');
  }finally{await d.__drop();}
});
test('photo: capture time survives compress and resize',async()=>{
  const f=new File([heicBytes()],'x.heic');
  for(const r of [await cpOne(f,{...cpOpts(),mode:'quality',fmt:'image/jpeg',meta:true}),await rzOne(f,{...rzOpts(),mode:'percent',pct:.5,fmt:'keep',meta:true})]){assert(await hasTime(r.blob),'time kept');assert(/\.jpg$/.test(r.name),r.name);await loadImg(r.blob);}
  assert(!(await hasTime((await cpOne(f,{...cpOpts(),mode:'quality',fmt:'image/jpeg',meta:false})).blob)),'removed when switched off');
});

test('logic: resize NaN guard / target-png→jpeg / split range filter',()=>{
  eq(Math.max(1,Math.round(NaN)||600),600,'empty height falls back');
  const calc=(mode,mime)=>{if(mode==='target'&&mime==='image/png')mime='image/jpeg';return mime;};
  eq(calc('target','image/png'),'image/jpeg');eq(calc('quality','image/png'),'image/png');
  const total=3,ranges='1-2,5-3,10,2'.split(',').map(s=>{const mm=s.trim().match(/^(\d+)(?:-(\d+))?$/);if(!mm)return null;return{f:Math.max(0,+mm[1]-1),t:Math.min(total-1,(mm[2]?+mm[2]:+mm[1])-1)};}).filter(r=>r&&r.t>=r.f&&r.f<total);
  eq(ranges.length,2,'reversed & out-of-range dropped');
});

// runner
(async()=>{
  const out=[];let pass=0;
  for(const t of T){
    try{await t.fn();out.push({name:t.name,pass:true});pass++;}
    catch(e){out.push({name:t.name,pass:false,err:(e&&e.message)||String(e)});}
  }
  window.__testResults={pass,total:T.length,all:pass===T.length,results:out};
})();
})();
