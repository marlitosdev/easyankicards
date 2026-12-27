/* EasyAnkiCards PWA — camada de interface.
 *
 * ┌── MAPA DO ARQUIVO (na ordem em que aparece) ─────────────────────┐
 * │ temas/cores          aplicarTema, aplicarCorLetra                │
 * │ avisos               toast(), attachTip() (dica por hover/toque) │
 * │ destino do baralho   nomeDeck, tituloCartao                      │
 * │ destaque do editor   renderDestaque() pinta "::", cloze, [MC] e  │
 * │                      as linhas com erro (vermelho/laranja)       │
 * │ sugestões            renderSugestoes() + irParaLinha() (atalho   │
 * │                      "Ver no texto") + correções de um toque     │
 * │ pré-visualização     preview(), renderCorpoCartao(),             │
 * │                      renderCartaoEstilizado() ("como no Anki")   │
 * │ edição               montarEdicao / montarEdicaoMC, barraTipo    │
 * │                      (conversão entre tipos), painéis por lacuna │
 * │ criação              MODELOS + montarLinhaNovo + preview ao vivo │
 * │ revisão              revRender() (mini-Anki de conferência)      │
 * │ exportação           validar, entregar (a tela: gerenciador.js)  │
 * │ atualização          faixa "nova versão" (service worker)        │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * REGRAS DE OURO ao mexer aqui:
 *  1. Nenhuma regra de negócio nesta camada — ela mora em parser.js
 *     e anki.js. Aqui é só tela.
 *  2. Todo texto visível vem de t("chave") no i18n.js, nos DOIS
 *     idiomas (há teste de paridade de chaves).
 *  3. Editar um cartão = reescrever o TEXTO do editor
 *     (reescreverEditor) e reprocessar; nunca manter estado paralelo.
 *  4. Ao criar um id novo no HTML, lembre que há verificação
 *     automática de que todo $("id") existe no index.html.
 */

const VERSAO = "19.345.0";
const $ = (id) => document.getElementById(id);
let ultimoResult = null;
let previewTimer = null;
let editando = null;
let cardDivs = [];            // [{line, div}] da última renderização
let respostasFechadas = new Set();  // por padrão TODOS mostram a resposta

/* ===================================================================
 * GAVETA DE RECORTES  (v8.36)
 * Cartão do assunto errado no meio do baralho. Apagar perde o trabalho;
 * deixar mistura as matérias na exportação. A gaveta é o meio-termo: o
 * cartão sai do texto e fica guardado NO NAVEGADOR — sobrevive a fechar
 * o app — até você abrir o baralho certo e colá-lo lá.
 * Guarda o BLOCO inteiro (título "@", linha do cartão e explicações "+"),
 * porque um cartão sem o título e a explicação chega mutilado do outro lado.
 * =================================================================== */
let recortes = [];
try {
  const g = JSON.parse(localStorage.getItem("eac_recortes") || "[]");
  if (Array.isArray(g)) recortes = g.filter((x) => typeof x === "string");
} catch (e) {}

function salvarRecortes() {
  guardar("eac_recortes", JSON.stringify(recortes));
  atualizarBarraRecortes();
}

/* Texto do bloco de um cartão, do jeito que está escrito no editor. */
function blocoDoTexto(linhaCartao) {
  const linhas = $("editor").value.split("\n");
  const b = blocoDoCartao(linhas, linhaCartao);
  return linhas.slice(b.ini, b.fim + 1).join("\n");
}

/* Tira o bloco do editor. Guarda o texto anterior para o "Desfazer". */
function tirarBlocoDoEditor(linhaCartao, rotulo) {
  marcarDesfazer(rotulo || "undo_recorte");
  const linhas = $("editor").value.split("\n");
  removerBlocoCartao(linhas, linhaCartao);
  $("editor").value = linhas.join("\n")
    .replace(/\n{3,}/g, "\n\n").replace(/^\n+/, "");
  autoSalvar();
  preview();
}

function recortarCartao(c) {
  recortes.push(blocoDoTexto(c.line));
  reg("RECORTAR", "cartão da linha " + c.line, recortes.length + " na gaveta");
  tirarBlocoDoEditor(c.line);
  salvarRecortes();
  toast(t("toast_recortado", { n: recortes.length }));
}

async function excluirCartao(c) {
  const resumo = (c.front || "").slice(0, 70);
  /* o que sai, por inteiro e com a linha de onde saiu: a lixeira (lixeira.js) devolve no mesmo lugar */
  const linhasEd = $("editor").value.split("\n");
  const bl = blocoDoCartao(linhasEd, c.line);
  const paraLixo = { bloco: linhasEd.slice(bl.ini, bl.fim + 1).join("\n"), linha: bl.ini + 1,
    sep: { antes: bl.ini > 0 && !String(linhasEd[bl.ini - 1]).trim(), depois: bl.fim + 1 < linhasEd.length && !String(linhasEd[bl.fim + 1]).trim() } };
  const aviso = typeof lixAvisoRisco === "function" ? lixAvisoRisco("cartao", paraLixo) : "";
  if (!(await uiConfirm(t("confirm_excluir", { f: resumo }) + aviso))) {
    try { lixRecusou("cartao", t("lix_onde_editor"), resumo, paraLixo); } catch (e) {}
    return;
  }
  reg("EXCLUIR", "cartão da linha " + c.line, resumo);
  try { lixJogar({ tipo: "cartao", via: "editor", rotulo: resumo, onde: t("lix_onde_editor"), dados: paraLixo }); } catch (e) {}
  tirarBlocoDoEditor(c.line, "undo_excluir");
  toast("toast_excluido");
}

/* `quais` = índices a colar. Sem argumento, cola tudo (botão da barra). */
function colarRecortes(quais) {
  if (!recortes.length) return;
  const idx = (quais && quais.length) ? quais : recortes.map((_, i) => i);
  const blocos = idx.map((i) => recortes[i]).filter(Boolean);
  if (!blocos.length) return;
  const base = $("editor").value.replace(/\s+$/, "");
  colagemAnterior = { texto: $("editor").value };
  $("editor").value = (base ? base + "\n\n" : "") + blocos.join("\n\n") + "\n";
  linhaNovaColada = base ? base.split("\n").length + 2 : 1;
  const n = blocos.length;
  reg("COLAR-RECORTES", n + " cartão(ões) da bandeja");
  recortes = recortes.filter((_, i) => !idx.includes(i));
  salvarRecortes();
  $("btnDesfazerColagem").disabled = false;
  autoSalvar();
  preview();
  irParaLinha(linhaNovaColada);
  setTimeout(() => { linhaNovaColada = null; }, 2400);
  toast(t("toast_recortes_colados", { n }));
}

function atualizarBarraRecortes() {
  const barra = $("barraRecortes");
  if (!barra) return;
  barra.style.display = recortes.length ? "" : "none";
  const rot = $("recortesTexto");
  if (rot) rot.textContent = t("recortes_conta", { n: recortes.length });
}

/* ===================================================================
 * REGISTRO DE EVENTOS  (v8.27)
 * Um caderninho circular com as últimas 200 coisas que aconteceram:
 * ações do usuário, o antes/depois de cada correção e QUALQUER erro de
 * JavaScript. Fica só na memória e no navegador do próprio usuário —
 * nada é enviado a lugar nenhum. Serve para responder "o que você fez
 * antes do problema aparecer?" sem depender da memória de ninguém.
 * =================================================================== */
/* (19.85.0) 600: com 200, o registro do app cobria só ~2 semanas e o relatório não dizia que tinha sido cortado */
const REG_MAX = 600;
let registro = [];
try {
  const g = JSON.parse(localStorage.getItem("eac_registro") || "[]");
  if (Array.isArray(g)) registro = g.slice(-REG_MAX);
} catch (e) {}

/* Eventos raros valem mais que rotina: seis "[INICIO]" seguidos nao podem
 * empurrar para fora um "[ERRO]" de tres dias atras. Estes ficam. */
const REG_FIXOS = ["ERRO", "BLOQUEIO", "APAGAR", "RESTAURAR", "TEXTO", "INTEGRIDADE"];
/* (19.282.0) TAMBÉM FICAM, de qualquer tipo: o que foi RECUSADO ou FALHOU, e os restauros. Em 14/12/2026 a pista de um
 * defeito foi "[EDITAL] gravacao recusada" — e EDITAL é um tipo comum, que a rotação descarta junto com a rotina. */
const REG_FIXO_MSG = /recusad|falhou|n[ãa]o gravou|restaurad|restauro/i;
/* (19.320.0) "não gravou" também fica; a recusa de uma proposta é decisão da pessoa, e não defeito: roda com a rotina */
function regEhFixo(r) {
  if (!r) return false;
  const m = String(r.msg || "");
  return REG_FIXOS.includes(r.tipo) || (r.tipo === "ESTEIRA" ? /falhou|n[ãa]o deu/i.test(m) : REG_FIXO_MSG.test(m));
}

/* Com o PWA e o navegador abertos ao mesmo tempo, os eventos das duas
 * execucoes se intercalam no mesmo registro. Quatro caracteres bastam
 * para separar uma da outra na hora de ler. */
const SESSAO = Math.random().toString(36).slice(2, 6);

function podarRegistro() {
  if (registro.length <= REG_MAX) return;
  const fixos = registro.filter(regEhFixo);
  const comuns = registro.filter((r) => !regEhFixo(r));
  const sobra = Math.max(0, REG_MAX - fixos.length);
  const mantidos = new Set(comuns.slice(-sobra));
  registro = registro.filter((r) => regEhFixo(r) || mantidos.has(r));
  /* se ate' os fixos estourarem, ai' sim o mais antigo sai */
  if (registro.length > REG_MAX) registro = registro.slice(-REG_MAX);
}

function reg(tipo, msg, extra) {
  const agora = new Date();
  registro.push({
    /* DIA E HORA EM UTC, OS DOIS. Aqui o par data+hora é um INSTANTE, e
     * regDentroDoPeriodo o relê com "Z" no fim para devolvê-lo ao fuso
     * de quem está lendo — é o desenho certo para um registro de
     * eventos, e ele já estava certo.
     *
     * Tentei "consertar" isto trocando só o dia por local, junto com a
     * correção do diário. Foi um erro de leitura meu: misturar dia local
     * com hora UTC produz um instante que não existiu, e o filtro "só de
     * hoje" passou a esconder o evento que acabara de acontecer.
     *
     * A diferença entre os dois casos é o que cada um guarda. O diário
     * guarda um DIA (sem hora) e por isso precisa do dia local. O
     * registro guarda um INSTANTE, e instante se guarda em UTC. */
    h: agora.toISOString().slice(11, 19),
    d: agora.toISOString().slice(0, 10),
    s: SESSAO,
    /* (19.85.0) A VERSÃO EM CADA EVENTO: sem ela, um erro de 17/10 não dizia se ainda acontece na versão de hoje */
    v: typeof VERSAO !== "undefined" ? VERSAO : "",
    tipo, msg: String(msg).slice(0, 300),
    extra: extra === undefined ? undefined : extra,
  });
  podarRegistro();
  try { localStorage.setItem("eac_registro", JSON.stringify(registro)); } catch (e) {}
}

/* ------------------------------------------------------------------
 * FATO QUE NÃO MUDA NÃO OCUPA 24 LINHAS
 *
 * O diagnóstico que o usuário mandou tinha 24 eventos [EDITAL-TEXTO],
 * um por abertura do app, TODOS dizendo a mesma coisa: "7 disciplinas,
 * 133 tópicos · 0 linhas ignoradas, 0 sem peso". O filtro por edital
 * ficou inútil — 24 de 24 eventos eram essa linha — e as 24 ocupavam
 * 12% do caderninho de 200, empurrando para fora eventos que importam.
 *
 * O guard que já existia em edRegistrarConteudo é uma variável de
 * módulo: ela zera a cada recarga, então protege contra digitação e não
 * contra abertura. A defesa tem que morar no registro, que é o que
 * atravessa as sessões.
 *
 * Repetição não é apagada, é CONTADA. "×24, até 14:07" responde tanto
 * "continua igual?" quanto "quantas vezes conferi isso?", e a linha
 * guarda a hora da PRIMEIRA vez para não pular de lugar na ordem
 * cronológica. E como a conta vive no próprio registro, limpar o
 * registro faz o fato voltar a ser anotado — nada fica invisível para
 * sempre por causa de um marcador guardado em outro canto.
 * ------------------------------------------------------------------ */
function regSeMudou(tipo, msg, extra) {
  const m = String(msg).slice(0, 300);
  const x = extra === undefined ? undefined : extra;
  for (let i = registro.length - 1; i >= 0; i--) {
    const r = registro[i];
    if (r.tipo !== tipo) continue;
    /* só o ÚLTIMO do mesmo tipo conta: se o valor mudou e voltou, isso é
     * uma ida e uma volta, e as duas merecem linha própria */
    if (r.msg === m && (r.extra || "") === (x || "")) {
      r.n = (r.n || 1) + 1;
      r.ult = new Date().toISOString().slice(11, 19);
      try { localStorage.setItem("eac_registro", JSON.stringify(registro)); } catch (e) {}
      return false;
    }
    break;
  }
  reg(tipo, msg, extra);
  return true;
}

/* Sufixo de repetição, para quem imprime o registro. Fora daqui ninguém
 * precisa saber que os campos se chamam n e ult. */
function regRepeticao(r) {
  return (r && r.n > 1) ? "  (×" + r.n + (r.ult ? ", até " + r.ult : "") + ")" : "";
}

/* ------------------------------------------------------------------
 * GRAVAÇÃO QUE NÃO FALHA CALADA
 *
 * Até a v8.69 havia 37 pontos gravando com "catch (e) {}". Com espaço
 * sobrando isso nunca aparece; com o espaço cheio o app continua perfeito
 * na tela e não salva mais nada — e a pessoa só descobre ao recarregar.
 * É a mesma falha que custou 137 cartões: trabalho sumindo sem ninguém
 * dizer nada.
 *
 * Aqui a gravação de CONTEÚDO passa a avisar. Preferência (tema, idioma)
 * continua podendo falhar em silêncio: perder o tema não é perder trabalho.
 * ------------------------------------------------------------------ */
let falhasGravacao = [];
let avisouGravacao = false;

function guardar(chave, valor) {
  try {
    localStorage.setItem(chave, valor);
    /* voltou a funcionar depois de ter falhado: vale registrar, senão o
     * diagnóstico mostra um problema que já passou */
    if (falhasGravacao.length && falhasGravacao[falhasGravacao.length - 1].chave === chave) {
      reg("ARMAZEN", "gravação voltou a funcionar", chave);
      falhasGravacao = falhasGravacao.filter((f) => f.chave !== chave);
    }
    return true;
  } catch (e) {
    const nome = (e && e.name) || "erro";
    falhasGravacao.push({ chave, nome, quando: new Date().toISOString() });
    if (falhasGravacao.length > 20) falhasGravacao.shift();
    /* reg() guarda em memória mesmo quando não consegue gravar, então o
     * diagnóstico ainda enxerga a falha */
    reg("ERRO", "NÃO consegui gravar " + chave + " (" + nome + ")",
        "o trabalho deste momento pode não sobreviver ao recarregar");
    if (!avisouGravacao) {
      avisouGravacao = true;
      try { avisarGravacaoFalhou(); } catch (x) {}
    }
    return false;
  }
}

/* Um aviso só por sessão, e visível — não um console.error. Quem precisa
 * saber disto é a pessoa, e ela precisa saber ANTES de fechar a aba. */
function avisarGravacaoFalhou() {
  if (typeof uiAlert === "function") uiAlert(t("armazen_falhou"));
}

/* Erro de JavaScript entra no registro sozinho — é o tipo de falha que o
 * usuário não sabe descrever e que some no console sem ninguém ver. */
/* (19.333.0) O ERRO DE UMA EXTENSÃO DO NAVEGADOR NÃO É DO APP. A MetaMask reclama em toda página que abre, e isso ia para o
 * registro como erro nosso, e de lá para os relatórios. Fica uma linha por sessão, que diz de quem é. */
let regDeForaVisto = false;
function regDeFora(onde, err) {
  const tx = String(onde || "") + " " + String((err && err.stack) || "");
  if (!/-extension:\/\//.test(tx)) return false;
  if (!regDeForaVisto) { regDeForaVisto = true; reg("NAVEGADOR", "uma extensão do navegador reclamou nesta página (não é do app)", String((err && err.message) || "").slice(0, 120)); }
  return true;
}
window.addEventListener("error", (e) => {
  if (regDeFora(e && e.filename, e && e.error)) return;
  reg("ERRO", (e.message || "erro") + " @ "
    + String(e.filename || "").split("/").pop() + ":" + (e.lineno || "?"),
    /* (19.85.0) o caminho até o erro (as 3 primeiras chamadas), que "arquivo:linha" sozinho não dá */
    diagPilha(e && e.error));
});
/* (19.85.0) as 3 primeiras linhas da pilha, sem o endereço do servidor — o suficiente para achar quem chamou */
function diagPilha(err) {
  const st = err && err.stack ? String(err.stack) : "";
  if (!st) return undefined;
  const L = st.split("\n").slice(1).map((l) => l.trim().replace(/\(?(?:https?|file):\/\/[^)\s]*\/([^/)\s]+)\)?/g, "$1")).filter(Boolean).slice(0, 3);
  return L.length ? "pilha: " + L.join(" ← ") : undefined;
}
/* (v19.0.0) ARQUIVO DO APP QUE NÃO CARREGOU. Um .js recusado (404 no meio de uma publicação, HTML no lugar do
 * script) não dispara o erro acima — só o efeito dele aparecia depois ("qsCarregar is not defined"), e a causa
 * tinha de ser deduzida. Na fase de captura o <script> que falhou chega aqui com o nome do arquivo. */
window.addEventListener("error", (e) => {
  const el = e && e.target;
  if (!el || el === window || el.tagName !== "SCRIPT") return;
  const arq = String(el.src || "").split("/").pop().split("?")[0] || "?";
  (window.__eacArquivosFalhos = window.__eacArquivosFalhos || []).push(arq);
  reg("ERRO", "arquivo do app não carregou: " + arq, "parte do app fica sem funcionar até recarregar a página");
}, true);
window.addEventListener("unhandledrejection", (e) => {
  if (regDeFora("", e && e.reason)) return;
  reg("ERRO", "promessa rejeitada: " + ((e.reason && e.reason.message) || e.reason), diagPilha(e && e.reason));
});
/* (19.85.0) qual versão cada sessão rodou — para dar versão aos eventos antigos, gravados antes do campo "v" */
try {
  const sv = JSON.parse(localStorage.getItem("eac_reg_sessoes") || "{}") || {};
  sv[SESSAO] = typeof VERSAO !== "undefined" ? VERSAO : "";
  const ks = Object.keys(sv);
  if (ks.length > 300) ks.slice(0, ks.length - 300).forEach((k) => { delete sv[k]; });
  localStorage.setItem("eac_reg_sessoes", JSON.stringify(sv));
} catch (e) {}

// a abertura entra ANTES de qualquer análise, senão o registro começa
// pelo meio da história
reg("INICIO", "aplicativo aberto", "v" + VERSAO);
/* (19.192.0) a capa da abertura diz a versão que está carregando: o HTML já a traz escrita; aqui ela é confirmada pelo
 * número do próprio app (se um dia os dois divergirem, vale o do app que carregou) */
try { const av = document.getElementById("aberturaVersao"); if (av) av.textContent = "v" + VERSAO; } catch (e) {}

/* O registro é UM só, com os eventos de cada modo marcados por prefixo. Ter
 * dois registros separados criaria a pergunta "em qual deles está?" — e a
 * resposta certa costuma ser "nos dois, e a ordem entre eles importa". O que
 * faltava era conseguir FILTRAR, que é o que este parâmetro faz. */
const REG_POR_MODO = {
  edital: /^EDITAL/,
  cartoes: /^(CORRIGIR|LIMPAR|COLAR|APLICAR|EXCLUIR|RECORTAR|RECORTES|FOCO|EXPORTAR|REVISAO|PROMPT|BLOQUEIO)/,
};
/* PERÍODO NO REGISTRO PRINCIPAL.
 * Com centenas de eventos, "o que aconteceu agora" fica enterrado. O
 * diário e o registro dos resumos já filtram por período; este era o
 * único que obrigava a garimpar o arquivo inteiro.
 * O dia é o LOCAL, como no registro dos resumos: quem estuda às 22h não
 * pode ver a sessão da noite cair no dia anterior por causa de fuso. */
let regPeriodo = 0;          /* 0 = tudo · 1 = hoje · 7, 30, 90 = dias */
const REG_PERIODOS = [0, 1, 7, 30];

function regDentroDoPeriodo(r, dias) {
  if (!dias) return true;
  /* O REGISTRO GRAVA EM UTC (reg() usa toISOString), E O DIA DA PESSOA É
   * LOCAL. Lendo "2026-08-23T00:31" como hora local, um evento das 21h31
   * de sábado em Brasília virava domingo — e sumia do filtro "só de hoje"
   * justamente no fim do dia, que é quando mais se olha o registro.
   * O "Z" diz ao navegador que aquilo é UTC; depois disso, getDate()
   * devolve o dia no relógio de quem está lendo. */
  const d = new Date(String(r.d) + "T" + String(r.h || "00:00:00") + "Z");
  if (isNaN(d.getTime())) return true;
  if (dias === 1) {
    const h = new Date();
    return d.getFullYear() === h.getFullYear() && d.getMonth() === h.getMonth()
      && d.getDate() === h.getDate();
  }
  return d.getTime() >= Date.now() - dias * 86400000;
}

function registroFiltrado(soDoModo, dias) {
  const re = soDoModo && REG_POR_MODO[soDoModo];
  return registro.filter((r) => (!re || re.test(r.tipo))
    && regDentroDoPeriodo(r, dias === undefined ? regPeriodo : dias));
}

function registroTexto(soDoModo) {
  const re = soDoModo && REG_POR_MODO[soDoModo];
  const lista = registroFiltrado(soDoModo);
  if (!lista.length) return t(re ? "log_empty_modo" : "log_empty");
  return lista.map((r) => r.d + " " + r.h + " " + (r.s || "----")
    + "  [" + r.tipo + "] " + r.msg
    + (r.extra ? "  " + r.extra : "") + regRepeticao(r)).join("\n");
}
let colagemAnterior = null;   // {texto} do editor ANTES da última colagem
let linhaNovaColada = null;   // 1ª linha do texto recém-colado (brilho)
let flashLinha = null;        // linha do editor que deve piscar no painel direito




/* ------------------------------------------------------------------
 * DIÁLOGO ANIMADO (substitui alert/confirm nativos, que travam a aba)
 * uiAlert(texto)   -> Promise<void>  (só botão OK)
 * uiConfirm(texto) -> Promise<bool>  (Cancelar / OK)
 * Aparece e some com transição; fecha por OK, Cancelar, clique fora ou Esc.
 * ------------------------------------------------------------------ */

let _uiResolve = null;

function _uiFechar(valor) {
  const m = document.getElementById("uiModal");
  if (m.open) m.close();
  const r = _uiResolve; _uiResolve = null;
  if (r) r(valor);
  /* (19.57.0) o painel das mudanças da revisão é uma confirmação também: quem responde as outras responde ele */
  else if (typeof edMudancasFechar === "function" && typeof edMudResolver !== "undefined" && edMudResolver) edMudancasFechar(valor);
}

function uiDialog(texto, comCancelar, opc) {
  return new Promise((resolve) => {
    // se já houver um aberto, encerra o anterior sem valor
    if (_uiResolve) { const r = _uiResolve; _uiResolve = null; r(false); }
    _uiResolve = resolve;
    const m = document.getElementById("uiModal");
    document.getElementById("uiModalMsg").textContent = texto;
    /* (19.83.0) opc.corpo: um elemento montado (seções, tabela) depois do texto — para confirmações que precisam de
     * estrutura, não de um bloco de linhas */
    if (opc && opc.corpo && opc.corpo.nodeType) document.getElementById("uiModalMsg").append(opc.corpo);
    /* com corpo, a janela fica mais larga (a tabela "antes / depois" não cabe em 420 px) e rola sozinha, sem rolagem dentro de rolagem */
    try { document.getElementById("uiModal").classList.toggle("ui-modal-largo", !!(opc && opc.corpo)); } catch (e) {}
    /* religa SEMPRE ao abrir: qualquer coisa que tenha mexido nestes
     * botões antes não pode deixar um aviso sem saída. Ficar preso num
     * aviso é o pior defeito que este app pode ter — não dá nem para
     * relatar o problema de dentro dele. */
    _uiLigarPadrao();
    const t3 = document.getElementById("uiModalTerceiro");
    if (t3) { t3.hidden = true; t3.style.display = "none"; t3.onclick = null; }
    /* (19.209.0) o campo da pergunta (uiPrompt) não sobra num aviso comum */
    const piu = document.getElementById("uiPromptInput");
    if (piu) piu.style.display = "none";
    /* (v19.4.0) AS CORES VOLTAM AO PADRÃO a cada abertura: uma pergunta de escolha (uiEscolha) pinta estes mesmos
     * botões, e a confirmação seguinte herdava — o "Cancelar" saía vermelho e o "OK" azul. opc.perigo: o OK é a
     * ação destrutiva (vermelho), com rótulo próprio (opc.ok). */
    const o = opc || {};
    const okB = document.getElementById("uiModalOk");
    okB.className = "btn " + (o.perigo ? "btn-perigo" : "btn-verde");
    okB.textContent = o.ok || "OK";
    const cancel = document.getElementById("uiModalCancel");
    cancel.className = "btn btn-cinza";
    cancel.textContent = o.cancelar || t("cancel_btn");
    cancel.style.display = comCancelar ? "" : "none";
    // showModal() põe o aviso na camada de topo: ele aparece mesmo com
    // outro <dialog> aberto embaixo (bug do alerta invisível, v8.26)
    if (!m.open) m.showModal();
    document.getElementById("uiModalOk").focus();
  });
}

function uiAlert(texto) { return uiDialog(String(texto), false); }
/* Pergunta de TRÊS saídas. O uiConfirm só oferece sim/não, e há decisões
 * em que "não" significa perder trabalho — nesses casos falta a terceira
 * porta: desistir de fechar. */
/* ABRIR DIÁLOGO SEM QUEBRAR.
 * showModal() num <dialog> JÁ ABERTO lança InvalidStateError no Chrome — e
 * a função que chamou morre ali. Foi o que fez "abrir onde está" e
 * "resolvida", nas dúvidas, parecerem sem efeito: as duas reabriam um
 * diálogo que já estava na tela. Reabrir é gesto normal (a lista se
 * redesenha depois de resolver uma dúvida), então o certo é tolerar. */
/* Pergunta com CAIXA DE TEXTO. O uiConfirm só devolve sim/não, e há coisas
 * — como escrever a explicação de uma dúvida — que precisam de texto.
 * Devolve null quando a pessoa desiste, para distinguir "cancelei" de
 * "apaguei o que estava escrito". */
/* uiTexto(titulo, valor)            -> promessa de string ou null
 * uiTexto(titulo, valor, {rotulo2, valor2}) -> promessa de {a, b} ou null
 * O segundo campo existe para a questão, que tem enunciado E gabarito. */
/* "extra" é um botão a mais no rodapé: {rotulo, dica, faz}. Ele existe
 * para o caso da dica de questão, em que copiar o enunciado sem fechar
 * a caixa é o que evita perder o que já foi escrito — e fica opcional
 * porque uiTexto serve a meia dúzia de telas que não têm o que copiar. */
function uiTexto(titulo, valor, dois, extra) {
  return new Promise((resolve) => {
    const dlg = document.getElementById("dlgTextoLivre");
    if (!dlg) { resolve(null); return; }
    document.getElementById("txtLivreTit").textContent = titulo || "";
    const campo = document.getElementById("txtLivreCampo");
    campo.value = valor || "";
    const cx2 = document.getElementById("txtLivreCaixa2");
    const campo2 = document.getElementById("txtLivreCampo2");
    /* (19.116.0) quem escreve uma questão à mão (fórmula de lógica, de estatística, de matemática financeira) ganha a
     * fileira de símbolos e os atalhos que viram símbolo ao digitar ("->" → "→", "^2" → "²") — ver rascunho.js */
    try { if (typeof simbLigarCampo === "function") simbLigarCampo(campo, !!(dois && dois.simbolos)); } catch (e) {}
    if (cx2 && campo2) {
      cx2.style.display = dois ? "" : "none";
      document.getElementById("txtLivreRot2").textContent = (dois && dois.rotulo2) || "";
      campo2.value = (dois && dois.valor2) || "";
    }
    /* (v19.4.0) até DOIS botões extras (ex.: "copiar a questão" e "prompt para a IA comentar"): "extra" pode ser
     * um objeto { rotulo, dica, faz } ou uma lista deles */
    const extras = Array.isArray(extra) ? extra : [extra];
    ["btnTxtLivreExtra", "btnTxtLivreExtra2"].forEach((idEx, k) => {
    const ex = extras[k];
    const bEx = document.getElementById(idEx);
    if (bEx) {
      bEx.hidden = !(ex && typeof ex.faz === "function");
      bEx.textContent = (ex && ex.rotulo) || "";
      bEx.title = (ex && ex.dica) || "";
      /* LIMPAR SEMPRE, na abertura.
       *
       * Havia esta limpeza aqui E outra no fechamento, e cada uma
       * cobria a outra: sabotar qualquer das duas passava verde, que é
       * como código morto sobrevive. Ficou a da abertura, porque ela
       * também vale quando a caixa anterior foi fechada pelo Esc, sem
       * passar pelo fechamento. */
      bEx.onclick = null;
      if (!bEx.hidden) {
        bEx.onclick = () => {
          ex.faz();
          /* REAÇÃO NO PRÓPRIO BOTÃO: copiar não muda nada na tela, e sem
           * confirmação a pessoa aperta de novo achando que falhou. */
          const antes = bEx.textContent;
          bEx.textContent = t("copied");
          setTimeout(() => { bEx.textContent = antes; }, 1800);
        };
      }
    }
    });
    const fim = (v) => {
      document.getElementById("btnTxtLivreOk").onclick = null;
      document.getElementById("btnTxtLivreNao").onclick = null;
      if (dlg.open) dlg.close();
      resolve(v);
    };
    /* colar mantendo a formatação: o que vem de uma página traz negrito,
     * itálico e listas em text/html, e o texto puro chega achatado */
    const bCol = document.getElementById("btnTxtLivreColar");
    if (bCol) {
      bCol.onclick = async () => {
        let lido = "";
        try {
          lido = typeof matLerColagemFormatada === "function"
            ? await matLerColagemFormatada() : "";
        } catch (e) { lido = ""; }
        if (!String(lido).trim()) { await uiAlert(t("dic_colar_vazio")); return; }
        const limpo = typeof matDicaLimparColagem === "function"
          ? matDicaLimparColagem(lido) : lido;
        /* acrescenta ao que já estiver escrito, em vez de apagar */
        campo.value = campo.value.trim()
          ? campo.value.replace(/\s*$/, "") + "\n" + limpo : limpo;
      };
    }
    document.getElementById("btnTxtLivreOk").onclick = () =>
      fim(dois ? { a: campo.value, b: (campo2 && campo2.value) || "" } : campo.value);
    document.getElementById("btnTxtLivreNao").onclick = () => fim(null);
    abrirModal(dlg);
    try { campo.focus(); } catch (e) {}
  });
}

/* as janelas abertas por abrirModal, na ordem em que foram abertas: quem quer aparecer DENTRO da janela
 * de cima (o aviso da lixeira) precisa saber qual é. A top layer do navegador não deixa perguntar. */
const _modaisAbertos = new Set();

/* =====================================================================
 * (19.103.0) VOLTAR PARA O PAINEL
 *
 * "Horas por assunto" e "Domínio" são painéis de decisão: dali se abre o estudo, os cartões, as questões, a ficha. Cada
 * um desses fechava o painel e largava a pessoa no que abriu — ao terminar, ela tinha de reabrir o painel e achar de novo
 * a disciplina onde estava. Agora o painel fica "armado": quando o que foi aberto a partir dele fecha (e nada mais está
 * aberto), o painel volta, na mesma disciplina, filtro e rolagem. Se a pessoa saiu para outra tela do app (os cartões,
 * por exemplo), ele não volta sozinho por cima dela: aparece o botão "↩ Voltar para …" no rodapé.
 *
 * (19.212.0) UMA PILHA, NÃO UMA VAGA SÓ. A regra das janelas do app é: a nova abre POR CIMA, sem fechar a de baixo, e
 * fechar (✕, Esc, "voltar") revela a de baixo como estava. Quando uma janela PRECISA dar lugar a outra (a Biblioteca de
 * leis dá lugar ao leitor da lei, que tem a sua própria gaveta e pode reabrir a biblioteca), ela é "trocada" por
 * janelaTrocar: sai guardando como voltar, e volta quando a que entrou fecha. Eram uma vaga só (voltarPara): a
 * biblioteca aberta pelo Painel, trocada pelo leitor, apagava a volta para o Painel. Agora cada troca empilha a sua, e
 * a de cima é a que vale (voltarPara continua sendo o topo).
 *
 * O QUE JÁ ESTAVA ABERTO NÃO SEGURA A VOLTA. Ao trocar, anota-se o que estava aberto embaixo (base). Se, ao fechar a
 * vigiada, só sobra a base (a lei aberta por uma questão, por exemplo), a janela trocada volta POR CIMA dela — antes,
 * ela só voltava quando a de baixo também fechasse, e a pessoa caía na tela de baixo sem a janela de onde viera.
 * ===================================================================== */
let voltarPilha = [];       /* as voltas armadas, a última é a que vale */
let voltarPara = null;      /* o topo da pilha: { painel: id do dialog, rotulo, reabrir(), vigia, modo, base, foco } */

function voltarSync() {
  voltarPara = voltarPilha.length ? voltarPilha[voltarPilha.length - 1] : null;
  voltarChipPintar();
}

/* as janelas abertas agora, na ordem em que abriram (a de cima por último) */
function voltarAbertos() {
  const ordem = Array.from(_modaisAbertos).filter((d) => d && d.open);
  let lista = [];
  try { lista = Array.from(document.querySelectorAll("dialog[open]")); } catch (e) { lista = []; }
  lista.forEach((d) => { if (d && d.open && ordem.indexOf(d) < 0) ordem.unshift(d); });
  return ordem;
}

/* a janela de cima, fora a que fechou e a trocada; soNovas: só as que abriram depois da troca (fora da base) */
function voltarTopo(excluir, soNovas) {
  const v = voltarPara;
  const painel = v ? v.painel : "";
  const lista = voltarAbertos().filter((d) => d !== excluir && d.id !== painel
    && !(soNovas && v && v.base && v.base.indexOf(d) >= 0));
  return lista.length ? lista[lista.length - 1] : null;
}

function voltarChipPintar() {
  const cx = document.getElementById("voltarChip");
  if (!cx) return;
  const mostra = !!(voltarPara && !voltarPara.vigia);
  cx.hidden = !mostra;
  const b = document.getElementById("btnVoltarPainel");
  if (b) { b.textContent = mostra ? t("voltar_chip", { n: voltarPara.rotulo }) : ""; b.onclick = () => voltarIr(); }
  const x = document.getElementById("btnVoltarFechar");
  if (x) x.onclick = () => voltarLimpar();
}

/* fecha o painel e o deixa "armado" para voltar; quem chama abre o que quiser logo em seguida.
 * opc.foco: o id do botão que levou adiante — ao voltar, o foco vai para ele (sem opc.foco, o que tinha o foco) */
function painelArmar(dlgId, rotulo, reabrir, opc) {
  const o = opc || {};
  const dlg = document.getElementById(dlgId);
  let foco = o.foco || "";
  try {
    const at = document.activeElement;
    if (!foco && at && at.id && dlg && dlg.contains && dlg.contains(at)) foco = at.id;
  } catch (e) {}
  /* a mesma janela trocada de novo: a volta antiga dela sai (ela vai voltar uma vez só) */
  voltarPilha = voltarPilha.filter((x) => x.painel !== dlgId);
  voltarPilha.push({ painel: dlgId, rotulo: rotulo || "", reabrir, vigia: null, armadoEm: Date.now(),
    modo: typeof modoAtual !== "undefined" ? modoAtual : "", foco,
    base: voltarAbertos().filter((d) => d !== dlg) });
  voltarSync();
  try { if (dlg && dlg.open) dlg.close(); } catch (e) {}
  try { if (o.reg !== false) reg("PAINEL", "saiu de " + (rotulo || dlgId) + " para abrir outra janela; volta ao fechar", voltarPilha.length > 1 ? voltarPilha.length + " voltas na pilha" : ""); } catch (e) {}
  setTimeout(voltarAdotar, 0);
  voltarVigiar();
}

/* o nome geral: uma janela dá lugar a outra e volta quando a outra fechar (painelArmar é o mesmo, do tempo dos painéis) */
function janelaTrocar(dlgId, rotulo, reabrir, opc) {
  const dlg = document.getElementById(dlgId);
  if (!dlg || !dlg.open) return false;
  painelArmar(dlgId, rotulo, reabrir, opc);
  return true;
}

/* O EVENTO "close" NÃO BASTA: com a aba em segundo plano (ou o painel do navegador escondido) o navegador o segura, e o
 * painel não voltava. Enquanto há volta armada, uma olhada a cada 0,6 s confere se a janela vigiada fechou. */
let voltarTimer = 0;
function voltarVigiar() {
  if (voltarTimer) return;
  voltarTimer = setInterval(() => {
    if (!voltarPara) { clearInterval(voltarTimer); voltarTimer = 0; return; }
    if (voltarPara.vigia && !voltarPara.vigia.open) voltarDialogoFechou(voltarPara.vigia);
  }, 600);
}

