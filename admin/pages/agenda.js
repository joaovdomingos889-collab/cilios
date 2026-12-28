import { S, $, $$, esc, rest, cached, icon, toast, modal, openForm, confirmDialog, pageHead, emptyState, dataTable, rowActions,
  ymd, today, parseD, addDays, cap, toMin, toHM, fdate, fdateLong, fdur, STATUS, STATUS_COLOR, statusBadge, can, waUrl } from '../core.js';
import { openAppointment, appointmentDetail, confirmAppointment } from './appointment.js';

const st = { view: 'day', date: today(), pro: '', status: '' };
let drawId = 0;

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
          <div class="btn-group">${[['day', 'Dia'], ['week', 'Semana'], ['month', 'Mês']].map(([k, l]) => `<button data-view="${k}" class="${st.view === k ? 'active' : ''}">${l}</button>`).join('')}</div>
        </div>
      </div>
      <div id="cal"></div>
    </div>`;

  const reload = () => draw(pros, el, ctx);
  $$('[data-nav]', el).forEach((b) => b.onclick = () => {
    const n = +b.dataset.nav; if (!n) st.date = today();
    else if (st.view === 'day') st.date = addDays(st.date, n);
    else if (st.view === 'week') st.date = addDays(st.date, 7 * n);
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
  if (st.view !== 'month') { const d = parseD(st.date); const s = addDays(st.date, -((d.getDay() + 6) % 7)); return [s, addDays(s, 6)]; }
  const d = parseD(st.date); const first = new Date(d.getFullYear(), d.getMonth(), 1); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const s = addDays(ymd(first), -((first.getDay() + 6) % 7)); const e = addDays(ymd(last), (7 - last.getDay()) % 7);
  return [s, e];
}

async function draw(pros, el, ctx) {
  const id = ++drawId;
  const cal = $('#cal', el); const [from, to] = range();
  const title = $('#calTitle', el);
  title.textContent = st.view === 'day' ? fdateLong(st.date) : st.view === 'month' ? cap(parseD(st.date).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })) : `${fdate(from).slice(0, 5)} – ${fdate(to)}`;
  cal.innerHTML = '<div class="skel" style="height:420px"></div>';
  try {
    const q = { from, to, professional_id: st.pro || undefined };
    const [appts, blocks] = await Promise.all([rest.list('appointments', q), rest.list('blocks', { from, to })]);
    if (id !== drawId) return; // a pessoa já trocou de dia
    const bl = blocks.filter((b) => !st.pro || !b.professional_id || String(b.professional_id) === st.pro);
    const reload = () => draw(pros, el, ctx);
    const pro = st.pro ? pros.find((p) => String(p.id) === st.pro) : null;
    if (st.view === 'day') dayView(cal, from, appts, bl, pro, reload);
    else if (st.view === 'week') weekView(cal, from, appts, bl, pro, reload);
    else monthView(cal, from, to, appts, bl);
  } catch (e) { if (id === drawId) cal.innerHTML = emptyState('alert', 'Não foi possível carregar a agenda', e.message); }
}

const isActive = (a) => !['cancelado', 'faltou'].includes(a.status);
const plural = (n) => `${n} ${n === 1 ? 'atendimento' : 'atendimentos'}`;
const byStart = (x, y) => (x.start || '').localeCompare(y.start || '');

// expediente do dia em minutos, ou null quando está fechado
function workHours(date, pro) {
  const dow = parseD(date).getDay(); const h = S.settings.hours[dow]; if (!h?.open) return null;
  let a = toMin(h.start), b = toMin(h.end); const sc = pro?.schedule?.[dow];
  if (sc) { if (!sc.on) return null; a = Math.max(a, toMin(sc.start)); b = Math.min(b, toMin(sc.end)); }
  return b > a ? [a, b] : null;
}
// intervalos livres de pelo menos 30 minutos
function freeGaps(date, appts, blocks, pro) {
  const wh = workHours(date, pro); if (!wh || date < today()) return [];
  let [at, end] = wh;
  if (date === today()) { const n = new Date(); at = Math.max(at, Math.ceil((n.getHours() * 60 + n.getMinutes()) / 15) * 15); }
  const busy = [...appts.filter(isActive).map((a) => [toMin(a.start), toMin(a.start) + a.duration]), ...blocks.map((b) => (b.start ? [toMin(b.start), toMin(b.end || '23:59')] : [0, 1440]))].sort((x, y) => x[0] - y[0]);
  const out = []; for (const [s, e] of busy) { if (Math.min(s, end) - at >= 30) out.push([at, Math.min(s, end)]); at = Math.max(at, e); }
  if (end - at >= 30) out.push([at, end]); return out;
}

const canEdit = (a) => can('agenda', 'w') && (S.user.role !== 'profissional' || a.professional_id === S.user.professional_id);
function apptCard(a, showPro) {
  const end = toMin(a.start) + a.duration; const n = new Date(); const m = n.getHours() * 60 + n.getMinutes();
  const now = a.date === today() && isActive(a) && a.status !== 'concluido' && m >= toMin(a.start) && m < end;
  return `<div class="ag-card st-${a.status}">
    <button type="button" class="ag-main" data-appt="${a.id}"><span class="ag-time"><b>${a.start}</b><small>até ${toHM(end)}</small></span>
      <span class="ag-info"><b>${esc(a.client_name)}</b><small>${esc(a.service_name)} · ${fdur(a.duration)}${showPro ? ` · ${esc(a.professional_name)}` : ''}</small></span></button>
    <div class="ag-side">${now ? '<span class="badge plain b-gold">Agora</span>' : ''}${statusBadge(a.status)}
      ${a.status === 'pendente' && canEdit(a) ? `<button type="button" class="btn btn-ok btn-sm" data-ok="${a.id}" title="Confirma e abre o WhatsApp da cliente">${icon('check')} Confirmar</button>` : ''}
      ${a.client_phone ? `<a class="icon-btn sm" target="_blank" rel="noopener" href="${esc(waUrl(a.client_phone, `Olá, ${a.client_name.split(' ')[0]}! 💕`))}" aria-label="WhatsApp de ${esc(a.client_name)}" title="WhatsApp">${icon('whatsapp')}</a>` : ''}</div></div>`;
}
const blockCard = (b) => `<div class="ag-block">${icon('lock')}<span><b>${b.start ? `${b.start} – ${b.end || ''}` : 'Dia inteiro'}</b> ${esc(b.reason || 'Bloqueado')}${b.professional_name && !st.pro ? ` · ${esc(b.professional_name)}` : ''}</span>${can('agenda', 'w') ? `<button type="button" class="btn btn-ghost btn-sm" data-block="${b.id}">Desbloquear</button>` : ''}</div>`;

function statusChips(rows) {
  const used = Object.entries(STATUS).filter(([k]) => rows.some((a) => a.status === k));
  if (st.status && !used.some(([k]) => k === st.status)) st.status = '';
  return used.length < 2 ? '' : `<div class="chips mb">${[['', 'Todos'], ...used].map(([k, l]) => `<button type="button" class="chip ${k === st.status ? 'active' : ''}" data-s="${k}">${l} (${k ? rows.filter((a) => a.status === k).length : rows.length})</button>`).join('')}</div>`;
}

function dayView(cal, monday, all, allBlocks, pro, reload) {
  const appts = all.filter((a) => a.date === st.date).sort(byStart); const blocks = allBlocks.filter((b) => b.date === st.date);
  const strip = Array.from({ length: 7 }, (_, i) => { const d = addDays(monday, i); const n = all.filter((a) => a.date === d && isActive(a)).length;
    return `<button type="button" class="ag-day ${d === st.date ? 'active' : ''} ${d === today() ? 'today' : ''} ${workHours(d, pro) ? '' : 'off'}" data-day="${d}" aria-label="${fdateLong(d)}, ${plural(n)}"><small>${parseD(d).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</small><b>${parseD(d).getDate()}</b><i>${n || ''}</i></button>`; }).join('');
  const chips = statusChips(appts); const active = appts.filter(isActive); const wh = workHours(st.date, pro);
  // com mais de uma profissional na tela não dá para dizer que o horário está livre
  const gaps = pro && !st.status ? freeGaps(st.date, appts, blocks, pro) : []; const w = can('agenda', 'w');
  const items = [...appts.filter((a) => !st.status || a.status === st.status).map((a) => [toMin(a.start), apptCard(a, !pro)]),
    ...(st.status ? [] : blocks.map((b) => [b.start ? toMin(b.start) : -1, blockCard(b)])),
    ...gaps.map(([s, e]) => [s, `<div class="ag-free"><span><b>${toHM(s)} – ${toHM(e)}</b> Livre · ${fdur(e - s)}</span>${w ? `<button type="button" class="btn btn-ghost btn-sm" data-free="${toHM(s)}">${icon('plus')} Agendar</button>` : ''}</div>`])].sort((x, y) => x[0] - y[0]);
  cal.innerHTML = `<div class="ag-strip">${strip}</div>
    <p class="ag-sum"><b>${active.length ? plural(active.length) : 'Nenhum atendimento'}</b>${wh ? ` · expediente das ${toHM(wh[0])} às ${toHM(wh[1])}` : ' · fechado neste dia'}</p>
    ${chips}<div class="ag-list">${items.length ? items.map((x) => x[1]).join('') : emptyState('calendar', wh ? 'Nada marcado neste dia' : 'Fechado neste dia')}</div>`;
  $$('[data-day]', cal).forEach((b) => b.onclick = () => { st.date = b.dataset.day; reload(); });
  $$('[data-free]', cal).forEach((b) => b.onclick = () => openAppointment({ date: st.date, start: b.dataset.free, professional_id: pro.id }, reload));
  bindCards(cal, all, allBlocks, reload);
}

function weekView(cal, monday, all, blocks, pro, reload) {
  const chips = statusChips(all); const w = can('agenda', 'w');
  cal.innerHTML = chips + Array.from({ length: 7 }, (_, i) => {
    const d = addDays(monday, i); const day = all.filter((a) => a.date === d).sort(byStart); const rows = day.filter((a) => !st.status || a.status === st.status); const bl = st.status ? [] : blocks.filter((b) => b.date === d).sort(byStart);
    const n = day.filter(isActive).length; const open = !!workHours(d, pro);
    return `<section class="ag-sec ${d === today() ? 'today' : ''}"><div class="ag-sec-h"><h3>${fdateLong(d)}</h3>${d === today() ? '<span class="badge plain b-gold">Hoje</span>' : ''}<span class="small muted grow">${n ? plural(n) : open ? 'Nada marcado' : 'Fechado'}</span>${w && open && d >= today() ? `<button type="button" class="icon-btn sm" data-add="${d}" aria-label="Agendar em ${fdateLong(d)}" title="Agendar">${icon('plus')}</button>` : ''}</div>
      ${rows.length || bl.length ? `<div class="ag-list">${bl.map(blockCard).join('')}${rows.map((a) => apptCard(a, !pro)).join('')}</div>` : ''}</section>`;
  }).join('');
  $$('[data-add]', cal).forEach((b) => b.onclick = () => openAppointment({ date: b.dataset.add, professional_id: pro?.id }, reload));
  bindCards(cal, all, blocks, reload);
}

function bindCards(cal, appts, blocks, reload) {
  $$('[data-s]', cal).forEach((b) => b.onclick = () => { st.status = b.dataset.s; reload(); });
  $$('[data-appt]', cal).forEach((b) => b.onclick = () => appointmentDetail(appts.find((a) => a.id === +b.dataset.appt), reload));
  $$('[data-ok]', cal).forEach((b) => b.onclick = async () => { b.disabled = true; try { await confirmAppointment(appts.find((a) => a.id === +b.dataset.ok)); reload(); } catch (e) { b.disabled = false; toast(e.message, 'err'); } });
  $$('[data-block]', cal).forEach((e) => e.onclick = async () => {
    const b = blocks.find((x) => x.id === +e.dataset.block);
    if (await confirmDialog(`Remover o bloqueio “${esc(b.reason || 'Bloqueado')}” de ${fdate(b.date)}?`, { ok: 'Remover bloqueio', danger: true })) { try { await rest.remove('blocks', b.id); toast('Bloqueio removido'); reload(); } catch (er) { toast(er.message, 'err'); } }
  });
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
