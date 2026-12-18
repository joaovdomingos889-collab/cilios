import { $, $$, esc, api, rest, cached, icon, toast, openForm, confirmDialog, pageHead, emptyState, dataTable, rowActions, tabs, kpi,
  brl, brlShort, fdate, today, addDays, monthRange, PAY, PALETTE, can, lineChart, barChart, donut, hbars, exportExcel, exportPDF, pdfTable, fmonth, parseD, ymd } from '../core.js';

const CAT_IN = ['Atendimento', 'Pacotes', 'Vale-presente', 'Venda de produtos', 'Outros'];
const CAT_OUT = ['Aluguel', 'Utilidades', 'Produtos', 'Insumos', 'Marketing', 'Comissões', 'Salários', 'Serviços', 'Tecnologia', 'Impostos', 'Manutenção', 'Outros'];
const st = { tab: 'lancamentos', from: monthRange(0)[0], to: monthRange(0)[1] };

export async function render(el) {
  const w = can('financeiro', 'w');
  el.innerHTML = `${pageHead('Financeiro', 'Entradas, despesas, contas e fluxo de caixa', `
    ${w ? `<button class="btn btn-ghost" id="newOut">${icon('trendDown')} Nova despesa</button><button class="btn btn-primary" id="newIn">${icon('plus')} Nova entrada</button>` : ''}`)}
    <div class="card" style="padding:1rem;margin-bottom:1.2rem"><div class="flex wrap">
      <span class="small muted">Período</span>
      <div class="chips" id="presets">${[['m0', 'Este mês'], ['m-1', 'Mês anterior'], ['d30', '30 dias'], ['q', 'Trimestre'], ['y', 'Ano']].map(([k, l]) => `<button class="chip" data-p="${k}">${l}</button>`).join('')}</div>
      <input class="input" type="date" id="from" value="${st.from}" style="width:auto"> até <input class="input" type="date" id="to" value="${st.to}" style="width:auto">
      <div class="grow"></div><button class="btn btn-ghost btn-sm" id="xls">${icon('download')} Excel</button><button class="btn btn-ghost btn-sm" id="pdf">${icon('printer')} PDF</button>
    </div></div>
    <div id="kpis"></div><div class="tabs" id="tabs"></div><div id="tb"></div>`;
  const load = () => draw(el);
  $$('[data-p]', el).forEach((b) => b.onclick = () => {
    const d = new Date(); const k = b.dataset.p;
    if (k === 'm0') [st.from, st.to] = monthRange(0); else if (k === 'm-1') [st.from, st.to] = monthRange(-1);
    else if (k === 'd30') { st.to = today(); st.from = addDays(today(), -29); }
    else if (k === 'q') { st.from = ymd(new Date(d.getFullYear(), d.getMonth() - 2, 1)); st.to = monthRange(0)[1]; }
    else { st.from = `${d.getFullYear()}-01-01`; st.to = `${d.getFullYear()}-12-31`; }
    $('#from', el).value = st.from; $('#to', el).value = st.to; load();
  });
  $('#from', el).onchange = (e) => { st.from = e.target.value; load(); };
  $('#to', el).onchange = (e) => { st.to = e.target.value; load(); };
  $('#newIn') && ($('#newIn').onclick = () => openTx({ type: 'entrada', status: 'pago', due_date: today(), method: 'pix', category: 'Atendimento' }, load));
  $('#newOut') && ($('#newOut').onclick = () => openTx({ type: 'despesa', status: 'pendente', due_date: today(), category: 'Outros' }, load));
  tabs($('#tabs', el), [{ id: 'lancamentos', label: 'Lançamentos', icon: 'layers' }, { id: 'receber', label: 'Contas a receber', icon: 'trend' }, { id: 'pagar', label: 'Contas a pagar', icon: 'file' }, { id: 'fluxo', label: 'Fluxo de caixa', icon: 'chart' }, { id: 'analise', label: 'Por profissional e procedimento', icon: 'users' }], st.tab, (t) => { st.tab = t; load(); });
  await load();
}

