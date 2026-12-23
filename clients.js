'use strict';
/* ============================================================
   قسم العملاء — مطابقة مشروع إبراهيم «متابعة العملاء والتسعيرات
   والمدفوعات»: 21 مرحلة + مكتمل، أقساط، سندات قبض.
   البيانات من جدول public.clients في Supabase. أعمدة v2
   (stage_idx / installments / institution) تُضاف بملف
   setup-clients-v2.sql مرة وحدة؛ قبل تشغيله يعمل القسم
   بالبيانات القديمة (مرحلة نصية + عربون) بدون كسر.
   ============================================================ */
(() => {
  const STAGES = ['طلب تمتير','تمتير','تسعير','استلام العربون','عمل سند قبض','تنظيف السطح','استلام مبلغ العزل المائي','توصيل المواد','عمل سند قبض','تركيب الرول','عمل شهادة ضمان','استلام مبلغ الحراري','توصيل المواد','سند قبض','تركيب الحراري','تنظيف الحمامات','تركيب عازل اسمنتي','تركيب الطبقة الأولى أمريكي','استلام الدفعة للعزل المائي','عمل سند قبض','تركيب الطبقة الأخيرة من الأمريكي','مكتمل'];
  const LEGACY_STAGE = {'تسعير':3,'تمتير':2,'تنظيف سطح':6,'تنظيف السطح':6,'تنفيذ':10,'تسليم':22};
  const INST_LABELS = c => {
    if(c.job_type==='دورات مياه') return ['العربون','الدفعة النهائية'];
    if(c.job_type==='عزل خزان' && /ايبوكسي|إيبوكسي/.test(c.job_detail||'')) return ['العربون','الإيبوكسي'];
    if(c.job_type==='عزل خزان') return ['العربون','تركيب الرول'];
    return ['العربون','مبلغ العزل المائي','مبلغ الحراري','دورات المياه'];
  };
  let CLIENTS = [], loaded = false, tableMissing = false, hasV2 = false;
  let filter = 'all', instFilter = 'all', query = '', sort = 'entry';
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmt = n => Math.round(Number(n)||0).toLocaleString('en-US');
  const toast = (t,m,k) => { try{ showToast(t,m,k); }catch(e){} };
  const db = () => (typeof state !== 'undefined' && state.client) ? state.client : null;
  const stageIdx = c => {
    const i = parseInt(c.stage_idx,10);
    if(i>=1 && i<=22) return i;
    return LEGACY_STAGE[c.stage] || 3;
  };
  const installments = c => {
    if(Array.isArray(c.installments) && c.installments.length)
      return c.installments.filter(x=>x && (+x.amount||0)>0 || x.paid);
    if(c.deposit!=null && +c.deposit>0)
      return [{label:'العربون', amount:+c.deposit, paid:!!c.deposit_paid}];
    return [];
  };
  const paidOf = c => {
    const inst = installments(c);
    if(Array.isArray(c.installments) && c.installments.length)
      return inst.reduce((s,x)=>s+(x.paid?(+x.amount||0):0),0);
    return +c.paid||0;
  };

  async function loadClients(force){
    const client = db();
    if(!client || (loaded && !force)) return;
    try{
      const {data, error} = await client.from('clients').select('*').order('created_at',{ascending:true});
      if(error) throw error;
      CLIENTS = data || [];
      hasV2 = CLIENTS.length ? ('stage_idx' in CLIENTS[0]) : hasV2;
      loaded = true; tableMissing = false;
    }catch(e){ tableMissing = true; loaded = false; CLIENTS = []; }
    renderSummary(); renderList();
  }
  function totals(){
    const quote = CLIENTS.reduce((s,c)=>s+(+c.quote||0),0);
    const paid = CLIENTS.reduce((s,c)=>s+paidOf(c),0);
    return {quote, paid, remaining: quote-paid, count: CLIENTS.length};
  }
  function renderSummary(){
    if(!$('clSumQuote')) return;
    const t = totals();
    $('clSumQuote').innerHTML = `<b class="cl-sum-num">${fmt(t.quote)}</b>`;
    $('clSumPaid').innerHTML = `<b class="cl-sum-num">${fmt(t.paid)}</b>`;
    $('clSumRemaining').innerHTML = `<b class="cl-sum-num">${fmt(t.remaining)}</b>`;
    $('clSumCountFoot').textContent = `ريال · ${t.count} عميل`;
  }
  function clientCard(c){
    const cur = stageIdx(c), paid = paidOf(c), rem = (+c.quote||0)-paid;
    const pct = +c.quote>0 ? Math.min(100, Math.max(0,paid/+c.quote*100)) : 0;
    const dashes = Array.from({length:21},(_,i)=>`<span class="cl-dash ${i+1<cur||cur===22?'done':i+1===cur?'now':''}"></span>`).join('');
    const phone = (c.phone||'').replace(/[^0-9+]/g,'');
    const inst = installments(c);
    return `<article class="cl-client" data-card="${c.id}">
      <div class="cl-client-head">
        <div class="cl-client-id">
          <h3>${esc(c.name)}</h3>
          <p>${esc(c.job_type||'')}${c.job_detail?' — '+esc(c.job_detail):''}${c.district?' · '+esc(c.district):''}</p>
          ${phone?`<div class="cl-contact"><a class="cl-pill" dir="ltr" href="tel:${phone}">${esc(c.phone)}</a><a class="cl-pill wa" target="_blank" rel="noopener" href="https://wa.me/${phone.replace(/^0/,'966').replace('+','')}">واتساب</a></div>`:''}
        </div>
        <span class="cl-org">${esc(c.institution||'حلول المنازل')}</span>
      </div>
      <div class="cl-stage-panel">
        <div class="cl-stage-top"><b>المرحلة الحالية: <span class="cl-stage-name">${STAGES[cur-1]}</span></b><small>${Math.min(cur,21)} من 21</small></div>
        <div class="cl-dashes">${dashes}</div>
        <div class="cl-stage-btns">
          ${cur<22?`<button type="button" class="cl-next" data-next="${c.id}">التالي: ${STAGES[cur]} ←</button>`:`<button type="button" class="cl-next" disabled>مكتمل ✓</button>`}
          ${cur>1?`<button type="button" class="cl-back" data-back="${c.id}">→ رجوع</button>`:''}
          <button type="button" class="cl-all-stages" data-detail="${c.id}">كل المراحل</button>
        </div>
      </div>
      <div class="cl-money3">
        <div><small>الإجمالي</small><b>${fmt(c.quote)}</b></div>
        <div><small>المدفوع</small><b class="green">${fmt(paid)}</b></div>
        <div><small>المتبقي</small><b class="orange">${fmt(rem)}</b></div>
      </div>
      <div class="cl-progress"><span style="width:${pct}%"></span></div>
      ${inst.length?`<div class="cl-installments">${inst.map((x,i)=>`
        <label class="cl-inst"><input type="checkbox" data-inst="${c.id}:${i}" ${x.paid?'checked':''}><span>${esc(x.label||INST_LABELS(c)[i]||'دفعة')}</span><b>${fmt(x.amount)} ر.س</b></label>`).join('')}
      </div>`:''}
      ${c.notes?`<p class="cl-note">${esc(c.notes)}</p>`:''}
      <div class="cl-vouchers">
        <div class="cl-vouchers-head"><b>سندات القبض</b><button type="button" class="cl-pill-btn" disabled title="يُفعّل في المرحلة الثانية">+ سند قبض</button></div>
        <p>${paid>0?'المدفوع المسجل '+fmt(paid)+' ر.س':'لا سندات بعد — عند استلام إيصال العميل اصدر السند وسيُعرف غرضه من ترتيب الدفعة تلقائياً.'}</p>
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
      (instFilter==='all' || (c.institution||'حلول المنازل')===instFilter) &&
      (!query || [c.name,c.phone,c.district,c.job_type].join(' ').includes(query)));
    if(sort==='remaining') rows=[...rows].sort((a,b)=>((+b.quote||0)-paidOf(b))-((+a.quote||0)-paidOf(a)));
    if(sort==='total') rows=[...rows].sort((a,b)=>(+b.quote||0)-(+a.quote||0));
    $('clEmpty').classList.toggle('hidden', rows.length>0);
    $('clList').innerHTML = rows.map(clientCard).join('');
    const byId = id => CLIENTS.find(c=>c.id===id);
    const move = d => async b => { const c=byId(b.dataset[d<0?'back':'next']); const n=stageIdx(c)+d;
      await updateClient(c,{stage_idx:n, stage:STAGES[n-1]},`انتقل ${c.name} إلى مرحلة «${STAGES[n-1]}»`); };
    $('clList').querySelectorAll('[data-next]').forEach(b=>b.onclick=()=>move(1)(b));
    $('clList').querySelectorAll('[data-back]').forEach(b=>b.onclick=()=>move(-1)(b));
    $('clList').querySelectorAll('[data-detail]').forEach(b=>b.onclick=()=>openDetail(byId(b.dataset.detail)));
    $('clList').querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>openForm(byId(b.dataset.edit)));
    $('clList').querySelectorAll('[data-inst]').forEach(cb=>cb.onchange=async()=>{
      const [id,i] = cb.dataset.inst.split(':'); const c=byId(id);
      const inst = installments(c).map((x,j)=> j===+i ? {...x, paid:cb.checked} : {...x});
      const paid = inst.reduce((s,x)=>s+(x.paid?(+x.amount||0):0),0);
      await updateClient(c,{installments:inst, paid, deposit_paid:!!(inst[0]&&inst[0].paid)},
        cb.checked?`سُجّلت دفعة «${inst[+i].label}» مستلمة`:`أُلغي تسجيل دفعة «${inst[+i].label}»`);
    });
    $('clList').querySelectorAll('[data-delete]').forEach(b=>b.onclick=async()=>{
      const c=byId(b.dataset.delete);
      if(!confirm(`حذف العميل «${c.name}» نهائيًا من قسم العملاء؟`)) return;
      const client=db(); if(!client) return;
      const {error}=await client.from('clients').delete().eq('id',c.id);
      if(error){toast('تعذر الحذف',error.message||'حاول مرة أخرى','error');return;}
      CLIENTS=CLIENTS.filter(x=>x.id!==c.id); renderSummary(); renderList(); toast('تم الحذف',`حُذف العميل ${c.name}`);
    });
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
    let {data, error} = await client.from('clients').update(patch).eq('id', c.id).select().single();
    if(error && !hasV2){
      // أعمدة v2 غير موجودة بعد: احفظ بالحقول القديمة فقط
      const legacy = {...patch}; delete legacy.stage_idx; delete legacy.installments; delete legacy.institution;
      if(legacy.stage && !['تسعير','تمتير','تنظيف سطح','تنفيذ','تسليم'].includes(legacy.stage))
        legacy.stage = legacy.stage==='تنظيف السطح' ? 'تنظيف سطح' : (STAGES.indexOf(legacy.stage)<2?'تمتير':STAGES.indexOf(legacy.stage)<6?'تسعير':'تنفيذ');
      ({data, error} = await client.from('clients').update(legacy).eq('id', c.id).select().single());
      if(!error) Object.assign(c, patch);
    }
    if(error){ toast('تعذر الحفظ', error.message||'حاول مرة أخرى','error'); return false; }
    Object.assign(c, data);
    renderSummary(); renderList();
    if(okMsg) toast('تم الحفظ', okMsg);
    return true;
  }
  function openDetail(c){
    if(!c) return;
    const cur = stageIdx(c);
    sheet(`
      <div class="cl-detail-head"><div><h3>${esc(c.name)}</h3>
      <p>المرحلة الحالية: ${STAGES[cur-1]} · ${Math.min(cur,21)} من 21</p></div></div>
      <section class="card cl-card"><div class="card-body">
        <div class="cl-stage-list">${STAGES.map((s,i)=>`
          <button type="button" class="cl-stage-row ${i+1<cur?'done':i+1===cur?'now':''}" data-stage="${i+1}">
            <span class="cl-dot">${i+1<cur?'<i class="fa-solid fa-check"></i>':i+1}</span><span>${i+1}. ${s}</span>
          </button>`).join('')}</div>
        <p class="cl-stage-hint">اضغط أي مرحلة لنقل العميل لها</p>
      </div></section>`);
    $('clSheetBody').querySelectorAll('[data-stage]').forEach(b => b.onclick = async () => {
      const n = +b.dataset.stage;
      if(n === cur) return;
      if(await updateClient(c, {stage_idx:n, stage:STAGES[n-1]}, `انتقل ${c.name} إلى مرحلة «${STAGES[n-1]}»`)) openDetail(c);
    });
  }
  function openForm(c){
    const edit = !!c;
    c = c || {};
    const inst = edit ? installments(c) : [];
    const labels = INST_LABELS(c.job_type?c:{job_type:'عزل سطح'});
    const instVal = i => inst[i] ? inst[i].amount : '';
    sheet(`
      <div class="cl-detail-head"><div><h3>${edit?'تعديل عميل':'عميل جديد'}</h3><p>${edit?esc(c.name):'يُحفظ مباشرة في نظامك'}</p></div></div>
      <section class="card cl-card"><div class="card-body">
        <form id="clAddForm" class="cl-form">
          <label>اسم العميل<input class="input" name="name" required value="${esc(c.name||'')}" placeholder="مثال: محمد العتيبي"></label>
          <label>رقم الجوال<input class="input" name="phone" inputmode="tel" dir="ltr" value="${esc(c.phone||'')}" placeholder="05xxxxxxxx"></label>
          <label>الحي / المنطقة<input class="input" name="district" value="${esc(c.district||'')}" placeholder="مثال: حي الأندلس"></label>
          <label>نوع الشغل<select class="input" name="job_type">${['عزل سطح','عزل خزان','دورات مياه','شهادة ضمان','أخرى'].map(j=>`<option ${c.job_type===j?'selected':''}>${j}</option>`).join('')}</select></label>
          <label>تفاصيل الشغل<input class="input" name="job_detail" value="${esc(c.job_detail||'')}" placeholder="مثال: ايبوكسي / رولات"></label>
          <label>المرحلة<select class="input" name="stage_idx">${STAGES.map((s,i)=>`<option value="${i+1}" ${stageIdx(c)===i+1&&edit?'selected':''}>${i+1}. ${s}</option>`).join('')}</select></label>
          <label>الإجمالي (ر.س)<input class="input" name="quote" inputmode="decimal" value="${c.quote??''}" placeholder="0"></label>
          ${labels.map((l,i)=>`<label>${l} (ر.س)<input class="input" name="inst${i}" inputmode="decimal" value="${instVal(i)}" placeholder="0"></label>`).join('')}
          <label class="full">ملاحظات<textarea class="input" name="notes" rows="2">${esc(c.notes||'')}</textarea></label>
          <button type="submit" class="btn btn-primary btn-block full"><i class="fa-solid fa-floppy-disk"></i> ${edit?'حفظ التعديلات':'حفظ العميل'}</button>
        </form>
      </div></section>`);
    $('clAddForm').onsubmit = async e => {
      e.preventDefault();
      const f = new FormData(e.target);
      const money = k => { const v = parseFloat(String(f.get(k)||'').replace(/,/g,'')); return Number.isFinite(v) && v>=0 ? v : null; };
      const job = {job_type:String(f.get('job_type')||''), job_detail:String(f.get('job_detail')||'')};
      const lbls = INST_LABELS(job);
      const newInst = lbls.map((l,i)=>({label:l, amount:money('inst'+i)??0, paid:!!(inst[i]&&inst[i].paid)}))
        .filter(x=>x.amount>0||x.paid);
      const n = parseInt(f.get('stage_idx'),10)||1;
      const payload = {
        name: String(f.get('name')||'').trim(),
        phone: String(f.get('phone')||'').trim() || null,
        district: String(f.get('district')||'').trim() || null,
        job_type: job.job_type || null,
        job_detail: job.job_detail.trim() || null,
        stage_idx: n, stage: STAGES[n-1],
        quote: money('quote') ?? newInst.reduce((s,x)=>s+x.amount,0),
        paid: newInst.reduce((s,x)=>s+(x.paid?x.amount:0),0),
        deposit: newInst[0]?newInst[0].amount:null,
        deposit_paid: !!(newInst[0]&&newInst[0].paid),
        installments: newInst,
        institution: c.institution || 'حلول المنازل',
        notes: String(f.get('notes')||'').trim() || null
      };
      if(!payload.name) return;
      const client = db();
      if(!client){ toast('غير متصل','سجّل الدخول أولًا','error'); return; }
      const btn = e.target.querySelector('[type=submit]'); btn.disabled = true;
      try{
        if(edit){
          if(await updateClient(c, payload, `حُفظت تعديلات ${payload.name}`)) closeSheet();
        }else{
          let {data, error} = await client.from('clients').insert(payload).select().single();
          if(error && !hasV2){
            const legacy = {...payload}; delete legacy.stage_idx; delete legacy.installments; delete legacy.institution;
            if(!['تسعير','تمتير','تنظيف سطح','تنفيذ','تسليم'].includes(legacy.stage))
              legacy.stage = legacy.stage==='تنظيف السطح'?'تنظيف سطح':(n<3?'تمتير':n<6?'تسعير':'تنفيذ');
            ({data, error} = await client.from('clients').insert(legacy).select().single());
            if(!error) Object.assign(data, payload);
          }
          if(error) throw error;
          CLIENTS.push(data); tableMissing = false; loaded = true;
          closeSheet(); renderSummary(); renderList();
          toast('تمت الإضافة', `أُضيف العميل ${payload.name}`);
        }
      }catch(err){
        toast('تعذر الحفظ', tableMissing ? 'قسم العملاء يحتاج تفعيل مرة وحدة بملف setup-clients.sql' : (err.message||'حاول مرة أخرى'), 'error');
      }finally{ btn.disabled = false; }
    };
  }
  function init(){
    if(!$('page-clients')) return;
    const sf = $('clStageFilter');
    if(sf) sf.innerHTML = '<option value="all">كل المراحل</option>' +
      STAGES.map((s,i)=>`<option value="${i+1}">${i+1}. ${s}</option>`).join('');
    renderSummary(); renderList();
    $('clSearch').addEventListener('input', e => { query = e.target.value.trim(); renderList(); });
    $('clSort').addEventListener('change', e => { sort = e.target.value; renderList(); });
    if(sf) sf.addEventListener('change', e => { filter = e.target.value; renderList(); });
    document.querySelectorAll('[data-cl-inst]').forEach(b => b.onclick = () => {
      document.querySelectorAll('[data-cl-inst]').forEach(x=>x.classList.toggle('active', x===b));
      instFilter = b.dataset.clInst; renderList();
    });
    $('clAddBtn').onclick = () => openForm(null);
    $('clSheetClose').onclick = closeSheet;
    $('clSheet').addEventListener('click', e => { if(e.target === $('clSheet')) closeSheet(); });
    document.addEventListener('keydown', e => { if(e.key==='Escape') closeSheet(); });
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
