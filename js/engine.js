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
      news = (D.news && D.news.items) || [], archive = D.archive || {}, reviews = D.reviews || {};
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

    function answer(raw) {
      const q = String(raw || "").trim();
      if (!q) return "কিছু লিখুন, আমি সাহায্য করছি।";
      if (has(q, ["আসসালামু", "হ্যালো", "hello", "hi", "হাই"]) && q.length < 30)
        return "আসসালামু আলাইকুম! আমি ঢাকা বিশ্ববিদ্যালয়ের AI সহকারী। হল, বিভাগ, শিক্ষক, বাস, নোটিশ, রেজাল্ট বা কোনো ভবনের রুট — যেকোনো কিছু জিজ্ঞেস করুন।";
      if (has(q, ["সাহায্য", "help", "কী করতে পারো", "কি করতে পারো", "কী পারো"]))
        return "আমি যা পারি:\n• হলের তথ্য — যেমন: জহুরুল হক হল\n• বিভাগ/অনুষদ — যেমন: দর্শন বিভাগ\n• শিক্ষক খোঁজা — শিক্ষকের নাম লিখুন\n• বাসের রুট — যেমন: বৈশাখী বাস কোথায় যায়\n• নোটিশ — যেমন: সর্বশেষ নোটিশ\n• রেজাল্ট/EIS/ভর্তি লিংক\n• ভবনের রুট — যেমন: কার্জন হল কোথায়, রুট দেখাও\n• ডকুমেন্ট স্ক্যান — scanner.html\n• আবহাওয়া ও সময় — যেমন: আজকের আবহাওয়া\n• ঢাবির খবর ও আর্কাইভ — যেমন: সর্বশেষ খবর, ঢাবির ইতিহাস\n• সবার সঙ্গে খোলা চ্যাট — community.html";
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
      return "দুঃখিত, এই প্রশ্নের উত্তর আমার ডেটাবেজে পেলাম না। হল, বিভাগ, শিক্ষকের নাম, বাসের নাম, নোটিশ বা ভবনের নাম লিখে আবার চেষ্টা করুন।\nঅফিসিয়াল ওয়েবসাইট: https://www.du.ac.bd\nচাইলে ওপরে ⚙️ থেকে নিজের Gemini API key যোগ করে খোলা প্রশ্নের উত্তরও নিতে পারবেন।";
    }

    function suggestions(prefix, limit) {
      const q = norm(prefix); if (q.length < 2) return [];
      const pool = [];
      halls.forEach(h => pool.push({ label: `🏛️ ${h.name_bn || h.name_en}`, value: h.name_bn || h.name_en }));
      departments.forEach(d => pool.push({ label: `🎓 ${d.name_bn || d.name_en}`, value: (d.name_bn || d.name_en) + " বিভাগ" }));
      places.forEach(p => pool.push({ label: `📍 ${p.name_bn || p.name_en}`, value: (p.name_bn || p.name_en) + " কোথায়, রুট দেখাও" }));
      buses.forEach(b => pool.push({ label: `🚌 ${b.name_bn || b.name} বাস`, value: (b.name_bn || b.name) + " বাসের রুট" }));
      teachers.slice(0, 400).forEach(t => pool.push({ label: `👨‍🏫 ${t.name}`, value: t.name }));
      return pool.map(p => ({ ...p, s: score(prefix, p.label) }))
        .filter(p => p.s >= 12).sort((a, b) => b.s - a.s).slice(0, limit || 7);
    }
    return { answer, suggestions, departments, counts: { faculties: faculties.length, departments: departments.length, halls: halls.length, teachers: teachers.length, places: places.length, buses: buses.length, notices: notices.length, links: links.length, institutes: institutes.length, guides: guides.length } };
  }
  global.DUEngine = { createEngine, norm, score };
  if (typeof module !== "undefined" && module.exports) module.exports = global.DUEngine;
})(typeof window !== "undefined" ? window : globalThis);
