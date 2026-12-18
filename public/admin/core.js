// Núcleo do dashboard: API, estado, utilitários e componentes reutilizáveis
import { icon } from '/js/icons.js';
export { icon };

export const S = { user: null, perms: {}, settings: null, cache: {} };
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- permissões ----------
export function can(mod, lvl = 'r') { const v = S.perms['*'] || S.perms[mod]; return lvl === 'r' ? !!v : v === 'w'; }

// ---------- API ----------
export async function api(path, { method = 'GET', body } = {}) {
  const r = await fetch('/api' + path, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('al_token') || ''}` }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && !path.startsWith('/auth')) { localStorage.removeItem('al_token'); window.dispatchEvent(new Event('al:logout')); }
  if (!r.ok) { const e = new Error(j.error || 'Erro inesperado'); e.status = r.status; throw e; }
  return j;
}
export const rest = {
  list: (res, q = {}) => api(`/${res}?${new URLSearchParams(Object.entries(q).filter(([, v]) => v !== undefined && v !== null && v !== ''))}`),
  get: (res, id) => api(`/${res}/${id}`),
  create: (res, body) => { invalidate(res); return api(`/${res}`, { method: 'POST', body }); },
  update: (res, id, body) => { invalidate(res); return api(`/${res}/${id}`, { method: 'PUT', body }); },
  remove: (res, id) => { invalidate(res); return api(`/${res}/${id}`, { method: 'DELETE' }); }
};
// cache simples para listas de apoio (serviços, profissionais...)
export async function cached(res, force) { if (force || !S.cache[res]) S.cache[res] = await rest.list(res); return S.cache[res]; }
export function invalidate(res) { delete S.cache[res]; }

// ---------- formatação ----------
export const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const brlShort = (v) => (Math.abs(v) >= 1000 ? 'R$ ' + (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'k' : brl(v));
export const num = (v, d = 0) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: d });
export const pct = (v) => `${num(v, 1)}%`;
export const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => ymd(new Date());
export const parseD = (s) => new Date(String(s).slice(0, 10) + 'T12:00:00');
export const fdate = (s) => (s ? parseD(s).toLocaleDateString('pt-BR') : '—');
export const fdateShort = (s) => (s ? parseD(s).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '') : '—');
export const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
export const fdateLong = (s) => cap(parseD(s).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }));
export const fmonth = (m) => new Date(m + '-15T12:00:00').toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
export const fdur = (m) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? pad(m % 60) : ''}` : `${m}min`);
export const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return ymd(d); };
export const toMin = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
export const toHM = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
export const initials = (n) => String(n || '?').split(' ').filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase();
export const avatar = (name, photo, cls = '') => photo ? `<img class="avatar ${cls}" src="${esc(photo)}" alt="" onerror="this.outerHTML='<span class=&quot;avatar ${cls}&quot;>${esc(initials(name))}</span>'">` : `<span class="avatar ${cls}">${esc(initials(name))}</span>`;
export const ago = (s) => {
  const d = new Date(String(s).replace(' ', 'T')); const m = Math.round((Date.now() - d) / 60000);
  if (m < 1) return 'agora'; if (m < 60) return `há ${m} min`; if (m < 1440) return `há ${Math.round(m / 60)} h`; return `há ${Math.round(m / 1440)} d`;
};
export const monthRange = (offset = 0) => { const d = new Date(); const a = new Date(d.getFullYear(), d.getMonth() + offset, 1); const b = new Date(d.getFullYear(), d.getMonth() + offset + 1, 0); return [ymd(a), ymd(b)]; };
export const PAY = { pix: 'Pix', dinheiro: 'Dinheiro', credito: 'Cartão de crédito', debito: 'Cartão de débito', outro: 'Outro' };
export const STATUS = { pendente: 'Pendente', confirmado: 'Confirmado', concluido: 'Concluído', cancelado: 'Cancelado', faltou: 'Não compareceu' };
export const STATUS_COLOR = { confirmado: '#5E9C76', pendente: '#D39B4A', concluido: '#7A8FB8', cancelado: '#C2655B', faltou: '#9C9390' };
export const statusBadge = (s) => `<span class="badge s-${s}">${STATUS[s] || s}</span>`;
export const PALETTE = ['#C69A8A', '#59443D', '#D9B3A3', '#8E6F64', '#E8D5C8', '#A87C6D', '#B9A39A', '#6F5850', '#E3C4B6'];

