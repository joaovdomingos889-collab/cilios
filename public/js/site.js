import { icon, waIcon } from './icons.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dur = (m) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}` : `${m} min`);
const DOW = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const fmtDate = (s) => new Date(s + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
const img = (src, alt = '', cls = '') => `<img src="${esc(src)}" alt="${esc(alt)}" class="${cls}" loading="lazy" onerror="this.onerror=null;this.removeAttribute('src');this.classList.add('fallback')">`;

async function api(path, opts = {}) {
  const r = await fetch('/api' + path, { headers: { 'Content-Type': 'application/json' }, ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Não foi possível concluir. Tente novamente.');
  return j;
}
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 3200); }
const waLink = (text) => `https://wa.me/${INFO.clinic.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;

let INFO;
const solo = () => INFO.professionals.length === 1;

// ---------- layout ----------
function renderChrome() {
  const c = INFO.clinic;
  document.documentElement.style.setProperty('--rosegold', INFO.colors.rosegold);
  document.documentElement.style.setProperty('--brown', INFO.colors.brown);
  document.documentElement.style.setProperty('--nude', INFO.colors.nude);
  document.documentElement.style.setProperty('--rose', INFO.colors.rose);
  if (c.logo) $('#logo').innerHTML = `<img src="${esc(c.logo)}" alt="${esc(c.name)}">`;
  else $('#logo').innerHTML = `<b>${esc(c.name)}</b><small>${esc(c.tagline)}</small>`;
  $('#burger').innerHTML = icon('menu');
  $('#waFloat').innerHTML = waIcon;
  $('#waFloat').href = waLink(`Olá, ${c.name}! Gostaria de mais informações.`);
  $('#footer').innerHTML = `<div class="container">
    <div class="cols">
      <div><a class="logo" href="/" data-link><b>${esc(c.name)}</b><small>${esc(c.tagline)}</small></a>
        <p style="margin-top:1.2rem;max-width:34ch">${esc(c.slogan)}</p>
        <div class="social"><a href="https://instagram.com/${esc(c.instagram)}" target="_blank" rel="noopener" aria-label="Instagram">${icon('instagram')}</a><a href="${waLink('Olá!')}" target="_blank" rel="noopener" aria-label="WhatsApp">${icon('whatsapp')}</a><a href="mailto:${esc(c.email)}" aria-label="E-mail">${icon('mail')}</a></div></div>
      <div><h4>Navegação</h4><ul><li><a href="/servicos" data-link>Serviços</a></li><li><a href="/agendar" data-link>Agendamento online</a></li><li><a href="/sobre" data-link>Sobre a clínica</a></li><li><a href="/contato" data-link>Contato</a></li></ul></div>
      <div><h4>Contato</h4><ul><li>${esc(c.phone)}</li><li>${esc(c.email)}</li><li>@${esc(c.instagram)}</li><li>${esc(c.address)}<br>${esc(c.city)}</li></ul></div>
      <div><h4>Horários</h4><ul>${hoursRows(true)}</ul></div>
    </div>
    <div class="bottom"><span>© ${new Date().getFullYear()} ${esc(c.name)}. Todos os direitos reservados.</span><a href="/admin">Área administrativa</a></div></div>`;
}
function hoursRows(compact) {
  const h = INFO.hours; const today = new Date().getDay();
  const order = [1, 2, 3, 4, 5, 6, 0];
  if (compact) return order.map((d) => `<li>${DOW[d].slice(0, 3)}: ${h[d].open ? `${h[d].start} – ${h[d].end}` : 'Fechado'}</li>`).join('');
  return `<table class="hours">${order.map((d) => `<tr class="${d === today ? 'today' : ''}"><td>${DOW[d]}</td><td>${h[d].open ? `${h[d].start} – ${h[d].end}` : 'Fechado'}</td></tr>`).join('')}</table>`;
}

// ---------- componentes ----------
const serviceCard = (s) => `<article class="svc-card reveal">
  <div class="ph">${img(s.photo, s.name)}<span class="tag">${esc(s.category)}</span></div>
  <div class="body"><h3>${esc(s.name)}</h3><p>${esc(s.description || s.short)}</p>
    <div class="svc-meta"><div class="price"><small>a partir de</small>${brl(s.price)}</div><span class="dur">${icon('clock')} ${dur(s.duration)}</span></div>
    <div class="actions"><a class="btn btn-primary btn-sm" href="/agendar?servico=${s.id}" data-link>Agendar ${icon('arrow')}</a></div>
  </div></article>`;

const mapEmbed = () => `<iframe title="Mapa" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q=${encodeURIComponent(INFO.clinic.maps_query || INFO.clinic.address)}&output=embed"></iframe>`;

function baSlider(el) {
  const set = (x) => { const r = el.getBoundingClientRect(); const p = Math.max(0, Math.min(100, ((x - r.left) / r.width) * 100)); el.querySelector('.before').style.clipPath = `inset(0 ${100 - p}% 0 0)`; el.querySelector('.handle').style.left = p + '%'; };
  let drag = false;
  el.addEventListener('pointerdown', (e) => { drag = true; el.setPointerCapture(e.pointerId); set(e.clientX); });
  el.addEventListener('pointermove', (e) => drag && set(e.clientX));
  el.addEventListener('pointerup', () => (drag = false));
}

// ---------- páginas ----------
function pageHome() {
  const c = INFO.clinic; const feat = INFO.services.filter((s) => s.featured).slice(0, 6);
  const gallery = INFO.gallery.length ? INFO.gallery : [];
  return `
  <section class="hero"><div class="container">
    <div class="reveal">
      <span class="eyebrow">${esc(c.tagline)}</span>
      <h1>A arte de <em class="it">realçar</em> o seu olhar</h1>
      <p class="lead">${esc(c.slogan)} Extensão de cílios, lash lifting e design de sobrancelhas com técnica, delicadeza e materiais premium.</p>
      <div class="hero-actions"><a href="/agendar" data-link class="btn btn-primary">${icon('calendar')} Agendar horário</a><a href="/servicos" data-link class="btn btn-ghost">Ver procedimentos</a></div>
      <div class="hero-stats"><div><b>+3 mil</b><span>olhares transformados</span></div><div><b>${new Date().getFullYear() - (+c.founded || 2017)} anos</b><span>de experiência</span></div><div><b>100%</b><span>materiais hipoalergênicos</span></div></div>
    </div>
    <div class="hero-media reveal">
      <div class="img-main">${img('https://images.unsplash.com/photo-1487412947147-5cebf100ffc2?w=1100&q=80&auto=format&fit=crop', 'Olhar com extensão de cílios')}</div>
      <div class="img-small">${img('https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=500&q=80&auto=format&fit=crop', 'Pincéis em tons rosé')}</div>
      <div class="float-card"><span class="ic">${icon('sparkle')}</span><div><b>Agenda online</b><small>Confirme em menos de 1 minuto</small></div></div>
    </div>
  </div></section>

  <section class="section"><div class="container">
    <div class="section-head"><div><span class="eyebrow">Procedimentos</span><h2>Beleza feita <em class="it">sob medida</em></h2></div><a href="/servicos" data-link class="link-arrow">Todos os serviços ${icon('arrow')}</a></div>
    <div class="grid g3">${feat.map(serviceCard).join('')}</div>
  </div></section>

  <section class="section bg-rose"><div class="container">
    <div class="section-head center"><span class="eyebrow">Diferenciais</span><h2>Por que escolher o ${esc(c.name)}</h2></div>
    <div class="grid g4">
      ${[['eye', 'Mapeamento do olhar', 'Análise do formato dos olhos e do rosto para um resultado harmônico e exclusivo.'], ['shield', 'Biossegurança', 'Materiais esterilizados, descartáveis e protocolos rigorosos em cada atendimento.'], ['leaf', 'Produtos premium', 'Fios de seda, adesivos de alta performance e opções para pele sensível.'], ['heart', 'Experiência acolhedora', 'Ambiente calmo e reservado para você relaxar enquanto cuidamos de tudo.']]
        .map(([i, t, d]) => `<div class="feature reveal"><div class="ic">${icon(i)}</div><h3>${t}</h3><p>${d}</p></div>`).join('')}
    </div>
  </div></section>

  ${gallery.length ? `<section class="section"><div class="container">
    <div class="section-head"><div><span class="eyebrow">Resultados</span><h2>Antes &amp; <em class="it">depois</em></h2></div><p class="lead" style="max-width:40ch">Arraste para comparar. Cada resultado é planejado para valorizar a beleza natural.</p></div>
    <div class="grid g4">${gallery.slice(0, 4).map((g) => `<div class="reveal"><div class="ba">${img(g.url, g.name)}${img(g.url, g.name, 'before')}<div class="handle"></div><span class="lbl l">Antes</span><span class="lbl r">Depois</span></div><div class="ba-cap">${esc(g.name)}</div></div>`).join('')}</div>
    <p class="note">Imagens ilustrativas. As fotos são gerenciadas na Biblioteca de conteúdos do painel (categoria “Antes e depois”).</p>
  </div></section>` : ''}

  <section class="section bg-rose"><div class="container">
    <div class="section-head center"><span class="eyebrow">Depoimentos</span><h2>O que dizem nossas clientes</h2></div>
    <div class="grid g3">${INFO.testimonials.map((t) => `<div class="testi reveal"><div class="q">“</div><div class="stars">★★★★★</div><p>${esc(t.text)}</p><div class="who">${img(t.photo, t.name)}<div><b>${esc(t.name)}</b><small>${esc(t.service)}</small></div></div></div>`).join('')}</div>
  </div></section>

  <section class="section"><div class="container">
    <div class="section-head"><div><span class="eyebrow">Instagram</span><h2>@${esc(c.instagram)}</h2></div><a class="btn btn-ghost" target="_blank" rel="noopener" href="https://instagram.com/${esc(c.instagram)}">${icon('instagram')} Seguir no Instagram</a></div>
    <div class="insta">${['1519699047748-de8e457a634e', '1596462502278-27bfdc403348', '1531746020798-e6953c6e8e04', '1631214540553-ff044a3ff1d4', '1600948836101-f9ffda59d250', '1552693673-1bf958298935']
      .map((id) => `<a href="https://instagram.com/${esc(c.instagram)}" target="_blank" rel="noopener" class="reveal">${img(`https://images.unsplash.com/photo-${id}?w=400&h=400&fit=crop&q=80&auto=format`, 'Publicação do Instagram')}</a>`).join('')}</div>
  </div></section>

  <section class="section bg-rose"><div class="container loc">
    <div class="reveal"><span class="eyebrow">Visite-nos</span><h2>Onde estamos</h2>
      <div class="info-list">
        <div class="info-item"><span class="ic">${icon('pin')}</span><div><b>Endereço</b><span>${esc(c.address)}<br>${esc(c.city)} · ${esc(c.zip)}</span></div></div>
        <div class="info-item"><span class="ic">${icon('phone')}</span><div><b>Telefone &amp; WhatsApp</b><span>${esc(c.phone)}</span></div></div>
        <div class="info-item"><span class="ic">${icon('clock')}</span><div style="flex:1"><b>Horário de funcionamento</b>${hoursRows()}</div></div>
      </div></div>
    <div class="map reveal">${mapEmbed()}</div>
  </div></section>

  <section class="section"><div class="container"><div class="cta reveal"><div><span class="eyebrow">Agenda aberta</span><h2>Seu novo olhar começa com um clique.</h2></div><a href="/agendar" data-link class="btn btn-light">${icon('calendar')} Agendar horário</a></div></div></section>`;
}

function pageServices(params) {
  const cats = ['Todos', ...new Set(INFO.services.map((s) => s.category))];
  const cur = params.get('cat') || 'Todos';
  const list = INFO.services.filter((s) => cur === 'Todos' || s.category === cur);
  return `<section class="page-hero"><div class="container"><span class="eyebrow">Serviços</span><h1>Procedimentos</h1><p class="lead">Técnicas exclusivas para cílios e sobrancelhas, com acabamento impecável e foco na saúde dos seus fios.</p></div></section>
  <section class="section" style="padding-top:2rem"><div class="container">
    <div class="section-head"><div class="filters">${cats.map((c) => `<button class="chip ${c === cur ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div><span style="color:var(--muted)">${list.length} procedimento(s)</span></div>
    <div class="grid g3">${list.map(serviceCard).join('')}</div>
  </div></section>
  <section class="section bg-rose" style="padding:4rem 0"><div class="container" style="text-align:center"><h2>Dúvidas sobre qual técnica escolher?</h2><p class="lead" style="margin:1rem auto 2rem">Fale com nossa equipe pelo WhatsApp e receba uma indicação personalizada.</p><a class="btn btn-primary" target="_blank" rel="noopener" href="${waLink('Olá! Gostaria de ajuda para escolher um procedimento.')}">${icon('whatsapp')} Conversar no WhatsApp</a></div></section>`;
}
function bindServices() { $$('[data-cat]').forEach((b) => b.onclick = () => navigate(`/servicos${b.dataset.cat === 'Todos' ? '' : '?cat=' + encodeURIComponent(b.dataset.cat)}`)); }

function pageAbout() {
  const c = INFO.clinic;
  return `<section class="page-hero"><div class="container"><span class="eyebrow">Sobre a clínica</span><h1>Nossa <em class="it">história</em></h1><p class="lead">Técnica, sensibilidade e cuidado em cada detalhe desde ${esc(c.founded)}.</p></div></section>
  <section class="section"><div class="container split">
    <div class="imgs reveal">${img('https://images.unsplash.com/photo-1600948836101-f9ffda59d250?w=900&q=80&auto=format&fit=crop', 'Ambiente do estúdio')}${img('https://images.unsplash.com/photo-1540555700478-4be289fbecef?w=600&q=80&auto=format&fit=crop', 'Detalhe do atendimento')}</div>
    <div class="reveal"><span class="eyebrow">A marca</span><h2>Um atelier dedicado ao <em class="it">olhar</em></h2><p class="lead" style="margin-top:1.4rem">${esc(c.about)}</p>
      <div class="timeline"><div><b>${esc(c.founded)}</b><p>Nasce o atelier, com uma cadeira e um propósito: cílios naturais, saudáveis e duradouros.</p></div><div><b>${+c.founded + 3}</b><p>Ampliação do espaço e chegada do design de sobrancelhas e brow lamination.</p></div><div><b>Hoje</b><p>${solo() ? 'Atendimento exclusivo, feito pessoalmente pela fundadora, e milhares de clientes encantadas.' : 'Uma equipe de especialistas certificadas e milhares de clientes encantadas.'}</p></div></div>
    </div></div></section>
  <section class="section bg-rose"><div class="container">
    <div class="section-head center"><span class="eyebrow">${solo() ? 'Quem cuida de você' : 'Equipe'}</span><h2>${solo() ? 'Atendimento exclusivo com a fundadora' : 'Nossas profissionais'}</h2></div>
    <div class="grid ${solo() ? '' : 'g4'}" style="${solo() ? 'max-width:420px;margin:auto' : ''}">${INFO.professionals.map((p) => `<div class="team-card reveal"><div class="ph">${img(p.photo, p.name)}</div><h3>${esc(p.name)}</h3><div class="role">${esc(p.role_title || '')}</div><p>${esc(p.bio || '')}</p><div class="pills">${(p.specialties || []).map((s) => `<span class="pill">${esc(s)}</span>`).join('')}</div></div>`).join('')}</div>
  </div></section>
  <section class="section"><div class="container">
    <div class="section-head"><div><span class="eyebrow">Certificações</span><h2>Formação contínua</h2></div><p class="lead" style="max-width:44ch">Investimos constantemente em cursos nacionais e internacionais para oferecer as técnicas mais atuais.</p></div>
    <div class="grid g2">${INFO.certifications.map((x) => `<div class="cert reveal"><span class="ic">${icon('award')}</span><span>${esc(x)}</span></div>`).join('')}</div>
  </div></section>
  <section class="section bg-rose"><div class="container">
    <div class="section-head center"><span class="eyebrow">Especialidades</span><h2>O que nos torna únicas</h2></div>
    <div class="grid g3">${[['sparkle', 'Volume russo artesanal', 'Leques confeccionados à mão, fio a fio, para máximo volume com leveza.'], ['eye', 'Visagismo do olhar', 'Desenho personalizado considerando formato dos olhos, rosto e estilo.'], ['leaf', 'Saúde dos fios', 'Protocolos que preservam os cílios e sobrancelhas naturais.'], ['shield', 'Pele sensível', 'Adesivos e produtos específicos para quem tem sensibilidade.'], ['award', solo() ? 'Profissional certificada' : 'Equipe certificada', solo() ? 'Formação técnica e atualização constante em cursos nacionais e internacionais.' : 'Profissionais com formação técnica e atualização constante.'], ['heart', 'Atendimento humano', 'Escuta atenta para entender o resultado que você deseja.']]
      .map(([i, t, d]) => `<div class="feature reveal"><div class="ic">${icon(i)}</div><h3>${t}</h3><p>${d}</p></div>`).join('')}</div>
  </div></section>`;
}

function pageContact() {
  const c = INFO.clinic;
  return `<section class="page-hero"><div class="container"><span class="eyebrow">Contato</span><h1>Vamos <em class="it">conversar</em></h1><p class="lead">Tire suas dúvidas, peça um orçamento ou agende seu horário.</p></div></section>
  <section class="section" style="padding-top:2rem"><div class="container">
    <div class="grid g4 contact-cards">
      <a class="feature reveal" target="_blank" rel="noopener" href="${waLink('Olá! Vim pelo site.')}"><div class="ic">${icon('whatsapp')}</div><h3>WhatsApp</h3><p>${esc(c.phone)}</p></a>
      <a class="feature reveal" target="_blank" rel="noopener" href="https://instagram.com/${esc(c.instagram)}"><div class="ic">${icon('instagram')}</div><h3>Instagram</h3><p>@${esc(c.instagram)}</p></a>
      <a class="feature reveal" href="mailto:${esc(c.email)}"><div class="ic">${icon('mail')}</div><h3>E-mail</h3><p>${esc(c.email)}</p></a>
      <a class="feature reveal" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.maps_query || c.address)}"><div class="ic">${icon('pin')}</div><h3>Endereço</h3><p>${esc(c.address)}</p></a>
    </div>
    <div class="loc" style="margin-top:3rem">
      <div class="panel reveal"><h3>Envie uma mensagem</h3>
        <form class="form" id="contactForm" novalidate>
          <div class="field"><label for="cn">Nome completo *</label><input class="input" id="cn" name="name" required maxlength="120"></div>
          <div class="row2"><div class="field"><label for="ce">E-mail</label><input class="input" id="ce" type="email" name="email"></div><div class="field"><label for="cp">Telefone</label><input class="input" id="cp" name="phone" inputmode="tel" placeholder="(11) 90000-0000"></div></div>
          <div class="field"><label for="cs">Assunto</label><select class="input" id="cs" name="subject"><option>Dúvida sobre procedimento</option><option>Orçamento</option><option>Pacote noiva</option><option>Parcerias</option><option>Outro</option></select></div>
          <div class="field"><label for="cm">Mensagem *</label><textarea class="input" id="cm" name="message" required maxlength="2000"></textarea></div>
          <div id="contactMsg"></div>
          <button class="btn btn-primary" type="submit">Enviar mensagem ${icon('arrow')}</button>
        </form></div>
      <div class="map reveal">${mapEmbed()}</div>
    </div>
  </div></section>`;
}
function bindContact() {
  const f = $('#contactForm'); f.querySelector('[name=phone]').addEventListener('input', maskPhone);
  f.onsubmit = async (e) => {
    e.preventDefault(); const data = Object.fromEntries(new FormData(f)); const box = $('#contactMsg'); const btn = f.querySelector('button');
    if (!data.name.trim() || !data.message.trim()) { box.innerHTML = '<div class="alert err">Preencha nome e mensagem.</div>'; return; }
    if (!data.email && !data.phone) { box.innerHTML = '<div class="alert err">Informe e-mail ou telefone para retornarmos.</div>'; return; }
    btn.disabled = true; btn.innerHTML = 'Enviando…';
    try { await api('/public/contact', { method: 'POST', body: data }); f.reset(); box.innerHTML = '<div class="alert ok">Mensagem enviada! Retornaremos em breve. 🤍</div>'; }
    catch (err) { box.innerHTML = `<div class="alert err">${esc(err.message)}</div>`; }
    finally { btn.disabled = false; btn.innerHTML = `Enviar mensagem ${icon('arrow')}`; }
  };
}
function maskPhone(e) {
  let v = e.target.value.replace(/\D/g, '').slice(0, 11);
  e.target.value = v.length > 10 ? v.replace(/(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3') : v.length > 6 ? v.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3') : v.length > 2 ? v.replace(/(\d{2})(\d*)/, '($1) $2') : v;
}

// ---------- agendamento ----------
const B = { step: 1, service: null, pro: null, date: null, time: null, slotPros: [], month: null, days: [], slots: [], result: null };
function pageBooking(params) {
  Object.assign(B, { step: 1, service: null, pro: null, date: null, time: null, result: null });
  const sid = +params.get('servico'); if (sid && INFO.services.find((s) => s.id === sid)) { B.service = INFO.services.find((s) => s.id === sid); B.step = 2; }
  const d = new Date(); B.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  return `<section class="page-hero" style="padding-bottom:2.5rem"><div class="container"><span class="eyebrow">Agendamento online</span><h1>Reserve seu <em class="it">horário</em></h1><p class="lead">Escolha o procedimento, a profissional e o melhor horário. Simples assim.</p></div></section>
  <section class="section" style="padding-top:1rem"><div class="container"><div id="booking"></div></div></section>`;
}
const STEPS = ['Procedimento', 'Profissional', 'Data e horário', 'Seus dados', 'Confirmação'];
function renderBooking() {
  const root = $('#booking'); if (!root) return;
  // uma única profissional: a etapa de escolha é pulada automaticamente
  if (solo() && B.step === 2) { B.pro = INFO.professionals[0]; if (B._back) { B._back = false; B.step = 1; } else { B.step = 3; B.date = null; B.time = null; return loadDays(); } }
  const prosFor = INFO.professionals.filter((p) => !B.service || p.service_ids.includes(B.service.id));
  let body = '';
  if (B.step === 1) body = `<h3>Qual procedimento você deseja?</h3><div class="opt-grid">${INFO.services.map((s) => `<button class="opt ${B.service?.id === s.id ? 'sel' : ''}" data-svc="${s.id}">${img(s.photo, s.name)}<span><b>${esc(s.name)}</b><small>${dur(s.duration)} · ${brl(s.price)}</small></span></button>`).join('')}</div>`;
  if (B.step === 2) body = `<h3>Com quem você prefere?</h3><div class="opt-grid">
    <button class="opt round ${B.pro === 0 ? 'sel' : ''}" data-pro="0"><span class="ic" style="width:62px;height:62px;border-radius:50%;background:var(--rose);display:grid;place-items:center;color:var(--rosegold);flex:none">${icon('sparkle')}</span><span><b>Sem preferência</b><small>Primeira profissional disponível</small></span></button>
    ${prosFor.map((p) => `<button class="opt round ${B.pro?.id === p.id ? 'sel' : ''}" data-pro="${p.id}">${img(p.photo, p.name)}<span><b>${esc(p.name)}</b><small>${esc(p.role_title || '')}</small></span></button>`).join('')}</div>`;
  if (B.step === 3) {
    const [y, m] = B.month.split('-').map(Number); const first = new Date(y, m - 1, 1); const last = new Date(y, m, 0).getDate();
    const now = new Date(); const curMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const cells = []; for (let i = 0; i < first.getDay(); i++) cells.push('<span></span>');
    for (let d = 1; d <= last; d++) { const ds = `${B.month}-${String(d).padStart(2, '0')}`; const av = B.days.includes(ds); cells.push(`<button ${av ? '' : 'disabled'} class="${av ? 'av' : ''} ${B.date === ds ? 'sel' : ''}" data-date="${ds}">${d}</button>`); }
    body = `<h3>Escolha a data e o horário</h3><div class="when">
      <div class="cal"><div class="cal-head"><button class="icon-btn" data-mon="-1" ${B.month <= curMonth ? 'disabled' : ''} aria-label="Mês anterior">${icon('chevL')}</button><b>${(s => s[0].toUpperCase() + s.slice(1))(first.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }))}</b><button class="icon-btn" data-mon="1" aria-label="Próximo mês">${icon('chevR')}</button></div>
        <div class="cal-grid">${['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((x) => `<span class="dow">${x}</span>`).join('')}${B.loadingDays ? '<div style="grid-column:1/-1"><div class="spinner"></div></div>' : cells.join('')}</div>
        <p style="font-size:.8rem;color:var(--muted);margin-top:.8rem"><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:var(--rose);border:1px solid var(--nude)"></span> Datas com horários disponíveis</p></div>
      <div><p style="margin-bottom:1rem;color:var(--brown);font-weight:500">${B.date ? fmtDate(B.date) : 'Selecione uma data'}</p>
        ${B.date ? (B.loadingSlots ? '<div class="spinner"></div>' : B.slots.length ? `<div class="slots">${B.slots.map((s) => `<button class="slot ${B.time === s.time ? 'sel' : ''}" data-time="${s.time}">${s.time}</button>`).join('')}</div>` : '<div class="empty">Nenhum horário disponível nesta data.</div>') : `<div class="empty">${icon('calendar')}<br>Escolha um dia no calendário para ver os horários.</div>`}
      </div></div>`;
  }
  if (B.step === 4) body = `<h3>Seus dados</h3><form class="form" id="bkForm" novalidate>
      <div class="field"><label for="bn">Nome completo *</label><input class="input" id="bn" name="name" required value="${esc(B.form?.name || '')}"></div>
      <div class="row2"><div class="field"><label for="bp">Telefone / WhatsApp *</label><input class="input" id="bp" name="phone" inputmode="tel" required placeholder="(11) 90000-0000" value="${esc(B.form?.phone || '')}"></div>
      <div class="field"><label for="be">E-mail</label><input class="input" id="be" type="email" name="email" value="${esc(B.form?.email || '')}"></div></div>
      <div class="field"><label for="bo">Observações (alergias, preferências)</label><textarea class="input" id="bo" name="notes" style="min-height:90px">${esc(B.form?.notes || '')}</textarea></div>
      <label style="display:flex;gap:.6rem;font-size:.85rem;color:var(--muted)"><input type="checkbox" required name="lgpd" ${B.form?.lgpd ? 'checked' : ''}> Autorizo o uso dos meus dados para gestão do agendamento, conforme a LGPD.</label>
      <div id="bkMsg"></div></form>`;
  if (B.step === 5 && B.result) {
    const r = B.result;
    const msg = `Olá! Acabei de agendar pelo site:\n✨ ${r.service}\n👩 ${r.professional}\n📅 ${fmtDate(r.date)} às ${r.start}\nNome: ${r.client}\nCódigo: #${r.id}`;
    body = `<div class="success"><div class="ok-ic">${icon('check')}</div><h3 style="margin-bottom:.6rem">Agendamento ${r.status === 'confirmado' ? 'confirmado' : 'recebido'}!</h3>
      <p class="lead" style="margin:0 auto 1.6rem">${r.status === 'confirmado' ? 'Seu horário está garantido.' : 'Seu horário está reservado e nossa equipe confirmará em breve.'} Código do agendamento: <b>#${r.id}</b></p>
      <div style="display:flex;gap:.8rem;justify-content:center;flex-wrap:wrap">
        <a class="btn btn-gold" target="_blank" rel="noopener" href="https://wa.me/${r.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(msg)}">${icon('whatsapp')} Enviar confirmação pelo WhatsApp</a>
        <button class="btn btn-ghost" id="icsBtn">${icon('calendar')} Adicionar à agenda</button>
        <a class="btn btn-ghost" href="/" data-link>Voltar ao início</a></div></div>`;
  }
  const canNext = (B.step === 1 && B.service) || (B.step === 2 && B.pro !== null) || (B.step === 3 && B.date && B.time) || B.step === 4;
  root.innerHTML = `<div class="steps">${STEPS.map((s, i) => `<span class="step ${i + 1 === B.step ? 'active' : i + 1 < B.step ? 'done' : ''}"><i>${i + 1 < B.step ? '✓' : i + 1}</i>${s}</span>`).join('')}</div>
  <div class="booking"><div class="panel">${body}
    ${B.step < 5 ? `<div class="nav-row">${B.step > 1 ? `<button class="btn btn-ghost" id="bkBack">${icon('arrowL')} Voltar</button>` : '<span></span>'}<button class="btn btn-primary" id="bkNext" ${canNext ? '' : 'disabled'}>${B.step === 4 ? 'Confirmar agendamento' : 'Continuar'} ${icon('arrow')}</button></div>` : ''}
  </div>
  <aside class="summary"><h4>Resumo</h4><dl>
    <div><dt>Procedimento</dt><dd>${B.service ? esc(B.service.name) : '—'}</dd></div>
    <div><dt>Profissional</dt><dd>${B.result ? esc(B.result.professional) : B.pro ? esc(B.pro.name) : B.pro === 0 ? 'Sem preferência' : '—'}</dd></div>
    <div><dt>Data</dt><dd>${B.date ? fmtDate(B.date) : '—'}</dd></div>
    <div><dt>Horário</dt><dd>${B.time || '—'}${B.service && B.time ? ` · ${dur(B.service.duration)}` : ''}</dd></div></dl>
    <div class="total"><span>Valor</span><b>${B.service ? brl(B.service.price) : '—'}</b></div>
    <p style="font-size:.78rem;color:var(--muted);margin-top:1rem">Pagamento no local: Pix, cartão de crédito, débito ou dinheiro.</p></aside></div>`;
  bindBooking();
}
async function loadDays() {
  B.loadingDays = true; renderBooking();
  try { B.days = await api(`/public/days?month=${B.month}&service_id=${B.service.id}${B.pro ? `&professional_id=${B.pro.id}` : ''}`); }
  catch (e) { B.days = []; toast(e.message); }
  B.loadingDays = false; renderBooking();
}
async function loadSlots() {
  B.loadingSlots = true; renderBooking();
  try { B.slots = await api(`/public/slots?date=${B.date}&service_id=${B.service.id}${B.pro ? `&professional_id=${B.pro.id}` : ''}`); }
  catch (e) { B.slots = []; toast(e.message); }
  B.loadingSlots = false; renderBooking();
}
function bindBooking() {
  $$('[data-svc]').forEach((b) => b.onclick = () => { B.service = INFO.services.find((s) => s.id === +b.dataset.svc); B.pro = null; B.date = null; B.time = null; renderBooking(); });
  $$('[data-pro]').forEach((b) => b.onclick = () => { B.pro = +b.dataset.pro ? INFO.professionals.find((p) => p.id === +b.dataset.pro) : 0; B.date = null; B.time = null; renderBooking(); });
  $$('[data-date]').forEach((b) => b.onclick = () => { B.date = b.dataset.date; B.time = null; loadSlots(); });
  $$('[data-time]').forEach((b) => b.onclick = () => { B.time = b.dataset.time; renderBooking(); });
  $$('[data-mon]').forEach((b) => b.onclick = () => { const [y, m] = B.month.split('-').map(Number); const d = new Date(y, m - 1 + +b.dataset.mon, 1); B.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; B.date = null; B.time = null; loadDays(); });
  const ph = $('#bp'); if (ph) ph.addEventListener('input', maskPhone);
  const form = $('#bkForm'); if (form) form.oninput = () => { B.form = { ...Object.fromEntries(new FormData(form)), lgpd: form.lgpd.checked }; };
  $('#bkBack') && ($('#bkBack').onclick = () => { B.step--; if (B.step === 2 && solo()) B._back = true; renderBooking(); });
  $('#bkNext') && ($('#bkNext').onclick = async () => {
    if (B.step === 4) return submitBooking();
    B.step++;
    if (B.step === 3) { B.date = null; B.time = null; renderBooking(); loadDays(); } else renderBooking();
    window.scrollTo({ top: $('#booking').offsetTop - 120, behavior: 'smooth' });
  });
  $('#icsBtn') && ($('#icsBtn').onclick = downloadIcs);
}
async function submitBooking() {
  const f = $('#bkForm'); const data = Object.fromEntries(new FormData(f)); const box = $('#bkMsg');
  if (!data.name?.trim() || data.name.trim().length < 3) return (box.innerHTML = '<div class="alert err">Informe seu nome completo.</div>');
  if ((data.phone || '').replace(/\D/g, '').length < 10) return (box.innerHTML = '<div class="alert err">Informe um telefone válido com DDD.</div>');
  if (!f.lgpd.checked) return (box.innerHTML = '<div class="alert err">É necessário autorizar o uso dos dados para o agendamento.</div>');
  const btn = $('#bkNext'); btn.disabled = true; btn.innerHTML = 'Confirmando…';
  try {
    B.result = await api('/public/appointments', { method: 'POST', body: { ...data, service_id: B.service.id, professional_id: B.pro ? B.pro.id : null, date: B.date, start: B.time } });
    B.step = 5; renderBooking();
  } catch (e) {
    box.innerHTML = `<div class="alert err">${esc(e.message)}</div>`; btn.disabled = false; btn.innerHTML = `Confirmar agendamento ${icon('arrow')}`;
    if (/preenchido|indisponível/.test(e.message)) setTimeout(() => { B.step = 3; B.time = null; loadSlots(); }, 1800);
  }
}
function downloadIcs() {
  const r = B.result; const [h, m] = r.start.split(':').map(Number);
  const st = new Date(r.date + 'T00:00:00'); st.setHours(h, m); const en = new Date(st.getTime() + r.duration * 60000);
  const f = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Atelier//PT', 'BEGIN:VEVENT', `UID:appt-${r.id}@atelier`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(st)}`, `DTEND:${f(en)}`, `SUMMARY:${r.service} — ${INFO.clinic.name}`, `LOCATION:${INFO.clinic.address}, ${INFO.clinic.city}`, `DESCRIPTION:Profissional: ${r.professional}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'agendamento.ics'; a.click();
}

