/* Shuwaikh Leasing Plan: contracts. Fills the owner's two Word templates and exports Word or PDF, all on the device.
   The templates are private, so the file beside this one (contract-templates-5.bin) is encrypted (AES-GCM);
   its key is a row of the private database. Loaded on first use. */
(function () {
  "use strict";
  var TEMPLATE_FILE = "contract-templates-5.bin", W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  var DOTS = "......................", DOTDATE = "....../....../20....";
  var FEM = { "مالك": "مالكة", "مدير": "مديرة", "شريك": "شريكة", "وكيل": "وكيلة" };

  /* ---------- values ---------- */
  function dmy(iso) { return /^\d{4}-\d\d-\d\d$/.test(iso || "") ? iso.slice(8) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4) : ""; }
  /* one year, last day included: 2027-02-01 -> 2028-01-31 */
  function endOf(iso) {
    if (!dmy(iso)) return "";
    var p = iso.split("-").map(Number), e = new Date(Date.UTC(p[0] + 1, p[1] - 1, p[2]));
    e.setUTCDate(e.getUTCDate() - 1);
    return e.toISOString().slice(0, 10);
  }
  var ONES = ["", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة", "عشرة", "أحد عشر", "اثنا عشر", "ثلاثة عشر", "أربعة عشر", "خمسة عشر", "ستة عشر", "سبعة عشر", "ثمانية عشر", "تسعة عشر"];
  var TENS = ["", "", "عشرون", "ثلاثون", "أربعون", "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"];
  var HUND = ["", "مائة", "مائتان", "ثلاثمائة", "أربعمائة", "خمسمائة", "ستمائة", "سبعمائة", "ثمانمائة", "تسعمائة"];
  function below1000(n) {
    var out = [], r = n % 100;
    if (n >= 100) out.push(HUND[Math.floor(n / 100)]);
    if (r && r < 20) out.push(ONES[r]);
    else if (r) { if (r % 10) out.push(ONES[r % 10]); out.push(TENS[Math.floor(r / 10)]); }
    return out.join(" و");
  }
  function numberWords(n) {
    var out = [], m = Math.floor(n / 1e6), t = Math.floor(n % 1e6 / 1000), r = n % 1000;
    var group = function (k, one, two, few, many, acc) {
      if (!k) return;
      if (k === 1) out.push(one); else if (k === 2) out.push(two);
      else out.push(below1000(k) + " " + (k % 100 >= 3 && k % 100 <= 10 ? few : k % 100 >= 11 ? acc : many));
    };
    group(m, "مليون", "مليونان", "ملايين", "مليون", t || r ? "مليوناً" : "مليون");
    group(t, "ألف", "ألفان", "آلاف", "ألف", r ? "ألفاً" : "ألف");
    if (r) out.push(below1000(r));
    return out.join(" و") || "صفر";
  }
  function moneyWords(v) {
    var f = Math.round(v * 1000), d = Math.floor(f / 1000), r = f % 1000;
    return numberWords(d) + " دينار كويتي" + (r ? " و" + numberWords(r) + " فلس" : "");
  }
  function money(v) { return new Intl.NumberFormat("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(v); }
  function title(sex) { return sex === "f" ? "السيدة" : "السيد"; }
  function role(r, sex) { return sex === "f" ? FEM[r] || r : r; }
  /* "G05" is written 5, "G10" is written 10; a label of another shape is written as it is */
  function shopNo(label) { var m = /^\s*[A-Za-z]+[\s-]*0*(\d+)\s*$/.exec(label || ""); return m ? m[1] : (label || "").trim(); }

  /* 9000 0000 and +965 90000000 are both written 90000000 */
  function phone(v) { var n = String(v || "").replace(/[\s-]/g, ""), m = /^(?:(?:\+|00)965)?(\d{8})$/.exec(n); return m ? m[1] : (v || ""); }
  function party(d) {
    var or = function (v) { return v || DOTS; }, p = d.type === "person", he = p ? (d.sex === "f" ? "ويمثلها" : "ويمثله") : "ويمثلها", s;
    var strong = function (v) { return "\u0001" + or(v) + "\u0002"; }, inBrackets = function (v) { return "\u0001(" + or(v) + ")\u0002"; };
    s = "ثانياً: " + (p ? title(d.sex) : "السادة") + " / " + strong(d.name);
    s += p ? " – الجنسية " + strong(d.nat) + " – بطاقة مدنية رقم " + inBrackets(d.cid) : " – سجل تجاري رقم " + inBrackets(d.cr);
    if (!d.self) s += " – " + he + " في التوقيع " + title(d.ssex) + " / " + strong(d.sname) + (d.ssex === "f" ? " بصفتها " : " بصفته ") + strong(role(d.role, d.ssex));
    return s + " – هاتف " + inBrackets(phone(d.phone)) + " – بريد إلكتروني " + inBrackets(d.email);
  }
  /* c: the contract as issued: { tpl, no, made, start, end, rent, area, d } */
  function values(c) {
    return {
      made: dmy(c.made) || DOTDATE, party: party(c.d), no: c.no || "..........", paci: c.paci || "..................", act: c.d.act || "..................",
      area: c.area == null ? "......" : new Intl.NumberFormat("en-US", { maximumFractionDigits: 3, useGrouping: false }).format(c.area),
      start: dmy(c.start) || DOTDATE, end: dmy(c.end) || DOTDATE,
      rent: c.rent == null ? ".........." : money(c.rent), words: c.rent == null ? ".................... دينار كويتي" : moneyWords(c.rent),
      sign: (c.d.self ? c.d.name : c.d.sname) || DOTS
    };
  }

  /* ---------- templates ---------- */
  var ready = null;
  function load(key) {
    if (!ready) ready = Promise.all([
      fetch(TEMPLATE_FILE).then(function (r) { if (!r.ok) throw new Error("templates " + r.status); return r.arrayBuffer(); }),
      crypto.subtle.importKey("raw", Uint8Array.from(atob(key), function (c) { return c.charCodeAt(0); }), "AES-GCM", false, ["decrypt"])
    ]).then(function (a) {
      return crypto.subtle.decrypt({ name: "AES-GCM", iv: new Uint8Array(a[0], 0, 12) }, a[1], new Uint8Array(a[0], 12));
    }).then(function (b) { return JSON.parse(new TextDecoder().decode(b)); }).catch(function (e) { ready = null; throw e; });
    return ready;
  }
  function xml(s) { return String(s).replace(/[\u0000\u0003-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/\s*\n\s*/g, " ").replace(/[&<>]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]; }); }
  function filled(T, c) {
    var v = values(c);
    return T[c.tpl]["word/document.xml"].replace(/\{\{(\w+)\}\}/g, function (m, k) {
      return xml(v[k]).replace(/\u0001/g, '</w:t></w:r><w:r><w:rPr><w:b/><w:bCs/><w:rtl/></w:rPr><w:t xml:space="preserve">').replace(/\u0002/g, '</w:t></w:r><w:r><w:rPr><w:rtl/></w:rPr><w:t xml:space="preserve">');
    });
  }
  /* Word keeps fonts inside a file with their first 32 bytes mixed with a key (the standard's way) */
  var fonts = {};
  function font(f) {
    if (!fonts[f[0]]) fonts[f[0]] = fetch(f[0]).then(function (r) { if (!r.ok) throw new Error("font " + r.status); return r.arrayBuffer(); }).then(function (b) {
      var u = new Uint8Array(b), h = f[1].replace(/[{}-]/g, ""), key = [];
      for (var i = 15; i >= 0; i--) key.push(parseInt(h.substr(i * 2, 2), 16));
      for (i = 0; i < 32; i++) u[i] ^= key[i % 16];
      return u;
    }).catch(function (e) { delete fonts[f[0]]; throw e; });
    return fonts[f[0]];
  }

  /* ---------- Word: the original file with only the filled parts changed (a .docx is a zip) ---------- */
  var CRC = new Uint32Array(256);
  for (var i = 0; i < 256; i++) { var q = i; for (var k = 0; k < 8; k++) q = q & 1 ? 0xEDB88320 ^ (q >>> 1) : q >>> 1; CRC[i] = q >>> 0; }
  function crc32(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {
    var enc = new TextEncoder(), parts = [], dir = [], off = 0;
    files.forEach(function (f) {
      var nb = enc.encode(f[0]), data = typeof f[1] === "string" ? enc.encode(f[1]) : f[1], crc = crc32(data), h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(12, 0x5c21, true);
      h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nb.length, true);
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(14, 0x5c21, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nb.length, true); c.setUint32(42, off, true);
      parts.push(new Uint8Array(h.buffer), nb, data); dir.push(new Uint8Array(c.buffer), nb);
      off += 30 + nb.length + data.length;
    });
    var size = dir.reduce(function (n, x) { return n + x.length; }, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(dir, new Uint8Array(e.buffer)), { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
  }
  function word(c, key) {
    return load(key).then(function (T) {
      var names = Object.keys(T.fonts);
      return Promise.all(names.map(function (n) { return font(T.fonts[n]); })).then(function (fs) {
        return zip(T.order.map(function (n) { return [n, n === "word/document.xml" ? filled(T, c) : (n in T.common ? T.common[n] : T[c.tpl][n])]; }).concat(names.map(function (n, i) { return [n, fs[i]]; })));
      });
    });
  }

  /* ---------- The same document as a page: for the preview and for the PDF ---------- */
  function escape(s) { return s.replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function html(T, c, mark) {
    var v = values(c), D = T.doc[c.tpl];
    var one = function (s) {
      return s.split(/(\{\{\w+\}\})/).map(function (t) {
        var m = /^\{\{(\w+)\}\}$/.exec(t);
        if (!m) return escape(t);
        /* e-mail addresses and numbers keep their own direction inside the Arabic line */
        var h = String(v[m[1]]).split(/([A-Za-z0-9][A-Za-z0-9@._+\-\/,&']*[A-Za-z0-9]|[A-Za-z0-9])/).map(function (x, i) { return i % 2 ? '<bdi dir="ltr">' + escape(x) + "</bdi>" : escape(x); }).join("").replace(/\u0001/g, "<b>").replace(/\u0002/g, "</b>");
        return mark ? "<mark>" + h + "</mark>" : h;
      }).join("");
    };
    var runs = function (r) { return r.map(function (x) { return x[1] ? "<b>" + one(x[0]) + "</b>" : one(x[0]); }).join(""); };
    var p = function (cls, h) { return '<p class="' + cls + '">' + h + "</p>"; };
    var side = function (s) {
      var m = /^(.*?: )(.*)$/.exec(s[1]);
      return '<div><p class="who">' + escape(s[0]) + "</p><p>" + escape(m[1]) + "<b>" + one(m[2]) + "</b></p><p>" + escape(s[2]) + '</p><div class="box"></div><p>' + escape(s[3]) + "</p></div>";
    };
    var cl = D.clauses.map(function (r, i) { return p("cl", '<span class="num">' + (i + 1) + ".</span>" + runs(r)); });
    return '<p class="ttl">' + escape(D.title) + "</p>" + p("in", runs(D.intro)) +
      '<div class="party"><div class="role">' + escape(D.p1[0]) + "</div><p>" + runs(D.p1[1]) + '</p></div><div class="party two"><div class="role">' + escape(D.p2[0]) + "</div><p>" + runs(D.p2[1]) + "</p></div>" +
      p("ag", runs(D.agree)) + p("pre", escape(D.pre)) + p("bd", runs(D.body)) + cl.slice(0, -2).join("") +
      '<div class="end">' + cl.slice(-2).join("") + '<div class="sign">' + side(D.sign[0]) + side(D.sign[1]) + "</div></div>";
  }
  /* sizes in em of the text size, so the preview can be a little smaller on a phone */
  /* (the space has its own face so that each word is shaped alone, the same way on the page and on the canvas) */
  var CSS = "@font-face{font-family:LeaseText;font-weight:400;src:url(vendor/cairo-3.130/Cairo-Regular.ttf);unicode-range:U+21-10FFFF}@font-face{font-family:LeaseSpace;src:url(vendor/cairo-3.130/Cairo-Regular.ttf);unicode-range:U+20}@font-face{font-family:LeaseText;font-weight:700;src:url(vendor/cairo-3.130/Cairo-Bold.ttf);unicode-range:U+21-10FFFF}" +
    ".lc{direction:rtl;text-align:right;color:#111;font-family:LeaseText,LeaseSpace,'Geeza Pro',serif;font-size:15.33px;line-height:1.78}.lc p{margin:0}.lc b{font-weight:700}" +
    ".lc .ttl{font-size:1.93em;font-weight:700;line-height:1.35;text-align:center;padding-bottom:.28em;border-bottom:4px double #111;margin-bottom:.5em}.lc .in{margin-bottom:.55em}" +
    ".lc .party{display:grid;grid-template-columns:6.5em minmax(0,1fr);border:1px solid #111}.lc .party.two{border-top:0}.lc .role{display:flex;align-items:center;justify-content:center;border-left:1px solid #111;font-weight:700}.lc .party>p{padding:.35em .75em;overflow-wrap:anywhere}" +
    ".lc .ag{padding-top:.8em}.lc .pre{font-size:1.29em;font-weight:700;text-align:center;line-height:1.5;padding-top:.25em}.lc .bd,.lc .cl{text-align:justify}.lc .cl{position:relative;padding-top:.4em;padding-right:2.6em}.lc .num{position:absolute;right:0;top:.4em;font-weight:700}" +
    ".lc .sign{display:grid;grid-template-columns:1fr 1fr;gap:2.4em;padding-top:1.5em}.lc .sign>div{border:1px solid #111;text-align:center;padding-bottom:.45em;min-width:0}.lc .who{font-size:1.14em;font-weight:700;border-bottom:1px solid #111;margin-bottom:.35em}" +
    ".lc .box{width:86%;height:6em;box-sizing:border-box;border:1px dotted #555;margin:.2em auto .5em}.lc mark{background:#d8e6fa;color:#111;border-radius:3px}";
  function css() { if (document.getElementById("lc-css")) return; var s = document.createElement("style"); s.id = "lc-css"; s.textContent = CSS; document.head.appendChild(s); }

  function preview(c, key, el) {
    return load(key).then(function (T) { css(); el.innerHTML = '<div class="lc">' + html(T, c, true) + "</div>"; });
  }

  /* The page as the browser laid it out: every word with its place, and every ruled line. Drawn again on a canvas,
     page by page, whole words at a time, so the letters keep their joined shapes. */
  function layout(root) {
    var o = root.getBoundingClientRect(), words = [], rules = [], spots = [], end = o.height;
    var walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), r = document.createRange(), n;
    while ((n = walk.nextNode())) {
      var cs = getComputedStyle(n.parentElement), size = parseFloat(cs.fontSize), re = /\S+/g, m;
      while ((m = re.exec(n.data))) {
        r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
        var q = r.getClientRects();
        /* a long word can be broken over two lines (an e-mail address): then letter by letter */
        if (q.length > 1 && Math.abs(q[q.length - 1].top - q[0].top) > 4) {
          for (var i = 0; i < m[0].length; i++) { r.setStart(n, m.index + i); r.setEnd(n, m.index + i + 1); add(m[0][i], r.getBoundingClientRect(), cs, size); }
        } else add(m[0], r.getBoundingClientRect(), cs, size);
      }
    }
    function add(t, b, cs, size) { words.push({ t: t, l: b.left - o.left, r: b.right - o.left, m: (b.top + b.bottom) / 2 - o.top, s: size, w: Number(cs.fontWeight) >= 600 ? 700 : 400, d: cs.direction }); }
    var line = function (x0, y0, x1, y1, w, dash) { rules.push([x0, y0, x1, y1, w, dash]); };
    root.querySelectorAll(".ttl,.party,.role,.sign>div,.who,.box").forEach(function (e) {
      var b = e.getBoundingClientRect(), x0 = b.left - o.left, x1 = b.right - o.left, y0 = b.top - o.top, y1 = b.bottom - o.top, c = e.className;
      if (c === "ttl") { line(x0, y1 - 3.4, x1, y1 - 3.4, 1.1); line(x0, y1 - .6, x1, y1 - .6, 1.1); return; }
      if (c === "role") { line(x0 + .5, y0, x0 + .5, y1, 1); return; }
      if (c === "who") { line(x0, y1 - .5, x1, y1 - .5, 1); return; }
      var d = c === "box" ? [1.2, 2.6] : null;
      if (c !== "party two") line(x0, y0 + .5, x1, y0 + .5, 1, d);
      line(x0, y1 - .5, x1, y1 - .5, 1, d); line(x0 + .5, y0, x0 + .5, y1, 1, d); line(x1 - .5, y0, x1 - .5, y1, 1, d);
    });
    /* where a page may end: between clauses, or inside one with at least two lines on each side; never before the
       first clause's introduction and never inside the last block (the closing clauses with the signatures) */
    Array.prototype.forEach.call(root.children, function (el) {
      var b = el.getBoundingClientRect(), y0 = b.top - o.top, y1 = b.bottom - o.top;
      if (!/^(bd|cl|end)$/.test(el.className)) return;
      if (el.className !== "end") {
        var lh = parseFloat(getComputedStyle(el).lineHeight), pad = parseFloat(getComputedStyle(el).paddingTop), k = Math.round((y1 - y0 - pad) / lh);
        for (var i = 2; i <= k - 2; i++) spots.push(y0 + pad + i * lh);
      }
      spots.push(y1);
    });
    return { words: words, rules: rules, spots: spots, end: end };
  }
  function pages(L, H) {
    var cuts = [0], from = 0;
    while (L.end - from > H) {
      var best = null;
      L.spots.forEach(function (y) { if (y > from + 1 && y - from <= H) best = y; });
      cuts.push(from = best == null ? from + H : best);
    }
    cuts.push(L.end);
    return cuts;
  }
  function draw(L, y0, y1, foot) {
    var k = 3, cv = document.createElement("canvas"), g, X = 72, Y = 57;
    cv.width = 794 * k; cv.height = 1123 * k;
    g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); g.scale(k, k);
    g.fillStyle = g.strokeStyle = "#111"; g.textBaseline = "alphabetic";
    var put = function (t, x, mid, size, weight, dir, align, wide) {
      g.font = weight + " " + size + "px LeaseText"; g.direction = dir; g.textAlign = align;
      var y = mid + size * (1.303 - .571) / 2, own = wide && !/[\u0621-\u064A]/.test(t) ? g.measureText(t).width : 0;      /* the font's own height above and below the line */
      /* dots and digits take the width the page gave them */
      if (own && Math.abs(own - wide) > .3) { g.save(); g.translate(x, y); g.scale(wide / own, 1); g.fillText(t, 0, 0); g.restore(); } else g.fillText(t, x, y);
    };
    L.words.forEach(function (w) { if (w.m > y0 && w.m < y1) { put(w.t, X + (w.d === "rtl" ? w.r : w.l), Y + w.m - y0, w.s, w.w, w.d, w.d === "rtl" ? "right" : "left", w.r - w.l); } });
    L.rules.forEach(function (r) {
      if ((r[1] + r[3]) / 2 < y0 || (r[1] + r[3]) / 2 > y1) return;
      g.lineWidth = r[4]; g.setLineDash(r[5] || []); g.beginPath(); g.moveTo(X + r[0], Y + r[1] - y0); g.lineTo(X + r[2], Y + r[3] - y0); g.stroke();
    });
    put(foot, 397, 1123 - 36, 12, 400, "rtl", "center");
    return cv;
  }
  function pdf(c, key, name, progress) {
    var host;
    css();
    return Promise.all([load(key), document.fonts.load("400 18px LeaseText", "عقد 1"), document.fonts.load("700 18px LeaseText", "عقد 1"), document.fonts.load("400 18px LeaseSpace", " ")]).then(function (a) {
      if (!a[1].length || !a[2].length) throw new Error("font");
      host = document.createElement("div");
      host.style.cssText = "position:absolute;left:-12000px;top:0;width:650px;background:#fff";
      host.innerHTML = '<div class="lc">' + html(a[0], c, false) + "</div>";
      document.body.appendChild(host);
      var L = layout(host.firstChild), cuts = pages(L, 1000), n = cuts.length - 1, jpgs = [];
      host.remove(); host = null;
      var step = function (i) {
        if (i === n) return jpgs;
        if (progress) progress(i + 1, n);
        return new Promise(function (ok) { setTimeout(ok, 0); }).then(function () {
          var cv = draw(L, cuts[i], cuts[i + 1], "صفحة " + (i + 1) + " من " + n), w = cv.width, h = cv.height, url = cv.toDataURL("image/jpeg", 0.88);
          cv.width = cv.height = 0;
          var bin = atob(url.slice(url.indexOf(",") + 1)), b = new Uint8Array(bin.length); for (var k = 0; k < bin.length; k++) b[k] = bin.charCodeAt(k);
          jpgs.push({ b: b, w: w, h: h });
          return step(i + 1);
        });
      };
      return step(0);
    }).then(function (j) { return fromJpegs(j, name); }, function (e) { if (host) host.remove(); throw e; });
  }
  /* a minimal PDF: one full-page picture per A4 page */
  function fromJpegs(imgs, name) {
    var enc = new TextEncoder(), chunks = [], offs = [], len = 0, n = imgs.length;
    var put = function (x) { var b = typeof x === "string" ? enc.encode(x) : x; chunks.push(b); len += b.length; };
    var obj = function (i, body) { offs[i] = len; put(i + " 0 obj\n"); [].concat(body).forEach(put); put("\nendobj\n"); };
    var hex = "FEFF"; for (var i = 0; i < name.length; i++) hex += name.charCodeAt(i).toString(16).toUpperCase().padStart(4, "0");
    put("%PDF-1.4\n"); put(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));
    obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
    obj(2, "<< /Type /Pages /Kids [" + imgs.map(function (_, i) { return 3 + i * 3 + " 0 R"; }).join(" ") + "] /Count " + n + " >>");
    imgs.forEach(function (im, i) {
      var p = 3 + i * 3, s = "q 595.28 0 0 841.89 0 0 cm /Im0 Do Q";
      obj(p, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 " + (p + 1) + " 0 R >> /ProcSet [/PDF /ImageC] >> /Contents " + (p + 2) + " 0 R >>");
      obj(p + 1, ["<< /Type /XObject /Subtype /Image /Width " + im.w + " /Height " + im.h + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + im.b.length + " >>\nstream\n", im.b, "\nendstream"]);
      obj(p + 2, "<< /Length " + s.length + " >>\nstream\n" + s + "\nendstream");
    });
    var info = 3 + n * 3; obj(info, "<< /Title <" + hex + "> >>");
    var xref = len, x = "xref\n0 " + (info + 1) + "\n0000000000 65535 f \n";
    for (i = 1; i <= info; i++) x += String(offs[i]).padStart(10, "0") + " 00000 n \n";
    put(x + "trailer\n<< /Size " + (info + 1) + " /Root 1 0 R /Info " + info + " 0 R >>\nstartxref\n" + xref + "\n%%EOF\n");
    return new Blob(chunks, { type: "application/pdf" });
  }

  window.LeasingContract = { dmy: dmy, endOf: endOf, moneyWords: moneyWords, money: money, title: title, role: role, shopNo: shopNo, party: party, phone: phone, values: values, word: word, pdf: pdf, preview: preview };
})();
