import { S, $, $$, esc, api, rest, icon, toast, modal, openForm, confirmDialog, pageHead, emptyState, dataTable, rowActions, tabs, kpi,
  brl, num, pct, fdate, today, addDays, parseD, ymd, fmonth, can, cap, lineChart, barChart } from '../core.js';

const FORMATS = { post: 'Post', story: 'Story', reel: 'Reels', campanha: 'Campanha' };
const PSTATUS = { rascunho: ['Rascunho', 's-faltou'], agendado: ['Agendado', 's-pendente'], publicado: ['Publicado', 's-confirmado'] };
const MEDIA_CATS = ['Antes e depois', 'Fotos do espaço', 'Vídeos', 'Artes promocionais', 'Identidade visual', 'Materiais de divulgação'];
const st = { tab: 'calendario', month: today().slice(0, 7), calView: 'month', weekStart: null };

export async function render(el) {
  el.innerHTML = `${pageHead('Marketing & Social', 'Central de conteúdo, campanhas e indicadores das redes sociais', can('marketing', 'w') ? `<button class="btn btn-primary" id="newPost">${icon('plus')} Nova publicação</button>` : '')}
    <div class="tabs" id="tabs"></div><div id="tb"></div>`;
  tabs($('#tabs', el), [
    { id: 'calendario', label: 'Calendário editorial', icon: 'calendar' }, { id: 'conteudos', label: 'Conteúdos', icon: 'layers' },
    { id: 'biblioteca', label: 'Biblioteca', icon: 'image' }, { id: 'ideias', label: 'Ideias', icon: 'lightbulb' },
    { id: 'campanhas', label: 'Campanhas', icon: 'target' }, { id: 'indicadores', label: 'Indicadores', icon: 'trend' }, { id: 'integracoes', label: 'Integrações', icon: 'link' }
  ], st.tab, (t) => { st.tab = t; draw(el); });
  $('#newPost') && ($('#newPost').onclick = () => openPost({}, () => draw(el)));
  await draw(el);
}

async function draw(el) {
  const tb = $('#tb', el); tb.innerHTML = '<div class="skel" style="height:380px"></div>';
  const reload = () => draw(el);
  try { await ({ calendario, conteudos, biblioteca, ideias, campanhas, indicadores, integracoes })[st.tab](tb, reload); }
  catch (e) { tb.innerHTML = emptyState('alert', 'Erro ao carregar', e.message); }
}

// ---------- publicação ----------
export async function openPost(p, reload) {
  const [campaigns, media] = await Promise.all([rest.list('campaigns'), rest.list('media')]);
  const m = openForm({
    title: p.id ? 'Editar publicação' : 'Nova publicação', size: 'lg', values: { format: 'post', status: 'rascunho', date: today(), time: '18:00', ...p },
    fields: [
      { name: 'title', label: 'Título interno', required: true, full: true, placeholder: 'Ex.: Antes e depois — volume russo' },
      { name: 'format', label: 'Formato', type: 'select', placeholder: false, options: Object.entries(FORMATS).map(([value, label]) => ({ value, label })) },
      { name: 'status', label: 'Status', type: 'select', placeholder: false, options: Object.entries(PSTATUS).map(([value, [label]]) => ({ value, label })) },
      { name: 'date', label: 'Data de publicação', type: 'date', required: true }, { name: 'time', label: 'Horário', type: 'time' },
      { name: 'campaign_id', label: 'Campanha', type: 'select', numeric: true, options: campaigns.map((c) => ({ value: c.id, label: c.name })) },
      { name: 'media_url', label: 'Imagem ou vídeo', type: 'file', accept: 'image/*,video/*', allowUrl: true },
      { name: 'pick', type: 'html', full: true, html: media.length ? `<details><summary class="small" style="cursor:pointer;color:var(--rosegold)">Escolher da biblioteca (${media.length})</summary><div class="media-grid mt" style="grid-template-columns:repeat(auto-fill,minmax(90px,1fr))">${media.map((x) => `<button type="button" class="media-item" data-pick="${esc(x.url)}" style="cursor:pointer;padding:0"><div class="th">${x.kind === 'video' ? icon('video') : `<img src="${esc(x.url)}" alt="">`}</div></button>`).join('')}</div></details>` : '' },
      { name: 'caption', label: 'Legenda', type: 'textarea', rows: 5, hint: 'Instagram permite até 2.200 caracteres' },
      { name: 'hashtags', label: 'Hashtags', full: true, placeholder: '#cilios #lashdesigner #sobrancelhas' }
    ],
    onSubmit: async (d) => { const r = { ...d }; delete r.pick; if (d.caption && d.caption.length > 2200) throw new Error('A legenda passa de 2.200 caracteres'); p.id ? await rest.update('posts', p.id, r) : await rest.create('posts', r); toast(r.status === 'rascunho' ? 'Rascunho salvo' : 'Publicação salva'); reload(); },
    onDelete: p.id ? async () => { await rest.remove('posts', p.id); toast('Publicação excluída'); reload(); } : null
  });
  $$('[data-pick]', m.body).forEach((b) => b.onclick = () => { const box = $('[data-file]', m.body); box.dataset.value = b.dataset.pick; box.innerHTML = `<img src="${esc(b.dataset.pick)}" alt=""><div class="small">Da biblioteca</div><input type="file" hidden accept="image/*,video/*">`; const u = $('[data-file-url]', m.body); if (u) u.value = ''; });
  const cap = $('[name=caption]', m.body); const hint = cap.parentElement.querySelector('.hint');
  cap.oninput = () => (hint.textContent = `${cap.value.length} / 2.200 caracteres`); cap.oninput();
  const hs = $('[name=hashtags]', m.body);
  hs.insertAdjacentHTML('afterend', `<div class="chips mt" style="margin-top:.4rem">${['#cilios', '#extensaodecilios', '#lashlifting', '#sobrancelhas', '#browlamination', '#lashdesigner', '#volumerusso', '#belezanatural'].map((h) => `<button type="button" class="chip" data-h="${h}">${h}</button>`).join('')}</div>`);
  $$('[data-h]', m.body).forEach((b) => b.onclick = () => { if (!hs.value.includes(b.dataset.h)) hs.value = (hs.value + ' ' + b.dataset.h).trim(); });
}

