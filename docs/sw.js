/* EasyAnkiCards — service worker (v6.5.1).
 *
 * ESTRATÉGIA: "rede primeiro, cache como reserva" para os arquivos do
 * app. Antes era o contrário (cache primeiro), o que fazia versões novas
 * só aparecerem depois de fechar e reabrir o aplicativo várias vezes.
 * Agora, havendo internet, o usuário SEMPRE recebe a versão mais recente;
 * sem internet, o app continua funcionando com a cópia guardada.
 *
 * As bibliotecas externas (sql.js/JSZip) seguem "cache primeiro", pois
 * têm versão fixa na URL e são pesadas.
 */
/* OS TRÊS NÚMEROS SÃO O MESMO NÚMERO.
 *
 * "SW_VERSION" nasceu com contagem própria (ia em 9.11.0 enquanto o app
 * ia em 14.1.0), e isso quebrava calado a única decisão que ele toma: a
 * página compara a versão do worker em espera com a VERSAO do app para
 * saber se a atualização é real ou uma espera redundante. Com duas
 * escalas diferentes, "diferente" era sempre verdade — o ramo do
 * silêncio nunca rodava, e o aviso aparecia sempre.
 *
 * E o CACHE precisa mudar a cada versão, senão o navegador serve os
 * arquivos velhos de uma versão nova. Foi assim que a v14.2 e a v14.3
 * subiram e a tela continuou dizendo 14.1.0: só o CACHE tinha sido
 * trocado; a VERSAO ficou parada e ninguém tinha como notar.
 *
 * Agora os três andam juntos, e o invariante E16 (tests/estrutura.js)
 * derruba a suíte se um deles ficar para trás. */
const CACHE = "easyankicards-v19.356.0";
const SW_VERSION = "19.356.0";
const SHELL = [
  "./", "index.html", "app.js", "parser.js", "anki.js", "i18n.js", "modos.js", "conferir-material.js", "esteira.js", "esteira-decidir.js", "esteira-aprender.js", "recusas.js", "agentes.js", "ponte-mcp.js", "conectar-claude.js", "registro-ia.js", "mesmo-assunto.js", "relatar-tela.js", "relatar-fichas.js", "agenda-editais.js", "horarios.js", "horarios-ui.js", "dia-pesado.js", "foco-do-dia.js", "comandos.js", "conferir-tela.js", "pedir-ia.js", "leis-planalto.js", "lei-etapas.js", "edital-comandos.js", "plano-comandos.js", "registros-comandos.js", "assuntos-comandos.js", "topicos-comandos.js", "pastas-comandos.js", "revisar-cartoes.js", "pedidos.js", "jeito-ia.js", "pedir-gemini.js", "pedir-atalhos.js", "menu-agente.js", "ajuda-skill.js", "copiar-pedido.js",
  "edital.js", "edital-vert.js", "edital-vert-ui.js", "editais.js", "vinculos.js", "vizinhos.js", "idb-juris.js", "juris.js", "juris-catalogo.js", "juris-ia.js", "ia-consumo.js", "juris-ui.js", "pastas.js", "leis-edital.js", "juris-conferir.js", "juris-mapa.js", "pre-edital.js", "prompts-cartao.js", "cartoes-material.js", "edital-hub.js", "edital-ui.js", "guia-concurso.js", "edital-pontua.js", "discursivas.js", "discursiva-agenda.js", "lei-correcoes.js", "lei-mapa-historia.js", "revisao-360.js", "fuga.js", "mapa-mental.js", "mapa-ia.js", "mapa-curadoria.js", "mapa-imprimir.js", "lei-vinculo.js", "lei-consulta.js", "lei-importantes.js", "lei-vigencia.js", "lei-pre-ia.js",
  "backup.js", "backup-ui.js", "backup-auto.js", "backup-comparar.js", "backup-juntar.js", "backup-aparelhos.js", "material.js", "resumo-ia.js", "resumo-paragrafo.js", "resumo-lidas.js",
  "cartao-melhorar.js", "idb-guarda.js", "idb-resumos.js", "idb-recibo.js", "idb-leis.js", "lei-seca.js", "lei-ui.js", "lei-nova.js", "lei-pdf.js", "idb-questoes.js", "questoes.js", "questoes-pdf.js", "fatos.js", "cobertura-fonte.js", "preparar.js", "figuras.js", "integridade.js", "abas.js", "rascunho.js", "copiar-questao.js", "grifo.js", "tinta.js", "geracao-log.js", "registro-tudo.js", "idb-decisoes.js", "decisoes.js", "lixeira.js", "cartao-qualidade.js", "cartao-elevar.js", "gerenciador.js", "agendador-cartoes.js", "estudo-cartoes.js", "cobertura-cartoes.js", "dominio-assunto.js", "dominio-ui.js", "dominio-evolucao.js", "banca-alvo.js", "cartoes-lei.js", "horas-assunto.js", "painel-edital.js", "ramos.js", "pacote.js",
  "dificuldade.js",
  "plano-log.js", "analise-estudo.js", "questoes-hist.js", "questoes-ui.js", "fora-da-agenda.js",
  "dados/juris-catalogo.json",
  "manifest.webmanifest", "icon-192.png", "icon-512.png", "img/claude-menu.png", "img/claude-procurar.png", "img/claude-extensoes.png", "img/claude-instalar.png",
  "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.8.0/sql-wasm.js",
  "https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.8.0/sql-wasm.wasm",
  "https://cdnjs.cloudflare.com/ajax/libs/fzstd/0.1.1/index.min.js"
];

