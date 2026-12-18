import { S, $, $$, esc, rest, cached, invalidate, icon, toast, modal, openForm, confirmDialog, pageHead, emptyState, dataTable, rowActions, tabs, kpi,
  brl, fdate, fdur, today, addDays, avatar, statusBadge, can, exportExcel, waUrl, ago } from '../core.js';
import { openAppointment, appointmentDetail } from './appointment.js';

const TAGS = ['VIP', 'Indicação', 'Pacote', 'Noiva', 'Pele sensível', 'Influenciadora', 'Aniversariante'];
const fields = () => [
  { name: 'name', label: 'Nome completo', required: true, full: true },
  { name: 'phone', label: 'Telefone / WhatsApp', type: 'tel', placeholder: '(11) 90000-0000' },
  { name: 'email', label: 'E-mail', type: 'email' },
  { name: 'birthdate', label: 'Data de nascimento', type: 'date' },
  { name: 'source', label: 'Como nos conheceu', type: 'select', options: ['instagram', 'indicação', 'site', 'google', 'manual', 'outro'] },
  { name: 'tags', label: 'Etiquetas', type: 'tags', suggest: TAGS },
  { name: 'preferences', label: 'Preferências', type: 'textarea', rows: 2, placeholder: 'Curvatura, espessura, tipo de efeito, horários preferidos…' },
  { name: 'notes', label: 'Observações internas', type: 'textarea', rows: 2, placeholder: 'Visível apenas para a equipe' }
];

export async function render(el, ctx) {
  const w = can('clientes', 'w');
  el.innerHTML = `${pageHead('Clientes', 'CRM com histórico, preferências e segmentação', `
    <button class="btn btn-ghost" id="expBtn">${icon('download')} Exportar</button>
    ${w ? `<button class="btn btn-primary" id="newBtn">${icon('plus')} Nova cliente</button>` : ''}`)}
    <div class="tabs" id="tabs"></div><div id="tabBody"></div>`;
  const active = ctx.params.get('tab') || 'clientes';
  tabs($('#tabs', el), [{ id: 'clientes', label: 'Clientes', icon: 'users' }, ...(can('clientes') ? [{ id: 'mensagens', label: 'Mensagens do site', icon: 'message' }] : [])], active, (t) => (t === 'clientes' ? clientsTab(el, ctx) : messagesTab(el, ctx)));
  $('#newBtn') && ($('#newBtn').onclick = () => openClientForm({}, () => clientsTab(el, ctx)));
  if (active === 'mensagens') await messagesTab(el, ctx); else await clientsTab(el, ctx);
  const id = +ctx.params.get('id'); if (id) { const c = (await cached('clients')).find((x) => x.id === id); if (c) clientDrawer(c, () => clientsTab(el, ctx)); }
}

function segment(c) {
  const pref = S.settings.preferences;
  if (c.visits >= (+pref.frequent_visits || 6)) return 'frequente';
  if (!c.next_appointment && (!c.last_visit || c.last_visit < addDays(today(), -(+pref.inactive_days || 90))) && String(c.created_at).slice(0, 10) < addDays(today(), -30)) return 'inativa';
  if (String(c.created_at).slice(0, 10) >= addDays(today(), -30)) return 'nova';
  return 'ativa';
}
const SEG = { frequente: ['Frequente', 'b-gold'], inativa: ['Inativa', 's-faltou'], nova: ['Nova', 's-confirmado'], ativa: ['Ativa', 'b-rose'] };

