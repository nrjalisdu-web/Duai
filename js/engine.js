/* DU AI local knowledge engine — works in browser and Node (for tests). */
(function (global) {
  "use strict";
  function norm(s) {
    return String(s || "").toLowerCase()
      .replace(/[০-৯]/g, d => "0123456789"["০১২৩৪৫৬৭৮৯".indexOf(d)])
      .replace(/[।,.!?;:'"()\-_/]/g, " ")
      .replace(/\s+/g, " ").trim();
  }
  function tokens(s) { return norm(s).split(" ").filter(t => t.length > 1); }
  function score(query, text) {
    const q = norm(query), t = norm(text);
    if (!q || !t) return 0;
    if (t === q) return 100;
    if (t.includes(q)) return 80 + Math.min(15, q.length);
    if (q.includes(t) && t.length > 3) return 70;
    let s = 0; const tt = new Set(tokens(t));
    for (const w of tokens(q)) {
      if (tt.has(w)) s += 18;
      else for (const x of tt) if (x.startsWith(w) || w.startsWith(x)) { s += 9; break; }
    }
    return s;
  }
  function best(query, items, textFn, min) {
    let out = [];
    for (const it of items || []) { const s = score(query, textFn(it)); if (s >= (min || 18)) out.push({ it, s }); }
    return out.sort((a, b) => b.s - a.s);
  }
  const has = (q, words) => words.some(w => norm(q).includes(norm(w)));

  function createEngine(D) {
    const faculties = D.faculties || [], halls = D.halls || [], teachers = D.teachers || [],
      places = D.places || [], buses = D.buses || [], notices = D.notices || [],
      links = D.links || [], institutes = D.institutes || [], guides = D.guides || [],
      news = (D.news && D.news.items) || [], archive = D.archive || {}, reviews = D.reviews || {},
      faq = (D.faq && D.faq.items) || D.faq || [], alumni = (D.alumni && D.alumni.items) || D.alumni || [];
    const departments = [];
    faculties.forEach(f => (f.departments || []).forEach(d => departments.push({ ...d, faculty: f.name_en, faculty_bn: f.name_bn })));

    function hallText(h) {
      let t = `🏛️ ${h.name_bn || h.name_en} (${h.name_en})`;
      if (h.type) t += `\nধরন: ${h.type === "female" ? "ছাত্রী হল" : h.type === "male" ? "ছাত্র হল" : h.type}`;
      if (h.established) t += `\nপ্রতিষ্ঠা: ${h.established}`;
      if (h.provost) t += `\nপ্রাধ্যক্ষ (Provost): ${h.provost}`;
      if (h.desc) t += `\n${h.desc}`;
      if (h.url) t += `\nঅফিসিয়াল পেজ: ${h.url}`;
      t += `\nম্যাপে দেখতে: map.html?q=${encodeURIComponent(h.name_en)}`;
      return t;
    }
    function deptText(d) {
      let t = `🎓 ${d.name_bn || d.name_en} (${d.name_en})\nঅনুষদ: ${d.faculty_bn || d.faculty}`;
      const ts = teachers.filter(x => norm(x.department) === norm(d.name_en.replace(/^Department of /i, "")));
      if (ts.length) t += `\nএই ডেটাবেজে শিক্ষক: ${ts.length} জন — তালিকা: teachers.html?dept=${encodeURIComponent(d.name_en)}`;
      if (d.teacher_url) t += `\nঅফিসিয়াল শিক্ষক তালিকা: ${d.teacher_url}`;
      if (d.url) t += `\nবিভাগের অফিসিয়াল পেজ: ${d.url}`;
      const rv = (reviews.departments||reviews.items||[]).find(r=>norm(r.name_en||"")===norm(d.name_en)||norm(r.name_bn||"")===norm(d.name_bn||""));
      if (rv) { if(rv.overview_bn) t += `\n\n📖 পরিচিতি: ${rv.overview_bn}`; if(rv.career_bn) t += `\n💼 ক্যারিয়ার: ${rv.career_bn}`;
        if(rv.id) t += `\nবিস্তারিত পেজ: department.html?id=${rv.id}`; }
      return t;
    }
    function teacherText(t) {
      let s = `👨‍🏫 ${t.name}\n${t.designation || ""}${t.department ? " — " + t.department : ""}`;
      if (t.email) s += `\nঅফিসিয়াল ইমেইল: ${t.email}`;
      if (t.url) s += `\nঅফিসিয়াল প্রোফাইল: ${t.url}`;
      return s;
    }
    function placeText(p) {
      let t = `📍 ${p.name_bn || p.name_en} (${p.name_en})`;
      if (p.desc) t += `\n${p.desc}`;
      t += `\nরুট দেখতে ম্যাপে যান: map.html?q=${encodeURIComponent(p.name_en)}`;
      t += `\nGoogle Maps: https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
      return t;
    }
    function busText(b) {
      let t = `🚌 ${b.name_bn || b.name} (${b.name})`;
      const areas = b.areas || b.stops || [];
      if (areas.length) t += `\nরুট/এলাকা: ${areas.join(" → ")}`;
      if (b.times) t += `\nসময়: ${b.times}`;
      else t += `\nসময়সূচি অফিসিয়ালভাবে প্রকাশিত নয় — বিশ্ববিদ্যালয়ের পরিবহন দপ্তর/নোটিশ দেখুন।`;
      if (b.source) t += `\nসূত্র: ${b.source}`;
      return t;
    }
    function noticeText(n) {
      return `📢 ${n.title}\nতারিখ: ${n.date || "—"} | বিভাগ: ${n.category || "সাধারণ"}${n.summary ? "\n" + n.summary : ""}\nঅফিসিয়াল লিংক: ${n.url}`;
    }

    function alumniText(a){return `🎓 ${a.name_bn||a.name_en} (${a.name_en})\nক্ষেত্র: ${a.category||""}${a.department?`\nবিভাগ: ${a.department}`:""}\n${a.achievement_bn||""}${a.source?`\nসূত্র: ${a.source}`:""}`;}
    function faqAnswer(q){
      const hits=best(q,faq,f=>`${f.q_bn} ${f.q_en||""} ${(f.keywords||[]).join(" ")}`,26);
      if(!hits.length)return null;
      const f=hits[0].it;
      return `❓ ${f.q_bn}\n${f.a_bn}${f.source?`\nসূত্র: ${f.source}`:""}`;
    }
    function answer(raw) {
      const q = String(raw || "").trim();
      if (!q) return "কিছু লিখুন, আমি সাহায্য করছি।";
      if (has(q, ["আসসালামু", "হ্যালো", "hello", "hi", "হাই"]) && q.length < 30)
        return "আসসালামু আলাইকুম! আমি ঢাকা বিশ্ববিদ্যালয়ের AI সহকারী। হল, বিভাগ, শিক্ষক, বাস, নোটিশ, রেজাল্ট বা কোনো ভবনের রুট — যেকোনো কিছু জিজ্ঞেস করুন।";
      if (has(q, ["সাহায্য", "help", "কী করতে পারো", "কি করতে পারো", "কী পারো"]))
        return "আমি যা পারি:\n• হলের তথ্য — যেমন: জহুরুল হক হল\n• বিভাগ/অনুষদ — যেমন: দর্শন বিভাগ\n• শিক্ষক খোঁজা — শিক্ষকের নাম লিখুন\n• বাসের রুট — যেমন: বৈশাখী বাস কোথায় যায়\n• নোটিশ — যেমন: সর্বশেষ নোটিশ\n• রেজাল্ট/EIS/ভর্তি লিংক\n• ভবনের রুট — যেমন: কার্জন হল কোথায়, রুট দেখাও\n• ডকুমেন্ট স্ক্যান — scanner.html\n• আবহাওয়া ও সময় — যেমন: আজকের আবহাওয়া\n• ঢাবির খবর ও আর্কাইভ — যেমন: সর্বশেষ খবর, ঢাবির ইতিহাস\n• সবার সঙ্গে খোলা চ্যাট — community.html\n• অফিসের সময় — যেমন: রেজিস্ট্রার ভবন কবে খোলা থাকে\n• প্রাক্তন শিক্ষার্থী — যেমন: ড. মুহম্মদ ইউনূস কোন বিভাগের";
      // alumni search
      if (has(q, ["প্রাক্তন","alumni","বিখ্যাত ছাত্র","সাবেক ছাত্র","সাবেক শিক্ষার্থী"]) || alumni.some(a=>[a.name_bn||"",a.name_en].some(n=>{const c=norm(n);const qq=norm(q);return c.length>4&&(qq.includes(c)||tokens(c).filter(t=>t.length>2).every(t=>tokens(qq).some(w=>w===t||(w.startsWith(t.slice(0,4))&&t.startsWith(w.slice(0,4))))))}))) {
        const clean=x=>norm(x).replace(/(^| )(ড|ডক্টর|dr|professor|অধ্যাপক) /g," ").trim();
        const ah=best(q,alumni,a=>`${a.name_en} ${a.name_bn||""} ${a.category||""} ${a.department||""}`,30);
        const named=alumni.map(a=>{const names=[clean(a.name_bn||""),clean(a.name_en)];
          const hit=names.some(n=>n.length>4&&(clean(q).includes(n)||tokens(n).filter(t=>t.length>2).every(t=>tokens(clean(q)).some(w=>w===t||w.startsWith(t.slice(0,4))&&t.startsWith(w.slice(0,4))))));
          return {it:a,s:hit?99:0};}).filter(h=>h.s>0);
        if(named.length) return named.slice(0,4).map(h=>alumniText(h.it)).join("\n\n")+"\n\nসব প্রাক্তন শিক্ষার্থী সার্চ: news.html";
        if(ah.length && has(q,["প্রাক্তন","alumni"])) return "🎓 উল্লেখযোগ্য প্রাক্তন শিক্ষার্থী:\n\n"+ah.slice(0,8).map(h=>alumniText(h.it)).join("\n\n")+"\n\nসবাইকে সার্চ করতে: news.html";
        if(has(q,["প্রাক্তন","alumni","বিখ্যাত ছাত্র"])) return `🎓 ঢাকা বিশ্ববিদ্যালয়ের উল্লেখযোগ্য প্রাক্তন শিক্ষার্থী ${alumni.length} জনের তথ্য এই অ্যাপে আছে। নাম লিখলেই পাবেন, যেমন: ড. মুহম্মদ ইউনূস কোন বিভাগের ছাত্র ছিলেন?\nতালিকা ও সার্চ: news.html`;
      }
      // FAQ — office hours & practical questions, instant answer
      const faqHit=faqAnswer(q);
      if(faqHit && has(q,["খোলা","বন্ধ","সময়","কবে","কখন","কোথায়","কীভাবে","কিভাবে","কেমনে","কত","কি","কী","hours","open","when","where","how"])) return faqHit;
      if (has(q, ["কমন চ্যাট", "common chat", "সবার সঙ্গে চ্যাট", "সবার সাথে চ্যাট", "ওপেন চ্যাট", "open chat", "গ্রুপ চ্যাট", "group chat", "সবার চ্যাট", "পাবলিক চ্যাট"]))
        return "💬 কমন চ্যাট খুলুন: community.html\nলগইন লাগবে না — শুধু নাম লিখলেই সবার সঙ্গে খোলা চ্যাটে যোগ দিতে পারবেন। পাবলিক চ্যাট, তাই ব্যক্তিগত তথ্য (ফোন/পাসওয়ার্ড) দেবেন না।";
      if (has(q, ["স্ক্যান", "scan", "scanner", "ডকুমেন্ট স্ক্যান", "pdf বানাও", "পিডিএফ বানাও"]))
        return "📷 ডকুমেন্ট স্ক্যানার খুলুন: scanner.html\nক্যামেরা বা ছবি আপলোড করে কোণা মিলিয়ে ফিল্টার দিয়ে স্ক্যান করুন, JPG/PNG/PDF হিসেবে ফোনে সেভ বা শেয়ার করা যাবে। সবকিছু আপনার ফোনেই হয়, সার্ভারে যায় না।";
      if (has(q, ["আবহাওয়া", "weather", "তাপমাত্রা", "বৃষ্টি হবে", "আজকের তারিখ", "কয়টা বাজে", "সময় কত", "aqi", "বায়ু"]))
        return "🌤️ ঢাকা বিশ্ববিদ্যালয় এলাকার লাইভ আবহাওয়া, তারিখ ও সময় হোমপেজের ওয়েদার উইজেটে দেখুন, অথবা টুলস পেজে: tools.html";
      if (has(q, ["খবর", "সংবাদ", "news", "পত্রিকা"])) {
        if (news.length) return "📰 ঢাকা বিশ্ববিদ্যালয় নিয়ে সাম্প্রতিক খবর:\n\n" + news.slice(0,5).map(n=>`• ${n.title} (${n.outlet}, ${n.date})\n${n.url}`).join("\n\n") + "\n\nসব খবর ও আর্কাইভ: news.html";
        return "📰 ঢাবির খবর ও আর্কাইভ: news.html";
      }
      if (has(q, ["আর্কাইভ", "archive", "ইতিহাস", "history", "প্রতিষ্ঠা কবে", "টাইমলাইন", "প্রাক্তন শিক্ষার্থী", "alumni", "রিপোজিটরি", "repository"])) {
        let t = "🏛️ ঢাকা বিশ্ববিদ্যালয়ের ইতিহাস ও আর্কাইভ: news.html";
        const tl = archive.timeline || [];
        if (tl.length) t += "\n\n" + tl.slice(0,5).map(x=>`• ${x.year} — ${x.title}`).join("\n");
        return t;
      }
      // how-to guides
      if (has(q, ["কীভাবে", "কিভাবে", "কেমনে", "how to", "তুলব", "তোলা", "হারিয়ে", "হারানো", "lost", "ট্রান্সক্রিপ্ট", "transcript", "সনদ", "certificate", "আইডি কার্ড", "id card", "লাইব্রেরি কার্ড", "সিট", "seat"])) {
        const gh = best(q, guides, g => `${g.title_bn || ""} ${g.title_en || ""} ${g.category || ""} ${(g.keywords || []).join(" ")}`, 12);
        if (gh.length) { const g = gh[0].it;
          let t = `🧭 ${g.title_bn || g.title_en}`;
          if (g.steps && g.steps.length) t += "\n\nধাপসমূহ:\n" + g.steps.map((x, i) => `${i + 1}. ${x}`).join("\n");
          if (g.documents && g.documents.length) t += "\n\nপ্রয়োজনীয় কাগজপত্র: " + g.documents.join(", ");
          if (g.fee) t += "\nফি: " + g.fee;
          if (g.office) t += "\nঅফিস/জায়গা: " + g.office;
          if (g.url) t += "\nঅফিসিয়াল লিংক: " + g.url;
          if (g.verified === false) t += "\n(সব তথ্য অফিসিয়ালভাবে যাচাই হয়নি — অফিসে নিশ্চিত হয়ে নিন)";
          t += "\n\nসব গাইড: guides.html";
          return t; }
      }
      // notices
      if (has(q, ["নোটিশ", "notice", "বিজ্ঞপ্তি"])) {
        let list = notices;
        if (has(q, ["ভর্তি", "admission"])) list = notices.filter(n => /admission|ভর্তি/i.test(n.category + n.title));
        else if (has(q, ["রেজাল্ট", "result", "পরীক্ষা", "exam"])) list = notices.filter(n => /exam|result|পরীক্ষা|রেজাল্ট/i.test(n.category + n.title));
        else if (has(q, ["বৃত্তি", "scholarship"])) list = notices.filter(n => /scholarship|বৃত্তি/i.test(n.category + n.title));
        else if (has(q, ["হল", "hall"])) list = notices.filter(n => /hall|হল/i.test(n.category + n.title));
        if (!list.length) list = notices;
        return "সর্বশেষ নোটিশসমূহ:\n\n" + list.slice(0, 5).map(noticeText).join("\n\n") + "\n\nসব নোটিশ: notices.html";
      }
      // links intents
      const linkHit = best(q, links, l => `${l.title} ${l.title_bn || ""} ${l.category || ""} ${l.desc || ""}`, 12);
      if (has(q, ["রেজাল্ট", "result", "eis", "ভর্তি", "admission", "লাইব্রেরি", "library", "ওয়েবসাইট", "website", "লিংক", "link"]) && linkHit.length) {
        const l = linkHit[0].it;
        return `🔗 ${l.title_bn || l.title}\n${l.desc || ""}\n${l.url}\n\nসব সেবার লিংক: links.html`;
      }
      // bus
      if (has(q, ["বাস", "bus", "পরিবহন", "transport"])) {
        const hits = best(q, buses, b => `${b.name} ${b.name_bn || ""} ${(b.areas || b.stops || []).join(" ")}`, 12);
        const specific = hits.filter(h => score(q, `${h.it.name} ${h.it.name_bn || ""}`) >= 18);
        if (specific.length) return specific.slice(0, 3).map(h => busText(h.it)).join("\n\n");
        if (hits.length && has(q, ["কোথায়", "কোন", "যায়", "route", "রুট"]) && hits[0].s >= 30)
          return hits.slice(0, 3).map(h => busText(h.it)).join("\n\n");
        return `ঢাকা বিশ্ববিদ্যালয়ের বাস রুট (${buses.length}টি):\n` +
          buses.map(b => `• ${b.name_bn || b.name}`).join("\n") +
          "\n\nবিস্তারিত: buses.html\nবাসের নাম লিখলেই রুট দেখাব।";
      }
      // hall list
      if (has(q, ["হলের তালিকা", "সব হল", "কয়টি হল", "কতগুলো হল", "hall list", "halls"])) {
        return `ঢাকা বিশ্ববিদ্যালয়ে আবাসিক হল ${halls.length}টি:\n` +
          halls.map(h => `• ${h.name_bn || h.name_en}`).join("\n") + "\n\nবিস্তারিত: halls.html";
      }
      // faculty/department list
      if (has(q, ["অনুষদ", "faculty", "faculties", "বিভাগের তালিকা", "সব বিভাগ", "কয়টি বিভাগ", "departments"])) {
        const fh = best(q, faculties, f => `${f.name_en} ${f.name_bn || ""}`, 30);
        if (fh.length && !has(q, ["তালিকা", "সব", "কয়টি", "কত"])) {
          const f = fh[0].it;
          return `🎓 ${f.name_bn || f.name_en} (${f.name_en})\nবিভাগসমূহ (${(f.departments || []).length}টি):\n` +
            (f.departments || []).map(d => `• ${d.name_bn || d.name_en}`).join("\n") + "\n\nবিস্তারিত: departments.html";
        }
        return `অনুষদ ${faculties.length}টি, বিভাগ মোট ${departments.length}টি:\n` +
          faculties.map(f => `• ${f.name_bn || f.name_en} — ${(f.departments || []).length}টি বিভাগ`).join("\n") +
          "\n\nবিস্তারিত: departments.html";
      }
      // specific entities — score all, pick strongest category
      const cand = [];
      best(q, halls, h => `${h.name_en} ${h.name_bn || ""}`, 18).slice(0, 3).forEach(h => cand.push({ k: "hall", ...h }));
      best(q, departments, d => `${d.name_en} ${d.name_bn || ""}`, 18).slice(0, 3).forEach(h => cand.push({ k: "dept", ...h }));
      best(q, teachers, t => `${t.name} ${t.department}`, 25).slice(0, 5).forEach(h => cand.push({ k: "teacher", ...h }));
      best(q, places, p => `${p.name_en} ${p.name_bn || ""}`, 18).slice(0, 3).forEach(h => cand.push({ k: "place", ...h }));
      best(q, institutes, i => `${i.name_en} ${i.name_bn || ""}`, 25).slice(0, 2).forEach(h => cand.push({ k: "institute", ...h }));
      cand.forEach(c => {
        if (c.k === "dept" && has(q, ["বিভাগ", "department", "dept"])) c.s += 60;
        if (c.k === "hall" && has(q, ["হল", "hall"]) && !has(q, ["কোথায়", "রুট", "route", "কোথায়"])) c.s += 60;
        if (c.k === "place" && has(q, ["কোথায়", "কোথায়", "রুট", "route", "যাব", "যেতে"])) c.s += 60;
        if (c.k === "teacher" && has(q, ["শিক্ষক", "স্যার", "ম্যাডাম", "teacher", "professor", "অধ্যাপক"])) c.s += 40;
      });
      cand.sort((a, b) => b.s - a.s);
      if (cand.length) {
        const top = cand[0];
        if (top.k === "teacher") {
          const ts = cand.filter(c => c.k === "teacher").slice(0, 5);
          return ts.map(c => teacherText(c.it)).join("\n\n") +
            "\n\nআরও শিক্ষক খুঁজতে: teachers.html (ব্যক্তিগত মোবাইল নম্বর দেওয়া হয় না; অফিসিয়াল প্রোফাইল/ইমেইল দেওয়া আছে)";
        }
        if (top.k === "hall") return hallText(top.it);
        if (top.k === "dept") return deptText(top.it);
        if (top.k === "place") return placeText(top.it);
        if (top.k === "institute") return `🏫 ${top.it.name_bn || top.it.name_en} (${top.it.name_en})${top.it.url ? "\nঅফিসিয়াল পেজ: " + top.it.url : ""}`;
      }
      const rel=best(q,faq,f=>`${f.q_bn} ${(f.keywords||[]).join(" ")}`,10).slice(0,3);
      return "দুঃখিত, এই প্রশ্নের সরাসরি উত্তর আমার ডেটাবেজে পেলাম না।"+(rel.length?"\n\nসম্পর্কিত প্রশ্ন:\n"+rel.map(h=>"• "+h.it.q_bn).join("\n"):"")+"\n\nঅফিসিয়াল সাইটে খুঁজুন: https://www.google.com/search?q="+encodeURIComponent("site:du.ac.bd "+q)+"\nঢাবির ওয়েবসাইট: https://www.du.ac.bd\n\n💡 সব প্রশ্নের উত্তর পেতে: সার্ভারে AI চালু থাকলে আমি নিজে থেকেই Gemini দিয়ে উত্তর আনার চেষ্টা করব (key লাগবে না)। না থাকলে চ্যাটের ⋮ মেনু থেকে সেটিংসে নিজের ফ্রি Gemini API key যোগ করুন (aistudio.google.com/apikey)।";
    }

    function suggestions(prefix, limit) {
      const q = norm(prefix); if (q.length < 2) return [];
      const pool = [];
      halls.forEach(h => pool.push({ label: `🏛️ ${h.name_bn || h.name_en}`, value: h.name_bn || h.name_en }));
      departments.forEach(d => pool.push({ label: `🎓 ${d.name_bn || d.name_en}`, value: (d.name_bn || d.name_en) + " বিভাগ" }));
      places.forEach(p => pool.push({ label: `📍 ${p.name_bn || p.name_en}`, value: (p.name_bn || p.name_en) + " কোথায়, রুট দেখাও" }));
      buses.forEach(b => pool.push({ label: `🚌 ${b.name_bn || b.name} বাস`, value: (b.name_bn || b.name) + " বাসের রুট" }));
      teachers.slice(0, 400).forEach(t => pool.push({ label: `👨‍🏫 ${t.name}`, value: t.name }));
      faq.forEach(f => pool.push({ label: `❓ ${f.q_bn}`, value: f.q_bn }));
      alumni.forEach(a => pool.push({ label: `🎓 ${a.name_bn||a.name_en}`, value: (a.name_bn||a.name_en)+" কোন বিভাগের প্রাক্তন শিক্ষার্থী?" }));
      return pool.map(p => ({ ...p, s: score(prefix, p.label) }))
        .filter(p => p.s >= 12).sort((a, b) => b.s - a.s).slice(0, limit || 7);
    }
    return { answer, suggestions, departments, counts: { faculties: faculties.length, departments: departments.length, halls: halls.length, teachers: teachers.length, places: places.length, buses: buses.length, notices: notices.length, links: links.length, institutes: institutes.length, guides: guides.length, faq: faq.length, alumni: alumni.length } };
  }
  global.DUEngine = { createEngine, norm, score };
  if (typeof module !== "undefined" && module.exports) module.exports = global.DUEngine;
})(typeof window !== "undefined" ? window : globalThis);
