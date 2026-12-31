let engine=null,DATA=null;
const msgs=$("#msgs"),inp=$("#inp"),suggest=$("#suggest");
function addMsg(text,who){const d=document.createElement("div");d.className="msg "+who;
  d.innerHTML=who==="bot"?linkify(text):esc(text);msgs.appendChild(d);msgs.scrollTop=msgs.scrollHeight;return d;}
async function gemini(q,key){
  const r=await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key="+encodeURIComponent(key),
   {method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({contents:[{parts:[{text:"তুমি ঢাকা বিশ্ববিদ্যালয়ের সহকারী। বাংলায় সংক্ষেপে উত্তর দাও। নিশ্চিত না হলে বলো জানো না এবং du.ac.bd দেখতে বলো। প্রশ্ন: "+q}]}]})});
  if(!r.ok)throw new Error("Gemini API error "+r.status);
  const j=await r.json();return j.candidates?.[0]?.content?.parts?.map(p=>p.text).join("")||"উত্তর পাওয়া যায়নি।";
}
async function send(text){
  const q=(text??inp.value).trim();if(!q)return;inp.value="";suggest.style.display="none";
  addMsg(q,"user");
  const t=addMsg("","bot");t.innerHTML='<span class="typing"><i></i><i></i><i></i></span>';
  await new Promise(r=>setTimeout(r,350));
  let ans=engine?engine.answer(q):"ডেটা লোড হচ্ছে…";
  if(ans.startsWith("দুঃখিত")){
    // 1) owner's server proxy (one click, no key needed for students)
    let done=false;
    try{
      const base=(localStorage.getItem("duai-server-url")||"").replace(/\/$/,"");
      const r=await fetch(base+"/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({q})});
      if(r.ok){const j=await r.json();if(j.answer){ans="✨ DUAI AI থেকে:\n"+j.answer;done=true;}}
    }catch(e){}
    // 2) optional own Gemini key
    const key=localStorage.getItem("duai-gemini-key");
    if(!done&&key){
      try{ans="✨ Gemini থেকে:\n"+await gemini(q,key);}
      catch(e){ans+="\n\n(Gemini key দিয়ে উত্তর আনা যায়নি: "+e.message+")";}
    }
  }
  t.innerHTML=linkify(ans);msgs.scrollTop=msgs.scrollHeight;speak(ans);
  /* live navigation button when a place is involved */
  if(DATA){
    const ql=q.toLowerCase();
    const p=DATA.places.find(x=>(x.name_en+" "+(x.name_bn||"")).toLowerCase().split(" ").some(w=>w.length>3&&ql.includes(w)))
      ||DATA.places.find(x=>ans.includes(x.name_en));
    if(p&&(ql.includes("রুট")||ql.includes("কোথায়")||ql.includes("কোথায়")||ql.includes("route")||ans.includes("📍")||ans.includes("🏛️"))){
      const btn=document.createElement("button");btn.className="btn gold";
      btn.textContent="🧭 রুট দেখাও / হাঁটা শুরু করো";btn.style.marginTop="10px";
      btn.onclick=async()=>{
        btn.disabled=true;btn.textContent="ন্যাভিগেশন চালু হচ্ছে…";
        const panel=document.createElement("div");panel.className="nav-panel";
        t.appendChild(panel);msgs.scrollTop=msgs.scrollHeight;
        try{await DUNav.startNavigation(panel,{dest:{...p,name:p.name_en},places:DATA.places});
          btn.remove();}
        catch(e){panel.innerHTML='<p class="muted">ম্যাপ লোড হয়নি। ইন্টারনেট সংযোগ দেখুন, অথবা map.html পেজে যান।</p>';btn.disabled=false;btn.textContent="🧭 আবার চেষ্টা করুন";}
        msgs.scrollTop=msgs.scrollHeight;
      };
      t.appendChild(document.createElement("br"));t.appendChild(btn);
      msgs.scrollTop=msgs.scrollHeight;
    }
  }
}
$("#sendBtn").onclick=()=>send();
inp.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();send();}});
inp.addEventListener("input",()=>{inp.style.height="auto";inp.style.height=Math.min(inp.scrollHeight,140)+"px";});
inp.addEventListener("input",()=>{
  if(!engine||inp.value.trim().length<2){suggest.style.display="none";return;}
  const s=engine.suggestions(inp.value);
  if(!s.length){suggest.style.display="none";return;}
  suggest.innerHTML=s.map(x=>`<div data-v="${esc(x.value)}">${esc(x.label)}</div>`).join("");
  suggest.style.display="block";
  suggest.querySelectorAll("div").forEach(d=>d.onclick=()=>send(d.dataset.v));
});
document.addEventListener("click",e=>{if(!e.target.closest(".composer"))suggest.style.display="none";});
/* key modal */
const modal=$("#keyModal");
$("#keyBtn").onclick=()=>{modal.classList.add("open");$("#keyInput").value=localStorage.getItem("duai-gemini-key")||"";const su=$("#serverInput");if(su)su.value=localStorage.getItem("duai-server-url")||"";};
$("#keyClose").onclick=()=>modal.classList.remove("open");
modal.addEventListener("click",e=>{if(e.target===modal)modal.classList.remove("open");});
$("#keySave").onclick=()=>{const v=$("#keyInput").value.trim();
  if(v)localStorage.setItem("duai-gemini-key",v);
  const su=$("#serverInput");const sv=su?su.value.trim().replace(/\/$/,""):"";
  if(sv)localStorage.setItem("duai-server-url",sv);else localStorage.removeItem("duai-server-url");
  modal.classList.remove("open");
  addMsg("✅ সেটিংস সেভ হয়েছে।"+(sv?" অ্যাপ এখন "+sv+" সার্ভারের AI ব্যবহার করবে, নিজের key লাগবে না।":v?" ডেটাবেজে না থাকা প্রশ্নের উত্তর Gemini দেবে।":" ওয়েবসাইটে থাকলে সার্ভারের AI নিজে থেকেই চেষ্টা করবে।"),"bot");};
