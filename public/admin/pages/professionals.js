import { S, $, $$, esc, api, rest, cached, invalidate, icon, toast, modal, openForm, pageHead, emptyState, brl, brlShort, pct, num, fmonth, can, avatar, lineChart, monthRange, readForm } from '../core.js';

const DOW = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const scheduleHtml = (sc = {}) => `<div>${[1, 2, 3, 4, 5, 6, 0].map((d) => { const x = sc[d] || { on: false, start: '09:00', end: '18:00' }; return `<div class="hours-row" data-dow="${d}"><span>${DOW[d]}</span><label class="switch"><input type="checkbox" ${x.on ? 'checked' : ''}><span></span></label><input class="input" type="time" value="${x.start}"><input class="input" type="time" value="${x.end}"></div>`; }).join('')}</div>`;
const readSchedule = (root) => Object.fromEntries($$('[data-dow]', root).map((r) => { const [on, s, e] = $$('input', r); return [r.dataset.dow, { on: on.checked, start: s.value || '09:00', end: e.value || '18:00' }]; }));

export async function render(el) {
  invalidate('professionals');
  const [pros, services] = await Promise.all([cached('professionals'), cached('services')]);
  const [from, to] = monthRange(0);
  const dash = await api(`/dashboard?from=${from}&to=${to}`);
  const perf = Object.fromEntries(dash.byProfessional.map((p) => [p.id, p]));
  const w = can('profissionais', 'w');
  el.innerHTML = `${pageHead(S.solo ? 'Meu perfil' : 'Profissionais', S.solo ? 'Seus dados, especialidades, horários de atendimento e desempenho. Se um dia contratar alguém, adicione aqui.' : 'Equipe, especialidades, horários, comissões e desempenho', w ? `<button class="btn ${S.solo ? 'btn-ghost' : 'btn-primary'}" id="newBtn">${icon('plus')} ${S.solo ? 'Adicionar profissional' : 'Nova profissional'}</button>` : '')}
    <div class="grid g4" id="grid"></div>`;
  const reload = () => render(el);
  const visible = pros.filter((p) => S.user.role !== 'profissional' || p.active);
  $('#grid', el).innerHTML = visible.length ? visible.map((p) => { const pf = perf[p.id] || {}; return `<div class="card pro-card" style="${p.active ? '' : 'opacity:.55'}">
    <div class="ph"><img src="${esc(p.photo || '')}" alt="" onerror="this.style.display='none'"></div>
    <h3 style="font-size:1.4rem">${esc(p.name)}</h3><div class="small" style="color:var(--rosegold);letter-spacing:.1em;text-transform:uppercase;margin:.2rem 0 .6rem">${esc(p.role_title || '')}</div>
    <div class="chips" style="justify-content:center">${(p.specialties || []).slice(0, 3).map((s) => `<span class="tag">${esc(s)}</span>`).join('')}</div>
    <div class="stat-row"><div><b>${pf.done ?? 0}</b><small>atend. mês</small></div><div><b>${brlShort(pf.revenue || 0)}</b><small>faturado</small></div><div><b>${pct(pf.occupancy || 0)}</b><small>ocupação</small></div></div>
    <div class="flex mt"><button class="btn btn-ghost btn-sm grow" data-view="${p.id}">${icon('chart')} Desempenho</button>${w ? `<button class="icon-btn sm" data-edit="${p.id}" title="Editar">${icon('edit')}</button>` : ''}</div></div>`; }).join('') : emptyState('user', 'Nenhuma profissional cadastrada');

  const fields = [
    { name: 'name', label: 'Nome', required: true }, { name: 'role_title', label: 'Cargo / título', placeholder: 'Ex.: Lash Designer' },
    { name: 'phone', label: 'Telefone', type: 'tel' }, { name: 'email', label: 'E-mail', type: 'email' },
    { name: 'commission', label: 'Comissão (%)', type: 'number', min: 0, max: 100, step: 0.5 }, { name: 'color', label: 'Cor na agenda', type: 'color' },
    { name: 'photo', label: 'Foto', type: 'file', allowUrl: true },
    { name: 'bio', label: 'Apresentação (exibida no site)', type: 'textarea' },
    { name: 'specialties', label: 'Especialidades', type: 'tags' },
    { name: 'service_ids', label: 'Serviços realizados', type: 'checks', numeric: true, options: services.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name })) },
    { name: 'certifications', label: 'Certificações', type: 'tags' },
    { name: 'sched', label: 'Horários de atendimento', type: 'html', full: true, html: '<div id="schedBox"></div>' },
    { name: 'active', label: 'Ativa', type: 'switch', default: 1 }
  ];
  const open = (p = { commission: 40, color: '#C69A8A', active: 1 }) => openForm({
    title: p.id ? 'Editar profissional' : 'Nova profissional', size: 'lg', fields, values: p,
    onMount: (m) => { $('#schedBox', m.body).innerHTML = scheduleHtml(p.schedule || Object.fromEntries([1, 2, 3, 4, 5].map((d) => [d, { on: true, start: '09:00', end: '18:00' }]))); },
    onSubmit: async (d, m) => { d.schedule = readSchedule(m.body); delete d.sched; if (p.id) await rest.update('professionals', p.id, d); else await rest.create('professionals', d); invalidate('professionals'); toast('Profissional salva'); reload(); },
    onDelete: p.id ? async () => { const r = await rest.remove('professionals', p.id); invalidate('professionals'); toast(r.message || 'Profissional removida', r.archived ? 'warn' : 'ok'); reload(); } : null
  });
  $('#newBtn') && ($('#newBtn').onclick = () => open());
  $$('[data-edit]', el).forEach((b) => b.onclick = () => open(pros.find((p) => p.id === +b.dataset.edit)));
  $$('[data-view]', el).forEach((b) => b.onclick = () => detail(pros.find((p) => p.id === +b.dataset.view), perf[+b.dataset.view] || {}, services));
}

