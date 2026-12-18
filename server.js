// Atelier Lumière — servidor HTTP + API REST (sem dependências externas)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { openDb, verifyPassword, hashPassword, DEFAULT_SETTINGS, ymd } from './db.js';
import * as integrations from './integrations/index.js';

const args = process.argv.slice(2);
const db = openDb({ reset: args.includes('--reset') || args.includes('--reset-only') });
if (args.includes('--reset-only')) { console.log('Banco recriado com dados demonstrativos.'); process.exit(0); }

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = path.resolve('public');
const UPLOADS = path.resolve('uploads');
fs.mkdirSync(UPLOADS, { recursive: true });

// ---------- segredo do token ----------
const SECRET_FILE = path.resolve('data', 'secret.key');
if (!fs.existsSync(SECRET_FILE)) fs.writeFileSync(SECRET_FILE, crypto.randomBytes(48).toString('hex'));
const SECRET = process.env.APP_SECRET || fs.readFileSync(SECRET_FILE, 'utf8');
const b64u = (s) => Buffer.from(s).toString('base64url');
const sign = (data) => crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
function makeToken(user) {
  const body = b64u(JSON.stringify({ uid: user.id, role: user.role, exp: Date.now() + 1000 * 60 * 60 * 12 }));
  return `${body}.${sign(body)}`;
}
function readToken(tok) {
  if (!tok || !tok.includes('.')) return null;
  const [body, sig] = tok.split('.');
  const exp = sign(body);
  if (sig.length !== exp.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(exp))) return null;
  try { const p = JSON.parse(Buffer.from(body, 'base64url').toString()); return p.exp > Date.now() ? p : null; } catch { return null; }
}

// ---------- permissões ----------
// níveis: 'w' leitura+escrita, 'r' somente leitura
export const PERMS = {
  admin: { '*': 'w' },
  gerente: { overview: 'w', agenda: 'w', clientes: 'w', servicos: 'w', profissionais: 'w', financeiro: 'w', estoque: 'w', marketing: 'w', relatorios: 'w', configuracoes: 'r' },
  profissional: { overview: 'r', agenda: 'w', clientes: 'r', servicos: 'r', profissionais: 'r', estoque: 'r' }
};
function can(user, mod, level = 'r') {
  const p = PERMS[user.role] || {}; const v = p['*'] || p[mod];
  return level === 'r' ? !!v : v === 'w';
}

// ---------- helpers ----------
class HttpError extends Error { constructor(status, msg, extra) { super(msg); this.status = status; this.extra = extra; } }
const now = () => new Date();
const pad = (n) => String(n).padStart(2, '0');
const toMin = (t) => (t ? +t.slice(0, 2) * 60 + +t.slice(3, 5) : 0);
const toHM = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const getSettings = () => {
  const out = structuredClone(DEFAULT_SETTINGS);
  for (const { key, value } of db.prepare('SELECT key,value FROM settings').all()) {
    const v = JSON.parse(value); out[key] = (v && typeof v === 'object' && !Array.isArray(v)) ? { ...out[key], ...v } : v;
  }
  return out;
};
function publicSettings(st) {
  const s = structuredClone(st);
  for (const k of ['whatsapp', 'instagram']) { const i = s.integrations[k]; if (i) { i.token_set = !!i.token; i.token = i.token ? '__saved__' : ''; } }
  return s;
}
const logActivity =(kind, text, user) => db.prepare('INSERT INTO activity(kind,text,user_name) VALUES(?,?,?)').run(kind, text, user?.name || 'Sistema');
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const isTime = (s) => /^\d{2}:\d{2}$/.test(s || '');

function send(res, status, data, headers = {}) {
  const body = typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...SEC_HEADERS, ...headers });
  res.end(body);
}
const SEC_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'SAMEORIGIN' };

function readBody(req, limit = 15 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new HttpError(413, 'Arquivo muito grande')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { if (!chunks.length) return resolve({}); try { resolve(JSON.parse(Buffer.concat(chunks).toString())); } catch { reject(new HttpError(400, 'JSON inválido')); } });
    req.on('error', reject);
  });
}

// ---------- recursos CRUD genéricos ----------
const R = {
  services: { mod: 'servicos', cols: ['name', 'category', 'short', 'description', 'duration', 'price', 'photo', 'featured', 'sort', 'active'], required: ['name', 'duration', 'price'], order: 'sort, name' },
  professionals: { mod: 'profissionais', cols: ['name', 'role_title', 'photo', 'bio', 'specialties', 'service_ids', 'certifications', 'commission', 'schedule', 'color', 'phone', 'email', 'active'], json: ['specialties', 'service_ids', 'certifications', 'schedule'], required: ['name'], order: 'name' },
  clients: { mod: 'clientes', cols: ['name', 'phone', 'email', 'birthdate', 'preferences', 'notes', 'tags', 'source'], json: ['tags'], required: ['name'], order: 'name' },
  appointments: { mod: 'agenda', cols: ['client_id', 'professional_id', 'service_id', 'date', 'start', 'duration', 'price', 'status', 'payment_method', 'notes', 'source'], required: ['client_id', 'professional_id', 'service_id', 'date', 'start'], order: 'date DESC, start DESC', scoped: true },
  blocks: { mod: 'agenda', cols: ['professional_id', 'date', 'start', 'end', 'reason'], required: ['date'], order: 'date DESC', scoped: true },
  transactions: { mod: 'financeiro', cols: ['type', 'description', 'category', 'amount', 'method', 'status', 'due_date', 'paid_date', 'professional_id', 'service_id', 'client_id', 'notes'], required: ['type', 'description', 'amount', 'due_date'], order: 'due_date DESC, id DESC' },
  suppliers: { mod: 'estoque', cols: ['name', 'contact', 'phone', 'email', 'notes'], required: ['name'], order: 'name' },
  products: { mod: 'estoque', cols: ['name', 'category', 'unit', 'quantity', 'min_quantity', 'cost', 'supplier_id', 'sku'], required: ['name'], order: 'name' },
  stock_movements: { mod: 'estoque', cols: ['product_id', 'type', 'quantity', 'unit_cost', 'reason', 'date'], required: ['product_id', 'type', 'quantity', 'date'], order: 'date DESC, id DESC', noUpdate: true },
  media: { mod: 'marketing', cols: ['name', 'category', 'kind', 'url', 'tags'], required: ['name', 'url'], order: 'id DESC' },
  campaigns: { mod: 'marketing', cols: ['name', 'objective', 'start_date', 'end_date', 'audience', 'budget', 'spent', 'leads', 'bookings', 'results', 'status'], required: ['name'], order: 'start_date DESC' },
  posts: { mod: 'marketing', cols: ['title', 'format', 'caption', 'hashtags', 'media_url', 'date', 'time', 'status', 'campaign_id'], required: ['title', 'date'], order: 'date, time' },
  ideas: { mod: 'marketing', cols: ['title', 'format', 'category', 'description', 'used'], required: ['title'], order: 'used, id DESC' },
  social_metrics: { mod: 'marketing', cols: ['period', 'followers', 'reach', 'engagement', 'likes', 'comments', 'whatsapp_clicks', 'conversions', 'source'], required: ['period'], order: 'period' },
  messages: { mod: 'clientes', cols: ['name', 'email', 'phone', 'subject', 'message', 'status'], required: ['name', 'message'], order: 'id DESC' },
  users: { mod: 'usuarios', cols: ['name', 'email', 'role', 'professional_id', 'active'], required: ['name', 'email', 'role'], order: 'name', hidden: ['password_hash'] }
};