async function draw(el) {
  const tb = $('#tb', el); tb.innerHTML = '<div class="skel" style="height:360px"></div>';
  const [txs, rep, pending] = await Promise.all([rest.list('transactions', { from: st.from, to: st.to }), api(`/reports?from=${st.from}&to=${st.to}`), rest.list('transactions', { status: 'pendente' })]);
  const paidIn = txs.filter((t) => t.type === 'entrada' && t.status === 'pago').reduce((a, t) => a + t.amount, 0);
  const paidOut = txs.filter((t) => t.type === 'despesa' && t.status === 'pago').reduce((a, t) => a + t.amount, 0);
  const rec = pending.filter((t) => t.type === 'entrada'), pay = pending.filter((t) => t.type === 'despesa');
  const overdue = pay.filter((t) => t.due_date < today());
  $('#kpis', el).innerHTML = `<div class="kpis">
    ${kpi('trend', 'Receitas recebidas', brl(paidIn), `${txs.filter((t) => t.type === 'entrada' && t.status === 'pago').length} lançamentos`)}
    ${kpi('trendDown', 'Despesas pagas', brl(paidOut))}
    ${kpi('sparkle', 'Lucro líquido', `<span style="color:${paidIn - paidOut >= 0 ? 'inherit' : 'var(--danger)'}">${brl(paidIn - paidOut)}</span>`, `margem ${paidIn ? Math.round(((paidIn - paidOut) / paidIn) * 100) : 0}%`, 'dark')}
    ${kpi('wallet', 'A receber (total)', brl(rec.reduce((a, t) => a + t.amount, 0)), `${rec.length} título(s)`)}
    ${kpi('file', 'A pagar (total)', brl(pay.reduce((a, t) => a + t.amount, 0)), overdue.length ? `<span class="down">${overdue.length} em atraso</span>` : 'nenhuma em atraso')}
  </div>`;
  const reload = () => draw(el);
  $('#xls', el).onclick = () => exportExcel(`financeiro_${st.from}_${st.to}`, [
    { name: 'Lançamentos', rows: txs, columns: TX_EXPORT },
    { name: 'Por profissional', rows: rep.byProfessional, columns: [{ label: 'Profissional', key: 'name' }, { label: 'Atendimentos', key: 'done' }, { label: 'Faturamento', key: 'revenue', money: true }, { label: 'Comissão', key: 'commission_value', money: true }] },
    { name: 'Por procedimento', rows: rep.topServices, columns: [{ label: 'Procedimento', key: 'name' }, { label: 'Quantidade', key: 'count' }, { label: 'Faturamento', key: 'revenue', money: true }] },
    { name: 'Formas de pagamento', rows: rep.byMethod, columns: [{ label: 'Forma', value: (r) => PAY[r.method] || r.method }, { label: 'Total', key: 'total', money: true }, { label: 'Qtde', key: 'n' }] }
  ]);
  $('#pdf', el).onclick = () => exportPDF(`Relatório financeiro ${fdate(st.from)} a ${fdate(st.to)}`, `<div><span class="k">Receitas<b>${brl(paidIn)}</b></span><span class="k">Despesas<b>${brl(paidOut)}</b></span><span class="k">Lucro líquido<b>${brl(paidIn - paidOut)}</b></span><span class="k">A receber<b>${brl(rec.reduce((a, t) => a + t.amount, 0))}</b></span><span class="k">A pagar<b>${brl(pay.reduce((a, t) => a + t.amount, 0))}</b></span></div>
    <h2>Por profissional</h2>${pdfTable([{ label: 'Profissional', key: 'name' }, { label: 'Atendimentos', key: 'done' }, { label: 'Faturamento', key: 'revenue', money: true }, { label: 'Comissão', key: 'commission_value', money: true }], rep.byProfessional)}
    <h2>Por procedimento</h2>${pdfTable([{ label: 'Procedimento', key: 'name' }, { label: 'Qtde', key: 'count' }, { label: 'Faturamento', key: 'revenue', money: true }], rep.topServices)}
    <h2>Lançamentos</h2>${pdfTable(TX_EXPORT.map((c) => ({ ...c, money: false, value: c.money ? (r) => brl(r[c.key]) : c.value })), txs)}`);

  if (st.tab === 'lancamentos') {
    tb.innerHTML = `<div class="card"><div class="toolbar"><div class="search">${icon('search')}<input class="input" id="q" placeholder="Buscar descrição, cliente…"></div><div class="chips" id="tf">${[['', 'Todos'], ['entrada', 'Entradas'], ['despesa', 'Despesas']].map(([k, l]) => `<button class="chip ${!k ? 'active' : ''}" data-t="${k}">${l}</button>`).join('')}</div>
      <select class="input" id="mf" style="width:auto"><option value="">Todas as formas</option>${Object.entries(PAY).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div><div id="tt"></div></div>`;
    const t = txTable($('#tt', tb), txs, reload); let tf = '';
    const apply = () => { const q = $('#q', tb).value.toLowerCase(); const mf = $('#mf', tb).value; t.update(txs.filter((x) => (!tf || x.type === tf) && (!mf || x.method === mf) && (!q || `${x.description} ${x.client_name || ''} ${x.category || ''}`.toLowerCase().includes(q)))); };
    $('#q', tb).oninput = apply; $('#mf', tb).onchange = apply;
    $$('[data-t]', tb).forEach((b) => b.onclick = () => { tf = b.dataset.t; $$('[data-t]', tb).forEach((x) => x.classList.toggle('active', x === b)); apply(); });
  }
  if (st.tab === 'receber' || st.tab === 'pagar') {
    const rows = (st.tab === 'receber' ? rec : pay).sort((a, b) => a.due_date.localeCompare(b.due_date));
    tb.innerHTML = `<div class="card"><p class="small muted mb">Todos os títulos pendentes (independente do período). Clique em “Baixar” ao receber/pagar.</p><div id="tt"></div></div>`;
    txTable($('#tt', tb), rows, reload, true);
  }
  if (st.tab === 'fluxo') {
    // fluxo diário no período (realizado) + saldo acumulado
    const days = []; for (let d = st.from; d <= st.to && days.length < 400; d = addDays(d, 1)) days.push(d);
    const byMonth = days.length > 62;
    const keys = byMonth ? [...new Set(days.map((d) => d.slice(0, 7)))] : days;
    const k = (d) => (byMonth ? d.slice(0, 7) : d);
    const inc = keys.map((x) => txs.filter((t) => t.type === 'entrada' && t.status === 'pago' && k(t.paid_date || t.due_date) === x).reduce((a, t) => a + t.amount, 0));
    const out = keys.map((x) => txs.filter((t) => t.type === 'despesa' && t.status === 'pago' && k(t.paid_date || t.due_date) === x).reduce((a, t) => a + t.amount, 0));
    let acc = 0; const bal = keys.map((_, i) => (acc += inc[i] - out[i]));
    const fut = [...rec, ...pay].filter((t) => t.due_date >= today()).sort((a, b) => a.due_date.localeCompare(b.due_date)).slice(0, 12);
    tb.innerHTML = `<div class="grid g-2-1"><div class="card"><div class="card-h"><h3>Entradas x saídas</h3><span class="small muted">${byMonth ? 'mensal' : 'diário'} · realizado</span></div><div id="c1"></div></div>
      <div class="card"><div class="card-h"><h3>Saldo acumulado</h3></div><div id="c2"></div><div class="list mt">${[['Entradas', paidIn], ['Saídas', -paidOut], ['Saldo do período', paidIn - paidOut]].map(([l, v]) => `<div class="li"><span class="grow">${l}</span><b style="color:${v < 0 ? 'var(--danger)' : 'var(--brown)'}">${brl(v)}</b></div>`).join('')}</div></div></div>
      <div class="card mt"><div class="card-h"><h3>Previsão — próximos vencimentos</h3></div><div id="c3"></div></div>`;
    const lbl = keys.map((x) => (byMonth ? fmonth(x) : x.slice(8) + '/' + x.slice(5, 7)));
    barChart($('#c1', tb), { labels: lbl, series: [{ name: 'Entradas', color: '#C69A8A', values: inc }, { name: 'Saídas', color: '#59443D', values: out }], format: (v, ax) => (ax ? brlShort(v) : brl(v)) });
    lineChart($('#c2', tb), { labels: lbl, series: [{ name: 'Saldo', color: '#5E9C76', values: bal.map((v) => Math.max(0, v)) }], format: (v, ax) => (ax ? brlShort(v) : brl(v)), height: 200 });
    dataTable($('#c3', tb), { rows: fut, empty: 'Nenhum vencimento futuro', columns: [{ key: 'due_date', label: 'Vencimento', render: (t) => fdate(t.due_date) }, { key: 'description', label: 'Descrição' }, { key: 'type', label: 'Tipo', render: (t) => `<span class="badge ${t.type === 'entrada' ? 's-confirmado' : 's-cancelado'}">${t.type === 'entrada' ? 'A receber' : 'A pagar'}</span>` }, { key: 'amount', label: 'Valor', cls: 'right', render: (t) => brl(t.amount) }] });
  }
  if (st.tab === 'analise') {
    tb.innerHTML = `<div class="grid g2"><div class="card"><div class="card-h"><h3>Faturamento por profissional</h3></div><div id="a1"></div>
      <div class="table-wrap mt"><table class="t"><thead><tr><th>Profissional</th><th class="right">Atend.</th><th class="right">Faturamento</th><th class="right">Comissão</th></tr></thead><tbody>${rep.byProfessional.map((p) => `<tr><td>${esc(p.name)}</td><td class="right">${p.done}</td><td class="right">${brl(p.revenue)}</td><td class="right">${brl(p.commission_value)}</td></tr>`).join('')}</tbody></table></div></div>
      <div class="card"><div class="card-h"><h3>Faturamento por procedimento</h3></div><div id="a2"></div></div></div>
      <div class="grid g2 mt"><div class="card"><div class="card-h"><h3>Formas de pagamento</h3></div><div id="a3"></div></div><div class="card"><div class="card-h"><h3>Despesas por categoria</h3></div><div id="a4"></div></div></div>`;
    $('#a1', tb).innerHTML = hbars(rep.byProfessional.map((p) => ({ label: p.name, value: p.revenue, color: p.color })), brlShort);
    $('#a2', tb).innerHTML = hbars(rep.topServices.map((s) => ({ label: s.name, value: s.revenue })).sort((a, b) => b.value - a.value), brlShort);
    rep.byMethod.length ? donut($('#a3', tb), { items: rep.byMethod.map((m, i) => ({ label: PAY[m.method] || m.method, value: m.total, color: PALETTE[i] })), format: brl, center: brlShort(rep.revenue) }) : ($('#a3', tb).innerHTML = emptyState('wallet', 'Sem recebimentos'));
    rep.expensesByCategory.length ? donut($('#a4', tb), { items: rep.expensesByCategory.map((c, i) => ({ label: c.category, value: c.total, color: PALETTE[(i + 1) % PALETTE.length] })), format: brl, center: brlShort(rep.expenses) }) : ($('#a4', tb).innerHTML = emptyState('file', 'Sem despesas pagas'));
  }
}

