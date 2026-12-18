// Shell do dashboard: login, sidebar, busca global e roteamento
import { S, $, $$, esc, api, icon, can, toast, avatar, errorState, loading, cached } from './core.js';

const PAGES = [
  { id: 'overview', label: 'Visão geral', icon: 'grid', mod: 'overview', sec: 'Principal' },
  { id: 'agenda', label: 'Agenda', icon: 'calendar', mod: 'agenda' },
  { id: 'clientes', label: 'Clientes', icon: 'users', mod: 'clientes' },
  { id: 'servicos', label: 'Serviços', icon: 'sparkle', mod: 'servicos', sec: 'Operação' },
  { id: 'profissionais', label: 'Profissionais', icon: 'user', mod: 'profissionais' },
  { id: 'financeiro', label: 'Financeiro', icon: 'wallet', mod: 'financeiro' },
  { id: 'estoque', label: 'Estoque', icon: 'box', mod: 'estoque' },
  { id: 'marketing', label: 'Marketing & Social', icon: 'megaphone', mod: 'marketing', sec: 'Crescimento' },
  { id: 'relatorios', label: 'Relatórios', icon: 'chart', mod: 'relatorios' },
  { id: 'configuracoes', label: 'Configurações', icon: 'settings', mod: 'configuracoes', sec: 'Sistema' }
];
const ROLE = { admin: 'Administrador', gerente: 'Gerente', profissional: 'Profissional' };
const root = $('#root');

function clinicLogo() {
  const c = S.settings?.clinic || { name: 'Atelier Lumière', tagline: 'Lash & Brow Studio' };
  return c.logo ? `<img src="${esc(c.logo)}" alt="${esc(c.name)}">` : `<b>${esc(c.name)}</b><small>${esc(c.tagline)}</small>`;
}

// ---------- login ----------
function renderLogin(msg = '') {
  root.innerHTML = `<div class="login">
    <div class="art"><div><span style="letter-spacing:.3em;font-size:.75rem;text-transform:uppercase;color:#f2d8cd">Gestão premium</span><h1>Sua clínica, em perfeita harmonia.</h1><p style="opacity:.85;margin-top:1rem;max-width:44ch">Agenda, clientes, financeiro, estoque e marketing em um só lugar.</p></div></div>
    <div class="box"><form id="loginForm" novalidate>
      <div class="logo">${clinicLogo()}</div>
      <div><h1 style="font-size:2rem">Bem-vinda de volta</h1><p class="muted">Acesse o painel administrativo.</p></div>
      <div class="field"><label for="le">E-mail</label><input class="input" id="le" type="email" name="email" autocomplete="username" required></div>
      <div class="field"><label for="lp">Senha</label><input class="input" id="lp" type="password" name="password" autocomplete="current-password" required></div>
      <div id="loginMsg">${msg ? `<div class="notice warn">${icon('alert')}<span>${esc(msg)}</span></div>` : ''}</div>
      <button class="btn btn-primary" style="padding:.85rem" type="submit">Entrar ${icon('arrow')}</button>
      <a href="/" class="small muted" style="text-align:center">← Voltar ao site</a>
      <div class="demo-users"><b style="font-weight:500">Acessos de demonstração</b>
        <button type="button" data-demo="admin@atelierlumiere.com.br|admin123">Administrador — admin@atelierlumiere.com.br / admin123</button>
        <button type="button" data-demo="gerente@atelierlumiere.com.br|gerente123">Gerente — gerente@atelierlumiere.com.br / gerente123</button>
        <button type="button" data-demo="camila@atelierlumiere.com.br|prof123">Profissional — camila@atelierlumiere.com.br / prof123</button></div>
    </form></div></div>`;
  const f = $('#loginForm');
  $$('[data-demo]').forEach((b) => b.onclick = () => { const [e, p] = b.dataset.demo.split('|'); f.email.value = e; f.password.value = p; });
  f.onsubmit = async (e) => {
    e.preventDefault(); const btn = f.querySelector('[type=submit]'); btn.disabled = true; btn.innerHTML = 'Entrando…';
    try {
      const r = await api('/auth/login', { method: 'POST', body: { email: f.email.value, password: f.password.value } });
      localStorage.setItem('al_token', r.token); boot();
    } catch (err) { $('#loginMsg').innerHTML = `<div class="notice warn">${icon('alert')}<span>${esc(err.message)}</span></div>`; btn.disabled = false; btn.innerHTML = `Entrar ${icon('arrow')}`; }
  };
}