/* a janela que o painel abriu passa a ser vigiada (a de cima, se abriu mais de uma) */
function voltarAdotar() {
  if (!voltarPara) return;
  if (!voltarPara.vigia || !voltarPara.vigia.open) voltarPara.vigia = voltarTopo(null);
  voltarChipPintar();
}

/* uma janela fechou: se era a vigiada e não há outra aberta depois da troca, o painel volta */
function voltarDialogoFechou(d) {
  if (!voltarPara || !d || d.id === voltarPara.painel) return false;
  if (voltarPara.vigia && d !== voltarPara.vigia) return false;
  const outra = voltarTopo(d, true);
  if (outra) { voltarPara.vigia = outra; return false; }
  /* foi para outra tela do app: não cobre a tela nova — oferece o botão */
  if (typeof modoAtual !== "undefined" && voltarPara.modo && modoAtual !== voltarPara.modo) {
    voltarPara.vigia = null;
    voltarChipPintar();
    return false;
  }
  return voltarIr();
}

function voltarIr() {
  const v = voltarPilha.pop();
  voltarSync();
  if (!v || typeof v.reabrir !== "function") return false;
  try { reg("PAINEL", "voltou para " + v.rotulo, v.vigia && v.vigia.id ? "ao fechar " + v.vigia.id : ""); } catch (e) {}
  try { v.reabrir(); } catch (e) {
    try { reg("ERRO", "não deu para voltar a " + v.rotulo, (e && e.message) || ""); } catch (x) {}
    return false;
  }
  /* o foco volta ao botão que levou adiante (a janela foi repintada: acha-se pelo id) */
  if (v.foco) {
    setTimeout(() => {
      try {
        const el = document.getElementById(v.foco);
        if (el && el.focus) el.focus({ preventScroll: true });
      } catch (e) {}
    }, 0);
  }
  /* a volta de baixo, se houver, passa a vigiar o que está aberto agora (a janela que acabou de voltar) */
  voltarAdotar();
  return true;
}

/* abrir o painel pelo botão dele (ou dispensar o rodapé) desarma a volta: sem painel, a de cima; com painel, a dele */
function voltarLimpar(painel) {
  const antes = voltarPilha.length;
  if (!antes) return false;
  if (painel) voltarPilha = voltarPilha.filter((x) => x.painel !== painel);
  else voltarPilha.pop();
  if (voltarPilha.length === antes) return false;
  voltarSync();
  return true;
}

/* "vale 44% da prova": inteiro a partir de 10%, uma casa abaixo disso */
function pctProva(p) {
  const v = Number(p) || 0;
  if (v >= 10 || v === 0) return String(Math.round(v));
  return String(Math.round(v * 10) / 10).replace(".", ",");
}

/* a página por trás de uma janela modal não rola: quando a última fecha, a classe sai */
if (typeof document !== "undefined" && document.addEventListener) {
  document.addEventListener("close", (ev) => {
    try {
      if (!ev || !ev.target || ev.target.tagName !== "DIALOG") return;
      /* (19.217.0) o Domínio ou o Painel aberto dentro da aba não é janela: não segura a página parada */
      const algum = Array.from(document.querySelectorAll("dialog")).some((x) => x !== ev.target && x.open
        && !(x.classList && x.classList.contains("dlg-encaixado")));
      if (!algum) document.documentElement.classList.remove("tem-modal");
    } catch (e) {}
    /* (19.103.0) o painel de onde isto foi aberto volta, se for o caso */
    try { if (ev && ev.target && ev.target.tagName === "DIALOG") voltarDialogoFechou(ev.target); } catch (e) {}
  }, true);
}

function abrirModal(id) {
  const d = typeof id === "string" ? document.getElementById(id) : id;
  if (!d) return null;
  /* (19.217.0) aberto por uma porta do edital: o Domínio ou o Painel abre dentro da aba, sem ser janela (edital-hub.js) */
  try { if (typeof portaVistaAbrir === "function" && portaVistaAbrir(d)) return d; } catch (e) {}
  try {
    if (!d.open) {
      d.showModal(); document.documentElement.classList.add("tem-modal");
      _modaisAbertos.delete(d); _modaisAbertos.add(d);
      /* (19.103.0) aberto a partir de um painel armado: esta é a janela a vigiar */
      /* só logo depois de armar: uma janela qualquer aberta mais tarde, já em outra tela, não é "a que o painel abriu" */
      /* (19.212.0) a vigiada provisória que era só uma janela de baixo (base) cede o lugar à que abriu agora */
      const vg = voltarPara && voltarPara.vigia;
      const vgBase = !!(vg && voltarPara.base && voltarPara.base.indexOf(vg) >= 0);
      if (voltarPara && d.id !== voltarPara.painel && (!vg || !vg.open || vgBase)
          && Date.now() - (voltarPara.armadoEm || 0) < 3000) { voltarPara.vigia = d; voltarChipPintar(); }
    }
  } catch (e) {
    /* já aberto, ou não suporta modal: não é motivo para derrubar o fluxo */
    try { d.show && d.show(); } catch (x) {}
    try { reg("ERRO", "showModal recusado em " + (d.id || "?"), (e && e.message) || ""); } catch (x) {}
  }
  return d;
}

/* (19.336.0) extra.corpo: um elemento montado depois do texto (uma tabela), como no uiDialog */
function uiEscolha(texto, opcoes, extra) {
  return new Promise((resolve) => {
    /* USA O MESMO _uiResolve do uiDialog. Na primeira versão eu resolvia
     * por fora, e aí Esc, clique fora e o arranjo de testes não tinham como
     * responder — o app ficava esperando para sempre. */
    if (_uiResolve) { const r = _uiResolve; _uiResolve = null; r(false); }
    _uiResolve = resolve;
    const m = document.getElementById("uiModal");
    document.getElementById("uiModalMsg").textContent = texto;
    const corpo = extra && extra.corpo && extra.corpo.nodeType ? extra.corpo : null;
    if (corpo) document.getElementById("uiModalMsg").append(corpo);
    try { m.classList.toggle("ui-modal-largo", !!corpo); } catch (e) {}
    const bts = [document.getElementById("uiModalOk"),
                 document.getElementById("uiModalCancel"),
                 document.getElementById("uiModalTerceiro")];
    const lista = (opcoes || []).slice(0, 3);
    bts.forEach((b, k) => {
      if (!b) return;
      const o = lista[k];
      if (!o) { b.hidden = true; b.style.display = "none"; return; }
      b.hidden = false; b.style.display = "";
      b.className = "btn " + (o.classe || "btn-cinza");
      /* BOTÃO SEM RÓTULO É BOTÃO INUTILIZÁVEL.
       * Quem chama pode escrever "rot" ou "rotulo" — os dois nomes já
       * apareceram no app —, e se nenhum vier, é melhor mostrar o valor
       * cru do que três retângulos cinzas sem texto, que foi o que a
       * pessoa viu: não dava para saber qual apertar. */
      const rot = o.rot || o.rotulo || o.label;
      if (!rot) {
        try { reg("ERRO", "uiEscolha: opção sem rótulo", String(o.valor)); } catch (e) {}
      }
      b.textContent = rot || String(o.valor || "?");
      b.onclick = () => { uiEscolhaLimpar(); _uiFechar(o.valor); };
    });
    if (!m.open) m.showModal();
    if (bts[0]) bts[0].focus();
  });
}

/* O OK E O CANCELAR TÊM DE VOLTAR A FUNCIONAR.
 *
 * Estes dois botões são compartilhados por uiAlert, uiConfirm e uiEscolha.
 * Aqui eu os ANULAVA depois de uma escolha — e como as ligações padrão
 * eram feitas UMA VEZ SÓ, no carregamento, elas nunca voltavam. Resultado:
 * depois de qualquer pergunta de três saídas, o próximo aviso aparecia com
 * o OK morto e o app ficava preso, sem jeito de sair a não ser recarregando.
 *
 * Agora não se anula: devolve-se o comportamento padrão. */
function _uiLigarPadrao() {
  const ok = document.getElementById("uiModalOk");
  const ca = document.getElementById("uiModalCancel");
  if (ok) ok.onclick = () => _uiFechar(true);
  if (ca) ca.onclick = () => _uiFechar(false);
}

function uiEscolhaLimpar() {
  const t3 = document.getElementById("uiModalTerceiro");
  if (t3) { t3.hidden = true; t3.style.display = "none"; t3.onclick = null; }
  _uiLigarPadrao();
}

function uiConfirm(texto, opc) { return uiDialog(String(texto), true, opc); }

/* =====================================================================
 * CARACTERES INVISÍVEIS AO COLAR (v19.10.0)
 *
 * O CASO: o caderno de questões da Literalidade espalha caracteres de largura zero no enunciado (U+200B, U+200C,
 * U+200D, U+2060 — uma marca d'água para rastrear cópias). Copiado de lá e colado aqui, o texto PARECE igual, mas a
 * busca não acha "base de cálculo" (há um invisível no meio), e a mesma questão colada duas vezes não é vista como
 * repetida. O hífen "mole" (U+00AD) dos PDFs de lei faz o mesmo estrago.
 *
 * NÃO SE INTERCEPTA A COLAGEM: quatro caixas já tratam o "paste" do seu jeito (lei com tachado, resumo com HTML,
 * edital, julgado) e inserir antes delas colaria duas vezes. Limpa-se DEPOIS: no "input" de colagem (o campo já tem o
 * texto), e nos leitores que recebem texto colado por outro caminho (questões, resumo em HTML).
 * ===================================================================== */
const INVISIVEIS_RE = /[\u200B-\u200D\u2060-\u2064\uFEFF\u180E\u00AD]/g;
function semInvisiveis(s) { return String(s == null ? "" : s).replace(INVISIVEIS_RE, ""); }
function limparInvisiveisNoCampo(el) {
  if (!el || typeof el.value !== "string") return 0;
  const v = el.value;
  const limpo = semInvisiveis(v);
  const n = v.length - limpo.length;
  if (!n) return 0;
  const pos = typeof el.selectionStart === "number" ? semInvisiveis(v.slice(0, el.selectionStart)).length : limpo.length;
  el.value = limpo;
  try { if (el.setSelectionRange) el.setSelectionRange(pos, pos); } catch (e) {}
  try { reg("APP", "colagem: caracteres invisíveis removidos", n + " · " + (el.id || el.tagName || "")); } catch (e) {}
  return n;
}
if (typeof document !== "undefined" && document.addEventListener) {
  document.addEventListener("input", (ev) => {
    if (ev && ev.inputType === "insertFromPaste") limparInvisiveisNoCampo(ev.target);
  }, true);
}

/* ligações dos botões do modal */
_uiLigarPadrao();
document.getElementById("uiModal").addEventListener("click", (e) => {
  if (e.target.id === "uiModal") _uiFechar(false);   // clique no fundo
});
// Esc fecha o <dialog> por conta própria: resolve a promessa junto
document.getElementById("uiModal").addEventListener("cancel", (e) => {
  e.preventDefault(); _uiFechar(false);
});
/* (19.338.0) O TECLADO NOS AVISOS.
 * Eram três linhas: Enter respondia "true" e Esc respondia "false", estivesse o foco onde estivesse, e a tecla seguia
 * viagem. No clique nada disso aparecia, e custava caro:
 *   · numa pergunta de escolha, "true" não é opção nenhuma: Enter em "continuar de onde parei" DESCARTAVA a rodada;
 *   · Enter em "Cancelar" respondia OK;
 *   · fechado o aviso, o foco volta a quem o abriu, e a mesma tecla o apertava: o aviso reabria;
 *   · Esc fechava o aviso e, na mesma tecla, a janela de baixo, com o que estava escrito nela.
 * As regras:
 *   1. Enter é do que está em foco: um dos botões, ou o que houver no texto do aviso (um botão, um "ver mais");
 *   2. a tecla que respondeu acaba aqui, ninguém mais a recebe;
 *   3. tecla SEGURADA não responde nem aperta nada: nem o aviso que ela abriu, nem quem recebe o foco de volta;
 *   4. só o aviso responde por aqui. "Julgado parecido" e "separação da lei" usam o mesmo _uiResolve, mas têm campo e
 *      botões próprios: ali a tecla é do navegador, que já a entrega ao lugar certo. */
let _uiTeclaGasta = "";     // a tecla que já serviu a um aviso, até ser apertada de novo

function _uiTecla(e) {
  const k = e && e.key;
  if (k !== "Enter" && k !== "Escape") return;
  const m = document.getElementById("uiModal"), alvo = e.target;
  const semFoco = !alvo || alvo === document || alvo === document.body || alvo === document.documentElement;
  const doAviso = m.contains(alvo) || (m.open && semFoco);
  const gastar = () => {
    if (e.preventDefault) e.preventDefault();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation();
  };
  if (e.repeat) { if (doAviso || _uiTeclaGasta === k) gastar(); return; }
  _uiTeclaGasta = doAviso ? k : "";
  if (!doAviso || !m.open || !_uiResolve || e.defaultPrevented) return;
  if (k === "Escape") { gastar(); _uiFechar(false); return; }
  const ok = document.getElementById("uiModalOk");
  const dosTres = [ok, document.getElementById("uiModalCancel"), document.getElementById("uiModalTerceiro")].indexOf(alvo) >= 0;
  if (!dosTres && /^(BUTTON|A|SUMMARY|SELECT|TEXTAREA)$/i.test(String((alvo && alvo.tagName) || ""))) return;
  gastar();
  (dosTres ? alvo : ok).onclick();
}
document.addEventListener("keydown", _uiTecla);

/* --------------- aviso curto de confirmação (toast) ----------------- */

let toastTimer = null;

/* O AVISO CURTO PRECISA SER VISTO. Era um div comum: uma janela modal aberta (showModal) fica na camada de cima
 * do navegador, ACIMA de qualquer elemento da página — então todo aviso disparado de dentro de uma janela
 * ("relatório copiado", "gravado"…) aparecia por baixo dela, e a pessoa apertava o botão sem ver reação nenhuma.
 * Agora é um popover: entra na camada de cima, acima das janelas. Não recebe clique, então a janela modal
 * (que deixa o resto inerte) não o atrapalha. Sem suporte a popover, fica como antes. */
function toastMsg(texto, ms) {
  const el = $("toast");
  if (!el) return;
  el.textContent = String(texto == null ? "" : texto);
  el.classList.add("on");
  try {
    if (el.matches && el.matches(":popover-open") && el.hidePopover) el.hidePopover();
    if (el.showPopover) el.showPopover();
  } catch (e) {}
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove("on");
    setTimeout(() => {
      try { if (!el.classList.contains("on") && el.hidePopover && el.matches(":popover-open")) el.hidePopover(); } catch (e) {}
    }, 260);
  }, ms || 1800);
}

function toast(chave) { toastMsg(t(chave), 1800); }
/* (19.70.0) aviso com um botão "Desfazer" (some sozinho em ~10 s) */
function toastDesfazer(texto, fn, ms) {
  toastMsg(texto, ms || 10000);
  const el = $("toast");
  if (!el || !el.append) return;
  const b = document.createElement("button");
  b.type = "button";
  b.className = "toast-acao";
  b.textContent = t("desfazer_btn");
  b.onclick = () => { try { fn(); } catch (e) {} el.classList.remove("on"); try { if (el.hidePopover) el.hidePopover(); } catch (e) {} };
  el.append(" ", b);
}

/* ------------- balão de dica universal (hover / toque longo) -------- */

let tipBox = null;

/* Onde pendurar o balão: dentro do <dialog> aberto que contém o botão. Um <dialog> aberto por showModal()
 * vive na camada de topo do navegador — um balão pendurado no <body> sai ATRÁS dele, por mais z-index
 * que tenha (por isso as dicas dos botões das janelas nunca apareciam). */
function tipHospedeiro(el) {
  for (let e = el; e; e = e.parentNode) {
    if (String(e.tagName || "").toUpperCase() === "DIALOG") return e.open ? e : document.body;
  }
  return document.body;
}

function tipShow(el, texto) {
  tipHide();
  tipBox = document.createElement("div");
  tipBox.className = "tipbox";
  tipBox.textContent = texto();
  tipHospedeiro(el).append(tipBox);
  const r = el.getBoundingClientRect();
  const top = r.bottom + 8 + tipBox.offsetHeight > innerHeight
    ? r.top - tipBox.offsetHeight - 8 : r.bottom + 8;
  tipBox.style.top = Math.max(6, top) + "px";
  tipBox.style.left = Math.max(6, Math.min(r.left, innerWidth - tipBox.offsetWidth - 8)) + "px";
}

function tipHide() { if (tipBox) { tipBox.remove(); tipBox = null; } }

/* Dica de função em vários botões de uma vez: {idDoBotao: "chave_i18n"}. Liga o balão (mouse: passar por
 * cima; toque: segurar) UMA vez por botão e deixa o texto também para leitor de tela (aria-description).
 * Chamar de novo só atualiza o texto (troca de idioma). Devolve os ids que não achou. */
function dicasDosBotoes(mapa) {
  const faltou = [];
  Object.keys(mapa || {}).forEach((id) => {
    const el = $(id);
    if (!el) { faltou.push(id); return; }
    el.setAttribute("aria-description", t(mapa[id]));
    if (el._dicaLigada) return;
    el._dicaLigada = true;
    attachTip(el, mapa[id]);
  });
  return faltou;
}

/* O retorno de "fiz": o botão ganha um ✓ e um contorno verde por um instante (classe btn-feito; o ✓ vem
 * do CSS, então o texto do botão não muda e nada fica preso se a tela se repintar). */
function flashBotao(el, ms) {
  if (!el) return;
  if (el._flashT) clearTimeout(el._flashT);
  el.classList.add("btn-feito");
  el._flashT = setTimeout(() => { el.classList.remove("btn-feito"); el._flashT = null; }, ms || 1500);
}

function attachTip(el, keyOrFn) {
  const texto = typeof keyOrFn === "function" ? keyOrFn : () => t(keyOrFn);
  let hoverTimer = null, pressTimer = null;
  el.addEventListener("mouseenter", () => {
    hoverTimer = setTimeout(() => tipShow(el, texto), 420);
  });
  el.addEventListener("mouseleave", () => { clearTimeout(hoverTimer); tipHide(); });
  el.addEventListener("mousedown", () => { clearTimeout(hoverTimer); tipHide(); });
  el.addEventListener("touchstart", () => {
    pressTimer = setTimeout(() => tipShow(el, texto), 500);
  }, { passive: true });
  el.addEventListener("touchend", () => {
    clearTimeout(pressTimer);
    setTimeout(tipHide, 1600);
  });
}


/* ------------------------------ temas ------------------------------- */

function aplicarTema(v) {
  if (v === "auto") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = v;
  localStorage.setItem("eac_theme", v);
  aplicarCorLetra(localStorage.getItem("eac_cor") || "");   // preserva a escolha
}

/* Cor da letra definida pelo usuário: sobrepõe a cor do tema em todo o
 * app (inclusive na camada colorida do editor, que herda --texto). */
function aplicarCorLetra(cor) {
  if (cor) document.documentElement.style.setProperty("--texto", cor);
  else document.documentElement.style.removeProperty("--texto");
}

function rotularTemas() {
  const nomes = { auto: "theme_auto", light: "theme_light",
                  dark: "theme_dark", black: "theme_black" };
  [...$("selTema").options].forEach((o) => { o.textContent = t(nomes[o.value]); });
}

/* ------------------------- textos estáticos ------------------------- */

function aplicarTextos() {
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  /* A EXPLICAÇÃO DO BOTÃO TAMBÉM É TEXTO, e também se traduz.
   *
   * Antes só o rótulo passava por aqui; o "title" ficava escrito à mão
   * no HTML, em português, e não mudava com o idioma. Um botão que
   * explica o que faz numa língua e se chama noutra é pior do que um
   * botão sem explicação. */
  document.querySelectorAll("[data-i18n-title]").forEach((el) => {
    const txt = t(el.dataset.i18nTitle);
    el.title = txt;
    /* aria-label junto: leitor de tela não lê "title" de botão com
     * rótulo próprio, e o ícone sozinho ficaria mudo */
    if (!el.textContent || !el.textContent.trim()) {
      el.setAttribute("aria-label", txt);
    }
  });
  /* E O PLACEHOLDER TAMBÉM, pelo mesmo motivo do title: ele é a única
   * instrução dentro de uma caixa vazia, e escrito à mão no HTML ele
   * fica preso a um idioma. Meia dúzia deles ainda estão em português
   * fixo — este atributo é o caminho para tirá-los de lá um a um, sem
   * uma linha nova de JS por caixa. */
  document.querySelectorAll("[data-i18n-ph]").forEach((el) => {
    el.placeholder = t(el.dataset.i18nPh);
  });
  /* (19.312.0) os botões de copiar o pedido: um rótulo só, com o complemento de cada tela (copiar-pedido.js) */
  try { if (typeof cpVestirTodos === "function") cpVestirTodos(); } catch (e) {}
  $("versao").textContent = "v" + VERSAO;
  if ($("cfgVersao")) $("cfgVersao").textContent = "v" + VERSAO;      /* no celular o nome do app sai do alto, e a versão se vê em ⚙ */
  $("editor").placeholder = t("paste_here");
  rotularTemas();
  rotularPrevia();
  rotularEstilos();
}

/* --------------------------- destino Anki --------------------------- */

function nomeDeck() { try { return (localStorage.getItem("eac_deck") || "").trim() || "Meu Baralho"; } catch (e) { return "Meu Baralho"; } }

/* Título impresso no topo dos cartões. Vazio = sem cabeçalho.
 * Não herda o nome do baralho: quem quiser usá-lo tem o botão
 * "Usar o nome do baralho" ao lado do campo. */
/* Título GERAL (único valor). Dois campos o editam — o do painel esquerdo
 * (sempre visível) e o do diálogo de exportar — mantidos em sincronia e
 * salvos em eac_titulo. Vazio = cartões sem título próprio ficam sem topo. */
function tituloGeral() {
  return (localStorage.getItem("eac_titulo") || "").trim();
}
function setTituloGeral(v) {
  v = (v || "").trim();
  localStorage.setItem("eac_titulo", v);
  if ($("tituloGeral").value !== v) $("tituloGeral").value = v;
  /* o painel "Montar pacote" da Biblioteca (docs/gerenciador.js) tem o seu próprio campo de
   * título e o seu aviso — mesmo valor, mesma fonte única (eac_titulo). */
  if ($("gerExpTitulo")) {
    if ($("gerExpTitulo").value !== v) $("gerExpTitulo").value = v;
    if (typeof GER_EXP_ALVO_ESTILO !== "undefined") previewEstilo(GER_EXP_ALVO_ESTILO);
  }
}
function tituloCartao() { return tituloGeral(); }   // usado na exportação
/* (19.239.2) O TÍTULO QUE O CARTÃO SEM TÍTULO PRÓPRIO HERDA NA TELA.
 * O título geral é um valor só, guardado (eac_titulo), do tempo em que a bancada fazia um baralho por vez: ele ficou
 * "Legislação Tributária Caruaru-CTM" e passou a aparecer no topo dos cartões da LC 214 — na bancada, na prévia da
 * Biblioteca e no estudo. Agora o cartão herda o nome do TÓPICO dele: quem chama diz qual (opc.tituloPadrao); a bancada
 * apontada para um tópico usa o tópico (ou o ramo) do alvo; só a bancada sem tópico usa o título geral. A exportação
 * continua com o título do painel de exportar, que aparece no campo e no exemplo antes de gerar o pacote. */
function tituloHerdado(opc) {
  if (opc && opc.tituloPadrao !== undefined) return { t: String(opc.tituloPadrao || "").trim(), de: "topico" };
  try {
    if (typeof bancAlvo !== "undefined" && bancAlvo && bancAlvo.topico) return { t: String((bancAlvo.ramo && bancAlvo.ramo.nome) || bancAlvo.topico).trim(), de: "topico" };
  } catch (e) {}
  return { t: tituloGeral(), de: "geral" };
}

/* ------------------- lacunas cloze por seleção ---------------------- */

