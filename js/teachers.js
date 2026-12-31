(async()=>{const D=await loadAll();const grid=$("#grid");
const deptSet=[...new Set(D.teachers.map(t=>t.department).filter(Boolean))].sort();
$("#sub").textContent=`ডেটাবেজে ${D.teachers.length} জন শিক্ষক (${deptSet.length}টি বিভাগ)। সব বিভাগের পূর্ণ তালিকার জন্য বিভাগের অফিসিয়াল শিক্ষক পেজের লিংক বিভাগ পেজে দেওয়া আছে। ব্যক্তিগত মোবাইল নম্বর প্রকাশ করা হয় না।`;
$("#cat").innerHTML='<option value="">সব বিভাগ</option>'+deptSet.map(d=>`<option>${esc(d)}</option>`).join("");
const pre=new URLSearchParams(location.search).get("dept");
if(pre&&deptSet.includes(pre))$("#cat").value=pre;
function render(){const q=$("#q").value.toLowerCase(),cat=$("#cat").value;
 const list=D.teachers.filter(t=>(!cat||t.department===cat)&&(!q||(t.name+" "+t.department+" "+(t.designation||"")).toLowerCase().includes(q)));
 grid.innerHTML=list.slice(0,300).map(t=>`<article class="card"><span class="tag">${esc(t.department||"")}</span>
  <h3>${esc(t.name)}</h3><p>${esc(t.designation||"")}</p>
  ${t.email?`<p>✉️ <a href="mailto:${esc(t.email)}">${esc(t.email)}</a></p>`:""}
  ${t.url?`<p><a href="${esc(t.url)}" target="_blank" rel="noopener">অফিসিয়াল প্রোফাইল ↗</a></p>`:""}</article>`).join("");
 $("#empty").style.display=list.length?"none":"block";}
$("#q").oninput=render;$("#cat").onchange=render;render();})();
