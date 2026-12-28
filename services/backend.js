// Ligação do site e do painel com o Supabase (login, dados e fotos)
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const BASE = SUPABASE_URL.replace(/\/+$/, '');
const STORE = 'cilios_sessao';
const fail = (status, msg) => Object.assign(new Error(msg), { status });

async function call(path, { method = 'POST', token, body, headers = {}, raw } = {}) {
  if (!BASE || !SUPABASE_KEY) throw fail(503, 'O banco de dados ainda não foi configurado.');
  let r;
  try {
    r = await fetch(BASE + path, {
      method, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
      headers: { apikey: SUPABASE_KEY, ...(raw ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }
    });
  } catch { throw fail(0, 'Sem conexão. Verifique a internet e tente novamente.'); }
  const j = await r.json().catch(() => null);
  if (r.ok) return j;
  // nossas funções mandam a mensagem pronta (P0001) e o código em "details"
  if (j?.code === 'P0001') throw fail(+j.details || 400, j.message);
  throw Object.assign(fail(r.status, 'Não foi possível concluir. Tente novamente.'), { info: j });
}
function rpc(fn, path, { method = 'GET', body } = {}, token) {
  const [caminho, qs] = path.split('?');
  return call(`/rest/v1/rpc/${fn}`, { token, body: { metodo: method, caminho, consulta: Object.fromEntries(new URLSearchParams(qs || '')), corpo: body || {} } });
}

// ---------- site ----------
export const siteApi = (path, opts) => rpc('site_api', path, opts);

// ---------- sessão ----------
const read = () => { try { return JSON.parse(localStorage.getItem(STORE)); } catch { return null; } };
const keep = (j) => localStorage.setItem(STORE, JSON.stringify({ access: j.access_token, refresh: j.refresh_token, exp: Date.now() + j.expires_in * 1000, email: j.user?.email }));
export const hasSession = () => !!read();
const signIn = (email, password) => call('/auth/v1/token?grant_type=password', { body: { email: email.trim(), password } });

export async function login(email, password) {
  try { keep(await signIn(email, password)); }
  catch (e) {
    if (e.status === 400) throw fail(400, 'E-mail ou senha incorretos');
    if (e.status === 429) throw fail(429, 'Muitas tentativas. Aguarde alguns minutos.');
    throw e;
  }
}
export function logout() {
  const s = read(); localStorage.removeItem(STORE);
  if (s) call('/auth/v1/logout?scope=local', { token: s.access }).catch(() => {});
}
let renewing;
async function token(force) {
  const s = read(); if (!s) throw fail(401, 'Sessão expirada. Faça login novamente.');
  if (!force && s.exp - Date.now() > 60000) return s.access;
  // o token de renovação só vale uma vez: chamadas simultâneas (e outras abas) esperam a mesma renovação
  const run = async () => {
    const cur = read(); if (cur && cur.access !== s.access) return cur.access;
    try { const j = await call('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: s.refresh } }); keep(j); return j.access_token; }
    catch (e) { if (e.status >= 400 && e.status < 500 && e.status !== 429) { localStorage.removeItem(STORE); throw fail(401, 'Sessão expirada. Faça login novamente.'); } throw e; }
  };
  renewing ??= (navigator.locks ? navigator.locks.request('cilios_sessao', run) : run()).finally(() => { renewing = null; });
  return renewing;
}

// ---------- painel ----------
export async function painelApi(path, opts = {}) {
  const body = opts.body ? await sendFiles(opts.body) : undefined;
  const go = async (t) => rpc('painel_api', path, { ...opts, body }, t);
  try { return await go(await token()); }
  catch (e) { if (e.status === 401 && e.info) return go(await token(true)); throw e; }
}
export async function changePassword(current, password) {
  try { keep(await signIn(read()?.email || '', current)); } catch (e) { throw e.status === 400 ? fail(400, 'Senha atual incorreta') : e; }
  try { await call('/auth/v1/user', { method: 'PUT', token: await token(), body: { password } }); }
  catch (e) { throw e.status === 422 ? fail(422, 'Senha recusada: use uma senha diferente da atual e mais forte.') : e; }
}

// ---------- fotos e vídeos ----------
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
async function upload(dataUrl) {
  const blob = await (await fetch(dataUrl)).blob(); const ext = EXT[blob.type];
  if (!ext) throw fail(400, 'Formato não suportado (use JPG, PNG, WEBP, GIF, MP4, MOV ou WEBM)');
  const file = `${Date.now()}-${crypto.randomUUID()}.${ext}`;
  try { await call(`/storage/v1/object/midia/${file}`, { token: await token(), raw: blob, headers: { 'Content-Type': blob.type, 'Cache-Control': 'max-age=31536000' } }); }
  catch (e) { throw e.info ? fail(e.status, 'Não foi possível enviar o arquivo (limite de 12 MB).') : e; }
  return `${BASE}/storage/v1/object/public/midia/${file}`;
}
// troca arquivos escolhidos no formulário (data:...) pelo endereço da foto já enviada
async function sendFiles(v) {
  if (typeof v === 'string') return v.startsWith('data:') ? upload(v) : v;
  if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
  const out = {}; for (const [k, x] of Object.entries(v)) out[k] = await sendFiles(x);
  return out;
}