// ---------- shell ----------
function renderShell() {
  const u = S.user;
  root.innerHTML = `<div class="shell">
    <aside class="sidebar" id="sidebar"><a class="logo" href="#/overview">${clinicLogo()}</a>
      <nav class="menu">${PAGES.filter((p) => can(p.mod)).map((p) => `${p.sec ? `<div class="sec">${p.sec}</div>` : ''}<a href="#/${p.id}" data-page="${p.id}">${icon(p.icon)}<span>${p.label}</span>${p.id === 'clientes' && S.badges?.messages ? `<span class="badge-n">${S.badges.messages}</span>` : ''}${p.id === 'estoque' && S.badges?.stock ? `<span class="badge-n">${S.badges.stock}</span>` : ''}</a>`).join('')}</nav>
      <div class="me">${avatar(u.name)}<div class="grow"><b>${esc(u.name)}</b><small>${ROLE[u.role]}</small></div><button class="icon-btn plain" id="logout" title="Sair">${icon('logout')}</button></div>
    </aside>
    <div class="scrim" id="scrim"></div>
    <div class="main">
      <header class="topbar"><button class="icon-btn burger" id="burger" aria-label="Menu">${icon('menu')}</button>
        <div class="search-g">${icon('search')}<input id="gsearch" placeholder="Buscar clientes, serviços…" autocomplete="off"><div class="search-res" id="gres"></div></div>
        <div class="grow"></div>
        <a class="btn btn-ghost btn-sm" href="/" target="_blank">${icon('eye')} Ver site</a>
        ${can('agenda', 'w') ? `<a class="btn btn-primary btn-sm" href="#/agenda?novo=1">${icon('plus')} Agendar</a>` : ''}
      </header>
      <main class="content" id="content"></main>
    </div></div>`;
  $('#logout').onclick = () => { localStorage.removeItem('al_token'); renderLogin(); };
  const sb = $('#sidebar'), scrim = $('#scrim');
  $('#burger').onclick = () => { sb.classList.add('open'); scrim.classList.add('show'); };
  scrim.onclick = () => { sb.classList.remove('open'); scrim.classList.remove('show'); };
  bindSearch();
}

function bindSearch() {
  const inp = $('#gsearch'), res = $('#gres'); let t;
  inp.oninput = () => {
    clearTimeout(t); const q = inp.value.trim().toLowerCase();
    if (q.length < 2) return res.classList.remove('show');
    t = setTimeout(async () => {
      try {
        const [clients, services] = await Promise.all([can('clientes') ? cached('clients') : [], cached('services')]);
        const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
        const nq = norm(q);
        const cs = clients.filter((c) => norm(c.name).includes(nq) || String(c.phone || '').replace(/\D/g, '').includes(q.replace(/\D/g, '') || '~')).slice(0, 6);
        const ss = services.filter((s) => norm(s.name).includes(nq)).slice(0, 3);
        res.innerHTML = cs.map((c) => `<a href="#/clientes?id=${c.id}">${avatar(c.name)}<div><b style="font-weight:500">${esc(c.name)}</b><div class="small muted">${esc(c.phone || '')}</div></div></a>`).join('')
          + ss.map((s) => `<a href="#/servicos">${icon('sparkle')}<div><b style="font-weight:500">${esc(s.name)}</b><div class="small muted">Serviço</div></div></a>`).join('')
          || '<div class="state small" style="padding:1rem">Nada encontrado</div>';
        res.classList.add('show');
      } catch (e) { toast(e.message, 'err'); }
    }, 200);
  };
  inp.onblur = () => setTimeout(() => res.classList.remove('show'), 200);
  res.onclick = () => { inp.value = ''; res.classList.remove('show'); };
}