// ---------- toasts ----------
export function toast(msg, type = 'ok') {
  let box = $('.toasts'); if (!box) { box = document.createElement('div'); box.className = 'toasts'; document.body.append(box); }
  const t = document.createElement('div'); t.className = `toast ${type}`;
  t.innerHTML = `${icon(type === 'ok' ? 'check' : type === 'err' ? 'alert' : 'info')}<span>${esc(msg)}</span>`;
  box.append(t); setTimeout(() => { t.style.opacity = 0; t.style.transition = '.3s'; setTimeout(() => t.remove(), 300); }, 3600);
}

// ---------- modal / drawer ----------
export function modal({ title, body = '', size = '', footer = [], drawer = false, onClose } = {}) {
  const ov = document.createElement('div'); ov.className = 'overlay' + (drawer ? ' drawer-ov' : '');
  ov.innerHTML = `<div class="${drawer ? 'drawer' : 'modal ' + size}" role="dialog" aria-modal="true"><div class="modal-h"><h2>${title}</h2><button class="icon-btn plain" data-x aria-label="Fechar">${icon('x')}</button></div><div class="modal-b"></div>${footer.length ? '<div class="modal-f"></div>' : ''}</div>`;
  const b = $('.modal-b', ov); if (typeof body === 'string') b.innerHTML = body; else b.append(body);
  const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); onClose && onClose(); };
  const onKey = (e) => e.key === 'Escape' && close();
  document.addEventListener('keydown', onKey);
  ov.addEventListener('mousedown', (e) => e.target === ov && close());
  $('[data-x]', ov).onclick = close;
  const f = $('.modal-f', ov);
  footer.forEach((x) => { const btn = document.createElement('button'); btn.className = `btn ${x.cls || 'btn-ghost'}`; btn.innerHTML = x.label; btn.type = 'button'; btn.onclick = () => x.onClick({ close, btn, el: ov }); if (x.left) btn.style.marginRight = 'auto'; f.append(btn); });
  document.body.append(ov);
  setTimeout(() => $('input:not([type=hidden]),select,textarea', b)?.focus(), 60);
  return { el: ov, body: b, close };
}
export function confirmDialog(msg, { title = 'Confirmar', ok = 'Confirmar', danger = false } = {}) {
  return new Promise((res) => {
    modal({ title, size: 'sm', body: `<p>${msg}</p>`, onClose: () => res(false), footer: [
      { label: 'Voltar', onClick: ({ close }) => close() },
      { label: ok, cls: danger ? 'btn-danger' : 'btn-primary', onClick: ({ el }) => { res(true); el.remove(); } }
    ] });
  });
}

