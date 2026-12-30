# Bugs conhecidos — o que já aconteceu e como não deixar voltar

> Lista completa das correções (com as regras gerais que saíram delas): [CORRECOES-DE-BUGS.md](CORRECOES-DE-BUGS.md).

Cada bug aqui tem **causa**, **como evitar** e, quando dá, uma **checagem automática** em
`scripts/guardas/bugs-conhecidos.mjs`. Ela roda:

- no `npm run build` (prebuild, também no Coolify): **se falhar, o build falha e o deploy não sobe** — a versão
  anterior continua no ar;
- no `npm run test` (vitest, `lib/guardas/bugs-conhecidos.test.ts`), que também prova que a checagem pega o erro;
- no `npm run checar` (antes de publicar): guardas + `tsc --noEmit` + lint + vitest.

Achou um bug novo que pode voltar? Corrija com teste que falha primeiro, **acrescente aqui** e, se der, **uma
checagem B-n** no script.

---

## B1 — Regex com a barra perdida (`/^d{1,3}$/` em vez de `/^\d{1,3}$/`) · 22/10/2026 · checagem automática

- **Onde aconteceu:** 3 lugares, descobertos quando a checagem foi criada:
  - `app/api/agente/pedidos/route.ts`: `?alarme=N` do Assistente nunca era lido → o alarme não parava na hora
    quando aceitavam o pedido durante a espera;
  - `lib/robo-auto/classificador.ts`: o robô não ignorava palavras que são só número ("2 150" ia para a IA);
  - `lib/queries/analytics-vitrine.ts`: o filtro de "pedido teste" do Dashboard não pegava " Teste".
- **Causa:** código com regex escrito por script (`node -e "…"`, `sed`, heredoc) — a camada de escape **come a
  barra**: `\d` vira `d`, `\s` vira `s`.
