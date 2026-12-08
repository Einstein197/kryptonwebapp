# Integração nativa com o Telegram (Mini App): verificação e vínculo do usuário

> Como o Russell's B-Boy Life identifica, verifica e salva o usuário do Telegram no momento em que o site abre, e o que reaproveitar (e melhorar) num novo Mini App.
> Referências no código deste repo: `lib/telegram-auth.ts`, `lib/session.ts`, `lib/auth-context.ts`, `lib/user-store.ts`, `app/actions/user-account.ts`.

---

## TL;DR

1. O Mini App abre dentro do Telegram, e o Telegram injeta `window.Telegram.WebApp.initData`: uma query string **assinada** com o token do bot.
2. O cliente envia esse `initData` **cru** para o servidor. Nunca confie em `initDataUnsafe`.
3. O servidor valida a assinatura (HMAC-SHA256 com o token do bot) e a idade (`auth_date`). Só então lê o `user.id`.
4. O servidor procura o usuário **pelo `telegram_id`**. Se não existir, cria; se existir, atualiza nome, @username e idioma.
5. O servidor emite um **cookie de sessão próprio, assinado e `httpOnly`**. Daí em diante, toda server action descobre "quem é" pelo cookie, nunca por um `userId` vindo do cliente.
6. **Sempre salve o `telegram_id`.** É a única identidade estável que o Telegram dá (ver seção 6).

---

## 1. Peças necessárias

| Item | Para quê | Onde |
|---|---|---|
| Bot no @BotFather | Dono do Mini App; o token assina o `initData` | `/newbot` |
| Main Mini App configurada | Faz `t.me/<bot>?startapp` abrir o app direto | BotFather → Bot Settings → Configure Mini App → URL do site |
| `TELEGRAM_BOT_TOKEN` | Validar o `initData` e chamar a Bot API | `.env` / Vercel (só servidor) |
| `SESSION_SECRET` | Assinar o cookie de sessão próprio | `.env` / Vercel (só servidor) |
| SDK do Telegram no cliente | Ter acesso a `window.Telegram.WebApp` | `<script src="https://telegram.org/js/telegram-web-app.js">` ou o pacote `@twa-dev/sdk` (usado aqui, importado dinamicamente em `app/page.tsx`) |

> ⚠️ Cada bot tem o seu token. Se o novo Mini App for de **outro bot**, o `initData` dele só valida com o token **desse** bot.

---

## 2. Fluxo completo (o que acontece quando o site abre)

```
Telegram abre o Mini App (botão do bot, link ?startapp, menu)
        │  injeta window.Telegram.WebApp.initData (assinado)
        ▼
[Cliente] detecta Telegram → tg.ready(); tg.expand()
        │  envia initData CRU para uma server action
        ▼
[Servidor] verifyTelegramInitData(initData, BOT_TOKEN)
        │  ✗ inválido / velho → recusa (sem usuário, sem sessão)
        │  ✓ válido → user.id confiável
        ▼
[Servidor] upsert em users: busca por telegram_id → fallback por username → cria
        ▼
[Servidor] createSession(user.id) → cookie httpOnly assinado (30 dias)
        ▼
[Cliente] recebe o usuário e segue para o jogo
        │
        ▼
Toda server action seguinte: resolveVerifiedUserId() lê o cookie
e compara com o userId alegado (verifySessionMatchesUser)
```

---

## 3. Lado do cliente

### 3.1 Detectar se está dentro do Telegram

O sinal confiável é o `initData` **não vazio**. Só a presença de `window.Telegram.WebApp` não basta, porque o script também carrega num navegador comum.

```ts
// lib/user-store.ts — checkIsTelegramWebApp()
const tg = window.Telegram?.WebApp;
const isTelegram = !!tg?.initData && tg.initData.length > 0;

if (isTelegram) {
  tg.ready();   // avisa o Telegram que o app carregou (tira o loading)
  tg.expand();  // ocupa a altura toda
}
```

### 3.2 Enviar o `initData` cru para o servidor

```ts
const initData = window.Telegram?.WebApp?.initData ?? null;   // string assinada
const user = await upsertTelegramUserAction(telegramUser, deviceFingerprint, initData);
```

Regras:
- **`initDataUnsafe` serve só para mostrar coisas na tela** (nome, foto, idioma) antes de o servidor responder. Qualquer pessoa pode editá-lo no console.
- O `initData` precisa ir **exatamente como veio**, sem parsear e remontar, senão a assinatura quebra.

---

## 4. Lado do servidor

### 4.1 Validar o `initData` (algoritmo oficial)

Documentação: https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
Implementação deste repo: `lib/telegram-auth.ts` (pode ser copiada para o novo projeto).

