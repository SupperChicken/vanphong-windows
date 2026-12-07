(function(){
var T=[['docs','Văn bản'],['sheets','Bảng tính'],['slides','Trình chiếu'],['pdf','PDF'],['convert','Chuyển đổi'],['mau','Công văn'],['scan','Quét'],['ky','Ký tên']];
var cur=(location.pathname.split('/').pop()||'index.html').replace('.html','');
function links(){return T.map(function(t){return '<a href="./'+t[0]+'.html"'+(t[0]===cur?' class="on"':'')+' data-k="'+t[0]+'">'+t[1]+'</a>'}).join('')}
function fix(){
  var inner=document.querySelector('header.top .tools');
  if(inner){ // 4 công cụ lõi: thêm 4 mục còn lại
    if(!inner.querySelector('[data-k=convert]')) T.slice(4).forEach(function(t){var a=document.createElement('a');a.href='./'+t[0]+'.html';a.textContent=t[1];a.dataset.k=t[0];inner.appendChild(a)});
    return true;}
  var bar=document.querySelector('header.bar');
  if(!bar&&cur!=='download') return false;
  var h=document.createElement('header');h.className='vpg-top';
  h.innerHTML='<a class="brand" href="./index.html" title="Về trang chủ"><img src="/favicon.svg" alt="" width="28" height="28"><span>Văn Phòng Gọn</span></a><nav class="tools">'+links()+'</nav><div class="top-slot"></div>';
  var slot=h.querySelector('.top-slot');
  if(bar){[].slice.call(bar.children).forEach(function(c){if(c.id)slot.appendChild(c)});bar.replaceWith(h)}
  else document.body.insertBefore(h,document.body.firstChild);
  var on=h.querySelector('.on');if(on&&on.scrollIntoView)on.scrollIntoView({inline:'center',block:'nearest'});
  return true;}
var l=document.createElement('link');l.rel='stylesheet';l.href=(document.currentScript&&document.currentScript.src||'./nav.js').replace(/nav\.js.*$/,'assets/nav.css');document.head.appendChild(l);
if(!fix()){document.addEventListener('DOMContentLoaded',function(){if(!fix()){var n=0,t=setInterval(function(){if(fix()||++n>40)clearInterval(t)},100)}})}
else{}
// trang lõi vẽ thanh trên bằng JS sau: chờ
var n2=0,t2=setInterval(function(){var i=document.querySelector('header.top .tools');if(i){fix();clearInterval(t2)}else if(++n2>60)clearInterval(t2)},100);
})();
