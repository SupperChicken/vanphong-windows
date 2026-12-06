/* Văn Phòng Gọn – gợi ý cài như ứng dụng (PWA) ở lần mở đầu tiên */
(function(){
'use strict';
if(location.protocol!=='https:'&&location.hostname!=='localhost'&&location.hostname!=='127.0.0.1')return;
var K='vpg-install-v1';
function get(){try{return localStorage.getItem(K)}catch(e){return null}}
function set(v){try{localStorage.setItem(K,v)}catch(e){}}
var standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
if(standalone){set('done');return}
if(navigator.serviceWorker&&!navigator.serviceWorker.controller){navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(function(){})}
var ua=navigator.userAgent,ios=/iphone|ipad|ipod/i.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1);
var ev=null,box=null;
function css(){
  var s=document.createElement('style');
  s.textContent='.vpgi{position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:2147483000;max-width:460px;margin:0 auto;display:flex;gap:12px;align-items:center;background:#fff;color:#0f1730;border:1px solid #dfe5f3;border-radius:16px;padding:12px 14px;box-shadow:0 16px 44px #1b2a6a40;font:14px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;animation:vpgi .35s ease}'+
  '@keyframes vpgi{from{transform:translateY(30px);opacity:0}}'+
  '.vpgi img{width:44px;height:44px;border-radius:11px;flex:none}.vpgi div{flex:1;min-width:0}.vpgi b{display:block;font-size:15px}.vpgi span{color:#5a6684;font-size:13px}'+
  '.vpgi button{border:0;border-radius:10px;padding:10px 14px;font:700 14px system-ui;cursor:pointer}'+
  '.vpgi .go{background:linear-gradient(110deg,#2f5bff,#7a4dff);color:#fff}.vpgi .no{background:transparent;color:#5a6684;padding:10px 8px}';
  document.head.appendChild(s);
}
function hide(v){if(box){box.remove();box=null}if(v)set(v)}
function show(isIos){
  if(box||get())return;css();
  box=document.createElement('div');box.className='vpgi';box.setAttribute('role','dialog');
  box.innerHTML='<img src="/icon-192.png" alt=""><div><b>Cài Văn Phòng Gọn như ứng dụng</b><span>'+(isIos?'Bấm nút Chia sẻ rồi chọn "Thêm vào Màn hình chính". Mở nhanh, dùng được khi không có mạng.':'Mở từ màn hình chính, toàn màn hình, dùng được khi không có mạng.')+'</span></div>'+(isIos?'':'<button class="go">Cài đặt</button>')+'<button class="no" aria-label="Để sau">Để sau</button>';
  document.body.appendChild(box);
  box.querySelector('.no').onclick=function(){hide('later')};
  var g=box.querySelector('.go');
  if(g)g.onclick=async function(){if(!ev)return;ev.prompt();try{var r=await ev.userChoice;hide(r.outcome==='accepted'?'done':'later')}catch(e){hide('later')}ev=null};
}
window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();ev=e;setTimeout(function(){show(false)},1800)});
window.addEventListener('appinstalled',function(){hide('done')});
if(ios&&!standalone&&/safari/i.test(ua)&&!/crios|fxios|edgios/i.test(ua))setTimeout(function(){show(true)},2500);
window.__vpgInstall={show:function(){show(!ev)}};
})();