const TX_EXPORT = [{ label: 'Vencimento', value: (t) => fdate(t.due_date) }, { label: 'Pagamento', value: (t) => fdate(t.paid_date) }, { label: 'Tipo', key: 'type' }, { label: 'Descrição', key: 'description' }, { label: 'Categoria', key: 'category' }, { label: 'Cliente', key: 'client_name' }, { label: 'Profissional', key: 'professional_name' }, { label: 'Forma', value: (t) => PAY[t.method] || '' }, { label: 'Status', key: 'status' }, { label: 'Valor', key: 'amount', money: true }];

function txTable(el, rows, reload, settle = false) {
  const w = can('financeiro', 'w');
  return dataTable(el, {
    rows, pageSize: 15, onRow: w ? (t) => openTx(t, reload) : null,
    columns: [
      { key: 'due_date', label: settle ? 'Vencimento' : 'Data', render: (t) => `${fdate(t.due_date)}${t.status === 'pendente' && t.due_date < today() ? ' <span class="badge s-cancelado">atrasado</span>' : ''}` },
      { key: 'description', label: 'Descrição', render: (t) => `<b style="font-weight:500">${esc(t.description)}</b><div class="small muted">${esc([t.category, t.client_name, t.professional_name].filter(Boolean).join(' · '))}</div>` },
      { key: 'method', label: 'Forma', render: (t) => esc(PAY[t.method] || '—') },
      { key: 'status', label: 'Status', render: (t) => `<span class="badge ${t.status === 'pago' ? 's-confirmado' : 's-pendente'}">${t.status === 'pago' ? (t.type === 'entrada' ? 'Recebido' : 'Pago') : 'Pendente'}</span>` },
      { key: 'amount', label: 'Valor', cls: 'right nowrap', render: (t) => `<b style="font-weight:500;color:${t.type === 'entrada' ? 'var(--ok)' : 'var(--danger)'}">${t.type === 'entrada' ? '+' : '−'} ${brl(t.amount)}</b>` },
      { key: '', label: '', cls: 'right', render: (t) => (w ? rowActions([...(t.status === 'pendente' ? [['pay', 'check', t.type === 'entrada' ? 'Receber' : 'Pagar']] : []), ['edit', 'edit', 'Editar']]) : ''), actions: {
        pay: async (t) => { if (!(await confirmDialog(`Confirmar ${t.type === 'entrada' ? 'recebimento' : 'pagamento'} de <b>${brl(t.amount)}</b> — ${esc(t.description)}?`, { ok: 'Confirmar baixa' }))) return; try { await rest.update('transactions', t.id, { status: 'pago', paid_date: today(), method: t.method || 'pix' }); toast('Baixa registrada'); reload(); } catch (e) { toast(e.message, 'err'); } },
        edit: (t) => openTx(t, reload) } }
    ]
  });
}