function marcarLacuna(campo) {
  const ini = campo.selectionStart, fim = campo.selectionEnd;
  if (ini === fim) { uiAlert(t("hint_mark_blank")); return; }
  const v = campo.value;
  const n = (v.match(/\{\{c(\d+)::/g) || [])
    .reduce((m, s) => Math.max(m, parseInt(s.slice(3), 10)), 0) + 1;
  campo.value = v.slice(0, ini) + "{{c" + n + "::" + v.slice(ini, fim) + "}}" + v.slice(fim);
  campo.focus();
}

function limparLacunas(campo) {
  campo.value = campo.value.replace(/\{\{c\d+::([\s\S]*?)\}\}/g, "$1");
}

function botoesLacuna(pai, campo) {
  const linha = document.createElement("div");
  linha.className = "acoes";
  const bM = document.createElement("button");
  bM.type = "button"; bM.className = "btn btn-ciano"; bM.textContent = t("btn_mark_blank");
  bM.title = t("hint_mark_blank");
  bM.onclick = () => marcarLacuna(campo);
  const bL = document.createElement("button");
  bL.type = "button"; bL.className = "btn btn-cinza"; bL.textContent = t("btn_clear_blanks");
  bL.onclick = () => limparLacunas(campo);
  const aj = document.createElement("button");
  aj.type = "button"; aj.className = "ic-ajuda"; aj.textContent = "?";
  aj.onclick = () => uiAlert(t("hint_mark_blank"));
  linha.append(bM, bL, aj);
  pai.append(linha);
}


/* -------------- destaque de sintaxe e erros no editor --------------- */

let hlWarnLines = new Set();   // linhas ignoradas (vermelho)
let hlIssueLines = new Set();  // linhas de cartões VERIFICAR (laranja)

function escHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/* Pinta a ESTRUTURA, não o conteúdo. Antes a lacuna inteira levava fundo
 * azul — e como a lacuna costuma ser a maior parte da linha, metade do
 * editor ficava manchada, sem dizer nada. Agora só os marcadores
 * ("{{c1::" e "}}") têm fundo; o texto da lacuna leva um sublinhado fino,
 * que mostra a extensão sem competir com a leitura. */
function destacarTrecho(texto) {
  const partes = texto.split(/(\{\{c\d+::[\s\S]*?\}\})/g);
  return partes.map((p) => {
    if (/^\{\{c\d+::/.test(p)) {
      const m = p.match(/^(\{\{c\d+::)([\s\S]*?)(\}\})$/);
      if (!m) return '<span class="hl-cloze">' + escHtml(p) + "</span>";
      return '<span class="hl-cz-marca">' + escHtml(m[1]) + "</span>"
        + '<span class="hl-cz-txt">' + escHtml(m[2]) + "</span>"
        + '<span class="hl-cz-marca">' + escHtml(m[3]) + "</span>";
    }
    return escHtml(p).replace(/::/g, '<span class="hl-delim">::</span>');
  }).join("");
}

function renderNumeros(linhas, marcadas, avisadas) {
  const gutter = $("editorNums");
  const html = linhas.map((_, i) => {
    const n = i + 1;
    const cls = marcadas.has(n) ? "err" : (avisadas.has(n) ? "warn" : "");
    return '<div class="lnum ' + cls + '">' + n + "</div>";
  }).join("");
  gutter.innerHTML = html;
  gutter.scrollTop = $("editor").scrollTop;
}

/* Mede a barra de rolagem do campo e publica a largura como --calha, para
 * a camada colorida ter a MESMA largura útil. Sem isso as duas quebram as
 * linhas em pontos diferentes e as marcas escorregam pelo texto — era a
 * causa das "cores em lugar errado". Roda na abertura e a cada redimensão,
 * porque a barra some quando o texto cabe todo na tela. */
function medirCalha() {
  const ed = $("editor");
  if (!ed) return;
  const borda = 2;   /* 1px de cada lado, igual nos dois elementos */
  const calha = Math.max(0, ed.offsetWidth - ed.clientWidth - borda);
  document.documentElement.style.setProperty("--calha", calha + "px");
}
window.addEventListener("resize", medirCalha);

/* O rodapé é fixo e cobre o fim da página; o corpo reservava 84px chutados.
 * Como o rodapé muda de altura conforme o modo (no edital os botões de
 * exportar somem), o número certo só existe em tempo de execução. */
function medirRodape() {
  const r = document.querySelector(".rodape");
  if (!r) return;
  document.body.style.paddingBottom = (r.offsetHeight + 18) + "px";
}
window.addEventListener("resize", medirRodape);
document.addEventListener("DOMContentLoaded", medirRodape);

/* O cabeçalho é fixo (position:sticky;top:0) e agora a barra de modos
 * também é — ela precisa grudar LOGO ABAIXO dele, não por cima. Como o
 * cabeçalho quebra linha em tela estreita (nome + tema + idioma + Ajuda),
 * a altura certa só existe em tempo de execução — o mesmo motivo de
 * medirRodape() ao lado. */
function medirCabecalho() {
  const h = document.querySelector("header");
  if (!h) return;
  document.documentElement.style.setProperty("--altura-cabecalho", h.offsetHeight + "px");
}
window.addEventListener("resize", medirCabecalho);
document.addEventListener("DOMContentLoaded", medirCabecalho);

/* Ampliar a bancada: esconde a prévia e dá a largura toda ao editor.
 * Fica guardado, porque quem trabalha em texto longo trabalha assim a
 * sessão inteira e não quer reapertar o botão a cada abertura. */
let bancadaAmpla = false;   /* o estado mora aqui, nao na classe do <main> */
function aplicarAmpliar(ligado) {
  bancadaAmpla = !!ligado;
  document.querySelector("main").classList.toggle("bancada-ampla", ligado);
  const b = $("btnAmpliar");
  b.setAttribute("aria-pressed", ligado ? "true" : "false");
  b.textContent = t(ligado ? "bancada_restaurar" : "bancada_ampliar");
  localStorage.setItem("eac_ampliar", ligado ? "1" : "0");
  medirCalha();
  renderDestaque();
}

function renderDestaque() {
  medirCalha();
  const linhas = $("editor").value.split("\n");
  const html = linhas.map((l, i) => {
    const n = i + 1;
    let corpo;
    if (l.trim().startsWith("#")) corpo = '<span class="hl-com">' + escHtml(l) + "</span>";
    else if (l.startsWith("[MC]"))
      corpo = '<span class="hl-mc">[MC]</span>' + destacarTrecho(l.slice(4));
    else corpo = destacarTrecho(l);
    let cls = hlWarnLines.has(n) ? "hl-err" : (hlIssueLines.has(n) ? "hl-warn" : "");
    if (n === linhaNovaColada) cls = (cls ? cls + " " : "") + "hl-novo";
    return cls ? '<span class="' + cls + '">' + corpo + "</span>" : corpo;
  }).join("\n");
  $("editorHl").innerHTML = html + "\n";
  $("editorHl").scrollTop = $("editor").scrollTop;
  renderNumeros(linhas, hlWarnLines, hlIssueLines);
}


/* ------------------------------------------------------------------
 * NAVEGAÇÃO ATÉ O PROBLEMA
 * Leva o cursor do editor à linha com defeito, seleciona-a e rola a
 * caixa até ela — o usuário vê exatamente onde precisa mexer, sem
 * procurar. Usado pelos botões "Ver no texto" das sugestões e dos
 * cartões marcados como VERIFICAR.
 * ------------------------------------------------------------------ */

function irParaLinha(n) {
  const ed = $("editor");
  const linhas = ed.value.split("\n");
  if (n < 1 || n > linhas.length) return;
  let ini = 0;
  for (let i = 0; i < n - 1; i++) ini += linhas[i].length + 1;
  const fim = ini + linhas[n - 1].length;
  ed.focus();
  ed.setSelectionRange(ini, fim);
  // rola a caixa deixando a linha por volta do terço superior
  const alturaLinha = parseFloat(getComputedStyle(ed).lineHeight) || 19;
  ed.scrollTop = Math.max(0, (n - 3) * alturaLinha);
  renderDestaque();
  toast("toast_goto");
}

/* Botão pequeno reaproveitado nas sugestões e nos cartões. */
function botaoMini(rotuloKey, cor, acao, rotuloPronto) {
  const b = document.createElement("button");
  b.className = "btn " + cor;
  b.style.cssText = "padding:2px 8px;font-size:11px;margin-left:6px";
  b.textContent = rotuloPronto || t(rotuloKey);
  b.onclick = acao;
  return b;
}

/* Envolve qualquer correção automática numa rede de segurança: se o
 * resultado tiver MENOS cartões que o original, a mudança é descartada
 * (nenhuma correção deve apagar conteúdo do usuário). */
/* Rede de segurança das correções. Duas regras que NENHUMA correção pode
 * violar (as duas nasceram de bugs reais):
 *   1. não pode sobrar menos cartão do que entrou      (v8.19)
 *   2. não pode sobrar menos "Saiba mais" do que entrou (v8.22)
 *   3. não pode sobrar menos etiqueta do que entrou     (v8.23)
 * Guarda também o antes/depois para o relatório de diagnóstico. */
let ultimoAjuste = null;   // { acao, antes, depois } da última correção

/* `simular` = só quero ver o resultado, não estou aplicando. A janela de
 * revisão chamava esta função só para MOSTRAR o antes/depois, e cada
 * abertura deixava um [CORRIGIR] no registro — dois eventos idênticos por
 * operação, um da prévia e outro da aplicação. O registro passava a
 * impressão de que o botão rodava duas vezes (v8.35). */
function corrigirComSeguranca(fn, texto, simular) {
  if (!simular) guardarVersao("antes de " + (fn.name || "corrigir"), texto);
  const antes = resumoTexto(texto);
  const novo = fn(texto);
  const depois = resumoTexto(novo);
  if (simular) {
    // as travas continuam valendo: a prévia mostra o texto SEM a mudança
    // que seria bloqueada, para não prometer o que não vai acontecer
    if (fn.limpeza) return novo;
    if (depois.cartoes < antes.cartoes || (depois.saibaMais < antes.saibaMais && !fn.reduzSaibaMais)
        || depois.tags < antes.tags) return texto;
    return novo;
  }
  // correções marcadas como "limpeza" existem justamente para TIRAR coisa
  // (instrução do prompt que vazou, linha repetida): as três travas abaixo
  // as bloqueariam sempre
  if (fn.limpeza) {
    ultimoAjuste = { acao: fn.name || "limpeza", antes, depois };
    reg("LIMPAR", fn.name || "limpeza",
      antes.saibaMais + "→" + depois.saibaMais + " saiba+, "
      + antes.cartoes + "→" + depois.cartoes + " cartões");
    return novo;
  }
  ultimoAjuste = { acao: fn.name || "correcao", antes, depois };
  reg("CORRIGIR", fn.name || "correcao",
    antes.cartoes + "→" + depois.cartoes + " cartões, "
    + antes.saibaMais + "→" + depois.saibaMais + " saiba+, "
    + antes.tags + "→" + depois.tags + " tags");
  if (depois.cartoes < antes.cartoes) {
    uiAlert(t("fix_would_lose", { a: antes.cartoes, d: depois.cartoes }));
    ultimoAjuste.bloqueado = "cartoes";
    reg("BLOQUEIO", "correção cancelada: perderia cartões");
    return texto;
  }
  /* Tirar linha "+" REPETIDA ou redundante é o pedido, não perda (fn.reduzSaibaMais). Sem isso o
   * botão ficava bloqueado para sempre num texto com "+" repetido: a prévia voltava igual e nada
   * era corrigido. As travas de cartões e de etiquetas continuam valendo. */
  if (depois.saibaMais < antes.saibaMais && !fn.reduzSaibaMais) {
    uiAlert(t("fix_would_lose_more", { a: antes.saibaMais, d: depois.saibaMais }));
    ultimoAjuste.bloqueado = "saibaMais";
    reg("BLOQUEIO", "correção cancelada: perderia Saiba mais");
    return texto;
  }
  // 3. não pode sobrar menos etiqueta do que entrou   (v8.23)
  if (depois.tags < antes.tags) {
    uiAlert(t("fix_would_lose_tags", { a: antes.tags, d: depois.tags }));
    ultimoAjuste.bloqueado = "tags";
    reg("BLOQUEIO", "correção cancelada: perderia etiquetas");
    return texto;
  }
  return novo;
}

/* ---------------- sugestões automáticas (sem botão) ----------------- */

/* Guarda o ajuste estrutural detectado para o botão "Corrigir erros"
 * (o mesmo que as sugestões oferecem), ou null quando não há nada. */
let correcaoPendente = null;

/* Liga/desliga e destaca o botão conforme exista ou não algo a corrigir. */
function atualizarBotaoCorrigir(temAlgo) {
  const b = $("btnNormalizar");
  b.disabled = !temAlgo;
  b.classList.toggle("ativo", !!temAlgo);
  b.textContent = temAlgo ? t("normalize_btn") : t("normalize_none");
}

/* Correções que podem rodar TODAS de uma vez. Ficam de fora as que apagam
 * conteúdo de propósito (o prompt colado, o prompt vazado): remover texto
 * tem de continuar sendo uma decisão explícita, com o seu próprio botão. */
const CADEIA_SEGURA = [
  [temMaisRepetido, corrigirMaisRepetido],
  [temClozeRepetida, corrigirClozeRepetida],
  [temTagsNaExplicacao, corrigirTagsNaExplicacao],
  [temTituloGrudado, corrigirTituloGrudado],
  [temOrfaosExplicacao, corrigirOrfaosExplicacao],
  [temTagsQueSaoTexto, corrigirTagsQueSaoTexto],
  [temMarcadores, removerMarcadoresTexto],
  [temMarkdown, corrigirMarkdown],
  [temLixoIA, corrigirLixoIA],
  [temMaisJunto, corrigirMaisJunto],
  [temEspacosRuins, corrigirEspacos],
];

/* Antes, "Corrigir erros" devolvia UMA correção por clique: com quatro
 * defeitos no texto eram quatro cliques, e o usuário só descobria que
 * faltava mais quando o botão acendia de novo. Agora uma passada só, com
 * até três voltas — uma correção pode revelar outra (tirar o marcador
 * expõe o título grudado). O nome de cada uma vai para o registro. */
function correcaoDeTudo(raw) {
  const aplicadas = [];
  let txt = raw;
  for (let volta = 0; volta < 3; volta++) {
    let mexeu = false;
    CADEIA_SEGURA.forEach(([detecta, corrige]) => {
      if (!detecta(txt)) return;
      const novo = corrige(txt);
      if (novo === txt) return;              /* detectou mas não mudou nada */
      txt = novo; mexeu = true;
      if (!aplicadas.includes(corrige)) aplicadas.push(corrige);
    });
    if (!mexeu) break;
  }
  if (!aplicadas.length) return null;
  const tudo = (t0) => aplicadas.reduce((acc, f) => f(acc), t0);
  /* a composta só pode reduzir "+" se alguma das aplicadas tira "+" de propósito */
  tudo.reduzSaibaMais = aplicadas.some((f) => f.reduzSaibaMais || f.limpeza);
  /* o nome aparece no registro e no diálogo de conferência */
  Object.defineProperty(tudo, "name",
    { value: aplicadas.map((f) => f.name).join(" + ") });
  return tudo;
}

function renderSugestoes(r, raw) {
  const box = $("sugestoes");
  box.innerHTML = "";
  const itens = [];
  /* Todo item precisa saber ONDE ele acontece. Os três avisos agregados
   * ("N linhas ignoradas", "N a verificar") não guardavam linha nenhuma e
   * por isso ficavam sem "Ver no texto" — justamente os que só a IA
   * resolve, ou seja, os que mais precisam ser encontrados no texto.
   * A linha do PRIMEIRO caso serve de porta de entrada. */
  const priLinha = (f) => { const c = r.cards.find(f); return c ? c.line : null; };
  if (r.warnings.length)
    itens.push({ dot: "dot-red", txt: t("sug_ignored", { n: r.warnings.length }),
                 linha: r.warnLines && r.warnLines[0] });
  if (r.nSuspicious)
    itens.push({ dot: "dot-org", txt: t("sug_verify", { n: r.nSuspicious }),
                 linha: priLinha((c) => c.issues && c.issues.length) });
  if (r.nPares)
    itens.push({ dot: "dot-blue", txt: t("sug_pairs", { n: r.nPares }),
                 linha: priLinha((c) => c.infos && c.infos.length) });
  const presos = cartoesDependentes(r);
  if (presos.length)
    itens.push({ dot: "dot-org", txt: t("crit_dependente", { n: presos.length }),
                 linha: presos[0].line });
  const vistos = {};
  let longos = 0, dups = 0;
  r.cards.forEach((c) => {
    if (cartaoLongo(c) && longos < 2) {
      itens.push({ dot: "dot-org", txt: t("crit_long", { n: c.line, lim: limiteLongo(c) }), linha: c.line }); longos++;
    }
  });
  // frentes repetidas: um item por GRUPO, com todas as linhas. Antes o
  // aviso saía em pares e parava no segundo — um grupo de três cartões
  // aparecia como um par, e o resto ficava invisível.
  const grupos = gruposDuplicados(r);
  if (grupos.length) {
    // o resumo com a AÇÃO vem primeiro: era o item que sobrava de fora
    // quando a lista batia no limite de exibição
    const extras = grupos.reduce((s, g) => s + g.length - 1, 0);
    itens.push({ dot: "dot-org", txt: t("crit_dup_total", { g: grupos.length, n: extras }),
                 fixTxt: t("fix_dup_cut"), acao: () => recortarDuplicados(grupos) });
  }
  /* "você decide", não "precisa da IA": "Ver no texto" abre as versões lado a lado com Recortar,
   * Excluir e "Ficar com esta" — quem resolve é quem estuda, sem IA nenhuma (19.141.0) */
  grupos.slice(0, 4).forEach((g) => {
    itens.push({
      dot: "dot-org", linha: g[0].line, grupo: true, quem: "voce",
      txt: t("crit_dup", {
        n: g.length,
        linhas: g.map((c) => c.line).join(", "),
        f: g[0].front.replace(/\{\{c\d+::/g, "").replace(/\}\}/g, "").slice(0, 70),
      }),
    });
  });
  /* Correções disponíveis, uma por detector. Cada uma vira um item com o
   * seu próprio botão — o usuário vê O QUE está errado antes de decidir.
   * ATENÇÃO: esta lista some fácil numa reescrita da função (aconteceu na
   * v8.37). O teste "todo detector aceso oferece correção" existe por isso. */
  /* Primeiro item da lista, antes de qualquer detalhe de formato: se o que
   * está no editor é o prompt, nada mais importa. */
  if (temPromptColado(raw)) {
    const n = linhasDePrompt(raw).length;
    itens.unshift({ dot: "dot-red", txt: t("crit_prompt_colado", { n }),
                    fixTxt: t("fix_prompt_colado"), fix: limparPromptColado });
  }

  const CORRECOES_UI = [
    [temPromptVazado, "crit_prompt_leak", "fix_prompt_leak", corrigirPromptVazado, "dot-red"],
    [temMaisRepetido, "crit_mais_rep", "fix_mais_rep", corrigirMaisRepetido, "dot-org"],
    [temClozeRepetida, "crit_cloze_rep", "fix_cloze_rep", corrigirClozeRepetida, "dot-org"],
    [temTagsNaExplicacao, "crit_tags_in_more", "fix_tags_in_more", corrigirTagsNaExplicacao, "dot-org"],
    [temTituloGrudado, "crit_title_glued", "fix_title_glued", corrigirTituloGrudado, "dot-org"],
    [temTagsQueSaoTexto, "crit_pairs_tags", "fix_tags_text", corrigirTagsQueSaoTexto, "dot-org"],
    [temMarcadores, "crit_bullets", "fix_bullets", removerMarcadoresTexto, "dot-org"],
    [temMarkdown, "crit_markdown", "fix_markdown", corrigirMarkdown, "dot-org"],
    [temLixoIA, "crit_lixo_ia", "fix_lixo_ia", corrigirLixoIA, "dot-org"],
    [temMaisJunto, "crit_mais_junto", "fix_mais_junto", corrigirMaisJunto, "dot-blue"],
    [temEspacosRuins, "crit_espacos", "fix_espacos", corrigirEspacos, "dot-blue"],
  ];
  CORRECOES_UI.forEach(([detector, critKey, fixKey, fix, dot]) => {
    if (detector(raw)) itens.push({ dot, txt: t(critKey), fixTxt: t(fixKey), fix });
  });

  /* As parecidas vêm DEPOIS das correções: a lista mostra só 8 itens, e um aviso que só pede
   * conferência não pode empurrar para fora um que o app arruma num clique. */
  const parecidas = gruposParecidos(r);
  if (parecidas.length) {
    itens.push({ dot: "dot-org", linha: parecidas[0][0].line, quem: "voce", parecidas: true,
      txt: t("crit_parecidas", { g: parecidas.length,
        linhas: parecidas.slice(0, 3).map((g) => g.map((c) => c.line).join(" e ")).join("; ")
          + (parecidas.length > 3 ? "; …" : "") }) });
  }

  if (!itens.length) itens.push({ dot: "dot-green", txt: t("sug_none") });

  // o botão só fica ativo se houver correção automática OU cartão/linha
  // com problema — evita o usuário clicar e não encontrar nada
  correcaoPendente = correcaoDeTudo(raw);
  // Ativa só o que "Corrigir erros" REALMENTE arruma:
  //  - uma correção estrutural detectada, ou
  //  - linhas ignoradas (podem virar comentário), ou
  //  - cartões fora da forma canônica (reformatação).
  // Cartão longo/duplicado é apenas AVISO — não acende o botão.
  const temProblema = !!correcaoPendente || r.warnings.length > 0 || precisaNormalizar(r);
  atualizarBotaoCorrigir(temProblema);
  /* Quando sobra trabalho que o app não faz, o caminho é o prompt — e o
   * botão passa a pedir passagem. Sem isso o usuário fica olhando para um
   * "Nada a corrigir" apagado e conclui que não há mais o que fazer. */
  const paraIA = itens.some((it) => !it.fix && !it.acao && it.quem !== "voce" && it.dot !== "dot-green");
  $("btnPromptCorrigir").classList.toggle("pulsa", paraIA);
  /* O CONVITE PARA COMEÇAR. Bancada vazia, o primeiro gesto de 90% das
   * sessões é colar/gerar com IA — o mesmo pulso que já guia para o
   * prompt de correção guia para cá, só que baseado em "ainda não há
   * nada" em vez de "sobrou problema". Para de pulsar assim que existe
   * QUALQUER texto: o convite é para começar, não para ficar piscando
   * durante a sessão inteira. */
  if ($("btnPromptIA")) $("btnPromptIA").classList.toggle("pulsa", !raw.trim());

  itens.slice(0, 8).forEach((it) => {
    const div = document.createElement("div");
    div.className = "sug";
    const dot = document.createElement("span");
    dot.className = "dot " + it.dot;
    const sp = document.createElement("span");
    sp.textContent = it.txt;
    /* Quem resolve cada coisa. A lista misturava dois mundos: o que o app
     * arruma sozinho (formato) e o que só a IA arruma (dividir um cartão
     * longo, encurtar alternativa). Sem essa marca o usuário clica em
     * "Corrigir" esperando que resolva tudo — e conclui que está quebrado. */
    /* três donos: o app (tem botão que arruma), você (comparar e escolher) e a IA (reescrever) */
    const doApp = !!(it.fix || it.acao);
    const deVoce = !doApp && it.quem === "voce";
    const daIA = !doApp && !deVoce;
    const quem = document.createElement("span");
    quem.className = "sug-quem " + (doApp ? "quem-app" : deVoce ? "quem-voce" : "quem-ia");
    quem.textContent = t(doApp ? "quem_app" : deVoce ? "ed_ach_quem_voce" : "quem_ia");
    if (!doApp) {
      /* O crachá diz QUEM resolve; o ícone diz COMO. Passar o mouse mostra
       * a dica; tocar (celular, onde não existe "passar o mouse") abre o
       * mesmo texto num aviso. */
      const dica = t(daIA ? "quem_ia_dica" : "quem_voce_dica");
      const info = document.createElement("button");
      info.className = "sug-info";
      info.type = "button";
      info.textContent = "?";
      info.title = dica;
      info.setAttribute("aria-label", dica);
      info.onclick = (e) => { e.stopPropagation(); uiAlert(dica); };
      quem.append(info);
    }
    div.append(dot, quem, sp);
    // Ações em linha própria (antes ficavam espremidas ao lado do texto).
    /* it.acao entra na condição (19.141.0): o resumo das repetidas tem ação e não tem linha, e
     * o botão "Recortar as repetidas" nunca era desenhado — o selo dizia "o app corrige" sobre
     * um aviso sem botão nenhum. */
    if (it.linha || it.fix || it.acao) {
      const acoes = document.createElement("div");
      acoes.className = "sug-acao";
      if (it.linha)
        acoes.append(botaoMini("goto_error", "btn-cinza", () => abrirFoco(it.linha, it.txt, it.parecidas)));
      if (it.acao) {
        acoes.append(botaoMini(it.fixTxt ? null : "fix_now", "btn-azul", it.acao, it.fixTxt));
      } else if (it.fix) {
        // NÃO corrige direto: abre o Normalizar, onde o usuário vê
        // antes/depois de cada mudança e escolhe o que aplicar.
        /* pela mesma rede do "Corrigir erros" (19.141.0): guarda versão e trava se perder
         * cartão, "Saiba mais" ou etiqueta. Antes ia a função crua — "Remover as linhas do
         * prompt" apagava sem versão guardada. */
        const fixSeguro = Object.defineProperty(
          (txt, simular) => corrigirComSeguranca(it.fix, txt, simular), "name", { value: it.fix.name });
        acoes.append(botaoMini(it.fixTxt ? null : "fix_now", "btn-azul",
                              () => abrirNormalizar(fixSeguro), it.fixTxt));
        const rot = document.createElement("span");
        rot.className = "rot";
        rot.textContent = t("use_normalize");
        acoes.append(rot);
      }
      div.append(acoes);
    }
    box.append(div);
  });
}


/* --------- renderizador de cartão com marcadores visuais ------------ */

/* Frente com chips: lacuna simples = chip azul com a resposta;
 * lacuna com alternativas ({{c1::certa::op/op}}) = chip roxo listando
 * as opções, com a CORRETA verde e sublinhada. */
function formatFrente(c) {
  const frag = document.createDocumentFragment();
  const partes = c.front.split(/(\{\{c\d+::[\s\S]*?\}\})/g);
  partes.forEach((p) => {
    const m = p.match(/^\{\{c\d+::([\s\S]*?)\}\}$/);
    if (!m) { frag.append(document.createTextNode(p)); return; }
    const inner = m[1].split("::");
    const ans = inner[0].trim(), hint = (inner[1] || "").trim();
    const chip = document.createElement("span");
    const etiqueta = document.createElement("span");
    etiqueta.className = "chip-tag";
    if (hint && hint.includes("/")) {
      chip.className = "chip-ops";
      chip.title = t("chip_options_title");
      etiqueta.textContent = t("chip_options") + ":";
      chip.append(etiqueta);
      const ops = hint.split("/").map((s) => s.trim()).filter(Boolean);
      ops.forEach((op, i) => {
        const so = document.createElement("span");
        so.textContent = op;
        if (op === ans) so.className = "certa";
        chip.append(so);
        if (i < ops.length - 1) chip.append(document.createTextNode(" / "));
      });
    } else {
      chip.className = "chip-cloze";
      chip.title = t("chip_hidden_title");
      etiqueta.textContent = t("chip_hidden") + ":";
      chip.append(etiqueta, document.createTextNode(ans + (hint ? "  (" + hint + ")" : "")));
    }
    frag.append(chip);
  });
  return frag;
}

/* Corpo do cartão (frente, alternativas, verso, tags, avisos) —
 * usado na lista de pré-visualização E no preview ao vivo do diálogo. */
/* (19.68.0) as fórmulas em LaTeX das prévias (bancada, biblioteca, elevar, material) desenhadas como no estudo */
function cartaoDesenharTex(div) { try { if (typeof matTexDesenharEm === "function") matTexDesenharEm(div); } catch (e) {} }

function renderCorpoCartao(div, c) {
  const f = document.createElement("div");
  f.className = "frente"; f.append(formatFrente(c)); div.append(f);
  if (c.kind === "mc") {
    c.options.forEach((o, i) => {
      const li = document.createElement("div");
      li.className = "verso";
      li.textContent = letra(i) + ") " + o + (i === c.correct ? "  ✔" : "");
      if (i === c.correct) li.style.cssText = "color:var(--verde);font-weight:700";
      div.append(li);
    });
    if (c.back) { const v = document.createElement("div"); v.className = "tags"; v.textContent = c.back; div.append(v); }
  } else if (c.back && (!c.ocultarVerso)) {
    const v = document.createElement("div"); v.className = "verso"; v.textContent = c.back; div.append(v);
  }
  if (c.tags.length) { const tg = document.createElement("div"); tg.className = "tags"; tg.textContent = t("tags_prefix") + c.tags.join(", "); div.append(tg); }
  if (c.more) {
    const m = document.createElement("div");
    m.className = "mais";
    const cab = document.createElement("div");
    cab.className = "mais-cab"; cab.textContent = t("more_label");
    const txt = document.createElement("div");
    txt.textContent = c.more.replace(/<br>/g, "  ");
    m.append(cab, txt);
    div.append(m);
  }
  c.issues.forEach((i) => { const e = document.createElement("div"); e.className = "issue"; e.textContent = "(!) " + i; div.append(e); });
  (c.infos || []).forEach((i) => { const e = document.createElement("div"); e.className = "info"; e.textContent = "ℹ " + i; div.append(e); });
  cartaoDesenharTex(div);
}

/* ------------------------- pré-visualização ------------------------- */

function chave(c) { return c.line + "|" + c.front; }

/* ==================================================================
 * HISTÓRICO DO TEXTO — a rede que faltava
 *
 * Até a v8.44 o texto morava num único lugar: "eac_texto", sobrescrito
 * 400ms depois de qualquer digitação. Selecionar tudo e colar outra coisa
 * apagava horas de trabalho de forma definitiva e SILENCIOSA — nem o
 * registro guardava nota do que tinha acontecido, porque as duas ações
 * mais destrutivas do app (substituir o texto e "Apagar tudo") eram as
 * únicas que não geravam evento.
 *
 * Agora cada mudança grande deixa uma cópia. O histórico é curto de
 * propósito: o objetivo é desfazer um acidente das últimas horas, não
 * versionar o baralho. Para guardar de verdade, exporte o .apkg.
 * ================================================================== */
const HIST_MAX = 12;          /* versões guardadas */
const HIST_ORC = 1200000;     /* teto de caracteres, ~1,2 MB */
let historico = [];
let textoAnterior = "";

function carregarHistorico() {
  try { historico = JSON.parse(localStorage.getItem("eac_hist") || "[]"); }
  catch (e) { historico = []; }
  if (!Array.isArray(historico)) historico = [];
}

function salvarHistorico() {
  /* Sob pressão de espaço a versão MAIS ANTIGA sai primeiro: a de ontem
   * vale menos que a de cinco minutos atrás. E se nem assim couber, o
   * histórico cede lugar — ele nunca pode impedir de salvar o texto. */
  for (let tentativa = 0; tentativa < HIST_MAX + 1; tentativa++) {
    try { guardar("eac_hist", JSON.stringify(historico)); return true; }
    catch (e) { historico.shift(); if (!historico.length) break; }
  }
  try { localStorage.removeItem("eac_hist"); } catch (e) {}
  return false;
}

/* Toda operação deliberada (corrigir, apagar, restaurar, aplicar) guarda
 * versão ANTES de mexer. A marca aqui deixa a vigia distinguir "o texto
 * sumiu" de "o usuário mandou tirar": sem ela, a barra vermelha acusava
 * acidente logo depois de a pessoa clicar em Corrigir, e alarme que toca
 * à toa é alarme que se aprende a ignorar.
 *
 * É um sinal, não um cronômetro. A primeira versão usava uma janela de
 * 1,5 segundo e teria engolido justamente o caso pior — colar por cima de
 * tudo nos primeiros instantes depois de abrir o app. O sinal vale para
 * UMA gravação e se apaga sozinho. */
let appMexendo = false;

function guardarVersao(motivo, texto) {
  if (motivo !== "ao abrir") appMexendo = true;
  const txt = texto === undefined ? $("editor").value : texto;
  if (!txt || !txt.trim()) return;
  const ultimo = historico[historico.length - 1];
  if (ultimo && ultimo.txt === txt) return;          /* nada mudou */
  historico.push({ t: Date.now(), m: motivo || "", txt });
  while (historico.length > HIST_MAX) historico.shift();
  let total = historico.reduce((s, v) => s + v.txt.length, 0);
  while (historico.length > 1 && total > HIST_ORC) {
    total -= historico.shift().txt.length;
  }
  salvarHistorico();
  atualizarBotaoHistorico();
}

function abrirHistorico() {
  const lista = $("histLista");
  lista.innerHTML = "";
  if (!historico.length) {
    const p = document.createElement("div");
    p.className = "nota"; p.textContent = t("hist_vazio");
    lista.append(p);
  }
  /* mais recente primeiro: é quase sempre a que se quer de volta */
  historico.slice().reverse().forEach((v, k) => {
    const i = historico.length - 1 - k;
    const div = document.createElement("div");
    div.className = "hist-item";
    const info = document.createElement("div");
    const n = (v.txt.match(/^[^\n]*::/gm) || []).length;
    info.innerHTML = "";
    const forte = document.createElement("b");
    forte.textContent = new Date(v.t).toLocaleString();
    const sub = document.createElement("div");
    sub.className = "nota";
    sub.textContent = t("hist_linha", { n, c: v.txt.length }) + (v.m ? " · " + v.m : "");
    info.append(forte, sub);
    /* VER ANTES DE DECIDIR.
     * "Trazer o texto de volta" restaurava às cegas: a pessoa tinha de
     * aceitar uma troca destrutiva sem saber o que vinha. Aqui o texto
     * aparece, dá para copiar um pedaço, e só então restaurar. */
    const acoes = document.createElement("div");
    acoes.className = "hist-acoes";
    const previa = document.createElement("textarea");
    previa.className = "hist-previa";
    previa.readOnly = true;
    previa.rows = 10;
    previa.hidden = true;
    previa.value = v.txt;

    const bVer = botaoMini("hist_ver", "btn-cinza", () => {
      previa.hidden = !previa.hidden;
      bVer.textContent = t(previa.hidden ? "hist_ver" : "hist_esconder");
    });
    const bCopiar = botaoMini("hist_copiar", "btn-cinza", () => {
      /* recuperar PARTES: seleção primeiro, texto todo se não houver */
      const sel = previa.value.slice(previa.selectionStart || 0,
        previa.selectionEnd || 0);
      const alvoTxt = sel.trim() ? sel : previa.value;
      try { navigator.clipboard.writeText(alvoTxt); } catch (e) {}
      reg("HISTORICO", "trecho copiado de uma versão",
          alvoTxt.length + " de " + previa.value.length + " caracteres");
      toast(sel.trim() ? "hist_copiado_parte" : "hist_copiado_tudo");
    });
    const b = botaoMini("hist_restaurar", "btn-azul", () => {
      $("dlgHistorico").close(); restaurarVersao(i);   /* confirma dentro */
    });
    /* apagar de vez: histórico cheio de versão velha atrapalha achar a boa */
    const bDel = botaoMini("hist_apagar", "btn-cinza", async () => {
      if (!(await uiConfirm(t("hist_apagar_conf", {
        quando: new Date(v.t).toLocaleString(), c: v.txt.length })))) return;
      historico.splice(i, 1);
      try { guardar("eac_historico", JSON.stringify(historico)); } catch (e) {}
      reg("HISTORICO", "versão apagada de vez", new Date(v.t).toLocaleString());
      abrirHistorico();
      atualizarBotaoHistorico();
    });
    acoes.append(bVer, bCopiar, b, bDel);
    div.append(info, acoes, previa);
    lista.append(div);
  });
  abrirModal("dlgHistorico");
}

function atualizarBotaoHistorico() {
  const b = $("btnHistorico");
  if (!b) return;
  b.disabled = !historico.length;
  b.textContent = t("hist_btn", { n: historico.length });
}

/* Encolhimento brusco: 137 cartões viram 1 sem nenhum aviso. Aqui a versão
 * de antes é guardada e uma barra de recuperação aparece — o acidente
 * continua possível, mas deixa de ser irreversível. */
const ENCOLHEU_MIN = 1500;    /* só vale a pena para texto de trabalho */
function vigiarEncolhimento(antes, depois) {
  if (appMexendo) { appMexendo = false; return; }   /* foi o app, a pedido */
  if (antes.length < ENCOLHEU_MIN) return;
  if (depois.length >= antes.length * 0.5) return;
  guardarVersao("antes de encolher", antes);
  reg("TEXTO", "texto encolheu muito",
      antes.length + " -> " + depois.length + " caracteres");
  mostrarBarraRecuperar(antes.length, depois.length);
}

/* O botão da barra abre a LISTA. Antes ele restaurava a versão mais recente
 * direto — decisão destrutiva tomada sem ver o que vinha. */
function abrirRecuperarComLista() {
  esconderBarraRecuperar();
  abrirHistorico();
  reg("TEXTO", "abriu o histórico pelo aviso de encolhimento",
      historico.length + " versões guardadas");
}

function mostrarBarraRecuperar(de, para) {
  const bar = $("barraRecuperar");
  if (!bar) return;
  $("recuperarTxt").textContent = t("hist_shrunk", { de, para });
  /* (19.147.0) a mesma faixa serve à vigia da bancada, que troca o corpo e pode esconder o botão */
  if ($("recuperarCorpo")) $("recuperarCorpo").textContent = t("hist_bar_corpo");
  if ($("btnRecuperar")) $("btnRecuperar").hidden = false;
  bar.hidden = false;
}

/* Dispensar não confirma: confirmar um "não faça nada" ensina a clicar em
 * qualquer caixa sem ler. Em vez disso, o app avisa ONDE a cópia ficou —
 * que é a informação de que a pessoa vai precisar depois. */
function dispensarRecuperar() {
  const semCopia = !!($("btnRecuperar") && $("btnRecuperar").hidden);
  esconderBarraRecuperar();
  if (!semCopia) uiAlert(t("hist_dispensado"));
  reg("TEXTO", "aviso de encolhimento dispensado pelo usuário");
}

function esconderBarraRecuperar() {
  const bar = $("barraRecuperar");
  if (bar) bar.hidden = true;
}

/* Restaurar SUBSTITUI o que está no editor. É destrutivo, então o app diz
 * exatamente o que vai acontecer, com os dois tamanhos na frente, antes de
 * fazer. E diz também que dá para desfazer — porque a versão atual é
 * guardada no mesmo movimento, e saber disso muda a decisão. */
async function restaurarVersao(i, confirmar) {
  const v = historico[i];
  if (!v) return;
  if (confirmar !== false) {
    const atual = $("editor").value.length;
    const ok = await uiConfirm(t("hist_confirma", {
      atual, novo: v.txt.length, quando: new Date(v.t).toLocaleString(),
    }));
    if (!ok) return;
  }
  guardarVersao("antes de restaurar");     /* o desfazer também é desfeito */
  $("editor").value = v.txt;
  textoAnterior = v.txt;
  esconderBarraRecuperar();
  autoSalvar();
  preview();
  reg("RESTAURAR", "versão de " + new Date(v.t).toLocaleString(),
      v.txt.length + " caracteres");
  toast("toast_restaurado");
}

let saveTimer = null;
function autoSalvar() {
  const atual = $("editor").value;
  vigiarEncolhimento(textoAnterior, atual);
  textoAnterior = atual;
  clearTimeout(saveTimer);
  /* (v19.21.0) O TEXTO DA BANCADA FICA NO localStorage, de propósito (as outras gavetas grandes foram para o
   * IndexedDB): aqui a gravação é IMEDIATA — o que foi digitado sobrevive mesmo se a aba fechar logo em seguida; no
   * IndexedDB ela é em segundo plano e a última linha poderia se perder. Ver idb-recibo.js. */
  saveTimer = setTimeout(() => {
    guardar("eac_texto", atual);
    /* (19.147.0) o selo e a cópia da vigia da bancada (banca-alvo.js) */
    if (typeof bancVigiaGravou === "function") { try { bancVigiaGravou(atual); } catch (e) {} }
  }, 400);
}

function agendarPreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(preview, 500);
}

function parseAtual() {
  // Tags globais foram removidas: cada cartão usa apenas as PRÓPRIAS
  // tags (o 3º campo do texto). Isso elimina tags "fantasma" no topo.
  return parseText($("editor").value, []);
}

function reescreverEditor(cards, warnings) {
  let texto = cards.map(cardToLine).join("\n\n");
  if (warnings && warnings.length)
    texto += "\n\n" + t("norm_ignored_header") + "\n" + warnings.map((w) => "# " + w).join("\n");
  $("editor").value = texto + "\n";
}

function tipoRotulo(c) {
  if (c.kind === "mc") return pm("p_mc");
  return t(c.kind === "cloze" ? "card_cloze" : "card_basic");
}

function preview() {
  previewTimer = null;
  const r = parseAtual();
  ultimoResult = r;
  pintarDesfazer();   /* o nome do "Desfazer" acompanha a última ação (a colagem só grava o texto) */
  const box = $("cartoes");
  box.innerHTML = "";
  cardDivs = [];
  box.classList.toggle("duas",
    $("chk2col").checked && matchMedia("(min-width:760px)").matches);

  r.cards.forEach((c, idx) => {
    const div = document.createElement("div");
    div.className = "card" + (c.issues.length ? " suspeito" : "")
;
    const titulo = "#" + (idx + 1) + " · " + tipoRotulo(c) + " · " + t("card_line") + " " + c.line
      + (c.issues.length ? " — " + t("card_verify") : "");
    const cab = document.createElement("div");
    cab.className = "cab";
    const sp = document.createElement("span");
    sp.className = "titulo"; sp.textContent = titulo;
    cab.append(sp);
    div.append(cab);
    if (editando === chave(c)) {
      c.kind === "mc" ? montarEdicaoMC(div, c, r, idx) : montarEdicao(div, c, r, idx);
    } else {
      if (modoPrevia() === "anki") {
        renderCartaoEstilizado(div, c, !respostasFechadas.has(chave(c)));
        c.issues.forEach((i) => { const e = document.createElement("div"); e.className = "issue"; e.textContent = "(!) " + i; div.append(e); });
      } else {
        c.ocultarVerso = respostasFechadas.has(chave(c));
        renderCorpoCartao(div, c);
        delete c.ocultarVerso;
      }
      const acoes = document.createElement("div");
      acoes.className = "acoes";
      const bEd = document.createElement("button");
      bEd.className = "btn btn-cinza"; bEd.textContent = t("edit_btn");
      bEd.title = t("tip_editar");
      bEd.onclick = () => { editando = chave(c); preview(); };
      if (c.issues.length) acoes.append(botaoMini("goto_error", "btn-cinza", () => irParaLinha(c.line)));
      const bVer = document.createElement("button");
      const aberto = !respostasFechadas.has(chave(c));
      bVer.className = "btn btn-ciano";
      bVer.textContent = t(aberto ? "hide_answer_btn" : "show_answer_btn");
      bVer.onclick = () => {
        aberto ? respostasFechadas.add(chave(c)) : respostasFechadas.delete(chave(c));
        preview();
      };
      const bRec = document.createElement("button");
      bRec.className = "btn btn-cinza btn-min";
      bRec.textContent = t("cut_btn");
      bRec.title = t("tip_cut");
      bRec.onclick = () => recortarCartao(c);
      const bDel = document.createElement("button");
      bDel.className = "btn btn-min btn-del";
      bDel.textContent = t("del_btn");
      bDel.title = t("tip_del");
      bDel.onclick = () => excluirCartao(c);
      acoes.append(bEd, bVer, bRec, bDel);
      div.append(acoes);
    }
    box.append(div);
    cardDivs.push({ line: c.line, div });
  });

  (r.ignorados || []).forEach((ig) => box.append(cartaoIgnorado(ig, r)));
  // avisos que não são "linha ignorada com texto" (raros) continuam simples
  const linhasIgnoradas = new Set((r.ignorados || []).map((i) => i.line));
  r.warnings.forEach((w, idx) => {
    const nLinha = (r.warnLines || [])[idx];
    if (linhasIgnoradas.has(nLinha)) return;
    const div = document.createElement("div");
    div.className = "card ignorado";
    div.textContent = t("ignored_prefix") + w;
    box.append(div);
  });
  resumo(r);

  // análise automática: cores no editor + faixa de sugestões
  hlWarnLines = new Set(r.warnLines || []);
  hlIssueLines = new Set(r.cards.filter((c) => c.issues.length).map((c) => c.line));
  renderDestaque();
  renderSugestoes(r, $("editor").value);

  // pisca o cartão correspondente à posição de edição, para o usuário
  // ver imediatamente como a alteração ficou
  if (flashLinha !== null) {
    let alvo = null, alvoCard = null;
    cardDivs.forEach((cd) => { if (cd.line <= flashLinha) alvo = cd; });
    r.cards.forEach((c) => { if (c.line <= flashLinha) alvoCard = c; });
    if (alvo) {
      // rola apenas a barra de cartões (a página e o editor ficam parados)
      alvo.div.classList.add("flash");
      const cont = $("cartoes");
      cont.scrollTo({ top: Math.max(0, alvo.div.offsetTop - 24), behavior: "smooth" });
      setTimeout(() => alvo.div.classList.remove("flash"), 1900);
    }
    flashLinha = null;
  }
}

function selecionados(r) { return r.cards; }   // "incluir" removido: exporta todos

function resumo(r) {
  let s = t("summary", { n: r.cards.length, b: r.nBasic, c: r.nCloze });
  if (r.nSuspicious) s += t("summary_verify", { n: r.nSuspicious });
  $("resumo").textContent = s;
  /* NÃO ESCREVA MAIS "leitura automática: N cartões" AQUI.
   * Esta função roda a cada tecla — e #status também é onde mensagens de
   * ação real aparecem ("salvo", "copiado", "excluído"). Escrever aqui
   * TODA vez apagava essas mensagens quase imediatamente, na primeira
   * tecla seguinte: a pessoa via "salvo" por uma fração de segundo e
   * depois só "0 cartões", sem ter mudado nada de propósito. */
}


/* --------- prévia completa "como no Anki" (estilo escolhido) --------- */

function modoPrevia() { return "anki"; }   // sempre renderiza como no Anki

function textoClozeResolvido(pai, texto, cor, mascarar) {
  const partes = texto.split(/(\{\{c\d+::[\s\S]*?\}\})/g);
  partes.forEach((p) => {
    const m = p.match(/^\{\{c\d+::([\s\S]*?)\}\}$/);
    /* (19.196.0) o texto em volta da lacuna com o <b>/<i>/<u> do Anki desenhado (o resto continua texto) */
    if (!m) { fmtNos(pai, p); return; }
    const inner = m[1].split("::");
    const ans = inner[0].trim(), dica = (inner[1] || "").trim();
    const opcoes = dica.includes("/")
      ? dica.split("/").map((s) => s.trim()).filter(Boolean) : null;

    // Lacuna COM alternativas: mostra todas as opções (como no Anki).
    // Ao revelar a resposta, a correta fica destacada e as outras apagadas.
    if (opcoes) {
      // alternativas longas ficam ilegíveis em linha: viram lista A) B) C)
      const longas = opcoes.some((o) => o.length > 24);
      const cx = document.createElement(longas ? "div" : "span");
      cx.style.cssText = longas
        ? "border:1px dashed " + cor + ";border-radius:6px;padding:5px 8px;margin:4px 0"
        : "border:1px dashed " + cor + ";border-radius:6px;padding:1px 5px;margin:0 2px;white-space:normal";
      opcoes.forEach((op, i) => {
        const so = document.createElement(longas ? "div" : "span");
        so.textContent = (longas ? letra(i) + ") " : "") + op;
        if (mascarar) so.style.color = cor;
        else if (op === ans) so.style.cssText = "color:" + cor + ";font-weight:800;text-decoration:underline";
        else so.style.cssText = "opacity:.35;text-decoration:line-through";
        cx.append(so);
        if (!longas && i < opcoes.length - 1) cx.append(document.createTextNode("  /  "));
      });
      pai.append(cx);
      return;
    }

    const b = document.createElement("b");
    b.style.color = cor;
    if (mascarar) b.textContent = dica ? "[" + dica + "]" : "[...]";
    else fmtNos(b, ans);
    pai.append(b);
  });
}

/* ===================================================================
 * BLOCO LONGO NA PRÉVIA  (v8.31)
 * Um cartão importado pode trazer um artigo inteiro na frente (2.000
 * caracteres não é raro em baralho vindo de PDF). Sem limite, ele sozinho
 * ocupa toda a área de prévia e esconde os outros cartões. Aqui o bloco
 * ganha altura máxima e um botão "mostrar tudo" — o conteúdo continua
 * inteiro no texto e no .apkg; o corte é só visual.
 * =================================================================== */
const PREV_MAX_PX = 170;
const PREV_LIMITE = 600;      // a partir daqui vale a pena cortar

function limitarAltura(el, texto, fundo) {
  if ((texto || "").length <= PREV_LIMITE) return null;
  el.style.maxHeight = PREV_MAX_PX + "px";
  el.style.overflow = "hidden";
  el.style.position = "relative";
  // véu no rodapé do bloco, deixando claro que há mais texto embaixo
  const veu = document.createElement("div");
  veu.style.cssText = "position:absolute;left:0;right:0;bottom:0;height:34px;"
    + "pointer-events:none;background:linear-gradient(to bottom,transparent," + fundo + ")";
  el.append(veu);
  const bt = document.createElement("button");
  bt.type = "button";
  bt.className = "ver-tudo";
  bt.textContent = t("show_all", { n: (texto || "").length.toLocaleString() });
  bt.onclick = (e) => {
    e.stopPropagation();
    const aberto = el.style.maxHeight === "none";
    el.style.maxHeight = aberto ? PREV_MAX_PX + "px" : "none";
    veu.style.display = aberto ? "" : "none";
    bt.textContent = t(aberto ? "show_all" : "show_less",
      { n: (texto || "").length.toLocaleString() });
  };
  return bt;
}

/* O MESMO desenho serve a duas telas com propósitos opostos.
 *
 * Na BANCADA você julga o cartão: o cabeçalho editável, o selo dizendo de
 * onde vem o título e a faixa de etiquetas são o assunto. No ESTUDO você
 * é o aluno: título de placeholder, aviso de "sai sem cabeçalho" e quatro
 * etiquetas de sessenta caracteres empurram a pergunta para o rodapé do
 * cartão — que é o único pedaço que importa ali.
 *
 * `opc.estudo` tira o que é de autoria e mantém o desenho, que é o que
 * faz a revisão em tela valer como ensaio do que vai para o Anki. */
function renderCartaoEstilizado(div, c, mostrarResposta, opc) {
  const oEst = !!(opc && opc.estudo);
  const p = PALETAS[localStorage.getItem("eac_style") || "esquema"] || PALETAS.esquema;
  // a prévia tem de mostrar o MESMO alinhamento que vai para o .apkg
  const al = ($("selAlinha") && $("selAlinha").value) === "left" ? "left" : "justify";
  const wrap = document.createElement("div");
  /* PENDURAR AGORA, nao no fim: existe um "return" no meio desta funcao,
   * para quando a resposta esta escondida. Com o append la embaixo, esse
   * return saia sem nunca prender o cartao na tela — a FRENTE tambem
   * sumia, e o cartao so aparecia depois de apertar "ver resposta".
   * Era o que fazia "ampliar" e "estudar em tela" parecerem vazios. */
  div.append(wrap);
  wrap.style.cssText = "background:" + p.fundo + ";padding:10px;border-radius:10px;color:" + p.texto + ";max-width:100%;overflow-wrap:anywhere;box-sizing:border-box";
  const sombra = "box-shadow:1px 2px 4px rgba(0,0,0,.3);";
  const proprio = (c.titulo || "").trim();
  const herda = tituloHerdado(opc);
  const geral = herda.t;
  const deckNome = proprio || geral;

  /* no estudo, cabeçalho só se ele EXISTE: um retângulo azul escrito
   * "título deste cartão" é um convite a editar, e quem está estudando
   * não está editando */
  if (p.cab && (!oEst || deckNome)) {
    const pill = document.createElement("div");
    pill.className = "card-cab-edit" + (proprio ? "" : " card-cab-inherit");
    pill.textContent = deckNome || t("card_title_placeholder");
    pill.title = t("card_title_edit");
    pill.style.cssText = "background:" + p.cab + ";color:#fff;font-weight:700;" +
      "text-align:center;padding:6px 22px;border-radius:11px;font-size:13.5px;margin-bottom:4px;" + sombra;
    // clicar no cabeçalho cria/edita o título PRÓPRIO deste cartão
    pill.onclick = () => editarTituloCartao(c);
    wrap.append(pill);
  }
  // badge deixando claro de onde vem o título deste cartão
  if (!oEst) {
    const badge = document.createElement("div");
    if (proprio) { badge.className = "card-badge-titulo card-badge-own"; badge.textContent = "● " + t("card_own_title"); }
    else if (geral) { badge.className = "card-badge-titulo card-badge-gen"; badge.textContent = "● " + t(herda.de === "topico" ? "card_using_topic" : "card_using_general", { t: geral }); }
    else { badge.className = "card-badge-titulo card-badge-none"; badge.textContent = "● " + t("card_using_general_none"); }
    wrap.append(badge);
  }
  /* as etiquetas são para ACHAR o cartão depois, não para respondê-lo:
   * três linhas delas antes da pergunta é o mesmo que esconder a
   * pergunta */
  if (p.sub && c.tags.length && !oEst) {
    const sub = document.createElement("div");
    sub.textContent = c.tags.join("  ·  ");
    sub.style.cssText = "background:" + p.sub + ";color:" + p.texto +
      ";font-style:italic;text-align:center;font-size:10.5px;padding:4px;" +
      "border-radius:" + (deckNome ? "9px 9px 0 0" : "9px") + ";" + sombra;
    wrap.append(sub);
  }

  const rot1 = document.createElement("div");
  rot1.className = "lado-rotulo"; rot1.textContent = t("lado_frente");
  rot1.style.color = p.texto;
  wrap.append(rot1);
  const frente = document.createElement("div");
  frente.style.cssText = "background:" + p.caixa + ";color:" + p.texto +
    ";padding:12px;text-align:" + al + ";font-size:13.5px;" + sombra;
  textoClozeResolvido(frente, c.front, p.destaque, !mostrarResposta);
  if (c.kind === "mc") {
    c.options.forEach((o, i) => {
      const li = document.createElement("div");
      li.append(document.createTextNode(letra(i) + ") "));
      fmtNos(li, o);
      frente.append(document.createElement("br"), li);
    });
  }
  wrap.append(frente);
  const btF = limitarAltura(frente, c.front, p.caixa);
  if (btF) wrap.append(btF);

  if (!mostrarResposta) { cartaoDesenharTex(div); return; }   // verso só quando o usuário pedir
  /* A prévia tem de mostrar a MESMA divisão do arquivo exportado; quando as
   * duas divergem, o usuário só descobre o problema depois de importar. */
  const emBlocos = (el, txt, cor) => {
    const linhas = String(txt || "").split(/<br\s*\/?>/i)
      .map((s) => s.trim()).filter(Boolean);
    const blocos = [];
    linhas.forEach((l) => {
      const itens = itensDaLista(l);
      if (itens) itens.forEach((i) => blocos.push(["item", i]));
      else blocos.push(["par", l]);
    });
    if (blocos.length < 2) { fmtNos(el, txt || ""); return; }
    blocos.forEach(([cls, txt2], i) => {
      const d = document.createElement("div");
      fmtNos(d, txt2);
      d.style.margin = "0 0 8px";
      if (i) {
        d.style.borderTop = "1px solid " + cor;
        d.style.opacity = "";
        d.style.paddingTop = "8px";
        if (cls === "par") d.style.borderTopColor = cor + "55";
      }
      el.append(d);
    });
  };

  const temVerso = c.kind === "mc" || (!CLOZE_RE.test(c.front) && c.back);
  const rot2 = document.createElement("div");
  rot2.className = "lado-rotulo"; rot2.textContent = t("lado_verso");
  rot2.style.color = p.texto;
  if (temVerso) wrap.append(rot2);
  const verso = document.createElement("div");
  const longa = (c.back || "").length > 90;
  verso.style.cssText = "background:" + p.caixa + ";padding:10px;" +
    "text-align:" + (longa ? al : "center") + ";" +
    "font-weight:" + (longa ? "600" : "700") + ";" +
    "font-size:" + (longa ? "13" : "14") + "px;color:" + p.destaque + ";" + sombra;
  if (c.kind === "mc") fmtNos(verso, "✔ " + letra(c.correct) + ") " + (c.options[c.correct] || ""));
  else if (CLOZE_RE.test(c.front)) verso.textContent = "";
  else emBlocos(verso, c.back, p.texto);
  if (temVerso) {
    wrap.append(verso);
    const btV = limitarAltura(verso, c.back, p.caixa);
    if (btV) wrap.append(btV);
  }
  if (c.more) {
    const sm = document.createElement("div");
    sm.style.cssText = "background:" + (p.sub || p.caixa) + ";color:" + p.destaque +
      ";text-align:center;padding:8px;border-radius:20px;margin-top:10px;" +
      "font-weight:700;font-size:12px;letter-spacing:.5px;" + sombra;
    sm.textContent = "✚ " + t("more_label");
    const cont = document.createElement("div");
    cont.style.cssText = "background:" + p.caixa + ";color:" + p.texto +
      ";padding:10px;text-align:" + al + ";font-size:12px;margin-top:5px;border-radius:9px;" + sombra;
    // mesmo tratamento do .apkg: um conceito por bloco, termo em destaque
    c.more.split("<br>").map((s) => s.trim()).filter(Boolean).forEach((linha) => {
      if (/^-{2,}$/.test(linha)) {
        const hr = document.createElement("hr");
        hr.style.cssText = "border:0;border-top:1px dashed " + p.texto
          + ";opacity:.4;margin:8px 0";
        cont.append(hr); return;
      }
      const it = document.createElement("div");
      it.style.margin = "0 0 7px";
      const m = linha.match(/^([^—:]{2,60})\s+—\s+([\s\S]+)$/);
      if (m) {
        const b = document.createElement("b");
        fmtNos(b, m[1].trim()); b.style.color = p.destaque;
        it.append(b, document.createTextNode(" — "));
        fmtNos(it, m[2].trim());
      } else fmtNos(it, linha);
      cont.append(it);
    });
    wrap.append(sm, cont);
    const btM = limitarAltura(cont, (c.more || "").replace(/<br>/g, " "), p.caixa);
    if (btM) wrap.append(btM);
  }
  if ((c.kind === "mc" || CLOZE_RE.test(c.front)) && c.back) {
    const just = document.createElement("div");
    just.style.cssText = "background:" + p.caixa + ";color:" + p.texto +
      ";padding:10px;text-align:" + al + ";font-size:12.5px;margin-top:6px;" +
      "border-radius:0 0 11px 11px;" + sombra;
    emBlocos(just, c.back, p.texto);
    wrap.append(just);
    const btJ = limitarAltura(just, c.back, p.caixa);
    if (btJ) wrap.append(btJ);
  }
  cartaoDesenharTex(div);
}


/* ---------------- conversão de tipo durante a edição ---------------- */

/* Mostra os três tipos como botões; o atual fica destacado. Trocar
 * converte o cartão na hora, aproveitando o texto já escrito, e reabre
 * o editor no formato novo (o texto do editor continua sendo a fonte). */
function barraTipo(div, c, r, idx, lerCampos) {
  const lbl = document.createElement("span");
  lbl.className = "mini-lbl";
  lbl.textContent = t("convert_label") + " ";
  const aj = document.createElement("button");
  aj.className = "ic-ajuda"; aj.type = "button"; aj.textContent = "?";
  aj.onclick = () => uiAlert(t("convert_hint"));
  lbl.append(aj);
  const linha = document.createElement("div");
  linha.className = "tipo-linha";
  [["basic", "type_basic", "btn-cinza"], ["cloze", "type_cloze", "btn-azul"],
   ["mc", "type_mc", "btn-roxo"]].forEach(([tipo, chaveRot, cor]) => {
    const b = document.createElement("button");
    b.className = "btn " + cor + (tipoAtual(c) === tipo ? " ativa" : "");
    b.textContent = t(chaveRot);
    b.onclick = () => converterTipo(c, r, idx, tipo, lerCampos());
    linha.append(b);
  });
  div.append(lbl, linha);
}

function tipoAtual(c) {
  if (c.kind === "mc") return "mc";
  return CLOZE_RE.test(c.front) ? "cloze" : "basic";
}

function semLacunas(txt) {
  return txt.replace(/\{\{c\d+::([\s\S]*?)\}\}/g, (m, i) => i.split("::")[0]);
}

function primeiraLacuna(txt) {
  const m = txt.match(/\{\{c\d+::([\s\S]*?)\}\}/);
  return m ? m[1].split("::")[0].trim() : "";
}

/* Conversão entre tipos: mostra em palavras simples o que vai acontecer
 * (com o antes/depois quando cabe) e só converte após confirmação. */
async function converterTipo(c, r, idx, destino, campos) {
  if (destino === tipoAtual(c)) return;
  const novo = Object.assign({}, c, campos);

  if (destino === "cloze") {
    // Múltipla escolha -> lacuna COM as alternativas embutidas:
    // {{c1::correta::op1/op2/op3}} — o aluno vê as opções na frente e,
    // ao virar, só a correta permanece (sintaxe nativa do Anki).
    if (novo.kind === "mc") {
      const ops = (novo.options || []).map((o) => (o || "").trim()).filter(Boolean);
      if (ops.length < 2) { uiAlert(t("conv_mc_need_ops")); return; }
      const certa = ops[Math.min(novo.correct || 0, ops.length - 1)];
      const lacuna = "{{c1::" + certa + "::" + ops.join(" / ") + "}}";
      const base = semLacunas(novo.front).trim();
      const frente = base.includes(certa)
        ? base.replace(certa, lacuna)
        : base.replace(/\s*[.?!]+\s*$/, "") + " " + lacuna + ".";
      if (!(await uiConfirm(t("conv_mc_to_cloze", { depois: frente })))) return;
      novo.front = frente;
      novo.back = novo.back || "";
      novo.kind = "cloze";
      delete novo.options; delete novo.correct;
      r.cards[idx] = novo;
      reescreverEditor(r.cards, r.warnings);
      reabrirEditor(idx);
      toast("toast_converted");
      return;
    }
    if (!CLOZE_RE.test(novo.front)) {
      const resp = (novo.back || "").trim();
      if (!resp) { uiAlert(t("conv_need_back")); return; }
      const antes = novo.front.trim() + "  ::  " + resp;
      const frente = novo.front.trim().replace(/\s*[.?!]+\s*$/, "") +
                     " {{c1::" + resp + "}}.";
      if (!(await uiConfirm(t("conv_to_cloze", { antes, depois: frente })))) return;
      novo.front = frente;
      novo.back = "";
    }
    novo.kind = "cloze";
    delete novo.options; delete novo.correct;

  } else if (destino === "mc") {
    const correta = novo.kind === "mc"
      ? ((novo.options || [])[novo.correct] || "")
      : ((novo.back || "").trim() || primeiraLacuna(novo.front));
    if (!correta) { uiAlert(t("conv_need_answer")); return; }
    if (!(await uiConfirm(t("conv_to_mc", { resposta: correta })))) return;
    novo.front = semLacunas(novo.front);
    novo.options = [correta, ""];
    novo.correct = 0;
    novo.back = "";
    novo.kind = "mc";

  } else {
    const explica = t(novo.kind === "mc" ? "conv_basic_from_mc" : "conv_basic_from_cloze");
    if (!(await uiConfirm(t("conv_to_basic", { explica })))) return;
    if (novo.kind === "mc") {
      novo.back = (novo.options || [])[novo.correct] || novo.back || "";
    } else if (CLOZE_RE.test(novo.front)) {
      if (!novo.back) novo.back = primeiraLacuna(novo.front);
      novo.front = semLacunas(novo.front);
    }
    novo.kind = "basic";
    delete novo.options; delete novo.correct;
  }

  r.cards[idx] = novo;
  reescreverEditor(r.cards, r.warnings);
  reabrirEditor(idx);
  toast("toast_converted");
}

/* Reabre o editor no mesmo cartão depois que o texto foi reescrito. */
function reabrirEditor(idx) {
  const novoR = parseAtual();
  editando = novoR.cards[idx] ? chave(novoR.cards[idx]) : null;
  preview();
}


/* Agrupa campos secundários num bloco recolhível — o editor cabe na tela
 * sem rolagem; o estado (aberto/fechado) fica lembrado. */
function grupoRecolhivel(div, temConteudo) {
  const cab = document.createElement("button");
  cab.type = "button";
  cab.className = "btn btn-cinza grupo-tog";
  const cont = document.createElement("div");
  const salvo = localStorage.getItem("eac_maisCampos");
  let aberto = salvo === null ? !!temConteudo : salvo === "1";
  const pintar = () => {
    cont.style.display = aberto ? "" : "none";
    cab.textContent = (aberto ? "▾  " : "▸  ") + t("more_fields");
  };
  cab.onclick = () => {
    aberto = !aberto;
    localStorage.setItem("eac_maisCampos", aberto ? "1" : "0");
    pintar();
  };
  pintar();
  div.append(cab, cont);
  return cont;
}


/* Há cartões cuja escrita difere da forma canônica? (é o que o
 * "Corrigir erros" arruma além dos ajustes estruturais) */
function precisaNormalizar(r) {
  return r.cards.some((c) => (c.raw || "").replace(/\s+/g, " ").trim()
                          !== cardToLineBase(c).replace(/\s+/g, " ").trim());
}


/* -------- trecho IGNORADO: ver / editar (vira cartão) / excluir ------ */

function cartaoIgnorado(ig, r) {
  const div = document.createElement("div");
  div.className = "card ignorado";
  const txt = document.createElement("div");
  txt.textContent = t("ignored_prefix") + t("card_line") + " " + ig.line + " — " +
                    (ig.texto || "").slice(0, 80);
  div.append(txt);
  const acoes = document.createElement("div");
  acoes.className = "ig-acoes";
  acoes.append(botaoMini("goto_error", "btn-cinza", () => irParaLinha(ig.line)));
  acoes.append(botaoMini("ignored_view", "btn-azul", () => abrirIgnorado(ig)));
  acoes.append(botaoMini("ignored_delete", "btn-cinza", () => excluirLinha(ig.line)));
  acoes.querySelector(".btn:last-child").style.background = "#b91c1c";
  div.append(acoes);
  return div;
}

/* Remove a linha do editor (e as linhas @/+ imediatamente ligadas a ela). */
function excluirLinha(n) {
  const linhas = $("editor").value.split("\n");
  if (n >= 1 && n <= linhas.length) {
    linhas.splice(n - 1, 1);
    $("editor").value = linhas.join("\n");
    preview();
    toast("toast_ignored_deleted");
  }
}

/* Abre o trecho ignorado nos MESMOS campos da criação, pré-preenchendo
 * o que der para aproveitar. Salvar substitui a linha por um cartão. */
let ignoradoAlvo = null;
function abrirIgnorado(ig) {
  ignoradoAlvo = ig;
  rotularModelos();
  $("selModelo").value = "qa";
  aplicarModelo();
  // aproveita o conteúdo: se tiver "::", separa; senão joga tudo na frente
  const partes = (ig.texto || "").split("::").map((s) => s.trim());
  $("novoFrente").value = partes[0] || "";
  $("novoVerso").value = partes[1] || "";
  $("novoMais").value = "";
  $("novoTags").value = partes[2] || "";
  $("dicaCampo").textContent = t("ignored_help");
  atualizarNovoPreview();
  abrirModal("dlgNovo");
}


/* Cria/edita o título PRÓPRIO de um cartão a partir da visualização.
 * O valor é escrito como "@ título" no texto (fonte única), então persiste
 * e o cartão deixa de herdar o título geral. */
function editarTituloCartao(cardRef) {
  const atualTit = (cardRef.titulo || "");
  uiPrompt(t("field_title"), atualTit).then((val) => {
    if (val === null) return;
    aplicarTituloCirurgico(cardRef.line, val.trim());
  });
}

/* Altera o título de UM cartão mexendo apenas nas linhas dele, sem
 * reescrever o texto inteiro. Remove um "@" existente (acima OU abaixo,
 * cobrindo textos antigos) e insere "@ Título" ACIMA da linha do cartão.
 * Depois rola até a linha e a destaca. */
function aplicarTituloCirurgico(linhaCartao, novoTitulo) {
  const linhas = $("editor").value.split("\n");
  let idx = linhaCartao - 1;                 // linha principal do cartão (0-based)
  if (idx < 0 || idx >= linhas.length) return;

  const ehArroba = (l) => l != null && l.trim().startsWith("@");
  const ehCartaoLinha = (l) => {
    if (l == null) return false;
    const s = l.trim();
    return s.length > 0 && !s.startsWith("#") && !s.startsWith("+") && !s.startsWith("@")
      && (splitLine(s).length > 1 || CLOZE_START_RE.test(s) || s.startsWith("[MC]"));
  };

  // 1) remove o título atual deste cartão
  if (ehArroba(linhas[idx - 1])) {
    linhas.splice(idx - 1, 1); idx--;         // título estava ACIMA
  } else if (ehArroba(linhas[idx + 1]) && !ehCartaoLinha(linhas[idx + 2])) {
    linhas.splice(idx + 1, 1);                // título estava ABAIXO (formato antigo)
  }

  // 2) insere o novo título ACIMA (se não for vazio)
  let linhaDestaque = idx + 1;
  if (novoTitulo) {
    linhas.splice(idx, 0, "@ " + novoTitulo);
    linhaDestaque = idx + 1;                  // nº (1-based) da linha do título
  } else {
    linhaDestaque = idx + 1;                  // sem título: destaca a própria linha do cartão
  }

  $("editor").value = linhas.join("\n");
  linhaNovaColada = linhaDestaque;            // reaproveita o brilho da colagem
  preview();
  irParaLinha(linhaDestaque);
  setTimeout(() => { linhaNovaColada = null; }, 2400);
  toast("toast_title_set");
}

/* Diálogo com UMA caixa de texto (reaproveita o modal animado). */
/* (19.209.0) A PERGUNTA QUE NÃO APARECIA. O uiModal virou <dialog> (aberto com showModal, na camada de topo), mas esta
 * função ainda o abria do jeito antigo (classList "on"): a pergunta ficava invisível — atrás de qualquer janela aberta,
 * como o painel do backup — e "Nome deste computador" (e "tempo do registro" no diário) pareciam não fazer nada.
 * Agora abre como os outros avisos (showModal, botões religados), Enter confirma (em _uiTecla) e o texto vem selecionado. */
function uiPrompt(rotulo, valorInicial) {
  return new Promise((resolve) => {
    if (_uiResolve) { const rr = _uiResolve; _uiResolve = null; rr(false); }
    const m = document.getElementById("uiModal");
    document.getElementById("uiModalMsg").textContent = rotulo;
    try { m.classList.remove("ui-modal-largo"); } catch (e) {}
    try { _uiLigarPadrao(); } catch (e) {}
    const t3 = document.getElementById("uiModalTerceiro");
    if (t3) { t3.hidden = true; t3.style.display = "none"; t3.onclick = null; }
    // injeta um input logo abaixo da mensagem
    let inp = document.getElementById("uiPromptInput");
    if (!inp) {
      inp = document.createElement("input");
      inp.id = "uiPromptInput"; inp.type = "text";
      inp.style.cssText = "width:100%;margin-top:8px;padding:8px;border-radius:8px;" +
        "border:1px solid var(--borda);background:var(--campo);color:var(--texto)";
      document.getElementById("uiModalMsg").after(inp);
    }
    inp.style.display = "";
    inp.value = valorInicial || "";
    document.getElementById("uiModalOk").textContent = "OK";
    document.getElementById("uiModalOk").className = "btn btn-verde";
    const cancel = document.getElementById("uiModalCancel");
    cancel.className = "btn btn-cinza";
    cancel.textContent = t("cancel_btn"); cancel.style.display = "";
    _uiResolve = (ok) => { inp.style.display = "none"; resolve(ok ? inp.value : null); };
    if (!m.open) m.showModal();
    setTimeout(() => { try { inp.focus(); if (inp.select) inp.select(); } catch (e) {} }, 60);
  });
}


/* Remove o BLOCO de um cartão (título @ acima + linha + explicação +)
 * do array de linhas, sem tocar nos vizinhos. */
function removerBlocoCartao(linhas, linhaCartao) {
  let idx = linhaCartao - 1;
  if (idx < 0 || idx >= linhas.length) return;
  let fim = idx;
  while (fim + 1 < linhas.length && linhas[fim + 1].trim().startsWith("+")) fim++;
  let ini = idx;
  if (ini - 1 >= 0 && linhas[ini - 1].trim().startsWith("@")) ini--;
  linhas.splice(ini, fim - ini + 1);
}

/* --------------------------- edição inline -------------------------- */

/* Faz o campo crescer conforme o usuário escreve, sempre com uma linha
 * de folga — começa compacto e nunca precisa de barra de rolagem. */
function autoCrescer(el) {
  const ajustar = () => {
    el.style.height = "auto";
    el.style.height = (el.scrollHeight + 22) + "px";   // ~1 linha de margem
  };
  el.addEventListener("input", ajustar);
  requestAnimationFrame(ajustar);
  return el;
}

const CAMPO_CLASSE = {
  field_front: "campo-frente", field_back: "campo-verso",
  field_more: "campo-mais", field_title: "campo-titulo", field_tags: "campo-tags",
};

function campoEditavel(pai, rotuloKey, hintKey, valor, multiline, opcoes) {
  opcoes = opcoes || {};
  const paiReal = pai;
  // cada campo vive num "box" com faixa colorida à esquerda e etiqueta
  const box = document.createElement("div");
  box.className = "campo-box " + (CAMPO_CLASSE[rotuloKey] || "");
  pai = box;
  const lbl = document.createElement("span");
  lbl.className = "mini-lbl";
  const pino = document.createElement("span");
  pino.className = "pino";
  lbl.append(pino, document.createTextNode(t(rotuloKey) + " "));
  const aj = document.createElement("button");
  aj.className = "ic-ajuda"; aj.type = "button"; aj.textContent = "?";
  const dica = document.createElement("div");
  // dicaVisivel: recursos menos óbvios (ex.: "Saiba mais") explicam-se sozinhos
  dica.style.cssText = "display:" + (opcoes.dicaVisivel ? "block" : "none") +
    ";font-size:11.5px;color:var(--sutil);margin-top:2px;line-height:1.35";
  dica.textContent = t(hintKey);
  aj.onclick = () => { dica.style.display = dica.style.display === "none" ? "block" : "none"; };
  lbl.append(aj);
  const campo = document.createElement(multiline ? "textarea" : "input");
  if (!multiline) campo.type = "text";
  campo.value = valor;
  if (opcoes.grande) campo.classList.add("campo-grande");
  pai.append(lbl, dica, campo);
  paiReal.append(box);
  if (multiline) autoCrescer(campo);
  return campo;
}

function botoesSalvar(div, salvar, r, idx) {
  const acoes = document.createElement("div");
  acoes.className = "acoes";
  const bS = document.createElement("button");
  bS.className = "btn btn-verde"; bS.textContent = t("save_btn");
  bS.onclick = salvar;
  const bC = document.createElement("button");
  bC.className = "btn btn-cinza"; bC.textContent = t("cancel_btn");
  bC.onclick = () => { editando = null; preview(); };
  const bX = document.createElement("button");
  bX.className = "btn"; bX.style.background = "#b91c1c"; bX.textContent = t("delete_btn");
  bX.onclick = () => {
    r.cards.splice(idx, 1);
    editando = null;
    reescreverEditor(r.cards, r.warnings);
    $("status").textContent = t("deleted_status");
    preview();
    toast("toast_deleted");
  };
  acoes.append(bS, bC, bX);
  div.append(acoes);
}

/* Lista as lacunas {{cN::...}} presentes num texto (uma entrada por N). */
function listarLacunas(txt) {
  const out = [];
  const re = /\{\{c(\d+)::([\s\S]*?)\}\}/g;
  let m;
  while ((m = re.exec(txt)) !== null) {
    if (out.some((l) => l.n === m[1])) continue;
    const inner = m[2].split("::");
    out.push({ n: m[1], ans: (inner[0] || "").trim(), hint: (inner[1] || "").trim() });
  }
  return out;
}

function montarEdicao(div, c, r, idx) {
  barraTipo(div, c, r, idx, () => ({
    front: inFrente.value.trim(), back: inVerso.value.trim(),
    more: inMais.value.trim().replace(/\n+/g, "<br>"),
    ownTags: parseTags(inTags.value), tags: parseTags(inTags.value),
    titulo: inTitulo.value.trim(),
  }));
  const inFrente = campoEditavel(div, "field_front", "hint_front", c.front, true);
  botoesLacuna(div, inFrente);          // marcar/limpar {{c1::...}} na seleção

  /* ---- Editor estruturado de lacunas: UM painel por cN ----
     Cada painel tem a resposta correta (editável) e o comportamento:
     ocultação simples OU múltipla escolha (com campos das erradas).
     Os painéis se reconstroem quando o texto da frente muda; o que o
     usuário digitou em cada painel é preservado pelo número da lacuna. */
  const estado = {};        // n -> {ans, mode, wrongs[], tocado}
  const lacWrap = document.createElement("div");
  div.append(lacWrap);
  let lacTimer = null;

  function construirPaineis() {
    lacWrap.innerHTML = "";
    const lacs = listarLacunas(inFrente.value);
    if (!lacs.length) return;
    const cab = document.createElement("span");
    cab.className = "mini-lbl";
    cab.textContent = t("edit_mc_label") + " ";
    const aj = document.createElement("button");
    aj.className = "ic-ajuda"; aj.type = "button"; aj.textContent = "?";
    aj.onclick = () => uiAlert(t("hint_mc_cloze"));
    cab.append(aj);
    lacWrap.append(cab);

    lacs.forEach((l) => {
      let st = estado[l.n];
      if (!st || !st.tocado) {
        const ops = l.hint ? l.hint.split("/").map((s) => s.trim()).filter(Boolean) : [];
        st = estado[l.n] = {
          ans: l.ans,
          mode: l.hint.includes("/") ? "mc" : "occ",
          wrongs: ops.filter((o) => o !== l.ans),
          // posição da correta PRESERVADA (antes era re-sorteada a cada
          // gravação, mudando a ordem sem o usuário pedir)
          pos: Math.max(0, ops.indexOf(l.ans)),
          tocado: st ? st.tocado : false,
        };
      }
      const box = document.createElement("div");
      box.className = "lac-box";
      const tit = document.createElement("div");
      tit.className = "titulo-lac";
      tit.textContent = t("lacuna_label", { n: l.n });
      box.append(tit);

      const lblAns = document.createElement("span");
      lblAns.className = "mini-lbl";
      lblAns.textContent = t("lacuna_answer");
      const inAns = document.createElement("input");
      inAns.type = "text"; inAns.value = st.ans;
      inAns.oninput = () => { st.ans = inAns.value; st.tocado = true; };
      box.append(lblAns, inAns);

      const lblModo = document.createElement("span");
      lblModo.className = "mini-lbl";
      lblModo.textContent = t("lacuna_mode");
      const sel = document.createElement("select");
      sel.style.cssText = "width:100%;padding:6px;border-radius:6px;margin-top:2px";
      [["occ", t("mode_occ")], ["mc", t("mode_mc")]].forEach(([v, rot]) => {
        const op = document.createElement("option");
        op.value = v; op.textContent = rot;
        sel.append(op);
      });
      sel.value = st.mode;
      box.append(lblModo, sel);

      const wrongsDiv = document.createElement("div");
      wrongsDiv.style.display = st.mode === "mc" ? "" : "none";
      for (let i = 0; i < 4; i++) {
        const inp = document.createElement("input");
        inp.type = "text"; inp.placeholder = (i + 1);
        inp.value = st.wrongs[i] || "";
        inp.oninput = () => { st.wrongs[i] = inp.value; st.tocado = true; montarPos(); };
        wrongsDiv.append(inp);
      }
      // escolha explícita de onde a resposta correta aparece — com o
      // TEXTO real das alternativas, atualizando conforme o usuário digita
      const posLbl = document.createElement("span");
      posLbl.className = "mini-lbl"; posLbl.textContent = t("lac_pos");
      const posSel = document.createElement("select");
      posSel.style.cssText = "width:100%;padding:6px;border-radius:6px;margin-top:2px";
      const ordemPrev = document.createElement("div");
      ordemPrev.className = "lac-ordem";

      const montarPos = () => {
        const wr = st.wrongs.map((w) => (w || "").trim()).filter(Boolean);
        const total = wr.length + 1;
        st.pos = Math.max(0, Math.min(st.pos || 0, total - 1));
        posSel.innerHTML = "";
        for (let i = 0; i < total; i++) {
          const op = document.createElement("option");
          op.value = i;
          op.textContent = i === 0
            ? t("lac_pos_first", { op: wr[0] || "…" })
            : t("lac_pos_after", { n: i + 1, op: wr[i - 1] || "…" });
          posSel.append(op);
        }
        posSel.value = st.pos;
        // prévia da ordem final, com a correta destacada
        const lista = wr.slice();
        lista.splice(st.pos, 0, "\u0000");
        ordemPrev.innerHTML = "";
        ordemPrev.append(document.createTextNode(t("lac_pos_preview") + " "));
        lista.forEach((o, i) => {
          if (o === "\u0000") {
            const b = document.createElement("b");
            b.textContent = (st.ans || "…");
            ordemPrev.append(b);
          } else ordemPrev.append(document.createTextNode(o));
          if (i < lista.length - 1) ordemPrev.append(document.createTextNode("  /  "));
        });
      };

      posSel.onchange = () => { st.pos = parseInt(posSel.value, 10); st.tocado = true; montarPos(); };
      const bSort = document.createElement("button");
      bSort.type = "button"; bSort.className = "btn btn-ciano";
      bSort.style.cssText = "margin-top:5px;padding:4px 9px;font-size:11px";
      bSort.textContent = t("lac_shuffle");
      bSort.onclick = () => {
        const total = st.wrongs.filter(Boolean).length + 1;
        st.pos = Math.floor(Math.random() * total);
        st.tocado = true;
        montarPos();
        toast("toast_shuffled");
      };
      wrongsDiv.append(posLbl, posSel, bSort, ordemPrev);
      montarPos();
      box.append(wrongsDiv);

      // aviso de tamanho — recalculado a cada tecla digitada na resposta
      const aviso = document.createElement("div");
      aviso.className = "lac-aviso";
      const atualizarAviso = () => {
        const n = (st.ans || "").length;
        if (st.mode !== "mc") { aviso.style.display = "none"; return; }
        aviso.style.display = "";
        if (n > 60) { aviso.className = "lac-aviso bad"; aviso.textContent = "(!) " + t("lac_long_warn", { n }); }
        else if (n > 40) { aviso.className = "lac-aviso mid"; aviso.textContent = "(!) " + t("lac_warn_mid", { n }); }
        else { aviso.className = "lac-aviso ok"; aviso.textContent = "✓ " + t("lac_ok", { n }); }
      };
      box.insertBefore(aviso, wrongsDiv);
      atualizarAviso();
      inAns.addEventListener("input", () => { st.ans = inAns.value; atualizarAviso(); montarPos(); });
      st.atualizarAviso = atualizarAviso;
      sel.onchange = () => {
        st.mode = sel.value; st.tocado = true;
        wrongsDiv.style.display = st.mode === "mc" ? "" : "none";
        if (st.atualizarAviso) st.atualizarAviso();
      };
      lacWrap.append(box);
    });
  }
  construirPaineis();
  inFrente.addEventListener("input", () => {
    clearTimeout(lacTimer);
    lacTimer = setTimeout(construirPaineis, 500);
  });

  const sec = grupoRecolhivel(div,
    c.back || c.more || c.titulo || (c.ownTags !== undefined ? c.ownTags : c.tags).length);
  const inVerso = campoEditavel(sec, "field_back", "hint_back", c.back, true);
  const inMais = campoEditavel(sec, "field_more", "hint_more",
    (c.more || "").replace(/<br>/g, "\n"), true, { dicaVisivel: true, grande: true });
  const inTitulo = campoEditavel(sec, "field_title", "hint_title", c.titulo || "", false);
  // tags PRÓPRIAS (as globais entram na exportação, não são editadas aqui)
  const inTags = campoEditavel(sec, "field_tags", "hint_tags",
    (c.ownTags !== undefined ? c.ownTags : c.tags).join(", "), false);

  botoesSalvar(div, () => {
    let front = inFrente.value.trim();
    // reescreve CADA lacuna conforme o painel correspondente
    front = front.replace(/\{\{c(\d+)::([\s\S]*?)\}\}/g, (m0, n, inner) => {
      const st = estado[n];
      if (!st) return m0;
      const ans = (st.ans || inner.split("::")[0]).trim();
      if (!ans) return m0;
      if (st.mode === "mc") {
        const wr = (st.wrongs || []).map((w) => (w || "").trim())
          .filter((w) => w && w !== ans);
        if (wr.length) {
          // insere a correta exatamente na posição escolhida pelo usuário
          const lista = wr.slice();
          const pos = Math.max(0, Math.min(st.pos || 0, lista.length));
          lista.splice(pos, 0, ans);
          return "{{c" + n + "::" + ans + "::" + lista.join(" / ") + "}}";
        }
      }
      return "{{c" + n + "::" + ans + "}}";
    });
    r.cards[idx] = Object.assign({}, c, {
      kind: CLOZE_RE.test(front) ? "cloze" : "basic",
      front, back: inVerso.value.trim(),
      ownTags: parseTags(inTags.value), tags: parseTags(inTags.value),
      more: inMais.value.trim().replace(/\n+/g, "<br>"),
      titulo: inTitulo.value.trim(),
    });
    editando = null;
    reescreverEditor(r.cards, r.warnings);
    flashLinha = 10 ** 9;   // será limitado ao último cartão <= linha
    flashLinha = r.cards[Math.min(idx, r.cards.length - 1)]
      ? r.cards[Math.min(idx, r.cards.length - 1)].line : null;
    $("status").textContent = t("edited_status");
    preview();
    toast("toast_edited");
  }, r, idx);
}

function montarEdicaoMC(div, c, r, idx) {
  barraTipo(div, c, r, idx, () => ({
    front: inFrente.value.trim(), back: inVerso.value.trim(),
    more: inMais.value.trim().replace(/\n+/g, "<br>"),
    ownTags: parseTags(inTags.value), tags: parseTags(inTags.value),
    titulo: inTitulo.value.trim(),
    options: inputs.map((i) => i.value.trim()).filter(Boolean),
    correct: (() => {
      let k = 0, achou = 0;
      inputs.forEach((inp, i) => {
        if (!inp.value.trim()) return;
        if (radios[i].checked) achou = k;
        k++;
      });
      return achou;
    })(),
  }));
  const inFrente = campoEditavel(div, "field_front", "hint_front", c.front, true);
  const lbl = document.createElement("span");
  lbl.className = "mini-lbl"; lbl.textContent = t("mc_mark_correct_inline") + " ";
  const aj = document.createElement("button");
  aj.className = "ic-ajuda"; aj.type = "button"; aj.textContent = "?";
  aj.onclick = () => uiAlert(t("hint_mc"));
  lbl.append(aj);
  div.append(lbl);

  /* Marcador ⦿ ao lado de cada alternativa: quem cria aponta a correta
     no próprio campo, sem seletor separado (evita descompasso). */
  const inputs = [];
  const radios = [];
  const grupo = "mcr" + idx + "_" + Date.now();
  const ops = c.options.slice();
  while (ops.length < 4) ops.push("");
  ops.slice(0, 5).forEach((o, i) => {
    const linha = document.createElement("div");
    linha.className = "mc-row";
    const rd = document.createElement("input");
    rd.type = "radio"; rd.name = grupo;
    rd.checked = i === (c.correct || 0);
    rd.title = t("mc_correct");
    const tx = document.createElement("input");
    tx.type = "text"; tx.value = o; tx.placeholder = letra(i);
    linha.append(rd, tx);
    div.append(linha);
    inputs.push(tx);
    radios.push(rd);
  });
  const sel = {   // compatível com o restante do código
    get value() { const i = radios.findIndex((rd) => rd.checked); return i < 0 ? 0 : i; },
  };

  const sec = grupoRecolhivel(div,
    c.back || c.more || c.titulo || (c.ownTags !== undefined ? c.ownTags : c.tags).length);
  const inVerso = campoEditavel(sec, "field_back", "hint_back", c.back, true);
  const inMais = campoEditavel(sec, "field_more", "hint_more",
    (c.more || "").replace(/<br>/g, "\n"), true, { dicaVisivel: true, grande: true });
  const inTitulo = campoEditavel(sec, "field_title", "hint_title", c.titulo || "", false);
  // tags PRÓPRIAS (as globais entram na exportação, não são editadas aqui)
  const inTags = campoEditavel(sec, "field_tags", "hint_tags",
    (c.ownTags !== undefined ? c.ownTags : c.tags).join(", "), false);

  botoesSalvar(div, () => {
    // índice da correta considerando apenas as alternativas preenchidas
    const preenchidas = [];
    let correct = 0;
    inputs.forEach((inp, i) => {
      const v = inp.value.trim();
      if (!v) return;
      if (radios[i].checked) correct = preenchidas.length;
      preenchidas.push(v);
    });
    const options = preenchidas;
    r.cards[idx] = Object.assign({}, c, {
      front: inFrente.value.trim(), options, correct,
      back: inVerso.value.trim(),
      ownTags: parseTags(inTags.value), tags: parseTags(inTags.value),
      more: inMais.value.trim().replace(/\n+/g, "<br>"),
      titulo: inTitulo.value.trim(),
    });
    editando = null;
    reescreverEditor(r.cards, r.warnings);
    $("status").textContent = t("edited_status");
    preview();
    toast("toast_edited");
  }, r, idx);
}

/* ----------------------- normalizar / analisar ---------------------- */

/* Normalizar v6.1: PROPÕE as mudanças com antes/depois e o usuário
 * marca o que quer aplicar — nada muda sem decisão explícita. */
let normPlano = [];   // [{card, canon, mudou, chk}]
let normAjuste = null;   // ajuste estrutural pendente (título grudado etc.)

/* Devolve as primeiras linhas que diferem entre dois textos — é o que
 * o usuário precisa ver para decidir, sem despejar o texto inteiro. */
function primeiraDiferenca(a, b, querAntes) {
  const la = a.split("\n"), lb = b.split("\n");
  const saida = [];
  for (let i = 0, j = 0; i < la.length && saida.length < 4; i++, j++) {
    if (la[i] !== lb[j]) {
      saida.push(querAntes ? la[i] : (lb[j] || "") + (lb[j + 1] ? "\n" + lb[j + 1] : ""));
      if (!querAntes) j++;
    }
  }
  return saida.join("\n") || (querAntes ? a.slice(0, 160) : b.slice(0, 160));
}

/* ajusteEstrutural (opcional): função que reescreve o texto inteiro
 * (ex.: separar título grudado). Entra na lista como item revisável,
 * com antes/depois, e só é aplicada se ficar marcada. */
function abrirNormalizar(ajusteEstrutural) {
  normAjuste = null;
  if (typeof ajusteEstrutural === "function") {
    const antes = $("editor").value;
    const depois = ajusteEstrutural(antes, true);   // prévia: não registra
    if (depois !== antes) normAjuste = { antes, depois, fn: ajusteEstrutural, chk: null };
  }
  const r = parseText($("editor").value, []);
  const lista = $("normLista");
  lista.innerHTML = "";
  normPlano = [];
  let mudancas = 0;

  // primeiro item: ajuste de estrutura (quando houver), com antes/depois
  if (normAjuste) {
    mudancas++;
    const div = document.createElement("div");
    div.className = "norm-item";
    const cab = document.createElement("div");
    cab.className = "cab-n";
    const chk = document.createElement("input");
    chk.type = "checkbox"; chk.checked = true;
    chk.style.cssText = "width:17px;height:17px";
    normAjuste.chk = chk;
    cab.append(chk, document.createTextNode(t("norm_struct_title")));
    const difA = document.createElement("div");
    difA.className = "antes";
    difA.textContent = primeiraDiferenca(normAjuste.antes, normAjuste.depois, true);
    const difB = document.createElement("div");
    difB.className = "depois";
    difB.textContent = primeiraDiferenca(normAjuste.antes, normAjuste.depois, false);
    div.append(cab, difA, difB);
    lista.append(div);
  }

  /* (19.141.0) O item de cada cartão compara a LINHA do cartão com a forma canônica da linha
   * (cardToLineBase) — a mesma régua do botão (precisaNormalizar). Comparava com cardToLine, que
   * acrescenta "@ título" e as linhas "+": todo cartão com título ou "Saiba mais" aparecia como
   * alterado sem estar ("mudança fantasma"). E só entra o cartão que se acha no texto: é ele que
   * será trocado NO LUGAR. */
  planoNoLugar($("editor").value).forEach((item) => {
    normPlano.push(item);
    const c = item.card;
    mudancas++;
    const div = document.createElement("div");
    div.className = "norm-item";
    const cab = document.createElement("div");
    cab.className = "cab-n";
    const chk = document.createElement("input");
    chk.type = "checkbox"; chk.checked = true;
    chk.style.cssText = "width:17px;height:17px";
    item.chk = chk;
    cab.append(chk, document.createTextNode(
      t("card_line") + " " + c.line));
    div.append(cab);
    const r1 = document.createElement("div");
    r1.className = "rot"; r1.textContent = t("norm_before");
    const antes = document.createElement("div");
    antes.className = "antes"; antes.textContent = c.raw || "";
    const r2 = document.createElement("div");
    r2.className = "rot"; r2.textContent = t("norm_after");
    const depois = document.createElement("div");
    depois.className = "depois"; depois.textContent = item.canon;
    div.append(r1, antes, r2, depois);
    lista.append(div);
  });

  normIgnorados = r.ignorados || [];
  if (!mudancas && !normIgnorados.length) {
    const ok = document.createElement("div");
    ok.style.cssText = "color:var(--sutil);font-size:13px";
    ok.textContent = t("norm_none");
    lista.append(ok);
  }
  abrirModal("dlgNormalizar");
}

let normIgnorados = [];

/* ===================================================================
 * TROCA NO LUGAR  (19.141.0)
 * O "Aplicar" por cartão remontava o texto inteiro só com os cartões (blocos.join("\n\n")): os
 * comentários "#" sumiam, as linhas não reconhecidas iam para o fim do texto e nada era guardado
 * para desfazer. Agora cada cartão troca só as SUAS linhas; o resto do texto não é tocado.
 * =================================================================== */

/* As linhas que formaram o texto de um cartão (ou de um trecho ignorado): a linha onde ele começa
 * e as de baixo que o parser juntou a ele (continuação), até uma linha em branco, um "@", um "+",
 * um "* " ou o começo do próximo trecho. Os "#" no meio ficam de fora do texto, mas dentro da faixa.
 * CONFERE antes de devolver: se as linhas não reconstroem o texto lido pelo parser, devolve null
 * e quem chamou não mexe — trocar a faixa errada apagaria conteúdo. */
function faixaDoTrecho(linhas, linha, texto, limite) {
  const ini = linha - 1;
  if (ini < 0 || ini >= linhas.length) return null;
  let fim = ini;
  for (let k = ini + 1; k < limite; k++) {
    const s = linhas[k].trim();
    if (!s || s.startsWith("@") || s.startsWith("+") || /^\*\s+\S/.test(s)) break;
    fim = k;
  }
  while (fim > ini && linhas[fim].trim().startsWith("#")) fim--;
  const usadas = linhas.slice(ini, fim + 1).filter((l) => !l.trim().startsWith("#"));
  const so = (x) => String(x || "").replace(/::/g, "").replace(/\s+/g, "");
  if (so(usadas.join(" ")) !== so(texto)) return null;
  return { ini, fim, comentarios: linhas.slice(ini + 1, fim + 1).filter((l) => l.trim().startsWith("#")) };
}

/* Onde começa o próximo trecho (cartão ou linha ignorada) depois de `ini` (índice 0). */
function limiteDosTrechos(r, nLinhas) {
  const inicios = r.cards.map((c) => c.line - 1)
    .concat((r.ignorados || []).map((i) => i.line - 1)).sort((a, b) => a - b);
  return (ini) => { const p = inicios.find((x) => x > ini); return p === undefined ? nLinhas : p; };
}

/* Os cartões cuja linha difere da forma canônica E que se acham no texto. */
function planoNoLugar(texto) {
  const r = parseText(texto, []);
  const linhas = texto.split("\n");
  const limite = limiteDosTrechos(r, linhas.length);
  const plano = [];
  r.cards.forEach((c) => {
    const canon = cardToLineBase(c);
    if ((c.raw || "").replace(/\s+/g, " ").trim() === canon.replace(/\s+/g, " ").trim()) return;
    const faixa = faixaDoTrecho(linhas, c.line, c.raw, limite(c.line - 1));
    if (!faixa) return;
    plano.push({ card: c, canon, faixa, chk: null });
  });
  return plano;
}

/* Aplica no texto as trocas aceitas: aceita(card) diz se aquele cartão vai; `comentar` põe "# "
 * na frente das linhas não reconhecidas, onde elas estão. De baixo para cima, para a troca de um
 * trecho não mexer na posição dos de cima. */
function aplicarNoLugar(texto, aceita, comentar) {
  const linhas = texto.split("\n");
  const trocas = planoNoLugar(texto).filter((it) => aceita(it.card))
    .map((it) => ({ ini: it.faixa.ini, fim: it.faixa.fim, novas: [it.canon].concat(it.faixa.comentarios) }));
  if (comentar) {
    const r = parseText(texto, []);
    const limite = limiteDosTrechos(r, linhas.length);
    (r.ignorados || []).forEach((ig) => {
      const faixa = faixaDoTrecho(linhas, ig.line, ig.texto, limite(ig.line - 1));
      if (!faixa) return;
      trocas.push({ ini: faixa.ini, fim: faixa.fim, novas: linhas.slice(faixa.ini, faixa.fim + 1)
        .map((l) => (l.trim().startsWith("#") ? l : "# " + l)) });
    });
  }
  trocas.sort((a, b) => b.ini - a.ini)
    .forEach((tr) => linhas.splice(tr.ini, tr.fim - tr.ini + 1, ...tr.novas));
  return linhas.join("\n");
}

/* Como um cartão marcado na janela é reconhecido depois do ajuste de estrutura, que pode mudar a
 * numeração das linhas: pelo texto que ele tinha. */
function chaveNorm(c) { return String(c.raw || "").replace(/\s+/g, " ").trim(); }

function aplicarNormalizacao() {
  const original = $("editor").value;
  /* (19.141.0) ESTRUTURA E CARTÕES NA MESMA VEZ. Antes, com o ajuste de estrutura marcado, só ele
   * era aplicado e a janela fechava: os cartões marcados embaixo eram descartados sem aviso.
   * Agora a estrutura vai primeiro (ela pode mudar a linha do cartão — tirar a explicação do campo
   * das etiquetas, por exemplo) e, no texto já ajustado, cada cartão que estava marcado é trocado
   * no lugar. O cartão que a estrutura já mudou não casa mais e fica como ela deixou. */
  const marcados = new Set(normPlano.filter((it) => it.chk && it.chk.checked)
    .map((it) => chaveNorm(it.card)));
  const comentar = normIgnorados.length > 0 && $("chkNormWarn").checked;
  const estrutural = !!(normAjuste && normAjuste.chk && normAjuste.chk.checked);
  /* uma versão do texto de antes, sempre — a que o ajuste estrutural guarda (corrigirComSeguranca)
   * é o mesmo texto, e o histórico não repete */
  guardarVersao("antes de normalizar", original);
  let texto = estrutural ? normAjuste.fn(original, false) : original;
  texto = aplicarNoLugar(texto, (c) => marcados.has(chaveNorm(c)), comentar);
  normAjuste = null;
  $("dlgNormalizar").close();
  if (texto === original) { preview(); return; }
  $("editor").value = texto;
  marcarDesfazer("undo_correcao", original);
  reg("NORMALIZAR", (estrutural ? "estrutura + " : "") + marcados.size + " cartão(ões)",
      original.length + " -> " + texto.length + " caracteres");
  autoSalvar();
  $("status").textContent = t("applied_status");
  preview();
  toast(estrutural ? "toast_fixed" : "toast_normalized");
}

/* --------------------------- exportação ---------------------------- */

async function validar() {
  const r = parseAtual();
  const sel = selecionados(r);
  if (!sel.length) { uiAlert(t("none_msg")); return null; }
  const rSel = Object.assign({}, r, { cards: sel });
  rSel.nSuspicious = sel.filter((c) => c.issues.length).length;
  if (rSel.nSuspicious || r.warnings.length) {
    const itens = [];
    sel.forEach((c) => c.issues.forEach((i) => itens.push("• " + t("card_line") + " " + c.line + ": " + i)));
    r.warnings.forEach((w) => itens.push("• " + w));
    const ok = await uiConfirm(t("problems_msg", { resumo: itens.slice(0, 6).join("\n") }));
    if (!ok) { $("status").textContent = t("status_cancel"); return null; }
  }
  return rSel;
}

/* TELA CHEIA DE VERDADE, a mesma para os leitores (resumo, lei seca).
 * A página inteira pede a tela ao navegador — o <dialog> não pode ("Dialog elements are invalid") — e a janela
 * modal, que está por cima, passa a ocupá-la. Sem a API (iPhone, navegador que recusa) o leitor ainda ocupa a
 * página: o CSS de cada um faz isso. DONO: só desfazemos a tela cheia que NÓS pedimos (quem já estava em F11 não
 * perde a dela) e, quando o navegador sai sozinho (Esc, F11), quem pediu é avisado para sair junto. */
let fsDono = null;            /* { nome, aoSair } */
function telaCheiaPedir(nome, aoSair) {
  const d = typeof document !== "undefined" ? document : null;
  const raiz = d && d.documentElement;
  if (!raiz || typeof raiz.requestFullscreen !== "function" || d.fullscreenElement) return false;
  try {
    const p = raiz.requestFullscreen();
    fsDono = { nome, aoSair };
    if (p && typeof p.catch === "function") p.catch(() => { if (fsDono && fsDono.nome === nome) fsDono = null; });
    return true;
  } catch (e) { fsDono = null; return false; }
}
function telaCheiaSair(nome) {
  if (!fsDono || fsDono.nome !== nome) return false;
  fsDono = null;
  const d = typeof document !== "undefined" ? document : null;
  if (d && d.fullscreenElement && typeof d.exitFullscreen === "function") {
    try { const p = d.exitFullscreen(); if (p && typeof p.catch === "function") p.catch(() => {}); } catch (e) {}
    return true;
  }
  return false;
}
function telaCheiaDe(nome) { return !!(fsDono && fsDono.nome === nome); }
function telaCheiaMudou() {
  const d = typeof document !== "undefined" ? document : null;
  if (d && !d.fullscreenElement && fsDono) {
    const x = fsDono;
    fsDono = null;
    if (typeof x.aoSair === "function") x.aoSair();
  }
}
if (typeof document !== "undefined" && document.addEventListener) document.addEventListener("fullscreenchange", telaCheiaMudou);

async function entregar(bytes, nome, mime) {
  const file = new File([bytes], nome, { type: mime });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: nome }); return; }
    catch (e) { if (e.name === "AbortError") return; }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url; a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}