const LIST_SQL = {
  appointments: `SELECT a.*, c.name client_name, c.phone client_phone, c.email client_email, s.name service_name, p.name professional_name, p.color professional_color
    FROM appointments a JOIN clients c ON c.id=a.client_id JOIN services s ON s.id=a.service_id JOIN professionals p ON p.id=a.professional_id`,
  clients: `SELECT c.*,
    (SELECT MAX(date) FROM appointments WHERE client_id=c.id AND status='concluido') last_visit,
    (SELECT MIN(date||' '||start) FROM appointments WHERE client_id=c.id AND status IN ('pendente','confirmado') AND date>=date('now','localtime')) next_appointment,
    (SELECT COUNT(*) FROM appointments WHERE client_id=c.id AND status='concluido') visits,
    (SELECT COUNT(*) FROM appointments WHERE client_id=c.id AND status='faltou') no_shows,
    (SELECT COALESCE(SUM(amount),0) FROM transactions WHERE client_id=c.id AND type='entrada' AND status='pago') total_spent
    FROM clients c`,
  products: `SELECT pr.*, s.name supplier_name FROM products pr LEFT JOIN suppliers s ON s.id=pr.supplier_id`,
  stock_movements: `SELECT m.*, p.name product_name, p.unit FROM stock_movements m JOIN products p ON p.id=m.product_id`,
  transactions: `SELECT t.*, p.name professional_name, s.name service_name, c.name client_name FROM transactions t LEFT JOIN professionals p ON p.id=t.professional_id LEFT JOIN services s ON s.id=t.service_id LEFT JOIN clients c ON c.id=t.client_id`,
  blocks: `SELECT b.*, p.name professional_name FROM blocks b LEFT JOIN professionals p ON p.id=b.professional_id`
};
const ALIAS = { appointments: 'a', clients: 'c', products: 'pr', stock_movements: 'm', transactions: 't', blocks: 'b' };

function decode(name, row) {
  if (!row) return row;
  const def = R[name]; const out = { ...row };
  for (const k of def.json || []) { try { out[k] = JSON.parse(out[k] ?? 'null'); } catch { /* keep */ } }
  for (const k of def.hidden || []) delete out[k];
  return out;
}
function pickCols(name, body) {
  const def = R[name]; const out = {};
  for (const c of def.cols) if (body[c] !== undefined) {
    let v = body[c];
    if ((def.json || []).includes(c)) v = JSON.stringify(v ?? null);
    if (typeof v === 'boolean') v = v ? 1 : 0;
    if (v === '') v = null;
    out[c] = v;
  }
  return out;
}

function listResource(name, user, q) {
  const def = R[name]; const a = ALIAS[name];
  const col = (c) => (a ? `${a}.${c}` : c);
  let sql = LIST_SQL[name] || `SELECT * FROM ${name}`; const where = []; const params = [];
  if (def.scoped && user.role === 'profissional') {
    where.push(name === 'blocks' ? `(${col('professional_id')} IS NULL OR ${col('professional_id')}=?)` : `${col('professional_id')}=?`);
    params.push(user.professional_id || -1);
  }
  const dateCol = { appointments: 'date', transactions: 'due_date', blocks: 'date', posts: 'date', stock_movements: 'date' }[name];
  if (dateCol && isDate(q.from)) { where.push(`${col(dateCol)}>=?`); params.push(q.from); }
  if (dateCol && isDate(q.to)) { where.push(`${col(dateCol)}<=?`); params.push(q.to); }
  for (const f of ['client_id', 'professional_id', 'product_id', 'status', 'type']) if (q[f] && def.cols.includes(f)) { where.push(`${col(f)}=?`); params.push(q[f]); }
  if (where.length) sql += ' WHERE ' + where.join(' AND ');
  sql += ' ORDER BY ' + def.order.split(',').map((s) => (a ? `${a}.${s.trim()}` : s.trim())).join(', ');
  if (q.limit) sql += ` LIMIT ${Math.min(5000, parseInt(q.limit) || 100)}`;
  return db.prepare(sql).all(...params).map((r) => decode(name, r));
}
function getOne(name, id) {
  const a = ALIAS[name];
  const sql = (LIST_SQL[name] || `SELECT * FROM ${name}`) + ` WHERE ${a ? a + '.' : ''}id=?`;
  return decode(name, db.prepare(sql).get(id));
}

