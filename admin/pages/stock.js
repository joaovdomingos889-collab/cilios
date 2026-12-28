import { $, $$, esc, rest, icon, toast, openForm, confirmDialog, pageHead, emptyState, dataTable, rowActions, tabs, kpi, brl, num, fdate, today, can, exportExcel } from '../core.js';

let tab = 'produtos';
export async function render(el, ctx) {
  const w = can('estoque', 'w');
  el.innerHTML = `${pageHead('Estoque', 'Produtos, materiais, movimentações e fornecedores', w ? `<button class="btn btn-ghost" id="mvBtn">${icon('refresh')} Registrar movimentação</button><button class="btn btn-primary" id="newBtn">${icon('plus')} Novo produto</button>` : '')}
    <div id="kpis"></div><div class="tabs" id="tabs"></div><div id="tb"></div>`;
  tabs($('#tabs', el), [{ id: 'produtos', label: 'Produtos', icon: 'box' }, { id: 'alertas', label: 'Alertas', icon: 'alert' }, { id: 'movimentacoes', label: 'Movimentações', icon: 'layers' }, { id: 'fornecedores', label: 'Fornecedores', icon: 'users' }], tab, (t) => { tab = t; draw(el, ctx); });
  await draw(el, ctx);
}

async function draw(el, ctx) {
  const tb = $('#tb', el); tb.innerHTML = '<div class="skel" style="height:320px"></div>';
  const [products, suppliers, moves] = await Promise.all([rest.list('products'), rest.list('suppliers'), rest.list('stock_movements', { limit: 500 })]);
  const low = products.filter((p) => p.quantity <= p.min_quantity);
  const w = can('estoque', 'w');
  const reload = () => { draw(el, ctx); ctx.refreshBadges(); };
  $('#kpis', el).innerHTML = `<div class="kpis">${kpi('box', 'Produtos cadastrados', products.length)}${kpi('alert', 'Estoque baixo', low.length, low.length ? '<span class="down">reposição necessária</span>' : 'tudo em ordem')}${kpi('wallet', 'Valor em estoque', brl(products.reduce((a, p) => a + p.quantity * (p.cost || 0), 0)), 'quantidade × custo')}${kpi('users', 'Fornecedores', suppliers.length)}</div>`;
  $('#newBtn') && ($('#newBtn').onclick = () => openProduct({}, suppliers, reload));
  $('#mvBtn') && ($('#mvBtn').onclick = () => openMove({ type: 'saida' }, products, reload));

  if (tab === 'produtos' || tab === 'alertas') {
    const rows = tab === 'alertas' ? low : products;
    tb.innerHTML = `<div class="card">${tab === 'alertas' && rows.length ? `<div class="notice warn mb">${icon('alert')}<span>${rows.length} produto(s) no estoque mínimo ou abaixo. Registre uma entrada ao repor.</span></div>` : ''}
      ${tab === 'produtos' ? `<div class="toolbar"><div class="search">${icon('search')}<input class="input" id="q" placeholder="Buscar produto ou SKU"></div><button class="btn btn-ghost btn-sm" id="xls">${icon('download')} Excel</button></div>` : ''}<div id="pt"></div></div>`;
    const t = dataTable($('#pt', tb), {
      rows, empty: tab === 'alertas' ? 'Nenhum alerta de estoque 🎉' : 'Nenhum produto', onRow: w ? (p) => openProduct(p, suppliers, reload) : null,
      columns: [
        { key: 'name', label: 'Produto', render: (p) => `<b style="font-weight:500">${esc(p.name)}</b><div class="small muted">${esc(p.sku || '')} · ${esc(p.category || '')}</div>` },
        { key: 'quantity', label: 'Disponível', render: (p) => `<b style="font-weight:500">${num(p.quantity, 2)}</b> <span class="muted small">${esc(p.unit)}</span><div class="progress" style="width:110px;margin-top:.3rem"><div style="width:${Math.min(100, (p.quantity / Math.max(1, p.min_quantity * 2)) * 100)}%;background:${p.quantity <= p.min_quantity ? 'var(--danger)' : 'var(--ok)'}"></div></div>` },
        { key: 'min_quantity', label: 'Mínimo', render: (p) => `${num(p.min_quantity, 2)} ${esc(p.unit)}` },
        { key: 'status', label: 'Situação', sortVal: (p) => p.quantity - p.min_quantity, render: (p) => (p.quantity <= 0 ? '<span class="badge s-cancelado">Esgotado</span>' : p.quantity <= p.min_quantity ? '<span class="badge s-pendente">Baixo</span>' : '<span class="badge s-confirmado">OK</span>') },
        { key: 'cost', label: 'Custo unit.', cls: 'right', render: (p) => brl(p.cost) },
        { key: 'supplier_name', label: 'Fornecedor', render: (p) => esc(p.supplier_name || '—') },
        { key: '', label: '', cls: 'right', render: () => (w ? rowActions([['in', 'plus', 'Entrada'], ['out', 'download', 'Saída']]) : ''), actions: { in: (p) => openMove({ type: 'entrada', product_id: p.id, unit_cost: p.cost }, products, reload), out: (p) => openMove({ type: 'saida', product_id: p.id }, products, reload) } }
      ]
    });
    $('#q', tb) && ($('#q', tb).oninput = (e) => { const q = e.target.value.toLowerCase(); t.update(products.filter((p) => `${p.name} ${p.sku} ${p.category}`.toLowerCase().includes(q))); });
    $('#xls', tb) && ($('#xls', tb).onclick = () => exportExcel('estoque', [{ name: 'Produtos', rows: products, columns: [{ label: 'Produto', key: 'name' }, { label: 'SKU', key: 'sku' }, { label: 'Categoria', key: 'category' }, { label: 'Quantidade', key: 'quantity' }, { label: 'Unidade', key: 'unit' }, { label: 'Mínimo', key: 'min_quantity' }, { label: 'Custo', key: 'cost', money: true }, { label: 'Fornecedor', key: 'supplier_name' }] }, { name: 'Movimentações', rows: moves, columns: [{ label: 'Data', value: (m) => fdate(m.date) }, { label: 'Produto', key: 'product_name' }, { label: 'Tipo', key: 'type' }, { label: 'Quantidade', key: 'quantity' }, { label: 'Motivo', key: 'reason' }, { label: 'Usuário', key: 'user_name' }] }]));
  }
  if (tab === 'movimentacoes') {
    tb.innerHTML = '<div class="card"><div class="toolbar"><div class="chips" id="mf"></div></div><div id="mt"></div></div>';
    const t = dataTable($('#mt', tb), { rows: moves, pageSize: 20, empty: 'Nenhuma movimentação', columns: [
      { key: 'date', label: 'Data', render: (m) => fdate(m.date) },
      { key: 'product_name', label: 'Produto' },
      { key: 'type', label: 'Tipo', render: (m) => `<span class="badge ${m.type === 'entrada' ? 's-confirmado' : 's-concluido'}">${m.type === 'entrada' ? 'Entrada' : 'Saída'}</span>` },
      { key: 'quantity', label: 'Quantidade', render: (m) => `${m.type === 'entrada' ? '+' : '−'}${num(m.quantity, 2)} ${esc(m.unit)}` },
      { key: 'unit_cost', label: 'Custo unit.', render: (m) => (m.unit_cost ? brl(m.unit_cost) : '—') },
      { key: 'reason', label: 'Motivo' }, { key: 'user_name', label: 'Responsável' },
      { key: '', label: '', cls: 'right', render: () => (w ? rowActions([['del', 'trash', 'Estornar']]) : ''), actions: { del: async (m) => { if (!(await confirmDialog('Estornar esta movimentação? O saldo do produto será ajustado.', { danger: true, ok: 'Estornar' }))) return; try { await rest.remove('stock_movements', m.id); toast('Movimentação estornada'); reload(); } catch (e) { toast(e.message, 'err'); } } } }
    ] });
    let f = '';
    $('#mf', tb).innerHTML = [['', 'Todas'], ['entrada', 'Entradas'], ['saida', 'Saídas']].map(([k, l]) => `<button class="chip ${k === f ? 'active' : ''}" data-f="${k}">${l}</button>`).join('');
    $$('[data-f]', tb).forEach((b) => b.onclick = () => { f = b.dataset.f; $$('[data-f]', tb).forEach((x) => x.classList.toggle('active', x === b)); t.update(moves.filter((m) => !f || m.type === f)); });
  }
  if (tab === 'fornecedores') {
    tb.innerHTML = `<div class="card">${w ? `<div class="toolbar"><button class="btn btn-ghost btn-sm" id="newSup">${icon('plus')} Novo fornecedor</button></div>` : ''}<div id="st"></div></div>`;
    const sFields = [{ name: 'name', label: 'Empresa', required: true }, { name: 'contact', label: 'Contato' }, { name: 'phone', label: 'Telefone', type: 'tel' }, { name: 'email', label: 'E-mail', type: 'email' }, { name: 'notes', label: 'Observações', type: 'textarea' }];
    const openSup = (s = {}) => openForm({ title: s.id ? 'Editar fornecedor' : 'Novo fornecedor', fields: sFields, values: s, onSubmit: async (d) => { s.id ? await rest.update('suppliers', s.id, d) : await rest.create('suppliers', d); toast('Fornecedor salvo'); reload(); }, onDelete: s.id ? async () => { await rest.remove('suppliers', s.id); toast('Fornecedor excluído'); reload(); } : null });
    $('#newSup', tb) && ($('#newSup', tb).onclick = () => openSup());
    dataTable($('#st', tb), { rows: suppliers, onRow: w ? openSup : null, empty: 'Nenhum fornecedor', columns: [{ key: 'name', label: 'Empresa', render: (s) => `<b style="font-weight:500">${esc(s.name)}</b>` }, { key: 'contact', label: 'Contato' }, { key: 'phone', label: 'Telefone' }, { key: 'email', label: 'E-mail' }, { key: 'n', label: 'Produtos', render: (s) => products.filter((p) => p.supplier_id === s.id).length }] });
  }
}

