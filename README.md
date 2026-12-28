# Atelier Lumière: site, agendamento online e painel

Site para estúdio de cílios e sobrancelhas, com agendamento online e painel de gestão (agenda, clientes, serviços, financeiro, estoque, marketing e relatórios). As páginas ficam no GitHub Pages e os dados no Supabase.

## Links (depois de publicado)

- Site: https://joaovdomingos889-collab.github.io/cilios/
- Agendamento para clientes: https://joaovdomingos889-collab.github.io/cilios/#/agendar
- Painel: https://joaovdomingos889-collab.github.io/cilios/admin/

## Configurar o Supabase (uma vez)

1. Em https://supabase.com, crie um projeto novo, separado de outros sites.
2. **SQL Editor > New query**: cole todo o arquivo `supabase/schema.sql` e clique em **Run**.
3. **Authentication > Sign In / Providers**: desligue **Allow new users to sign up**. Assim, só você cria contas.
4. **Authentication > Users > Add user**: crie seu acesso com e-mail e senha, marcando **Auto Confirm User**.
5. **SQL Editor**: libere esse e-mail no painel, trocando nome e e-mail:
   ```sql
   insert into clinica.users(name, email, role, professional_id)
   values ('Seu nome', lower('seu-email@exemplo.com'), 'admin', 1) on conflict (email) do nothing;
   ```
6. Em `services/config.js`, preencha a **Project URL** e a **chave publicável**. Nunca use a chave secreta (`sb_secret_` ou `service_role`).

Depois, entre no painel e preencha **Configurações > Clínica** (telefone, WhatsApp, endereço), **Meu perfil** e **Serviços**. O que estiver vazio não aparece no site.

## Dar acesso a outra pessoa

Crie a conta em **Authentication > Users** no Supabase e cadastre o mesmo e-mail em **Configurações > Usuários e permissões** no painel. Para remover o acesso, desative ou exclua a pessoa no painel.

- **Administrador**: tudo.
- **Gerente**: toda a operação; só vê as configurações.
- **Profissional**: a própria agenda, e consulta de clientes e serviços.

## Segurança

As tabelas ficam no schema privado `clinica`, sem acesso direto pela internet. O site usa `site_api` e o painel usa `painel_api`, que confere login e perfil dentro do banco. Dois agendamentos no mesmo horário são recusados. As fotos enviadas pelo painel são públicas para quem tiver o endereço.

## Rodar no computador

```bash
python -m http.server 8080
```
Abra http://localhost:8080.

## Estrutura

```
index.html, js/, css/     Site
js/content.js             Passo a passo, cuidados e perguntas frequentes
js/lash.js                Desenho do simulador de cílios
admin/                    Painel
services/config.js        Endereço e chave publicável do Supabase
services/backend.js       Login, dados e envio de fotos
supabase/schema.sql       Banco, regras e permissões
```
