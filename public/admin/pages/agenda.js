import { S, $, $$, esc, rest, cached, icon, toast, modal, openForm, confirmDialog, pageHead, emptyState, dataTable, rowActions,
  ymd, today, parseD, addDays, cap, toMin, toHM, fdate, fdateLong, fdur, STATUS, STATUS_COLOR, statusBadge, can, avatar } from '../core.js';
import { openAppointment, appointmentDetail } from './appointment.js';

const HH = 60; // px por hora
const st = { view: 'day', date: today(), pro: '' };

export async function render(el, ctx) {
  if (ctx.params.get('date')) st.date = ctx.params.get('date');
  const pros = (await cached('professionals')).filter((p) => p.active);
  const mine = S.user.role === 'profissional' ? S.user.professional_id : null;
  if (mine) st.pro = String(mine);
  if (pros.length === 1) st.pro = String(pros[0].id);
  const w = can('agenda', 'w');

  el.innerHTML = `${pageHead('Agenda', 'Gerencie horários, confirmações e bloqueios', `
    ${w ? `<button class="btn btn-ghost" id="blockBtn">${icon('lock')} Bloquear horário</button>` : ''}
    <button class="btn btn-ghost" id="faltasBtn">${icon('ban')} Faltas</button>
    ${w ? `<button class="btn btn-primary" id="newBtn">${icon('plus')} Novo agendamento</button>` : ''}`)}
    <div class="card" style="padding:1.1rem">
      <div class="cal-toolbar">
        <div class="flex"><button class="icon-btn" data-nav="-1">${icon('chevL')}</button><button class="btn btn-ghost btn-sm" data-nav="0">Hoje</button><button class="icon-btn" data-nav="1">${icon('chevR')}</button><h2 id="calTitle" style="margin-left:.5rem"></h2></div>
        <div class="flex wrap">
          ${mine || pros.length === 1 ? '' : `<select class="input" id="proFilter" style="width:auto"><option value="">Todas as profissionais</option>${pros.map((p) => `<option value="${p.id}" ${String(p.id) === st.pro ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`}
          <div class="btn-group">${[['day', 'Dia'], ['week', 'Semana'], ['month', 'Mês'], ['list', 'Lista']].map(([k, l]) => `<button data-view="${k}" class="${st.view === k ? 'active' : ''}">${l}</button>`).join('')}</div>
        </div>
      </div>
      <div class="status-legend mb">${Object.entries(STATUS).map(([k, l]) => `<span><i style="background:${STATUS_COLOR[k]}"></i>${l}</span>`).join('')}<span><i style="background:repeating-linear-gradient(45deg,#e9e1de,#e9e1de 3px,#f6f1ef 3px,#f6f1ef 6px)"></i>Bloqueado / fora do expediente</span></div>
      <div id="cal"></div>
    </div>`;

  const reload = () => draw(pros, el, ctx);
  $$('[data-nav]', el).forEach((b) => b.onclick = () => {
    const n = +b.dataset.nav; if (!n) st.date = today();
    else if (st.view === 'day') st.date = addDays(st.date, n);
    else if (st.view === 'week' || st.view === 'list') st.date = addDays(st.date, 7 * n);
    else { const d = parseD(st.date); d.setDate(1); d.setMonth(d.getMonth() + n); st.date = ymd(d); }
    reload();
  });
  $$('[data-view]', el).forEach((b) => b.onclick = () => { st.view = b.dataset.view; $$('[data-view]', el).forEach((x) => x.classList.toggle('active', x === b)); reload(); });
  $('#proFilter') && ($('#proFilter').onchange = (e) => { st.pro = e.target.value; reload(); });
  $('#newBtn') && ($('#newBtn').onclick = () => openAppointment({ date: st.date, professional_id: st.pro ? +st.pro : undefined }, reload));
  $('#blockBtn') && ($('#blockBtn').onclick = () => openBlocks(pros, reload));
  $('#faltasBtn').onclick = () => openNoShows();
  await reload();
  if (ctx.params.get('novo') && w) { history.replaceState(null, '', '#/agenda'); openAppointment({ date: st.date, professional_id: st.pro ? +st.pro : undefined }, reload); }
}

function range() {
  if (st.view === 'day') return [st.date, st.date];
  if (st.view === 'week' || st.view === 'list') { const d = parseD(st.date); const s = addDays(st.date, -((d.getDay() + 6) % 7)); return [s, addDays(s, 6)]; }
  const d = parseD(st.date); const first = new Date(d.getFullYear(), d.getMonth(), 1); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const s = addDays(ymd(first), -((first.getDay() + 6) % 7)); const e = addDays(ymd(last), (7 - last.getDay()) % 7);
  return [s, e];
}

async function draw(pros, el, ctx) {
  const cal = $('#cal', el); const [from, to] = range();
  const title = $('#calTitle', el);
  title.textContent = st.view === 'day' ? fdateLong(st.date) : st.view === 'month' ? cap(parseD(st.date).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })) : `${fdate(from).slice(0, 5)} – ${fdate(to)}`;
  cal.innerHTML = '<div class="skel" style="height:420px"></div>';
  try {
    const q = { from, to, professional_id: st.pro || undefined };
    const [appts, blocks] = await Promise.all([rest.list('appointments', q), rest.list('blocks', { from, to })]);
    const bl = blocks.filter((b) => !st.pro || !b.professional_id || String(b.professional_id) === st.pro);
    const reload = () => draw(pros, el, ctx);
    const shownPros = pros.filter((p) => !st.pro || String(p.id) === st.pro);
    if (st.view === 'day') dayView(cal, shownPros.map((p) => ({ key: p.id, label: p.name, photo: p.photo, date: st.date, pro: p })), appts, bl, reload);
    else if (st.view === 'week') { const cols = []; for (let i = 0; i < 7; i++) { const d = addDays(from, i); cols.push({ key: d, label: parseD(d).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit' }), date: d, pro: st.pro ? pros.find((p) => String(p.id) === st.pro) : null }); } dayView(cal, cols, appts, bl, reload); }
    else if (st.view === 'month') monthView(cal, from, to, appts, bl);
    else listView(cal, appts, reload);
  } catch (e) { cal.innerHTML = emptyState('alert', 'Não foi possível carregar a agenda', e.message); }
}

function dayView(cal, cols, appts, blocks, reload) {
  const hours = S.settings.hours;
  const open = Object.values(hours).filter((h) => h.open);
  const startH = Math.floor(Math.min(...open.map((h) => toMin(h.start))) / 60);
  const endH = Math.ceil(Math.max(...open.map((h) => toMin(h.end))) / 60);
  const px = (m) => ((m - startH * 60) / 60) * HH;
  const isWeek = st.view === 'week';
  if (!cols.length) { cal.innerHTML = emptyState('user', 'Nenhuma profissional ativa'); return; }
  const now = new Date(); const nowMin = now.getHours() * 60 + now.getMinutes();
  let html = `<div class="day-grid" style="--hh:${HH}px;grid-template-columns:64px repeat(${cols.length},minmax(${isWeek && !st.pro ? 300 : 150}px,1fr))">
    <div class="dg-head hcol"></div>${cols.map((c) => `<div class="dg-head ${c.date === today() && isWeek ? 'today' : ''}">${!isWeek ? `${avatar(c.label, c.photo)}` : ''}<b style="text-transform:capitalize">${esc(c.label)}</b></div>`).join('')}
    <div class="hcol">${Array.from({ length: endH - startH }, (_, i) => `<div class="hour-lbl">${String(startH + i).padStart(2, '0')}:00</div>`).join('')}</div>`;
  for (const c of cols) {
    const dow = parseD(c.date).getDay(); const h = hours[dow];
    const sc = c.pro?.schedule?.[dow];
    let from = h.open ? toMin(h.start) : null, to = h.open ? toMin(h.end) : null;
    if (sc) { if (!sc.on) from = to = null; else if (from != null) { from = Math.max(from, toMin(sc.start)); to = Math.min(to, toMin(sc.end)); } }
    let off = '';
    if (from == null) off = `<div class="off" style="top:0;height:${px(endH * 60)}px"></div>`;
    else { if (from > startH * 60) off += `<div class="off" style="top:0;height:${px(from)}px"></div>`; if (to < endH * 60) off += `<div class="off" style="top:${px(to)}px;height:${px(endH * 60) - px(to)}px"></div>`; }
    const evs = appts.filter((a) => a.date === c.date && (isWeek ? true : a.professional_id === c.key));
    const bls = blocks.filter((b) => b.date === c.date && (isWeek || !b.professional_id || b.professional_id === c.key));
    // distribuição em faixas para eventos sobrepostos
    const items = [...evs.map((a) => ({ s: toMin(a.start), e: toMin(a.start) + a.duration, a })), ...bls.map((b) => ({ s: b.start ? toMin(b.start) : startH * 60, e: b.start ? toMin(b.end || '23:59') : endH * 60, b }))].sort((x, y) => x.s - y.s);
    const lanesEnd = []; items.forEach((it) => { let l = lanesEnd.findIndex((e) => e <= it.s); if (l < 0) { l = lanesEnd.length; lanesEnd.push(0); } lanesEnd[l] = it.e; it.lane = l; });
    items.forEach((it) => { it.n = Math.max(...items.filter((o) => o.s < it.e && o.e > it.s).map((o) => o.lane)) + 1; });
    html += `<div class="dg-col" data-date="${c.date}" data-pro="${isWeek ? (c.pro?.id || '') : c.key}">
      ${Array.from({ length: endH - startH }, (_, i) => `<div class="slotline" data-h="${startH + i}"></div>`).join('')}${off}
      ${items.map((it, i) => { const top = px(it.s), hgt = Math.max(22, px(it.e) - px(it.s) - 2); const w = 100 / it.n; const pos = `top:${top}px;height:${hgt}px;left:calc(${w * it.lane}% + 3px);right:auto;width:calc(${w}% - 6px)`;
        if (it.b) return `<div class="ev block" style="${pos}" data-block="${it.b.id}" title="${esc(it.b.reason || 'Bloqueio')}"><b>${icon('lock', 'sm')} ${esc(it.b.reason || 'Bloqueado')}</b>${it.b.start ? `${it.b.start}–${it.b.end}` : 'Dia inteiro'}${!it.b.professional_id ? ' · todas' : it.b.professional_name && isWeek ? ' · ' + esc(it.b.professional_name.split(' ')[0]) : ''}</div>`;
        const a = it.a; return `<div class="ev st-${a.status}" style="${pos}" data-appt="${a.id}" title="${esc(a.client_name)} — ${esc(a.service_name)}"><b>${a.start} · ${esc(a.client_name)}</b>${esc(a.service_name)}${isWeek && !st.pro ? `<br><span style="opacity:.8">${esc(a.professional_name.split(' ')[0])}</span>` : ''}</div>`; }).join('')}
      ${c.date === today() && nowMin > startH * 60 && nowMin < endH * 60 ? `<div class="now-line" style="top:${px(nowMin)}px"></div>` : ''}
    </div>`;
  }
  cal.innerHTML = html + '</div>';
  const w = can('agenda', 'w');
  $$('.slotline', cal).forEach((s) => s.onclick = (e) => {
    if (!w) return; const col = s.parentElement; const r = s.getBoundingClientRect(); const half = e.clientY - r.top > r.height / 2 ? 30 : 0;
    openAppointment({ date: col.dataset.date, start: toHM(+s.dataset.h * 60 + half), professional_id: col.dataset.pro ? +col.dataset.pro : undefined }, reload);
  });
  $$('[data-appt]', cal).forEach((e) => e.onclick = () => appointmentDetail(appts.find((a) => a.id === +e.dataset.appt), reload));
  $$('[data-block]', cal).forEach((e) => e.onclick = async () => {
    if (!w) return; const b = blocks.find((x) => x.id === +e.dataset.block);
    if (await confirmDialog(`Remover o bloqueio “${esc(b.reason || 'Bloqueado')}” de ${fdate(b.date)}?`, { ok: 'Remover bloqueio', danger: true })) { try { await rest.remove('blocks', b.id); toast('Bloqueio removido'); reload(); } catch (er) { toast(er.message, 'err'); } }
  });
  // rolar até a hora atual
  const grid = $('.day-grid', cal); if (grid && cols.some((c) => c.date === today())) grid.scrollTop = Math.max(0, px(nowMin) - 120);
}

function monthView(cal, from, to, appts, blocks) {
  const cur = parseD(st.date).getMonth(); const hours = S.settings.hours;
  let html = `<div class="month-grid">${['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((d) => `<div class="dow">${d}</div>`).join('')}`;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const dt = parseD(d); const ev = appts.filter((a) => a.date === d && a.status !== 'cancelado').sort((a, b) => a.start.localeCompare(b.start));
    const fullBlock = blocks.some((b) => b.date === d && !b.start && !b.professional_id);
    html += `<div class="mcell ${dt.getMonth() !== cur ? 'out' : ''} ${d === today() ? 'today' : ''} ${!hours[dt.getDay()].open || fullBlock ? 'closed' : ''}" data-d="${d}"><div class="dn"><span>${dt.getDate()}</span>${ev.length ? `<small class="muted">${ev.length}</small>` : ''}</div>
      ${fullBlock ? '<div class="mev" style="border-color:#9C9390;background:#efeceb">Bloqueado</div>' : ''}
      ${ev.slice(0, 3).map((a) => `<div class="mev" style="border-color:${STATUS_COLOR[a.status]};background:${STATUS_COLOR[a.status]}1A">${a.start} ${esc(a.client_name.split(' ')[0])}</div>`).join('')}${ev.length > 3 ? `<div class="more">+${ev.length - 3} mais</div>` : ''}</div>`;
  }
  cal.innerHTML = html + '</div>';
  $$('.mcell', cal).forEach((c) => c.onclick = () => { st.date = c.dataset.d; st.view = 'day'; location.hash = `#/agenda?date=${c.dataset.d}&v=${Date.now() % 1000}`; });
}

function listView(cal, appts, reload) {
  const rows = [...appts].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  cal.innerHTML = '<div class="toolbar"><div class="chips" id="stF"></div></div><div id="lt"></div>';
  let filt = '';
  const tbl = dataTable($('#lt', cal), {
    rows, pageSize: 20, onRow: (a) => appointmentDetail(a, reload),
    columns: [
      { key: 'date', label: 'Data', render: (a) => `${fdate(a.date)} <span class="muted">${a.start}</span>`, sortVal: (a) => a.date + a.start },
      { key: 'client_name', label: 'Cliente', render: (a) => `<b style="font-weight:500">${esc(a.client_name)}</b><div class="small muted">${esc(a.client_phone || '')}</div>` },
      { key: 'service_name', label: 'Procedimento' }, { key: 'professional_name', label: 'Profissional' },
      { key: 'duration', label: 'Duração', render: (a) => fdur(a.duration) },
      { key: 'status', label: 'Status', render: (a) => statusBadge(a.status) }
    ]
  });
  const chips = $('#stF', cal);
  chips.innerHTML = [['', 'Todos'], ...Object.entries(STATUS)].map(([k, l]) => `<button class="chip ${k === filt ? 'active' : ''}" data-s="${k}">${l} (${k ? rows.filter((r) => r.status === k).length : rows.length})</button>`).join('');
  $$('[data-s]', chips).forEach((b) => b.onclick = () => { filt = b.dataset.s; $$('[data-s]', chips).forEach((x) => x.classList.toggle('active', x === b)); tbl.update(rows.filter((r) => !filt || r.status === filt)); });
}

async function openBlocks(pros, reload) {
  const mine = S.user.role === 'profissional' ? S.user.professional_id : null;
  const list = await rest.list('blocks', { from: today() });
  const m = modal({ title: 'Bloqueios de agenda', size: 'lg', body: `
    <div class="notice mb">${icon('info')}<span>Bloqueie dias inteiros (feriados, folgas) ou intervalos (almoço, cursos). Horários bloqueados não aparecem no agendamento online.</span></div>
    <form class="form-grid" id="blForm">
      <div class="field"><label>Data *</label><input class="input" type="date" name="date" value="${today()}" required></div>
      <div class="field"><label>Profissional</label><select class="input" name="professional_id" ${mine ? 'disabled' : ''}>${mine ? '' : '<option value="">Toda a clínica</option>'}${pros.filter((p) => !mine || p.id === mine).map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></div>
      <div class="field"><label>Início (vazio = dia inteiro)</label><input class="input" type="time" name="start"></div>
      <div class="field"><label>Fim</label><input class="input" type="time" name="end"></div>
      <div class="field full"><label>Motivo</label><input class="input" name="reason" placeholder="Ex.: Feriado, curso, almoço"></div>
      <div class="full flex"><label class="check"><input type="checkbox" name="repeat"> Repetir por</label><input class="input" type="number" name="days" min="1" max="60" value="1" style="width:80px"> <span class="small muted">dia(s) seguidos</span><div class="grow"></div><button class="btn btn-primary" type="submit">${icon('lock')} Bloquear</button></div>
    </form>
    <h3 class="mt2 mb">Próximos bloqueios</h3><div id="blList"></div>`, footer: [{ label: 'Fechar', cls: 'btn-primary', onClick: ({ close }) => { close(); reload(); } }] });
  const drawList = (rows) => dataTable($('#blList', m.el), { rows, pageSize: 8, empty: 'Nenhum bloqueio futuro', columns: [
    { key: 'date', label: 'Data', render: (b) => fdate(b.date) }, { key: 'time', label: 'Horário', render: (b) => (b.start ? `${b.start} – ${b.end || ''}` : 'Dia inteiro') },
    { key: 'professional_name', label: 'Profissional', render: (b) => esc(b.professional_name || 'Toda a clínica') }, { key: 'reason', label: 'Motivo' },
    { key: '', label: '', cls: 'right', render: () => rowActions([['del', 'trash', 'Remover']]), actions: { del: async (b) => { try { await rest.remove('blocks', b.id); toast('Bloqueio removido'); drawList(await rest.list('blocks', { from: today() })); } catch (e) { toast(e.message, 'err'); } } } }
  ] });
  drawList(list);
  $('#blForm', m.el).onsubmit = async (e) => {
    e.preventDefault(); const f = e.target;
    if (!f.date.value) return toast('Informe a data', 'err');
    if ((f.start.value && !f.end.value) || (!f.start.value && f.end.value)) return toast('Informe início e fim, ou deixe ambos vazios para o dia inteiro', 'err');
    if (f.start.value && f.end.value <= f.start.value) return toast('O fim deve ser depois do início', 'err');
    const n = f.repeat.checked ? Math.min(60, +f.days.value || 1) : 1;
    try {
      for (let i = 0; i < n; i++) await rest.create('blocks', { date: addDays(f.date.value, i), professional_id: mine || (f.professional_id.value ? +f.professional_id.value : null), start: f.start.value || null, end: f.end.value || null, reason: f.reason.value });
      toast(n > 1 ? `${n} bloqueios criados` : 'Horário bloqueado'); f.reason.value = ''; drawList(await rest.list('blocks', { from: today() }));
    } catch (er) { toast(er.message, 'err'); }
  };
}

async function openNoShows() {
  const from = addDays(today(), -180);
  const rows = (await rest.list('appointments', { from, to: today(), status: 'faltou' }));
  const byClient = Object.values(rows.reduce((acc, a) => { (acc[a.client_id] ||= { name: a.client_name, phone: a.client_phone, n: 0, last: '' }).n++; if (a.date > acc[a.client_id].last) acc[a.client_id].last = a.date; return acc; }, {})).sort((a, b) => b.n - a.n);
  const m = modal({ title: 'Controle de faltas', size: 'lg', body: `<p class="muted mb">Últimos 6 meses · ${rows.length} falta(s) registrada(s)</p><div class="grid g2"><div><h3 class="mb">Clientes com mais faltas</h3><div id="nsC"></div></div><div><h3 class="mb">Registros recentes</h3><div id="nsR"></div></div></div>`, footer: [{ label: 'Fechar', cls: 'btn-primary', onClick: ({ close }) => close() }] });
  dataTable($('#nsC', m.el), { rows: byClient, pageSize: 8, empty: 'Nenhuma falta 🎉', columns: [{ key: 'name', label: 'Cliente' }, { key: 'n', label: 'Faltas', render: (r) => `<span class="badge ${r.n > 1 ? 's-cancelado' : 's-faltou'}">${r.n}</span>` }, { key: 'last', label: 'Última', render: (r) => fdate(r.last) }] });
  dataTable($('#nsR', m.el), { rows, pageSize: 8, empty: 'Nenhuma falta', columns: [{ key: 'date', label: 'Data', render: (a) => fdate(a.date) }, { key: 'client_name', label: 'Cliente' }, { key: 'service_name', label: 'Serviço' }] });
}