// --- disponibilidade de horários ---
function professionalsFor(serviceId, onlyId) {
  return db.prepare('SELECT * FROM professionals WHERE active=1').all()
    .map((p) => ({ ...p, service_ids: JSON.parse(p.service_ids || '[]'), schedule: JSON.parse(p.schedule || '{}') }))
    .filter((p) => (!serviceId || p.service_ids.includes(+serviceId)) && (!onlyId || p.id === +onlyId));
}
function availability({ date, service_id, professional_id, duration, exclude_id, ignoreLead = false }) {
  if (!isDate(date)) throw new HttpError(400, 'Data inválida');
  const st = getSettings();
  const svc = service_id ? db.prepare('SELECT * FROM services WHERE id=?').get(service_id) : null;
  const dur = +duration || svc?.duration || 60;
  const dow = new Date(date + 'T12:00:00').getDay();
  const h = st.hours[dow]; if (!h || !h.open) return [];
  const interval = +st.preferences.slot_interval || 30;
  const today = ymd(now()); if (date < today && !ignoreLead) return [];
  const minStart = date === today && !ignoreLead ? now().getHours() * 60 + now().getMinutes() + (+st.preferences.booking_min_hours || 0) * 60 : 0;
  const slots = new Map();
  for (const p of professionalsFor(service_id, professional_id)) {
    const sc = p.schedule[dow]; if (!sc || !sc.on) continue;
    const from = Math.max(toMin(h.start), toMin(sc.start)); const to = Math.min(toMin(h.end), toMin(sc.end));
    const busy = db.prepare(`SELECT start, duration FROM appointments WHERE professional_id=? AND date=? AND status NOT IN ('cancelado','faltou') AND id<>?`).all(p.id, date, exclude_id || 0)
      .map((a) => [toMin(a.start), toMin(a.start) + a.duration]);
    const blocks = db.prepare('SELECT start, end FROM blocks WHERE date=? AND (professional_id IS NULL OR professional_id=?)').all(date, p.id);
    if (blocks.some((b) => !b.start)) continue;
    blocks.forEach((b) => busy.push([toMin(b.start), toMin(b.end || '23:59')]));
    for (let t = from; t + dur <= to; t += interval) {
      if (t < minStart) continue;
      if (busy.some(([s, e]) => t < e && t + dur > s)) continue;
      const k = toHM(t); if (!slots.has(k)) slots.set(k, []); slots.get(k).push({ id: p.id, name: p.name });
    }
  }
  return [...slots.entries()].sort().map(([time, professionals]) => ({ time, professionals }));
}
function checkConflict(a, excludeId) {
  const s = toMin(a.start), e = s + (+a.duration);
  const clash = db.prepare(`SELECT a.start, a.duration, c.name FROM appointments a JOIN clients c ON c.id=a.client_id WHERE a.professional_id=? AND a.date=? AND a.status NOT IN ('cancelado','faltou') AND a.id<>?`).all(a.professional_id, a.date, excludeId || 0)
    .find((x) => s < toMin(x.start) + x.duration && e > toMin(x.start));
  if (clash) return `Conflito com ${clash.name} às ${clash.start}`;
  const bl = db.prepare('SELECT * FROM blocks WHERE date=? AND (professional_id IS NULL OR professional_id=?)').all(a.date, a.professional_id)
    .find((b) => !b.start || (s < toMin(b.end || '23:59') && e > toMin(b.start)));
  if (bl) return `Horário bloqueado${bl.reason ? ': ' + bl.reason : ''}`;
  return null;
}

// --- regras de negócio pós-gravação ---
function syncAppointmentFinance(id, user) {
  const a = getOne('appointments', id); if (!a) return;
  const tx = db.prepare('SELECT * FROM transactions WHERE appointment_id=?').get(id);
  if (a.status === 'concluido') {
    if (!tx) db.prepare(`INSERT INTO transactions(type,description,category,amount,method,status,due_date,paid_date,appointment_id,professional_id,service_id,client_id) VALUES('entrada',?, 'Atendimento',?,?, 'pago',?,?,?,?,?,?)`)
      .run(a.service_name, a.price, a.payment_method || 'pix', a.date, a.date, a.id, a.professional_id, a.service_id, a.client_id);
    else db.prepare('UPDATE transactions SET amount=?, method=?, professional_id=?, service_id=?, client_id=? WHERE id=?').run(a.price, a.payment_method || tx.method, a.professional_id, a.service_id, a.client_id, tx.id);
  } else if (tx) db.prepare('DELETE FROM transactions WHERE id=?').run(tx.id);
}
const STATUS_TXT = { pendente: 'Agendamento pendente', confirmado: 'Presença confirmada', concluido: 'Atendimento concluído', cancelado: 'Agendamento cancelado', faltou: 'Falta registrada' };

