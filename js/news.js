(async()=>{
const [newsData,archive,alumniData]=await Promise.all([loadJSON("news.json"),loadJSON("archive.json"),loadJSON("alumni.json")]);
const items=(Array.isArray(newsData)?newsData:newsData?.items)||[];
const cats=(newsData&&newsData.categories)||["ভর্তি","পরীক্ষা","গবেষণা","ক্যাম্পাস","খেলাধুলা","অন্যান্য"];
let activeCat="";
const bnDate=d=>{try{return new Date(d+"T00:00:00").toLocaleDateString("bn-BD",{day:"numeric",month:"long",year:"numeric"})}catch(e){return d}};
$("#sub").textContent="সংবাদপত্র ও ঢাবির অফিসিয়াল ওয়েবসাইট থেকে যাচাই করা সাম্প্রতিক খবর — প্রতিটিতে মূল সূত্রের লিংক দেওয়া আছে। এটি সংরক্ষিত স্ন্যাপশট, লাইভ ফিড নয়।"+(newsData?.updated?" সর্বশেষ হালনাগাদ: "+bnDate(newsData.updated)+"।":"");
$("#stats").innerHTML=`<div class="stat"><b>${items.length}</b><span>মোট খবর</span></div>`+
 cats.map(c=>`<div class="stat"><b>${items.filter(n=>n.category===c).length}</b><span>${esc(c)}</span></div>`).join("");
function renderCats(){
 $("#cats").innerHTML=[`<button class="chip${!activeCat?" active":""}" data-cat="">সব খবর</button>`]
  .concat(cats.map(c=>`<button class="chip${activeCat===c?" active":""}" data-cat="${esc(c)}">${esc(c)}</button>`)).join("");
 $$("#cats .chip").forEach(b=>b.onclick=()=>{activeCat=b.dataset.cat;renderCats();render();});
}
function render(){
 const q=$("#q").value.trim().toLowerCase();
 const list=items.filter(n=>(!activeCat||n.category===activeCat)&&
  (!q||(n.title+" "+(n.summary||"")+" "+(n.outlet||"")+" "+(n.category||"")).toLowerCase().includes(q)))
  .slice().sort((a,b)=>String(b.date).localeCompare(String(a.date)));
 $("#grid").innerHTML=list.map(n=>`<article class="card">
  <div class="news-meta"><span class="tag gold">${esc(n.category||"অন্যান্য")}</span><span class="tag">${esc(n.outlet||"")}</span></div>
  <h3>${esc(n.title)}</h3><p>📅 ${esc(bnDate(n.date||""))}</p><p>${esc(n.summary||"")}</p>
  <p><a class="btn" style="display:inline-block;padding:8px 14px" href="${esc(n.url)}" target="_blank" rel="noopener">মূল খবর পড়ুন ↗</a></p></article>`).join("");
 $("#empty").style.display=list.length?"none":"block";
}
$("#q").oninput=render;renderCats();render();

if(archive){
 $("#archiveIntro").textContent=archive.intro||"";
 $("#timeline").innerHTML=(archive.timeline||[]).map(t=>`<div class="tl-item"><div class="card">
  <span class="tl-year">${esc(t.year)}</span><h3>${esc(t.title)}</h3><p>${esc(t.text)}</p></div></div>`).join("");
 const cards=(arr)=> (arr||[]).map(p=>`<article class="card"><h3>${esc(p.name)}</h3><p>${esc(p.text)}</p></article>`).join("");
 $("#places").innerHTML=cards(archive.places);
 const alumniItems=(alumniData&&alumniData.items)||[];
 const renderAlumni=()=>{const q=($("#alumniQ")?.value||"").trim().toLowerCase();
  const list=alumniItems.filter(a=>!q||(a.name_en+" "+(a.name_bn||"")+" "+(a.department||"")+" "+(a.category||"")+" "+(a.achievement_bn||"")).toLowerCase().includes(q));
  $("#alumniCount").textContent=list.length+" জন প্রাক্তন শিক্ষার্থী পাওয়া গেছে (মোট "+alumniItems.length+" জন)";
  $("#alumni").innerHTML=list.map(a=>`<article class="card"><h3>${esc(a.name_bn||a.name_en)}</h3><p>${esc(a.name_en)}${a.department?" · "+esc(a.department):""}</p><p>${esc(a.achievement_bn||"")}</p>${a.source?`<p><a href="${esc(a.source)}" target="_blank" rel="noopener">সূত্র ↗</a></p>`:""}</article>`).join("")||'<p class="muted">কেউ পাওয়া যায়নি। অন্য নামে খুঁজুন।</p>';};
 if($("#alumniQ"))$("#alumniQ").oninput=renderAlumni; renderAlumni();
 $("#teachers").innerHTML=cards(archive.teachers);
 $("#archiveLinks").innerHTML=(archive.links||[]).map(l=>`<article class="card"><h3>${esc(l.title)}</h3>
  <p>${esc(l.text||"")}</p><p><a class="btn gold" style="display:inline-block;padding:8px 14px" href="${esc(l.url)}" target="_blank" rel="noopener">খুলুন ↗</a></p></article>`).join("");
 $("#archiveNote").innerHTML="তথ্যসূত্র: "+(archive.sources||[]).map(s=>`<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>`).join(" · ");
}
})();
