(function () {
    'use strict';

    var KEY = 'jameya.v3';
    var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    var CIRCLE = {
        amount: 1000,
        current: '2026-12',
        months: ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05']
    };
    var NAMES = ['أحمد سمير', 'محمود عبد العال', 'مصطفى الشريف', 'هشام فتحي', 'كريم صبري', 'عمرو حسن', 'سيد إبراهيم', 'طارق منير', 'ياسر عبد الله', 'وليد رمضان', 'شريف عادل', 'محمد الجندي'];
    var PAID = { bg: 'rgba(115,168,154,.18)', fg: '#2f6b5c', line: 'rgba(115,168,154,.45)' };
    var WAIT = { bg: 'rgba(216,183,106,.26)', fg: '#6f5314', line: 'rgba(216,183,106,.6)' };
    var DUE = { bg: '#f6f2ef', fg: 'rgba(77,53,51,.55)', line: 'rgba(77,53,51,.12)' };
    var CAN = { bg: 'rgba(163,39,31,.08)', fg: '#8a4a44', line: 'rgba(163,39,31,.22)' };

    function esc(value) {
        return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function parts(key) { var p = key.split('-'); return { y: Number(p[0]), m: Number(p[1]) }; }
    function monthLabel(key, short) { var p = parts(key); return short ? MONTHS[p.m - 1] : MONTHS[p.m - 1] + ' ' + p.y; }
    function money(n) { return Number(n).toLocaleString('en-US'); }
    function todayDay() { return new Date().getDate(); }
    function todayLabel() { var now = new Date(); return now.getDate() + ' ' + MONTHS[now.getMonth()]; }
    function statusOf(rec) {
        if (!rec) return 'none';
        if (rec.h) return 'both';
        if (rec.m && rec.canceled) return 'canceled';
        if (rec.m) return 'wait';
        return 'none';
    }
    function newCode() { return String(1000 + Math.floor(Math.random() * 9000)); }
    function linkIcon() {
        return '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M9.6 14.4l4.8-4.8"/><path d="M7.2 12.4l-1.6 1.6a3.4 3.4 0 0 0 4.8 4.8l1.6-1.6"/><path d="M16.8 11.6l1.6-1.6a3.4 3.4 0 0 0-4.8-4.8l-1.6 1.6"/></svg>';
    }
    function badge(status) {
        var s = status === 'both' ? PAID : status === 'wait' ? WAIT : status === 'canceled' ? CAN : DUE;
        var text = status === 'both' ? 'اتدفع' : status === 'wait' ? 'مستني التأكيد' : status === 'canceled' ? 'ما اتأكدش' : 'لسه';
        return '<i class="jme-badge" style="background:' + s.bg + ';color:' + s.fg + ';border-color:' + s.line + '">' + text + '</i>';
    }

    function seed() {
        var members = NAMES.map(function (name, i) {
            return { id: 'm' + (i + 1), name: name, joined: ['m2', 'm3', 'm4', 'm6', 'm7', 'm9'].indexOf('m' + (i + 1)) > -1 };
        });
        var records = {};
        var currentIndex = CIRCLE.months.indexOf(CIRCLE.current);
        CIRCLE.months.slice(0, currentIndex).forEach(function (month, mi) {
            members.forEach(function (member, i) {
                var day = ((i + mi) % 5) + 2;
                records[member.id + '|' + month] = { m: day, h: day };
            });
        });
        ['m2', 'm4', 'm6', 'm7', 'm9', 'm11', 'm12'].forEach(function (id, i) {
            var day = 5 + i;
            records[id + '|' + CIRCLE.current] = { m: day, h: day };
        });
        records['m3|' + CIRCLE.current] = { m: 4 };
        return {
            circle: { name: 'جمعية الشلة', head: 'سامي عبد الحميد', code: '7284' },
            members: members,
            records: records,
            session: { role: null }
        };
    }

    var state = load();
    var ui = { openId: null, creating: false, picking: false, draft: '', code: '', codeError: '', createName: 'جمعية الشلة', createHead: 'سامي عبد الحميد', createNames: NAMES.slice(), createDraft: '', note: '' };

    function load() {
        try {
            var raw = localStorage.getItem(KEY);
            if (raw) {
                var parsed = JSON.parse(raw);
                if (parsed && parsed.circle !== undefined && Array.isArray(parsed.members)) return parsed;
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

    var session = function () { return state.session || { role: null }; };
    var month = CIRCLE.current;
    var monthNo = CIRCLE.months.indexOf(month) + 1;
    function recOf(id) { return state.records[id + '|' + month]; }
    function me() {
        var s = session();
        if (!s.meId) return null;
        return state.members.filter(function (m) { return m.id === s.meId; })[0] || null;
    }
    function counts() {
        var out = { paid: 0, wait: 0, due: 0 };
        state.members.forEach(function (member) {
            var st = statusOf(recOf(member.id));
            if (st === 'both') out.paid += 1;
            else if (st === 'wait') out.wait += 1;
            else out.due += 1;
        });
        return out;
    }
    function claims() {
        return state.members.filter(function (member) { return statusOf(recOf(member.id)) === 'wait'; });
    }
    function patch(id, change) {
        var key = id + '|' + month;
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
    function commit(next) {
        Object.keys(next).forEach(function (k) { state[k] = next[k]; });
        save();
        render();
    }

    function roleScreen() {
        var html = '<div class="jme-role">' +
            '<p class="jme-role-lead">إنت مين في الجمعية؟</p>' +
            '<button type="button" class="jme-rolecard" data-act="role-head"><span class="jme-rolecard-t">أنا رئيس الجمعية</span><span class="jme-rolecard-d">بتعمل الجمعية، بتضيف الأسماء، وبتأكد إن الفلوس وصلت</span></button>' +
            '<button type="button" class="jme-rolecard" data-act="role-member"><span class="jme-rolecard-t">أنا عضو</span><span class="jme-rolecard-d">بتخش بكود الدعوة، وبتشوف سجلك إنت وبس</span></button>' +
            '<p class="jme-fine">مفيش باسورد ولا إيميل. الجمعية دي بتتحفظ على الجهاز ده.</p>';
        if (state.circle) {
            html += '<p class="jme-fine">فيه جمعية على الجهاز: <b>' + esc(state.circle.name) + '</b> · كود الدعوة <b dir="ltr">' + esc(state.circle.code) + '</b></p>' +
                '<button type="button" class="jme-ghost jme-newcircle" data-act="new-circle">اعمل جمعية جديدة</button>';
        }
        return html + '</div>';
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
            '<div class="jme-add"><input id="cdraft" type="text" placeholder="أضف اسم" aria-label="أضف اسم" value="' + esc(ui.createDraft) + '"><button type="button" class="jme-btn-solid" data-act="add-create-name">أضف اسم</button></div>' +
            '<button type="button" class="jme-primary" data-act="create-circle">اعمل الجمعية وطلع الكود</button>' +
            '</div>';
    }

    function messagesBlock() {
        var list = claims();
        if (!list.length) return '';
        var items = list.map(function (claim) {
            return '<div class="jme-msg">' +
                '<div class="jme-msg-t">' + esc(claim.name) + ' سجل إنه دفع ' + money(CIRCLE.amount) + ' ج.م — ' + monthLabel(month) + '</div>' +
                '<div class="jme-msg-d">راجع بنفسك: وصلوا منه ولا لأ. لحد ما تأكد، مش محسوبين على حد.</div>' +
                '<div class="jme-msg-a">' +
                '<button type="button" class="jme-primary jme-sm" data-act="confirm" data-id="' + claim.id + '">أكد إن الفلوس وصلت</button>' +
                '<button type="button" class="jme-ghost jme-sm" data-act="cancel-claim" data-id="' + claim.id + '">لغى الدفع</button>' +
                '</div></div>';
        }).join('');
        return '<div class="jme-msgs"><div class="jme-msgs-h"><span>رسايل</span><span class="jme-msgs-n">' + list.length + '</span></div>' + items + '</div>';
    }

    function headScreen() {
        var c = counts();
        var linked = state.members.filter(function (m) { return m.joined; }).length;
        var shareText = encodeURIComponent('كود دعوة ' + state.circle.name + ': ' + state.circle.code + '\nادخل التطبيق واختار «أنا عضو» واكتب الكود.');
        var rows = state.members.map(function (member) {
            var rec = recOf(member.id);
            var st = statusOf(rec);
            return '<button type="button" class="jme-row" data-act="open" data-id="' + member.id + '">' +
                '<span class="jme-nm"><span class="jme-name">' + esc(member.name) + '</span>' +
                (member.joined ? '<span class="jme-link">' + linkIcon() + ' متوصل</span>' : '<span class="jme-nolink">لسه ما خشش بالكود</span>') +
                '</span>' +
                '<span class="jme-dim jme-c-month">' + monthLabel(month, true) + '</span>' +
                '<span class="jme-dim">' + (st === 'both' && rec && rec.h ? String(rec.h) : '—') + '</span>' +
                '<span class="' + (st === 'both' ? '' : 'jme-dim') + '">' + (st === 'both' ? money(CIRCLE.amount) : '—') + '</span>' +
                '<span>' + badge(st) + '</span>' +
                '</button>';
        }).join('');
        var hint = claims().length === 0
            ? 'مفيش رسايل مستنية. اضغط على أي اسم تشوف سجله وتأكد الدفع.'
            : claims().length === 1
                ? 'عضو واحد مستني تأكيدك — الرسالة فوق.'
                : claims().length + ' أعضاء مستنيين تأكيدك — الرسايل فوق.';
        return '<div>' +
            '<div class="jme-topbar"><span class="jme-topbar-t">رئيس الجمعية: ' + esc(state.circle.head) + '</span><button type="button" class="jme-leave" data-act="leave">خروج</button></div>' +
            messagesBlock() +
            '<div class="jme-codecard">' +
            '<div class="jme-code-lb">كود الدعوة</div>' +
            '<div class="jme-code" dir="ltr">' + esc(state.circle.code) + '</div>' +
            '<div class="jme-code-actions"><button type="button" class="jme-share" data-act="copy">انسخ الكود</button>' +
            '<a class="jme-share" href="https://wa.me/?text=' + shareText + '" target="_blank" rel="noreferrer">شارك على واتساب</a></div>' +
            '<div class="jme-code-sub"><span class="jme-link">' + linkIcon() + ' ' + linked + ' من ' + state.members.length + ' خشوا بالكود</span></div>' +
            '</div>' +
            '<div class="jme-chips"><span>' + state.members.length + ' عضو</span><span>القسط ' + money(CIRCLE.amount) + ' ج.م</span><span>الشهر ' + monthNo + ' من ' + CIRCLE.months.length + '</span></div>' +
            '<div class="jme-monthbar"><div class="jme-mb-top"><span>الشهر الحالي</span><b>' + monthLabel(month) + '</b></div>' +
            '<div class="jme-stats"><div><b>' + c.paid + '</b><span>اتدفع</span></div><div><b>' + c.wait + '</b><span>مستني التأكيد</span></div><div><b>' + c.due + '</b><span>لسه</span></div>' +
            '<div class="jme-stat-tot"><b>' + money(CIRCLE.amount * state.members.length) + ' ج.م</b><span>المتوقع الشهر ده</span></div></div></div>' +
            '<div class="jme-add"><input id="newname" type="text" placeholder="اسم العضو الجديد" aria-label="اسم العضو الجديد" value="' + esc(ui.draft) + '"><button type="button" class="jme-btn-solid" data-act="add-name">أضف اسم</button></div>' +
            '<div class="jme-thead" aria-hidden="true"><span>الاسم</span><span class="jme-c-month-h">الشهر</span><span>اليوم</span><span>المبلغ</span><span>الحالة</span></div>' +
            '<div>' + rows + '</div>' +
            '<p class="jme-hint">' + hint + '</p>' +
            '<button type="button" class="jme-ghost jme-newcircle" data-act="new-circle">اعمل جمعية جديدة</button>' +
            '</div>';
    }

    function detailScreen(member) {
        var rec = recOf(member.id) || {};
        var st = statusOf(rec);
        var html = '<div>' +
            '<button type="button" class="jme-back" data-act="close-detail"><span aria-hidden="true">›</span> رجوع للقائمة</button>' +
            '<div class="jme-who"><div class="jme-av" aria-hidden="true">' + esc(member.name.slice(0, 1)) + '</div>' +
            '<div><div class="jme-who-name">' + esc(member.name) + '</div><div class="jme-who-sub">' + monthLabel(month) + ' · القسط ' + money(CIRCLE.amount) + ' ج.م</div></div></div>';

        if (member.joined) {
            html += '<div class="jme-linkbar">' + linkIcon() + '<div>متوصل بيك<small>العضو ده خش بالكود، وسجله مربوط بسجلك.</small></div></div>';
        } else {
            html += '<div class="jme-linkbar is-off">' + linkIcon() + '<div>لسه ما خشش بالكود<small>الاسم ده إنت اللي ضفته. لما يخش بالكود هيظهر متوصل.</small></div></div>';
        }

        if (st === 'wait') {
            html += '<div class="jme-alert"><div class="jme-alert-t"><span class="jme-alert-ic" aria-hidden="true">!</span> محتاج تأكيدك</div>' +
                '<div class="jme-alert-d">' + esc(member.name) + ' سجل إنه دفع ' + money(CIRCLE.amount) + ' ج.م' + (rec.m ? ' يوم ' + rec.m + ' ' + monthLabel(month, true) : '') + '. لحد ما تأكد، الدفعة مش محسوبة على حد.</div></div>';
        } else if (st === 'canceled') {
            html += '<div class="jme-alert"><div class="jme-alert-t"><span class="jme-alert-ic" aria-hidden="true">!</span> الدفعة دي ملغية</div>' +
                '<div class="jme-alert-d">إنت لغيت الدفع ده. ' + esc(member.name) + ' شايف إنه ما اتأكدش، ولسه مسجل عليه لسه.</div></div>';
        } else if (st === 'none') {
            html += '<div class="jme-alert"><div class="jme-alert-t"><span class="jme-alert-ic" aria-hidden="true">!</span> لسه مفيش دفعة</div>' +
                '<div class="jme-alert-d">محدش سجل الدفعة الشهر ده لسه. لو استلمت الفلوس، أكدها من تحت.</div></div>';
        } else {
            html += '<div class="jme-ok"><span class="jme-ok-ic" aria-hidden="true">✓</span> الدفعة مؤكدة: ' + esc(member.name) + ' سجل، وإنت أكدت الاستلام.</div>';
        }

        html += '<div class="jme-recs">' +
            '<div class="jme-rec"><div class="jme-rec-lb">سجل العضو</div>' +
            (rec.m
                ? '<div class="jme-rec-st"><span class="jme-tick g" aria-hidden="true">✓</span> سجل إنه دفع ' + money(CIRCLE.amount) + ' ج.م</div><div class="jme-rec-dt">يوم ' + rec.m + ' ' + monthLabel(month, true) + '</div>'
                : '<div class="jme-rec-st"><span class="jme-tick n" aria-hidden="true">–</span> لسه ما سجلش</div><div class="jme-rec-dt">مفيش تسجيل من ناحية العضو</div>') +
            '</div>' +
            '<div class="' + (rec.h ? 'jme-rec' : 'jme-rec is-empty') + '"><div class="jme-rec-lb">تأكيد الرئيس</div>' +
            (rec.h
                ? '<div class="jme-rec-st"><span class="jme-tick g" aria-hidden="true">✓</span> أكدت إنك استلمت ' + money(CIRCLE.amount) + ' ج.م</div><div class="jme-rec-dt">يوم ' + rec.h + ' ' + monthLabel(month, true) + '</div>'
                : '<div class="jme-rec-st"><span class="jme-tick n" aria-hidden="true">–</span> لسه ما أكدتش</div><div class="jme-rec-dt">مفيش تأكيد من ناحيتك</div>') +
            '</div></div>';

        if (rec.note) html += '<p class="jme-note-line">' + esc(rec.note) + '</p>';

        html += '<div class="jme-actions">';
        if (st !== 'both') html += '<button type="button" class="jme-primary" data-act="confirm" data-id="' + member.id + '">أكد إن الفلوس وصلت</button>';
        if (st === 'wait') html += '<button type="button" class="jme-ghost" data-act="cancel-claim" data-id="' + member.id + '">لغى الدفع</button>';
        if (st === 'both') html += '<button type="button" class="jme-ghost" data-act="undo" data-id="' + member.id + '">تراجع عن التأكيد</button>';
        html += '</div></div>';
        return html;
    }

    function codeScreen() {
        return '<div>' +
            '<button type="button" class="jme-back" data-act="leave"><span aria-hidden="true">›</span> رجوع</button>' +
            '<p class="jme-role-lead">ادخل بكود الدعوة</p>' +
            '<p class="jme-fine jme-fine-top">الكود بيجي من رئيس الجمعية. اكتبه هنا واختار اسمك.</p>' +
            '<div class="jme-field"><label for="code">كود الدعوة</label><input id="code" inputmode="numeric" maxlength="6" dir="ltr" placeholder="0000" value="' + esc(ui.code) + '"></div>' +
            (ui.codeError ? '<p class="jme-error">' + esc(ui.codeError) + '</p>' : '') +
            '<button type="button" class="jme-primary" data-act="try-code">ادخل الجمعية</button>' +
            (state.circle ? '<p class="jme-fine jme-fine-top">للتجربة: الكود <b dir="ltr">' + esc(state.circle.code) + '</b></p>' : '') +
            '</div>';
    }

    function pickerScreen() {
        var rows = state.members.map(function (member) {
            return '<button type="button" class="jme-pick" data-act="pick" data-id="' + member.id + '"><span>' + esc(member.name) + '</span>' +
                (member.joined ? '<span class="jme-link">' + linkIcon() + ' متوصل</span>' : '<span class="jme-nolink">جديد</span>') + '</button>';
        }).join('');
        return '<div class="jme-picker"><p class="jme-role-lead">' + esc(state.circle.name) + '</p>' +
            '<p class="jme-fine jme-fine-top">اختار اسمك من قائمة الجمعية عشان تربط حسابك بسجل رئيس الجمعية.</p>' +
            '<div class="jme-namelist">' + rows + '</div></div>';
    }

    function memberScreen(person) {
        var rec = recOf(person.id) || {};
        var st = statusOf(rec);
        var note = st === 'both'
            ? 'الدفعة مؤكدة: إنت سجلت، ورئيس الجمعية أكد إنه استلم.'
            : st === 'wait'
                ? 'سجلت إنك دفعت يوم ' + (rec.m || todayDay()) + ' ' + monthLabel(month, true) + '. مستني تأكيد رئيس الجمعية. لحد ما يأكد، الدفعة مش محسوبة.'
                : st === 'canceled'
                    ? 'رئيس الجمعية راجع الدفعة وما أكدهاش. لو إنت دفعت فعلاً، كلمه أو سجل تاني.'
                    : 'لسه ما سجلتش دفعك الشهر ده.';
        var buttons;
        if (st === 'both') {
            buttons = '<button type="button" class="jme-primary" disabled>متسجل ✓</button>';
        } else if (st === 'wait') {
            buttons = '<button type="button" class="jme-primary" disabled>مستني تأكيد الرئيس</button>' +
                '<button type="button" class="jme-ghost" data-act="member-undo">تراجع عن تسجيلي</button>';
        } else {
            buttons = '<button type="button" class="jme-primary" data-act="member-claim">أنا دفعت</button>';
        }
        var compare = '';
        if (st === 'wait' || st === 'canceled') {
            compare = '<div class="jme-compare"><div><span>سجلك إنت</span><b>' + (rec.m ? 'سجلت إنك دفعت ' + money(CIRCLE.amount) : 'لسه') + '</b></div>' +
                '<div><span>تأكيد الرئيس</span><b>' + (rec.h ? 'أكد إنه استلم ' + money(CIRCLE.amount) : 'لسه ما أكدش') + '</b></div></div>';
        }
        var rows = CIRCLE.months.map(function (item) {
            var rowRec = state.records[person.id + '|' + item];
            var rowStatus = statusOf(rowRec);
            return '<div class="' + (item === month ? 'jme-row4 is-now' : 'jme-row4') + '">' +
                '<span class="jme-name">' + monthLabel(item, true) + '<i class="jme-yr"> ' + parts(item).y + '</i></span>' +
                '<span class="jme-dim">' + (rowStatus === 'both' && rowRec && rowRec.h ? String(rowRec.h) : '—') + '</span>' +
                '<span class="' + (rowStatus === 'both' ? '' : 'jme-dim') + '">' + money(CIRCLE.amount) + '</span>' +
                '<span>' + badge(rowStatus) + '</span></div>';
        }).join('');
        return '<div>' +
            '<div class="jme-topbar"><span class="jme-topbar-t">عضو في ' + esc(state.circle.name) + '</span><button type="button" class="jme-leave" data-act="leave">خروج</button></div>' +
            '<div class="jme-linkbar">' + linkIcon() + '<div>متوصل برئيس الجمعية: ' + esc(state.circle.head) + '<small>سجلك مربوط بسجله. أي دفعة بتتأكد من الطرفين.</small></div></div>' +
            '<div class="jme-mcard">' +
            '<div class="jme-mc-top"><b>' + monthLabel(month) + '</b>' + badge(st) + '</div>' +
            '<div class="jme-amt"><b>' + money(CIRCLE.amount) + '</b><span>ج.م · قسط الشهر</span></div>' +
            '<p class="jme-mc-note">' + note + '</p>' +
            (rec.note ? '<p class="jme-note-line">' + esc(rec.note) + '</p>' : '') +
            '<div class="jme-actions">' + buttons + '</div>' +
            compare +
            '</div>' +
            '<div class="jme-thead jme-thead-4" aria-hidden="true"><span>الشهر</span><span>اليوم</span><span>المبلغ</span><span>الحالة</span></div>' +
            '<div>' + rows + '</div></div>';
    }

    function render() {
        var app = document.getElementById('app');
        var s = session();
        var person = me();
        var html;
        if (!s.role) html = ui.creating ? createScreen() : roleScreen();
        else if (s.role === 'head') {
            if (!state.circle || ui.creating) html = createScreen();
            else if (ui.openId) {
                var open = state.members.filter(function (m) { return m.id === ui.openId; })[0];
                html = open ? detailScreen(open) : headScreen();
            } else html = headScreen();
        } else {
            if (!person) html = ui.picking ? pickerScreen() : codeScreen();
            else html = memberScreen(person);
        }
        app.innerHTML = html;
        bind();
    }

    function bind() {
        var codeInput = document.getElementById('code');
        if (codeInput) {
            codeInput.addEventListener('input', function () { ui.code = this.value; ui.codeError = ''; });
            codeInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); tryCode(); } });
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
        if (!name) return;
        var id = 'm' + (state.members.length + 1 + Math.floor(Math.random() * 1000));
        ui.draft = '';
        commit({ members: state.members.concat([{ id: id, name: name }]) });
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
        state = {
            circle: { name: (ui.createName || '').trim() || 'جمعية الشلة', head: (ui.createHead || '').trim() || 'رئيس الجمعية', code: newCode() },
            members: names.map(function (name, i) { return { id: 'm' + (i + 1), name: name }; }),
            records: {},
            session: { role: 'head' }
        };
        ui.creating = false;
        ui.openId = null;
        save();
        render();
    }
    function leave() {
        ui.openId = null;
        ui.picking = false;
        ui.code = '';
        ui.codeError = '';
        ui.creating = false;
        ui.draft = '';
        commit({ session: { role: null } });
    }
    function tryCode() {
        if (!state.circle) { ui.codeError = 'مفيش جمعية على الجهاز ده لسه. اطلب من رئيس الجمعية يعملك كود.'; render(); return; }
        if ((ui.code || '').trim() === state.circle.code) { ui.codeError = ''; ui.picking = true; render(); }
        else { ui.codeError = 'الكود مش صح. راجع الكود اللي وصلك من رئيس الجمعية.'; render(); }
    }
    function pickMember(id) {
        state.members = state.members.map(function (m) { return m.id === id ? { id: m.id, name: m.name, joined: true } : m; });
        state.session = { role: 'member', meId: id };
        ui.picking = false;
        save();
        render();
    }
    function reset() {
        if (!confirm('ترجع البيانات الأصلية وتضيع أي تغيير عملته؟')) return;
        state = seed();
        ui.openId = null;
        ui.creating = false;
        ui.picking = false;
        ui.code = '';
        ui.codeError = '';
        save();
        render();
    }
    function copyCode() {
        var code = state.circle.code;
        var done = function () { setSaved('اتنسخ الكود: ' + code); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(done, done);
        else done();
    }

    document.addEventListener('click', function (event) {
        var el = event.target.closest('[data-act]');
        if (!el) return;
        var act = el.getAttribute('data-act');
        var id = el.getAttribute('data-id');
        if (act === 'role-head') { ui.creating = !state.circle; if (state.circle) commit({ session: { role: 'head' } }); else render(); }
        else if (act === 'role-member') commit({ session: { role: 'member' } });
        else if (act === 'new-circle') { ui.creating = true; if (session().role !== 'head') commit({ session: { role: 'head' } }); else render(); }
        else if (act === 'back-role') { ui.creating = false; leave(); }
        else if (act === 'drop-name') { ui.createNames = ui.createNames.filter(function (_, i) { return String(i) !== id; }); render(); }
        else if (act === 'add-create-name') addCreateName();
        else if (act === 'create-circle') createCircle();
        else if (act === 'open') { ui.openId = id; render(); }
        else if (act === 'close-detail') { ui.openId = null; render(); }
        else if (act === 'confirm') patch(id, { h: todayDay(), canceled: false, note: undefined });
        else if (act === 'cancel-claim') patch(id, { h: undefined, canceled: true, note: 'الرئيس لغى الدفع يوم ' + todayLabel() });
        else if (act === 'undo') patch(id, { h: undefined, canceled: false, note: undefined });
        else if (act === 'leave') leave();
        else if (act === 'try-code') tryCode();
        else if (act === 'pick') pickMember(id);
        else if (act === 'add-name') addName();
        else if (act === 'member-claim') patch(session().meId, { m: todayDay(), canceled: false, note: undefined });
        else if (act === 'member-undo') patch(session().meId, { m: undefined, canceled: false });
        else if (act === 'copy') copyCode();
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
            if (deferred) {
                deferred.prompt();
                deferred.userChoice.then(function (choice) {
                    if (choice && choice.outcome === 'accepted') { setInstall('التطبيق متثبت ✓', false); note('التطبيق على الشاشة الرئيسية.'); }
                    deferred = null;
                });
                return;
            }
            note('المتصفح ده مش بيسمح بالتثبيت من هنا. من كروم: النقط التلاتة ⋮ ← «إضافة إلى الشاشة الرئيسية».');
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