const postChip = (p) => `<div class="post-card" data-post="${p.id}" style="padding:.35rem .5rem;gap:.4rem;margin-top:.25rem;border-radius:8px"><span class="fmt fmt-${p.format}" style="font-size:.6rem">${FORMATS[p.format]}</span><span class="small" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;${p.status === 'publicado' ? 'opacity:.6' : ''}">${esc(p.title)}</span></div>`;

async function calendario(tb, reload) {
  const [y, mo] = st.month.split('-').map(Number);
  const first = new Date(y, mo - 1, 1); const last = new Date(y, mo, 0);
  let from, to;
  if (st.calView === 'week') { from = st.weekStart || addDays(today(), -((parseD(today()).getDay() + 6) % 7)); st.weekStart = from; to = addDays(from, 6); }
  else { from = addDays(ymd(first), -((first.getDay() + 6) % 7)); to = addDays(ymd(last), (7 - last.getDay()) % 7); }
  const posts = await rest.list('posts', { from, to });
  const w = can('marketing', 'w');
  const counts = Object.keys(FORMATS).map((f) => `<span class="fmt fmt-${f}">${FORMATS[f]} · ${posts.filter((p) => p.format === f).length}</span>`).join(' ');
  tb.innerHTML = `<div class="card"><div class="cal-toolbar"><div class="flex"><button class="icon-btn" data-nav="-1">${icon('chevL')}</button><button class="btn btn-ghost btn-sm" data-nav="0">Hoje</button><button class="icon-btn" data-nav="1">${icon('chevR')}</button>
    <h2 style="margin-left:.5rem">${st.calView === 'week' ? `${fdate(from).slice(0, 5)} – ${fdate(to)}` : cap(first.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }))}</h2></div>
    <div class="flex wrap">${counts}<div class="btn-group"><button data-cv="week" class="${st.calView === 'week' ? 'active' : ''}">Semanal</button><button data-cv="month" class="${st.calView === 'month' ? 'active' : ''}">Mensal</button></div></div></div>
    <div class="month-grid">${['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((d) => `<div class="dow">${d}</div>`).join('')}
    ${(() => { let h = ''; for (let d = from; d <= to; d = addDays(d, 1)) { const ps = posts.filter((p) => p.date === d); h += `<div class="mcell ${st.calView === 'month' && parseD(d).getMonth() !== mo - 1 ? 'out' : ''} ${d === today() ? 'today' : ''}" data-day="${d}" style="${st.calView === 'week' ? 'min-height:320px' : ''}"><div class="dn"><span>${parseD(d).getDate()}</span></div>${ps.map(postChip).join('')}</div>`; } return h; })()}</div>
    <p class="small muted mt">Clique em um dia para planejar uma publicação. Clique em uma publicação para editar.</p></div>`;
  $$('[data-nav]', tb).forEach((b) => b.onclick = () => {
    const n = +b.dataset.nav;
    if (st.calView === 'week') st.weekStart = n ? addDays(st.weekStart, 7 * n) : null;
    else { if (!n) st.month = today().slice(0, 7); else { const d = new Date(y, mo - 1 + n, 1); st.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; } }
    reload();
  });
  $$('[data-cv]', tb).forEach((b) => b.onclick = () => { st.calView = b.dataset.cv; reload(); });
  $$('[data-day]', tb).forEach((c) => c.onclick = (e) => { if (e.target.closest('[data-post]')) return; if (w) openPost({ date: c.dataset.day }, reload); });
  $$('[data-post]', tb).forEach((c) => c.onclick = () => { const p = posts.find((x) => x.id === +c.dataset.post); w ? openPost(p, reload) : null; });
}