async function detail(p, pf, services) {
  const m = modal({ title: esc(p.name), size: 'lg', body: '<div class="spinner"></div>' });
  try {
    let monthly = null;
    if (can('relatorios')) { const d = new Date(); const from = `${d.getFullYear() - 1}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; monthly = (await api(`/reports?from=${from}&to=${monthRange(0)[1]}&professional_id=${p.id}`)).monthly; }
    else if (S.user.professional_id === p.id) monthly = (await api('/dashboard')).monthly;
    const sc = p.schedule || {};
    m.body.innerHTML = `<div class="flex" style="gap:1.2rem;align-items:flex-start">${avatar(p.name, p.photo, 'xl')}<div class="grow"><div class="small" style="color:var(--rosegold);letter-spacing:.1em;text-transform:uppercase">${esc(p.role_title || '')}</div><p class="mt" style="margin-top:.3rem">${esc(p.bio || '')}</p>
      <div class="chips mt">${(p.specialties || []).map((s) => `<span class="tag">${esc(s)}</span>`).join('')}</div></div></div>
      <div class="kpis mt2">
        <div class="kpi"><div class="lbl">Atendimentos (mês)</div><div class="val">${pf.done ?? 0}</div><div class="sub">${pf.total ?? 0} agendados</div></div>
        <div class="kpi"><div class="lbl">Faturamento (mês)</div><div class="val">${brl(pf.revenue || 0)}</div></div>
        <div class="kpi"><div class="lbl">Comissão (${num(p.commission, 1)}%)</div><div class="val">${brl(pf.commission_value || 0)}</div></div>
        <div class="kpi"><div class="lbl">Ocupação</div><div class="val">${pct(pf.occupancy || 0)}</div><div class="sub">${pf.cancelled || 0} cancel. · ${pf.no_show || 0} faltas</div></div>
      </div>
      ${monthly ? '<div class="card"><div class="card-h"><h3>Desempenho mensal</h3><span class="small muted">faturamento e atendimentos</span></div><div id="pChart"></div></div>' : ''}
      <div class="grid g2 mt">
        <div class="card"><h3 class="mb">Horários de atendimento</h3>${[1, 2, 3, 4, 5, 6, 0].map((d) => `<div class="flex between small" style="padding:.3rem 0;border-bottom:1px dashed var(--line)"><span>${DOW[d]}</span><span class="${sc[d]?.on ? '' : 'muted'}">${sc[d]?.on ? `${sc[d].start} – ${sc[d].end}` : 'Folga'}</span></div>`).join('')}</div>
        <div class="card"><h3 class="mb">Serviços realizados</h3><div class="chips">${(p.service_ids || []).map((id) => services.find((s) => s.id === id)).filter(Boolean).map((s) => `<span class="tag">${esc(s.name)}</span>`).join('') || '<span class="muted small">Nenhum</span>'}</div>
          <h3 class="mb mt2">Certificações</h3>${(p.certifications || []).map((c) => `<div class="flex small" style="padding:.25rem 0">${icon('award')} ${esc(c)}</div>`).join('') || '<span class="muted small">Nenhuma</span>'}</div>
      </div>`;
    if (monthly) lineChart($('#pChart', m.body), { labels: monthly.map((x) => fmonth(x.month)), series: [{ name: 'Faturamento', color: p.color || '#C69A8A', values: monthly.map((x) => x.revenue) }], format: (v, ax) => (ax ? brlShort(v) : brl(v)) });
  } catch (e) { m.body.innerHTML = emptyState('alert', 'Erro', e.message); }
}
