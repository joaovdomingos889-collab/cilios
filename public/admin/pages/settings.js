import { S, $, $$, esc, api, rest, cached, invalidate, icon, toast, openForm, pageHead, emptyState, dataTable, tabs, can, formHtml, bindForm, readForm, brl, fdur, fdate } from '../core.js';

const DOW = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const ROLE = { admin: 'Administrador', gerente: 'Gerente', profissional: 'Profissional' };
let tab = 'clinica';

export async function render(el, ctx) {
  tab = ctx.params.get('tab') || tab;
  const w = can('configuracoes', 'w');
  el.innerHTML = `${pageHead('Configurações', 'Identidade, contatos, horários, usuários, integrações e preferências')}
    ${w ? '' : `<div class="notice warn mb">${icon('lock')}<span>Seu perfil pode visualizar, mas apenas administradores alteram as configurações.</span></div>`}
    <div class="tabs" id="tabs"></div><div id="tb"></div>`;
  const items = [{ id: 'clinica', label: 'Clínica', icon: 'home' }, { id: 'marca', label: 'Marca', icon: 'sparkle' }, { id: 'horarios', label: 'Horários', icon: 'clock' }, { id: 'servicos', label: 'Serviços e preços', icon: 'tag' },
    ...(can('usuarios') ? [{ id: 'usuarios', label: 'Usuários e permissões', icon: 'lock' }] : []), { id: 'integracoes', label: 'Integrações', icon: 'link' }, { id: 'notificacoes', label: 'Notificações', icon: 'bell' }, { id: 'preferencias', label: 'Preferências', icon: 'settings' }, { id: 'conta', label: 'Minha conta', icon: 'user' }];
  if (!items.find((i) => i.id === tab)) tab = 'clinica';
  tabs($('#tabs', el), items, tab, (t) => { tab = t; draw(el); });
  await draw(el);
}

async function save(patch, msg = 'Configurações salvas') {
  S.settings = await api('/settings', { method: 'PUT', body: patch });
  toast(msg);
}
const saveBar = (w) => (w ? `<div class="flex mt2" style="justify-content:flex-end"><button class="btn btn-primary" id="saveBtn">${icon('check')} Salvar alterações</button></div>` : '');
function formSection(tb, title, fields, values, onSave, note = '') {
  const w = can('configuracoes', 'w');
  tb.innerHTML = `<div class="card">${title ? `<h3 class="mb">${title}</h3>` : ''}${note}${formHtml(fields, values)}<div class="form-msg mt"></div>${saveBar(w)}</div>`;
  bindForm(tb);
  if (!w) $$('input,select,textarea', tb).forEach((i) => (i.disabled = true));
  $('#saveBtn', tb) && ($('#saveBtn', tb).onclick = async () => {
    const { data, errors } = readForm(tb, fields);
    if (errors.length) return ($('.form-msg', tb).innerHTML = `<div class="notice warn">${icon('alert')}<span>Verifique: ${esc(errors.join(', '))}</span></div>`);
    const b = $('#saveBtn', tb); b.disabled = true;
    try { await onSave(data); $('.form-msg', tb).innerHTML = ''; } catch (e) { $('.form-msg', tb).innerHTML = `<div class="notice warn">${icon('alert')}<span>${esc(e.message)}</span></div>`; } finally { b.disabled = false; }
  });
}