async function conteudos(tb, reload) {
  const posts = await rest.list('posts');
  const w = can('marketing', 'w');
  tb.innerHTML = `<div class="kpis">${kpi('layers', 'Total de conteúdos', posts.length)}${kpi('edit', 'Rascunhos', posts.filter((p) => p.status === 'rascunho').length)}${kpi('clock', 'Agendados', posts.filter((p) => p.status === 'agendado').length)}${kpi('check', 'Publicados', posts.filter((p) => p.status === 'publicado').length)}</div>
    <div class="card"><div class="toolbar"><div class="search">${icon('search')}<input class="input" id="q" placeholder="Buscar conteúdo"></div>
    <div class="chips" id="sf">${[['', 'Todos'], ...Object.entries(PSTATUS).map(([k, [l]]) => [k, l])].map(([k, l]) => `<button class="chip ${!k ? 'active' : ''}" data-s="${k}">${l}</button>`).join('')}</div>
    <select class="input" id="ff" style="width:auto"><option value="">Todos os formatos</option>${Object.entries(FORMATS).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div><div id="pt"></div></div>`;
  const t = dataTable($('#pt', tb), {
    rows: posts.slice().reverse(), onRow: w ? (p) => openPost(p, reload) : null, empty: 'Nenhum conteúdo',
    columns: [
      { key: 'title', label: 'Conteúdo', render: (p) => `<div class="flex">${p.media_url ? (/\.(mp4|webm|mov)$/i.test(p.media_url) ? `<span class="avatar">${icon('video')}</span>` : `<img src="${esc(p.media_url)}" alt="" style="width:44px;height:44px;border-radius:10px;object-fit:cover">`) : `<span class="avatar">${icon('image')}</span>`}<div><b style="font-weight:500">${esc(p.title)}</b><div class="small muted">${esc((p.caption || '').slice(0, 60))}</div></div></div>` },
      { key: 'format', label: 'Formato', render: (p) => `<span class="fmt fmt-${p.format}">${FORMATS[p.format]}</span>` },
      { key: 'date', label: 'Publicação', render: (p) => `${fdate(p.date)} <span class="muted">${p.time || ''}</span>` },
      { key: 'status', label: 'Status', render: (p) => `<span class="badge ${PSTATUS[p.status][1]}">${PSTATUS[p.status][0]}</span>` },
      { key: '', label: '', cls: 'right', render: (p) => (w ? rowActions([...(p.status !== 'publicado' ? [['pub', 'check', 'Marcar como publicado']] : []), ['copy', 'copy', 'Copiar legenda'], ['dup', 'layers', 'Duplicar']]) : rowActions([['copy', 'copy', 'Copiar legenda']])), actions: {
        pub: async (p) => { try { await rest.update('posts', p.id, { status: 'publicado' }); toast('Marcado como publicado'); reload(); } catch (e) { toast(e.message, 'err'); } },
        copy: async (p) => { try { await navigator.clipboard.writeText(`${p.caption || ''}\n\n${p.hashtags || ''}`.trim()); toast('Legenda copiada'); } catch { toast('Não foi possível copiar', 'err'); } },
        dup: async (p) => { const { id, created_at, ...rest2 } = p; try { await rest.create('posts', { ...rest2, title: p.title + ' (cópia)', status: 'rascunho' }); toast('Publicação duplicada como rascunho'); reload(); } catch (e) { toast(e.message, 'err'); } } } }
    ]
  });
  let sf = '';
  const apply = () => { const q = $('#q', tb).value.toLowerCase(); const ff = $('#ff', tb).value; t.update(posts.slice().reverse().filter((p) => (!sf || p.status === sf) && (!ff || p.format === ff) && (!q || `${p.title} ${p.caption} ${p.hashtags}`.toLowerCase().includes(q)))); };
  $('#q', tb).oninput = apply; $('#ff', tb).onchange = apply;
  $$('[data-s]', tb).forEach((b) => b.onclick = () => { sf = b.dataset.s; $$('[data-s]', tb).forEach((x) => x.classList.toggle('active', x === b)); apply(); });
}

