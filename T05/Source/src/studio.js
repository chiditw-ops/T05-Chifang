'use strict';
const $=id=>document.getElementById(id);
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function saveFile(name,data,type='application/octet-stream'){
 const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)
}
function load(key,defaultValue){try{return JSON.parse(localStorage.getItem(key))||defaultValue}catch{return defaultValue}}
function persist(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}}
async function imageFrom(file,limit=1200){
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>24*1024*1024)throw Error('请选择 24 MB 以内的 JPG、PNG 或 WebP');
 const img=new Image();img.src=URL.createObjectURL(file);
 try{
  await img.decode();const c=document.createElement('canvas'),r=Math.min(1,limit/Math.max(img.width,img.height));
  c.width=Math.max(1,Math.round(img.width*r));c.height=Math.max(1,Math.round(img.height*r));
  const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);return c
 }finally{URL.revokeObjectURL(img.src)}
}
