(async()=>{const D=await loadAll();const grid=$("#grid");
$("#sub").textContent=`মোট ${D.halls.length}টি আবাসিক হল। নাম লিখে খুঁজুন, ম্যাপে রুটও দেখতে পারবেন।`;
function render(){const q=$("#q").value.toLowerCase(),cat=$("#cat").value;
 const list=D.halls.filter(h=>(!cat||h.type===cat)&&(!q||(h.name_en+" "+(h.name_bn||"")).toLowerCase().includes(q)));
 grid.innerHTML=list.map(h=>`<article class="card"><span class="tag ${h.type==="female"?"red":""}">${h.type==="female"?"ছাত্রী হল":"ছাত্র হল"}</span>
  <h3>${esc(h.name_bn||h.name_en)}</h3><p>${esc(h.name_en)}</p>
  ${h.established?`<p>প্রতিষ্ঠা: ${esc(h.established)}</p>`:""}${h.provost?`<p>প্রাধ্যক্ষ: ${esc(h.provost)}</p>`:""}
  ${h.desc?`<p>${esc(h.desc)}</p>`:""}
  <p>${h.url?`<a href="${esc(h.url)}" target="_blank" rel="noopener">অফিসিয়াল পেজ ↗</a> · `:""}
  <a href="map.html?q=${encodeURIComponent(h.name_en)}">🗺️ ম্যাপে রুট</a></p></article>`).join("");
 $("#empty").style.display=list.length?"none":"block";}
$("#q").oninput=render;$("#cat").onchange=render;render();})();
