(function () {
    'use strict';

    var KEY = 'jameya.v5';
    var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    var CIRCLE = {
        current: '2026-12',
        months: ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05']
    };
    var FREQ = { daily: 'دفع يومي', weekly: 'دفع أسبوعي', monthly: 'دفع شهري', yearly: 'دفع سنوي' };
    var FREQ_SHORT = { daily: 'يومي', weekly: 'أسبوعي', monthly: 'شهري', yearly: 'سنوي' };
    var FREQ_ONE = { daily: 'يوم', weekly: 'أسبوع', monthly: 'شهر', yearly: 'سنة' };
    var FREQ_LABEL = { daily: 'يوم', weekly: 'أسبوع', monthly: 'شهر', yearly: 'سنة' };
    var PAID = { bg: 'rgba(115,168,154,.18)', fg: '#2f6b5c', line: 'rgba(115,168,154,.45)' };
    var WAIT = { bg: 'rgba(216,183,106,.26)', fg: '#6f5314', line: 'rgba(216,183,106,.6)' };
    var DUE = { bg: '#f6f2ef', fg: 'rgba(77,53,51,.55)', line: 'rgba(77,53,51,.12)' };
    var CAN = { bg: 'rgba(163,39,31,.08)', fg: '#8a4a44', line: 'rgba(163,39,31,.22)' };

    function esc(v) {
        return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function parts(key) { var p = key.split('-'); return { y: Number(p[0]), m: Number(p[1]) }; }
    function monthLabel(key, short) { var p = parts(key); return short ? MONTHS[p.m - 1] : MONTHS[p.m - 1] + ' ' + p.y; }
    function money(n) { return Number(n || 0).toLocaleString('en-US'); }
    function todayDay() { return new Date().getDate(); }
    function todayLabel() { var now = new Date(); return now.getDate() + ' ' + MONTHS[now.getMonth()]; }
    function statusOf(rec) {
        if (!rec) return 'none';
        if (rec.h) return 'both';
        if (rec.m && rec.canceled) return 'canceled';
        if (rec.m) return 'wait';
        return 'none';
    }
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
    function unitRec(mid, mk, u) { return state.records[recKey(mid, mk, u)]; }
    function monthStats(member, mk) {
        var n = unitsOf(member.freq, mk);
        var out = { n: n, paid: 0, wait: 0, canceled: 0, due: 0, paidAmount: 0, waitAmount: 0 };
        for (var i = 1; i <= n; i += 1) {
            var rec = unitRec(member.id, mk, i);
            var st = statusOf(rec);
            var amt = Number((rec && rec.amount) || member.installment || 0);
            if (st === 'both') { out.paid += 1; out.paidAmount += amt; }
            else if (st === 'wait') { out.wait += 1; out.waitAmount += amt; }
            else if (st === 'canceled') { out.canceled += 1; }
            else out.due += 1;
        }
        return out;
    }
    function monthStatus(member, mk) {
        var s = monthStats(member, mk);
        if (s.wait) return 'wait';
        if (s.paid === s.n) return 'both';
        if (s.paid > 0) return 'partial';
        if (s.canceled) return 'canceled';
        return 'none';
    }
    function linkIcon() {
        return '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M9.6 14.4l4.8-4.8"/><path d="M7.2 12.4l-1.6 1.6a3.4 3.4 0 0 0 4.8 4.8l1.6-1.6"/><path d="M16.8 11.6l1.6-1.6a3.4 3.4 0 0 0-4.8-4.8l-1.6 1.6"/></svg>';
    }
    function badgeShort(status) {
        var s = status === 'both' ? PAID : (status === 'wait' || status === 'partial') ? WAIT : status === 'canceled' ? CAN : DUE;
        var text = status === 'both' ? 'اتدفع' : status === 'wait' ? 'مستني' : status === 'partial' ? 'جزئي' : status === 'canceled' ? 'ملغي' : 'لسه';
        return '<i class="jme-badge" style="background:' + s.bg + ';color:' + s.fg + ';border-color:' + s.line + '">' + text + '</i>';
    }
    function badge(status) {
        var s = status === 'both' ? PAID : status === 'wait' ? WAIT : status === 'canceled' ? CAN : DUE;
        var text = status === 'both' ? 'اتدفع' : status === 'wait' ? 'مستني التأكيد' : status === 'canceled' ? 'ما اتأكدش' : 'لسه';
        return '<i class="jme-badge" style="background:' + s.bg + ';color:' + s.fg + ';border-color:' + s.line + '">' + text + '</i>';
    }

    var SEED_NAMES = ['أحمد سمير', 'محمود عبد العال', 'مصطفى الشريف', 'هشام فتحي', 'كريم صبري', 'عمرو حسن', 'سيد إبراهيم', 'طارق منير', 'ياسر عبد الله', 'وليد رمضان', 'شريف عادل', 'محمد الجندي'];
    var SEED_CODES = ['4101', '4102', '4103', '4104', '4105', '4106', '4107', '4108', '4109', '4110', '4111', '4112'];
    var SEED_JOINED = [false, true, true, true, false, true, true, false, true, false, false, false];
    var SEED2_NAMES = ['حسن العدل', 'إبراهيم سعد', 'عاطف رشدي'];
    var SEED2_CODES = ['5201', '5202', '5203'];

    function seed() {
        var heads = [
            { id: '4172', name: 'سامي عبد الحميد', circle: 'جمعية الشلة' },
            { id: '5093', name: 'محمد إبراهيم', circle: 'جمعية الحارة' }
        ];
        var members = SEED_NAMES.map(function (name, i) {
            return {
                id: 'm' + (i + 1), headId: '4172', name: name, code: SEED_CODES[i],
                freq: i === 1 ? 'weekly' : i === 4 ? 'daily' : 'monthly',
                installment: i === 1 ? 250 : i === 4 ? 40 : 1000,
                total: 12000, joined: SEED_JOINED[i]
            };
        }).concat(SEED2_NAMES.map(function (name, i) {
            return { id: 'n' + (i + 1), headId: '5093', name: name, code: SEED2_CODES[i], freq: 'monthly', installment: 500, total: 6000, joined: i === 0 };
        }));
        var records = {};
        var currentIndex = CIRCLE.months.indexOf(CIRCLE.current);
        var past = CIRCLE.months.slice(0, currentIndex);
        var unpaidNow = ['m1', 'm5', 'm8', 'm10'];
        members.forEach(function (member) {
            if (member.headId !== '4172') return;
            past.forEach(function (mk) {
                var n = unitsOf(member.freq, mk);
                for (var u = 1; u <= n; u += 1) {
                    records[recKey(member.id, mk, u)] = { m: 3, amount: member.installment, h: 3 };
                }
            });
            if (unpaidNow.indexOf(member.id) > -1) return;
            var nNow = unitsOf(member.freq, CIRCLE.current);
            var paidNow = member.freq === 'daily' ? 3 : nNow;
            for (var u2 = 1; u2 <= paidNow; u2 += 1) {
                records[recKey(member.id, CIRCLE.current, u2)] = { m: 4, amount: member.installment, h: 4 };
            }
        });
        records[recKey('m3', CIRCLE.current, 1)] = { m: 4, amount: 1000 };
        return { heads: heads, members: members, records: records, session: { role: null } };
    }

    var state = load();
    var ui = {
        openId: null, creating: false, pickingHead: false, draft: '', createDraft: '',
        createName: 'جمعية الشلة', createHead: '', createNames: SEED_NAMES.slice(),
        join: { name: '', code: '', freq: '', installment: '', total: '' },
        monthIndex: CIRCLE.months.indexOf(CIRCLE.current), claimAmount: '',
        joinError: '', flash: ''
    };

    function load() {
        try {
            var raw = localStorage.getItem(KEY);
            if (raw) {
                var parsed = JSON.parse(raw);
                if (parsed && Array.isArray(parsed.heads) && Array.isArray(parsed.members)) return parsed;
            }
        } catch (e) { /* storage unavailable: keep it in memory */ }
        return seed();
    }
    function save() {
        try {
            localStorage.setItem(KEY, JSON.stringify(state));
            setSaved('محفوظ على الجهاز ده.');
        } catch (e) {
            setSaved('المتصفح مش بيسمح بالحفظ هنا. التغييرات هتضيع لو قفلت الصفحة.');
        }
    }
    function setSaved(text) {
        var el = document.getElementById('saved');
        if (el) el.textContent = text;
    }

    var month = CIRCLE.current;
    var monthNo = CIRCLE.months.indexOf(month) + 1;
    function session() { return state.session || { role: null }; }
    function headOf(id) { return state.heads.filter(function (h) { return h.id === id; })[0] || null; }
    function memberOf(id) { return state.members.filter(function (m) { return m.id === id; })[0] || null; }
    function byCode(code) {
        var clean = String(code || '').trim();
        return state.members.filter(function (m) { return m.code === clean; })[0] || null;
    }
    function membersOf(headId) { return state.members.filter(function (m) { return m.headId === headId; }); }
    function counts(headId) {
        var out = { paid: 0, wait: 0, due: 0 };
        membersOf(headId).forEach(function (member) {
            var st = monthStatus(member, month);
            if (st === 'both') out.paid += 1;
            else if (st === 'wait') out.wait += 1;
            else out.due += 1;
        });
        return out;
    }
    function pendingClaims(headId, mk) {
        var list = [];
        membersOf(headId).forEach(function (member) {
            var n = unitsOf(member.freq, mk);
            for (var u = 1; u <= n; u += 1) {
                var rec = unitRec(member.id, mk, u);
                if (statusOf(rec) === 'wait') list.push({ member: member, unit: u, rec: rec });
            }
        });
        return list;
    }
    function expected(headId) {
        return membersOf(headId).reduce(function (sum, m) { return sum + Number(m.installment || 0); }, 0);
    }
    function expectedMonthly(headId) {
        return membersOf(headId).reduce(function (sum, m) {
            return m.freq === 'monthly' ? sum + Number(m.installment || 0) : sum;
        }, 0);
    }
    function patchUnit(mid, mk, unit, change) {
        var key = recKey(mid, mk, unit);
        var current = state.records[key] || {};
        var next = {};
        Object.keys(current).forEach(function (k) { next[k] = current[k]; });
        Object.keys(change).forEach(function (k) {
            if (change[k] === undefined) delete next[k];
            else next[k] = change[k];
        });
        state.records[key] = next;
        save();
        render();
    }
    function newDigits(taken, tries) {
        var n;
        var guard = 0;
        do {
            n = String(1000 + Math.floor(Math.random() * 9000));
            guard += 1;
        } while (taken.indexOf(n) > -1 && guard < 500);
        return n;
    }
    function newHeadId() {
        return newDigits(state.heads.map(function (h) { return h.id; }));
    }
    function newMemberCode() {
        return newDigits(state.members.map(function (m) { return m.code; }));
    }
    function shareLink(text) {
        return 'https://wa.me/?text=' + encodeURIComponent(text);
    }

    function roleScreen() {
        var html = '<div class="jme-role">' +
            '<p class="jme-role-lead">إنت مين في الجمعية؟</p>' +
            '<button type="button" class="jme-rolecard" data-act="role-head"><span class="jme-rolecard-t">أنا رئيس الجمعية</span><span class="jme-rolecard-d">بتعمل الجمعية، بتطلع كود لكل عضو، وبتأكد إن الفلوس وصلت</span></button>' +
            '<button type="button" class="jme-rolecard" data-act="role-member"><span class="jme-rolecard-t">أنا عضو</span><span class="jme-rolecard-d">بتدخل باسمك والكود اللي وصلك، وبتشوف سجلك إنت وبس</span></button>' +
            '<p class="jme-fine">مفيش باسورد ولا إيميل. البيانات بتتحفظ على الجهاز ده.</p>' +
            '<button type="button" class="jme-ghost jme-newcircle" data-act="new-circle">اعمل جمعية جديدة</button>' +
            '</div>';
        return html;
    }

    function headPicker() {
        var rows = state.heads.map(function (h) {
            return '<button type="button" class="jme-pick" data-act="enter-head" data-id="' + esc(h.id) + '">' +
                '<span>' + esc(h.circle) + '<i class="jme-sub">' + esc(h.name) + '</i></span>' +
                '<span class="jme-codechip" dir="ltr">' + esc(h.id) + '</span></button>';
        }).join('');
        return '<div><button type="button" class="jme-back" data-act="back-role"><span aria-hidden="true">›</span> رجوع</button>' +
            '<p class="jme-role-lead">الجمايع اللي على الجهاز</p>' +
            '<p class="jme-fine jme-fine-top">كل رئيس جمعية ليه كود خاص بيه. اختار جمعيتك.</p>' +
            '<div class="jme-namelist">' + rows + '</div></div>';
    }

    function createScreen() {
        var rows = ui.createNames.map(function (name, i) {
            return '<div class="jme-namerow"><span>' + esc(name) + '</span><button type="button" class="jme-x" data-act="drop-name" data-id="' + i + '" aria-label="امسح ' + esc(name) + '">×</button></div>';
        }).join('');
        return '<div>' +
            '<button type="button" class="jme-back" data-act="back-role"><span aria-hidden="true">›</span> رجوع</button>' +
            '<div class="jme-field"><label for="cname">اسم الجمعية</label><input id="cname" value="' + esc(ui.createName) + '"></div>' +
            '<div class="jme-field"><label for="chead">اسمك إنت (رئيس الجمعية)</label><input id="chead" value="' + esc(ui.createHead) + '"></div>' +
            '<div class="jme-sec"><span>الأسماء اللي هتبدأ بيها</span><span class="jme-sec-n">' + ui.createNames.length + '</span></div>' +
            '<div class="jme-namelist">' + rows + '</div>' +
            '<div class="jme-add"><input id="cdraft" type="text" aria-label="أضف اسم" value="' + esc(ui.createDraft) + '"><button type="button" class="jme-btn-solid" data-act="add-create-name">أضف اسم</button></div>' +
            '<button type="button" class="jme-primary" data-act="create-circle">اعمل الجمعية وطلع الأكواد</button>' +
            '<p class="jme-fine">كل عضو هيطلعله كود لوحده، وإنت اللي تبعتهوله.</p>' +
            '</div>';
    }

    function messagesBlock(headId) {
        var list = pendingClaims(headId, month);
        if (!list.length) return '';
        var items = list.map(function (claim) {
            return '<div class="jme-msg">' +
                '<div class="jme-msg-t">' + esc(claim.member.name) + ' — ' + unitLabel(claim.member.freq, claim.unit) + ' ' + monthLabel(month, true) + ' — ' + money(claim.rec.amount || claim.member.installment) + ' ج.م</div>' +
                '<div class="jme-msg-d">العضو بيقول إنه دفع. لحد ما تأكد، مش محسوب على حد.</div>' +
                '<div class="jme-msg-a">' +
                '<button type="button" class="jme-primary jme-sm" data-act="confirm" data-id="' + claim.member.id + '" data-unit="' + claim.unit + '">تأكيد الدفع</button>' +
                '<button type="button" class="jme-ghost jme-sm" data-act="cancel-claim" data-id="' + claim.member.id + '" data-unit="' + claim.unit + '">إلغاء</button>' +
                '</div></div>';
        }).join('');
        return '<div class="jme-msgs"><div class="jme-msgs-h"><span>رسايل</span><span class="jme-msgs-n">' + list.length + '</span></div>' + items + '</div>';
    }

    function headScreen(head) {
        var list = membersOf(head.id);
        var c = counts(head.id);
        var linked = list.filter(function (m) { return m.joined; }).length;
        var rows = list.map(function (member) {
            var st = monthStatus(member, month);
            return '<button type="button" class="jme-row" data-act="open" data-id="' + member.id + '">' +
                '<span class="jme-nm"><span class="jme-name">' + esc(member.name) + '</span>' +
                (member.joined ? '<span class="jme-link">' + linkIcon() + ' متوصل</span>' : '<span class="jme-nolink">لسه ما سجلش</span>') +
                '</span>' +
                '<span class="jme-dim">' + FREQ_LABEL[member.freq] + '</span>' +
                '<span>' + money(member.installment) + '</span>' +
                '<span class="jme-dim">' + money(member.total) + '</span>' +
                '<span>' + badgeShort(st) + '</span>' +
                '</button>';
        }).join('');
        var waiting = pendingClaims(head.id, month).length;
        var hint = waiting === 0
            ? 'مفيش رسايل مستنية. اضغط على أي اسم تشوف شهوره.'
            : waiting === 1
                ? 'فيه دفعة واحدة مستنية تأكيدك — الرسالة فوق.'
                : waiting + ' دفعات مستنية تأكيدك — الرسايل فوق.';
        return '<div>' +
            '<div class="jme-topbar"><span class="jme-topbar-t">رئيس الجمعية: ' + esc(head.name) + '</span><button type="button" class="jme-leave" data-act="leave">خروج</button></div>' +
            messagesBlock(head.id) +
            '<div class="jme-codecard">' +
            '<div class="jme-code-lb jme-code-title">' + esc(head.circle) + '</div>' +
            '<div class="jme-code-lb">كود رئيس الجمعية</div>' +
            '<div class="jme-code" dir="ltr">' + esc(head.id) + '</div>' +
            '<div class="jme-code-actions"><button type="button" class="jme-share" data-act="copy-head">انسخ الكود</button>' +
            '<a class="jme-share" href="' + shareLink('أنا ' + head.name + '، رئيس ' + head.circle + '. كود رئيس الجمعية: ' + head.id) + '" target="_blank" rel="noreferrer">شارك على واتساب</a></div>' +
            '<div class="jme-code-sub"><span class="jme-link">' + linkIcon() + ' ' + linked + ' من ' + list.length + ' سجلوا بالكود</span></div>' +
            '</div>' +
            '<div class="jme-chips"><span>' + list.length + ' عضو</span><span>' + linked + ' سجلوا بالكود</span><span>الشهر ' + monthNo + ' من ' + CIRCLE.months.length + '</span></div>' +
            '<div class="jme-monthbar"><div class="jme-mb-top"><span>الشهر الحالي</span><b>' + monthLabel(month) + '</b></div>' +
            '<div class="jme-stats"><div><b>' + c.paid + '</b><span>اتدفع</span></div><div><b>' + c.wait + '</b><span>مستني التأكيد</span></div><div><b>' + c.due + '</b><span>لسه</span></div>' +
            '<div class="jme-stat-tot"><b>' + money(expectedMonthly(head.id)) + ' ج.م</b><span>المتوقع من الشهرانيين</span></div></div></div>' +
            '<div class="jme-add"><input id="newname" type="text" aria-label="اسم العضو الجديد" value="' + esc(ui.draft) + '"><button type="button" class="jme-btn-solid" data-act="add-name">أضف اسم</button></div>' +
            '<div class="jme-thead" aria-hidden="true"><span>الاسم</span><span>المدة</span><span>الدفع</span><span>القبض النهائي</span><span>الحالة</span></div>' +
            '<div>' + rows + '</div>' +
            '<p class="jme-hint">' + hint + '</p>' +
            '<button type="button" class="jme-ghost jme-newcircle" data-act="new-circle">اعمل جمعية جديدة</button>' +
            '</div>';
    }

    function monthNav(mk) {
        var idx = CIRCLE.months.indexOf(mk);
        var prev = idx > 0;
        var next = idx < CIRCLE.months.length - 1;
        return '<div class="jme-mnav">' +
            '<button type="button" class="jme-mnav-b" data-act="month-prev"' + (prev ? '' : ' disabled') + '>السابق</button>' +
            '<span class="jme-mnav-l">' + monthLabel(mk) + '</span>' +
            '<button type="button" class="jme-mnav-b" data-act="month-next"' + (next ? '' : ' disabled') + '>التالي</button>' +
            '</div>';
    }

    function unitRows(member, mk, mode) {
        var n = unitsOf(member.freq, mk);
        var rows = '';
        for (var u = 1; u <= n; u += 1) {
            var rec = unitRec(member.id, mk, u);
            var st = statusOf(rec);
            var amount = money((rec && rec.amount) || member.installment);
            var acts = '';
            if (mode === 'head' && st === 'wait') {
                acts = '<div class="jme-unit-acts">' +
                    '<button type="button" class="jme-primary jme-sm" data-act="confirm" data-id="' + member.id + '" data-unit="' + u + '">تأكيد الدفع</button>' +
                    '<button type="button" class="jme-ghost jme-sm" data-act="cancel-claim" data-id="' + member.id + '" data-unit="' + u + '">إلغاء</button>' +
                    '</div>';
            } else if (mode === 'head' && st === 'both') {
                acts = '<div class="jme-unit-acts"><button type="button" class="jme-unit-undo" data-act="undo" data-id="' + member.id + '" data-unit="' + u + '">تراجع عن التأكيد</button></div>';
            } else if (st === 'canceled') {
                acts = '<div class="jme-unit-note">الرئيس لغى الدفعة دي.</div>';
            }
            rows += '<div class="jme-unit' + (st === 'wait' ? ' is-wait' : '') + '">' +
                '<div class="jme-unit-top"><span class="jme-unit-lb">' + unitLabel(member.freq, u) + '</span>' +
                '<span class="jme-unit-amt">' + amount + ' ج.م</span>' + badge(st) + '</div>' +
                acts + '</div>';
        }
        return rows;
    }

    function monthSummary(member, mk) {
        var s = monthStats(member, mk);
        return '<p class="jme-msum">اتدفع ' + s.paid + ' من ' + s.n + ' · ' + money(s.paidAmount) + ' ج.م' +
            (s.wait ? ' · مستني التأكيد ' + money(s.waitAmount) + ' ج.م' : '') + '</p>';
    }

    function memberPage(head, member) {
        var mk = CIRCLE.months[ui.monthIndex];
        return '<div>' +
            '<button type="button" class="jme-back" data-act="close-detail"><span aria-hidden="true">›</span> رجوع للقائمة</button>' +
            '<div class="jme-who"><div class="jme-av" aria-hidden="true">' + esc(member.name.slice(0, 1)) + '</div>' +
            '<div><div class="jme-who-name">' + esc(member.name) + '</div><div class="jme-who-sub">' + FREQ[member.freq] + ' · ' + money(member.installment) + ' ج.م · القبض النهائي ' + money(member.total) + ' ج.م</div></div></div>' +
            (member.joined
                ? '<div class="jme-linkbar">' + linkIcon() + '<div>متوصل بيك<small>سجل بالكود، وسجله مربوط بسجلك.</small></div></div>'
                : '<div class="jme-linkbar is-off">' + linkIcon() + '<div>لسه ما سجلش<small>ابعتله كوده. أول ما يسجل، هيتوصل بيك هنا.</small></div></div>') +
            '<div class="jme-codecard jme-codecard-sm">' +
            '<div class="jme-code-lb">كود العضو</div>' +
            '<div class="jme-code" dir="ltr">' + esc(member.code) + '</div>' +
            '<div class="jme-code-actions"><button type="button" class="jme-share" data-act="copy-member" data-id="' + member.id + '">انسخ الكود</button>' +
            '<a class="jme-share" href="' + shareLink('كودك في ' + head.circle + ': ' + member.code + '\nادخل التطبيق، اختار «أنا عضو»، واكتب اسمك والكود.') + '" target="_blank" rel="noreferrer">ابعتهوله على واتساب</a></div>' +
            '<button type="button" class="jme-ghost jme-code-new" data-act="new-code" data-id="' + member.id + '">كود جديد للعضو</button>' +
            '</div>' +
            monthNav(mk) +
            monthSummary(member, mk) +
            '<div class="jme-units">' + unitRows(member, mk, 'head') + '</div>' +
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
            '<p class="jme-fine jme-fine-top">الكود بيجي من رئيس الجمعية على واتساب. اكتبه مع اسمك، وهتخش جمعيته على طول.</p>' +
            '<div class="jme-field"><label for="jname">الاسم</label><input id="jname" value="' + esc(ui.join.name) + '"></div>' +
            '<div class="jme-field"><label for="jcode">الكود</label><input id="jcode" inputmode="numeric" maxlength="6" dir="ltr" value="' + esc(ui.join.code) + '"></div>' +
            '<div class="jme-field"><label>الدفع</label>' + freqButtons() + '</div>' +
            '<div class="jme-row2">' +
            '<div class="jme-field"><label for="jinst">المبلغ</label><input id="jinst" inputmode="numeric" value="' + esc(ui.join.installment) + '"></div>' +
            '<div class="jme-field"><label for="jtotal">المبلغ الكلي</label><input id="jtotal" inputmode="numeric" value="' + esc(ui.join.total) + '"></div>' +
            '</div>' +
            (ui.joinError ? '<p class="jme-error">' + esc(ui.joinError) + '</p>' : '') +
            '<button type="button" class="jme-primary" data-act="join">ادخل الجمعية</button>' +
            '</div>';
    }

    function memberPageView(head, person) {
        var mk = CIRCLE.months[ui.monthIndex];
        var s = monthStats(person, mk);
        var openUnits = s.due + s.canceled;
        var box;
        if (openUnits > 0) {
            box = '<div class="jme-claimbox">' +
                '<div class="jme-field"><label for="pamount">المبلغ اللي دفعته</label><input id="pamount" inputmode="numeric" value="' + esc(ui.claimAmount === '' ? String(person.installment) : ui.claimAmount) + '"></div>' +
                '<button type="button" class="jme-primary" data-act="member-claim">دفعت</button>' +
                '</div>';
        } else if (s.wait > 0) {
            box = '<div class="jme-alert"><div class="jme-alert-t"><span class="jme-alert-ic" aria-hidden="true">!</span> مستني تأكيد الرئيس</div>' +
                '<div class="jme-alert-d">سجلت ' + money(s.waitAmount) + ' ج.م. لحد ما رئيس الجمعية يأكد، الدفعة مش محسوبة.</div></div>';
        } else {
            box = '<div class="jme-ok"><span class="jme-ok-ic" aria-hidden="true">✓</span> كل دفعات ' + monthLabel(mk, true) + ' متأكدة.</div>';
        }
        return '<div>' +
            '<div class="jme-topbar"><span class="jme-topbar-t">عضو في ' + esc(head.circle) + '</span><button type="button" class="jme-leave" data-act="leave">خروج</button></div>' +
            '<div class="jme-linkbar">' + linkIcon() + '<div>متوصل برئيس الجمعية: ' + esc(head.name) + ' · كود ' + esc(head.id) + '<small>سجلك مربوط بسجله. أي دفعة بتتأكد من الطرفين.</small></div></div>' +
            '<div class="jme-chips"><span>' + FREQ[person.freq] + '</span><span>' + money(person.installment) + ' ج.م</span><span>القبض النهائي ' + money(person.total) + ' ج.م</span></div>' +
            monthNav(mk) +
            monthSummary(person, mk) +
            '<div class="jme-units">' + unitRows(person, mk, 'member') + '</div>' +
            box +
            '</div>';
    }

    function render() {
        var app = document.getElementById('app');
        var s = session();
        var html = '';
        var person = s.memberId ? memberOf(s.memberId) : null;
        var head = s.role === 'head' ? (s.headId ? headOf(s.headId) : null) : (person ? headOf(person.headId) : null);
        if (!s.role) {
            html = ui.creating ? createScreen() : ui.pickingHead ? headPicker() : roleScreen();
        } else if (s.role === 'head') {
            if (ui.creating) html = createScreen();
            else if (!head) html = ui.pickingHead || state.heads.length > 1 ? headPicker() : roleScreen();
            else if (ui.openId) {
                var open = memberOf(ui.openId);
                html = open ? memberPage(head, open) : headScreen(head);
            } else html = headScreen(head);
        } else {
            if (!person) html = joinScreen();
            else if (!head) html = joinScreen();
            else html = memberPageView(head, person);
        }
        app.innerHTML = html;
        bind();
    }

    function bind() {
        function on(id, handler, key) {
            var el = document.getElementById(id);
            if (!el) return;
            el.addEventListener('input', function () {
                ui.join[key] = this.value;
                if (key === 'code' || key === 'name') ui.joinError = '';
            });
            if (handler) el.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); handler(); } });
        }
        on('jname', join, 'name');
        on('jcode', join, 'code');
        on('jinst', null, 'installment');
        on('jtotal', null, 'total');
        var payAmount = document.getElementById('pamount');
        if (payAmount) {
            payAmount.addEventListener('input', function () { ui.claimAmount = this.value; });
        }
        var newName = document.getElementById('newname');
        if (newName) {
            newName.addEventListener('input', function () { ui.draft = this.value; });
            newName.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); addName(); } });
        }
        ['cname', 'chead', 'cdraft'].forEach(function (id) {
            var el = document.getElementById(id);
            if (!el) return;
            el.addEventListener('input', function () {
                if (id === 'cname') ui.createName = this.value;
                else if (id === 'chead') ui.createHead = this.value;
                else ui.createDraft = this.value;
            });
            if (id === 'cdraft') el.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); addCreateName(); } });
        });
    }

    function addName() {
        var name = (ui.draft || '').trim();
        var s = session();
        if (!name || !s.headId) return;
        var id = 'x' + Date.now().toString(36) + Math.floor(Math.random() * 100);
        ui.draft = '';
        state.members = state.members.concat([{ id: id, headId: s.headId, name: name, code: newMemberCode(), freq: 'monthly', installment: 1000, total: 12000, joined: false }]);
        save();
        render();
    }
    function addCreateName() {
        var name = (ui.createDraft || '').trim();
        if (!name) return;
        ui.createNames = ui.createNames.concat([name]);
        ui.createDraft = '';
        render();
    }
    function createCircle() {
        var names = ui.createNames.map(function (n) { return String(n).trim(); }).filter(Boolean);
        if (!names.length) return;
        var headId = newHeadId();
        var used = state.members.map(function (m) { return m.code; });
        var head = { id: headId, name: (ui.createHead || '').trim() || 'رئيس الجمعية', circle: (ui.createName || '').trim() || 'جمعية جديدة' };
        var fresh = names.map(function (name, i) {
            var code = newDigits(used);
            used.push(code);
            return { id: headId + '-' + (i + 1), headId: headId, name: name, code: code, freq: 'monthly', installment: 1000, total: 12000, joined: false };
        });
        state.heads = state.heads.concat([head]);
        state.members = state.members.concat(fresh);
        state.session = { role: 'head', headId: headId };
        ui.creating = false;
        ui.openId = null;
        save();
        render();
    }
    function leave() {
        ui.openId = null;
        ui.pickingHead = false;
        ui.creating = false;
        ui.draft = '';
        ui.joinError = '';
        state.session = { role: null };
        save();
        render();
    }
    function join() {
        var name = (ui.join.name || '').trim();
        var code = (ui.join.code || '').trim();
        var installment = Number(String(ui.join.installment || '').replace(/[^0-9]/g, ''));
        var total = Number(String(ui.join.total || '').replace(/[^0-9]/g, ''));
        if (!name) { ui.joinError = 'اكتب اسمك.'; render(); return; }
        if (!code) { ui.joinError = 'اكتب الكود اللي وصلك من رئيس الجمعية.'; render(); return; }
        var member = byCode(code);
        if (!member) { ui.joinError = 'الكود مش صح. راجع الكود اللي وصلك من رئيس الجمعية.'; render(); return; }
        if (!ui.join.freq) { ui.joinError = 'اختار الدفع: يوم، أسبوع، شهر، ولا سنة.'; render(); return; }
        if (!installment) { ui.joinError = 'اكتب المبلغ اللي بتدفعه.'; render(); return; }
        state.members = state.members.map(function (m) {
            if (m.id !== member.id) return m;
            return {
                id: m.id, headId: m.headId, code: m.code, name: name,
                freq: ui.join.freq || m.freq, installment: installment, total: total || m.total, joined: true
            };
        });
        state.session = { role: 'member', memberId: member.id };
        ui.joinError = '';
        ui.monthIndex = CIRCLE.months.indexOf(CIRCLE.current);
        ui.claimAmount = '';
        save();
        render();
    }
    function memberClaim() {
        var s = session();
        var person = s.memberId ? memberOf(s.memberId) : null;
        if (!person) return;
        var mk = CIRCLE.months[ui.monthIndex];
        var n = unitsOf(person.freq, mk);
        var amount = Number(String(ui.claimAmount === '' ? person.installment : ui.claimAmount).replace(/[^0-9]/g, ''));
        if (!amount) return;
        for (var u = 1; u <= n; u += 1) {
            var st = statusOf(unitRec(person.id, mk, u));
            if (st === 'none' || st === 'canceled') {
                patchUnit(person.id, mk, u, { m: todayDay(), amount: amount, h: undefined, canceled: false });
                return;
            }
        }
    }
    function reset() {
        if (!confirm('ترجع البيانات الأصلية وتضيع أي تغيير عملته؟')) return;
        state = seed();
        ui.openId = null;
        ui.creating = false;
        ui.pickingHead = false;
        ui.joinError = '';
        save();
        render();
    }
    function flash(text) { setSaved(text); }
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
        var s = session();
        if (act === 'role-head') {
            ui.creating = false;
            if (state.heads.length === 1) { state.session = { role: 'head', headId: state.heads[0].id }; save(); render(); }
            else { ui.pickingHead = true; render(); }
        } else if (act === 'enter-head') { ui.pickingHead = false; state.session = { role: 'head', headId: id }; save(); render(); }
        else if (act === 'role-member') { ui.joinError = ''; state.session = { role: 'member' }; save(); render(); }
        else if (act === 'new-circle') { ui.creating = true; ui.pickingHead = false; render(); }
        else if (act === 'back-role') { ui.creating = false; ui.pickingHead = false; if (s.role) leave(); else render(); }
        else if (act === 'drop-name') { ui.createNames = ui.createNames.filter(function (_, i) { return String(i) !== id; }); render(); }
        else if (act === 'add-create-name') addCreateName();
        else if (act === 'create-circle') createCircle();
        else if (act === 'open') { ui.openId = id; ui.monthIndex = CIRCLE.months.indexOf(CIRCLE.current); render(); }
        else if (act === 'close-detail') { ui.openId = null; render(); }
        else if (act === 'month-prev') { ui.monthIndex = Math.max(0, ui.monthIndex - 1); render(); }
        else if (act === 'month-next') { ui.monthIndex = Math.min(CIRCLE.months.length - 1, ui.monthIndex + 1); render(); }
        else if (act === 'confirm') patchUnit(id, CIRCLE.months[ui.monthIndex], Number(el.getAttribute('data-unit')), { h: todayDay(), canceled: false });
        else if (act === 'cancel-claim') patchUnit(id, CIRCLE.months[ui.monthIndex], Number(el.getAttribute('data-unit')), { h: undefined, canceled: true });
        else if (act === 'undo') patchUnit(id, CIRCLE.months[ui.monthIndex], Number(el.getAttribute('data-unit')), { h: undefined, canceled: false });
        else if (act === 'leave') leave();
        else if (act === 'freq') { ui.join.freq = id; render(); }
        else if (act === 'join') join();
        else if (act === 'add-name') addName();
        else if (act === 'member-claim') memberClaim();
        else if (act === 'copy-head') { var hh = headOf(s.headId); if (hh) copyText(hh.id, 'كود رئيس الجمعية'); }
        else if (act === 'copy-member') { var mm = memberOf(id); if (mm) copyText(mm.code, 'كود العضو'); }
        else if (act === 'new-code') {
            var target = memberOf(id);
            if (target) {
                state.members = state.members.map(function (m) { return m.id === id ? { id: m.id, headId: m.headId, name: m.name, code: newMemberCode(), freq: m.freq, installment: m.installment, total: m.total, joined: false } : m; });
                save();
                render();
                flash('كود جديد للعضو: ' + memberOf(id).code);
            }
        }
    });

    var resetBtn = document.getElementById('reset');
    if (resetBtn) resetBtn.addEventListener('click', reset);

    /* ---- install ---- */
    var deferred = null;
    var installBtn = document.getElementById('install');
    var installNote = document.getElementById('install-note');
    function standalone() {
        return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
    }
    function setInstall(label, enabled) {
        if (!installBtn) return;
        installBtn.textContent = label;
        installBtn.disabled = !enabled;
    }
    function note(text) {
        if (!installNote) return;
        installNote.textContent = text;
        installNote.hidden = !text;
    }
    var MANUAL = 'لو مظهرش صندوق التثبيت: من كروم، النقط التلاتة ⋮ ← «إضافة إلى الشاشة الرئيسية».';
    window.addEventListener('beforeinstallprompt', function (event) {
        event.preventDefault();
        deferred = event;
        setInstall('ثبّت التطبيق', true);
        note('');
    });
    window.addEventListener('appinstalled', function () {
        deferred = null;
        setInstall('التطبيق متثبت ✓', false);
        note('التطبيق على الشاشة الرئيسية. افتحه من الأيقونة زي أي تطبيق.');
    });
    if (installBtn) {
        installBtn.addEventListener('click', function () {
            if (!deferred) { note(MANUAL); return; }
            var promptEvent = deferred;
            deferred = null;
            try { promptEvent.prompt(); } catch (e) { note(MANUAL); return; }
            setTimeout(function () { if (!installNote.textContent) note(MANUAL); }, 2500);
            if (promptEvent.userChoice && promptEvent.userChoice.then) {
                promptEvent.userChoice.then(function (choice) {
                    if (choice && choice.outcome === 'accepted') {
                        setInstall('التطبيق متثبت ✓', false);
                        note('التطبيق على الشاشة الرئيسية. افتحه من الأيقونة زي أي تطبيق.');
                    } else note(MANUAL);
                }).catch(function () { note(MANUAL); });
            }
        });
    }
    if (standalone()) {
        setInstall('التطبيق متثبت ✓', false);
        note('');
    } else if (!deferred) {
        setInstall('ثبّت التطبيق', true);
    }

    /* ---- service worker ---- */
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', function () {
            navigator.serviceWorker.register('sw.js').catch(function () { /* no worker: the app still works */ });
        });
    }

    render();
    setSaved('محفوظ على الجهاز ده.');
})();
