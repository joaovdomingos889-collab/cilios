// Banco de dados (SQLite nativo do Node) — schema + dados demonstrativos
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DATA_DIR = path.resolve('data');
const DB_FILE = path.join(DATA_DIR, 'clinic.db');

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}
export function verifyPassword(pw, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const test = crypto.scryptSync(pw, salt, 64);
  return crypto.timingSafeEqual(test, Buffer.from(hash, 'hex'));
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','gerente','profissional')),
  professional_id INTEGER, active INTEGER NOT NULL DEFAULT 1, last_login TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS professionals (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, role_title TEXT, photo TEXT, bio TEXT,
  specialties TEXT DEFAULT '[]', service_ids TEXT DEFAULT '[]', certifications TEXT DEFAULT '[]',
  commission REAL DEFAULT 40, schedule TEXT DEFAULT '{}', color TEXT DEFAULT '#C69A8A',
  phone TEXT, email TEXT, active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS services (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, category TEXT, short TEXT, description TEXT,
  duration INTEGER NOT NULL DEFAULT 60, price REAL NOT NULL DEFAULT 0, photo TEXT,
  featured INTEGER DEFAULT 0, sort INTEGER DEFAULT 0, active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS clients (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, phone TEXT, email TEXT, birthdate TEXT,
  preferences TEXT, notes TEXT, tags TEXT DEFAULT '[]', source TEXT DEFAULT 'manual',
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS appointments (
  id INTEGER PRIMARY KEY AUTOINCREMENT, client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  professional_id INTEGER NOT NULL REFERENCES professionals(id), service_id INTEGER NOT NULL REFERENCES services(id),
  date TEXT NOT NULL, start TEXT NOT NULL, duration INTEGER NOT NULL, price REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pendente' CHECK(status IN ('pendente','confirmado','concluido','cancelado','faltou')),
  payment_method TEXT, notes TEXT, source TEXT DEFAULT 'admin',
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE INDEX IF NOT EXISTS idx_appt_date ON appointments(date);
CREATE INDEX IF NOT EXISTS idx_appt_client ON appointments(client_id);
CREATE TABLE IF NOT EXISTS blocks (
  id INTEGER PRIMARY KEY AUTOINCREMENT, professional_id INTEGER, date TEXT NOT NULL,
  start TEXT, end TEXT, reason TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL CHECK(type IN ('entrada','despesa')),
  description TEXT NOT NULL, category TEXT, amount REAL NOT NULL, method TEXT,
  status TEXT NOT NULL DEFAULT 'pago' CHECK(status IN ('pago','pendente')),
  due_date TEXT NOT NULL, paid_date TEXT, appointment_id INTEGER, professional_id INTEGER, service_id INTEGER,
  client_id INTEGER, notes TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE INDEX IF NOT EXISTS idx_tx_due ON transactions(due_date);
CREATE TABLE IF NOT EXISTS suppliers (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, contact TEXT, phone TEXT, email TEXT, notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, category TEXT, unit TEXT DEFAULT 'un',
  quantity REAL NOT NULL DEFAULT 0, min_quantity REAL NOT NULL DEFAULT 0, cost REAL DEFAULT 0,
  supplier_id INTEGER, sku TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS stock_movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT, product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK(type IN ('entrada','saida')), quantity REAL NOT NULL, unit_cost REAL,
  reason TEXT, date TEXT NOT NULL, user_name TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS media (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, category TEXT, kind TEXT DEFAULT 'imagem',
  url TEXT NOT NULL, tags TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS campaigns (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, objective TEXT, start_date TEXT, end_date TEXT,
  audience TEXT, budget REAL DEFAULT 0, spent REAL DEFAULT 0, leads INTEGER DEFAULT 0, bookings INTEGER DEFAULT 0,
  results TEXT, status TEXT DEFAULT 'planejada',
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, format TEXT NOT NULL DEFAULT 'post',
  caption TEXT, hashtags TEXT, media_url TEXT, date TEXT NOT NULL, time TEXT,
  status TEXT NOT NULL DEFAULT 'rascunho' CHECK(status IN ('rascunho','agendado','publicado')),
  campaign_id INTEGER, created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS ideas (
  id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, format TEXT, category TEXT, description TEXT,
  used INTEGER DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS social_metrics (
  id INTEGER PRIMARY KEY AUTOINCREMENT, period TEXT NOT NULL UNIQUE, followers INTEGER DEFAULT 0,
  reach INTEGER DEFAULT 0, engagement REAL DEFAULT 0, likes INTEGER DEFAULT 0, comments INTEGER DEFAULT 0,
  whatsapp_clicks INTEGER DEFAULT 0, conversions INTEGER DEFAULT 0, source TEXT DEFAULT 'manual',
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT, phone TEXT, subject TEXT, message TEXT NOT NULL,
  status TEXT DEFAULT 'nova', created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS activity (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT, text TEXT NOT NULL, user_name TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

export const U = (id, w = 900, h) => `https://images.unsplash.com/photo-${id}?w=${w}${h ? `&h=${h}` : ''}&fit=crop&q=80&auto=format`;

export const DEFAULT_SETTINGS = {
  clinic: {
    name: 'Atelier Lumière', tagline: 'Lash & Brow Studio',
    slogan: 'O olhar que revela a sua melhor versão.',
    logo: '', phone: '(11) 3456-7890', whatsapp: '5511987654321', email: 'contato@atelierlumiere.com.br',
    instagram: 'atelier.lumiere', address: 'Rua Oscar Freire, 1234 — Jardins', city: 'São Paulo — SP',
    zip: '01426-001', maps_query: 'Rua Oscar Freire 1234 São Paulo',
    about: 'Nascido do desejo de unir técnica, delicadeza e acolhimento, o Atelier Lumière é um estúdio especializado em cílios e sobrancelhas. Cada atendimento é pensado como uma experiência: mapeamento facial, escolha personalizada de técnica e materiais hipoalergênicos de alta performance.',
    founded: '2017'
  },
  colors: { nude: '#E8D5C8', rose: '#F5E8E5', rosegold: '#C69A8A', brown: '#59443D', white: '#FFFFFF', ink: '#292525' },
  hours: {
    0: { open: false, start: '09:00', end: '14:00' }, 1: { open: true, start: '09:00', end: '19:00' },
    2: { open: true, start: '09:00', end: '19:00' }, 3: { open: true, start: '09:00', end: '19:00' },
    4: { open: true, start: '09:00', end: '20:00' }, 5: { open: true, start: '09:00', end: '20:00' },
    6: { open: true, start: '09:00', end: '16:00' }
  },
  notifications: { new_booking_email: true, daily_summary: true, low_stock: true, birthday_reminder: true, reminder_hours: 24 },
  preferences: { slot_interval: 30, inactive_days: 90, frequent_visits: 6, booking_min_hours: 2, booking_max_days: 60, auto_confirm_site: false },
  integrations: {
    whatsapp: { mode: 'link', phone_number_id: '', token: '', templates_ready: false },
    instagram: { account_id: '', token: '', connected: false },
    payments: { provider: '', public_key: '', enabled: false }
  },
  testimonials: [
    { name: 'Mariana Alves', text: 'Atendimento impecável! Meus cílios ficaram naturais e duraram muito. O ambiente é lindo e acolhedor.', service: 'Volume brasileiro', photo: U('1438761681033-6461ffad8d80', 160, 160) },
    { name: 'Fernanda Lima', text: 'Fiz brow lamination e fiquei apaixonada. A Camila entende exatamente o formato ideal para o rosto.', service: 'Brow lamination', photo: U('1508214751196-bcfd4ca60f91', 160, 160) },
    { name: 'Juliana Costa', text: 'Profissionais super cuidadosas, materiais de qualidade e um resultado que valoriza meu olhar todos os dias.', service: 'Lash lifting', photo: U('1519699047748-de8e457a634e', 160, 160) }
  ],
  certifications: ['Certificação Internacional em Volume Russo — Lash Academy', 'Brow Lamination Master Class', 'Biossegurança em Procedimentos Estéticos (ANVISA)', 'Visagismo e Mapeamento Facial']
};

// gerador pseudo-aleatório determinístico p/ dados demo estáveis
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

function seed(db) {
  const r = rng(20261218);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const today = new Date(); today.setHours(0, 0, 0, 0);

  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) db.prepare('INSERT INTO settings(key,value) VALUES(?,?)').run(k, JSON.stringify(v));

  const services = [
    ['Extensão de cílios', 'Cílios', 'Técnica híbrida que une naturalidade e volume.', 'Aplicação personalizada de fios sintéticos de seda sobre os cílios naturais, combinando técnicas para um olhar marcante e leve. Inclui mapeamento do olhar.', 150, 230, U('1487412947147-5cebf100ffc2'), 1],
    ['Volume brasileiro', 'Cílios', 'Efeito preenchido com fios em formato Y.', 'Fios em formato Y que criam um efeito volumoso, uniforme e muito confortável. Ideal para quem deseja um olhar marcante no dia a dia.', 150, 220, U('1631214540553-ff044a3ff1d4'), 1],
    ['Volume russo', 'Cílios', 'Leques artesanais para máximo volume.', 'Leques de fios ultrafinos confeccionados manualmente, para um resultado denso, sofisticado e aveludado, sem pesar os fios naturais.', 180, 280, U('1519699047748-de8e457a634e'), 1],
    ['Fio a fio', 'Cílios', 'Clássico, natural e delicado.', 'Um fio sintético aplicado em cada fio natural. Alongamento elegante e natural, efeito “rímel” sem maquiagem.', 120, 180, U('1544005313-94ddf0286df2'), 0],
    ['Lash lifting', 'Cílios', 'Curvatura e nutrição dos seus fios naturais.', 'Curvatura dos cílios naturais com ativos nutritivos e tintura opcional. Resultado de 6 a 8 semanas, sem extensão.', 60, 150, U('1552693673-1bf958298935'), 1],
    ['Design de sobrancelhas', 'Sobrancelhas', 'Mapeamento facial e design sob medida.', 'Design personalizado com visagismo, respeitando a anatomia do rosto e o formato natural dos fios.', 45, 70, U('1531746020798-e6953c6e8e04'), 1],
    ['Brow lamination', 'Sobrancelhas', 'Fios alinhados, volume e efeito penteado.', 'Alinhamento e fixação dos fios para sobrancelhas mais cheias, disciplinadas e com efeito penteado por até 6 semanas.', 75, 160, U('1503236823255-94609f598e71'), 1],
    ['Henna', 'Sobrancelhas', 'Preenchimento e definição com cor natural.', 'Aplicação de henna para preencher falhas e realçar o desenho, com tonalidade escolhida para o seu tom de pele.', 50, 85, U('1596462502278-27bfdc403348'), 0],
    ['Manutenção de cílios', 'Cílios', 'Reposição para manter o volume impecável.', 'Reposição dos fios para manter o volume e a durabilidade da extensão. Recomendada a cada 15 a 21 dias.', 90, 130, U('1616394584738-fc6e612e71b9'), 0]
  ];
  const insS = db.prepare('INSERT INTO services(name,category,short,description,duration,price,photo,featured,sort) VALUES(?,?,?,?,?,?,?,?,?)');
  services.forEach((s, i) => insS.run(...s, i));

  const sched = (days, start, end) => Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, days.includes(d) ? { on: true, start, end } : { on: false, start, end }]));
  const pros = [
    ['Isabela Moreau', 'Fundadora & Lash Designer', U('1494790108377-be9c29b29330', 600, 700), 'Fundadora do Atelier, especialista em volume russo e mapeamento do olhar, com mais de 9 anos de experiência.', ['Volume russo', 'Extensão de cílios', 'Mapeamento do olhar'], [1, 2, 3, 4, 9], ['Lash Academy — Volume Russo', 'Visagismo Avançado'], 45, sched([2, 3, 4, 5, 6], '09:00', '19:00'), '#C69A8A'],
    ['Camila Duarte', 'Brow Designer', U('1580489944761-15a19d654956', 600, 700), 'Brow designer apaixonada por visagismo. Referência em brow lamination e design natural.', ['Design de sobrancelhas', 'Brow lamination', 'Henna'], [6, 7, 8], ['Brow Lamination Master', 'Visagismo e Colorimetria'], 40, sched([1, 2, 3, 4, 5, 6], '09:00', '18:00'), '#8E6F64'],
    ['Larissa Vieira', 'Lash & Brow Artist', U('1573496359142-b8d87734a5a2', 600, 700), 'Versátil e detalhista, atua em lash lifting, fio a fio e design de sobrancelhas.', ['Lash lifting', 'Fio a fio', 'Design de sobrancelhas'], [4, 5, 6, 8, 9], ['Lash Lifting Pro', 'Biossegurança'], 40, sched([1, 2, 3, 4, 5], '10:00', '20:00'), '#D9B3A3'],
    ['Bruna Sato', 'Lash Designer', U('1544005313-94ddf0286df2', 600, 700), 'Especialista em volume brasileiro e efeitos personalizados, com olhar técnico para durabilidade.', ['Volume brasileiro', 'Extensão de cílios', 'Manutenção'], [1, 2, 4, 9], ['Volume Brasileiro Expert'], 40, sched([1, 3, 4, 5, 6], '09:00', '18:00'), '#A67F72']
  ];
  const insP = db.prepare('INSERT INTO professionals(name,role_title,photo,bio,specialties,service_ids,certifications,commission,schedule,color,phone,email) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');
  pros.forEach((p, i) => insP.run(p[0], p[1], p[2], p[3], JSON.stringify(p[4]), JSON.stringify(p[5]), JSON.stringify(p[6]), p[7], JSON.stringify(p[8]), p[9], `(11) 9${8000 + i * 37}-${1200 + i * 91}`, p[0].split(' ')[0].toLowerCase() + '@atelierlumiere.com.br'));

  const insU = db.prepare('INSERT INTO users(name,email,password_hash,role,professional_id) VALUES(?,?,?,?,?)');
  insU.run('Administração', 'admin@atelierlumiere.com.br', hashPassword('admin123'), 'admin', null);
  insU.run('Renata Gomes', 'gerente@atelierlumiere.com.br', hashPassword('gerente123'), 'gerente', null);
  insU.run('Camila Duarte', 'camila@atelierlumiere.com.br', hashPassword('prof123'), 'profissional', 2);

  // clientes
  const first = ['Ana', 'Beatriz', 'Carolina', 'Daniela', 'Eduarda', 'Fernanda', 'Gabriela', 'Helena', 'Isadora', 'Júlia', 'Larissa', 'Letícia', 'Manuela', 'Mariana', 'Natália', 'Olívia', 'Paula', 'Rafaela', 'Sofia', 'Tatiana', 'Valentina', 'Vitória', 'Yasmin', 'Lívia', 'Alice', 'Bianca', 'Camila', 'Débora', 'Elisa', 'Flávia', 'Giovanna', 'Heloísa', 'Isabel', 'Jéssica', 'Karina', 'Luana', 'Marina', 'Nicole', 'Priscila', 'Renata'];
  const last = ['Silva', 'Santos', 'Oliveira', 'Souza', 'Rodrigues', 'Ferreira', 'Alves', 'Pereira', 'Lima', 'Gomes', 'Costa', 'Ribeiro', 'Martins', 'Carvalho', 'Almeida', 'Lopes', 'Barbosa', 'Rocha', 'Dias', 'Moreira', 'Nunes', 'Mendes', 'Cardoso', 'Teixeira'];
  const prefs = ['Prefere curvatura C, efeito natural', 'Sensível a cola — usar adesivo sensitive', 'Gosta de horários pela manhã', 'Prefere efeito gatinho', 'Curvatura D, fios 0.07', 'Sobrancelha mais grossa, tom castanho médio', 'Prefere atendimento silencioso', '', '', ''];
  const tagsPool = [['VIP'], ['Indicação'], [], [], ['Pacote'], ['Noiva'], [], ['Pele sensível']];
  const insC = db.prepare('INSERT INTO clients(name,phone,email,birthdate,preferences,notes,tags,source,created_at) VALUES(?,?,?,?,?,?,?,?,?)');
  const NC = 420;
  const clientCreated = [];
  for (let i = 0; i < NC; i++) {
    const fn = first[i % first.length], ln = pick(last) + (r() > .6 ? ' ' + pick(last) : '');
    const created = addDays(today, -Math.floor(r() * 360) - 3);
    if (i > NC - 25) created.setTime(addDays(today, -Math.floor(r() * 25)).getTime());
    clientCreated.push(created);
    const bd = `${1975 + Math.floor(r() * 30)}-${pad(1 + Math.floor(r() * 12))}-${pad(1 + Math.floor(r() * 28))}`;
    insC.run(`${fn} ${ln}`, `(11) 9${Math.floor(1000 + r() * 8999)}-${Math.floor(1000 + r() * 8999)}`,
      `${fn.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()}.${ln.split(' ')[0].normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()}${i}@email.com`,
      bd, pick(prefs), r() > .8 ? 'Cliente pontual, gosta de receber lembrete na véspera.' : '', JSON.stringify(pick(tagsPool)), pick(['instagram', 'indicação', 'site', 'manual', 'google']), ymd(created) + ' 10:00:00');
  }

  // agendamentos
  const svc = db.prepare('SELECT * FROM services').all();
  const pro = db.prepare('SELECT * FROM professionals').all().map((p) => ({ ...p, service_ids: JSON.parse(p.service_ids), schedule: JSON.parse(p.schedule) }));
  const insA = db.prepare('INSERT INTO appointments(client_id,professional_id,service_id,date,start,duration,price,status,payment_method,notes,source,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');
  const insT = db.prepare('INSERT INTO transactions(type,description,category,amount,method,status,due_date,paid_date,appointment_id,professional_id,service_id,client_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');
  const methods = ['pix', 'pix', 'pix', 'credito', 'credito', 'debito', 'dinheiro'];
  const toMin = (t) => +t.slice(0, 2) * 60 + +t.slice(3);
  const toHM = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
  // clientes "fiéis" aparecem mais
  const weightClient = () => { const x = r(); return x < .2 ? Math.floor(r() * 40) + 1 : Math.floor(r() * NC) + 1; };
  for (let d = -360; d <= 24; d++) {
    const day = addDays(today, d); const dow = day.getDay(); const date = ymd(day);
    const growth = 0.7 + ((d + 360) / 385) * 0.45; // crescimento ao longo do tempo
    for (const p of pro) {
      const sc = p.schedule[dow]; if (!sc || !sc.on) continue;
      let t = toMin(sc.start) + (r() > .5 ? 30 : 0); const end = toMin(sc.end);
      const density = d > 7 ? 0.45 : d > 0 ? 0.7 : 0.78 * growth;
      while (t < end - 45) {
        const sid = pick(p.service_ids); const s = svc.find((x) => x.id === sid);
        if (t + s.duration > end) break;
        if (r() < density) {
          const cid = weightClient();
          if (clientCreated[cid - 1] > day) { t += 30; continue; }
          let status;
          if (d < 0) { const x = r(); status = x < .86 ? 'concluido' : x < .94 ? 'cancelado' : 'faltou'; }
          else if (d === 0) { status = t < 12 * 60 ? 'concluido' : r() < .8 ? 'confirmado' : 'pendente'; }
          else status = r() < (d < 4 ? .72 : .45) ? 'confirmado' : 'pendente';
          const m = status === 'concluido' ? pick(methods) : null;
          const created = ymd(addDays(day, -Math.floor(r() * 12) - 1)) + ' 09:30:00';
          const res = insA.run(cid, p.id, s.id, date, toHM(t), s.duration, s.price, status, m, '', r() > .62 ? 'site' : 'admin', created);
          if (status === 'concluido') insT.run('entrada', `${s.name}`, 'Atendimento', s.price, m, 'pago', date, date, Number(res.lastInsertRowid), p.id, s.id, cid);
          t += s.duration + (r() > .6 ? 30 : 0);
        } else t += 30;
      }
    }
  }

  // despesas e contas
  const expenses = [['Aluguel do espaço', 'Aluguel', 4800, 5], ['Energia elétrica', 'Utilidades', 420, 10], ['Internet e telefone', 'Utilidades', 189.9, 12], ['Sistema e software', 'Tecnologia', 149, 15], ['Anúncios Instagram', 'Marketing', 650, 18], ['Contabilidade', 'Serviços', 550, 20], ['Material de limpeza e descartáveis', 'Insumos', 310, 8]];
  for (let mo = -12; mo <= 1; mo++) {
    const base = new Date(today.getFullYear(), today.getMonth() + mo, 1);
    for (const [desc, cat, amt, day] of expenses) {
      const due = new Date(base.getFullYear(), base.getMonth(), day);
      const v = Math.round(amt * (0.9 + r() * 0.2) * 100) / 100;
      const paid = due < today;
      insT.run('despesa', desc, cat, v, paid ? pick(['pix', 'debito']) : null, paid ? 'pago' : 'pendente', ymd(due), paid ? ymd(due) : null, null, null, null, null);
    }
    const due = new Date(base.getFullYear(), base.getMonth(), 6);
    insT.run('despesa', 'Compra de insumos — fios e adesivos', 'Produtos', Math.round((900 + r() * 700) * 100) / 100, due < today ? 'credito' : null, due < today ? 'pago' : 'pendente', ymd(due), due < today ? ymd(due) : null, null, null, null, null);
  }
  // contas a receber (pacotes parcelados)
  for (let i = 0; i < 5; i++) {
    const due = addDays(today, 3 + i * 6);
    insT.run('entrada', `Pacote 4 manutenções — parcela ${i % 2 + 2}/3`, 'Pacotes', 173.33, 'credito', 'pendente', ymd(due), null, null, (i % 4) + 1, 9, 3 + i);
  }

  // estoque
  const sups = [['Lash Supply Brasil', 'Paula Andrade', '(11) 4002-1100', 'vendas@lashsupply.com.br'], ['Brow Pro Distribuidora', 'Marcos Lima', '(11) 3030-2211', 'pedidos@browpro.com.br'], ['Descartáveis Premium', 'Sônia Reis', '(11) 2525-7788', 'contato@descartaveispremium.com.br'], ['Beauty Import', 'Lucas Prado', '(21) 3555-0909', 'comercial@beautyimport.com.br']];
  const insSup = db.prepare('INSERT INTO suppliers(name,contact,phone,email) VALUES(?,?,?,?)');
  sups.forEach((s) => insSup.run(...s));
  const prods = [['Fios de seda 0.07 curvatura C', 'Fios', 'caixa', 14, 6, 48, 1], ['Fios de seda 0.05 curvatura D', 'Fios', 'caixa', 5, 6, 52, 1], ['Fios Y volume brasileiro', 'Fios', 'caixa', 9, 5, 58, 1], ['Adesivo premium 5ml', 'Adesivos', 'frasco', 3, 4, 89, 1], ['Adesivo sensitive 5ml', 'Adesivos', 'frasco', 4, 2, 95, 4], ['Removedor em creme', 'Adesivos', 'frasco', 6, 3, 39, 1], ['Kit lash lifting (refil)', 'Lifting', 'kit', 7, 3, 120, 4], ['Henna castanho médio', 'Sobrancelhas', 'un', 2, 3, 34, 2], ['Kit brow lamination', 'Sobrancelhas', 'kit', 5, 2, 135, 2], ['Micropore e fitas', 'Descartáveis', 'rolo', 22, 10, 6.5, 3], ['Escovinhas descartáveis', 'Descartáveis', 'pacote', 12, 5, 14.9, 3], ['Patches de hidrogel', 'Descartáveis', 'pacote', 8, 10, 29.9, 3]];
  const insPr = db.prepare('INSERT INTO products(name,category,unit,quantity,min_quantity,cost,supplier_id,sku) VALUES(?,?,?,?,?,?,?,?)');
  const insMv = db.prepare('INSERT INTO stock_movements(product_id,type,quantity,unit_cost,reason,date,user_name) VALUES(?,?,?,?,?,?,?)');
  prods.forEach((p, i) => {
    const id = Number(insPr.run(...p, `SKU-${1001 + i}`).lastInsertRowid);
    insMv.run(id, 'entrada', p[3] + 6, p[5], 'Compra fornecedor', ymd(addDays(today, -40 - i)), 'Renata Gomes');
    insMv.run(id, 'saida', 6, null, 'Uso em atendimentos', ymd(addDays(today, -5 - (i % 6))), 'Isabela Moreau');
  });

  // marketing
  const insM = db.prepare('INSERT INTO media(name,category,kind,url,tags) VALUES(?,?,?,?,?)');
  [['Olhar com extensão', 'Antes e depois', '1487412947147-5cebf100ffc2'], ['Volume russo', 'Antes e depois', '1519699047748-de8e457a634e'], ['Sobrancelhas naturais', 'Antes e depois', '1531746020798-e6953c6e8e04'], ['Lash lifting', 'Antes e depois', '1552693673-1bf958298935'], ['Pincéis rosé', 'Identidade visual', '1596462502278-27bfdc403348'], ['Máscara de cílios', 'Artes promocionais', '1631214540553-ff044a3ff1d4'], ['Ambiente do estúdio', 'Fotos do espaço', '1600948836101-f9ffda59d250'], ['Ritual de cuidado', 'Fotos do espaço', '1540555700478-4be289fbecef'], ['Produtos de skincare', 'Materiais de divulgação', '1598440947619-2c35fc9aa908'], ['Pincel e pigmento', 'Identidade visual', '1503236823255-94609f598e71']]
    .forEach(([n, c, id]) => insM.run(n, c, 'imagem', U(id, 900), ''));

  const insCa = db.prepare('INSERT INTO campaigns(name,objective,start_date,end_date,audience,budget,spent,leads,bookings,results,status) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
  insCa.run('Natal Iluminado', 'Aumentar agendamentos de fim de ano', ymd(addDays(today, -12)), ymd(addDays(today, 12)), 'Mulheres 22–45, Jardins e região', 1200, 640, 84, 31, 'Boa conversão em Reels de antes e depois.', 'ativa');
  insCa.run('Lash Lifting de Verão', 'Divulgar lash lifting para o verão', ymd(addDays(today, 20)), ymd(addDays(today, 60)), 'Mulheres 18–35 que buscam praticidade', 900, 0, 0, 0, '', 'planejada');
  insCa.run('Mês das Mães', 'Vale-presente e pacotes', ymd(addDays(today, -220)), ymd(addDays(today, -190)), 'Filhas e mães, 25–60', 800, 800, 112, 46, 'Vale-presente foi o destaque: 46 agendamentos.', 'concluida');

  const insPo = db.prepare('INSERT INTO posts(title,format,caption,hashtags,media_url,date,time,status,campaign_id) VALUES(?,?,?,?,?,?,?,?,?)');
  const media = db.prepare('SELECT url FROM media').all().map((m) => m.url);
  const postsDemo = [['Antes e depois — volume russo', 'reel', 'Transformação real com leques artesanais ✨', '#volumerusso #lashdesigner #cilios'], ['5 cuidados com sua extensão', 'post', 'Salve esse post e cuide bem dos seus fios!', '#dicasdecilios #extensaodecilios'], ['Bastidores do atelier', 'story', 'Um dia no Atelier Lumière 🤍', '#bastidores #esteticasp'], ['Brow lamination explicado', 'reel', 'Tudo o que você precisa saber antes de fazer.', '#browlamination #sobrancelhas'], ['Natal Iluminado — 15% off', 'post', 'Presenteie seu olhar neste Natal.', '#natal #promocao #lashlifting'], ['Depoimento — Mariana', 'story', 'Clientes que viram fãs 💕', '#depoimento'], ['Lash lifting x extensão', 'post', 'Qual combina mais com você?', '#lashlifting #cilios'], ['Agenda aberta janeiro', 'story', 'Garanta seu horário!', '#agendaaberta'], ['Mapeamento do olhar', 'reel', 'Cada olhar tem seu desenho ideal.', '#visagismo #lashdesign'], ['Henna: mitos e verdades', 'post', 'Desvendando a henna para sobrancelhas.', '#henna #sobrancelhas']];
  postsDemo.forEach((p, i) => {
    const d = addDays(today, -8 + i * 3); const st = d < today ? 'publicado' : i % 3 === 0 ? 'rascunho' : 'agendado';
    insPo.run(p[0], p[1], p[2], p[3], media[i % media.length], ymd(d), ['10:00', '12:30', '18:00', '19:30'][i % 4], st, i === 4 ? 1 : null);
  });

  const insI = db.prepare('INSERT INTO ideas(title,format,category,description) VALUES(?,?,?,?)');
  [['Como dormir com extensão de cílios', 'reel', 'Educativo', 'Mostrar posições e travesseiro de cetim.'], ['Quanto tempo dura o lash lifting?', 'post', 'Educativo', 'Carrossel com linha do tempo de 8 semanas.'], ['Antes e depois em 15 segundos', 'reel', 'Resultados', 'Transição com áudio em alta.'], ['Escolha a curvatura ideal', 'post', 'Educativo', 'Carrossel C, CC, D e L com exemplos.'], ['Rotina de limpeza dos cílios', 'reel', 'Dicas de cuidados', 'Passo a passo com espuma de limpeza.'], ['Erros comuns no design de sobrancelhas', 'post', 'Dicas de cuidados', 'Lista de 5 erros e como evitar.'], ['Conheça a equipe', 'story', 'Institucional', 'Sequência apresentando cada profissional.'], ['Dia das Noivas', 'post', 'Campanha sazonal', 'Pacote noiva: teste + aplicação + manutenção.'], ['Volta às aulas: praticidade', 'reel', 'Campanha sazonal', 'Lash lifting para rotina corrida.'], ['Enquete: qual efeito você prefere?', 'story', 'Engajamento', 'Enquete natural x marcante.'], ['Materiais hipoalergênicos', 'post', 'Institucional', 'Mostrar os cuidados de biossegurança.'], ['Carnaval com cílios à prova d’água', 'reel', 'Campanha sazonal', 'Dicas para curtir sem perder fios.']]
    .forEach((x) => insI.run(...x));

  const insSm = db.prepare('INSERT INTO social_metrics(period,followers,reach,engagement,likes,comments,whatsapp_clicks,conversions,source) VALUES(?,?,?,?,?,?,?,?,?)');
  let f = 8200;
  for (let mo = -6; mo <= -0; mo++) {
    const d = new Date(today.getFullYear(), today.getMonth() + mo, 1);
    f += Math.floor(260 + r() * 340);
    insSm.run(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`, f, Math.floor(18000 + r() * 16000 + (mo + 6) * 2500), Math.round((3.6 + r() * 2.2) * 10) / 10, Math.floor(3200 + r() * 2600), Math.floor(260 + r() * 240), Math.floor(140 + r() * 160 + (mo + 6) * 15), Math.floor(28 + r() * 30 + (mo + 6) * 3), 'manual');
  }

  const insMsg = db.prepare('INSERT INTO messages(name,email,phone,subject,message,status,created_at) VALUES(?,?,?,?,?,?,?)');
  insMsg.run('Patrícia Mendes', 'patricia@email.com', '(11) 98111-2233', 'Pacote noiva', 'Olá! Gostaria de saber valores do pacote para noivas em março.', 'nova', ymd(addDays(today, -1)) + ' 15:20:00');
  insMsg.run('Carla Nunes', 'carla@email.com', '(11) 97222-3344', 'Dúvida', 'Vocês trabalham com adesivo para pele sensível?', 'respondida', ymd(addDays(today, -4)) + ' 11:05:00');

  const insAc = db.prepare('INSERT INTO activity(kind,text,user_name,created_at) VALUES(?,?,?,?)');
  const recent = db.prepare(`SELECT a.*, c.name cn, s.name sn FROM appointments a JOIN clients c ON c.id=a.client_id JOIN services s ON s.id=a.service_id WHERE a.date BETWEEN ? AND ? ORDER BY a.date DESC, a.start DESC LIMIT 8`).all(ymd(addDays(today, -2)), ymd(today));
  recent.reverse().forEach((a, i) => insAc.run(a.status === 'concluido' ? 'done' : 'booking', a.status === 'concluido' ? `Atendimento concluído: ${a.cn} — ${a.sn}` : `Novo agendamento: ${a.cn} — ${a.sn}`, a.source === 'site' ? 'Site' : 'Renata Gomes', `${a.date} ${a.start}:00`));
}

export function openDb({ reset = false } = {}) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (reset) for (const f of [DB_FILE, DB_FILE + '-wal', DB_FILE + '-shm']) if (fs.existsSync(f)) fs.rmSync(f);
  const fresh = !fs.existsSync(DB_FILE);
  const db = new DatabaseSync(DB_FILE);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
  db.exec(SCHEMA);
  if (fresh) {
    db.exec('BEGIN');
    try { seed(db); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  return db;
}