async function biblioteca(tb, reload) {
  const media = await rest.list('media');
  const w = can('marketing', 'w');
  let cat = '';
  tb.innerHTML = `<div class="card"><div class="toolbar"><div class="chips" id="mc">${['', ...MEDIA_CATS].map((c) => `<button class="chip ${c === cat ? 'active' : ''}" data-c="${esc(c)}">${c || 'Todos'} (${c ? media.filter((m) => m.category === c).length : media.length})</button>`).join('')}</div><div class="grow"></div>
    ${w ? `<label class="btn btn-primary btn-sm" style="cursor:pointer">${icon('upload')} Enviar arquivos<input type="file" id="up" multiple accept="image/*,video/*" hidden></label>` : ''}</div>
    <div class="media-grid" id="mg"></div></div>`;
  const drawGrid = () => {
    const list = media.filter((m) => !cat || m.category === cat);
    $('#mg', tb).innerHTML = list.length ? list.map((m) => `<div class="media-item"><div class="th">${m.kind === 'video' ? `<video src="${esc(m.url)}" muted preload="metadata"></video>` : `<img src="${esc(m.url)}" alt="${esc(m.name)}" loading="lazy">`}</div>
      <div class="cap"><b>${esc(m.name)}</b><span class="muted">${esc(m.category || '')}</span></div>
      <div class="ops"><button class="icon-btn sm" data-open="${m.id}" title="Abrir">${icon('eye')}</button>${w ? `<button class="icon-btn sm" data-use="${m.id}" title="Usar em publicação">${icon('plus')}</button><button class="icon-btn sm" data-edit="${m.id}" title="Editar">${icon('edit')}</button><button class="icon-btn sm" data-del="${m.id}" title="Excluir">${icon('trash')}</button>` : ''}</div></div>`).join('') : `<div style="grid-column:1/-1">${emptyState('image', 'Nenhum arquivo nesta categoria', 'Envie fotos de antes e depois, vídeos, artes e materiais de divulgação.')}</div>`;
    const find = (id) => media.find((m) => m.id === +id);
    $$('[data-open]', tb).forEach((b) => b.onclick = () => window.open(find(b.dataset.open).url, '_blank'));
    $$('[data-use]', tb).forEach((b) => b.onclick = () => { const m = find(b.dataset.use); openPost({ title: m.name, media_url: m.url }, reload); });
    $$('[data-edit]', tb).forEach((b) => b.onclick = () => { const m = find(b.dataset.edit); openForm({ title: 'Editar arquivo', values: m, fields: [{ name: 'name', label: 'Nome', required: true, full: true }, { name: 'category', label: 'Categoria', type: 'select', options: MEDIA_CATS }, { name: 'tags', label: 'Palavras-chave', full: true }], onSubmit: async (d) => { await rest.update('media', m.id, d); toast('Arquivo atualizado'); reload(); } }); });
    $$('[data-del]', tb).forEach((b) => b.onclick = async () => { if (await confirmDialog('Excluir este arquivo da biblioteca?', { danger: true, ok: 'Excluir' })) { await rest.remove('media', +b.dataset.del); toast('Arquivo excluído'); reload(); } });
  };
  $$('[data-c]', tb).forEach((b) => b.onclick = () => { cat = b.dataset.c; $$('[data-c]', tb).forEach((x) => x.classList.toggle('active', x === b)); drawGrid(); });
  drawGrid();
  $('#up', tb) && ($('#up', tb).onchange = async (e) => {
    const files = [...e.target.files]; if (!files.length) return;
    const category = await new Promise((res) => { const m = modal({ title: 'Categoria dos arquivos', size: 'sm', body: `<select class="input" id="upc">${MEDIA_CATS.map((c) => `<option ${c === cat ? 'selected' : ''}>${c}</option>`).join('')}</select>`, onClose: () => res(null), footer: [{ label: 'Enviar', cls: 'btn-primary', onClick: ({ el }) => { const v = $('#upc', el).value; res(v); el.remove(); } }] }); });
    if (!category) return;
    let ok = 0;
    for (const f of files) {
      if (f.size > 12 * 1024 * 1024) { toast(`${f.name}: maior que 12 MB`, 'err'); continue; }
      const url = await new Promise((r) => { const rd = new FileReader(); rd.onload = () => r(rd.result); rd.readAsDataURL(f); });
      try { await rest.create('media', { name: f.name.replace(/\.\w+$/, ''), category: f.type.startsWith('video') && category === 'Antes e depois' ? 'Vídeos' : category, kind: f.type.startsWith('video') ? 'video' : 'imagem', url }); ok++; }
      catch (er) { toast(`${f.name}: ${er.message}`, 'err'); }
    }
    if (ok) toast(`${ok} arquivo(s) enviado(s)`); reload();
  });
}