// ---------- formulários ----------
// campo: {name,label,type,options,required,full,hint,placeholder,min,max,step,accept,show(values)}
function optionsOf(f, v) {
  const opts = typeof f.options === 'function' ? f.options(v) : f.options || [];
  return opts.map((o) => (typeof o === 'object' ? o : { value: o, label: o }));
}
export function fieldHtml(f, values = {}) {
  const v = values[f.name] ?? f.default ?? '';
  const id = 'f_' + f.name + Math.random().toString(36).slice(2, 6);
  const req = f.required ? 'required' : '';
  const lbl = f.label ? `<label for="${id}">${esc(f.label)}${f.required ? ' *' : ''}</label>` : '';
  let input;
  switch (f.type) {
    case 'textarea': input = `<textarea class="input" id="${id}" name="${f.name}" ${req} placeholder="${esc(f.placeholder || '')}" rows="${f.rows || 3}">${esc(v)}</textarea>`; break;
    case 'select': input = `<select class="input" id="${id}" name="${f.name}" ${req}>${f.placeholder !== false ? `<option value="">${esc(f.placeholder || 'Selecione…')}</option>` : ''}${optionsOf(f, values).map((o) => `<option value="${esc(o.value)}" ${String(o.value) === String(v) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`; break;
    case 'switch': return `<div class="field ${f.full ? 'full' : ''}" data-field="${f.name}"><label class="check" style="justify-content:space-between"><span>${esc(f.label)}</span><span class="switch"><input type="checkbox" name="${f.name}" ${v ? 'checked' : ''}><span></span></span></label>${f.hint ? `<span class="hint">${esc(f.hint)}</span>` : ''}</div>`;
    case 'checks': { const sel = (Array.isArray(v) ? v : []).map(String); input = `<div class="chips" data-checks="${f.name}">${optionsOf(f, values).map((o) => `<label class="chip ${sel.includes(String(o.value)) ? 'active' : ''}"><input type="checkbox" hidden value="${esc(o.value)}" ${sel.includes(String(o.value)) ? 'checked' : ''}>${esc(o.label)}</label>`).join('')}</div>`; break; }
    case 'tags': input = `<div class="tag-input" data-tags="${f.name}">${(Array.isArray(v) ? v : []).map((t) => `<span class="tag" data-v="${esc(t)}">${esc(t)}<button type="button">×</button></span>`).join('')}<input placeholder="${esc(f.placeholder || 'Digite e pressione Enter')}" list="${id}_dl"></div>${f.suggest ? `<datalist id="${id}_dl">${f.suggest.map((s) => `<option value="${esc(s)}">`).join('')}</datalist>` : ''}`; break;
    case 'file': input = `<div class="file-drop" data-file="${f.name}" data-value="${esc(v)}">${v ? (/\.(mp4|webm|mov)$/i.test(v) ? `<video src="${esc(v)}" muted></video>` : `<img src="${esc(v)}" alt="">`) : icon('upload')}<div class="small">${v ? 'Clique para trocar' : 'Clique para enviar ' + (f.accept?.includes('video') ? 'imagem ou vídeo' : 'imagem')}</div><input type="file" hidden accept="${f.accept || 'image/*'}"></div>${f.allowUrl ? `<input class="input" data-file-url="${f.name}" placeholder="…ou cole a URL da imagem" value="${v && !String(v).startsWith('/uploads') ? esc(v) : ''}" style="margin-top:.4rem">` : ''}`; break;
    case 'color': input = `<div class="color-sw"><input type="color" id="${id}" name="${f.name}" value="${esc(v || '#C69A8A')}"><span class="small muted">${esc(v)}</span></div>`; break;
    case 'html': return `<div class="field ${f.full ? 'full' : ''}">${lbl}${f.html}</div>`;
    case 'money': input = `<input class="input" id="${id}" type="number" step="0.01" min="0" name="${f.name}" value="${esc(v)}" ${req} placeholder="0,00">`; break;
    default: input = `<input class="input" id="${id}" type="${f.type || 'text'}" name="${f.name}" value="${esc(v)}" ${req} ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} ${f.step ? `step="${f.step}"` : ''} placeholder="${esc(f.placeholder || '')}" ${f.readonly ? 'readonly' : ''}>`;
  }
  return `<div class="field ${f.full || ['textarea', 'tags', 'checks', 'file'].includes(f.type) ? 'full' : ''}" data-field="${f.name}">${lbl}${input}${f.hint ? `<span class="hint">${esc(f.hint)}</span>` : ''}</div>`;
}
export function formHtml(fields, values = {}) { return `<form class="form-grid" novalidate>${fields.map((f) => fieldHtml(f, values)).join('')}<button type="submit" hidden></button></form>`; }
export function bindForm(root) {
  $$('[data-checks] input', root).forEach((i) => i.onchange = () => i.parentElement.classList.toggle('active', i.checked));
  $$('[data-tags]', root).forEach((box) => {
    const inp = $('input', box);
    const add = () => { const t = inp.value.trim().replace(/,$/, ''); if (t && !$$('.tag', box).some((x) => x.dataset.v === t)) { const s = document.createElement('span'); s.className = 'tag'; s.dataset.v = t; s.innerHTML = `${esc(t)}<button type="button">×</button>`; box.insertBefore(s, inp); } inp.value = ''; };
    inp.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); } if (e.key === 'Backspace' && !inp.value) $$('.tag', box).pop()?.remove(); };
    inp.onchange = add;
    box.onclick = (e) => { if (e.target.tagName === 'BUTTON') e.target.parentElement.remove(); else inp.focus(); };
  });
  $$('[data-file]', root).forEach((box) => {
    const inp = $('input[type=file]', box);
    box.onclick = (e) => { if (e.target !== inp) inp.click(); };
    inp.onchange = () => {
      const file = inp.files[0]; if (!file) return;
      if (file.size > 12 * 1024 * 1024) return toast('Arquivo maior que 12 MB', 'err');
      const rd = new FileReader();
      rd.onload = () => { box.dataset.value = rd.result; box.dataset.filename = file.name; box.innerHTML = (file.type.startsWith('video') ? `<video src="${rd.result}" muted></video>` : `<img src="${rd.result}" alt="">`) + `<div class="small">${esc(file.name)}</div>`; box.append(inp); };
      rd.readAsDataURL(file);
    };
  });
  $$('[type=color]', root).forEach((c) => c.oninput = () => (c.nextElementSibling.textContent = c.value));
}
export function readForm(root, fields) {
  const out = {}; const errors = [];
  for (const f of fields) {
    if (f.type === 'html') continue;
    const wrap = $(`[data-field="${f.name}"]`, root); if (!wrap) continue;
    wrap.classList.remove('err');
    let v;
    if (f.type === 'switch') v = $('input', wrap).checked ? 1 : 0;
    else if (f.type === 'checks') v = $$('input:checked', wrap).map((i) => (f.numeric ? +i.value : i.value));
    else if (f.type === 'tags') { const pending = $('input', wrap).value.trim(); v = $$('.tag', wrap).map((t) => t.dataset.v); if (pending) v.push(pending); }
    else if (f.type === 'file') { v = $('[data-file]', wrap).dataset.value || ''; const u = $('[data-file-url]', wrap); if (u && u.value.trim() && !String(v).startsWith('data:')) v = u.value.trim(); }
    else { const el = $('[name]', wrap); v = el.value.trim(); if (['number', 'money'].includes(f.type) && v !== '') v = Number(v); if (f.type === 'select' && f.numeric && v !== '') v = Number(v); }
    if (f.required && (v === '' || v == null || (Array.isArray(v) && !v.length))) { wrap.classList.add('err'); errors.push(f.label); }
    if (f.type === 'email' && v && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { wrap.classList.add('err'); errors.push(f.label + ' (inválido)'); }
    out[f.name] = v === '' ? null : v;
  }
  return { data: out, errors };
}
// formulário em modal com estados de carregamento/erro
export function openForm({ title, fields, values = {}, onSubmit, size = '', submitLabel = 'Salvar', onDelete, extra = '', onMount }) {
  const m = modal({ title, size, body: `${extra}${formHtml(fields, values)}<div class="form-msg mt"></div>`, footer: [
    ...(onDelete ? [{ label: `${icon('trash')} Excluir`, cls: 'btn-danger', left: true, onClick: async ({ close }) => { if (await confirmDialog('Tem certeza que deseja excluir este registro? Esta ação não pode ser desfeita.', { danger: true, ok: 'Excluir' })) { try { await onDelete(); close(); } catch (e) { toast(e.message, 'err'); } } } }] : []),
    { label: 'Cancelar', onClick: ({ close }) => close() },
    { label: submitLabel, cls: 'btn-primary', onClick: () => submit() }
  ] });
  const form = $('form', m.body); bindForm(m.body);
  const submit = async () => {
    const { data, errors } = readForm(m.body, fields); const msg = $('.form-msg', m.body);
    if (errors.length) { msg.innerHTML = `<div class="notice warn">${icon('alert')}<span>Verifique: ${esc(errors.join(', '))}</span></div>`; return; }
    const btn = $$('.modal-f .btn-primary', m.el).pop(); const old = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spinner" style="width:16px;height:16px;border-width:2px;margin:0"></span> Salvando…';
    try { await onSubmit(data, m); m.close(); }
    catch (e) { msg.innerHTML = `<div class="notice warn">${icon('alert')}<span>${esc(e.message)}</span></div>`; btn.disabled = false; btn.innerHTML = old; m._lastError = e; }
  };
  form.onsubmit = (e) => { e.preventDefault(); submit(); };
  onMount && onMount(m);
  return m;
}

// ---------- estados ----------
export const loading = () => `<div class="loading-page"><div class="kpis">${'<div class="skel" style="height:120px"></div>'.repeat(4)}</div><div class="skel" style="height:320px"></div></div>`;
export const emptyState = (ic, title, text = '', action = '') => `<div class="state">${icon(ic)}<h3>${esc(title)}</h3><p>${esc(text)}</p>${action ? `<div class="mt">${action}</div>` : ''}</div>`;
export const errorState = (msg) => `<div class="state">${icon('alert')}<h3>Algo deu errado</h3><p>${esc(msg)}</p><button class="btn btn-ghost mt" onclick="location.reload()">${icon('refresh')} Tentar novamente</button></div>`;
export const kpi = (ic, label, value, sub = '', cls = '') => `<div class="kpi ${cls}"><div class="k-ic">${icon(ic)}</div><div class="lbl">${esc(label)}</div><div class="val">${value}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
export const pageHead = (title, sub, actions = '') => `<div class="page-head"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="flex wrap">${actions}</div></div>`;

// ---------- abas ----------
export function tabs(el, items, active, onChange) {
  el.innerHTML = items.map((t) => `<button data-tab="${t.id}" class="${t.id === active ? 'active' : ''}">${t.icon ? icon(t.icon) : ''}${esc(t.label)}</button>`).join('');
  $$('button', el).forEach((b) => b.onclick = () => { $$('button', el).forEach((x) => x.classList.toggle('active', x === b)); onChange(b.dataset.tab); });
}

// ---------- tabela com busca, ordenação e paginação ----------
export function dataTable(el, { columns, rows = [], onRow, empty = 'Nenhum registro encontrado', pageSize = 15, rowClass }) {
  const st = { rows, sort: null, dir: 1, page: 0 };
  const render = () => {
    let list = [...st.rows];
    if (st.sort) { const c = columns.find((x) => x.key === st.sort); const val = c.sortVal || ((r) => r[c.key]); list.sort((a, b) => { const x = val(a), y = val(b); return (x > y ? 1 : x < y ? -1 : 0) * st.dir; }); }
    const pages = Math.max(1, Math.ceil(list.length / pageSize)); st.page = Math.min(st.page, pages - 1);
    const slice = list.slice(st.page * pageSize, st.page * pageSize + pageSize);
    el.innerHTML = list.length ? `<div class="table-wrap"><table class="t"><thead><tr>${columns.map((c) => `<th class="${c.sortable !== false && c.key ? 'sortable' : ''} ${c.cls || ''}" data-k="${c.key || ''}">${esc(c.label)}${st.sort === c.key ? (st.dir > 0 ? ' ↑' : ' ↓') : ''}</th>`).join('')}</tr></thead>
      <tbody>${slice.map((r, i) => `<tr data-i="${st.page * pageSize + i}" class="${onRow ? 'click' : ''} ${rowClass ? rowClass(r) : ''}">${columns.map((c) => `<td class="${c.cls || ''}">${c.render ? c.render(r) : esc(r[c.key] ?? '—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      ${pages > 1 ? `<div class="pager"><span>${list.length} registros · página ${st.page + 1} de ${pages}</span><div class="flex"><button class="icon-btn sm" data-pg="-1" ${st.page === 0 ? 'disabled' : ''}>${icon('chevL')}</button><button class="icon-btn sm" data-pg="1" ${st.page >= pages - 1 ? 'disabled' : ''}>${icon('chevR')}</button></div></div>` : `<div class="pager"><span>${list.length} registro(s)</span></div>`}`
      : emptyState('search', empty);
    $$('th.sortable', el).forEach((th) => th.onclick = () => { const k = th.dataset.k; st.dir = st.sort === k ? -st.dir : 1; st.sort = k; render(); });
    $$('[data-pg]', el).forEach((b) => b.onclick = () => { st.page += +b.dataset.pg; render(); });
    if (onRow) $$('tbody tr', el).forEach((tr) => tr.onclick = (e) => { if (e.target.closest('button,a,input,select')) return; onRow(list[+tr.dataset.i]); });
    $$('[data-act]', el).forEach((b) => b.onclick = (e) => { e.stopPropagation(); const r = list[+b.closest('tr').dataset.i]; columns.find((c) => c.actions)?.actions[b.dataset.act]?.(r); });
  };
  render();
  return { update(rows) { st.rows = rows; st.page = 0; render(); } };
}
export const rowActions = (acts) => `<div class="actions">${acts.map(([k, ic, title]) => `<button class="icon-btn sm" data-act="${k}" title="${esc(title)}">${icon(ic)}</button>`).join('')}</div>`;

// ---------- gráficos SVG ----------
function tipHandler(wrap) {
  const tip = document.createElement('div'); tip.className = 'tip'; wrap.append(tip);
  return { show(x, y, html) { tip.innerHTML = html; tip.style.left = x + 'px'; tip.style.top = y + 'px'; tip.style.opacity = 1; }, hide() { tip.style.opacity = 0; } };
}
const niceMax = (v) => { if (v <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; };
export function barChart(el, { labels, series, format = (v) => num(v), height = 260, stacked = false }) {
  const W = 640, H = height, L = 52, B = 28, T = 12, R = 8;
  const max = niceMax(Math.max(...labels.map((_, i) => stacked ? series.reduce((a, s) => a + (s.values[i] || 0), 0) : Math.max(...series.map((s) => s.values[i] || 0)))));
  const cw = (W - L - R) / labels.length; const bw = Math.min(34, (cw * 0.66) / (stacked ? 1 : series.length));
  const y = (v) => T + (H - T - B) * (1 - v / max);
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = (max / 4) * i; g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#F1E7E3"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#9a8a84">${format(v, true)}</text>`; }
  labels.forEach((lb, i) => {
    const cx = L + cw * i + cw / 2; let acc = 0;
    series.forEach((s, j) => {
      const v = s.values[i] || 0; const x = stacked ? cx - bw / 2 : cx - (bw * series.length) / 2 + j * bw; const top = stacked ? y(acc + v) : y(v); const h = stacked ? y(acc) - y(acc + v) : H - B - y(v);
      g += `<rect x="${x + 1}" y="${top}" width="${bw - 2}" height="${Math.max(0, h)}" rx="5" fill="${s.color}" data-i="${i}" class="bar" style="transition:opacity .2s"><animate attributeName="height" from="0" to="${Math.max(0, h)}" dur=".6s" fill="freeze"/><animate attributeName="y" from="${H - B}" to="${top}" dur=".6s" fill="freeze"/></rect>`;
      acc += v;
    });
    g += `<text x="${cx}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#9a8a84">${esc(lb)}</text><rect x="${L + cw * i}" y="${T}" width="${cw}" height="${H - T - B}" fill="transparent" data-hover="${i}"/>`;
  });
  el.innerHTML = `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img">${g}</svg></div>${series.length > 1 ? `<div class="legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>` : ''}`;
  const wrap = $('.chart', el); const tip = tipHandler(wrap);
  $$('[data-hover]', el).forEach((r) => {
    r.onmousemove = (e) => { const i = +r.dataset.hover; const bb = wrap.getBoundingClientRect(); tip.show(e.clientX - bb.left, e.clientY - bb.top, `<b>${esc(labels[i])}</b><br>${series.map((s) => `${esc(s.name)}: ${format(s.values[i] || 0)}`).join('<br>')}`); $$('.bar', el).forEach((b) => b.style.opacity = b.dataset.i == i ? 1 : .45); };
    r.onmouseleave = () => { tip.hide(); $$('.bar', el).forEach((b) => b.style.opacity = 1); };
  });
}
export function lineChart(el, { labels, series, format = (v) => num(v), height = 260, area = true }) {
  const W = 640, H = height, L = 52, B = 28, T = 12, R = 12;
  const max = niceMax(Math.max(1, ...series.flatMap((s) => s.values)));
  const x = (i) => L + ((W - L - R) * i) / Math.max(1, labels.length - 1); const y = (v) => T + (H - T - B) * (1 - v / max);
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = (max / 4) * i; g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#F1E7E3"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#9a8a84">${format(v, true)}</text>`; }
  labels.forEach((lb, i) => { if (labels.length <= 14 || i % Math.ceil(labels.length / 12) === 0) g += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#9a8a84">${esc(lb)}</text>`; });
  series.forEach((s, j) => {
    const pts = s.values.map((v, i) => [x(i), y(v)]);
    const d = pts.map((p, i) => { if (!i) return `M${p[0]},${p[1]}`; const prev = pts[i - 1]; const cx = (prev[0] + p[0]) / 2; return `C${cx},${prev[1]} ${cx},${p[1]} ${p[0]},${p[1]}`; }).join(' ');
    if (area && j === 0) g += `<defs><linearGradient id="lg${el.id || 'x'}${j}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${s.color}" stop-opacity=".28"/><stop offset="1" stop-color="${s.color}" stop-opacity="0"/></linearGradient></defs><path d="${d} L${x(pts.length - 1)},${H - B} L${L},${H - B} Z" fill="url(#lg${el.id || 'x'}${j})"/>`;
    g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.4" stroke-linecap="round" ${s.dash ? 'stroke-dasharray="5 5"' : ''} pathLength="1" style="stroke-dasharray:${s.dash ? '5 5' : '1'};stroke-dashoffset:0"/>`;
    pts.forEach((p, i) => (g += `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="#fff" stroke="${s.color}" stroke-width="2" class="pt" data-i="${i}" opacity="0"/>`));
  });
  labels.forEach((_, i) => (g += `<rect x="${x(i) - (W - L - R) / labels.length / 2}" y="${T}" width="${(W - L - R) / labels.length}" height="${H - T - B}" fill="transparent" data-hover="${i}"/>`));
  el.innerHTML = `<div class="chart"><svg viewBox="0 0 ${W} ${H}">${g}</svg></div>${series.length > 1 ? `<div class="legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>` : ''}`;
  const wrap = $('.chart', el); const tip = tipHandler(wrap);
  $$('[data-hover]', el).forEach((r) => {
    r.onmousemove = (e) => { const i = +r.dataset.hover; const bb = wrap.getBoundingClientRect(); tip.show(e.clientX - bb.left, e.clientY - bb.top, `<b>${esc(labels[i])}</b><br>${series.map((s) => `${esc(s.name)}: ${format(s.values[i] || 0)}`).join('<br>')}`); $$('.pt', el).forEach((p) => p.setAttribute('opacity', p.dataset.i == i ? 1 : 0)); };
    r.onmouseleave = () => { tip.hide(); $$('.pt', el).forEach((p) => p.setAttribute('opacity', 0)); };
  });
}
export function donut(el, { items, format = (v) => num(v), center = '', size = 170 }) {
  const total = items.reduce((a, b) => a + b.value, 0) || 1; const r = 60, c = 2 * Math.PI * r; let off = 0;
  const arcs = items.map((it, i) => { const len = (it.value / total) * c; const s = `<circle r="${r}" cx="80" cy="80" fill="none" stroke="${it.color || PALETTE[i % PALETTE.length]}" stroke-width="22" stroke-dasharray="${len} ${c - len}" stroke-dashoffset="${-off}" transform="rotate(-90 80 80)" data-i="${i}" style="transition:stroke-width .2s"/>`; off += len; return s; }).join('');
  el.innerHTML = `<div class="donut-wrap"><div class="chart" style="width:${size}px"><svg viewBox="0 0 160 160">${arcs}<text x="80" y="76" text-anchor="middle" font-family="Cormorant Garamond, serif" font-size="24" fill="#59443D">${center}</text><text x="80" y="96" text-anchor="middle" font-size="10" fill="#9a8a84">total</text></svg></div>
    <div class="legend">${items.map((it, i) => `<span><i style="background:${it.color || PALETTE[i % PALETTE.length]}"></i>${esc(it.label)} · <b style="color:var(--brown);font-weight:500">${format(it.value)}</b> <span class="muted">(${Math.round((it.value / total) * 100)}%)</span></span>`).join('')}</div></div>`;
  const wrap = $('.chart', el); const tip = tipHandler(wrap);
  $$('circle', el).forEach((cEl) => { cEl.onmousemove = (e) => { const it = items[+cEl.dataset.i]; const bb = wrap.getBoundingClientRect(); tip.show(e.clientX - bb.left, e.clientY - bb.top, `${esc(it.label)}: ${format(it.value)}`); cEl.setAttribute('stroke-width', 26); }; cEl.onmouseleave = () => { tip.hide(); cEl.setAttribute('stroke-width', 22); }; });
}
export const hbars = (items, format = (v) => num(v)) => { const max = Math.max(1, ...items.map((i) => i.value)); return items.length ? items.map((it, i) => `<div class="bar-row"><span class="nowrap" style="overflow:hidden;text-overflow:ellipsis">${esc(it.label)}</span><div class="track"><div class="fill" style="width:${(it.value / max) * 100}%;background:${it.color || PALETTE[i % PALETTE.length]}"></div></div><b style="font-weight:500">${format(it.value)}</b></div>`).join('') : emptyState('chart', 'Sem dados no período'); };

// ---------- exportação ----------
export function exportExcel(filename, sheets) {
  const x = (v) => esc(v).replace(/\n/g, '&#10;');
  const xml = `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Styles><Style ss:ID="h"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#59443D" ss:Pattern="Solid"/></Style><Style ss:ID="m"><NumberFormat ss:Format="&quot;R$&quot; #,##0.00"/></Style></Styles>
${sheets.map((s) => `<Worksheet ss:Name="${x(s.name.slice(0, 31))}"><Table>${s.columns.map(() => '<Column ss:Width="140"/>').join('')}
<Row>${s.columns.map((c) => `<Cell ss:StyleID="h"><Data ss:Type="String">${x(c.label)}</Data></Cell>`).join('')}</Row>
${s.rows.map((r) => `<Row>${s.columns.map((c) => { const v = c.value ? c.value(r) : r[c.key]; const isN = typeof v === 'number' && isFinite(v); return `<Cell${c.money ? ' ss:StyleID="m"' : ''}><Data ss:Type="${isN ? 'Number' : 'String'}">${x(v ?? '')}</Data></Cell>`; }).join('')}</Row>`).join('\n')}
</Table></Worksheet>`).join('\n')}</Workbook>`;
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + xml], { type: 'application/vnd.ms-excel' })); a.download = filename.endsWith('.xls') ? filename : filename + '.xls'; a.click();
  toast('Planilha Excel gerada');
}
export function exportPDF(title, html) {
  const w = window.open('', '_blank'); if (!w) return toast('Permita pop-ups para gerar o PDF', 'warn');
  const c = S.settings?.clinic || {};
  w.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(title)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500&family=Jost:wght@400;500&display=swap" rel="stylesheet">
  <style>body{font-family:Jost,Arial,sans-serif;color:#292525;padding:28px;font-size:12px}h1,h2{font-family:'Cormorant Garamond',serif;color:#59443D;font-weight:500}h1{font-size:28px;margin:0}h2{font-size:19px;margin:22px 0 8px;border-bottom:1px solid #E8D5C8;padding-bottom:4px}
  table{width:100%;border-collapse:collapse;margin-top:6px}th{background:#59443D;color:#fff;text-align:left;padding:6px 8px;font-weight:500}td{padding:5px 8px;border-bottom:1px solid #eee}
  .head{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #C69A8A;padding-bottom:10px;margin-bottom:12px}.k{display:inline-block;margin:4px 14px 4px 0}.k b{display:block;font-size:16px;color:#59443D}
  @page{margin:14mm}</style></head><body><div class="head"><div><h1>${esc(c.name || '')}</h1><div style="color:#C69A8A;letter-spacing:3px;font-size:10px;text-transform:uppercase">${esc(c.tagline || '')}</div></div><div style="text-align:right"><b>${esc(title)}</b><br>Gerado em ${new Date().toLocaleString('pt-BR')}</div></div>${html}
  <script>window.onload=()=>setTimeout(()=>window.print(),400)<\/script></body></html>`);
  w.document.close();
}
export const pdfTable = (columns, rows) => `<table><thead><tr>${columns.map((c) => `<th>${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${columns.map((c) => { const v = c.value ? c.value(r) : r[c.key]; return `<td>${esc(c.money ? brl(v) : v ?? '')}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`;

// ---------- WhatsApp ----------
export function waUrl(phone, text) { const d = String(phone || '').replace(/\D/g, ''); return `https://wa.me/${d.length <= 11 ? '55' + d : d}?text=${encodeURIComponent(text)}`; }
