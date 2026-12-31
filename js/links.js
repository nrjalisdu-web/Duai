(async()=>{const D=await loadAll();const grid=$("#grid");
$("#sub").textContent="ঢাকা বিশ্ববিদ্যালয়ের অফিসিয়াল ওয়েবসাইট ও সেবার লিংক — রেজাল্ট, EIS, ভর্তি, লাইব্রেরিসহ।";
function render(){const q=$("#q").value.toLowerCase();
 const list=D.links.filter(l=>!q||(l.title+" "+(l.title_bn||"")+" "+(l.desc||"")).toLowerCase().includes(q));
 grid.innerHTML=list.map(l=>`<article class="card"><span class="tag">${esc(l.category||"সেবা")}</span>
  <h3>${esc(l.title_bn||l.title)}</h3><p>${esc(l.title)}</p><p>${esc(l.desc||"")}</p>
  <p><a class="btn" style="display:inline-block;padding:8px 14px" href="${esc(l.url)}" target="_blank" rel="noopener">খুলুন ↗</a></p></article>`).join("");
 $("#empty").style.display=list.length?"none":"block";}
$("#q").oninput=render;render();})();