async function ideias(tb, reload) {
  const ideas = await rest.list('ideas');
  const w = can('marketing', 'w');
  const cats = [...new Set(ideas.map((i) => i.category).filter(Boolean))]; let cat = '';
  const seasonal = seasonalIdeas();
  tb.innerHTML = `<div class="notice mb">${icon('lightbulb')}<div><b style="font-weight:500">Próximas datas sazonais</b><div class="small">${seasonal.map((s) => `${s.date} — ${s.name}: ${s.tip}`).join(' · ')}</div></div></div>
    <div class="card"><div class="toolbar"><div class="chips" id="ic">${['', ...cats].map((c) => `<button class="chip ${c === cat ? 'active' : ''}" data-c="${esc(c)}">${c || 'Todas'}</button>`).join('')}</div><div class="grow"></div>${w ? `<button class="btn btn-primary btn-sm" id="newIdea">${icon('plus')} Nova ideia</button>` : ''}</div>
    <div class="grid g3" id="ig"></div></div>`;
  const fields = [{ name: 'title', label: 'Ideia', required: true, full: true }, { name: 'format', label: 'Formato', type: 'select', options: Object.entries(FORMATS).map(([value, label]) => ({ value, label })) }, { name: 'category', label: 'Categoria', type: 'select', options: ['Educativo', 'Dicas de cuidados', 'Resultados', 'Institucional', 'Engajamento', 'Campanha sazonal', 'Bastidores'] }, { name: 'description', label: 'Descrição / roteiro', type: 'textarea' }];
  const open = (i = {}) => openForm({ title: i.id ? 'Editar ideia' : 'Nova ideia', fields, values: i, onSubmit: async (d) => { i.id ? await rest.update('ideas', i.id, d) : await rest.create('ideas', d); toast('Ideia salva'); reload(); }, onDelete: i.id ? async () => { await rest.remove('ideas', i.id); toast('Ideia excluída'); reload(); } : null });
  const drawIdeas = () => {
    const list = ideas.filter((i) => !cat || i.category === cat);
    $('#ig', tb).innerHTML = list.map((i) => `<div class="idea ${i.used ? 'used' : ''}"><div class="flex between"><span class="fmt fmt-${i.format || 'post'}">${FORMATS[i.format] || 'Post'}</span><span class="small muted">${esc(i.category || '')}</span></div><b style="font-weight:500;font-size:1.02rem">${esc(i.title)}</b><p class="small muted grow">${esc(i.description || '')}</p>
      ${w ? `<div class="flex"><button class="btn btn-gold btn-sm grow" data-use="${i.id}">${icon('sparkle')} ${i.used ? 'Usar novamente' : 'Transformar em post'}</button><button class="icon-btn sm" data-edit="${i.id}">${icon('edit')}</button></div>` : ''}</div>`).join('') || `<div style="grid-column:1/-1">${emptyState('lightbulb', 'Nenhuma ideia')}</div>`;
    $$('[data-use]', tb).forEach((b) => b.onclick = async () => { const i = ideas.find((x) => x.id === +b.dataset.use); await rest.update('ideas', i.id, { used: 1 }); openPost({ title: i.title, format: i.format || 'post', caption: i.description || '', date: addDays(today(), 2) }, reload); });
    $$('[data-edit]', tb).forEach((b) => b.onclick = () => open(ideas.find((x) => x.id === +b.dataset.edit)));
  };
  $$('[data-c]', tb).forEach((b) => b.onclick = () => { cat = b.dataset.c; $$('[data-c]', tb).forEach((x) => x.classList.toggle('active', x === b)); drawIdeas(); });
  $('#newIdea', tb) && ($('#newIdea', tb).onclick = () => open());
  drawIdeas();
}
function seasonalIdeas() {
  const y = new Date().getFullYear(); const list = [[`${y}-01-15`, 'Verão', 'lash lifting para praia e piscina'], [`${y}-02-14`, 'Carnaval', 'cílios resistentes e glitter'], [`${y}-03-08`, 'Dia da Mulher', 'campanha de autocuidado'], [`${y}-05-10`, 'Dia das Mães', 'vale-presente e pacotes'], [`${y}-06-12`, 'Dia dos Namorados', 'olhar marcante para o date'], [`${y}-09-15`, 'Dia do Cliente', 'mimos e fidelidade'], [`${y}-11-27`, 'Black Friday', 'pacotes de manutenção'], [`${y}-12-20`, 'Festas de fim de ano', 'agenda especial e brilho'], [`${y + 1}-01-15`, 'Verão', 'lash lifting para praia e piscina'], [`${y + 1}-02-14`, 'Carnaval', 'cílios resistentes e glitter']];
  return list.filter(([d]) => d >= addDays(today(), -5)).slice(0, 3).map(([d, name, tip]) => ({ date: fdate(d).slice(0, 5), name, tip }));
}

