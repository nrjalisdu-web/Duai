const CACHE="duai-v5";
const CORE=["index.html","js/discover.js","js/menu.js","discover.html","community.html","notices.html","news.html","tools.html","scanner.html","department.html","map.html","halls.html","departments.html","teachers.html","buses.html","links.html","guides.html",
"css/style.css","js/common.js","js/community.js","js/vendor/mqtt.min.js","js/engine.js","js/chat.js","js/weather.js","js/scanner.js","js/news.js","js/department.js","js/extra.js","js/nav.js","assets/favicon.svg","manifest.json",
"data/faculties.json","data/halls.json","data/teachers.json","data/places.json","data/buses.json","data/notices.json","data/links.json","data/institutes.json","data/guides.json","data/news.json","data/archive.json","data/department-reviews.json","data/faq.json","data/alumni.json"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET"||!e.request.url.startsWith(location.origin))return;
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c));return r;})
    .catch(()=>caches.match(e.request)));
});
