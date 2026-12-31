# DU AI — ঢাকা বিশ্ববিদ্যালয় AI সহকারী

Created by GM Naimur Rahman

ঢাকা বিশ্ববিদ্যালয়ের শিক্ষার্থীদের জন্য AI সহকারী ওয়েবসাইট: চ্যাট, নোটিশ বোর্ড, লাইভ ন্যাভিগেশনসহ ক্যাম্পাস ম্যাপ, হল, বিভাগ, শিক্ষক, বাসের রুট, সেবা গাইড ও অফিসিয়াল লিংক। মোবাইল, ট্যাবলেট ও কম্পিউটার — সব স্ক্রিনে চলে।

## Vercel-এ আপলোড
1. zip-এর ভেতরের সব ফাইল আপলোড করুন (index.html যেন রুটে থাকে)।
2. Framework Preset: **Other**, Build Command: **খালি**।
3. Deploy করুন। HTTPS থাকায় GPS ন্যাভিগেশন ও PWA ইনস্টল কাজ করবে।

## পেজসমূহ
- `index.html` — AI চ্যাট (ভয়েস ইনপুট 🎤, উত্তর শোনা 🔊, Ctrl+K শর্টকাট, লাইভ ন্যাভিগেশন বাটন)
- `notices.html` — নোটিশ বোর্ড (ক্যাটাগরি ফিল্টার + খোঁজা)
- `map.html` — ক্যাম্পাস ম্যাপ, অটোকমপ্লিট সাজেশন, রুট ও লাইভ ন্যাভিগেশন
- `halls.html` / `departments.html` / `teachers.html` / `buses.html` / `guides.html` / `links.html`

## AI কীভাবে কাজ করে (সৎ ব্যাখ্যা)
- ডিফল্ট চ্যাট কোনো বড় মডেল নয়: সাইটের নিজের DU ডেটাবেজ (`data/*.json`) থেকে দ্রুত খুঁজে উত্তর দেয় — বাংলা ও ইংরেজি দুটোতেই, সূত্রের লিংকসহ। ইন্টারনেট ছাড়াও (PWA ক্যাশের পর) চলে।
- চাইলে চ্যাটে ⚙️ বাটনে নিজের **Gemini API key** যোগ করা যায় (aistudio.google.com/apikey থেকে ফ্রি)। Key শুধু নিজের ব্রাউজারের localStorage-এ থাকে; ডেটাবেজে না থাকা প্রশ্নের উত্তর তখন Gemini দেয়।

## ডেটা ও কভারেজ (সংগ্রহ: ৩১ ডিসেম্বর ২০২৬)
- অনুষদ ১৩টি, বিভাগ ৮৪টি, ইনস্টিটিউট ১৩টি — du.ac.bd অফিসিয়াল তালিকা থেকে।
- হল ২০টি + হোস্টেল ৩টি — প্রতিষ্ঠার সাল, প্রাধ্যক্ষ, অফিসিয়াল পেজসহ।
- শিক্ষক ৩৮৭ জন (১২টি বিভাগ) — অফিসিয়াল পেজ থেকে; ব্যক্তিগত মোবাইল নম্বর দেওয়া হয়নি। বাকি বিভাগের অফিসিয়াল শিক্ষক তালিকার লিংক বিভাগ পেজে আছে।
- ম্যাপের জায়গা ৫১টি (OpenStreetMap/Mapcarta/Wikipedia); কিছু পিন আনুমানিক — কার্ডে লেখা আছে।
- বাস রুট ১৭টি + ক্যাম্পাস শাটল ৩টি। অফিসিয়াল অনলাইন সময়সূচি প্রকাশিত নেই (পরিবহন দপ্তরের পেজ অনুযায়ী সূচি বাস ডিপোতে), তাই বানানো সময় দেওয়া হয়নি।
- নোটিশ ২০টি (৩–৩০ ডিসেম্বর ২০২৬) — du.ac.bd থেকে, প্রতিটিতে অফিসিয়াল লিংক।
- সেবা গাইড ১০টি — ৫টি অফিসিয়ালভাবে যাচাই করা, ৫টি আংশিক যাচাই (কার্ডে চিহ্ন দেওয়া)। কোনো ফি বানানো হয়নি।

## নোটিশ আপডেট করা
`data/notices.json`-এ নতুন নোটিশ যোগ করুন: title, date, category (admission/exam/hall/scholarship/general), summary, url।
du.ac.bd থেকে সরাসরি লাইভ ফেচ ব্রাউজারের CORS নীতির কারণে সাধারণত ব্লক হয়, তাই বান্ডল করা ডেটা + অফিসিয়াল লিংকই নির্ভরযোগ্য পথ।

## সীমাবদ্ধতা
- লাইভ GPS ন্যাভিগেশনের জন্য HTTPS (Vercel দেয়) ও লোকেশন অনুমতি লাগবে; GPS না পেলে ম্যানুয়াল শুরুর জায়গা বেছে নেওয়া যায়।
- রুট OSRM পাবলিক সার্ভিস থেকে আসে; না পেলে সরলরেখা + Google Maps লিংক দেখায়।
- result.du.ac.bd ও student.eis.du.ac.bd অফিসিয়াল পেজে যাচাই করা যায়নি — লিংক পেজে তা লেখা আছে।

