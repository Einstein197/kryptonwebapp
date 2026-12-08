# Telegram Mini App — login automático + design system (referência portável)

Extraído do mini app do SQS (`site/`, Next.js App Router) pra reaproveitar num webapp novo
mantendo o mesmo visual e o mesmo esquema de login. Todo trecho de código abaixo é cópia
literal do que já está rodando em produção, não pseudocódigo.

## Stack

- Next.js 16 (App Router), JavaScript puro (sem TypeScript)
- Tailwind CSS v4 (`@theme` direto no CSS, sem `tailwind.config.js`)
- `react-i18next` (opcional — só se o novo app também for multi-idioma)
- Mongoose (se o novo projeto também usa MongoDB; adapta pro seu banco se não)
- Alias de import `@/*` → raiz do projeto, configurado em `jsconfig.json`:
  ```json
  { "compilerOptions": { "paths": { "@/*": ["./*"] } } }
  ```

---

## 1. Login automático via Telegram (initData)

### A ideia geral

Um Telegram Mini App recebe do cliente (`window.Telegram.WebApp.initData`) uma string
assinada pelo próprio Telegram, contendo os dados do usuário + um HMAC-SHA256 calculado com
o token do bot. O fluxo todo:

1. **Front**: lê `initData` (nunca `initDataUnsafe` — esse não é verificado), manda pro
   backend.
2. **Backend**: valida a assinatura HMAC (prova que veio do Telegram de verdade, não foi
   forjado), extrai o `user.id` **do payload assinado** (nunca confia em outro `id` que o
   front possa ter mandado).
3. **Backend**: procura/cria o usuário no seu banco a partir desse `telegramId`.
4. **Backend**: emite um cookie de sessão próprio (`httpOnly`, assinado com HMAC), pra não
   precisar revalidar o `initData` inteiro em toda requisição seguinte.
5. Toda rota protegida lê o `telegramId` **do cookie verificado**, nunca de um campo que o
   cliente mandou no body/query.

Tudo "falha fechada": qualquer coisa que não bata (token ausente, assinatura errada,
`auth_date` velho, cookie corrompido) devolve "não autenticado", nunca deixa passar por
omissão.

### A.1 — Validar o `initData` (HMAC)

```js
// lib/telegramAuth.js
import crypto from 'node:crypto';

const MAX_AUTH_AGE_SEC = 24 * 60 * 60; // recusa initData capturado/reusado depois de 24h

export function verifyTelegramInitData(initData, botToken) {
  if (!botToken || !initData) return { ok: false };

  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return { ok: false };
  params.delete('hash');

  const authDate = Number(params.get('auth_date'));
  if (!Number.isFinite(authDate) || Date.now() / 1000 - authDate > MAX_AUTH_AGE_SEC) {
    return { ok: false };
  }

  // data-check-string: todos os campos menos o hash, ordenados alfabeticamente, "k=v"\n
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computed = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  // comparação em tempo constante — nunca === nem comparar strings hex direto (vaza timing)
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(computed, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false };
  }

  const user = JSON.parse(params.get('user') ?? 'null');
  if (typeof user?.id !== 'number') return { ok: false };

  return { ok: true, user }; // use ESTE user (assinado) — nunca o initDataUnsafe do cliente
}
```

`botToken` é o mesmo token do BotFather que o próprio bot usa pra falar com a API do
Telegram (`TELEGRAM_BOT_TOKEN` no `.env` do webapp — pode ser o mesmo valor do bot, só serve
pra validar assinatura, nunca é exposto ao front).

### A.2 — Sessão própria (cookie assinado)

Depois de validar o `initData` uma vez, emite um cookie de sessão pra não precisar mandar o
`initData` inteiro em toda requisição.

```js
// lib/session.js
import crypto from 'node:crypto';

export const SESSION_COOKIE_NAME = 'miniapp_session';
const SESSION_MAX_AGE_SEC = 30 * 24 * 60 * 60; // 30 dias

function sign(payload) {
  return crypto.createHmac('sha256', process.env.SESSION_SECRET).update(payload).digest('hex');
}

export function createSessionValue(userId) {
  const payload = `${userId}.${Date.now()}`;
  return `${payload}.${sign(payload)}`;
}

export function verifySessionValue(value) {
  if (!value || !process.env.SESSION_SECRET) return { ok: false };

  const parts = value.split('.');
  if (parts.length !== 3) return { ok: false };
  const [userIdStr, issuedAtStr, signature] = parts;

  const payload = `${userIdStr}.${issuedAtStr}`;
  const expected = sign(payload);

  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false };
  }

  const issuedAt = Number(issuedAtStr);
  const userId = Number(userIdStr);
  if (!Number.isFinite(issuedAt) || !Number.isFinite(userId)) return { ok: false };
  if (Date.now() - issuedAt > SESSION_MAX_AGE_SEC * 1000) return { ok: false };

  return { ok: true, userId };
}

export function setSessionCookie(response, userId) {
  response.cookies.set(SESSION_COOKIE_NAME, createSessionValue(userId), {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_SEC,
  });
  return response;
}

export function getVerifiedUserId(request) {
  const raw = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const result = verifySessionValue(raw);
  return result.ok ? result.userId : null;
}
```