function beforeSave(name, data, existing, user) {
  if (name === 'appointments') {
    const merged = { ...existing, ...data };
    if (user.role === 'profissional') {
      if (+merged.professional_id !== +user.professional_id) throw new HttpError(403, 'Você só pode gerenciar a sua própria agenda');
    }
    if (!isDate(merged.date) || !isTime(merged.start)) throw new HttpError(400, 'Data ou horário inválido');
    const svc = db.prepare('SELECT * FROM services WHERE id=?').get(merged.service_id);
    if (!svc) throw new HttpError(400, 'Procedimento inválido');
    if (!merged.duration) data.duration = merged.duration = svc.duration;
    if (merged.price == null) data.price = merged.price = svc.price;
    if (!['cancelado', 'faltou'].includes(merged.status || 'pendente') && !data.__force) {
      const c = checkConflict(merged, existing?.id); if (c) throw new HttpError(409, c);
    }
  }
  if (name === 'blocks' && user.role === 'profissional' && +data.professional_id !== +user.professional_id) throw new HttpError(403, 'Bloqueie apenas a sua agenda');
  if (name === 'stock_movements') {
    const p = db.prepare('SELECT * FROM products WHERE id=?').get(data.product_id);
    if (!p) throw new HttpError(400, 'Produto inválido');
    if (!(+data.quantity > 0)) throw new HttpError(400, 'Quantidade deve ser maior que zero');
    if (data.type === 'saida' && +data.quantity > p.quantity) throw new HttpError(400, `Estoque insuficiente (disponível: ${p.quantity} ${p.unit})`);
    data.user_name = user.name;
  }
  if (name === 'transactions') {
    if (!['entrada', 'despesa'].includes(data.type ?? existing?.type)) throw new HttpError(400, 'Tipo inválido');
    const st = data.status ?? existing?.status;
    if (st === 'pago' && !(data.paid_date ?? existing?.paid_date)) data.paid_date = data.due_date ?? existing?.due_date ?? ymd(now());
    if (st === 'pendente') data.paid_date = null;
  }
  if (name === 'users') {
    if (data.email) data.email = String(data.email).trim().toLowerCase();
    if (data.role && !['admin', 'gerente', 'profissional'].includes(data.role)) throw new HttpError(400, 'Perfil inválido');
  }
  if (name === 'media' && typeof data.url === 'string' && data.url.startsWith('data:')) data.url = saveUpload(data.url, data.name);
  if (name === 'professionals' && typeof data.photo === 'string' && data.photo.startsWith('data:')) data.photo = saveUpload(data.photo, data.name);
  if (name === 'services' && typeof data.photo === 'string' && data.photo.startsWith('data:')) data.photo = saveUpload(data.photo, data.name);
}
function afterSave(name, id, prev, user, created) {
  if (name === 'appointments') {
    const a = getOne('appointments', id);
    if (created) logActivity('booking', `Novo agendamento: ${a.client_name} — ${a.service_name} (${a.date.split('-').reverse().join('/')} ${a.start})`, user);
    else if (prev && prev.status !== a.status) logActivity(a.status, `${STATUS_TXT[a.status]}: ${a.client_name} — ${a.service_name}`, user);
    syncAppointmentFinance(id, user);
  }
  if (name === 'stock_movements' && created) {
    const m = db.prepare('SELECT * FROM stock_movements WHERE id=?').get(id);
    db.prepare('UPDATE products SET quantity = quantity + ? WHERE id=?').run(m.type === 'entrada' ? m.quantity : -m.quantity, m.product_id);
    if (m.type === 'entrada' && m.unit_cost) db.prepare('UPDATE products SET cost=? WHERE id=?').run(m.unit_cost, m.product_id);
    const p = db.prepare('SELECT * FROM products WHERE id=?').get(m.product_id);
    logActivity('stock', `${m.type === 'entrada' ? 'Entrada' : 'Saída'} de estoque: ${m.quantity} ${p.unit} — ${p.name}`, user);
  }
  if (name === 'clients' && created) { const c = db.prepare('SELECT name FROM clients WHERE id=?').get(id); logActivity('client', `Nova cliente cadastrada: ${c.name}`, user); }
  if (name === 'transactions' && created) { const t = db.prepare('SELECT * FROM transactions WHERE id=?').get(id); logActivity('finance', `${t.type === 'entrada' ? 'Entrada' : 'Despesa'} registrada: ${t.description} (R$ ${t.amount.toFixed(2).replace('.', ',')})`, user); }
}
function saveUpload(dataUrl, name = 'arquivo') {
  const m = /^data:([\w/+.-]+);base64,(.+)$/.exec(dataUrl);
  if (!m) throw new HttpError(400, 'Arquivo inválido');
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'image/svg+xml': 'svg' }[m[1]];
  if (!ext) throw new HttpError(400, 'Formato não suportado (use JPG, PNG, WEBP, GIF, SVG, MP4 ou WEBM)');
  const file = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${String(name).toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').slice(0, 30)}.${ext}`;
  fs.writeFileSync(path.join(UPLOADS, file), Buffer.from(m[2], 'base64'));
  return `/uploads/${file}`;
}

function createResource(name, body, user) {
  const def = R[name]; const data = pickCols(name, body); data.__force = body.force;
  for (const f of def.required) if (data[f] == null || data[f] === '') throw new HttpError(400, `Campo obrigatório: ${f}`);
  beforeSave(name, data, null, user);
  delete data.__force;
  if (name === 'users') {
    if (!body.password || String(body.password).length < 6) throw new HttpError(400, 'A senha deve ter pelo menos 6 caracteres');
    data.password_hash = hashPassword(String(body.password));
  }
  const keys = Object.keys(data);
  try {
    const r = db.prepare(`INSERT INTO ${name}(${keys.join(',')}) VALUES(${keys.map(() => '?').join(',')})`).run(...keys.map((k) => data[k]));
    const id = Number(r.lastInsertRowid);
    afterSave(name, id, null, user, true);
    return getOne(name, id);
  } catch (e) { if (String(e.message).includes('UNIQUE')) throw new HttpError(409, 'Registro duplicado (ex.: e-mail já cadastrado)'); throw e; }
}
function updateResource(name, id, body, user) {
  const def = R[name]; if (def.noUpdate) throw new HttpError(405, 'Movimentações não podem ser editadas; registre um ajuste.');
  const prev = getOne(name, id); if (!prev) throw new HttpError(404, 'Registro não encontrado');
  if (def.scoped && user.role === 'profissional' && prev.professional_id && +prev.professional_id !== +user.professional_id) throw new HttpError(403, 'Sem permissão para este registro');
  const raw = db.prepare(`SELECT * FROM ${name} WHERE id=?`).get(id);
  const data = pickCols(name, body); data.__force = body.force;
  beforeSave(name, data, raw, user); delete data.__force;
  if (name === 'users' && body.password) {
    if (String(body.password).length < 6) throw new HttpError(400, 'A senha deve ter pelo menos 6 caracteres');
    data.password_hash = hashPassword(String(body.password));
  }
  if (name === 'users' && +id === +user.id && (data.role && data.role !== 'admin' || data.active === 0)) throw new HttpError(400, 'Você não pode remover o próprio acesso de administrador');
  const keys = Object.keys(data);
  if (keys.length) db.prepare(`UPDATE ${name} SET ${keys.map((k) => `${k}=?`).join(',')} WHERE id=?`).run(...keys.map((k) => data[k]), id);
  afterSave(name, id, prev, user, false);
  return getOne(name, id);
}
function deleteResource(name, id, user) {
  const prev = getOne(name, id); if (!prev) throw new HttpError(404, 'Registro não encontrado');
  if (R[name].scoped && user.role === 'profissional' && prev.professional_id && +prev.professional_id !== +user.professional_id) throw new HttpError(403, 'Sem permissão');
  if (name === 'users' && +id === +user.id) throw new HttpError(400, 'Você não pode excluir o próprio usuário');
  if (name === 'stock_movements') db.prepare('UPDATE products SET quantity = quantity - ? WHERE id=?').run(prev.type === 'entrada' ? prev.quantity : -prev.quantity, prev.product_id);
  if (name === 'services' || name === 'professionals') {
    const used = db.prepare(`SELECT COUNT(*) n FROM appointments WHERE ${name === 'services' ? 'service_id' : 'professional_id'}=?`).get(id).n;
    if (used) { db.prepare(`UPDATE ${name} SET active=0 WHERE id=?`).run(id); return { archived: true, message: 'Registro possui histórico e foi desativado em vez de excluído.' }; }
  }
  if (name === 'appointments') db.prepare('DELETE FROM transactions WHERE appointment_id=?').run(id);
  if (name === 'clients') db.prepare('DELETE FROM transactions WHERE client_id=? AND appointment_id IS NOT NULL').run(id);
  db.prepare(`DELETE FROM ${name} WHERE id=?`).run(id);
  return { ok: true };
}