async function draw(el) {
  const tb = $('#tb', el); const s = S.settings; const w = can('configuracoes', 'w');
  if (tab === 'clinica') formSection(tb, 'Dados da clínica', [
    { name: 'name', label: 'Nome da clínica', required: true }, { name: 'tagline', label: 'Subtítulo', placeholder: 'Lash & Brow Studio' },
    { name: 'slogan', label: 'Frase de impacto', full: true }, { name: 'about', label: 'História da marca (página Sobre)', type: 'textarea', rows: 4 },
    { name: 'founded', label: 'Ano de fundação' }, { name: 'phone', label: 'Telefone', type: 'tel' },
    { name: 'whatsapp', label: 'WhatsApp (com DDI e DDD, só números)', placeholder: '5511987654321', hint: 'Usado no botão flutuante e nas confirmações' }, { name: 'email', label: 'E-mail', type: 'email' },
    { name: 'instagram', label: 'Instagram (sem @)' }, { name: 'zip', label: 'CEP' },
    { name: 'address', label: 'Endereço', full: true }, { name: 'city', label: 'Cidade — UF' }, { name: 'maps_query', label: 'Busca no Google Maps', hint: 'Endereço usado no mapa do site' }
  ], s.clinic, async (d) => { d.whatsapp = String(d.whatsapp || '').replace(/\D/g, ''); await save({ clinic: { ...s.clinic, ...d } }); });

  if (tab === 'marca') {
    formSection(tb, 'Identidade visual', [
      { name: 'logo', label: 'Logotipo (opcional — sem logo, o nome é exibido em tipografia serifada)', type: 'file', allowUrl: true },
      { name: 'nude', label: 'Nude', type: 'color' }, { name: 'rose', label: 'Rosa claro', type: 'color' }, { name: 'rosegold', label: 'Rosé gold (destaque)', type: 'color' },
      { name: 'brown', label: 'Marrom sofisticado (primária)', type: 'color' }, { name: 'ink', label: 'Preto suave (texto)', type: 'color' }
    ], { ...s.colors, logo: s.clinic.logo }, async (d) => {
      const logo = d.logo; delete d.logo;
      await save({ colors: { ...s.colors, ...d }, clinic: { ...s.clinic, logo: logo || '' } }, 'Identidade visual atualizada');
      window.dispatchEvent(new Event('al:brand'));
    }, `<div class="flex wrap mb">${Object.entries(s.colors).map(([k, v]) => `<div class="flex"><span style="width:28px;height:28px;border-radius:8px;background:${v};border:1px solid var(--line)"></span><span class="small muted">${k}</span></div>`).join('')}${w ? `<button class="btn btn-ghost btn-sm" id="resetColors">Restaurar paleta original</button>` : ''}</div>`);
    $('#resetColors', tb) && ($('#resetColors', tb).onclick = async () => { await save({ colors: { nude: '#E8D5C8', rose: '#F5E8E5', rosegold: '#C69A8A', brown: '#59443D', white: '#FFFFFF', ink: '#292525' } }, 'Paleta restaurada'); window.dispatchEvent(new Event('al:brand')); });
  }

  if (tab === 'horarios') {
    tb.innerHTML = `<div class="card"><h3 class="mb">Horário de funcionamento</h3><p class="small muted mb">Define os horários exibidos no site e os limites do agendamento online. Os horários individuais de cada profissional ficam em Profissionais.</p>
      ${[1, 2, 3, 4, 5, 6, 0].map((d) => { const h = s.hours[d]; return `<div class="hours-row" data-dow="${d}"><b style="font-weight:500">${DOW[d]}</b><label class="switch"><input type="checkbox" ${h.open ? 'checked' : ''} ${w ? '' : 'disabled'}><span></span></label><input class="input" type="time" value="${h.start}" ${w ? '' : 'disabled'}><input class="input" type="time" value="${h.end}" ${w ? '' : 'disabled'}></div>`; }).join('')}
      ${saveBar(w)}</div>`;
    $('#saveBtn', tb) && ($('#saveBtn', tb).onclick = async () => {
      const hours = Object.fromEntries($$('[data-dow]', tb).map((r) => { const [o, a, b] = $$('input', r); return [r.dataset.dow, { open: o.checked, start: a.value, end: b.value }]; }));
      if (Object.values(hours).some((h) => h.open && h.end <= h.start)) return toast('O horário de fechamento deve ser após a abertura', 'err');
      try { await save({ hours }); } catch (e) { toast(e.message, 'err'); }
    });
  }

  if (tab === 'servicos') {
    invalidate('services'); const list = await cached('services');
    tb.innerHTML = `<div class="card"><div class="card-h"><h3>Tabela de serviços e preços</h3><a class="btn btn-ghost btn-sm" href="#/servicos">${icon('edit')} Gerenciar serviços</a></div><p class="small muted mb">Edite preços e durações rapidamente. Alterações valem para novos agendamentos.</p>
      <div class="table-wrap"><table class="t"><thead><tr><th>Serviço</th><th>Categoria</th><th style="width:140px">Duração (min)</th><th style="width:160px">Preço (R$)</th><th>Ativo</th></tr></thead><tbody>
      ${list.map((x) => `<tr data-id="${x.id}"><td><b style="font-weight:500">${esc(x.name)}</b></td><td>${esc(x.category || '')}</td><td><input class="input" type="number" min="5" step="5" value="${x.duration}" data-k="duration" ${can('servicos', 'w') ? '' : 'disabled'}></td><td><input class="input" type="number" min="0" step="0.01" value="${x.price}" data-k="price" ${can('servicos', 'w') ? '' : 'disabled'}></td><td><label class="switch"><input type="checkbox" data-k="active" ${x.active ? 'checked' : ''} ${can('servicos', 'w') ? '' : 'disabled'}><span></span></label></td></tr>`).join('')}
      </tbody></table></div>${can('servicos', 'w') ? `<div class="flex mt2" style="justify-content:flex-end"><button class="btn btn-primary" id="saveP">${icon('check')} Salvar tabela</button></div>` : ''}</div>`;
    $('#saveP', tb) && ($('#saveP', tb).onclick = async () => {
      const changes = $$('tr[data-id]', tb).map((tr) => { const o = list.find((x) => x.id === +tr.dataset.id); const d = { duration: +$('[data-k=duration]', tr).value, price: +$('[data-k=price]', tr).value, active: $('[data-k=active]', tr).checked ? 1 : 0 }; return d.duration !== o.duration || d.price !== o.price || d.active !== o.active ? [o.id, d] : null; }).filter(Boolean);
      if (!changes.length) return toast('Nenhuma alteração', 'warn');
      if (changes.some(([, d]) => !(d.duration > 0) || d.price < 0)) return toast('Verifique durações e preços', 'err');
      try { for (const [id, d] of changes) await rest.update('services', id, d); invalidate('services'); toast(`${changes.length} serviço(s) atualizado(s)`); } catch (e) { toast(e.message, 'err'); }
    });
  }

  if (tab === 'usuarios') {
    const [users, pros] = await Promise.all([rest.list('users'), cached('professionals')]);
    tb.innerHTML = `<div class="grid g-2-1"><div class="card"><div class="card-h"><h3>Usuários</h3><button class="btn btn-primary btn-sm" id="newU">${icon('plus')} Novo usuário</button></div><div id="ut"></div></div>
      <div class="card"><h3 class="mb">Níveis de acesso</h3>
        <div class="list small">
          <div class="li"><span class="act-dot">${icon('shield')}</span><div class="grow"><b>Administrador</b><small style="white-space:normal">Acesso total, incluindo usuários, permissões, integrações e configurações.</small></div></div>
          <div class="li"><span class="act-dot">${icon('users')}</span><div class="grow"><b>Gerente</b><small style="white-space:normal">Opera agenda, clientes, financeiro, estoque, marketing e relatórios. Visualiza configurações.</small></div></div>
          <div class="li"><span class="act-dot">${icon('user')}</span><div class="grow"><b>Profissional</b><small style="white-space:normal">Gerencia apenas a própria agenda, consulta clientes e serviços. Sem acesso ao financeiro.</small></div></div>
        </div></div></div>`;
    const fields = (u) => [{ name: 'name', label: 'Nome', required: true }, { name: 'email', label: 'E-mail de acesso', type: 'email', required: true },
      { name: 'role', label: 'Perfil', type: 'select', required: true, placeholder: false, options: Object.entries(ROLE).map(([value, label]) => ({ value, label })) },
      { name: 'professional_id', label: 'Vincular à profissional', type: 'select', numeric: true, options: pros.map((p) => ({ value: p.id, label: p.name })), hint: 'Obrigatório para o perfil Profissional' },
      { name: 'password', label: u.id ? 'Nova senha (deixe vazio para manter)' : 'Senha', type: 'password', required: !u.id, hint: 'Mínimo de 6 caracteres' }, { name: 'active', label: 'Acesso ativo', type: 'switch', default: 1 }];
    const open = (u = { role: 'profissional', active: 1 }) => openForm({ title: u.id ? 'Editar usuário' : 'Novo usuário', fields: fields(u), values: u,
      onSubmit: async (d) => { if (d.role === 'profissional' && !d.professional_id) throw new Error('Vincule o usuário a uma profissional'); if (!d.password) delete d.password; u.id ? await rest.update('users', u.id, d) : await rest.create('users', d); toast('Usuário salvo'); draw(el); },
      onDelete: u.id && u.id !== S.user.id ? async () => { await rest.remove('users', u.id); toast('Usuário excluído'); draw(el); } : null });
    $('#newU', tb).onclick = () => open();
    dataTable($('#ut', tb), { rows: users, onRow: open, columns: [
      { key: 'name', label: 'Nome', render: (u) => `<b style="font-weight:500">${esc(u.name)}</b>${u.id === S.user.id ? ' <span class="tag">você</span>' : ''}<div class="small muted">${esc(u.email)}</div>` },
      { key: 'role', label: 'Perfil', render: (u) => `<span class="badge plain b-gold">${ROLE[u.role]}</span>` },
      { key: 'professional_id', label: 'Profissional', render: (u) => esc(pros.find((p) => p.id === u.professional_id)?.name || '—') },
      { key: 'last_login', label: 'Último acesso', render: (u) => (u.last_login ? fdate(u.last_login) : '—') },
      { key: 'active', label: 'Status', render: (u) => `<span class="badge ${u.active ? 's-confirmado' : 's-faltou'}">${u.active ? 'Ativo' : 'Inativo'}</span>` }] });
  }

  if (tab === 'integracoes') {
    const i = s.integrations;
    formSection(tb, '', [
      { name: 'h1', type: 'html', full: true, html: `<div class="int-card"><div class="lg">${icon('whatsapp')}</div><div><h3>WhatsApp</h3><p class="small muted">Sem credenciais, o sistema usa links <b>wa.me</b> (abre o WhatsApp com a mensagem pronta). Com a <b>WhatsApp Cloud API</b> (Meta), as confirmações podem ser enviadas automaticamente.</p></div></div>` },
      { name: 'wa_phone_number_id', label: 'Phone Number ID (Cloud API)', placeholder: 'Opcional' }, { name: 'wa_token', label: 'Token de acesso permanente', type: 'password', placeholder: i.whatsapp.token ? '•••••• (salvo)' : 'Opcional' },
      { name: 'h2', type: 'html', full: true, html: `<hr style="border:0;border-top:1px solid var(--line);margin:.6rem 0"><div class="int-card"><div class="lg">${icon('instagram')}</div><div><h3>Instagram / Meta Business</h3><p class="small muted">Requer conta Instagram profissional vinculada a uma Página do Facebook e um token da Graph API com permissões <i>instagram_basic</i> e <i>instagram_manage_insights</i>.</p></div></div>` },
      { name: 'ig_account_id', label: 'Instagram Business Account ID' }, { name: 'ig_token', label: 'Token de acesso', type: 'password', placeholder: i.instagram.token ? '•••••• (salvo)' : '' },
      { name: 'h3', type: 'html', full: true, html: `<hr style="border:0;border-top:1px solid var(--line);margin:.6rem 0"><div class="int-card"><div class="lg">${icon('wallet')}</div><div><h3>Pagamentos online</h3><p class="small muted">Estrutura pronta para sinal/pré-pagamento no agendamento (Pix e cartão). Escolha o provedor para habilitar o desenvolvimento do adaptador.</p></div></div>` },
      { name: 'pay_provider', label: 'Provedor', type: 'select', options: ['Mercado Pago', 'Stripe', 'PagSeguro', 'Asaas', 'Pagar.me'] }, { name: 'pay_key', label: 'Chave pública', placeholder: 'Opcional' }
    ], { wa_phone_number_id: i.whatsapp.phone_number_id, ig_account_id: i.instagram.account_id, pay_provider: i.payments.provider, pay_key: i.payments.public_key }, async (d) => {
      await save({ integrations: {
        whatsapp: { ...i.whatsapp, phone_number_id: d.wa_phone_number_id || '', token: d.wa_token || i.whatsapp.token || '', mode: d.wa_phone_number_id ? 'api' : 'link' },
        instagram: { ...i.instagram, account_id: d.ig_account_id || '', token: d.ig_token || i.instagram.token || '', connected: !!(d.ig_account_id && (d.ig_token || i.instagram.token)) },
        payments: { ...i.payments, provider: d.pay_provider || '', public_key: d.pay_key || '' } } }, 'Integrações salvas');
    }, `<div class="notice mb">${icon('shield')}<span>Credenciais ficam armazenadas no servidor e nunca são exibidas novamente. Para remover um token, salve o campo de ID vazio.</span></div>`);
  }

  if (tab === 'notificacoes') formSection(tb, 'Notificações', [
    { name: 'new_booking_email', label: 'Avisar sobre novos agendamentos do site', type: 'switch', full: true },
    { name: 'daily_summary', label: 'Resumo diário da agenda', type: 'switch', full: true },
    { name: 'low_stock', label: 'Alertas de estoque baixo', type: 'switch', full: true },
    { name: 'birthday_reminder', label: 'Lembrete de aniversariantes', type: 'switch', full: true },
    { name: 'reminder_hours', label: 'Lembrete para a cliente (horas antes)', type: 'number', min: 1, max: 72 }
  ], s.notifications, async (d) => save({ notifications: d }), `<div class="notice mb">${icon('info')}<span>Os alertas aparecem no painel (Visão geral e menu). O envio automático por e-mail/WhatsApp será ativado quando o provedor de mensagens estiver configurado em Integrações.</span></div>`);

  if (tab === 'preferencias') formSection(tb, 'Preferências do sistema', [
    { name: 'slot_interval', label: 'Intervalo entre horários da agenda (min)', type: 'select', placeholder: false, options: [{ value: 15, label: '15 minutos' }, { value: 30, label: '30 minutos' }, { value: 60, label: '60 minutos' }], numeric: true },
    { name: 'booking_min_hours', label: 'Antecedência mínima para agendar online (horas)', type: 'number', min: 0, max: 72 },
    { name: 'booking_max_days', label: 'Janela máxima de agendamento online (dias)', type: 'number', min: 7, max: 180 },
    { name: 'auto_confirm_site', label: 'Confirmar automaticamente agendamentos do site', type: 'switch' },
    { name: 'frequent_visits', label: 'Cliente frequente a partir de (atendimentos)', type: 'number', min: 2 },
    { name: 'inactive_days', label: 'Cliente inativa após (dias sem visita)', type: 'number', min: 15 }
  ], s.preferences, async (d) => save({ preferences: d }));

  if (tab === 'conta') {
    tb.innerHTML = `<div class="grid g2"><div class="card"><h3 class="mb">Minha conta</h3><p><b style="font-weight:500">${esc(S.user.name)}</b><br><span class="muted">${esc(S.user.email)} · ${ROLE[S.user.role]}</span></p></div>
      <div class="card"><h3 class="mb">Alterar senha</h3><form class="form-grid" id="pw"><div class="field full"><label>Senha atual</label><input class="input" type="password" name="current" required autocomplete="current-password"></div><div class="field"><label>Nova senha</label><input class="input" type="password" name="password" required minlength="6" autocomplete="new-password"></div><div class="field"><label>Confirmar</label><input class="input" type="password" name="confirm" required autocomplete="new-password"></div><div class="full flex" style="justify-content:flex-end"><button class="btn btn-primary">${icon('lock')} Atualizar senha</button></div></form></div></div>`;
    $('#pw', tb).onsubmit = async (e) => {
      e.preventDefault(); const f = e.target;
      if (f.password.value.length < 6) return toast('A nova senha deve ter pelo menos 6 caracteres', 'err');
      if (f.password.value !== f.confirm.value) return toast('As senhas não conferem', 'err');
      try { await api('/me/password', { method: 'PUT', body: { current: f.current.value, password: f.password.value } }); f.reset(); toast('Senha atualizada'); } catch (er) { toast(er.message, 'err'); }
    };
  }
}
