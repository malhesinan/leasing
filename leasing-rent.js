/* Shuwaikh Leasing Plan: rent, deposits and lease dates (1.3.0).
   A lease belongs to a tenant of a unit. It is kept in the unit's "tenants" row (lease), and moves to the archive with the tenant:
   { id, start, end, notice, dep, rents: [{ from: "2027-01", rent }], adj: { "2027-02": 500 } }
   Every payment is its own row of kind "payments": { unit, lease, type: rent | dep | ded | ref, month, amount, date, method, note, at }.
   What is owed is always worked out from these; no balance is stored. */
window.LeasingRent = function (A) {
  "use strict";
  var state = A.state, S = A.S, PKIND = "payments", DUE_DAY = 10, SOON = 60, DEP_MONTHS = 3, NOTICE_MONTHS = 3;
  var fils = function (n) { return Math.round(n * 1000) / 1000; };
  var pad = function (n) { return (n < 10 ? "0" : "") + n; };

  /* ---------- calendar ---------- */
  function addMonths(ym, n) { var y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7)) - 1 + n; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return y + "-" + pad(m + 1); }
  /* the same day n months away, or the last day of that month when it is shorter */
  function shift(iso, n) { var ym = addMonths(iso.slice(0, 7), n), last = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate(); return ym + "-" + pad(Math.min(Number(iso.slice(8, 10)), last)); }
  function days(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 864e5); }
  function isDay(v) { return /^\d{4}-\d\d-\d\d$/.test(v || ""); }
  function isMonth(v) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(v || ""); }
  function thisMonth() { return A.today().slice(0, 7); }
  function from() { return isMonth(state.app.rentFrom) ? state.app.rentFrom : "2027-01"; }
  function later(a, b) { return a > b ? a : b; }

  /* ---------- leases ---------- */
  function norm(l) {
    if (!l || typeof l !== "object" || !l.id) return null;
    var adj = {};
    Object.keys(l.adj || {}).forEach(function (k) { if (isMonth(k) && isFinite(l.adj[k])) adj[k] = Number(l.adj[k]); });
    return {
      id: String(l.id), start: isDay(l.start) ? l.start : "", end: isDay(l.end) ? l.end : "", notice: isDay(l.notice) ? l.notice : "",
      dep: l.dep == null || !isFinite(l.dep) ? null : Number(l.dep), adj: adj,
      rents: (Array.isArray(l.rents) ? l.rents : []).filter(function (r) { return r && isMonth(r.from) && isFinite(r.rent); }).map(function (r) { return { from: r.from, rent: Number(r.rent) }; })
        .sort(function (a, b) { return a.from < b.from ? -1 : 1; })
    };
  }
  /* The lease of a unit that is leased now. One that was never written yet (a tenant from before 1.3.0) starts with the tracking month. */
  function leaseOf(id) {
    var u = state.units[id], t = state.tenants[id];
    if (u.status !== "leased") return null;
    if (t.lease) return t.lease;
    return { id: "v-" + id, start: "", end: "", notice: "", dep: null, adj: {}, rents: u.rent == null ? [] : [{ from: from(), rent: u.rent }] };
  }
  function fresh(start, end, rent) {
    var first = start ? start.slice(0, 7) : thisMonth();
    return { id: A.newId("l"), start: start || "", end: end || "", notice: "", dep: null, adj: {}, rents: rent == null ? [] : [{ from: first, rent: rent }] };
  }
  function real(l) { return /^v-/.test(l.id) ? Object.assign({}, l, { id: A.newId("l") }) : l; }
  /* a new rent from a month on; what was due before stays as it was */
  function withRent(l, month, rent) {
    var keep = l.rents.filter(function (r) { return r.from < month; });
    return Object.assign({}, l, { rents: rent == null ? keep : keep.concat([{ from: month, rent: rent }]) });
  }
  function rentAt(l, ym) {
    var v = null;
    l.rents.forEach(function (r) { if (r.from <= ym) v = r.rent; });
    return v == null ? null : l.adj[ym] != null ? l.adj[ym] : v;
  }
  function list(l, type, month) {
    return Object.keys(state.pays).map(function (k) { return Object.assign({ id: k }, state.pays[k]); })
      .filter(function (p) { return p.lease === l.id && (!type || p.type === type) && (!month || p.month === month); })
      .sort(function (a, b) { return a.date === b.date ? (a.at < b.at ? -1 : 1) : a.date < b.date ? -1 : 1; });
  }
  function sum(ps) { return fils(ps.reduce(function (n, p) { return n + p.amount; }, 0)); }
  /* one month of one lease: { due, paid, left, st: paid | part | wait | late | none, over: past the 10th } */
  function month(l, ym) {
    var due = rentAt(l, ym), paid = sum(list(l, "rent", ym)), over = A.today() > ym + "-" + pad(DUE_DAY), left = due == null ? 0 : Math.max(0, fils(due - paid));
    return { due: due, paid: paid, left: left, over: over, st: due == null ? "none" : !left ? "paid" : paid ? "part" : over ? "late" : "wait" };
  }
  function first(l) { return l.rents.length ? later(l.rents[0].from, from()) : null; }
  function months(l, last) { var out = [], m = first(l); while (m && m <= last && out.length < 600) { out.push(m); m = addMonths(m, 1); } return out; }
  /* rent whose 10th has passed and is not fully paid */
  function owing(l, left) {
    var n = 0, ms = [];
    months(l, left && left < thisMonth() ? left : thisMonth()).forEach(function (m) { var x = month(l, m); if (x.over && x.left) { n += x.left; ms.push(m); } });
    return { amount: fils(n), months: ms };
  }
  /* deposit: three months' rent unless another amount is set */
  function deposit(l) {
    var r = rentAt(l, later(thisMonth(), l.rents.length ? l.rents[0].from : thisMonth())), due = l.dep != null ? l.dep : r == null ? null : fils(r * DEP_MONTHS);
    var got = sum(list(l, "dep")), ded = sum(list(l, "ded")), ref = sum(list(l, "ref")), held = fils(got - ded - ref);
    return { due: due, got: got, ded: ded, ref: ref, held: held, left: due == null ? 0 : Math.max(0, fils(due - held)), any: !!(got || ded || ref) };
  }
  /* The contract renews by itself for a year unless notice is given three months before its end.
     { end, by: last day for notice, st: leaving | soon | far | renews } */
  function term(l) {
    if (!l || !l.end) return null;
    var end = l.end, today = A.today(), n = 0;
    if (!l.notice) while (end < today && n < 60) { n++; end = shift(l.end, 12 * n); }
    var by = shift(end, -NOTICE_MONTHS);
    return { end: end, by: by, renewed: n, st: l.notice ? "leaving" : today > by ? "renews" : days(today, by) <= SOON ? "soon" : "far" };
  }
  function ending(id) { var l = leaseOf(id), t = l && term(l); return !!t && (t.st === "leaving" || t.st === "soon"); }
  function late(id) { var l = leaseOf(id); return l ? owing(l).amount : 0; }

  /* every lease, current and archived: { unit, i: -1 or place in the archive, l, name, phone, left: month of leaving } */
  function all() {
    var out = [];
    A.byNumber().forEach(function (id) {
      var t = state.tenants[id], l = leaseOf(id);
      if (l) out.push({ unit: id, i: -1, l: l, name: A.nameOf(id), phone: t.cur ? t.cur.phone : "", left: "" });
      t.past.forEach(function (e, i) { if (e.lease) out.push({ unit: id, i: i, l: e.lease, name: e.d.name || e.name, phone: e.d.phone, left: e.at ? A.dayOf(e.at).slice(0, 7) : "" }); });
    });
    return out;
  }
  function find(key) { return all().find(function (x) { return x.l.id === key; }); }
  function tenantData(x, l, now) {
    var t = state.tenants[x.unit], past = t.past.map(function (e, i) { return i === x.i ? Object.assign({}, e, { lease: l }) : e; });
    return { cur: t.cur, past: past, lease: x.i < 0 ? l : t.lease, updated: now };
  }
  /* writes a lease (and other rows in the same step), then keeps it */
  function put(x, l, more) {
    var now = new Date().toISOString(), data = tenantData(x, l, now);
    return A.writeRows([A.tenantRow(x.unit, data)].concat(more || [])).then(function () { A.setTenant(x.unit, data); return l; });
  }
  function payRow(id, p) { return { user_id: S.uid, kind: PKIND, id: id, data: p, updated_at: p.at }; }
  function savePay(x, id, p) {
    var l = real(x.l), key = id || A.newId("p"), data = Object.assign({}, p, { unit: x.unit, lease: l.id, at: new Date().toISOString() });
    var done = function () { state.pays[key] = data; return { id: key, lease: l.id }; };
    return (l === x.l ? A.writeRows([payRow(key, data)]) : put(x, l, [payRow(key, data)])).then(done);
  }
  function dropPays(ids) {
    if (!ids.length) return Promise.resolve();
    return S.sb.from(A.TBL).delete().eq("user_id", S.uid).eq("kind", PKIND).in("id", ids).then(function (r) { if (r.error) throw r.error; ids.forEach(function (i) { delete state.pays[i]; }); });
  }
  function ofLease(l) { return l ? list(l).map(function (p) { return p.id; }) : []; }

  /* ==================== screens (Arabic) ==================== */
  var K = null, esc = A.esc;
  var lt = function (s) { return '<bdi dir="ltr">' + esc(s) + "</bdi>"; };
  var kd = function (n) { return lt(A.NF3.format(n)) + " د.ك"; };
  var dmy = function (iso) { return lt(iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4)); };
  var mName = function (ym) { return new Intl.DateTimeFormat("ar-KW-u-nu-latn-ca-gregory", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(ym + "-01T00:00:00Z")); };
  var METHODS = [["knet", "كي نت"], ["transfer", "تحويل"], ["cash", "نقداً"], ["cheque", "شيك"]];
  var method = function (k) { var m = METHODS.find(function (x) { return x[0] === k; }); return m ? m[1] : ""; };
  var TYPE = { rent: "إيجار", dep: "استلام تأمين", ded: "خصم من التأمين", ref: "رد التأمين" };
  var ST = { paid: ["مدفوع", "ok"], part: ["مدفوع جزئياً", "warn"], wait: ["لم يُدفع بعد", ""], late: ["متأخر", "bad"], none: ["لا يوجد إيجار مسجل", "warn"] };
  var N = null;      /* rent screen: { month, tab, last, busy } */
  var H = null;      /* one tenant's account: { key } */
  var P = null;      /* payment form */
  var T = null;      /* lease dates form */

  function call(phone) {
    if (!A.phoneOk(phone || "")) return "";
    var n = "965" + phone.replace(/[\s-]/g, "").replace(/^(\+|00)965/, "");
    return '<div class="big"><a class="btn" href="tel:+' + n + '">اتصال</a><a class="btn" href="https://wa.me/' + n + '" target="_blank" rel="noopener noreferrer">واتساب</a></div>';
  }
  function tag(st, text) { return '<span class="tag ' + st + '">' + text + "</span>"; }
  function monthTag(m) { var s = ST[m.st]; return m.st === "part" && m.over ? tag("bad", "جزئي ومتأخر") : tag(s[1], s[0]); }

  function openRent(tab) {
    N = { month: later(thisMonth(), from()), tab: tab || "rent", last: "", busy: "" };
    drawRent();
  }
  function due(ym) {
    return all().filter(function (x) { return (x.i < 0 || (x.left && x.left >= ym)) && (x.l.rents.length ? x.l.rents[0].from <= ym : x.i < 0) && ym >= from(); });
  }
  function drawRent() {
    var h = K.head("lx-rent", "الإيجارات والتأمين", "سجّل كل دفعة عند وصولها", 1) + K.seg("r-tab", [["rent", "الإيجار الشهري"], ["dep", "التأمين"]], N.tab, "العرض");
    if (N.tab === "rent") {
      var rows = due(N.month), t = { due: 0, paid: 0, left: 0 };
      rows.forEach(function (x) { var m = month(x.l, N.month); t.due += m.due || 0; t.paid += Math.min(m.paid, m.due || 0); t.left += m.left; });
      h += '<div class="r-nav">' + K.btn("r-prev", lt("›"), "", ' aria-label="الشهر السابق"' + (N.month <= from() ? " disabled" : "")) + "<b>" + mName(N.month) + "</b>" + K.btn("r-next", lt("‹"), "", ' aria-label="الشهر التالي"' + (N.month >= addMonths(later(thisMonth(), from()), 12) ? " disabled" : "")) + "</div>";
      h += figures([["المستحق", t.due], ["المدفوع", t.paid], ["المتبقي", t.left]]);
      h += '<div class="lx-list">' + (rows.map(function (x) {
        var m = month(x.l, N.month), old = owing(x.l, x.left), before = old.months.filter(function (q) { return q < N.month; }).length;
        return '<div class="r-row"><button type="button" class="r-open" data-lx="r-acc" data-k="' + x.l.id + '"><b>' + lt(state.units[x.unit].label) + '</b><span><strong dir="auto">' + esc(x.name || "بدون اسم") + "</strong><small>" +
          (m.due == null ? "" : kd(m.due) + (m.paid && m.left ? "، متبقٍ " + kd(m.left) : "")) + (x.i >= 0 ? "، غادر" : "") + "</small>" + (before ? '<small class="bad">متأخرات من أشهر سابقة: ' + (before === 1 ? "شهر واحد" : before === 2 ? "شهران" : before + (before < 11 ? " أشهر" : " شهراً")) + "</small>" : "") + "</span>" + monthTag(m) + "</button>" +
          (m.left ? K.btn("r-quick", N.busy === x.l.id ? "جارٍ الحفظ…" : m.paid ? "استلمت الباقي" : "استلمت الإيجار", "", ' data-k="' + x.l.id + '"' + (N.busy ? " disabled" : "")) : N.last && state.pays[N.last] && state.pays[N.last].lease === x.l.id && state.pays[N.last].month === N.month ? K.btn("r-undo", "تراجع عن التسجيل", "link") : "") + "</div>";
      }).join("") || '<p class="sheet-sub">لا يوجد مستأجرون في هذا الشهر.</p>') + "</div>";
      h += '<p class="hint">يستحق الإيجار مقدماً حتى يوم 10 من كل شهر. بعده يظهر غير المدفوع «متأخر».</p>';
    } else {
      var ds = all().map(function (x) { return { x: x, d: deposit(x.l) }; }).filter(function (q) { return q.x.i < 0 || q.d.held > 0; }), a = { due: 0, held: 0, left: 0 };
      ds.forEach(function (q) { a.held += q.d.held; if (q.x.i < 0) { a.due += q.d.due || 0; a.left += q.d.left; } });
      h += figures([["المطلوب", a.due], ["لديك الآن", a.held], ["الناقص", a.left]]);
      h += '<div class="lx-list">' + (ds.map(function (q) {
        var d = q.d, x = q.x;
        return '<div class="r-row"><button type="button" class="r-open" data-lx="r-acc" data-k="' + x.l.id + '"><b>' + lt(state.units[x.unit].label) + '</b><span><strong dir="auto">' + esc(x.name || "بدون اسم") + "</strong><small>" +
          (x.i >= 0 ? "غادر، لديك له " + kd(d.held) : d.any ? "لديك " + kd(d.held) + (d.due == null ? "" : " من " + kd(d.due)) : d.due == null ? "لا يوجد إيجار مسجل" : "المطلوب " + kd(d.due)) + "</small></span>" + depTag(d, x.i >= 0) + "</button></div>";
      }).join("") || '<p class="sheet-sub">لا يوجد مستأجرون.</p>') + "</div>" + '<p class="hint">التأمين إيجار ثلاثة أشهر حسب البند 28. اضغط على المستأجر لتسجيله أو لتغيير المبلغ المطلوب.</p>';
    }
    h += '<p class="err" role="alert"' + (N.err ? "" : " hidden") + ">" + esc(N.err || "") + "</p>";
    K.open("lx-rent", 1, h, function () { N = null; });
  }
  function depTag(d, gone) { return gone ? tag("warn", "لم يُرد") : !d.any ? tag("", "لم يُسجّل") : d.left ? tag("warn", "ناقص") : tag("ok", "مكتمل"); }
  function figures(a) { return '<dl class="r-fig">' + a.map(function (x) { return "<div><dt>" + x[0] + "</dt><dd>" + lt(A.NF3.format(fils(x[1]))) + "</dd></div>"; }).join("") + "</dl>"; }

  /* ---------- one tenant ---------- */
  function openAccount(key) { H = { key: key }; drawAccount(); }
  function openUnit(id) { var l = leaseOf(id); if (l) openAccount(l.id); }
  function payLine(p) {
    return '<button type="button" class="r-pay" data-lx="r-edit" data-p="' + p.id + '"><span>' + (p.type === "rent" ? "" : TYPE[p.type] + "، ") + dmy(p.date) + (p.method ? "، " + method(p.method) : "") + (p.note ? '، <bdi>' + esc(p.note) + "</bdi>" : "") + "</span><b>" + (p.type === "ded" || p.type === "ref" ? "− " : "") + kd(p.amount) + "</b></button>";
  }
  function drawAccount() {
    var x = find(H.key);
    if (!x) { K.close("lx-acc"); return; }
    var l = x.l, d = deposit(l), o = owing(l, x.left), t = x.i < 0 ? term(l) : null, h;
    h = K.head("lx-acc", '<span dir="auto">' + esc(x.name || "بدون اسم") + "</span>", K.place(x.unit) + (x.i >= 0 ? "، غادر" : ""), 1);
    h += o.amount ? '<p class="lx-miss"><b>إيجار متأخر: ' + kd(o.amount) + "</b><span>" + o.months.map(mName).join("، ") + "</span></p>" : '<p class="tv-note">لا يوجد إيجار متأخر</p>';
    h += call(x.phone);
    if (x.i < 0) {
      h += '<h3>مدة العقد</h3><dl class="tv-list"><div><dt>البداية</dt><dd' + (l.start ? ">" + dmy(l.start) : ' class="none">غير مسجلة') + "</dd></div><div><dt>النهاية</dt><dd" + (t ? ">" + dmy(t.end) + (t.renewed ? "<small>بعد التجديد التلقائي</small>" : "") : ' class="none">غير مسجلة') + "</dd></div>" +
        (t ? "<div><dt>" + (l.notice ? "الإخطار" : "آخر يوم للإخطار") + "</dt><dd>" + (l.notice ? "تم في " + dmy(l.notice) + "، لن يتجدد العقد" : dmy(t.by) + (t.st === "renews" ? "<small>انتهى الموعد. يتجدد العقد سنة بعد " + dmy(t.end) + "</small>" : t.st === "soon" ? "<small>بعد هذا اليوم يتجدد العقد سنة تلقائياً</small>" : "")) + "</dd></div>" : "") + "</dl>" +
        '<div class="big">' + K.btn("r-term", l.start || l.end ? "تعديل المدة" : "إضافة المدة") + "</div>";
    }
    h += '<h3>التأمين</h3><dl class="tv-list"><div><dt>المطلوب</dt><dd' + (d.due == null ? ' class="none">لا يوجد إيجار' : ">" + kd(d.due) + (l.dep == null ? "<small>إيجار ثلاثة أشهر</small>" : "<small>مبلغ محدد</small>")) + "</dd></div><div><dt>لديك الآن</dt><dd>" + kd(d.held) + (d.any && d.left && x.i < 0 ? "<small>ناقص " + kd(d.left) + "</small>" : "") + "</dd></div></dl>" +
      list(l, "dep").concat(list(l, "ded"), list(l, "ref")).sort(function (a, b) { return a.date < b.date ? -1 : 1; }).map(payLine).join("") +
      '<div class="big">' + (x.i < 0 ? K.btn("r-new", "استلام", d.left ? "primary" : "", ' data-t="dep"') : "") + (d.held > 0 ? K.btn("r-new", "خصم", "", ' data-t="ded"') + K.btn("r-new", "رد", "", ' data-t="ref"') : "") + (x.i < 0 && d.held <= 0 ? K.btn("r-dep", "المبلغ المطلوب") : "") + "</div>" + (x.i < 0 && d.held > 0 ? K.btn("r-dep", "تغيير المبلغ المطلوب", "link") : "");
    var last = x.left && x.left < thisMonth() ? x.left : later(thisMonth(), first(l) || ""), ms = months(l, last), f = first(l);
    /* months paid ahead are shown too */
    list(l, "rent").forEach(function (p) { if (ms.indexOf(p.month) < 0) ms.push(p.month); });
    ms.sort().reverse();
    h += "<h3>الإيجار</h3>" + (f ? '<div class="big">' + K.btn("r-new", "تسجيل دفعة إيجار", "primary", ' data-t="rent"') + "</div>" : '<p class="sheet-sub">اكتب الإيجار في صفحة الوحدة أولاً.</p>') +
      ms.map(function (m) { var q = month(l, m); return '<div class="r-month"><div><b>' + mName(m) + "</b>" + monthTag(q) + "</div><p>" + (q.due == null ? "" : "المستحق " + kd(q.due) + (l.adj[m] != null ? "، معدّل لهذا الشهر" : "")) + (q.paid && q.left ? "، المتبقي " + kd(q.left) : "") + "</p>" + list(l, "rent", m).map(payLine).join("") + "</div>"; }).join("");
    K.open("lx-acc", 1, h, function () { H = null; if (N) drawRent(); else A.back(); });
  }

  /* ---------- payment form ---------- */
  function openPay(key, type, id, ym) {
    var x = find(key), p = id ? state.pays[id] : null, d = deposit(x.l), m = ym;
    if (type === "rent" && !p && !m) { var o = owing(x.l, x.left).months; m = o[0] || months(x.l, addMonths(later(thisMonth(), from()), 12)).find(function (q) { return month(x.l, q).left; }) || later(thisMonth(), from()); }
    P = { key: key, type: type, id: id || "", month: p ? p.month : m || "", method: p ? p.method : "", busy: false,
      amount: p ? p.amount : type === "rent" ? month(x.l, m).left : type === "dep" ? d.left : type === "ref" ? d.held : null, date: p ? p.date : A.today(), note: p ? p.note : "" };
    drawPay();
  }
  function drawPay() {
    var x = find(P.key), rent = P.type === "rent", opts = rent ? months(x.l, x.left || addMonths(later(thisMonth(), from()), 12)) : [];
    if (rent && opts.indexOf(P.month) < 0) opts.unshift(P.month);
    var h = K.head("lx-pay", P.id ? "تعديل " + TYPE[P.type] : rent ? "دفعة إيجار" : TYPE[P.type], '<span dir="auto">' + esc(x.name || "بدون اسم") + "</span>، " + K.place(x.unit), 1);
    if (rent) h += '<div class="field"><label for="rp-month">عن شهر</label><select id="rp-month">' + opts.map(function (m) { var q = month(x.l, m); return '<option value="' + m + '"' + (m === P.month ? " selected" : "") + ">" + mName(m) + (q.left ? "" : "، مدفوع") + "</option>"; }).join("") + "</select></div>";
    h += '<div class="two even"><div class="field"><label for="rp-amount">المبلغ، د.ك</label><input id="rp-amount" type="text" inputmode="decimal" dir="ltr" autocomplete="off" value="' + (P.amount == null || !P.amount ? "" : A.NF3.format(P.amount)) + '"></div><div class="field"><label for="rp-date">التاريخ</label><input id="rp-date" type="date" value="' + P.date + '"></div></div>';
    if (P.type !== "ded") h += '<div class="field"><span class="lbl">الطريقة</span><div id="rp-method"></div></div>';
    h += '<div class="field"><label for="rp-note">' + (P.type === "ded" ? "سبب الخصم" : "ملاحظة، اختيارية") + '</label><input id="rp-note" type="text" dir="auto" autocomplete="off" value="' + esc(P.note) + '"></div>';
    if (rent) h += K.btn("r-adj", "تغيير الإيجار المستحق لهذا الشهر فقط", "link");
    h += '<p class="err" role="alert" hidden></p><div class="big">' + K.btn("r-save", "حفظ", "primary") + (P.id ? K.btn("r-del", "حذف", "danger") : K.btn("close", "إلغاء")) + "</div>";
    K.open("lx-pay", 1, h, function () { P = null; });
    drawMethod();
  }
  function drawMethod() { var b = document.querySelector("#rp-method"); if (b) b.innerHTML = K.seg("r-method", METHODS, P.method, "طريقة الدفع"); }
  function fail(id, m) { var p = document.querySelector("#" + id + " .err"); if (p) { p.innerHTML = m; p.hidden = false; } }
  function savePayForm(b) {
    var x = find(P.key), v = function (k) { return document.querySelector("#rp-" + k).value; }, a = A.parseAmount(v("amount")), date = v("date"), note = v("note").trim(), was = P.id ? state.pays[P.id].amount : 0;
    if (!a.ok || !a.val) { fail("lx-pay", "اكتب المبلغ بالأرقام، مثلاً 450.000."); return; }
    if (!isDay(date)) { fail("lx-pay", "اختر التاريخ."); return; }
    if (date > A.today()) { fail("lx-pay", "التاريخ في المستقبل. سجّل الدفعة عند استلامها."); return; }
    var amount = fils(a.val), d = deposit(x.l), room;
    if (P.type === "rent") {
      P.month = v("month"); var q = month(x.l, P.month); room = fils(q.left + (P.id && state.pays[P.id].month === P.month ? Math.min(was, q.due == null ? was : q.due) : 0));
      if (amount > room) { fail("lx-pay", room ? "المتبقي لشهر " + mName(P.month) + " هو " + kd(room) + ". سجّل الزيادة على شهر آخر." : "شهر " + mName(P.month) + " مدفوع بالكامل. اختر شهراً آخر."); return; }
    } else if (P.type !== "dep") {
      room = fils(d.held + was);
      if (amount > room) { fail("lx-pay", "التأمين الموجود لديك " + kd(room) + "."); return; }
      if (P.type === "ded" && !note) { fail("lx-pay", "اكتب سبب الخصم."); return; }
    } else if (P.id && fils(d.held - was + amount) < 0) { fail("lx-pay", "خُصم أو رُد من التأمين أكثر من هذا المبلغ."); return; }
    b.disabled = true;
    savePay(x, P.id, { type: P.type, month: P.type === "rent" ? P.month : "", amount: amount, date: date, method: P.type === "ded" ? "" : P.method, note: note }).then(function (r) {
      if (H) H.key = r.lease;
      K.close("lx-pay"); after("تم الحفظ");
    }).catch(function (e) { console.error(e); b.disabled = false; fail("lx-pay", A.arFail()); });
  }
  function after(msg) { A.renderAll(); redraw(); if (msg) A.toast(msg); }
  function redraw() {
    if (P || T) return;      /* a form is open: never touch what is being typed */
    if (H && K.isOpen("lx-acc")) drawAccount(); else if (N && K.isOpen("lx-rent")) drawRent();
  }

  /* ---------- small forms: lease dates, required deposit, one month's rent ---------- */
  function drawTerm() {
    var x = find(T.key), l = x.l, h;
    if (T.what === "term") {
      h = K.head("lx-term", "مدة العقد", K.place(x.unit), 1) + '<div class="two even"><div class="field"><label for="rt-start">البداية</label><input id="rt-start" type="date" value="' + l.start + '"></div><div class="field"><label for="rt-end">النهاية</label><input id="rt-end" type="date" value="' + l.end + '"></div></div>' +
        '<p class="hint">إذا تركت النهاية فارغة تُحسب سنة من البداية.</p><div class="field"><label for="rt-notice">تاريخ الإخطار بعدم التجديد</label><input id="rt-notice" type="date" value="' + l.notice + '"><p class="hint">اتركه فارغاً ما لم يُخطر أحد الطرفين الآخر كتابياً. بدون إخطار يتجدد العقد سنة تلقائياً.</p></div>' +
        '<div class="field"><label for="rt-first">أول شهر يُحسب إيجاره</label><select id="rt-first">' + firstOptions(l) + "</select></div>";
    } else if (T.what === "dep") {
      h = K.head("lx-term", "التأمين المطلوب", K.place(x.unit), 1) + '<div class="field"><label for="rt-val">المبلغ، د.ك</label><input id="rt-val" type="text" inputmode="decimal" dir="ltr" autocomplete="off" value="' + (l.dep == null ? "" : A.NF3.format(l.dep)) + '"><p class="hint">اتركه فارغاً ليُحسب إيجار ثلاثة أشهر تلقائياً.</p></div>';
    } else {
      h = K.head("lx-term", "إيجار " + mName(T.month), K.place(x.unit), 1) + '<div class="field"><label for="rt-val">المستحق لهذا الشهر، د.ك</label><input id="rt-val" type="text" inputmode="decimal" dir="ltr" autocomplete="off" value="' + (rentAt(l, T.month) == null ? "" : A.NF3.format(rentAt(l, T.month))) + '"><p class="hint">لشهر مجاني اكتب 0. اتركه فارغاً للعودة إلى الإيجار المعتاد. الأشهر الأخرى لا تتغير.</p></div>';
    }
    h += '<p class="err" role="alert" hidden></p><div class="big">' + K.btn("r-tsave", "حفظ", "primary") + K.btn("close", "إلغاء") + "</div>";
    K.open("lx-term", 1, h, function () { T = null; });
  }
  function firstOptions(l) {
    if (!l.rents.length) return '<option value="">لا يوجد إيجار بعد</option>';
    var cur = l.rents[0].from, a = [], m = from(), top = later(addMonths(thisMonth(), 12), cur);
    if (cur < m) m = cur;
    while (m <= top) { a.push(m); m = addMonths(m, 1); }
    return a.map(function (q) { return '<option value="' + q + '"' + (q === cur ? " selected" : "") + ">" + mName(q) + "</option>"; }).join("");
  }
  function saveTerm(b) {
    var x = find(T.key), l = Object.assign({}, real(x.l)), v = function (k) { return document.querySelector("#rt-" + k).value; };
    if (T.what === "term") {
      l.start = v("start"); l.end = v("end") || (l.start ? A.endOf(l.start) : ""); l.notice = v("notice");
      if (l.start && l.end <= l.start) { fail("lx-term", "النهاية يجب أن تكون بعد البداية."); return; }
      if (l.notice && !l.end) { fail("lx-term", "اكتب نهاية العقد مع تاريخ الإخطار."); return; }
      if (l.notice > A.today()) { fail("lx-term", "تاريخ الإخطار في المستقبل."); return; }
      var f = v("first");
      if (f && l.rents.length && f !== l.rents[0].from) {
        var r = null; l.rents.forEach(function (q) { if (q.from <= f) r = q.rent; });
        l.rents = [{ from: f, rent: r == null ? l.rents[0].rent : r }].concat(l.rents.filter(function (q, i) { return q.from > f && i > 0; }));
        if (list(x.l, "rent").some(function (p) { return p.month < f; })) { fail("lx-term", "توجد دفعات مسجلة قبل هذا الشهر."); return; }
      }
    } else {
      var a = A.parseAmount(v("val"));
      if (!a.ok) { fail("lx-term", "اكتب المبلغ بالأرقام، مثلاً 450.000."); return; }
      if (T.what === "dep") l.dep = a.val == null ? null : fils(a.val);
      else {
        l.adj = Object.assign({}, l.adj);
        if (a.val == null) delete l.adj[T.month]; else l.adj[T.month] = fils(a.val);
        if (a.val != null && a.val < sum(list(x.l, "rent", T.month))) { fail("lx-term", "المدفوع لهذا الشهر أكبر من هذا المبلغ."); return; }
      }
    }
    b.disabled = true;
    put(x, l).then(function () { if (H) H.key = l.id; var pay = P; K.close("lx-term"); if (pay) { pay.key = l.id; K.close("lx-pay"); } after("تم الحفظ"); })
      .catch(function (e) { console.error(e); b.disabled = false; fail("lx-term", A.arFail()); });
  }

  function click(a, b) {
    var k = b.dataset.k;
    if (a === "r-tab") { N.tab = b.dataset.v; N.err = ""; drawRent(); }
    else if (a === "r-prev" || a === "r-next") { N.month = addMonths(N.month, a === "r-prev" ? -1 : 1); N.last = ""; N.err = ""; drawRent(); }
    else if (a === "r-acc") openAccount(k);
    else if (a === "r-quick") {
      var x = find(k), m = N.month, me = N;
      N.busy = k; N.err = ""; drawRent();
      savePay(x, "", { type: "rent", month: m, amount: month(x.l, m).left, date: A.today(), method: "", note: "" }).then(function (r) { me.busy = ""; me.last = r.id; after("تم تسجيل الإيجار بتاريخ اليوم"); })
        .catch(function (e) { console.error(e); me.busy = ""; me.err = A.arFail(); if (N === me) drawRent(); });
    }
    else if (a === "r-undo") { b.disabled = true; var q = N; dropPays([N.last]).then(function () { q.last = ""; after("تم التراجع"); }).catch(function (e) { console.error(e); b.disabled = false; A.toast(A.arFail(), 4500); }); }
    else if (a === "r-new") openPay(H.key, b.dataset.t);
    else if (a === "r-edit") openPay(H.key, state.pays[b.dataset.p].type, b.dataset.p);
    else if (a === "r-method") { P.method = P.method === b.dataset.v ? "" : b.dataset.v; drawMethod(); }
    else if (a === "r-save") savePayForm(b);
    else if (a === "r-del") {
      if (!K.armed(b, "اضغط مرة أخرى للحذف")) return;
      var pay = state.pays[P.id], d = deposit(find(P.key).l);
      if (pay.type === "dep" && d.held - pay.amount < 0) { fail("lx-pay", "خُصم أو رُد من هذا التأمين. احذف الخصم أو الرد أولاً."); return; }
      b.disabled = true; dropPays([P.id]).then(function () { K.close("lx-pay"); after("تم الحذف"); }).catch(function (e) { console.error(e); b.disabled = false; fail("lx-pay", A.arFail()); });
    }
    else if (a === "r-term" || a === "r-dep") { T = { key: H.key, what: a === "r-dep" ? "dep" : "term" }; drawTerm(); }
    else if (a === "r-adj") { T = { key: P.key, what: "month", month: document.querySelector("#rp-month").value }; drawTerm(); }
    else if (a === "r-tsave") saveTerm(b);
  }
  document.addEventListener("change", function (e) {
    if (e.target.id !== "rp-month" || !P) return;
    var old = P.month; P.month = e.target.value;
    if (!P.id) { var x = find(P.key), i = document.querySelector("#rp-amount"), v = A.parseAmount(i.value); if (!v.val || v.val === month(x.l, old).left) i.value = month(x.l, P.month).left ? A.NF3.format(month(x.l, P.month).left) : ""; }
  });

  return {
    norm: norm, leaseOf: leaseOf, fresh: fresh, real: real, withRent: withRent, rentAt: rentAt, term: term, ending: ending, late: late, deposit: deposit, owing: owing, month: month, addMonths: addMonths,
    from: from, thisMonth: thisMonth, later: later, mName: mName, all: all, ofLease: ofLease, dropPays: dropPays, call: call, first: first,
    kit: function (k) { K = k; }, click: click, openRent: openRent, openUnit: openUnit, refresh: redraw,
    busy: function () { return !!(N && N.busy); }
  };
};