async function clientsTab(el, ctx) {
  const body = $('#tabBody', el); body.innerHTML = '<div class="skel" style="height:400px"></div>';
  invalidate('clients');
  const all = (await cached('clients')).map((c) => ({ ...c, seg: segment(c) }));
  const month = String(new Date().getMonth() + 1).padStart(2, '0');
  const counts = { all: all.length, frequente: all.filter((c) => c.seg === 'frequente').length, inativa: all.filter((c) => c.seg === 'inativa').length, nova: all.filter((c) => c.seg === 'nova').length, aniv: all.filter((c) => c.birthdate?.slice(5, 7) === month).length };
  const usedTags = [...new Set(all.flatMap((c) => c.tags || []))];
  body.innerHTML = `<div class="kpis">
      ${kpi('users', 'Total de clientes', counts.all)}${kpi('star', 'Frequentes', counts.frequente, `${S.settings.preferences.frequent_visits}+ atendimentos`)}
      ${kpi('clock', 'Inativas', counts.inativa, `sem visita há ${S.settings.preferences.inactive_days}+ dias`)}${kpi('sparkle', 'Novas (30 dias)', counts.nova)}
      ${kpi('dollar', 'Valor médio por cliente', brl(all.reduce((a, c) => a + c.total_spent, 0) / Math.max(1, all.filter((c) => c.visits).length)))}</div>
    <div class="card"><div class="toolbar">
      <div class="search">${icon('search')}<input class="input" id="q" placeholder="Buscar por nome, telefone ou e-mail"></div>
      <div class="chips" id="segs">${[['all', 'Todas'], ['frequente', 'Frequentes'], ['inativa', 'Inativas'], ['nova', 'Novas'], ['aniv', 'Aniversariantes']].map(([k, l]) => `<button class="chip ${k === 'all' ? 'active' : ''}" data-seg="${k}">${l} (${counts[k]})</button>`).join('')}</div>
      <select class="input" id="tagF" style="width:auto"><option value="">Todas as etiquetas</option>${usedTags.map((t) => `<option>${esc(t)}</option>`).join('')}</select>
    </div><div id="tbl"></div></div>`;
  const reload = () => clientsTab(el, ctx);
  const tbl = dataTable($('#tbl', body), {
    rows: all, pageSize: 15, onRow: (c) => clientDrawer(c, reload),
    columns: [
      { key: 'name', label: 'Cliente', render: (c) => `<div class="flex">${avatar(c.name)}<div><b style="font-weight:500">${esc(c.name)}</b><div class="small muted">${esc(c.email || '')}</div></div></div>` },
      { key: 'phone', label: 'Telefone' },
      { key: 'last_visit', label: 'Último atendimento', render: (c) => fdate(c.last_visit) },
      { key: 'next_appointment', label: 'Próximo', render: (c) => (c.next_appointment ? `${fdate(c.next_appointment)} <span class="muted">${c.next_appointment.slice(11)}</span>` : '<span class="muted">—</span>') },
      { key: 'visits', label: 'Visitas', cls: 'right' },
      { key: 'total_spent', label: 'Total gasto', cls: 'right', render: (c) => brl(c.total_spent) },
      { key: 'seg', label: 'Perfil', render: (c) => `<span class="badge plain ${SEG[c.seg][1]}">${SEG[c.seg][0]}</span> ${(c.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}` },
      { key: '', label: '', cls: 'right', render: () => rowActions([['wa', 'whatsapp', 'WhatsApp'], ...(can('clientes', 'w') ? [['edit', 'edit', 'Editar']] : [])]), actions: { wa: (c) => window.open(waUrl(c.phone, `Olá, ${c.name.split(' ')[0]}! 💕`), '_blank'), edit: (c) => openClientForm(c, reload) } }
    ]
  });
  let seg = 'all';
  const apply = () => {
    const q = $('#q', body).value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); const tag = $('#tagF', body).value; const qd = q.replace(/\D/g, '');
    tbl.update(all.filter((c) => (seg === 'all' || (seg === 'aniv' ? c.birthdate?.slice(5, 7) === month : c.seg === seg)) && (!tag || (c.tags || []).includes(tag)) &&
      (!q || c.name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(q) || (c.email || '').toLowerCase().includes(q) || (qd && (c.phone || '').replace(/\D/g, '').includes(qd)))));
  };
  $('#q', body).oninput = apply; $('#tagF', body).onchange = apply;
  $$('[data-seg]', body).forEach((b) => b.onclick = () => { seg = b.dataset.seg; $$('[data-seg]', body).forEach((x) => x.classList.toggle('active', x === b)); apply(); });
  $('#expBtn', el).onclick = () => exportExcel('clientes', [{ name: 'Clientes', rows: all, columns: [{ label: 'Nome', key: 'name' }, { label: 'Telefone', key: 'phone' }, { label: 'E-mail', key: 'email' }, { label: 'Nascimento', value: (c) => fdate(c.birthdate) }, { label: 'Último atendimento', value: (c) => fdate(c.last_visit) }, { label: 'Visitas', key: 'visits' }, { label: 'Total gasto', key: 'total_spent', money: true }, { label: 'Perfil', value: (c) => SEG[c.seg][0] }, { label: 'Etiquetas', value: (c) => (c.tags || []).join(', ') }, { label: 'Preferências', key: 'preferences' }] }]);
}

