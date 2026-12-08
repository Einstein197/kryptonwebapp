# Login automático, idioma automático e integração com AdsGram

> Guia de referência para reaproveitar no novo Mini App/bot: como o login do Telegram é detectado automaticamente, como o idioma é escolhido automaticamente, e como funciona a integração de anúncios recompensados via AdsGram.
> Para o fluxo completo de **verificação/segurança** do login (HMAC, sessão, armadilhas), ver `docs/telegram-mini-app-auth.md` neste mesmo repo — leve os dois arquivos para o projeto novo. Este arquivo cobre o login só por cima (seção 1); o foco dele é idioma (seção 2) e AdsGram (seção 3), que não existem no outro doc.

---

## 1. Login automático com Telegram (resumo)

Quando o Mini App abre dentro do Telegram, o próprio Telegram injeta `window.Telegram.WebApp.initData` — uma query string **assinada** com o token do bot, contendo os dados do usuário. O fluxo é:

1. **Cliente** detecta que está dentro do Telegram pela presença de um `initData` não vazio (não basta checar se `window.Telegram.WebApp` existe — o script carrega até fora do Telegram):
   ```ts
   const tg = window.Telegram?.WebApp;
   const isTelegram = !!tg?.initData && tg.initData.length > 0;
   if (isTelegram) { tg.ready(); tg.expand(); }
   ```
2. **Cliente** envia o `initData` **cru** (nunca `initDataUnsafe`, que qualquer um edita no console) pra uma server action.
3. **Servidor** valida a assinatura HMAC-SHA256 com o `TELEGRAM_BOT_TOKEN` e a idade do `auth_date` (`lib/telegram-auth.ts`). Só confia no `user.id` depois disso passar.
4. **Servidor** busca o usuário **pelo `telegram_id`** (nunca pelo `@username`, que muda) — cria se não existir, atualiza nome/@/idioma se existir.
5. **Servidor** emite um cookie de sessão próprio, assinado e `httpOnly` (`lib/session.ts`). Daí em diante, toda ação confere a sessão, nunca confia num `userId` vindo do cliente.

Não repita isso aqui — o algoritmo de validação, o schema de tabela sugerido e a lista de armadilhas (token errado, `initData` vazio em certos tipos de botão, idade do `auth_date`, etc.) já estão completos em `docs/telegram-mini-app-auth.md`.

---

## 2. Idioma automático

### TL;DR
1. 4 locales suportados neste repo: `en`, `pt`, `ru`, `uk` (`pt` é o padrão).
2. Fora do Telegram (cadastro web): o idioma é detectado pelo `navigator.language` do navegador no momento do cadastro, ou por uma escolha manual anterior (persistida em `localStorage`).
3. Dentro do Telegram: `language_code` já vem pronto no `initData`/`initDataUnsafe.user` — é gravado na conta, mas **hoje só é usado no servidor** (mensagens do bot, push de reengajamento). A UI do próprio Mini App não troca de idioma sozinha com base nisso — ver gap na seção 2.4.
4. Depois do primeiro acesso, o locale exibido fica salvo em `localStorage` (por navegador/dispositivo, não por conta) e é lido de forma síncrona a cada carregamento — por isso parece "lembrado" entre sessões no mesmo aparelho.
5. A página pública de marketing (fora do app, pré-login) usa um terceiro mecanismo: lê o header `Accept-Language` num middleware do servidor.

### 2.1 Tipo central e mapeamento (compartilhado client+server)
```ts
// lib/locale-detect.ts — SEM "use client", sem DOM: pode ser importado por código server-only
export type Locale = "en" | "pt" | "ru" | "uk";

export function mapLanguageCodeToLocale(code: string | null | undefined): Locale {
  if (!code) return "en";
  const lower = code.toLowerCase();
  if (lower.startsWith("pt")) return "pt";
  if (lower.startsWith("ru")) return "ru";
  if (lower.startsWith("uk")) return "uk";
  return "en";
}
```
Mapeia qualquer tag IETF (`pt-BR`, `ru`, `en-US`...) pra um dos locales suportados. Fica num arquivo próprio, sem `"use client"`, justamente para poder ser chamado tanto do client (store de i18n) quanto de código server-only (ex: escolher o idioma de uma notificação assíncrona) sem cruzar o limite client/server.