// ---------- roteador ----------
const ROUTES = {
  '/': { render: pageHome, title: '' },
  '/servicos': { render: pageServices, bind: bindServices, title: 'Serviços' },
  '/agendar': { render: pageBooking, bind: renderBooking, title: 'Agendamento online' },
  '/sobre': { render: pageAbout, title: 'Sobre' },
  '/contato': { render: pageContact, bind: bindContact, title: 'Contato' }
};
function navigate(url) { history.pushState({}, '', url); route(); }
function route() {
  const { pathname, search } = location; const r = ROUTES[pathname] || ROUTES['/'];
  const app = $('#app'); app.innerHTML = r.render(new URLSearchParams(search));
  r.bind && r.bind();
  document.title = (r.title ? r.title + ' — ' : '') + `${INFO.clinic.name} — ${INFO.clinic.tagline}`;
  $$('.nav a').forEach((a) => a.classList.toggle('active', a.getAttribute('href') === pathname));
  $('#nav').classList.remove('open');
  window.scrollTo(0, 0);
  $$('.ba').forEach(baSlider);
  observe();
}
let io;
function observe() {
  io?.disconnect();
  io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 });
  $$('.reveal').forEach((el, i) => { el.style.transitionDelay = `${(i % 4) * 80}ms`; io.observe(el); });
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-link]'); if (!a || e.ctrlKey || e.metaKey) return;
  e.preventDefault(); navigate(a.getAttribute('href'));
});
window.addEventListener('popstate', route);
window.addEventListener('scroll', () => $('#header').classList.toggle('scrolled', scrollY > 30), { passive: true });
$('#burger').onclick = () => $('#nav').classList.toggle('open');

(async () => {
  try { INFO = await api('/public/info'); renderChrome(); route(); }
  catch (e) { $('#app').innerHTML = `<div style="min-height:100vh;display:grid;place-items:center;text-align:center;padding:2rem"><div><h2>Não foi possível carregar o site</h2><p class="lead" style="margin:1rem auto">${esc(e.message)}</p><button class="btn btn-primary" onclick="location.reload()">Tentar novamente</button></div></div>`; }
})();
