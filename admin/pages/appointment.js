// Formulário e ações de agendamento — reutilizado por Agenda, Clientes e Visão geral
import { S, $, $$, esc, api, rest, cached, invalidate, icon, toast, modal, openForm, confirmDialog, fieldHtml, bindForm, readForm,
  brl, fdateLong, fdur, statusBadge, STATUS, PAY, waUrl, today, toMin, toHM, can } from '../core.js';

export async function openAppointment(appt = {}, onSaved = () => {}) {
  const [services, pros, clients] = await Promise.all([cached('services'), cached('professionals'), cached('clients')]);
  const isEdit = !!appt.id;
  const mine = S.user.role === 'profissional' ? S.user.professional_id : null;
  const v = { status: 'confirmado', date: today(), ...appt };
  if (mine) v.professional_id = mine;
  const activeServices = services.filter((s) => s.active || s.id === v.service_id);
  const activePros = pros.filter((p) => (p.active || p.id === v.professional_id) && (!mine || p.id === mine));
  if (activePros.length === 1 && !v.professional_id) v.professional_id = activePros[0].id;

  const body = document.createElement('div');
  body.innerHTML = `<form class="form-grid" novalidate>
    <div class="field full" data-field="client_id"><label>Cliente *</label>
      <div class="flex"><select class="input grow" name="client_id"><option value="">Selecione a cliente…</option>${clients.map((c) => `<option value="${c.id}" ${c.id === v.client_id ? 'selected' : ''}>${esc(c.name)} — ${esc(c.phone || '')}</option>`).join('')}</select>
      <button type="button" class="btn btn-ghost btn-sm" id="newClientBtn">${icon('plus')} Nova</button></div>
      <div id="newClient" style="display:none" class="form-grid mt"><div class="field"><label>Nome da nova cliente *</label><input class="input" name="nc_name"></div><div class="field"><label>Telefone *</label><input class="input" name="nc_phone" placeholder="(11) 90000-0000"></div></div>
    </div>
    ${fieldHtml({ name: 'service_id', label: 'Procedimento', type: 'select', required: true, options: activeServices.map((s) => ({ value: s.id, label: `${s.name} · ${fdur(s.duration)} · ${brl(s.price)}` })) }, v)}
    ${fieldHtml({ name: 'professional_id', label: 'Profissional', type: 'select', required: true, options: activePros.map((p) => ({ value: p.id, label: p.name })) }, v)}
    ${fieldHtml({ name: 'date', label: 'Data', type: 'date', required: true }, v)}
    ${fieldHtml({ name: 'start', label: 'Horário', type: 'time', required: true, step: 300 }, v)}
    <div class="field full"><label>Horários livres</label><div class="chips" id="freeSlots"><span class="small muted">Selecione procedimento, profissional e data.</span></div></div>
    ${fieldHtml({ name: 'duration', label: 'Duração (min)', type: 'number', min: 5, step: 5 }, v)}
    ${fieldHtml({ name: 'price', label: 'Valor (R$)', type: 'money' }, v)}
    ${fieldHtml({ name: 'status', label: 'Status', type: 'select', placeholder: false, options: Object.entries(STATUS).map(([value, label]) => ({ value, label })) }, v)}
    ${fieldHtml({ name: 'payment_method', label: 'Forma de pagamento', type: 'select', options: Object.entries(PAY).filter(([k]) => k !== 'outro').map(([value, label]) => ({ value, label })) }, v)}
    ${fieldHtml({ name: 'notes', label: 'Observações', type: 'textarea', rows: 2 }, v)}
  </form><div class="form-msg mt"></div>`;

  const m = modal({ title: isEdit ? 'Editar agendamento' : 'Novo agendamento', body, size: 'lg', footer: [
    ...(isEdit && can('agenda', 'w') ? [{ label: `${icon('trash')} Excluir`, cls: 'btn-danger', left: true, onClick: async ({ close }) => { if (await confirmDialog('Excluir definitivamente este agendamento? Para manter histórico, prefira “Cancelar”.', { danger: true, ok: 'Excluir' })) { try { await rest.remove('appointments', appt.id); toast('Agendamento excluído'); close(); onSaved(); } catch (e) { toast(e.message, 'err'); } } } }] : []),
    { label: 'Cancelar', onClick: ({ close }) => close() },
    { label: isEdit ? 'Salvar alterações' : 'Agendar', cls: 'btn-primary', onClick: () => save() }
  ] });
  const f = $('form', body);
  const nc = $('#newClient', body);
  $('#newClientBtn', body).onclick = () => { const on = nc.style.display === 'none'; nc.style.display = on ? 'grid' : 'none'; f.client_id.disabled = on; };
  if (mine) f.professional_id.disabled = true;

  const svcChange = () => { const s = services.find((x) => x.id === +f.service_id.value); if (s && !isEdit) { f.duration.value = s.duration; f.price.value = s.price; } else if (s && !f.duration.value) { f.duration.value = s.duration; } loadSlots(); };
  f.service_id.onchange = svcChange; f.professional_id.onchange = loadSlots; f.date.onchange = loadSlots; f.duration.onchange = loadSlots;
  async function loadSlots() {
    const box = $('#freeSlots', body); const sid = f.service_id.value, pid = mine || f.professional_id.value, date = f.date.value;
    if (!sid || !pid || !date) return;
    box.innerHTML = '<span class="spinner" style="width:18px;height:18px;margin:0"></span>';
    try {
      const slots = await api(`/availability?date=${date}&service_id=${sid}&professional_id=${pid}&duration=${f.duration.value || ''}&exclude_id=${appt.id || ''}`);
      box.innerHTML = slots.length ? slots.map((s) => `<button type="button" class="chip ${s.time === f.start.value ? 'active' : ''}" data-t="${s.time}">${s.time}</button>`).join('') : '<span class="small muted">Sem horários livres nesta data (expediente, bloqueios ou agenda cheia).</span>';
      $$('[data-t]', box).forEach((b) => b.onclick = () => { f.start.value = b.dataset.t; $$('[data-t]', box).forEach((x) => x.classList.toggle('active', x === b)); });
    } catch (e) { box.innerHTML = `<span class="small" style="color:var(--danger)">${esc(e.message)}</span>`; }
  }
  if (v.service_id && !v.duration) svcChange(); else loadSlots();

  async function save(force = false) {
    const msg = $('.form-msg', body); const btn = $$('.modal-f .btn-primary', m.el).pop();
    const data = Object.fromEntries(['service_id', 'professional_id', 'date', 'start', 'duration', 'price', 'status', 'payment_method', 'notes'].map((k) => [k, f[k].value || null]));
    if (mine) data.professional_id = mine;
    ['service_id', 'professional_id', 'duration'].forEach((k) => data[k] = data[k] ? +data[k] : null);
    data.price = data.price != null ? +data.price : null;
    try {
      btn.disabled = true;
      if (nc.style.display !== 'none') {
        if (!f.nc_name.value.trim() || f.nc_phone.value.replace(/\D/g, '').length < 10) throw new Error('Informe nome e telefone válidos da nova cliente');
        const c = await rest.create('clients', { name: f.nc_name.value.trim(), phone: f.nc_phone.value.trim(), tags: [], source: 'manual' });
        data.client_id = c.id; invalidate('clients');
        nc.style.display = 'none'; f.client_id.disabled = false;
        f.client_id.insertAdjacentHTML('beforeend', `<option value="${c.id}" selected>${esc(c.name)}</option>`);
      } else data.client_id = +f.client_id.value || null;
      const missing = [['client_id', 'Cliente'], ['service_id', 'Procedimento'], ['professional_id', 'Profissional'], ['date', 'Data'], ['start', 'Horário']].filter(([k]) => !data[k]).map(([, l]) => l);
      if (missing.length) throw new Error('Preencha: ' + missing.join(', '));
      if (force) data.force = true;
      if (isEdit) await rest.update('appointments', appt.id, data); else await rest.create('appointments', data);
      invalidate('clients');
      toast(isEdit ? 'Agendamento atualizado' : 'Agendamento criado'); m.close(); onSaved();
    } catch (e) {
      btn.disabled = false;
      if (e.status === 409 && !force) {
        msg.innerHTML = `<div class="notice warn">${icon('alert')}<div><b>${esc(e.message)}</b><br><span class="small">Deseja agendar mesmo assim (encaixe)?</span><div class="mt"><button type="button" class="btn btn-sm btn-gold" id="forceBtn">Agendar como encaixe</button></div></div></div>`;
        $('#forceBtn', body).onclick = () => save(true);
      } else msg.innerHTML = `<div class="notice warn">${icon('alert')}<span>${esc(e.message)}</span></div>`;
    }
  }
}