function openProduct(p, suppliers, reload) {
  openForm({
    title: p.id ? 'Editar produto' : 'Novo produto', values: { unit: 'un', ...p },
    fields: [
      { name: 'name', label: 'Nome', required: true, full: true }, { name: 'sku', label: 'Código / SKU' },
      { name: 'category', label: 'Categoria', type: 'select', options: ['Fios', 'Adesivos', 'Lifting', 'Sobrancelhas', 'Descartáveis', 'Higiene', 'Outros'] },
      { name: 'unit', label: 'Unidade', type: 'select', placeholder: false, options: ['un', 'caixa', 'frasco', 'kit', 'pacote', 'rolo', 'ml', 'g'] },
      { name: 'cost', label: 'Custo unitário (R$)', type: 'money' },
      ...(p.id ? [] : [{ name: 'quantity', label: 'Quantidade inicial', type: 'number', min: 0, step: 0.01 }]),
      { name: 'min_quantity', label: 'Estoque mínimo', type: 'number', min: 0, step: 0.01, required: true },
      { name: 'supplier_id', label: 'Fornecedor', type: 'select', numeric: true, options: suppliers.map((s) => ({ value: s.id, label: s.name })) }
    ],
    extra: p.id ? `<div class="notice mb">${icon('info')}<span>Quantidade atual: <b>${num(p.quantity, 2)} ${esc(p.unit)}</b>. Para alterar o saldo, registre uma movimentação.</span></div>` : '',
    onSubmit: async (d) => { p.id ? await rest.update('products', p.id, d) : await rest.create('products', d); toast('Produto salvo'); reload(); },
    onDelete: p.id ? async () => { await rest.remove('products', p.id); toast('Produto excluído'); reload(); } : null
  });
}

