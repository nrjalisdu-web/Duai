(async()=>{const D=await loadAll();const grid=$("#grid");
$("#sub").textContent="শিক্ষার্থী বাসের রুটসমূহ। সময়সূচি যেখানে অফিসিয়ালভাবে প্রকাশিত নয়, সেখানে তা স্পষ্ট লেখা আছে — যাত্রার আগে পরিবহন দপ্তরের নোটিশ মিলিয়ে নিন।";
function render(){const q=$("#q").value.toLowerCase();
 const list=D.buses.filter(b=>!q||(b.name+" "+(b.name_bn||"")+" "+(b.areas||b.stops||[]).join(" ")).toLowerCase().includes(q));
 grid.innerHTML=list.map(b=>`<article class="card"><span class="tag ${b.official?"":"gold"}">${b.official?"অফিসিয়াল তথ্য":"প্রকাশিত রুট তালিকা"}</span>
  <h3>🚌 ${esc(b.name_bn||b.name)}</h3><p>${esc(b.name)}</p>
  <p><b>রুট/এলাকা:</b> ${esc((b.areas||b.stops||[]).join(" → "))}</p>
  <p><b>সময়:</b> ${esc(b.times||"অফিসিয়াল সময়সূচি প্রকাশিত নয়")}</p>
  ${b.source?`<p><a href="${esc(b.source)}" target="_blank" rel="noopener">সূত্র ↗</a></p>`:""}</article>`).join("");
 $("#empty").style.display=list.length?"none":"block";}
$("#q").oninput=render;render();})();