// ---------- estatísticas / relatórios ----------
function monthsBack(n) {
  const out = []; const d = now();
  for (let i = n - 1; i >= 0; i--) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); out.push(`${x.getFullYear()}-${pad(x.getMonth() + 1)}`); }
  return out;
}
function availableMinutes(from, to, profId) {
  const st = getSettings(); let total = 0;
  const pros = professionalsFor(null, profId);
  for (let d = new Date(from + 'T12:00:00'); ymd(d) <= to; d.setDate(d.getDate() + 1)) {
    const dow = d.getDay(); const h = st.hours[dow]; if (!h?.open) continue;
    for (const p of pros) { const sc = p.schedule[dow]; if (!sc?.on) continue; total += Math.max(0, Math.min(toMin(h.end), toMin(sc.end)) - Math.max(toMin(h.start), toMin(sc.start))); }
  }
  return total;
}
function stats(from, to, profId) {
  const pf = profId ? ' AND professional_id=' + (+profId) : '';
  const one = (sql, ...p) => db.prepare(sql).get(...p);
  const all = (sql, ...p) => db.prepare(sql).all(...p);
  const revenue = one(`SELECT COALESCE(SUM(amount),0) v FROM transactions WHERE type='entrada' AND status='pago' AND paid_date BETWEEN ? AND ?${pf}`, from, to).v;
  const expenses = profId ? 0 : one(`SELECT COALESCE(SUM(amount),0) v FROM transactions WHERE type='despesa' AND status='pago' AND paid_date BETWEEN ? AND ?`, from, to).v;
  const byStatus = Object.fromEntries(all(`SELECT status, COUNT(*) n FROM appointments WHERE date BETWEEN ? AND ?${pf} GROUP BY status`, from, to).map((r) => [r.status, r.n]));
  const total = Object.values(byStatus).reduce((a, b) => a + b, 0);
  const done = byStatus.concluido || 0;
  const apptRevenue = one(`SELECT COALESCE(SUM(price),0) v FROM appointments WHERE status='concluido' AND date BETWEEN ? AND ?${pf}`, from, to).v;
  const booked = one(`SELECT COALESCE(SUM(duration),0) v FROM appointments WHERE status NOT IN ('cancelado','faltou') AND date BETWEEN ? AND ?${pf}`, from, to).v;
  const avail = availableMinutes(from, to, profId);
  const newClients = one(`SELECT COUNT(*) n FROM clients WHERE date(created_at) BETWEEN ? AND ?`, from, to).n;
  const servedClients = all(`SELECT client_id, COUNT(*) n FROM appointments WHERE status='concluido' AND date BETWEEN ? AND ?${pf} GROUP BY client_id`, from, to);
  const returning = servedClients.filter((c) => c.n > 1 || one(`SELECT COUNT(*) n FROM appointments WHERE client_id=? AND status='concluido' AND date<?`, c.client_id, from).n > 0).length;
  const months = monthsBack(12);
  const monthly = months.map((m) => ({
    month: m,
    revenue: one(`SELECT COALESCE(SUM(amount),0) v FROM transactions WHERE type='entrada' AND status='pago' AND substr(paid_date,1,7)=?${pf}`, m).v,
    expenses: profId ? 0 : one(`SELECT COALESCE(SUM(amount),0) v FROM transactions WHERE type='despesa' AND status='pago' AND substr(paid_date,1,7)=?`, m).v,
    new_clients: one(`SELECT COUNT(*) n FROM clients WHERE substr(created_at,1,7)=?`, m).n,
    appointments: one(`SELECT COUNT(*) n FROM appointments WHERE substr(date,1,7)=? AND status<>'cancelado'${pf}`, m).n
  }));
  const topServices = all(`SELECT s.name, COUNT(*) count, COALESCE(SUM(a.price),0) revenue FROM appointments a JOIN services s ON s.id=a.service_id WHERE a.status='concluido' AND a.date BETWEEN ? AND ?${pf.replace('professional_id', 'a.professional_id')} GROUP BY s.id ORDER BY count DESC`, from, to);
  const byProfessional = all(`SELECT p.id, p.name, p.color, p.commission, p.photo,
      SUM(CASE WHEN a.status='concluido' THEN 1 ELSE 0 END) done, COUNT(a.id) total,
      SUM(CASE WHEN a.status='cancelado' THEN 1 ELSE 0 END) cancelled, SUM(CASE WHEN a.status='faltou' THEN 1 ELSE 0 END) no_show,
      COALESCE(SUM(CASE WHEN a.status='concluido' THEN a.price END),0) revenue
      FROM professionals p LEFT JOIN appointments a ON a.professional_id=p.id AND a.date BETWEEN ? AND ?
      WHERE p.active=1${profId ? ' AND p.id=' + (+profId) : ''} GROUP BY p.id ORDER BY revenue DESC`, from, to)
    .map((p) => ({ ...p, commission_value: Math.round(p.revenue * p.commission) / 100, occupancy: (() => { const av = availableMinutes(from, to, p.id); const b = one(`SELECT COALESCE(SUM(duration),0) v FROM appointments WHERE professional_id=? AND status NOT IN ('cancelado','faltou') AND date BETWEEN ? AND ?`, p.id, from, to).v; return av ? Math.round((b / av) * 1000) / 10 : 0; })() }));
  const byMethod = all(`SELECT COALESCE(method,'outro') method, COALESCE(SUM(amount),0) total, COUNT(*) n FROM transactions WHERE type='entrada' AND status='pago' AND paid_date BETWEEN ? AND ?${pf} GROUP BY method ORDER BY total DESC`, from, to);
  const expensesByCategory = profId ? [] : all(`SELECT COALESCE(category,'Outros') category, SUM(amount) total FROM transactions WHERE type='despesa' AND status='pago' AND paid_date BETWEEN ? AND ? GROUP BY category ORDER BY total DESC`, from, to);
  const cancellations = all(`SELECT a.date, a.start, a.status, c.name client_name, s.name service_name, p.name professional_name FROM appointments a JOIN clients c ON c.id=a.client_id JOIN services s ON s.id=a.service_id JOIN professionals p ON p.id=a.professional_id WHERE a.status IN ('cancelado','faltou') AND a.date BETWEEN ? AND ?${pf.replace('professional_id', 'a.professional_id')} ORDER BY a.date DESC`, from, to);
  const topClients = all(`SELECT c.id, c.name, COUNT(*) visits, SUM(a.price) spent FROM appointments a JOIN clients c ON c.id=a.client_id WHERE a.status='concluido' AND a.date BETWEEN ? AND ?${pf.replace('professional_id', 'a.professional_id')} GROUP BY c.id ORDER BY spent DESC LIMIT 10`, from, to);
  return {
    from, to, revenue, expenses, profit: revenue - expenses, total, byStatus, done,
    confirmed: byStatus.confirmado || 0, pending: byStatus.pendente || 0, cancelled: byStatus.cancelado || 0, no_show: byStatus.faltou || 0,
    cancel_rate: total ? Math.round(((byStatus.cancelado || 0) / total) * 1000) / 10 : 0,
    avg_ticket: done ? apptRevenue / done : 0, occupancy: avail ? Math.round((booked / avail) * 1000) / 10 : 0,
    new_clients: newClients, served_clients: servedClients.length, returning_clients: returning,
    return_rate: servedClients.length ? Math.round((returning / servedClients.length) * 1000) / 10 : 0,
    monthly, topServices, byProfessional, byMethod, expensesByCategory, cancellations, topClients
  };
}
function dashboard(user, q) {
  const today = ymd(now()); const d = now();
  const monthStart = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;
  const monthEnd = ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  const from = isDate(q.from) ? q.from : monthStart; const to = isDate(q.to) ? q.to : monthEnd;
  const profId = user.role === 'profissional' ? user.professional_id : null;
  const pf = profId ? ' AND a.professional_id=' + (+profId) : '';
  const s = stats(from, to, profId);
  s.revenue_today = db.prepare(`SELECT COALESCE(SUM(amount),0) v FROM transactions WHERE type='entrada' AND status='pago' AND paid_date=?${profId ? ' AND professional_id=' + (+profId) : ''}`).get(today).v;
  s.revenue_month = db.prepare(`SELECT COALESCE(SUM(amount),0) v FROM transactions WHERE type='entrada' AND status='pago' AND paid_date BETWEEN ? AND ?${profId ? ' AND professional_id=' + (+profId) : ''}`).get(monthStart, monthEnd).v;
  s.today_count = db.prepare(`SELECT COUNT(*) n FROM appointments a WHERE date=? AND status<>'cancelado'${pf}`).get(today).n;
  s.upcoming = db.prepare(`${LIST_SQL.appointments} WHERE (a.date>? OR (a.date=? AND a.start>=?)) AND a.status IN ('pendente','confirmado')${pf} ORDER BY a.date, a.start LIMIT 8`).all(today, today, toHM(d.getHours() * 60 + d.getMinutes()));
  s.activity = db.prepare('SELECT * FROM activity ORDER BY created_at DESC, id DESC LIMIT 10').all();
  if (!profId) {
    s.receivable = db.prepare(`SELECT COALESCE(SUM(amount),0) v, COUNT(*) n FROM transactions WHERE type='entrada' AND status='pendente'`).get();
    s.payable = db.prepare(`SELECT COALESCE(SUM(amount),0) v, COUNT(*) n FROM transactions WHERE type='despesa' AND status='pendente'`).get();
    s.overdue = db.prepare(`SELECT COUNT(*) n FROM transactions WHERE type='despesa' AND status='pendente' AND due_date<?`).get(today).n;
  }
  s.low_stock = db.prepare('SELECT COUNT(*) n FROM products WHERE quantity<=min_quantity').get().n;
  s.new_messages = db.prepare(`SELECT COUNT(*) n FROM messages WHERE status='nova'`).get().n;
  s.birthdays = db.prepare(`SELECT id, name, birthdate FROM clients WHERE substr(birthdate,6,2)=? ORDER BY substr(birthdate,9,2)`).all(pad(d.getMonth() + 1));
  return s;
}

