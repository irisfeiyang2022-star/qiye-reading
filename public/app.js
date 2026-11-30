(() => {
'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const defaults={theme:'leaf',size:20,line:2,width:720,font:'serif'};
const themes=[{id:'leaf',name:'竹叶',color:'#e8eee5'},{id:'paper',name:'纸白',color:'#f8f6ef'},{id:'mist',name:'晴雾',color:'#e1ebf1'},{id:'rose',name:'浅杏',color:'#f0e3df'},{id:'night',name:'夜读',color:'#202622'}];
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('qiye:'+key))??fallback}catch{return fallback}};
let storageWarned=false;
const write=(key,value)=>{try{localStorage.setItem('qiye:'+key,JSON.stringify(value))}catch{if(!storageWarned){storageWarned=true;toast('浏览器未允许保存，进度将在关闭后丢失')}}};
const loaded=read('settings',{}),settings={...defaults,...(loaded&&typeof loaded==='object'?loaded:{})};
if(!themes.some(t=>t.id===settings.theme))settings.theme=defaults.theme;
for(const [k,min,max] of [['size',16,32],['line',1.6,2.4],['width',560,880]]) settings[k]=Math.max(min,Math.min(max,Number(settings[k])||defaults[k]));
if(!['serif','sans'].includes(settings.font))settings.font='serif';
let progress=read('progress',{}),marks=read('marks',[]),current=null,restoring=false,saveTimer,toastTimer,catalogBook=null;
if(!progress||typeof progress!=='object'||Array.isArray(progress))progress={};
if(!Array.isArray(marks))marks=[];
const library=window.LIBRARY;
const getBook=id=>library.find(b=>b.id===id);
const chapterOf=(b,id)=>b?.chapters.find(c=>c.id===id);
const route=(b,c)=>`#read/${b.id}/${c.id}`;
const firstChapter=b=>b.chapters.find(c=>c.group===(b.id==='jiangu'?'正文':'瑰丽号'))||b.chapters[0];
const wordCount=n=>n>=10000?(n/10000).toFixed(1)+' 万字':n.toLocaleString('zh-CN')+' 字';
function toast(message){$('#toast').textContent=message;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),2600)}
function openDialog(id){const d=$(id);if(!d.open)d.showModal()}
let welcomeShown=read('welcome-seen',false)===true;
function showReaderWelcome(){if(welcomeShown)return;welcomeShown=true;write('welcome-seen',true);openDialog('#readerWelcome')}
$('#welcomeActions').onclick=e=>{const answer=e.target.closest('[data-welcome]')?.dataset.welcome;if(!answer)return;if(answer==='yes'){$('#welcomeTitle').textContent='请给作者充钱！';$('#welcomeActions').innerHTML='<button data-welcome="refuse">狠心拒绝</button><button data-welcome="leave">残忍离开</button>';$('#welcomeActions button').focus();return}$('#readerWelcome').close();if(answer==='leave')location.hash='#'};
function themeButtons(inline=false){return themes.map(t=>inline?`<button class="theme-dot" style="background:${t.color}" data-theme="${t.id}" aria-label="${t.name}配色" aria-pressed="${settings.theme===t.id}"></button>`:`<button type="button" class="theme-option" data-theme="${t.id}" aria-pressed="${settings.theme===t.id}"><span class="swatch" style="background:${t.color}"></span>${t.name}</button>`).join('')}
function applySettings(){
 const r=document.documentElement;r.dataset.theme=settings.theme;r.style.setProperty('--reader-size',settings.size+'px');r.style.setProperty('--leading',settings.line);r.style.setProperty('--measure',settings.width+'px');r.style.setProperty('--reading-font',settings.font==='sans'?'"Microsoft YaHei","PingFang SC",system-ui,sans-serif':'"Songti SC","Noto Serif CJK SC","SimSun",serif');
 $('#fontSize').value=settings.size;$('#sizeValue').textContent=settings.size+' px';$('#smaller').disabled=settings.size<=16;$('#larger').disabled=settings.size>=32;
 $('#lineHeight').value=settings.line;$('#lineValue').textContent=Number(settings.line).toFixed(1)+' 倍';$('#pageWidth').value=settings.width;$('#widthValue').textContent=settings.width+' px';
 $$('[data-theme]').filter(e=>e.tagName==='BUTTON').forEach(e=>e.setAttribute('aria-pressed',String(e.dataset.theme===settings.theme)));
 $$('[data-font]').forEach(e=>e.setAttribute('aria-pressed',String(e.dataset.font===settings.font)));
 $('meta[name="theme-color"]').content=getComputedStyle(r).getPropertyValue('--ground').trim();
}
function changeSetting(key,value){const fraction=current?scrollFraction():0;settings[key]=value;applySettings();write('settings',settings);if(current){restoring=true;requestAnimationFrame(()=>{scrollTo(0,fraction*scrollMax());restoring=false;saveProgress()})}}
function cover(b){return `<div class="cover ${b.id==='infinite'?'infinite':''}" aria-hidden="true"><span class="cover-title">${b.title}</span>${b.id==='jiangu'?'<svg viewBox="0 0 160 110"><path d="m0 95 45-55 20 26 25-60 70 89M10 102l45-48 12 23 22-45 35 60M105 10v62m-7-14 7 14 8-14M2 108h158"/></svg>':'<svg viewBox="0 0 160 110"><path d="M0 85q20-10 40 0t40 0 40 0 40 0M0 98q20-10 40 0t40 0 40 0 40 0M30 65h95l-13 13H43ZM50 65V50h58v15M65 50V35h6v15M90 50V30h6v20M70 22q10-13 24-3M115 8a10 10 0 1 0 12 15"/></svg>'}<small>栖页藏书</small></div>`}
function home(){
 current=null;document.body.classList.remove('reading-mode');document.title='栖页 · 把时间留给故事';
 const last=Object.entries(progress).filter(([id,p])=>chapterOf(getBook(id),p?.chapter)).sort((a,b)=>(b[1].at||0)-(a[1].at||0))[0];
 $('#main').innerHTML=`<div class="home"><div class="home-head"><div><h1>把时间留给故事</h1><p class="muted">挑一本喜欢的书，在这里慢慢读。</p></div><span class="home-count">${library.length} 本藏书</span></div><section class="library" aria-label="小说书架">${library.map(b=>{const p=progress[b.id],c=chapterOf(b,p?.chapter)||firstChapter(b);return `<article class="book-card">${cover(b)}<div class="book-info"><h2>${esc(b.title)}</h2><span class="tag">${b.tag}</span><p class="book-intro">${esc(b.intro)}</p><p class="meta">${b.chapters.length} 篇章稿 · ${wordCount(b.words)}</p><div class="book-actions"><a class="primary" style="min-height:44px;padding:10px 16px;border-radius:6px;font-size:14px" href="${route(b,c)}">${p?'继续阅读':'开始阅读'} <span aria-hidden="true">→</span></a><button class="catalog-link" data-catalog="${b.id}">查看目录</button></div></div></article>`}).join('')}</section>
 ${last?(()=>{const b=getBook(last[0]),c=chapterOf(b,last[1].chapter);return `<section class="resume" aria-labelledby="resume-title"><div><p>接着上次的故事</p><h2 id="resume-title">${b.title} · ${esc(c.title)}</h2><p class="meta">${c.group} · 本章读至 ${Math.round(clamp(last[1].fraction)*100)}%</p></div><a class="primary" style="padding:12px 20px;border-radius:6px" href="${route(b,c)}">回到阅读位置 →</a></section>`})():''}
 </div>`;
 applySettings();scrollTo(0,0);
}
const clamp=n=>Math.min(1,Math.max(0,Number(n)||0));
const scrollMax=()=>Math.max(0,document.documentElement.scrollHeight-innerHeight);
const scrollFraction=()=>scrollMax()?clamp(scrollY/scrollMax()):0;
function saveProgress(){if(!current||restoring)return;const fraction=scrollFraction();progress[current.book.id]={chapter:current.chapter.id,fraction,at:Date.now()};write('progress',progress);updateProgress(fraction)}
function updateProgress(f=scrollFraction()){const fill=$('.progress-fill');if(fill)fill.style.width=(f*100)+'%';const status=$('#chapterProgress');if(status)status.textContent='本章 '+Math.round(f*100)+'%'}
function reader(b,c,forceFraction){
 document.body.classList.add('reading-mode');document.title=c.title+' · '+b.title+' · 栖页';current={book:b,chapter:c};restoring=true;
 const index=b.chapters.indexOf(c),parts=c.content.trim().split(/\n\s*\n/).map(p=>p.trim()).filter(Boolean);
 $('#main').innerHTML=`<div class="reading-shell"><div class="reading-tools"><a class="breadcrumb" href="#">← 书架 / ${b.title}</a><div class="tool-group"><button data-catalog="${b.id}">目录</button><button id="addBookmark" aria-pressed="false">加书签</button><button id="shareChapter">分享</button></div></div><article class="reader"><header class="chapter-heading"><p class="meta">${b.title} / ${c.group}</p><h1>${esc(c.title.replace(/^0+(?=\d)/,''))}</h1><p class="meta">${wordCount(c.words)} · ${c.words?'约 '+Math.max(1,Math.ceil(c.words/500))+' 分钟':'空白原稿'}</p></header><div class="prose" id="chapterText">${parts.length?parts.map(p=>`<p>${esc(p)}</p>`).join(''):'<div class="empty">这份原稿暂时没有正文，已保留原始目录位置。可以使用下方按钮阅读下一篇。</div>'}</div><nav class="chapter-nav" aria-label="章节翻页"><button id="prevChapter" ${index===0?'disabled':''}>← 上一篇</button><button data-catalog="${b.id}">目录</button><button id="nextChapter" ${index===b.chapters.length-1?'disabled':''}>下一篇 →</button></nav><p class="reading-status"><span id="chapterProgress">本章 0%</span> · 第 ${index+1} / ${b.chapters.length} 篇 · 进度自动保存</p></article></div><div class="progress-track" aria-hidden="true"><div class="progress-fill"></div></div>`;
 $('#prevChapter').onclick=()=>goChapter(index-1);$('#nextChapter').onclick=()=>goChapter(index+1);$('#addBookmark').onclick=toggleBookmark;$('#shareChapter').onclick=share;updateBookmarkButton();
 const saved=progress[b.id],fraction=forceFraction??(saved?.chapter===c.id?clamp(saved.fraction):0);
 requestAnimationFrame(()=>requestAnimationFrame(()=>{scrollTo(0,fraction*scrollMax());restoring=false;saveProgress();showReaderWelcome()}));
}
function goChapter(index){if(!current)return;const b=current.book,c=b.chapters[index];if(c){saveProgress();location.hash=route(b,c)}}
function navigate(){clearTimeout(saveTimer);const match=location.hash.match(/^#read\/([^/]+)\/([^/]+)$/);if(!match){home();return}const b=getBook(match[1]),c=chapterOf(b,match[2]);if(!b||!c){current=null;document.body.classList.remove('reading-mode');$('#main').innerHTML='<div class="home"><h1>没有找到这一章</h1><p>链接可能不完整，请回到书架重新选择。</p><a class="primary" style="padding:12px 20px" href="#">返回书架</a></div>';return}reader(b,c)}
function showCatalog(id){catalogBook=getBook(id);if(!catalogBook)return;$('#catalogTitle').textContent=catalogBook.title+' · 目录';$('#chapterSearch').value='';renderCatalog();openDialog('#catalog')}
function renderCatalog(){const q=$('#chapterSearch').value.trim().toLowerCase(),chapters=catalogBook.chapters.filter(c=>(c.title+' '+c.group).toLowerCase().includes(q));const groups=catalogBook.groups||[...new Set(catalogBook.chapters.map(c=>c.group))];const html=groups.map(group=>{const rows=chapters.filter(c=>c.group===group);if(q&&!rows.length&&!group.toLowerCase().includes(q))return '';return `<h3 class="group-heading">${esc(group)}</h3>`+rows.map(c=>`<button class="chapter-row ${current?.chapter.id===c.id?'current':''}" data-chapter="${c.id}"><span>${esc(c.title)}</span><span>${c.words?wordCount(c.words):'空白稿'}</span></button>`).join('')}).join('');$('#chapterList').innerHTML=html||'<p class="empty-marks">没有找到相关章节，试试更短的关键词。</p>'}
function updateBookmarkButton(){const b=$('#addBookmark');if(!b||!current)return;const marked=marks.some(m=>m.book===current.book.id&&m.chapter===current.chapter.id);b.textContent=marked?'已加书签':'加书签';b.setAttribute('aria-pressed',String(marked))}
function toggleBookmark(){if(!current)return;const i=marks.findIndex(m=>m.book===current.book.id&&m.chapter===current.chapter.id);if(i>=0){marks.splice(i,1);toast('已移除本章书签')}else{marks.unshift({book:current.book.id,chapter:current.chapter.id,fraction:scrollFraction(),at:Date.now()});toast('已保存书签和阅读位置')}write('marks',marks);updateBookmarkButton()}
function showMarks(){renderMarks();openDialog('#bookmarks')}
function renderMarks(){const valid=marks.filter(m=>chapterOf(getBook(m.book),m.chapter));$('#bookmarkList').innerHTML=valid.length?valid.map(m=>{const b=getBook(m.book),c=chapterOf(b,m.chapter);return `<div class="bookmark-row"><a href="${route(b,c)}" data-mark-book="${b.id}" data-mark-chapter="${c.id}">${esc(c.title)}<small>${b.title} · ${Math.round(clamp(m.fraction)*100)}%</small></a><button data-remove-mark="${c.id}" data-book="${b.id}" aria-label="移除${esc(c.title)}的书签">移除</button></div>`}).join(''):'<div class="empty-marks">还没有书签。<br>阅读时点击「加书签」，把想重读的地方留在这里。</div>'}
async function share(){if(location.protocol==='file:'){toast('当前为本地文件，上传网站后即可分享章节链接');return}$('#shareUrl').value=location.href;openDialog('#shareDialog')}
$('#copyShare').onclick=async()=>{try{await navigator.clipboard.writeText($('#shareUrl').value);toast('章节链接已复制');$('#shareDialog').close()}catch{$('#shareUrl').focus();$('#shareUrl').select();toast('请长按或按 Ctrl+C 复制链接')}};
$('#themes').innerHTML=themeButtons();$('#settingsOpen').onclick=()=>openDialog('#settings');$('#marksOpen').onclick=showMarks;$('#catalogClose').onclick=()=>$('#catalog').close();$('#chapterSearch').oninput=renderCatalog;
$('#fontSize').oninput=e=>changeSetting('size',Number(e.target.value));$('#smaller').onclick=()=>changeSetting('size',Math.max(16,settings.size-1));$('#larger').onclick=()=>changeSetting('size',Math.min(32,settings.size+1));$('#lineHeight').oninput=e=>changeSetting('line',Number(e.target.value));$('#pageWidth').oninput=e=>changeSetting('width',Number(e.target.value));$('#resetSettings').onclick=()=>{Object.assign(settings,defaults);applySettings();write('settings',settings);toast('已恢复默认阅读设置')};
document.addEventListener('click',e=>{const theme=e.target.closest('button[data-theme]');if(theme){changeSetting('theme',theme.dataset.theme);return}const font=e.target.closest('[data-font]');if(font){changeSetting('font',font.dataset.font);return}const cat=e.target.closest('[data-catalog]');if(cat){showCatalog(cat.dataset.catalog);return}if(e.target.closest('[data-settings]')){openDialog('#settings');return}const row=e.target.closest('[data-chapter]');if(row){saveProgress();$('#catalog').close();const c=chapterOf(catalogBook,row.dataset.chapter);if(current?.chapter.id===c.id)reader(catalogBook,c,0);else location.hash=route(catalogBook,c);return}const remove=e.target.closest('[data-remove-mark]');if(remove){marks=marks.filter(m=>!(m.book===remove.dataset.book&&m.chapter===remove.dataset.removeMark));write('marks',marks);renderMarks();updateBookmarkButton();return}const mark=e.target.closest('[data-mark-chapter]');if(mark){e.preventDefault();saveProgress();const m=marks.find(m=>m.book===mark.dataset.markBook&&m.chapter===mark.dataset.markChapter),b=getBook(m.book),c=chapterOf(b,m.chapter);progress[b.id]={chapter:c.id,fraction:m.fraction,at:Date.now()};write('progress',progress);$('#bookmarks').close();if(location.hash===route(b,c))reader(b,c,m.fraction);else location.hash=route(b,c);return}if(e.target.closest('a[href^="#"]'))saveProgress()});
$$('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}}));
addEventListener('scroll',()=>{if(!current||restoring)return;updateProgress();clearTimeout(saveTimer);saveTimer=setTimeout(saveProgress,180)},{passive:true});
addEventListener('hashchange',navigate);addEventListener('pagehide',saveProgress);document.addEventListener('visibilitychange',()=>{if(document.hidden)saveProgress()});
document.addEventListener('keydown',e=>{if(!current||$('dialog[open]')||/INPUT|TEXTAREA|SELECT|BUTTON|A/.test(document.activeElement.tagName)||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return;if(e.key==='ArrowLeft'){e.preventDefault();goChapter(current.book.chapters.indexOf(current.chapter)-1)}if(e.key==='ArrowRight'){e.preventDefault();goChapter(current.book.chapters.indexOf(current.chapter)+1)}});
applySettings();navigate();
})();