/* ------------------------ modo revisão rápida ----------------------- */

let revIdx = 0, revMostra = false;

function clozeMascarado(texto, mostrar) {
  const frag = document.createElement("span");
  const partes = texto.split(/(\{\{c\d+::[\s\S]*?\}\})/g);
  partes.forEach((p) => {
    const m = p.match(/^\{\{c\d+::([\s\S]*?)\}\}$/);
    if (!m) { frag.append(document.createTextNode(p)); return; }
    const inner = m[1].split("::");            // [resposta, dica?]
    const sp = document.createElement("span");
    sp.className = mostrar ? "rev-certa" : "rev-mask";
    sp.textContent = mostrar ? inner[0] : (inner[1] ? "[ " + inner[1] + " ]" : "[...]");
    frag.append(sp);
  });
  return frag;
}

/* Alternativas embutidas numa lacuna nativa (para listar antes do flip). */
function opcoesLacuna(front) {
  const m = front.match(/\{\{c\d+::([\s\S]*?)::([\s\S]*?)\}\}/);
  if (!m || !m[2].includes("/")) return null;
  return { ans: m[1].trim(), ops: m[2].split("/").map((s) => s.trim()).filter(Boolean) };
}

function revRender() {
  const cards = ultimoResult ? selecionados(ultimoResult) : [];
  const alvo = $("revCartao");
  alvo.innerHTML = "";
  if (!cards.length) { alvo.textContent = t("review_empty"); $("revContador").textContent = ""; return; }
  revIdx = Math.max(0, Math.min(revIdx, cards.length - 1));
  const c = cards[revIdx];
  $("revContador").textContent = t("review_counter", { i: revIdx + 1, n: cards.length })
    + "  ·  " + tipoRotulo(c);

  const frente = document.createElement("div");
  frente.style.fontWeight = "700";
  frente.append(clozeMascarado(c.front, false));
  alvo.append(frente);
  // MC nativa (cloze com opções): alternativas visíveis antes do flip
  const mcx = c.kind !== "mc" ? opcoesLacuna(c.front) : null;
  if (mcx) {
    mcx.ops.forEach((o, i) => {
      const li = document.createElement("div");
      li.textContent = letra(i) + ") " + o;
      if (revMostra && o === mcx.ans) li.className = "rev-certa";
      alvo.append(li);
    });
  }
  if (c.kind === "mc") {
    c.options.forEach((o, i) => {
      const li = document.createElement("div");
      li.textContent = letra(i) + ") " + o;
      if (revMostra && i === c.correct) li.className = "rev-certa";
      alvo.append(li);
    });
  }
  if (revMostra) {
    const hr = document.createElement("hr");
    alvo.append(hr);
    if (CLOZE_RE.test(c.front)) {
      const resp = document.createElement("div");
      resp.append(clozeMascarado(c.front, true));
      alvo.append(resp);
    }
    if (c.kind === "mc") {
      const ok = document.createElement("div");
      ok.className = "rev-certa";
      ok.textContent = "✔ " + letra(c.correct) + ") " + (c.options[c.correct] || "");
      alvo.append(ok);
    }
    if (c.back) {
      const v = document.createElement("div");
      v.textContent = c.back;
      alvo.append(v);
    }
  }
}