/* NÃO assume o controle sozinho: fica "esperando" e a página avisa o
 * usuário que há atualização. Ele decide a hora de aplicar (evita
 * recarregar a tela no meio de uma edição). */
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
});

/* A página pede a troca quando o usuário clica em "Atualizar agora". */
self.addEventListener("message", (e) => {
  if (e.data === "SKIP_WAITING") self.skipWaiting();
  // a página pergunta a versão deste worker para decidir se avisa
  if (e.data === "GET_VERSION" && e.ports && e.ports[0])
    e.ports[0].postMessage(SW_VERSION);
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) =>
    Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
  ).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const externo = !req.url.startsWith(self.location.origin);

  if (externo) {                    // bibliotecas de CDN: cache primeiro
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((resp) => {
      const cp = resp.clone();
      caches.open(CACHE).then((c) => c.put(req, cp));
      return resp;
    })));
    return;
  }

  // arquivos do app: rede primeiro (atualiza sozinho), cache como reserva
  e.respondWith(
    /* "no-cache" = revalida com o servidor a cada pedido. Sem isso o cache HTTP do navegador (GitHub Pages: 10 min)
     * podia entregar o index.html novo com um .js antigo, e a tela nova rodava com o código velho. */
    /* (v19.0.0) SÓ GUARDA RESPOSTA BOA. Um 404/500 (o GitHub Pages no meio de uma publicação) era guardado por cima
     * da cópia boa e devolvido como se fosse o arquivo: o questoes.js não rodava e o app abria "sem questões"
     * (qsCarregar is not defined). Com erro do servidor, vale a cópia guardada; e o index.html só entra no lugar de
     * uma PÁGINA — servido no lugar de um .js, o navegador recusa e o módulo some calado. */
    fetch(req, { cache: "no-cache" }).then((resp) => {
      if (resp && resp.ok) {
        const cp = resp.clone();
        caches.open(CACHE).then((c) => c.put(req, cp));
        return resp;
      }
      return caches.match(req, { ignoreSearch: true }).then((hit) => hit || resp);
    }).catch(() => caches.match(req, { ignoreSearch: true })
      .then((hit) => hit || (req.mode === "navigate" ? caches.match("index.html") : Response.error())))
  );
});