## Splash / DUAI
- Opening splash (~3 seconds, tap to skip): official University of Dhaka logo
  (assets/du-logo.png, source: https://www.du.ac.bd/assets/img/dulogo.png, du.ac.bd)
  with animated "DUAI" title. App icons use the crest cropped from that official logo.
- Chat history sidebar (multi-chat, localStorage), new chat, explore topics,
  model selector (DUAI-1.0 / Fast / Bangla — changes Gemini answer style when own key used),
  quick services & department modals, per-message copy/listen, PWA install button.
- Android app: see ../du-ai-android/ (DUAI.apk). Reuse its keystore for updates.

## New in v1.1 (31 Dec 2026)
- **Scanner** (`scanner.html`): camera/upload document scan, draggable crop corners + perspective correction, auto-corner attempt, filters (magic color, grayscale, B&W, enhance, sepia, invert), brightness/contrast, rotate, multi-page, JPG/PNG/PDF download, share. Fully client-side; in the Android app files save to Download/DUAI.
- **Tools + weather** (`tools.html`, home widget): live Dhaka clock/date (Bangla + Bangla calendar), Open-Meteo weather + AQI for DU area, offline cache fallback.
- **News & archive** (`news.html`, `data/news.json`, `data/archive.json`): 30 verified DU news items (snapshot to 31 Dec 2026 — add new items to `items` in news.json and update `updated`), history timeline, historic places, alumni, repository/archive links.
- **Department pages** (`department.html?id=PHI`): all 84 departments with original Bangla overview/career/skills guidance (`data/department-reviews.json`, general info, not student testimonials), established year where officially verified (66/84), teachers per department.
- **Teachers**: 1,769 teachers across all 84 departments from official du.ac.bd faculty pages (institutional email/profile only, no personal mobile numbers).

## New: Common Chat (`community.html`)
- Open public chat for everyone, no login — enter a display name (saved in
  localStorage) and you automatically join the single "DUAI Common Chat" room.
- Transport: MQTT over WSS through public brokers (EMQX, HiveMQ, Mosquitto,
  Eclipse — all connected at once, messages deduped), same approach as the
  Saater Daak game. MQTT library bundled at `js/vendor/mqtt.min.js`.
- Features: online presence count + names, typing indicator, emoji picker,
  reply (quote), reactions (❤️😂👍😮), timestamps, auto-scroll, Enter to send.
- Safety basics (client-side only): Bangla+English profanity filter, rate limit
  (1 message / 1.5s, max 500 chars, duplicate/spam block), per-user
  block/report (local block list), public-chat warning banner. No personal
  data is collected; name/uid/block list stay in the browser.
- Honest limitation: there is no server or database. Messages reach people
  who are online at the time; recent history (last ~30) is shared
  peer-to-peer when someone joins and each user's last message is retained
  by the broker, so a newcomer may see some recent messages — but there is
  no permanent history and no central moderation. Anyone can read the room,
  so never share phone numbers, passwords or personal information.

## UI redesign (31 Dec 2026)
Clean chat-first home: minimal top bar (DUAI + ⋮), bottom small icon nav (Chat/Map/Notice/Common/Menu), ⋮ sheet with all 14 sections, info/weather/notices moved to discover.html, big rounded chat input with ⋮ for TTS/voice/model/API key/settings. Theme from official DU logo colours: deep navy (#201070 family) + gold.

## FAQ, Alumni & Direct AI (31 Dec 2026)

- **FAQ database** (`data/faq.json`, 155 Q&A): office hours (Registrar building etc.
  Sun–Thu 9am–5pm from 1 Dec 2026, Fri–Sat off), library, medical centre (24/7),
  banks (transactions 10am–4pm), how-to, exam/result, admission, hall, transport,
  lost & found, clubs, food, prayer, photocopy. Answers instantly in chat with source.
  Service-specific hours are only stated where officially published; otherwise the
  general DU office schedule is labelled as such. Research notes: `research-hours.md`.
- **Alumni** (`data/alumni.json`, 120 people): searchable in chat by name and on
  `news.html` with a search box. Department filled only where verified (37/120).
- **Direct AI for every student (no own key):** `api/chat.js` is a Vercel serverless
  proxy. The owner's Gemini key lives ONLY in the Vercel environment variable
  `GEMINI_API_KEY` — never in code, zip, GitHub or APK. Unknown questions are sent
  to `/api/chat` automatically; per-IP rate limit + length cap included. If the env
  key is missing/quota ends, chat falls back to the local database message.
  Android app: enter the DUAI website URL once in chat ⋮ → Settings, app then uses
  the same proxy. Optional own-key mode remains.

### মালিকের জন্য সেটআপ (একবারই)
1. https://aistudio.google.com/apikey থেকে ফ্রি Gemini API key নিন।
2. Vercel প্রজেক্টে যান: **Settings → Environment Variables** → নাম `GEMINI_API_KEY`, মান key-টা → Save।
3. **Redeploy** করুন। ব্যস — এখন ওয়েবসাইটে যেকোনো শিক্ষার্থী key ছাড়াই AI উত্তর পাবে।
4. অ্যাপ ব্যবহারকারীরা চ্যাটের ⋮ মেনু → সেটিংসে ওয়েবসাইটের লিংকটা একবার বসাবেন।
5. **কখনোই key কোডে, GitHub-এ বা APK-তে বসাবেন না।** ফ্রি টিয়ারের সীমা শেষ হলে AI উত্তর সাময়িক বন্ধ হয়ে ডেটাবেজের উত্তরে ফিরে যাবে; বিলিং চালু না করলে টাকা কাটবে না।