$("btnRevMostrar").onclick = () => { revMostra = true; revRender(); };
$("btnRevProx").onclick = () => { revIdx++; revMostra = false; revRender(); };
$("btnRevPrev").onclick = () => { revIdx--; revMostra = false; revRender(); };
$("btnRevFechar").onclick = () => $("dlgRevisao").close();

/* ------------------- novo cartão guiado (modelos) ------------------- */

const MODELOS = {
  qa:    { pt: ["O que é ... ?", "Resposta direta e curta.", "tema"],
           en: ["What is ... ?", "Short, direct answer.", "topic"] },
  def:   { pt: ["Defina: TERMO", "Definição clara em uma frase.", "definicao"],
           en: ["Define: TERM", "Clear one-sentence definition.", "definition"] },
  cloze: { pt: ["A {{c1::resposta}} completa esta frase.", "Observação opcional.", "tema"],
           en: ["The {{c1::answer}} completes this sentence.", "Optional note.", "topic"] },
  law:   { pt: ["O que diz o art. X da Lei Y?", "Núcleo do artigo, resumido com suas palavras.", "lei_y"],
           en: ["What does article X of Law Y say?", "Core of the article, in your own words.", "law_y"] },
  juris: { pt: ["Tema/Súmula N (STF/STJ): qual a tese?", "Tese firmada, em linguagem direta.", "jurisprudencia"],
           en: ["Case N (Supreme Court): what is the holding?", "The holding, in plain language.", "case_law"] },
  mc:    { pt: ["Qual alternativa está correta sobre ... ?", "Explicação da resposta (opcional).", "tema"],
           en: ["Which option is correct about ... ?", "Answer explanation (optional).", "topic"] },
  mc_cloze: { pt: ["A capital da França é ___.", "", "geografia"],
              en: ["The capital of France is ___.", "", "geography"] },
};

