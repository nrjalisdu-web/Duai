/* DUAI Common Chat — open public room, no login, no server/database.
   Transport: MQTT over WSS via public brokers (all at once, deduped),
   same approach as the user's games. Messages live only while people
   are online; recent history is shared peer-to-peer on join and each
   user's last message is retained by the broker.
   Core room logic is transport-agnostic and unit-testable in Node. */
(function (global) {
  "use strict";

  var BROKERS = [
    "wss://broker.emqx.io:8084/mqtt",
    "wss://broker.hivemq.com:8884/mqtt",
    "wss://test.mosquitto.org:8081/mqtt",
    "wss://mqtt.eclipseprojects.io:443/mqtt"
  ];
  var TOPIC = "duai/common/v1";
  var MAX_LEN = 500, RATE_MS = 1500, PRESENCE_TTL = 35000, HISTORY_KEEP = 60;

  /* ---------- safety: profanity / spam (client-side basics) ---------- */
  var BAD = ["fuck","shit","bitch","bastard","asshole","dick","pussy","porn","sex chat",
    "চুদি","চোদা","মাদারচোদ","বানচোদ","খানকি","মাগী","শালা কুত্তা","হারামজাদা","বেশ্যা","ল্যাওড়া","ধোন","গুদ"];
  function filterText(text) {
    var out = String(text || "");
    BAD.forEach(function (w) {
      var re = new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
      out = out.replace(re, "***");
    });
    return out;
  }
  function validateMessage(text, lastSentAt, lastText, now) {
    var t = String(text || "").trim();
    if (!t) return { ok: false, reason: "খালি মেসেজ পাঠানো যাবে না" };
    if (t.length > MAX_LEN) return { ok: false, reason: "মেসেজ সর্বোচ্চ " + MAX_LEN + " অক্ষরের হতে পারবে" };
    if (now - (lastSentAt || 0) < RATE_MS) return { ok: false, reason: "একটু ধীরে পাঠান (স্প্যাম রোধে বিরতি)" };
    if (t === lastText) return { ok: false, reason: "একই মেসেজ বারবার পাঠানো যাবে না" };
    if (/(.)\1{14,}/.test(t)) return { ok: false, reason: "স্প্যাম মনে হচ্ছে, স্বাভাবিকভাবে লিখুন" };
    return { ok: true, text: filterText(t) };
  }
  function cleanName(name) {
    return filterText(String(name || "").replace(/\s+/g, " ").trim()).slice(0, 30);
  }

  /* ---------- core room logic (transport-agnostic) ---------- */
  function createRoom(opts) {
    opts = opts || {};
    var uid = opts.uid, name = opts.name || "অতিথি";
    var send = opts.send || function () {};
    var onEvent = opts.onEvent || function () {};
    var messages = [], byId = {}, seenPackets = {}, presence = {}, typing = {};
    var blocked = {};
    (opts.blocked || []).forEach(function (u) { blocked[u] = 1; });
    var lastSentAt = 0, lastText = "";

    function emit(type, data) { onEvent(type, data); }
    function packet(kind, extra) {
      var p = { pid: uid + "-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8),
        kind: kind, uid: uid, name: name, ts: Date.now() };
      for (var k in extra) p[k] = extra[k];
      return p;
    }
    function addMessage(m, silent) {
      if (!m || !m.id || byId[m.id]) return false;
      m.text = filterText(String(m.text || "").slice(0, MAX_LEN));
      m.name = cleanName(m.name) || "অতিথি";
      m.reactions = m.reactions || {};
      byId[m.id] = m; messages.push(m);
      messages.sort(function (a, b) { return a.ts - b.ts; });
      while (messages.length > HISTORY_KEEP) { var old = messages.shift(); delete byId[old.id]; }
      if (!silent) emit("message", m);
      return true;
    }
    function prunePresence(now) {
      var changed = false;
      Object.keys(presence).forEach(function (u) {
        if (now - presence[u].ts > PRESENCE_TTL) { delete presence[u]; changed = true; }
      });
      Object.keys(typing).forEach(function (u) {
        if (now - typing[u].ts > 4000) { delete typing[u]; changed = true; }
      });
      if (changed) { emit("presence", onlineList()); emit("typing", typingList()); }
    }
    function onlineList() {
      return Object.keys(presence).map(function (u) { return presence[u]; })
        .sort(function (a, b) { return a.name.localeCompare(b.name); });
    }
    function typingList() {
      return Object.keys(typing).filter(function (u) { return u !== uid; })
        .map(function (u) { return typing[u].name; });
    }

    function receive(p) {
      if (!p || !p.pid || seenPackets[p.pid]) return;
      seenPackets[p.pid] = 1;
      var keys = Object.keys(seenPackets);
      if (keys.length > 800) keys.slice(0, 400).forEach(function (k) { delete seenPackets[k]; });
      if (p.uid && blocked[p.uid] && p.kind !== "presence") return;
      if (p.kind === "msg" && p.msg) { addMessage(p.msg); }
      else if (p.kind === "presence") {
        if (p.online === false) { delete presence[p.uid]; }
        else presence[p.uid] = { uid: p.uid, name: cleanName(p.name) || "অতিথি", ts: p.ts || Date.now() };
        emit("presence", onlineList());
      } else if (p.kind === "typing") {
        typing[p.uid] = { name: cleanName(p.name) || "অতিথি", ts: Date.now() };
        emit("typing", typingList());
      } else if (p.kind === "react") {
        var m = byId[p.msgId]; if (!m) return;
        m.reactions[p.emoji] = m.reactions[p.emoji] || [];
        var i = m.reactions[p.emoji].indexOf(p.uid);
        if (p.on && i < 0) m.reactions[p.emoji].push(p.uid);
        if (!p.on && i >= 0) m.reactions[p.emoji].splice(i, 1);
        if (!m.reactions[p.emoji].length) delete m.reactions[p.emoji];
        emit("reaction", m);
      } else if (p.kind === "hello") {
        if (p.uid !== uid && messages.length) {
          /* share recent history with the newcomer (dedupe on their side) */
          setTimeout(function () {
            send(packet("history", { to: p.uid, items: messages.slice(-30) }));
          }, Math.random() * 900);
        }
        emit("join", { uid: p.uid, name: cleanName(p.name) });
      } else if (p.kind === "history" && p.to === uid) {
        var added = 0;
        (p.items || []).forEach(function (m) { if (!blocked[m.uid] && addMessage(m, true)) added++; });
        if (added) emit("history", messages.slice());
      }
    }

    return {
      uid: uid,
      setName: function (n) { name = cleanName(n) || name; },
      getName: function () { return name; },
      messages: function () { return messages.slice(); },
      online: onlineList,
      receive: receive,
      prune: prunePresence,
      block: function (u) { blocked[u] = 1; messages = messages.filter(function (m) { return m.uid !== u; });
        Object.keys(byId).forEach(function (id) { if (byId[id].uid === u) delete byId[id]; });
        emit("history", messages.slice()); },
      blockedList: function () { return Object.keys(blocked); },
      isBlocked: function (u) { return !!blocked[u]; },
      hello: function () { var p = packet("hello", {}); send(p); },
      presenceBeat: function () {
        presence[uid] = { uid: uid, name: name, ts: Date.now() };
        send(packet("presence", { online: true }), true);
        emit("presence", onlineList());
      },
      leave: function () { send(packet("presence", { online: false }), true); },
      sendTyping: function () { send(packet("typing", {})); },
      sendMessage: function (text, replyTo) {
        var now = Date.now();
        var v = validateMessage(text, lastSentAt, lastText, now);
        if (!v.ok) return v;
        lastSentAt = now; lastText = String(text).trim();
        var msg = { id: uid + "-" + now + "-" + Math.random().toString(36).slice(2, 7),
          uid: uid, name: name, text: v.text, ts: now, reactions: {} };
        if (replyTo) msg.replyTo = { id: replyTo.id, name: cleanName(replyTo.name),
          text: filterText(String(replyTo.text || "").slice(0, 90)) };
        addMessage(msg);
        send(packet("msg", { msg: msg }));
        send(packet("last", { msg: msg }), true); /* retained last message */
        return { ok: true, msg: msg };
      },
      toggleReaction: function (msgId, emoji) {
        var m = byId[msgId]; if (!m) return;
        var on = !(m.reactions[emoji] || []).includes(uid);
        receive(packet("react", { msgId: msgId, emoji: emoji, on: on }));
        send(packet("react", { msgId: msgId, emoji: emoji, on: on }));
      }
    };
  }

  global.DUAICommon = { createRoom: createRoom, filterText: filterText,
    validateMessage: validateMessage, cleanName: cleanName, BROKERS: BROKERS, TOPIC: TOPIC };
  if (typeof module !== "undefined" && module.exports) module.exports = global.DUAICommon;

  /* ================= browser UI ================= */
  if (typeof document === "undefined") return;
  var $ = function (s) { return document.querySelector(s); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function linkify(t) { return esc(t).replace(/(https?:\/\/[^\s]+)/g,
    '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>'); }
  function fmtTime(ts) {
    var d = new Date(ts), today = new Date();
    var time = d.toLocaleTimeString("bn-BD", { hour: "numeric", minute: "2-digit" });
    return d.toDateString() === today.toDateString() ? time
      : d.toLocaleDateString("bn-BD", { day: "numeric", month: "short" }) + " " + time;
  }
  function hueOf(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }

  document.addEventListener("DOMContentLoaded", function () {
    var msgsEl = $("#ccMsgs"); if (!msgsEl) return;
    var uid = localStorage.getItem("duai-common-uid");
    if (!uid) { uid = "u" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      localStorage.setItem("duai-common-uid", uid); }
    var savedName = localStorage.getItem("duai-common-name") || "";
    var blocked = [];
    try { blocked = JSON.parse(localStorage.getItem("duai-common-blocked") || "[]"); } catch (e) {}

    var clients = [], connected = 0, replyTo = null, joined = false;
    var room = createRoom({ uid: uid, name: savedName || "অতিথি", blocked: blocked,
      send: publish, onEvent: onEvent });

    function publish(p, retained) {
      var topic = TOPIC + "/" + p.kind + (retained ? "/" + uid : "");
      var payload = JSON.stringify(p);
      clients.forEach(function (c) {
        try { if (c.connected) c.publish(topic, payload, { qos: 0, retain: !!retained }); } catch (e) {}
      });
    }
    function setStatus() {
      var el = $("#ccStatus");
      el.textContent = connected > 0 ? "🟢 সংযুক্ত" : "🟡 সংযোগ হচ্ছে…";
      el.className = "cc-status " + (connected > 0 ? "on" : "wait");
    }
    function connect() {
      if (typeof global.mqtt === "undefined") {
        $("#ccStatus").textContent = "🔴 চ্যাট লাইব্রেরি লোড হয়নি, ইন্টারনেট দেখুন";
        return;
      }
      BROKERS.forEach(function (url) {
        var c;
        try {
          c = global.mqtt.connect(url, {
            clientId: "duai-" + uid + "-" + Math.random().toString(36).slice(2, 7),
            clean: true, keepalive: 60, reconnectPeriod: 4000, connectTimeout: 12000,
            will: { topic: TOPIC + "/presence/" + uid, retain: true, qos: 0,
              payload: JSON.stringify({ pid: "will-" + uid + "-" + Date.now(), kind: "presence",
                uid: uid, name: room.getName(), online: false, ts: Date.now() }) }
          });
        } catch (e) { return; }
        clients.push(c);
        c.on("connect", function () {
          connected++; setStatus();
          c.subscribe([TOPIC + "/msg", TOPIC + "/typing", TOPIC + "/react",
            TOPIC + "/hello", TOPIC + "/history", TOPIC + "/presence/+", TOPIC + "/last/+"]);
          if (joined) { room.presenceBeat(); room.hello(); }
        });
        c.on("close", function () { connected = Math.max(0, connected - 1); setStatus(); });
        c.on("error", function () {});
        c.on("message", function (topic, payload) {
          var p; try { p = JSON.parse(payload.toString()); } catch (e) { return; }
          if (p.kind === "last" && p.msg) { /* retained last message -> history */
            room.receive({ pid: "last-" + p.msg.id, kind: "history", uid: p.uid,
              to: uid, items: [p.msg] });
            return;
          }
          room.receive(p);
        });
      });
      setStatus();
    }

    /* ----- rendering ----- */
    function nearBottom() { return msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight < 140; }
    function scrollDown(force) { if (force || nearBottom()) msgsEl.scrollTop = msgsEl.scrollHeight; }
    function msgHTML(m) {
      var mine = m.uid === uid, h = hueOf(m.uid || m.name);
      var reacts = Object.keys(m.reactions || {}).map(function (e) {
        var mineR = (m.reactions[e] || []).includes(uid);
        return '<button class="cc-react' + (mineR ? " mine" : "") + '" data-react="' + esc(e) +
          '" data-id="' + esc(m.id) + '">' + esc(e) + " " + m.reactions[e].length + "</button>";
      }).join("");
      return '<div class="cc-msg' + (mine ? " mine" : "") + '" data-mid="' + esc(m.id) + '">' +
        '<div class="cc-ava" style="background:hsl(' + h + ',55%,42%)">' + esc((m.name || "?").trim().charAt(0) || "?") + "</div>" +
        '<div class="cc-bubble">' +
        '<div class="cc-meta"><b>' + esc(m.name) + (mine ? " (আপনি)" : "") + "</b><span>" + fmtTime(m.ts) + "</span></div>" +
        (m.replyTo ? '<div class="cc-quote">↩️ <b>' + esc(m.replyTo.name) + "</b> " + esc(m.replyTo.text) + "</div>" : "") +
        '<div class="cc-text">' + linkify(m.text) + "</div>" +
        (reacts ? '<div class="cc-reacts">' + reacts + "</div>" : "") +
        '<div class="cc-tools">' +
          ["❤️", "😂", "👍", "😮"].map(function (e) {
            return '<button data-react="' + e + '" data-id="' + esc(m.id) + '" title="রিঅ্যাকশন">' + e + "</button>";
          }).join("") +
          '<button data-reply="' + esc(m.id) + '">↩️ উত্তর</button>' +
          (mine ? "" : '<button data-block="' + esc(m.uid) + '" data-bname="' + esc(m.name) + '">🚫 ব্লক/রিপোর্ট</button>') +
        "</div></div></div>";
    }
    function renderAll() {
      var list = room.messages();
      msgsEl.innerHTML = list.length ? list.map(msgHTML).join("")
        : '<div class="cc-empty">👋 এখনো কোনো মেসেজ নেই।<br>প্রথম মেসেজটা আপনিই পাঠান!<br><small>মেসেজ শুধু অনলাইনে থাকা মানুষের কাছেই পৌঁছায় — কোনো সার্ভারে জমা থাকে না।</small></div>';
      scrollDown(true);
    }
    function toast(t) {
      var el = $("#ccToast"); el.textContent = t; el.classList.add("show");
      setTimeout(function () { el.classList.remove("show"); }, 3200);
    }
    function onEvent(type, data) {
      if (type === "message") {
        var stick = nearBottom();
        var empty = msgsEl.querySelector(".cc-empty"); if (empty) empty.remove();
        if (!msgsEl.querySelector('[data-mid="' + CSS.escape(data.id) + '"]'))
          msgsEl.insertAdjacentHTML("beforeend", msgHTML(data));
        if (stick || data.uid === uid) scrollDown(true);
        else $("#ccNewBtn").style.display = "block";
      } else if (type === "history") { renderAll(); }
      else if (type === "reaction") {
        var el = msgsEl.querySelector('[data-mid="' + CSS.escape(data.id) + '"]');
        if (el) el.outerHTML = msgHTML(data);
      } else if (type === "presence") {
        $("#ccOnline").textContent = "👥 অনলাইনে " + Math.max(data.length, joined ? 1 : 0) + " জন";
        $("#ccOnlineList").textContent = data.map(function (u) { return u.name; }).join(", ");
      } else if (type === "typing") {
        $("#ccTyping").textContent = data.length
          ? "✍️ " + data.slice(0, 3).join(", ") + " লিখছেন…" : "";
      } else if (type === "join") {
        if (data.uid !== uid && joined) toast("👋 " + data.name + " যোগ দিয়েছেন");
      }
    }

    /* ----- join / name ----- */
    function join(name) {
      name = cleanName(name);
      if (!name) { toast("আগে আপনার নাম লিখুন"); return; }
      localStorage.setItem("duai-common-name", name);
      room.setName(name); joined = true;
      $("#ccNameGate").style.display = "none";
      $("#ccMyName").textContent = name;
      room.presenceBeat(); room.hello();
      $("#ccInput").focus();
    }
    $("#ccJoinBtn").onclick = function () { join($("#ccNameInput").value); };
    $("#ccNameInput").addEventListener("keydown", function (e) { if (e.key === "Enter") join(e.target.value); });
    $("#ccChangeName").onclick = function () {
      $("#ccNameGate").style.display = "grid";
      $("#ccNameInput").value = room.getName(); $("#ccNameInput").focus();
    };
    if (savedName) { $("#ccNameInput").value = savedName; }
    connect();
    if (savedName) join(savedName); else $("#ccNameGate").style.display = "grid";
    renderAll();
    setInterval(function () { if (joined && connected > 0) room.presenceBeat(); room.prune(Date.now()); }, 10000);
    window.addEventListener("beforeunload", function () { if (joined) room.leave(); });

    /* ----- composer ----- */
    var input = $("#ccInput"), lastTyping = 0;
    function doSend() {
      if (!joined) { $("#ccNameGate").style.display = "grid"; return; }
      var r = room.sendMessage(input.value, replyTo);
      if (!r.ok) { toast("⚠️ " + r.reason); return; }
      input.value = ""; replyTo = null; $("#ccReplyBar").style.display = "none";
      scrollDown(true);
    }
    $("#ccSendBtn").onclick = doSend;
    input.addEventListener("keydown", function (e) { if (e.key === "Enter") doSend(); });
    input.addEventListener("input", function () {
      var now = Date.now();
      if (joined && now - lastTyping > 2500 && input.value.trim()) { lastTyping = now; room.sendTyping(); }
    });
    $("#ccNewBtn").onclick = function () { this.style.display = "none"; scrollDown(true); };
    msgsEl.addEventListener("scroll", function () { if (nearBottom()) $("#ccNewBtn").style.display = "none"; });

    /* emoji picker */
    var EMOJIS = ["😀","😂","😊","😍","😎","🤔","😢","😮","👍","👎","❤️","🔥","🎉","🙏","👏","💯",
      "📚","🎓","🏛️","🚌","☕","🌧️","⚽","🏏","🎵","✍️","💡","✅","❌","⭐","🌙","🇧🇩"];
    $("#ccEmojiPanel").innerHTML = EMOJIS.map(function (e) {
      return '<button data-emoji="' + e + '">' + e + "</button>"; }).join("");
    $("#ccEmojiBtn").onclick = function () {
      var p = $("#ccEmojiPanel");
      p.style.display = p.style.display === "grid" ? "none" : "grid";
    };
    $("#ccEmojiPanel").addEventListener("click", function (e) {
      var b = e.target.closest("[data-emoji]"); if (!b) return;
      input.value += b.dataset.emoji; input.focus();
    });

    /* message actions */
    msgsEl.addEventListener("click", function (e) {
      var rb = e.target.closest("[data-react]");
      if (rb) { room.toggleReaction(rb.dataset.id, rb.dataset.react); return; }
      var rp = e.target.closest("[data-reply]");
      if (rp) {
        var m = room.messages().find(function (x) { return x.id === rp.dataset.reply; });
        if (m) { replyTo = m;
          $("#ccReplyText").textContent = "↩️ " + m.name + ": " + m.text.slice(0, 80);
          $("#ccReplyBar").style.display = "flex"; input.focus(); }
        return;
      }
      var bl = e.target.closest("[data-block]");
      if (bl && confirm(bl.dataset.bname + " কে ব্লক করবেন? তার মেসেজ আর দেখবেন না।")) {
        room.block(bl.dataset.block);
        localStorage.setItem("duai-common-blocked", JSON.stringify(room.blockedList()));
        toast("🚫 ব্লক করা হয়েছে (রিপোর্ট হিসেবে এই ডিভাইসে সংরক্ষিত)");
      }
    });
    $("#ccReplyCancel").onclick = function () {
      replyTo = null; $("#ccReplyBar").style.display = "none"; };
  });
})(typeof window !== "undefined" ? window : globalThis);