// ---------- API pública ----------
function publicInfo() {
  const st = getSettings();
  return {
    clinic: st.clinic, colors: st.colors, hours: st.hours, testimonials: st.testimonials, certifications: st.certifications,
    booking: { max_days: st.preferences.booking_max_days, whatsapp: st.clinic.whatsapp },
    services: db.prepare('SELECT id,name,category,short,description,duration,price,photo,featured FROM services WHERE active=1 ORDER BY sort,name').all(),
    professionals: db.prepare('SELECT id,name,role_title,photo,bio,specialties,service_ids,certifications FROM professionals WHERE active=1 ORDER BY id').all()
      .map((p) => ({ ...p, specialties: JSON.parse(p.specialties), service_ids: JSON.parse(p.service_ids), certifications: JSON.parse(p.certifications) })),
    gallery: db.prepare(`SELECT name,url FROM media WHERE category='Antes e depois' AND kind='imagem' ORDER BY id LIMIT 8`).all()
  };
}
function availableDays(q) {
  const st = getSettings(); const out = [];
  const [y, m] = String(q.month || '').split('-').map(Number); if (!y || !m) throw new HttpError(400, 'Mês inválido');
  const last = new Date(y, m, 0).getDate(); const max = ymd(new Date(Date.now() + st.preferences.booking_max_days * 864e5));
  for (let d = 1; d <= last; d++) {
    const date = `${y}-${pad(m)}-${pad(d)}`; if (date > max) break;
    if (availability({ date, service_id: q.service_id, professional_id: q.professional_id }).length) out.push(date);
  }
  return out;
}
const rate = new Map();
function rateLimit(req, key, max, windowMs) {
  const ip = req.socket.remoteAddress + key; const t = Date.now();
  const arr = (rate.get(ip) || []).filter((x) => t - x < windowMs); arr.push(t); rate.set(ip, arr);
  if (arr.length > max) throw new HttpError(429, 'Muitas tentativas. Aguarde alguns minutos.');
}
function publicBooking(body) {
  const name = String(body.name || '').trim(), phone = String(body.phone || '').trim(), email = String(body.email || '').trim().toLowerCase();
  if (name.length < 3) throw new HttpError(400, 'Informe seu nome completo');
  if (phone.replace(/\D/g, '').length < 10) throw new HttpError(400, 'Informe um telefone válido com DDD');
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, 'E-mail inválido');
  const slots = availability({ date: body.date, service_id: body.service_id, professional_id: body.professional_id || null });
  const slot = slots.find((s) => s.time === body.start);
  if (!slot) throw new HttpError(409, 'Este horário acabou de ser preenchido. Escolha outro, por favor.');
  const pro = body.professional_id ? slot.professionals.find((p) => p.id === +body.professional_id) : slot.professionals[0];
  if (!pro) throw new HttpError(409, 'Profissional indisponível neste horário.');
  const digits = phone.replace(/\D/g, '');
  let client = db.prepare(`SELECT * FROM clients WHERE replace(replace(replace(replace(replace(phone,'(',''),')',''),' ',''),'-',''),'+','') LIKE ?`).get('%' + digits.slice(-9));
  const sysUser = { name: 'Site', role: 'admin' };
  if (!client) client = createResource('clients', { name, phone, email, source: 'site', tags: [] }, sysUser);
  else if (email && !client.email) db.prepare('UPDATE clients SET email=? WHERE id=?').run(email, client.id);
  const st = getSettings();
  const appt = createResource('appointments', { client_id: client.id, professional_id: pro.id, service_id: +body.service_id, date: body.date, start: body.start, status: st.preferences.auto_confirm_site ? 'confirmado' : 'pendente', notes: String(body.notes || '').slice(0, 500), source: 'site' }, sysUser);
  return { id: appt.id, date: appt.date, start: appt.start, service: appt.service_name, professional: appt.professional_name, price: appt.price, duration: appt.duration, status: appt.status, client: appt.client_name, whatsapp: st.clinic.whatsapp };
}