function hashStr(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/* Embaralhamento com semente: a ordem só muda quando o usuário pede. */
let mcClozeSeed = 0;

function shuffleSeeded(arr, seed) {
  const a = arr.slice();
  let s = (seed >>> 0) || 1;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 1103515245 + 12345) >>> 0;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function aplicarModelo() {
  const chaveM = $("selModelo").value;
  const m = MODELOS[chaveM][LANG] || MODELOS[chaveM].en;
  $("novoFrente").value = m[0];
  $("novoVerso").value = m[1];
  $("novoTags").value = m[2];
  $("novoMais").value = "";
  $("mcArea").style.display = chaveM === "mc" ? "" : "none";
  $("mcClozeArea").style.display = chaveM === "mc_cloze" ? "" : "none";
  $("lacunaArea").style.display = chaveM === "cloze" ? "" : "none";
  $("lblFrente").textContent = chaveM === "mc_cloze" ? t("mc_sentence_label") : t("field_front");
  $("dicaCampo").textContent = chaveM === "mc" ? t("hint_mc")
    : (chaveM === "mc_cloze" ? t("hint_mc_cloze") : "");
  if (chaveM === "mc_cloze") {
    $("mcCerta").value = "Paris";
    $("mcErr0").value = "Lyon";
    $("mcErr1").value = LANG === "pt" ? "Marselha" : "Marseille";
    $("mcErr2").value = ""; $("mcErr3").value = "";
    mcClozeSeed = 0;
  }
  if (chaveM === "mc") { $("mcR0").checked = true; }
  atualizarNovoPreview();
}

function rotularModelos() {
  const nomes = { qa: "tpl_qa", def: "tpl_def", cloze: "tpl_cloze",
                  law: "tpl_law", juris: "tpl_juris", mc: "tpl_mc",
                  mc_cloze: "tpl_mc_cloze" };
  [...$("selModelo").options].forEach((o) => { o.textContent = t(nomes[o.value]); });
}

/* Alternativas preenchidas da lista + índice da marcada como correta. */
function lerAlternativas() {
  const preench = [];
  let correct = 0;
  for (let i = 0; i < 5; i++) {
    const v = $("mcOp" + i).value.trim();
    if (!v) continue;
    if ($("mcR" + i).checked) correct = preench.length;
    preench.push(v);
  }
  return { options: preench, correct };
}

/* Ordem das opções da MC na frase (correta + erradas, semeada). */
function opcoesCloze() {
  const certa = $("mcCerta").value.trim();
  const erradas = ["mcErr0", "mcErr1", "mcErr2", "mcErr3"]
    .map((id) => $(id).value.trim()).filter(Boolean);
  const seed = mcClozeSeed || hashStr(certa + "|" + erradas.join("|"));
  return { certa, erradas, ops: shuffleSeeded([certa].concat(erradas), seed) };
}

function montarLinhaNovo() {
  const modelo = $("selModelo").value;
  const verso = $("novoVerso").value.trim();
  const tags = parseTags($("novoTags").value);
  const mais = $("novoMais").value.trim().replace(/\n+/g, "<br>");
  const comMais = (linha) => mais ? linha + "\n+ " + mais.replace(/<br>/g, "\n+ ") : linha;

  if (modelo === "mc_cloze") {
    const frase = $("novoFrente").value;
    const { certa, ops } = opcoesCloze();
    if (!certa) return { erro: t("mc_term_missing") };
    const lacuna = "{{c1::" + certa + "::" + ops.join("/") + "}}";
    let front;
    if (frase.includes("___")) front = frase.replace("___", lacuna);
    else if (frase.includes(certa)) front = frase.replace(certa, lacuna);
    else return { erro: t("mc_term_missing") };
    const campos = [front];
    if (verso) campos.push(verso);
    else if (tags.length) campos.push("");
    if (tags.length) campos.push(tags.join(", "));
    return { linha: comMais(campos.join(" :: ")) };
  }

  if (modelo === "mc") {
    const { options, correct } = lerAlternativas();
    const card = { kind: "mc", front: $("novoFrente").value.trim(), options,
                   correct, back: verso, tags };
    return { linha: comMais(cardToLineBase(card)) };
  }

  const campos = [$("novoFrente").value.trim()];
  if (verso || !CLOZE_RE.test(campos[0])) campos.push(verso);
  if (tags.length) campos.push(tags.join(", "));
  return { linha: comMais(campos.join(" :: ")) };
}

function atualizarNovoPreview() {
  const alvo = $("novoPreview");
  alvo.innerHTML = "";
  const res = montarLinhaNovo();
  if (res.erro) {
    const e = document.createElement("div");
    e.className = "card suspeito";
    e.style.padding = "8px 11px";
    e.textContent = "(!) " + res.erro;
    alvo.append(e);
    return;
  }
  const r = parseText(res.linha, []);
  if (!r.cards.length) return;
  const div = document.createElement("div");
  div.className = "card" + (r.cards[0].issues.length ? " suspeito" : "");
  div.style.padding = "8px 11px";
  renderCorpoCartao(div, r.cards[0]);
  alvo.append(div);
}

/* Embaralhar (lista): valores trocam de campo e o rádio segue a correta. */
$("btnEmbaralhar").onclick = () => {
  const { options, correct } = lerAlternativas();
  if (options.length < 2) return;
  const corretaTxt = options[correct];
  const novaOrdem = shuffleSeeded(options, (Math.random() * 2 ** 31) | 0);
  for (let i = 0; i < 5; i++) {
    $("mcOp" + i).value = novaOrdem[i] || "";
    $("mcR" + i).checked = novaOrdem[i] === corretaTxt;
  }
  atualizarNovoPreview();
  toast("toast_shuffled");
};

/* Embaralhar (MC na frase): troca a semente da ordem das opções. */
$("btnEmbaralharCloze").onclick = () => {
  mcClozeSeed = (Math.random() * 2 ** 31) | 0;
  atualizarNovoPreview();
  toast("toast_shuffled");
};

["novoFrente", "novoVerso", "novoMais"].forEach((id) => autoCrescer($(id)));
$("btnNovoCartao").onclick = () => {
  rotularModelos(); aplicarModelo(); abrirModal("dlgNovo");
  ["novoFrente", "novoVerso", "novoMais"].forEach((id) => {
    const el = $(id); el.style.height = "auto"; el.style.height = (el.scrollHeight + 22) + "px";
  });
};
$("selModelo").onchange = aplicarModelo;
$("btnNovoFechar").onclick = () => $("dlgNovo").close();
$("btnMarcarNovo").onclick = () => { marcarLacuna($("novoFrente")); atualizarNovoPreview(); toast("toast_blank"); };
$("btnLimparNovo").onclick = () => { limparLacunas($("novoFrente")); atualizarNovoPreview(); toast("toast_blank_clear"); };
["novoFrente", "novoVerso", "novoTags", "novoMais", "mcCerta", "mcErr0", "mcErr1", "mcErr2", "mcErr3",
 "mcOp0", "mcOp1", "mcOp2", "mcOp3", "mcOp4"].forEach((id) => {
  $(id).addEventListener("input", atualizarNovoPreview);
});
for (let i = 0; i < 5; i++) $("mcR" + i).addEventListener("change", atualizarNovoPreview);

$("btnInserir").onclick = async () => {
  const modelo = $("selModelo").value;
  // Sugestão ao finalizar: correta em 1º lugar? Oferece embaralhar.
  if (modelo === "mc") {
    const { options, correct } = lerAlternativas();
    if (options.length >= 2 && correct === 0 && await uiConfirm(t("shuffle_suggest")))
      $("btnEmbaralhar").onclick();
  } else if (modelo === "mc_cloze") {
    const { certa, ops } = opcoesCloze();
    if (ops.length >= 2 && ops[0] === certa && await uiConfirm(t("shuffle_suggest")))
      $("btnEmbaralharCloze").onclick();
  }
  const res = montarLinhaNovo();
  if (res.erro) { uiAlert(res.erro); return; }
  if (ignoradoAlvo) {
    // substitui a linha ignorada pelo cartão montado
    const linhas = $("editor").value.split("\n");
    if (ignoradoAlvo.line >= 1 && ignoradoAlvo.line <= linhas.length)
      linhas[ignoradoAlvo.line - 1] = res.linha;
    $("editor").value = linhas.join("\n");
    ignoradoAlvo = null;
    $("dlgNovo").close();
    preview();
    toast("toast_ignored_saved");
    return;
  }
  const atual = $("editor").value.replace(/\s+$/, "");
  $("editor").value = (atual ? atual + "\n\n" : "") + res.linha + "\n";
  $("dlgNovo").close();
  preview();
  toast("toast_added");
};
document.querySelectorAll(".ic-ajuda[data-hint]").forEach((b) => {
  b.onclick = () => { $("dicaCampo").textContent = t(b.dataset.hint); };
});

/* Limite prático do Gemini Notebook (referência: 10.000 caracteres do
 * limite documentado de personalização; acima disso costuma falhar). */
const LIMITE_NOTEBOOK = 10000;

function mostrarTamanho(idEl, texto) {
  const el = $(idEl);
  if (!el) return;
  const n = (texto || "").length;
  const grande = n > LIMITE_NOTEBOOK;
  el.textContent = t("size_label") + " " + t(grande ? "size_warn" : "size_ok",
    { n: n.toLocaleString() });
  el.style.color = grande ? "var(--laranja)" : "var(--sutil)";
  el.style.fontWeight = grande ? "700" : "400";
}

/* -------------- prompt de IA na tela principal ---------------------- */

let promptAtivo = "prompt_full";

/* Os três prompts são EDITÁVEIS. Se houver versão salva do usuário,
 * ela é carregada; "Restaurar" volta ao texto original do app. */
function chaveSalva(tipo) { return "eac_prompt_" + tipo; }

/* A DISCIPLINA/TÓPICO QUE O PROMPT DO CADERNO CITA.
 * Preferência: veio de um tópico de verdade (genOrigem, quando o prompt
 * nasceu de "gerar cartões" numa tela de material — ver abrirGerar) —
 * senão, o Título geral que a Bancada já tem na tela, a mesma pista que
 * o usuário já usa para nomear a manchete do cartão e o subbaralho do
 * .apkg (ver apkgAgruparDecks, em anki.js). Sem os dois, um placeholder
 * que aponta para o campo a preencher, em vez de citar "undefined". */
function topicoDoPrompt() {
  if (typeof genOrigem !== "undefined" && genOrigem) {
    const j = [genOrigem.disciplina, genOrigem.topico].filter(Boolean).join(" — ");
    if (j) return j;
  }
  return tituloGeral() || t("prompt_topico_vazio");
}

function mostrarPrompt(tipo) {
  promptAtivo = tipo;
  const salvo = localStorage.getItem(chaveSalva(tipo));
  $("promptTexto").value = salvo || (tipo === "prompt_notebooklm"
    ? t(tipo, { topico: topicoDoPrompt() }) : t(tipo));
  $("promptDica").textContent = t("prompt_edit_hint")
    + (salvo ? "  (" + t("prompt_saved_badge") + ")" : "");
  $("btnPromptRestaurar").style.display = salvo ? "" : "none";
  $("btnTabFull").classList.toggle("ativa", tipo === "prompt_full");
  $("btnTabMini").classList.toggle("ativa", tipo === "prompt_mini");
  if ($("btnTabNotebook")) {
    $("btnTabNotebook").classList.toggle("ativa", tipo === "prompt_notebooklm");
  }
  mostrarTamanho("promptTam", $("promptTexto").value);
}

$("btnPromptIA").onclick = () => { mostrarPrompt(promptAtivo); abrirModal("dlgPrompt"); };
$("btnTabFull").onclick = () => mostrarPrompt("prompt_full");
$("btnTabMini").onclick = () => mostrarPrompt("prompt_mini");
if ($("btnTabNotebook")) {
  $("btnTabNotebook").onclick = () => mostrarPrompt("prompt_notebooklm");
}
$("btnPromptSalvar").onclick = () => {
  localStorage.setItem(chaveSalva(promptAtivo), $("promptTexto").value);
  mostrarPrompt(promptAtivo);
  toast("toast_saved");
};
$("btnPromptRestaurar").onclick = () => {
  localStorage.removeItem(chaveSalva(promptAtivo));
  mostrarPrompt(promptAtivo);
  toast("toast_restored");
};
$("btnPromptFechar").onclick = () => $("dlgPrompt").close();
$("promptTexto").addEventListener("input", () => mostrarTamanho("promptTam", $("promptTexto").value));
$("genTexto").addEventListener("input", () => mostrarTamanho("genTam", $("genTexto").value));
$("btnPromptCopiar").onclick = async () => {
  await navigator.clipboard.writeText($("promptTexto").value);
  toast("toast_copied");
  $("status").textContent = t("prompt_copied_status");
};


/* ------------------- colar mais texto / desfazer -------------------- */

/* (19.280.0) ACRESCENTAR TEXTO AO FIM DA BANCADA — o verbo que antes só existia dentro do clique em "Colar mais".
 * Sai daqui para que a tela E o comando cartoes.anexar (comandos.js) façam exatamente a mesma coisa: junta com uma linha
 * em branco, guarda o que havia para o "Desfazer colagem", registra, redesenha a prévia e salva. Devolve
 * { linha, inicio, fim }: a linha onde o texto novo começa e o trecho dele no editor (para quem quiser selecionar). */
function bancadaAnexar(novo) {
  const ed = $("editor");
  const limpo = String(novo || "").replace(/^\s+/, "");
  colagemAnterior = { texto: ed.value };
  const tinha = ed.value.replace(/\s+$/, "");
  const juntado = tinha ? tinha + "\n\n" + limpo : limpo;
  ed.value = juntado;
  const linha = tinha ? tinha.split("\n").length + 2 : 1;
  $("btnDesfazerColagem").disabled = false;
  reg("COLAR-EDITOR", "texto colado no editor", colagemAnterior.texto.length + " -> " + ed.value.length + " caracteres");
  preview();
  autoSalvar();
  return { linha, inicio: juntado.length - limpo.length, fim: juntado.length };
}

async function colarMaisTexto() {
  let novo = "";
  try { novo = await navigator.clipboard.readText(); }
  catch (e) { uiAlert(t("paste_denied")); return; }
  if (!novo || !novo.trim()) { uiAlert(t("paste_empty")); return; }
  const r = bancadaAnexar(novo);
  linhaNovaColada = r.linha;
  irParaLinha(linhaNovaColada);
  $("editor").setSelectionRange(r.inicio, r.inicio);
  toast("toast_pasted");
  setTimeout(() => { linhaNovaColada = null; }, 2400);
  if (typeof genPendente !== "undefined" && genPendente) { genPendente = false; if (typeof pintarAvisoGeracaoPendente === "function") pintarAvisoGeracaoPendente(); }
}

/* UM "DESFAZER" PARA TODA AÇÃO QUE TROCA O TEXTO DE UMA VEZ  (19.141.0)
 * O botão sempre desfez também recorte e exclusão, mas se chamava "Desfazer última colagem" — e a
 * correção da janela "Normalizar" nem passava por ele. Agora quem troca o texto diz O QUE fez
 * (o rótulo), e o botão se chama pelo que vai desfazer. Quem só grava { texto } (as colagens) fica
 * com o nome de sempre. */
function marcarDesfazer(rotulo, texto) {
  colagemAnterior = { texto: texto === undefined ? $("editor").value : texto, rotulo: rotulo || "undo_paste" };
  $("btnDesfazerColagem").disabled = false;
  pintarDesfazer();
}
function pintarDesfazer() {
  const b = $("btnDesfazerColagem");
  if (!b) return;
  const k = (colagemAnterior && colagemAnterior.rotulo) || "undo_paste";
  b.setAttribute("data-i18n", k);
  if (b.dataset) b.dataset.i18n = k;
  b.textContent = t(k);
}

function desfazerColagem() {
  if (!colagemAnterior) return;
  const rotulo = colagemAnterior.rotulo || "undo_paste";
  $("editor").value = colagemAnterior.texto;
  colagemAnterior = null;
  linhaNovaColada = null;
  $("btnDesfazerColagem").disabled = true;
  autoSalvar();
  preview();
  toast(rotulo === "undo_paste" ? "toast_paste_undone" : "toast_desfeito");
}

$("btnColarMais").onclick = colarMaisTexto;
$("btnDesfazerColagem").onclick = desfazerColagem;
attachTip($("btnColarMais"), "paste_more");
attachTip($("btnDesfazerColagem"), "undo_tip");


/* ---------------- Importar arquivo (gaveta retrátil) ---------------- */

/* Desktop (pywebview) expõe window.pywebview.api — inclusive quando a
 * interface é carregada do SITE (o pywebview injeta a ponte em qualquer
 * página). Então o MarkItDown funciona mesmo mostrando a versão da web. */
function ehDesktop() { return !!(window.pywebview && window.pywebview.api); }

let ultimosImportados = null;   // [{nome, tamIn, tamOut, texto}] do último import

function toggleGaveta(forcar) {
  const corpo = $("gavetaImportar");
  const aberto = forcar !== undefined ? forcar : corpo.hidden;
  corpo.hidden = !aberto;
  $("alcaImportar").setAttribute("aria-expanded", aberto ? "true" : "false");
  localStorage.setItem("eac_gaveta", aberto ? "1" : "0");
}
$("alcaImportar").onclick = () => toggleGaveta();

function configurarImportar() {
  const desktop = ehDesktop();
  /* (19.136.0) a importação mora em Configurações e só aparece no app de computador: no navegador ela nunca funcionou */
  if ($("cfgImportar")) $("cfgImportar").hidden = !desktop;
  $("alcaImportar").classList.toggle("desktop-ok", desktop);
  $("importAviso").textContent = desktop ? "" : t("import_notice");
  $("importAviso").style.display = desktop ? "none" : "";
}

/* Barra de progresso da conversão (arquivo a arquivo). */
function progresso(i, n, nome) {
  const box = $("importProgresso");
  if (i === null) { box.style.display = "none"; return; }
  box.style.display = "";
  $("importProgTxt").textContent = t("import_progress", { i, n, nome });
  $("importProgFill").style.width = Math.round((i / n) * 100) + "%";
}

$("btnImportar").onclick = async () => {
  if (!ehDesktop()) { uiAlert(t("import_notice")); return; }
  let caminhos = [];
  try { caminhos = await window.pywebview.api.escolher_arquivos(); }
  catch (e) { uiAlert(t("import_error") + "\n\n" + e); return; }
  if (!caminhos || !caminhos.length) return;

  const resultados = [];
  for (let i = 0; i < caminhos.length; i++) {
    const nome = caminhos[i].split(/[\\/]/).pop();
    progresso(i, caminhos.length, nome);       // barra 0→100%, arquivo por arquivo
    try {
      const r = await window.pywebview.api.converter_um(caminhos[i]);
      resultados.push(r && r.erro ? { nome, erro: r.erro } : r);
    } catch (e) { resultados.push({ nome, erro: String(e) }); }
  }
  progresso(caminhos.length, caminhos.length, "");
  setTimeout(() => progresso(null), 300);
  ultimosImportados = (ultimosImportados || []).concat(resultados);   // soma, não apaga
  $("btnImportarReabrir").style.display = "";
  abrirImportResultado(ultimosImportados);
};

$("btnImportarReabrir").onclick = () => {
  if (ultimosImportados) abrirImportResultado(ultimosImportados);
};

/* Janela de prompt editável para gerar cartões a partir de um texto.
 * Usa os prompts de geração já existentes (completo / curto Gemini). */
let genTipo = "prompt_full";
let genTextoBase = "";
function montarGen() {
  const p = t(genTipo, {
    frentes: (genOrigem && typeof pcFrentesDoTopico === "function")
      ? pcFrentesDoTopico(genOrigem.disciplina, genOrigem.topico) : [],
  }).replace("[cole aqui o material de estudo]", genTextoBase)
    .replace("[paste your study material here]", genTextoBase);
  $("genTexto").value = p;
  $("btnGenFull").classList.toggle("ativa", genTipo === "prompt_full");
  $("btnGenShort").classList.toggle("ativa", genTipo === "prompt_mini");
  mostrarTamanho("genTam", $("genTexto").value);
  $("genDone").textContent = "";
}
/* A origem viaja junto: quando o prompt nasce de um tópico do edital, o
 * prompt do caderno NotebookLM (topicoDoPrompt, mais acima) cita esse
 * assunto, e o aviso de "cole aqui" nomeia o tópico certo. */
let genOrigem = null;

/* SE HÁ UM PROMPT COPIADO ESPERANDO A RESPOSTA DA IA VOLTAR.
 * Liga ao abrir dlgGerar, desliga assim que ALGUMA colagem acontece na
 * Bancada (colarMaisTexto) — o convite é para o PRÓXIMO gesto, não para
 * ficar piscando depois dele. */
let genPendente = false;

function abrirGerar(texto, origem) {
  genTextoBase = texto || "";
  genOrigem = origem || null;
  genTipo = "prompt_full";
  genPendente = true;
  montarGen();
  abrirModal("dlgGerar");
}

/* O AVISO "COLE AQUI" NA BANCADA DE VERDADE.
 *
 * ANTES: a resposta da IA era colada de volta na MESMA caixinha do
 * prompt (#genTexto) e gravada dali — sem pré-visualização, sem legenda
 * de cores, sem aviso de cartão mal formado. Os cartões que voltavam por
 * esse caminho saíam mais simples do que os feitos na Bancada, e não por
 * causa do prompt (é o MESMO texto, "prompt_full"/"prompt_mini" — ver
 * montarGen) — era a falta do filtro que só a Bancada de verdade tem.
 *
 * AGORA: fechar dlgGerar leva para a Bancada, e a resposta entra por
 * colarMaisTexto() — a MESMA função de "Colar mais texto", que já
 * ACRESCENTA ao que estiver no editor (nunca substitui) com uma linha em
 * branco de separação. Nenhum trabalho em andamento na Bancada é
 * perdido: a resposta da IA só se soma a ele. Salvar no material
 * continua sendo o botão "Salvar no material de estudo" que a Bancada já
 * tem (cmAbrir/dlgCartaoMat) — ele já classifica por disciplina/tópico
 * sozinho, inclusive quando um lote mistura vários assuntos, o que este
 * fluxo nunca soube fazer. */
function pintarAvisoGeracaoPendente() {
  const el = $("genAviso");
  if (el) {
    el.hidden = !genPendente;
    if (genPendente) {
      el.textContent = genOrigem
        ? t("gen_aviso_colar_topico", { t: genOrigem.topico })
        : t("gen_aviso_colar");
    }
  }
  if ($("btnColarMais")) $("btnColarMais").classList.toggle("pulsa", genPendente);
}

$("btnGenFull").onclick = () => { genTipo = "prompt_full"; montarGen(); };
$("btnGenShort").onclick = () => { genTipo = "prompt_mini"; montarGen(); };
$("btnGenFechar").onclick = () => {
  $("dlgGerar").close();
  if (typeof modoAtual !== "undefined" && modoAtual !== "cartoes") trocarModo("cartoes");
  pintarAvisoGeracaoPendente();
};
$("btnGenCopiar").onclick = async () => {
  try { await navigator.clipboard.writeText($("genTexto").value);
    $("genDone").textContent = t("gen_copied"); toast("toast_import_gen"); }
  catch (e) { uiAlert(t("paste_denied")); }
};
attachTip($("btnImportar"), "tip_import_choose");

/* ---------- Importar baralho do Anki (.apkg) — web e desktop ---------- */
$("btnApkgImport").onclick = () => $("apkgFile").click();
attachTip($("btnApkgImport"), "tip_apkg_import");
$("apkgFile").onchange = async (ev) => {
  const arq = ev.target.files && ev.target.files[0];
  ev.target.value = "";                    // permite reimportar o mesmo arquivo
  if (!arq) return;
  toast("apkg_reading");
  let r;
  try { r = await lerApkg(await arq.arrayBuffer()); }
  catch (e) {
    const msg = String(e && e.message || e);
    if (msg.indexOf("ZSTD") >= 0 || msg.indexOf("SO_AVISO") >= 0) uiAlert(t("apkg_zstd"));
    else uiAlert(t("apkg_error") + "\n\n" + msg);
    return;
  }
  if (!r.cards.length) { uiAlert(t("apkg_none")); return; }
  const deck = r.deck || arq.name.replace(/\.apkg$/i, "");
  if (!(await uiConfirm(t("apkg_confirm", { n: r.cards.length, deck })))) return;

  // acrescenta ao final do texto (nada é apagado) e destaca o início
  colagemAnterior = { texto: $("editor").value };
  const novo = r.cards.map(cardToLine).join("\n\n");
  const base = $("editor").value.replace(/\s+$/, "");
  $("editor").value = (base ? base + "\n\n" : "") + novo + "\n";
  linhaNovaColada = base ? base.split("\n").length + 2 : 1;
  $("btnDesfazerColagem").disabled = false;
  try { if (deck && !(localStorage.getItem("eac_deck") || "").trim()) localStorage.setItem("eac_deck", deck); } catch (e) {}
  autoSalvar();
  preview();
  irParaLinha(linhaNovaColada);
  setTimeout(() => { linhaNovaColada = null; }, 2400);
  toast(t("apkg_done", { n: r.cards.length, deck }));
};
attachTip($("btnImportarReabrir"), "tip_import_reopen");

function baixarArquivo(conteudo, nome, mime) {
  const blob = new Blob([conteudo], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function nomeBase(nome) { return (nome || "documento").replace(/\.[^.]+$/, ""); }

/* Painel de resultado: cada arquivo isolado num bloco próprio, com sua
 * prévia editável e botões de copiar/salvar; + ações globais no rodapé. */
function abrirImportResultado(lista) {
  const box = $("importLista");
  box.innerHTML = "";
  lista.forEach((r, idx) => {
    const arq = document.createElement("div");
    arq.className = "imp-arq";
    const cab = document.createElement("div");
    cab.className = "imp-cab";
    const nome = document.createElement("span");
    nome.className = "imp-nome"; nome.textContent = "📄 " + (r.nome || "arquivo");
    const tam = document.createElement("span");
    tam.className = "imp-tam";
    tam.textContent = r.erro ? "erro" : t("import_size", { ina: r.tamIn || "", out: r.tamOut || "" });
    cab.append(nome, tam);
    arq.append(cab);
    const corpo = document.createElement("div");
    corpo.className = "imp-corpo";
    const rot = document.createElement("div");
    rot.style.cssText = "font-size:11px;color:var(--sutil);margin-bottom:3px";
    rot.textContent = r.nome || "";
    if (!r.erro) corpo.append(rot);
    if (r.erro) {
      const e = document.createElement("div");
      e.className = "issue"; e.textContent = "(!) " + t("import_error") + " " + r.erro;
      corpo.append(e);
    } else {
      const ta = document.createElement("textarea");
      ta.value = r.texto || "";
      r._el = ta;
      const acoes = document.createElement("div");
      acoes.className = "imp-acoes";
      const bC = document.createElement("button");
      bC.className = "btn btn-cinza"; bC.textContent = t("import_file_copy");
      bC.onclick = async () => { try { await navigator.clipboard.writeText(ta.value); toast("toast_copied_txt"); } catch (e) { uiAlert(t("paste_denied")); } };
      attachTip(bC, "tip_import_copy");
      const bM = document.createElement("button");
      bM.className = "btn btn-cinza"; bM.textContent = t("import_file_md");
      bM.onclick = () => { baixarArquivo(ta.value, nomeBase(r.nome) + ".md", "text/markdown"); toast("toast_saved_md"); };
      attachTip(bM, "tip_import_md");
      const bT = document.createElement("button");
      bT.className = "btn btn-cinza"; bT.textContent = t("import_file_txt");
      bT.onclick = () => { baixarArquivo(ta.value, nomeBase(r.nome) + ".txt", "text/plain"); toast("toast_saved_txt"); };
      attachTip(bT, "tip_import_txt");
      const bG = document.createElement("button");
      bG.className = "btn btn-azul"; bG.textContent = t("import_gen");
      bG.onclick = () => abrirGerar(ta.value);          // gerar cartões DESTE arquivo
      attachTip(bG, "tip_import_gen");
      acoes.append(bC, bM, bT, bG);
      corpo.append(ta, acoes);
    }
    arq.append(corpo);
    box.append(arq);
  });
  abrirModal("dlgImportar");
}

/* junta o texto de todos os arquivos válidos. */
function textoTodosImportados() {
  return (ultimosImportados || [])
    .filter((r) => !r.erro)
    .map((r) => "# " + (r.nome || "") + "\n" + (r._el ? r._el.value : r.texto || ""))
    .join("\n\n");
}

$("btnImpCopiarTudo").onclick = async () => {
  try { await navigator.clipboard.writeText(textoTodosImportados()); toast("toast_copied_txt"); }
  catch (e) { uiAlert(t("paste_denied")); }
};
$("btnImpGerarTudo").onclick = () => abrirGerar(textoTodosImportados());
$("btnImpLimpar").onclick = () => {
  ultimosImportados = null;
  $("btnImportarReabrir").style.display = "none";
  $("dlgImportar").close();
};
$("btnImpFechar").onclick = () => $("dlgImportar").close();
attachTip($("btnImpCopiarTudo"), "tip_import_copy_all");
attachTip($("btnImpGerarTudo"), "tip_import_gen_all");
attachTip($("btnImpLimpar"), "tip_import_clear");

// estado inicial: no desktop abre (recurso principal); no navegador fica fechada
configurarImportar();
const gavetaSalva = localStorage.getItem("eac_gaveta");
toggleGaveta(gavetaSalva !== null ? gavetaSalva === "1" : ehDesktop());
window.addEventListener("pywebviewready", () => {
  configurarImportar();
  if (localStorage.getItem("eac_gaveta") === null) toggleGaveta(true);
});


/* Dicas de funcionamento — cobertura completa dos botões visíveis. */
[["btnSelecionarTudo","select_all"],["btnCopiarTudo","copy_all"],["btnApagarTudo","clear_all"],
 ["btnColarMais","paste_more"],["btnDesfazerColagem","undo_tip"],["btnNovoCartao","tip_new"],
 ["btnMCRapido","tip_mc"],["btnPromptIA","tip_prompt"],["btnApkgImport","tip_apkg_import"],
 ["btnNormalizar","normalize_tooltip"],
 ["btnTxt","export_txt_tooltip"],["btnApkg","export_apkg_tooltip"],
 ["chkDestaque","tip_highlight"],["selTema","tip_theme"],["corLetra","tip_textcolor"],
 ["btnCorReset","textcolor_reset"],["selIdioma","tip_lang"],["chk2col","tip_two_cols"],
 ["tituloGeral","gen_title_note"],["selEstiloPainel","style_hint"],
 ["selAlinha","align_hint"]
].forEach(([id, chave]) => { const el = $(id); if (el) attachTip(el, chave); });

/* ----------------------------- eventos ----------------------------- */

$("selIdioma").value = LANG;
$("selIdioma").onchange = () => {
  const exemploAntigo = t("example").trim();
  setLanguage($("selIdioma").value);
  if ($("editor").value.trim() === exemploAntigo) $("editor").value = t("example");
  aplicarTextos(); preview();
};
$("editor").oninput = () => {
  flashLinha = $("editor").value.slice(0, $("editor").selectionStart).split("\n").length;
  renderDestaque();
  agendarPreview();
  autoSalvar();
};
$("editor").onscroll = () => {
  const y = $("editor").scrollTop, x = $("editor").scrollLeft;
  $("editorHl").scrollTop = y; $("editorHl").scrollLeft = x;
  $("editorNums").scrollTop = y;
};
$("btnNormalizar").onclick = () => abrirNormalizar(
  correcaoPendente
    ? ((txt, simular) => corrigirComSeguranca(correcaoPendente, txt, simular))
    : null);
$("btnSelecionarTudo").onclick = () => {
  $("editor").focus();
  $("editor").select();
  toast("toast_selected");
};
$("btnApagarTudo").onclick = async () => {
  if (!$("editor").value.trim()) return;
  if (!(await uiConfirm(t("clear_confirm")))) return;
  guardarVersao("antes de apagar tudo");
  reg("APAGAR", "editor apagado pelo botão",
      $("editor").value.length + " caracteres");
  $("editor").value = "";
  textoAnterior = "";
  respostasFechadas.clear();
  localStorage.removeItem("eac_texto");
  if (typeof bancVigiaGravou === "function") { try { bancVigiaGravou(""); } catch (e) {} }
  /* APAGAR TUDO É COMEÇAR DE NOVO — a origem de uma geração anterior (e o
   * convite a colar a resposta dela) não podem sobreviver a essa decisão
   * e rotular um lote seguinte, sem relação nenhuma, com um tópico velho. */
  if (typeof genOrigem !== "undefined") genOrigem = null;
  if (typeof genPendente !== "undefined") genPendente = false;
  if (typeof pintarAvisoGeracaoPendente === "function") pintarAvisoGeracaoPendente();
  preview();
  toast("toast_cleared");
};
$("btnCopiarTudo").onclick = async () => {
  await navigator.clipboard.writeText($("editor").value);
  toast("toast_copied_all");
};
/* Destaque colorido opcional: sem ele o texto fica em cor única e a
 * seleção/cópia fica perfeitamente visível em qualquer navegador. */
function aplicarDestaque(ligado) {
  document.querySelector(".editor-wrap").classList.toggle("sem-destaque", !ligado);
  const leg = $("hlLegenda");
  if (leg) leg.style.display = ligado ? "" : "none";
  localStorage.setItem("eac_destaque", ligado ? "1" : "0");
  if (ligado) renderDestaque();
}
$("chkDestaque").checked = localStorage.getItem("eac_destaque") !== "0";
$("btnAmpliar").onclick = () => aplicarAmpliar(!bancadaAmpla);
aplicarAmpliar(localStorage.getItem("eac_ampliar") === "1");
attachTip($("btnAmpliar"), "tip_ampliar");
aplicarDestaque($("chkDestaque").checked);
$("chkDestaque").onchange = () => aplicarDestaque($("chkDestaque").checked);
attachTip($("chkDestaque"), "tip_highlight");
attachTip($("btnCopiarTudo"), "copy_all");
attachTip($("btnSelecionarTudo"), "select_all");
attachTip($("btnApagarTudo"), "clear_all");
attachTip($("btnNormalizar"), () => $("btnNormalizar").disabled
  ? t("tip_normalize_off") : t("normalize_tooltip"));
$("btnNormAplicar").onclick = aplicarNormalizacao;
$("btnNormFechar").onclick = () => $("dlgNormalizar").close();
const temaSalvo = localStorage.getItem("eac_theme") || "auto";
aplicarTema(temaSalvo);
$("selTema").value = temaSalvo;
$("selTema").onchange = () => { aplicarTema($("selTema").value); toast("toast_theme"); };

const corSalva = localStorage.getItem("eac_cor") || "";
if (corSalva) { aplicarCorLetra(corSalva); $("corLetra").value = corSalva; }
else {
  // mostra no seletor a cor atual do tema, para o usuário partir dela
  $("corLetra").value = getComputedStyle(document.documentElement)
    .getPropertyValue("--texto").trim() || "#000000";
}
$("corLetra").oninput = () => {
  localStorage.setItem("eac_cor", $("corLetra").value);
  aplicarCorLetra($("corLetra").value);
};
$("corLetra").onchange = () => toast("toast_textcolor");
$("btnCorReset").onclick = () => {
  localStorage.removeItem("eac_cor");
  aplicarCorLetra("");
  $("corLetra").value = getComputedStyle(document.documentElement)
    .getPropertyValue("--texto").trim() || "#000000";
  toast("toast_textcolor_reset");
};
attachTip($("corLetra"), "tip_textcolor");
attachTip($("btnCorReset"), "textcolor_reset");
function rotularPrevia() {}   // seletor de modo removido: sempre "como no Anki"
/* Duas colunas: só faz efeito em telas largas (o CSS/grid cuida disso).
   O estado fica salvo; o contador do resumo mostra o total normalmente. */
function aplicar2col() {
  const ligado = $("chk2col").checked;
  $("cartoes").classList.toggle("duas", ligado && matchMedia("(min-width:760px)").matches);
  localStorage.setItem("eac_2col", ligado ? "1" : "0");
}
$("chk2col").checked = localStorage.getItem("eac_2col") === "1";
$("chk2col").onchange = () => { aplicar2col(); preview(); };
matchMedia("(min-width:760px)").addEventListener("change", aplicar2col);
attachTip($("chk2col"), "tip_two_cols");
attachTip($("selTema"), "tip_theme");
$("btnMCRapido").onclick = () => {
  rotularModelos();
  $("selModelo").value = "mc_cloze";
  aplicarModelo();
  abrirModal("dlgNovo");
};
/* Paletas dos estilos (apenas para o mini-preview dentro do diálogo). */
const PALETAS = {
  classic: { fundo: "#fdfdfd", texto: "#1a1a2e", cab: null, caixa: "#fdfdfd", destaque: "#0b6bcb", sub: null },
  esquema: { fundo: "#f2f3f6", texto: "#26344f", cab: "#26344f", caixa: "#ffffff", destaque: "#4eaed9", sub: "#d9d9d9" },
  dark:    { fundo: "#14161b", texto: "#e9ebf0", cab: "#3350a5", caixa: "#1f232b", destaque: "#7cc4ff", sub: "#2a2e37" },
  paper:   { fundo: "#f4ecd8", texto: "#3b2f1d", cab: "#8b5e34", caixa: "#fffaf0", destaque: "#b45309", sub: "#e7dcc3" },
};

/* previewEstilo/atualizarAvisoTopo desenham em QUALQUER conjunto de elementos: quem chama passa o objeto de ids
 * (estilo, box, hint, aviso, avTit, avTxt, avDemoLbl, avDemo, avTags). Hoje o único dono é o painel
 * "Montar pacote" da Biblioteca (GER_EXP_ALVO_ESTILO, em docs/gerenciador.js). */

function rotularEstilos() {
  const nomes = { classic: "style_classic", esquema: "style_esquema",
                  dark: "style_dark", paper: "style_paper" };
  [...$("selEstiloPainel").options].forEach((o) => { o.textContent = t(nomes[o.value]); });
  if ($("gerExpEstilo")) [...$("gerExpEstilo").options].forEach((o) => { o.textContent = t(nomes[o.value]); });
  [...$("selAlinha").options].forEach((o) => { o.textContent = t("align_" + o.value); });
}

/* Mostra, em tempo real, o cabeçalho que será IMPRESSO em cada cartão:
 * a última parte do nome do baralho vira o título no topo. `al`: o objeto de ids (ver acima). */
function atualizarAvisoTopo(al) {
  const estilo = $(al.estilo).value;
  const p = PALETAS[estilo] || PALETAS.esquema;
  const titulo = tituloCartao();
  const box = $(al.aviso);

  if (!p.cab) {   // estilo Clássico: não imprime cabeçalho
    $(al.avTit).textContent = "";
    $(al.avTxt).textContent = t("header_no_style");
    $(al.avDemoLbl).textContent = "";
    $(al.avDemo).innerHTML = "";
    $(al.avTags).textContent = "";
    box.style.borderColor = "var(--borda)";
    box.style.background = "transparent";
    return;
  }

  box.style.borderColor = "var(--laranja-borda)";
  box.style.background = "var(--laranja-claro)";
  $(al.avTit).textContent = t("header_warn_title");
  $(al.avTxt).textContent = t("header_warn_text");
  $(al.avDemoLbl).textContent = t("header_demo_label");

  const demo = $(al.avDemo);
  demo.innerHTML = "";
  demo.style.cssText = "background:" + p.fundo + ";padding:8px;border-radius:8px";
  const pill = document.createElement("div");
  pill.textContent = titulo || t("header_empty");
  if (!titulo) pill.style.opacity = ".55";
  pill.style.cssText = "background:" + p.cab + ";color:#fff;font-weight:700;" +
    "text-align:center;padding:6px;border-radius:10px;font-size:13px;" +
    "box-shadow:1px 2px 3px rgba(0,0,0,.3);word-break:break-word";
  demo.append(pill);
  if (p.sub) {
    const sub = document.createElement("div");
    sub.textContent = "tags";
    sub.style.cssText = "background:" + p.sub + ";color:" + p.texto +
      ";font-style:italic;text-align:center;font-size:10px;padding:4px;" +
      "border-radius:8px 8px 0 0;margin-top:4px";
    demo.append(sub);
  }
  $(al.avTags).textContent = t("header_tags_note");
}

function previewEstilo(al) {
  const p = PALETAS[$(al.estilo).value] || PALETAS.esquema;
  const box = $(al.box);
  box.style.background = p.fundo;
  box.innerHTML = "";
  const mk = (txt, css) => {
    const d = document.createElement("div");
    d.textContent = txt;
    d.style.cssText = css;
    box.append(d);
  };
  if (p.cab && tituloCartao()) mk(tituloCartao(),
    "background:" + p.cab + ";color:#fff;font-weight:700;text-align:center;" +
    "padding:5px;border-radius:9px;font-size:13px;margin-bottom:5px;");
  if (p.sub) mk("tags", "background:" + p.sub + ";color:" + p.texto +
    ";font-style:italic;text-align:center;font-size:10px;padding:3px;" +
    "border-radius:8px 8px 0 0;");
  const frase = document.createElement("div");
  frase.style.cssText = "background:" + p.caixa + ";color:" + p.texto +
    ";padding:9px;font-size:12.5px;box-shadow:1px 2px 3px rgba(0,0,0,.25);";
  frase.append(document.createTextNode("A capital da França é "));
  const lac = document.createElement("b");
  lac.textContent = "[...]";
  lac.style.color = p.destaque;
  frase.append(lac, document.createTextNode("."));
  box.append(frase);
  $(al.hint).textContent = t("style_hint");
  atualizarAvisoTopo(al);
}

/* O "Exportar .txt/.apkg" do rodapé abre o modo exportar da Biblioteca (docs/gerenciador.js) — o
 * antigo diálogo de exportar (#dlgExport) deixou de existir. */

// título geral: o campo da barra lateral (sempre visível) e o do painel de exportar da Biblioteca
$("tituloGeral").value = tituloGeral();
$("tituloGeral").placeholder = t("gen_title_ph");
$("tituloGeral").oninput = () => { setTituloGeral($("tituloGeral").value);
  if (modoPrevia() === "anki") preview(); };
// "classic" foi removido: migra quem o tinha salvo
if ((localStorage.getItem("eac_style") || "") === "classic") localStorage.setItem("eac_style", "esquema");
$("selEstiloPainel").value = localStorage.getItem("eac_style") || "esquema";
function aplicarEstilo(v) {
  localStorage.setItem("eac_style", v);
  $("selEstiloPainel").value = v;
  /* o painel "Montar pacote" da Biblioteca (docs/gerenciador.js) tem o seu próprio select
   * de estilo (#gerExpEstilo) — só existe quando esse HTML está montado na página. */
  if ($("gerExpEstilo") && typeof GER_EXP_ALVO_ESTILO !== "undefined") {
    $("gerExpEstilo").value = v;
    previewEstilo(GER_EXP_ALVO_ESTILO);
  }
  preview();
  toast("toast_style");
}
$("selEstiloPainel").onchange = () => aplicarEstilo($("selEstiloPainel").value);
// alinhamento: vale para a prévia e para o .apkg, e fica guardado
$("selAlinha").value = localStorage.getItem("eac_alinha") || "justify";
$("selAlinha").onchange = () => {
  localStorage.setItem("eac_alinha", $("selAlinha").value);
  reg("ESTILO", "alinhamento: " + $("selAlinha").value);
  preview();
};

/* (19.135.0) o botão "Ajuda" saiu do cabeçalho: o guia longo não era usado, os prompts estão em "Gerar prompt" e
 * "Procurar atualizações" passou para Configurações (o app já procura sozinho a cada 30 min e ao voltar à aba). */

/* O ⚙ DO CABEÇALHO abre "Configurações" (dlgConfig) — tema, cor da
 * letra, idioma e o antigo rodapé técnico (chave da IA, base, ajuda,
 * backup, diagnóstico), tudo numa janela só, no computador e no
 * celular. Janela normal do app (mesmo abrirModal de sempre): fecha
 * sozinha em Esc/clique no fundo, sem precisar reinventar isso aqui. */
if ($("btnHdrConfig")) {
  $("btnHdrConfig").onclick = () => abrirModal("dlgConfig");
  attachTip($("btnHdrConfig"), "cfg_titulo");
}
if ($("btnConfigFechar")) $("btnConfigFechar").onclick = () => $("dlgConfig").close();

/* Dicas de funcionamento em TODOS os botões principais */
attachTip($("btnNovoCartao"), "tip_new");
attachTip($("btnMCRapido"), "tip_mc");
attachTip($("btnPromptIA"), "tip_prompt");
attachTip($("btnTxt"), "export_txt_tooltip");
attachTip($("btnApkg"), "export_apkg_tooltip");
attachTip($("selIdioma"), "tip_lang");
attachTip($("btnEmbaralhar"), "shuffle_hint");
attachTip($("btnEmbaralharCloze"), "shuffle_hint");
attachTip($("btnMarcarNovo"), "hint_mark_blank");
function copiarPrompt(btn, key) {
  navigator.clipboard.writeText(t(key));
  const rotulo = btn.textContent;
  btn.textContent = t("copied");
  setTimeout(() => { btn.textContent = rotulo; }, 2000);
}

/* ------------------------------ start ------------------------------ */

// recupera o último texto (auto-save); se não houver, usa o exemplo
/* Pede ao navegador para NÃO descartar os dados sob pressão de disco. É a
 * causa mais silenciosa de perda, e a única que se resolve com uma linha.
 * Não protege de limpeza manual — mas tira essa da mesa. */
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persisted().then((ja) => {
    if (ja) return;
    return navigator.storage.persist().then((ok) =>
      reg("ARMAZEN", "permanência " + (ok ? "concedida" : "negada pelo navegador")));
  }).catch(() => {});
}
carregarHistorico();
const textoSalvo = localStorage.getItem("eac_texto");
$("editor").value = (textoSalvo !== null && textoSalvo.trim()) ? textoSalvo : t("example");
/* O ponto de partida da vigilância é o texto que já estava salvo. Sem esta
 * linha, a primeira colagem da sessão compara contra "" e nunca dispara. */
textoAnterior = $("editor").value;
guardarVersao("ao abrir");
$("btnHistorico").onclick = abrirHistorico;
$("btnRecuperar").onclick = abrirRecuperarComLista;
$("btnRecuperarNao").onclick = dispensarRecuperar;
$("dlgHistFechar").onclick = () => $("dlgHistorico").close();
atualizarBotaoHistorico();
aplicarTextos();
preview();


/* ==================================================================
 * ATUALIZAÇÃO DO APLICATIVO (PWA instalada)
 * Detecta que uma versão nova foi publicada, avisa o usuário numa
 * faixa no topo e só troca quando ele confirmar — assim ninguém perde
 * o texto que está escrevendo. Verifica ao abrir, ao voltar para o
 * app e a cada 30 minutos.
 * ================================================================== */

let swReg = null;
let swEsperando = null;

/* A FAIXA DIZ QUAL VERSÃO, E DE QUEM É A VEZ.
 *
 * "Nova versão disponível" não distingue os dois estados que pedem
 * coisas diferentes: uma versão que JÁ BAIXOU e espera um toque seu, e
 * um servidor que ainda não entregou nada. A primeira é sua; a segunda
 * não tem o que você fazer. Dizer o número da versão é o que permite
 * conferir depois se a troca aconteceu mesmo. */
function mostrarBarraUpdate(worker, versao) {
  swEsperando = worker;
  $("updTitulo").textContent = t("update_title", { v: versao || "?" });
  $("updTexto").textContent = t("update_text");
  $("btnAtualizar").textContent = t("update_btn");
  $("btnDepois").textContent = t("update_later");
  const b = $("barraUpdate");
  if (b && b.classList) {
    b.classList.remove("upd-origem");
    b.classList.add("on", "upd-pronta");
  }
}

/* O OUTRO ESTADO: o servidor ainda serve o antigo. Cor diferente
 * porque a providência é diferente — aqui não há botão que resolva, e
 * oferecer um seria mentir sobre quem manda. */
function mostrarBarraOrigem(ativo) {
  $("updTitulo").textContent = t("update_origem_tit", { a: ativo || "?" });
  $("updTexto").textContent = t("update_origem_txt", { v: VERSAO });
  $("btnAtualizar").textContent = t("update_origem_btn");
  $("btnDepois").textContent = t("update_later");
  const b = $("barraUpdate");
  if (b && b.classList) {
    b.classList.remove("upd-pronta");
    b.classList.add("on", "upd-origem");
  }
}

$("btnAtualizar").onclick = () => {
  const b = $("barraUpdate");
  const daOrigem = b && b.classList && b.classList.contains("upd-origem");
  b.classList.remove("on");
  /* NA FAIXA DA ORIGEM não há worker esperando: o botão leva ao
   * diagnóstico, que é onde está a explicação e a saída forte. */
  if (daOrigem) { abrirDiagnostico(); return; }
  if (swEsperando) swEsperando.postMessage("SKIP_WAITING");
  else location.reload();
};
$("btnDepois").onclick = () => $("barraUpdate").classList.remove("on");

/* Pergunta a versão de um worker (com timeout). null se não responder. */
function pedirVersaoSW(worker) {
  return new Promise((resolve) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = (e) => resolve(e.data);
    try { worker.postMessage("GET_VERSION", [ch.port2]); }
    catch (e) { resolve(null); }
    setTimeout(() => resolve(null), 1200);
  });
}

/* Decide se mostra a faixa: SÓ quando o worker em espera tem versão
 * DIFERENTE da que está rodando. Se for a mesma (espera redundante,
 * causa do aviso repetido), ativa em silêncio sem incomodar. */
async function avaliarWaiting(worker) {
  if (!worker) return;
  const v = await pedirVersaoSW(worker);
  if (v && v !== VERSAO) mostrarBarraUpdate(worker, v);
  else worker.postMessage("SKIP_WAITING");   // redundante: ativa calado
}

function vigiarInstalacao(reg) {
  const novo = reg.installing;
  if (!novo) return;
  novo.addEventListener("statechange", () => {
    if (novo.state === "installed" && navigator.serviceWorker.controller)
      avaliarWaiting(novo);
  });
}

async function procurarAtualizacao(manual) {
  if (!swReg) return;
  if (manual) toast("update_checking");
  try {
    await swReg.update();
    setTimeout(async () => {
      if (swReg.waiting) { avaliarWaiting(swReg.waiting); return; }
      /* SEM NINGUÉM ESPERANDO, mas o worker no comando serve outra
       * versão: é o servidor que está atrasado, e isso precisa ser dito
       * — senão a pessoa fica recarregando uma página que nunca vai
       * mudar. */
      try {
        const d = await swDiagnostico();
        if (d.estado === "atrasado") { mostrarBarraOrigem(d.ativo); return; }
      } catch (e) {}
      if (manual) toast("update_none");
    }, 1200);
  } catch (e) { /* offline: silencioso */ }
}

if ("serviceWorker" in navigator) {
  /* "updateViaCache: none" — A CORREÇÃO DE RAIZ DA TERCEIRA CAUSA.
   *
   * O navegador guarda o PRÓPRIO "sw.js" no cache HTTP. Enquanto ele
   * estiver lá, nenhuma verificação de atualização chega ao servidor:
   * o navegador compara o arquivo novo com uma cópia velha da sua
   * memória e conclui, corretamente do ponto de vista dele, que nada
   * mudou. Foi assim que "subi os arquivos e continua a versão antiga"
   * aconteceu sem que nada estivesse errado no código.
   *
   * No GitHub Pages não dá para mandar cabeçalho nenhum — o servidor é
   * o que é. Mas dá para dizer ao navegador, aqui, que este arquivo
   * específico nunca vem do cache. Uma palavra resolve o que nenhum
   * botão de emergência resolveria bem. */
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" })
    .then((reg) => {
    swReg = reg;
    if (reg.waiting && navigator.serviceWorker.controller) avaliarWaiting(reg.waiting);
    vigiarInstalacao(reg);
    reg.addEventListener("updatefound", () => vigiarInstalacao(reg));
    setInterval(() => procurarAtualizacao(false), 30 * 60 * 1000);
  }).catch(() => {});

  // troca concluída: recarrega uma única vez para carregar a versão nova
  let recarregando = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (recarregando) return;
    recarregando = true;
    location.reload();
  });

  // ao voltar para o app (muito comum na PWA instalada), confere de novo
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") procurarAtualizacao(false);
  });
}

$("btnCheckUpdate").onclick = () => procurarAtualizacao(true);


/* ===================================================================
 * PROMPT DE CORREÇÃO  (v8.22)
 * O app conserta sozinho o que é seguro consertar. O resto — resposta
 * quebrada em várias linhas, cartão sem "::", conteúdo que só a IA sabe
 * reescrever — vira um prompt objetivo: cada problema com o número da
 * linha e o trecho literal, mais as regras e o texto numerado.
 * Fluxo: gerar -> copiar -> colar na IA -> trazer a resposta de volta.
 * =================================================================== */
let fixModo = "parcial";       // "parcial" (só os trechos) ou "inteiro"
let fixBlocos = [];            // blocos enviados no modo parcial (com âncora)
let fixOrigem = "editor";      // onde a correção será aplicada

/* Onde está o texto em foco: o painel de colagem, se aberto; senão o editor. */
function alvoDoTexto() {
  return { onde: "editor", el: $("editor") };
}

function montarFixPrompt() {
  const el = $("editor");
  const raw = (el.value || "").trim();
  const r = parseText(raw, []);
  if (fixModo === "parcial") {
    const { texto, blocos } = montarPromptCorrecaoParcial(raw, r);
    fixBlocos = blocos;
    $("fixPromptTexto").value = texto || "";
    if (!texto) $("fixPromptDone").textContent = t("fixpart_none");
  } else {
    fixBlocos = [];
    $("fixPromptTexto").value = montarPromptCorrecao(raw, r);
  }
  $("btnFixTabParcial").classList.toggle("ativa", fixModo === "parcial");
  $("btnFixTabInteiro").classList.toggle("ativa", fixModo === "inteiro");
  mostrarTamanho("fixPromptTam", $("fixPromptTexto").value);
}

function abrirPromptCorrecao() {
  const alvo = alvoDoTexto();
  const raw = (alvo.el.value || "").trim();
  if (!raw) { uiAlert(t("fixprompt_none")); return; }
  fixOrigem = alvo.onde;
  const r = parseText(raw, []);
  const { achados, gerais } = problemasDoTexto(raw, r);
  if (!achados.length && !gerais.length && !precisaNormalizar(r)) {
    uiAlert(t("fixprompt_none")); return;
  }
  // começa no modo parcial quando há blocos isoláveis; senão, texto inteiro
  fixModo = achados.length ? "parcial" : "inteiro";
  $("fixPromptDone").textContent = "";
  limparConferencia();
  reg("PROMPT", "prompt de correção aberto",
    achados.length + " problema(s), origem: " + fixOrigem);
  montarFixPrompt();
  abrirModal("dlgFixPrompt");
}

$("btnFixTabParcial").onclick = () => { fixModo = "parcial"; $("fixPromptDone").textContent = ""; limparConferencia(); montarFixPrompt(); };
$("btnFixTabInteiro").onclick = () => { fixModo = "inteiro"; $("fixPromptDone").textContent = ""; limparConferencia(); montarFixPrompt(); };
$("btnRecortesColar").onclick = () => colarRecortes();
$("btnRecortesVer").onclick = () => { renderRecortes(); abrirModal("dlgRecortes"); };
$("btnRecortesFechar").onclick = () => $("dlgRecortes").close();

