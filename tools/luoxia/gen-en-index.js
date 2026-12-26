const fs=require('fs');
const dir=__dirname;
const BASE='https://rocku112.github.io/sundown-studio/tools/luoxia/';
let h=fs.readFileSync(dir+'/index.html','utf8').replace(/\r\n/g,'\n').replace(/<link rel="(?:canonical|alternate)"[^>]*>\n/g,'');   // own canonical/hreflang added below

// ── translate landing only (between lp-wrap and app-wrap) with anchored replacements ──
h=h.replace(/^.*<!--clip-->\n/gm,'');   // 介紹短片是中文旁白，英文版不放
const a=h.indexOf('<div id="lp-wrap">'), b=h.indexOf('<div id="app-wrap"');
let L=h.slice(a,b);
const D=[
 ['lp-brand-name">落霞千頁<','lp-brand-name">SunDown Studio<'],
 ['<a class="lp-lang" href="en/" hreflang="en">EN</a>','<a class="lp-lang" href="../" hreflang="zh-Hant">中文</a>'],
 ['文件處理，<br>一頁搞定','Your files, done<br>in the browser'],
 ['免費、免帳號，檔案不會離開你的裝置。','Free, no account. Files never leave your device.'],
 ['<h2>圖片</h2>','<h2>Images</h2>'],
 ['tc-name">PDF → JPG</span><span class="tc-desc">每頁存成一張圖<','tc-name">PDF to JPG</span><span class="tc-desc">One image per page<'],
 ['tc-name">PDF 合併／拆分</span><span class="tc-desc">多份併成一份，或拆開<','tc-name">Merge & split PDF</span><span class="tc-desc">Join files, or take one apart<'],
 ['tc-name">混合合併</span><span class="tc-desc">PDF 和圖片排成一份 PDF<','tc-name">Combine PDF & images</span><span class="tc-desc">Arrange both into one PDF<'],
 ['tc-name">頁面管理</span><span class="tc-desc">旋轉、刪除、換順序<','tc-name">Organize pages</span><span class="tc-desc">Rotate, delete, reorder<'],
 ['tc-name">PDF 壓縮</span><span class="tc-desc">掃描檔縮得最多<','tc-name">Compress PDF</span><span class="tc-desc">Works best on scans<'],
 ['tc-name">PDF 浮水印</span><span class="tc-desc">加上文字或圖片<','tc-name">Watermark PDF</span><span class="tc-desc">Add text or an image<'],
 ['tc-name">標註／簽名</span><span class="tc-desc">打字、簽名、蓋章、改字<','tc-name">Annotate & sign</span><span class="tc-desc">Type, sign, stamp, edit text<'],
 ['tc-name">個資遮蔽</span><span class="tc-desc">身分證、電話、車牌，勾了才遮<','tc-name">Redact PDF</span><span class="tc-desc">Black out only what you tick<'],
 ['tc-name">HEIC → JPG</span><span class="tc-desc">iPhone 照片轉成 JPG<','tc-name">HEIC to JPG</span><span class="tc-desc">Open iPhone photos anywhere<'],
 ['tc-name">圖片壓縮</span><span class="tc-desc">指定畫質或檔案大小<','tc-name">Compress image</span><span class="tc-desc">By quality or file size<'],
 ['tc-name">尺寸調整</span><span class="tc-desc">改寬高或百分比<','tc-name">Resize image</span><span class="tc-desc">By pixels or percentage<'],
 ['tc-name">Office 取圖</span><span class="tc-desc">取出 Word、PPT、Excel 的圖<','tc-name">Office images</span><span class="tc-desc">Pull images out of Word, PowerPoint and Excel<'],
 ['<a href="../../" title="回日落工作室首頁">SunDown Studio 日落工作室</a></footer>','<a href="../../../" title="SunDown Studio home">SunDown Studio</a></footer>'],
];
for(const [zh,en] of D){ if(!L.includes(zh)) console.warn('not found in index.html:',zh); L=L.split(zh).join(en); }
h=h.slice(0,a)+L+h.slice(b);

// ── head ──
const enUrl=BASE+'en/', zhUrl=BASE;
h=h.replace('<html lang="zh-TW"','<html lang="en"');
h=h.replace('<title>落霞千頁 · SunDown Studio</title>','<title>Free Local File Tools — PDF, Image & HEIC | SunDown Studio</title>');
h=h.replace(/<meta name="description" content="[^"]*">/,'<meta name="description" content="Free online file tools that run entirely in your browser — PDF to JPG, HEIC to JPG, image compression, resize, merge/split/compress PDF, watermark and annotate. No upload, no account.">');
h=h.replace(/<meta property="og:title" content="[^"]*">/,'<meta property="og:title" content="SunDown Studio — Free Local File Tools">');
h=h.replace(/<meta property="og:description" content="[^"]*">/,'<meta property="og:description" content="Twelve free file tools, all processed locally in your browser — no upload, no account. PDF to JPG, HEIC, image compression, merge/split/compress PDF, and more.">');
h=h.replace(/<meta name="twitter:title" content="[^"]*">/,'<meta name="twitter:title" content="SunDown Studio · Free Local File Tools">');
h=h.replace(/<meta name="twitter:description" content="[^"]*">/,'<meta name="twitter:description" content="PDF to JPG, HEIC, image compression, merge/split/compress PDF. Processed locally in your browser — no upload.">');
h=h.replace('<meta property="og:url" content="https://rocku112.github.io/sundown-studio/tools/luoxia/">',
  `<meta property="og:url" content="${enUrl}">\n<link rel="canonical" href="${enUrl}">\n<link rel="alternate" hreflang="zh-Hant" href="${zhUrl}">\n<link rel="alternate" hreflang="en" href="${enUrl}">\n<link rel="alternate" hreflang="x-default" href="${zhUrl}">`);
// SD_VENDOR so core.js finds ../vendor/
h=h.replace('<meta charset="UTF-8">','<meta charset="UTF-8">\n<script>window.SD_VENDOR=\'../vendor/\';</script>');

// ── path rewrites for /en/ ──
h=h.replace(/href="favicon\.svg"/g,'href="../favicon.svg"');
h=h.replace(/href="css\//g,'href="../css/');
h=h.replace(/"\.\.\/\.\.\/street\//g,'"../../../street/');
h=h.replace(/src="js\//g,'src="../js/');
h=h.replace(/src="vendor\//g,'src="../vendor/');
h=h.replace(/"\.\.\/\.\.\/brand\.js"/g,'"../../../brand.js"');
h=h.replace(/'\.\.\/\.\.\/index\.html'/g,"'../../../index.html'");

fs.mkdirSync(dir+'/en',{recursive:true});
fs.writeFileSync(dir+'/en/index.html',h,'utf8');
// report any leftover CJK inside the landing region of the output
const oa=h.indexOf('<div id="lp-wrap">'), ob=h.indexOf('<div id="app-wrap"');
const leftover=(h.slice(oa,ob).match(/[一-鿿]+/g)||[]);
console.log('wrote en/index.html; leftover CJK in landing:', leftover.length? [...new Set(leftover)].join(' ') : 'none');