// ---------- roteamento ----------
const loaders = {
  overview: () => import('./pages/overview.js'), agenda: () => import('./pages/agenda.js'), clientes: () => import('./pages/clients.js'),
  servicos: () => import('./pages/services.js'), profissionais: () => import('./pages/professionals.js'), financeiro: () => import('./pages/finance.js'),
  estoque: () => import('./pages/stock.js'), marketing: () => import('./pages/marketing.js'), relatorios: () => import('./pages/reports.js'), configuracoes: () => import('./pages/settings.js')
};
let renderSeq = 0;
async function route() {
  if (!S.user) return;
  const [path, qs] = (location.hash.slice(2) || 'overview').split('?');
  const page = PAGES.find((p) => p.id === path) || PAGES[0];
  const el = $('#content'); if (!el) return;
  $$('.menu a').forEach((a) => a.classList.toggle('active', a.dataset.page === page.id));
  $('#sidebar')?.classList.remove('open'); $('#scrim')?.classList.remove('show');
  document.title = `${page.label} — ${S.settings?.clinic?.name || 'Painel'}`;
  if (!can(page.mod)) { el.innerHTML = `<div class="state">${icon('lock')}<h3>Acesso restrito</h3><p>Seu perfil (${ROLE[S.user.role]}) não tem acesso a este módulo.</p></div>`; return; }
  const seq = ++renderSeq;
  el.innerHTML = loading();
  try {
    const mod = await loaders[page.id]();
    if (seq !== renderSeq) return;
    el.innerHTML = '';
    await mod.render(el, { params: new URLSearchParams(qs || ''), refreshBadges });
  } catch (e) { console.error(e); if (seq === renderSeq) el.innerHTML = errorState(e.message); }
}
async function refreshBadges() {
  try {
    const d = await api('/dashboard');
    S.badges = { messages: d.new_messages, stock: can('estoque') ? d.low_stock : 0 };
    $$('.menu a').forEach((a) => {
      const k = a.dataset.page === 'clientes' ? 'messages' : a.dataset.page === 'estoque' ? 'stock' : null; if (!k) return;
      a.querySelector('.badge-n')?.remove(); if (S.badges[k]) a.insertAdjacentHTML('beforeend', `<span class="badge-n">${S.badges[k]}</span>`);
    });
  } catch { /* silencioso */ }
}

async function boot() {
  try { const pub = await fetch('/api/public/info').then((r) => r.json()); S.settings = { clinic: pub.clinic, colors: pub.colors }; applyBrand(); } catch { /* segue com padrão */ }
  if (!localStorage.getItem('al_token')) return renderLogin();
  try {
    const me = await api('/me'); S.user = me.user; S.perms = me.perms; S.cache = {};
    S.settings = await api('/settings');
    applyBrand(); renderShell(); route(); refreshBadges();
  } catch (e) { renderLogin(e.status === 401 ? 'Sua sessão expirou. Entre novamente.' : e.message); }
}
export function applyBrand() {
  const c = S.settings?.colors; if (!c) return;
  const r = document.documentElement.style;
  r.setProperty('--rosegold', c.rosegold); r.setProperty('--brown', c.brown); r.setProperty('--nude', c.nude); r.setProperty('--rose', c.rose);
}
window.addEventListener('hashchange', route);
window.addEventListener('al:logout', () => { S.user = null; renderLogin('Sua sessão expirou. Entre novamente.'); });
window.addEventListener('al:brand', () => { applyBrand(); renderShell(); route(); });
boot();
