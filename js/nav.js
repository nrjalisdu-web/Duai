/* Live walking navigation — shared by chat and map page. */
(function(global){
"use strict";
let leafletPromise=null;
function loadLeaflet(){
  if(global.L)return Promise.resolve(global.L);
  if(leafletPromise)return leafletPromise;
  leafletPromise=new Promise((res,rej)=>{
    const css=document.createElement("link");css.rel="stylesheet";
    css.href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";document.head.appendChild(css);
    const s=document.createElement("script");s.src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    s.onload=()=>res(global.L);s.onerror=rej;document.head.appendChild(s);
  });
  return leafletPromise;
}
function haversine(a,b){const R=6371000,dLa=(b[0]-a[0])*Math.PI/180,dLo=(b[1]-a[1])*Math.PI/180;
  const x=Math.sin(dLa/2)**2+Math.cos(a[0]*Math.PI/180)*Math.cos(b[0]*Math.PI/180)*Math.sin(dLo/2)**2;
  return 2*R*Math.asin(Math.sqrt(x));}
function bearing(a,b){const dLo=(b[1]-a[1])*Math.PI/180,la1=a[0]*Math.PI/180,la2=b[0]*Math.PI/180;
  const y=Math.sin(dLo)*Math.cos(la2),x=Math.cos(la1)*Math.sin(la2)-Math.sin(la1)*Math.cos(la2)*Math.cos(dLo);
  return (Math.atan2(y,x)*180/Math.PI+360)%360;}
const DIRS=["উত্তরে","উত্তর-পূর্বে","পূর্বে","দক্ষিণ-পূর্বে","দক্ষিণে","দক্ষিণ-পশ্চিমে","পশ্চিমে","উত্তর-পশ্চিমে"];
const dirName=deg=>DIRS[Math.round(deg/45)%8];
function fmtDist(m){return m>=1000?(m/1000).toFixed(2)+" কিমি":Math.round(m)+" মিটার";}

async function fetchRoute(from,to){
  const url=`https://router.project-osrm.org/route/v1/foot/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson&steps=true`;
  const r=await fetch(url);if(!r.ok)throw new Error("route "+r.status);
  const j=await r.json();if(!j.routes||!j.routes[0])throw new Error("no route");
  const rt=j.routes[0];
  const steps=[];
  (rt.legs||[]).forEach(leg=>(leg.steps||[]).forEach(st=>{
    steps.push({name:st.name||"",distance:st.distance,
      maneuver:st.maneuver?st.maneuver.type+(st.maneuver.modifier?"/"+st.maneuver.modifier:""):"",
      loc:st.maneuver?st.maneuver.location:null});
  }));
  return {points:rt.geometry.coordinates.map(c=>[c[1],c[0]]),
    distance:rt.distance,duration:rt.duration,steps};
}
const MANEUVER_BN={"depart":"যাত্রা শুরু করুন","arrive":"গন্তব্যে পৌঁছেছেন","turn/left":"বামে মোড় নিন",
 "turn/right":"ডানে মোড় নিন","turn/straight":"সোজা যান","continue":"সোজা এগিয়ে যান",
 "new name":"সোজা এগিয়ে যান","roundabout":"গোলচত্বর পার হোন","fork/left":"বাম দিকের পথ নিন","fork/right":"ডান দিকের পথ নিন"};
function stepText(st){
  const base=MANEUVER_BN[st.maneuver]||MANEUVER_BN[(st.maneuver||"").split("/")[0]]||"এগিয়ে যান";
  return base+(st.name?` (${st.name})`:"")+(st.distance?` — ${fmtDist(st.distance)}`:"");
}

/* Start navigation inside a container element.
   opts: {dest:{name,lat,lng}, places:[...] for manual start, voice:bool} */
async function startNavigation(container,opts){
  const L=await loadLeaflet();
  const dest=[opts.dest.lat,opts.dest.lng];
  container.innerHTML=`
   <div class="nav-head"><b>🧭 ${opts.dest.name_bn||opts.dest.name}</b>
     <span class="nav-status">অবস্থান খোঁজা হচ্ছে…</span></div>
   <div class="nav-map"></div>
   <div class="nav-info"></div>
   <div class="nav-actions">
     <button class="btn ghost nav-voice">🔇 ভয়েস গাইড</button>
     <button class="btn nav-stop">⏹️ ন্যাভিগেশন বন্ধ</button>
   </div>
   <div class="nav-manual" style="display:none">
     <p class="muted">GPS পাওয়া যাচ্ছে না। শুরুর জায়গা বেছে নিন:</p>
     <select class="nav-start-sel"></select>
     <button class="btn nav-start-btn">এখান থেকে রুট দেখাও</button>
   </div>`;
  const mapEl=container.querySelector(".nav-map");
  const map=L.map(mapEl).setView(dest,16);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    {maxZoom:19,attribution:"© OpenStreetMap"}).addTo(map);
  const destMarker=L.marker(dest).addTo(map).bindPopup(opts.dest.name_bn||opts.dest.name).openPopup();
  let meMarker=null,line=null,watchId=null,route=null,lastCalc=0,lastPos=null,arrived=false;
  let voice=false,lastSpoken="";
  const status=container.querySelector(".nav-status"),info=container.querySelector(".nav-info");
  function speak(t){if(!voice||!global.speechSynthesis||t===lastSpoken)return;lastSpoken=t;
    const u=new SpeechSynthesisUtterance(t);u.lang="bn-BD";speechSynthesis.cancel();speechSynthesis.speak(u);}
  container.querySelector(".nav-voice").onclick=e=>{
    voice=!voice;e.target.textContent=voice?"🔊 ভয়েস গাইড চালু":"🔇 ভয়েস গাইড";
    if(voice)speak("ভয়েস গাইড চালু হয়েছে");};
  function stop(){if(watchId!==null&&navigator.geolocation)navigator.geolocation.clearWatch(watchId);
    watchId=null;status.textContent="ন্যাভিগেশন বন্ধ";speak("ন্যাভিগেশন বন্ধ করা হয়েছে");}
  container.querySelector(".nav-stop").onclick=stop;

  async function update(pos,isManual){
    lastPos=pos;
    if(!meMarker)meMarker=L.circleMarker(pos,{radius:10,color:"#0b4f3a",fillColor:"#d4a017",fillOpacity:1})
      .addTo(map).bindPopup("আপনি এখানে");
    else meMarker.setLatLng(pos);
    const straight=haversine(pos,dest);
    if(straight<35&&!arrived){arrived=true;status.textContent="🎉 পৌঁছে গেছেন!";
      info.innerHTML=`<b>🎉 আপনি ${opts.dest.name_bn||opts.dest.name}-এ পৌঁছে গেছেন।</b>`;
      speak("আপনি গন্তব্যে পৌঁছে গেছেন");stop();return;}
    const now=Date.now();
    const deviated=route&&route.points.length&&
      Math.min(...route.points.filter((_,i)=>i%5===0).map(p=>haversine(pos,p)))>60;
    if(!route||deviated&&now-lastCalc>20000||now-lastCalc>60000){
      lastCalc=now;
      try{route=await fetchRoute(pos,dest);}catch(e){route=null;}
      if(line)map.removeLayer(line);
      if(route){line=L.polyline(route.points,{color:"#7a1f2b",weight:6,opacity:.9}).addTo(map);
        map.fitBounds(line.getBounds(),{padding:[26,26]});}
      else{line=L.polyline([pos,dest],{color:"#7a1f2b",weight:4,dashArray:"8 8"}).addTo(map);}
    }
    const remain=route?Math.max(straight,route.distance-(route._startDist?route._startDist-straight:0)):straight;
    const etaMin=Math.max(1,Math.round((route?route.duration:straight/1.35)/60));
    const dir=dirName(bearing(pos,dest));
    let nextStep="";
    if(route&&route.steps.length){
      const upcoming=route.steps.find(st=>st.loc&&haversine(pos,[st.loc[1],st.loc[0]])>25)||route.steps[route.steps.length-1];
      nextStep=stepText(upcoming);
    }
    status.textContent=`বাকি ${fmtDist(straight)} · হাঁটতে প্রায় ${etaMin} মিনিট`;
    info.innerHTML=`<b>বাকি দূরত্ব:</b> ${fmtDist(straight)} &nbsp; <b>সময়:</b> প্রায় ${etaMin} মিনিট
      &nbsp; <b>দিক:</b> ${dir}${nextStep?`<br><b>পরের ধাপ:</b> ${nextStep}`:""}
      ${isManual?'<br><span class="muted">ম্যানুয়াল শুরুর জায়গা থেকে হিসাব করা।</span>':""}`;
    if(nextStep)speak(nextStep);
  }
  function manualFallback(){
    const box=container.querySelector(".nav-manual");box.style.display="block";
    status.textContent="GPS পাওয়া যায়নি";
    const sel=container.querySelector(".nav-start-sel");
    sel.innerHTML=(opts.places||[]).map(p=>`<option value="${p.lat},${p.lng}">${p.name_bn||p.name_en}</option>`).join("");
    container.querySelector(".nav-start-btn").onclick=()=>{
      const [la,ln]=sel.value.split(",").map(Number);route=null;update([la,ln],true);};
  }
  if(navigator.geolocation){
    watchId=navigator.geolocation.watchPosition(
      p=>update([p.coords.latitude,p.coords.longitude],false),
      ()=>manualFallback(),
      {enableHighAccuracy:true,maximumAge:3000,timeout:15000});
  }else manualFallback();
  return {stop,map,_update:update,_haversine:haversine};
}
global.DUNav={startNavigation,haversine,bearing,dirName,fmtDist,fetchRoute,stepText};
if(typeof module!=="undefined"&&module.exports)module.exports=global.DUNav;
})(typeof window!=="undefined"?window:globalThis);