// ---------- roteamento ----------
async function api(req, res, url) {
  const p = url.pathname.replace(/^\/api/, ''); const m = req.method; const q = Object.fromEntries(url.searchParams);
  // públicas
  if (p === '/public/info' && m === 'GET') return send(res, 200, publicInfo());
  if (p === '/public/days' && m === 'GET') return send(res, 200, availableDays(q));
  if (p === '/public/slots' && m === 'GET') return send(res, 200, availability(q));
  if (p === '/public/appointments' && m === 'POST') { rateLimit(req, 'book', 10, 6e5); return send(res, 201, publicBooking(await readBody(req, 1e5))); }
  if (p === '/public/contact' && m === 'POST') {
    rateLimit(req, 'contact', 5, 6e5); const b = await readBody(req, 1e5);
    if (!b.name || !b.message || (!b.email && !b.phone)) throw new HttpError(400, 'Preencha nome, mensagem e um contato');
    db.prepare('INSERT INTO messages(name,email,phone,subject,message) VALUES(?,?,?,?,?)').run(String(b.name).slice(0, 120), String(b.email || '').slice(0, 120), String(b.phone || '').slice(0, 40), String(b.subject || '').slice(0, 120), String(b.message).slice(0, 2000));
    logActivity('message', `Nova mensagem de contato: ${b.name}`, { name: 'Site' });
    return send(res, 201, { ok: true });
  }
  if (p === '/auth/login' && m === 'POST') {
    rateLimit(req, 'login', 10, 6e5); const b = await readBody(req, 1e4);
    const u = db.prepare('SELECT * FROM users WHERE email=?').get(String(b.email || '').trim().toLowerCase());
    if (!u || !u.active || !verifyPassword(String(b.password || ''), u.password_hash)) throw new HttpError(401, 'E-mail ou senha incorretos');
    db.prepare(`UPDATE users SET last_login=datetime('now','localtime') WHERE id=?`).run(u.id);
    return send(res, 200, { token: makeToken(u), user: decode('users', u) });
  }

  // autenticadas
  const tok = readToken((req.headers.authorization || '').replace(/^Bearer /, ''));
  if (!tok) throw new HttpError(401, 'Sessão expirada. Faça login novamente.');
  const user = db.prepare('SELECT * FROM users WHERE id=? AND active=1').get(tok.uid);
  if (!user) throw new HttpError(401, 'Usuário inativo');
  const need = (mod, lvl) => { if (!can(user, mod, lvl)) throw new HttpError(403, 'Seu perfil não tem permissão para esta ação'); };

  if (p === '/me' && m === 'GET') return send(res, 200, { user: decode('users', user), perms: PERMS[user.role] });
  if (p === '/me/password' && m === 'PUT') {
    const b = await readBody(req, 1e4);
    if (!verifyPassword(String(b.current || ''), user.password_hash)) throw new HttpError(400, 'Senha atual incorreta');
    if (String(b.password || '').length < 6) throw new HttpError(400, 'A nova senha deve ter pelo menos 6 caracteres');
    db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(b.password), user.id);
    return send(res, 200, { ok: true });
  }
  if (p === '/dashboard' && m === 'GET') { need('overview', 'r'); return send(res, 200, dashboard(user, q)); }
  if (p === '/reports' && m === 'GET') {
    need('relatorios', 'r');
    if (!isDate(q.from) || !isDate(q.to)) throw new HttpError(400, 'Período inválido');
    return send(res, 200, stats(q.from, q.to, q.professional_id || null));
  }
  if (p === '/availability' && m === 'GET') { need('agenda', 'r'); return send(res, 200, availability({ ...q, ignoreLead: true })); }
  if (p === '/settings' && m === 'GET') { return send(res, 200, publicSettings(getSettings())); }
  if (p === '/settings' && m === 'PUT') {
    need('configuracoes', 'w'); const b = await readBody(req, 5e6);
    const current = getSettings();
    for (const [k, v] of Object.entries(b)) {
      if (!(k in DEFAULT_SETTINGS)) continue;
      if (k === 'clinic' && typeof v.logo === 'string' && v.logo.startsWith('data:')) v.logo = saveUpload(v.logo, 'logo');
      if (k === 'integrations') {
        // segredos nunca voltam ao navegador: token vazio mantém o atual, a menos que o ID tenha sido removido
        const keep = (name, idKey) => { const nv = v[name] || {}; const cur = current.integrations[name] || {}; if (!nv[idKey]) nv.token = ''; else if (!nv.token || nv.token === '__saved__') nv.token = cur.token || ''; v[name] = nv; };
        keep('whatsapp', 'phone_number_id'); keep('instagram', 'account_id');
        v.instagram.connected = !!(v.instagram.account_id && v.instagram.token);
      }
      db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k, JSON.stringify(v));
    }
    logActivity('settings', 'Configurações atualizadas', user);
    return send(res, 200, publicSettings(getSettings()));
  }
  if (p === '/integrations' && m === 'GET') { need('marketing', 'r'); return send(res, 200, integrations.status(getSettings())); }
  const im = p.match(/^\/integrations\/(\w+)\/(\w+)$/);
  if (im && m === 'POST') {
    need(im[1] === 'whatsapp' ? 'agenda' : 'marketing', 'w');
    const b = await readBody(req, 1e5);
    return send(res, 200, await integrations.run(im[1], im[2], getSettings(), b, { db }));
  }
  if (p === '/activity' && m === 'GET') { need('overview', 'r'); return send(res, 200, db.prepare('SELECT * FROM activity ORDER BY id DESC LIMIT 100').all()); }

  // CRUD genérico
  const cm = p.match(/^\/(\w+)(?:\/(\d+))?$/);
  if (cm && R[cm[1]]) {
    const [, name, id] = cm; const def = R[name];
    const readMod = name === 'users' ? 'usuarios' : def.mod;
    if (m === 'GET') {
      // profissionais precisam de listas de apoio (serviços, profissionais) para a agenda
      if (!(user.role === 'profissional' && ['services', 'professionals', 'clients'].includes(name))) need(readMod, 'r');
      if (id) { const row = getOne(name, id); if (!row) throw new HttpError(404, 'Não encontrado'); return send(res, 200, row); }
      return send(res, 200, listResource(name, user, q));
    }
    // profissional pode cadastrar cliente ao agendar
    if (!(user.role === 'profissional' && name === 'clients' && m === 'POST')) need(readMod, 'w');
    const body = m === 'DELETE' ? {} : await readBody(req);
    if (m === 'POST' && !id) return send(res, 201, createResource(name, body, user));
    if (m === 'PUT' && id) return send(res, 200, updateResource(name, +id, body, user));
    if (m === 'DELETE' && id) return send(res, 200, deleteResource(name, +id, user));
  }
  throw new HttpError(404, 'Rota não encontrada');
}

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime' };
function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  let base = PUBLIC;
  if (rel.startsWith('/uploads/')) { base = UPLOADS; rel = rel.slice('/uploads'.length); }
  else if (rel === '/admin' || rel === '/admin/') rel = '/admin/index.html';
  else if (rel === '/') rel = '/index.html';
  const file = path.normalize(path.join(base, rel));
  if (!file.startsWith(base)) { res.writeHead(403); return res.end(); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      // SPA fallback
      const fb = rel.startsWith('/admin') ? path.join(PUBLIC, 'admin', 'index.html') : path.join(PUBLIC, 'index.html');
      if (path.extname(rel)) { res.writeHead(404, SEC_HEADERS); return res.end('Não encontrado'); }
      res.writeHead(200, { 'Content-Type': MIME['.html'], ...SEC_HEADERS }); return fs.createReadStream(fb).pipe(res);
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': base === UPLOADS ? 'public, max-age=86400' : 'no-cache', ...SEC_HEADERS });
    fs.createReadStream(file).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (!url.pathname.startsWith('/api/')) return serveStatic(req, res, url);
  try { await api(req, res, url); }
  catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error(e);
    send(res, status, { error: status === 500 ? 'Erro interno. Tente novamente.' : e.message, ...(e.extra || {}) });
  }
});
server.listen(PORT, () => {
  console.log(`\n  ✦ Atelier Lumière rodando em http://localhost:${PORT}`);
  console.log(`    Site público:  http://localhost:${PORT}/`);
  console.log(`    Dashboard:     http://localhost:${PORT}/admin\n`);
});
