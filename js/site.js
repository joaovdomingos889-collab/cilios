import { icon, waIcon } from './icons.js';
import { siteApi as api } from '../services/backend.js';
import { TECHS, SHAPES, eyeSvg } from './lash.js';
import { STEPS_HOW, CARE, ALERTS, FAQ } from './content.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dur = (m) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}` : `${m} min`);
const DOW = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const fmtDate = (s) => new Date(s + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
const img = (src, alt = '', cls = '') => `<img src="${esc(src)}" alt="${esc(alt)}" class="${cls}" loading="lazy" onerror="this.onerror=null;this.removeAttribute('src');this.classList.add('fallback')">`;

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 3200); }
const waLink = (text) => `https://wa.me/${String(INFO.clinic.whatsapp || '').replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;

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
  $('#waFloat').hidden = !c.whatsapp; if (!c.whatsapp) $('#waFloat').style.display = 'none';
  $('#waFloat').href = waLink(`Olá, ${c.name}! Gostaria de mais informações.`);
  $('#mbar').innerHTML = `<a class="btn btn-primary" href="#/agendar">${icon('calendar')} Agendar horário</a>${c.whatsapp ? `<a class="btn btn-wa" target="_blank" rel="noopener" aria-label="Falar no WhatsApp" href="${waLink('Olá! Vim pelo site.')}">${waIcon}</a>` : ''}`;
  $('#footer').innerHTML = `<div class="container">
    <div class="cols">
      <div><a class="logo" href="#/"><b>${esc(c.name)}</b><small>${esc(c.tagline)}</small></a>
        <p style="margin-top:1.2rem;max-width:34ch">${esc(c.slogan)}</p>
        <div class="social">${c.instagram ? `<a href="https://instagram.com/${esc(c.instagram)}" target="_blank" rel="noopener" aria-label="Instagram">${icon('instagram')}</a>` : ''}${c.whatsapp ? `<a href="${waLink('Olá!')}" target="_blank" rel="noopener" aria-label="WhatsApp">${icon('whatsapp')}</a>` : ''}${c.email ? `<a href="mailto:${esc(c.email)}" aria-label="E-mail">${icon('mail')}</a>` : ''}</div></div>
      <div><h4>Navegação</h4><ul><li><a href="#/servicos">Serviços</a></li><li><a href="#/agendar">Agendamento online</a></li><li><a href="#/cuidados">Cuidados e dúvidas</a></li><li><a href="#/sobre">Sobre a clínica</a></li><li><a href="#/contato">Contato</a></li></ul></div>
      <div><h4>Contato</h4><ul>${[c.phone, c.email, c.instagram && '@' + c.instagram, c.address, c.city].filter(Boolean).map((x) => `<li>${esc(x)}</li>`).join('') || '<li><a href="#/contato">Envie uma mensagem</a></li>'}</ul></div>
      <div><h4>Horários</h4><ul>${hoursRows(true)}</ul></div>
    </div>
    <div class="bottom"><span>© ${new Date().getFullYear()} ${esc(c.name)}. Todos os direitos reservados.</span><a href="admin/">Área administrativa</a></div></div>`;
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
    <div class="actions"><a class="btn btn-primary btn-sm" href="#/agendar?servico=${s.id}">Agendar ${icon('arrow')}</a></div>
  </div></article>`;

const hasMap = () => !!(INFO.clinic.maps_query || INFO.clinic.address);
const mapEmbed = () => !hasMap() ? '' : `<iframe title="Mapa" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q=${mapUrl()}&z=16&output=embed"></iframe>`;

function baSlider(el) {
  const set = (x) => { const r = el.getBoundingClientRect(); const p = Math.max(0, Math.min(100, ((x - r.left) / r.width) * 100)); el.querySelector('.before').style.clipPath = `inset(0 ${100 - p}% 0 0)`; el.querySelector('.handle').style.left = p + '%'; };
  let drag = false;
  el.addEventListener('pointerdown', (e) => { drag = true; el.setPointerCapture(e.pointerId); set(e.clientX); });
  el.addEventListener('pointermove', (e) => drag && set(e.clientX));
  el.addEventListener('pointerup', () => (drag = false));
}