async function campanhas(tb, reload) {
  const rows = await rest.list('campaigns');
  const w = can('marketing', 'w');
  const tot = rows.reduce((a, c) => ({ spent: a.spent + (c.spent || 0), leads: a.leads + (c.leads || 0), bookings: a.bookings + (c.bookings || 0) }), { spent: 0, leads: 0, bookings: 0 });
  tb.innerHTML = `<div class="kpis">${kpi('target', 'Campanhas ativas', rows.filter((c) => c.status === 'ativa').length)}${kpi('wallet', 'Investido (total)', brl(tot.spent))}${kpi('users', 'Leads', num(tot.leads))}${kpi('calendar', 'Agendamentos gerados', num(tot.bookings), `custo por agendamento ${brl(tot.bookings ? tot.spent / tot.bookings : 0)}`)}</div>
    <div class="card">${w ? `<div class="toolbar"><button class="btn btn-primary btn-sm" id="newC">${icon('plus')} Nova campanha</button></div>` : ''}<div id="ct"></div></div>`;
  const fields = [
    { name: 'name', label: 'Nome da campanha', required: true, full: true }, { name: 'objective', label: 'Objetivo', full: true },
    { name: 'start_date', label: 'Início', type: 'date' }, { name: 'end_date', label: 'Fim', type: 'date' },
    { name: 'audience', label: 'Público-alvo', full: true }, { name: 'budget', label: 'Orçamento (R$)', type: 'money' }, { name: 'spent', label: 'Investido (R$)', type: 'money' },
    { name: 'leads', label: 'Leads / contatos', type: 'number', min: 0 }, { name: 'bookings', label: 'Agendamentos gerados', type: 'number', min: 0 },
    { name: 'status', label: 'Status', type: 'select', placeholder: false, options: [{ value: 'planejada', label: 'Planejada' }, { value: 'ativa', label: 'Ativa' }, { value: 'pausada', label: 'Pausada' }, { value: 'concluida', label: 'Concluída' }] },
    { name: 'results', label: 'Resultados e aprendizados', type: 'textarea' }
  ];
  const open = (c = { status: 'planejada' }) => openForm({ title: c.id ? 'Editar campanha' : 'Nova campanha', fields, values: c, size: 'lg', onSubmit: async (d) => { c.id ? await rest.update('campaigns', c.id, d) : await rest.create('campaigns', d); toast('Campanha salva'); reload(); }, onDelete: c.id ? async () => { await rest.remove('campaigns', c.id); toast('Campanha excluída'); reload(); } : null });
  $('#newC', tb) && ($('#newC', tb).onclick = () => open());
  const SC = { planejada: 's-faltou', ativa: 's-confirmado', pausada: 's-pendente', concluida: 's-concluido' };
  dataTable($('#ct', tb), { rows, onRow: w ? open : null, empty: 'Nenhuma campanha', columns: [
    { key: 'name', label: 'Campanha', render: (c) => `<b style="font-weight:500">${esc(c.name)}</b><div class="small muted">${esc(c.objective || '')}</div>` },
    { key: 'start_date', label: 'Período', render: (c) => `${fdate(c.start_date)} – ${fdate(c.end_date)}` },
    { key: 'audience', label: 'Público', render: (c) => `<span class="small">${esc(c.audience || '—')}</span>` },
    { key: 'budget', label: 'Orçamento', render: (c) => `${brl(c.spent)} <span class="muted small">/ ${brl(c.budget)}</span><div class="progress" style="width:110px;margin-top:.3rem"><div style="width:${Math.min(100, (c.spent / Math.max(1, c.budget)) * 100)}%"></div></div>` },
    { key: 'bookings', label: 'Resultados', render: (c) => `${c.leads || 0} leads · ${c.bookings || 0} agend.` },
    { key: 'status', label: 'Status', render: (c) => `<span class="badge ${SC[c.status] || ''}">${esc(c.status)}</span>` }
  ] });
}