`SESSION_SECRET` é um segredo **novo**, só desse projeto (gera um valor aleatório forte,
não reaproveita de outro lugar).

**Formato do cookie**: `"<userId>.<issuedAtMs>.<HMAC-SHA256>"` — simples de propósito, dá pra
debugar olhando o valor (menos a assinatura).

### A.3 — Guard de rota (função wrapper, não `middleware.js`)

```js
// lib/auth.js
import { NextResponse } from 'next/server';
import { getVerifiedUserId } from './session.js';

// IMPORTANTE: NAO usar middleware.js do Next pra isso — o middleware roda no Edge runtime
// por padrao, que nao tem socket TCP (um client de banco tipo Mongoose/pg nao conecta de
// la). Mantem a checagem de sessao dentro do proprio Route Handler, runtime Node padrao.
export function withAuth(handler) {
  return async (request, context) => {
    const userId = getVerifiedUserId(request);
    if (userId == null) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }
    return handler(request, { ...context, userId });
  };
}
```

Toda rota de API protegida vira `export const GET = withAuth(async (request, { userId }) => {...})`
— o `userId` nunca vem de parâmetro/body da requisição, sempre do cookie verificado.

### A.4 — Rota de handshake

```js
// app/api/auth/telegram/route.js
import { NextResponse } from 'next/server';
import { verifyTelegramInitData } from '@/lib/telegramAuth.js';
import { setSessionCookie } from '@/lib/session.js';
// import { findOrCreateUser } from '...'; // seu banco

export async function POST(request) {
  const { initData } = await request.json().catch(() => ({}));

  const verified = verifyTelegramInitData(initData, process.env.TELEGRAM_BOT_TOKEN);
  if (!verified.ok) {
    return NextResponse.json({ error: 'invalid_init_data' }, { status: 401 });
  }

  // PONTO DE CUSTOMIZACAO: no projeto original (SQS), essa busca e' find-ONLY (nunca cria
  // conta aqui, porque o schema do usuario exige um campo so' coletavel em outro fluxo) -
  // se o seu caso nao tem essa restricao, pode fazer find-or-create direto aqui.
  const user = await findUserByTelegramId(verified.user.id);

  if (!user) {
    return NextResponse.json({ registered: false });
  }

  const response = NextResponse.json({ registered: true, user: { /* campos publicos */ } });
  setSessionCookie(response, user.id);
  return response;
}
```

### A.5 — Front: handshake automático + re-auth silenciosa

```js
// components/AuthProvider.js
'use client';
import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';

const AuthContext = createContext(null);

// o sinal confiavel e' o initData NAO VAZIO - so checar se window.Telegram.WebApp existe
// nao basta (o script carrega normal num navegador comum tambem, so que sem initData).
function getTelegramInitData() {
  if (typeof window === 'undefined') return null;
  const tg = window.Telegram?.WebApp;
  return tg?.initData && tg.initData.length > 0 ? tg.initData : null;
}

async function handshake() {
  const initData = getTelegramInitData();
  if (!initData) return { status: 'not_telegram' };

  window.Telegram.WebApp.ready();
  window.Telegram.WebApp.expand();

  const res = await fetch('/api/auth/telegram', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ initData }), // initData CRU, nunca remontado/reparseado
  });

  if (!res.ok) return { status: 'error' };
  const data = await res.json();
  if (!data.registered) return { status: 'not_registered' };
  return { status: 'authenticated', user: data.user };
}

export function AuthProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', user: null });
  const reauthInFlight = useRef(null);

  useEffect(() => {
    handshake().then(setState);
  }, []);

  // chamado pelo apiFetch quando uma rota devolve 401 (sessao expirada) - reabre o
  // handshake silenciosamente (o initData continua disponivel a qualquer momento via
  // window.Telegram.WebApp, o usuario nao precisa fazer nada)
  const reauth = useCallback(() => {
    if (!reauthInFlight.current) {
      reauthInFlight.current = handshake().finally(() => {
        reauthInFlight.current = null;
      });
    }
    return reauthInFlight.current;
  }, []);

  const apiFetch = useCallback(
    async (path, options = {}) => {
      const run = () => fetch(path, { ...options, credentials: 'same-origin' });
      let res = await run();
      if (res.status === 401) {
        const result = await reauth();
        if (result.status === 'authenticated') {
          setState(result);
          res = await run(); // tenta de novo so uma vez
        }
      }
      return res;
    },
    [reauth]
  );

  return <AuthContext.Provider value={{ ...state, apiFetch }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth precisa estar dentro de <AuthProvider>');
  return ctx;
}
```