```ts
import "server-only";
import crypto from "node:crypto";

const MAX_AUTH_AGE_SEC = 24 * 60 * 60; // recusa initData capturado/reusado depois de 24h

export function verifyTelegramInitData(initData: string, botToken: string | undefined) {
  if (!botToken || !initData) return { ok: false as const };      // falha FECHADA

  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return { ok: false as const };
  params.delete("hash");

  const authDate = Number(params.get("auth_date"));
  if (!Number.isFinite(authDate) || Date.now() / 1000 - authDate > MAX_AUTH_AGE_SEC) return { ok: false as const };

  // data-check-string: todos os campos menos o hash, em ordem alfabética, "k=v" separados por \n
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");

  const secretKey = crypto.createHmac("sha256", "WebAppData").update(botToken).digest();
  const computed = crypto.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");

  const a = Buffer.from(hash, "hex"), b = Buffer.from(computed, "hex");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { ok: false as const }; // compare em tempo constante

  const user = JSON.parse(params.get("user") ?? "null");
  if (typeof user?.id !== "number") return { ok: false as const };
  return { ok: true as const, user };  // ← use ESTE user (assinado), não o initDataUnsafe
}
```

Pontos importantes:
- **Falha fechada:** sem token, ou com qualquer erro, retorna `ok: false`. Nunca "deixa passar".
- O `initData` assinado também traz `start_param` (o valor de `?startapp=xxx`), útil para indicação ou referral.
- **Alternativa sem token:** o `initData` também traz um campo `signature`, que terceiros podem validar com a chave pública Ed25519 do Telegram, sem ter o token do bot. Só vale a pena se outro serviço precisar validar o usuário. No nosso caso, o HMAC basta.

### 4.2 Criar ou atualizar o usuário (sempre pelo `telegram_id`)

Lógica de `upsertTelegramUserAction` (`app/actions/user-account.ts`):

1. Busca `users` **por `telegram_id`** (coluna `UNIQUE`).
2. Se não achar, faz fallback por `telegram_username`. Isso existe só para linhas antigas, criadas antes da coluna `telegram_id`.
3. **Existe:** atualiza `telegram_id` (backfill), `telegram_username` (a pessoa pode ter trocado o @), `first_name`, `last_name`, `language_code`, `is_premium` e `last_login`.
   - Se o novo @ colidir com o de outra conta (erro `23505`), mantém o @ antigo em vez de bloquear o login.
4. **Não existe:** insere uma linha nova com `telegram_id` e os dados acima.
5. Corta nomes em 60 caracteres, porque esses campos vêm do cliente.

> Histórico: este projeto buscava o usuário **só pelo @username**. Quem trocava o @ no Telegram caía no "insert", batia na `UNIQUE` do `telegram_id` e **ficava travado fora do jogo**. Por isso a busca é sempre pelo id primeiro.

### 4.3 Emitir a sessão

`lib/session.ts`: cookie `bboy_session` com o valor `"<userId>.<issuedAtMs>.<HMAC-SHA256(SESSION_SECRET)>"`.

```ts
cookieStore.set("bboy_session", `${payload}.${signature}`, {
  httpOnly: true,     // JS do cliente não lê
  secure: true,
  sameSite: "lax",
  path: "/",
  maxAge: 30 * 24 * 60 * 60,
});
```

A sessão **só é emitida se** `verifyTelegramInitData` passou **e** `verified.user.id === telegram_id` do usuário encontrado ou criado.

### 4.4 Usar a sessão em toda ação

`lib/auth-context.ts`:
- `resolveVerifiedUserId()` lê a sessão do Supabase Auth (contas de e-mail) **ou** o `bboy_session` (contas do Telegram), e recusa contas banidas.
- `verifySessionMatchesUser(userId)` deve ser chamado no começo de **toda** server action que age "em nome de" um usuário:

```ts
export async function claimSomething(userId: string) {
  if (!(await verifySessionMatchesUser(userId))) return { ok: false, error: "unauthorized" };
  // ...
}
```

> Motivo: os `userId` são públicos (aparecem no ranking). Antes desse guard, qualquer pessoa podia chamar uma ação passando o id de outro jogador, inclusive o do admin.

---

## 5. Vincular o Telegram quando o usuário entra pelo navegador

Fora do Telegram **não existe `initData`**. Hoje, neste projeto, quem entra pelo navegador usa e-mail/senha (Supabase Auth) ou carteira WAX, e essas contas ficam com `telegram_id = null`. **Ainda não existe fluxo para vincular o Telegram a uma conta web.** Para o novo app, as opções são:

| Opção | Como funciona | Prós / contras |
|---|---|---|
| **A. Abrir pelo Mini App** (recomendado) | O site mostra o botão "Abrir no Telegram" → `https://t.me/<bot>?startapp` | Zero código novo de auth; a identidade sai do `initData`. Não serve para quem quer jogar no navegador. |
| **B. Telegram Login Widget** | Botão oficial "Log in with Telegram" no site (https://core.telegram.org/widgets/login). Exige `/setdomain` no BotFather. | Login de verdade no navegador. ⚠️ **Algoritmo de hash diferente** do Mini App: `secret = SHA256(bot_token)` (sem o "WebAppData") e os campos vêm separados, não numa query string. |
| **C. Deep link com código** | Usuário logado na web clica "Vincular Telegram" → o servidor gera um código de uso único (ex: 10 min) → abre `https://t.me/<bot>?start=link_<código>` → o webhook do bot recebe `/start link_<código>` com `message.from.id` → grava `telegram_id` na conta dona do código. | Funciona para contas e-mail/WAX existentes e já deixa o usuário com o bot iniciado (o bot pode mandar DM). Exige webhook (este repo já tem `app/api/telegram/webhook/route.ts`). |

Regras para qualquer vínculo:
- `telegram_id` tem `UNIQUE`. Se o Telegram já pertencer a **outra** conta, **não sobrescreva**: mostre um erro ("este Telegram já está ligado a outra conta") e, se precisar, faça o merge manualmente.
- Registre o vínculo em log/auditoria.

---

## 6. Por que SEMPRE salvar o `telegram_id`

O `telegram_id` é o **único identificador estável** que o Telegram fornece. Salve-o em **toda** conta que passar pelo Telegram, e no momento do primeiro login, não depois.

| Motivo | Detalhe |
|---|---|
| **O @username muda ou nem existe** | O usuário pode trocar o @ quando quiser, e muitas contas não têm @. Usar o @ como chave já causou travamento de login neste projeto (seção 4.2). |
| **A Bot API só fala por id** | Mandar DM (`sendMessage` com `chat_id = telegram_id`), notificações e lembretes. *O usuário precisa ter iniciado o bot.* |
| **Pagamentos com Stars** | O reembolso (`refundStarPayment`) exige o `user_id` do Telegram. Sem ele, o reembolso falha (`app/actions/store-admin.ts` retorna `no_telegram_id`). |
| **Identidade entre os seus apps** | O mesmo usuário tem o **mesmo `telegram_id`** em todos os seus bots e Mini Apps. É a chave para ligar a conta do jogo com a conta do novo Mini App. |
| **Anti multi-conta** | Uma conta do Telegram = um `telegram_id`. Ajuda a detectar e bloquear contas duplicadas. |
| **Suporte e admin** | Achar o jogador de forma certeira, mesmo se ele trocou nome e @. |

Como guardar:
- Coluna **`bigint`** (ids passam de 2³¹; em JS cabem com folga dentro de `Number.MAX_SAFE_INTEGER`).
- **`UNIQUE`**, mas nullable se o app também aceitar contas sem Telegram (e-mail, carteira), como aqui (`supabase/sql/061_email_auth.sql`, constraint `users_has_identity_check`).
- Nunca aceite um `telegram_id` vindo do cliente. Ele só pode vir do `initData` validado, do Login Widget validado ou do webhook (`message.from.id`).

---

## 7. Esquema sugerido para o novo Mini App

```sql
CREATE TABLE public.users (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  telegram_id       bigint UNIQUE,              -- SEMPRE preenchido quando vier do Telegram
  telegram_username text,                        -- só exibição; pode mudar ou faltar
  first_name        text NOT NULL DEFAULT '',
  last_name         text,
  language_code     text,
  is_premium        boolean NOT NULL DEFAULT false,
  photo_url         text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  last_login        timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;   -- sem policies para anon: só o servidor (service role) acessa
```

---

## 8. O que melhorar no novo app em relação a este

1. **Validar ANTES de gravar.** Aqui, o `upsertTelegramUserAction` cria ou atualiza a linha com os dados do `initDataUnsafe` e só depois valida o `initData` (a validação apenas decide se emite a sessão). No novo app, valide primeiro e use **só** o `user` do `initData` validado. Se for inválido, não grave nada.
2. **Não exigir @username.** Aqui, quem não tem @ é bloqueado (`no_telegram_username`). Com o `telegram_id` como chave, dá para aceitar e gerar um apelido (`user_<id>`).
3. **Renovar a sessão** a cada abertura do Mini App, já que o `initData` chega novo toda vez.
4. **Vínculo web ↔ Telegram desde o início** (opção C da seção 5), se o app também tiver login pelo navegador.

---

## 9. Armadilhas conhecidas

- **`initData` vazio** quando o link é aberto no navegador, e não como Mini App, ou quando o app abre por um **botão de teclado** (reply keyboard `web_app`). Abra sempre por link `?startapp`, pelo botão de menu do bot ou por um botão inline `web_app` (este último só funciona em chat privado; em grupos use um botão de URL apontando para `?startapp`).
- **Token errado:** o `initData` de um bot não valida com o token de outro bot.
- **Relógio e idade:** `auth_date` velho (mais de 24h) é recusado. Se o Mini App ficar aberto por muito tempo, peça para reabrir.
- **Não remontar o `initData`:** valide a string exata que o Telegram entregou.
- **`initDataUnsafe` não prova nada:** só serve para exibição.
- **Telegram Desktop e web** também abrem Mini Apps com `initData` válido. Trate-os igual ao celular.