// Confirma o pedido e abre o WhatsApp da cliente com o aviso pronto (falta só tocar em enviar)
export async function confirmAppointment(a) {
  const notify = a.client_phone && a.date >= today();
  // a aba precisa abrir no próprio clique, senão o navegador do celular bloqueia
  const tab = notify ? window.open('', '_blank') : null;
  try { await rest.update('appointments', a.id, { status: 'confirmado' }); } catch (e) { tab?.close(); throw e; }
  const c = S.settings.clinic;
  const text = [`Olá, ${a.client_name.split(' ')[0]}! 💕 Seu horário no ${c.name} está confirmado:`, `✨ ${a.service_name}`, `📅 ${fdateLong(a.date)} às ${a.start}`, c.address && `📍 ${c.address}`, 'Se precisar remarcar, é só me avisar por aqui.'].filter(Boolean).join('\n');
  if (tab) { tab.opener = null; tab.location.href = waUrl(a.client_phone, text); }
  toast(!notify ? 'Agendamento confirmado' : tab ? 'Confirmado! Agora é só enviar a mensagem no WhatsApp' : 'Confirmado, mas o navegador bloqueou o WhatsApp. Avise pelo ícone de WhatsApp', notify && !tab ? 'warn' : 'ok');
}

// Painel de detalhes com ações rápidas
export function appointmentDetail(a, onChange = () => {}) {
  const editable = can('agenda', 'w') && (S.user.role !== 'profissional' || a.professional_id === S.user.professional_id);
  const clinic = S.settings.clinic;
  const msgConfirm = `Olá, ${a.client_name.split(' ')[0]}! 💕 Confirmando seu horário no ${clinic.name}:\n✨ ${a.service_name}\n📅 ${fdateLong(a.date)} às ${a.start}\n👩 ${a.professional_name}${clinic.address ? `\n📍 ${clinic.address}` : ''}\nResponda SIM para confirmar.`;
  const m = modal({ title: 'Agendamento', size: '', body: `
    <div class="flex between wrap" style="margin-bottom:1rem"><div><h2 style="font-size:1.7rem">${esc(a.client_name)}</h2><span class="muted small">${esc(a.client_phone || '')} ${a.client_email ? '· ' + esc(a.client_email) : ''}</span></div>${statusBadge(a.status)}</div>
    <div class="grid g2" style="gap:.8rem">
      <div class="card" style="padding:1rem"><div class="small muted">Procedimento</div><b style="font-weight:500">${esc(a.service_name)}</b></div>
      <div class="card" style="padding:1rem"><div class="small muted">Profissional</div><b style="font-weight:500">${esc(a.professional_name)}</b></div>
      <div class="card" style="padding:1rem"><div class="small muted">Data e horário</div><b style="font-weight:500;text-transform:capitalize">${fdateLong(a.date)}</b><div class="small">${a.start} – ${toHM(toMin(a.start) + a.duration)} (${fdur(a.duration)})</div></div>
      <div class="card" style="padding:1rem"><div class="small muted">Valor</div><b style="font-weight:500">${brl(a.price)}</b>${a.payment_method ? `<div class="small">${PAY[a.payment_method]}</div>` : ''}</div>
    </div>
    ${a.notes ? `<div class="notice mt">${icon('info')}<span>${esc(a.notes)}</span></div>` : ''}
    <div class="small muted mt">Origem: ${a.source === 'site' ? 'Agendamento online (site)' : 'Painel'} · criado em ${esc(String(a.created_at).slice(0, 16).split(' ')[0].split('-').reverse().join('/'))}</div>
    ${editable ? `<div class="flex wrap mt2" id="quick">
      ${a.status === 'pendente' ? `<button class="btn btn-ok btn-sm" data-st="confirmado">${icon('check')} Confirmar e avisar no WhatsApp</button>` : ''}
      ${['pendente', 'confirmado'].includes(a.status) ? `<button class="btn btn-primary btn-sm" data-st="concluido">${icon('sparkle')} Marcar como atendida</button>
        <button class="btn btn-ghost btn-sm" data-st="faltou">${icon('ban')} Não compareceu</button>
        <button class="btn btn-danger btn-sm" data-st="cancelado">${icon('x')} Cancelar</button>` : ''}
      ${['cancelado', 'faltou', 'concluido'].includes(a.status) ? `<button class="btn btn-ghost btn-sm" data-st="confirmado">${icon('refresh')} Reabrir como confirmado</button>` : ''}
    </div>` : ''}`,
    footer: [
      { label: `${icon('whatsapp')} WhatsApp`, cls: 'btn-ghost', left: true, onClick: () => window.open(waUrl(a.client_phone, msgConfirm), '_blank') },
      ...(editable ? [{ label: `${icon('edit')} Editar`, cls: 'btn-ghost', onClick: ({ close }) => { close(); openAppointment(a, onChange); } }] : []),
      { label: 'Fechar', cls: 'btn-primary', onClick: ({ close }) => close() }
    ] });
  $$('[data-st]', m.el).forEach((b) => b.onclick = async () => {
    const st = b.dataset.st; let extra = {};
    if (st === 'concluido') {
      const method = await askPayment(a); if (!method) return; extra = method;
    }
    if (st === 'cancelado' && !(await confirmDialog(`Cancelar o agendamento de ${esc(a.client_name)}?`, { danger: true, ok: 'Cancelar agendamento' }))) return;
    if (st === 'confirmado' && a.status === 'pendente') { b.disabled = true; try { await confirmAppointment(a); m.close(); onChange(); } catch (e) { b.disabled = false; toast(e.message, 'err'); } return; }
    try { await rest.update('appointments', a.id, { status: st, ...extra }); toast(`Status: ${STATUS[st]}`); m.close(); onChange(); }
    catch (e) { toast(e.message, 'err'); }
  });
}
function askPayment(a) {
  return new Promise((res) => {
    const fields = [{ name: 'payment_method', label: 'Forma de pagamento', type: 'select', required: true, placeholder: false, options: Object.entries(PAY).filter(([k]) => k !== 'outro').map(([value, label]) => ({ value, label })) }, { name: 'price', label: 'Valor recebido (R$)', type: 'money', required: true }];
    let done = false;
    openForm({ title: 'Registrar atendimento', size: 'sm', fields, values: { payment_method: a.payment_method || 'pix', price: a.price }, submitLabel: 'Concluir e lançar no caixa', extra: '<p class="small muted mb">O valor será lançado automaticamente no financeiro.</p>', onSubmit: async (d) => { done = true; res(d); } });
    // se fechar sem salvar
    const obs = new MutationObserver(() => { if (!document.querySelector('.overlay .modal.sm')) { obs.disconnect(); if (!done) res(null); } });
    obs.observe(document.body, { childList: true });
  });
}
