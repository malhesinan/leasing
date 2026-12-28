/* Shuwaikh Leasing Plan: tenant documents, contracts and the archive. Screens only: the contract itself is made in
   leasing-contract.js and documents are read in leasing-read.js, both loaded on first use.
   Documents are kept in the private table leasing_files (one row per file); the tenant's details list them (docs).
   A contract is kept as it was issued: a row of kind "contracts" with every value it was made from. What happens to it later is
   beside those values: stage (sent | signed), sentAt, signed (the day), file (the signed copy, in leasing_files). */
window.LeasingExtra = function (A) {
  "use strict";
  var FILES = "leasing_files", CKIND = "contracts";
  var esc = A.esc, state = A.state, S = A.S;
  var $ = function (q) { return document.querySelector(q); };
  var lt = function (s) { return '<bdi dir="ltr">' + esc(s) + "</bdi>"; };
  var SLOT = { cid: ["البطاقة المدنية، الوجهان", "Civil ID"], cidf: ["الوجه الأمامي", "Civil ID front"], cidb: ["الوجه الخلفي", "Civil ID back"], lic: ["الرخصة التجارية", "Commercial licence"], mgt: ["مستند الإدارة", "Management"], sig: ["العقد الموقّع", "Signed contract"] };
  var Rent = A.rent;
  var CARD = '<svg width="30" height="22" viewBox="0 0 30 22" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="1" y="1" width="28" height="20" rx="3"/><circle cx="9" cy="9" r="3"/><path d="M4.5 17c1-3 8-3 9 0M18 8h7M18 13h7"/></svg>';
  var PAPER = '<svg width="22" height="26" viewBox="0 0 22 26" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 2h12l6 6v16H2z"/><path d="M14 2v6h6"/></svg>';
  var newId = A.newId, dmy = function (iso) { return iso ? lt(iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4)) : ""; };

  /* ---------- sheets ---------- */
  var stack = [];
  function open(id, ar, html, onClose) {
    html = html.replace(/(<p class="err"[^>]*>[^<]*<\/p>)?(<div class="big">(?:(?!<\/?div).)*<\/div>)$/, '<div class="stick">$1$2</div>');      /* the last buttons stay in view */
    var el = document.getElementById(id), again = !!el, top = again ? el.firstChild.scrollTop : 0;
    if (!el) { el = document.createElement("div"); el.className = "scrim lx"; el.id = id; el.style.zIndex = 44 + stack.length; $("#app").appendChild(el); stack.push({ id: id, close: onClose, focus: document.activeElement }); }
    el.innerHTML = '<div class="sheet' + (ar ? ' ar" dir="rtl" lang="ar"' : '"') + ' role="dialog" aria-modal="true" aria-labelledby="' + id + '-t">' + html + "</div>";
    $("#toast").classList.add("up");
    if (again) el.firstChild.scrollTop = top; else $("#" + id + "-t").focus();
    return el;
  }
  function close(id) {
    var i = stack.findIndex(function (s) { return s.id === id; });
    if (i < 0) return;
    while (stack.length > i) {
      var s = stack.pop(), el = document.getElementById(s.id);
      if (el) el.remove();
      if (s.close) s.close();
      if (s.focus && document.contains(s.focus)) { try { s.focus.focus(); } catch (e) { /* ignore */ } }
    }
  }
  function shut() { while (stack.length) close(stack[0].id); }
  function isOpen(id) { return stack.some(function (s) { return s.id === id; }); }
  function head(id, t, sub, ar) { return '<div class="sheet-head"><div><h2 id="' + id + '-t" tabindex="-1">' + t + "</h2><p>" + sub + '</p></div><button type="button" class="x" data-lx="close" aria-label="' + (ar ? "إغلاق" : "Close") + '">×</button></div>'; }
  function btn(act, t, cls, more) { return '<button type="button" class="btn ' + (cls || "") + '" data-lx="' + act + '"' + (more || "") + ">" + t + "</button>"; }
  function place(id) { return A.GEO[id].floor === "basement" ? "السرداب" : "المحل " + lt(state.units[id].label) + "، الدور الأرضي"; }
  function offline(e) { console.error(e); return navigator.onLine === false; }
  /* a delete needs two taps */
  function armed(b, text) {
    if (b.dataset.armed) return true;
    var was = b.innerHTML; b.dataset.armed = "1"; b.textContent = text;
    setTimeout(function () { if (document.contains(b)) { b.dataset.armed = ""; b.innerHTML = was; } }, 4000);
    return false;
  }
  function script(src, name) {
    return window[name] ? Promise.resolve() : new Promise(function (ok, no) { var s = document.createElement("script"); s.charset = "utf-8"; s.src = src + "?v=" + A.VERSION; s.onload = ok; s.onerror = function () { s.remove(); no(new Error("load " + src)); }; document.head.appendChild(s); });
  }
  var contractTool = function () { return script("leasing-contract.js", "LeasingContract").then(function () { if (!S.key) throw new Error("no contract key"); }); };
  var readTool = function () { return script("leasing-read.js", "LeasingRead"); };
  function saveBlob(blob, name) { var u = URL.createObjectURL(blob), a = document.createElement("a"); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000); }
  function fileName(s) { return s.replace(/[^\p{L}\p{N} ._()-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 90); }

  /* ---------- files ---------- */
  var cache = {};
  function toBase64(blob) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(String(r.result).split(",")[1] || ""); }; r.onerror = no; r.readAsDataURL(blob); }); }
  function getFile(doc) {
    if (cache[doc.id]) return Promise.resolve(cache[doc.id]);
    return S.sb.from(FILES).select("mime,data").eq("user_id", S.uid).eq("id", doc.id).then(function (r) {
      if (r.error) throw r.error;
      if (!r.data || !r.data[0]) throw new Error("file not found");
      var bin = atob(r.data[0].data), b = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
      return cache[doc.id] = new Blob([b], { type: r.data[0].mime });
    });
  }
  function dropFiles(ids) {
    if (!ids.length) return Promise.resolve();
    ids.forEach(function (i) { delete cache[i]; });
    return S.sb.from(FILES).delete().eq("user_id", S.uid).in("id", ids).then(function (r) { if (r.error) throw r.error; });
  }
  function dropContracts(ids) {
    if (!ids.length) return Promise.resolve();
    var fs = ids.map(function (i) { return state.contracts[i] && state.contracts[i].file; }).filter(Boolean).map(function (f) { return f.id; });
    return dropFiles(fs).then(function () { return S.sb.from(A.TBL).delete().eq("user_id", S.uid).eq("kind", CKIND).in("id", ids); }).then(function (r) { if (r.error) throw r.error; ids.forEach(function (i) { delete state.contracts[i]; }); });
  }
  function docsOf(d) { return d && d.docs || []; }
  function docIn(d, slot) { return docsOf(d).find(function (x) { return x.slot === slot; }); }
  function hasCivil(d) { return !!(docIn(d, "cid") || (docIn(d, "cidf") && docIn(d, "cidb"))); }
  /* what is still to be uploaded: [Arabic, English, slot] */
  function docsMissing(d, type) {
    var out = [];
    if (!hasCivil(d)) out.push(["البطاقة المدنية", "Civil ID"]);
    if (type !== "person" && !docIn(d, "lic")) out.push(["الرخصة التجارية", "commercial licence"]);
    return out;
  }

  /* ---------- documents of the open unit ---------- */
  var D = null;      /* { id, type, mode, slot, busy, note, err } */
  function openDocs(id) {
    var d = state.tenants[id].cur;
    D = { id: id, type: d ? d.type : "person", mode: docIn(d, "cidf") || docIn(d, "cidb") ? "two" : "one", slot: "", busy: "", err: "" };
    drawDocs();
  }
  function fixedType(d) { return !!d && A.TEXTS.some(function (k) { return d[k]; }); }
  function docRow(d, slot, icon, sub, optional) {
    var x = docIn(d, slot), t = SLOT[slot][0], busy = D.busy === slot;
    if (x) return '<div class="lx-doc">' + icon + '<div><b>' + t + '</b><span class="ok">تم الحفظ' + (x.mime === "application/pdf" ? "، ملف PDF" : "") + "</span></div>" + btn("view", "عرض", "", ' data-doc="' + x.id + '" data-unit="' + D.id + '" data-ar="1"') + "</div>";
    return '<button type="button" class="lx-doc add" data-lx="pick" data-slot="' + slot + '"' + (D.busy ? " disabled" : "") + ">" + icon + "<div><b>" + t + (optional ? "، اختياري" : "") + "</b><span>" + (busy ? "جارٍ الحفظ…" : sub) + "</span></div><em>" + (busy ? "" : "إضافة") + "</em></button>";
  }
  function seg(name, opts, sel, label, off) {
    return '<div class="seg n' + opts.length + '" role="group" aria-label="' + label + '">' + opts.map(function (o) { return '<button type="button" data-lx="' + name + '" data-v="' + o[0] + '" aria-pressed="' + (o[0] === sel) + '"' + (off ? " disabled" : "") + ">" + o[1] + "</button>"; }).join("") + "</div>";
  }
  function drawDocs() {
    var d = state.tenants[D.id].cur, person = D.type === "person", any = docsOf(d).length, h;
    h = head("lx-docs", "مستندات المستأجر", place(D.id), 1);
    h += fixedType(d) ? '<p class="sheet-sub">صفة المستأجر: <b>' + A.TYPES[D.type] + "</b>. تتغير من بيانات المستأجر.</p>" : seg("type", Object.keys(A.TYPES).map(function (k) { return [k, A.TYPES[k]]; }), D.type, "صفة المستأجر", !!D.busy);
    h += "<h3>" + (person ? "البطاقة المدنية" : "البطاقة المدنية للمفوض بالتوقيع") + "</h3>" + seg("mode", [["one", "ملف واحد للوجهين"], ["two", "كل وجه على حدة"]], D.mode, "طريقة إضافة البطاقة", !!D.busy);
    var showOne = D.mode === "one" || docIn(d, "cid"), showTwo = D.mode === "two";
    if (showOne) h += docRow(d, "cid", CARD, "ملف PDF أو صورة تجمع الوجهين");
    ["cidf", "cidb"].forEach(function (s) { if (showTwo || docIn(d, s)) h += docRow(d, s, CARD, "صورة أو ملف PDF"); });
    if (!person || docIn(d, "lic") || docIn(d, "mgt")) h += "<h3>المستندات الرسمية للشركة</h3>" + docRow(d, "lic", PAPER, "فيها الاسم الرسمي ورقم السجل والنشاط") + docRow(d, "mgt", PAPER, "يبيّن مدير الشركة أو المفوض", 1);
    h += '<p class="hint">المستندات خاصة بك، ولا تُفتح إلا من أجهزتك الموثوقة.</p><p class="err" role="alert"' + (D.err ? "" : " hidden") + ">" + esc(D.err) + "</p>";
    if (!any && !fixedType(d) && sources(D.id).length) h += btn("copyfrom", "نسخ بيانات مستأجر من وحدة أخرى", "dash", D.busy ? " disabled" : "");
    if (D.note) h += '<p class="tv-note past" role="status">' + esc(D.note) + "</p>";
    h += '<div class="big col">' + (any ? btn("read", D.busy === "read" ? "جارٍ القراءة…" : "قراءة البيانات من المستندات", "primary", D.busy ? " disabled" : "") : "") +
      btn("details", fixedType(d) ? "بيانات المستأجر" : "إدخال البيانات يدوياً", "", D.busy ? " disabled" : "") + "</div>";
    open("lx-docs", 1, h, function () { D = null; A.back(); });
  }
  /* the same tenant in a second unit: [unit, details] of every other tenant, current ones first */
  function sources(id) {
    var a = [], b = [];
    A.byNumber().forEach(function (k) { var t = state.tenants[k]; if (k !== id && t.cur && t.cur.name) a.push([k, t.cur, 0]); t.past.forEach(function (e) { if (e.d.name) b.push([k, e.d, 1]); }); });
    return a.concat(b);
  }
  function drawCopy(id) {
    open("lx-copy", 1, head("lx-copy", "نسخ بيانات مستأجر", "إلى " + place(id), 1) + '<p class="sheet-sub">تُنسخ البيانات والمستندات. اكتب تاريخ بداية العقد لهذه الوحدة بعدها.</p><div class="lx-list">' + sources(id).map(function (x, i) {
      return '<button type="button" class="lx-doc add solid" data-lx="copythis" data-i="' + i + '"><div><b>' + esc(x[1].name) + "</b><span>" + place(x[0]) + (x[2] ? "، من الأرشيف" : "") + "، " + (docsOf(x[1]).length ? "مع المستندات" : "بدون مستندات") + "</span></div><em>نسخ</em></button>";
    }).join("") + '</div><p class="err" role="alert" hidden></p>');
  }
  function copyFrom(id, i, b) {
    var d = sources(id)[i][1], made = [];
    b.disabled = true; b.querySelector("em").textContent = "جارٍ النسخ…";
    docsOf(d).reduce(function (q, doc) {
      return q.then(function () { return S.sb.from(FILES).select("mime,data").eq("user_id", S.uid).eq("id", doc.id); }).then(function (r) {
        if (r.error) throw r.error;
        if (!r.data || !r.data[0]) throw new Error("file not found");
        var row = Object.assign({}, doc, { id: newId("f"), at: new Date().toISOString() });
        return S.sb.from(FILES).insert({ user_id: S.uid, id: row.id, mime: r.data[0].mime, size: row.size, data: r.data[0].data }).then(function (w) { if (w.error) throw w.error; made.push(row); });
      });
    }, Promise.resolve()).then(function () { return A.saveDetails(id, Object.assign({}, d, { tid: "", date: "", docs: made })); })
      .then(function () { shut(); A.openForm(); A.toast("تم نسخ البيانات"); })
      .catch(function (e) { dropFiles(made.map(function (x) { return x.id; })).catch(function () { }); b.disabled = false; b.querySelector("em").textContent = "نسخ"; var m = $("#lx-copy .err"); if (m) { m.textContent = offline(e) ? "لا يوجد اتصال بالإنترنت. لم يُنسخ شيء." : "تعذّر النسخ. حاول مرة أخرى."; m.hidden = false; } });
  }
  var picker = document.createElement("input");
  picker.type = "file"; picker.accept = "image/*,application/pdf"; picker.hidden = true; picker.id = "lx-file";
  $("#app").appendChild(picker);
  picker.addEventListener("change", function () { var f = picker.files[0]; picker.value = ""; if (!f) return; if (G) signedFile(f); else if (D) upload(f); });

  function shrink(file) {
    if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
      if (file.size > 6e6) return Promise.reject({ ar: "الملف أكبر من 6 ميغابايت. صغّره أو أضفه كصورة." });
      return Promise.resolve(new Blob([file], { type: "application/pdf" }));
    }
    return readTool().then(function () { return LeasingRead.picture(file, 2400); }).then(function (cv) {
      return new Promise(function (ok) { cv.toBlob(ok, "image/jpeg", 0.85); });
    }, function () { throw { ar: "تعذّر فتح هذا الملف. أضفه كصورة أو كملف PDF." }; });
  }
  function upload(file) {
    var me = D, slot = D.slot, id = D.id, row = null, old = docIn(state.tenants[id].cur, slot);
    D.busy = slot; D.err = ""; D.note = ""; drawDocs();
    shrink(file).then(function (blob) {
      row = { id: newId("f"), slot: slot, mime: blob.type, size: blob.size, at: new Date().toISOString() };
      return toBase64(blob).then(function (b64) {
        return S.sb.from(FILES).insert({ user_id: S.uid, id: row.id, mime: row.mime, size: row.size, data: b64 });
      }).then(function (r) {
        if (r.error) throw r.error;
        cache[row.id] = blob;
        var cur = state.tenants[id].cur, d = Object.assign({}, cur || { type: me.type, self: true });
        if (!fixedType(cur)) { d.type = me.type; d.self = me.type === "person"; }
        d.docs = docsOf(cur).filter(function (x) { return x.slot !== slot; }).concat([row]);
        return A.saveDetails(id, d).catch(function (e) { dropFiles([row.id]).catch(function () { }); throw e; });
      });
    }).then(function () {
      if (old) dropFiles([old.id]).catch(function (e) { console.error(e); });
      me.busy = "";
      if (D === me) drawDocs();
      A.toast("تم حفظ المستند");
    }).catch(function (e) {
      me.busy = ""; me.err = e && e.ar || (offline(e) ? "لا يوجد اتصال بالإنترنت. لم يُحفظ المستند." : "تعذّر حفظ المستند. حاول مرة أخرى.");
      if (D === me) drawDocs();
    });
  }

  /* ---------- viewing one document ---------- */
  var V = null;
  function view(id, doc, ar, past) {
    V = { id: id, doc: doc, ar: ar, past: past };
    var t = SLOT[doc.slot][ar ? 0 : 1];
    open("lx-view", ar, head("lx-view", t, ar ? place(id) : esc(state.units[id].label) + ", added " + A.fmtDate(doc.at), ar) +
      '<div class="lx-pages" aria-live="polite"><p class="sheet-sub">' + (ar ? "جارٍ الفتح…" : "Opening…") + "</p></div>" +
      '<div class="big">' + btn("get", ar ? "تنزيل" : "Download", "primary") + (past ? "" : btn("swap", ar ? "استبدال" : "Replace") + btn("deldoc", ar ? "حذف" : "Delete", "danger")) + "</div>", function () { V = null; });
    var me = V, box = $("#lx-view .lx-pages");
    getFile(doc).then(function (b) {
      return readTool().then(function () { return b.type === "application/pdf" ? LeasingRead.pdfPages(b, Math.min(1600, Math.round(box.clientWidth * (window.devicePixelRatio || 1)) || 900), 20) : LeasingRead.picture(b, 2400).then(function (c) { return [c]; }); });
    }).then(function (cs) {
      if (V !== me) return;
      box.innerHTML = "";
      cs.forEach(function (c, i) { c.setAttribute("role", "img"); c.setAttribute("aria-label", t + " " + (i + 1)); box.appendChild(c); });
      if (cs.total > cs.length) box.insertAdjacentHTML("beforeend", '<p class="sheet-sub">' + (ar ? "تظهر أول " + cs.length + " صفحة. نزّل الملف لرؤية الباقي." : "Showing the first " + cs.length + " pages. Download the file to see the rest.") + "</p>");
    }).catch(function (e) { var off = offline(e); if (V === me) box.innerHTML = '<p class="err">' + (ar ? (off ? "لا يوجد اتصال بالإنترنت." : "تعذّر فتح المستند.") : off ? "No internet connection." : "Couldn't open this document.") + "</p>"; });
  }
  function deleteDoc() {
    var me = V, cur = state.tenants[V.id].cur, d = Object.assign({}, cur);
    d.docs = docsOf(cur).filter(function (x) { return x.id !== me.doc.id; });
    return A.saveDetails(me.id, d).then(function () {
      dropFiles([me.doc.id]).catch(function (e) { console.error(e); });
      close("lx-view");
      if (D) drawDocs();
      if (isOpen("lx-lib")) drawLib();
      A.toast(me.ar ? "تم حذف المستند" : "Document deleted");
    });
  }

  /* ---------- reading ---------- */
  var R = null;
  function read() {
    var me = D, d = state.tenants[D.id].cur, civ = docsOf(d).filter(function (x) { return /^cid/.test(x.slot); }), person = D.type === "person", lic = !person && docIn(d, "lic"), mgt = !person && docIn(d, "mgt");
    if (!civ.length && !lic && !mgt) return;
    D.busy = "read"; D.err = ""; D.note = "تتم القراءة على جهازك. أول مرة تُحمَّل أداة القراءة، نحو 10 ميغابايت."; drawDocs();
    var files = {};
    readTool().then(function () {
      return Promise.all([Promise.all(civ.map(getFile)), lic && getFile(lic), mgt && getFile(mgt)]);
    }).then(function (f) {
      files = { cid: f[0], lic: f[1] || null, mgt: f[2] || null };
      return LeasingRead.read(files, function (i, n) { var b = $('#lx-docs [data-lx="read"]'); if (b) b.textContent = "جارٍ القراءة، " + i + " من " + n + "…"; });
    }).then(function (r) {
      me.busy = ""; me.note = "";
      if (D !== me) return;
      drawDocs();
      review(me.id, me.type, r);
    }).catch(function (e) {
      me.busy = ""; me.note = ""; me.err = offline(e) ? "لا يوجد اتصال بالإنترنت. يلزم الاتصال أول مرة لتحميل أداة القراءة." : "تعذّرت القراءة. حاول مرة أخرى أو أدخل البيانات يدوياً.";
      if (D === me) drawDocs();
    });
  }
  var ROLES = ["مالك", "مدير", "شريك", "وكيل"], ROLESF = ["مالكة", "مديرة", "شريكة", "وكيلة"];
  function review(id, type, r) {
    var cur = state.tenants[id].cur || {}, person = type === "person", c = r.cid || {}, l = r.lic || {}, m = r.mgt || {};
    var CID = "من البطاقة المدنية", LIC = "من الرخصة التجارية";
    /* [field, label, what was read, source, left to right] */
    var f = person ? [["name", "الاسم الكامل", c.name, CID], ["cid", "الرقم المدني", c.no, CID, 1], ["nat", "الجنسية", c.nat, CID]]
      : [["name", type === "firm" ? "اسم المؤسسة" : "اسم الشركة", l.name, LIC], ["cr", "رقم السجل التجاري", l.cr, LIC, 1], ["act", "النشاط", l.act, LIC], ["sname", "اسم المفوض بالتوقيع", c.name, CID], ["sid", "الرقم المدني للمفوض", c.no, CID, 1]];
    var sexKey = person ? "sex" : "ssex", role = m.role ? m.role.v : cur.role || "";
    R = { id: id, type: type, sexKey: sexKey, sex: c.sex ? c.sex.v : cur[sexKey] || "m", role: role, keys: f.map(function (x) { return x[0]; }) };
    var one = function (x) {
      var got = x[2], old = cur[x[0]] || "", v = got ? got.v : old, note = !got ? (old ? "لم تُقرأ من المستند. هذه القيمة المسجلة." : "لم تُقرأ. اكتبها.") : !got.sure ? "القراءة غير واضحة، تأكد منها." : old && old !== got.v ? "المسجل حالياً: " + old : "";
      return '<div class="field' + (note ? " warn" : "") + '"><div class="lx-src"><label for="rv-' + x[0] + '">' + x[1] + "</label><span>" + (got ? x[3] : "") + '</span></div><input id="rv-' + x[0] + '" type="text" autocomplete="off" dir="' + (x[4] ? "ltr" : "auto") + '" value="' + esc(v) + '">' + (note ? '<p class="bad">' + esc(note) + "</p>" : "") + "</div>";
    };
    var sexes = '<div class="field"><div class="lx-src"><span class="lbl">اللقب في العقد</span><span>' + (c.sex ? CID : "") + '</span></div><div id="rv-sex"></div></div>';
    var h = head("lx-rev", "راجع البيانات المقروءة", place(id), 1) + '<p class="sheet-sub">قارن كل خانة بالمستند وصحّحها إن لزم. لا يُحفظ شيء قبل اعتمادك.</p>';
    if (person) h += f.map(one).join("") + sexes;
    else h += "<h3>" + (type === "firm" ? "المؤسسة" : "الشركة") + "</h3>" + f.slice(0, 3).map(one).join("") + "<h3>المفوض بالتوقيع</h3>" + f.slice(3).map(one).join("") + sexes +
      '<div class="field"><div class="lx-src"><span class="lbl">الصفة</span><span>' + (m.role ? "من مستند الإدارة" : "") + '</span></div><div id="rv-role"></div>' + (m.role && !m.role.sure ? '<p class="bad">القراءة غير واضحة، تأكد منها.</p>' : !role ? '<p class="bad">لم تُقرأ. اخترها.</p>' : "") + "</div>";
    h += '<p class="tv-note past">الهاتف والبريد الإلكتروني وتاريخ بداية العقد' + (person ? " والنشاط" : "") + ' تكتبها في الخطوة التالية.</p><p class="err" role="alert" hidden></p><div class="big">' + btn("approve", "اعتماد البيانات", "primary") + btn("close", "رجوع") + "</div>";
    open("lx-rev", 1, h, function () { R = null; });
    drawSex();
  }
  function drawSex() {
    $("#rv-sex").innerHTML = seg("rsex", [["m", "السيد"], ["f", "السيدة"]], R.sex, "اللقب في العقد");
    if ($("#rv-role")) $("#rv-role").innerHTML = seg("rrole", ROLES.map(function (x, i) { return [x, R.sex === "f" ? ROLESF[i] : x]; }), R.role, "الصفة");
  }
  function approve(b) {
    var id = R.id, cur = state.tenants[id].cur, d = Object.assign({}, cur, { type: R.type, self: R.type === "person" ? !cur || cur.self !== false : false });
    R.keys.forEach(function (k) { var v = $("#rv-" + k).value.trim(); d[k] = /^(cid|sid|cr)$/.test(k) ? A.toLatinDigits(v) : v; });
    if (d.cid) d.cid = d.cid.replace(/[\s-]/g, ""); if (d.sid) d.sid = d.sid.replace(/[\s-]/g, "");
    d[R.sexKey] = R.sex; if (R.type !== "person") d.role = R.role;
    b.disabled = true;
    A.saveDetails(id, d).then(function () {
      shut();
      A.openDetails();
      A.toast("تم حفظ البيانات");
    }).catch(function (e) { console.error(e); b.disabled = false; var p = $("#lx-rev .err"); p.textContent = A.arFail(); p.hidden = false; });
  }

  /* ---------- contracts ---------- */
  var C = null;      /* { id, made, start, busy, err, done } */
  function issued(id) {
    return Object.keys(state.contracts).filter(function (k) { return state.contracts[k].unit === id; }).map(function (k) { return Object.assign({ id: k }, state.contracts[k]); })
      .sort(function (a, b) { return a.at < b.at ? 1 : -1; });
  }
  function ofTenant(tid) { return tid ? Object.keys(state.contracts).filter(function (k) { return state.contracts[k].tid === tid; }).map(function (k) { return Object.assign({ id: k }, state.contracts[k]); }) : []; }
  function openContract(id) {
    var d = state.tenants[id].cur;
    C = { id: id, made: A.today(), start: d ? d.date : "", busy: "", err: "", done: false, list: !!(d && ofTenant(d.tid).length) || state.units[id].status === "free" };
    contractTool().then(drawContract, function (e) { C = null; console.error(e); A.toast(navigator.onLine === false ? "لا يوجد اتصال بالإنترنت." : "تعذّر فتح العقد. حاول مرة أخرى.", 4500); });
  }
  function draft() {
    var u = state.units[C.id], d = state.tenants[C.id].cur || A.blank(), base = A.GEO[C.id].floor === "basement", copy = {};
    Object.keys(d).forEach(function (k) { if (k !== "docs" && k !== "tid") copy[k] = d[k]; });
    copy.date = C.start;
    return { v: 1, unit: C.id, tid: d.tid || "", tpl: base ? "basement" : "shops", no: base ? "" : LeasingContract.shopNo(u.label), paci: u.paci, made: C.made, start: C.start, end: LeasingContract.endOf(C.start), rent: u.rent, area: base ? u.area : 50, d: copy };
  }
  /* [label, value (html), what is wrong] */
  function lines(c) {
    var d = c.d, person = d.type === "person", K = LeasingContract, r = [], miss = "ناقص";
    var add = function (l, v, ltr, bad) { r.push([l, v ? (ltr ? lt(v) : esc(v)) : "", !v ? miss : bad || ""]); };
    add("الطرف الثاني", d.name && (person ? K.title(d.sex) + " / " : "") + d.name);
    if (person) { add("الجنسية", d.nat); add("بطاقة مدنية", d.cid, 1, A.civilOk(d.cid) ? "" : "12 رقماً"); } else add("سجل تجاري", d.cr, 1);
    if (d.self) r.push(["التوقيع", "يوقّع بنفسه", ""]);
    else { add(person && d.sex !== "f" ? "يمثله" : "يمثلها", d.sname && K.title(d.ssex) + " / " + d.sname); add(d.ssex === "f" ? "صفتها" : "صفته", K.role(d.role, d.ssex)); }
    add("الهاتف", K.phone(d.phone), 1, A.phoneOk(d.phone) ? "" : "8 أرقام"); add("البريد", d.email, 1, A.emailOk(d.email) ? "" : "غير صحيح");
    r.push(["العين", c.tpl === "basement" ? "السرداب" : "محل مع السندرة رقم " + lt(c.no), ""]);
    add("الرقم الآلي", c.paci, 1);
    add("المساحة", c.area == null ? "" : A.NF.format(c.area) + " متراً مربعاً");
    add("النشاط", d.act);
    r.push(["قيمة الاستغلال", c.rent == null ? "" : lt(K.money(c.rent)) + " د.ك شهرياً<small>فقط " + K.moneyWords(c.rent) + " لا غير</small>", c.rent == null ? miss : ""]);
    if (!c.start) r.push(["بداية العقد", "", miss]);
    return r;
  }
  function drawContract() {
    if (!C) return;
    var u = state.units[C.id], base = A.GEO[C.id].floor === "basement", h = head("lx-con", "عقد الاستغلال", place(C.id), 1);
    if (C.list) {
      var cs = issued(C.id), cur = state.tenants[C.id].cur;
      h += (C.done ? '<p class="tv-note">تم تنزيل العقد وحُفظت نسخة منه كما صدر.</p>' : "") + "<h3>العقود الصادرة لهذه الوحدة</h3>";
      h += cs.map(function (c) { return card(c, cur, u); }).join("") || '<p class="sheet-sub">لا توجد عقود.</p>';
      h += '<p class="hint">تغيير الإيجار أو بيانات المستأجر لاحقاً لا يغيّر العقود الصادرة.</p><p class="err" role="alert"' + (C.err ? "" : " hidden") + ">" + esc(C.err) + "</p>";
      if (u.status !== "free") h += '<div class="big">' + btn("newcon", "إعداد عقد جديد", "primary") + "</div>";
    } else {
      var c = draft(), ls = lines(c), bad = ls.filter(function (x) { return x[2]; });
      h += '<div class="lx-tpl">' + PAPER + "<div><b>" + (base ? "نموذج عقد السرداب" : "نموذج عقد المحلات") + "</b><span>يُختار تلقائياً حسب الوحدة</span></div></div>";
      if (bad.length) h += '<div class="lx-miss"><b>' + (bad.length === 1 ? "ينقص العقد: " : "تنقص العقد " + (bad.length === 2 ? "خانتان: " : bad.length + " خانات: ")) + bad.map(function (x) { return x[0]; }).join("، ") + "</b><p>أكملها الآن، أو نزّل العقد وستظهر مكان الخانات الفارغة نقاط تُملأ باليد.</p>" + btn("complete", "إكمال البيانات", "primary") + "</div>";
      if (!base && u.area != null && u.area !== 50) h += '<p class="lx-miss">مساحة هذا المحل في التطبيق ' + lt(A.NF.format(u.area)) + " م²، ونموذج المحلات مكتوب فيه 50 م² ثابتة.</p>";
      h += '<h3>التواريخ</h3><div class="field"><label for="ct-made">تاريخ العقد</label><input id="ct-made" type="date" value="' + esc(C.made) + '"><p class="hint">تاريخ اليوم تلقائياً، ويمكنك تغييره.</p></div>' +
        '<div class="two"><div class="field"><label for="ct-start">بداية العقد</label><input id="ct-start" type="date" value="' + esc(C.start) + '"></div><div class="field"><span class="lbl">نهاية العقد، سنة واحدة</span><b class="lx-end">' + (c.end ? lt(LeasingContract.dmy(c.end)) : "—") + "</b></div></div>";
      h += "<h3>ما سيُكتب في العقد</h3><dl class=\"tv-list\">" + ls.map(function (x) { return "<div><dt>" + x[0] + "</dt><dd" + (x[1] ? ">" + x[1] + (x[2] ? ' <em>' + x[2] + "</em>" : "") : ' class="none">' + x[2]) + "</dd></div>"; }).join("") + "</dl>";
      if (c.rent != null) h += '<div class="lx-tpl col"><b>المطلوب عند التوقيع: ' + lt(A.NF3.format(c.rent * 4)) + " د.ك</b><span>تأمين ثلاثة أشهر " + lt(A.NF3.format(c.rent * 3)) + " + أول شهر " + lt(A.NF3.format(c.rent)) + "</span></div>";
      h += '<p class="hint">خانات التوقيع وتاريخ التوقيع تبقى فارغة ليكتبها الموقّعون بأنفسهم.</p><p class="err" role="alert"' + (C.err ? "" : " hidden") + ">" + esc(C.err) + "</p>";
      h += '<div class="big col">' + btn("preview", "معاينة العقد", "", C.busy ? " disabled" : "") + '<div class="big">' + btn("make", C.busy === "word" ? "جارٍ الإعداد…" : "تنزيل Word", "primary", ' data-fmt="word"' + (C.busy ? " disabled" : "")) + btn("make", C.busy === "pdf" ? "جارٍ الإعداد…" : "تنزيل PDF", "primary", ' data-fmt="pdf"' + (C.busy ? " disabled" : "")) + "</div></div>";
    }
    open("lx-con", 1, h, function () { C = null; A.back(); });
  }
  function stageTag(c) { return c.stage === "signed" ? '<span class="tag ok">موقّع</span>' : c.stage === "sent" ? '<span class="tag warn">أُرسل للتوقيع</span>' : '<span class="tag">لم يُرسل بعد</span>'; }
  function terms(c) { return (c.rent == null ? "" : lt(LeasingContract.money(c.rent)) + " د.ك شهرياً") + (c.start ? "، من " + dmy(c.start) + " إلى " + dmy(c.end) : ""); }
  function mine(c) { var t = state.tenants[c.unit].cur; return state.units[c.unit].status !== "free" && (t ? t.tid : "") === (c.tid || ""); }
  function card(c, cur, u) {
    var off = C.busy ? " disabled" : "", k = ' data-c="' + c.id + '"', now = mine(c), h;
    h = '<div class="lx-card"><div class="lx-cardtop"><b>' + esc(c.d.name || "بدون اسم") + "</b>" + stageTag(c) + "</div><p>" + terms(c) + "</p><p class=\"sub\">" + (now ? "" : "في الأرشيف، ") + "تاريخ العقد " + dmy(c.made) + (c.blanks ? "، فيه فراغات" : "") + (c.stage === "sent" && c.sentAt ? "، أُرسل في " + dmy(c.sentAt) : "") + (c.stage === "signed" ? "، وُقّع في " + dmy(c.signed) : "") + "</p>";
    h += '<div class="big">' + btn("again", C.busy === c.id + "word" ? "…" : "Word", "", ' data-fmt="word"' + k + off) + btn("again", C.busy === c.id + "pdf" ? "…" : "PDF", "", ' data-fmt="pdf"' + k + off) + (canShare() ? btn("share", C.busy === c.id + "share" ? "…" : shared && shared.k === c.id ? "مشاركة الآن" : "مشاركة", "", k + off) : "") + "</div>";
    if (now && c.stage !== "signed") h += '<div class="big">' + (c.stage === "sent" ? "" : btn("sent", "تم الإرسال", "", k + off)) + btn("sign", "تم التوقيع", "primary", k + off) + "</div>";
    if (c.file) h += btn("viewsig", "عرض العقد الموقّع", "", k + off);
    return h + '<div class="lx-acts">' + (c.stage === "signed" ? btn("sigcopy", c.file ? "استبدال النسخة الموقّعة" : "إضافة النسخة الموقّعة", "link", k + off) + btn("unsign", "إلغاء التوقيع", "link", k + off) : c.stage === "sent" ? btn("unsent", "إلغاء الإرسال", "link", k + off) : "") + btn("delcon", "حذف", "link danger", k + off) + "</div></div>";
  }
  function contractRow(k, data) { return { user_id: S.uid, kind: CKIND, id: k, data: data, updated_at: new Date().toISOString() }; }
  function setStage(k, more, msg) {
    var data = Object.assign({}, state.contracts[k], more);
    return A.writeRows([contractRow(k, data)]).then(function () { state.contracts[k] = data; A.renderAll(); if (C && C.list) { C.done = false; drawContract(); } if (msg) A.toast(msg); });
  }
  function stageFail(e) { console.error(e); if (C) { C.err = A.arFail(); drawContract(); } }

  /* Sharing opens the phone's own share sheet. It must follow a tap closely; when making the file took too long, the next tap shares it. */
  var shared = null;
  function canShare() { try { return !!(navigator.share && navigator.canShare && navigator.canShare({ files: [new File([new Blob(["x"])], "a.pdf", { type: "application/pdf" })] })); } catch (e) { return false; } }
  function share(k) {
    var me = C, send = function (f) { return navigator.share({ files: [new File([f.blob], f.name, { type: "application/pdf" })], title: f.name.replace(/\.pdf$/, "") }); };
    if (shared && shared.k === k) { var f = shared.f; shared = null; send(f).catch(function (e) { if (e.name !== "AbortError") { console.error(e); A.toast("تعذّرت المشاركة. نزّل الملف وأرسله.", 4500); } }).then(function () { if (C === me) drawContract(); }); return; }
    C.busy = k + "share"; C.err = ""; drawContract();
    build(state.contracts[k], "pdf").then(function (f) {
      me.busy = "";
      return send(f).catch(function (e) { if (e.name === "NotAllowedError") { shared = { k: k, f: f }; A.toast("الملف جاهز. اضغط «مشاركة الآن»."); } else if (e.name !== "AbortError") throw e; });
    }).catch(function (e) { me.busy = ""; me.err = "تعذّرت المشاركة. نزّل الملف وأرسله."; console.error(e); }).then(function () { if (C === me) drawContract(); });
  }

  /* ---------- a signed contract: its day and copy; the unit becomes leased and the lease starts ---------- */
  var G = null;      /* { k, copy: only the file, blob, busy } */
  function drawSign() {
    var c = state.contracts[G.k], dep = c.rent == null ? null : c.rent * 3;
    var h = head("lx-sign", G.copy ? "النسخة الموقّعة" : "توقيع العقد", place(c.unit) + "، " + esc(c.d.name || state.units[c.unit].name), 1);
    if (!G.copy) h += '<div class="field"><label for="sg-date">تاريخ التوقيع</label><input id="sg-date" type="date" value="' + G.date + '"></div>';
    h += '<button type="button" class="lx-doc add" data-lx="sigpick"' + (G.busy ? " disabled" : "") + ">" + PAPER + "<div><b>العقد الموقّع" + (G.copy ? "" : "، اختياري") + "</b><span>" + (G.blob ? "الملف جاهز للحفظ" : "صورة أو ملف PDF، حتى 6 ميغابايت") + "</span></div><em>" + (G.blob ? "تغيير" : "إضافة") + "</em></button>";
    if (!G.copy) h += '<div class="lx-tpl col"><b>عند الحفظ:</b><span>تصبح الوحدة مؤجرة بقيمة ' + lt(A.NF3.format(c.rent)) + " د.ك شهرياً من " + dmy(c.start) + ".</span><span>يُطلب تأمين " + lt(A.NF3.format(dep)) + " د.ك. تسجّل استلامه من «الإيجار والتأمين».</span></div>";
    h += '<p class="err" role="alert"' + (G.err ? "" : " hidden") + ">" + esc(G.err || "") + '</p><div class="big">' + btn("signsave", G.busy ? "جارٍ الحفظ…" : "حفظ", "primary", G.busy ? " disabled" : "") + btn("close", "إلغاء", "", G.busy ? " disabled" : "") + "</div>";
    open("lx-sign", 1, h, function () { G = null; });
  }
  function signedFile(f) {
    var me = G; keepDate();
    shrink(f).then(function (b) { me.blob = b; me.err = ""; if (G === me) drawSign(); }, function (e) { me.err = e && e.ar || "تعذّر فتح هذا الملف."; if (G === me) drawSign(); });
  }
  function keepDate() { var i = $("#sg-date"); if (i && G) G.date = i.value; }
  function saveSigned() {
    keepDate();
    var me = G, k = G.k, c = state.contracts[k], id = c.unit, u = state.units[id], t = state.tenants[id], now = new Date().toISOString(), row = null, old = c.file;
    if (!G.copy && (!G.date || G.date > A.today())) { G.err = G.date ? "تاريخ التوقيع في المستقبل." : "اختر تاريخ التوقيع."; drawSign(); return; }
    if (G.copy && !G.blob) { G.err = "أضف الملف أولاً."; drawSign(); return; }
    G.busy = true; G.err = ""; drawSign();
    var data, unit, tenant;
    (G.blob ? toBase64(G.blob).then(function (b64) {
      row = { id: newId("f"), slot: "sig", mime: me.blob.type, size: me.blob.size, at: now };
      return S.sb.from(FILES).insert({ user_id: S.uid, id: row.id, mime: row.mime, size: row.size, data: b64 });
    }).then(function (r) { if (r.error) { row = null; throw r.error; } cache[row.id] = me.blob; }) : Promise.resolve()).then(function () {
      data = Object.assign({}, c, row ? { file: row } : {});
      if (me.copy) return A.writeRows([contractRow(k, data)]);
      data.stage = "signed"; data.signed = me.date;
      unit = Object.assign({}, u, { status: "leased", name: c.d.name || u.name, rent: c.rent, updated: now });
      var l = Rent.leaseOf(id), m = c.start.slice(0, 7);
      if (l) { l = Rent.real(l); if (Rent.rentAt(l, m) !== c.rent) l = Rent.withRent(l, l.rents.length ? Rent.later(m, l.rents[0].from) : m, c.rent); l = Object.assign({}, l, { start: c.start, end: c.end, notice: "" }); }
      else l = Rent.fresh(c.start, c.end, c.rent);
      tenant = { cur: t.cur, past: t.past, lease: l, updated: now };
      return A.writeRows([contractRow(k, data), A.unitRow(id, unit), A.tenantRow(id, tenant)]);
    }).then(function () {
      state.contracts[k] = data;
      if (unit) { state.units[id] = unit; A.setTenant(id, tenant); if (A.current() === id) A.refill(id); }
      if (old && row) dropFiles([old.id]).catch(function (e) { console.error(e); });
      close("lx-sign"); A.renderAll(); if (C) { C.done = false; drawContract(); }
      A.toast(me.copy ? "تم حفظ النسخة الموقّعة" : "تم الحفظ. الوحدة مؤجرة الآن.");
    }).catch(function (e) {
      if (row) dropFiles([row.id]).catch(function () { });
      me.busy = false; me.err = offline(e) ? "لا يوجد اتصال بالإنترنت. لم يُحفظ شيء." : "تعذّر الحفظ. حاول مرة أخرى.";
      if (G === me) drawSign();
    });
  }
  function build(c, fmt) {
    var name = fileName("عقد استغلال " + (c.tpl === "basement" ? "السرداب" : "محل " + c.no) + " - " + (c.d.name || "بدون اسم") + " " + c.made);
    var say = function (i, n) { var b = $('#lx-con [data-fmt="pdf"][disabled]'); if (b && C && /pdf$/.test(C.busy)) b.textContent = i + " من " + n; };
    return (fmt === "word" ? LeasingContract.word(c, S.key) : LeasingContract.pdf(c, S.key, name, say)).then(function (b) { return { blob: b, name: name + (fmt === "word" ? ".docx" : ".pdf") }; });
  }
  function make(fmt) {
    var me = C, c = draft(), id = C.id;
    c.blanks = lines(c).some(function (x) { return !x[1]; });
    C.busy = fmt; C.err = ""; drawContract();
    /* Word and then PDF of the same contract is one contract */
    var same = issued(id).find(function (x) { return Object.keys(c).every(function (k) { return JSON.stringify(c[k]) === JSON.stringify(x[k]); }); });
    var cur = state.tenants[id].cur, first = Promise.resolve();
    if (cur && C.start && cur.date !== C.start) first = A.saveDetails(id, Object.assign({}, cur, { date: C.start }));
    first.then(function () { return build(c, fmt); }).then(function (f) {
      if (same) return f;
      var key = newId("k"), data = Object.assign({}, c, { at: new Date().toISOString() });
      return A.writeRows([{ user_id: S.uid, kind: CKIND, id: key, data: data, updated_at: data.at }]).then(function () { state.contracts[key] = data; return f; });
    }).then(function (f) {
      saveBlob(f.blob, f.name);
      me.busy = "";
      if (C === me) { C.list = true; C.done = true; close("lx-pre"); drawContract(); $("#lx-con .sheet").scrollTop = 0; }
    }).catch(function (e) {
      me.busy = ""; me.err = offline(e) ? "لا يوجد اتصال بالإنترنت. لم يُصدر العقد." : "تعذّر إعداد العقد. حاول مرة أخرى.";
      if (C === me) drawContract();
    });
  }
  function again(k, fmt) {
    var me = C, c = state.contracts[k];
    C.busy = k + fmt; C.err = ""; drawContract();
    build(c, fmt).then(function (f) { saveBlob(f.blob, f.name); me.busy = ""; if (C === me) drawContract(); })
      .catch(function (e) { me.busy = ""; me.err = offline(e) ? "لا يوجد اتصال بالإنترنت." : "تعذّر إعداد الملف. حاول مرة أخرى."; if (C === me) drawContract(); });
  }
  function preview() {
    var c = draft();
    open("lx-pre", 1, head("lx-pre", "معاينة العقد", place(C.id), 1) + '<p class="sheet-sub">الأجزاء <mark>المظللة</mark> ملأها التطبيق. التظليل هنا فقط ولا يظهر في الملف.</p><div class="lx-paper"></div><div class="big">' +
      btn("make", "تنزيل Word", "primary", ' data-fmt="word"') + btn("make", "تنزيل PDF", "primary", ' data-fmt="pdf"') + "</div>");
    LeasingContract.preview(c, S.key, $("#lx-pre .lx-paper")).catch(function (e) { console.error(e); var p = $("#lx-pre .lx-paper"); if (p) p.innerHTML = '<p class="err">تعذّر عرض العقد. حاول مرة أخرى.</p>'; });
  }

  /* ---------- all documents, and the archive ---------- */
  var L = null;      /* { tab: all | missing | archive, q } */
  function openLib(tab) { L = { tab: tab || "all", q: "" }; drawLib(); }
  function chipDocs(id, d, past) { return docsOf(d).map(function (x) { return btn("view", SLOT[x.slot][0], "", ' data-ar="1" data-doc="' + x.id + '" data-unit="' + id + '"' + (past ? ' data-past="1"' : "")); }).join(""); }
  function taken(id, e) { var t = state.tenants[id]; return !!(t.cur || t.lease || (e.lease && state.units[id].status === "leased")); }
  function drawLib() {
    var q = L.q.trim().toLowerCase(), hit = function () { return !q || Array.prototype.join.call(arguments, " ").toLowerCase().indexOf(q) >= 0; }, h = "";
    if (L.tab === "archive") {
      var all = [];
      A.ORDER.forEach(function (id) { state.tenants[id].past.forEach(function (e, i) { all.push({ id: id, e: e, i: i }); }); });
      all.sort(function (a, b) { return (a.e.at || "") < (b.e.at || "") ? 1 : -1; });
      h = all.filter(function (x) { return hit(state.units[x.id].label, x.e.d.name, x.e.name); }).map(function (x) {
        var cs = ofTenant(x.e.d.tid), docs = chipDocs(x.id, x.e.d, 1), at = ' data-unit="' + x.id + '" data-i="' + x.i + '"', no = taken(x.id, x.e), l = x.e.lease, left = x.e.at ? A.dayOf(x.e.at) : "";
        var owe = l ? Rent.owing(l, left.slice(0, 7)).amount : 0, held = l ? Rent.deposit(l).held : 0;
        return '<div class="lx-card"><div><b>' + esc(x.e.d.name || x.e.name || "بدون اسم") + "</b><p>" + place(x.id) + (x.e.status === "interest" ? "، كان مهتماً حتى " : "، غادر في ") + dmy(left) + "</p></div>" +
          (owe || held > 0 ? '<p class="lx-miss">' + (owe ? "إيجار متأخر " + lt(A.NF3.format(owe)) + " د.ك" : "") + (owe && held > 0 ? "، " : "") + (held > 0 ? "تأمين لم يُرد " + lt(A.NF3.format(held)) + " د.ك" : "") + "</p>" : "") +
          (docs ? '<span class="lbl">المستندات</span><div class="lx-chips">' + docs + "</div>" : "") +
          (cs.length || l ? '<span class="lbl">العقود والحساب</span><div class="lx-chips">' + cs.map(function (c) { return btn("arcon", "عقد " + dmy(c.made), "", ' data-c="' + c.id + '"'); }).join("") + (l ? btn("r-acc", "الإيجار والتأمين", "", ' data-k="' + l.id + '"') : "") + "</div>" : "") +
          '<div class="lx-acts">' + btn("ardet", "البيانات", "link", at) + btn("restore", "استرجاع", "link", at + (no ? " disabled" : "")) + btn("purge", "حذف نهائي", "link danger", at) + "</div>" +
          (no ? '<p class="hint">للاسترجاع يجب ألا يكون للوحدة مستأجر حالي.</p>' : "") + "</div>";
      }).join("") || '<p class="sheet-sub">' + (q ? "لا توجد نتيجة في الأرشيف." : "الأرشيف فارغ. عند تحويل الوحدة إلى Free ينتقل مستأجرها إلى هنا.") + "</p>";
    } else {
      h = A.byNumber().filter(function (id) { return state.units[id].status !== "free"; }).map(function (id) {
        var u = state.units[id], d = state.tenants[id].cur, m = docsMissing(d, d ? d.type : "person"), n = docsOf(d).length;
        if (L.tab === "missing" && !m.length) return "";
        if (!hit(u.label, u.name, d && d.name)) return "";
        return '<div class="lx-unit"><div class="lx-who"><b>' + lt(u.label) + "</b><div><span>" + esc(A.nameOf(id) || "بدون اسم") + '</span><small class="' + (m.length ? "" : "ok") + '">' +
          (m.length ? "ناقص: " + m.map(function (x) { return x[0]; }).join("، ") : "المستندات مكتملة") + '</small></div></div><div class="lx-chips">' + chipDocs(id, d) + btn("libadd", n ? "إضافة أو قراءة" : "إضافة مستندات", "dash", ' data-unit="' + id + '"') + "</div></div>";
      }).join("") || '<p class="sheet-sub">' + (q ? "لا يوجد مستأجر بهذا الاسم." : L.tab === "missing" ? "لا توجد مستندات ناقصة." : "لا يوجد مستأجرون بعد.") + "</p>";
    }
    if (isOpen("lx-lib")) { $("#lx-lib .lx-list").innerHTML = h; document.querySelectorAll('#lx-lib [data-lx="tab"]').forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.v === L.tab)); }); return; }
    open("lx-lib", 1, head("lx-lib", "مستندات المستأجرين", "المستندات والمستأجرون السابقون حسب الوحدة", 1) + '<div class="field"><label for="lx-q">بحث باسم المستأجر أو رقم الوحدة</label><input id="lx-q" type="search" autocomplete="off" dir="auto"></div>' +
      '<div class="seg n3" role="group" aria-label="العرض">' + [["all", "الكل"], ["missing", "الناقص"], ["archive", "الأرشيف"]].map(function (o) { return '<button type="button" data-lx="tab" data-v="' + o[0] + '" aria-pressed="' + (o[0] === L.tab) + '">' + o[1] + "</button>"; }).join("") + '</div><div class="lx-list">' + h + "</div>", function () { L = null; });
  }
  /* an archived tenant's files, contracts and payments go with it */
  function purge(id, e) { return dropFiles(docsOf(e.d).map(function (x) { return x.id; })).then(function () { return dropContracts(ofTenant(e.d.tid).map(function (c) { return c.id; })); }).then(function () { return Rent.dropPays(Rent.ofLease(e.lease)); }); }
  function archivedContract(k) {
    var c = state.contracts[k];
    contractTool().then(function () {
      C = { id: c.unit, busy: "", err: "" };
      open("lx-con", 1, head("lx-con", "عقد الاستغلال", place(c.unit), 1) + '<div class="lx-card"><div><b>' + esc(c.d.name || "بدون اسم") + "</b><p>تاريخ العقد " + lt(LeasingContract.dmy(c.made)) + "</p></div><p>" + (c.rent == null ? "" : lt(LeasingContract.money(c.rent)) + " د.ك شهرياً") +
        (c.start ? "، من " + lt(LeasingContract.dmy(c.start)) + " إلى " + lt(LeasingContract.dmy(c.end)) : "") + '</p></div><p class="err" role="alert" hidden></p><div class="big">' + btn("arget", "Word", "primary", ' data-fmt="word" data-c="' + k + '"') + btn("arget", "PDF", "primary", ' data-fmt="pdf" data-c="' + k + '"') + "</div>" + (c.file ? btn("viewsig", "عرض العقد الموقّع", "", ' data-c="' + k + '"') : ""), function () { C = null; });
    }).catch(function (e) { A.toast(offline(e) ? "لا يوجد اتصال بالإنترنت." : "تعذّر فتح العقد. حاول مرة أخرى.", 4500); });
  }

  /* ---------- events ---------- */
  function busy() { return !!(D && D.busy || C && C.busy || G && G.busy || Rent.busy()); }
  function onClick(e) {
    var s = e.target.classList && e.target.classList.contains("lx") ? e.target.id : "";
    if (s) { if (!busy()) close(s); return; }
    var b = e.target.closest("[data-lx]");
    if (!b || b.disabled) return;
    var a = b.dataset.lx, box = b.closest(".scrim"), unit = b.dataset.unit;
    if (a === "close") { if (!busy()) close(box.id); return; }
    if (a.indexOf("r-") === 0) { Rent.click(a, b); return; }
    if (a === "copyfrom") { drawCopy(D.id); return; }
    if (a === "copythis") { copyFrom(D.id, Number(b.dataset.i), b); return; }
    var ck = b.dataset.c;
    if (a === "share") { share(ck); return; }
    if (a === "sent") { b.disabled = true; setStage(ck, { stage: "sent", sentAt: A.today() }, "سُجّل الإرسال").catch(stageFail); return; }
    if (a === "unsent") { b.disabled = true; setStage(ck, { stage: "", sentAt: "" }, "أُلغي الإرسال").catch(stageFail); return; }
    if (a === "unsign") { if (armed(b, "اضغط مرة أخرى للإلغاء")) { b.disabled = true; setStage(ck, { stage: "sent", signed: "" }, "أُلغي التوقيع. الوحدة ما زالت مؤجرة.").catch(stageFail); } return; }
    if (a === "sign" || a === "sigcopy") {
      var sc = state.contracts[ck];
      if (a === "sign" && (!sc.start || sc.rent == null)) { C.err = "هذا العقد فيه فراغ في " + (!sc.start ? "تاريخ البداية" : "الإيجار") + ". أعدّ عقداً جديداً كاملاً أولاً."; drawContract(); $("#lx-con .err").scrollIntoView({ block: "center" }); return; }
      G = { k: ck, copy: a === "sigcopy", date: A.today(), blob: null, busy: false, err: "" }; drawSign(); return;
    }
    if (a === "sigpick") { picker.click(); return; }
    if (a === "signsave") { saveSigned(); return; }
    if (a === "viewsig") { var vc = state.contracts[ck]; view(vc.unit, vc.file, true, true); return; }
    if (a === "type") { D.type = b.dataset.v; D.err = ""; drawDocs(); return; }
    if (a === "mode") { D.mode = b.dataset.v; drawDocs(); return; }
    if (a === "pick") { D.slot = b.dataset.slot; picker.click(); return; }
    if (a === "read") { read(); return; }
    if (a === "details") { shut(); A.openDetails(); return; }
    if (a === "view") {
      var t = state.tenants[unit], pool = b.dataset.past ? [].concat.apply([], t.past.map(function (x) { return docsOf(x.d); })) : docsOf(t.cur), doc = pool.find(function (x) { return x.id === b.dataset.doc; });
      if (doc) view(unit, doc, !!b.dataset.ar, !!b.dataset.past);
      return;
    }
    if (a === "get") { var v = V; getFile(v.doc).then(function (f) { saveBlob(f, fileName(SLOT[v.doc.slot][1] + " " + state.units[v.id].label) + (f.type === "application/pdf" ? ".pdf" : ".jpg")); }).catch(function (e) { console.error(e); A.toast(v.ar ? "تعذّر التنزيل." : "Couldn't download the file.", 4000); }); return; }
    if (a === "swap") { var w = V; close("lx-view"); if (!D) { shut(); A.openEditor(w.id); openDocs(w.id); } D.slot = w.doc.slot; picker.click(); return; }
    if (a === "deldoc") { if (armed(b, V.ar ? "اضغط مرة أخرى للحذف" : "Tap again to delete")) { b.disabled = true; var ar = V.ar; deleteDoc().catch(function (e) { console.error(e); b.disabled = false; A.toast(ar ? A.arFail() : "Couldn't delete it. Try again.", 4500); }); } return; }
    if (a === "rsex") { R.sex = b.dataset.v; drawSex(); return; }
    if (a === "rrole") { R.role = b.dataset.v; drawSex(); return; }
    if (a === "approve") { approve(b); return; }
    if (a === "newcon") { C.list = false; C.done = false; C.err = ""; drawContract(); $("#lx-con .sheet").scrollTop = 0; return; }
    if (a === "complete") {
      var un = state.units[C.id], cd = state.tenants[C.id].cur, only = (un.rent == null || !un.paci) && cd && !A.progress(cd).miss.length;
      shut(); if (only) $(un.rent == null ? "#f-rent" : "#f-paci").focus(); else if (cd && fixedType(cd)) A.openForm(); else openDocs(A.current());
      return;
    }
    if (a === "preview") { preview(); return; }
    if (a === "make") { if (!C.busy) make(b.dataset.fmt); return; }
    if (a === "again") { again(b.dataset.c, b.dataset.fmt); return; }
    if (a === "arget") { b.disabled = true; build(state.contracts[b.dataset.c], b.dataset.fmt).then(function (f) { saveBlob(f.blob, f.name); }).catch(function (e) { console.error(e); var p = $("#lx-con .err"); if (p) { p.textContent = "تعذّر إعداد الملف. حاول مرة أخرى."; p.hidden = false; } }).then(function () { b.disabled = false; }); return; }
    if (a === "delcon") { if (armed(b, "للتأكيد اضغط")) { b.disabled = true; dropContracts([b.dataset.c]).then(function () { if (C) { C.done = false; if (!issued(C.id).length && state.units[C.id].status !== "free") C.list = false; drawContract(); } A.toast("تم حذف العقد"); }).catch(function (e) { console.error(e); if (C) { C.err = A.arFail(); drawContract(); } }); } return; }
    if (a === "tab") { L.tab = b.dataset.v; drawLib(); return; }
    if (a === "libadd") { shut(); A.openEditor(unit); openDocs(unit); return; }
    if (a === "arcon") { archivedContract(b.dataset.c); return; }
    if (a === "ardet") { shut(); A.openEditor(unit); A.openView(Number(b.dataset.i)); return; }
    if (a === "restore" || a === "purge") {
      if (a === "purge" && !armed(b, "اضغط مرة أخرى للحذف النهائي")) return;
      b.disabled = true;
      A.changePast(unit, Number(b.dataset.i), a === "restore").then(function () { if (L) drawLib(); A.toast(a === "restore" ? "تم الاسترجاع" : "تم الحذف نهائياً"); })
        .catch(function (e) { b.disabled = false; A.toast(offline(e) ? "لا يوجد اتصال بالإنترنت. لم يتغيّر شيء." : "تعذّر ذلك. حاول مرة أخرى.", 4500); });
    }
  }
  $("#app").addEventListener("click", function (e) { if (e.target.closest(".lx")) { e.stopImmediatePropagation(); onClick(e); } });
  $("#app").addEventListener("input", function (e) { if (e.target.id === "lx-q") { L.q = e.target.value; drawLib(); } });
  $("#app").addEventListener("change", function (e) {
    if (e.target.id === "ct-made" && C) { C.made = e.target.value || A.today(); drawContract(); }
    if (e.target.id === "ct-start" && C) { C.start = e.target.value; drawContract(); }
  });
  Rent.kit({ open: open, close: close, isOpen: isOpen, head: head, btn: btn, seg: seg, armed: armed, place: place });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" || !stack.length) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!busy()) close(stack[stack.length - 1].id);
  }, true);

  return {
    openDocs: openDocs, openContract: openContract, openLib: openLib, purge: purge, issued: issued, docsMissing: docsMissing,
    /* something changed on another device */
    refresh: function () { if (L && isOpen("lx-lib")) drawLib(); if (D && !D.busy && stack.length === 1) drawDocs(); Rent.refresh(); }
  };
};