Daqui pra frente, **todo** fetch do app passa por `apiFetch` (não `fetch` cru) — isso é o que
dá a "sessão nunca expira de verdade pro usuário": se o cookie expirar, a re-autenticação
acontece sozinha porque o `initData` do Telegram está sempre disponível de novo.

### A.6 — Front: gate de tela por status

```js
// components/AuthGate.js
'use client';
import { useAuth } from './AuthProvider.js';

export function AuthGate({ children }) {
  const { status } = useAuth();

  if (status === 'loading') return <LoadingScreen />;
  if (status === 'not_telegram') return <Screen title="Abra pelo Telegram">...</Screen>;
  if (status === 'not_registered') return <Screen title="Falta se registrar">...</Screen>;
  if (status === 'error') return <Screen title="Algo deu errado">...</Screen>;

  return children; // so' renderiza o app de verdade quando status === "authenticated"
}
```

`initData` vazio fora do Telegram **é esperado**, não é erro — o script
`telegram-web-app.js` carrega normal em qualquer navegador, só que sem dado nenhum. Trata
como estado de UI, não como exceção.

### Variáveis de ambiente necessárias

| Variável | Uso |
|---|---|
| `TELEGRAM_BOT_TOKEN` | Mesmo token do bot (BotFather) — só pra validar a assinatura HMAC, nunca exposto ao front |
| `SESSION_SECRET` | Segredo novo, só desse projeto — assina o cookie de sessão |

### Script obrigatório no `<head>`

```jsx
// app/layout.js
<Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
```

Precisa carregar **antes** do app hidratar — `strategy="beforeInteractive"` do
`next/script` garante isso — senão `window.Telegram.WebApp` ainda não existe quando o
`AuthProvider` roda o handshake.

---

## 2. Design system

Referência visual original: dashboard "Dashboard Tennis" (Ceptari Tyas, Dribbble/Figma
community) — fundo lavanda claro, cards brancos arredondados com sombra suave, roxo/índigo
forte como primária, tiles sólidos coloridos de estatística. As cores de marca (dourado/
vermelho) vieram amostradas de arte real do projeto, não chutadas — troque pelos tons da sua
própria marca mantendo a mesma estrutura de tokens.

### 2.1 — Tokens (Tailwind v4, direto no CSS)

```css
/* app/globals.css */
@import "tailwindcss";

@theme {
  --color-bg: #f3f1fb;
  --color-card: #ffffff;
  --color-ink: #1e1b3a;
  --color-ink-soft: #6b6690;

  --color-brand-purple: #6d4aff;
  --color-brand-purple-dark: #5536e0;
  --color-brand-purple-soft: #ebe6ff;

  /* cores de marca - troque pelas suas, mantendo a estrutura (principal/light/escura) */
  --color-brand-gold: #deb527;
  --color-brand-gold-light: #f0cd51;
  --color-brand-maroon: #500606;

  /* paleta neon so' como detalhe fino (badges, acentos) - nunca dominante */
  --color-accent-cyan: #3fd4e8;
  --color-accent-magenta: #d946d9;

  /* tons extras pros StatTiles coloridos */
  --color-tile-navy: #232358;
  --color-tile-orange: #ff8a3d;
  --color-tile-pink: #ff5c7a;

  --radius-card: 1.25rem;
  --shadow-card: 0 8px 24px -8px rgba(76, 29, 149, 0.14);
}

body {
  background: var(--color-bg);
  color: var(--color-ink);
}

.tabular-nums {
  font-variant-numeric: tabular-nums;
}
```

Sem `tailwind.config.js` separado — Tailwind v4 lê os tokens direto do `@theme` no CSS, e
`bg-brand-purple`, `text-ink-soft`, `rounded-card`, `shadow-card` etc. já saem prontos como
utilities.

### 2.2 — Componentes primitivos (`components/ui/`)

**Card** — bloco branco arredondado, base de quase toda seção:

```jsx
export function Card({ children, className = '' }) {
  // className pode trazer um bg- proprio (ex: card de perfil colorido) - so aplica o
  // bg-card default quando ninguem mandou outro, senao os dois bg- competem na cascata
  // do Tailwind e o hardcoded aqui pode ganhar por acidente (bug real que ja aconteceu)
  const bg = className.includes('bg-') ? '' : 'bg-card';
  return <div className={`rounded-card ${bg} p-5 shadow-card ${className}`}>{children}</div>;
}
```

**Skeleton** — mesmo cuidado de `bg-` condicional:

