(async()=>{const D=await loadAll();const grid=$("#grid");
$("#sub").textContent="ট্রান্সক্রিপ্ট, সনদ, রেজাল্ট, হলের সিট, লাইব্রেরি কার্ড, হারানো জিনিস — ধাপে ধাপে গাইড। ফি শুধু অফিসিয়ালভাবে প্রকাশিত থাকলেই দেওয়া আছে।";
const cats=[...new Set(D.guides.map(g=>g.category).filter(Boolean))];
$("#cat").innerHTML='<option value="">সব গাইড</option>'+cats.map(c=>`<option>${esc(c)}</option>`).join("");
function render(){const q=$("#q").value.toLowerCase(),cat=$("#cat").value;
 const list=D.guides.filter(g=>(!cat||g.category===cat)&&
  (!q||((g.title_bn||"")+" "+(g.title_en||"")+" "+(g.keywords||[]).join(" ")).toLowerCase().includes(q)));
 grid.innerHTML=list.map(g=>`<article class="card guide-card">
  <span class="tag gold">${esc(g.category||"সেবা")}</span>
  ${g.verified===false?'<span class="tag red">আংশিক যাচাই</span>':""}
  <h3>${esc(g.title_bn||g.title_en)}</h3><p>${esc(g.title_en||"")}</p>
  ${g.steps?.length?`<ol class="steps">${g.steps.map(s=>`<li>${esc(s)}</li>`).join("")}</ol>`:""}
  ${g.documents?.length?`<p><b>প্রয়োজনীয় কাগজপত্র:</b> ${esc(g.documents.join(", "))}</p>`:""}
  ${g.fee?`<p><b>ফি:</b> ${esc(g.fee)}</p>`:""}
  ${g.office?`<p><b>অফিস/জায়গা:</b> ${esc(g.office)}</p>`:""}
  ${g.note?`<p class="muted">${esc(g.note)}</p>`:""}
  ${g.url?`<p><a class="btn" style="display:inline-block;padding:8px 14px" href="${esc(g.url)}" target="_blank" rel="noopener">অফিসিয়াল লিংক ↗</a></p>`:""}
 </article>`).join("");
 $("#empty").style.display=list.length?"none":"block";}
$("#q").oninput=render;$("#cat").onchange=render;render();})();