// ---------- blocos ----------
const techOf = (s) => TECHS.find((t) => t.match.test(s.name));
const F = { svc: null, shape: 'gatinho' };
const chips = (items, cur, attr) => items.map((x) => `<button type="button" class="chip ${x.id === cur ? 'active' : ''}" aria-pressed="${x.id === cur}" data-${attr}="${x.id}">${esc(x.name)}</button>`).join('');

// escolha do procedimento: foto, valor e, nos cílios, o desenho do efeito
function finder() {
  if (!INFO.services.length) return '';
  return `<section class="section finder" id="efeito"><div class="container">
    <div class="section-head"><h2>Encontre o <em class="it">seu procedimento</em></h2><p class="lead">Toque em uma técnica para ver a foto, o valor e a duração. Nos cílios, dá para simular o formato.</p></div>
    <div id="finder"></div></div></section>`;
}
function drawFinder() {
  const el = $('#finder'); if (!el) return;
  const s = INFO.services.find((x) => x.id === F.svc) || INFO.services[0]; F.svc = s.id; const t = techOf(s);
  const sh = t && (t.own ? SHAPES[0] : SHAPES.find((x) => x.id === F.shape)); const left = $('.tech-bar', el)?.scrollLeft || 0;
  el.innerHTML = `<div class="f-row"><span class="f-lbl" id="techLbl">Técnica</span><div class="chip-row tech-bar" role="group" aria-labelledby="techLbl">${chips(INFO.services, s.id, 'tech')}</div></div>
    <div class="finder-grid"><div class="f-media ${t ? 'two' : ''}"><figure class="f-photo">${s.photo ? img(s.photo, s.name) : `<div class="no-photo">${eyeSvg(TECHS[0], SHAPES[0])}</div>`}</figure>${t ? `<figure class="eye-card">${eyeSvg(t, sh)}<figcaption>Simulação do efeito</figcaption></figure>` : ''}</div>
    <div class="finder-info"><div class="f-text" aria-live="polite"><span class="f-cat">${esc(s.category || '')}</span><h3>${esc(s.name)}</h3><p>${esc(s.description || s.short || '')}</p>
      <div class="f-meta">${t ? `<span>Intensidade <i class="dots" role="img" aria-label="${t.level} de 5">${[1, 2, 3, 4, 5].map((n) => `<i class="${n <= t.level ? 'on' : ''}"></i>`).join('')}</i></span>` : ''}<span>${icon('clock')} ${dur(s.duration)}</span></div></div>
      ${t && !t.own ? `<div class="f-row"><span class="f-lbl">Formato</span><div class="chip-row">${chips(SHAPES, sh.id, 'shape')}</div><p class="f-hint"><b>${sh.name}:</b> ${esc(sh.text)}.</p></div>` : ''}
      <div class="f-cta"><div class="price"><small>a partir de</small>${brl(s.price)}</div><a class="btn btn-primary" href="#/agendar?servico=${s.id}">Agendar ${icon('arrow')}</a></div></div></div>`;
  const bar = $('.tech-bar', el); bar.scrollLeft = left; const on = $('.chip.active', bar);
  if (bar.scrollWidth > bar.clientWidth) { const x = on.offsetLeft - bar.offsetLeft; if (x < left || x + on.offsetWidth > left + bar.clientWidth) bar.scrollTo({ left: x - 24, behavior: 'smooth' }); }
  const again = (k, v, sel) => { F[k] = v; drawFinder(); $(sel)?.focus({ preventScroll: true }); };
  $$('[data-tech]', el).forEach((b) => b.onclick = () => again('svc', +b.dataset.tech, `[data-tech="${b.dataset.tech}"]`));
  $$('[data-shape]', el).forEach((b) => b.onclick = () => again('shape', b.dataset.shape, `[data-shape="${b.dataset.shape}"]`));
}

const howItWorks = () => `<section class="section bg-rose"><div class="container how">
    <div class="how-side"><h2>Do agendamento aos <em class="it">cuidados em casa</em></h2><div class="how-img">${img('https://images.unsplash.com/photo-1540555700478-4be289fbecef?w=900&q=80&auto=format&fit=crop', 'Toalha e produtos preparados para o atendimento')}</div></div>
    <ol class="how-list">${STEPS_HOW.map(([t, d]) => `<li class="reveal"><div><h3>${esc(t)}</h3><p>${esc(d)}</p></div></li>`).join('')}</ol></div></section>`;