### 2.2 Store de locale no cliente (`useSyncExternalStore`)
```ts
// lib/i18n.ts (simplificado)
const I18N_STORAGE_KEY = "app-locale";
let currentLocale: Locale = "en";

function ensureInit() {
  if (!isInitialized && typeof window !== "undefined") {
    const saved = localStorage.getItem(I18N_STORAGE_KEY) as Locale | null;
    if (saved && translations[saved]) currentLocale = saved;
    isInitialized = true;
  }
}

export function setLocale(locale: Locale): void {
  ensureInit();
  if (translations[locale]) {
    currentLocale = locale;
    emitChange(); // grava de volta no localStorage + notifica os hooks inscritos
  }
}

export function useLocale(): Locale {
  ensureInit();
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
export function useTranslations(): Translations {
  return translations[useLocale()];
}
```
Padrão de uso em todo componente: `const t = useTranslations()`, depois `t.algumaChave` — nunca string hardcoded numa língua só.

### 2.3 Detecção automática no cadastro (fora do Telegram)
```ts
// lib/i18n.ts
export function detectSignupLocale(): Locale {
  if (typeof window === "undefined") return "en";
  const manual = localStorage.getItem(I18N_STORAGE_KEY);
  if (manual && translations[manual as Locale]) return manual as Locale; // já tinha escolhido antes de criar conta
  return mapLanguageCodeToLocale(navigator.language); // senão, idioma do navegador
}
```
Chamado no momento do cadastro (email/WAX/etc.) — o resultado é aplicado na UI (`setLocale(signupLocale)`) **e** salvo no banco (`language_code`) pra uso futuro do servidor.

### 2.4 Dentro do Telegram — e um gap conhecido deste repo
`language_code` chega pronto em `initDataUnsafe.user.language_code` (e, assinado, dentro do `initData` validado) — é dado oficial do perfil do Telegram da pessoa, não precisa detectar nada. Neste repo ele é **salvo** na conta (`users.language_code`) e usado **apenas no servidor**, pra decidir o idioma de mensagens assíncronas (resposta do bot ao `/start`, push de reengajamento — ver `lib/telegram-start-i18n.ts` e `lib/reengagement-resolver.ts`).

> ⚠️ **O client NÃO aplica isso à UI automaticamente.** O Mini App só muda de idioma se a pessoa clicar manualmente numa bandeira, ou se aquele `localStorage` do navegador/WebView já tiver um locale salvo de uma visita anterior. No app novo, vale fechar esse gap já de início:
> ```ts
> if (isTelegram && telegramData && !localStorage.getItem(I18N_STORAGE_KEY)) {
>   setLocale(mapLanguageCodeToLocale(telegramData.language_code)); // só na 1ª vez, nunca sobrescrever escolha manual
> }
> ```

### 2.5 Troca manual (sempre disponível, em qualquer contexto)
```tsx
// seletor de idioma (bandeiras)
onClick={() => {
  setLocale(locale);                                              // aplica na UI imediatamente
  if (currentUser?.id) void updateLanguageCodeAction(currentUser.id, locale); // persiste na conta, no servidor
}}
```
A server action confirma a sessão (`verifySessionMatchesUser`) antes de gravar `language_code` — nunca confia num `userId` solto vindo do cliente.

### 2.6 Página pública (pré-login) — detecção no servidor
```ts
// middleware.ts — só pra rotas públicas tipo /landing (fora do app logado)
function detectLandingLocale(acceptLanguage: string | null): Locale {
  // lê o header Accept-Language, pega o idioma mais bem rankeado que bata
  // com um locale suportado; default se nada bater.
}
```
Roda no middleware (edge), antes de qualquer React montar — redireciona pra `/pagina/<locale>` e grava um cookie pra não repetir a detecção a cada visita. Só faz sentido pra conteúdo estático pré-login; depois do login, o mecanismo das seções 2.2–2.5 assume.