async function indicadores(tb, reload) {
  const [rows, siteAppts, integ] = await Promise.all([rest.list('social_metrics'), rest.list('appointments', { from: addDays(today(), -180), to: today() }), api('/integrations')]);
  const w = can('marketing', 'w');
  const last = rows[rows.length - 1] || {}; const prev = rows[rows.length - 2] || {};
  const months = []; const d = new Date(); for (let i = 5; i >= 0; i--) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); months.push(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`); }
  const siteByMonth = months.map((m) => siteAppts.filter((a) => a.source === 'site' && a.created_at.slice(0, 7) === m).length);
  tb.innerHTML = `<div class="notice ${integ.instagram.connected ? '' : 'warn'} mb">${icon(integ.instagram.connected ? 'check' : 'info')}<span>${integ.instagram.connected ? 'Instagram conectado — use “Sincronizar” em Integrações para importar seguidores.' : 'Instagram não conectado. Os indicadores abaixo são <b>registros manuais</b> (copie do Instagram Insights/Meta Business Suite). “Agendamentos via site” é medido automaticamente pelo sistema.'}</span></div>
    <div class="kpis">
      ${kpi('users', 'Seguidores', num(last.followers), last.followers && prev.followers ? `<span class="up">+${num(last.followers - prev.followers)}</span> no mês` : '')}
      ${kpi('eye', 'Alcance (mês)', num(last.reach))}${kpi('heart', 'Engajamento', pct(last.engagement || 0))}
      ${kpi('star', 'Curtidas', num(last.likes))}${kpi('message', 'Comentários', num(last.comments))}
      ${kpi('whatsapp', 'Cliques no WhatsApp', num(last.whatsapp_clicks))}${kpi('calendar', 'Conversões em agendamentos', num(last.conversions))}
      ${kpi('sparkle', 'Agendamentos via site (mês)', num(siteByMonth[5]), 'medido automaticamente', 'dark')}
    </div>
    <div class="grid g2"><div class="card"><div class="card-h"><h3>Crescimento de seguidores</h3></div><div id="g1"></div></div><div class="card"><div class="card-h"><h3>Alcance e engajamento</h3></div><div id="g2"></div></div></div>
    <div class="grid g2 mt"><div class="card"><div class="card-h"><h3>Funil: WhatsApp → agendamentos</h3></div><div id="g3"></div></div><div class="card"><div class="card-h"><h3>Agendamentos online (site)</h3><span class="small muted">dados reais do sistema</span></div><div id="g4"></div></div></div>
    <div class="card mt"><div class="card-h"><h3>Registros mensais</h3>${w ? `<button class="btn btn-primary btn-sm" id="newM">${icon('plus')} Registrar mês</button>` : ''}</div><div id="mt"></div></div>`;
  const lbl = rows.map((r) => fmonth(r.period));
  if (rows.length) {
    lineChart($('#g1', tb), { labels: lbl, series: [{ name: 'Seguidores', color: '#C69A8A', values: rows.map((r) => r.followers) }] });
    barChart($('#g2', tb), { labels: lbl, series: [{ name: 'Alcance', color: '#D9B3A3', values: rows.map((r) => r.reach) }, { name: 'Curtidas', color: '#59443D', values: rows.map((r) => r.likes) }] });
    barChart($('#g3', tb), { labels: lbl, series: [{ name: 'Cliques no WhatsApp', color: '#C69A8A', values: rows.map((r) => r.whatsapp_clicks) }, { name: 'Conversões', color: '#5E9C76', values: rows.map((r) => r.conversions) }] });
  } else ['#g1', '#g2', '#g3'].forEach((s) => ($(s, tb).innerHTML = emptyState('chart', 'Sem registros')));
  barChart($('#g4', tb), { labels: months.map(fmonth), series: [{ name: 'Agendamentos pelo site', color: '#8E6F64', values: siteByMonth }] });
  const fields = [{ name: 'period', label: 'Mês (AAAA-MM)', type: 'month', required: true }, { name: 'followers', label: 'Seguidores', type: 'number', min: 0 }, { name: 'reach', label: 'Alcance', type: 'number', min: 0 }, { name: 'engagement', label: 'Engajamento (%)', type: 'number', step: 0.1, min: 0 }, { name: 'likes', label: 'Curtidas', type: 'number', min: 0 }, { name: 'comments', label: 'Comentários', type: 'number', min: 0 }, { name: 'whatsapp_clicks', label: 'Cliques no WhatsApp', type: 'number', min: 0 }, { name: 'conversions', label: 'Conversões em agendamentos', type: 'number', min: 0 }];
  const open = (r = { period: today().slice(0, 7) }) => openForm({ title: r.id ? 'Editar registro' : 'Registrar indicadores do mês', fields, values: r, onSubmit: async (dd) => { dd.source = 'manual'; r.id ? await rest.update('social_metrics', r.id, dd) : await rest.create('social_metrics', dd); toast('Indicadores salvos'); reload(); }, onDelete: r.id ? async () => { await rest.remove('social_metrics', r.id); reload(); } : null });
  $('#newM', tb) && ($('#newM', tb).onclick = () => open());
  dataTable($('#mt', tb), { rows: rows.slice().reverse(), onRow: w ? open : null, empty: 'Nenhum registro', columns: [{ key: 'period', label: 'Mês', render: (r) => fmonth(r.period) + '/' + r.period.slice(0, 4) }, { key: 'followers', label: 'Seguidores', render: (r) => num(r.followers) }, { key: 'reach', label: 'Alcance', render: (r) => num(r.reach) }, { key: 'engagement', label: 'Engaj.', render: (r) => pct(r.engagement) }, { key: 'likes', label: 'Curtidas', render: (r) => num(r.likes) }, { key: 'comments', label: 'Coment.', render: (r) => num(r.comments) }, { key: 'whatsapp_clicks', label: 'WhatsApp', render: (r) => num(r.whatsapp_clicks) }, { key: 'conversions', label: 'Conversões', render: (r) => num(r.conversions) }, { key: 'source', label: 'Origem', render: (r) => `<span class="tag">${r.source === 'instagram' ? 'Instagram API' : 'Manual'}</span>` }] });
}

async function integracoes(tb, reload) {
  const s = await api('/integrations');
  const card = (k, ic, it, actions) => `<div class="card int-card"><div class="lg">${icon(ic)}</div><div class="grow"><div class="flex between"><h3>${esc(it.name)}</h3><span class="small"><span class="dot ${it.connected ? 'on' : 'off'}"></span>${it.connected ? 'Conectado' : 'Não conectado'}</span></div><p class="small muted" style="margin:.3rem 0 .8rem">${esc(it.message)}</p><div class="small mb">Modo atual: <b style="font-weight:500">${esc(it.mode)}</b></div><div class="flex wrap">${actions}</div></div></div>`;
  const cfg = can('configuracoes', 'w') ? `<a class="btn btn-ghost btn-sm" href="#/configuracoes?tab=integracoes">${icon('settings')} Configurar</a>` : '<span class="small muted">Apenas administradores podem configurar.</span>';
  tb.innerHTML = `<div class="notice mb">${icon('info')}<span>Arquitetura preparada para Instagram Graph API / Meta Business e WhatsApp Cloud API. Nenhuma conexão é simulada: sem credenciais, as ações informam que a integração não está configurada.</span></div>
    <div class="grid g2">
      ${card('instagram', 'instagram', s.instagram, `${cfg}<button class="btn btn-primary btn-sm" data-sync="instagram">${icon('refresh')} Sincronizar seguidores</button>`)}
      ${card('whatsapp', 'whatsapp', s.whatsapp, `${cfg}<button class="btn btn-ghost btn-sm" id="waTest">${icon('message')} Testar link</button>`)}
      ${card('payments', 'wallet', s.payments, cfg)}
      <div class="card int-card"><div class="lg">${icon('layers')}</div><div class="grow"><h3>Publicação automática</h3><p class="small muted" style="margin:.3rem 0 .8rem">Quando a conta Meta Business estiver conectada e aprovada para <i>content publishing</i>, publicações “Agendadas” poderão ser enviadas automaticamente. Até lá, marque como publicado após postar.</p><button class="btn btn-ghost btn-sm" data-sync="publish">${icon('upload')} Testar publicação</button></div></div>
    </div>`;
  $$('[data-sync]', tb).forEach((b) => b.onclick = async () => {
    b.disabled = true;
    try { const r = await api(`/integrations/instagram/${b.dataset.sync === 'publish' ? 'publish' : 'sync'}`, { method: 'POST', body: {} }); toast(`Sincronizado: ${num(r.followers)} seguidores (@${r.username})`); reload(); }
    catch (e) { toast(e.message, 'warn'); } finally { b.disabled = false; }
  });
  $('#waTest', tb).onclick = async () => { try { const r = await api('/integrations/whatsapp/link', { method: 'POST', body: { text: 'Teste de integração do painel ✨' } }); window.open(r.url, '_blank'); } catch (e) { toast(e.message, 'err'); } };
}