const careCols = () => `<div class="care">${Object.values(CARE).map((c) => `<div class="care-col reveal"><span class="care-when">${esc(c.label)}</span><h3>${esc(c.title)}</h3><ul>${c.items.map((x) => `<li>${icon('check')}<span>${esc(x)}</span></li>`).join('')}</ul></div>`).join('')}</div>`;
const faqList = (list) => `<div class="faq">${list.map(([a, b]) => `<details><summary>${esc(a)}<span aria-hidden="true">${icon('plus')}</span></summary><p>${esc(b)}</p></details>`).join('')}</div>`;
const askLink = () => INFO.clinic.whatsapp ? `<a class="btn btn-ghost" target="_blank" rel="noopener" href="${waLink('Olá! Tenho uma dúvida.')}">${icon('whatsapp')} Perguntar no WhatsApp</a>` : '<a class="btn btn-ghost" href="#/contato">Enviar uma pergunta</a>';
const mapUrl = () => encodeURIComponent(INFO.clinic.maps_query || [INFO.clinic.address, INFO.clinic.city].filter(Boolean).join(', '));
function whereWeAre() {
  const c = INFO.clinic; const has = hasMap();
  return `<section class="section bg-rose where" id="endereco"><div class="container"><div class="section-head"><h2>${has ? 'Onde <em class="it">estamos</em>' : 'Horário de <em class="it">atendimento</em>'}</h2>${openNow()}</div>
    <div class="where-grid ${has ? '' : 'solo'}">${has ? `<div class="map">${mapEmbed()}</div>` : ''}
      <div class="where-card">
        ${c.address ? `<div class="info-item"><span class="ic">${icon('pin')}</span><div><b>${esc(c.address)}</b><span>${esc([c.city, c.zip && 'CEP ' + c.zip].filter(Boolean).join(' · '))}</span></div></div>` : ''}
        ${has ? `<div class="where-btns"><a class="btn btn-primary" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${mapUrl()}">${icon('pin')} Como chegar</a><a class="btn btn-ghost" target="_blank" rel="noopener" href="https://waze.com/ul?q=${mapUrl()}&navigate=yes">Abrir no Waze</a></div>` : ''}
        ${c.phone ? `<div class="info-item"><span class="ic">${icon('phone')}</span><div><b>Telefone</b><a href="tel:+55${esc(c.phone.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, ''))}">${esc(c.phone)}</a></div></div>` : ''}
        <div>${has || c.phone ? '<b class="where-h">Horário de atendimento</b>' : ''}${hoursRows()}</div>${askLink()}
      </div></div></div></section>`;
}
const cta = () => `<section class="section"><div class="container"><div class="cta reveal"><div><h2>Escolha seu horário.</h2><p>A agenda mostra só o que está livre, em tempo real.</p></div><a href="#/agendar" class="btn btn-light">${icon('calendar')} Agendar horário</a></div></div></section>`;
function openNow() {
  const d = new Date(); const h = INFO.hours[d.getDay()]; const m = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (h.open && m >= h.start && m < h.end) return `<span class="open-now on">Aberto agora, até ${h.end}</span>`;
  if (h.open && m < h.start) return `<span class="open-now">Abre hoje às ${h.start}</span>`;
  for (let i = 1; i < 8; i++) { const k = (d.getDay() + i) % 7; if (INFO.hours[k].open) return `<span class="open-now">Fechado agora. Abre ${i === 1 ? 'amanhã' : DOW[k].toLowerCase()} às ${INFO.hours[k].start}</span>`; }
  return '';
}
const proPhoto = (p) => p.photo ? img(p.photo, p.name) : `<div class="no-photo">${eyeSvg(TECHS[0], SHAPES[1])}</div>`;
// próximo horário realmente livre, consultado na agenda
let nextFree;
const nearDay = (s) => { const d = new Date(s + 'T12:00:00'), n = new Date(); n.setHours(12, 0, 0, 0); const k = Math.round((d - n) / 864e5); return k === 0 ? 'Hoje' : k === 1 ? 'Amanhã' : `${DOW[d.getDay()]}, ${s.slice(8)}/${s.slice(5, 7)}`; };
async function loadNext() {
  const box = $('#nextSlot'); if (!box) return; const s = [...INFO.services].sort((a, b) => a.duration - b.duration)[0]; if (!s) return;
  nextFree ??= (async () => { const d = new Date(); for (let i = 0; i < 2; i++) { const x = new Date(d.getFullYear(), d.getMonth() + i, 1); const days = await api(`/public/days?month=${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}&service_id=${s.id}`); if (days.length) { const sl = await api(`/public/slots?date=${days[0]}&service_id=${s.id}`); if (sl.length) return { date: days[0], time: sl[0].time }; } } return null; })();
  try { const n = await nextFree; const el = $('#nextSlot'); if (n && el) el.innerHTML = `<small>Próximo horário livre</small><b>${nearDay(n.date)}, ${n.time}</b><small>${esc(s.name)}</small>`; }
  catch { nextFree = undefined; /* o cartão continua com o texto padrão */ }
}

// ---------- páginas ----------
function pageHome() {
  const c = INFO.clinic;   const names = INFO.services.map((s) => `<span>${esc(s.name)}</span>`).join(''); const pro = solo() && INFO.professionals[0].photo && INFO.professionals[0].bio ? INFO.professionals[0] : null;
  return `
  <section class="hero"><div class="container">
    <div class="hero-text">
      <h1>A arte de <em class="it">realçar</em> o seu olhar</h1>
      <p class="lead">${esc(c.slogan)} Cílios e sobrancelhas desenhados para o seu rosto, com hora marcada.</p>
      <div class="hero-actions"><a href="#/agendar" class="btn btn-primary">${icon('calendar')} Agendar horário</a><button type="button" class="btn btn-ghost" data-go="efeito">Ver técnicas e valores</button></div>
      <div class="hero-open">${openNow()}</div>
    </div>
    <div class="hero-media">
      <div class="img-main">${img('https://images.unsplash.com/photo-1487412947147-5cebf100ffc2?w=1100&q=80&auto=format&fit=crop', 'Olhar com cílios alongados')}</div>
      <div class="img-small">${img('https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=500&q=80&auto=format&fit=crop', 'Sobrancelhas naturais desenhadas')}</div>
      <a class="float-card" href="#/agendar"><span class="ic">${icon('calendar')}</span><span id="nextSlot"><b>Agenda online</b><small>Veja os horários livres</small></span></a>
    </div>
  </div></section>
  <div class="ticker" aria-hidden="true"><div>${names}${names}</div></div>

  ${finder()}

  ${howItWorks()}

  ${INFO.gallery.length ? `<section class="section"><div class="container">
    <div class="section-head"><h2>Antes &amp; <em class="it">depois</em></h2><p class="lead">Arraste para comparar.</p></div>
    <div class="grid g4">${INFO.gallery.slice(0, 4).map((g) => `<div class="reveal"><div class="ba">${img(g.url, g.name)}${img(g.url, g.name, 'before')}<div class="handle"></div><span class="lbl l">Antes</span><span class="lbl r">Depois</span></div><div class="ba-cap">${esc(g.name)}</div></div>`).join('')}</div>
    <p class="note">O lado “antes” é uma simulação com filtro.</p></div></section>` : ''}

  ${pro ? `<section class="section"><div class="container artist"><div class="team-card"><div class="ph">${proPhoto(pro)}</div></div><div class="reveal"><h2>Quem cuida do <em class="it">seu olhar</em></h2><h3>${esc(pro.name)}</h3><p class="lead">${esc(pro.bio)}</p><a href="#/sobre" class="link-arrow">Conhecer melhor ${icon('arrow')}</a></div></div></section>` : ''}

  <section class="section care-dark"><div class="container">
    <div class="section-head"><h2>Cuidados que fazem <em class="it">durar</em></h2><a href="#/cuidados" class="link-arrow">Guia completo ${icon('arrow')}</a></div>
    ${careCols()}</div></section>

  ${INFO.testimonials.length ? `<section class="section bg-rose"><div class="container">
    <div class="section-head"><h2>O que dizem nossas clientes</h2></div>
    <div class="grid g3">${INFO.testimonials.map((t) => `<div class="testi reveal"><div class="q">“</div><p>${esc(t.text)}</p><div class="who">${t.photo ? img(t.photo, t.name) : ''}<div><b>${esc(t.name)}</b><small>${esc(t.service)}</small></div></div></div>`).join('')}</div></div></section>` : ''}

  <section class="section"><div class="container faq-wrap"><div><h2>Dúvidas <em class="it">frequentes</em></h2><p class="lead">Não achou a sua? Pergunte antes de agendar.</p>${askLink()}</div>${faqList(FAQ.slice(0, 6))}</div></section>

  ${c.instagram ? `<section class="section"><div class="container insta-cta"><h2>@${esc(c.instagram)}</h2><p class="lead">Acompanhe trabalhos e novidades no Instagram.</p><a class="btn btn-ghost" target="_blank" rel="noopener" href="https://instagram.com/${esc(c.instagram)}">${icon('instagram')} Seguir no Instagram</a></div></section>` : ''}
  ${cta()}
  ${whereWeAre()}`;
}
function bindHome() { drawFinder(); loadNext(); setTimeout(() => INFO.services.forEach((s) => { if (s.photo) new Image().src = s.photo; }), 1500); $$('[data-go]').forEach((b) => b.onclick = () => $('#' + b.dataset.go).scrollIntoView({ behavior: 'smooth' })); }

function pageCare() {
  return `<section class="page-hero"><div class="container"><h1>Cuidados e <em class="it">dúvidas</em></h1><p class="lead">Como se preparar, o que fazer depois e quando é melhor esperar.</p></div></section>
  <section class="section care-dark"><div class="container">${careCols()}</div></section>
  <section class="section"><div class="container faq-wrap"><div><h2>Quando <em class="it">adiar</em></h2><p class="lead">Em algumas situações, o melhor é esperar ou falar com um médico antes.</p></div>
    <div><ul class="alerts">${ALERTS.map((x) => `<li>${icon('info')}<span>${esc(x)}</span></li>`).join('')}</ul>
    <p class="alert err" style="margin-top:1.4rem">Teve vermelhidão forte, inchaço, dor ou mudança na visão depois de um procedimento? Procure um oftalmologista sem esperar e avise o estúdio. Não tente arrancar os fios em casa.</p></div></div></section>
  <section class="section bg-rose"><div class="container faq-wrap"><div><h2>Perguntas <em class="it">frequentes</em></h2><p class="lead">Estas orientações são gerais e não substituem a avaliação de um profissional de saúde.</p>${askLink()}</div>${faqList(FAQ)}</div></section>${cta()}`;
}

function pageServices(params) {
  const cats = ['Todos', ...new Set(INFO.services.map((s) => s.category))];
  const cur = params.get('cat') || 'Todos';
  const list = INFO.services.filter((s) => cur === 'Todos' || s.category === cur);
  return `<section class="page-hero"><div class="container"><span class="eyebrow">Serviços</span><h1>Procedimentos</h1><p class="lead">Técnicas exclusivas para cílios e sobrancelhas, com acabamento impecável e foco na saúde dos seus fios.</p></div></section>
  <section class="section" style="padding-top:2rem"><div class="container">
    <div class="section-head"><div class="filters">${cats.map((c) => `<button class="chip ${c === cur ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div><span style="color:var(--muted)">${list.length} procedimento(s)</span></div>
    <div class="grid g3 svc-list">${list.map(serviceCard).join('')}</div>
  </div></section>
  <section class="section bg-rose" style="padding:4rem 0"><div class="container" style="text-align:center"><h2>Dúvidas sobre qual técnica escolher?</h2><p class="lead" style="margin:1rem auto 2rem">Fale com a gente e receba uma indicação personalizada.</p>${INFO.clinic.whatsapp ? `<a class="btn btn-primary" target="_blank" rel="noopener" href="${waLink('Olá! Gostaria de ajuda para escolher um procedimento.')}">${icon('whatsapp')} Conversar no WhatsApp</a>` : '<a class="btn btn-primary" href="#/contato">Enviar mensagem</a>'}</div></section>`;
}
function bindServices() { $$('[data-cat]').forEach((b) => b.onclick = () => navigate(`/servicos${b.dataset.cat === 'Todos' ? '' : '?cat=' + encodeURIComponent(b.dataset.cat)}`)); }

function pageAbout() {
  const c = INFO.clinic;
  return `<section class="page-hero"><div class="container"><span class="eyebrow">Sobre a clínica</span><h1>Nossa <em class="it">história</em></h1><p class="lead">Técnica, sensibilidade e cuidado em cada detalhe${c.founded ? ` desde ${esc(c.founded)}` : ''}.</p></div></section>
  <section class="section"><div class="container split">
    <div class="imgs reveal">${img('https://images.unsplash.com/photo-1600948836101-f9ffda59d250?w=900&q=80&auto=format&fit=crop', 'Ambiente do estúdio')}${img('https://images.unsplash.com/photo-1540555700478-4be289fbecef?w=600&q=80&auto=format&fit=crop', 'Detalhe do atendimento')}</div>
    <div class="reveal"><span class="eyebrow">A marca</span><h2>Um atelier dedicado ao <em class="it">olhar</em></h2><p class="lead" style="margin-top:1.4rem">${esc(c.about)}</p>
      
    </div></div></section>
  <section class="section bg-rose"><div class="container">
    <div class="section-head center"><span class="eyebrow">${solo() ? 'Quem cuida de você' : 'Equipe'}</span><h2>${solo() ? 'Atendimento exclusivo com a fundadora' : 'Nossas profissionais'}</h2></div>
    <div class="grid ${solo() ? '' : 'g4'}" style="${solo() ? 'max-width:420px;margin:auto' : ''}">${INFO.professionals.map((p) => `<div class="team-card reveal"><div class="ph">${proPhoto(p)}</div><h3>${esc(p.name)}</h3><div class="role">${esc(p.role_title || '')}</div><p>${esc(p.bio || '')}</p><div class="pills">${(p.specialties || []).map((s) => `<span class="pill">${esc(s)}</span>`).join('')}</div></div>`).join('')}</div>
  </div></section>
  ${INFO.certifications.length ? `<section class="section"><div class="container">
    <div class="section-head"><div><span class="eyebrow">Certificações</span><h2>Formação contínua</h2></div><p class="lead" style="max-width:44ch">Investimos constantemente em cursos nacionais e internacionais para oferecer as técnicas mais atuais.</p></div>
    <div class="grid g2">${INFO.certifications.map((x) => `<div class="cert reveal"><span class="ic">${icon('award')}</span><span>${esc(x)}</span></div>`).join('')}</div>
  </div></section>` : ''}
  <section class="section bg-rose"><div class="container">
    <div class="section-head center"><span class="eyebrow">Especialidades</span><h2>O que nos torna únicas</h2></div>
    <div class="grid g3">${[['sparkle', 'Volume russo artesanal', 'Leques confeccionados à mão, fio a fio, para máximo volume com leveza.'], ['eye', 'Visagismo do olhar', 'Desenho personalizado considerando formato dos olhos, rosto e estilo.'], ['leaf', 'Saúde dos fios', 'Protocolos que preservam os cílios e sobrancelhas naturais.'], ['shield', 'Pele sensível', 'Adesivos e produtos específicos para quem tem sensibilidade.'], ['award', solo() ? 'Profissional certificada' : 'Equipe certificada', solo() ? 'Formação técnica e atualização constante em cursos nacionais e internacionais.' : 'Profissionais com formação técnica e atualização constante.'], ['heart', 'Atendimento humano', 'Escuta atenta para entender o resultado que você deseja.']]
      .map(([i, t, d]) => `<div class="feature reveal"><div class="ic">${icon(i)}</div><h3>${t}</h3><p>${d}</p></div>`).join('')}</div>
  </div></section>
  ${howItWorks()}${cta()}`;
}

function pageContact() {
  const c = INFO.clinic;
  return `<section class="page-hero"><div class="container"><span class="eyebrow">Contato</span><h1>Vamos <em class="it">conversar</em></h1><p class="lead">Tire suas dúvidas, peça um orçamento ou agende seu horário.</p></div></section>
  <section class="section" style="padding-top:2rem"><div class="container">
    <div class="grid g4 contact-cards">
      ${!c.whatsapp ? '' : `<a class="feature reveal" target="_blank" rel="noopener" href="${waLink('Olá! Vim pelo site.')}"><div class="ic">${icon('whatsapp')}</div><h3>WhatsApp</h3><p>${esc(c.phone || 'Conversar agora')}</p></a>`}
      ${!c.instagram ? '' : `<a class="feature reveal" target="_blank" rel="noopener" href="https://instagram.com/${esc(c.instagram)}"><div class="ic">${icon('instagram')}</div><h3>Instagram</h3><p>@${esc(c.instagram)}</p></a>`}
      ${!c.email ? '' : `<a class="feature reveal" href="mailto:${esc(c.email)}"><div class="ic">${icon('mail')}</div><h3>E-mail</h3><p>${esc(c.email)}</p></a>`}
      ${!c.address ? '' : `<a class="feature reveal" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.maps_query || c.address)}"><div class="ic">${icon('pin')}</div><h3>Endereço</h3><p>${esc(c.address)}</p></a>`}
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
      ${hasMap() ? `<div class="map reveal">${mapEmbed()}</div>` : ''}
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
        ${!r.whatsapp ? '' : `<a class="btn btn-gold" target="_blank" rel="noopener" href="https://wa.me/${r.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(msg)}">${icon('whatsapp')} Enviar confirmação pelo WhatsApp</a>`}
        <button class="btn btn-ghost" id="icsBtn">${icon('calendar')} Adicionar à agenda</button>
        <a class="btn btn-ghost" href="#/">Voltar ao início</a></div></div>`;
  }
  const canNext = (B.step === 1 && B.service) || (B.step === 2 && B.pro !== null) || (B.step === 3 && B.date && B.time) || B.step === 4;
  root.innerHTML = `<div class="steps">${STEPS.map((s, i) => [s, i + 1]).filter(([, n]) => !(solo() && n === 2)).map(([s, n], i) => `<span class="step ${n === B.step ? 'active' : n < B.step ? 'done' : ''}"><i>${n < B.step ? '✓' : i + 1}</i>${s}</span>`).join('')}</div>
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
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Atelier//PT', 'BEGIN:VEVENT', `UID:appt-${r.id}@atelier`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(st)}`, `DTEND:${f(en)}`, `SUMMARY:${r.service} — ${INFO.clinic.name}`, `LOCATION:${[INFO.clinic.address, INFO.clinic.city].filter(Boolean).join(', ')}`, `DESCRIPTION:Profissional: ${r.professional}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'agendamento.ics'; a.click();
}