export function openClientForm(c, onSaved) {
  openForm({
    title: c.id ? 'Editar cliente' : 'Nova cliente', fields: fields(), values: c,
    onSubmit: async (d) => { if (c.id) await rest.update('clients', c.id, d); else await rest.create('clients', d); invalidate('clients'); toast(c.id ? 'Cadastro atualizado' : 'Cliente cadastrada'); onSaved && onSaved(); },
    onDelete: c.id && can('clientes', 'w') ? async () => { await rest.remove('clients', c.id); invalidate('clients'); toast('Cliente excluída'); onSaved && onSaved(); } : null
  });
}

async function clientDrawer(c, reload) {
  const m = modal({ title: 'Ficha da cliente', drawer: true, body: '<div class="spinner"></div>' });
  try {
    const hist = await rest.list('appointments', { client_id: c.id });
    const done = hist.filter((a) => a.status === 'concluido');
    const svcCount = Object.entries(done.reduce((a, x) => ((a[x.service_name] = (a[x.service_name] || 0) + 1), a), {})).sort((a, b) => b[1] - a[1]);
    const w = can('clientes', 'w');
    m.body.innerHTML = `
      <div class="flex" style="gap:1rem">${avatar(c.name, null, 'lg')}<div class="grow"><h2 style="font-size:1.8rem">${esc(c.name)}</h2><div class="small muted">${esc(c.phone || '')}${c.email ? ' · ' + esc(c.email) : ''}</div>
        <div class="mt" style="margin-top:.4rem">${c.seg ? `<span class="badge plain ${SEG[c.seg][1]}">${SEG[c.seg][0]}</span>` : ''} ${(c.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div></div></div>
      <div class="flex wrap mt">
        ${can('agenda', 'w') ? `<button class="btn btn-primary btn-sm" id="dNew">${icon('calendar')} Agendar</button>` : ''}
        <a class="btn btn-ghost btn-sm" target="_blank" href="${waUrl(c.phone, `Olá, ${c.name.split(' ')[0]}! 💕`)}">${icon('whatsapp')} WhatsApp</a>
        ${w ? `<button class="btn btn-ghost btn-sm" id="dEdit">${icon('edit')} Editar</button>` : ''}
      </div>
      <div class="grid g3 mt2" style="gap:.7rem">
        <div class="card" style="padding:.9rem"><div class="small muted">Total gasto</div><b style="font-family:var(--serif);font-size:1.4rem;color:var(--brown);font-weight:500">${brl(done.reduce((a, x) => a + x.price, 0))}</b></div>
        <div class="card" style="padding:.9rem"><div class="small muted">Atendimentos</div><b style="font-family:var(--serif);font-size:1.4rem;color:var(--brown);font-weight:500">${done.length}</b></div>
        <div class="card" style="padding:.9rem"><div class="small muted">Faltas</div><b style="font-family:var(--serif);font-size:1.4rem;color:var(--brown);font-weight:500">${hist.filter((a) => a.status === 'faltou').length}</b></div>
      </div>
      <div class="grid g2 mt" style="gap:.7rem;font-size:.88rem">
        <div><span class="muted small">Nascimento</span><div>${fdate(c.birthdate)}</div></div>
        <div><span class="muted small">Cliente desde</span><div>${fdate(c.created_at)}</div></div>
        <div><span class="muted small">Último atendimento</span><div>${fdate(done[0]?.date)}</div></div>
        <div><span class="muted small">Origem</span><div style="text-transform:capitalize">${esc(c.source || '—')}</div></div>
      </div>
      ${svcCount.length ? `<div class="mt2"><h3 class="mb">Procedimentos favoritos</h3><div class="chips">${svcCount.slice(0, 5).map(([n, q]) => `<span class="tag">${esc(n)} · ${q}×</span>`).join('')}</div></div>` : ''}
      <div class="mt2"><h3 class="mb">Preferências</h3><textarea class="input" id="dPref" ${w ? '' : 'readonly'} placeholder="Nenhuma preferência registrada">${esc(c.preferences || '')}</textarea></div>
      <div class="mt"><h3 class="mb">Observações internas</h3><textarea class="input" id="dNotes" ${w ? '' : 'readonly'} placeholder="Nenhuma observação">${esc(c.notes || '')}</textarea>
        ${w ? `<button class="btn btn-ghost btn-sm mt" id="dSave">${icon('check')} Salvar anotações</button>` : ''}</div>
      <div class="mt2"><h3 class="mb">Histórico de procedimentos</h3><div class="list">${hist.length ? hist.map((a, i) => `<div class="li" data-h="${i}" style="cursor:pointer"><div class="time-pill">${a.date.slice(8)}/${a.date.slice(5, 7)}<small>${a.date.slice(0, 4)}</small></div><div class="grow"><b>${esc(a.service_name)}</b><small>${esc(a.professional_name)} · ${a.start} · ${brl(a.price)}</small></div>${statusBadge(a.status)}</div>`).join('') : emptyState('calendar', 'Sem histórico')}</div></div>`;
    $('#dNew', m.body) && ($('#dNew', m.body).onclick = () => { m.close(); openAppointment({ client_id: c.id }, reload); });
    $('#dEdit', m.body) && ($('#dEdit', m.body).onclick = () => { m.close(); openClientForm(c, reload); });
    $('#dSave', m.body) && ($('#dSave', m.body).onclick = async () => { try { await rest.update('clients', c.id, { preferences: $('#dPref', m.body).value, notes: $('#dNotes', m.body).value }); invalidate('clients'); toast('Anotações salvas'); } catch (e) { toast(e.message, 'err'); } });
    $$('[data-h]', m.body).forEach((r) => r.onclick = () => appointmentDetail(hist[+r.dataset.h], () => { m.close(); reload(); }));
  } catch (e) { m.body.innerHTML = emptyState('alert', 'Erro ao carregar', e.message); }
}

