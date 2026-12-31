(async()=>{const D=await loadAll();const grid=$("#grid");
$("#sub").textContent="ঢাকা বিশ্ববিদ্যালয়ের অফিসিয়াল নোটিশ — প্রতিটিতে মূল সূত্রের লিংক দেওয়া আছে। নতুন নোটিশের জন্য অফিসিয়াল ওয়েবসাইটও দেখুন।";
function render(){const q=$("#q").value.toLowerCase(),cat=$("#cat").value;
 const list=D.notices.filter(n=>(!cat||(n.category||"").toLowerCase().includes(cat))&&
   (!q||(n.title+" "+(n.summary||"")).toLowerCase().includes(q)));
 grid.innerHTML=list.map(n=>`<article class="card"><span class="tag gold">${esc(n.category||"সাধারণ")}</span>
  <h3>${esc(n.title)}</h3><p>📅 ${esc(n.date||"তারিখ দেওয়া নেই")}</p><p>${esc(n.summary||"")}</p>
  <p><a class="btn" style="display:inline-block;padding:8px 14px" href="${esc(n.url)}" target="_blank" rel="noopener">অফিসিয়াল নোটিশ ↗</a></p></article>`).join("");
 $("#empty").style.display=list.length?"none":"block";}
$("#q").oninput=render;$("#cat").onchange=render;render();})();
