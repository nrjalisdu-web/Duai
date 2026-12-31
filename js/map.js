(async()=>{
const D=await loadAll();const places=D.places.filter(p=>p.lat&&p.lng);
const map=L.map("map").setView([23.733,90.392],15);
L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
 {maxZoom:19,attribution:"© OpenStreetMap contributors"}).addTo(map);
const icons={hall:"🏛️",building:"🏢",library:"📚",admin:"🏦",food:"🍽️",transport:"🚌",landmark:"⭐",service:"🛎️"};
let markers={},routeLine=null,myPos=null,dest=null;
places.forEach(p=>{
  const m=L.marker([p.lat,p.lng]).addTo(map)
    .bindPopup(`<b>${esc(p.name_bn||p.name_en)}</b><br>${esc(p.name_en)}${p.desc?"<br>"+esc(p.desc):""}${p.approx?"<br><i>অবস্থান আনুমানিক</i>":""}`);
  markers[p.name_en]=m;
});
function showRoute(from,to){
  const info=$("#routeInfo");info.style.display="block";
  const g=`https://www.google.com/maps/dir/?api=1&origin=${from[0]},${from[1]}&destination=${to.lat},${to.lng}&travelmode=walking`;
  info.innerHTML=`<h3>🚶 রুট: ${esc(to.name_bn||to.name_en)}</h3><p class="muted">হাঁটার রুট খোঁজা হচ্ছে…</p>
   <p><a class="btn gold" style="display:inline-block" href="${g}" target="_blank" rel="noopener">Google Maps-এ রুট খুলুন ↗</a></p>`;
  fetch(`https://router.project-osrm.org/route/v1/foot/${from[1]},${from[0]};${to.lng},${to.lat}?overview=full&geometries=geojson`)
   .then(r=>r.json()).then(j=>{
     if(routeLine)map.removeLayer(routeLine);
     if(j.routes&&j.routes[0]){
       const pts=j.routes[0].geometry.coordinates.map(c=>[c[1],c[0]]);
       routeLine=L.polyline(pts,{color:"#7a1f2b",weight:5,opacity:.85}).addTo(map);
       map.fitBounds(routeLine.getBounds(),{padding:[30,30]});
       const km=(j.routes[0].distance/1000).toFixed(2),min=Math.round(j.routes[0].duration/60);
       info.querySelector(".muted").textContent=`দূরত্ব প্রায় ${km} কিমি, হাঁটতে লাগবে প্রায় ${min} মিনিট।`;
     }else throw 0;
   }).catch(()=>{
     if(routeLine)map.removeLayer(routeLine);
     routeLine=L.polyline([from,[to.lat,to.lng]],{color:"#7a1f2b",weight:4,dashArray:"8 8"}).addTo(map);
     map.fitBounds(routeLine.getBounds(),{padding:[30,30]});
     info.querySelector(".muted").textContent="সরাসরি রুট সার্ভিস পাওয়া যায়নি, সরলরেখা দেখানো হলো। Google Maps লিংক থেকে আসল রুট দেখুন।";
   });
}
function select(p,route=true){
  dest=p;map.flyTo([p.lat,p.lng],17);markers[p.name_en]?.openPopup();
  const info=$("#routeInfo");info.style.display="block";
  info.innerHTML=`<h3>${icons[p.category]||"📍"} ${esc(p.name_bn||p.name_en)}</h3>
   <p class="muted">${esc(p.desc||p.name_en)}${p.approx?" (অবস্থান আনুমানিক)":""}</p>
   <p><button class="btn" id="routeBtn">🚶 আমার অবস্থান থেকে রুট</button> <button class="btn gold" id="liveBtn">🧭 লাইভ ন্যাভিগেশন</button>
   <a class="btn gold" style="display:inline-block" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=walking" target="_blank" rel="noopener">Google Maps ↗</a></p>`;
  $("#routeBtn").onclick=()=>locate(pos=>showRoute(pos,p));
  $("#liveBtn").onclick=async()=>{const panel=document.createElement("div");panel.className="nav-panel";
    info.appendChild(panel);try{await DUNav.startNavigation(panel,{dest:{...p,name:p.name_en},places});}
    catch(e){panel.innerHTML='<p class="muted">ন্যাভিগেশন চালু হয়নি।</p>';}};
  if(route&&myPos)showRoute(myPos,p);
}
function locate(cb){
  if(!navigator.geolocation){alert("এই ব্রাউজারে লোকেশন সাপোর্ট নেই।");return;}
  navigator.geolocation.getCurrentPosition(pos=>{
    myPos=[pos.coords.latitude,pos.coords.longitude];
    L.circleMarker(myPos,{radius:9,color:"#0b4f3a",fillColor:"#d4a017",fillOpacity:1}).addTo(map).bindPopup("আপনি এখানে").openPopup();
    if(cb)cb(myPos);else map.flyTo(myPos,16);
  },()=>alert("লোকেশন পাওয়া যায়নি। ব্রাউজারে লোকেশন অনুমতি দিন, অথবা Google Maps লিংক ব্যবহার করুন।"),
  {enableHighAccuracy:true,timeout:10000});
}
$("#locBtn").onclick=()=>locate();
function renderList(){
  const q=$("#q").value.toLowerCase(),cat=$("#cat").value;
  const list=places.filter(p=>(!cat||p.category===cat)&&
    (!q||(p.name_en+" "+(p.name_bn||"")).toLowerCase().includes(q)));
  $("#placeList").innerHTML=list.map(p=>`<div class="place-item" data-n="${esc(p.name_en)}">
    <b>${icons[p.category]||"📍"} ${esc(p.name_bn||p.name_en)}</b><small>${esc(p.name_en)}</small></div>`).join("")
    ||'<p class="muted">কিছু পাওয়া যায়নি।</p>';
  $$("#placeList .place-item").forEach(el=>el.onclick=()=>{
    const p=places.find(x=>x.name_en===el.dataset.n);if(p)select(p);});
}
const suggest=$("#suggest");
$("#q").addEventListener("input",()=>{
  renderList();const q=$("#q").value.trim().toLowerCase();
  if(q.length<2){suggest.style.display="none";return;}
  const hits=places.filter(p=>(p.name_en+" "+(p.name_bn||"")).toLowerCase().includes(q)).slice(0,8);
  if(!hits.length){suggest.style.display="none";return;}
  suggest.innerHTML=hits.map(p=>`<div data-n="${esc(p.name_en)}">${icons[p.category]||"📍"} ${esc(p.name_bn||p.name_en)} <small>(${esc(p.name_en)})</small></div>`).join("");
  suggest.style.display="block";
  suggest.querySelectorAll("div").forEach(d=>d.onclick=()=>{
    suggest.style.display="none";$("#q").value=d.dataset.n;renderList();
    const p=places.find(x=>x.name_en===d.dataset.n);if(p)select(p);});
});
$("#q").addEventListener("keydown",e=>{
  if(e.key!=="Enter")return;suggest.style.display="none";
  const q=$("#q").value.trim().toLowerCase();
  const p=places.find(x=>(x.name_en+" "+(x.name_bn||"")).toLowerCase().includes(q));
  if(p)select(p);});
$("#cat").onchange=renderList;
document.addEventListener("click",e=>{if(!e.target.closest(".searchbar"))suggest.style.display="none";});
renderList();
const pre=new URLSearchParams(location.search).get("q");
if(pre){const p=places.find(x=>x.name_en.toLowerCase()===pre.toLowerCase())||
  places.find(x=>(x.name_en+" "+(x.name_bn||"")).toLowerCase().includes(pre.toLowerCase()));
  if(p){$("#q").value=p.name_en;renderList();setTimeout(()=>select(p),400);}}
})();