### Resumo de onde cada sinal manda
| Contexto | Sinal | Quando roda | Onde fica salvo |
|---|---|---|---|
| Telegram, servidor | `initData` validado → `language_code` | todo login | coluna `users.language_code` |
| Telegram, UI | `localStorage` do WebView (ou escolha manual) | todo carregamento | `localStorage` |
| Navegador, cadastro | `navigator.language` ou escolha manual prévia | só no signup | `localStorage` + `users.language_code` |
| Navegador, acessos seguintes | `localStorage` | todo carregamento | `localStorage` |
| Página pública pré-login | header `Accept-Language` | 1ª visita | cookie |
| Troca manual (bandeira) | clique da pessoa | a qualquer momento | `localStorage` + `users.language_code` |

---

## 3. Integração com AdsGram (anúncios recompensados)

### TL;DR
1. AdsGram é voltado pro WebView de Telegram Mini App — formato "Reward" (vídeo recompensado sob demanda, assistido quando a pessoa clica num botão).
2. Um `<script>` global carrega o SDK; cada "placement" (lugar do app com botão de assistir) tem seu próprio **block id**, criado no painel do AdsGram.
3. O cliente só dispara o vídeo e informa "a pessoa assistiu até o fim" — **nunca** concede a recompensa ele mesmo.
4. Quem concede de verdade é o **servidor do próprio AdsGram**, chamando uma URL de callback (a "Reward URL") configurada por você no painel, com o Telegram ID de quem assistiu.
5. Uma única rota no seu backend atende todos os placements, diferenciando por um parâmetro `type` que você mesmo escolhe ao montar a Reward URL de cada bloco.
6. Toda recompensa deve ser **aditiva** — nunca substitui um jeito já existente de pagar/progredir, é sempre mais uma opção ao lado da que já existe.

### 3.1 Carregar o SDK (uma vez, globalmente)
```tsx
// layout raiz
import Script from "next/script";

<Script src="https://sad.adsgram.ai/js/sad.min.js" strategy="afterInteractive" />
```

### 3.2 Block ids — um por placement, client-side, não são segredo
```ts
// lib/adsgram-config.ts
export type AdsgramRewardType = "queue_boost" | "energy" /* | ... */;

export function getAdsgramBlockId(type: AdsgramRewardType): string | undefined {
  switch (type) {
    case "queue_boost": return process.env.NEXT_PUBLIC_ADSGRAM_BLOCK_QUEUE_BOOST;
    case "energy":       return process.env.NEXT_PUBLIC_ADSGRAM_BLOCK_ENERGY;
    // ...uma linha por placement
  }
}
```
⚠️ Tem que ser `process.env.NOME_LITERAL` — o bundler só faz o inlining em build-time de referências estáticas assim; `process.env[variavel]` não funciona no client. Cada placement precisa do seu próprio `NEXT_PUBLIC_ADSGRAM_BLOCK_*` porque cada um é um bloco "Reward" diferente no painel.

Um placement sem block id configurado simplesmente não aparece na UI (função auxiliar tipo `isAdsgramPlacementConfigured(type)` retornando `false` → componente retorna `null`) — dá pra subir o código de um placement novo bem antes de criar o bloco dele no painel, sem quebrar nada.

### 3.3 Cliente: disparar o anúncio
```ts
// lib/adsgram-client.ts
const controllers = new Map<string, AdsgramController>(); // 1 controller por blockId, reaproveitado entre cliques

export async function showAdsgramReward(type: AdsgramRewardType): Promise<boolean> {
  const blockId = getAdsgramBlockId(type);
  if (!blockId) return false;

  let controller = controllers.get(blockId);
  if (!controller) {
    controller = window.Adsgram?.init({ blockId });
    if (controller) controllers.set(blockId, controller);
  }
  if (!controller) return false;

  try {
    const result = await controller.show();   // abre o player do vídeo
    return !!result?.done;                      // true só se assistiu até o fim
  } catch {
    return false;                                // nunca deixa propagar — SDK de terceiro
  }
}
```
`showAdsgramReward` **nunca** escreve no banco. Resolve só "pode mostrar um toast de sucesso e reconsultar o estado daqui a pouco" — a recompensa real chega de forma assíncrona pelo callback (seção 3.5).