/* Monta a bandeja: um cartão por linha, com caixa de seleção e as duas
 * ações que fazem sentido para UM cartão — copiar (para levar a outro
 * lugar) e excluir (quando não vale mais a pena). */
function renderRecortes() {
  const lista = $("recortesLista");
  lista.innerHTML = "";
  $("chkRecTodos").checked = false;
  if (!recortes.length) {
    const vazio = document.createElement("div");
    vazio.style.cssText = "color:var(--sutil);font-size:12.5px";
    vazio.textContent = t("recortes_vazio");
    lista.append(vazio);
    return;
  }
  recortes.forEach((bloco, i) => {
    const r = parseText(bloco, []);
    const c = r.cards[0] || {};
    const div = document.createElement("div");
    div.className = "rec-item";
    const chk = document.createElement("input");
    chk.type = "checkbox"; chk.dataset.i = String(i);
    const corpo = document.createElement("div");
    corpo.className = "rec-corpo";
    if (c.titulo) {
      const tt = document.createElement("span");
      tt.className = "rec-tit"; tt.textContent = c.titulo;
      corpo.append(tt);
    }
    corpo.append(document.createTextNode(
      (c.front || bloco).replace(/\{\{c\d+::/g, "").replace(/\}\}/g, "").slice(0, 130)));
    const meta = document.createElement("span");
    meta.className = "rec-meta";
    const nMais = (c.more || "").split("<br>").filter(Boolean).length;
    meta.textContent = t("recortes_meta", {
      tags: (c.ownTags || []).join(", ") || "—", n: nMais });
    corpo.append(meta);
    const acoes = document.createElement("div");
    acoes.className = "rec-acoes";
    const bCop = document.createElement("button");
    bCop.className = "btn btn-cinza"; bCop.textContent = t("recortes_copiar_um");
    bCop.onclick = async () => {
      try { await navigator.clipboard.writeText(bloco); toast("toast_copied_all"); }
      catch (e) { uiAlert(t("paste_denied")); }
    };
    const bDel = document.createElement("button");
    bDel.className = "btn btn-del"; bDel.textContent = t("del_btn");
    bDel.onclick = async () => {
      if (!(await uiConfirm(t("recortes_excluir_um")))) return;
      recortes.splice(i, 1);
      reg("RECORTES", "1 excluído da bandeja", recortes.length + " restantes");
      salvarRecortes(); renderRecortes();
      if (!recortes.length) $("dlgRecortes").close();
    };
    acoes.append(bCop, bDel);
    div.append(chk, corpo, acoes);
    lista.append(div);
  });
}

function recortesSelecionados() {
  return [...$("recortesLista").querySelectorAll("input[type=checkbox]")]
    .filter((c) => c.checked).map((c) => Number(c.dataset.i));
}

$("chkRecTodos").onchange = () => {
  const v = $("chkRecTodos").checked;
  [...$("recortesLista").querySelectorAll("input[type=checkbox]")]
    .forEach((c) => { c.checked = v; });
};

$("btnRecColarSel").onclick = () => {
  const sel = recortesSelecionados();
  if (!sel.length) { uiAlert(t("recortes_nada_sel")); return; }
  $("dlgRecortes").close();
  colarRecortes(sel);
};

$("btnRecCopiarSel").onclick = async () => {
  const sel = recortesSelecionados();
  const quais = sel.length ? sel : recortes.map((_, i) => i);
  try {
    await navigator.clipboard.writeText(quais.map((i) => recortes[i]).join("\n\n"));
    toast(t("recortes_copiados", { n: quais.length }));
  } catch (e) { uiAlert(t("paste_denied")); }
};

$("btnRecortesDescartar").onclick = async () => {
  const sel = recortesSelecionados();
  const quais = sel.length ? sel : recortes.map((_, i) => i);
  if (!(await uiConfirm(t("confirm_descartar", { n: quais.length })))) return;
  reg("RECORTES", quais.length + " descartado(s) da bandeja");
  recortes = recortes.filter((_, i) => !quais.includes(i));
  salvarRecortes();
  if (recortes.length) renderRecortes(); else $("dlgRecortes").close();
  toast("toast_recortes_descartados");
};
attachTip($("btnRecortesColar"), "tip_recortes_colar");
atualizarBarraRecortes();

$("btnPromptCorrigir").onclick = abrirPromptCorrecao;
$("btnPromptCorrigir").title = t("fixprompt_btn_tt");
attachTip($("btnPromptCorrigir"), "tip_fixprompt");
attachTip($("btnFixPromptColar"), "tip_fixpart_paste");
$("fixPromptTexto").addEventListener("input", () =>
  mostrarTamanho("fixPromptTam", $("fixPromptTexto").value));
$("btnFixPromptCopiar").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("fixPromptTexto").value);
    $("fixPromptDone").textContent = t("fixprompt_done");
    toast("toast_copied_marked");
  } catch (e) { uiAlert(t("paste_denied")); }
};

/* Recebe a resposta da IA e CONFERE dentro da própria janela: a lista de
 * avisos aparece ali mesmo e o botão verde "Aplicar" só então surge. Antes
 * havia uma confirmação por cima, que ficava escondida atrás desta janela.
 * Nada é alterado enquanto o usuário não clicar em Aplicar. */
let fixPendente = null;   // { aplicar, novo, a0, a1 } aguardando o Aplicar
let fixFaltando = [];     // termos do original que não voltaram na resposta

function limparConferencia() {
  fixFaltando = [];
  $("fixPromptConf").innerHTML = "";
  $("btnFixPromptAplicar").style.display = "none";
  fixPendente = null;
}

function mostrarConferencia(itens, cor) {
  const box = $("fixPromptConf");
  box.innerHTML = "";
  itens.forEach((it) => {
    const d = document.createElement("div");
    d.textContent = "• " + it;
    d.style.color = cor;
    box.append(d);
  });
}

$("btnFixPromptColar").onclick = async () => {
  let resp = "";
  try { resp = await navigator.clipboard.readText(); }
  catch (e) { uiAlert(t("paste_denied_manual")); return; }
  if (!resp.trim()) { uiAlert(t("paste_empty")); return; }
  const el = $("editor");
  limparConferencia();

  if (fixModo === "inteiro") {
    const a0 = resumoTexto(el.value), a1 = resumoTexto(resp);
    fixPendente = { aplicar: [], novo: resp.replace(/^\s+/, ""), a0, a1, trechos: 0 };
    mostrarConferencia([t("fixwhole_ready", { a: a0.cartoesReais, d: a1.cartoesReais })],
      "var(--texto)");
    $("btnFixPromptAplicar").style.display = "";
    reg("COLAR", "resposta da IA (texto inteiro)", a0.cartoesReais + "→" + a1.cartoesReais);
    return;
  }

  const { erros, avisos, aplicar } = conferirCorrecaoParcial(resp, fixBlocos);
  const linhas = [...erros, ...avisos];
  $("fixPromptDone").textContent =
    t("fixpart_check", { ok: aplicar.length, av: avisos.length, er: erros.length });
  $("fixPromptDone").style.color = erros.length ? "var(--laranja)" : "var(--verde)";
  reg("COLAR", "resposta da IA (parcial)",
    aplicar.length + " ok, " + avisos.length + " avisos, " + erros.length + " erros"
    + (aplicar.length ? ", cobertura "
       + Math.round(aplicar.reduce((s, x) => s + (x.cobertura ?? 100), 0) / aplicar.length)
       + "%" : ""));
  if (!aplicar.length) {
    mostrarConferencia(linhas.concat([t("fixpart_nothing")]), "var(--laranja)");
    return;
  }
  // cobertura do conjunto: quanto do texto original sobreviveu
  const cobs = aplicar.map((x) => x.cobertura).filter((x) => x !== undefined);
  const cobMedia = cobs.length
    ? Math.round(cobs.reduce((s, x) => s + x, 0) / cobs.length) : 100;
  linhas.push(t("cobertura_ok", { p: cobMedia }));
  // guarda os termos ausentes para o link "ver o que sumiu": mesmo com
  // cobertura boa, o usuário é quem sabe se o termo que faltou importava
  fixFaltando = [...new Set(aplicar.flatMap((x) => x.faltando || []))];
  const novoTexto = aplicarCorrecaoParcial(el.value, aplicar);
  const a0 = resumoTexto(el.value), a1 = resumoTexto(novoTexto);
  if (a1.cartoesReais > a0.cartoesReais)
    linhas.push(t("fixpart_grew", { a: a0.cartoesReais, d: a1.cartoesReais }));
  linhas.push(t("fixpart_confirm", { n: aplicar.length, a: a0.cartoesReais, d: a1.cartoesReais }));
  mostrarConferencia(linhas, erros.length ? "var(--laranja)" : "var(--texto)");
  if (fixFaltando.length) {
    const link = document.createElement("button");
    link.type = "button";
    link.className = "ver-tudo";
    link.style.textAlign = "left";
    link.textContent = t("ver_sumiram", { n: fixFaltando.length });
    const lista = document.createElement("div");
    lista.style.cssText = "display:none;font-size:11.5px;color:var(--sutil);"
      + "margin:2px 0 4px;line-height:1.6";
    lista.textContent = fixFaltando.join(", ");
    link.onclick = () => {
      const aberto = lista.style.display !== "none";
      lista.style.display = aberto ? "none" : "";
      link.textContent = t(aberto ? "ver_sumiram" : "ocultar_sumiram",
        { n: fixFaltando.length });
    };
    $("fixPromptConf").append(link, lista);
  }
  fixPendente = { aplicar, novo: novoTexto, a0, a1, trechos: aplicar.length };
  $("btnFixPromptAplicar").style.display = "";
};

$("btnFixPromptAplicar").onclick = () => {
  if (!fixPendente) return;
  const el = $("editor");
  aplicarTextoCorrigido(el, fixPendente.novo, fixPendente.trechos);
  limparConferencia();
};

/* Grava o texto novo com a mesma rede de segurança das correções: se o
 * resultado perder cartões, nada é aplicado. */
function aplicarTextoCorrigido(el, novo, nTrechos) {
  const antes = resumoTexto(el.value), depois = resumoTexto(novo);
  // compara cartões REAIS: unir linhas de continuação diminui a contagem
  // bruta sem perder conteúdo — era exatamente o conserto pedido
  if (depois.cartoesReais < antes.cartoesReais) {
    uiAlert(t("fix_would_lose", { a: antes.cartoesReais, d: depois.cartoesReais }));
    return;
  }
  if (el.id === "editor") colagemAnterior = { texto: el.value };
  el.value = novo;
  if (el.id === "editor") {
    $("btnDesfazerColagem").disabled = false;
    autoSalvar(); preview();
  }
  $("dlgFixPrompt").close();
  reg("APLICAR", nTrechos ? nTrechos + " trecho(s) substituído(s)" : "texto inteiro substituído",
    antes.cartoesReais + "→" + depois.cartoesReais + " cartões");
  toast(nTrechos ? t("fixpart_done", { n: nTrechos }) : t("toast_pasted_fix"));
}

$("btnFixPromptFechar").onclick = () => $("dlgFixPrompt").close();


/* ===================================================================
 * DIAGNÓSTICO  (v8.23)
 * Um clique gera o relatório que descreve o problema inteiro: versão,
 * ambiente, última correção aplicada (antes/depois), quais detectores
 * acenderam e o texto que estava na tela. Substitui print + explicação:
 * com esse bloco dá para reproduzir o caso e transformá-lo em teste.
 * =================================================================== */
const DIAG_MAX = 30000;   // texto muito grande vai cortado, com aviso

/* O diagnóstico olhava sempre a bancada de CARTÕES. Com o modo edital no
 * ar, isso virou mentira: quem relatava um problema do edital recebia de
 * volta o texto dos cartões e não tinha como perceber a troca. O foco
 * segue o modo. */
function textoEmFoco() {
  if (typeof modoAtual !== "undefined" && modoAtual === "edital")
    return { onde: "bancada do edital", txt: $("editalTexto").value, edital: true };
  return { onde: "bancada de cartões", txt: $("editor").value };
}

/* Bloco próprio do edital: as contagens que respondem "veio completo?" —
 * quantas disciplinas, quantos tópicos, quantos pesos foram chutados e
 * quais linhas o app não entendeu. Sem isso, a única forma de saber era
 * contar à mão. */
function diagEdital(L) {
  const raw = ($("editalTexto") || {}).value || "";
  if (!raw.trim()) { L.push("Edital: vazio"); return; }
  const r = lerEdital(raw);
  const tops = r.disciplinas.reduce((s, d) => s + d.topicos.length, 0);
  const semPeso = r.disciplinas.reduce(
    (s, d) => s + d.topicos.filter((t) => t.herdado).length, 0);
  const ign = r.achados.filter((x) => x.tipo === "linha_ignorada");
  L.push("Edital: " + r.disciplinas.length + " disciplinas, " + tops + " tópicos, "
    + semPeso + " sem peso, " + ign.length + " linhas ignoradas, "
    + r.linhas + " linhas no total");
  L.push("  concurso: " + (r.cfg.concurso || "(sem nome)")
    + " | prova: " + (r.cfg.prova || "(sem data)")
    + " | horas/semana: " + r.cfg.horas
    + " | concluídos: " + Object.keys(edProgresso || {}).length);
  /* quantos tópicos por disciplina: é onde se vê o edital cortado no meio */
  r.disciplinas.slice(0, 12).forEach((d) =>
    L.push("  @ " + d.nome + " (peso " + d.peso + "): " + d.topicos.length + " tópicos"));
  if (r.disciplinas.length > 12)
    L.push("  ... e mais " + (r.disciplinas.length - 12) + " disciplinas");
  ign.slice(0, 5).forEach((x) => L.push("  ignorada L" + x.linha + ": " + x.txt));
  L.push("  detectores do edital: " + (edDetectores(raw).join(", ") || "nenhum"));
}

/* O dado que mais faltava no diagnostico, justamente no problema mais
 * grave que apareceu: quanto espaco esta em uso, se o navegador prometeu
 * NAO apagar, e quantas versoes do texto existem para recuperar. */
let estadoArmazen = "(não consultado)";
let diagLsPct = 0;
/* (19.85.0) tamanho com a unidade que cabe: 812 KB, 4,4 MB, 10 GB */
function diagTam(b) {
  const n = Number(b) || 0;
  if (n >= 1073741824) return (n / 1073741824).toFixed(n >= 10737418240 ? 0 : 1).replace(".", ",") + " GB";
  if (n >= 1048576) return (n / 1048576).toFixed(1).replace(".", ",") + " MB";
  return Math.max(0, Math.round(n / 1024)) + " KB";
}
async function medirArmazenamento() {
  const p = [];
  try {
    const persistido = navigator.storage && navigator.storage.persisted
      ? await navigator.storage.persisted() : null;
    p.push("permanente: " + (persistido === null ? "não sei" : (persistido ? "sim" : "NÃO")));
  } catch (e) { p.push("permanente: erro"); }
  try {
    const e = navigator.storage && navigator.storage.estimate
      ? await navigator.storage.estimate() : null;
    /* CUIDADO AO LER ESTA LINHA. navigator.storage.estimate() mede
     * CacheStorage + IndexedDB e NÃO conta o localStorage. Depois de uma
     * limpeza de cache ela devolve 0, e "uso: 0 KB" ao lado de 1780 KB de
     * localStorage parecia dizer que todo o material havia sumido — quando
     * o material inteiro estava intacto, só que na outra linha.
     *
     * O rótulo passa a dizer O QUE foi medido, e a frase entre parênteses
     * diz o que NÃO foi. Um número sem unidade de sentido é pior que
     * número nenhum: o primeiro assusta, o segundo só falta. */
    if (e) p.push("arquivos do app (cache+IndexedDB): "
      + diagTam(e.usage || 0) + " de " + diagTam(e.quota || 0)
      + "  — não inclui o material, que está no localStorage abaixo");
  } catch (e) { p.push("arquivos do app: erro"); }
  try {
    let n = 0;
    for (let i = 0; i < localStorage.length; i++)
      n += (localStorage.getItem(localStorage.key(i)) || "").length;
    /* o navegador costuma limitar o localStorage a ~5 MB: perto disso, gravar começa a falhar */
    p.push("localStorage: " + diagTam(n) + " em " + localStorage.length + " chaves (≈" + Math.round(n / (5 * 1048576) * 100) + "% de ~5 MB)");
    diagLsPct = Math.round(n / (5 * 1048576) * 100);
  } catch (e) { p.push("localStorage: sem acesso"); }
  p.push("histórico: " + (typeof historico !== "undefined" ? historico.length : "?") + " versões");
  try { if (typeof tnEspaco === "function") { const e = tnEspaco(); p.push("marcas do lápis (IndexedDB): " + e.n + " questões, " + e.kb + " KB" + (tnBackupLigado() ? " — no backup" : " — fora do backup")); } } catch (e) {}
  /* A linha mais importante deste bloco: gravação recusada é o problema que
   * não aparece na tela. Sem ela, o diagnóstico de um app que parou de
   * salvar fica idêntico ao de um app saudável. */
  p.push("gravações recusadas: " + (falhasGravacao.length
    ? falhasGravacao.length + " (" + [...new Set(falhasGravacao.map((f) => f.chave))].join(", ") + ")"
    : "nenhuma"));
  try {
    const n = (JSON.parse(localStorage.getItem("eac_editais") || "[]") || []).length;
    p.push("editais cadastrados: " + n);
  } catch (e) { p.push("editais cadastrados: erro ao ler"); }
  estadoArmazen = p.join(" | ");
  return estadoArmazen;
}

/* Cada bloco entra dentro de um "tentar": se um deles explodir — e ele roda
 * exatamente quando as coisas estao quebradas — o relatorio sai com o buraco
 * anotado, em vez de nao sair. Antes, uma excecao aqui deixava o usuario sem
 * nada justamente no momento em que o diagnostico era a unica coisa que
 * restava. */
function bloco(L, fn) {
  try { fn(); } catch (e) { L.push("  [falhou ao montar: " + (e && e.message) + "]"); }
}

/* =====================================================================
 * (19.85.0) O RELATÓRIO EM SEÇÕES, COM O RESUMO NO TOPO.
 * Era uma linha de cabeçalho com tudo separado por "|", a lista crua de ~900 eventos e o texto da bancada. Agora:
 *  RESUMO     — o que está bem e o que não está (gravação, erros na versão atual, backup, atualização, espaço, cortes);
 *  AMBIENTE   — versão, navegador, tela, online, fuso, sessão, atualização (sai com "dados do aparelho" desmarcado);
 *  ARMAZENAMENTO — com unidades coerentes e as maiores chaves (idem);
 *  BACKUP     — automático (ligado, último, erro) e o último manual;
 *  EDITAIS    — todos, uma linha cada, e o que governa a agenda (ritmo/meta, modos, filtros);
 *  TELA       — onde estava, o modo, a bancada (o que já existia);
 *  ERROS      — agrupados, com ×N, primeira/última vez, versões e a pilha;
 *  REGISTRO   — o mesmo da prévia, já enxuto (ver rtRelatorio), com a cobertura de cada origem;
 *  TEXTO      — só quando marcado.
 * ===================================================================== */
function diagQuando(ms) {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, "0");
  return p(d.getDate()) + "/" + p(d.getMonth() + 1) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
}
function diagFuso() {
  const m = -new Date().getTimezoneOffset();
  const a = Math.abs(m);
  return "UTC" + (m >= 0 ? "+" : "-") + String(Math.floor(a / 60)).padStart(2, "0") + ":" + String(a % 60).padStart(2, "0");
}
function diagIdade(iso) {
  const t0 = new Date(iso).getTime();
  if (!t0) return null;
  const min = Math.round((Date.now() - t0) / 60000);
  return min < 60 ? min + " min" : min < 2880 ? Math.round(min / 60) + " h" : Math.round(min / 1440) + " dias";
}
function diagResumo(L) {
  const ok = (x) => L.push("✓ " + x), av = (x) => L.push("⚠ " + x);
  /* gravação */
  if (typeof falhasGravacao !== "undefined" && falhasGravacao.length) av("Gravação: " + falhasGravacao.length + " recusada(s) nesta sessão (" + [...new Set(falhasGravacao.map((f) => f.chave))].join(", ") + ")");
  else ok("Gravação: nenhuma recusada nesta sessão");
  /* (19.128.0) integridade: o que a conferência da abertura achou, e as gravações que a trava do progresso recusou */
  try {
    if (typeof intLinhaDiagnostico === "function") {
      const li = intLinhaDiagnostico();
      if (li.tipo === "ok") ok(li.txt); else if (li.tipo === "aviso") av(li.txt); else L.push("ℹ " + li.txt);
    }
    /* (19.130.0) duas abas abertas, ou a outra já gravou por cima */
    if (typeof abasLinhaDiagnostico === "function") {
      const la = abasLinhaDiagnostico();
      if (la.tipo === "ok") ok(la.txt); else av(la.txt);
    }
    /* (19.182.0) tópicos que citam lei da biblioteca sem estar ligados a ela */
    if (typeof lvLinhaDiagnostico === "function") {
      const lv = lvLinhaDiagnostico();
      if (lv.tipo === "ok") ok(lv.txt); else if (lv.tipo === "aviso") av(lv.txt); else L.push("ℹ " + lv.txt);
    }
    if (typeof edBloqueiosDeProgresso !== "undefined" && edBloqueiosDeProgresso.length)
      av("Trava do progresso: " + edBloqueiosDeProgresso.length + " gravação(ões) recusada(s) nesta sessão — " + edBloqueiosDeProgresso.map((b) => b.edital + " (" + b.de + " marcações mantidas; origem: " + (b.origem || "?") + ")").join("; "));
  } catch (e) {}
  /* erros: os da versão de agora são o que importa */
  try {
    const G = rtErrosAgrupados(rtTudo({}));
    const atual = G.filter((g) => g.versoes.indexOf(VERSAO) >= 0);
    if (!G.length) ok("Erros: nenhum no registro");
    else if (atual.length) av("Erros NA VERSÃO ATUAL: " + atual.length + " tipo(s), " + atual.reduce((a, g) => a + g.n, 0) + " ocorrência(s) — ver ERROS");
    else ok("Erros: nenhum na versão atual (" + G.length + " tipo(s) de versões anteriores; o último em " + diagQuando(G[0].ultima) + (G[0].versoes[0] ? ", v" + G[0].versoes[0] : ", versão não registrada") + ")");
  } catch (e) { L.push("? Erros: não foi possível agrupar (" + (e && e.message) + ")"); }
  /* backup */
  try {
    const est = typeof bkaEstado === "function" ? bkaEstado() : {};
    const em = localStorage.getItem("eac_backup_em");
    const idade = em ? diagIdade(em) : null;
    if (est.erro) {
      const ie = typeof bkaErroInfo === "function" ? bkaErroInfo(est.erro) : null;
      av("Backup automático com erro" + (ie ? " (" + ie.cod + ", " + ie.n + "ª seguida" + (ie.proxima ? ", nova tentativa às " + new Date(ie.proxima).toTimeString().slice(0, 5) : "") + ")" : "") + ": "
        + (ie ? ie.texto + " — técnico: " : "") + est.erro.msg + " (" + diagQuando(new Date(est.erro.quando).getTime()) + ")");
    }
    /* (19.167.0) O AUTOMÁTICO PODE PARAR SEM ERRO NENHUM: pasta esquecida, permissão vencida, pausado, outro aparelho
     * mais novo. O diagnóstico dizia "✓ o último há 13 h · automático ligado" num dia inteiro de uso sem cópia. Agora
     * ele diz por que parou e se há mudanças ainda sem cópia. */
    const motivo = typeof bkaMotivoParado === "function" ? bkaMotivoParado() : "";
    if (motivo) av("Backup automático parado: " + motivo);
    const pend = typeof bkaMudancasSemCopia === "function" ? bkaMudancasSemCopia() : null;
    if (est.erro) { /* já dito acima */ }
    else if (!em) av("Backup: nenhum feito neste aparelho");
    else {
      const dias = (Date.now() - new Date(em).getTime()) / 86400000;
      const horas = dias * 24;
      const semCopia = !!(pend && pend.mudou);
      /* (19.167.1) ALARME FALSO: logo depois de abrir, o automático ainda não teve a vez (ele espera uns minutos), e abrir já
       * muda os retratos do dia — o diagnóstico das 05:22 chamava isso de "o automático não gravou". Só é alarme quando a
       * aba já roda o automático há 10 minutos (ele tenta aos 5). */
      const BKA_DIAG_FOLGA = 10 * 60000;
      const relogio = typeof bkaRelogio === "function" ? bkaRelogio() : Date.now();
      const teveVez = !!(pend && (!pend.aberta || relogio - pend.aberta >= BKA_DIAG_FOLGA));
      const alarme = semCopia && horas >= 2 && est.ligado && !motivo && teveVez;
      ((dias > 3 || alarme) ? av : ok)("Backup: o último há " + idade + " (" + (localStorage.getItem("eac_backup_onde") || "?") + ")" + (est.ligado ? " · automático ligado" : " · automático desligado")
        + (semCopia ? " · há mudanças ainda sem cópia" + (alarme ? " — o automático NÃO GRAVOU (última tentativa nesta aba: " + (pend.tentativa ? diagQuando(pend.tentativa) : "nenhuma") + ")"
          : est.ligado && !motivo && !teveVez ? " — normal logo depois de abrir: o automático grava nos primeiros minutos" : "") : ""));
    }
  } catch (e) {}
  /* atualização */
  try {
    if (swDiagUltimo) (swDiagUltimo.estado === "em-dia" || swDiagUltimo.estado === "em_dia" ? ok : av)(swLinhaDiagnostico(swDiagUltimo).replace(/^atualização automática: /, "Atualização: "));
  } catch (e) {}
  /* espaço */
  if (diagLsPct >= 80) av("Espaço: o localStorage está em ≈" + diagLsPct + "% do limite — gravar pode começar a falhar");
  else if (diagLsPct) ok("Espaço: localStorage em ≈" + diagLsPct + "% do limite");
  /* registro cortado */
  try {
    const cheias = rtCobertura().filter((c) => c.cheio);
    if (cheias.length) L.push("ℹ Registro cortado em " + cheias.map((c) => c.nome + " (guarda " + c.max + ", desde " + c.desde + ")").join(", ") + " — o que é mais antigo saiu");
  } catch (e) {}
}
function diagMaioresChaves(L) {
  const ks = [];
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); ks.push([k, (localStorage.getItem(k) || "").length]); }
  ks.sort((a, b) => b[1] - a[1]);
  L.push("  maiores: " + ks.slice(0, 6).map((x) => x[0] + " " + diagTam(x[1])).join(" · "));
}
function diagBackup(L) {
  const est = typeof bkaEstado === "function" ? bkaEstado() : {};
  const pode = typeof bkaPodeAutomatico === "function" ? bkaPodeAutomatico() : false;
  L.push("automático: " + (!pode ? "não disponível neste navegador" : est.ligado ? "ligado" : "desligado") + (est.pausado ? " (pausado)" : "")
    + (est.erro ? " · ERRO: " + est.erro.msg : ""));
  /* (19.167.0) o que decide se o automático grava: a pasta nesta aba, a permissão, a última tentativa, mudanças sem cópia */
  try {
    if (pode && est.ligado) {
      L.push("pasta: " + (est.pasta || "?") + " · conectada nesta aba: " + (typeof bkaPasta !== "undefined" && bkaPasta ? "sim" : "NÃO")
        + " · permissão: " + ((typeof bkaPermissao !== "undefined" && bkaPermissao) || "?")
        + " · última tentativa nesta aba: " + (typeof bkaUltimaTentativa !== "undefined" && bkaUltimaTentativa ? diagQuando(bkaUltimaTentativa) : "nenhuma"));
      const pend = typeof bkaMudancasSemCopia === "function" ? bkaMudancasSemCopia() : null;
      if (pend) L.push("mudanças desde o último backup: " + (pend.mudou ? "SIM — ainda sem cópia" : "não (a cópia está em dia)"));
      if (est.erro && typeof bkaErroInfo === "function") { const ie = bkaErroInfo(est.erro); L.push("falha: " + ie.cod + " · " + ie.n + "ª seguida · desde " + diagQuando(new Date(ie.desde).getTime()) + (ie.proxima ? " · nova tentativa às " + new Date(ie.proxima).toTimeString().slice(0, 5) : "")); }
      if (typeof bkaOutrosLinhas === "function") bkaOutrosLinhas(est).forEach((x) => L.push(x));
      /* (19.206.0) a gravação em andamento (e há quanto tempo) e as últimas tentativas, etapa por etapa */
      if (typeof bkaGravando !== "undefined" && bkaGravando) L.push("gravando agora: há " + Math.round((Date.now() - (bkaGravandoDesde || Date.now())) / 1000) + " s");
      const mp = typeof bkaMotivoParado === "function" ? bkaMotivoParado() : "";
      if (mp) L.push("parado: " + mp);
      const ts = typeof bkaTentativas === "function" ? bkaTentativas().slice(0, 6) : [];
      if (ts.length) { L.push("últimas tentativas (a mais nova primeiro):"); ts.forEach((x) => L.push("  " + bkaTentLinha(x))); }
    }
  } catch (e) {}
  /* (19.167.0) os últimos eventos do backup, para ver falhas e paradas sem depender do filtro do registro */
  try {
    const ev = (typeof rtTudo === "function" ? rtTudo({}) : []).filter((x) => /^BACKUP/i.test(String(x.tag || ""))).slice(0, 8);
    if (ev.length) {
      L.push("últimos eventos do backup:");
      ev.forEach((x) => L.push("  " + diagQuando(x.quando) + " · " + x.msg + (x.extra ? " — " + String(x.extra).slice(0, 140) : "")));
    }
  } catch (e) {}
  const em = localStorage.getItem("eac_backup_em");
  L.push("base de hoje: " + (em ? diagQuando(new Date(em).getTime()) + " (há " + diagIdade(em) + ", " + (localStorage.getItem("eac_backup_onde") || "?") + ")" : "nenhuma"));
  try {
    const H = typeof bkHistorico === "function" ? bkHistorico() : [];
    const man = H.find((x) => x && x.onde !== "auto");
    L.push("último manual: " + (man ? diagQuando(new Date(man.quando).getTime()) + " (" + man.onde + ")" : "nenhum registrado"));
  } catch (e) {}
}
function diagEditais(L) {
  const lista = (typeof editais !== "undefined" && editais) || [];
  if (!lista.length) { L.push("nenhum edital"); return; }
  lista.forEach((e) => {
    try {
      const r = lerEdital(e.texto || "");
      const cfg = r.cfg || {};
      const s = typeof edSituacao === "function" ? edSituacao(e) : {};
      const tops = r.disciplinas.reduce((a, d) => a + d.topicos.length, 0);
      const feitos = Object.keys(e.progresso || {}).length;
      const cortes = (r.blocos || []).filter((b) => b.minimo).length + r.disciplinas.filter((d) => d.minimo).length;
      const dc = typeof dsDiscursivaDe === "function" ? dsDiscursivaDe(e).dc : null;
      const disc = !dc ? "não" : dc.fase2 ? "em data própria " + dc.fase2.prova.split("-").reverse().join("/") + (dc.pontos ? ", " + dc.pontos + " pts" : ", formato a cadastrar")
        : dc.pontos + " pts" + (dc.linhas && dc.linhas.max ? ", " + edLinhasTxt(dc.linhas, true) + " linhas" : "");
      /* (19.223.0) "na agenda" é o que a agenda MOSTRA (sem o encerrado; com o plano B quando nenhum visível está ativo),
       * não o filtro guardado — ele dizia "sim" para o ISS encerrado e "não" para a SEFAZ que estava na tela */
      const vis = typeof hubEditaisNaVista === "function" ? hubEditaisNaVista().some((x) => x && x.id === e.id)
        : (typeof hubEdVisivel === "function" ? hubEdVisivel(e.id) : true);
      L.push("· " + (e.nome || "?") + " | prova " + (s.prova ? s.prova.split("-").reverse().join("/") : "sem data")
        + (s.grupo === "encerrado" ? " (já passou)" : s.dias != null ? " (faltam " + s.dias + ")" : "")
        + " | " + (cfg.horas || "?") + "h/sem | " + r.disciplinas.length + " disc., " + tops + " tópicos, " + feitos + " estudados"
        + " | cortes: " + (cortes || "nenhum") + " | discursiva: " + disc + " | na agenda: " + (vis ? "sim" : "não"));
    } catch (err) { L.push("· " + (e.nome || "?") + " | erro ao ler: " + (err && err.message)); }
  });
  /* o que governa a agenda */
  try {
    const meta = typeof hubMetaMin === "function" ? hubMetaMin() : 0;
    const rr = typeof hubRitmoReal === "function" ? hubRitmoReal() : null;
    const real = typeof hubRitmoRealLigado === "function" && hubRitmoRealLigado() && rr && rr.ref ? rr.ref : 0;
    const mv = typeof hubModosLer === "function" ? hubModosLer() : { geral: "auto", disc: {} };
    L.push("agenda: horas em uso: " + (meta ? horasTexto(meta) + "/sem (meta própria)" : real ? horasTexto(real) + "/sem (ritmo real)" : "as do edital")
      + " · ritmo real medido: " + (rr && rr.min ? horasTexto(rr.min) + "/sem (" + rr.semanas + " sem.)" : "—")
      + " · modo: " + (mv.geral || "auto") + " · com modo próprio: " + Object.keys(mv.disc || {}).length
      + " · dias/sem: " + (typeof hubPref === "function" ? hubPref("dias", 5) : "?")
      + " · horários por dia: " + (hrGrade() ? horasTexto(hrGrade().total) + "/sem · " + hrResumoLog(hrLer().dias) : hrLer() ? "guardados, desligados" : "não"));
  } catch (e) {}
}
function diagErros(L) {
  const G = rtErrosAgrupados(rtTudo({}));
  if (!G.length) { L.push("nenhum erro no registro"); return; }
  G.slice(0, 15).forEach((g) => {
    L.push("×" + g.n + "  " + g.msg);
    L.push("    " + diagQuando(g.primeira) + (g.n > 1 ? " → " + diagQuando(g.ultima) : "") + " · versões: " + (g.versoes.join(", ") || "não registrada")
      + " · na versão atual: " + (g.versoes.indexOf(VERSAO) >= 0 ? "SIM" : g.versoes.length ? "não" : "? (versão não registrada)") + (g.fonte !== "app" ? " · origem: " + g.fonte : ""));
    if (g.pilha) L.push("    " + g.pilha);
  });
  if (G.length > 15) L.push("… e mais " + (G.length - 15) + " tipo(s)");
}

