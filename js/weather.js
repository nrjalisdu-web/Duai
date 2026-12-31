/* DU AI — আবহাওয়া + তারিখ/সময় উইজেট (Open-Meteo, key লাগে না)
   ব্যবহার: <div id="duaiWeather" data-duai-weather></div>
            <script src="js/weather.js"></script>
   Pure functions নিচে module.exports দিয়ে Node-এ টেস্ট করা যায়। */
(function (global) {
  "use strict";

  var DU_LAT = 23.7337, DU_LON = 90.3929; // ঢাকা বিশ্ববিদ্যালয় এলাকা
  var CACHE_KEY = "duai-weather-cache-v1";
  var CACHE_FRESH_MS = 30 * 60 * 1000;

  var FORECAST_URL = "https://api.open-meteo.com/v1/forecast?latitude=" + DU_LAT +
    "&longitude=" + DU_LON +
    "&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m,wind_direction_10m" +
    "&hourly=temperature_2m,weather_code,precipitation_probability" +
    "&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max" +
    "&timezone=Asia%2FDhaka&forecast_days=3";
  var AQI_URL = "https://air-quality-api.open-meteo.com/v1/air-quality?latitude=" + DU_LAT +
    "&longitude=" + DU_LON + "&current=us_aqi,pm2_5,pm10&timezone=Asia%2FDhaka";

  /* ---------- pure helpers ---------- */
  var BN_DIGITS = "০১২৩৪৫৬৭৮৯";
  function bnNum(v, decimals) {
    if (v === null || v === undefined || isNaN(v)) return "—";
    var s = (decimals != null ? Number(v).toFixed(decimals) : String(Math.round(Number(v))));
    return s.replace(/[0-9]/g, function (d) { return BN_DIGITS[+d]; }).replace(".", ".").replace("-", "−");
  }
  function bnDigitsStr(s) { return String(s).replace(/[0-9]/g, function (d) { return BN_DIGITS[+d]; }); }

  // WMO weather code -> বাংলা অবস্থা + আইকন
  function wmoInfo(code, isDay) {
    var day = isDay !== 0 && isDay !== false;
    var map = {
      0: ["পরিষ্কার আকাশ", day ? "☀️" : "🌙"],
      1: ["প্রায় পরিষ্কার", day ? "🌤️" : "🌙"],
      2: ["আংশিক মেঘলা", "⛅"],
      3: ["মেঘলা", "☁️"],
      45: ["কুয়াশা", "🌫️"], 48: ["কুয়াশা (তুষার জমা)", "🌫️"],
      51: ["হালকা গুঁড়ি বৃষ্টি", "🌦️"], 53: ["গুঁড়ি বৃষ্টি", "🌦️"], 55: ["ঘন গুঁড়ি বৃষ্টি", "🌧️"],
      56: ["হিম গুঁড়ি বৃষ্টি", "🌧️"], 57: ["হিম গুঁড়ি বৃষ্টি", "🌧️"],
      61: ["হালকা বৃষ্টি", "🌦️"], 63: ["বৃষ্টি", "🌧️"], 65: ["ভারী বৃষ্টি", "🌧️"],
      66: ["হিম বৃষ্টি", "🌧️"], 67: ["হিম বৃষ্টি", "🌧️"],
      71: ["হালকা তুষার", "🌨️"], 73: ["তুষার", "🌨️"], 75: ["ভারী তুষার", "❄️"], 77: ["তুষার দানা", "🌨️"],
      80: ["হালকা বৃষ্টির ঝাপটা", "🌦️"], 81: ["বৃষ্টির ঝাপটা", "🌧️"], 82: ["প্রবল বৃষ্টির ঝাপটা", "⛈️"],
      85: ["তুষার ঝাপটা", "🌨️"], 86: ["তুষার ঝাপটা", "🌨️"],
      95: ["বজ্রসহ বৃষ্টি", "⛈️"], 96: ["শিলাসহ বজ্রবৃষ্টি", "⛈️"], 99: ["শিলাসহ প্রবল বজ্রবৃষ্টি", "⛈️"]
    };
    var hit = map[code];
    return hit ? { label: hit[0], icon: hit[1] } : { label: "আবহাওয়া", icon: "🌡️" };
  }

  function windDirBn(deg) {
    if (deg == null || isNaN(deg)) return "";
    var dirs = ["উত্তর", "উত্তর-পূর্ব", "পূর্ব", "দক্ষিণ-পূর্ব", "দক্ষিণ", "দক্ষিণ-পশ্চিম", "পশ্চিম", "উত্তর-পশ্চিম"];
    return dirs[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
  }

  function aqiInfo(aqi) {
    if (aqi == null || isNaN(aqi)) return null;
    if (aqi <= 50) return { label: "ভালো", cls: "good" };
    if (aqi <= 100) return { label: "মাঝারি", cls: "mid" };
    if (aqi <= 150) return { label: "সংবেদনশীলদের জন্য অস্বাস্থ্যকর", cls: "warn" };
    if (aqi <= 200) return { label: "অস্বাস্থ্যকর", cls: "bad" };
    if (aqi <= 300) return { label: "খুব অস্বাস্থ্যকর", cls: "bad" };
    return { label: "বিপজ্জনক", cls: "bad" };
  }

  /* বাংলা তারিখ — সংশোধিত বাংলা পঞ্জিকা (বাংলাদেশ):
     ১ বৈশাখ = ১৪ এপ্রিল; প্রথম ৬ মাস ৩১ দিন, ফাল্গুন ২৯ (অধিবর্ষে ৩০), বাকি ৩০।
     যাচাই: ১ ফাল্গুন = ১৪ ফেব্রুয়ারি, ১ চৈত্র = ১৫ মার্চ। */
  var BN_MONTHS = ["বৈশাখ", "জ্যৈষ্ঠ", "আষাঢ়", "শ্রাবণ", "ভাদ্র", "আশ্বিন",
    "কার্তিক", "অগ্রহায়ণ", "পৌষ", "মাঘ", "ফাল্গুন", "চৈত্র"];
  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function banglaDate(year, month, day) { // month 1-12, Gregorian (ঢাকার তারিখ)
    var startYear = (month > 4 || (month === 4 && day >= 14)) ? year : year - 1;
    var bnYear = startYear - 593;
    // ১৪ এপ্রিল (startYear) থেকে দিনের হিসাব
    var start = Date.UTC(startYear, 3, 14);
    var cur = Date.UTC(year, month - 1, day);
    var diff = Math.round((cur - start) / 86400000); // 0-based
    var lengths = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, isLeap(startYear + 1) ? 30 : 29, 30];
    var m = 0;
    while (m < 12 && diff >= lengths[m]) { diff -= lengths[m]; m++; }
    if (m > 11) { m = 11; diff = lengths[11] - 1; }
    return { day: diff + 1, monthIndex: m, month: BN_MONTHS[m], year: bnYear,
      text: bnNum(diff + 1) + " " + BN_MONTHS[m] + " " + bnNum(bnYear) + " বঙ্গাব্দ" };
  }

  var BN_WEEKDAYS = ["রবিবার", "সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার", "শনিবার"];
  var BN_GREG_MONTHS = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন",
    "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];
  var EN_WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var EN_MONTHS = ["January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"];

  // ঢাকার (Asia/Dhaka) বর্তমান অংশসমূহ — যেকোনো টাইমজোনের ডিভাইস থেকেই ঠিক থাকবে
  function dhakaParts(date) {
    var d = date || new Date();
    try {
      var parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Dhaka", year: "numeric", month: "numeric", day: "numeric",
        hour: "numeric", minute: "numeric", second: "numeric", hour12: false, weekday: "short"
      }).formatToParts(d);
      var o = {};
      parts.forEach(function (p) { o[p.type] = p.value; });
      var wd = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[o.weekday];
      return { year: +o.year, month: +o.month, day: +o.day,
        hour: (+o.hour) % 24, minute: +o.minute, second: +o.second, weekday: wd };
    } catch (e) { // পুরোনো ব্রাউজার: UTC+6 ধরে নিই (বাংলাদেশে DST নেই)
      var t = new Date(d.getTime() + 6 * 3600000);
      return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate(),
        hour: t.getUTCHours(), minute: t.getUTCMinutes(), second: t.getUTCSeconds(), weekday: t.getUTCDay() };
    }
  }

  function clockText(date) {
    var p = dhakaParts(date);
    var h12 = p.hour % 12 === 0 ? 12 : p.hour % 12;
    var period = p.hour < 12 ? "সকাল" : (p.hour < 17 ? "বিকাল" : (p.hour < 20 ? "সন্ধ্যা" : "রাত"));
    if (p.hour >= 12 && p.hour < 15) period = "দুপুর";
    var pad = function (n) { return (n < 10 ? "0" : "") + n; };
    return {
      timeBn: period + " " + bnDigitsStr(h12 + ":" + pad(p.minute) + ":" + pad(p.second)),
      timeEn: h12 + ":" + pad(p.minute) + ":" + pad(p.second) + (p.hour < 12 ? " AM" : " PM"),
      dateBn: BN_WEEKDAYS[p.weekday] + ", " + bnNum(p.day) + " " + BN_GREG_MONTHS[p.month - 1] + " " + bnNum(p.year),
      dateEn: EN_WEEKDAYS[p.weekday] + ", " + p.day + " " + EN_MONTHS[p.month - 1] + " " + p.year,
      bangla: banglaDate(p.year, p.month, p.day).text,
      parts: p
    };
  }

  /* ---------- API response parsing (pure) ---------- */
  function parseForecast(json, nowIsoHour) {
    if (!json || !json.current) return null;
    var c = json.current;
    var info = wmoInfo(c.weather_code, c.is_day);
    var hourly = [];
    if (json.hourly && json.hourly.time) {
      var start = 0;
      // বর্তমান ঘণ্টা থেকে পরের ৮ ঘণ্টা
      var curHour = String(c.time || "").slice(0, 13);
      for (var i = 0; i < json.hourly.time.length; i++) {
        if (String(json.hourly.time[i]).slice(0, 13) >= curHour) { start = i; break; }
      }
      for (var j = start; j < Math.min(start + 8, json.hourly.time.length); j++) {
        hourly.push({
          time: json.hourly.time[j],
          hour: +String(json.hourly.time[j]).slice(11, 13),
          temp: json.hourly.temperature_2m ? json.hourly.temperature_2m[j] : null,
          code: json.hourly.weather_code ? json.hourly.weather_code[j] : null,
          rainProb: json.hourly.precipitation_probability ? json.hourly.precipitation_probability[j] : null
        });
      }
    }
    var daily = null;
    if (json.daily && json.daily.time && json.daily.time.length) {
      daily = {
        max: json.daily.temperature_2m_max ? json.daily.temperature_2m_max[0] : null,
        min: json.daily.temperature_2m_min ? json.daily.temperature_2m_min[0] : null,
        sunrise: json.daily.sunrise ? String(json.daily.sunrise[0]).slice(11, 16) : null,
        sunset: json.daily.sunset ? String(json.daily.sunset[0]).slice(11, 16) : null,
        rainProbMax: json.daily.precipitation_probability_max ? json.daily.precipitation_probability_max[0] : null
      };
    }
    return {
      temp: c.temperature_2m, feels: c.apparent_temperature, humidity: c.relative_humidity_2m,
      wind: c.wind_speed_10m, windDir: c.wind_direction_10m, precip: c.precipitation,
      code: c.weather_code, isDay: c.is_day, label: info.label, icon: info.icon,
      time: c.time, hourly: hourly, daily: daily
    };
  }
  function parseAirQuality(json) {
    if (!json || !json.current) return null;
    var aqi = json.current.us_aqi;
    return { aqi: aqi, pm25: json.current.pm2_5, pm10: json.current.pm10, info: aqiInfo(aqi) };
  }

  var api = {
    DU_LAT: DU_LAT, DU_LON: DU_LON, FORECAST_URL: FORECAST_URL, AQI_URL: AQI_URL,
    bnNum: bnNum, bnDigitsStr: bnDigitsStr, wmoInfo: wmoInfo, windDirBn: windDirBn,
    aqiInfo: aqiInfo, banglaDate: banglaDate, dhakaParts: dhakaParts, clockText: clockText,
    parseForecast: parseForecast, parseAirQuality: parseAirQuality
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.DUAIWeather = api;

  /* ---------- browser widget ---------- */
  if (typeof document === "undefined") return;

  var CSS = "" +
  ".duai-wx{background:var(--glass,rgba(255,255,255,.85));backdrop-filter:blur(14px) saturate(1.3);border:1px solid var(--border,#dce6dd);border-radius:20px;box-shadow:var(--shadow,0 10px 30px rgba(11,79,58,.13));padding:16px 18px;color:var(--text,#17231c);overflow:hidden;position:relative}" +
  ".duai-wx::before{content:'';position:absolute;inset:0;pointer-events:none;background:radial-gradient(320px 180px at 90% 0%,rgba(212,160,23,.25),transparent 60%),radial-gradient(320px 200px at 0% 100%,rgba(14,107,79,.20),transparent 60%)}" +
  ".duai-wx>*{position:relative}" +
  ".wx-top{display:flex;gap:14px;align-items:center;flex-wrap:wrap}" +
  ".wx-icon{font-size:52px;line-height:1}" +
  ".wx-temp{font-size:44px;font-weight:800;line-height:1;color:var(--green2,#0e6b4f)}" +
  "[data-theme=dark] .wx-temp{color:#7fd6ae}" +
  ".wx-cond{font-weight:700;font-size:16px}.wx-sub{color:var(--muted,#5b6b60);font-size:13.5px;line-height:1.55}" +
  ".wx-clock{margin-left:auto;text-align:right}" +
  ".wx-time{font-size:26px;font-weight:800;font-variant-numeric:tabular-nums}" +
  ".wx-date{font-size:14px;font-weight:600}.wx-bangla{color:#8a6508;font-weight:700;font-size:14px}" +
  "[data-theme=dark] .wx-bangla{color:#ffd76a}" +
  ".wx-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(105px,1fr));gap:8px;margin-top:14px}" +
  ".wx-cell{background:var(--card,#fff);border:1px solid var(--border,#dce6dd);border-radius:14px;padding:9px 11px;text-align:center}" +
  ".wx-cell b{display:block;font-size:16.5px}.wx-cell span{font-size:12px;color:var(--muted,#5b6b60)}" +
  ".wx-hours{display:flex;gap:8px;overflow-x:auto;margin-top:10px;padding-bottom:4px}" +
  ".wx-hour{flex:0 0 auto;min-width:64px;text-align:center;background:var(--card,#fff);border:1px solid var(--border,#dce6dd);border-radius:14px;padding:8px 6px;font-size:13px}" +
  ".wx-hour .h{color:var(--muted,#5b6b60);font-size:12px}.wx-hour .t{font-weight:800;font-size:15px}.wx-hour .r{color:#1d6fb8;font-size:12px}" +
  ".wx-foot{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px;font-size:12.5px;color:var(--muted,#5b6b60)}" +
  ".wx-refresh{margin-left:auto;border:1px solid var(--border,#dce6dd);background:transparent;color:var(--text,#17231c);border-radius:999px;padding:6px 14px;cursor:pointer;font-family:inherit;font-size:13px}" +
  ".wx-refresh:hover{border-color:var(--gold,#d4a017)}" +
  ".wx-aqi{display:inline-block;padding:2px 10px;border-radius:999px;font-weight:700;font-size:12.5px}" +
  ".wx-aqi.good{background:rgba(14,107,79,.16);color:var(--green2,#0e6b4f)}.wx-aqi.mid{background:rgba(212,160,23,.22);color:#8a6508}" +
  ".wx-aqi.warn{background:rgba(230,126,34,.22);color:#a3540a}.wx-aqi.bad{background:rgba(122,31,43,.18);color:var(--maroon,#7a1f2b)}" +
  "[data-theme=dark] .wx-aqi.good{color:#7fd6ae}[data-theme=dark] .wx-aqi.mid{color:#ffd76a}[data-theme=dark] .wx-aqi.bad{color:#f0a3ad}" +
  "@media(max-width:560px){.wx-clock{margin-left:0;text-align:left}.wx-temp{font-size:38px}.wx-icon{font-size:44px}}";

  function injectCSS() {
    if (document.getElementById("duai-wx-style")) return;
    var st = document.createElement("style");
    st.id = "duai-wx-style"; st.textContent = CSS;
    document.head.appendChild(st);
  }

  function skeletonHTML() {
    return '<div class="duai-wx" role="region" aria-label="ঢাকা বিশ্ববিদ্যালয়ের আবহাওয়া ও সময়">' +
      '<div class="wx-top">' +
        '<div class="wx-icon" data-wx="icon">🌡️</div>' +
        '<div><div class="wx-temp" data-wx="temp">—°</div>' +
        '<div class="wx-cond" data-wx="cond">আবহাওয়া লোড হচ্ছে…</div>' +
        '<div class="wx-sub" data-wx="sub">ঢাকা বিশ্ববিদ্যালয় এলাকা</div></div>' +
        '<div class="wx-clock"><div class="wx-time" data-wx="time">--:--:--</div>' +
        '<div class="wx-date" data-wx="date"></div>' +
        '<div class="wx-bangla" data-wx="bangla"></div>' +
        '<div class="wx-sub" data-wx="dateEn"></div></div>' +
      '</div>' +
      '<div class="wx-grid" data-wx="grid"></div>' +
      '<div class="wx-hours" data-wx="hours" aria-label="পরের কয়েক ঘণ্টা"></div>' +
      '<div class="wx-foot"><span data-wx="status">Open-Meteo থেকে তথ্য আনা হচ্ছে…</span>' +
      '<button type="button" class="wx-refresh" data-wx="refresh">↻ হালনাগাদ করুন</button></div>' +
      '</div>';
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function hourLabel(h) {
    var h12 = h % 12 === 0 ? 12 : h % 12;
    return bnDigitsStr(h12) + (h < 12 ? "টা সকাল" : h < 17 ? "টা বিকাল" : h < 20 ? "টা সন্ধ্যা" : "টা রাত");
  }
  function time12Bn(hhmm) {
    if (!hhmm) return "—";
    var p = hhmm.split(":"), h = +p[0];
    var h12 = h % 12 === 0 ? 12 : h % 12;
    return bnDigitsStr(h12 + ":" + p[1]);
  }

  function render(root, fc, aq, note) {
    var q = function (k) { return root.querySelector('[data-wx="' + k + '"]'); };
    if (!fc) {
      if (q("cond")) q("cond").textContent = "আবহাওয়া পাওয়া যাচ্ছে না";
      if (q("sub")) q("sub").textContent = "ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন। ঘড়ি ও তারিখ ঠিকই চলছে।";
      if (q("status")) q("status").textContent = note || "অফলাইন — আগের তথ্যও সংরক্ষিত নেই।";
      return;
    }
    q("icon").textContent = fc.icon;
    q("temp").textContent = bnNum(fc.temp) + "°C";
    q("cond").textContent = fc.label + " · ঢাকা বিশ্ববিদ্যালয়";
    q("sub").textContent = "অনুভূত তাপমাত্রা " + bnNum(fc.feels) + "°C" +
      (fc.daily ? " · আজ সর্বোচ্চ " + bnNum(fc.daily.max) + "° / সর্বনিম্ন " + bnNum(fc.daily.min) + "°" : "");
    var cells = [
      ["💧 " + bnNum(fc.humidity) + "%", "আর্দ্রতা"],
      ["💨 " + bnNum(fc.wind) + " কিমি/ঘণ্টা", "বাতাস" + (windDirBn(fc.windDir) ? " (" + windDirBn(fc.windDir) + " দিক থেকে)" : "")],
      ["🌧️ " + bnNum(fc.precip, 1) + " মিমি", "বৃষ্টি (এখন)"]
    ];
    if (fc.daily) {
      cells.push(["🌅 " + time12Bn(fc.daily.sunrise), "সূর্যোদয়"]);
      cells.push(["🌇 " + time12Bn(fc.daily.sunset), "সূর্যাস্ত"]);
      if (fc.daily.rainProbMax != null)
        cells.push(["☔ " + bnNum(fc.daily.rainProbMax) + "%", "আজ বৃষ্টির সম্ভাবনা"]);
    }
    if (aq && aq.aqi != null) {
      cells.push(['<span class="wx-aqi ' + aq.info.cls + '">AQI ' + bnNum(aq.aqi) + "</span>",
        "বায়ুর মান: " + aq.info.label + (aq.pm25 != null ? " · PM2.5 " + bnNum(aq.pm25) : "")]);
    }
    q("grid").innerHTML = cells.map(function (c) {
      return '<div class="wx-cell"><b>' + c[0] + "</b><span>" + esc(c[1]) + "</span></div>";
    }).join("");
    q("hours").innerHTML = (fc.hourly || []).map(function (h) {
      var inf = wmoInfo(h.code, h.hour >= 6 && h.hour < 18 ? 1 : 0);
      return '<div class="wx-hour"><div class="h">' + esc(hourLabel(h.hour)) + "</div>" +
        '<div style="font-size:20px">' + inf.icon + '</div><div class="t">' + bnNum(h.temp) + "°</div>" +
        (h.rainProb != null ? '<div class="r">💧' + bnNum(h.rainProb) + "%</div>" : "") + "</div>";
    }).join("");
    q("status").textContent = note || "তথ্য: Open-Meteo (ঢাবি এলাকা)";
  }

  function readCache() {
    try {
      var raw = localStorage.getItem(CACHE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function writeCache(fc, aq) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), fc: fc, aq: aq })); } catch (e) {}
  }

  function fetchJSON(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }

  function load(root, force) {
    var cached = readCache();
    if (cached && cached.fc) {
      var when = new Date(cached.ts);
      var ageMin = Math.round((Date.now() - cached.ts) / 60000);
      render(root, cached.fc, cached.aq,
        "সংরক্ষিত তথ্য (" + (ageMin < 1 ? "এইমাত্র" : bnNum(ageMin) + " মিনিট আগে") + ") · হালনাগাদ হচ্ছে…");
      if (!force && Date.now() - cached.ts < CACHE_FRESH_MS) {
        render(root, cached.fc, cached.aq, "তথ্য: Open-Meteo · সংরক্ষিত (" + bnNum(ageMin) + " মিনিট আগে)");
        return Promise.resolve();
      }
    }
    var fcP = fetchJSON(FORECAST_URL).then(parseForecast);
    var aqP = fetchJSON(AQI_URL).then(parseAirQuality).catch(function () { return null; });
    return Promise.all([fcP, aqP]).then(function (res) {
      if (!res[0]) throw new Error("খালি উত্তর");
      writeCache(res[0], res[1]);
      render(root, res[0], res[1], "তথ্য: Open-Meteo (ঢাবি এলাকা) · এইমাত্র হালনাগাদ");
    }).catch(function () {
      if (cached && cached.fc) {
        render(root, cached.fc, cached.aq, "⚠️ অফলাইন/সংযোগ সমস্যা — সংরক্ষিত তথ্য দেখানো হচ্ছে।");
      } else {
        render(root, null, null, "⚠️ অফলাইন — ইন্টারনেট এলে ↻ চাপুন।");
      }
    });
  }

  function tickClock(root) {
    var c = clockText(new Date());
    var q = function (k) { return root.querySelector('[data-wx="' + k + '"]'); };
    if (q("time")) q("time").textContent = c.timeBn;
    if (q("date")) q("date").textContent = c.dateBn;
    if (q("bangla")) q("bangla").textContent = "🌾 " + c.bangla;
    if (q("dateEn")) q("dateEn").textContent = c.dateEn + " · " + c.timeEn + " (Asia/Dhaka)";
  }

  function initOne(root) {
    if (!root || root.dataset.wxInit) return;
    root.dataset.wxInit = "1";
    injectCSS();
    if (!root.querySelector('[data-wx="temp"]')) root.innerHTML = skeletonHTML();
    else if (!root.querySelector(".duai-wx")) root.classList.add("duai-wx");
    tickClock(root);
    setInterval(function () { tickClock(root); }, 1000);
    var btn = root.querySelector('[data-wx="refresh"]');
    if (btn) btn.addEventListener("click", function () { load(root, true); });
    load(root, false);
  }

  function initAll() {
    var roots = document.querySelectorAll("#duaiWeather,[data-duai-weather]");
    Array.prototype.forEach.call(roots, initOne);
  }
  api.init = initAll;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initAll);
  else initAll();
})(typeof window !== "undefined" ? window : globalThis);
