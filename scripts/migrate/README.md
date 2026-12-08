# Migrando o Krypton para outro dono

Este processo transfere o banco (schema + todos os dados) do seu projeto
Supabase para um projeto Supabase novo e vazio do novo dono. O app inteiro
vive no schema `public` - não usa Supabase Auth nem Storage - então isso
cobre 100% do banco.

Os dois arquivos já estão prontos nesta pasta (gerados direto do banco
atual, não precisa rodar nada de novo a menos que os dados mudem e você
queira uma exportação mais recente):

- **`schema.sql`** - concatenação de todas as migrations, na ordem certa.
  Recria todas as tabelas, funções, triggers e policies de RLS.
- **`krypton_data_AAAAMMDD_HHMMSS.sql`** - todos os dados reais (jogadores,
  fazendas, PVP, etc.), em `INSERT`s na ordem certa de dependência.

**Esses dois arquivos contêm TODOS os dados reais dos jogadores (Telegram
id, nome, estado da fazenda, histórico de PVP, etc.) - mande para o novo
dono por um canal privado, nunca em link público/repo público.**

O que isso NÃO transfere (precisa ser feito separado, fora destes
arquivos):

1. **O código**: transferir o repositório no GitHub (Settings > Transfer
   ownership, ou dar acesso de admin) e o projeto na Vercel (Vercel >
   Project Settings > Transfer, ou o novo dono conecta o repo transferido
   num projeto Vercel próprio). Isso já leva junto o `HANDOFF.md` na raiz
   do repo - um resumo do projeto pra IA do novo dono ler primeiro.
2. **As variáveis de ambiente** na Vercel do novo dono - todas as de
   `.env.example`, com os valores do projeto Supabase NOVO (ele pega
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` e
   `SUPABASE_SERVICE_ROLE_KEY` direto no dashboard do projeto novo, em
   Project Settings > API). `SESSION_SECRET` deve ser um valor novo e
   secreto gerado por ele (ok trocar - só invalida sessões antigas, os
   jogadores re-autenticam sozinhos pelo Telegram). As chaves de terceiros
   (Adexora App ID, RichAds, Telegram bot token, etc.) são dele também.

## Passo 1 - Novo dono: criar o projeto novo e vazio

Ele cria um projeto Supabase novo do zero (supabase.com/dashboard > New
project) e **não roda nenhuma migration nem cria nenhuma tabela nele** - o
`schema.sql` já cria tudo.

## Passo 2 - Novo dono: aplicar os dois arquivos, nesta ordem

Tem duas formas de aplicar - escolha uma, sem precisar instalar nada além
do que já tiver:

### Opção A - SQL Editor do Supabase (mais simples, sem instalar nada)

1. No dashboard do projeto NOVO: **SQL Editor > New query**.
2. Cole o conteúdo de `schema.sql` inteiro e clique em Run.
3. Numa nova query, cole o conteúdo de `krypton_data_*.sql` inteiro e
   clique em Run.

### Opção B - `psql` (melhor se o SQL Editor travar com o arquivo de dados grande)

Precisa ter o cliente `psql` instalado:
- Windows: https://www.postgresql.org/download/windows/ (ou
  `choco install postgresql` / `winget install PostgreSQL.PostgreSQL`)
- Mac: `brew install postgresql`
- Linux: `sudo apt install postgresql-client`

Pegue a connection string em **Project Settings > Database > Connection
string > URI** (use a "Direct connection"; se a rede não conseguir
conectar nela, use a "Session pooler").

```
TARGET_DB_URL="postgresql://postgres:SENHA@db.YYYY.supabase.co:5432/postgres" ./import.sh schema.sql
TARGET_DB_URL="postgresql://postgres:SENHA@db.YYYY.supabase.co:5432/postgres" ./import.sh krypton_data_AAAAMMDD_HHMMSS.sql
```
ou no PowerShell:
```
$env:TARGET_DB_URL = "postgresql://postgres:SENHA@db.YYYY.supabase.co:5432/postgres"
.\import.ps1 schema.sql
.\import.ps1 krypton_data_AAAAMMDD_HHMMSS.sql
```

No final do segundo comando ele mostra uma contagem de linhas de algumas
tabelas - confirme que os números fazem sentido (não é zero).

Se der erro no meio do import: não rode de novo por cima do mesmo banco.
Ou cria um projeto novo vazio e tenta de novo, ou limpa o schema antes de
tentar de novo:
```
psql "$TARGET_DB_URL" -c "drop schema public cascade; create schema public;"
```

## Passo 3 - Verificar

Com as variáveis de ambiente da Vercel apontando pro projeto novo (passo
"o que isso não transfere", item 2), abrir o app e confirmar que uma conta
de teste conhecida aparece com os dados certos (coins, tiles, PVP rating).

## Se os dados mudarem e precisar gerar uma exportação mais nova

Rode (precisa do `.env` local com `SUPABASE_SERVICE_ROLE_KEY`):
```
node scripts/migrate/export-data.js
```
Isso lê o banco atual (só leitura, não muda nada) e gera um novo
`krypton_data_AAAAMMDD_HHMMSS.sql`. O `schema.sql` só precisa ser
regenerado se migrations novas forem adicionadas depois desta exportação -
nesse caso, concatene `supabase/migrations/*.sql` em ordem de novo.

(`export.sh`/`export.ps1` fazem a mesma coisa via `pg_dump` direto - só
precisam do cliente Postgres instalado - caso prefira esse caminho no
lugar do `export-data.js`.)