// ---------- roteador ----------
const ROUTES = {
  '/': { render: pageHome, bind: bindHome, title: '' },
  '/servicos': { render: pageServices, bind: bindServices, title: 'Serviços' },
  '/agendar': { render: pageBooking, bind: renderBooking, title: 'Agendamento online' },
  '/cuidados': { render: pageCare, title: 'Cuidados e dúvidas' },
  '/sobre': { render: pageAbout, title: 'Sobre' },
  '/contato': { render: pageContact, bind: bindContact, title: 'Contato' }
};
function navigate(url) { location.hash = url; }
function route() {
  const [pathname, search] = (location.hash.slice(1) || '/').split('?'); const r = ROUTES[pathname] || ROUTES['/'];
  const app = $('#app'); app.innerHTML = r.render(new URLSearchParams(search));
  r.bind && r.bind();
  document.title = (r.title ? r.title + ' — ' : '') + `${INFO.clinic.name} — ${INFO.clinic.tagline}`;
  $$('.nav a').forEach((a) => a.classList.toggle('active', a.getAttribute('href') === '#' + pathname));
  $('#nav').classList.remove('open'); $('#burger').setAttribute('aria-expanded', 'false'); document.body.classList.toggle('booking-page', pathname === '/agendar');
  window.scrollTo({ top: 0, behavior: 'instant' });
  $$('.ba').forEach(baSlider);
  observe();
}
let io;
function observe() {
  io?.disconnect();
  io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 });
  $$('.reveal').forEach((el, i) => { el.style.transitionDelay = `${(i % 4) * 80}ms`; io.observe(el); });
}

window.addEventListener('hashchange', () => INFO && route());
window.addEventListener('scroll', () => { $('#header').classList.toggle('scrolled', scrollY > 30); $('#mbar').classList.toggle('show', scrollY > 420); }, { passive: true });
$('#burger').onclick = () => $('#burger').setAttribute('aria-expanded', $('#nav').classList.toggle('open'));

(async () => {
  try { INFO = await api('/public/info'); renderChrome(); route(); }
  catch (e) { $('#app').innerHTML = `<div style="min-height:100vh;display:grid;place-items:center;text-align:center;padding:2rem"><div><h2>Não foi possível carregar o site</h2><p class="lead" style="margin:1rem auto">${esc(e.message)}</p><button class="btn btn-primary" onclick="location.reload()">Tentar novamente</button></div></div>`; }
})();
