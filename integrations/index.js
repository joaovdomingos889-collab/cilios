// Camada de integrações externas (WhatsApp, Instagram/Meta, Pagamentos).
// Nenhuma conexão é simulada: sem credenciais, as ações retornam "não configurado".
// Para ativar, preencha as credenciais em Configurações › Integrações.

const GRAPH = 'https://graph.facebook.com/v21.0';

class IntegrationError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

const adapters = {
  whatsapp: {
    status(st) {
      const w = st.integrations.whatsapp || {};
      const api = !!(w.phone_number_id && w.token);
      return { name: 'WhatsApp', configured: true, connected: api, mode: api ? 'Cloud API' : 'Link wa.me',
        message: api ? 'Envio automático via WhatsApp Cloud API habilitado.' : 'Mensagens abertas via link wa.me (envio manual). Configure a Cloud API para envios automáticos.' };
    },
    // Gera link wa.me — funciona sem API
    async link(st, { phone, text }) {
      const digits = String(phone || st.clinic.whatsapp).replace(/\D/g, '');
      const full = digits.length <= 11 ? '55' + digits : digits;
      return { url: `https://wa.me/${full}?text=${encodeURIComponent(text || '')}` };
    },
    // Envio real via WhatsApp Cloud API (requer credenciais)
    async send(st, { phone, text }) {
      const w = st.integrations.whatsapp || {};
      if (!w.phone_number_id || !w.token) throw new IntegrationError(400, 'WhatsApp Cloud API não configurada. Use o envio por link ou configure as credenciais.');
      const digits = String(phone).replace(/\D/g, '');
      const r = await fetch(`${GRAPH}/${w.phone_number_id}/messages`, {
        method: 'POST', headers: { Authorization: `Bearer ${w.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', to: digits.length <= 11 ? '55' + digits : digits, type: 'text', text: { body: text } })
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new IntegrationError(502, 'WhatsApp recusou o envio: ' + (j.error?.message || r.status));
      return { ok: true, id: j.messages?.[0]?.id };
    }
  },
  instagram: {
    status(st) {
      const i = st.integrations.instagram || {};
      const ok = !!(i.account_id && i.token);
      return { name: 'Instagram / Meta Business', configured: ok, connected: ok, mode: ok ? 'Graph API' : 'Não conectado',
        message: ok ? 'Credenciais salvas. Use "Sincronizar" para importar seguidores.' : 'Nenhuma conta conectada. Os indicadores são registrados manualmente até a integração ser configurada.' };
    },
    async sync(st, _b, { db }) {
      const i = st.integrations.instagram || {};
      if (!i.account_id || !i.token) throw new IntegrationError(400, 'Instagram não conectado. Informe o ID da conta business e o token em Configurações › Integrações.');
      const r = await fetch(`${GRAPH}/${i.account_id}?fields=followers_count,media_count,username&access_token=${encodeURIComponent(i.token)}`);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new IntegrationError(502, 'A Meta recusou a solicitação: ' + (j.error?.message || r.status));
      const d = new Date(); const period = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      db.prepare(`INSERT INTO social_metrics(period,followers,source) VALUES(?,?,'instagram') ON CONFLICT(period) DO UPDATE SET followers=excluded.followers, source='instagram'`).run(period, j.followers_count || 0);
      return { ok: true, username: j.username, followers: j.followers_count, media: j.media_count };
    },
    async publish() {
      throw new IntegrationError(501, 'Publicação automática ainda não implementada. Marque o post como publicado após postar no Instagram.');
    }
  },
  payments: {
    status(st) {
      const p = st.integrations.payments || {};
      return { name: 'Pagamentos online', configured: !!p.provider, connected: false, mode: p.provider || 'Não configurado',
        message: 'Estrutura pronta para gateway (Pix/cartão). Nenhum provedor conectado.' };
    },
    async charge() { throw new IntegrationError(501, 'Nenhum gateway de pagamento conectado.'); }
  }
};

export function status(st) {
  return Object.fromEntries(Object.entries(adapters).map(([k, a]) => [k, a.status(st)]));
}
export async function run(provider, action, st, body, ctx) {
  const a = adapters[provider];
  if (!a || typeof a[action] !== 'function' || action === 'status') throw Object.assign(new Error('Integração desconhecida'), { status: 404 });
  return a[action](st, body, ctx);
}