function montarDiagnostico() {
  const L = [];
  let raw = "", r = null;
  const sec = (tit) => { L.push(""); L.push("--- " + tit + " ---"); };
  bloco(L, () => {
    const foco = textoEmFoco();
    raw = foco.txt || "";
    const hj = diagQuando(Date.now());
    L.push("EasyAnkiCards " + VERSAO + " — diagnóstico de " + hj.slice(0, 5) + "/" + new Date().getFullYear() + hj.slice(5) + " (" + diagFuso() + ")");
  });
  sec("RESUMO");
  bloco(L, () => diagResumo(L));
  sec("AMBIENTE");
  bloco(L, () => {
    const nav = navigator.userAgent.match(/(Chrome|Firefox|Safari|Edg|SamsungBrowser)\/[\d.]+/);
    const pwa = matchMedia("(display-mode: standalone)").matches ? "PWA instalado" : "navegador";
    L.push("app: " + VERSAO + " · idioma " + (LANG || "pt") + " · " + (nav ? nav[0] : navigator.platform) + " · " + pwa + " · código da sessão: " + SESSAO);
    L.push("tela: " + (window.innerWidth || "?") + "×" + (window.innerHeight || "?") + " · " + (navigator.onLine === false ? "OFFLINE" : "online") + " · fuso " + diagFuso());
    /* DE QUAL VERSÃO O SERVICE WORKER ESTÁ SERVINDO — distingue "o servidor não atualizou" de "o worker antigo ainda
     * está no controle" */
    if (swDiagUltimo) L.push(swLinhaDiagnostico(swDiagUltimo));
  });
  sec("ARMAZENAMENTO");
  L.push("Armazenamento: " + estadoArmazen);
  bloco(L, () => diagMaioresChaves(L));
  sec("BACKUP");
  bloco(L, () => diagBackup(L));
  sec("IA E CONEXÃO DO CLAUDE");
  bloco(L, () => rclRelatorio(L));
  sec("EDITAIS");
  bloco(L, () => diagEditais(L));
  sec("TELA");
  bloco(L, () => {
    /* "Onde" fala da bancada (cartões/edital): num relatório de Questões, Leis ou Material ela só confunde */
    if (DIAG_ASSUNTOS_COM_TEXTO.indexOf(diagAssunto) >= 0) L.push("Onde: " + textoEmFoco().onde);
  });
  bloco(L, () => {
    if (ultimoAjuste) {
      const f = (s) => s.cartoes + " cartões, " + s.avisos + " avisos, "
        + s.suspeitos + " a verificar, " + s.saibaMais + " linhas de Saiba mais";
      L.push("Última correção: " + ultimoAjuste.acao);
      L.push("  antes:  " + f(ultimoAjuste.antes));
      L.push("  depois: " + f(ultimoAjuste.depois)
        + (ultimoAjuste.bloqueado ? "  [BLOQUEADA: perderia " + ultimoAjuste.bloqueado + "]" : ""));
    } else L.push("Última correção: nenhuma nesta sessão");
  });
  bloco(L, () => {
    L.push("Modo: " + (typeof modoAtual !== "undefined" ? modoAtual : "?"));
    diagEdital(L);
  });
  /* (19.197.0) o resumo pela IA aberto (ou o último desta sessão): o mesmo relatório do botão 📋 da janela */
  bloco(L, () => { if (typeof riaDiagLinhas === "function") riaDiagLinhas().forEach((s) => L.push(s)); });
  bloco(L, () => {
    if (textoEmFoco().edital) return;   /* já contado acima */
    r = resumoTexto(raw);
    L.push("Agora (bancada de cartões): " + r.cartoes + " cartões, " + r.avisos + " avisos, " + r.suspeitos
      + " a verificar, " + r.saibaMais + " linhas de Saiba mais, " + r.titulos
      + " títulos, " + r.tags + " tags");
  });
  bloco(L, () => {
    if (textoEmFoco().edital) return;
    const det = detectoresAtivos(raw);
    L.push("Detectores acesos: " + (det.length ? det.join(", ") : "nenhum"));
  });
  bloco(L, () => {
    if (textoEmFoco().edital) return;
    const p = parseText(raw, []);
    (p.warnings || []).slice(0, 6).forEach((w, i) =>
      L.push("  aviso L" + (p.warnLines || [])[i] + ": " + w));
    p.cards.filter((c) => c.issues.length).slice(0, 6).forEach((c) =>
      L.push("  cartão L" + c.line + ": " + c.issues[0]));
    const presos = cartoesDependentes(p);
    if (presos.length) L.push("  presos à prova de origem: " + presos.length
      + " (primeiro na L" + presos[0].line + ")");
  });
  sec("ERROS (agrupados, de todo o registro)");
  bloco(L, () => diagErros(L));
  L.push("");
  /* O REGISTRO SAI DO MESMO FILTRO QUE A PRÉVIA E A LINHA DO TEMPO USAM (assunto × período × gravidade) */
  const rel = rtRelatorio(rtOpcoesAtuais());
  const nomeAss = t("diag_ass_" + diagAssunto);
  L.push("--- REGISTRO (assunto: " + nomeAss
    + " · período: " + t("diag_per_" + regPeriodo)
    + (diagGravidade === "problemas" ? " · só erros e avisos" : "")
    + " · " + rel.n + " eventos) ---");
  bloco(L, () => L.push("cobertura: " + rtCobertura().map((c) => c.nome + " " + c.n + "/" + c.max + (c.n ? " desde " + c.desde : "") + (c.cheio ? " (cheio)" : "")).join(" · ")));
  bloco(L, () => L.push(rel.n ? rel.texto : t("log_empty_assunto", { a: nomeAss })));
  L.push("");
  /* O REGISTRO DA VINCULAÇÃO, com os mesmos filtros */
  try {
    if ((diagAssunto === "tudo" || diagAssunto === "edital")
        && diagGravidade !== "problemas"
        && typeof vzLogLer === "function") {
      const todas = vzLogLer();
      const dias = rtOpcoesAtuais().dias;
      const doPeriodo = todas.filter((x) => rtDentroDoPeriodo(rtInstante(x.q), dias));
      if (doPeriodo.length) {
        L.push("--- VINCULAÇÃO ENTRE EDITAIS ("
               + (doPeriodo.length === todas.length
                  ? doPeriodo.length + " etapas registradas"
                  : doPeriodo.length + " etapas no período, de " + todas.length + " registradas")
               + ") ---");
        L.push(vzLogTexto(doPeriodo));
        L.push("");
      }
    }
  } catch (e) {}
  bloco(L, () => {
    L.push("--- TEXTO (" + raw.split(/\r?\n/).length + " linhas, " + raw.length + " caracteres) ---");
    L.push(raw.length > DIAG_MAX
      ? raw.slice(0, DIAG_MAX) + "\n[...cortado, " + (raw.length - DIAG_MAX) + " caracteres a mais]"
      : raw);
  });
  return L.join("\n");
}


/* ------------------------------------------------------------------
 * DIAGNÓSTICO — um botão só
 *
 * Eram dois links no rodapé ("Diagnóstico" e "Registro") que copiavam
 * cegamente para a área de transferência. Quem clicava não via o que
 * levava, e a diferença entre os dois não estava escrita em lugar nenhum.
 * Agora é um painel: explica cada bloco, MOSTRA o relatório antes de sair
 * da tela, e daí você copia ou baixa.
 * ------------------------------------------------------------------ */
let diagTexto = "";

function pintarDiagnostico(txt) {
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return esc(txt).split("\n").map((l) => {
    if (/^---.*---$/.test(l.trim())) return '<span class="d-sec">' + l + "</span>";
    if (/\[(ERRO|BLOQUEIO|APAGAR)\]|\[falhou ao montar/.test(l))
      return '<span class="d-err">' + l + "</span>";
    if (/^(EasyAnkiCards |Onde:|Armazenamento:|Agora:|Detectores|Última correção)/.test(l))
      return '<span class="d-cab">' + l + "</span>";
    return l;
  }).join("\n");
}

/* Feedback no próprio botão: o toast some rápido e, num diálogo cheio de
 * texto, passa despercebido. O rótulo confirma onde a mão estava. */
function confirmarBotao(id, chave) {
  const b = $(id);
  const antes = b.textContent;
  b.textContent = "✓ " + t(chave);
  b.disabled = true;
  setTimeout(() => { b.textContent = antes; b.disabled = false; }, 1800);
}

/* O texto dos cartões só tem o que dizer nos relatórios da bancada
 * (cartões, edital) ou no geral — em Questões, Leis e Material ele é
 * ruído: a caixa some e o texto não vai. */
const DIAG_ASSUNTOS_COM_TEXTO = ["tudo", "cartoes", "edital"];

function montarPainelDiag() {
  const temTexto = DIAG_ASSUNTOS_COM_TEXTO.indexOf(diagAssunto) >= 0;
  if ($("diagOpTexto")) $("diagOpTexto").hidden = !temTexto;
  const comTexto = temTexto && $("chkDiagTexto").checked;
  let txt = montarDiagnostico();
  if (!comTexto) {
    const corte = txt.indexOf("\n--- TEXTO");
    /* nos assuntos sem bancada o bloco simplesmente não existe; nos
     * outros, fica dito que foi deixado de fora */
    if (corte > 0) txt = txt.slice(0, corte)
      + (temTexto ? "\n--- TEXTO (não incluído a pedido) ---" : "");
  }
  /* OS DADOS DO APARELHO SAEM SE A PESSOA QUISER: a primeira linha (versão
   * e sessão) fica sempre — sem ela ninguém sabe de que versão é o relato —
   * e o resto do cabeçalho (navegador, armazenamento, estado) vai embora. */
  if ($("chkDiagAparelho") && !$("chkDiagAparelho").checked) {
    const ini = txt.indexOf("\n--- AMBIENTE"), fimA = txt.indexOf("\n--- BACKUP");
    if (ini > 0 && fimA > ini) txt = txt.slice(0, ini) + "\n\n(dados do aparelho não incluídos a pedido)" + txt.slice(fimA);
  }
  /* MASCARAR ANTES DE QUALQUER COISA.
   *
   * Este relatório existe para ser copiado e mandado para alguém — é o
   * único texto do aplicativo cujo destino é sair daqui. A chave da IA
   * vive no mesmo armazenamento e pode aparecer num trecho colado, numa
   * URL de erro ou no diagnóstico de rede. Uma chave vazada vira
   * cobrança na fatura de quem a gerou, e o custo de mascarar é uma
   * expressão regular. Mascara na variável, não só na tela: é a
   * variável que o botão de copiar e o de baixar usam. */
  if (typeof rtMascarar === "function") txt = rtMascarar(txt);
  diagTexto = txt;
  $("diagPre").innerHTML = pintarDiagnostico(txt);
  diagPintarPeriodos();
  /* assunto e gravidade (com as contagens) e a linha do tempo, sempre do
   * mesmo filtro que acabou de gerar o texto */
  try { rtPintar(); } catch (e) {}

  /* Diz, em cima e por extenso, SOBRE O QUÊ é este relatório (o assunto
   * que a pessoa escolheu — não mais a "bancada", que só existia para
   * edital e cartões) e quanto ele leva. */
  const alvo = $("diagAlvo");
  alvo.innerHTML = "";
  const rot = document.createElement("span");
  rot.textContent = t("diag_alvo_rot");
  const nome = document.createElement("b");
  nome.textContent = t("diag_ass_" + diagAssunto);
  const conta = document.createElement("span");
  conta.className = "da-conta";
  conta.textContent = t("diag_alvo_conta", {
    e: rtRelatorio(rtOpcoesAtuais()).n,
    c: txt.length,
  });
  alvo.append(rot, nome, conta);
}

let swDiagUltimo = null;

/* O ASSUNTO COM QUE O DIAGNÓSTICO ABRE: o de onde a pessoa veio. Quem está
 * numa questão quer o registro das questões; quem está na lei, o das
 * leis; no edital, o do edital. Só o rodapé geral abre em "tudo". */
function diagAssuntoPadrao() {
  const aberto = (id) => { const d = $(id); return !!(d && d.open); };
  if (aberto("dlgLeiSeca") || aberto("dlgLeiLog")) return "leis";
  if (aberto("dlgQsResponder") || aberto("dlgQuestoes")) return "questoes";
  if (typeof modoAtual !== "undefined" && modoAtual === "edital") return "edital";
  return "tudo";
}

/* opc = { assunto, gravidade } de quem chama por um botão "ver registro";
 * sem nada, abre no assunto do lugar de onde a pessoa veio. */
async function abrirDiagnostico(opc) {
  const pedido = (opc && typeof opc === "object") ? opc : {};
  await medirArmazenamento();
  /* consultado ANTES de montar o texto: o relatório que se copia tem de
   * trazer isto, que é a primeira coisa a olhar quando "a versão não
   * mudou" */
  try { swDiagUltimo = await swDiagnostico(); } catch (e) { swDiagUltimo = null; }
  /* os filtros nascem já no assunto certo (ver diagAssuntoPadrao) */
  rtIniciarTela({
    assunto: pedido.assunto || diagAssuntoPadrao(),
    gravidade: pedido.gravidade,
  });
  /* (19.85.0) o texto dos cartões só vai marcado num relatório de Cartões: nos outros é ruído e conteúdo pessoal à toa */
  if ($("chkDiagTexto")) $("chkDiagTexto").checked = diagAssunto === "cartoes";
  /* "Compartilhar" só aparece onde o aparelho tem folha de compartilhamento */
  if ($("btnDiagCompartilhar")) $("btnDiagCompartilhar").hidden = !diagPodeCompartilhar();
  const g = $("diagTempo");
  /* A LINHA DO TEMPO NASCE FECHADA: ela é para quando a pergunta é "o
   * que aconteceu antes disto?", e mostrá-la sempre empurraria o
   * relatório — que é o que se copia — para baixo de quatrocentas
   * linhas. */
  if (g) g.open = false;
  montarPainelDiag();
  diagPintarConsertos();
  try { rclPintar(); } catch (e) { reg("ERRO", "não montei os Registros da IA", (e && e.message) || ""); }
  try { if (typeof relPintarDiag === "function") relPintarDiag(); } catch (e) { reg("ERRO", "não montei Reportar e Melhorias", (e && e.message) || ""); }
  reg("DIAGNOSTICO", "painel aberto",
      rtRelatorio(rtOpcoesAtuais()).n + " eventos, assunto: " + diagAssunto);
  abrirModal("dlgDiagnostico");
}

/* (19.292.0) O QUE O APP CONSERTA SOZINHO, no alto do diagnóstico: hoje, os tópicos que citam uma lei da biblioteca sem
 * estar ligados a ela (o aviso "Vínculos de lei"). Um toque liga todos, de todos os editais em andamento. */
function diagPintarConsertos() {
  const cx = $("diagConsertos");
  if (!cx) return;
  cx.innerHTML = "";
  let P = [];
  try { P = typeof lvPendencias === "function" ? lvPendencias() : []; } catch (e) { P = []; }
  cx.hidden = !P.length;
  if (!P.length) return;
  const p = document.createElement("p");
  p.className = "diag-conserto-txt";
  p.textContent = t("diag_lv_txt", { n: P.length });
  const b = document.createElement("button");
  b.type = "button";
  b.id = "btnDiagLigarTodas";
  b.className = "btn btn-verde";
  const nPares = typeof lvParesPendentes === "function" ? lvParesPendentes().length : P.length;
  b.textContent = t("diag_lv_bt", { n: nPares });
  b.onclick = async () => {
    const n = await lvLigarTodasPendentes("diagnóstico");
    if (n) { montarPainelDiag(); diagPintarConsertos(); }
  };
  cx.append(p, b);
}

$("btnDiagnostico").onclick = () => abrirDiagnostico();
$("chkDiagTexto").onchange = montarPainelDiag;
$("chkDiagAparelho").onchange = montarPainelDiag;
if ($("diagTempo")) $("diagTempo").addEventListener("toggle", () => rtPintar());
/* botões de período, ao lado das outras opções do diagnóstico */
function diagPintarPeriodos() {
  const cx = $("diagPeriodos");
  if (!cx) return;
  cx.innerHTML = "";
  REG_PERIODOS.forEach((p) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn-min" + (regPeriodo === p ? " mat-ligado" : "");
    b.textContent = t("diag_per_" + p);
    b.title = t("diag_per_ajuda");
    b.setAttribute("aria-pressed", regPeriodo === p ? "true" : "false");
    /* só refiltra: não reabre o diálogo nem mede o armazenamento de novo */
    b.onclick = () => {
      regPeriodo = p;
      montarPainelDiag();
    };
    cx.append(b);
  });
}

$("btnDiagFechar").onclick = () => $("dlgDiagnostico").close();
if ($("btnSwForcar")) {
  $("btnSwForcar").onclick = async () => {
    const r = await swForcarAtualizacao();
    if (r === "trocou") return;               /* a página recarrega sozinha */
    if (r === "limpou") return;
    if (r !== "desistiu") await uiAlert(t("sw_forcou"));
  };
}
$("btnDiagCopiar").onclick = async () => {
  try {
    await navigator.clipboard.writeText(diagTexto);
    confirmarBotao("btnDiagCopiar", "diag_copiado");
    toast("toast_diag_copied");
  } catch (e) { uiAlert(t("toast_copy_fail")); }
};

/* nome com data e hora: dois relatórios do mesmo dia não se sobrescrevem */
function diagNomeArquivo() {
  const d = new Date();
  const car = (n) => String(n).padStart(2, "0");
  return "easyankicards-diagnostico-" + d.getFullYear() + car(d.getMonth() + 1)
    + car(d.getDate()) + "-" + car(d.getHours()) + car(d.getMinutes()) + ".txt";
}

/* "ENVIAR": a folha de compartilhamento do aparelho (e-mail, WhatsApp…),
 * onde ela existe. Preferimos mandar como arquivo .txt; se o aparelho só
 * aceitar texto, vai o texto. O botão fica escondido onde não há
 * navigator.share — copiar e baixar continuam sendo o caminho. */
function diagPodeCompartilhar() {
  return typeof navigator !== "undefined" && typeof navigator.share === "function";
}
if ($("btnDiagCompartilhar")) {
  $("btnDiagCompartilhar").hidden = !diagPodeCompartilhar();
  $("btnDiagCompartilhar").onclick = async () => {
    if (!diagPodeCompartilhar()) return;
    const nome = diagNomeArquivo();
    const dados = { title: "EasyAnkiCards — diagnóstico" };
    try {
      const arq = new File([diagTexto], nome, { type: "text/plain" });
      if (navigator.canShare && navigator.canShare({ files: [arq] })) dados.files = [arq];
    } catch (e) {}
    if (!dados.files) dados.text = diagTexto;
    try {
      await navigator.share(dados);
      reg("DIAGNOSTICO", "compartilhado", diagAssunto + (dados.files ? " (arquivo)" : " (texto)"));
      confirmarBotao("btnDiagCompartilhar", "diag_compartilhado");
    } catch (e) {
      /* fechar a folha sem escolher é AbortError — não é falha */
      if (!e || e.name !== "AbortError") uiAlert(t("toast_copy_fail"));
    }
  };
}
$("btnDiagBaixar").onclick = () => {
  const nome = diagNomeArquivo();
  const url = URL.createObjectURL(new Blob([diagTexto], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  reg("DIAGNOSTICO", "baixado", nome + " (" + diagAssunto + ")");
  confirmarBotao("btnDiagBaixar", "diag_baixado");
  toast("toast_diag_saved");
};

/* Janela genérica de texto: título + caixa somente-leitura + copiar. Serve
 * a qualquer prompt novo sem precisar de um diálogo próprio para cada um. */
function abrirTextoSimples(titulo, texto) {
  $("dlgTextoTit").textContent = titulo;
  $("dlgTextoCorpo").value = texto;
  abrirModal("dlgTexto");
  $("dlgTextoCorpo").select();
}
$("btnDlgTextoFechar").onclick = () => $("dlgTexto").close();
$("btnDlgTextoCopiar").onclick = async () => {
  try { await navigator.clipboard.writeText($("dlgTextoCorpo").value); toast("toast_copied"); }
  catch (e) { uiAlert(t("toast_copy_fail")); }
};

attachTip($("btnDiagnostico"), "tip_diag");


/* Mantém a versão MAIS COMPLETA de cada grupo (mais resposta e mais "Saiba mais"; empate fica com
 * a primeira) e manda as demais para a gaveta. Até a 19.140 ficava sempre a PRIMEIRA — e a segunda
 * rodada da IA, muitas vezes a de explicação melhor, ia para a gaveta (19.141.0). Não apaga: a
 * gaveta guarda, o "Desfazer recorte" volta, e "Ver no texto" no grupo deixa escolher outra. */
async function recortarDuplicados(grupos) {
  const extras = grupos.flatMap((g) => { const fica = versaoMaisCompleta(g); return g.filter((c) => c !== fica); });
  if (!extras.length) return;
  if (!(await uiConfirm(t("confirm_dup_cut", { n: extras.length, g: grupos.length })))) return;
  recortarExtras(extras);
  reg("RECORTAR", extras.length + " repetida(s) de " + grupos.length + " grupo(s)",
      recortes.length + " na gaveta");
  toast(t("toast_dup_cut", { n: extras.length }));
}

/* Tira do texto, de uma vez, os cartões dados e guarda cada bloco na gaveta. */
function recortarExtras(extras) {
  // de baixo para cima: tirar um bloco muda a numeração dos de cima
  const ordenados = [...extras].sort((a, b) => b.line - a.line);
  marcarDesfazer("undo_recorte");
  const linhas = $("editor").value.split("\n");
  ordenados.forEach((c) => {
    const b = blocoDoCartao(linhas, c.line);
    recortes.push(linhas.slice(b.ini, b.fim + 1).join("\n"));
    linhas.splice(b.ini, b.fim - b.ini + 1);
  });
  $("editor").value = linhas.join("\n").replace(/\n{3,}/g, "\n\n").replace(/^\n+/, "");
  salvarRecortes();
  autoSalvar();
  preview();
}

/* "Ficar com esta" no painel do grupo: a escolhida fica, as outras do grupo vão para a gaveta. */
function ficarComVersao(grupo, escolhida) {
  const extras = grupo.filter((c) => c !== escolhida);
  if (!extras.length) return;
  recortarExtras(extras);
  reg("RECORTAR", "ficou a da linha " + escolhida.line + "; " + extras.length + " na gaveta",
      recortes.length + " na gaveta");
  toast(t("toast_ficou", { n: extras.length }));
}


/* ===================================================================
 * PAINEL DE FOCO  (v8.39)
 * "Ver no texto" só rolava o editor até a linha. Numa parede de 180
 * linhas isso é quase nada: você chega perto do problema e ainda tem de
 * achá-lo. Aqui o cartão inteiro é isolado ao lado do painel esquerdo,
 * com o TRECHO errado grifado, e dá para consertar sem sair dali.
 * Também navega entre os problemas — quase nunca há só um.
 * =================================================================== */
let focoLista = [];      // [{ linha, msg }] de todos os problemas
let focoAtual = -1;
let focoBloco = null;    // { ini, fim } do bloco no editor

/* Todos os problemas apontáveis, em ordem de linha. */
function problemasNavegaveis() {
  const r = ultimoResult || parseAtual();
  const raw = $("editor").value;
  const { achados } = problemasDoTexto(raw, r);
  const grupos = gruposDuplicados(r);
  const linhasDeGrupo = new Set(grupos.flatMap((g) => g.map((c) => c.line)));
  // linha que já é coberta por um grupo não vira item próprio: senão o
  // mesmo problema apareceria duas vezes na navegação
  const lista = achados.filter((p) => !linhasDeGrupo.has(p.n))
    .map((p) => ({ tipo: "linha", linha: p.n, msg: p.msg }));
  // frentes repetidas entram como GRUPO: no foco elas aparecem lado a lado,
  // porque a decisão ali é comparar e escolher qual fica
  grupos.forEach((g) => {
    lista.push({ tipo: "grupo", linha: g[0].line, fronts: g.map((c) => c.front),
      msg: t("crit_dup", { n: g.length, linhas: g.map((c) => c.line).join(", "),
        f: g[0].front.slice(0, 60) }) });
  });
  /* as parecidas também entram como grupo, no mesmo painel lado a lado (19.141.0) */
  gruposParecidos(r).forEach((g) => {
    lista.push({ tipo: "grupo", parecidas: true, linha: g[0].line, fronts: g.map((c) => c.front),
      msg: t("foco_parecidas_aviso", { n: g.length, linhas: g.map((c) => c.line).join(", ") }) });
  });
  return lista.sort((a, b) => a.linha - b.linha);
}

function posicionarFoco() {
  const el = $("focoCartao");
  const esq = $("painelEsquerdo");
  if (!el || !esq || !esq.getBoundingClientRect) return;
  const r = esq.getBoundingClientRect();
  const largo = matchMedia("(min-width:761px)").matches;
  if (!largo) return;                       // no celular o CSS manda
  el.style.left = Math.round(r.right + 12) + "px";
  el.style.top = Math.round(Math.max(70, r.top)) + "px";
}

function escaparHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/* O bloco com as marcas viradas em <mark>. */
function blocoMarcado(bloco) {
  const ms = marcasUnidas(bloco);
  if (!ms.length) return escaparHtml(bloco);
  let saida = "", pos = 0;
  ms.forEach((m) => {
    saida += escaparHtml(bloco.slice(pos, m.ini))
      + "<mark>" + escaparHtml(bloco.slice(m.ini, m.fim)) + "</mark>";
    pos = m.fim;
  });
  return saida + escaparHtml(bloco.slice(pos));
}

function abrirFoco(linha, msg, soParecidas) {
  focoLista = problemasNavegaveis();
  /* o grupo de parecidas pode começar na mesma linha de um de idênticas: o aviso diz qual quer */
  focoAtual = focoLista.findIndex((p) => p.linha === linha && !!p.parecidas === !!soParecidas);
  if (focoAtual < 0) focoAtual = focoLista.findIndex((p) => p.linha === linha);
  if (focoAtual < 0) focoLista.unshift({ linha, msg: msg || "" }), focoAtual = 0;
  mostrarFoco();
}

function mostrarFoco() {
  const item = focoLista[focoAtual];
  if (!item) { fecharFoco(); return; }
  if (item.tipo === "grupo") { mostrarFocoGrupo(item); return; }
  const linhas = $("editor").value.split("\n");
  const r = parseAtual();
  // acha o cartão dono da linha; se não houver, mostra a linha sozinha
  const dono = r.cards.find((c) => {
    const b = blocoDoCartao(linhas, c.line);
    return item.linha - 1 >= b.ini && item.linha - 1 <= b.fim;
  });
  focoBloco = dono ? blocoDoCartao(linhas, dono.line)
                   : { ini: item.linha - 1, fim: item.linha - 1 };
  const bloco = linhas.slice(focoBloco.ini, focoBloco.fim + 1).join("\n");

  $("focoTitulo").textContent = t("foco_titulo", { n: item.linha });
  $("focoAviso").textContent = item.msg || "";
  $("focoMarcado").innerHTML = blocoMarcado(bloco);
  $("focoEditor").value = bloco;
  $("focoConta").textContent = (focoAtual + 1) + "/" + focoLista.length;
  $("btnFocoAnterior").disabled = focoAtual <= 0;
  $("btnFocoProximo").disabled = focoAtual >= focoLista.length - 1;
  verFoco(false);                       // começa em leitura
  $("focoCartao").style.display = "";
  posicionarFoco();
  irParaLinha(item.linha);              // o editor acompanha
}

/* alterna entre ler (com grifo) e editar (textarea) */
function verFoco(editando) {
  $("focoGrupo").style.display = "none";
  $("focoMarcado").style.display = editando ? "none" : "";
  $("focoEditor").style.display = editando ? "" : "none";
  $("btnFocoAplicar").style.display = editando ? "" : "none";
  $("btnFocoEditar").style.display = editando ? "none" : "";
  if (editando) $("focoEditor").focus();
}

function fecharFoco() {
  $("focoCartao").style.display = "none";
  focoBloco = null;
}

function aplicarFoco() {
  if (!focoBloco) return;
  const novo = $("focoEditor").value;
  const linhas = $("editor").value.split("\n");
  colagemAnterior = { texto: $("editor").value };
  linhas.splice(focoBloco.ini, focoBloco.fim - focoBloco.ini + 1, ...novo.split("\n"));
  $("editor").value = linhas.join("\n");
  $("btnDesfazerColagem").disabled = false;
  reg("FOCO", "cartão da linha " + (focoLista[focoAtual] || {}).linha + " editado no foco");
  autoSalvar();
  preview();
  // a lista de problemas mudou: recalcula e fica no mesmo lugar, se ainda houver
  const antes = focoAtual;
  focoLista = problemasNavegaveis();
  if (!focoLista.length) { fecharFoco(); toast("foco_resolvido"); return; }
  focoAtual = Math.min(antes, focoLista.length - 1);
  mostrarFoco();
  toast("foco_aplicado");
}

/* Modo grupo: as repetidas (ou as parecidas) empilhadas, marcada como FICA a mais completa — a
 * mesma que o recorte em lote manteria. Cada uma tem "Ficar com esta" (as outras do grupo vão
 * para a gaveta), Recortar (só ela vai para a gaveta) e Excluir. A escolha é do usuário. */
function mostrarFocoGrupo(item) {
  const r = parseAtual();
  const grupo = (item.parecidas ? gruposParecidos(r) : gruposDuplicados(r))
    .find((g) => g.some((c) => item.fronts.includes(c.front)));
  if (!grupo) {                       // resolvido enquanto o painel estava aberto
    focoLista = problemasNavegaveis();
    if (!focoLista.length) { fecharFoco(); toast("foco_resolvido"); return; }
    focoAtual = Math.min(focoAtual, focoLista.length - 1);
    mostrarFoco();
    return;
  }
  item.fronts = grupo.map((c) => c.front);
  $("focoTitulo").textContent = t(item.parecidas ? "foco_parecidas_titulo" : "foco_grupo_titulo", { n: grupo.length });
  const fica = item.parecidas ? null : versaoMaisCompleta(grupo);
  $("focoAviso").textContent = item.msg;
  $("focoMarcado").style.display = "none";
  $("focoEditor").style.display = "none";
  $("btnFocoEditar").style.display = "none";
  $("btnFocoAplicar").style.display = "none";
  const box = $("focoGrupo");
  box.innerHTML = "";
  box.style.display = "";
  const linhas = $("editor").value.split("\n");
  grupo.forEach((c) => {
    const b = blocoDoCartao(linhas, c.line);
    const div = document.createElement("div");
    div.className = "foco-rep" + (c === fica ? " fica" : "");
    const cab = document.createElement("div");
    cab.className = "cab-rep";
    /* nas parecidas não há "a que fica": nem se sabe se são a mesma pergunta */
    if (!item.parecidas) {
      const selo = document.createElement("span");
      selo.className = "selo " + (c === fica ? "selo-fica" : "selo-rep");
      selo.textContent = t(c === fica ? "foco_fica" : "foco_repetida");
      cab.append(selo);
    }
    cab.append(document.createTextNode(t("card_line") + " " + c.line));
    const pre = document.createElement("pre");
    pre.textContent = linhas.slice(b.ini, b.fim + 1).join("\n");
    const acoes = document.createElement("div");
    acoes.className = "acoes-rep";
    const bRec = document.createElement("button");
    bRec.className = "btn btn-cinza btn-min";
    bRec.textContent = t("cut_btn");
    bRec.onclick = () => { recortarCartao(c); aposMexerNoGrupo(); };
    const bDel = document.createElement("button");
    bDel.className = "btn btn-del btn-min";
    bDel.textContent = t("del_btn");
    bDel.onclick = async () => { await excluirCartao(c); aposMexerNoGrupo(); };
    const bFica = document.createElement("button");
    bFica.className = "btn btn-azul btn-min";
    bFica.textContent = t("foco_ficar_com");
    bFica.onclick = () => { ficarComVersao(grupo, c); aposMexerNoGrupo(); };
    /* por último: Recortar e Excluir continuam nas mesmas posições de sempre */
    acoes.append(bRec, bDel, bFica);
    div.append(cab, pre, acoes);
    box.append(div);
  });
  $("focoConta").textContent = (focoAtual + 1) + "/" + focoLista.length;
  $("btnFocoAnterior").disabled = focoAtual <= 0;
  $("btnFocoProximo").disabled = focoAtual >= focoLista.length - 1;
  $("focoCartao").style.display = "";
  posicionarFoco();
  irParaLinha(grupo[0].line);
}

function aposMexerNoGrupo() {
  const item = focoLista[focoAtual];
  if (item && item.tipo === "grupo") mostrarFocoGrupo(item);
  else mostrarFoco();
}

$("btnFocoFechar").onclick = fecharFoco;
$("btnFocoOk").onclick = fecharFoco;
$("btnFocoEditar").onclick = () => verFoco(true);
$("btnFocoAplicar").onclick = aplicarFoco;
$("btnFocoAnterior").onclick = () => { if (focoAtual > 0) { focoAtual--; mostrarFoco(); } };
$("btnFocoProximo").onclick = () => {
  if (focoAtual < focoLista.length - 1) { focoAtual++; mostrarFoco(); }
};
window.addEventListener("resize", () => {
  if ($("focoCartao").style.display !== "none") posicionarFoco();
});

/* =====================================================================
 * O BALÃO DE AJUDA — três linhas não valem um modal
 *
 * O texto atrás do (?) tem duas ou três frases. Num <dialog> modal ele
 * escurece a tela inteira, rouba o foco, e exige um "OK" do tamanho de
 * um botão de ação para devolver a navegação — três gestos para ler uma
 * frase, e a página por baixo esquecida. Pior: interrompe exatamente
 * quem estava no meio de uma decisão e parou para conferir uma dúvida
 * pequena.
 *
 * O balão nasce colado no ícone, some ao clicar em qualquer outro
 * lugar, no Esc, ou ao tocar no (?) de novo. Não bloqueia nada: o que
 * está atrás dele continua legível, que é o ponto de uma dica.
 *
 * ELE É POSICIONADO EM PIXEL, e não com CSS relativo, porque os (?)
 * moram dentro de <dialog> e de barras roláveis, onde "position:
 * absolute" acaba ancorado no contêiner errado.
 * ===================================================================== */
let dicaBalao = null;

function dicaFechar() {
  if (dicaBalao && dicaBalao.parentNode) dicaBalao.parentNode.removeChild(dicaBalao);
  dicaBalao = null;
}

function dicaAberta() { return !!dicaBalao; }
function dicaTexto() { return dicaBalao ? String(dicaBalao.textContent || "") : ""; }

function dicaMostrar(alvo, texto) {
  /* TOCAR NO MESMO (?) FECHA. Sem isto o único jeito de sair seria
   * clicar fora, e o ícone viraria um botão que só liga. */
  const mesmo = dicaBalao && dicaBalao.__alvo === alvo;
  dicaFechar();
  if (mesmo || !alvo) return null;

  const b = document.createElement("div");
  b.className = "dica-balao";
  b.setAttribute("role", "tooltip");
  b.__alvo = alvo;
  const p = document.createElement("div");
  p.className = "dica-txt";
  p.textContent = String(texto || "");
  const x = document.createElement("button");
  x.type = "button";
  x.className = "dica-x";
  x.textContent = "✖";
  x.title = (typeof t === "function") ? t("help_close") : "fechar";
  x.setAttribute("aria-label", x.title);
  x.onclick = dicaFechar;
  b.append(x, p);
  /* DENTRO DO DIÁLOGO, quando há um aberto.
   *
   * Um <dialog> aberto por showModal() vive na TOP LAYER do navegador,
   * que fica acima de todo o resto da página independentemente de
   * z-index — "z-index: 9999" no balão não vence, porque nem estão na
   * mesma disputa. Pendurado no <body>, o balão da ajuda saía ATRÁS da
   * caixa que o abriu: visível pela borda, ilegível, e sem jeito de
   * trazer para a frente por CSS.
   *
   * Pendurando-o no próprio diálogo, ele entra na top layer junto. A
   * posição continua em pixel de viewport (position: fixed), então a
   * conta de onde ele fica não muda. */
  let casa = document.body;
  try {
    if (alvo.closest) casa = alvo.closest("dialog") || document.body;
  } catch (e) { casa = document.body; }
  casa.append(b);
  b.__casa = casa;

  /* CABER NA TELA. O balão tem largura fixa; encostado na direita ele
   * sairia da janela num telefone, então recua até caber. */
  const r = (alvo.getBoundingClientRect && alvo.getBoundingClientRect()) || null;
  const larg = 300;
  const jan = (typeof window !== "undefined" && window.innerWidth) || 360;
  if (r) {
    const esq = Math.max(8, Math.min(r.left, jan - larg - 8));
    b.style.left = esq + "px";
    b.style.top = (r.bottom + 6) + "px";
  }
  dicaBalao = b;
  return b;
}

/* Liga um (?) ao seu texto. Um lugar só, para os três (ou trinta) que
 * existirem: dica escrita em cada botão é dica que diverge. */
function dicaLigar(idBotao, chave) {
  const b = $(idBotao);
  if (!b) return;
  b.onclick = (ev) => {
    if (ev && ev.stopPropagation) ev.stopPropagation();
    dicaMostrar(b, (typeof t === "function") ? t(chave) : chave);
  };
}

if (typeof document !== "undefined" && document.addEventListener) {
  document.addEventListener("click", () => { if (dicaBalao) dicaFechar(); });
  document.addEventListener("keydown", (e) => {
    if (e && e.key === "Escape" && dicaBalao) dicaFechar();
  });
}

/* =====================================================================
 * QUANDO A ATUALIZAÇÃO NÃO CHEGA
 *
 * Já aconteceu duas vezes: os arquivos novos sobem para o servidor e o
 * aplicativo continua mostrando os antigos. A causa quase nunca é o
 * código — é uma destas três, e nenhuma delas aparece na tela:
 *
 *  1. o service worker ATIVO é o antigo, e o novo está em espera;
 *  2. o próprio "sw.js" veio do cache do navegador, então nem o novo
 *     worker foi visto;
 *  3. o servidor ainda serve a versão anterior (propagação).
 *
 * Sem saber em qual delas se está, a pessoa recarrega a página dez
 * vezes — que é justamente o gesto que não resolve nenhuma das três.
 *
 * Estas duas funções dão nome ao estado e uma saída. A saída forte
 * DESREGISTRA o worker e apaga os caches: é a única que resolve o caso
 * 2, e é segura porque nada do que a pessoa estudou vive ali — os
 * caches guardam os arquivos do programa, e os dados moram no
 * localStorage, que não é tocado.
 * ===================================================================== */
async function swDiagnostico() {
  const fora = { suporta: "serviceWorker" in navigator, app: VERSAO,
                 ativo: null, esperando: null, estado: "" };
  if (!fora.suporta) { fora.estado = "sem-suporte"; return fora; }
  try {
    const reg = swReg || await navigator.serviceWorker.getRegistration();
    if (!reg) { fora.estado = "sem-registro"; return fora; }
    if (navigator.serviceWorker.controller) {
      fora.ativo = await pedirVersaoSW(navigator.serviceWorker.controller);
    }
    if (reg.waiting) fora.esperando = await pedirVersaoSW(reg.waiting);
  } catch (e) { fora.estado = "erro"; return fora; }

  if (fora.esperando && fora.esperando !== fora.ativo) fora.estado = "esperando";
  else if (fora.ativo && fora.ativo !== VERSAO) fora.estado = "atrasado";
  else if (!fora.ativo) fora.estado = "sem-controle";
  else fora.estado = "em-dia";
  return fora;
}

function swLinhaDiagnostico(d) {
  if (!d.suporta) return t("sw_diag_sem_suporte");
  const chave = "sw_diag_" + (d.estado || "erro").replace(/-/g, "_");
  return t(chave, { a: d.ativo || "?", e: d.esperando || "?", v: VERSAO });
}

/* A saída: do mais leve para o mais forte, e só o forte pergunta. */
async function swForcarAtualizacao() {
  const d = await swDiagnostico();

  /* 1. há um novo esperando: é só mandar entrar */
  if (d.estado === "esperando" && swReg && swReg.waiting) {
    swReg.waiting.postMessage("SKIP_WAITING");
    return "trocou";
  }
  /* 2. procura no servidor */
  if (swReg) {
    try { await swReg.update(); } catch (e) {}
    if (swReg.waiting) { swReg.waiting.postMessage("SKIP_WAITING"); return "trocou"; }
  }
  /* 3. o caminho forte, com pergunta: desregistra e limpa os caches */
  if (!(await uiConfirm(t("sw_forcar_conf", { a: d.ativo || "?", v: VERSAO })))) {
    return "desistiu";
  }
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
  } catch (e) {}
  try {
    const ks = await caches.keys();
    await Promise.all(ks.map((k) => caches.delete(k)));
  } catch (e) {}
  try {
    reg("APP", "atualizacao forcada",
        "worker desregistrado e caches apagados · ativo era " + (d.ativo || "?"));
  } catch (e) {}
  location.reload();
  return "limpou";
}
