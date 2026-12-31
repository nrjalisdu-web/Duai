(async()=>{const D=await loadAll();const grid=$("#grid");
const depts=[];D.faculties.forEach(f=>(f.departments||[]).forEach(d=>{const id=String(d.url||"").replace(/\/+$/,"").split("/").pop().toUpperCase();
 depts.push({...d,id,teacher_url:d.teacher_url||`https://du.ac.bd/body/FacultyMembers/${id}`,faculty:f.name_en,faculty_bn:f.name_bn})}));
$("#sub").textContent=`${D.faculties.length}টি অনুষদে মোট ${depts.length}টি বিভাগ, সঙ্গে ${D.institutes.length}টি ইনস্টিটিউট।`;
$("#cat").innerHTML='<option value="">সব অনুষদ</option>'+D.faculties.map(f=>`<option value="${esc(f.name_en)}">${esc(f.name_bn||f.name_en)}</option>`).join("");
function render(){const q=$("#q").value.toLowerCase(),cat=$("#cat").value;
 const list=depts.filter(d=>(!cat||d.faculty===cat)&&(!q||(d.name_en+" "+(d.name_bn||"")+" "+d.faculty).toLowerCase().includes(q)));
 grid.innerHTML=list.map(d=>`<article class="card"><span class="tag">${esc(d.faculty_bn||d.faculty)}</span>
  <h3><a href="department.html?id=${encodeURIComponent(d.id)}">${esc(d.name_bn||d.name_en)}</a></h3><p>${esc(d.name_en)}</p>
  <p><a href="department.html?id=${encodeURIComponent(d.id)}">বিস্তারিত ও শিক্ষক দেখুন</a> ·
  ${d.url?`<a href="${esc(d.url)}" target="_blank" rel="noopener">বিভাগের পেজ ↗</a> · `:""}
  ${d.teacher_url?`<a href="${esc(d.teacher_url)}" target="_blank" rel="noopener">শিক্ষক তালিকা ↗</a> · `:""}
  <a href="teachers.html?dept=${encodeURIComponent(d.name_en.replace(/^Department of /,""))}">ডেটাবেজের শিক্ষক</a></p></article>`).join("")
  +(q||cat?"":D.institutes.map(i=>`<article class="card"><span class="tag gold">ইনস্টিটিউট</span><h3>${esc(i.name_bn||i.name_en)}</h3><p>${esc(i.name_en)}</p>
  ${i.url?`<p><a href="${esc(i.url)}" target="_blank" rel="noopener">অফিসিয়াল পেজ ↗</a></p>`:""}</article>`).join(""));
 $("#empty").style.display=list.length?"none":"block";}
$("#q").oninput=render;$("#cat").onchange=render;render();})();
