(async()=>{
const bnNum=n=>String(n).replace(/\d/g,d=>"০১২৩৪৫৬৭৮৯"[d]);
const codeOf=d=>String(d.url||"").replace(/\/+$/,"").split("/").pop().toUpperCase();
const slug=s=>String(s||"").toLowerCase().replace(/^department of /,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
const [facData,reviewsData,teachers]=await Promise.all([
  loadJSON("faculties.json"),loadJSON("department-reviews.json"),loadJSON("teachers.json")]);
const faculties=facData?.faculties||facData||[];
const reviews=reviewsData?.departments||reviewsData||[];
const depts=[];
faculties.forEach(f=>(f.departments||[]).forEach(d=>depts.push({...d,id:codeOf(d),
  faculty_en:f.name_en,faculty_bn:f.name_bn,
  short:d.name_en.replace(/^Department of /,"")})));
const wanted=(new URLSearchParams(location.search).get("id")||"").trim();
const dept=depts.find(d=>d.id===wanted.toUpperCase())
  ||depts.find(d=>slug(d.name_en)===slug(wanted)||d.name_en.toLowerCase()===wanted.toLowerCase()
    ||d.short.toLowerCase()===wanted.toLowerCase()||(d.name_bn&&d.name_bn===wanted));
const content=$("#content");
if(!dept){
  $("#title").textContent="🎓 বিভাগ পাওয়া যায়নি";
  $("#sub").textContent=wanted?`“${wanted}” নামে কোনো বিভাগ পাওয়া যায়নি।`:"কোন বিভাগ দেখতে চান তা নির্দিষ্ট করা হয়নি।";
  content.innerHTML=`<article class="card" style="text-align:center">
    <h3>সব বিভাগের তালিকা থেকে বেছে নিন</h3>
    <p>ঢাকা বিশ্ববিদ্যালয়ের ${bnNum(depts.length)}টি বিভাগের তালিকা, অনুষদ অনুযায়ী সাজানো আছে।</p>
    <p><a href="departments.html">🎓 সব বিভাগ দেখুন</a> · <a href="index.html">🏠 হোমে ফিরুন</a></p></article>`;
  return;
}
const rev=reviews.find(r=>r.id===dept.id)||{};
const nameBn=rev.name_bn||dept.name_bn||dept.name_en;
const teacherUrl=rev.teacher_url||dept.teacher_url||`https://du.ac.bd/body/FacultyMembers/${dept.id}`;
document.title=`${nameBn} বিভাগ | DU AI — ঢাকা বিশ্ববিদ্যালয় সহকারী`;
$("#title").textContent=`🎓 ${nameBn} বিভাগ`;
$("#sub").textContent=`${dept.name_en} · ${dept.faculty_bn||dept.faculty_en}`;
const est=rev.established?`<span class="tag gold">প্রতিষ্ঠা: ${bnNum(rev.established)} সাল</span>`:"";
const skills=(rev.skills_bn||[]).map(s=>`<span class="chip" style="cursor:default">${esc(s)}</span>`).join("");
const related=depts.filter(d=>d.faculty_en===dept.faculty_en&&d.id!==dept.id).slice(0,8)
  .map(d=>`<a class="chip" href="department.html?id=${encodeURIComponent(d.id)}">${esc(d.name_bn||d.short)}</a>`).join("");
content.innerHTML=`
<article class="card">
  <span class="tag">${esc(dept.faculty_bn||dept.faculty_en)}</span> ${est}
  <h3>${esc(nameBn)}</h3><p>${esc(dept.name_en)}</p>
  ${rev.established_note_bn?`<p>ℹ️ ${esc(rev.established_note_bn)}</p>`:""}
  <p>
    ${dept.url?`<a href="${esc(dept.url)}" target="_blank" rel="noopener">বিভাগের অফিসিয়াল পেজ ↗</a> · `:""}
    <a href="${esc(teacherUrl)}" target="_blank" rel="noopener">অফিসিয়াল শিক্ষক তালিকা ↗</a> ·
    <a href="map.html?q=${encodeURIComponent(nameBn)}">🗺️ ম্যাপে খুঁজুন</a> ·
    <a href="notices.html">📢 নোটিশ</a> ·
    <a href="departments.html">🎓 সব বিভাগ</a>
  </p>
</article>
${rev.overview_bn?`<article class="card" style="margin-top:14px"><h3>📖 কী পড়ানো হয়</h3><p>${esc(rev.overview_bn)}</p></article>`:""}
${rev.career_bn?`<article class="card" style="margin-top:14px"><h3>💼 ক্যারিয়ারের সুযোগ</h3><p>${esc(rev.career_bn)}</p></article>`:""}
${skills?`<article class="card" style="margin-top:14px"><h3>🛠️ যে দক্ষতাগুলো গড়ে ওঠে</h3><div class="chips" style="justify-content:flex-start;margin:8px 0 0">${skills}</div></article>`:""}
${rev.guidance_bn?`<article class="card" style="margin-top:14px"><h3>🧭 সাধারণ পরামর্শ</h3><p>${esc(rev.guidance_bn)}</p>
<p class="muted">${esc(reviewsData?.note_bn||"এটি সাধারণ তথ্যভিত্তিক পরিচিতি; হালনাগাদ তথ্যের জন্য বিভাগের অফিসিয়াল পেজ দেখুন।")}</p></article>`:""}
${related?`<article class="card" style="margin-top:14px"><h3>🎓 একই অনুষদের অন্য বিভাগ</h3><div class="chips" style="justify-content:flex-start;margin:8px 0 0">${related}</div></article>`:""}`;
/* teachers of this department */
const mine=(teachers||[]).filter(t=>t.department===dept.short);
$("#teachersSec").style.display="block";
$("#teachersSub").textContent=mine.length
  ?`ডেটাবেজে এই বিভাগের ${bnNum(mine.length)} জন শিক্ষক আছেন (অফিসিয়াল DU শিক্ষক পেজ থেকে সংগৃহীত)। শুধু অফিসিয়াল ইমেইল দেখানো হয়, ব্যক্তিগত মোবাইল নম্বর নয়।`
  :"ডেটাবেজে এই বিভাগের শিক্ষক এখনো যোগ হয়নি; অফিসিয়াল শিক্ষক তালিকার লিংক ওপরে দেওয়া আছে।";
function renderTeachers(){
  const q=$("#tq").value.toLowerCase();
  const list=mine.filter(t=>!q||(t.name+" "+(t.designation||"")).toLowerCase().includes(q));
  $("#tgrid").innerHTML=list.map(t=>`<article class="card"><span class="tag">${esc(t.department||"")}</span>
    <h3>${esc(t.name)}</h3><p>${esc(t.designation||"")}</p>
    ${t.email?`<p>✉️ <a href="mailto:${esc(t.email)}">${esc(t.email)}</a></p>`:""}
    ${t.url?`<p><a href="${esc(t.url)}" target="_blank" rel="noopener">অফিসিয়াল প্রোফাইল ↗</a></p>`:""}</article>`).join("");
  $("#tempty").style.display=list.length?"none":"block";
}
$("#tq").oninput=renderTeachers;renderTeachers();
})();
