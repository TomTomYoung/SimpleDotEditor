'use strict';
const $ = id => document.getElementById(id);
const canvas = $('art'), ctx = canvas.getContext('2d'), preview = $('preview');
const tabs = [], defaults = ['182e45','47586c','94a7bc','fffdf1','b74353','f58679','ffab46','ffe287','18655f','38ab89','a7dc75','dbe97c','3454a1','74b7fa','9553ae','efa8d3'];
const samples = {cat:'笑顔',blink:'目を閉じる',surprise:'驚く'};
const storage = 'simpledot.workspace.v1';
let active, tool='pen', ink=0x182e45ff, unit=1, gesture, space=false;
const tell = message => $('notice').textContent=message;
const css = p => '#' + (p>>>8).toString(16).padStart(6,'0');
const copy = art => ({...art,pixels:art.pixels.slice()});

function persist() {
  try {
    sessionStorage.setItem(storage,JSON.stringify({ index:tabs.indexOf(active),
      items:tabs.map(({name,art}) => ({name,w:art.w,h:art.h,pixels:[...art.pixels]})) }));
  } catch {
    $('draft').textContent='タブへの保存ができません。再読み込みの前にJSONを保存してください。';
  }
}
function restore() {
  try {
    const data=JSON.parse(sessionStorage.getItem(storage));
    if (!data?.items?.length || !data.items[data.index]) return false;
    const list=data.items.map(({name,w,h,pixels}) => {
      const art=Bitmap.blank(w,h);
      if (typeof name!=='string' || pixels.length!==w*h) throw Error();
      art.pixels.set(pixels);
      return {name,art,past:[],future:[]};
    });
    tabs.push(...list);
    switchTo(tabs[data.index]);
    return true;
  } catch { return false; }
}
function add(art,name) {
  const tab={art,name,past:[],future:[]};
  tabs.push(tab);
  switchTo(tab);
}
function switchTo(tab) {
  cancel();
  active=tab;
  $('tabs').replaceChildren(...tabs.map(t => {
    const button=document.createElement('button');
    button.textContent=t.name;
    if (t===active) button.setAttribute('aria-current','page');
    button.onclick=()=>switchTo(t);
    return button;
  }));
  $('tabs').querySelector('[aria-current]').scrollIntoView({block:'nearest',inline:'nearest'});
  tell('');
  fit(); sync();
}
function sync() {
  $('undo').disabled=!active.past.length;
  $('redo').disabled=!active.future.length;
  const used=new Set();
  for (const p of active.art.pixels) {
    if ((p&255) && !defaults.includes(css(p).slice(1))) used.add(p);
    if (used.size>=12) break;
  }
  swatches('used',[...used]);
  persist();
}
function commit(previous) {
  const {art,past,future}=active;
  if (art.w===previous.w && art.h===previous.h && art.pixels.every((p,i)=>p===previous.pixels[i])) return;
  past.push(previous);
  if (past.length>60) past.shift();
  future.length=0;
  sync();
}
function historyMove(from,to) {
  if (gesture || !active[from].length) return;
  const old=active.art;
  active[to].push(old);
  active.art=active[from].pop();
  if (old.w!==active.art.w || old.h!==active.art.h) fit();
  else draw();
  sync();
}
function pick(p) {
  if (!(p&255)) { tell('透明なマスです'); return; }
  ink=p;
  $('color').value=css(p);
  $('hex').value=css(p).toUpperCase();
  if (tool==='drop' || tool==='erase') choose('pen');
  document.querySelectorAll('[data-ink]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.ink)===ink));
  tell((ink&255)===255 ? '' : '不透明度 '+Math.round((ink&255)/2.55)+'%');
}
function swatches(id,values) {
  $(id).replaceChildren(...values.map(p=>{
    const b=document.createElement('button');
    b.dataset.ink=p;
    b.style.backgroundColor=css(p);
    b.title=css(p).toUpperCase();
    b.setAttribute('aria-label',b.title);
    b.setAttribute('aria-pressed',p===ink);
    b.onclick=()=>pick(p);
    return b;
  }));
}
function choose(name) {
  tool=name;
  document.querySelectorAll('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tool===name));
}
function fit() {
  const {w,h}=active.art;
  unit=Math.max(1,Math.floor(Math.min(($('stage').clientWidth-30)/w,($('stage').clientHeight-30)/h,64)));
  draw();
  $('mount').scrollTo(0,0);
}
function draw() {
  const {w,h,pixels}=active.art;
  if (preview.width!==w || preview.height!==h) { preview.width=w; preview.height=h; }
  const zoom=Math.min(8,Math.floor(136/Math.max(w,h))) || 136/Math.max(w,h);
  preview.style.width=w*zoom+'px';
  preview.style.height=h*zoom+'px';
  const proof=preview.getContext('2d');
  const data=proof.createImageData(w,h);
  pixels.forEach((p,i)=>{
    const j=i*4;
    data.data[j]=p>>>24; data.data[j+1]=p>>>16&255;
    data.data[j+2]=p>>>8&255; data.data[j+3]=p&255;
  });
  proof.putImageData(data,0,0);
  if (canvas.width!==w*unit || canvas.height!==h*unit) {
    canvas.width=w*unit; canvas.height=h*unit;
  }
  canvas.style.backgroundSize=unit*2+"px "+unit*2+"px";
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(preview,0,0,canvas.width,canvas.height);
  if ($('grid').checked && unit>=5) {
    ctx.fillStyle='#17263733';
    for (let x=unit; x<canvas.width; x+=unit) ctx.fillRect(x,0,1,canvas.height);
    for (let y=unit; y<canvas.height; y+=unit) ctx.fillRect(0,y,canvas.width,1);
  }
  $('size').textContent=w+' × '+h+'　'+unit+'倍';
}
function zoom(factor) {
  const box=$('mount'), old=unit;
  unit=Math.min(Math.floor(4096/Math.max(active.art.w,active.art.h)),96,
    Math.max(1,factor>1 ? Math.ceil(unit*factor) : Math.floor(unit*factor)));
  const centerX=box.scrollLeft+box.clientWidth/2-canvas.offsetLeft;
  const centerY=box.scrollTop+box.clientHeight/2-canvas.offsetTop;
  draw();
  box.scrollTo(canvas.offsetLeft+centerX*unit/old-box.clientWidth/2,
               canvas.offsetTop+centerY*unit/old-box.clientHeight/2);
}
function coords(e) {
  const rect=canvas.getBoundingClientRect();
  const {w,h}=active.art;
  const x=Math.max(0,Math.min(w-1,Math.floor((e.clientX-rect.left)*w/rect.width)));
  const y=Math.max(0,Math.min(h-1,Math.floor((e.clientY-rect.top)*h/rect.height)));
  $('position').textContent=(x+1)+'列 '+(y+1)+'行';
  return [x,y];
}
function stroke(e) {
  const [x,y]=coords(e);
  if (!gesture || e.pointerId!==gesture.id) return;
  const {x0,y0,original,mode,color,mirror}=gesture;
  if (mode==='pan') {
    $('mount').scrollTo(x0-e.clientX,y0-e.clientY);
    return;
  }
  const {w,pixels}=active.art;
  const put=(a,b)=>{
    pixels[b*w+a]=color;
    if (mirror) pixels[b*w+w-1-a]=color;
  };
  if (mode==='line' || mode==='rect') pixels.set(original.pixels);
  if (mode==='rect') {
    Bitmap.line(x0,y0,x,y0,put); Bitmap.line(x,y0,x,y,put);
    Bitmap.line(x,y,x0,y,put); Bitmap.line(x0,y,x0,y0,put);
  } else {
    Bitmap.line(x0,y0,x,y,put);
    if (mode!=='line') Object.assign(gesture,{x0:x,y0:y});
  }
  draw();
}
function cancel() {
  if (gesture?.original) { active.art=gesture.original; draw(); }
  gesture=null;
}
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onpointerdown=e=>{
  if (!e.isPrimary || gesture) return;
  const [x,y]=coords(e), {art}=active;
  if (space || e.button===1 || $('pan').checked) {
    gesture={id:e.pointerId,mode:'pan',x0:$('mount').scrollLeft+e.clientX,y0:$('mount').scrollTop+e.clientY};
  } else if (e.button===2 || tool==='drop' || e.altKey) {
    pick(art.pixels[y*art.w+x]); return;
  } else if (e.button===0) {
    const original=copy(art), mirror=$('mirror').checked;
    if (tool==='fill') {
      Bitmap.fill(art,x,y,ink);
      if (mirror) Bitmap.fill(art,art.w-1-x,y,ink);
      draw(); commit(original); return;
    }
    gesture={id:e.pointerId,original,x0:x,y0:y,mode:tool,mirror,color:tool==='erase'?0:ink};
    stroke(e);
  }
  if (gesture) canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove=stroke;
canvas.onpointerup=e=>{
  if (gesture?.id!==e.pointerId) return;
  stroke(e);
  const {original}=gesture;
  gesture=null;
  if (original) commit(original);
};
canvas.onlostpointercapture=canvas.onpointercancel=e=>{ if (gesture?.id===e.pointerId) cancel(); };
canvas.onpointerleave=()=>{ $('position').textContent=''; };
$('undo').onclick=()=>historyMove('past','future');
$('redo').onclick=()=>historyMove('future','past');
$('fit').onclick=fit;
$('plus').onclick=()=>zoom(1.4);
$('minus').onclick=()=>zoom(1/1.4);
$('grid').onchange=draw;
$('pan').onchange=()=>canvas.classList.toggle('pan',$('pan').checked);
$('color').oninput=e=>pick(parseInt(e.target.value.slice(1)+'ff',16));
$('hex').onchange=e=>{
  if (/^#?[\da-f]{6}$/i.test(e.target.value)) pick(parseInt(e.target.value.replace('#','')+'ff',16));
  else { e.target.value=css(ink); tell('16進数6桁で指定してください'); }
};
document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>{ $('pan').checked=false; $('pan').onchange(); choose(b.dataset.tool); });
$('clone').onclick=()=>add(copy(active.art),active.name+' のコピー');
$('close').onclick=()=>{
  if (!confirm(active.name+' を閉じますか？ 保存していない変更は失われます。')) return;
  const i=tabs.indexOf(active);
  tabs.splice(i,1);
  if (!tabs.length) add(Bitmap.blank(32,32),'新しい絵');
  else switchTo(tabs[Math.min(i,tabs.length-1)]);
};
$('flip').onclick=()=>{
  const {w,h,pixels}=active.art, original=copy(active.art);
  for (let y=0;y<h;y++) pixels.subarray(y*w,y*w+w).reverse();
  draw(); commit(original);
};
$('wipe').onclick=()=>{
  const original=copy(active.art);
  active.art.pixels.fill(0); draw(); commit(original);
};
let resizing=false;
function dimensions(edit) {
  resizing=edit;
  $('dimensionTitle').textContent=edit?'サイズと名前':'新しい絵';
  $('title').value=edit?active.name:'新しい絵 '+(tabs.length+1);
  $('cols').value=edit?active.art.w:32;
  $('rows').value=edit?active.art.h:32;
  $('dimensions').showModal();
}
$('new').onclick=()=>dimensions(false);
$('resize').onclick=()=>dimensions(true);
$('dimensionForm').onsubmit=e=>{
  e.preventDefault();
  const w=Number($('cols').value), h=Number($('rows').value), name=$('title').value.trim()||'新しい絵';
  if (resizing) {
    const original=active.art;
    active.name=name;
    active.art=Bitmap.resize(original,w,h);
    commit(original);
    switchTo(active);
  } else add(Bitmap.blank(w,h),name);
  $('dimensions').close();
};
document.querySelectorAll('[data-dismiss]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
async function loadSample(key) {
  if (!Object.hasOwn(samples,key)) return;
  try {
    const response=await fetch('samples/'+key+'.json');
    if (!response.ok) throw Error();
    add(Bitmap.decode(await response.json()),samples[key]);
  } catch { tell('作例を読み込めませんでした'); }
}
document.querySelectorAll('[data-sample]').forEach(b=>b.onclick=()=>loadSample(b.dataset.sample));
function parsed(text) {
  try { return Bitmap.decode(JSON.parse(text)); }
  catch (e) { throw Error(e instanceof SyntaxError ? 'JSONの書式を確認してください。' : e.message); }
}
async function importFile(file) {
  if (!file) return;
  try {
    if (file.size>16*1024*1024) throw Error('16 MB以下のファイルを選んでください。');
    let art;
    if (/\.json$/i.test(file.name)) art=parsed(await file.text());
    else {
      if (!['image/png','image/webp','image/jpeg'].includes(file.type)) throw Error('PNG、JPEG、WebP、JSONに対応しています。');
      const img=await createImageBitmap(file);
      try {
        const ratio=Math.min(1,256/Math.max(img.width,img.height));
        art=Bitmap.blank(Math.max(1,Math.round(img.width*ratio)),Math.max(1,Math.round(img.height*ratio)));
        const tmp=document.createElement('canvas');
        tmp.width=art.w; tmp.height=art.h;
        const g=tmp.getContext('2d');
        g.drawImage(img,0,0,art.w,art.h);
        const {data}=g.getImageData(0,0,art.w,art.h);
        for (let i=0;i<art.pixels.length;i++) art.pixels[i]=Bitmap.pack(...data.subarray(i*4,i*4+4));
      } finally { img.close(); }
    }
    add(art,file.name.replace(/\.[^.]+$/,''));
    $('importer').close();
  } catch(e) { $('problem').textContent=e.message; }
}
$('open').onclick=()=>{
  $('problem').textContent=$('file').value=$('source').value='';
  $('importer').showModal();
};
$('file').onchange=e=>importFile(e.target.files[0]);
$('parse').onclick=()=>{
  try { add(parsed($('source').value),'読み込んだ絵'); $('importer').close(); }
  catch(e) { $('problem').textContent=e.message; }
};
function download(blob,name) {
  if (!blob) { tell('保存できませんでした'); return; }
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download=name;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
$('scale').onchange=()=>{
  const n=Number($('scale').value);
  $('resolution').textContent=active.art.w*n+' × '+active.art.h*n+' px　網目なし';
};
$('save').onclick=()=>{ $('scale').onchange(); $('exporter').showModal(); };
$('json').onclick=()=>download(new Blob([JSON.stringify(Bitmap.encode(active.art))],{type:'application/json'}),active.name+'.json');
$('png').onclick=()=>{
  const n=Number($('scale').value), name=active.name+'.png';
  const out=document.createElement('canvas');
  out.width=preview.width*n; out.height=preview.height*n;
  const g=out.getContext('2d');
  g.imageSmoothingEnabled=false;
  g.drawImage(preview,0,0,out.width,out.height);
  out.toBlob(blob=>download(blob,name));
};
window.onkeydown=e=>{
  if (e.isComposing || document.querySelector('dialog[open]') || e.target.matches('input,textarea,select')) return;
  const key=e.key.toLowerCase();
  if (e.key==='Escape') cancel();
  if (gesture) return;
  if (e.ctrlKey || e.metaKey) {
    const id=key==='z' && !e.shiftKey?'undo':key==='y'||key==='z'?'redo':key==='s'?'save':null;
    if (id) { e.preventDefault(); $(id).click(); }
  } else if (e.code==="Space" && !e.target.matches("button:focus-visible")) {
    e.preventDefault(); space=true; canvas.classList.add('pan');
  } else {
    const mode={b:'pen',e:'erase',g:'fill',i:'drop',l:'line',r:'rect'}[key];
    if (mode) document.querySelector('[data-tool="'+mode+'"]').click();
  }
};
window.onkeyup=e=>{ if(e.code==='Space') { space=false; $('pan').onchange(); } };
window.onblur=()=>{ space=false; $('pan').onchange(); cancel(); };
choose(tool);
swatches('palette',defaults.map(c=>parseInt(c+'ff',16)));
const restored=restore();
const sample=new URLSearchParams(location.search).get('sample');
if (!restored) add(Bitmap.blank(32,32),'新しい絵');
if (Object.hasOwn(samples,sample)) {
  loadSample(sample);
  history.replaceState(null,'',location.pathname);
}
new ResizeObserver(()=>{ if (!gesture) fit(); }).observe($('stage'));