### 3.4 Botão reutilizável (um componente para todos os placements)
```tsx
const handleClick = async () => {
  setIsLoading(true);
  const watched = await showAdsgramReward(type);
  setIsLoading(false);
  if (!watched) return;

  notify.success(t.rewardOnTheWay);
  setTimeout(onWatched, 2500); // dá um tempo pro callback do AdsGram chegar antes de recarregar o estado
};
```
Só renderiza se `isAdsgramPlacementConfigured(type)` for `true` — senão retorna `null`.

### 3.5 O callback do AdsGram (onde a recompensa É de verdade concedida)
No painel do AdsGram, cada bloco "Reward" tem um campo **Reward URL**: uma URL que o **próprio servidor do AdsGram** chama via GET quando alguém termina de assistir até o fim. Você escolhe o conteúdo dessa URL; ela tem uma macro `[userId]` que o AdsGram substitui pelo **Telegram ID** de quem assistiu — não um ID interno seu.

```
https://seusite.com/api/adsgram/reward?userid=[userId]&secret=<SEGREDO_FIXO>&type=<tipo_da_recompensa>
```

- **`secret`**: valor fixo que só você e essa URL configurada conhecem — é a **única** proteção, já que o callback do AdsGram não tem HMAC/assinatura própria embutida. Gere com `openssl rand -hex 32` (ou `node -e "require('crypto').randomBytes(32).toString('hex')"`) e guarde numa env var **sem** `NEXT_PUBLIC_` (ex: `ADSGRAM_REWARD_SECRET`).
- **`type`**: também fixo, escolhido por você — permite que **uma única rota** sirva todos os placements, já que cada placement já precisa ser um bloco separado de qualquer forma (cada bloco = seu próprio block id + sua própria Reward URL).

```ts
// app/api/adsgram/reward/route.ts
export async function GET(req: Request) {
  const configuredSecret = process.env.ADSGRAM_REWARD_SECRET;
  if (!configuredSecret) return NextResponse.json({ error: "not_configured" }, { status: 500 });

  const url = new URL(req.url);
  if (url.searchParams.get("secret") !== configuredSecret) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const userid = url.searchParams.get("userid"); // = Telegram ID de quem assistiu
  const type = url.searchParams.get("type");
  if (!userid || !isAdsgramRewardType(type)) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  try {
    const result = await grantAdsgramReward(type, userid); // única função que escreve no banco
    return NextResponse.json({ ok: result.ok, reason: result.reason });
  } catch (err) {
    return NextResponse.json({ ok: false, reason: "internal_error" }); // ainda 200
  }
}
```
Sempre responde **200** depois que o `secret` bate — mesmo quando a concessão falha por um motivo esperado (cooldown, já resgatado hoje). Esses não são erros pro AdsGram reclamar/reenviar, são resultados normais do fluxo.

