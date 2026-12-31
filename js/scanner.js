/* DU AI — ডকুমেন্ট স্ক্যানার (CamScanner-ধাঁচের, পুরোপুরি ব্রাউজারে)
   ক্যামেরা/আপলোড → ৪ কোণা টেনে ক্রপ → perspective ঠিক → ফিল্টার → JPG/PNG/PDF
   কোনো সার্ভারে ছবি যায় না। Pure functions Node-এ টেস্টযোগ্য (module.exports)। */
(function (global) {
  "use strict";

  /* ================= pure image functions =================
     ছবির আকার: { data: Uint8ClampedArray (RGBA), width, height } */
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function cloneImg(img) {
    return { data: new Uint8ClampedArray(img.data), width: img.width, height: img.height };
  }
  function luminance(r, g, b) { return 0.299 * r + 0.587 * g + 0.114 * b; }

  function adjustBC(v, brightness, contrast) { // brightness/contrast: -100..100
    var factor = contrast >= 0 ? 1 + contrast / 55 : 1 + contrast / 130;
    return clamp(((v - 128) * factor) + 128 + brightness * 1.27, 0, 255);
  }
  function saturate(r, g, b, amt) {
    var gray = luminance(r, g, b);
    return [gray + (r - gray) * amt, gray + (g - gray) * amt, gray + (b - gray) * amt];
  }

  function sharpen(img, strength) {
    var w = img.width, h = img.height, src = img.data;
    var out = new Uint8ClampedArray(src);
    var s = strength == null ? 0.6 : strength;
    for (var y = 1; y < h - 1; y++) {
      for (var x = 1; x < w - 1; x++) {
        var i = (y * w + x) * 4;
        for (var ch = 0; ch < 3; ch++) {
          var v = src[i + ch] * (1 + 4 * s)
            - s * (src[i - 4 + ch] + src[i + 4 + ch] + src[i - w * 4 + ch] + src[i + w * 4 + ch]);
          out[i + ch] = clamp(v, 0, 255);
        }
      }
    }
    return { data: out, width: w, height: h };
  }

  function histogramStretch(img) {
    var d = img.data, n = img.width * img.height;
    var lo = [255, 255, 255], hi = [0, 0, 0];
    var hist = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
    for (var i = 0; i < d.length; i += 4)
      for (var ch = 0; ch < 3; ch++) hist[ch][d[i + ch]]++;
    for (var c = 0; c < 3; c++) {
      var cut = n * 0.01, acc = 0;
      for (var v = 0; v < 256; v++) { acc += hist[c][v]; if (acc >= cut) { lo[c] = v; break; } }
      acc = 0;
      for (var v2 = 255; v2 >= 0; v2--) { acc += hist[c][v2]; if (acc >= cut) { hi[c] = v2; break; } }
      if (hi[c] - lo[c] < 24) { lo[c] = 0; hi[c] = 255; }
    }
    var out = cloneImg(img);
    for (var j = 0; j < out.data.length; j += 4)
      for (var k = 0; k < 3; k++)
        out.data[j + k] = clamp((out.data[j + k] - lo[k]) * 255 / (hi[k] - lo[k]), 0, 255);
    return out;
  }

  function adaptiveBW(img, brightness, contrast) {
    var w = img.width, h = img.height, d = img.data;
    var gray = new Float32Array(w * h);
    for (var i = 0, p = 0; i < d.length; i += 4, p++)
      gray[p] = adjustBC(luminance(d[i], d[i + 1], d[i + 2]), brightness, contrast);
    // integral image দিয়ে স্থানীয় গড়
    var integral = new Float64Array((w + 1) * (h + 1));
    for (var y = 0; y < h; y++) {
      var rowSum = 0;
      for (var x = 0; x < w; x++) {
        rowSum += gray[y * w + x];
        integral[(y + 1) * (w + 1) + x + 1] = integral[y * (w + 1) + x + 1] + rowSum;
      }
    }
    var win = clamp(Math.round(Math.min(w, h) / 10), 15, 121);
    if (win % 2 === 0) win++;
    var half = (win - 1) / 2, offset = 14;
    var out = new Uint8ClampedArray(d.length);
    for (var yy = 0; yy < h; yy++) {
      var y0 = Math.max(0, yy - half), y1 = Math.min(h - 1, yy + half);
      for (var xx = 0; xx < w; xx++) {
        var x0 = Math.max(0, xx - half), x1 = Math.min(w - 1, xx + half);
        var count = (x1 - x0 + 1) * (y1 - y0 + 1);
        var sum = integral[(y1 + 1) * (w + 1) + x1 + 1] - integral[y0 * (w + 1) + x1 + 1]
          - integral[(y1 + 1) * (w + 1) + x0] + integral[y0 * (w + 1) + x0];
        var mean = sum / count;
        var v = gray[yy * w + xx] < mean - offset ? 0 : 255;
        var o = (yy * w + xx) * 4;
        out[o] = out[o + 1] = out[o + 2] = v; out[o + 3] = 255;
      }
    }
    return { data: out, width: w, height: h };
  }

  /* ফিল্টার: original | magic | grayscale | bw | enhance | sepia | invert
     opts: { brightness:-100..100, contrast:-100..100 } */
  function applyFilter(img, filter, opts) {
    opts = opts || {};
    var brightness = opts.brightness || 0, contrast = opts.contrast || 0;
    if (filter === "bw") return adaptiveBW(img, brightness, contrast);
    var work = img;
    if (filter === "enhance") work = histogramStretch(img);
    var out = cloneImg(work), d = out.data;
    for (var i = 0; i < d.length; i += 4) {
      var r = d[i], g = d[i + 1], b = d[i + 2];
      if (filter === "magic") {
        var s = saturate(r, g, b, 1.38); r = s[0]; g = s[1]; b = s[2];
        r = adjustBC(r, 10, 26); g = adjustBC(g, 10, 26); b = adjustBC(b, 10, 26);
        // কাগজের সাদা আরও পরিষ্কার: উজ্জ্বল পিক্সেল সাদার দিকে
        var lum = luminance(r, g, b);
        if (lum > 185) { var t = (lum - 185) / 70 * 0.45; r += (255 - r) * t; g += (255 - g) * t; b += (255 - b) * t; }
      } else if (filter === "enhance") {
        var s2 = saturate(r, g, b, 1.16); r = s2[0]; g = s2[1]; b = s2[2];
        r = adjustBC(r, 4, 10); g = adjustBC(g, 4, 10); b = adjustBC(b, 4, 10);
      } else if (filter === "grayscale") {
        r = g = b = luminance(r, g, b);
        r = g = b = adjustBC(r, brightness, contrast);
        d[i] = d[i + 1] = d[i + 2] = r; d[i + 3] = 255; continue;
      } else if (filter === "sepia") {
        var sr = 0.393 * r + 0.769 * g + 0.189 * b;
        var sg = 0.349 * r + 0.686 * g + 0.168 * b;
        var sb = 0.272 * r + 0.534 * g + 0.131 * b;
        r = sr; g = sg; b = sb;
      } else if (filter === "invert") {
        r = 255 - r; g = 255 - g; b = 255 - b;
      }
      d[i]     = adjustBC(clamp(r, 0, 255), brightness, contrast);
      d[i + 1] = adjustBC(clamp(g, 0, 255), brightness, contrast);
      d[i + 2] = adjustBC(clamp(b, 0, 255), brightness, contrast);
      d[i + 3] = 255;
    }
    if (filter === "magic") out = sharpen(out, 0.55);
    if (filter === "enhance") out = sharpen(out, 0.3);
    return out;
  }

  function rotateImage(img, quarterTurns) {
    var turns = ((quarterTurns % 4) + 4) % 4;
    if (turns === 0) return cloneImg(img);
    var w = img.width, h = img.height;
    var nw = turns % 2 ? h : w, nh = turns % 2 ? w : h;
    var out = new Uint8ClampedArray(img.data.length);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var nx, ny;
      if (turns === 1) { nx = h - 1 - y; ny = x; }          // ৯০° ঘড়ির কাঁটার দিকে
      else if (turns === 2) { nx = w - 1 - x; ny = h - 1 - y; }
      else { nx = y; ny = w - 1 - x; }
      var si = (y * w + x) * 4, di = (ny * nw + nx) * 4;
      out[di] = img.data[si]; out[di + 1] = img.data[si + 1];
      out[di + 2] = img.data[si + 2]; out[di + 3] = img.data[si + 3];
    }
    return { data: out, width: nw, height: nh };
  }

  /* ---------- কোণা / perspective ---------- */
  function defaultCorners(w, h, insetRatio) {
    var ix = w * (insetRatio == null ? 0.06 : insetRatio);
    var iy = h * (insetRatio == null ? 0.06 : insetRatio);
    return [
      { x: ix, y: iy }, { x: w - 1 - ix, y: iy },
      { x: w - 1 - ix, y: h - 1 - iy }, { x: ix, y: h - 1 - iy }
    ]; // TL, TR, BR, BL
  }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function outputSizeForCorners(corners, maxEdge) {
    var wTop = dist(corners[0], corners[1]), wBot = dist(corners[3], corners[2]);
    var hLeft = dist(corners[0], corners[3]), hRight = dist(corners[1], corners[2]);
    var w = Math.max(16, Math.round((wTop + wBot) / 2));
    var h = Math.max(16, Math.round((hLeft + hRight) / 2));
    var cap = maxEdge || 2200, long = Math.max(w, h);
    if (long > cap) { var s = cap / long; w = Math.round(w * s); h = Math.round(h * s); }
    return { width: w, height: h };
  }
  function quadArea(c) {
    var a = 0;
    for (var i = 0; i < 4; i++) { var p = c[i], q = c[(i + 1) % 4]; a += p.x * q.y - q.x * p.y; }
    return Math.abs(a / 2);
  }

  // ৪ জোড়া বিন্দু থেকে homography (h33=1), Gaussian elimination
  function computeHomography(src, dst) {
    var A = [], b = [];
    for (var i = 0; i < 4; i++) {
      var x = src[i].x, y = src[i].y, u = dst[i].x, v = dst[i].y;
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    var n = 8;
    for (var col = 0; col < n; col++) {
      var piv = col;
      for (var r = col + 1; r < n; r++) if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
      if (Math.abs(A[piv][col]) < 1e-12) return null;
      var tmp = A[col]; A[col] = A[piv]; A[piv] = tmp;
      var tb = b[col]; b[col] = b[piv]; b[piv] = tb;
      for (var r2 = 0; r2 < n; r2++) {
        if (r2 === col) continue;
        var f = A[r2][col] / A[col][col];
        for (var c2 = col; c2 < n; c2++) A[r2][c2] -= f * A[col][c2];
        b[r2] -= f * b[col];
      }
    }
    var h = [];
    for (var k = 0; k < n; k++) h.push(b[k] / A[k][k]);
    h.push(1);
    return h;
  }
  function applyHomography(h, x, y) {
    var w = h[6] * x + h[7] * y + h[8];
    return { x: (h[0] * x + h[1] * y + h[2]) / w, y: (h[3] * x + h[4] * y + h[5]) / w };
  }

  // corners (TL,TR,BR,BL, source coords) অনুযায়ী সোজা আয়তক্ষেত্রে warp
  function perspectiveWarp(img, corners, outW, outH) {
    if (!outW || !outH) {
      var sz = outputSizeForCorners(corners); outW = sz.width; outH = sz.height;
    }
    var dstRect = [{ x: 0, y: 0 }, { x: outW - 1, y: 0 }, { x: outW - 1, y: outH - 1 }, { x: 0, y: outH - 1 }];
    var h = computeHomography(dstRect, corners); // আউটপুট → সোর্স (inverse mapping)
    var out = new Uint8ClampedArray(outW * outH * 4);
    var sw = img.width, sh = img.height, sd = img.data;
    for (var y = 0; y < outH; y++) {
      for (var x = 0; x < outW; x++) {
        var o = (y * outW + x) * 4;
        if (!h) { out[o + 3] = 255; continue; }
        var p = applyHomography(h, x, y);
        var sx = clamp(p.x, 0, sw - 1), sy = clamp(p.y, 0, sh - 1);
        var x0 = Math.floor(sx), y0 = Math.floor(sy);
        var x1 = Math.min(x0 + 1, sw - 1), y1 = Math.min(y0 + 1, sh - 1);
        var fx = sx - x0, fy = sy - y0;
        for (var ch = 0; ch < 3; ch++) {
          var v00 = sd[(y0 * sw + x0) * 4 + ch], v10 = sd[(y0 * sw + x1) * 4 + ch];
          var v01 = sd[(y1 * sw + x0) * 4 + ch], v11 = sd[(y1 * sw + x1) * 4 + ch];
          out[o + ch] = (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy;
        }
        out[o + 3] = 255;
      }
    }
    return { data: out, width: outW, height: outH };
  }

  /* ---------- অটো কোণা শনাক্ত (সহজ চেষ্টা; ব্যর্থ হলে null → ম্যানুয়াল) ---------- */
  function otsuThreshold(gray) {
    var hist = new Uint32Array(256), total = gray.length;
    for (var i = 0; i < total; i++) hist[clamp(Math.round(gray[i]), 0, 255)]++;
    var sum = 0;
    for (var v = 0; v < 256; v++) sum += v * hist[v];
    var sumB = 0, wB = 0, best = 127, bestVar = -1;
    for (var t = 0; t < 256; t++) {
      wB += hist[t]; if (!wB) continue;
      var wF = total - wB; if (!wF) break;
      sumB += t * hist[t];
      var mB = sumB / wB, mF = (sum - sumB) / wF;
      var between = wB * wF * (mB - mF) * (mB - mF);
      if (between > bestVar) { bestVar = between; best = t; }
    }
    return best;
  }
  function extremeQuad(img, bright) {
    var w = img.width, h = img.height, d = img.data;
    var gray = new Float32Array(w * h);
    for (var i = 0, p = 0; i < d.length; i += 4, p++) gray[p] = luminance(d[i], d[i + 1], d[i + 2]);
    var thr = otsuThreshold(gray);
    var step = Math.max(1, Math.floor(Math.min(w, h) / 220));
    var tl = null, tr = null, br = null, bl = null, count = 0, sampled = 0;
    for (var y = 0; y < h; y += step) for (var x = 0; x < w; x += step) {
      sampled++;
      var isFg = bright ? gray[y * w + x] > thr : gray[y * w + x] <= thr;
      if (!isFg) continue;
      count++;
      if (!tl || x + y < tl.x + tl.y) tl = { x: x, y: y };
      if (!br || x + y > br.x + br.y) br = { x: x, y: y };
      if (!tr || x - y > tr.x - tr.y) tr = { x: x, y: y };
      if (!bl || x - y < bl.x - bl.y) bl = { x: x, y: y };
    }
    if (!tl || count / sampled < 0.08 || count / sampled > 0.97) return null;
    var corners = [tl, tr, br, bl];
    var ratio = quadArea(corners) / (w * h);
    if (ratio < 0.12 || ratio > 0.995) return null;
    // কোণাগুলো যথেষ্ট আলাদা কিনা
    for (var a = 0; a < 4; a++)
      if (dist(corners[a], corners[(a + 1) % 4]) < Math.min(w, h) * 0.12) return null;
    return { corners: corners, ratio: ratio, coverage: count / sampled };
  }
  function detectCorners(img) {
    // কাগজ সাধারণত পেছনের চেয়ে উজ্জ্বল; না মিললে উল্টোটা চেষ্টা
    var bright = extremeQuad(img, true);
    if (bright && bright.ratio < 0.98) return bright.corners;
    var dark = extremeQuad(img, false);
    if (dark && dark.ratio < 0.98) return dark.corners;
    return bright ? bright.corners : (dark ? dark.corners : null);
  }

  /* ---------- মিনিমাল PDF (JPEG embed, কোনো লাইব্রেরি নয়) ----------
     pages: [{ jpeg: Uint8Array, width, height }] → Uint8Array (A4 পৃষ্ঠা) */
  function buildPdf(pages) {
    if (!pages || !pages.length) throw new Error("PDF-এ কোনো পৃষ্ঠা নেই");
    var enc = typeof TextEncoder !== "undefined" ? new TextEncoder() : null;
    function ascii(s) {
      if (enc) return enc.encode(s);
      var a = new Uint8Array(s.length);
      for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) & 0xff;
      return a;
    }
    var chunks = [], length = 0, offsets = [];
    function push(bytes) { chunks.push(bytes); length += bytes.length; }
    function pushStr(s) { push(ascii(s)); }
    // object নম্বর: 1=Catalog 2=Pages, তারপর প্রতি পৃষ্ঠায় Page/Content/Image
    var pageObj = function (i) { return 3 + i * 3; };
    var contentObj = function (i) { return 4 + i * 3; };
    var imageObj = function (i) { return 5 + i * 3; };
    var totalObjs = 2 + pages.length * 3;

    pushStr("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
    function beginObj(num) { offsets[num] = length; pushStr(num + " 0 obj\n"); }
    function endObj() { pushStr("\nendobj\n"); }

    beginObj(1); pushStr("<< /Type /Catalog /Pages 2 0 R >>"); endObj();
    var kids = pages.map(function (_, i) { return pageObj(i) + " 0 R"; }).join(" ");
    beginObj(2); pushStr("<< /Type /Pages /Kids [" + kids + "] /Count " + pages.length + " >>"); endObj();

    pages.forEach(function (pg, i) {
      var landscape = pg.width > pg.height;
      var pw = landscape ? 842 : 595, ph = landscape ? 595 : 842; // A4 pt
      beginObj(pageObj(i));
      pushStr("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + pw + " " + ph + "] " +
        "/Resources << /XObject << /Im" + i + " " + imageObj(i) + " 0 R >> >> " +
        "/Contents " + contentObj(i) + " 0 R >>");
      endObj();
      // অনুপাত ঠিক রেখে পৃষ্ঠার মাঝখানে বসাই (টেনে লম্বা করি না)
      var fit = Math.min(pw / pg.width, ph / pg.height);
      var dw = Math.round(pg.width * fit), dh = Math.round(pg.height * fit);
      var dx = Math.round((pw - dw) / 2), dy = Math.round((ph - dh) / 2);
      var content = "q " + dw + " 0 0 " + dh + " " + dx + " " + dy + " cm /Im" + i + " Do Q";
      beginObj(contentObj(i));
      pushStr("<< /Length " + content.length + " >>\nstream\n" + content + "\nendstream");
      endObj();
      beginObj(imageObj(i));
      pushStr("<< /Type /XObject /Subtype /Image /Width " + pg.width + " /Height " + pg.height +
        " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + pg.jpeg.length +
        " >>\nstream\n");
      push(pg.jpeg instanceof Uint8Array ? pg.jpeg : new Uint8Array(pg.jpeg));
      pushStr("\nendstream");
      endObj();
    });

    var xrefPos = length;
    pushStr("xref\n0 " + (totalObjs + 1) + "\n");
    pushStr("0000000000 65535 f \n");
    for (var n = 1; n <= totalObjs; n++) {
      var off = String(offsets[n] || 0);
      while (off.length < 10) off = "0" + off;
      pushStr(off + " 00000 n \n");
    }
    pushStr("trailer\n<< /Size " + (totalObjs + 1) + " /Root 1 0 R >>\nstartxref\n" + xrefPos + "\n%%EOF\n");

    var out = new Uint8Array(length), pos = 0;
    chunks.forEach(function (c) { out.set(c, pos); pos += c.length; });
    return out;
  }

  function dataUrlToBytes(dataUrl) {
    var b64 = String(dataUrl).split(",")[1] || "";
    if (typeof atob === "function") {
      var bin = atob(b64), arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      return arr;
    }
    return new Uint8Array(Buffer.from(b64, "base64"));
  }

  var api = {
    clamp: clamp, cloneImg: cloneImg, applyFilter: applyFilter, sharpen: sharpen,
    rotateImage: rotateImage, defaultCorners: defaultCorners,
    outputSizeForCorners: outputSizeForCorners, quadArea: quadArea,
    computeHomography: computeHomography, applyHomography: applyHomography,
    perspectiveWarp: perspectiveWarp, otsuThreshold: otsuThreshold,
    detectCorners: detectCorners, buildPdf: buildPdf, dataUrlToBytes: dataUrlToBytes,
    FILTERS: ["original", "magic", "grayscale", "bw", "enhance", "sepia", "invert"]
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.DUAIScanner = api;

  if (typeof document === "undefined") return;

  /* ================= browser UI ================= */
  var $ = function (s) { return document.querySelector(s); };
  var stage, ctx, video;
  var mode = "empty"; // empty | camera | crop | edit
  var sourceCanvas = null, warpedCanvas = null, processedCanvas = null;
  var corners = null, dragIdx = -1;
  var view = { scale: 1, ox: 0, oy: 0, w: 0, h: 0 };
  var filter = "magic", brightness = 0, contrast = 0;
  var pages = []; // {canvas, thumb}
  var selectedPage = -1;
  var stream = null, sliderTimer = null;

  var FILTER_LABELS = {
    original: "🖼️ আসল", magic: "✨ ম্যাজিক কালার", grayscale: "🌫️ গ্রেস্কেল",
    bw: "⬛ সাদা-কালো", enhance: "🔆 এনহ্যান্স", sepia: "🟤 সেপিয়া", invert: "◐ ইনভার্ট"
  };

  function status(msg, isErr) {
    var el = $("#scStatus");
    if (!el) return;
    el.textContent = msg || "";
    el.classList.toggle("sc-err", !!isErr);
  }
  function setMode(m) {
    mode = m;
    ["Capture", "Crop", "Edit"].forEach(function (k) {
      var el = $("#scPanel" + k);
      if (el) el.style.display = "none";
    });
    var show = m === "crop" ? "Crop" : m === "edit" ? "Edit" : "Capture";
    var panel = $("#scPanel" + show);
    if (panel) panel.style.display = "";
    $("#scEmpty").style.display = m === "empty" ? "" : "none";
    $("#scVideoWrap").style.display = m === "camera" ? "" : "none";
    stage.style.display = (m === "crop" || m === "edit") ? "" : "none";
    var steps = { empty: 0, camera: 0, crop: 1, edit: 2 };
    document.querySelectorAll("#scSteps span").forEach(function (s, i) {
      s.classList.toggle("on", i === steps[m]);
      s.classList.toggle("done", i < steps[m]);
    });
    updateActionButtons();
  }
  function updateActionButtons() {
    var hasCurrent = mode === "edit" && processedCanvas;
    var hasPages = pages.length > 0;
    ["#scDownloadJpg", "#scDownloadPng", "#scShareBtn"].forEach(function (s) {
      var b = $(s); if (b) b.disabled = !(hasCurrent || hasPages);
    });
    var pdf = $("#scPdfBtn");
    if (pdf) {
      pdf.disabled = !(hasCurrent || hasPages);
      pdf.textContent = hasPages
        ? "📄 PDF ডাউনলোড (" + pages.length + " পৃষ্ঠা)"
        : "📄 PDF ডাউনলোড";
    }
    var cnt = $("#scPageCount");
    if (cnt) cnt.textContent = hasPages ? "(" + pages.length + "টি পৃষ্ঠা যোগ হয়েছে)" : "";
  }

  function fitView(srcW, srcH) {
    var wrap = $("#scStageWrap");
    var maxW = Math.min(wrap.clientWidth || 900, 980);
    var maxH = Math.max(320, Math.min(window.innerHeight * 0.62, 760));
    var scale = Math.min(maxW / srcW, maxH / srcH);
    view.scale = scale;
    view.w = Math.round(srcW * scale); view.h = Math.round(srcH * scale);
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    stage.width = view.w * dpr; stage.height = view.h * dpr;
    stage.style.width = view.w + "px"; stage.style.height = view.h + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function drawStage() {
    if (mode === "crop" && sourceCanvas) {
      fitView(sourceCanvas.width, sourceCanvas.height);
      ctx.drawImage(sourceCanvas, 0, 0, view.w, view.h);
      // কোণার বাইরের অংশ হালকা অন্ধকার
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, view.w, view.h);
      corners.forEach(function (c, i) {
        var x = c.x * view.scale, y = c.y * view.scale;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fillStyle = "rgba(6,30,22,.45)";
      ctx.fill("evenodd");
      ctx.restore();
      ctx.beginPath();
      corners.forEach(function (c, i) {
        var x = c.x * view.scale, y = c.y * view.scale;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.strokeStyle = "#ffd76a"; ctx.lineWidth = 2.5; ctx.stroke();
      corners.forEach(function (c, i) {
        var x = c.x * view.scale, y = c.y * view.scale;
        ctx.beginPath(); ctx.arc(x, y, i === dragIdx ? 17 : 14, 0, Math.PI * 2);
        ctx.fillStyle = i === dragIdx ? "#d4a017" : "rgba(11,79,58,.92)";
        ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fillStyle = "#fff"; ctx.fill();
      });
    } else if (mode === "edit" && processedCanvas) {
      fitView(processedCanvas.width, processedCanvas.height);
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, view.w, view.h);
      ctx.drawImage(processedCanvas, 0, 0, view.w, view.h);
    }
  }

  function canvasFromImage(img, maxEdge) {
    var w = img.naturalWidth || img.videoWidth || img.width;
    var h = img.naturalHeight || img.videoHeight || img.height;
    var scale = Math.min(1, (maxEdge || 2400) / Math.max(w, h));
    var c = document.createElement("canvas");
    c.width = Math.round(w * scale); c.height = Math.round(h * scale);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return c;
  }
  function imgDataOf(canvas) {
    return canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
  }
  function canvasFromImgData(img) {
    var c = document.createElement("canvas");
    c.width = img.width; c.height = img.height;
    c.getContext("2d").putImageData(
      new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
    return c;
  }

  function loadSource(canvas, note) {
    sourceCanvas = canvas;
    warpedCanvas = null; processedCanvas = null;
    corners = defaultCorners(canvas.width, canvas.height, 0.05);
    // অটো শনাক্তের চেষ্টা (ছোট আকারে), না মিললে ডিফল্ট কোণা
    try {
      var small = canvasFromImage(canvas, 520);
      var found = detectCorners(imgDataOf(small));
      if (found) {
        var sx = canvas.width / small.width, sy = canvas.height / small.height;
        corners = found.map(function (c) { return { x: c.x * sx, y: c.y * sy }; });
        note = (note || "") + " কাগজের কোণা অটো পাওয়া গেছে — দরকার হলে টেনে ঠিক করুন।";
      } else {
        note = (note || "") + " চারটি কোণা টেনে কাগজের কিনারায় বসান।";
      }
    } catch (e) { /* ম্যানুয়ালই চলবে */ }
    setMode("crop");
    drawStage();
    status(note || "কোণা ঠিক করে ‘ক্রপ করুন’ চাপুন।");
  }

  function applyCrop() {
    if (!sourceCanvas || !corners) return;
    status("ক্রপ হচ্ছে…");
    // বড় ছবিতে warp একটু সময় নিতে পারে; UI আটকানো এড়াতে পরের frame-এ
    requestAnimationFrame(function () {
      try {
        var warped = perspectiveWarp(imgDataOf(sourceCanvas), corners);
        warpedCanvas = canvasFromImgData(warped);
        filter = "magic"; brightness = 0; contrast = 0;
        syncFilterUI();
        renderProcessed();
        setMode("edit");
        drawStage();
        status("হয়ে গেছে! ফিল্টার বেছে নিন, তারপর পৃষ্ঠা যোগ করুন বা সরাসরি ডাউনলোড করুন।");
      } catch (e) {
        status("ক্রপ করা যায়নি: " + e.message, true);
      }
    });
  }
  function renderProcessed() {
    if (!warpedCanvas) return;
    var out = applyFilter(imgDataOf(warpedCanvas), filter,
      { brightness: brightness, contrast: contrast });
    processedCanvas = canvasFromImgData(out);
    if (mode === "edit") drawStage();
    updateActionButtons();
  }
  function syncFilterUI() {
    document.querySelectorAll("#scFilters button").forEach(function (b) {
      b.classList.toggle("on", b.dataset.filter === filter);
    });
    $("#scBright").value = brightness; $("#scContrast").value = contrast;
    $("#scBrightVal").textContent = brightness;
    $("#scContrastVal").textContent = contrast;
  }

  /* ---------- পৃষ্ঠা তালিকা ---------- */
  function makeThumb(canvas) {
    var t = document.createElement("canvas");
    var s = 220 / canvas.width;
    t.width = 220; t.height = Math.max(1, Math.round(canvas.height * s));
    t.getContext("2d").drawImage(canvas, 0, 0, t.width, t.height);
    return t.toDataURL("image/jpeg", 0.75);
  }
  function renderPages() {
    var box = $("#scPages");
    box.innerHTML = "";
    $("#scPagesWrap").style.display = pages.length ? "" : "none";
    pages.forEach(function (pg, i) {
      var card = document.createElement("div");
      card.className = "sc-page" + (i === selectedPage ? " sel" : "");
      card.innerHTML =
        '<img alt="পৃষ্ঠা ' + (i + 1) + '" src="' + pg.thumb + '">' +
        '<div class="sc-page-no">পৃষ্ঠা ' + (i + 1) + "</div>" +
        '<div class="sc-page-btns">' +
        '<button type="button" data-act="left" title="আগে নিন" ' + (i === 0 ? "disabled" : "") + ">◀</button>" +
        '<button type="button" data-act="right" title="পরে নিন" ' + (i === pages.length - 1 ? "disabled" : "") + ">▶</button>" +
        '<button type="button" data-act="jpg" title="JPG ডাউনলোড">JPG</button>' +
        '<button type="button" data-act="png" title="PNG ডাউনলোড">PNG</button>' +
        '<button type="button" data-act="del" title="মুছুন">✕</button></div>';
      card.querySelector("img").addEventListener("click", function () {
        selectedPage = i; renderPages();
        status("পৃষ্ঠা " + (i + 1) + " বাছাই করা হয়েছে। JPG/PNG বোতামে এই পৃষ্ঠাটাই নামবে।");
      });
      card.querySelectorAll("button").forEach(function (b) {
        b.addEventListener("click", function () {
          var act = b.dataset.act;
          if (act === "del") {
            pages.splice(i, 1);
            if (selectedPage >= pages.length) selectedPage = pages.length - 1;
            status("পৃষ্ঠা মুছে ফেলা হয়েছে।");
          } else if (act === "left" && i > 0) {
            var t = pages[i - 1]; pages[i - 1] = pages[i]; pages[i] = t; selectedPage = i - 1;
          } else if (act === "right" && i < pages.length - 1) {
            var t2 = pages[i + 1]; pages[i + 1] = pages[i]; pages[i] = t2; selectedPage = i + 1;
          } else if (act === "jpg" || act === "png") {
            downloadCanvas(pg.canvas, act, i + 1); return;
          }
          renderPages(); updateActionButtons();
        });
      });
      box.appendChild(card);
    });
    updateActionButtons();
  }
  function addCurrentPage() {
    if (!processedCanvas) return;
    var copy = document.createElement("canvas");
    copy.width = processedCanvas.width; copy.height = processedCanvas.height;
    copy.getContext("2d").drawImage(processedCanvas, 0, 0);
    pages.push({ canvas: copy, thumb: makeThumb(copy) });
    selectedPage = pages.length - 1;
    sourceCanvas = null; warpedCanvas = null; processedCanvas = null;
    renderPages();
    setMode("empty");
    status("✅ পৃষ্ঠা " + pages.length + " যোগ হয়েছে। আরেকটি পৃষ্ঠা স্ক্যান করুন, অথবা নিচ থেকে PDF ডাউনলোড করুন।");
    var wrap = $("#scPagesWrap");
    if (wrap) wrap.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  /* ---------- ডাউনলোড / শেয়ার ---------- */
  function stamp() {
    var d = new Date(), p = function (n) { return (n < 10 ? "0" : "") + n; };
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "-" +
      p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
  }
  function saveBlob(blob, name) {
    if (window.AndroidSave && window.AndroidSave.saveBase64) {
      var r = new FileReader();
      r.onload = function () {
        var b64 = String(r.result).split(",")[1] || "";
        window.AndroidSave.saveBase64(name, blob.type || "application/octet-stream", b64);
      };
      r.readAsDataURL(blob); return;
    }
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  function downloadCanvas(canvas, type, pageNo) {
    var mime = type === "png" ? "image/png" : "image/jpeg";
    canvas.toBlob(function (blob) {
      if (!blob) { status("ডাউনলোড করা যায়নি।", true); return; }
      saveBlob(blob, "duai-scan-" + stamp() + (pageNo ? "-p" + pageNo : "") + "." + (type === "png" ? "png" : "jpg"));
      status("⬇️ " + type.toUpperCase() + " ডাউনলোড শুরু হয়েছে।");
    }, mime, 0.92);
  }
  function exportCanvas() {
    if (mode === "edit" && processedCanvas) return processedCanvas;
    if (pages.length) return pages[selectedPage >= 0 ? selectedPage : pages.length - 1].canvas;
    return null;
  }
  function canvasJpegBytes(canvas) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (!blob) return reject(new Error("JPEG তৈরি হয়নি"));
        blob.arrayBuffer().then(function (buf) {
          resolve({ jpeg: new Uint8Array(buf), width: canvas.width, height: canvas.height });
        }, reject);
      }, "image/jpeg", 0.9);
    });
  }
  function makePdfBlob() {
    var list = pages.length ? pages.map(function (p) { return p.canvas; })
      : (processedCanvas ? [processedCanvas] : []);
    if (!list.length) return Promise.reject(new Error("কোনো পৃষ্ঠা নেই"));
    return Promise.all(list.map(canvasJpegBytes)).then(function (jpgs) {
      return new Blob([buildPdf(jpgs)], { type: "application/pdf" });
    });
  }
  function downloadPdf() {
    status("PDF তৈরি হচ্ছে…");
    makePdfBlob().then(function (blob) {
      saveBlob(blob, "duai-scan-" + stamp() + ".pdf");
      status("⬇️ PDF ডাউনলোড শুরু হয়েছে (" + (pages.length || 1) + " পৃষ্ঠা)।");
    }).catch(function (e) { status("PDF তৈরি করা যায়নি: " + e.message, true); });
  }
  function shareScan() {
    var usePdf = pages.length > 1 || (pages.length === 1 && mode !== "edit");
    var prep = usePdf
      ? makePdfBlob().then(function (b) { return new File([b], "duai-scan-" + stamp() + ".pdf", { type: "application/pdf" }); })
      : new Promise(function (resolve, reject) {
          var c = exportCanvas();
          if (!c) return reject(new Error("কোনো পৃষ্ঠা নেই"));
          c.toBlob(function (b) {
            if (!b) return reject(new Error("ছবি তৈরি হয়নি"));
            resolve(new File([b], "duai-scan-" + stamp() + ".jpg", { type: "image/jpeg" }));
          }, "image/jpeg", 0.92);
        });
    prep.then(function (file) {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        return navigator.share({ files: [file], title: "DU AI স্ক্যান", text: "DU AI স্ক্যানার দিয়ে স্ক্যান করা" });
      }
      saveBlob(file, file.name);
      status("এই ব্রাউজারে সরাসরি শেয়ার নেই — ফাইলটি ডাউনলোড করে দিলাম।");
    }).catch(function (e) {
      if (e && e.name === "AbortError") return;
      status("শেয়ার করা যায়নি: " + (e && e.message || e), true);
    });
  }

  /* ---------- ক্যামেরা ---------- */
  function stopCamera() {
    if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
    if (video) video.srcObject = null;
  }
  function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      status("এই ব্রাউজারে ক্যামেরা খোলা যাচ্ছে না (HTTPS ও অনুমতি লাগে)। ছবি আপলোড করে স্ক্যান করুন।", true);
      return;
    }
    status("ক্যামেরা খুলছে… অনুমতি চাইলে ‘Allow’ দিন।");
    navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } },
      audio: false
    }).then(function (s) {
      stream = s;
      video.srcObject = s;
      setMode("camera");
      status("কাগজটা ফ্রেমে ধরুন, তারপর বড় গোল বোতামে চাপ দিন।");
      var track = s.getVideoTracks()[0];
      var caps = track && track.getCapabilities ? track.getCapabilities() : {};
      $("#scTorchBtn").style.display = caps && caps.torch ? "" : "none";
      return video.play();
    }).catch(function (e) {
      stopCamera(); setMode(sourceCanvas ? "crop" : "empty");
      status("ক্যামেরা খোলা যায়নি (" + (e && e.name || "ত্রুটি") + ")। অনুমতি দিন, অথবা ছবি আপলোড করুন। ক্যামেরার জন্য HTTPS লাগে।", true);
    });
  }
  function shoot() {
    if (!video.videoWidth) { status("ক্যামেরা এখনো তৈরি নয়, একটু অপেক্ষা করুন।", true); return; }
    var canvas = canvasFromImage(video, 2400);
    stopCamera();
    loadSource(canvas, "📸 ছবি তোলা হয়েছে।");
  }

  /* ---------- ফাইল ---------- */
  function loadFile(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { status("শুধু ছবির ফাইল দেওয়া যাবে।", true); return; }
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      var canvas = canvasFromImage(img, 2400);
      URL.revokeObjectURL(url);
      loadSource(canvas, "🖼️ ছবি নেওয়া হয়েছে।");
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      status("ছবিটা পড়া যায়নি। অন্য ছবি চেষ্টা করুন।", true);
    };
    img.src = url;
  }

  /* ---------- কোণা টানা ---------- */
  function stagePos(ev) {
    var r = stage.getBoundingClientRect();
    return { x: (ev.clientX - r.left), y: (ev.clientY - r.top) };
  }
  function bindStage() {
    stage.addEventListener("pointerdown", function (ev) {
      if (mode !== "crop" || !corners) return;
      var p = stagePos(ev), best = -1, bestD = 52; // আঙুলের জন্য বড় hit-area
      corners.forEach(function (c, i) {
        var d = Math.hypot(c.x * view.scale - p.x, c.y * view.scale - p.y);
        if (d < bestD) { bestD = d; best = i; }
      });
      if (best >= 0) {
        dragIdx = best;
        stage.setPointerCapture(ev.pointerId);
        ev.preventDefault(); drawStage();
      }
    });
    stage.addEventListener("pointermove", function (ev) {
      if (dragIdx < 0 || mode !== "crop") return;
      var p = stagePos(ev);
      corners[dragIdx] = {
        x: clamp(p.x / view.scale, 0, sourceCanvas.width - 1),
        y: clamp(p.y / view.scale, 0, sourceCanvas.height - 1)
      };
      ev.preventDefault(); drawStage();
    });
    ["pointerup", "pointercancel"].forEach(function (t) {
      stage.addEventListener(t, function () { dragIdx = -1; if (mode === "crop") drawStage(); });
    });
  }

  function init() {
    stage = $("#scStage"); video = $("#scVideo");
    if (!stage) return;
    ctx = stage.getContext("2d");

    // ফিল্টার চিপ
    var fbox = $("#scFilters");
    api.FILTERS.forEach(function (f) {
      var b = document.createElement("button");
      b.type = "button"; b.dataset.filter = f; b.textContent = FILTER_LABELS[f];
      b.addEventListener("click", function () {
        filter = f; syncFilterUI(); renderProcessed();
      });
      fbox.appendChild(b);
    });

    $("#scCamBtn").addEventListener("click", startCamera);
    $("#scShootBtn").addEventListener("click", shoot);
    $("#scCamCloseBtn").addEventListener("click", function () {
      stopCamera(); setMode(sourceCanvas ? "crop" : "empty"); drawStage();
      status("ক্যামেরা বন্ধ করা হয়েছে।");
    });
    var torchOn = false;
    $("#scTorchBtn").addEventListener("click", function () {
      if (!stream) return;
      torchOn = !torchOn;
      stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: torchOn }] })
        .catch(function () { status("এই ফোনে ফ্ল্যাশ চালু করা যায়নি।", true); });
    });
    $("#scUploadBtn").addEventListener("click", function () { $("#scFile").click(); });
    $("#scNativeCamBtn").addEventListener("click", function () { $("#scFileCam").click(); });
    $("#scFile").addEventListener("change", function (e) { loadFile(e.target.files[0]); e.target.value = ""; });
    $("#scFileCam").addEventListener("change", function (e) { loadFile(e.target.files[0]); e.target.value = ""; });

    $("#scAutoBtn").addEventListener("click", function () {
      if (!sourceCanvas) return;
      var small = canvasFromImage(sourceCanvas, 520);
      var found = detectCorners(imgDataOf(small));
      if (found) {
        var sx = sourceCanvas.width / small.width, sy = sourceCanvas.height / small.height;
        corners = found.map(function (c) { return { x: c.x * sx, y: c.y * sy }; });
        drawStage(); status("কোণা অটো বসানো হয়েছে — দরকার হলে টেনে মিলিয়ে নিন।");
      } else {
        status("কাগজের কিনারা অটো পাওয়া যায়নি। কোণাগুলো হাতে টেনে বসান।", true);
      }
    });
    $("#scFullBtn").addEventListener("click", function () {
      if (!sourceCanvas) return;
      corners = [
        { x: 0, y: 0 }, { x: sourceCanvas.width - 1, y: 0 },
        { x: sourceCanvas.width - 1, y: sourceCanvas.height - 1 }, { x: 0, y: sourceCanvas.height - 1 }
      ];
      drawStage(); status("পুরো ছবিটাই নেওয়া হবে।");
    });
    $("#scResetCornersBtn").addEventListener("click", function () {
      if (!sourceCanvas) return;
      corners = defaultCorners(sourceCanvas.width, sourceCanvas.height, 0.05);
      drawStage();
    });
    $("#scApplyCropBtn").addEventListener("click", applyCrop);
    $("#scRetakeBtn").addEventListener("click", function () {
      sourceCanvas = null; setMode("empty");
      status(pages.length ? "আরেকটি পৃষ্ঠা স্ক্যান করুন।" : "আবার ছবি তুলুন বা আপলোড করুন।");
    });
    $("#scRecropBtn").addEventListener("click", function () {
      if (!sourceCanvas) { status("আগের ছবিটা আর নেই।", true); return; }
      setMode("crop"); drawStage();
      status("কোণা আবার ঠিক করে ‘ক্রপ করুন’ চাপুন।");
    });
    $("#scRotateBtn").addEventListener("click", function () {
      if (!warpedCanvas) return;
      warpedCanvas = canvasFromImgData(rotateImage(imgDataOf(warpedCanvas), 1));
      renderProcessed(); status("৯০° ঘোরানো হয়েছে।");
    });

    ["Bright", "Contrast"].forEach(function (k) {
      $("#sc" + k).addEventListener("input", function (e) {
        if (k === "Bright") brightness = +e.target.value; else contrast = +e.target.value;
        $("#sc" + k + "Val").textContent = e.target.value;
        clearTimeout(sliderTimer);
        sliderTimer = setTimeout(renderProcessed, 130);
      });
    });

    $("#scAddPageBtn").addEventListener("click", addCurrentPage);
    $("#scDownloadJpg").addEventListener("click", function () {
      var c = exportCanvas(); if (c) downloadCanvas(c, "jpg");
    });
    $("#scDownloadPng").addEventListener("click", function () {
      var c = exportCanvas(); if (c) downloadCanvas(c, "png");
    });
    $("#scPdfBtn").addEventListener("click", downloadPdf);
    $("#scShareBtn").addEventListener("click", shareScan);

    // drag & drop + paste
    var drop = $("#scDrop");
    ["dragenter", "dragover"].forEach(function (t) {
      drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add("over"); });
    });
    ["dragleave", "drop"].forEach(function (t) {
      drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove("over"); });
    });
    drop.addEventListener("drop", function (e) {
      var f = e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) loadFile(f);
    });
    document.addEventListener("paste", function (e) {
      var items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (var i = 0; i < items.length; i++) {
        if (/^image\//.test(items[i].type)) { loadFile(items[i].getAsFile()); break; }
      }
    });

    window.addEventListener("resize", function () {
      if (mode === "crop" || mode === "edit") drawStage();
    });
    window.addEventListener("pagehide", stopCamera);

    bindStage();
    setMode("empty");
    renderPages();
    if (!navigator.share) $("#scShareBtn").textContent = "📤 শেয়ার / সেভ";
    status("ক্যামেরা দিয়ে কাগজের ছবি তুলুন, অথবা গ্যালারি থেকে ছবি দিন। সব কাজ ফোনেই হবে, ছবি কোথাও যাবে না।");
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})(typeof window !== "undefined" ? window : globalThis);