- **Como evitar:** código com `\` (regex, caminhos Windows) **só com a ferramenta de edição direta** (Edit/Write),
  nunca por `node -e`/`sed`. Regex que valida entrada vira função pura com teste (ex.: `alarmeSabido()`).
- **Checagem:** B1 procura `/^d{`, `/^d+`, `/^s*`, `/^w+` no código.

## B4 — Caractere de controle invisível no código · 22/10/2026 · checagem automática

- **Onde aconteceu:** `lib/queries/analytics-vitrine.ts` — o `\b` de `/^\s*teste\b/i` virou um **backspace**
  (byte 0x08), invisível no editor. O filtro de pedido teste deixava passar o nome "Teste".
- **Causa:** a mesma do B1 (escape comido): `\b` → backspace, `\f` → form feed.
- **Como evitar:** igual ao B1.
- **Checagem:** B4 recusa qualquer caractere de controle (fora tab/quebra de linha) em código.

## B5 — Foto pesada no cardápio (subida sem otimizar) · 22/10/2026 · checagem automática

- **Onde aconteceu:** 301 imagens de todas as lojas fora do padrão — sabores de pizza (PNG de ~570 KB, até 1,1 MB),
  fotos e "miniaturas" de itens, complementos, categorias (até 3 MB). 106,4 MB no total.
- **Causa:** o painel SEMPRE otimizou (lib/imagem.ts: WebP, 1200 px produto / 400 px miniatura, qualidade 82%), mas
  os **scripts de importação** (Expresso/Pizza do Rosa, demo) subiam a foto crua — o comentário dizia "não vale trazer
  uma lib de imagem só pra este script", e a `sharp` já estava no projeto. Fotos antigas, de antes da otimização,
  também ficaram.
- **Correção (22/10):** `scripts/imagens/converter-existentes.mjs` converteu 282 imagens com as MESMAS regras do painel:
  **106,4 MB → 11,7 MB (89% menor)**, sem diferença visível (comparação lado a lado; transparência mantida). Originais
  NÃO apagados; lista antigo → novo em `~/menuzia-backups/imagens-2026-10-22-21-02.json`; desfazer com
  `node scripts/imagens/converter-existentes.mjs --desfazer <arquivo>`. Logos ficaram de fora (impressão).
- **Como evitar:** script que sobe foto usa `otimizarBuffer()` de `scripts/imagens/otimizar.mjs` (espelho de
  `PERFIS` do painel; `lib/imagem-scripts.test.ts` confere que os limites batem). Importação nova de cardápio: rodar
  depois `node scripts/imagens/converter-existentes.mjs` (ensaio) — tem que dar "0 imagens fora do padrão".
- **Checagem:** B5 falha se um arquivo de `scripts/` subir para o bucket `cardapio` sem chamar `otimizarBuffer`
  (`scripts/seguranca/` liberado: testes de impressão sobem logos pequenas de propósito).

## B2 — O mesmo trabalho em dois crons · 22/10/2026 · checagem automática

- **Onde aconteceu:** o ciclo do push (`cicloPush`) rodava no cron de campanhas **e** no cron próprio
  "Push do app" → 2× por minuto, dobrando ~30 requisições/min ao Supabase (egress estourado).
- **Causa:** o push nasceu "de carona" no cron de campanhas; depois ganhou cron próprio no Coolify e a carona
  ficou.
- **Como evitar:** cada trabalho agendado tem **um** cron. Ao criar um cron novo para algo que já rodava em
  outro, tire do antigo no mesmo commit.
- **Checagem:** B2 falha se uma função de `lib/` for importada por duas rotas de `app/api/cron/`
  (ajudantes como `lojasComFinanceiro` são permitidos — lista em `AJUDANTES`).

## B3 — Política RLS que roda uma vez POR LINHA · 22/10/2026 · checagem automática (migrations ≥ 0219)

- **Onde aconteceu:** as 69 políticas do `public` usavam `auth_restaurante_id()` / `auth_papel()` /
  `auth_e_gestor()` direto. Elas são SECURITY DEFINER: o Postgres não as embute e roda **para cada linha**
  (2 consultas a `usuarios` por linha; 56 milhões de leituras). Pedidos da Menuzia: 23,5 ms → 1,6 ms com a 0218.
- **Como evitar:** em política, sempre `(select public.auth_restaurante_id())`, `(select public.auth_papel())`,
  `(select public.auth_e_gestor())`.
- **Checagem:** B3 falha se uma migration nova (0219+) criar/alterar política com a chamada sem `select`.
- A 0218 (que corrige as antigas) foi **APLICADA em 22/10/2026** (69 políticas; 0 diferenças no que 16 usuários veem em
  63 tabelas; pedidos como dono: 23,5 → 1,54 ms com RLS de verdade).
- Conferência de migration de permissão: comparar antes/depois **na mesma transação em REPEATABLE READ** — foto tirada
  fora acusa "diferença" por visita/mensagem que chegou no meio (1ª tentativa da 0218).

## Aviso do parceiro com preço zero apagava o preço da corrida · 22/10/2026 · teste

- **Onde:** 1ª corrida real da Uber (#581): no meio da corrida a Uber mandou um aviso com `fee: 0` e o preço cotado
  (R$ 12,40) virou R$ 0 — se o último aviso viesse assim, o custo NÃO seria lançado no Financeiro
  (`lancarCustoCorrida` ignora preço 0). O aviso seguinte trouxe 1240 de volta, por sorte.
- **Como evitar:** dado vindo de parceiro só substitui o nosso se for válido (`precoDoEvento`: só > 0).
- **Teste:** `lib/entregas/provedores-pronta.test.ts` (precoDoEvento).

## Testar conexão exigia a integração ligada · 22/10/2026 · teste

- **Onde:** `configProvedorPronta` recusava "está desligado" e o botão **Conectar** testa ANTES de ligar →
  com a integração desligada, ela nunca mais religava.
- **Como evitar:** fluxo "testa e depois liga" não pode passar por checagem de "ligado".
- **Teste:** `lib/entregas/provedores-pronta.test.ts`.

## Coluna nova em `restaurantes` sem grant · 19/10/2026 · teste (0204)

- O painel grava `restaurantes` com permissão **por coluna**; coluna nova sem `grant update (…) to authenticated`
  deixa o salvar quebrado. Ver memória/0204.

## Login falha na 1ª tentativa depois de deploy · 21–22/10/2026 · configuração

- **Causa:** Next 15 sorteia a chave das Server Actions a cada build → a tela de login aberta antes do deploy
  manda um ID que não existe mais (`404 x-nextjs-action-not-found`).
- **Correção:** `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` fixa no Coolify (Build + Runtime). Pendente do dono em 22/10.

## Egress do Supabase: o custo é o NÚMERO de requisições · 22/10/2026

- Cada resposta da API pesa ~1,2 KB, quase tudo cabeçalho. 300 mil requisições/dia ≈ 13 GB/mês (limite grátis: 5).
- **Como evitar:** antes de pôr algo em `setInterval`/cron/polling, contar requisições por minuto × lojas.
  Trava de "já fiz?" lida do banco a cada minuto custa o mesmo que o trabalho — junte numa consulta só ou guarde
  na memória do servidor.

## Cartão online recusado preso em "pendente" para sempre · 26/10/2026 · teste

- **Onde:** `verificarPendentes` (`lib/pagamentos/pix-online.ts`), cron do Pix a cada minuto.
- **Causa:** cartão recusado (`rejected`) devolve `recusado` na conferência e o cron só expirava o que voltava
  `pendente`. Três cobranças de teste de 12/10 foram conferidas ~19 mil vezes cada (1 chamada ao Mercado Pago por
  minuto) e os pedidos ficaram em "aguardando pagamento".
- **Como evitar:** todo resultado da conferência precisa de um destino depois do prazo — a regra fica em
  `acaoDaPendencia` (`lib/pagamentos/pendencias.ts`).
- **Teste:** `lib/pagamentos/pendencias.test.ts` e `lib/pagamentos/verificar-pendentes.test.ts` (cron inteiro com
  banco em memória; falha sem a correção).

## Pix pago com o pedido cancelado no meio virava "já confirmado" · 26/10/2026 · teste

- **Onde:** `confirmarPago` (`lib/pagamentos/pix-online.ts`).
- **Causa:** a cobrança era marcada `pago` ANTES de conferir o UPDATE condicional do pedido. Cancelado entre a leitura
  e a gravação → `ja_confirmado`: dinheiro recebido sem livro-caixa, sem "a devolver" e sem alerta.
- **Como evitar:** em toda passagem condicional, grave o efeito só depois de saber que a passagem aconteceu; se não
  aconteceu, releia o estado e decida.
- **Teste:** `lib/pagamentos/confirmar-corrida.test.ts` (simula a corrida; falha sem a correção).

## Pedido gravado sem itens quando a gravação dos itens falhava · 26/10/2026 · teste

- **Onde:** `criarPedido` (`lib/queries/pedidos.ts`), vitrine, mesa legada e IA.
- **Causa:** pedido e itens são dois INSERTs; falha no segundo deixava o pedido vazio com prêmio/cupom/cashback
  consumidos, e o reenvio com a mesma chave recebia esse pedido vazio como sucesso.
- **Como evitar:** toda escrita em duas etapas desfaz a primeira se a segunda falhar (aqui: apaga o pedido e devolve
  as reservas). O ideal futuro é uma RPC única, como `comanda_lancar` do PDV.
- **Teste:** `lib/queries/pedido-itens-falha.test.ts`.

## Pedido 99Food com entregador da 99 entrava com total R$ 0 e "a receber" · 26/10/2026 · teste

- **Onde:** `mapearPedido99` (`lib/canais/noventaenove/mapear.ts`).
- **Causa:** com entrega da 99 a 99Food manda o preço no "modelo 1" (sem `real_pay_price`/`delivery_price`); o total
  virava 0 e o desconto, o pedido inteiro. E dinheiro com entregador da 99 ficava "a receber", mas o roteiro de
  homologação manda tratar como pago (a loja recebe online). O CEP era lido de `postalCode` (a doc usa `postal_code`).
- **Como evitar:** testar os DOIS fluxos de entrega (loja e 99) com o JSON de exemplo da doc de cada modelo de preço.
- **Teste:** `lib/canais/noventaenove/mapear.test.ts`.

## Item só com vídeo aparecia sem imagem na lista da vitrine · 26/10/2026 · teste

- **Onde:** card da lista e dos destaques da vitrine (`ProductThumb`/`ProductImage` em `app/loja/[slug]/vitrine.tsx`).
- **Causa:** o card só tocava o vídeo com "No card da página inicial" marcado, e essa opção vem desmarcada. Item sem
  foto e com vídeo ficava sem imagem nenhuma na lista; o dono achou que o vídeo não tinha sido salvo.
- **Como evitar:** decisão de "o que mostrar no card" passa por `videoNoCard` (`lib/video-vitrine.ts`): vídeo quando
  marcado OU quando não há foto. Card nunca fica vazio se o item tem alguma mídia.
- **Teste:** `lib/video-vitrine.test.ts` (videoNoCard).

## Alerta "WhatsApp desconectado" repetia a cada 6 h por dias · 27/10/2026 · teste

- **Onde:** monitor do WhatsApp (`decidirMonitor` em `lib/whatsapp-monitor.ts`), push "🔴 WhatsApp desconectado".
- **Causa:** (1) a proteção da desconexão pelo painel valia só 30 min contados de AGORA; passado esse tempo, a loja
  desconectada de propósito (Menuzia, 23/10) virava "caiu sozinho" e alertava; (2) o alerta repetia a cada 6 h sem fim
  (Nossa Cozinha, fora desde 20/10, recebia 4 push por dia).
- **Como evitar:** "manual" compara a hora da QUEDA com a da desconexão pelo painel (não com agora). Alerta na queda +
  um lembrete depois de 24 h; queda com mais de 48 h não lembra mais (a faixa vermelha do painel continua).
- **Teste:** `lib/whatsapp-monitor.test.ts`.

## Enxurrada de eventos de conexão do WhatsApp (75 mil em 2 h) · 28/10/2026 · teste

- **Onde:** webhook da loja (`processarEntrada` em `lib/mensageria/entrada.ts`) e monitor (`monitorarLoja` em
  `lib/whatsapp-monitor.ts`).
- **Causa:** em 27/10, 16h–18h, a instância da Ponto 400 mandou ~75 mil CONNECTION_UPDATE ("connecting", "close" 440/503).
  Cada evento fazia ~5 consultas (config, loja, monitor, auditoria, registro) e, no "close", o monitor chamava
  `/instance/connect` — com motivo 440 (sessão aberta em outro lugar) a reconexão derrubava a outra sessão, que derrubava
  esta: 1.245 "reconectado" e 3.043 "caiu" em 7 dias. ~375 mil requisições em 2 h, no dia em que o Supabase bloqueou o
  projeto por egress (19h38).
- **Como evitar:** o mesmo evento (loja + estado + motivo) em 60 s sai antes de qualquer consulta; sem reconexão
  automática em 440/401; no máximo 3 reconexões automáticas por loja por hora (`lib/mensageria/conexao-repetida.ts`).
  O vigia (`lib/saude/vigia.ts`) avisa no WhatsApp do dono se as requisições passarem de 2× a média.
- **Teste:** `lib/mensageria/conexao-repetida.test.ts`, `lib/mensageria/entrada-conexao.test.ts`.

## Pedido de app perdido quando a importação falhava · 30/10/2026 · teste

- **Onde:** `pollingDaLoja` em `lib/canais/sincronizar.ts` (iFood e Keeta).
- **Causa:** o erro de um evento era só anotado e o lote inteiro era confirmado ao app. Evento confirmado não volta no
  polling: o pedido nunca entrava no Painel.
- **Como evitar:** confirmar só o que foi tratado. Evento com erro espera 1, 2, 4… min e no 8º erro é confirmado e
  registrado ("desistiu"), para não repetir sem limite. A contagem é em memória: reiniciar o app só a recomeça.
- **Teste:** `lib/canais/sincronizar.test.ts`.

## Cancelamento do iFood com corpo fora do padrão · 30/10/2026 · teste

- **Onde:** `enviarStatusIfood` em `lib/canais/ifood/cliente.ts`.
- **Causa:** mandava texto em `reason` e código fixo `501` em `cancellationCode`; a documentação pede só `reason` com um
  código de `GET /cancellationReasons`. O teste de 22/10 não passou por cancelamento.
- **Como evitar:** a tela de cancelar lista os motivos do próprio pedido; integração nova testa também o caminho de cancelar.
- **Teste:** `lib/canais/ifood/cliente.test.ts`.

## "Link inválido" ao trocar a senha abrindo o e-mail em outro navegador · 30/10/2026 · teste

- **Onde:** `app/auth/redefinir/route.ts` e o template "Reset password" do Supabase.
- **Causa:** o link PKCE precisa do cookie `code-verifier` do navegador que pediu. Pediu no computador e abriu no celular
  ou no app do Gmail: o `code` não troca e o link já ficou gasto; na 2ª tentativa volta `otp_expired` sem `code`, e a tela
  dizia "Link inválido". Sinal nos logs do Auth: `/verify` 303 sem `/token` depois, e 403 em seguida.
- **Como evitar:** template com `token_hash` + `verifyOtp` no servidor. Publicar a rota ANTES de trocar o template.
- **Teste:** `app/auth/redefinir/route.test.ts`.

## Build quebrou: biblioteca só de servidor no código do navegador · 28/10/2026 · teste (B6)

- **Onde:** `lib/custo/alerta-whatsapp.ts` (importado pela guarda de custo, que entra na tela de Ajustes pelo frete).
- **Causa:** o alerta passou a importar o envio do vigia → push → `web-push` → `net`. tsc e vitest passaram; o `next build`
  do Coolify falhou ("Can't resolve 'net'") e a versão anterior ficou no ar.
- **Como evitar:** quem roda no navegador só grava (alerta pendente em `sistema_alertas`); o envio é do cron
  (`despacharPendentes` em `lib/saude/vigia.ts`). O teste segue os imports a partir de frete/guarda/geocodificação e
  falha se chegar em web-push, ffmpeg-static, sharp, pg ou net.
- **Teste:** `lib/guardas/bundle-cliente.test.ts`.

## B7 — Função nova no banco sem dizer quem executa · 01/11/2026 · checagem automática (migrations ≥ 0238)

**O que era.** O privilégio padrão do schema `public` dava EXECUTE a `anon` e `authenticated` em toda função criada
pelas migrations. Uma RPC `security definer` nova (que ignora RLS) ficava exposta pelo PostgREST até alguém lembrar de
revogar. Em produção todas as de escrita já tinham sido revogadas à mão (conferido em 01/11: só 18 funções de gatilho/apoio
executáveis por `anon`), mas nada impedia a próxima.
**Correção.** 0241 muda o padrão: função nova nasce sem EXECUTE para `anon`/`authenticated`. Consequência: uma RPC da
vitrine sem `grant` quebra em silêncio — por isso a guarda.
**Checagem (`scripts/guardas/bugs-conhecidos.mjs`, B7).** Toda migration ≥ 0238 que tenha `create [or replace] function`
precisa de `revoke … on function` ou `grant execute on function` para a MESMA função, no mesmo arquivo. Padrão:
`revoke all on function public.f() from public, anon, authenticated; grant execute on function public.f() to service_role;`
(ou `grant execute … to anon, authenticated` quando a vitrine chama). Teste: `lib/guardas/bugs-conhecidos.test.ts`.

## Retenção apagava da auditoria encadeada por hash · 01/11/2026 · teste (0237)

**O que era.** A 0231 apagava `whatsapp.conexao` de `eventos_auditoria` com mais de 30 dias. Toda linha dessa tabela é
encadeada por hash (0134) e `auditoria_verificar_cadeia` acusa "registro removido" no primeiro buraco — a partir de 25/11 as
70 mil linhas da PONTO 400 (27/10) seriam apagadas e a tela Auditoria do Financeiro acusaria adulteração.
**Correção.** 0237 tira `eventos_auditoria` da retenção (a auditoria fica inteira para sempre); o evento de conexão do
webhook vai para `whatsapp_eventos` (90 dias). **Nunca** apagar linha de `eventos_auditoria` nem de `fin_lancamentos`.
Teste: `supabase/migrations/0237_retencao_sem_auditoria.test.ts`, `lib/whatsapp-monitor.test.ts`.

## `.limit(50000)` não passa do corte de 1.000 do PostgREST · 01/11/2026 · teste

**O que era.** `max_rows = 1000` (supabase/config.toml): qualquer consulta devolve no máximo 1.000 linhas, por mais alto
que seja o `.limit()`. O dedup das automações de push (`push_envios`, `pedidos`) e as leituras do mês do Super Admin
(`api_uso_dia`, `ia_uso_dia`) liam só as primeiras 1.000 e erravam em silêncio: push repetido em loja grande, gasto por loja
errado perto do dia 26.
**Correção.** `lerTodas` (lib/queries/ler-todas.ts) com ordem estável terminando em `id`. **Regra:** consulta que pode passar
de 1.000 linhas usa `lerTodas` ou agrega no banco (RPC). Teste com banco que corta como produção:
`lib/teste/postgrest-falso.ts` (`lib/custo/paginacao.test.ts`, `lib/push/historico.test.ts`).

## Alerta "impressão parada" como Crítico a cada 6 h para loja que desligou o PC · 01/11/2026 · teste

**O que era.** O vigia alertava com loja "aberta" (inclusive `aberto_manual`, 24 h) + Assistente sem sinal há 15 min, em
vermelho, 1× a cada 6 h por até 7 dias — 9 alertas em 4 dias para a BURGUER MAX, que só desliga o PC fora do turno.
**Correção.** Só alerta com prejuízo real: "Imprimir sozinho" ligado + pedido nos últimos 30 min + sem sinal há 15 min;
Atenção (amarelo); 1 por loja por dia. **Regra:** alerta de recurso que a loja pode desligar de propósito só sai quando há
trabalho parado, nunca pelo relógio. Teste: `lib/saude/avaliar.test.ts` (assistentesFora).

## Item "Disponível" no Gestor que não aparece na vitrine · 02/11/2026 · teste

**O que era.** A Ferraz Burguer (abre dom/qui/sex/sáb) cadastrou 8 itens marcando em "Dias em que aparece" só os
dias em que a loja abre. Numa segunda, o Gestor mostrava tudo "Disponível" e a vitrine ficava em branco (a categoria
some quando não sobra item visível). O dono achou que o cadastro tinha falhado. Não era bug de gravação: o filtro da
vitrine (`listarCardapioPublico`: status + canal delivery + dia da semana + horário da categoria + categoria existente)
fez o que o cadastro pediu, mas nenhuma tela dizia isso.
**Correção.** `motivoForaDaVitrine` (lib/item-visibilidade.ts) responde "por quê" com as MESMAS funções do filtro
da vitrine; o Gestor mostra o motivo ao lado do badge (tabela, grade e gaveta do item) e a vitrine mostra "Nenhum
item disponível no cardápio hoje" em vez de página vazia. Nada mudou no que a vitrine mostra ou vende. **Regra:**
toda condição que esconde algo do cliente tem que aparecer com o motivo no painel, ao lado do status. Suporte: item
"disponível" sumido → conferir categoria, "Delivery e retirada", dias marcados e horário da categoria. Teste:
`lib/item-visibilidade.test.ts`.

## Disparo: sessão "zumbi" do WhatsApp retomava a campanha todo minuto · 04/11/2026 · teste (0249)

**O que era.** Auditoria dos disparos (achado, sem incidente em produção). A Evolution pode dizer "conectado" (`open`)
e mesmo assim recusar o envio com "Connection Closed". A campanha pausava por desconexão, devolvia a mensagem à fila
**sem gastar tentativa**, o cron do minuto seguinte via "aberto" e retomava, falhava de novo… sem fim (1 chamada à
Evolution a cada 1–2,5 min por loja até a rodada expirar). Fere a regra 1 das correções: retry sem espera e sem limite.
**Correção.** 0249: `campanha_concluir_envio` conta as pausas (`campanhas.pausas_conexao`) e grava `retomar_apos`
(5 min, 15 min, 1 h); `sincronizarPausas` só retoma depois disso; na 4ª pausa seguida o motivo vira
`whatsapp_instavel` (não retoma sozinho — a loja reconecta o QR e toca em Retomar, que zera a conta). Envio que sai
zera a conta. **Regra:** toda volta automática para a fila (mesmo "sem gastar tentativa") precisa de espera crescente e
de um ponto final. Testes: `lib/mensageria/campanhas-envio.test.ts` (sessão zumbi),
`supabase/migrations/0249_campanhas_pausa_conexao_espera.test.ts`.

## Despertador da impressão preso "desconectado" até o próximo deploy · 05/11/2026 · teste

**O que era.** Alerta "requisições ao banco acima do normal" (607/min, 3,3× o normal das 18h). Desde ~12h o canal
Realtime do servidor (`lib/impressao/despertador.ts`) não estava inscrito (nenhuma linha `service_role` em
`realtime.subscription`; o Realtime do Supabase respondia normal de fora). Sem ele, cada espera longa do Assistente
(20 s) vira checagem a cada 2 s: 3 Assistentes ≈ 99 voltas/min × 6 consultas ≈ 600 req/min — 594 das 595 req/min
medidas no `pg_stat_statements`. Nada a ver com os disparos.
**Causa.** `garantirCanal` só recriava o canal quando `e.canal` era nulo. Inscrição que nunca respondia deixava
`e.canal` preso; e na queda, durante os 3 s até a recriação, outra espera chamava `cliente.channel(tópico)`, que no
realtime-js 2.108 devolve o canal VELHO do mesmo tópico (fica no cliente quando a saída não confirma) — o despertador
ficava desligado até o deploy.
**Correção.** Sem SUBSCRIBED dentro do prazo, a próxima espera troca o cliente inteiro (socket novo; o velho é
desligado), prazo crescente 30 s → 5 min (regra 1); queda depois de conectado = 3 s. Sem Assistente esperando, nenhuma
tentativa. **Como conferir em produção:** `select claims_role, entity from realtime.subscription` precisa ter
`service_role` em `pedidos` e `impressao_trabalhos`. Teste: `lib/impressao/despertador-reconexao.test.ts`.

## Robô/IA respondia mensagens velhas reentregues pela Evolution · 15/11/2026 · teste

**O que era.** Alerta "requisições ao banco acima do normal" (500–730/min às 00h, normal ~120). A instância da
Gordelícia reconectou às 00:15 (manutenção no servidor da Evolution) e o WhatsApp reentregou ~30 h de mensagens
pendentes como `messages.upsert` (~60 eventos/min, ~10 consultas cada). O robô e a IA responderam 162 mensagens
velhas de 44 clientes de madrugada.
**Causa.** `processarMensagemAuto` (`lib/robo-auto/motor.ts`) respondia qualquer mensagem sem olhar `instante`
(hora de envio do cliente, `messageTimestamp`).
**Correção.** `mensagemAntiga()` (`lib/robo-auto/mensagem-antiga.ts`): mensagem com mais de 10 min fica gravada na
central, sem resposta automática (motivo `auto_antiga` no `whatsapp_eventos`). SAIR/VOLTAR antigo continua valendo
(direito do cliente). **Como conferir:** `select direcao, round(avg(extract(epoch from criado_em-enviada_em))/60)
from whatsapp_mensagens where criado_em > now()-interval '1 hour' group by 1` — atraso alto = reentrega.
Teste: `lib/robo-auto/mensagem-antiga.test.ts`.

## Encomenda paga online presa em "aguardando pagamento" (fora do Kanban) · 04/12/2026 · teste (0251)

**O que era.** CM Doces: encomendas #5 e #6 pagas no Pix não apareceram para a loja (bolo de festa da cliente só saiu
porque a loja perguntou no WhatsApp). Registro em `pagamentos_online` com `status_mp = approved` e `status = pendente`;
o cron tentou confirmar 4.724 vezes.
**Causa.** cf6d316a (23/11) passou a confirmar encomenda paga direto em `preparando`, mas o gatilho
`pedidos_transicao_valida` (0148/0185) só deixava `aguardando_pagamento → recebido`. O banco recusava
(`transicao_invalida:aguardando_pagamento>preparando`) e `confirmarPago` ignorava o erro do update.
**Correção.** 0251: ramo `aguardando_pagamento → preparando` só para servidor + pago + encomenda; `confirmarPago`
registra o erro do update. **Regra:** status novo gravado pelo código → conferir o gatilho de transição no mesmo PR.
**Como conferir:** `select count(*) from pagamentos_online where status='pendente' and status_mp='approved'` = 0.
Teste: `supabase/migrations/0251_encomenda_paga_vai_para_preparando.test.ts`.

## Painel dizia "WhatsApp conectado" com o WhatsApp fora · 30/12/2026 · teste

**O que era.** Ponto 400 sem WhatsApp desde 05/11 (todos os códigos de login da vitrine falhando) e a tela Mensagens
automáticas mostrava, em verde, "WhatsApp da loja conectado". A loja não sabia que tinha caído.
**Causa.** `app/api/admin/campanhas/automaticas/route.ts` tratava "tem `evolution_instance`" como conectado; a
instância continua gravada depois da queda. E, desde 28/10, a queda só avisava o Super Admin.
**Correção.** `whatsappConectado()` (`lib/whatsapp-aviso.ts`) exige `whatsapp_estado = 'open'`; faixa no topo do painel
para quem acessa Integrações, quando a loja em uso caiu sozinha (`whatsappCaiu()`). O dado vem na leitura de
`/api/sessao/estado` que o painel já fazia: nenhuma requisição, consulta ou relógio a mais.
**Regra:** "conectado" vem de `whatsapp_estado`, nunca da existência da instância.
Testes: `lib/whatsapp-aviso.test.ts`, `components/admin/aviso-whatsapp.test.tsx`.
