# Atelier Lumière — Lash & Brow Studio

Plataforma completa para clínica de cílios e sobrancelhas: **site público** com agendamento online + **dashboard administrativo** (SaaS de gestão).

Sem dependências externas: Node.js ≥ 22.13 (usa `node:sqlite` nativo), servidor HTTP próprio e front-end em JavaScript puro (ES modules).

## Como rodar

```bash
npm start          # http://localhost:3000  (site)  ·  http://localhost:3000/admin  (painel)
npm run dev        # reinicia ao salvar arquivos
npm run reset      # recria o banco com os dados demonstrativos
```

Porta: variável `PORT`. Segredo dos tokens: `APP_SECRET` (senão é gerado em `data/secret.key`).

### Acesso de demonstração
O sistema vem configurado para **uma pessoa só**: a dona do estúdio, que é administradora e também quem faz os atendimentos.

| Perfil | E-mail | Senha |
|---|---|---|
| Administradora (Isabela Moreau) | admin@atelierlumiere.com.br | admin123 |

> Troque a senha em **Configurações › Minha conta** antes de usar de verdade.

Com uma única profissional, o site pula a etapa “escolha a profissional” no agendamento e o painel esconde os filtros por profissional (o menu “Profissionais” vira “Meu perfil”). Se um dia contratar alguém, cadastre em **Meu perfil › Adicionar profissional** e crie o acesso em **Configurações › Usuários** — tudo volta a aparecer automaticamente.

## Estrutura
```
server.js              API REST, autenticação (HMAC + scrypt), permissões, regras de negócio, estáticos
db.js                  Schema SQLite + dados demonstrativos (12 meses de histórico)
integrations/index.js  Adaptadores WhatsApp (wa.me / Cloud API), Instagram Graph API, pagamentos
public/                Site público (Home, Serviços, Agendar, Sobre, Contato)
public/admin/          Dashboard: app.js (shell), core.js (componentes), pages/*.js (módulos)
data/                  Banco (clinic.db) e segredo — não versionar
uploads/               Arquivos enviados (biblioteca, fotos, logo)
```

## Integração entre módulos
- Agendamento do site → cria/encontra a cliente pelo telefone, valida disponibilidade (expediente, horário da profissional, bloqueios, conflitos) e registra na agenda.
- Atendimento marcado como **concluído** → lançamento automático no financeiro (com forma de pagamento); cancelar/falta remove o lançamento.
- Movimentação de estoque → atualiza saldo; entrada pode virar despesa no financeiro.
- Visão geral, CRM (último atendimento, total gasto, frequentes/inativas) e relatórios são calculados a partir dos mesmos dados.

## Níveis de acesso (para quando houver equipe)
- **Administrador**: tudo, incluindo usuários, integrações e configurações.
- **Gerente**: toda a operação; configurações somente leitura; sem gestão de usuários.
- **Profissional**: apenas a própria agenda (criar, confirmar, concluir, bloquear), consulta de clientes e serviços.

As regras são aplicadas no servidor (não só na interface). Tokens de integração nunca são enviados ao navegador.

## Integrações (preparadas, não simuladas)
- **WhatsApp**: links `wa.me` funcionam sem configuração. Com *Phone Number ID* + token da Cloud API, `POST /api/integrations/whatsapp/send` envia de fato.
- **Instagram / Meta Business**: com Account ID + token, “Sincronizar” importa seguidores reais. Sem credenciais, os indicadores são registrados manualmente e a interface informa isso.
- **Pagamentos**: estrutura e configuração do provedor prontas; o adaptador de cobrança ainda precisa ser implementado.

## Exportações
- **Excel**: planilhas `.xls` (SpreadsheetML, várias abas) em Relatórios, Financeiro, Clientes e Estoque.
- **PDF**: relatório formatado aberto para impressão → “Salvar como PDF”.

## Observações
- Fotos de demonstração vêm do Unsplash (precisam de internet). Substitua pelas suas na Biblioteca, em Serviços e em Profissionais.
- A galeria “Antes & depois” da Home usa as imagens da categoria *Antes e depois* com um filtro ilustrativo no lado “antes”; para comparações reais, envie as suas fotos.
