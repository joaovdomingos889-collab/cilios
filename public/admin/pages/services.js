import { $, $$, esc, rest, cached, invalidate, icon, toast, openForm, pageHead, emptyState, brl, fdur, can } from '../core.js';

const fields = [
  { name: 'name', label: 'Nome do serviço', required: true },
  { name: 'category', label: 'Categoria', type: 'select', required: true, options: ['Cílios', 'Sobrancelhas', 'Estética', 'Outros'] },
  { name: 'price', label: 'Preço (R$)', type: 'money', required: true },
  { name: 'duration', label: 'Duração (minutos)', type: 'number', min: 5, step: 5, required: true },
  { name: 'short', label: 'Descrição curta', full: true, placeholder: 'Uma frase para os cards do site' },
  { name: 'description', label: 'Descrição completa', type: 'textarea' },
  { name: 'photo', label: 'Foto', type: 'file', allowUrl: true },
  { name: 'sort', label: 'Ordem de exibição', type: 'number', min: 0 },
  { name: 'featured', label: 'Destaque na Home', type: 'switch' },
  { name: 'active', label: 'Ativo (visível para agendamento)', type: 'switch', default: 1 }
];

export async function render(el) {
  invalidate('services');
  const list = await cached('services');
  const w = can('servicos', 'w');
  el.innerHTML = `${pageHead('Serviços', 'Procedimentos, preços e durações exibidos no site e na agenda', w ? `<button class="btn btn-primary" id="newBtn">${icon('plus')} Novo serviço</button>` : '')}
    <div class="toolbar"><div class="chips" id="cats"></div></div><div class="grid g3" id="grid"></div>`;
  const reload = () => render(el);
  const open = (s = {}) => openForm({ title: s.id ? 'Editar serviço' : 'Novo serviço', fields, values: s, size: 'lg',
    onSubmit: async (d) => { if (s.id) await rest.update('services', s.id, d); else await rest.create('services', d); toast('Serviço salvo'); reload(); },
    onDelete: s.id ? async () => { const r = await rest.remove('services', s.id); toast(r.message || 'Serviço excluído', r.archived ? 'warn' : 'ok'); reload(); } : null });
  $('#newBtn') && ($('#newBtn').onclick = () => open());
  const cats = ['Todos', ...new Set(list.map((s) => s.category || 'Outros'))]; let cur = 'Todos';
  const draw = () => {
    const rows = list.filter((s) => cur === 'Todos' || s.category === cur);
    $('#grid', el).innerHTML = rows.length ? rows.map((s) => `<div class="card" style="padding:0;overflow:hidden;${s.active ? '' : 'opacity:.55'}">
      <div style="aspect-ratio:16/9;background:var(--nude);overflow:hidden"><img src="${esc(s.photo || '')}" alt="" style="width:100%;height:100%;object-fit:cover" onerror="this.style.display='none'"></div>
      <div style="padding:1.1rem 1.2rem"><div class="flex between"><span class="tag">${esc(s.category || '')}</span><span class="flex">${s.featured ? `<span class="badge plain b-gold">${icon('star')} Destaque</span>` : ''}${s.active ? '' : '<span class="badge s-faltou">Inativo</span>'}</span></div>
      <h3 style="margin:.5rem 0 .2rem;font-size:1.4rem">${esc(s.name)}</h3><p class="small muted" style="min-height:2.6em">${esc(s.short || '')}</p>
      <div class="flex between mt"><span class="flex muted small">${icon('clock')} ${fdur(s.duration)}</span><b style="font-family:var(--serif);font-size:1.5rem;color:var(--brown);font-weight:500">${brl(s.price)}</b></div>
      ${w ? `<div class="flex mt"><button class="btn btn-ghost btn-sm grow" data-edit="${s.id}">${icon('edit')} Editar</button><button class="btn btn-ghost btn-sm" data-tog="${s.id}">${s.active ? 'Desativar' : 'Ativar'}</button></div>` : ''}</div></div>`).join('') : emptyState('sparkle', 'Nenhum serviço nesta categoria');
    $$('[data-edit]', el).forEach((b) => b.onclick = () => open(list.find((s) => s.id === +b.dataset.edit)));
    $$('[data-tog]', el).forEach((b) => b.onclick = async () => { const s = list.find((x) => x.id === +b.dataset.tog); try { await rest.update('services', s.id, { active: s.active ? 0 : 1 }); toast(s.active ? 'Serviço desativado' : 'Serviço ativado'); reload(); } catch (e) { toast(e.message, 'err'); } });
  };
  $('#cats', el).innerHTML = cats.map((c) => `<button class="chip ${c === cur ? 'active' : ''}" data-c="${esc(c)}">${esc(c)}</button>`).join('');
  $$('[data-c]', el).forEach((b) => b.onclick = () => { cur = b.dataset.c; $$('[data-c]', el).forEach((x) => x.classList.toggle('active', x === b)); draw(); });
  draw();
}