$("#keyClear").onclick=()=>{localStorage.removeItem("duai-gemini-key");$("#keyInput").value="";modal.classList.remove("open");addMsg("Gemini key মুছে ফেলা হয়েছে।","bot");};

(async()=>{
  const D=await loadAll();DATA=D;engine=DUEngine.createEngine(D);const c=engine.counts;
  if($("#stats"))$("#stats").innerHTML=[[c.halls,"আবাসিক হল"],[c.departments,"বিভাগ"],[c.teachers,"শিক্ষক (ডেটাবেজে)"],[c.places,"ম্যাপের জায়গা"],[c.buses,"বাস রুট"],[c.notices,"নোটিশ"]]
    .map(([n,l])=>`<div class="stat"><b>${n}</b><span>${l}</span></div>`).join("");
  const chips=["রেজিস্ট্রার ভবন কবে কবে খোলা থাকে?","লাইব্রেরি কখন খোলে?","সর্বশেষ নোটিশ","জহুরুল হক হল","দর্শন বিভাগ","ড. মুহম্মদ ইউনূস কোন বিভাগের প্রাক্তন শিক্ষার্থী?","কার্জন হল কোথায়, রুট দেখাও","বৈশাখী বাসের রুট"];
  $("#chips").innerHTML=chips.map(x=>`<button class="chip">${x}</button>`).join("");
  $$("#chips .chip").forEach(b=>b.onclick=()=>send(b.textContent));
  if($("#noticeStrip"))$("#noticeStrip").innerHTML=D.notices.slice(0,8).map(n=>`
    <article class="card"><span class="tag gold">${esc(n.category||"সাধারণ")}</span>
    <h3>${esc(n.title)}</h3><p>📅 ${esc(n.date||"")}</p><p>${esc(n.summary||"")}</p>
    <p><a href="${esc(n.url)}" target="_blank" rel="noopener">অফিসিয়াল নোটিশ ↗</a></p></article>`).join("")
    ||'<p class="muted">নোটিশ লোড হয়নি।</p>';
  addMsg("আসসালামু আলাইকুম! আমি DU AI — ঢাকা বিশ্ববিদ্যালয়ের সহকারী।\nহল, বিভাগ, শিক্ষক, বাস, নোটিশ বা কোনো ভবনের রুট জিজ্ঞেস করুন। নিচের বাটনগুলো চাপলেও হবে।","bot");
  const pre=new URLSearchParams(location.search).get("q");if(pre)send(pre);
})();

/* voice input + TTS + shortcut */
let ttsOn=localStorage.getItem("duai-tts")==="1";
function paintTts(){$("#ttsBtn").textContent=ttsOn?"🔊":"🔇";$("#ttsBtn").title=ttsOn?"TTS চালু":"TTS বন্ধ";}
paintTts();
$("#ttsBtn").onclick=()=>{ttsOn=!ttsOn;localStorage.setItem("duai-tts",ttsOn?"1":"0");paintTts();
 if(!ttsOn&&window.speechSynthesis)speechSynthesis.cancel();};
function speak(text){
  if(!ttsOn||!window.speechSynthesis)return;
  const clean=text.replace(/https?:\/\/\S+/g,"").replace(/[#*_`]/g,"").slice(0,600);
  const u=new SpeechSynthesisUtterance(clean);u.lang="bn-BD";u.rate=1;
  speechSynthesis.cancel();speechSynthesis.speak(u);
}
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
if(SR){
  const rec=new SR();rec.lang="bn-BD";rec.interimResults=false;
  $("#micBtn").onclick=()=>{$("#micBtn").classList.add("listening");try{rec.start();}catch(e){}};
  rec.onresult=e=>{const t=e.results[0][0].transcript;$("#micBtn").classList.remove("listening");send(t);};
  rec.onend=()=>$("#micBtn").classList.remove("listening");
  rec.onerror=()=>{$("#micBtn").classList.remove("listening");
    addMsg("ভয়েস শোনা যায়নি। মাইক্রোফোনের অনুমতি দিন, অথবা লিখে পাঠান।","bot");};
}else{$("#micBtn").style.display="none";}
document.addEventListener("keydown",e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();inp.focus();}
});
