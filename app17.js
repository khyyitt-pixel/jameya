(function () {
    'use strict';

    /* ---------- basics ---------- */

    var KEY = 'jameya.v6';
    var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    var FREQ = { daily: 'دفع يومي', weekly: 'دفع أسبوعي', monthly: 'دفع شهري', yearly: 'دفع سنوي' };
    var FREQ_ONE = { daily: 'يوم', weekly: 'أسبوع', monthly: 'شهر', yearly: 'سنة' };
    var PAID = { bg: 'rgba(115,168,154,.18)', fg: '#2f6b5c', line: 'rgba(115,168,154,.45)' };
    var WAIT = { bg: 'rgba(216,183,106,.26)', fg: '#6f5314', line: 'rgba(216,183,106,.6)' };
    var DUE = { bg: '#f6f2ef', fg: 'rgba(77,53,51,.55)', line: 'rgba(77,53,51,.12)' };
    var CAN = { bg: 'rgba(163,39,31,.08)', fg: '#8a4a44', line: 'rgba(163,39,31,.22)' };

    function esc(v) {
        return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function pad2(n) { return n < 10 ? '0' + n : String(n); }
    function keyOf(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1); }
    function parts(key) { var p = key.split('-'); return { y: Number(p[0]), m: Number(p[1]) }; }
    function monthLabel(key, short) {
        var p = parts(key);
        return short ? MONTHS[p.m - 1] : MONTHS[p.m - 1] + ' ' + p.y;
    }
    function shiftMonth(key, n) {
        var p = parts(key);
        return keyOf(new Date(p.y, p.m - 1 + n, 1));
    }
    function monthsFrom(start, n) {
        var out = [];
        for (var i = 0; i < n; i += 1) out.push(shiftMonth(start, i));
        return out;
    }
    var TODAY = new Date();
    var CURRENT = keyOf(TODAY);
    function money(n) { return Number(n || 0).toLocaleString('en-US'); }
    function todayDay() { return TODAY.getDate(); }
    function digits(n, taken) {
        var code;
        var guard = 0;
        do {
            code = String(Math.floor(1000 + Math.random() * 9000));
            guard += 1;
        } while (taken.indexOf(code) > -1 && guard < 200);
        return code;
    }

    /* ---------- money rules ---------- */

    function daysIn(mk) { var p = parts(mk); return new Date(p.y, p.m, 0).getDate(); }
    function unitsOf(freq, mk) {
        if (freq === 'daily') return daysIn(mk);
        if (freq === 'weekly') return Math.ceil(daysIn(mk) / 7);
        return 1;
    }
    function unitLabel(freq, i) {
        if (freq === 'daily') return 'يوم ' + i;
        if (freq === 'weekly') return 'الأسبوع ' + i;
        if (freq === 'yearly') return 'دفعة السنة';
        return 'الشهر';
    }
    function recKey(mid, mk, u) { return mid + '|' + mk + '|' + u; }
    function statusOf(rec) {
        if (!rec) return 'none';
        if (rec.h) return 'both';
        if (rec.m && rec.canceled) return 'canceled';
        if (rec.m) return 'wait';
        return 'none';
    }

    /* ---------- state ---------- */

    function newCircle(name, code, start) {
        return {
            id: 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1000),
            name: name,
            code: code,
            start: start,
            months: monthsFrom(start, 12),
            members: [],
            records: {}
        };
    }

    var SUPA_URL = 'https://jbshqneilsfkgfunheoe.supabase.co';
    var SUPA_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Impic2hxbmVpbHNma2dmdW5oZW9lIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxOTc2OTMsImV4cCI6MjExMTc3MzY5M30.0DyDMbU70CSxDBQu-4o3KV0GwPwFttkXK_yXZT54DOw';
    var db = window.supabase.createClient(SUPA_URL, SUPA_KEY);
    var MEMBER_KEY = 'jameya.member';
    var state = { circles: [], session: { role: null, circleId: null, memberId: null } };

    var ui = {
        circleId: null,
        openId: null,
        monthIndex: 0,
        adding: false,
        circleName: '',
        draft: '',
        confirmDelete: null,
        editId: null,
        editError: '',
        editInst: '',
        editTotal: '',
        join: { name: '', code: '', freq: '', installment: '', total: '' },
        claimAmount: '',
        joinError: '',
        authed: false,
        authMode: 'in',
        authEmail: '',
        authPass: '',
        authError: '',
        authBusy: false,
        busy: false
    };

    function save() { /* the server holds the data now */ }

    function mapRecords(list) {
        var out = {};
        (list || []).forEach(function (r) { out[r.member_id + '|' + r.month + '|' + r.unit] = r; });
        return out;
    }
    function withMonths(c) { c.months = monthsFrom(CURRENT, 12); return c; }

    async function refreshCircles() {
        var res = await db.rpc('jameya_list_circles');
        if (res.error) { ui.authError = res.error.message; render(); return; }
        state.circles = (res.data || []).map(function (c) {
            return withMonths({ id: c.id, name: c.name, code: c.code, count: Number(c.members || 0), pending: Number(c.pending || 0), members: [], records: {} });
        });
        render();
    }

    async function openCircle(id) {
        var res = await db.rpc('jameya_circle_state', { p_circle: id });
        if (res.error) { ui.authError = res.error.message; render(); return; }
        var d = res.data;
        var c = withMonths({
            id: d.circle.id, name: d.circle.name, code: d.circle.code,
            members: d.members || [], records: mapRecords(d.records), count: (d.members || []).length
        });
        state.circles = state.circles.map(function (x) { return x.id === c.id ? c : x; });
        state.session = { role: 'head', circleId: c.id, memberId: null };
        ui.monthIndex = circleIndex(c);
        render();
    }

    async function headPatch(action, mid, mk, u) {
        var res = await db.rpc('jameya_head_patch', {
            p_member: mid, p_month: mk, p_unit: u, p_action: action, p_day: todayDay()
        });
        if (res.error) { flash(res.error.message); return; }
        await openCircle(state.session.circleId);
    }

    async function memberLoad() {
        var token = localStorage.getItem(MEMBER_KEY);
        if (!token) { render(); return; }
        var res = await db.rpc('jameya_member_state', { p_token: token });
        if (res.error) { localStorage.removeItem(MEMBER_KEY); render(); return; }
        var d = res.data;
        var circle = withMonths({
            id: 'member-circle', name: d.circle.name, code: d.circle.code,
            members: [d.member], records: mapRecords(d.records), count: 1
        });
        state.circles = [circle];
        state.session = { role: 'member', circleId: circle.id, memberId: d.member.id };
        ui.monthIndex = circleIndex(circle);
        render();
    }
    function session() { return state.session || { role: null, circleId: null, memberId: null }; }
    function circleOf(id) {
        return state.circles.filter(function (c) { return c.id === id; })[0] || null;
    }
    function circleByCode(code) {
        var clean = String(code || '').replace(/[^0-9]/g, '');
        if (!clean) return null;
        return state.circles.filter(function (c) { return c.code === clean; })[0] || null;
    }
    function memberOf(circle, id) {
        if (!circle) return null;
        return circle.members.filter(function (m) { return m.id === id; })[0] || null;
    }
    function unitRec(circle, mid, mk, u) { return circle.records[recKey(mid, mk, u)]; }
    function monthStats(circle, member, mk) {
        var n = unitsOf(member.freq, mk);
        var out = { n: n, paid: 0, wait: 0, canceled: 0, due: 0, paidAmount: 0, waitAmount: 0, got: 0 };
        for (var i = 1; i <= n; i += 1) {
            var rec = unitRec(circle, member.id, mk, i);
            var st = statusOf(rec);
            var amt = Number((rec && rec.amount) || member.installment || 0);
            if (st === 'both') { out.paid += 1; out.paidAmount += amt; }
            else if (st === 'wait') { out.wait += 1; out.waitAmount += amt; }
            else if (st === 'canceled') { out.canceled += 1; }
            else out.due += 1;
            if (rec && rec.c) out.got += Number(rec.c);
        }
        return out;
    }
    function memberStatus(circle, member) {
        var s = monthStats(circle, member, CURRENT);
        if (s.wait) return 'wait';
        if (s.paid === s.n) return 'both';
        if (s.paid > 0) return 'partial';
        if (s.canceled) return 'canceled';
        return 'none';
    }
    function expectedMonthly(circle) {
        return circle.members.reduce(function (sum, m) {
            return sum + (m.freq === 'monthly' ? Number(m.installment || 0) : 0);
        }, 0);
    }
    function pendingCount(circle) {
        var total = 0;
        circle.members.forEach(function (m) {
            total += monthStats(circle, m, CURRENT).wait;
        });
        return total;
    }
    function circleIndex(circle) {
        var idx = circle.months.indexOf(CURRENT);
        return idx > -1 ? idx : 0;
    }

    /* ---------- little bits ---------- */

    function linkIcon() {
        return '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M9.6 14.4l4.8-4.8"/><path d="M7.2 12.4l-1.6 1.6a3.4 3.4 0 0 0 4.8 4.8l1.6-1.6"/><path d="M16.8 11.6l1.6-1.6a3.4 3.4 0 0 0-4.8-4.8l-1.6 1.6"/></svg>';
    }
    function badgeShort(status) {
        var s = status === 'both' ? PAID : (status === 'wait' || status === 'partial') ? WAIT : status === 'canceled' ? CAN : DUE;
        var text = status === 'both' ? 'اتدفع' : status === 'wait' ? 'مستني' : status === 'partial' ? 'جزئي' : status === 'canceled' ? 'ملغي' : 'لسه';
        return '<i class="jme-badge" style="background:' + s.bg + ';color:' + s.fg + ';border-color:' + s.line + '">' + text + '</i>';
    }
    function shareLink(text) {
        return 'https://wa.me/?text=' + encodeURIComponent(text);
    }

    /* ---------- screens ---------- */

    function addSheet() {
        if (!ui.adding) return '';
        return '<div class="jme-sheet">' +
            '<div class="jme-field"><label for="cname">اسم الجمعية</label><input id="cname" value="' + esc(ui.circleName) + '"></div>' +
            '<div class="jme-row2">' +
            '<button type="button" class="jme-primary" data-act="create-circle">تم</button>' +
            '<button type="button" class="jme-ghost" data-act="cancel-add">إلغاء</button>' +
            '</div></div>';
    }

    function roleScreen() {
        return '<div class="jme-role">' +
            '<p class="jme-role-lead">إنت مين في الجمعية؟</p>' +
            '<button type="button" class="jme-rolecard" data-act="role-head"><span class="jme-rolecard-t">رئيس الجمعية</span><span class="jme-rolecard-d">بتعمل جمعية، بتطلع كود ليها، وبتأكد إن الفلوس وصلت</span></button>' +
            '<button type="button" class="jme-rolecard" data-act="role-member"><span class="jme-rolecard-t">عضو</span><span class="jme-rolecard-d">بتدخل باسمك وكود الجمعية اللي وصلك</span></button>' +
            '</div>';
    }

    function trashIcon() {
        return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V5h6v2"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v5"/><path d="M14 11v5"/></svg>';
    }

    function authScreen() {
        return '<div>' +
            '<div class="jme-topbar"><span class="jme-topbar-t">رئيس الجمعية</span><button type="button" class="jme-leave" data-act="leave">خروج</button></div>' +
            '<p class="jme-role-lead">' + (ui.authMode === 'up' ? 'حساب جديد' : 'دخول') + '</p>' +
            '<div class="jme-field"><label for="amail">الإيميل</label><input id="amail" type="email" dir="ltr" value="' + esc(ui.authEmail) + '"></div>' +
            '<div class="jme-field"><label for="apass">الباسورد</label><input id="apass" type="password" dir="ltr" value="' + esc(ui.authPass) + '"></div>' +
            (ui.authError ? '<p class="jme-error">' + esc(ui.authError) + '</p>' : '') +
            '<button type="button" class="jme-primary" data-act="auth-submit"' + (ui.authBusy ? ' disabled' : '') + '>' +
            (ui.authBusy ? '...' : (ui.authMode === 'up' ? 'اعمل الحساب' : 'دخول')) + '</button>' +
            '<button type="button" class="jme-ghost jme-code-new" data-act="auth-mode">' + (ui.authMode === 'up' ? 'عندي حساب' : 'إنشاء حساب جديد') + '</button>' +
            '</div>';
    }

    function circlesScreen() {
        var rows = state.circles.map(function (c) {
            var pending = (c.pending != null ? c.pending : pendingCount(c));
            var count = (c.count != null ? c.count : c.members.length);
            return '<div class="jme-pickrow">' +
                '<button type="button" class="jme-pick" data-act="enter-circle" data-id="' + esc(c.id) + '">' +
                '<span class="jme-pick-main"><span class="jme-name">' + esc(c.name) + '</span>' +
                '<span class="jme-dim jme-pick-sub">كود ' + esc(c.code) + ' · ' + count + ' عضو' + (pending ? ' · ' + pending + ' مستني' : '') + '</span></span>' +
                '<span class="jme-pick-go" aria-hidden="true">›</span></button>' +
                '<button type="button" class="jme-trash" data-act="ask-delete" data-id="' + esc(c.id) + '" aria-label="احذف ' + esc(c.name) + '">' + trashIcon() + '</button>' +
                '</div>';
        }).join('');
        var doomed = ui.confirmDelete ? circleOf(ui.confirmDelete) : null;
        var confirmPanel = doomed ? '<div class="jme-danger">' +
            '<div class="jme-danger-t">تحذف «' + esc(doomed.name) + '»؟</div>' +
            '<div class="jme-danger-d">كل اللي جواها هيتشال معاها: الأعضاء والدفعات والسجل كله. مش هينفع ترجّعها.</div>' +
            '<div class="jme-row2">' +
            '<button type="button" class="jme-danger-b" data-act="delete-circle" data-id="' + esc(doomed.id) + '">احذف الجمعية</button>' +
            '<button type="button" class="jme-ghost" data-act="cancel-delete">إلغاء</button>' +
            '</div></div>' : '';
        return '<div>' +
            '<div class="jme-topbar"><span class="jme-topbar-t">جمعياتك</span><button type="button" class="jme-leave" data-act="leave">خروج</button></div>' +
            (rows ? '<div class="jme-picker">' + rows + '</div>' : '<p class="jme-fine jme-fine-top">لسه مفيش جمعية. اضغط «إضافة جمعية» واكتب اسمها، وهتطلع لك بكود.</p>') +
            confirmPanel +
            addSheet() +
            '<button type="button" class="jme-ghost jme-newcircle" data-act="add-circle">إضافة جمعية</button>' +
            '</div>';
    }

    function circleScreen(circle) {
        var rows = circle.members.map(function (m) {
            var st = memberStatus(circle, m);
            return '<button type="button" class="jme-row" data-act="open" data-id="' + esc(m.id) + '">' +
                '<span class="jme-name">' + esc(m.name) + '</span>' +
                '<span class="jme-dim jme-cell-c">' + (m.freq ? FREQ_ONE[m.freq] : '—') + '</span>' +
                '<span class="jme-cell-n">' + (m.installment ? money(m.installment) : '—') + '</span>' +
                '<span class="jme-cell-n">' + (m.total ? money(m.total) : '—') + '</span>' +
                '<span class="jme-cell-s">' + badgeShort(m.joined ? st : 'none') + '</span>' +
                '</button>';
        }).join('');
        var pending = pendingCount(circle);
        return '<div>' +
            '<button type="button" class="jme-back" data-act="back-circles"><span aria-hidden="true">›</span> جمعياتك</button>' +
            '<div class="jme-topbar"><span class="jme-topbar-t">' + esc(circle.name) + '</span><button type="button" class="jme-leave" data-act="leave">خروج</button></div>' +
            '<div class="jme-codecard">' +
            '<div class="jme-code-lb">كود الجمعية</div>' +
            '<div class="jme-code" dir="ltr">' + esc(circle.code) + '</div>' +
            '<div class="jme-code-actions">' +
            '<button type="button" class="jme-share" data-act="copy-circle" data-id="' + esc(circle.id) + '">انسخ الكود</button>' +
            '<a class="jme-share" href="' + shareLink('كود ' + circle.name + ': ' + circle.code + '\nادخل التطبيق، اختار «عضو»، واكتب اسمك والكود.') + '" target="_blank" rel="noreferrer">ابعته على واتساب</a>' +
            '</div></div>' +
            '<div class="jme-chips"><span>' + circle.members.length + ' عضو</span><span>المتوقع من الشهرانيين ' + money(expectedMonthly(circle)) + ' ج.م</span></div>' +
            (pending ? '<div class="jme-msgbar">' + pending + ' دفعة مستنية تأكيدك</div>' : '') +
            (circle.members.length
                ? '<div class="jme-thead"><span>الاسم</span><span class="jme-cell-c">المدة</span><span class="jme-cell-n">الدفع</span><span class="jme-cell-n">القبض النهائي</span><span class="jme-cell-s">الحالة</span></div>' + rows
                : '<p class="jme-fine">لسه محدش دخل. ابعت الكود لأهل الجمعية وهما هيسجلوا لوحدهم.</p>') +
            '<div class="jme-add"><input id="newname" type="text" aria-label="اسم العضو الجديد" value="' + esc(ui.draft) + '"><button type="button" class="jme-btn-solid" data-act="add-name">أضف اسم</button></div>' +
            addSheet() +
            '<button type="button" class="jme-ghost jme-newcircle" data-act="add-circle">إضافة جمعية</button>' +
            '</div>';
    }

    function monthNav(circle) {
        var idx = ui.monthIndex;
        var mk = circle.months[idx];
        return '<div class="jme-mnav">' +
            '<button type="button" class="jme-mnav-b" data-act="month-prev"' + (idx > 0 ? '' : ' disabled') + '>السابق</button>' +
            '<span class="jme-mnav-l">' + monthLabel(mk) + '</span>' +
            '<button type="button" class="jme-mnav-b" data-act="month-next"' + (idx < circle.months.length - 1 ? '' : ' disabled') + '>التالي</button>' +
            '</div>';
    }

    function monthTable(circle, member, mode) {
        var mk = circle.months[ui.monthIndex];
        var n = unitsOf(member.freq, mk);
        var rows = '';
        for (var u = 1; u <= n; u += 1) {
            var rec = unitRec(circle, member.id, mk, u);
            var st = statusOf(rec);
            var paidCell = st === 'both' || st === 'wait'
                ? '<span class="jme-mt-n">' + money((rec && rec.amount) || member.installment) + '</span>'
                : '<span class="jme-mt-none">—</span>';
            var gotCell;
            if (rec && rec.c) {
                gotCell = '<span class="jme-mt-n">' + money(rec.c) + '</span>' +
                    (mode === 'head' ? '<button type="button" class="jme-unit-undo" data-act="uncollect" data-id="' + member.id + '" data-unit="' + u + '">تراجع</button>' : '');
            } else if (mode === 'head') {
                gotCell = '<button type="button" class="jme-mt-set" data-act="collect" data-id="' + member.id + '" data-unit="' + u + '">سجل القبض</button>';
            } else {
                gotCell = '<span class="jme-mt-none">—</span>';
            }
            var acts = '';
            if (mode === 'head') {
                if (st === 'wait') {
                    acts = '<div class="jme-unit-acts">' +
                        '<button type="button" class="jme-primary jme-sm" data-act="confirm" data-id="' + member.id + '" data-unit="' + u + '">تأكيد الدفع</button>' +
                        '<button type="button" class="jme-ghost jme-sm" data-act="cancel-claim" data-id="' + member.id + '" data-unit="' + u + '">إلغاء الدفع</button>' +
                        '</div>';
                } else if (st === 'both') {
                    acts = '<div class="jme-unit-acts"><button type="button" class="jme-unit-undo" data-act="undo" data-id="' + member.id + '" data-unit="' + u + '">تراجع عن التأكيد</button></div>';
                } else if (st === 'canceled') {
                    acts = '<div class="jme-unit-note">الرئيس لغى الدفعة دي.</div>';
                }
            }
            rows += '<div class="jme-mt-w' + (st === 'wait' ? ' is-wait' : '') + '">' +
                '<div class="jme-mt-r">' +
                '<span class="jme-mt-lb">' + unitLabel(member.freq, u) + (mode === 'member' ? ' ' + badgeShort(st) : '') + '</span>' +
                paidCell +
                '<span class="jme-mt-got">' + gotCell + '</span>' +
                '</div>' + acts + '</div>';
        }
        return '<div class="jme-mt">' +
            '<div class="jme-mt-h"><span>المدة</span><span>المدفوع</span><span>المقبوض</span></div>' +
            rows + '</div>';
    }

    function monthSummary(circle, member) {
        var mk = circle.months[ui.monthIndex];
        var s = monthStats(circle, member, mk);
        return '<p class="jme-msum">اتدفع ' + s.paid + ' من ' + s.n + ' · ' + money(s.paidAmount) + ' ج.م' +
            (s.wait ? ' · مستني التأكيد ' + money(s.waitAmount) + ' ج.م' : '') + '</p>';
    }

    function editFreqButtons(member) {
        return '<div class="jme-seg">' + ['daily', 'weekly', 'monthly', 'yearly'].map(function (key) {
            return '<button type="button" class="jme-seg-b' + (member.freq === key ? ' is-on' : '') + '" data-act="edit-freq" data-id="' + key + '">' + FREQ_ONE[key] + '</button>';
        }).join('') + '</div>';
    }

    function memberForm(circle, member) {
        return '<div class="jme-sheet">' +
            '<div class="jme-field"><label>الدفع</label>' + editFreqButtons(member) + '</div>' +
            '<div class="jme-row2">' +
            '<div class="jme-field"><label for="medit-inst">المبلغ</label><input id="medit-inst" inputmode="numeric" value="' + esc(ui.editInst) + '"></div>' +
            '<div class="jme-field"><label for="medit-total">المبلغ الكلي</label><input id="medit-total" inputmode="numeric" value="' + esc(ui.editTotal) + '"></div>' +
            '</div>' +
            (ui.editError ? '<p class="jme-error">' + esc(ui.editError) + '</p>' : '') +
            '<button type="button" class="jme-primary" data-act="save-member" data-id="' + esc(member.id) + '">حفظ</button>' +
            '</div>';
    }

    function memberPage(circle, member) {
        var ready = !!member.freq;
        var editing = !ready || ui.editId === member.id;
        var body;
        if (editing) {
            body = memberForm(circle, member) +
                (ready ? monthSummary(circle, member) + monthTable(circle, member, 'head') : '');
        } else {
            body = monthNav(circle) +
                monthSummary(circle, member) +
                monthTable(circle, member, 'head') +
                '<button type="button" class="jme-ghost jme-code-new" data-act="edit-member" data-id="' + esc(member.id) + '">تعديل الدفع والمبلغ</button>';
        }
        return '<div>' +
            '<div class="jme-topbar"><span class="jme-topbar-t">' + esc(circle.name) + '</span><button type="button" class="jme-leave" data-act="leave">خروج</button></div>' +
            '<button type="button" class="jme-back" data-act="close-detail"><span aria-hidden="true">›</span> رجوع للقائمة</button>' +
            '<div class="jme-who"><div class="jme-av" aria-hidden="true">' + esc(member.name.slice(0, 1)) + '</div>' +
            '<div><div class="jme-who-name">' + esc(member.name) + '</div>' +
            '<div class="jme-who-sub">' + (ready ? FREQ[member.freq] + ' · ' + money(member.installment) + ' ج.م · القبض النهائي ' + money(member.total) + ' ج.م' : 'لسه مفيش دفع متسجل له') + '</div></div></div>' +
            (member.joined
                ? '<div class="jme-linkbar">' + linkIcon() + '<div>متوصل بيك<small>سجل بكود الجمعية، وسجله مربوط بسجلك.</small></div></div>'
                : '<div class="jme-linkbar is-off">' + linkIcon() + '<div>سجلته إنت بإيدك<small>ابعتله كود الجمعية لو عايزه يشوف سجله بنفسه.</small></div></div>') +
            body +
            '</div>';
    }

    function freqButtons() {
        return '<div class="jme-seg">' + ['daily', 'weekly', 'monthly', 'yearly'].map(function (key) {
            return '<button type="button" class="jme-seg-b' + (ui.join.freq === key ? ' is-on' : '') + '" data-act="freq" data-id="' + key + '">' + FREQ_ONE[key] + '</button>';
        }).join('') + '</div>';
    }

    function joinScreen() {
        return '<div>' +
            '<button type="button" class="jme-back" data-act="leave"><span aria-hidden="true">›</span> رجوع</button>' +
            '<p class="jme-role-lead">ادخل جمعيتك</p>' +
            '<p class="jme-fine jme-fine-top">كود الجمعية بيجي من رئيسها. اكتبه مع اسمك، وهتخش جمعيته على طول.</p>' +
            '<div class="jme-field"><label for="jname">الاسم</label><input id="jname" value="' + esc(ui.join.name) + '"></div>' +
            '<div class="jme-field"><label for="jcode">كود الجمعية</label><input id="jcode" inputmode="numeric" maxlength="6" dir="ltr" value="' + esc(ui.join.code) + '"></div>' +
            '<div class="jme-field"><label>الدفع</label>' + freqButtons() + '</div>' +
            '<div class="jme-row2">' +
            '<div class="jme-field"><label for="jinst">المبلغ</label><input id="jinst" inputmode="numeric" value="' + esc(ui.join.installment) + '"></div>' +
            '<div class="jme-field"><label for="jtotal">المبلغ الكلي</label><input id="jtotal" inputmode="numeric" value="' + esc(ui.join.total) + '"></div>' +
            '</div>' +
            (ui.joinError ? '<p class="jme-error">' + esc(ui.joinError) + '</p>' : '') +
            '<button type="button" class="jme-primary" data-act="join">ادخل الجمعية</button>' +
            '</div>';
    }

    function memberPageView(circle, person) {
        var mk = circle.months[ui.monthIndex];
        var s = monthStats(circle, person, mk);
        var openUnits = s.due + s.canceled;
        var box;
        if (s.wait > 0) {
            box = '<div class="jme-alert"><div class="jme-alert-t"><span class="jme-alert-ic" aria-hidden="true">!</span> مستني تأكيد الرئيس</div>' +
                '<div class="jme-alert-d">سجلت ' + money(s.waitAmount) + ' ج.م. لحد ما رئيس الجمعية يأكد، الدفعة مش محسوبة.</div></div>';
        }
        if (openUnits > 0) {
            box = (box || '') + '<div class="jme-claimbox">' +
                '<div class="jme-field"><label for="pamount">المبلغ اللي دفعته</label><input id="pamount" inputmode="numeric" value="' + esc(ui.claimAmount) + '"></div>' +
                '<button type="button" class="jme-primary" data-act="member-claim">دفعت</button>' +
                '</div>';
        }
        if (!box) {
            box = '<div class="jme-ok"><span class="jme-ok-ic" aria-hidden="true">✓</span> كل دفعات ' + monthLabel(mk, true) + ' متأكدة.</div>';
        }
        return '<div>' +
            '<div class="jme-topbar"><span class="jme-topbar-t">عضو في ' + esc(circle.name) + '</span><button type="button" class="jme-leave" data-act="leave">خروج</button></div>' +
            '<div class="jme-linkbar">' + linkIcon() + '<div>متوصل برئيس الجمعية · كود الجمعية ' + esc(circle.code) + '<small>سجلك مربوط بسجله. أي دفعة بتتأكد من الطرفين.</small></div></div>' +
            '<div class="jme-chips"><span>' + FREQ[person.freq] + '</span><span>' + money(person.installment) + ' ج.م</span><span>القبض النهائي ' + money(person.total) + ' ج.م</span></div>' +
            monthNav(circle) +
            monthSummary(circle, person) +
            monthTable(circle, person, 'member') +
            box +
            '</div>';
    }

    function render() {
        var app = document.getElementById('app');
        var s = session();
        var html;
        if (!s.role) {
            html = roleScreen();
        } else if (s.role === 'head') {
            var openCircle = s.circleId ? circleOf(s.circleId) : null;
            if (!ui.authed) {
                html = authScreen();
            } else if (!openCircle) {
                html = circlesScreen();
            } else if (ui.openId) {
                var open = memberOf(openCircle, ui.openId);
                html = open ? memberPage(openCircle, open) : circleScreen(openCircle);
            } else {
                html = circleScreen(openCircle);
            }
        } else {
            var circle = s.circleId ? circleOf(s.circleId) : null;
            var person = circle ? memberOf(circle, s.memberId) : null;
            html = (circle && person) ? memberPageView(circle, person) : joinScreen();
        }
        app.innerHTML = html;
        bind();
    }

    function bind() {
        var pay = document.getElementById('pamount');
        if (pay) pay.addEventListener('input', function () { ui.claimAmount = this.value; });
        var name = document.getElementById('jname');
        if (name) name.addEventListener('input', function () { ui.join.name = this.value; ui.joinError = ''; });
        var code = document.getElementById('jcode');
        if (code) code.addEventListener('input', function () { ui.join.code = this.value; ui.joinError = ''; });
        var inst = document.getElementById('jinst');
        if (inst) inst.addEventListener('input', function () { ui.join.installment = this.value; });
        var total = document.getElementById('jtotal');
        if (total) total.addEventListener('input', function () { ui.join.total = this.value; });
        var mInst = document.getElementById('medit-inst');
        if (mInst) mInst.addEventListener('input', function () { ui.editInst = this.value; ui.editError = ''; });
        var mTotal = document.getElementById('medit-total');
        if (mTotal) mTotal.addEventListener('input', function () { ui.editTotal = this.value; });
        var amail = document.getElementById('amail');
        if (amail) amail.addEventListener('input', function () { ui.authEmail = this.value; ui.authError = ''; });
        var apass = document.getElementById('apass');
        if (apass) apass.addEventListener('input', function () { ui.authPass = this.value; ui.authError = ''; });
        var newName = document.getElementById('newname');
        if (newName) {
            newName.addEventListener('input', function () { ui.draft = this.value; });
            newName.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); addName(); } });
        }
        var cname = document.getElementById('cname');
        if (cname) {
            cname.addEventListener('input', function () { ui.circleName = this.value; });
            cname.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); createCircle(); } });
        }
    }

    /* ---------- actions ---------- */

    async function createCircle() {
        var name = String(ui.circleName || '').trim();
        if (!name || ui.busy) return;
        ui.busy = true;
        render();
        var res = await db.rpc('jameya_create_circle', { p_name: name });
        ui.busy = false;
        if (res.error) { ui.authError = res.error.message; render(); return; }
        ui.adding = false;
        ui.circleName = '';
        await refreshCircles();
        await openCircle(res.data.id);
    }

    async function addName() {
        var name = String(ui.draft || '').trim();
        var circleId = state.session.circleId;
        if (!name || !circleId || ui.busy) return;
        ui.busy = true;
        render();
        var res = await db.rpc('jameya_add_member', {
            p_circle: circleId, p_name: name, p_freq: '', p_inst: 0, p_total: 0
        });
        ui.busy = false;
        if (res.error) { flash(res.error.message); render(); return; }
        ui.draft = '';
        ui.openId = res.data.id;
        ui.editId = res.data.id;
        ui.editError = '';
        ui.editInst = '';
        ui.editTotal = '';
        await openCircle(circleId);
        ui.openId = res.data.id;
        render();
    }

    async function saveMember(circle, id) {
        var member = memberOf(circle, id);
        if (!member || ui.busy) return;
        var inst = Number(String(ui.editInst || '').replace(/[^0-9]/g, ''));
        var total = Number(String(ui.editTotal || '').replace(/[^0-9]/g, ''));
        if (!member.freq) { ui.editError = 'اختار الدفع: يوم، أسبوع، شهر، ولا سنة.'; render(); return; }
        if (!inst) { ui.editError = 'اكتب المبلغ اللي بيدفعه.'; render(); return; }
        ui.busy = true;
        render();
        var res = await db.rpc('jameya_set_member', {
            p_member: id, p_freq: member.freq, p_inst: inst, p_total: total || member.total
        });
        ui.busy = false;
        if (res.error) { ui.editError = res.error.message; render(); return; }
        ui.editId = null;
        ui.editError = '';
        await openCircle(state.session.circleId);
        ui.openId = id;
        render();
    }

    async function join() {
        var name = String(ui.join.name || '').trim();
        var code = String(ui.join.code || '').trim();
        var installment = Number(String(ui.join.installment || '').replace(/[^0-9]/g, ''));
        var total = Number(String(ui.join.total || '').replace(/[^0-9]/g, ''));
        if (!name) { ui.joinError = 'اكتب اسمك.'; render(); return; }
        if (!code) { ui.joinError = 'اكتب كود الجمعية اللي وصلك من رئيسها.'; render(); return; }
        if (!ui.join.freq) { ui.joinError = 'اختار الدفع: يوم، أسبوع، شهر، ولا سنة.'; render(); return; }
        if (!installment) { ui.joinError = 'اكتب المبلغ اللي بتدفعه.'; render(); return; }
        if (ui.busy) return;
        ui.busy = true;
        render();
        var res = await db.rpc('jameya_join_circle', {
            p_code: code, p_name: name, p_freq: ui.join.freq, p_inst: installment, p_total: total
        });
        ui.busy = false;
        if (res.error) {
            var msg = String(res.error.message || '');
            ui.joinError = msg.indexOf('no such code') > -1
                ? 'مفيش جمعية بالكود ده. خد كود الجمعية من رئيسها الأول.'
                : msg;
            render();
            return;
        }
        localStorage.setItem(MEMBER_KEY, res.data.token);
        ui.joinError = '';
        ui.claimAmount = '';
        await memberLoad();
    }

    async function memberClaim() {
        var s = session();
        var circle = s.circleId ? circleOf(s.circleId) : null;
        var person = circle ? memberOf(circle, s.memberId) : null;
        var token = localStorage.getItem(MEMBER_KEY);
        if (!person || !token || ui.busy) return;
        var mk = circle.months[ui.monthIndex];
        var n = unitsOf(person.freq, mk);
        var amount = Number(String(ui.claimAmount === '' ? person.installment : ui.claimAmount).replace(/[^0-9]/g, ''));
        if (!amount) return;
        var target = 0;
        for (var u = 1; u <= n; u += 1) {
            var st = statusOf(unitRec(circle, person.id, mk, u));
            if (st === 'none' || st === 'canceled') { target = u; break; }
        }
        if (!target) return;
        ui.busy = true;
        render();
        var res = await db.rpc('jameya_member_claim', {
            p_token: token, p_month: mk, p_unit: target, p_amount: amount, p_day: todayDay()
        });
        ui.busy = false;
        if (res.error) { flash(res.error.message); render(); return; }
        ui.claimAmount = '';
        await memberLoad();
    }

    function leave() {
        state.session = { role: null, circleId: null, memberId: null };
        ui.circleId = null;
        ui.openId = null;
        ui.adding = false;
        ui.joinError = '';
        ui.authError = '';
        render();
    }

    var toastTimer = null;
    function flash(text) {
        var el = document.getElementById('toast');
        if (!el) {
            el = document.createElement('div');
            el.id = 'toast';
            el.className = 'jme-toast';
            document.body.appendChild(el);
        }
        el.textContent = text;
        el.classList.add('is-on');
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, 2200);
    }
    function copyText(text, label) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(function () { flash(label + ': ' + text); }, function () { flash(label + ': ' + text); });
        } else flash(label + ': ' + text);
    }

    document.addEventListener('click', function (event) {
        var el = event.target.closest('[data-act]');
        if (!el) return;
        var act = el.getAttribute('data-act');
        var id = el.getAttribute('data-id');
        var unit = Number(el.getAttribute('data-unit'));
        var s = session();
        var circle = s.circleId ? circleOf(s.circleId) : null;
        var mk = circle ? circle.months[ui.monthIndex] : null;

        if (act === 'role-head') {
            state.session = { role: 'head', circleId: null, memberId: null };
            ui.adding = false;
            ui.authError = '';
            if (ui.authed) refreshCircles(); else render();
        } else if (act === 'role-member') {
            state.session = { role: 'member', circleId: null, memberId: null };
            ui.joinError = '';
            save();
            render();
        } else if (act === 'leave') {
            leave();
        } else if (act === 'enter-circle') {
            var c = circleOf(id);
            if (c) {
                state.session = { role: 'head', circleId: c.id, memberId: null };
                ui.openId = null;
                ui.monthIndex = circleIndex(c);
                save();
                render();
            }
        } else if (act === 'back-circles') {
            state.session = { role: 'head', circleId: null, memberId: null };
            ui.openId = null;
            save();
            render();
        } else if (act === 'ask-delete') {
            ui.confirmDelete = id;
            ui.adding = false;
            render();
        } else if (act === 'cancel-delete') {
            ui.confirmDelete = null;
            render();
        } else if (act === 'delete-circle') {
            ui.confirmDelete = null;
            ui.openId = null;
            state.session = { role: 'head', circleId: null, memberId: null };
            db.rpc('jameya_delete_circle', { p_id: id }).then(function (res) {
                if (res.error) flash(res.error.message);
                refreshCircles();
            });
            render();
        } else if (act === 'add-circle') {
            ui.adding = true;
            ui.circleName = '';
            ui.openId = null;
            render();
        } else if (act === 'cancel-add') {
            ui.adding = false;
            ui.circleName = '';
            render();
        } else if (act === 'create-circle') {
            createCircle();
        } else if (act === 'open') {
            ui.openId = id;
            ui.monthIndex = circle ? circleIndex(circle) : 0;
            render();
        } else if (act === 'close-detail') {
            ui.openId = null;
            render();
        } else if (act === 'month-prev') {
            ui.monthIndex = Math.max(0, ui.monthIndex - 1);
            render();
        } else if (act === 'month-next') {
            ui.monthIndex = Math.min(circle.months.length - 1, ui.monthIndex + 1);
            render();
        } else if (act === 'auth-mode') {
            ui.authMode = ui.authMode === 'up' ? 'in' : 'up';
            ui.authError = '';
            render();
        } else if (act === 'auth-submit') {
            authSubmit();
        } else if (act === 'confirm') {
            headPatch('confirm', id, mk, unit);
        } else if (act === 'cancel-claim') {
            headPatch('cancel', id, mk, unit);
        } else if (act === 'undo') {
            headPatch('undo', id, mk, unit);
        } else if (act === 'collect') {
            headPatch('collect', id, mk, unit);
        } else if (act === 'uncollect') {
            headPatch('uncollect', id, mk, unit);
        } else if (act === 'add-name') {
            addName();
        } else if (act === 'edit-member') {
            var emm = memberOf(circle, id);
            ui.editId = id;
            ui.editError = '';
            ui.editInst = emm && emm.installment ? String(emm.installment) : '';
            ui.editTotal = emm && emm.total ? String(emm.total) : '';
            render();
        } else if (act === 'edit-freq') {
            var em = memberOf(circle, ui.editId);
            if (em) {
                em.freq = id;
                save();
                render();
            }
        } else if (act === 'save-member') {
            saveMember(circle, id);
        } else if (act === 'freq') {
            ui.join.freq = id;
            render();
        } else if (act === 'join') {
            join();
        } else if (act === 'member-claim') {
            memberClaim();
        } else if (act === 'copy-circle') {
            var cc = circleOf(id);
            if (cc) copyText(cc.code, 'كود ' + cc.name);
        }
    });


    var resetBtn = document.getElementById('reset');
    if (resetBtn) resetBtn.addEventListener('click', function () {
        if (!confirm('هتمسح كل حاجة على الجهاز ده: الجمعيات والأعضاء والدفعات. مش هينفع ترجّع.')) return;
        state = blank();
        ui.openId = null;
        ui.adding = false;
        ui.joinError = '';
        ui.confirmDelete = null;
        save();
        render();
    });

    async function authSubmit() {
        var email = String(ui.authEmail || '').trim();
        var pass = String(ui.authPass || '');
        if (!email || !pass) { ui.authError = 'اكتب الإيميل والباسورد.'; render(); return; }
        if (ui.authBusy) return;
        ui.authBusy = true;
        ui.authError = '';
        render();
        var res = ui.authMode === 'up'
            ? await db.auth.signUp({ email: email, password: pass })
            : await db.auth.signInWithPassword({ email: email, password: pass });
        ui.authBusy = false;
        if (res.error) { ui.authError = res.error.message; render(); return; }
        if (ui.authMode === 'up' && !(res.data && res.data.session)) {
            ui.authError = 'بعتنا لك إيميل تأكيد. افتحه وبعدين ادخل.';
            ui.authMode = 'in';
            render();
            return;
        }
        ui.authed = true;
        ui.authPass = '';
        state.session = { role: 'head', circleId: null, memberId: null };
        await refreshCircles();
    }

    async function boot() {
        render();
        var res = await db.auth.getSession();
        var signed = res && res.data && res.data.session;
        var token = localStorage.getItem(MEMBER_KEY);
        if (signed) {
            ui.authed = true;
            state.session = { role: 'head', circleId: null, memberId: null };
            await refreshCircles();
        } else if (token) {
            await memberLoad();
        } else {
            render();
        }
    }

    /* ---------- install ---------- */

    var deferred = null;
    var installBtn = document.getElementById('install');
    function standalone() {
        return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
    }
    function hideInstall() {
        if (installBtn) installBtn.style.display = 'none';
    }
    function showInstall() {
        if (installBtn) installBtn.style.display = '';
    }
    window.addEventListener('beforeinstallprompt', function (event) {
        event.preventDefault();
        deferred = event;
        showInstall();
    });
    window.addEventListener('appinstalled', function () {
        deferred = null;
        hideInstall();
    });
    if (installBtn) {
        installBtn.addEventListener('click', function () {
            if (!deferred) return;
            var promptEvent = deferred;
            deferred = null;
            try { promptEvent.prompt(); } catch (e) { return; }
            if (promptEvent.userChoice && promptEvent.userChoice.then) {
                promptEvent.userChoice.then(function (choice) {
                    if (choice && choice.outcome === 'accepted') hideInstall();
                }).catch(function () {});
            }
        });
    }
    if (standalone()) hideInstall();

    /* ---------- service worker ---------- */

    if ('serviceWorker' in navigator) {
        window.addEventListener('load', function () {
            navigator.serviceWorker.register('sw11.js').catch(function () { /* no worker: the app still works */ });
        });
    }

    boot();
})();
