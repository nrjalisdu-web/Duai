/* Shared helpers */
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function loadJSON(name){try{const r=await fetch("data/"+name);if(!r.ok)throw 0;return await r.json()}catch(e){return null}}
async function loadAll(){
  const [faculties,halls,teachers,places,buses,notices,links,institutes,guides,news,archive,reviews,faq,alumni]=await Promise.all(
    ["faculties.json","halls.json","teachers.json","places.json","buses.json","notices.json","links.json","institutes.json","guides.json","news.json","archive.json","department-reviews.json","faq.json","alumni.json"].map(loadJSON));
  return {faculties:faculties?.faculties||faculties||[],halls:halls||[],teachers:teachers||[],places:places||[],
    buses:buses||[],notices:notices||[],links:links||[],institutes:institutes||[],guides:guides||[],news:news||{items:[]},archive:archive||{},reviews:reviews||{},faq:faq||{items:[]},alumni:alumni||{items:[]}};
}
function initTheme(){
  const saved=localStorage.getItem("duai-theme");
  if(saved)document.documentElement.dataset.theme=saved;
  else if(matchMedia("(prefers-color-scheme: dark)").matches)document.documentElement.dataset.theme="dark";
  const btn=$("#themeBtn");
  if(btn)btn.onclick=()=>{const t=document.documentElement.dataset.theme==="dark"?"light":"dark";
    document.documentElement.dataset.theme=t;localStorage.setItem("duai-theme",t);btn.textContent=t==="dark"?"☀️":"🌙";};
  if(btn)btn.textContent=document.documentElement.dataset.theme==="dark"?"☀️":"🌙";
}
function linkify(text){
  return esc(text).replace(/(https?:\/\/[^\s]+)/g,'<a href="$1" target="_blank" rel="noopener">$1</a>')
    .replace(/\b(map|halls|departments|department|teachers|buses|notices|links|guides|news|scanner|tools|community|discover)\.html(\?[^\s]*)?/g,
      (m)=>`<a href="${m}">${m}</a>`);
}
document.addEventListener("DOMContentLoaded",initTheme);
