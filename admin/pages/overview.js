import { S, $, $$, esc, api, icon, kpi, pageHead, fdateLong, brl, brlShort, num, pct, fmonth, fdateShort, ago, avatar, lineChart, barChart, donut, hbars, emptyState, can, today, PALETTE, monthRange } from '../core.js';
import { appointmentDetail } from './appointment.js';

const ACT_ICON = { booking: 'calendar', done: 'sparkle', concluido: 'sparkle', confirmado: 'check', cancelado: 'x', faltou: 'ban', pendente: 'clock', stock: 'box', client: 'user', finance: 'wallet', message: 'message', settings: 'settings' };

export async function render(el, ctx) {
  const [from, to] = monthRange(0);
  const d = await api(`/dashboard?from=${from}&to=${to}`);
  const prof = S.user.role === 'profissional';
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
  const prevMonth = d.monthly[d.monthly.length - 2]?.revenue || 0;
  const growth = prevMonth ? ((d.revenue_month - prevMonth) / prevMonth) * 100 : 0;

  el.innerHTML = `${pageHead(`${greet}, ${esc(S.user.name.split(' ')[0])}`, `${fdateLong(today())} de ${new Date().getFullYear()} · ${d.today_count} atendimento(s) hoje${prof ? ' na sua agenda' : ''}`,
    `${can('relatorios') ? `<a class="btn btn-ghost" href="#/relatorios">${icon('chart')} Relatórios</a>` : ''}${can('agenda', 'w') ? `<a class="btn btn-primary" href="#/agenda?novo=1">${icon('plus')} Novo agendamento</a>` : ''}`)}

  ${alerts(d)}

  <div class="kpis">
    ${kpi('dollar', 'Faturamento do mês', brl(d.revenue_month), `<span class="${growth >= 0 ? 'up' : 'down'}">${icon(growth >= 0 ? 'trend' : 'trendDown')} ${pct(Math.abs(growth))}</span> vs. mês anterior (parcial)`, 'dark')}
    ${kpi('sun', 'Faturamento do dia', brl(d.revenue_today), `${d.today_count} atendimento(s) hoje`)}
    ${kpi('calendar', 'Agendamentos no mês', num(d.total), `${d.done} concluídos`)}
    ${kpi('check', 'Confirmados', num(d.confirmed), 'aguardando atendimento')}
    ${kpi('clock', 'Pendentes', num(d.pending), 'aguardando confirmação')}
    ${kpi('x', 'Cancelamentos', num(d.cancelled), `${pct(d.cancel_rate)} · ${d.no_show} falta(s)`)}
    ${kpi('users', 'Novas clientes', num(d.new_clients), `${d.returning_clients} recorrentes atendidas`)}
    ${kpi('tag', 'Ticket médio', brl(d.avg_ticket), 'por atendimento concluído')}
    ${kpi('target', 'Ocupação da agenda', pct(d.occupancy), `<div class="progress grow" style="margin-top:.3rem"><div style="width:${Math.min(100, d.occupancy)}%"></div></div>`)}
  </div>

  <div class="grid g-2-1">
    <div class="card"><div class="card-h"><h3>Faturamento mensal</h3><span class="small muted">últimos 12 meses</span></div><div id="chRevenue"></div></div>
    <div class="card"><div class="card-h"><h3>Procedimentos mais vendidos</h3><span class="small muted">este mês</span></div><div id="chTop"></div></div>
  </div>

  <div class="grid g-2-1 mt">
    <div class="card"><div class="card-h"><h3>Próximos agendamentos</h3><a class="small" style="color:var(--rosegold)" href="#/agenda">Ver agenda →</a></div><div class="list" id="upcoming">${d.upcoming.length ? '' : emptyState('calendar', 'Nenhum agendamento futuro')}</div></div>
    <div class="card"><div class="card-h"><h3>Novas clientes</h3><span class="small muted">por mês</span></div><div id="chClients"></div></div>
  </div>

  <div class="grid ${prof ? 'g2' : 'g3'} mt">
    ${prof ? '' : `<div class="card"><div class="card-h"><h3>Resumo financeiro</h3><a class="small" style="color:var(--rosegold)" href="#/financeiro">Financeiro →</a></div>
      <div class="list">
        <div class="li"><span class="act-dot">${icon('trend')}</span><div class="grow"><small>Receitas (mês)</small><b>${brl(d.revenue)}</b></div></div>
        <div class="li"><span class="act-dot">${icon('trendDown')}</span><div class="grow"><small>Despesas pagas (mês)</small><b>${brl(d.expenses)}</b></div></div>
        <div class="li"><span class="act-dot">${icon('sparkle')}</span><div class="grow"><small>Lucro líquido (mês)</small><b style="color:${d.profit >= 0 ? 'var(--ok)' : 'var(--danger)'}">${brl(d.profit)}</b></div></div>
        <div class="li"><span class="act-dot">${icon('wallet')}</span><div class="grow"><small>A receber</small><b>${brl(d.receivable.v)} <span class="small muted">(${d.receivable.n})</span></b></div></div>
        <div class="li"><span class="act-dot">${icon('file')}</span><div class="grow"><small>A pagar</small><b>${brl(d.payable.v)} <span class="small muted">(${d.payable.n})</span></b></div></div>
      </div><div id="chMethods" class="mt"></div></div>`}
    <div class="card"><div class="card-h"><h3>Últimas atividades</h3></div><div class="list">${d.activity.map((a) => `<div class="li"><span class="act-dot">${icon(ACT_ICON[a.kind] || 'sparkle')}</span><div class="grow"><b style="white-space:normal;font-size:.86rem">${esc(a.text)}</b><small>${esc(a.user_name || '')} · ${ago(a.created_at)}</small></div></div>`).join('') || emptyState('clock', 'Sem atividades')}</div></div>
    <div class="card"><div class="card-h"><h3>${d.byProfessional.length === 1 ? 'Seu desempenho' : 'Desempenho da equipe'}</h3><span class="small muted">este mês</span></div>
      <div class="list">${d.byProfessional.map((p) => `<div class="li">${avatar(p.name, p.photo)}<div class="grow"><b>${esc(p.name)}</b><small>${p.done} atendimentos · ocupação ${pct(p.occupancy)}</small><div class="progress" style="margin-top:.35rem"><div style="width:${Math.min(100, p.occupancy)}%;background:${p.color}"></div></div></div><b style="font-weight:500">${brlShort(p.revenue)}</b></div>`).join('')}</div>
      ${d.birthdays.length ? `<div class="notice mt">${icon('cake')}<div><b style="font-weight:500">Aniversariantes do mês</b><div class="small">${d.birthdays.slice(0, 6).map((b) => `${esc(b.name.split(' ')[0])} (${b.birthdate.slice(8)}/${b.birthdate.slice(5, 7)})`).join(', ')}${d.birthdays.length > 6 ? ` e mais ${d.birthdays.length - 6}` : ''}</div></div></div>` : ''}
    </div>
  </div>`;

  lineChart($('#chRevenue'), { labels: d.monthly.map((m) => fmonth(m.month)), series: [{ name: 'Faturamento', color: '#C69A8A', values: d.monthly.map((m) => m.revenue) }, ...(prof ? [] : [{ name: 'Despesas', color: '#59443D', dash: true, values: d.monthly.map((m) => m.expenses) }])], format: (v, axis) => (axis ? brlShort(v) : brl(v)) });
  $('#chTop').innerHTML = hbars(d.topServices.slice(0, 7).map((s) => ({ label: s.name, value: s.count })), (v) => `${v}×`);
  barChart($('#chClients'), { labels: d.monthly.slice(-6).map((m) => fmonth(m.month)), series: [{ name: 'Novas clientes', color: '#D9B3A3', values: d.monthly.slice(-6).map((m) => m.new_clients) }], height: 230 });
  if (!prof && d.byMethod.length) donut($('#chMethods'), { items: d.byMethod.map((m, i) => ({ label: { pix: 'Pix', credito: 'Crédito', debito: 'Débito', dinheiro: 'Dinheiro' }[m.method] || m.method, value: m.total, color: PALETTE[i] })), format: brlShort, center: brlShort(d.revenue), size: 130 });

  const up = $('#upcoming');
  if (d.upcoming.length) {
    up.innerHTML = d.upcoming.map((a, i) => `<div class="li" style="cursor:pointer" data-i="${i}"><div class="time-pill">${a.start}<small>${a.date === today() ? 'hoje' : fdateShort(a.date)}</small></div><div class="grow"><b>${esc(a.client_name)}</b><small>${esc(a.service_name)} · ${esc(a.professional_name)}</small></div><span class="badge s-${a.status}">${a.status === 'confirmado' ? 'Confirmado' : 'Pendente'}</span></div>`).join('');
    $$('[data-i]', up).forEach((r) => r.onclick = () => appointmentDetail(d.upcoming[+r.dataset.i], () => render(el, ctx)));
  }
}

function alerts(d) {
  const items = [];
  if (d.pending) items.push(`<a class="notice warn" href="#/agenda">${icon('clock')}<span><b style="font-weight:500">${d.pending} agendamento(s) pendente(s)</b> aguardando confirmação.</span></a>`);
  if (d.low_stock && can('estoque')) items.push(`<a class="notice warn" href="#/estoque">${icon('box')}<span><b style="font-weight:500">${d.low_stock} produto(s)</b> com estoque baixo.</span></a>`);
  if (d.overdue) items.push(`<a class="notice warn" href="#/financeiro">${icon('alert')}<span><b style="font-weight:500">${d.overdue} conta(s)</b> a pagar em atraso.</span></a>`);
  if (d.new_messages && can('clientes')) items.push(`<a class="notice" href="#/clientes?tab=mensagens">${icon('message')}<span><b style="font-weight:500">${d.new_messages} nova(s) mensagem(ns)</b> do formulário de contato.</span></a>`);
  return items.length ? `<div class="grid ${items.length > 1 ? 'g2' : ''}" style="margin-bottom:1.2rem">${items.join('')}</div>` : '';
}