```jsx
export function Skeleton({ className = '' }) {
  const bg = className.includes('bg-') ? '' : 'bg-brand-purple-soft';
  return <div className={`animate-pulse rounded-lg ${bg} ${className}`} />;
}
```

> **Armadilha a evitar**: se um componente tem um `bg-X` fixo no próprio JSX E aceita um
> `className` que às vezes também traz outro `bg-Y`, as duas classes competem na cascata
> do Tailwind e **não é garantido** que a última na string vença — pode sair com o fundo
> errado silenciosamente. Sempre condicione o `bg-` default a "só aplica se `className` não
> trouxer um" (como acima), em vez de confiar na ordem das classes.

**StatTile** — tile sólido colorido de estatística (número grande + label pequena):

```jsx
const TONE_CLASSES = {
  purple: 'bg-brand-purple text-white',
  gold: 'bg-brand-gold text-brand-maroon',
  navy: 'bg-tile-navy text-white',
  orange: 'bg-tile-orange text-white',
  pink: 'bg-tile-pink text-white',
};

export function StatTile({ label, value, sub, tone = 'navy', className = '', action = null }) {
  return (
    <div className={`rounded-card p-4 ${TONE_CLASSES[tone]} ${className}`}>
      <div className="text-xs font-semibold uppercase tracking-wide opacity-80">{label}</div>
      <div className="tabular-nums mt-1 text-2xl font-bold">{value}</div>
      {sub ? <div className="mt-0.5 text-xs opacity-80">{sub}</div> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
```

**Button**:

```jsx
export function Button({ children, variant = 'primary', className = '', ...props }) {
  const base = 'rounded-full px-5 py-3 text-sm font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed';
  const variants = {
    primary: 'bg-brand-purple text-white active:bg-brand-purple-dark',
    ghost: 'bg-brand-purple-soft text-brand-purple-dark',
  };
  return <button className={`${base} ${variants[variant]} ${className}`} {...props}>{children}</button>;
}
```

**StatusBadge** — pill pequena de status (pending/completed/failed/etc.), cores semânticas
fixas (âmbar/esmeralda/rosa) independente do tema da marca.

### 2.3 — Layout shell (mobile-first, max-w-md)

```jsx
// app/layout.js
<body className="min-h-screen bg-bg font-sans text-ink antialiased">
  <AuthProvider>
    <AuthGate>
      <div className="mx-auto max-w-md pb-24">{children}</div>
      <BottomNav />
    </AuthGate>
  </AuthProvider>
</body>
```

- Conteúdo sempre dentro de `max-w-md` centralizado — o app é pensado pra abrir dentro do
  WebView do Telegram (largura de celular), mesmo acessado num desktop.
- `pb-24` no wrapper do conteúdo dá espaço pro `BottomNav` fixo não cobrir o final da página.
- `BottomNav`: `fixed inset-x-0 bottom-0`, fundo `bg-card/95 backdrop-blur`, ícones **SVG
  desenhados à mão** (`stroke`, sem preenchimento, `strokeWidth: 1.8`) — nunca emoji nem
  biblioteca de ícones, pra manter consistência visual entre todos os ícones do app. Cor do
  ícone ativo vs inativo via `var(--color-brand-purple)` / `var(--color-ink-soft)`.

### 2.4 — Padrões de tela

- **Card de perfil** no topo do dashboard: bloco sólido `bg-brand-purple text-white`,
  nome/identificação em destaque, pílula secundária com info extra (`bg-white/15`).
- **Grid de 3 StatTiles** logo abaixo, cada um com `tone` diferente.
- **Skeleton enquanto carrega**: mesma geometria do conteúdo final (evita "pulo" de layout
  quando os dados chegam) — ver `AppShellSkeleton` como exemplo de skeleton de página
  inteira.
- **Erro/estado vazio**: sempre com `text-ink-soft`, nunca cinza genérico do Tailwind.
- **Alerta de aviso** (ex: "isso expira em X"): `text-rose-600 font-medium` quando precisa
  chamar atenção de verdade; `text-ink-soft` quando é só informativo.

---

## 3. O que é específico do SQS (não copiar direto)

- `find`-only (nunca auto-cria conta) no handshake — é assim porque o schema de usuário do
  SQS exige um campo (`wallet`) que só um fluxo separado no bot sabe coletar/validar. Se o
  novo projeto não tem essa restrição, pode fazer `findOrCreateUser` direto no handshake.
- Cores de marca (dourado/vermelho) amostradas da arte oficial do SQS — troca pelos tons da
  nova marca, mantendo a mesma **estrutura** de tokens (principal + variações + tiles).
- `TELEGRAM_BOT_TOKEN` tem que ser o token do bot novo (cada bot/app tem o seu).
