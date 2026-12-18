import { $, $$, esc, api, cached, icon, pageHead, emptyState, kpi, brl, brlShort, num, pct, fdate, fmonth, today, addDays, monthRange, ymd, PAY, PALETTE, STATUS, STATUS_COLOR,
  lineChart, barChart, donut, hbars, exportExcel, exportPDF, pdfTable, dataTable } from '../core.js';

const st = { from: monthRange(0)[0], to: monthRange(0)[1], pro: '', section: 'all' };
const SECTIONS = [['all', 'Visão completa'], ['faturamento', 'Faturamento'], ['agendamentos', 'Agendamentos'], ['clientes', 'Clientes'], ['procedimentos', 'Procedimentos'], ['equipe', 'Profissionais'], ['cancelamentos', 'Cancelamentos'], ['financeiro', 'Despesas e lucro']];

export async function render(el) {
  const pros = await cached('professionals');
  el.innerHTML = `${pageHead('Relatórios', 'Análises completas com filtros por período e exportação', `<button class="btn btn-ghost" id="xls">${icon('download')} Excel</button><button class="btn btn-primary" id="pdf">${icon('printer')} PDF</button>`)}
    <div class="card" style="padding:1rem;margin-bottom:1.2rem"><div class="flex wrap">
      <div class="chips">${[['m0', 'Este mês'], ['m-1', 'Mês anterior'], ['d7', '7 dias'], ['d30', '30 dias'], ['d90', '90 dias'], ['y', 'Este ano'], ['y12', '12 meses']].map(([k, l]) => `<button class="chip" data-p="${k}">${l}</button>`).join('')}</div>
      <input class="input" type="date" id="from" value="${st.from}" style="width:auto"> até <input class="input" type="date" id="to" value="${st.to}" style="width:auto">
      <select class="input" id="pro" style="width:auto;${pros.filter((p) => p.active).length === 1 ? 'display:none' : ''}"><option value="">Todas as profissionais</option>${pros.map((p) => `<option value="${p.id}" ${String(p.id) === st.pro ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
    </div><div class="chips mt">${SECTIONS.map(([k, l]) => `<button class="chip ${k === st.section ? 'active' : ''}" data-s="${k}">${l}</button>`).join('')}</div></div>
    <div id="rep"></div>`;
  const load = () => draw(el);
  $$('[data-p]', el).forEach((b) => b.onclick = () => {
    const k = b.dataset.p; const d = new Date();
    if (k === 'm0') [st.from, st.to] = monthRange(0); else if (k === 'm-1') [st.from, st.to] = monthRange(-1);
    else if (k.startsWith('d')) { st.to = today(); st.from = addDays(today(), -(+k.slice(1) - 1)); }
    else if (k === 'y') { st.from = `${d.getFullYear()}-01-01`; st.to = today(); }
    else { st.from = ymd(new Date(d.getFullYear() - 1, d.getMonth() + 1, 1)); st.to = monthRange(0)[1]; }
    $('#from', el).value = st.from; $('#to', el).value = st.to; load();
  });
  $('#from', el).onchange = (e) => { st.from = e.target.value; load(); };
  $('#to', el).onchange = (e) => { st.to = e.target.value; load(); };
  $('#pro', el).onchange = (e) => { st.pro = e.target.value; load(); };
  $$('[data-s]', el).forEach((b) => b.onclick = () => { st.section = b.dataset.s; $$('[data-s]', el).forEach((x) => x.classList.toggle('active', x === b)); load(); });
  await load();
}

async function draw(el) {
  const box = $('#rep', el); box.innerHTML = '<div class="skel" style="height:420px"></div>';
  if (st.from > st.to) { box.innerHTML = emptyState('alert', 'Período inválido', 'A data inicial deve ser anterior à final.'); return; }
  let r;
  try { r = await api(`/reports?from=${st.from}&to=${st.to}${st.pro ? `&professional_id=${st.pro}` : ''}`); }
  catch (e) { box.innerHTML = emptyState('alert', 'Erro ao gerar relatório', e.message); return; }
  const show = (s) => st.section === 'all' || st.section === s;
  const period = `${fdate(st.from)} a ${fdate(st.to)}`;
  box.innerHTML = `
    <div class="kpis">
      ${kpi('dollar', 'Faturamento', brl(r.revenue), period, 'dark')}${kpi('calendar', 'Agendamentos', num(r.total), `${r.done} concluídos`)}
      ${kpi('users', 'Clientes novas', num(r.new_clients))}${kpi('refresh', 'Clientes recorrentes', num(r.returning_clients), `de ${r.served_clients} atendidas`)}
      ${kpi('target', 'Taxa de retorno', pct(r.return_rate))}${kpi('x', 'Cancelamentos', num(r.cancelled), `${pct(r.cancel_rate)} · ${r.no_show} faltas`)}
      ${st.pro ? '' : `${kpi('trendDown', 'Despesas', brl(r.expenses))}${kpi('sparkle', 'Lucro', brl(r.profit), r.revenue ? `margem ${pct((r.profit / r.revenue) * 100)}` : '')}`}
      ${kpi('tag', 'Ticket médio', brl(r.avg_ticket))}${kpi('clock', 'Ocupação', pct(r.occupancy))}
    </div>
    ${show('faturamento') ? `<div class="grid g-2-1 mb"><div class="card"><div class="card-h"><h3>Faturamento — últimos 12 meses</h3></div><div id="r1"></div></div><div class="card"><div class="card-h"><h3>Formas de pagamento</h3></div><div id="r2"></div></div></div>` : ''}
    ${show('agendamentos') ? `<div class="grid g2 mb"><div class="card"><div class="card-h"><h3>Agendamentos por status</h3></div><div id="r3"></div></div><div class="card"><div class="card-h"><h3>Volume mensal de agendamentos</h3></div><div id="r4"></div></div></div>` : ''}
    ${show('clientes') ? `<div class="grid g2 mb"><div class="card"><div class="card-h"><h3>Novas clientes por mês</h3></div><div id="r5"></div></div><div class="card"><div class="card-h"><h3>Top clientes no período</h3></div><div id="r6"></div></div></div>` : ''}
    ${show('procedimentos') ? `<div class="card mb"><div class="card-h"><h3>Procedimentos mais vendidos</h3></div><div class="grid g2"><div id="r7"></div><div id="r7t"></div></div></div>` : ''}
    ${show('equipe') ? `<div class="card mb"><div class="card-h"><h3>Desempenho das profissionais</h3></div><div id="r8"></div></div>` : ''}
    ${show('cancelamentos') ? `<div class="card mb"><div class="card-h"><h3>Cancelamentos e faltas</h3><span class="small muted">${r.cancellations.length} registro(s)</span></div><div id="r9"></div></div>` : ''}
    ${show('financeiro') && !st.pro ? `<div class="grid g2 mb"><div class="card"><div class="card-h"><h3>Despesas por categoria</h3></div><div id="r10"></div></div><div class="card"><div class="card-h"><h3>Receita x despesa x lucro (12 meses)</h3></div><div id="r11"></div></div></div>` : ''}`;
  const m = r.monthly; const ml = m.map((x) => fmonth(x.month));
  const money = (v, ax) => (ax ? brlShort(v) : brl(v));
  if (show('faturamento')) {
    lineChart($('#r1', box), { labels: ml, series: [{ name: 'Faturamento', color: '#C69A8A', values: m.map((x) => x.revenue) }], format: money });
    r.byMethod.length ? donut($('#r2', box), { items: r.byMethod.map((x, i) => ({ label: PAY[x.method] || x.method, value: x.total, color: PALETTE[i] })), format: brl, center: brlShort(r.revenue) }) : ($('#r2', box).innerHTML = emptyState('wallet', 'Sem recebimentos'));
  }
  if (show('agendamentos')) {
    const items = Object.entries(r.byStatus).map(([k, v]) => ({ label: STATUS[k], value: v, color: STATUS_COLOR[k] }));
    items.length ? donut($('#r3', box), { items, center: num(r.total) }) : ($('#r3', box).innerHTML = emptyState('calendar', 'Sem agendamentos'));
    barChart($('#r4', box), { labels: ml, series: [{ name: 'Agendamentos', color: '#D9B3A3', values: m.map((x) => x.appointments) }] });
  }
  if (show('clientes')) {
    barChart($('#r5', box), { labels: ml, series: [{ name: 'Novas clientes', color: '#C69A8A', values: m.map((x) => x.new_clients) }] });
    dataTable($('#r6', box), { rows: r.topClients, pageSize: 10, empty: 'Sem atendimentos', columns: [{ key: 'name', label: 'Cliente' }, { key: 'visits', label: 'Visitas', cls: 'right' }, { key: 'spent', label: 'Gasto', cls: 'right', render: (x) => brl(x.spent) }] });
  }
  if (show('procedimentos')) {
    $('#r7', box).innerHTML = hbars(r.topServices.map((s) => ({ label: s.name, value: s.count })), (v) => `${v}×`);
    dataTable($('#r7t', box), { rows: r.topServices, pageSize: 10, empty: 'Sem dados', columns: [{ key: 'name', label: 'Procedimento' }, { key: 'count', label: 'Qtde', cls: 'right' }, { key: 'revenue', label: 'Faturamento', cls: 'right', render: (x) => brl(x.revenue) }, { key: 'pct', label: '% receita', cls: 'right', sortVal: (x) => x.revenue, render: (x) => pct((x.revenue / Math.max(1, r.topServices.reduce((a, b) => a + b.revenue, 0))) * 100) }] });
  }
  if (show('equipe')) dataTable($('#r8', box), { rows: r.byProfessional, empty: 'Sem dados', columns: [
    { key: 'name', label: 'Profissional', render: (p) => `<span class="dot" style="background:${p.color}"></span>${esc(p.name)}` },
    { key: 'total', label: 'Agendados', cls: 'right' }, { key: 'done', label: 'Concluídos', cls: 'right' }, { key: 'cancelled', label: 'Cancel.', cls: 'right' }, { key: 'no_show', label: 'Faltas', cls: 'right' },
    { key: 'occupancy', label: 'Ocupação', cls: 'right', render: (p) => pct(p.occupancy) }, { key: 'revenue', label: 'Faturamento', cls: 'right', render: (p) => brl(p.revenue) },
    { key: 'commission_value', label: 'Comissão', cls: 'right', render: (p) => `${brl(p.commission_value)} <span class="muted small">(${num(p.commission, 1)}%)</span>` }] });
  if (show('cancelamentos')) dataTable($('#r9', box), { rows: r.cancellations, pageSize: 10, empty: 'Nenhum cancelamento no período 🎉', columns: [{ key: 'date', label: 'Data', render: (x) => `${fdate(x.date)} ${x.start}` }, { key: 'client_name', label: 'Cliente' }, { key: 'service_name', label: 'Procedimento' }, { key: 'professional_name', label: 'Profissional' }, { key: 'status', label: 'Tipo', render: (x) => `<span class="badge s-${x.status}">${STATUS[x.status]}</span>` }] });
  if (show('financeiro') && !st.pro) {
    r.expensesByCategory.length ? donut($('#r10', box), { items: r.expensesByCategory.map((c, i) => ({ label: c.category, value: c.total, color: PALETTE[(i + 1) % PALETTE.length] })), format: brl, center: brlShort(r.expenses) }) : ($('#r10', box).innerHTML = emptyState('file', 'Sem despesas'));
    barChart($('#r11', box), { labels: ml, series: [{ name: 'Receita', color: '#C69A8A', values: m.map((x) => x.revenue) }, { name: 'Despesa', color: '#59443D', values: m.map((x) => x.expenses) }, { name: 'Lucro', color: '#5E9C76', values: m.map((x) => Math.max(0, x.revenue - x.expenses)) }], format: money });
  }

  const proName = st.pro ? $('#pro', el).selectedOptions[0].text : 'Todas as profissionais';
  $('#xls', el).onclick = () => exportExcel(`relatorio_${st.from}_${st.to}`, [
    { name: 'Resumo', rows: [
      ['Período', period], ['Profissional', proName], ['Faturamento', r.revenue], ['Despesas', r.expenses], ['Lucro', r.profit], ['Agendamentos', r.total], ['Concluídos', r.done], ['Cancelamentos', r.cancelled], ['Faltas', r.no_show],
      ['Taxa de cancelamento (%)', r.cancel_rate], ['Clientes novas', r.new_clients], ['Clientes recorrentes', r.returning_clients], ['Taxa de retorno (%)', r.return_rate], ['Ticket médio', r.avg_ticket], ['Ocupação (%)', r.occupancy]
    ].map(([k, v]) => ({ k, v })), columns: [{ label: 'Indicador', key: 'k' }, { label: 'Valor', key: 'v' }] },
    { name: 'Mensal', rows: m, columns: [{ label: 'Mês', key: 'month' }, { label: 'Faturamento', key: 'revenue', money: true }, { label: 'Despesas', key: 'expenses', money: true }, { label: 'Lucro', value: (x) => x.revenue - x.expenses, money: true }, { label: 'Agendamentos', key: 'appointments' }, { label: 'Novas clientes', key: 'new_clients' }] },
    { name: 'Procedimentos', rows: r.topServices, columns: [{ label: 'Procedimento', key: 'name' }, { label: 'Quantidade', key: 'count' }, { label: 'Faturamento', key: 'revenue', money: true }] },
    { name: 'Profissionais', rows: r.byProfessional, columns: [{ label: 'Profissional', key: 'name' }, { label: 'Agendados', key: 'total' }, { label: 'Concluídos', key: 'done' }, { label: 'Cancelados', key: 'cancelled' }, { label: 'Faltas', key: 'no_show' }, { label: 'Ocupação (%)', key: 'occupancy' }, { label: 'Faturamento', key: 'revenue', money: true }, { label: 'Comissão', key: 'commission_value', money: true }] },
    { name: 'Cancelamentos', rows: r.cancellations, columns: [{ label: 'Data', value: (x) => fdate(x.date) }, { label: 'Hora', key: 'start' }, { label: 'Cliente', key: 'client_name' }, { label: 'Procedimento', key: 'service_name' }, { label: 'Profissional', key: 'professional_name' }, { label: 'Tipo', value: (x) => STATUS[x.status] }] },
    { name: 'Despesas', rows: r.expensesByCategory, columns: [{ label: 'Categoria', key: 'category' }, { label: 'Total', key: 'total', money: true }] },
    { name: 'Top clientes', rows: r.topClients, columns: [{ label: 'Cliente', key: 'name' }, { label: 'Visitas', key: 'visits' }, { label: 'Gasto', key: 'spent', money: true }] }
  ]);
  $('#pdf', el).onclick = () => exportPDF(`Relatório gerencial — ${period}`, `<p>${esc(proName)}</p>
    <div><span class="k">Faturamento<b>${brl(r.revenue)}</b></span><span class="k">Despesas<b>${brl(r.expenses)}</b></span><span class="k">Lucro<b>${brl(r.profit)}</b></span><span class="k">Agendamentos<b>${r.total}</b></span><span class="k">Ticket médio<b>${brl(r.avg_ticket)}</b></span><span class="k">Ocupação<b>${pct(r.occupancy)}</b></span>
    <span class="k">Clientes novas<b>${r.new_clients}</b></span><span class="k">Recorrentes<b>${r.returning_clients}</b></span><span class="k">Taxa de retorno<b>${pct(r.return_rate)}</b></span><span class="k">Cancelamentos<b>${r.cancelled} (${pct(r.cancel_rate)})</b></span><span class="k">Faltas<b>${r.no_show}</b></span></div>
    <h2>Faturamento mensal</h2>${pdfTable([{ label: 'Mês', key: 'month' }, { label: 'Faturamento', key: 'revenue', money: true }, { label: 'Despesas', key: 'expenses', money: true }, { label: 'Agendamentos', key: 'appointments' }, { label: 'Novas clientes', key: 'new_clients' }], m)}
    <h2>Procedimentos mais vendidos</h2>${pdfTable([{ label: 'Procedimento', key: 'name' }, { label: 'Quantidade', key: 'count' }, { label: 'Faturamento', key: 'revenue', money: true }], r.topServices)}
    <h2>Desempenho das profissionais</h2>${pdfTable([{ label: 'Profissional', key: 'name' }, { label: 'Concluídos', key: 'done' }, { label: 'Cancel.', key: 'cancelled' }, { label: 'Faltas', key: 'no_show' }, { label: 'Ocupação %', key: 'occupancy' }, { label: 'Faturamento', key: 'revenue', money: true }, { label: 'Comissão', key: 'commission_value', money: true }], r.byProfessional)}
    <h2>Formas de pagamento</h2>${pdfTable([{ label: 'Forma', value: (x) => PAY[x.method] || x.method }, { label: 'Total', key: 'total', money: true }], r.byMethod)}
    ${r.expensesByCategory.length ? `<h2>Despesas por categoria</h2>${pdfTable([{ label: 'Categoria', key: 'category' }, { label: 'Total', key: 'total', money: true }], r.expensesByCategory)}` : ''}
    <h2>Cancelamentos e faltas</h2>${pdfTable([{ label: 'Data', value: (x) => fdate(x.date) }, { label: 'Cliente', key: 'client_name' }, { label: 'Procedimento', key: 'service_name' }, { label: 'Profissional', key: 'professional_name' }, { label: 'Tipo', value: (x) => STATUS[x.status] }], r.cancellations)}`);
}
