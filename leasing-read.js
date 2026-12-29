/* Shuwaikh Leasing Plan: reads tenant documents on this device (Tesseract for the text, PDF.js to draw PDF pages).
   Nothing is sent anywhere. What is read is only a suggestion: the app shows it for checking before anything is saved.
   Loaded on first use. */
(function () {
  "use strict";
  var OCR = "vendor/tesseract-7.0.0/", PDF = "vendor/pdfjs-6.5.438/";
  function url(p) { return new URL(p, document.baseURI).href; }

  /* ---------- text helpers ---------- */
  function latin(s) { return s.replace(/[\u0660-\u0669]/g, function (d) { return d.charCodeAt(0) - 0x660; }).replace(/[\u06F0-\u06F9]/g, function (d) { return d.charCodeAt(0) - 0x6F0; }); }
  function clean(s) { return latin(String(s || "").replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\u0640]/g, "")).replace(/\s+/g, " ").trim(); }
  /* for comparing only: one form for the letters that are often mixed up */
  function key(s) { return clean(s).replace(/[\u064b-\u0652\u0670]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي"); }
  function arabic(s) { return /[\u0621-\u064A]/.test(s); }
  function dist(a, b) {
    var p = [], i, j; for (j = 0; j <= b.length; j++) p[j] = j;
    for (i = 1; i <= a.length; i++) { var d = p[0]; p[0] = i; for (j = 1; j <= b.length; j++) { var t = p[j]; p[j] = Math.min(p[j] + 1, p[j - 1] + 1, d + (a[i - 1] === b[j - 1] ? 0 : 1)); d = t; } }
    return p[b.length];
  }
  function like(a, b) { a = key(a).replace(/[^\u0621-\u064A0-9a-zA-Z]/g, ""); b = key(b); return a === b || (b.length > 3 && dist(a, b) <= Math.floor(b.length / 5 + .4)); }

  /* Kuwait civil ID: 12 digits, the last one checks the others. */
  function civilValid(n) {
    if (!/^[1-3]\d\d(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])\d{5}$/.test(n)) return false;      /* century, birth date, serial, check */
    for (var w = [2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2], s = 0, i = 0; i < 11; i++) s += w[i] * n[i];
    return 11 - s % 11 === Number(n[11]);
  }
  var NAT = { KWT: ["كويتي", "كويتية"], SAU: ["سعودي", "سعودية"], EGY: ["مصري", "مصرية"], IND: ["هندي", "هندية"], SYR: ["سوري", "سورية"], LBN: ["لبناني", "لبنانية"], JOR: ["أردني", "أردنية"], IRQ: ["عراقي", "عراقية"], IRN: ["إيراني", "إيرانية"], PAK: ["باكستاني", "باكستانية"], BGD: ["بنغلاديشي", "بنغلاديشية"], BHR: ["بحريني", "بحرينية"], QAT: ["قطري", "قطرية"], ARE: ["إماراتي", "إماراتية"], OMN: ["عماني", "عمانية"], YEM: ["يمني", "يمنية"], PSE: ["فلسطيني", "فلسطينية"], SDN: ["سوداني", "سودانية"], TUN: ["تونسي", "تونسية"], MAR: ["مغربي", "مغربية"], TUR: ["تركي", "تركية"], PHL: ["فلبيني", "فلبينية"], LKA: ["سريلانكي", "سريلانكية"], NPL: ["نيبالي", "نيبالية"], AFG: ["أفغاني", "أفغانية"], ETH: ["إثيوبي", "إثيوبية"], GBR: ["بريطاني", "بريطانية"], USA: ["أمريكي", "أمريكية"], CAN: ["كندي", "كندية"], CHN: ["صيني", "صينية"] };

  /* ---------- lines: words of a page in reading order. A word: { t, x0, x1, y0, y1, c } ---------- */
  function linesOf(words) {
    var ls = [];
    words.slice().sort(function (a, b) { return (a.y0 + a.y1) - (b.y0 + b.y1); }).forEach(function (w) {
      var m = (w.y0 + w.y1) / 2, h = w.y1 - w.y0, l = null;
      for (var i = ls.length - 1; i >= 0 && i > ls.length - 6; i--) if (Math.abs(ls[i].m - m) < Math.max(ls[i].h, h) * .45) { l = ls[i]; break; }
      if (!l) ls.push(l = { m: m, h: h, w: [] });
      l.w.push(w); l.m = l.w.reduce(function (s, x) { return s + (x.y0 + x.y1) / 2; }, 0) / l.w.length; l.h = Math.max(l.h, h);
    });
    ls.forEach(function (l) { l.w.sort(function (a, b) { return b.x1 - a.x1; }); });      /* right to left */
    return ls;
  }
  function join(ws) {      /* a run of left-to-right words (numbers, Latin) goes back to its own order */
    var out = [], run = [];
    ws.forEach(function (w) { if (arabic(w.t)) { out = out.concat(run, [w]); run = []; } else run.unshift(w); });
    return clean(out.concat(run).map(function (w) { return w.t; }).join(" "));
  }
  function conf(ws) { return ws.length ? Math.min.apply(null, ws.map(function (w) { return w.c; })) : 0; }
  function found(v, sure) { return v ? { v: v, sure: !!sure } : null; }

  /* ---------- Civil ID (front, back, or both on one page) ---------- */
  function civil(pages) {
    var r = {}, text = pages.map(function (p) { return p.text; }).join("\n"), flat = latin(text);
    var nums = [], loose = [];
    flat.split("\n").forEach(function (l) {
      var m = l.replace(/[\u200e\u200f\u202a-\u202e]/g, "").replace(/(\d)[ .](?=\d)/g, "$1").match(/\d{12,}/g) || [];
      m.forEach(function (s) { if (s.length === 12) { (civilValid(s) ? nums : loose).push(s); return; } for (var i = s.length - 12; i >= 0; i--) if (civilValid(s.substr(i, 12))) { nums.push(s.substr(i, 12)); return; } });
    });
    var best = nums.sort(function (a, b) { return nums.filter(function (x) { return x === b; }).length - nums.filter(function (x) { return x === a; }).length; })[0];
    r.no = best ? found(best, nums.every(function (x) { return x === best; })) : found(loose[0], false);

    /* the three machine lines on the back: sex and nationality have a fixed place */
    var z = /\d{6}[0-9OQDSBIZ]([MF])\d{6}[0-9OQDSBIZ]([A-Z]{3})/.exec(flat.replace(/[ \u200e\u200f]/g, "").toUpperCase());
    var sx = z ? z[1] : (/\bSex\b\W{0,4}([MF])\b/i.exec(flat) || [])[1];
    if (sx) r.sex = found(sx.toUpperCase() === "F" ? "f" : "m", true);
    var code = z && NAT[z[2]] ? z[2] : ((/Nationality\W{0,6}([A-Z]{3})\b/.exec(flat) || [])[1] || "");
    if (NAT[code]) r.nat = found(NAT[code][r.sex && r.sex.v === "f" ? 1 : 0], true);

    /* Arabic name: the Arabic words on the line of "الاسم" */
    pages.some(function (p) {
      return linesOf(p.words).some(function (l) {
        var i = l.w.findIndex(function (w) { return like(w.t, "الاسم"); });
        if (i < 0) return false;
        var ws = l.w.slice(i + 1).filter(function (w) { return arabic(w.t); }), odd = l.w.slice(i + 1).some(function (w) { return !arabic(w.t) && /[A-Za-z0-9]/.test(w.t); });
        if (ws.length < 2) return false;
        r.name = found(clean(ws.map(function (w) { return w.t.replace(/[^\u0621-\u0652\s]/g, ""); }).join(" ")), conf(ws) > 70 && !odd);
        return true;
      });
    });
    return r;
  }

  /* ---------- Papers with "label : value" lines ---------- */
  var STOP = ["تاريخ", "رقم", "الكيان", "العنوان", "الرقم", "المدير", "الاسم", "اسم", "النشاط", "رأس", "الترخيص", "صاحب"];
  function labelled(pages, labels) {
    for (var a = 0; a < labels.length; a++) {
      var want = labels[a].split(" ");
      for (var p = 0; p < pages.length; p++) {
        var ls = linesOf(pages[p].words);
        for (var i = 0; i < ls.length; i++) {
          var ws = ls[i].w.filter(function (w) { return /[\u0621-\u064A0-9A-Za-z]/.test(w.t); });
          for (var k = 0; k + want.length <= ws.length; k++) {
            if (!want.every(function (t, j) { return like(ws[k + j].t, t); })) continue;
            var val = [], rest = ws.slice(k + want.length);
            /* the value ends where the next label starts, or where the line goes on in another column */
            for (var q = 0; q < rest.length; q++) {
              if (q && STOP.some(function (s) { return like(rest[q].t, s); })) break;
              if (q && rest[q - 1].x0 - rest[q].x1 > ls[i].h * 3.2) break;
              val.push(rest[q]);
            }
            if (!val.length && ls[i + 1] && ls[i + 1].m - ls[i].m < ls[i].h * 2.6) val = ls[i + 1].w.filter(function (w) { return /[\u0621-\u064A0-9A-Za-z]/.test(w.t); });
            if (val.length) return { text: join(val).replace(/^[\s:：.\-–|]+|[\s:：|]+$/g, ""), sure: conf(val) > 70 };
          }
        }
      }
    }
    return null;
  }
  function licence(pages) {
    var r = {}, n = labelled(pages, ["الاسم التجاري", "اسم الشركة", "اسم المؤسسة", "اسم المنشأة", "السمة التجارية"]);
    if (n && arabic(n.text)) r.name = found(n.text, n.sure);
    var c = labelled(pages, ["رقم السجل التجاري", "السجل التجاري رقم", "رقم القيد", "السجل التجاري"]);
    var m = c && /\d[\d\/\-]{2,}/.exec(c.text); if (m) r.cr = found(m[0], c.sure);
    var a = labelled(pages, ["النشاط", "الأنشطة", "نوع النشاط", "أغراض الشركة", "الغرض"]);
    if (a && arabic(a.text)) r.act = found(a.text, a.sure);
    return r;
  }

  /* ---------- Who manages the company: the role on the signatory's own line ---------- */
  var ROLES = [["مدير", "مدير"], ["مديرة", "مدير"], ["المدير", "مدير"], ["مالك", "مالك"], ["المالك", "مالك"], ["مالكة", "مالك"], ["شريك", "شريك"], ["الشريك", "شريك"], ["شريكة", "شريك"], ["مفوض", "مفوض"], ["مفوضة", "مفوض"], ["وكيل", "مفوض"], ["الوكيل", "مفوض"], ["وكيلة", "مفوض"]];
  function roleOf(l) { for (var i = 0; i < l.w.length; i++) for (var j = 0; j < ROLES.length; j++) if (key(l.w[i].t).replace(/[^\u0621-\u064A]/g, "") === key(ROLES[j][0])) return ROLES[j][1]; return ""; }
  function management(pages, who) {
    var names = key(who && who.name || "").split(" ").filter(function (t) { return t.length > 2; }), hit = "", any = {};
    pages.forEach(function (p) {
      linesOf(p.words).forEach(function (l) {
        var role = roleOf(l), t = join(l.w);
        if (!role) return;
        any[role] = 1;
        var same = names.filter(function (n) { return l.w.some(function (w) { return like(w.t, n); }); }).length;
        if ((who && who.no && t.replace(/\s/g, "").indexOf(who.no) >= 0) || same >= Math.min(2, names.length || 9)) hit = hit || role;
      });
    });
    var all = Object.keys(any);
    return { role: hit ? found(hit, true) : all.length === 1 ? found(all[0], false) : null };
  }

  /* ---------- pictures ---------- */
  var pdfLib = null;
  function pdfjs() {
    if (!pdfLib) pdfLib = import(url(PDF + "pdf.min.mjs")).then(function (m) { m.GlobalWorkerOptions.workerSrc = url(PDF + "pdf.worker.min.mjs"); return m; }).catch(function (e) { pdfLib = null; throw e; });
    return pdfLib;
  }
  /* PDF pages as canvases. width: pixels across each page */
  function pdfPages(blob, width, max) {
    return Promise.all([pdfjs(), blob.arrayBuffer()]).then(function (a) {
      var task = a[0].getDocument({ data: new Uint8Array(a[1]), isEvalSupported: false, enableXfa: false, wasmUrl: url(PDF + "wasm/") });
      return task.promise.then(function (doc) {
        var out = [], n = Math.min(doc.numPages, max || 20);
        var step = function (i) {
          if (i > n) return task.destroy().then(function () { out.total = doc.numPages; return out; });
          return doc.getPage(i).then(function (pg) {
            var v = pg.getViewport({ scale: 1 }), cv = document.createElement("canvas");
            v = pg.getViewport({ scale: width / v.width });
            cv.width = Math.round(v.width); cv.height = Math.round(v.height);
            var g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height);
            return pg.render({ canvasContext: g, canvas: cv, viewport: v }).promise.then(function () { out.push(cv); return step(i + 1); });
          });
        };
        return step(1);
      });
    });
  }
  function picture(blob, max) {
    return new Promise(function (ok, no) {
      var im = new Image(), u = URL.createObjectURL(blob);
      im.onload = function () {
        var s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), cv = document.createElement("canvas");
        cv.width = Math.max(1, Math.round(im.naturalWidth * s)); cv.height = Math.max(1, Math.round(im.naturalHeight * s));
        var g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(u); ok(cv);
      };
      im.onerror = function () { URL.revokeObjectURL(u); no(new Error("picture")); };
      im.src = u;
    });
  }
  function canvases(blob) { return blob.type === "application/pdf" ? pdfPages(blob, 1800, 4) : picture(blob, 2400).then(function (c) { return [c]; }); }

  /* Small text reads badly: a second look at double size, without the ruling lines of tables. */
  function enlarge(cv) {
    var s = Math.min(2, 3600 / Math.max(cv.width, cv.height)), o = document.createElement("canvas");
    o.width = Math.round(cv.width * s); o.height = Math.round(cv.height * s);
    var g = o.getContext("2d", { willReadFrequently: true }); g.drawImage(cv, 0, 0, o.width, o.height);
    var d = g.getImageData(0, 0, o.width, o.height), p = d.data, w = o.width, h = o.height, N = w * h, ink = new Uint8Array(N), i, n;
    for (i = 0, n = 0; n < N; i += 4, n++) ink[n] = (p[i] * 3 + p[i + 1] * 6 + p[i + 2]) / 10 < 185 ? 1 : 0;
    /* anything joined up that is very wide or very tall and mostly hollow is a frame, a table or the edge of the paper, not text */
    var q = new Int32Array(N), wide = w / 7, tall = h / 24;
    for (var s0 = 0; s0 < N; s0++) {
      if (ink[s0] !== 1) continue;
      var from = 0, to = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; q[to++] = s0; ink[s0] = 2;
      while (from < to) {
        var c = q[from++], x = c % w, y = (c - x) / w;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x > 0 && ink[c - 1] === 1) { ink[c - 1] = 2; q[to++] = c - 1; }
        if (x < w - 1 && ink[c + 1] === 1) { ink[c + 1] = 2; q[to++] = c + 1; }
        if (y > 0 && ink[c - w] === 1) { ink[c - w] = 2; q[to++] = c - w; }
        if (y < h - 1 && ink[c + w] === 1) { ink[c + w] = 2; q[to++] = c + w; }
      }
      if (x1 - x0 > wide || y1 - y0 > tall) for (i = 0; i < to; i++) { n = q[i] * 4; p[n] = p[n + 1] = p[n + 2] = 255; }
    }
    g.putImageData(d, 0, 0);
    return o;
  }

  /* ---------- reading ---------- */
  var worker = null, lib = null;
  function script(src) { return new Promise(function (ok, no) { var s = document.createElement("script"); s.charset = "utf-8"; s.src = src; s.onload = ok; s.onerror = function () { no(new Error("load " + src)); }; document.head.appendChild(s); }); }
  function start() {
    if (!worker) {
      lib = lib || (window.Tesseract ? Promise.resolve() : script(OCR + "tesseract.min.js"));
      worker = lib.then(function () {
        return Tesseract.createWorker(["ara", "eng"], 1, { workerPath: url(OCR + "worker.min.js"), corePath: url(OCR + "core"), langPath: url(OCR + "lang"), workerBlobURL: false, gzip: true, errorHandler: function () { } });
      }).catch(function (e) { worker = null; lib = null; throw e; });
    }
    return worker;
  }
  function stop() { var w = worker; worker = null; if (w) w.then(function (x) { return x.terminate(); }).catch(function () { }); }
  function page(cv) {
    return start().then(function (w) { return w.recognize(cv, { rotateAuto: true }, { text: true, blocks: true }); }).then(function (r) {
      var ws = [];
      (r.data.blocks || []).forEach(function (b) { b.paragraphs.forEach(function (p) { p.lines.forEach(function (l) { l.words.forEach(function (x) { if (x.text.trim()) ws.push({ t: clean(x.text), x0: x.bbox.x0, x1: x.bbox.x1, y0: x.bbox.y0, y1: x.bbox.y1, c: x.confidence }); }); }); }); });
      return { text: r.data.text || "", words: ws };
    });
  }
  function each(list, f) { var out = []; return list.reduce(function (p, x) { return p.then(function () { return f(x); }).then(function (v) { out.push(v); }); }, Promise.resolve()).then(function () { return out; }); }
  function fill(a, b) { Object.keys(b).forEach(function (k) { if (b[k] && (!a[k] || (!a[k].sure && b[k].sure))) a[k] = b[k]; }); return a; }

  /* files: { cid: [blobs], lic: blob, mgt: blob }. Resolves to { cid: {no,sex,nat,name}, lic: {name,cr,act}, mgt: {role} },
     each value { v, sure }. onStep(done, total) counts the documents. */
  function read(files, onStep) {
    var jobs = [], res = {};
    if (files.cid && files.cid.length) jobs.push(function () {
      return each(files.cid, canvases).then(function (l) {
        var cs = [].concat.apply([], l);
        return each(cs, page).then(function (ps) {
          var r = civil(ps);
          if (r.no && r.name && r.sex && r.nat) return r;
          return each(cs.map(enlarge), page).then(function (p2) { return fill(r, civil(p2)); });
        });
      }).then(function (r) { res.cid = r; });
    });
    if (files.lic) jobs.push(function () {
      return canvases(files.lic).then(function (cs) {
        return each(cs, page).then(function (ps) {
          var r = licence(ps);
          if (r.name && r.cr && r.act) return r;
          return each(cs.map(enlarge), page).then(function (p2) { return fill(r, licence(p2)); });
        });
      }).then(function (r) { res.lic = r; });
    });
    if (files.mgt) jobs.push(function () {
      var who = { name: res.cid && res.cid.name && res.cid.name.v, no: res.cid && res.cid.no && res.cid.no.v };
      return canvases(files.mgt).then(function (cs) {
        return each(cs, page).then(function (ps) {
          var r = management(ps, who);
          if (r.role && r.role.sure) return r;
          return each(cs.map(enlarge), page).then(function (p2) { return fill(r, management(p2, who)); });
        });
      }).then(function (r) { res.mgt = r; });
    });
    var n = 0;
    return each(jobs, function (j) { if (onStep) onStep(++n, jobs.length); return j(); }).then(function () { stop(); return res; }, function (e) { stop(); throw e; });
  }

  window.LeasingRead = { read: read, pdfPages: pdfPages, picture: picture, civilValid: civilValid, NAT: NAT, _civil: civil, _licence: licence, _page: page, _canvases: canvases, _enlarge: enlarge };
})();