async function openTx(t, reload) {
  const [pros, services] = await Promise.all([cached('professionals'), cached('services')]);
  const isIn = t.type === 'entrada';
  if (t.appointment_id) toast('Lançamento gerado por atendimento — altere valor/forma pela agenda para manter a integração.', 'warn');
  openForm({
    title: `${t.id ? 'Editar' : 'Nova'} ${isIn ? 'entrada' : 'despesa'}`, values: t,
    fields: [
      { name: 'type', label: 'Tipo', type: 'select', placeholder: false, options: [{ value: 'entrada', label: 'Entrada (receita)' }, { value: 'despesa', label: 'Despesa' }] },
      { name: 'category', label: 'Categoria', type: 'select', options: isIn ? CAT_IN : CAT_OUT },
      { name: 'description', label: 'Descrição', required: true, full: true },
      { name: 'amount', label: 'Valor (R$)', type: 'money', required: true },
      { name: 'method', label: 'Forma de pagamento', type: 'select', options: Object.entries(PAY).map(([value, label]) => ({ value, label })) },
      { name: 'due_date', label: 'Vencimento / data', type: 'date', required: true },
      { name: 'status', label: 'Status', type: 'select', placeholder: false, options: [{ value: 'pago', label: isIn ? 'Recebido' : 'Pago' }, { value: 'pendente', label: 'Pendente' }] },
      { name: 'paid_date', label: 'Data do pagamento', type: 'date', hint: 'Preenchida automaticamente ao marcar como pago' },
      ...(isIn ? [{ name: 'professional_id', label: 'Profissional', type: 'select', numeric: true, options: pros.map((p) => ({ value: p.id, label: p.name })) }, { name: 'service_id', label: 'Procedimento', type: 'select', numeric: true, options: services.map((s) => ({ value: s.id, label: s.name })) }] : []),
      { name: 'notes', label: 'Observações', type: 'textarea', rows: 2 }
    ],
    onSubmit: async (d) => { if (d.amount <= 0) throw new Error('O valor deve ser maior que zero'); if (t.id) await rest.update('transactions', t.id, d); else await rest.create('transactions', d); toast('Lançamento salvo'); reload(); },
    onDelete: t.id && !t.appointment_id ? async () => { await rest.remove('transactions', t.id); toast('Lançamento excluído'); reload(); } : null
  });
}