function openMove(m, products, reload) {
  const fin = can('financeiro', 'w');
  openForm({
    title: 'Movimentação de estoque', values: { date: today(), reason: m.type === 'entrada' ? 'Compra fornecedor' : 'Uso em atendimentos', ...m },
    fields: [
      { name: 'product_id', label: 'Produto', type: 'select', numeric: true, required: true, full: true, options: products.map((p) => ({ value: p.id, label: `${p.name} (${num(p.quantity, 2)} ${p.unit})` })) },
      { name: 'type', label: 'Tipo', type: 'select', placeholder: false, options: [{ value: 'entrada', label: 'Entrada' }, { value: 'saida', label: 'Saída' }] },
      { name: 'quantity', label: 'Quantidade', type: 'number', min: 0.01, step: 0.01, required: true },
      { name: 'unit_cost', label: 'Custo unitário (entradas)', type: 'money' }, { name: 'date', label: 'Data', type: 'date', required: true },
      { name: 'reason', label: 'Motivo', full: true },
      ...(fin ? [{ name: 'to_finance', label: 'Lançar compra como despesa no financeiro (entradas)', type: 'switch' }] : [])
    ],
    onSubmit: async (d) => {
      const toFin = d.to_finance; delete d.to_finance;
      await rest.create('stock_movements', d);
      if (toFin && d.type === 'entrada' && d.unit_cost) { const p = products.find((x) => x.id === d.product_id); await rest.create('transactions', { type: 'despesa', category: 'Produtos', description: `Compra: ${p.name} (${d.quantity} ${p.unit})`, amount: Math.round(d.quantity * d.unit_cost * 100) / 100, status: 'pago', due_date: d.date, paid_date: d.date, method: 'pix' }); }
      toast('Movimentação registrada'); reload();
    }
  });
}
