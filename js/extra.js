/* DUAI extras: splash, chat history sidebar, model selector, quick services/departments, per-message tools, install */
(function(){
"use strict";
const q1=s=>document.querySelector(s), qa=s=>[...document.querySelectorAll(s)];
/* --- splash: ~3s, tap to skip, reduced-motion shortens --- */
const splash=q1("#splash");
if(splash){
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hide=()=>splash.classList.add("hide");
  setTimeout(hide, reduced?700:3000);
  splash.addEventListener("click",hide);
}
/* --- model selector --- */
const MODELS=[["flagship","DUAI-1.0","বিস্তারিত উত্তর"],["fast","DUAI-1.0 Fast","ছোট, দ্রুত উত্তর"],["bangla","DUAI-1.0 Bangla","সবসময় বাংলায়"]];
let model=localStorage.getItem("duai-model")||"flagship";
const ms=q1("#modelSel");
function paintModel(){ if(!ms)return;
  ms.innerHTML=MODELS.map(([id,label])=>`<button data-m="${id}" class="${id===model?"active":""}" title="${MODELS.find(x=>x[0]===id)[2]}">${label}</button>`).join("");
  ms.querySelectorAll("button").forEach(b=>b.onclick=()=>{model=b.dataset.m;localStorage.setItem("duai-model",model);paintModel();});
}
paintModel();
/* style Gemini prompt by selected model (own key only) */
const _fetch=window.fetch.bind(window);
window.fetch=function(url,opt){
  try{
    if(typeof url==="string"&&url.includes("generativelanguage.googleapis.com")&&opt&&opt.body){
      const j=JSON.parse(opt.body); const part=j.contents?.[0]?.parts?.[0];
      if(part){ if(model==="fast")part.text+=" উত্তর খুব সংক্ষেপে, ৩-৪ লাইনে দাও।";
        if(model==="bangla")part.text+=" অবশ্যই পুরো উত্তর বাংলায় দাও।";
        if(model==="flagship")part.text+=" বিস্তারিত, ধাপে ধাপে উত্তর দাও।";
        opt={...opt,body:JSON.stringify(j)}; }
    }
  }catch(e){}
  return _fetch(url,opt);
};
/* --- sidebar + multi-chat history (localStorage) --- */
const sidebar=q1("#sidebar"),scrim=q1("#scrim"),msgs=q1("#msgs");
const openSide=o=>{sidebar.classList.toggle("open",o);scrim.classList.toggle("open",o);};
q1("#sideBtn")?.addEventListener("click",()=>openSide(true));
scrim?.addEventListener("click",()=>openSide(false));
let chats=[]; try{chats=JSON.parse(localStorage.getItem("duai-chats")||"[]");}catch(e){}
let activeId=null, restoring=false;
function saveChats(){ try{localStorage.setItem("duai-chats",JSON.stringify(chats.slice(0,30)));}catch(e){} paintHist(); }
function snapshot(){
  if(restoring||!msgs)return;
  const items=qa("#msgs .msg").map(m=>({who:m.classList.contains("user")?"user":"bot",
    text:(m.dataset.raw||m.innerText||"").replace(/\n?(📋 কপি|🔊 শুনুন).*$/s,"").trim()})).filter(x=>x.text&&!x.text.includes("আসসালামু আলাইকুম! আমি DU AI"));
  if(!items.some(x=>x.who==="user"))return;
  const title=items.find(x=>x.who==="user").text.slice(0,48);
  if(activeId){const c=chats.find(x=>x.id===activeId); if(c){c.items=items;c.title=title;c.ts=Date.now();}}
  else{activeId="c"+Date.now();chats.unshift({id:activeId,title,items,ts:Date.now()});}
  chats.sort((a,b)=>b.ts-a.ts); saveChats();
}
let snapT=null;
if(msgs)new MutationObserver(()=>{clearTimeout(snapT);snapT=setTimeout(snapshot,600);}).observe(msgs,{childList:true,subtree:true,characterData:true});
function paintHist(){
  const box=q1("#histBox"); if(!box)return;
  box.innerHTML=chats.length?chats.map(c=>`<div class="hist-item ${c.id===activeId?"active":""}" data-id="${c.id}"><span>${c.title.replace(/</g,"&lt;")}</span><button data-del="${c.id}" title="মুছুন">×</button></div>`).join("")
    :'<p class="muted">এখনো কোনো চ্যাট নেই। প্রশ্ন করলেই এখানে জমা হবে।</p>';
  box.querySelectorAll(".hist-item").forEach(el=>el.onclick=e=>{
    if(e.target.dataset.del){chats=chats.filter(x=>x.id!==e.target.dataset.del);
      if(activeId===e.target.dataset.del)activeId=null; saveChats(); return;}
    const c=chats.find(x=>x.id===el.dataset.id); if(!c)return;
    restoring=true; activeId=c.id; msgs.innerHTML="";
    c.items.forEach(it=>{const d=document.createElement("div");d.className="msg "+it.who;
      d.innerHTML=it.who==="bot"&&window.linkify?linkify(it.text):it.text.replace(/</g,"&lt;");
      d.dataset.raw=it.text; msgs.appendChild(d);});
    msgs.scrollTop=msgs.scrollHeight; restoring=false; paintHist(); openSide(false);
  });
}
paintHist();
q1("#newChatBtn")?.addEventListener("click",()=>{
  snapshot(); activeId=null; restoring=true; msgs.innerHTML=""; restoring=false;
  const d=document.createElement("div");d.className="msg bot";
  d.textContent="নতুন চ্যাট শুরু হলো। ঢাকা বিশ্ববিদ্যালয় নিয়ে যা জানতে চান জিজ্ঞেস করুন।";
  msgs.appendChild(d); paintHist(); openSide(false); q1("#inp")?.focus();
});
/* explore topics */
const TOPICS=["সর্বশেষ নোটিশ","সব হলের তালিকা","বৈশাখী বাসের রুট","রেজাল্ট কোথায় দেখব","ট্রান্সক্রিপ্ট কিভাবে তুলব","কার্জন হল কোথায়, রুট দেখাও"];
const ex=q1("#exploreBox");
if(ex){ex.innerHTML=TOPICS.map(t=>`<button class="chip">${t}</button>`).join("");
  ex.querySelectorAll("button").forEach(b=>b.onclick=()=>{openSide(false);window.send?send(b.textContent):(q1("#inp").value=b.textContent,q1("#sendBtn").click());});}
/* --- quick services + departments modals --- */
const SERVICES=[["📢 নোটিশ ও বিজ্ঞপ্তি","সর্বশেষ নোটিশ"],["🎓 বিভাগসমূহ",null,"dept"],["🏛️ হলসমূহ","সব হলের তালিকা"],
 ["🚌 বাসের রুট","বাসের রুটগুলো দেখাও"],["🗺️ ম্যাপ ও রুট","কার্জন হল কোথায়, রুট দেখাও"],["📄 ট্রান্সক্রিপ্ট ও সনদ","ট্রান্সক্রিপ্ট কিভাবে তুলব"],
 ["🪪 আইডি কার্ড হারালে","আইডি কার্ড হারিয়ে গেছে"],["🎒 হারানো জিনিস","কিছু হারিয়ে গেলে কি করব"],
 ["💰 বৃত্তি","বৃত্তির তথ্য দাও"],["🔗 সব সেবা লিংক","গুরুত্বপূর্ণ ওয়েবসাইটের লিংক দাও"]];
function openModal(id){q1(id)?.classList.add("open");}
qa("[data-close]").forEach(b=>b.onclick=()=>b.closest(".modal").classList.remove("open"));
qa(".modal").forEach(m=>m.addEventListener("click",e=>{if(e.target===m)m.classList.remove("open");}));
const svc=q1("#svcGrid");
if(svc){svc.innerHTML=SERVICES.map(([t,q,k],i)=>`<button class="card" data-i="${i}" style="text-align:left;cursor:pointer;font-family:inherit"><h3>${t}</h3></button>`).join("");
  svc.querySelectorAll("button").forEach(b=>b.onclick=()=>{const[t,q,k]=SERVICES[+b.dataset.i];
    q1("#svcModal").classList.remove("open");
    if(k==="dept")return openModal("#deptModal");
    window.send?send(q):(q1("#inp").value=q,q1("#sendBtn").click());});}
/* chips row gets two extra buttons */
const chips=q1("#chips");
if(chips){const mk=(label,fn)=>{const b=document.createElement("button");b.className="chip";b.textContent=label;b.onclick=fn;chips.appendChild(b);};
  const iv=setInterval(()=>{if(chips.children.length){clearInterval(iv);
    mk("🧰 সব সেবা",()=>openModal("#svcModal")); mk("🎓 বিভাগসমূহ",()=>openModal("#deptModal"));}},300);
  setTimeout(()=>clearInterval(iv),6000);}
/* department grid from data */
fetch("data/faculties.json").then(r=>r.json()).then(d=>{
  const depts=[]; const walk=o=>{if(Array.isArray(o))o.forEach(walk);
    else if(o&&typeof o==="object"){if(o.name_bn||o.name_en){if(o.faculty||o.faculty_bn||o.type==="department")depts.push(o);}Object.values(o).forEach(walk);}};
  walk(d);
  const names=[...new Set(depts.map(x=>x.name_bn||x.name_en))].slice(0,84);
  const g=q1("#deptGrid"); if(!g)return;
  g.innerHTML=names.length?names.map(n=>`<button class="card" style="text-align:left;cursor:pointer;font-family:inherit"><h3>${n.replace(/</g,"&lt;")}</h3></button>`).join("")
    :'<p class="muted">বিভাগের তালিকা লোড হয়নি, বিভাগ পেজ দেখুন।</p>';
  g.querySelectorAll("button").forEach(b=>b.onclick=()=>{q1("#deptModal").classList.remove("open");
    const q=b.textContent.trim()+" বিভাগ"; window.send?send(q):(q1("#inp").value=q,q1("#sendBtn").click());});
}).catch(()=>{});
/* --- per-message copy / listen --- */
function speakText(t){
  const clean=t.replace(/https?:\/\/\S+/g,"").replace(/[#*_`]/g,"").slice(0,1500);
  if(window.AndroidTTS&&AndroidTTS.speak){try{AndroidTTS.speak(clean,"bn-BD");return;}catch(e){}}
  if(window.speechSynthesis){const u=new SpeechSynthesisUtterance(clean);u.lang="bn-BD";
    speechSynthesis.cancel();speechSynthesis.speak(u);}
}
if(msgs)new MutationObserver(()=>{
  qa("#msgs .msg.bot").forEach(m=>{
    if(m.querySelector(".msg-tools")||m.querySelector(".typing")||m.querySelector(".nav-panel"))return;
    const raw=(m.innerText||"").trim(); if(raw.length<4)return;
    m.dataset.raw=raw;
    const tools=document.createElement("div");tools.className="msg-tools";
    tools.innerHTML='<button type="button">📋 কপি</button><button type="button">🔊 শুনুন</button>';
    const[cp,ls]=tools.querySelectorAll("button");
    cp.onclick=()=>{navigator.clipboard?.writeText(raw);cp.textContent="✅ কপি হয়েছে";setTimeout(()=>cp.textContent="📋 কপি",1500);};
    ls.onclick=()=>speakText(raw);
    m.appendChild(tools);
  });
}).observe(msgs,{childList:true,subtree:true});
/* --- PWA install --- */
let deferred=null;
addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferred=e;
  const b=q1("#installBtn"); if(b)b.style.display="block";});
q1("#installBtn")?.addEventListener("click",async()=>{if(deferred){deferred.prompt();await deferred.userChoice;deferred=null;}});
})();