### 3.6 Resolver `telegram_id` → id interno, e conceder
```ts
// lib/adsgram-rewards.ts
export async function grantAdsgramReward(type: AdsgramRewardType, telegramId: string) {
  const { data: user } = await supabase.from("users").select("id").eq("telegram_id", telegramId).maybeSingle();
  if (!user) return { ok: false, reason: "user_not_found" };

  switch (type) {
    case "queue_boost": return grantQueueBoost(user.id);
    case "energy":      return grantEnergy(user.id);
    // ...uma função de concessão por placement
  }
}
```
Cada função de concessão segue o mesmo padrão de **compare-and-swap (CAS)** de qualquer outra mutação de saldo: lê o valor atual, e condiciona o `UPDATE` ao valor que acabou de ler (`.eq("coluna_antiga", valorLido)` ou `.is("coluna", null)`), pra um callback duplicado/reenviado nunca conceder duas vezes:
```ts
async function grantEnergy(userId: string) {
  const { data: game } = await supabase.from("game_states")
    .select("id, energy, last_ad_energy_claim_at").eq("user_id", userId).maybeSingle();

  const lastClaim = game.last_ad_energy_claim_at ? new Date(game.last_ad_energy_claim_at).getTime() : null;
  if (lastClaim !== null && Date.now() - lastClaim < COOLDOWN_MS) return { ok: false, reason: "cooldown" };

  const { data: credited } = await supabase.from("game_states")
    .update({ energy: game.energy + REWARD_AMOUNT, last_ad_energy_claim_at: new Date().toISOString() })
    .eq("id", game.id)
    .eq("last_ad_energy_claim_at", game.last_ad_energy_claim_at) // ← CAS guard
    .select("id").maybeSingle();

  if (!credited) return { ok: false, reason: "cooldown" }; // outro callback já concedeu nesse meio-tempo
  return { ok: true };
}
```

### 3.7 Princípio de design: sempre aditivo, nunca substituto
Toda recompensa do AdsGram deve coexistir com o jeito "normal" de conseguir a mesma coisa, nunca substituí-lo:
- Se já existe um caminho pago (dinheiro/energia/item), o caminho do anúncio é um **botão a mais**, lado a lado — nunca troca o botão pago por "assista um anúncio em vez disso".
- Prefira uma coluna de crédito separada (`*_ad_credits`) ou uma cooldown/idempotência própria (`last_ad_*_claim_at`, ou uma tabela `*_ad_bonus_claims` separada da claim normal) — nunca reaproveite a mesma trava da ação normal, senão assistir ao anúncio bloqueia (ou indevidamente libera duas vezes) a ação paga/gratuita original.

### 3.8 Checklist pra reaproveitar num app novo
1. Criar conta/app no painel do AdsGram.
2. Pra cada placement: criar um bloco tipo **Reward**, copiar o block id gerado → variável `NEXT_PUBLIC_ADSGRAM_BLOCK_<NOME>`.
3. Configurar a **Reward URL** de cada bloco com o `type` correspondente + o mesmo `secret` fixo escolhido no passo 4.
4. Gerar `ADSGRAM_REWARD_SECRET` (sem `NEXT_PUBLIC_`) e colocar no `.env`/ambiente de produção.
5. Subir o `<Script>` do SDK no layout raiz.
6. Implementar a rota `/api/adsgram/reward` com checagem de `secret` + dispatcher por `type`.
7. Implementar uma função de concessão por placement, sempre com guard CAS.
8. UI: esconder o botão quando o block id não estiver configurado — permite deploy progressivo, placement por placement, sem quebrar nada no meio do caminho.

### Armadilhas conhecidas
- **`process.env` dinâmico não funciona no client** — sempre `process.env.NOME_LITERAL`, nunca `process.env[variavel]`, em código que roda no navegador.
- **O callback não prova nada sozinho** — sem o `secret`, qualquer um pode forjar uma chamada HTTP e conceder recompensa de graça. Não pule essa checagem.
- **`userid` é o Telegram ID, não o seu UUID interno** — sempre resolva antes de usar em qualquer query.
- **Responda 200 mesmo em falha esperada** (cooldown, já resgatado) — só use status de erro (401/400/500) pra problema real de configuração/autenticação; senão o AdsGram pode entender como falha de entrega e reenviar o callback.
- **Guard CAS é obrigatório, não opcional** — o callback pode chegar duplicado (reenvio, dupla aba, etc.).
- **Cuidado com rotas conflitantes:** se o app já serve algo nativo em `/sw.js` (service worker de cache, por exemplo), um arquivo estático em `public/sw.js` de uma ferramenta de ads é silenciosamente ignorado — uma rota dinâmica no mesmo caminho sempre vence sobre um arquivo estático. Mesclar o necessário dentro da rota existente em vez de duplicar o caminho.
