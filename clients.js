'use strict';
/* ============================================================
   قسم العملاء — المرحلة الأولى من دمج مشروع «متابعة العملاء
   والتسعيرات والمدفوعات» داخل نظام حلول المنازل.
   البيانات من جدول public.clients في Supabase (نفس عميل
   وجلسة النظام state.client). إنشاء الجدول ونقل العملاء الـ14
   يتم مرة وحدة بملف setup-clients.sql؛ قبل تشغيله يظهر القسم
   رسالة تفعيل بدون ما يأثر على باقي النظام.
   ============================================================ */
(() => {
  const STAGES = ['تسعير','تمتير','تنظيف سطح','تنفيذ','تسليم'];
  let CLIENTS = [], loaded = false, tableMissing = false;
  let filter = 'all', query = '', sort = 'entry';
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmt = n => (Number(n)||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  const amt = n => `<span class="cl-amt"><b>${fmt(n)}</b><small>ر.س</small></span>`;
  const stageIdx = c => Math.max(0, STAGES.indexOf(c.stage));
  const toast = (t,m,k) => { try{ showToast(t,m,k); }catch(e){} };
  const db = () => (typeof state !== 'undefined' && state.client) ? state.client : null;

  async function loadClients(force){
    const client = db();
    if(!client || (loaded && !force)) return;
    try{
      const {data, error} = await client.from('clients').select('*').order('created_at',{ascending:true});
      if(error) throw error;
      CLIENTS = data || [];
      loaded = true; tableMissing = false;
    }catch(e){
      // الجدول غير موجود بعد (SQL ما انشغّل) أو لا صلاحية: حالة هادئة بدون كسر النظام
      tableMissing = true; loaded = false; CLIENTS = [];
    }
    renderSummary(); renderList();
  }
  function totals(){
    const quote = CLIENTS.reduce((s,c)=>s+(+c.quote||0),0);
    const paid = CLIENTS.reduce((s,c)=>s+(+c.paid||0),0);
    return {quote, paid, remaining: quote-paid, count: CLIENTS.length};
  }
  function renderSummary(){
    if(!$('clSumQuote')) return;
    const t = totals();
    const whole = n => Math.round(n).toLocaleString('en-US');
    $('clSumQuote').innerHTML = `<b class="cl-sum-num">${whole(t.quote)}</b>`;
    $('clSumPaid').innerHTML = `<b class="cl-sum-num">${whole(t.paid)}</b>`;
    $('clSumRemaining').innerHTML = `<b class="cl-sum-num">${whole(t.remaining)}</b>`;
    $('clSumCountFoot').textContent = `ريال · ${t.count} عميل`;
  }
  function stageBadge(c){ return `<span class="cl-badge s${stageIdx(c)}">${esc(c.stage||STAGES[0])}</span>`; }
  function clientCard(c){
    const cur = stageIdx(c), rem = (+c.quote||0)-(+c.paid||0);
    const pct = +c.quote>0 ? Math.min(100, Math.max(0,(+c.paid||0)/+c.quote*100)) : 0;
    const depPaid = c.deposit_paid || (+c.deposit>0 && (+c.paid||0)>=(+c.deposit||0));
    const dashes = STAGES.map((_,i)=>`<span class="cl-dash ${i<cur?'done':i===cur?'now':''}"></span>`).join('');
    const phone = (c.phone||'').replace(/[^0-9+]/g,'');
    return `<article class="cl-client" data-card="${c.id}">
      <div class="cl-client-head">
        <div class="cl-client-id">
          <h3>${esc(c.name)}</h3>
          <p>${esc(c.job_type||'')}${c.job_detail?' · '+esc(c.job_detail):''}${c.district?' · '+esc(c.district):''}</p>
          ${phone?`<div class="cl-contact"><a class="cl-pill" dir="ltr" href="tel:${phone}">${esc(c.phone)}</a><a class="cl-pill wa" target="_blank" rel="noopener" href="https://wa.me/${phone.replace(/^0/,'966').replace('+','')}">واتساب</a></div>`:''}
        </div>
        <span class="cl-org">حلول المنازل</span>
      </div>
      <div class="cl-stage-panel">
        <div class="cl-stage-top"><b>المرحلة الحالية: ${esc(c.stage||STAGES[0])}</b><small>${cur+1} من ${STAGES.length}</small></div>
        <div class="cl-dashes">${dashes}</div>
        <div class="cl-stage-btns">
          ${cur<STAGES.length-1?`<button type="button" class="cl-next" data-next="${c.id}">التالي: ${STAGES[cur+1]} ←</button>`:`<button type="button" class="cl-next" disabled>مكتمل ✓</button>`}
          ${cur>0?`<button type="button" class="cl-back" data-back="${c.id}">→ رجوع</button>`:''}
          <button type="button" class="cl-all-stages" data-detail="${c.id}">كل المراحل</button>
        </div>
      </div>
      <div class="cl-money3">
        <div><small>الإجمالي</small><b>${fmt(c.quote)}</b></div>
        <div><small>المدفوع</small><b class="green">${fmt(c.paid)}</b></div>
        <div><small>المتبقي</small><b class="orange">${fmt(rem)}</b></div>
      </div>
      <div class="cl-progress"><span style="width:${pct}%"></span></div>
      ${c.deposit!=null?`<div class="cl-installments">
        <label class="cl-inst"><input type="checkbox" data-deposit="${c.id}" ${depPaid?'checked':''}><span>العربون</span><b>${fmt(c.deposit)} ر.س</b></label>
      </div>`:''}
      ${c.notes?`<p class="cl-note">${esc(c.notes)}</p>`:''}
      <div class="cl-vouchers">
        <div class="cl-vouchers-head"><b>سندات القبض</b><button type="button" class="cl-pill-btn" disabled title="يُفعّل في المرحلة الثانية">+ سند قبض</button></div>
        <p>${(+c.paid||0)>0?'المدفوع المسجل '+fmt(c.paid)+' ر.س':'لا سندات بعد — عند ربط السندات بالعميل ستظهر هنا وينخصم المبلغ من المتبقي تلقائيًا.'}</p>
      </div>
      <div class="cl-card-foot">
        <button type="button" class="cl-edit" data-edit="${c.id}">تعديل</button>
        <button type="button" class="cl-delete" data-delete="${c.id}">حذف</button>
      </div>
    </article>`;
  }
  function renderList(){
    if(!$('clList')) return;
    if(tableMissing){
      $('clEmpty').classList.add('hidden');
      $('clList').innerHTML = `<div class="empty"><i class="fa-solid fa-screwdriver-wrench"></i><b>قسم العملاء يحتاج تفعيل مرة وحدة</b><span>شغّل ملف setup-clients.sql في Supabase SQL Editor مرة وحدة، وبعدها حدّث الصفحة وبيظهر عملاؤك هنا.</span></div>`;
      return;
    }
    let rows = CLIENTS.filter(c =>
      (filter==='all' || stageIdx(c)===+filter) &&
      (!query || [c.name,c.phone,c.district,c.job_type].join(' ').includes(query)));
    if(sort==='remaining') rows=[...rows].sort((a,b)=>((+b.quote||0)-(+b.paid||0))-((+a.quote||0)-(+a.paid||0)));
    if(sort==='total') rows=[...rows].sort((a,b)=>(+b.quote||0)-(+a.quote||0));
    $('clEmpty').classList.toggle('hidden', rows.length>0);
    $('clList').innerHTML = rows.map(clientCard).join('');
    const byId = id => CLIENTS.find(c=>c.id===id);
    $('clList').querySelectorAll('[data-next]').forEach(b=>b.onclick=async()=>{const c=byId(b.dataset.next);await updateClient(c,{stage:STAGES[stageIdx(c)+1]},`انتقل ${c.name} إلى مرحلة «${STAGES[stageIdx(c)+1]}»`);});
    $('clList').querySelectorAll('[data-back]').forEach(b=>b.onclick=async()=>{const c=byId(b.dataset.back);await updateClient(c,{stage:STAGES[stageIdx(c)-1]},`رجع ${c.name} إلى مرحلة «${STAGES[stageIdx(c)-1]}»`);});
    $('clList').querySelectorAll('[data-detail]').forEach(b=>b.onclick=()=>openDetail(byId(b.dataset.detail)));
    $('clList').querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>openForm(byId(b.dataset.edit)));
    $('clList').querySelectorAll('[data-deposit]').forEach(cb=>cb.onchange=async()=>{const c=byId(cb.dataset.deposit);await updateClient(c,{deposit_paid:cb.checked},cb.checked?'سُجّل العربون مستلمًا':'أُلغي تسجيل استلام العربون');});
    $('clList').querySelectorAll('[data-delete]').forEach(b=>b.onclick=async()=>{
      const c=byId(b.dataset.delete);
      if(!confirm(`حذف العميل «${c.name}» نهائيًا من قسم العملاء؟`)) return;
      const client=db(); if(!client) return;
      const {error}=await client.from('clients').delete().eq('id',c.id);
      if(error){toast('تعذر الحذف',error.message||'حاول مرة أخرى','error');return;}
      CLIENTS=CLIENTS.filter(x=>x.id!==c.id); renderSummary(); renderList(); toast('تم الحذف',`حُذف العميل ${c.name}`);
    });
  }
  function stepper(c){
    const cur = stageIdx(c);
    return `<div class="cl-steps">${STAGES.map((s,i)=>`
      <button type="button" class="cl-step ${i<cur?'done':i===cur?'now':''}" data-stage="${i}" title="نقل إلى مرحلة ${s}">
        <span class="cl-dot">${i<cur?'<i class="fa-solid fa-check"></i>':i+1}</span><small>${s}</small>
      </button>${i<STAGES.length-1?`<span class="cl-line ${i<cur?'done':''}"></span>`:''}`).join('')}</div>
      <p class="cl-stage-hint">اضغط أي مرحلة لنقل العميل لها</p>`;
  }
  function sheet(html){
    $('clSheetBody').innerHTML = html;
    $('clSheet').classList.remove('hidden');
    document.body.classList.add('voucher-sheet-open');
  }
  function closeSheet(){
    $('clSheet').classList.add('hidden');
    document.body.classList.remove('voucher-sheet-open');
  }
  async function updateClient(c, patch, okMsg){
    const client = db(); if(!client) return false;
    const {data, error} = await client.from('clients').update(patch).eq('id', c.id).select().single();
    if(error){ toast('تعذر الحفظ', error.message||'حاول مرة أخرى','error'); return false; }
    Object.assign(c, data);
    renderSummary(); renderList();
    if(okMsg) toast('تم الحفظ', okMsg);
    return true;
  }
  function openDetail(c){
    if(!c) return;
    const rem = (+c.quote||0) - (+c.paid||0);
    const depPaid = c.deposit_paid || (+c.paid||0) >= (+c.deposit||0) && +c.deposit > 0;
    sheet(`
      <div class="cl-detail-head">
        <span class="cl-avatar big">${esc((c.name||'؟').trim()[0]||'؟')}</span>
        <div><h3>${esc(c.name)}</h3><p>${stageBadge(c)} <span>${esc(c.job_type||'')}${c.job_detail?' · '+esc(c.job_detail):''}</span></p></div>
      </div>
      <section class="card cl-card"><div class="card-body">
        ${stepper(c)}
        <div class="cl-grid">
          <div><small>رقم الجوال</small><b dir="ltr">${esc(c.phone||'—')}</b></div>
          <div><small>الحي / المنطقة</small><b>${esc(c.district||'—')}</b></div>
          <div><small>نوع الشغل</small><b>${esc(c.job_type||'—')}${c.job_detail?' — '+esc(c.job_detail):''}</b></div>
          <div><small>العربون المطلوب</small><b>${c.deposit!=null?fmt(c.deposit)+' ر.س '+(depPaid?'(مستلم)':'(غير مستلم)'):'—'}</b></div>
          ${c.notes?`<div class="full"><small>ملاحظات</small><b>${esc(c.notes)}</b></div>`:''}
        </div>
      </div></section>
      <div class="cl-money">
        <article><span>التسعيرة</span>${amt(c.quote)}</article>
        <article><span>المدفوع</span>${amt(c.paid)}</article>
        <article class="rem"><span>المتبقي</span>${amt(rem)}</article>
      </div>
      <section class="card cl-card">
        <div class="card-header"><h3 class="card-title"><i class="fa-solid fa-receipt"></i> المدفوعات والسندات</h3></div>
        <div class="card-body">
          <div class="cl-empty-pay"><i class="fa-regular fa-folder-open"></i>
          <b>${(+c.paid||0)>0?'المدفوع المسجل '+fmt(c.paid)+' ر.س':'لا توجد مدفوعات مسجلة بعد'}</b>
          <span>عند ربط السندات بالعميل (المرحلة الثانية) ستظهر سندات القبض هنا وينخصم المبلغ من المتبقي تلقائيًا.</span></div>
          <button type="button" class="btn btn-primary btn-block" disabled title="يُفعّل في المرحلة الثانية"><i class="fa-solid fa-plus"></i> سند قبض لهذا العميل</button>
        </div>
      </section>
      <div class="cl-actions">
        <button type="button" class="btn btn-outline" id="clEditBtn"><i class="fa-solid fa-pen"></i> تعديل</button>
        <button type="button" class="btn btn-outline cl-del" id="clDeleteBtn"><i class="fa-solid fa-trash"></i> حذف العميل</button>
      </div>`);
    $('clSheetBody').querySelectorAll('[data-stage]').forEach(b => b.onclick = async () => {
      const s = STAGES[+b.dataset.stage];
      if(s === c.stage) return;
      if(await updateClient(c, {stage:s}, `انتقل ${c.name} إلى مرحلة «${s}»`)) openDetail(c);
    });
    $('clEditBtn').onclick = () => openForm(c);
    $('clDeleteBtn').onclick = async () => {
      if(!confirm(`حذف العميل «${c.name}» نهائيًا من قسم العملاء؟`)) return;
      const client = db(); if(!client) return;
      const {error} = await client.from('clients').delete().eq('id', c.id);
      if(error){ toast('تعذر الحذف', error.message||'حاول مرة أخرى','error'); return; }
      CLIENTS = CLIENTS.filter(x=>x.id!==c.id);
      closeSheet(); renderSummary(); renderList();
      toast('تم الحذف', `حُذف العميل ${c.name}`);
    };
  }
  function openForm(c){
    const edit = !!c;
    c = c || {};
    const num = v => v==null ? '' : v;
    sheet(`
      <div class="cl-detail-head"><div><h3>${edit?'تعديل عميل':'عميل جديد'}</h3><p>${edit?esc(c.name):'يُحفظ مباشرة في نظامك'}</p></div></div>
      <section class="card cl-card"><div class="card-body">
        <form id="clAddForm" class="cl-form">
          <label>اسم العميل<input class="input" name="name" required value="${esc(c.name||'')}" placeholder="مثال: محمد العتيبي"></label>
          <label>رقم الجوال<input class="input" name="phone" inputmode="tel" dir="ltr" value="${esc(c.phone||'')}" placeholder="05xxxxxxxx"></label>
          <label>الحي / المنطقة<input class="input" name="district" value="${esc(c.district||'')}" placeholder="مثال: حي الأندلس"></label>
          <label>نوع الشغل<select class="input" name="job_type">${['عزل سطح','عزل خزان','دورات مياه','أخرى'].map(j=>`<option ${c.job_type===j?'selected':''}>${j}</option>`).join('')}</select></label>
          <label>تفاصيل الشغل<input class="input" name="job_detail" value="${esc(c.job_detail||'')}" placeholder="مثال: ايبوكسي / رولات"></label>
          <label>المرحلة<select class="input" name="stage">${STAGES.map(s=>`<option ${c.stage===s?'selected':''}>${s}</option>`).join('')}</select></label>
          <label>التسعيرة (ر.س)<input class="input" name="quote" inputmode="decimal" value="${num(c.quote)}" placeholder="0.00"></label>
          <label>المدفوع (ر.س)<input class="input" name="paid" inputmode="decimal" value="${num(c.paid)}" placeholder="0.00"></label>
          <label>العربون (ر.س)<input class="input" name="deposit" inputmode="decimal" value="${num(c.deposit)}" placeholder="2,000"></label>
          <label class="cl-check"><input type="checkbox" name="deposit_paid" ${c.deposit_paid?'checked':''}> العربون مستلم</label>
          <label class="full">ملاحظات<textarea class="input" name="notes" rows="2">${esc(c.notes||'')}</textarea></label>
          <button type="submit" class="btn btn-primary btn-block full"><i class="fa-solid fa-floppy-disk"></i> ${edit?'حفظ التعديلات':'حفظ العميل'}</button>
        </form>
      </div></section>`);
    $('clAddForm').onsubmit = async e => {
      e.preventDefault();
      const f = new FormData(e.target);
      const money = k => { const v = parseFloat(String(f.get(k)||'').replace(/,/g,'')); return Number.isFinite(v) && v>=0 ? v : null; };
      const payload = {
        name: String(f.get('name')||'').trim(),
        phone: String(f.get('phone')||'').trim() || null,
        district: String(f.get('district')||'').trim() || null,
        job_type: String(f.get('job_type')||'') || null,
        job_detail: String(f.get('job_detail')||'').trim() || null,
        stage: String(f.get('stage')||STAGES[0]),
        quote: money('quote') ?? 0,
        paid: money('paid') ?? 0,
        deposit: money('deposit'),
        deposit_paid: f.get('deposit_paid') === 'on',
        notes: String(f.get('notes')||'').trim() || null
      };
      if(!payload.name) return;
      const client = db();
      if(!client){ toast('غير متصل','سجّل الدخول أولًا','error'); return; }
      const btn = e.target.querySelector('[type=submit]'); btn.disabled = true;
      try{
        if(edit){
          if(await updateClient(c, payload, `حُفظت تعديلات ${payload.name}`)) openDetail(c);
        }else{
          const {data, error} = await client.from('clients').insert(payload).select().single();
          if(error) throw error;
          CLIENTS.push(data); tableMissing = false; loaded = true;
          closeSheet(); renderSummary(); renderList();
          toast('تمت الإضافة', `أُضيف العميل ${payload.name}`);
        }
      }catch(err){
        toast('تعذر الحفظ', tableMissing||/clients/.test(err.message||'') ? 'قسم العملاء يحتاج تفعيل مرة وحدة بملف setup-clients.sql' : (err.message||'حاول مرة أخرى'), 'error');
      }finally{ btn.disabled = false; }
    };
  }
  function init(){
    if(!$('page-clients')) return;
    renderSummary(); renderList();
    $('clSearch').addEventListener('input', e => { query = e.target.value.trim(); renderList(); });
    $('clSort').addEventListener('change', e => { sort = e.target.value; renderList(); });
    document.querySelectorAll('[data-cl-filter]').forEach(b => b.onclick = () => {
      document.querySelectorAll('[data-cl-filter]').forEach(x=>x.classList.toggle('active', x===b));
      filter = b.dataset.clFilter; renderList();
    });
    $('clAddBtn').onclick = () => openForm(null);
    $('clSheetClose').onclick = closeSheet;
    $('clSheet').addEventListener('click', e => { if(e.target === $('clSheet')) closeSheet(); });
    document.addEventListener('keydown', e => { if(e.key==='Escape') closeSheet(); });
    // تحميل عند فتح صفحة العملاء، ومحاولات حتى تجهز جلسة Supabase
    document.addEventListener('click', e => {
      if(e.target.closest('[data-page="clients"],[data-h2page="clients"]')) loadClients(true);
    });
    let tries = 0;
    const iv = setInterval(() => { if(loaded || ++tries > 40) clearInterval(iv); else loadClients(); }, 1500);
    window.__clients = {loadClients, openDetail, get clients(){ return CLIENTS; }};
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