async function messagesTab(el, ctx) {
  const body = $('#tabBody', el); body.innerHTML = '<div class="skel" style="height:300px"></div>';
  const rows = await rest.list('messages');
  body.innerHTML = '<div class="card"><div id="mt"></div></div>';
  const reload = () => { messagesTab(el, ctx); ctx.refreshBadges(); };
  dataTable($('#mt', body), {
    rows, empty: 'Nenhuma mensagem recebida', onRow: (msg) => openMsg(msg, reload),
    rowClass: (r) => (r.status === 'nova' ? 'unread' : ''),
    columns: [
      { key: 'created_at', label: 'Recebida', render: (r) => `${fdate(r.created_at)} <span class="muted small">${ago(r.created_at)}</span>` },
      { key: 'name', label: 'Nome', render: (r) => `<b style="font-weight:${r.status === 'nova' ? 600 : 400}">${esc(r.name)}</b>` },
      { key: 'subject', label: 'Assunto' }, { key: 'message', label: 'Mensagem', render: (r) => `<span class="muted">${esc(r.message.slice(0, 70))}${r.message.length > 70 ? '…' : ''}</span>` },
      { key: 'status', label: 'Status', render: (r) => `<span class="badge ${r.status === 'nova' ? 's-pendente' : 's-confirmado'}">${r.status === 'nova' ? 'Nova' : 'Respondida'}</span>` }
    ]
  });
}
function openMsg(msg, reload) {
  const w = can('clientes', 'w');
  modal({ title: esc(msg.subject || 'Mensagem'), body: `<p><b style="font-weight:500">${esc(msg.name)}</b><br><span class="small muted">${esc(msg.email || '')} ${esc(msg.phone || '')} · ${fdate(msg.created_at)}</span></p><div class="card mt" style="white-space:pre-wrap">${esc(msg.message)}</div>`, footer: [
    ...(w ? [{ label: `${icon('trash')}`, cls: 'btn-danger', left: true, onClick: async ({ close }) => { if (await confirmDialog('Excluir esta mensagem?', { danger: true, ok: 'Excluir' })) { await rest.remove('messages', msg.id); close(); reload(); } } }] : []),
    ...(msg.phone ? [{ label: `${icon('whatsapp')} Responder no WhatsApp`, onClick: () => window.open(waUrl(msg.phone, `Olá, ${msg.name.split(' ')[0]}! Recebemos sua mensagem pelo site. `), '_blank') }] : []),
    ...(msg.email ? [{ label: `${icon('mail')} Responder por e-mail`, onClick: () => window.open(`mailto:${msg.email}?subject=${encodeURIComponent('Re: ' + (msg.subject || 'Contato'))}`) }] : []),
    ...(w && msg.status === 'nova' ? [{ label: 'Marcar como respondida', cls: 'btn-primary', onClick: async ({ close }) => { await rest.update('messages', msg.id, { status: 'respondida' }); toast('Mensagem marcada como respondida'); close(); reload(); } }] : [{ label: 'Fechar', cls: 'btn-primary', onClick: ({ close }) => close() }])
  ] });
}
