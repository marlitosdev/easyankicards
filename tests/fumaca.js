/* =====================================================================
 * TESTE DE FUMAÇA
 * Carrega os quatro arquivos do app num DOM mínimo (feito à mão, sem
 * nenhuma dependência) só para responder a uma pergunta: "o app inicia
 * sem lançar erro?". Pega engano de ordem de declaração, id que não
 * existe no HTML e função ausente — coisas que o "node --check" não vê,
 * porque são erros de execução, não de sintaxe.
 * Roda junto com tests/rodar.js.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const RAIZ = path.join(__dirname, "..");
const ARQUIVOS = ["i18n.js", "parser.js", "anki.js", "app.js", "idb-guarda.js",
                  "backup.js", "backup-ui.js", "backup-auto.js", "backup-comparar.js", "backup-juntar.js", "backup-aparelhos.js", "idb-resumos.js", "idb-recibo.js", "material.js",
                  "cartao-melhorar.js", "idb-leis.js", "lei-seca.js", "lei-ui.js", "lei-nova.js", "lei-pdf.js", "leis-edital.js", "juris-conferir.js", "juris-mapa.js", "idb-questoes.js", "questoes.js", "questoes-pdf.js", "fatos.js", "cobertura-fonte.js", "preparar.js", "figuras.js", "integridade.js", "abas.js", "rascunho.js", "copiar-questao.js", "grifo.js", "tinta.js", "geracao-log.js", "registro-tudo.js", "idb-decisoes.js", "decisoes.js", "lixeira.js", "cartao-qualidade.js", "cartao-elevar.js", "gerenciador.js", "agendador-cartoes.js", "estudo-cartoes.js", "cobertura-cartoes.js", "dominio-assunto.js", "dominio-ui.js", "edital-vert-ui.js", "dominio-evolucao.js", "banca-alvo.js", "cartoes-lei.js", "horas-assunto.js", "painel-edital.js", "ramos.js", "resumo-ia.js", "resumo-paragrafo.js", "resumo-lidas.js", "pacote.js",
  "dificuldade.js",
  "plano-log.js", "analise-estudo.js", "questoes-hist.js", "questoes-ui.js",
                  "fora-da-agenda.js", "edital.js", "edital-vert.js", "editais.js", "agenda-editais.js", "horarios.js", "horarios-ui.js", "dia-pesado.js", "foco-do-dia.js", "vinculos.js", "vizinhos.js", "idb-juris.js", "juris.js", "juris-catalogo.js", "juris-ia.js", "ia-consumo.js", "juris-ui.js", "pastas.js", "pre-edital.js", "prompts-cartao.js", "cartoes-material.js", "edital-hub.js", "edital-ui.js", "guia-concurso.js", "edital-pontua.js", "discursivas.js", "discursiva-agenda.js", "lei-correcoes.js", "lei-mapa-historia.js", "revisao-360.js", "fuga.js", "mapa-mental.js", "mapa-ia.js", "mapa-curadoria.js", "mapa-imprimir.js", "lei-vinculo.js", "lei-consulta.js", "lei-importantes.js", "lei-vigencia.js", "lei-pre-ia.js", "modos.js", "conferir-material.js", "esteira.js", "esteira-decidir.js", "esteira-aprender.js", "recusas.js", "agentes.js", "ponte-mcp.js", "conectar-claude.js", "registro-ia.js", "mesmo-assunto.js", "relatar-tela.js", "relatar-fichas.js", "comandos.js", "conferir-tela.js", "pedir-ia.js", "leis-planalto.js", "lei-etapas.js", "edital-comandos.js", "plano-comandos.js", "registros-comandos.js", "assuntos-comandos.js", "topicos-comandos.js", "pastas-comandos.js", "revisar-cartoes.js", "pedidos.js", "jeito-ia.js", "pedir-gemini.js", "pedir-atalhos.js", "menu-agente.js", "ajuda-skill.js", "copiar-pedido.js"];

/* Seletor de pobre: entende "tag" e "tag[attr=valor]", que é tudo que o
 * app usa. Sem isso não dá para testar tela em lista (a bandeja de
 * recortes marca as caixas por querySelectorAll). */
function casa(el, sel) {
  /* (v19.11.0) a LISTA de seletores ("h3, h4"), como no navegador: casa com qualquer um */
  if (String(sel).indexOf(",") >= 0 && !/\[[^\]]*,/.test(String(sel))) return String(sel).split(",").some((s) => casa(el, s));
  /* aceita "tag", ".classe", "tag.classe", "[attr=valor]" e "[attr]" (só a presença).
   * ".classe" faltava, e sem ela nenhum teste conseguia perguntar se a
   * leitura do resumo desenhou o bloco certo — só dava para contar <mark>. */
  const m = String(sel).trim()
    /* (v19.11.0) tag com dígito (h3, h4): antes só letras, e "h3" nunca casava */
    .match(/^([a-zA-Z][a-zA-Z0-9]*)?((?:\.[\w-]+)*)(?:\[([\w-]+)(?:=([^\]]+))?\])?$/);
  if (!m) return false;
  const [, tag, classes, attr, valor] = m;
  if (tag && (el.tag || "").toLowerCase() !== tag.toLowerCase()) return false;
  if (classes) {
    const tem = String(el.className || "").split(/\s+/).filter(Boolean);
    for (const c of classes.split(".").filter(Boolean)) {
      if (!tem.includes(c)) return false;
    }
  }
  if (attr && valor === undefined && (el[attr] === undefined || el[attr] === null) && !(el._attrs && attr in el._attrs)) return false;
  if (attr && valor !== undefined && String(el[attr] || "") !== valor.replace(/^["']|["']$/g, "")) return false;
  return true;
}

/* =====================================================================
 * INTERPRETADOR DE HTML
 *
 * O app monta pedaços da tela escrevendo innerHTML (a leitura do resumo é
 * assim). Enquanto o stub só guardava a string, nenhum teste conseguia
 * perguntar "o gabarito virou bloco .mat-gab?" — dava para checar a string
 * com expressão regular, mas isso testa a minha regex, não o desenho.
 * jsdom resolveria, mas leva 66s para carregar neste ambiente.
 *
 * Cobre o que o app de fato gera: tags com class/id, texto, e as entidades
 * que matEscapar produz. Não é um navegador; é o suficiente para perguntar
 * sobre estrutura em vez de sobre string.
 * ===================================================================== */
const VAZIAS = new Set(["br", "hr", "img", "input", "meta", "link"]);
/* CHILDREN É UMA HTMLCollection, NÃO UM ARRAY.
 *
 * O simulador entregava um Array de verdade, com forEach, map e filter.
 * O Chrome entrega uma HTMLCollection, que tem length e índice e mais
 * nada — "(el.children || []).forEach(...)" quebra lá e passava aqui.
 *
 * Foram três defeitos reais assim, todos descobertos pelo registro de
 * erros do navegador e nenhum por teste: o menu de três pontos do
 * material, a barra do rascunho ao trocar para o teclado, e mais um.
 * Um simulador que é MAIS generoso que o navegador não simula: ele
 * esconde.
 *
 * A lista continua sendo um Array por dentro (o simulador empilha com
 * push), mas os três métodos que a HTMLCollection não tem ficam
 * apagados — chamá-los dá exatamente o erro do Chrome. */
/* SÓ o forEach. Foi o método dos defeitos reais, e é o único cujo
 * conserto do lado dos testes cabe numa linha. Os outros ficam com o
 * cadeado ESTÁTICO (E14 em estrutura.js), que varre docs/*.js e não
 * depende de nenhum teste passar por aquela linha. */
const SEM_NA_COLECAO = ["forEach"];
function colecao() {
  const a = [];
  SEM_NA_COLECAO.forEach((m) => {
    Object.defineProperty(a, m, { value: undefined, writable: true,
                                  configurable: true, enumerable: false });
  });
  return a;
}

function desescapar(s) {
  return String(s).replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
}
function interpretarHtml(txt, fazerEl) {
  const raiz = { children: colecao() };
  const pilha = [raiz];
  /* atributos COM e SEM valor: <details open> é HTML corriqueiro, e
   * enquanto o "open" não era aceito a etiqueta inteira não casava e virava
   * texto — a dica recolhível "sumia" do DOM sem nenhum erro. */
  const re = /<(\/?)([a-zA-Z][\w-]*)((?:\s+[\w-]+(?:\s*=\s*"[^"]*")?)*)\s*(\/?)>/g;
  let pos = 0, m;
  /* PARENTNODE DE VERDADE PARA QUEM NASCE DE innerHTML.
   * Sem isto, todo nó que vem de "el.innerHTML = ..." (a leitura da lei,
   * dos resumos, de qualquer painel montado por partes) tinha o pai
   * sempre nulo — closest()/contains() por baixo desse nó nunca subiam
   * nada, e insertBefore(novo, ref) não tinha como achar "ref" em
   * childNodes nenhum, porque childNodes é sempre o do PAI. "raiz" é um
   * ninho de mentira, sem elemento de verdade por trás — os filhos
   * diretos dela ganham o pai certo depois, de quem lê o retorno. */
  const texto = (s) => {
    if (!s) return;
    const no = fazerEl("", "#text");
    no._texto = desescapar(s);
    const pai = pilha[pilha.length - 1];
    pai.children.push(no);
    if (pai !== raiz) no.parentNode = pai;
  };
  while ((m = re.exec(txt)) !== null) {
    texto(txt.slice(pos, m.index));
    pos = m.index + m[0].length;
    const [, fecha, tag, attrs, sozinha] = m;
    if (fecha) {
      /* fecha o mais recente com essa tag; ignora fechamento sem par */
      for (let i = pilha.length - 1; i > 0; i--) {
        if ((pilha[i].tag || "").toLowerCase() === tag.toLowerCase()) {
          pilha.length = i; break;
        }
      }
      continue;
    }
    const el = fazerEl("", tag.toLowerCase());
    [...attrs.matchAll(/([\w-]+)(?:\s*=\s*"([^"]*)")?/g)]
      .filter(([todo]) => todo.trim())
      .forEach(([, k, v]) => {
        const val = v === undefined ? true : v;  /* <details open> => open:true */
        if (k === "class") el.className = val === true ? "" : val;
        else if (k === "id") el.id = val === true ? "" : val;
        else el[k] = val;
      });
    const pai = pilha[pilha.length - 1];
    pai.children.push(el);
    if (pai !== raiz) el.parentNode = pai;
    if (!sozinha && !VAZIAS.has(tag.toLowerCase())) pilha.push(el);
  }
  texto(txt.slice(pos));
  return raiz.children;
}
function descendentes(el, saida) {
  Array.from(el.children || []).forEach((f) => {
    saida.push(f); descendentes(f, saida);
  });
  return saida;
}

/* Elemento de mentira: aceita tudo que o app costuma fazer com um nó.
 * "registro", quando dado, é o mapa de ids VIVOS do documento — o mesmo
 * que getElementById consulta. Sem ele "id" é um campo comum, como
 * sempre foi (é o caso do body/head e dos nós que vêm de innerHTML). */
function novoEl(id, tag, registro) {
  const el = {
    tag: tag || "", value: "", _texto: "", placeholder: "",
    /* NODETYPE EXISTE NO NAVEGADOR.
     * "v && v.nodeType" e a forma corriqueira de perguntar "isto e um no
     * ou um texto?", e sem ela o simulador respondia sempre "texto":
     * um elemento passado para append virava a string "[object Object]"
     * na tela do teste e um no de verdade no navegador. Divergencia
     * silenciosa, que so aparece como celula com lixo escrito. */
    nodeType: (tag === "#text" ? 3 : 1),
    /* o navegador tem tagName em maiusculas (o codigo do app procura por "DIALOG") */
    tagName: String(tag || "").replace(/^<|>$/g, "").toUpperCase(),
    /* "hidden" NO NAVEGADOR É false POR PADRÃO, NUNCA undefined — é um
     * IDL boolean refletido. Sem essa base aqui, todo botão nascido de
     * document.createElement() (sem "hidden" no HTML e sem ninguém
     * chamar ".hidden = false" à toa, porque em produção nunca precisa)
     * media "escondido" com `!== false` e falhava por uma diferença de
     * `undefined` que não existe fora do simulador. */
    checked: false, disabled: false, readOnly: false, open: false, hidden: false,
    children: colecao(), dataset: {}, _attrs: {}, options: [], files: [], parentNode: null, scrollTop: 0, selectionStart: 0, selectionEnd: 0,
    /* "childNodes" É O NOME QUE O NAVEGADOR USA para andar a árvore
     * incluindo os nós de texto. Sem ele, quem converte uma seleção em
     * posição de caractere não descia nível nenhum e o caminho passava
     * verde sem visitar nada. Aqui é a mesma lista de "children". */
    get childNodes() { return el.children; },
    /* (v19.14.0) irmãos e primeiro filho DE VERDADE: o botão do fim da seção entra "antes do próximo título" e o sumário
     * "antes do primeiro filho" — com firstChild sempre nulo, tudo ia parar no fim, calado */
    get firstChild() { return el.children[0] || null; },
    get nextSibling() { const pai = el.parentNode; if (!pai || !pai.children) return null; const i = pai.children.indexOf(el); return i >= 0 ? pai.children[i + 1] || null : null; },
    // style aceita leitura, escrita e os métodos de CSS custom property
    style: new Proxy({ setProperty() {}, removeProperty() {}, getPropertyValue: () => "" },
      { get: (o, k) => (k in o ? o[k] : ""), set: (o, k, v) => { o[k] = v; return true; } }),
    /* classList de verdade, apoiada em className. Enquanto era no-op,
     * qualquer comportamento baseado em classe passava no teste sem ser
     * exercido — foi assim que o botao "Ampliar" leu o proprio estado do
     * DOM e ninguem viu. */
    /* textContent DE VERDADE: no navegador ele soma o texto de todos os
     * descendentes; aqui devolvia so o do proprio no, e com isso qualquer
     * verificacao sobre o conteudo de um painel montado por partes passava
     * lendo string vazia. Foi assim que "a agenda mostra horario?" ficou
     * sem resposta possivel. Escrever continua limpando os filhos. */
    get textContent() {
      if (el.children.length)
        return el._texto + Array.from(el.children)
          .map((c) => (c && c.textContent) || "").join("");
      return el._texto;
    },
    set textContent(v) { el._texto = v == null ? "" : String(v); el.children = colecao(); },
    classList: {
      _l: () => (el.className || "").split(/\s+/).filter(Boolean),
      _set(v) { el.className = v.join(" "); },
      contains(c) { return this._l().includes(c); },
      add(...cs) { const l = this._l(); cs.forEach((c) => { if (!l.includes(c)) l.push(c); }); this._set(l); },
      remove(...cs) { this._set(this._l().filter((x) => !cs.includes(x))); },
      toggle(c, force) {
        const tem = this.contains(c);
        const q = force === undefined ? !tem : !!force;
        if (q) this.add(c); else this.remove(c);
        return q;
      },
    },
    /* PAI DE VERDADE. "parentNode" nascia null e ninguem o atualizava,
     * entao "closest" nao tinha por onde subir e removeChild nao tinha
     * o que remover. Foi o que deixou o balao da ajuda passar verde
     * pendurado no lugar errado: o codigo caia no catch, ia para o
     * body, e o teste nao tinha como notar. */
    append(...ns) { ns.forEach((n) => { if (!n) return; n.parentNode = el; el.children.push(n); }); },
    /* irmao logo depois (o uiPrompt injeta o campo de texto abaixo da mensagem) */
    after(...ns) {
      const pai = el.parentNode;
      ns.forEach((n) => { if (!n) return; n.parentNode = pai; if (pai && pai.children) { const i = pai.children.indexOf(el); pai.children.splice(i + 1, 0, n); } });
    },
    appendChild(n) { if (n) n.parentNode = el; el.children.push(n); return n; },
    /* era no-op: o painel "redistribuir pesos" nunca aparecia nos testes, e o botao dele nao fazia nada sem ninguem notar */
    prepend(...ns) { ns.filter(Boolean).reverse().forEach((n) => { n.parentNode = el; el.children.unshift(n); }); },
    /* como no navegador: sai da lista de filhos do pai */
    remove() { const pai = el.parentNode; if (pai && pai.children) { const i = pai.children.indexOf(el); if (i >= 0) pai.children.splice(i, 1); } el.parentNode = null; },
    /* DE VERDADE, E NA POSIÇÃO CERTA. Era no-op — qualquer código que
     * fatiasse um nó de texto para pendurar um link no meio (sem tocar
     * no resto, como leiLigarCitacoesEm exige) parecia rodar e não
     * mudava nada, calado: o nó novo nunca aparecia em lugar nenhum. */
    insertBefore(novo, ref) {
      if (!novo) return novo;
      novo.parentNode = el;
      const i = ref ? el.children.indexOf(ref) : -1;
      if (i >= 0) el.children.splice(i, 0, novo);
      else el.children.push(novo);
      return novo;
    },
    /* o fragmento entra desfeito, como no navegador */
    replaceChild(novo, velho) {
      const i = el.children.indexOf(velho);
      if (i < 0) throw new Error("replaceChild: o nó não é filho");
      const ns = (novo.tagName || "").toLowerCase() === "#frag" ? Array.from(novo.children) : [novo];
      ns.forEach((n) => { n.parentNode = el; });
      el.children.splice(i, 1, ...ns); velho.parentNode = null;
      return velho;
    },
    removeChild(n) {
      const i = el.children.indexOf(n);
      if (i >= 0) el.children.splice(i, 1);
      if (n) n.parentNode = null;
      return n;
    },
    replaceChildren() {},
    /* "contains" NAO EXISTIA, e sem ele o codigo que pergunta "esta
     * selecao esta dentro de QUAL leitor?" caia sempre no ramo do
     * desconhecido — o teste passava e a escolha do painel nunca era
     * exercida. Agora sobe pelo parentNode, como no navegador (um no
     * contem a si mesmo). */
    contains(n) {
      let p = n;
      while (p) { if (p === el) return true; p = p.parentNode; }
      return false;
    },
    /* SOBE ATE ACHAR. O <dialog> aberto por showModal() vive na top
     * layer do navegador, e um balao pendurado no <body> sai ATRAS
     * dele por mais z-index que tenha — este e o metodo que o codigo
     * usa para descobrir em que caixa se pendurar. */
    closest(sel) {
      let at = el;
      while (at) {
        if (casa(at, sel)) return at;
        at = at.parentNode;
      }
      return null;
    },
    /* os ouvintes ficam guardados em _ouv (nao sao disparados sozinhos): o teste consegue provar que um foi LIGADO */
    addEventListener(tipo, fn) { el._ouv = el._ouv || {}; (el._ouv[tipo] = el._ouv[tipo] || []).push(fn); },
    removeEventListener() {}, dispatchEvent: () => true,
    /* atributos DE VERDADE: eram no-op, e getAttribute devolvia sempre null.
     * Qualquer coisa guardada em atributo — aria-pressed, data-*, role —
     * ficava invisível para o teste, que então nao conseguia perguntar
     * "este botao esta marcado como ligado?". */
    setAttribute(k, v) { el._attrs[k] = String(v); },
    removeAttribute(k) { delete el._attrs[k]; },
    hasAttribute(k) { return Object.prototype.hasOwnProperty.call(el._attrs, k); },
    getAttribute(k) {
      if (Object.prototype.hasOwnProperty.call(el._attrs, k)) return el._attrs[k];
      /* propriedades espelham atributos no navegador para alguns nomes */
      if (k === "class") return el.className || null;
      if (k === "id") return el.id || null;
      return el[k] === undefined ? null : String(el[k]);
    },
    querySelector: (sel) => descendentes(el, []).find((f) => casa(f, sel)) || null,
    querySelectorAll: (sel) => descendentes(el, []).filter((f) => casa(f, sel)),
    /* O NAVEGADOR LANÇA ERRO ao chamar showModal() num <dialog> JÁ ABERTO
     * (InvalidStateError no Chrome). Enquanto o stub aceitava calado, dois
     * botões das dúvidas pareciam "não funcionar" para o usuário e passavam
     * verdes aqui: "abrir onde está" reabria dlgMaterial já aberto, e
     * "resolvida" reabria dlgDuvidas já aberto. */
    showModal() {
      if (this.open) {
        const e = new Error("InvalidStateError: showModal num <dialog> ja aberto ("
          + (this.id || this.tagName || "?") + ")");
        e.name = "InvalidStateError";
        throw e;
      }
      this.open = true;
    },
    show() { this.open = true; },
    close() { this.open = false; },
    focus() { el._focou = (el._focou || 0) + 1; }, blur() {}, select() {}, click() {},
    /* setSelectionRange era no-op, e com isso "abriu e selecionou o trecho"
     * ficava indistinguível de "abriu e não fez nada" — a sabotagem que
     * removia a seleção passava verde. Agora guarda o intervalo, que é o
     * que o usuário enxerga como o texto realçado na caixa. */
    setSelectionRange(a, b) { el.selectionStart = a; el.selectionEnd = b; },
    scrollIntoView() { el._rolouAte = true; },
    /* RETÂNGULO COM OS QUATRO LADOS.
     *
     * Faltavam "right" e "bottom" — os dois que qualquer código de
     * posicionar menu ou balão usa. Lidos daqui davam "undefined", que
     * vira "NaNpx" no estilo sem erro nenhum: no teste o menu parecia
     * posicionado, e no navegador ele apareceria no canto. "_rect"
     * deixa o teste pôr o botão num lugar conhecido e conferir onde o
     * menu foi parar. */
    /* RETÂNGULO COM OS QUATRO LADOS, E UM SÓ NO OBJETO.
     *
     * Havia DUAS chaves "getBoundingClientRect" neste mesmo literal — a
     * primeira genérica, a segunda para o canvas — e em JavaScript a
     * segunda apaga a primeira sem erro nenhum. Na prática TODO
     * elemento respondia com a medida do canvas: 300x150 na origem.
     * É o mesmo defeito que este projeto já documentou em três lugares
     * do app (a mesma regra escrita duas vezes diverge, e é sempre a de
     * baixo que ganha, calada) — desta vez dentro do próprio simulador,
     * que é onde ele passa mais despercebido.
     *
     * "right" e "bottom" faltavam, e são justamente os dois que
     * qualquer código de posicionar menu ou balão usa. Lidos como
     * undefined viram "NaNpx" no estilo, sem erro: no teste o menu
     * parece posicionado, e no navegador ele aparece no canto.
     *
     * "_rect" deixa o teste pôr o botão num lugar conhecido; o canvas
     * continua com a medida dele por padrão. */
    getBoundingClientRect: () => {
      const r = el._rect || { top: 0, left: 0,
        width: el.width || 0, height: el.height || 0 };
      return { top: r.top || 0, left: r.left || 0,
               width: r.width || 0, height: r.height || 0,
               right: r.right === undefined ? (r.left || 0) + (r.width || 0) : r.right,
               bottom: r.bottom === undefined ? (r.top || 0) + (r.height || 0) : r.bottom };
    },
    cloneNode: () => novoEl(id),
    /* TELA DE DESENHO DE VERDADE (o bastante).
     * Enquanto o canvas era um no mudo, "desenhei e apareceu" era
     * indemonstravel: o teste so podia olhar a lista de tracos, que e
     * exatamente a parte que nao quebra. Este contexto anota o que foi
     * pedido, entao da para exigir que a caneta vermelha pinte de
     * vermelho e que "limpar" limpe a tela, e nao so o vetor. */
    width: 300, height: 150,
    getContext(tipo) {
      if (tipo !== "2d") return null;
      if (!el._ctx) {
        const ops = [];
        el._ctx = {
          ops, strokeStyle: "", lineWidth: 0, lineCap: "", lineJoin: "",
          clearRect(...a2) { ops.push(["clear", ...a2]); },
          beginPath() { ops.push(["begin"]); },
          moveTo(x, y) { ops.push(["move", x, y]); },
          lineTo(x, y) { ops.push(["line", x, y]); },
          stroke() { ops.push(["stroke", el._ctx.strokeStyle, el._ctx.lineWidth]); },
        };
      }
      return el._ctx;
    },
    setPointerCapture() {}, releasePointerCapture() {},
  };
  /* innerHTML de verdade: escrever monta os nós filhos, como no navegador.
   * Antes só guardava a string, e "" zerava os filhos — meio caminho que
   * deixava querySelectorAll cego para tudo que o app desenha por HTML. */
  let html = "";
  Object.defineProperty(el, "innerHTML", {
    configurable: true,      /* um teste pode espionar quantas vezes o painel e' limpo */
    get: () => html,
    set: (v) => {
      html = v == null ? "" : String(v);
      el.children.length = 0;
      el._texto = "";
      if (html) Array.from(interpretarHtml(html, novoEl))
        .forEach((n) => { n.parentNode = el; el.children.push(n); });
    },
  });
  /* ID COMO REGISTRO, NÃO COMO CAMPO — só quando "registro" existe.
   * "menu.id = 'x'; ...; $('x')" é um padrão real do app (o menu do ⚖
   * de mais de uma lei nasce assim, uma vez, e é reaproveitado pelo id
   * nas chamadas seguintes). No navegador getElementById encontra
   * QUALQUER nó inserido no documento, criado ali mesmo ou não; aqui, sem
   * isto, o nó nascia invisível para $() e cada chamada recriava um menu
   * novo, sempre com "hidden" no estado inicial — o mesmo toque nunca
   * fechava nada, porque nunca era "o mesmo" menu duas vezes. */
  let _id = id;
  Object.defineProperty(el, "id", {
    get: () => _id,
    set: (v) => {
      if (registro && _id) registro.delete(_id);
      _id = v == null ? "" : String(v);
      if (registro && _id) registro.set(_id, el);
    },
    enumerable: true,
  });
  if (registro && _id) registro.set(_id, el);
  return el;
}

/* Só devolve elemento para os ids que existem de verdade no index.html —
 * assim um $("idErrado") vira null e o app quebra aqui, não no usuário. */
function montarDocumento(html) {
  const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
  /* ids postos em cena DEPOIS da carga — document.createElement + "el.id =".
   * Ver o comentário de novoEl(): é o mesmo registro que ele preenche. */
  const dinamicos = new Map();

  /* O QUE O ELEMENTO JA E QUANDO A PAGINA ABRE.
   * Antes daqui todo elemento nascia em branco, e "hidden" no HTML nao
   * chegava ao teste: qualquer painel que devia comecar escondido
   * parecia certo mesmo se o codigo nunca o escondesse — e o contrario
   * tambem, um painel que o HTML deixa visivel passava por escondido.
   * Agora o estado inicial vem do HTML, como no navegador. */
  const iniciais = new Map();
  [...html.matchAll(/<([\w-]+)([^>]*\bid="([^"]+)"[^>]*)>/g)].forEach((m) => {
    const attrs = m[2], id = m[3];
    const o = { tag: m[1].toLowerCase() };
    [...attrs.matchAll(/([\w-]+)(?:\s*=\s*"([^"]*)")?/g)]
      .forEach(([, k, v]) => {
        if (k === "id") return;
        if (["hidden", "open", "disabled", "checked", "readonly", "multiple"]
            .includes(k.toLowerCase())) o[k === "readonly" ? "readOnly" : k.toLowerCase()] = true;
        else if (k === "class") o.className = v || "";
        else if (["value", "placeholder", "type", "title"].includes(k)) o[k] = v || "";
      });
    if (!iniciais.has(id)) iniciais.set(id, o);
  });

  /* QUEM ESTA DENTRO DE QUAL <dialog>.
   *
   * O simulador cria cada elemento SOLTO, pelo id, sem arvore — o que
   * basta para quase tudo, mas nao para "closest". E "closest" nao e
   * detalhe: o balao da ajuda usa ele para decidir onde se pendurar, e
   * um <dialog> aberto por showModal() vive na TOP LAYER do navegador,
   * acima de toda a pagina. Pendurado no lugar errado, o balao sai
   * ATRAS da propria caixa que o abriu — foi assim no aplicativo de
   * verdade, e aqui passava verde porque o codigo caia no catch e ia
   * para o body sem que nada notasse.
   *
   * Aqui a varredura anota, para cada id, o <dialog> que o contem. E um
   * nivel so de arvore, mas e o nivel que existe de fato. */
  const dialogoDe = new Map();
  {
    const re = /<dialog([^>]*\bid="([^"]+)"[^>]*)>([\s\S]*?)<\/dialog>/g;
    let m;
    while ((m = re.exec(html)) !== null) {
      const dono = m[2];
      [...m[3].matchAll(/\bid="([^"]+)"/g)].forEach((k) => {
        if (!dialogoDe.has(k[1])) dialogoDe.set(k[1], dono);
      });
    }
  }

  const cache = new Map();
  const pegar = (id) => {
    if (!cache.has(id)) {
      const el = novoEl(id, (iniciais.get(id) || {}).tag);
      const ini = iniciais.get(id);
      if (ini) Object.keys(ini).forEach((k) => { if (k !== "tag") el[k] = ini[k]; });
      cache.set(id, el);
      /* depois do cache.set, senao dois elementos que se contem entram
       * em recursao infinita */
      const dono = dialogoDe.get(id);
      if (dono && dono !== id) el.parentNode = pegar(dono);
    }
    return cache.get(id);
  };
  return {
    ids,
    doc: {
      getElementById: (id) => (ids.has(id) ? pegar(id) : (dinamicos.get(id) || null)),
      createElement: (tag) => novoEl("<" + tag + ">", tag, dinamicos),
      /* SVG É ELEMENTO TAMBÉM.
       * Sem createElementNS, qualquer desenho feito à mão — o mapa dos
       * editais ligados, por exemplo — estourava no teste com
       * "createElementNS is not a function", e o único jeito de manter
       * a suíte verde seria não testar o desenho. O simulador não
       * precisa saber o que é um namespace; precisa devolver um nó com
       * tag, filhos e atributos, que é o que o app usa. */
      createElementNS: (ns, tag) => novoEl("<" + tag + ">", tag, dinamicos),
      /* createTextNode devolvia um nó VAZIO: todo texto acrescentado com
         document.createTextNode(...) sumia da leitura do teste. Foi assim
         que a marca de histórico na linha da agenda ficou invisível para o
         AD8, apesar de estar sendo desenhada. */
      /* "#text", e não "#texto": novoEl decide nodeType comparando a tag
       * com "#text", e com o nome errado todo nó de texto nascia como
       * ELEMENTO. Quem anda a árvore para converter uma seleção em
       * posição de caractere trata os dois de formas diferentes, e o
       * caminho inteiro do grifo passava sem ser exercido. */
      createTextNode: (txt) => {
        const n = novoEl("#text", "#text");
        n.textContent = txt == null ? "" : String(txt);
        n.nodeValue = n.textContent;
        return n;
      },
      createDocumentFragment: () => novoEl("#frag"),
      // devolve um elemento genérico: o alvo aqui é o getElementById,
      // que é onde o app se liga aos ids reais do HTML
      querySelector: () => novoEl("?css"), querySelectorAll: () => [],
      /* OS OUVINTES DO DOCUMENTO SÃO GUARDADOS, e não engolidos.
       *
       * Enquanto eram no-op, "fecha ao clicar fora" e "fecha com Esc"
       * eram indemonstráveis: registrar o ouvinte e não registrar
       * davam o mesmo resultado no teste, que é a definição de
       * asserção vazia. É a mesma correção que já foi feita para
       * setSelectionRange e para o canvas — um simulador mais generoso
       * que o navegador não simula, esconde. */
      _ouvintes: {},
      addEventListener(tipo, fn) {
        const L = this._ouvintes[tipo] || (this._ouvintes[tipo] = []);
        L.push(fn);
      },
      removeEventListener(tipo, fn) {
        const L = this._ouvintes[tipo];
        if (!L) return;
        const i = L.indexOf(fn);
        if (i >= 0) L.splice(i, 1);
      },
      body: novoEl("body"), documentElement: novoEl("html"),
      head: novoEl("head"), title: "", readyState: "complete",
    },
  };
}

/* DATA RELATIVA para os testes
 *
 * Havia 86 datas escritas à mão nos testes. As que servem de "estudei
 * recentemente" têm prazo de validade: "2026-08-14" era 6 dias atrás na
 * véspera e virou 7 no dia seguinte, caindo fora da janela de 7 dias — a
 * suíte ficou vermelha sozinha, sem ninguém mexer no aplicativo.
 * Pior: o contrário também acontece, e um teste pode ficar verde por a
 * data ter entrado na janela, não por o código estar certo.
 * Quem quer dizer "faz pouco tempo" usa isto. */
function diasAtras(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  /* (19.274.0) a data LOCAL, como o hojeISO do app: com toISOString (UTC), depois das 21h no Brasil "ontem" virava hoje */
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

let _adiados = null;

/* (v19.19.0) opc.indexedDB: um IndexedDB (de mentira, tests/idb-falso.js) já presente quando os scripts do app rodam,
 * como no navegador — as migrações que começam no carregamento correm de verdade. opc.lojaInicial: o localStorage com
 * que a "página" abre (para simular recarregar: mesma loja, mesmo IndexedDB, app novo). */
function rodar(opc) {
  const O = opc || {};
  const html = fs.readFileSync(path.join(RAIZ, "docs", "index.html"), "utf8");
  const { doc, ids } = montarDocumento(html);
  const falhas = [];

  const janela = { __area: "" };
  Object.assign(janela, {
    document: doc,
    /* localStorage de verdade, em memória. Enquanto era um no-op, tudo que
     * depende de persistência passava no teste sem nunca ser exercido — e
     * agora backup, resumos e progresso do edital dependem dele. */
    localStorage: (() => {
      const loja = Object.assign({}, O.lojaInicial || {});
      return {
        get length() { return Object.keys(loja).length; },
        key: (i) => Object.keys(loja)[i] || null,
        getItem: (k) => (k in loja ? loja[k] : null),
        setItem: (k, v) => { loja[k] = String(v); },
        removeItem: (k) => { delete loja[k]; },
        clear: () => { Object.keys(loja).forEach((k) => delete loja[k]); },
      };
    })(),
    navigator: {
      language: "pt-BR", userAgent: "node", platform: "node",
      // controlável pelos testes: janela.__area guarda o "conteúdo copiado"
      clipboard: {
        writeText: async (v) => { janela.__area = v; },
        readText: async () => janela.__area || "",
      },
      serviceWorker: {
        register: async () => ({}), addEventListener() {},
        controller: null, getRegistration: async () => null,
      },
    },
    /* A LARGURA DA TELA EXISTE E É TROCÁVEL.
     *
     * Sem ela, todo comportamento que depende do tamanho da janela
     * roda sempre no ramo "tela larga" e o outro nunca é exercido — e o
     * ramo estreito é justamente o do celular, onde o aplicativo é
     * usado. Um simulador que só conhece um tamanho de tela não testa
     * layout: ele escolhe um lado e ignora o outro. */
    innerWidth: 1200,
    innerHeight: 900,
    matchMedia: () => ({
      matches: false, addListener() {}, removeListener() {},
      addEventListener() {}, removeEventListener() {},
    }),
    /* (v19.15.0) reload conta as vezes: o restauro termina recarregando, e sem ele o fim do fluxo virava um erro */
    location: { href: "https://exemplo.test/", origin: "https://exemplo.test", recargas: 0, reload() { this.recargas++; } },
    // executa o callback na hora: o objetivo é justamente percorrer o código
    /* setTimeout do stub rodava SEMPRE na hora, e com isso "faz agora" e
     * "faz daqui a pouco" ficavam indistinguíveis: uma sabotagem que adiava
     * um redesenho passava despercebida. Agora dá para segurar as chamadas
     * adiadas e verificar o que acontece SEM elas. */
    /* (19.321.0) O.setTimeout: um temporizador só desta janela. O segurarAdiados vale para TODOS os testes do processo: quem
     * segura e espera (await) prende os redesenhos dos vizinhos */
    setTimeout: O.setTimeout || ((f, ms) => {
      if (_adiados) { _adiados.push(f); return _adiados.length; }
      try { if (typeof f === "function") f(); } catch (e) {}
      return 0;
    }),
    clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    requestAnimationFrame: (f) => { try { f(0); } catch (e) {} return 0; },
    /* (v19.0.0) os ouvintes da JANELA ficam guardados (__ouv), para o teste disparar o erro de carga de um <script> */
    addEventListener(tipo, fn) { this.__ouv = this.__ouv || {}; (this.__ouv[tipo] = this.__ouv[tipo] || []).push(fn); }, removeEventListener() {},
    alert() {}, confirm: () => true, prompt: () => null,
    fetch: async () => ({ ok: false, text: async () => "" }),
    URL: { createObjectURL: () => "blob:", revokeObjectURL() {} },
    Blob: function () {}, FileReader: function () {},
    getComputedStyle: () => ({ getPropertyValue: () => "" }),
    ResizeObserver: function () { return { observe() {}, disconnect() {} }; },
    IntersectionObserver: function () { return { observe() {}, disconnect() {} }; },
    /* console silenciado para não poluir a saída dos testes — mas com
     * DEBUG=1 ele passa direto, senão depurar o app daqui é impossível:
     * um console.log dentro do bundle simplesmente sumia. */
    console: process.env.DEBUG
      ? console
      : { log() {}, warn() {}, error() {}, info() {} },
  });
  if (O.indexedDB) janela.indexedDB = O.indexedDB;
  /* (19.314.0) a ponte MCP: sem um WebSocket falso do teste, nenhum (o do Node não pode vazar para o app) */
  janela.WebSocket = O.WebSocket || undefined;
  janela.window = janela;
  janela.self = janela;

  const codigo = ARQUIVOS
    .map((f) => fs.readFileSync(path.join(RAIZ, "docs", f), "utf8")).join("\n;\n");
  const nomes = Object.keys(janela);
  // devolve o que os testes funcionais precisam manipular. Os "let" do app
  // viram getters/setters para o teste ver o estado ao vivo.
  const exportar = `return {
    $, preview, chave,
    abrirPromptCorrecao, montarFixPrompt, limparConferencia, registroTexto, reg,
    recortarCartao, excluirCartao, colarRecortes,
    _uiFechar, uiEscolha, uiAlert, uiConfirm, uiEscolhaLimpar, parseText, looksLikeTags, parseTags, matTirarMarca, matPorMarcador, matIrMarcador,
    matRepararChaves, matPintarMarcador,
    matModoAtual: () => matModo, matTrocarModo,
    matCartoesIniciar, matCartoesAbrir, matCartoesPrompt, matCartoesConferir, mcVirarExplicacao, mcIrParaLinha, mcMotivoCurto,
    matCartoesSalvar, matCartoesVer, matEtiquetasTopico, matContarCartoes, parseAtual, gruposDuplicados, recortarDuplicados, renderRecortes, gruposParecidos, versaoMaisCompleta, ficarComVersao, recortarExtras, planoNoLugar, aplicarNoLugar, faixaDoTrecho, marcarDesfazer, desfazerColagem, abrirNormalizar, aplicarNormalizacao, palavrasDaFrente, _higienizarLinha, temEspacosRuins,
    abrirFoco, fecharFoco, mostrarFoco, blocoMarcado, problemasNavegaveis,
    renderSugestoes, detectoresAtivos, resumoTexto, t, correcaoDeTudo, temLixoIA, corrigirLixoIA,
    cartoesDependentes, cartaoLongo, limiteLongo, problemasDoTexto, MODOS, trocarModo, montarBarraModos, montarDiagnostico,
    gcLerFicha, gcLinhaFicha, gcFichaVazia, gcFichaGravar, gcFichaManter, gcFichaAtual, gcPintarGuia, gcFases, gcAbrirFicha, gcGravarFicha, gcAbrirImportar, gcGravarIncidencia, gcApagarIncidencia, gcAbrirLigar, gcIncDoHtml, gcIncLerTexto, gcIncMontar, gcTempoPorDisciplina, gcPesoPorDisciplina, edLinhaPrincipal,
    lerEdital, priorizar, montarPlano, edTempoRecente, edEquilibrio, hubRitmoReal, hubRitmoRealLigado, hubRitmoRealDefinir, edModoAuto, edModoResolver, edAplicarModo, hubModosLer, hubModoDefinir, hubLerHoras, hubCenario, hubRitmoRecusar, hubRitmoRecusado, hubMetaDefinir, hubMetaMin, hubRitmoPromptIA, hubDiscCurta, hubRitmoDecisaoTexto, hubIaLerResposta, hubIaSimular, hubIaComparar, hubPct, edConfPendencias, edConfDispensar, edConferenciaEdital, epAbrir, epEstado, epNovoTexto, epGravar, epFechar, epIr, epFaltas, epIguais, epColarAbrir, epColou, epPareceResposta, epTrazerResposta, epDesfazer, epTirarNumeros, epAbrirCampo, epMudancas, epFatiasDe, epIncluirDisciplina, edPromptSoPesos, edColarSoPesosResp, edMesclarPesos, epLerIA, epPromptIA, epCtxAtual: () => epCtx, edManterPontuacao, hubConferir, epCriarBloco, hubDiscTreinoMarcar, hubDiscTreinoFeito, edLinhaDiscursiva, edLigarMenuDoRamo, qsLigarRamo, qsDesfazerRamo, qsContarPorRamo, qsMigrarRamos, edMigrarRamos, edDesfazerMigracaoRamos, edRamoIdAtual, ramAvisoApagar, edEstadoDosRamos, edTempoDosRamos, ED_PASSOS, edCoberturaDoRamo, edTrilhaDoRamo, edSessaoCombinada, edTrilhaTexto, edMaterialDosRamos, edCredito, edCreditoRev, edRestante, somarPeso, edPainelRamos, edRamosRegistrar, edRamosDesfazer, edRamosPular, edPularRamo, edRamosNaLinha, vkEspelhosDe, vkArquivar, vkChave, dsPainel, dsProximoPasso, dsPassoTexto, dsPromptPacote, dsLerPacote, dsAlvoDisc, dsModoPadrao, dsPreparada, dsPintarPainel, lixCartaoPartes, lixDividir, lixQuando, lixGrupoDia, lixRestaurarVarios, lixApagarVariosDeVez, lixPlanoB, lixSelAtual: () => lixSel, lixJogarLote, evvPintar, evvDados, evvCsvTexto, evvModo, evvModoDefinir, evvMarcar, evvFiltroAtual: () => evvFiltro, domCurva, domDiscAntesDepois, domProvaDe, dsTrilhaEstado, dsIntroVista, clTopicosDaLei, clArtigosCitados, clPalavrasDoTopico, clArtigos, clPreSelecao, clLotes, clPrompt, clResumoLei, clAbrir, clComecar, clIrLote, clPromptDoAlvo, clGuiaEstado, clGuiaReceber, clConferirResposta, clIrLoteComCuidado, clVoltarComCartoes, clGuiaCopiar, clGuardaColagem, clEncerrarLei, clProximoPendente, clEstAtual: () => clEst, bancAlvoAtual: () => bancAlvo, vkDaChaveMat, vkParesDe, vkSugeridos, vkDiscCompativeis, vkSugConfirmar, vkSugRecusados, hubFundirVinculados, hubVinculosSugeridos, hubUltimaAgendaAtual: () => hubUltimaAgenda, domAplicarPar, domParFontes, domParVirada, gerVista, gerVistaDecidir, DOM_SNAP_CHAVE, domSnapDe, domSnapsGravar, domSegunda, domSerie, domReferencia, domDelta, domSnapsLer, domSnapsSalvar, domSnapGravarHoje, domSnapGarantirTodos, domHojeISO, domLimitesLer, domLimitesGravar, DOM_CH_LIM, domChaveAuto, domFiltroForcar: (v) => { domFiltro = v; }, domAbrir, domPintar, domPorque, domLargoForcar: (v) => { domLargoTeste = v; }, domAbaDefinir, domAgendaDoEdital, domNaAgenda, domAgendaTxt, domAgendaCurto, hubPortasPintar, hubPortaFracos, hubPortaPano, edForaDaTrilha, portaVistaAtual, portaVistaArmar, portaVistaAbrir, portaVistaSoltar, portaVistaSoltarSe, portaVistaFechou, portaVistaConferir, portaVistaTecla, portaQsOferecer, hubTrilhaAtraso, hubAgendaDesde, domFragil, domAcaoPrincipal, domMaterialDe, domSeloDaLinha, domTermoPintar, edLinhaTopico, domFilaAgrupada, domAgruparDefinir, domProximoPasso, domPassoPintar, edMinSemana, edParteDaSemana, matRamosDaFonte, matRamosRecarregar, matRamosDoAtual, ramCompararLista, ramConferirComPergunta, ramSemelhanca, ramProblemas, matFichaVistos, edRamosRegistrarLista, regTerminouValor, edDomEvidencia, edDomQueda, edDomMarca, edDomAbrir, edDomConfirmar, edDomDeclarar, edDomDesfazer, edDomAlertas, edDomAlertaPintar, edDomReabrir, edDomManter, edDomTentativas, edRevisaoVenceu, edNRevDaMarca, edIntervaloRevisao, ED_DOM_NREV, ramPartesDoTopico, ramNoTextoDoTopico, ramEhTopico, ramTopicoQueORamoRepete, ramRamosQueSaoTopicos, edTirarRamosTopico, ramFiltrarOutrosTopicos, ramBarradosTexto, ramProporDoEdital, ramEditalPintar, ramPedidoIA, ramIaEstado, edAchadosDeRevisao, ramProblemaTexto, ramProblemasPintar, ramPedidoCorrecao, ramPedirCorrecaoIA, domNiveisDoEdital, domIrAoTopico, domDiscAbertaAtual: () => domDiscAberta, DOM, DOM_NIVEIS, domAcerto, domRetencao, domNivel, domMapa, domEntradas, domDoEdital, covDiscAbertaAtual: () => covDiscAberta, AGD, agdResponder, agdPrevisao, agdFormatar, agdFila, agdFimDoDia, agdResumo, agdResumoVazio, agdSomarResumo, agdNovosHoje, estcResumoPorChave, estcRestamNovosHoje, gerResumoDe, gerResumosAtual: () => gerResumos, estcNota, estcTrocarModo, estcProxima, estcIdsDoCard, estcMigrarAgenda, estcRegsAtual: () => estcRegs, estcModoAtual: () => estcModo, estcModoForcar: (m) => { try { localStorage.setItem(ESTC_CH_MODO, m); } catch (e) {} }, estcFilaAtual: () => estcFila, estcDesfazerNota, estcUltimaAtual: () => estcUltima, estcDiaAtual: () => estcDia, estcRelatarTexto, estcRelatarAbrir, ESTC_LEECH_LIMIAR, ESTC_CH_REGS, ESTC_CH_MODO, HOR, horMapa, horTexto, horDoAberto, horPintar, horAbrir, horAbrirDisc, horDiscAbertaAtual: () => horDiscAberta, horTrocarGrande, horGrandeAtual: () => horCheia, horCheiaTrocar, horFechar, domFechar, painelArmar, voltarDialogoFechou, voltarIr, voltarLimpar, voltarAtual: () => voltarPara, pctProva, modoAtualTeste: () => modoAtual, peAbrir, peRender, peDados, peFonte, peDefinir, peOrdenar, peFechar, peCheiaTrocar, peFilaConta, peUltimoTeste: () => peUltimo, peEstado: () => ({ filtro: peFiltro, ordem: peOrdem, periodo: pePeriodo, disc: peDisc, cheia: peCheia, topOrdem: peTopOrdem }), domFiltroAtual: () => domFiltro, domAbaAtual: () => domAba, covDoEdital, leisCacheForcarTeste, leisCacheAtual, leisIdbSuportado, leisGravarTudo, edDiarioAtual: () => edDiario,
    edTemFase2, edTendencia, edSemanasFechadas, edRitmoSemanas, edModoNome, covFaseDe,
    edProgressoDefinir: (v) => { edProgresso = v; }, edDiarioDefinir: (v) => { edDiario = v; }, bancAlvoDefinir, bancAlvoTextoPrompt, bancAlvoPrompt, bancAlvoSalvar, bancAlvoSair, bancAlvoAtual: () => bancAlvo, BANC_ALVO_CHAVE, COV, covFaixa, covContar, covMapa, covDoEdital, covLeiMapa, covLeiArtigosDoCartao, covLeiFaixa, covLeiRanking, covAbrirLei, covTrocarModo, covPintarLei, covLeiCriar, covLeiTopico, covAbrir, covPintar, covMinimos, COV_CHAVE_MIN, GER_CHAVE_ORDEM, gerTrocarOrdem, gerCaminhoDaPasta, gerPintarOnde, gerToqueInicio, gerToqueMover, gerToqueFim, gerToqueCancelar, gerToqueAtual: () => gerToque, gerSoltarEm: (el) => el.ondrop({ preventDefault() {}, dataTransfer: null }), gerDestAbrir, gerDestPintar, gerDestEscolher, gerDestRecentes, gerPrevMover, gerVista, gerOrdemAtual: () => gerOrdem, gerAbrirNoTopico, gerAbrirCaminho, estcUnidades, estcAbrir, estcAbrirLista, leiCartoesPorArtigo, leiIrSemCartao, estcVirar, estcIr, estcEscolher, estcPintar, estcRotulo, estcMenuMontar, estcApagar, estcEstudarTopico, estcAtual: () => ({ un: estcUn, i: estcI, rev: estcRev, esc: estcEsc, chave: estcChave, fila: estcFila }), gerOcultarVaziasForcar: (v) => { gerOcultarVazias = v; }, gerVistaAtualLer: () => gerVistaAtual, gerCelularForcar: (v) => { gerCelularForcado = v; }, qsUiLerAbrir, qsUiIrPara, qsLerFsLer, qsLerFsMudar, qsUiDobra, cmPassoDaVez, cmPintarFluxo, cmItensAtual: () => cmItens, vkaInversoInfo, edDarComoEstudadoAqui, vkaAbrir, edMetaRamosLer, edMetaRamosSalvar, edEspelharMarcas, edEspelhoDesfazerMarcas, edEspelhosDesfazer, edEspelharRegistro, regEspelhoPintar, regEspelhoDestsAtual: () => regEspelhoDests, regComoFoiEfeito, regMaisPintar, edSemanaCalendario, edPintarRitmo, edRamosDaSemana, edMetaDeRamos, edAbrirPasso, edPesosDosRamos, edAcharItemDoTopico, edTopicosPendentes, semanaAtual, semanasAte, edDetectores,
    temPesosIguais, ritmoDoPlano, agendar, edPintarRitmo,
    panoramaDisciplinas, lacunasCriticas, edMudarPeso, edPintarPainel, diagnosticoPlano,
    edConferirColagem, edAplicarColagem, edSimular, edMudarHoras, edMudarProva, edCabecalhoTrocar, edHorasDaFase, edMarcar,
    abrirDiario, edPintarOptativas, edEscolherOptativa, edAvisoLeitura, edOptativas, edEscolhasPendentes, edDefinirEscolha, edEscolhasTexto, edMapaDeCalor, edNivelDeCalor, edNivelHoras, edMetasDasSemanas, edMapaLeitura, diarioIrParaDia, edSemanaDicaTexto, edSemanaDicaCurta, edNomeCurtoConcurso, edSemanaCelulas, edSemanaDeEstudo, edCotasDaSemana, edCabemHoje, edDiasDeEstudo, edPrevistoPorDia, edSemanaCalendario, hubSemanaDeEstudo, minutosDaSemana, diarioFiltrar, diarioTotais, diarioResumoPorDisc, diarioTextoPorDisc, diarioTextoCopia, diarioRetroDeRamo, diarioDiasDoPeriodo, diarioAgrupar, diarioQClasse, diarioLinhaCopia, diarioRetirarRetro, diarioDesfazerRetro, completarDiario, diarioGruposAbertosAtual: () => diarioGruposAbertos, diarioCsv, apagarDoDiario, edDesfazerUltimoRegistro, edMostrarDesfazer, estatisticasDiario, edPorque,
    abrirRegistro, edDespedir, edMarcarLinhasSaindo,
    hrMinuto, hrFaixa, hrConferir, hrLer, hrGravar, hrDesligar, hrGrade, hrGradeDe, hrTotalMin, hrParteMin, hrHorasEdital, hrSugestao, hrUsoTotal, hrAbrir, hrFechar, hrUsar, hrPintar, hrPintarPlano, hrParteTexto, hrRascAtual: () => hrRasc, edEncaixarSemana, edMetaDoDia, edHorasEmUso, hubControlesAgenda,
    lojaLer: (k) => localStorage.getItem(k), lojaGravar: (k, v) => localStorage.setItem(k, v),
    edMarcarTeste: (i, e, d, sr) => edMarcar(i, e, d, sr),
    ultimaDespedida: () => edUltimaDespedida,
    /* segurarAdiados/soltarAdiados NÃO ficam aqui: este texto é avaliado
     * DENTRO do bundle, onde "_adiados" não existe. A atribuição criava uma
     * global solta no sandbox e o par nunca segurou nada — passava verde
     * sem adiar uma única chamada. Agora são presos lá embaixo, no escopo
     * do módulo, onde o setTimeout do stub de fato lê a fila. */
    confirmarRegistroTeste: (e) => confirmarRegistro(e),
    semanaAtualTeste: () => {
      const r = lerEdital($("editalTexto").value);
      const p = montarPlano(r, { horas: Number($("edHoras").value) || r.cfg.horas,
        prova: $("edProva").value, feitos: edProgresso });
      return semanaAtual(p);
    },
    edRevisaoAbrir, edColarIr, edColarDesfazer, abrirRegistro, confirmarRegistro, completarDiario,
    abrirDisciplina, edAbrirDisciplinaDaLinha, edPintarRitmo,
    montarBackup, restaurarBackup, compararBackup, validarBackup, resumoAtual, bkGuardarAntes, bkAntesLer, bkAntesLojaDefinir, bkCopiaCompleta, bkPintarAntes, bkVoltarACopia, bkConfirmarRestauro, bkOrigemDoArquivo, bkUltimaMudanca, bkMudancasDeConteudo, bkSituacaoDoRestauro, bkRestauroLer, bkPintarRestauro, bkRestauroAoAbrir, bkConfPintarIguais, bkLerArquivo, bkAntesLojaIdb, BK_ESPECIAIS, bkOndeTexto, bkPintarPainel, bkEmbrulhar, bkTextoDoArquivo, bkTextoDosBytes, bkGzip, bkEhGzip, bkPodeCompactar, bkSalvarNaNuvem, bkBaixar, carregarHistorico, qsSalvar, qsIdbLojaDefinir, qsIdbMigrar, qsIdbEstado, qsIdbEsquecer, qsPronto, qsParaBackup, bkEsperarDados, bkAguardarGravacoes, idbGuardaPendencias, idbJuntarMapas, idbJuntarListas, matSalvar, matParaBackup, matIdbEsquecer, matIdbLojaDefinir, cmReciboCarregar, cmReciboPronto, cmReciboGuardar, cmReciboApagar, cmReciboParaBackup, cmReciboEsquecer, cmReciboLojaDefinir, cmReciboAtual: () => cmUltimoRecibo, jurCancelarEdicao, jurFocarJulgado, jurFocoAtual: () => jurFoco, leiPedacoDeFrase, leiEhTituloDeAnexo, leiComoVaiFicar, leiComoTexto, leiRomanoInt, leiIntRomano, leiDesdobrarLetras, leiDesespacarNota, edAndamentoPorTopico, hubOrdemAgenda, qhLerGravado, carregarDiario, qsBancoForcar: (v) => { qsBanco = v; }, qsGravandoAtual: () => _qsGravando, qsAvisouFalhaZerar: () => { qsAvisouFalha = false; }, bkaGravarAgora, bkaConectar, bkaReconectar, bkaAceitarEncolhido, bkaDesligar, bkaProcurarMaisNovo, bkaPintar, bkaAvisoDoSelo, bkaEstado, bkaEncolheu, BK_ROTULOS, bkaNome, bkaLerNome, bkaSlug, bkaAparelho, bkaAparelhoDefinir, bkaRelogioDefinir, bkaPastaLojaDefinir, bkaIniciar, bkaHash, bkaPastaForcar: (h, p) => { bkaPasta = h; bkaPermissao = p || "granted"; }, bkaPermissaoAtual: () => bkaPermissao, bkaMaisNovoAtual: () => bkaMaisNovo, atualizarSeloBase,
    resumirBackup, bkLerArquivo, bkMostrarConferencia,
    matCarregar, matGravar, matTem, matChave, matResumo, matLista, matRender,
    bkaBolhaPintar, bkaBolhaEstado, bkaBolhaTocar, bkaManterDesteAparelho,
    /* (19.333.0) comparar backups pelo conteúdo */
    bkcItens, bkcTrabalho, bkcComparar, bkcNuncaVistos, bkcContar, bkcSoma, bkcTotais, bkcFrase, bkcPartiuDe, bkcPercorrer, bkcBlocos, bkcInvestigar, bkcCandidatos, bkjMontar, bkjAbrirChave, bkjTamanho, bkjMostra, bkjApelidar, bkjContar, bkjTresTextos, bkjMarcar, bkjDepoisDeJuntar, bkjAbrir, bkjConfirmar, bkjFechar, bkjAtual: () => bkjJan, bkjTrecho, bkjDetalhe, bkjAcabou, bkjConferir, bkjSumiram, bkGravarConferido, bkNaoLidas, idbGuardaComecar, tnCarregarSalvos, bkcComLapis, tnBackupDefinir, bkjFora, bkjNomeLivre, bkjSomar, bkjPerguntas, bkcVer, bkcVazio, bkcDono, bkcJaVeio, bkcEu, bkcDesde, bkcDesfeita, bkcPassaram, bkcJulgar, bkcResposta, bkcArquivo, bkaAvaliarOutro, bkaAvComparar, bkaAvAtual: () => bkaAv,
    bkwAbrir, bkwFechar, bkwComparar, bkwAtual: () => bkw, bkwEscolhidos, bkRestaurarPedido, bkAbrirPainel, bkConfAvanco, bkaOutrosLinhas, bkaRodar, regDeFora,
    /* (19.206.0) os prazos do backup NÃO vencem nos testes (aqui o setTimeout dispara na hora e venceria tudo); quem
     * testa a pasta que não responde liga um prazo de verdade com bkaPrazoDefinir */
    _bkaSemPrazo: (typeof bkaPrazoDefinir === "function" ? (bkaPrazoDefinir(() => null, () => {}), 1) : 0),
    bkaPrazoDefinir, bkaComPrazo, bkaTentativas, bkaTentLinha, bkaRelatorio, bkaAvisosRecentes, bkaPermVencida, bkaPorQueNaoGravou, bkaGravarPedido, bkaPastaMuda, bkaEscolherDeNovo, bkaAvisoDoSelo, bkSituacao, bkaRenomearAparelho,
    bkaGravandoAtual: () => bkaGravando, bkaPermissaoAtual: () => bkaPermissao,
    qsUiOpcoesDoSelect, qsUiLimparFiltros, qsUiTirarFiltro,
    resBibAbrir, resBibPintar, resBibDefinir: (o) => { Object.assign(resBib, o); resBibPintar(); }, matGravarCartoes,
    matChaveViva, matChaveNormal,
    matObter, concursoAtual, matParaHtml, matAgrupado, matTrocarModo, matTexConverterLinha, matTexConverterTexto, matTexParaTexto, matFormulasOferecer, matTexSoSimbolo, matTexSimbolosDe, matTexRecortes, matPintarFormulas, qsTextoSemCodigo, qsLimparCodigoBanco, matSoGrifosAplicar, matSoGrifosAlternar, qsCadernoEstado, qsNoCaderno, qsCadernoTirar, qsCadernoDevolver, qsBizu, qsBizuTexto, qsBizuResumo, qsUiPintarCaderno, qsUiCadernoAbrir, qsUiBizuAlternar, qsUiBizuAbrir, qsUiBizuFechar, qsUiBizuEscopoTexto, qsUiListaMais, qsUiSituacao, qsUiSituacaoEscolher, qsUiBlocoDe, qsUiBlocoTam, qsUiBlocoTamGravar, qsUiFiltrosMobAlternar, qsUiHistAbrir, qsUiHistContinuar, qsUiBlocoInterrompido, qsUiBizuAbertoAgora: () => qsUiBizuAberto, qsUiFiltroAtual: () => qsUiFiltro, leiVerDefinir, leiVerAtual: () => leiVerFiltro, leiVerContar, mmMontar, mmRotulo, horDiagnostico, janelaTrocar, voltarPilhaAtual: () => voltarPilha, leiBibTrocar, leiBibReabrir, leiBibEstadoAgora, ledDiscGuardar, ledContarEstados, leiBibVistaTrocar, leiBibVendoEdital, riaDiagnostico, riaEscolhaResolvida, riaArtsDoRamo, riaAnalisarRamos, riaPintarConselho, riaConselhoSemLargos, riaConselhoSoLargos, riaConselhoSemSecao, riaConselhoLote, riaConselhoTodos, riaRamosRecarregar, riaRamosDoTopico, riaDiagLinhas, riaRelatorio, riaHoraDoRegistro, riaCopiarRelatorio, riaColarDaArea, riaDiffEl, riaPintarAjustesRes, RIA_ENCURTA, fmtNos, gerEl, fmtLimparCampo, fmtLimparHtml, fmtLimparCartao, fmtTemHtmlCru, fmtCartaoMudou, estcCorrigirFormato, renderCartaoEstilizado, domSelecionar, domSelAtual: () => domSel, domDetAtual: () => domDetAberto, domBuscaDefinir, domFiltroDefinir, domTecla, domMover, domDetFechar, DOM_LINHAS, domCtxAtual: () => domCtx, domSegBalaoAtual: () => domBalaoEl, domMarcasDoTopico, domRankPainel, domOrdenarPeloPainel, liLer, liDaLei, liEh, liLista, liMarcar, liAlternar, liPedido, liLerResposta, liAplicarIA, liTodos, liAbrir, liConferir, liGuardarSugestoes, liCopiarPedido, liEditalAtual, liTopicosDaLei, leiImpDe, fugaQuestoes, fugaArtigos, fugaJulgados, fugaMapa, fugaPref, fugaPrefDefinir, fugaChave, fugaVistosLer, fugaEstado, fugaVirar, fugaResponder, fugaResponderQuestao, fugaProximo, fugaOutros, fugaTerminar, fugaMandarRevisao, fugaFontesTodas, FUGA_ROTA, fugaRelogioAtivo, fugaAoFechar, fugaIr, fugaNotaCartao, fugaPainel, fugaDiasDesde, fugaDataCurta, fugaHistLer, fugaHistAnotar, fugaHistZerar, fugaMostrou, leiGancho, leiGanchoLimpar, leiGlosasPintar, leiGlosasDefinir, fugaPainelAberto, fugaPainelPor, fugaRodaNoPalco, qsNomeiaLei, qsTentativaAvulsa, leiConsAplicar, leiConsAlternar, leiConsModo, leiConsAbrirTopico, leiConsReceberCitacao, leiConsAtivo, leiConsLer, leiConsJurCitas, leiConsCitAtual: () => leiConsCit, leiConsArtAtual: () => leiConsArtObj, leiConsMarcarClique: () => { leiConsCliqueEm = Date.now(); }, lvCandidatas, lvSugestoesDoTopico, lvAbrirLeiDoTopico, lvLigarEAbrir, lvLigarVarios, lvPendencias, lvTopicosQueCitam, lvLinhaDiagnostico, lvEditalDoTopico, leiSugVinculoPintar, rtNivel, diagResumo, mmProblemasDoTopico, mmCartaoProblemas, mmCartaoCasa, mmArvoreDaChave, mmAlternar, mmFolhaEl, mmImprimirAtual, mmImprimirVarios, mmArvoreDoTopico, mmFiltroDefinir2: (f) => mmFiltroDefinir(f), mmQualLerAval, mmQualAvalPontos, mmQualPendentes, mmQualResolver, mmQualAceitarCorretos, mmQualCorrigir, mmQualPedidoAtual, mmEditorNaLinha, mmCurAlternar, mmCurMarcar, mmCurTocar, mmCurDoMapa, mmCurContar, mmQualItens, mmQualPedido, mmQualAval, mmQualGuardarAval, mmQualAbrir, mmArvoreComoLista, mmCuradoriaAtual: () => mmCuradoria, mmTreinoAtual2: () => mmTreino, mmTemMapa, mmAbrirNoMapa, rvTopicosComMapa, mmIaPedido, mmIaLimparResposta, mmIaMontar, mmIaAchar, mmIaGravar, mmIaApagar, mmIaGuardado, mmIaArvore, mmFonteDefinir, mmFonteAtual, mmIaAbrir, mmIaConferirTela, mmIaUsar, mmIaApagarTela, mmChave, mmChaveResumo, mmSemantica, mmPartirRotulo, mmCompactoAlternar, mmFiltroDefinir, mmCompactoAtual: () => mmCompacto, mmTreinoAlternar, mmTreinoRecomecar, mmRevelar, mmMarcarResultado, mmResultados, mmEsquecidos, mmCartaoLinha, mmVirarCartoes, mmTreinoAtual: () => mmTreino, mmUltimoAtual: () => mmUltimo, mmMarcasDe, matMapaAplicar, matMapaAlternar, matMapaIr, matMapaPintar, matMapaAtual: () => matMapaOn, fugaSortear, fugaEscopo, fugaClasse, fugaPorQueVazio, fugaFonteEl, fugaCartoes, fugaMarcas, fugaPrazos, fugaDicas, fugaAbrir, fugaFechar, fugaPintar, fugaTique, rvMontar, rvCriar, rvDoEdital, rvEstado, rvItemFeito, rvMarcarFeito, rvElegivel, rvAvisoEl, rvAbrir, rvPintar, rvMinDiaSugerido, rvApagar, matSoGrifosAtual: () => matSoGrifos, qsLimparCodigoEGravar, qsLerResposta, apkgTexAnki,
    matLimparColagem, matGravarCartoes, matContarCartoes, matAplicarColagem,
    matReg, matLogTexto, matLogAbrir, matLogLimpar, matLogCarregar,
    matAgrupado, matTiposDe, matAlternarLei, matRender,
    matAbrirFicha, matFichaEscopoAtual, matFichaEscolher, edAbrirFicha, matInfoTopico, matFichaRamosEstado, domNiveisDosRamos, matFichaTam, matFichaTecla, matFichaProximoRamo, matFichaOrdemRamos, matFichaRamoLembrado,
    leiIrDominio, leiIrCalor, leiIrDados, leiNuncaVistos, leiNuncaVistosPrioritarios, leiFilaNVIniciar, leiFilaNVProximo, leiFilaNVSair, leiFilaNVAtual: () => leiFilaNV, leiArtigoVistoMarcar, leiQuestoesDoArtigo,
    cfEhTitulo, cfTrechosDeTexto, cfTrechosDePaginas, cfImpressao, cfCobertura, cfItensDoTopico, cfItensDaResposta, cfFonteDe, cfFonteGuardar, cfFonteEsquecer, cfFonteDePdf, cfRotulo, cfLinhasDoQueFalta, qsTermosDeTexto,
    prepPintarFonteCob, prepFonteDoResumo, prepCobFonteAtual: () => prepCobFonte,
    prepIaLigada, prepIaLigar, prepIaPronta, prepIaInfo, prepIaPintar, prepIaGerar, prepFonteParaPedido, prepMontarPedido, prepListaDoQueFalta, prepCopiar,
    prepAulaDefinir: (v) => { prepAula = v; }, prepAulaAtual: () => prepAula,
    cfFonteTipo, cfFonteCompleta, cfMesmaFonte, cfCodigo, cfTextoNumerado, cfLerCodigos, cfCitadosDoTopico,
    prepPedido, prepPedidoContinuar, prepBloco, prepLerCartoes, prepLerResposta, prepContagem, prepGravar, prepDesfazer, prepAbrir, prepConferir, prepAplicar, prepFonteLer, prepFonteGravar, prepAbrirDaFicha, prepVoltarFicha, prepPintarNaFicha, prepFiltrarRamosNovos, prepRamosParaPedido, prepMontarPedido, ramOutrosTopicos, prepVoltaAtual: () => prepVoltaFicha, edOrdemDosRamos, edRamosGuardaChuva, edRamoEhDivisao, edRamosResumoTexto, edRamosAcao, edTopicoSemMaterial, ramFaixasDoRamo, ramRamoPorArtigos, ramIncidenciaDaLei, qsEhDeProva, ramFaixaTexto, ramPrimeiroArtigo, matFichaIrArtigos, ramLeiPrimeiroPintar, ramRamoDaQuestaoPorArtigo, ramRamoDoCartaoPorArtigo, ramNomeDivisao, ramNumChave, qsPasRamos, qsPasRamosEl, qsPasSituacao, qsPasOrdemEditais, qsUiFocoProximo, qsUiSitCurta, qsPasRamoDaQuestao, qsPasRamPreparar, qsPasRamLer,
    prepLidoAtual: () => prepLido, prepReciboAtual: () => prepRecibo, prepCtxAtual: () => prepCtx,
    fatosSuportado, fatosLojaDefinir, fatosCarregar, fatosPronto, fatoGravar, fatosGravarVarios, fatoApagar, fatosLista, fatosTotal, fatoDeResposta, fatoDeCartao,
    fatosRetroativo, fatosIniciar, fatosParaBackup, fatosDefinirTudo, fatosResumo, fatosPorTopico, fatosMinutosDoDiario, fatosPontos, fatosUiPintar, fatosUiCsv, fatosUiAbrir, fatosUiResumoLinha,
    fatosGravandoAtual: () => _fatosGravando, fatosUiPeriodoDefinir: (n) => { fatosUiPeriodo = n; },
    qsPdfLimpar, qsPdfQuestoes, qsPdfTexto, qsPdfExtrair, qsPdfPaginas, qsPdfFrase, qsUiPdfImportar, qsPdfGabaritoDoComentario,
    qsArtigosDaQuestao, qsTermosDaQuestao, qsParecidasNoTopico, qsIrmaJaVem, qsIrmasDe, qsIrmasDaAtual, qsAgendarIrma, qsIrmaAgendadaDe, qsIrmaDesfazer, qsUiIrmaLinha, QS_IRMA_PASSO, qsSessaoRetomar, qsSessaoLer,
    qsValorAcerto, qsPedeRevisao, qsMarcarChute, QS_PESO_CHUTE, qsUiChuteAlternar, qsUiPintarChute, qsChuteAtual: () => qsChute,
    leiResolverCitacao, leiAlteradorasDe, leiTemArtigo, leiAlteradaPor, leiChaveDeEspecieNumero,
    matRolLer, matRolDe, matRolGuardar, matRolMedir, matRolAplicar, matRolEscopoChave, matRolManter, MAT_ROL_CHAVE,
    matSecoesDeRamo, matTextoDaSecao, matTrocarSecao, matEscopoAtual, matEscopoEscolher, matSecaoSincronizar,
    ramBaseDe, ramGarantirBase, ramDadosDoRamo, ramDetectarRenomeacoes, ramConfirmarRenomeacoes, ramIgnorarRenomeacoes, ramPintarRenomeacao,
    jurRamoDe, jurLigarRamo, jurDesfazerRamo, jurContarPorRamo, jurMigrarRamos, jurRamoVerTodos,
    ramSecoesRenomeadas, ramSugerirRamoDaQuestao, qsUiRamosDoTopico, qsUiLigarRamosAbrir, qsUiLigarRamosAplicar, qsUiLigarRamosDesfazer,
    rpaLinhaBase, rpaExtensao, rpaPodeEditar, rpaTrocar, rpaPrompt, rpaLerResposta, rpaAbrir, rpaSalvar, rpaCancelar, rpaDesfazer, rpaPedir, rpaUsarResposta, rpaConferirResposta, rpaAoPassar, rpaDaSelecao, rpaBlocoDe, rpaEdAtual: () => rpaEd,
    riaPrompt, riaLerResposta, riaAplicarTexto, riaConferir, riaContarMarcas, riaAbrir, riaAbrirDoTopico, riaConferirTela, riaAplicar, riaDesfazer, riaMontarPedido, riaAcrescentarNovo, riaModoDefinir, riaObjetivoDefinir, riaModoDeAplicar, riaEditalId, riaPintarSugRamos, riaCriarRamos, riaRamosNovosDaResposta, riaObjetivoAtual: () => riaObjetivo, RIA_LEI_MAX, matPintarDuvidasBotao, matAgrupado, matLinhasLegitimas, matTopicosComLixo, matLixoNosCartoes, matLimparLixoCartoes, matSelosDe,
    matMarcasDe, matContarMarcas, matTirarMarcaDe, matTrocarCorDaMarca,
    matCartoesConsertar, matCartoesPromptCorrecao, matConsertoPerdas, matJuntarTags,
    mcPareiGuardar, mcPareiDe, mcPareiLer, mcEstMenuFechar, mcEstAndar,
    mcEstudarDireto, mcCartoesSalvos,
    mcEstIdxAtual: () => mcEstIdx, renderCartaoEstilizado,
    matCheiaTrocar, matCheiaAplicar, matCheiaAtual: () => matCheia,
    matAmpliar, matFonteMudar, matFonteZerar, matFonteDegrau, matColunaDefinir, matPintarJanela, MAT_FONTES, MAT_COLUNAS, telaCheiaPedir, telaCheiaSair, telaCheiaDe, leiModoAtual: typeof leiModoAtual === "function" ? leiModoAtual : () => leiModo,
    matFonteAtual: () => matFonte, matColunaAtual: () => matColuna, matFsNossoAtual: () => telaCheiaDe("resumo"),
    rsPartirTraco, rsTracosAtual: () => rsTracos,
    RS_ESPESSURAS, rsEspessuraDefinir, rsLarguraAtual, rsEspessuraCarregar,
    RS_FOLHA_NORMAL, RS_FOLHA_CHEIA, rsRedimensionar, rsCheiaTrocar,
    rsModoTrocar, rsModoAtual: () => rsModo, rsTextoAtual, rsTemAlgo,
    rsPintarGatilhos, rsSalvarNaQuestao, rsDaQuestao, rsAberto, rsGatilhosIniciar,
    rsVidroTrocar, rsVidroAtual: () => rsVidro, rsFolhaDaTela,
    rsNotaNova, rsInserirSimbolo, simbAutoTrocar, rsQuadroAlternar, rsNotasAtual: () => rsNotas, rsPeloLapis,
    rsCompactar, rsLerTudo, rsGravarTudo, rsNoIdb, rsCacheForcarTeste, tnEsc, tnTeclaAnotar, tnBarraAjustar,
    tnFerramenta, tnCorEscolher, tnAbrir, tnFechar, tnQuadroAlternar, tnTextoNoQuadro, TN_CORES, tnComecar,
    rsCheiaAtual: () => rsCheia, rsPrepararPara, rsTela,
    rsEspessuraAtual: () => rsEspessura, rsFerramenta,
    matMarcaSobPonteiro, matTextoVivo, MAT_MARCAS, MAT_TIPO_POR_SINAL, matVarrerMarcas,
    matNegritoQuebrado, matConsertarNegrito,
    matGravarDica, matDicaDe, matIncorporarDica, uiTexto, abrirModal,
    matGravarQuestao, matQuestaoDe, matIncorporarQuestao,
    matConsertarPlano, matConsertarLinha, matConsertarAbrir, matPintarConserto,
    matAlternarDicas, matLinhaTorta, matNegritoQuebrado, matConsertarNegrito,
    matEquilibrar, matTemConteudo, matLimitesDaLinha, matResolverDuvida,
    matLimparMarcas, matMarcasNoTexto,
    qsUiPintarConf,
    qsSemelhante, qsParecenca,
    qsUiRegistrarEstudo, regDeQuestoes,
    qsUiCartoesDaQuestao, qsPromptCartao, matCartoesLer,
    matCartoesPrompt, matCartoesAbrir,
    mcTextoSemCartao, mcEstudarAbrir,
    montarBarraModos, modosRecolher, qsPromptCaderno, qsUiIniciar,
    BK_CHAVES, hojeISO, edCompararColagem, edConferirColagem, edColarRecolocar,
    edColarCopiarLista, edColarLimpar, edPartesDoNome, edRadical,
    edColarPrompt, edHerdeirosDe, edRecolocarPerdidos, edNormalizar, edPalavras, edDiscEmRisco, edAcertos, edCumprimentoBlocos,
    edDiscComFolga, ED_CEDE_SEM_MINIMO, ED_CEDE_REVISAO, ED_FAIXAS, ED_FOLGA_MINIMO,
    ED_AMOSTRA_MINIMA, ED_MARGEM_ACERTO, qsUiResponderAbrir, qsPlacar,
    qhCarregar, qhTodos, qhIniciar, qhAtualizar, qhEmAndamento, qhResumo,
    qhApagar, qhLimpar, qhRotulo, qhGravar, qsUiHistRender, qsUiHistRefazer,
    qsUiRepescar, qsErradasDaSessao, qsUiPintarSessao, qsUiDobra,
    gerLogCarregar, gerReg, gerLogTexto, gerLogNumeros, gerLogLimpar,
    gerMotivoTexto, gerMotivoLinha, gerLogDiaLocal, gerBotao, gerLogPintar,
    gerLogAbrir, gerLogTipoAlternar, gerLogTodos: () => gerLog,
    gerLogFiltros: (f) => {
      if (f && "hoje" in f) gerLogSoHoje = !!f.hoje;
      if (f && "erros" in f) gerLogSoErros = !!f.erros;
      if (f && "tipo" in f) gerLogTipo = f.tipo || "";
      return { hoje: gerLogSoHoje, erros: gerLogSoErros, tipo: gerLogTipo };
    },
    qsUiRender, qsUiLerFiltros, qsUiListaFiltrada, qsUiTopicosDoEdital,
    leiGaveta, leiMarcadorMudar, leiArtigoDoTopo, leiFlutAtualizar, leiRefsRelativas, leiRelativasResolver, leiLocAtualizar, leiLocDefinir, leiLocLigado, leiLocCadeia, leiCitaLocAtualizar, leiRetomar, leiContinuarLei,
    leiOpcDaLei, leiAjusteRecusar, leiAjusteDecidir, leiAjusteFrase, leiAjusteVistos, leiLerLei, leiIrDados, leiEhAlteradora, leiParcelaCitada, leiRegioesCitadas, leiLerCitacoes, leiAlvoDaAlteracao, leiLinhaFechaCitacao, leiLinhaCitacaoInteira, leiMarcaDoFecho, leiContaAspas,
    toast, toastMsg, leiPreAvisar, leiPreCancelar, leiLinhaDeConteudo, leiDupSoConferir, leiRevogacaoDaLinha, leiRevogacaoDoArtigo, leiRevogacaoDoAnexo, leiOptLinhaRev, leiPintarAnexos, leiAnexosAlternar, leiAnexosOcultosLer,
    leiMarcarTachado, leiSegmentosDoHtml, leiTirarTachado, leiDocxXmlParaHtml, leiTextoDeDocx, leiTipoDeArquivo, leiArtigoRevogado, leiContarRevogados, leiSemDispositivosRevogados, leiHtmlParaTexto, leiCharsetDoHtml, leiDecodificarArquivoHtml, leiTextoDeArquivoHtml, leiArquivoHtmlLido, leiInserirNoCampo, leiIrUnidadesEl, leiIrChipEl, leiCitacaoPreviewAbrir, leiTrocarModo, leiPreIdentificadoresEl, leiUpdPrimeiroAtencao, leiUpdAceitarSeguros, leiTirarMarcasTachado, leiAcharTachados, leiColarComTachado, leiPreOriginal, leiPreConfirmar, leiPreAceita,
    leiCorpoHtml, leiChipsDeAlteracao, leiPreBlocosEl, leiBlocoArtigosTxt, leiPintarLeitura, leiAjusteRisco, leiPreItemEl, leiPreAnexoVerEl,
    lixLer, lixJogar, lixRestaurar, lixRestaurarUi, lixApagarDeVez, lixEsvaziar, lixContar, lixRisco, lixAvisoRisco,
    lixInserirBloco, lixJuntar, lixRecusou, lixDesfazer, lixAbrir, lixPintar, lixRecarregar, lixTexto, lixAtualizarBotao,
    lixLimites: (max, chars) => { lixMax = max; lixMaxChars = chars; },
    decLer, decRegistrar, decRegistrarLote, decMarcar, decPorRegra, decExportar, decLimpar, decRecarregar,
    decDefinirTudo, decCacheForcarTeste, decCacheAtual, decIdbSuportado,
    citDestacarRecem, citUltimoDestaqueLer: () => citUltimoDestaque, leiCitaVincInfoPintar, qsVincEscolherPara,
    leiBolhaAtualizar, leiBolhaVincular, leiBibNova, leiBibNovaEditor, leiNovaAbrir, leiNovaIr, leiNovaDefinirPrincipal,
    leiNovaAdicionarAlt, leiNovaTirarAlt, leiNovaComecar, leiNovaEtapa, leiNovaFim, leiNovaFaixaTexto, leiNovaArquivoPrincipal,
    leiNovaCtxAtual: () => leiNovaCtx, leiTextoDePdf, leiPdfTracos, leiPdfLinhas, leiPdfGirado, leiPdfFontesMarca, leiQuandoLocal, leiPdfHtml, leiPdfRiscado, leiLerArquivoLei, leiAltFilaNovaAtual: () => leiAltFilaNova, leiCtxDoLeitor, leiFontePintar,
    matRepararLacunas, matRepararLacunasTudo,
    matRecentesLer, matLembrarRecente, matReabrirRecente, matPintarRecentes, matEstadoEstudo, matEstadoTexto, matTopicosSemMaterial, MAT_RECENTES_CHAVE,
    bkAguardarGravacoes,
    jurCacheForcarTeste, jurCacheAtual, jurIdbSuportado, bkLerJuris, plBytesJuris,
    leiConferirArvore, leiHtmlBlocoDaLei, leiComoConferencias, lpiPedido, lpiLer, lpiUsar, lpiUsarTodas, lpiDesfazer, lpiNota, lpiCerta, lpiVaiIa, lpiLerResposta, lpiEstado, lpiSugestoes, lpiPontos, LEI_RE_SINAL_CONTEUDO,
    ledConjunto, ledContar, ledCobDe, ledPendContar, ledContagemPasta, leiBibAbaTrocar, leiBibLimparFiltros, leiBibFiltrosCarregar, leiNomeVisivel, leiBibFiltrosAtuais: () => ({ aba: leiBibAba, ordem: leiBibOrdem, cob: leiBibCob, estado: leiBibEstado }),
    decAbrir, decPintar, decCopiar, decBaixar, decApagar, decRiscoDoTexto, decTituloDaRegra, decDoPeriodo, decPeriodoAtual, decDefinirPeriodo, decLocal, decFuso, decPintarPeriodo, decDataCurta,
    decLimites: (max, chars) => { decMax = max; decMaxChars = chars; },
    leiEdAbrir, leiEdSalvar, leiEdApagar, leiEdTrocar, leiEdSujo,
    leiFonteDefinir, leiFontePintar, leiFonteCarregar, leiJanelaMudar, leiJanelaAplicar, LEI_JANELAS,
    leiColunaDefinir, LEI_COLUNAS, leiColunaAtual: () => leiColuna, leiFonteAtualPx: () => leiFonte, leiCheiaAtual: () => leiCheia,
    leiJanelaAtual: () => leiJanela,
    document,
    plBarraCopiar, plTextoDaQuestao, RS_CANETAS,
    GR_CORES, grCorAtual, grEscolherCor, grMarcasDe, grGuardar,
    grEsquecerTudo, grPintarVetor, grTrechos, grNormalizar,
    grAcrescentar, grTirarEm, grLimpar, grPosicaoDe, grPintar,
    grEnvolver, grDaSelecao, grLimparTela, grContar, qsLoteDe, qsLotes, qsApagarVarias, lixLer, qsUiVerLote, qsUiPintarLoteAcoes, qsUiApagarLote, qsUiRefazerLote, qsUiFiltroAtual: () => qsUiFiltro, leiVerDefinir, leiVerAtual: () => leiVerFiltro, leiVerContar, fmtMontar, fmtBlocos, fmtTemAlgo, fmtPedacos, cmMontar, cmTemEstrutura, cmClassificar, qsTabelaEmLinhas, simbLigarCampo,
    grLembrarSelecao, grSelGuardadaAtual, grEsquecerSelecao,
    qsUiFerramentas, qsUiPintarCores,
    qsFerMenu, qsFerFechar, qsFerPosicionar,
    qsFerAbertoAtual: () => qsFerAberto,
    qsRodapeAbertoAtual: () => qsRodapeAberto,
    qsEnunColapsadoAtual: () => qsEnunColapsado,
    qsOpRiscada, qsOpRiscarAlternar, qsOpGestoLigar,
    qsRiscadasAtual: () => qsRiscadas,
    /* dispara nos ouvintes do documento: e assim que o navegador conta
       ao app que houve um clique fora ou um Esc */
    docDisparar: (tipo, ev) => {
      (document._ouvintes[tipo] || []).slice().forEach((f) => f(ev || {}));
    },
    docOuvintes: (tipo) => document._ouvintes[tipo] || [],
    RS_BORRACHAS, rsBorrachaDefinir, rsBorrachaRaioAtual: () => rsBorrachaRaio,
    leiBotao, leiLog0: () => leiLog.filter((x) => x.t === "erro").length,
    leiReg, leiLogTexto, leiLogAbrir, leiLogPintar, leiLogFiltrado, leiGrifoGravar, leiFilaMenuRotulo, leiAlvoSeloPintar,
    leiCheiaTrocar, leiFonteMudar, LEI_LOG_CHAVE,
    leiTrocarPara, leiVincularAbrir, leiVincFiltrar, leiVincNorm, leiProcSugestoes, leiProcAbrirNova, leiAbreviarNorma, leiProcAbrir, leiProcSalvar, leiCamposDoNome,
    leiClozeAbrir, leiClozeConferir, leiClozeAplicar, leiRanking, leiIrPintar, leiIrIr,
    leiTextoDoTopico, leiAvisoNomePintar, leiRelatorioVinculos, leiAlvosCtx, leiAlvoEscolher, leiAlteracoesRecebidas, leiAlteracoesDe, leiChipsRecebidos, leiFaixaAlvoPintar, leiLacunaChip, leiLacunaClique, leiConsultaAbrir, leiCitacaoHtml, leiLacunasRegAtual: () => leiLacunasReg, leiAlvoCtxAtual: () => leiAlvoCtx, leiSecoes, leiArtigosDaSecao, leiAlvosCandidatos, leiArtigoDoAlvo, leiDispositivos, leiDescreverLacuna, leiLacunasDoBloco, leiArtigoParaConsulta, leiIdentidadeTela, leiIdentidadeDesfazerTela, leiIdentBotoes, leiIdentidadeDivergente, leiIdentidadesDivergentes, leiCorrigirIdentidades, leiIdentidadesDesfazer, leiIdentidadesRecibo, leiAplicarNoTopico, leiEtiquetaDe, leiDoTopicoAtual,
    leiPintar, leiIrArtigo, leiAbrirNoArtigo, leiIrAbrir, leiNovaAbrir,
    leiTxtChave, leiEspecieChave, leiRotuloAntes, leiCitacoesNoTexto,
    leiConstLocal, leiConstLocalDaLei, leiRotuloEhDaLei, ledChaveNome, leiRotuloChave, leiCasarRotulo, leiCandidatosDoRotulo, leiApelidoChave,
    leiDuplicados, leiSinaisDoArtigo, leiPalavrasDiferentes, leiAplicarDuplicados,
    leiSepararColagem,
    leiPreprocessar, leiAplicarPreprocesso, leiRepetidosNoArtigo, leiSugerirEntre,
    leiNumeracao, leiNormalizaComparacao, leiForaDaSequencia, leiPareceAlteradora,
    leiConfereIdentidade, leiCoberturaDaAtualizacao, leiAlertasDaMudanca, leiCompararVersoes, leiDiffLinhas,
    leiGrafiaDaLinha, leiPreAnalisar, leiNumeracaoLinhas, leiNumeracaoDaLei, leiUpdGuardas,
    leiRevisarColagemAbrir, leiPrePintar, leiPreRecusadas, leiPreRecusadasNum, leiPreRecusadasDivisao, leiPreConfirmar, leiPreOriginal, leiPreCancelar,
    leiPreSugestoes, leiPreCtxAtual: () => leiPreCtx,
    leiUpdGuardaAbrir, leiCobPintar, leiCobConfirmar, leiCobCancelar, leiCobCtxAtual: () => leiCobCtx,
    leiUpdModoAusentesAtual: () => leiUpdModoAusentes, leiPintarAnexos,
    leiNumeroNorm, leiEspecieNorm, leiEnteDoTexto, leiChaveIdentidade, leiMesmaLei,
    leiAcharIgual, leiIdLivre, leiDuplicadasNaBiblioteca, leiMarcarDistintas,
    leiSoltarPonteiros, leiMesclar,
    leiJaAbrir, leiJaPintar, leiJaConfirmar, leiJaCancelar, leiJaCtxAtual: () => leiJaCtx, leiUsarExistente,
    leiBibAbrir, leiBibPintar, leiBibLista, leiBibCartao, leiUsosDaLei, leiAbrirAvulsa,
    leiBibFiltrar: (f, q) => { leiBibFiltro = f; leiBibTexto = q || ""; },
    leiBibApagar, leiBibDesligar, leiDesligarTopico, leiConsequenciaDesligar,
    leiTopicoAbrir, leiTopicoPintar, leiTopicosDisponiveis, leiTopCtxAtual: () => leiTopCtx,
    leiEstruturaArtigo, leiLerRotulo, leiRomanoValor, leiValorRomano, leiRotuloDaUnidade, leiContextoDeLinhas, leiLerFaixaRevogada,
    leiDupContextoEl, leiRelatorioFluxo, leiRelatorioCopiar, leiRelatorioPonto, leiRelatorioPontoCopiar, leiRelatorio24h, leiRelatorio24hCopiar, leiLogCarregar, leiMapaItemEl, leiSeguro,
    leiAcharUnidades, leiConsumirEndereco,
    citVinculosLer, citVinculosGravar, citChave, citLerArtigos, citVinculoSalvar, citVinculoRemover, citVinculosAplicar, citComVinculo, leiDeduzirRotulos, riaLeisDoTopico,
    leiIrUnidade, leiLinhasDesenhadas, leiBlocoDoArtigo, qsVincAbrir, qsVincPintar, qsVincEscolher, qsVincSalvar, qsVincBotao, qsVincSelecao,
    qsVincCtxAtual: () => qsVincCtx,
    leiDataDaLei, leiCabecalhosAlteradora, leiMarcaDoTrecho, leiLerBlocoAlterado, leiMesclarFragmento,
    leiMontarArtigo, leiLerAlteradora, leiAlteradoraCitaLei, leiDataUltimaAlteracao, leiItensDaAlteradora,
    leiAtualizarAlteracoes, leiGuardarAlteradora, leiUpdAlteradoraAtual: () => leiUpdAlteradora,
    leiRomanoDoAnexo, leiAnexosDaAlteradora, leiOrdemDeAnexo, leiAnexoDaLei, leiItensDeAnexos, leiAplicarAnexo,
    leiMesAbrir, leiMesPintar, leiMesConfirmar, leiMesDistintas, leiMesCtxAtual: () => leiMesCtx,
    leiDuplicadosAbrir, leiDupPintar, leiDupConfirmar, leiDupCancelar, leiDupSugestoes,
    leiDupCtxAtual: () => leiDupCtx,
    leiDupIaPedido, leiDupIaLer, leiDupIaUsar, leiDupIaTrecho, leiDupIaAchou,
    leiNumCruLimpo, leiMigrarNumOrdinal, leisMigrarNumOrdinal,
    leiAcharSumario, leiAcharQuebras, leiNomeDoTitulo, leiTirarSumario,
    lvgDigital, lvgPedido, lvgLer, lvgArtsDe, lvgSelo, lvgPendentes, lvgAbrir, lvgLerResposta, lvgGuardar, lvgColarAlteradora, lvgCtxAtual: () => lvgCtx,
    leiIrAbrir, leiSepConferir, leiSepSuspeitas, leiSepRodape, leiSepSeparar, leiAltFilaLista, leiAltFilaAdicionar, leiAltFilaArquivos, leiAltFilaPintar, leiAltFilaComecar, leiFilaItem, leiFilaOrdenar, leiFluxoGarantir, leiFluxoEtapa, leiFluxoTexto, leiFluxoAbrir, leiFluxoCopiar, leiFluxosLer, leiFluxoAtual: () => leiFluxo, leiRelatorioFluxo, leiSepPendentes, leiSepIrNumero, leiSepProximo, leiSepMarcar, leiSepCtxAtual: () => leiSepCtx,
    leiRepetidosDaLei, leiRevisarRepetidos,
    leiSujoDefinir: (v) => { leiSujo = v; },
    leiIdAtualValor: () => leiIdAtual,
    /* (19.317.0) reportar a tela */
    relRetrato, relMontar, relMascarar, relSoDoApp, relChecagens, relAbrir, relGuardar, relMudar, relApagar, relLista, relGravar, relPintarDiag, relIniciar, relTecla, relCor, relContraste, relRetratoFechada, relTextoAbertas, relTextoVer: () => relTexto, relAtualVer: () => relAtual, REL_MAX, REL_TXT_MAX,
    /* (19.295.0) a esteira */
    /* (19.340.0) o exemplo, as dicas e o "?" */
    aprIniciar, aprExemploAbrir, aprExemploSair, aprAjudaAbrir, aprPode, aprDicas, aprExVer: () => aprEx, APR_PODE, APR_NAO_PODE, EAC_COMANDOS,
    estMudar, estOndeEl, estIcone, estTextoDecisoes, estCopiarDecisoes, estAdiar, estAcaoAdiar, estResponder, estAcaoResponder, estTrocarModo, estAgora, estPrecisa, estGrupo, estLivre, estVisiveisVer: () => estVisiveis(),
    piaPodePedir, lpaEndereco, lpaLeiDoNome, lpaAno, lpaEhLocal, leaOnde, leaBusca, leaPiaParaIa, LPA_ONDE, LPA_NOMES,
    leaAnalisar, leaAnalise, leaReceber, leaAcaoArquivo, leaDistribuir, leaAssumir, leaAssumida, leaMudar, leaChave, leaNaBiblioteca, leaEndereco, leaOficial, leaLacunas, leaPiaLer, leaPiaReceber, leaPiaMandar, leaPiaPedido, leaPiaEscolhidas, leiCriarRegistro, leiDupDecisoesPadrao,
    piaTopicos, piaOrdenar, piaContexto, piaPedido, piaLer, piaMandar, piaAbrir, piaPintar, piaCopiar, piaColar, piaReceber, piaIniciar, piaTrocarEdital, piaEscolher, piaEstado: () => pia, estSemAlertaVer: () => estSemAlerta(),
    cqDispositivo, cqMesmaResposta, estPropor, estAceitar, estRecusar, estVoltar, estDesfazer, estAjustar, estAbrir, estPintar, estLojaDefinir, estCarregar, estIniciar, estAcaoAceitar,
    cnfContexto, cnfCitacoes, cnfSugerir, cnfAlinhar, cnfComparar, cnfTrechos, cnfMiolo, cnfCartao, cnfQuestao, cnfResumo,
    cnfItem, cnfRever, cnfPedido, cnfLerCorrecao, cnfCorrigir, cnfPedir, cnfReceber, cnfAuto, cnfPreparo, cnfTrocaArtigo, cnfTrocar, cnfLeiDoItem, cnfQuestaoTexto, cnfBiblioteca,
    estNotas, pdEntendi, estAbrirProp, rvcPreparar, rvcLista, rvcEscolher, rvcPacote, rvcMotivos, rvcConta, rvcContaTxt, rvcRazaoTxt, rvcBiblioteca, pdEhRevisar,
    estAcaoDesfazer, estAcaoSugerir, cncIniciar, cncAbrir, cncOnde, cncLink, cncAbreEl, cncAviso, fdEsteira, patEdital, patAbrir, patFracosDe, patFracos, patOnde, pmPressa, pmNome, agJuntarClaude, mnuTexto, mnuOpcoes, askEstado, askJeitos, askPintar, askAbrir, askIniciar, pmTextoSkill, jeiAtual, jeiLer, jeiGravar, jeiAceitou, jeiAceitar, jeiGemPronto, jeiGemini, jeiOptin, jeiAbrir, jeiPintar, jeiUsar, jeiColar, jeiLimpar, jeiTestar, jeiUsoPintar, jeiIniciar, jeiEstado: () => jei, pgPassos, pgDados, pgLimpo, pgEspera, pgErroTxt, pgRodar, pgProximo, pgCancelar, pgDeNovo, pgLiberar, pgVirou, pgDiaG, pgParar, pgCopiar, pgColar, pgReceber, pgLeis, pgIniciar, pgDele, pgAgora: () => pg, pgFoiAgora: () => pgFoi, pgColaAgora: () => pgCola, pgAba: () => PG_ABA, jurIaCota, jurIaCancelar, jurIaPerguntar, pdPor, pdPronto, pdOQue, pdLer, pdGravar, pdEstado, pdProps, pdConta, pdEntender, pdSugestoes, pdAdicionar, pdTirar, pdDaAgenda, pdAtivoDe, pdSinal, pdAbrir, pdPintar, pdAdd, pdPor, pdCopiar, pdConferir, pdDaTela, pdTirarPedindo, pdParaColar, pdIniciar, pdChegou, asPares, asResponder, asConta, asGuardar, asPedir, asVer, asChegou, asNaJanela, masAbrir, masMontar, masCodigo, masLer, masVeredito, masPedido, masReceber, masResponder, masGuardar, masGemini, masCopiar, masColar, masAoFechar, masLista: () => masItens, masIniciar, vkSugRecusados, cncVerPermissao, cncPasso1, cncInstalar, cncPintar, rgEventos, rgQuando, rgIniciar, rclLer, rclPintar, rclIniciar, rclDados, rclConTxt, estPropostaEl, estAbrirProp, relFichaAgenda, relFichaPlano, relFichaDiag, REL_FICHAS, regEhFixo, estAcaoRecusar, recLer, recMotivar, recSeparar, recResultado, recParaPedido, recPainelEl, recPerguntar, recSituacao, recAssina, recMudarEl, estPendentes, plPlanoDe, pnContextoIA, estBaixarDecisoes, estAvisosResumo, estPedeAmostra, estEscolha, estMarcar, estEscolhidos, estConta, estItensDaAba, estItensOrdem, estParecenca, estDaBarra, estBarraTexto, estBarraBotao, estEfeito, estFraseResumo, estVarios, estComAlerta, estComparaEl, cqIgnorados, estDeQuem, eacComando, eacAssinaturaRepetido, estVisiveis, edRepartirSemana, hubVistaDefinir, edCabemHoje, pmLigar, pmLigado, pmConectar, pmMensagem, pmExecutar, pmPintar, pmTextoAtualizar, pmRotulos, pmVelho, pmConversasVer: () => pmConversas.map((c) => Object.assign({}, c)), pmCopiar, pmTextoCode, pmTextoDesktop, pmUso, pmIniciar, pmFechar, pmEstadoAtual: () => pmEstado, pmAgenteAtual: () => pmAgente, eacExecutar, agVisto, agPermitido, agAlternar, agPermitirBarrados, agDispensar, agLer, agLista, agAbrir, agPintar, agResumo, agChave, agNomeLimpo, agAutorLimpo, agRotulo, agFiltroChave, eacAutor, estPintarAutores, cpVestir, cpVestirTodos, cpAnotar, cpTecla, edColarPedidoRotulo, cpAbrir, cpFechar, cpBaixar, cpCopiarDeNovo, cpNomeArquivo, cpTextoDe: (b) => cpTextos.get(b), cpAbertoAtual: () => cpAberto, estItemEl, edListaTeste: (fn) => { fn(editais); }, gcMesmoDado, gcFichaDiferencas, gcFichaDoTexto, ecTexto, ledAssuntosNoTexto, estParaBackup, estEsperarFila, bkEsperarDados, estLidaZerar: () => { estLida = false; estLista = []; }, estRestaurar, bkAguardarGravacoes, estPodar, estTrecho, estListaVer: () => estLista,
    leiSiglasDoNome, leiApelidoAdicionar, leiChamadasDe, leiLugarDetectar, leiRegulamentoDaLei, leiRotulosPopulares, leisChegando, leiBibEscolherPasta, leiBibAbrirNoEdital, lvParesPendentes, pasIndice, lvLigarTodasPendentes, diagPintarConsertos, leiRegulamentoDoRotulo, leiFraseVariantes, leiUpdEhPropria, leiUpdSoFormatacaoDifere, leiUfPeloNome, leiLugarDoEdital, leiLugarDoContexto, leiDesempatar, leiCasarRotuloDetalhe, leiProcLugarEsfera, leiProcLugarLer, leiLugarDe, leiLugarRotulo, leiLugarChave, leiUfDe, leiMunicipioDoTexto, leiUfDoTexto, leiEnteNorm, leisMigrarLugar, leiEnteDoLugar, leiChamadasDoApelido, leiChamadasDoTexto, leiChamLimpar, leiChamadasAutomaticas, leisMigrarChamadas, leiOrgaoDoNome, leiChamadasSugeridas, leiProcChamIniciar, leiProcChamIncluir, leiComecaDispositivo,
    leiSubstituirArtigo, leiInserirArtigo,
    leiArtigos, leiArtigo, leiBlocos, leiEstruturaLei, leiCasarArtigo, leiNomeDaDivisao, leiMigrarBlocos, leisMigrarBlocosDe, leiDiagnosticarLei, leiMapaAbrir, leiMapaIr, leiCitacoes, leiIdentificar, leiNumNormal,
    leiNumOrdem, leiEmenta, leisLerTudo, leisLista, leiId, leiDe, leiGuardar,
    leiApagar, leiLigar, leiDesligar, leisDoTopico, leiParar, leiProgresso, leiIndiceDoMarcador,
    leiBlocoLido, leiBlocosLidos, leisMigrarDe, LEIS_CHAVE,
    leiNotaDe, leiNotaDeEm, leiNotaTrechoDeEm, leiNotaGuardar, leiNotaAbrir, leiNotaSugerir, leiNotaSalvar,
    leiNotaTrechoDe, leiNotaTrechoGuardar, leiNotaTrechoAbrir, leiNotaTrechoMarcar,
    leiNotaCopiarPrompt, matChaveDica,
    leiArtigosEfetivos, leiArtigoAlterar, leiEmCamada, leiDisciplinasDe,
    leiAtualizarAbrir, leiAtualizarComparar, leiUpdMostrar, leiUpdMover, leiUpdLeiAtualPintar, leiLadoAbrir, leiLadoPintar, leiLadoIr, leiLadoDoAtualizar, leiLadoEscolher, leiLadoRestaurar, leiLadoProsseguir, leiLadoTextoFinal, leiLadoPadrao, leiLadoCtxAtual: () => leiLadoCtx,
    leiUpdAceitar, leiUpdPular, leiUpdIA, leiUpdIAAplicar, leiAtualizarAplicar,
    leiUpdComparoAtual: () => leiUpdComparo, leiIdAtualVer: () => leiIdAtual, leiLadoCtxVer: () => leiLadoCtx, leiBibPastaVer: () => leiBibPasta, leiBibPintarVezVer: () => leiBibPintarVez, leiCobCtxVer: () => leiCobCtx, leiUpdIdxAtual: () => leiUpdIdx,
    leiUpdIrPara, leiUpdPularPara, leiUpdPreviaAbrir, leiUpdPreviaNav, leiUpdCheiaTrocar,
    leiUpdLerParecer, leiUpdChaveRotulo, leiUpdParecerFechar,
    leiUpdDispositivosDif, leiUpdResumoItem, leiUpdAlertasJuntos, leiUpdJaAplicada, leiUpdDispensarJaAplicadas, leiUpdCheiaPreferida, leiUpdGrupo, leiUpdIAContar, leiArtigoAlterar,
    leiPintarEdicaoLivre,
    leiLigarCitacoesEm, leiCitarNoTexto, leiCitacaoBotao,
    leiCitacaoPreviewAbrir, leiCitacaoPreviewAbrirLeiInteira,
    leiCitaPreviewAlvoAtual: () => leiCitaPreviewAlvo,
    matCitacoesLigar, matCitCtx, matCitLink, matCitIr, matVinculosAbrir, qsUiVoltaDe, qsVincT,
    jurCombina, jurSugerirTopico, jurCandidatosDestino, jurPalavras, jurLoteCandidatosAtual: () => jurLoteCandidatos,
    jurBibAtualIniciar, jurBibAtualPedido, jurBibAtualLerResp, jurBibAtualAplicar, jurBibAtualDesfazer, jurBibAtualSair, jurAtualCtxAtual: () => jurAtualCtx, jurAtualLer, jurAtualAplicar, jurAtualDesfazer, jurAtualPedido, jurPrecisaRever, jurForaDeVigor, jurSeloSituacao, JUR_REVER_DIAS,
    matTabCelulas, matTabEhSeparador, bkaComparacao, bkaOndeEncolheu, bkaOndeLinhas, bkaRegraTopicosMudou, bkaPintarTudo, bkPintarUltimo, bkaVerBoa, bkaQuaisFicam, bkaSemanaDe, bkComRegistro, bancVigiaGravou, bancVigiaLimpou, bancVigiaAbrir, bancVigiaContar, bancVigiaRelogioDefinir, BANC_SELO_CH, BANC_COPIA_CH, bancAlvoLimpar, bancAlvoSair, leiCitaVizinho, leiCitaVoltar, leiCitaSeguir, leiCitaFonteMudar, leiCitaNivelClasse, leiCitaTrechoTrocar, leiCitaPilhaAtual: () => leiCitaPilha, leiCitaAlvoAtual: () => leiCitaPreviewAlvo, leiFonteAtualCita: () => leiFonte, aeTempoModelo, aeDesempModelo, aeChaveDisc, aeTrocas, aePintarTrocas, aeRelatorio, plRede, plRegistroAbrir, leiCorrLimpo, leiCorrSerializar, leiCorrRiscar, leiCorrAchar, leiCorrAplicar, leiCorrOpEditar, leiCorrOpRiscar, leiCorrOpJuntar, leiCorrOpSeparar, leiCorrLocalizar, leiCorrResumo, leiCorrSelecaoAgir, leiCorrEditarAbrir, leiCorrDesfazer, leiCorrIrPara, leiCorrRelatorio, leiCorrAdicionar, leiPreCtxAtual: () => leiPreCtx, leiMapaMudancas, leiMapaHistoriaArt, leiMapaLinhaTempo, leiMapaPodeDevolver, leiMapaDevolver, leiMapaTextoQueSaiu, leiMapaSoMudouAtual: () => leiMapaSoMudou, leiMapaMudancasAtual: () => leiMapaMudAtual, leiMapaForaDoTexto, leiDecLigarAntigas, leiMapaDiffPalavras, leiMapaDiffTrechos, leiMapaDiffEl, leiMapaTextoRevogado, bkaErroExplicar, bkaErroInfo, bkaPermitido, bkaMotivoParado, bkaMudancasSemCopia, leiCorrParecidos, leiCorrAplicarParecidos, leiCorrCasoDeTeste, leiCorrArtigoParecidos, leiCorrArtigoAplicarParecidos, ledCanon, ledCatalogoNoTexto, ledNomesNoTexto, ledCasarPorNome, ledCitadasSituacao, ledOutrasFontes, ledRotuloLacuna, ledOrigens, ledSepararCobertas, ledDiferenca, leiCorrArtigoSalvar, leiCorrArtigoDesfazer, leiCorrReaplicar, leiCorrDoArtigo, leiEdSalvar, leiCorrConfirmadas, leiCorrGravarPendentes, leiCorrGravarNaLei, leiDecBatizar, leiCorrMapaTexto, leiCorrMapaEl, dagPintar, dsRedacoesNaSemana, dsAgendaSujaAtual: () => dsAgendaSuja, dsReleitura, dsReler, dsRelerDevidas, dsRelerDaSemana, dsReescritas, dsRedacaoOrig, dsRedacaoDoTema, dsPiorDaSemana, dsPropostasFiltradas, dsPromptPacote, dsPromptProposta, dsPropSel, dsItemTrechoModelo, dsItemCartaoTexto, dsItemVirarCartao, dsCitBase, dsLigarCitacoes, dsRepintarAposLeis, ledIdSeguro, ledDiscursivas, ledNormDisc, dsEspelhoItens, dsEsqGuardar, dsEsqDaSemana, dsCaderno, leiPreCausasNum, leiPreAnexoCandidatos, leiPreAnexoManual, leiEhAnexoNomeado, dsParagrafos, dsFrases, dsDividirEmParagrafos, dsItensDoEspelho, dsModeloDividir, dsPropMarcarLida, dsPropLida, aeRevisoesModelo, aePintarRevisoes, aeRelatorio, aeIaAbrir, aeIaCopiar, aeIaGemini, aeIaLigar, aeIaLigada, aeIaPronta, aeIaSecoesLer, aeCoberturaModelo, aePintarCobertura, dagMinEscrita, dagReservaMin, dagSemana, dagMarcar, dagMarcas, dagEscritasSemana, aeOrientacoes, aeDiscursivasInfo, aeOrientDiscursiva, aeModelo, aeAlertas, aePeriodoLer, aePeriodoDefinir, aeSegunda, aeDiaDe, aeRelogioDefinir, plArmazemAbrir, plContaTxt, plAbaAtual: () => plAba, ledModelo, ledAssuntosNoTexto, ledAssuntosDaDisciplina, ledChavesNoEdital, ledSoEdital, ledOrigens, ledAbrir, ledPintar, jmpVista, jmpVistaTrocar, jmpAnos, jmpTemas, jmpPeriodo, jmpPeriodoDefinir, jmpTocarAno, jmpPintar, jmpFiltradosSem, jcfIaPedido, jcfIaLer, jcfIaGuardar, jcfIaVerificacoes, jcfIaAplicarTexto, jcfIaAplicarCampos, jcfIaGemini, jcfIaCopiar, jcfVerificacoes, jcfClassesDaEmenta, jcfClassesGuardadas, jcfRisco, jcfFila, jcfLinks, jcfAbrir, jcfIniciar, jcfConfere, jcfProblema, jcfPular, jcfVoltar, jcfSalvarCorrecoes, jcfDesfazer, jcfAtualEstado: () => jcf, jurBibSelecionar, jurBibFiltrosTrocar, jurBibChipsAtivos, jurBibFiltrosAbertos, ramRamosDoTopico, ramSugerirRamoDoCartao, ramDistribuicao, ramCartoesSemRamo, ramDistribuirCartoes, ramDistDesfazer, bancAlvoLimpar, bancAlvoPintar, ledEditalDoTopico, leiNomeCurto, leiBibEstadoDe, ledChaveLacuna, ledDispensar, ledDispensadas, ledIaLer, ledIaPedido, ledIaGuardar, ledIaGuardado, ledIaAplicarTexto, ledIaLigar, ledIaLigada, ledIaPronta, ledIaGemini, ledIaCopiar, ledIncluir, ledIncluida, ledLigarCitada, edRecursosDoTopico, ledCitacoes, ledMencoes, ledDoTopico, ledLer, ledIniciar, ledFaixas, ledEstado, ledUltimoAtual: () => ledUltimo, figLojaDefinir, figCarregar, figGravar, figApagar, figDe, figTotal, figsParaBackup, figsDefinirTudo, figAnexar, figDesanexar, figsDaQuestao, figRecortePx, figTamanhoFinal, figPintarNaQuestao, figBotaoDoMenu, figAbrir, figIniciar, prepIaPdfLigar, prepIaPdfLigado, prepBase64, cfIndiceNumerado, abasReceber, abasGravouFora, abasEstado, abasPintar, abasLinhaDiagnostico, abasEnviarDefinir, abasRelogioDefinir, abasIniciar, intConferir, intLer, intGravar, intLinhaDiagnostico, intFecharSessao, intQuedas, intUltimaAtual: () => intUltima, bkaAceitarPedido, bkaUltimasCopias, bkaImpressao, jurBibAbrir, jurBibPintar, jurBibFiltrados, jurBibTermos, jurBibAchar, jurBibAno, jurBibRelatorChave, jurBibAcervo, jurBibLimparFiltros, jurHojeISO: (h) => jurHojeISO(h), jurBibEstudoEditar, jurBibCheiaTrocar, jurBibCheiaAtual: () => jurBibCheia, jurBibPintarFiltros, jurBibCartoes, jurBibDesfazer, jurBibEstudarIniciar, jurBibEstudoIr, jurBibEstudoSair, jurBibAtual: () => jurBib,
    citCtxDe, citLigarEm, citVincBarra, citIr, matCitBase, estcCitBase, estcFechar, gerPintarPrevia, matBolhaAtualizar, matBolhaDoca, estcBolhaAtualizar, estcBolhaDoca, jurCitacoesNoTexto, jurAcharCitado, jurTribunalDepois, jurCitLink, jurCitIr, jurCitPreviewAbrir, jurCitCriar, jurCitAbrirGaveta, jurTemCitacao, jurCitDesligar, jurCitOutro, jurEscAbrir, jurEscLigar, citJuntarJulgados, citVinculosAplicarJur, leiCitaDesligar, leiCitaOutro, jurCitPendentes, ceAgrupar, ceNomeTopico, ceIrOutros, ceFecharEVoltar, ceOrigemAtual: () => ceOrigem, jurRepintarTelas, pasLer, pasCriar, pasRenomear, pasApagar, pasAlternar, pasDoItem, pasEditaisDe, pasTodas, pasContem, pasFileira, pasBotaoItem, pasAbrir, pasCriarEPor, leiBibPastaAtual: () => leiBibPasta, rlsSemMarcas, rlsNormal, rlsHash, rlsSecoes, rlsEstado, rlsResumo, rlsMarcasDe, rlsMarcar, rlsPintar, semInvisiveis, limparInvisiveisNoCampo, qsOrigemEscondida, qsOrigemEsconder, qsUiHistTentativas, tnRelativos, tnAbsolutos, tnSimplificar, tnDensificar, tnPartir, tnCaminho, tnAceitaPonteiro, tnGeoDefinir, tnAncorar, tnOrigem, tnTracos, tnContar, tnDesfazer, tnLimpar, tnEsquecerTudo, tnComecar, tnMover, tnSoltar, tnApagarEm, tnPintar, tnPathVivoAtual: () => tnPathVivo, tnSvgAtual: () => tnSvg, tnSegmentos, tnComoLinha, tnComoContorno, tnElipse, tnDentro, tnBorrachaDoPonteiro, tnEhToque, tnSobreOTexto, tnMontar, tnAbrir, tnFechar, tnAlternar, tnAbertaAgora, tnFerramenta, tnCorEscolher, tnEspessura, tnTecla, tnBotaoQuestao, tnMotivoAuto, tnDecidir, tnVencidos, tnSincronizar, tnGuardarAlternar, tnEspaco, tnBackupLigado, tnBackupDefinir, tnParaBackup, tnRestaurarTudo, tnApagarTodasGuardadas, tnGuardadasAbrir, tnSalvosAtual: () => tnSalvos, tnSalvosForcar: (o) => { tnSalvos = o; }, tnSessaoEsquecer: () => { tnPorQuestao = {}; tnHist = {}; tnRecusadas = {}; }, tnCanetaReset: () => { tnCanetaVista = false; tnUltimaCaneta = -Infinity; tnRolando = null; }, tnRelogioDefinir, tnRolandoAtual: () => tnRolando, TN_CORES, jurTemaNums, jurSepararTemaProcesso, jurIdentPartes, jurIdentTexto, jurParesTemaProcesso, jurJuntarIdentidade, jurMesmaIdentidade, jurCitIdentidadeDe, jurCitGarantirLink, jurCitJuntarPar, jurCitParInfo, jurCitaPedido, jurCitFraseEm, jurCitContexto, jurUrlLimpa, jurCamposPendentes, jurCitLoteIniciar, jurCitLoteUltimoAtual: () => jurCitLoteUltimo, matPintarJurLote, citNotaEl, citNotasVisiveis, leiCitaNotaPintar, matMarcaEdicao, matTituloAlternar, matListaAlternar, matPrefixo, matTrocarTrecho,
    qsVincLerDestinos, qsVincRotuloDestino, qsVincSubDaUnidade, qsVincDestinosTexto, qsVincPintarEsc,
    pacNomeDeck, pacAplicarRenomear, pacLimparNomeRenomeado, pacArvoreDecks, pacRamoDoCartao, pacResolverRamo, pacMontar, pacCartoes, pacNomeArquivo, pacSepararDeck, pacRaizComum, pacBlocoImportado, pacImportar,
    pacAbrir, pacLerArquivo, pacAcaoImportar, pacChaveCartao, cmCampo,
    pacLidoAtual: () => pacLido,
    gerArvore, estcUnAtual: () => estcUn, gerRamDados, gerRamDadosEl, gerRamCobertura, gerFiltrar, gerMover, gerApagar, gerEditar, gerRecibo, gerDesfazerUltima, gerAbrir, gerCalcular, gerPintar,
    PAC_DICAS, pacDetectarEdital, pacTemEditais, gerChavesDaPasta, gerExportarPasta, apkgAgruparDecks,
    gerClassificar, gerMoverGrupos, gerAbrirClassificar, gerConfirmarClassificar, gerPintarClassificar, gerBancadaNotas, gerEditalDoContexto, gerAbrirCaminhoDe, gerPreencherDiscsNp,
    ramIdDoCartao, ramCartaoComRamo, ramRetagar, ramAtribuir, ramAplicar, ramAbrirEditor, ramAdicionar, ramSalvar, ramSugerirDaLei, ramProporDaLei, ramContaCitacoes, ramTextosPorFonte, ramMaterialDoTopico, ramPedidoIA, jurGravarTudo, ramDivergencias, ramTextoDaLei, ramIdentidadeDoNome, ramLeiCombina, ramLeisCandidatas, ramLeiPadrao, ramLeiResumo, ramLeiEscolhida, ramLeiBloqueada, ramLeiTrocar, ramLeiVer, ramLeiFixar, ramAcertosDoTopico, ramAcertoFraco, RAM_ACERTO_AMOSTRA, RAM_ACERTO_CORTE, ramPesosPorRegistros, ramPesosDosRegistros, ramTextosDoTopico, ramRadicais, ramLerRespostaIA, ramEhPedido, ramIaEstado, ramIaSemaforo, RAM_PEDIDO_ASSINATURAS, ramPedirIA, ramConferirIA, ramMover, ramPintar, RAM_DICAS, RAM_GERAL, gerContextoRamos, gerAbrirRamos, gerTemRecibo, gerConfirmarRamo, gerSoltarRamo, gerDesfazerUltima, ramLinhasAtual: () => ramLinhas, ramCtxAtual: () => ramCtx,
    gerDestinoConcursoAtual: () => gerDestinoConcurso, gerModeloEditais, gerPesosPorDisciplina, gerOrdenarDiscs, gerTrocarAgrupar, gerAbertosAtual: () => gerAbertos, gerAgruparAtual: () => gerAgrupar, gerVirtuaisAtual: () => gerVirtuais, gerSobreNo, gerNomesDoEdital, GER_CHAVE_AGRUPAR,
    GER_DICAS, CE_DICAS, dicasDosBotoes, flashBotao, tipShow, tipHide, tipHospedeiro,
    gerPastasCriadas, gerCriarPasta, gerRemoverPastaVazia, gerAbrirNovaPasta, gerConfirmarNovaPasta, gerPastaInfo, gerIniciarArrastoPasta, gerMarcarTodos, gerPastasVazias, GER_CHAVE_PASTAS,
    gerConfirmarMover, gerPrevisaoMover, gerIniciarArrasto, gerFimArrasto, gerSobreAlvo, gerSaiuAlvo, gerSoltar, gerAlvoValido, gerSobreDisciplina, gerNomeDestino, gerArrastoAtual: () => gerArrasto, gerFechadosAtual: () => gerFechados,
    corrigirComSeguranca, gerAbrirDestinos, gerEscolherDestino, gerAmpliar, gerAviso, gerAcaoApagarAberto, gerDestinosLista, gerFecharDestinos, gerPintarDestinosLista, gerGrandeLer, GER_CHAVE_GRANDE,
    gerAcaoApagar, gerAcaoMover, gerAcaoEditar, gerAcaoSalvarEdicao, gerAcaoMelhorar, gerAcaoDesfazer, GER_LIM, GER_FILTROS,
    gerNotasAtual: () => gerNotas, gerVisAtual: () => gerVis, gerSelAtual: () => gerSel, gerFocoAtual: () => gerFoco,
    gerPastaAtual: () => gerPasta, gerSelTeste: (s) => { gerSel = new Set(s); }, gerFocoTeste: (i) => { gerFoco = i; },
    gerModoAtual: () => gerModo, gerSelExportAtual: () => gerSelExport, gerAlternarModo, gerMarcarExport,
    gerCriarInfo, gerCriarAbrir, gerCriarFechar, gerCriarPedido, gerCriarLer, gerCriarPintar, gerCriarGuardar, gerCriarDesfazer, gerCriarNaBancada, gerCriarAtual: () => gerCriar, bancAlvoVoltar,
    gerMoverParaExportAtual: () => gerMoverParaExport, gerArrastoExportAtual: () => gerArrastoExport,
    gerDestinoExport, gerCaminhoExport, gerIniciarArrastoExport, gerFimArrastoExport,
    gerSobreTopExport, gerSoltarTopExport, gerSobreDiscExport, gerSoltarDiscExport, gerSobreRaizExport, gerSoltarRaizExport,
    gerCartaoMoverParaExportAtual: () => gerCartaoMoverParaExport, gerCorExportAtual: () => gerCorExport, gerExpDestinosLista, gerMoverMarcadosParaExport, gerDestinosCacheAtual: () => gerDestinosCache, gerIniciarArrastoCartaoExport, gerExpInfoVazios, gerRenomearNo, gerRenomearExportAtual: () => gerRenomearExport, gerEditandoNomeAtual: () => gerEditandoNome, gerEditarNomeArv, gerConfirmarNomeArv, gerCancelarNomeArv, gerEditalDeChave, gerExpTemEditais, gerExpSemRaizAtivo, gerExpRaizAtual, gerExpOpcoes, gerPintarExport, gerAcaoExportar,
    tituloGeral, setTituloGeral, GER_EXP_ALVO_ESTILO, previewEstilo, atualizarAvisoTopo, aplicarEstilo, rotularEstilos, PALETAS,
    gerPastaTeste: (p) => { gerPasta = p; },
    ceAvaliar, cavDe, cavMarcar, cavTirar, cavRestaurar, cavBlocoPrompt, cavSanguessuga, cavTotal, cavEhFora, cavForaDaAgenda, cavFiltroFora, ceNivel, ceChecar, ceNormalizarResposta, ceMarcarRevisados, ceMarcarTentativa, ceRevisado, ceRevLer, ceRevGravar, ceRevLimpar, ceProximaRodada, ceDescartar, ceTrocarSelecao, ceColarDaArea, ceClassificar, CE_REQ, CE_ART_RE,
    ceDefeitos, ceNota, ceAbaixo, ceTagsUnicas, ceLerAbaixo, ceFontes, ceMontarPrompt, ceSubstituir, ceConferir,
    ceTrocarObjetivo, ceMigrarRevisados, ceFrenteAntiga, CE_CHAVE_MIG, ceMarcarPor, ceAutoCorrigir, ceCorrigirBloco, CE_CRIT, CE_ATALHOS, CE_AUTO, ceMudarFiltro, ceEscopoAtual: () => ceEscopo, ceBuscaAtual: () => ceBusca, ceCurtoAtual: () => ceCurto, CE_ESCOPOS, ceObjetivoAtual: () => ceObjetivo, CE_OBJETIVOS, CE_ALVO, ceServeAoObjetivo, ceChaveCartao, ceAplicarLote, ceRecibo, ceDesfazerLote, ceCalcular, cePintar, ceMarcarPiores, ceGerarPrompt, ceConferirColagem, ceAplicar, ceDesfazer, ceAbrir,
    CE_LIM, cePassoAtual: () => cePasso, ceRodadaAtual: () => ceRodada, ceStatsAtual: () => ceStats, ceNotasAtual: () => ceNotas, ceSelAtual: () => ceSel, ceConfAtual: () => ceConf, cePedidoAtual: () => cePedido,
    cqResolverLote, cqDesfazerLote, cqRecibo, cqHash, cqCarga, cqAcaoDesfazer, cqOcupadoAtual: () => cqOcupado, lixJogarLote, lixRemoverIds,
    CQ_BANCADA, cqEhBancada, cqTexto, cqGravar, cqViaLixeira, cqVersaoBancada,
    cqNormal, cqRevelado, cqTokens, cqJaccard, cqAgrupar, cqPontuar, cqMelhor, cqAcrescimos, cqInserirSaibaMais,
    cqLerBiblioteca, cqRelatorio, cqAssinatura, cqIgnorar, cqIgnorados, cqReexibirIgnorados, cqResolverGrupo,
    cqAbrir, cqCalcular, cqPintar, cqAplicar, cqAplicarTudo, CQ_LIM, cqRelAtual: () => cqRel, cqNotasAtual: () => cqNotas,
    pcTipo, pcQtd, pcEscolhaLer, pcEscolhaGuardar, PC_TIPOS, PC_QTDS,
    pcPadrao, pcResolver, pcListaFrentes, pcFrentesDoTopico, PC_LIM, cmExtrasCartao, cmBlocoCartao,
    cmDefeitosDoCartao, cmMelAbrir, cmMelConferir, cmMelAplicar, cmMelIniciar, mcEstudarDireto, mcCartoesSalvos, mcEstMostraAtual: () => mcEstMostra,
    qsUiVoltarASessao,
    qsAndar, qsSessaoAtual, qsJaRespondida, qsSessaoRegistrada, qsPosicao,
    qsSessaoRetomavel, qsSessaoRetomar, qsSessaoAcrescentar, qsSessaoApagar, qsSessaoRecuperavel, qsSessaoJuntarRecuperadas, qsMesmasQuestoes, qhMarcar, qhDaRodada,
    qsEmbaralharRestantes, qsPular, qsPendentes, qsSessaoLer,
    qsDefeitos, QS_DEFEITOS, qsSubstituir,
    qsUiMelhorarAbrir, qsUiMelhorarConferir, qsUiMelhorarAplicar,
    qsFiltroFalhas, qsFiltroFalhasLigado, qsQuantasFalhas, qsInteressaNoFiltro,
    regFormasAtual: () => regFormas,
    regTipoAtual: () => regTipo, regAtualLer: () => regAtual, regTipoTrocar, regTipoPadrao, regAlvoNuncaEstudado, regPintarTempo, regPintarAtalhos, abrirRegistro, regPintarBotoes,
    edAvisarMudanca, hubPiscarLinha,
    edProgressoPor: (o) => { edProgresso = o; },
    regTipoAtual: () => regTipo, regTipoTrocar, regTipoPadrao, abrirRegistro, confirmarRegistro,
    regAtualTeste: () => regAtual, edMarcarProgresso,
    regDeLeitura, regSugerir, matRegistrarLeitura,
    regQuestoesDoFormulario, regPintarQuestoes, edItemDoPlano, edChave,
    regSomarTopico, regTrocarPrincipal, regPartilha, regQListaAtiva, regDifSugerida, regTrocaPintar,
    ndAbrir, ndIncluir, ndAplicarIA, ndLerRespostaIA, ndMontarPrompt, edExplicarCor, edLinhaTrocarPeso, edTrocarPeso, edRedistribuir,
    hubViradaDePagina, edSituacao, edCarregarLista, edCriar,
    edPintarBlocos, edCumprimentoBlocos, hubEdAlternar, hubEdVisivel,
    edProximoDa, faTirar, faVoltar, faDe, faEstaFora, faDispensados, faAdiados,
    faMinutosDispensados, faAbrir, faConfirmar, faListaAbrir, faMotivo,
    FA_MOTIVOS, FA_CHAVE, edEstaFora,
    /* a gaveta crua: alguns testes precisam simular o TEMPO passando
     * (um adiamento que vence), e nao ha como fazer isso pela porta da
     * frente sem esperar dias de verdade */
    loja: localStorage, naPintura, qsContarDoTopico, hubPintarAgenda, dpSituacao, dpRegistrar, regPlanoItens, regDiaDefinir, regDiaIso, regDiaPintar, regSomarAbrir, regRodapeTexto, edUltimoRegistroLer: () => edUltimoRegistro, edcMapa, edcDaAgenda, edcVestir, edcSelos, fdTipo, fdSub, fdVestir, fdComecePor, fdPainelAbrir, fdTrocaAbrir, fdTrocaPintar, fdEditalResumo, fdContextoPintar, fdEscolher, fdForaDosMenus, fdTecla, fdPonto, fdCabecalho, fdAbertas, fdIrParaHoras, dagProxima, agdTirar, faDispensadosDaSemana, hubFiltroDisciplina, hubDiscEscolhidas, hubDiscTudoOculto, hubRegistrarFiltro, hubDiscOcultas, hubEditaisNaVista, hubPassagem, diagEditais, hubSucessor, hubPassagensLer, hubPassagemAvisoEl, hubDiscMigrar, agdNome, agdFora, agdAbrir, agdFazer, agdSaidas, agdPerguntar, agdHoras, agdIncluir, agdSo, agdAba: (v) => { if (v) edAbaAtual = v; return edAbaAtual; }, hubPortasPintar,
    bknId, bknNomeSoMeu, bknGuardarAntes, bknFaixaEstado, bknFaixaPintar, bknVoltou, bknConferir, bknProcurar, bkaAgendar, bknProntoPor: (v) => { bknPronto = v; },
    registroFiltrado, regDentroDoPeriodo, diagPintarPeriodos,
    regSeMudou, regRepeticao, edRegistrarConteudo, medirArmazenamento,
    estadoArmazenamento: () => estadoArmazen,
    /* o teste precisa fingir um navegador que acabou de ter o cache
     * limpo (estimate devolvendo 0) sem mexer no resto do simulador */
    navegador: navigator,
    regPeriodoPor: (p) => { regPeriodo = p; },
    qsUiRefazerPrompt, qsUiFonteAtual, qsUiEncerrarComPlacar,
    qsGravarDica, qsDicaDeQuestao, qsApagar,
    matDicasDoResumo, matDicasContar, matDicaSalvar, matNegritoNaCaixa,
    matMarcasDe, matContarMarcas, matDuvidas, matLinhaTorta, matConsertarPlano,
    matPainelMarcas, matPintarContadores, matTirarMarcaDe, matEditarMarca,
    matMenuDaMarca, matMarcaSobPonteiro, matTrocarCorDaMarca, matTirarMarca,
    matDicasListaAbrir, matPintarDicasLista, matDicaPrompt,
    matDicaLimparColagem,
    matSalvarDicasPendentes,
    matLogAlternarHoje, matLogDoDia, matLogFiltrado,
    matLerColagemFormatada, matHtmlParaMarcas, qsUiCaixaDica,
    edLinhaAgendaTeste: (i) => edLinhaTopico(i, false), edLinhaPainelTeste: (i) => edLinhaTopico(i, true), edUltimaVez, edUltimaVezTexto, edRamosNaLinhaTeste: (i) => edRamosNaLinha(i), edMenuAbrir, edMenuFechar, edMenuAtualTeste: () => edMenuAtual, edItensDaLinha, edTemTexto, edPorQueAgora, hubTopoPintar, hubTopoMenuItens, hubViradaDe, edEhPrevisto, edPrevistoTexto, edPromptPreEdital, hubNovoUsarBase, hubNovoCopiarPrompt, hubNovoPreencherBase, edPreConfPintar, edPreConfMudar, hubNovoPintarVirada, hubNovoParaVirada, hubNovoPrevistosParecidos, pasEdIndice, pasEdMotivo, pasEdAlternar, pasEditaisDoItem, pasEdManualLer, pasVerEncerradosForcar: (v) => { pasVerEncerrados = v; }, citLigacoesSugeridas, citLigarSugeridas, qsVincPintarLigar, qsVincCtxForcar: (v) => { qsVincCtx = v; }, edAbaDefinir, edAbaAplicar, edAbasTecla, edAbaAtualTeste: () => edAbaAtual, edAbaForcar: (v) => { edAbaAtual = v; }, edDiagRiscosAtual: () => edDiagRiscos,
    edFatorReal, minutosDoTopico, minutosDeRevisao, edHistoricoDoTopico, edHistoricoTexto,
    matAlternarProva, matProvaBlocos, matProvaEstaLigada, matProvaResponder,
    matPintarProvaBotao, qsNoTexto, qsDeBlocos,
    qsUiIniciar, qsUiCriarAbrir, qsUiConferir, qsUiAplicar, qsUiRender, qsPromptComRamos, qsPromptComPlano, qsLerPlano, qsTirarPlano, qsPlanoCobertura, qsAssuntoChave, qsPromptContinuar, qsUiPlanoContinuar, qsRamoPorNome, qsAplicarRamosLidos, qsUiCriarRamos, qsUiRamosSugeridos, qsUiCriarCheiaTrocar, qsUiEhPedido, qsUiCriarListaAtual: () => qsUiCriarLista, qsUiCriarCtx: () => qsUiCtxCriar, qsUiAchadosAtual: () => qsUiAchados, qsUiEscolhasAtual: () => qsUiEscolhas, ramEditalDoTopico, ramPedidoPintar, ramPedidoEscolhidos, ramPareceListaDeRamos, ramAbrirComLista, riaUsarListaDeRamos, ramPedidoForaDoEditor, riaCopiarPedidoRamos, qsUiCopiarPedidoRamos,
    qsUiResponderAbrir, qsUiResponderDireto, qsUiPintarSessao, qsUiPintarBotaoResumo, qsUiVirarSelecao,
    qsUiSelecaoViva,
    rsIniciar, rsPrepararPara, rsRecolher, rsAberto, rsMesmaQuestao,
    rsComecar, rsMover, rsSoltar, rsApagarEm, rsDesfazer, rsLimpar,
    rsSalvarNaQuestao, rsApagarSalvo, rsGuardarSeSair, rsDaQuestao,
    rsQuantosSalvos, rsPintar, rsFerramenta, rsPrecisaPerguntar, RS_CANETAS,
    qsUiResponderDoTopico, qsUiDesfazer, qsUiLerFiltros,
    qsLerResposta, qsAplicar, qsFiltrar, qsTodas, qsCarregar, qsAtual, qsPlacar,
    qsContarPorChave, qsSessaoIniciar, qsResponder, qsPrompt, qsDesempenho,
    /* o banco cru: montar tres questoes conhecidas e a rodada sobre elas
       e o unico jeito de conferir o placar sem depender de fixture */
    qsBancoPor: (lista) => { qsBanco = lista || []; },
    qsBancoAtual: () => qsBanco,
    matTextoVivo, matAplicarTexto, matEditorAberto, matIrPara,
    matDuvidas, matResolverDuvida, matDuvidasAbrir, matPintarDuvidas,
    leiPinturaPronta, leiPinturaCancelar, LEI_GRANDE,
    leiCacheLimpar, leiChavePintura, leiHashTexto,
    leiCacheTamanho: () => leiCache.length,
    leiCacheIds: () => leiCache.map((e) => e.id),
    leiFatiaDefinir: (ms) => { LEI_FATIA_MS = ms; },
    leiIniciar, leiAbrir, leiGravar, leiTem, leiFechar, leiRegistrarLeitura,
    /* leitor: grade de artigos, lacuna parcial e o retorno do registro */
    leiIrAbrir, leiIrDigitando, leiPintarRecitar, leiPintarLeitura,
    leiComLacunas, leiQuantasLacunas, leiPalavraChave,
    regDepoisAtual: () => regDepois,
    leiTrocarModo, leiModoAtual: () => leiModo, leiSujoAtual: () => leiSujo,
    mcEstudoIniciar, mcEstudarAbrir, mcEstudarDireto, mcApontarTopico,
    mcEstAndar, mcApagarCartao, mcCartoesSalvos, mcEstPintar,
    mcEstIdxAtual: () => mcEstIdx, mcEstMostraAtual: () => mcEstMostra,
    matListaTeste: () => matLista(),
    matFiltroEditalTeste: (v) => { matFEdital = v; if (matFDisc) { matFDisc = ""; } matRender(); },
    matFiltroDiscTeste: (v) => { matFDisc = v; matRender(); },
    matFiltroDiscAtual: () => matFDisc,
    matFiltroTiposTeste: (a) => { matFTipos = a; matRender(); },
    matLogAtual: () => matLog,
    matHtmlParaMarcas, matMarcarSelecao, matLimparMarcas,
    abrirGerar, colarMaisTexto,
    matRegistrarLeitura, matEnvolver,
    matAbrirEditor, matIniciar,
    bkIniciar, bkAbrirPainel, bkMostrarConferencia, atualizarSeloBase, idadeBase,
    get edDiario() { return edDiario; },
    registroTexto, faixaDe,
    edRamoId, edRamosDoTopico, edEditarRamos, edLinhasRamos, tirarNumeracaoEdital, temNumeracaoEdital, normalizarMarcadores, edCorrecaoDeTudo, edRender, edIniciar, edParaTexto, horasTexto,
    /* hub dos editais (8.68): sem exportar, nada do modo novo e testavel */
    hubIniciar, hubRender, hubNovo, hubVoltar, hubRenomear, hubAbrirEdital,
    hubPintarLista, hubPintarAgenda, hubGravarAberto,
    hubPref, hubPrefGravar, bancAlternar, bancAplicar,
    /* Assuntos (17.x) — busca, filtros e lote fundidos em horas-assunto.js */
    edLoteAplicar, horPintarLote,
    limparProgressoTeste: () => { edProgresso = {}; edPermitirQueda(); edSalvar(); },
    horBuscaTeste: (q) => { horBusca = q; horPintar(); },
    horFiltroTeste: (k) => { horFiltro = k; horPintar(); },
    selecionarTeste: (n) => {
      edSelecao.clear();
      const r = lerEdital($("editalTexto").value);
      let posto = 0;
      r.disciplinas.forEach((d) => d.topicos.forEach((tp) => {
        if (posto++ < n) edSelecao.add((d.nome + "›" + tp.nome).toLowerCase());
      }));
      horPintarLote();
    },
    /* auditoria do registro (8.70) */
    t, editaisLista: () => editais, guardar, registroTexto,
    genOrigemTeste: (o) => { genOrigem = o; },
    genOrigemAtual: () => genOrigem,
    genPendenteAtual: () => genPendente,
    genPendenteTeste: (v) => { genPendente = v; },
    pintarAvisoGeracaoPendente,
    validar, cmIniciarTela, cmAbrir, cmPintar, cmRecalcular, cmGravarTudo, cmTudoGeral,
    cmConferirColagem, cmAplicarColagem, cmGerarPrompt, CM_GERAL,
    cmParteDaVez, cmCopiarParte, cmAbrirColar, cmLotesAtual: () => cmLotes, CM_PARTE,
    cmUsarSugestoes, cmLimpar, cmDesfazerUltimo, cmParaGerais,
    cmItensAtuais: () => cmItens, cmPlanoAtual: () => cmPlano,
    matResumosAtual: () => matResumos,
    limparMaterialTeste: () => { Object.keys(matResumos).forEach((k) => delete matResumos[k]); },

    vkCarregar, vkEstudados, vkIdenticos, vkAplicar, vkHistorico, vkLigadosDe, vkAcervoDe, vkAcervoDoTopico, vkaAbrir, vkaIrPara, vkAbrir, vkPintarLados, vkGerarPrompt, vkAceitarIdenticos,
    vkEstudadosDe, vkPendentesDe, vkNomeDoEdital, vkPrompt,
    /* o segundo modo: origem nos PENDENTES, uma disciplina por vez */
    vkLerResposta,
    vkComoOrigem, vkDisciplinasDe, vkParDisciplina, vkSoDaDisciplina, vkUnir,
    vkPromptAmbos, vkTrocarModo, vkPintarModo, vkPintarDiscs, vkEhAmbos,
    vkModoAtual: () => vkModo,
    /* triagem semântica: o cálculo, a chave e a tela */
    gruposBackup: BK_CHAVES,
    edSalvar, edPodeGravarNo, edDonoDoTexto, edMarcarDonoDoTexto, bkAcertarDonoDaBancada,
    edConcursoDoTexto, edMesmoNome,
    RT_NIVEIS, rtNivel, rtMascarar, rtTudo, rtTexto, rtLinha,
    rtContarPorNivel, rtDoRegistroGeral, rtDoMaterial, rtDaGeracao,
    rtDaVinculacao,
    rtPintar, rtIniciarTela, rtLimparErros,
    rtDaLei, rtRelatorio, rtAssuntosDe, rtSemRepetidos, rtContarPorAssunto,
    rtEhErroFixo, rtOpcoesAtuais, rtPintarControles, RT_ASSUNTOS,
    diagAssuntoPadrao,
    get diagAssunto() { return diagAssunto; },
    get diagGravidade() { return diagGravidade; },
    diagDefinir: (a, g) => { if (a) diagAssunto = a; if (g) diagGravidade = g; },
    get regPeriodo() { return regPeriodo; },
    definirPeriodo: (p) => { regPeriodo = p; },
    bkDiasDeCalendario,
    bkHistorico, bkRegistrarCopia, bkCopiaAtual, bkCopiasNoDia,
    bkQuandoCurto, bkMarcarSalvo, bkPintarPainel, bkPintarHistorico,
    bkPintarBotoes, bkModoDeGuardar, bkPodeCompartilhar, bkPodeEscolherPasta,
    bkAbrirPainel, bkRegravar, bkPastaNome,
    bkPorPasta: (h) => { bkPasta = h; },
    /* AS LIGACOES DOS BOTOES sao feitas por um script embutido no
     * index.html, que o simulador nao executa — entao nenhuma delas
     * jamais foi exercida por teste. Expor a funcao permite chamar a
     * ligacao de proposito e perguntar se o botao reage. */
    vkIniciarTela,
    vzCos, vzNormalizar, vzCruzar, vzFaixa, vzTextoDoTopico, vzDuplas,
    vzVetores, vzChaveApi, vzGuardarChave, vzChaveResumida,
    vzTriar, vzEsquecer, vzScoreDe, vzAbrirChave, vzPintarChave,
    vzLogLer, vzLogGravar, vzLogLimpar, vzLogTexto, vzMedirVinculos,
    /* jurisprudencia: o quinto material de um topico */
    jurLerTudo, jurLista, jurDoTopico, jurContarDoTopico, jurTem,
    jurIdentificar, jurTitulo, jurGravar, jurDe, jurApagar,
    jurLigar, jurDesligar, jurTexto, jurChaveComparavel,
    jurAbrir, jurColar, jurSalvar, jurConfirmarParecidos, jurEditar, jurTirar,
    jurPintarLista, jurIniciarTela, jurDaSelecao, jurLimparForm,
    dicaMostrar, dicaFechar, dicaAberta, dicaTexto, dicaLigar,
    vinculosAtual: () => vinculos,
    dicaBalaoAtual: () => dicaBalao,
    vkPintarBotoes,
    jurTrocarModo, jurPintarModo, jurMeta, jurMetaAberta,
    jurCartaoDe, jurGerarCartao,
    jurDoJson, jurCategoria, JUR_CATEGORIAS,
    jurPassoAtual, jurPintarPassos, jurPintarOrigem, jurPintarOficial,
    jurTeseSubstituir, jurCplPintarAcoes, jurPortalOficial, jurIdentidadesDe, jurEhSumula, jurCatDefinir, jurCatPronto, jurCatUrl, iacRegistrar, iacResumo, iacConfigurar, iacLimpar, iacTestarChave, iacFaturaGuardar, iacFaturaStatus, iacFaturaApagar, iacFaturas, iacAba, iacPintarConsumo, iacPintarFaturas, iacPintarSelo, iacIniciarTela, iacCusto, IAC_CH, jurIaLigada, jurIaLigar, jurIaPronta, jurIaPerguntar, jurIaCancelar, jurIaBotao, jurIaMontar, jurIaEmCursoAtual: () => jurIaEmCurso, jurMontarPedidoLeitura, vzAbrirChave, vzGuardarChave, jurConferirPlano, jurUnicoPedido, jurUnicoLer, jurUnicoAplicar, jurUnicoDesfazer, jurAudPassoRepetidos, jurAudPassoIA, jurBibUnicoPintar, jurAtualCtxAtual: () => jurAtualCtx, jurCatSemelhanca, jurAudEditar, jurCatEntradasDe, jurCatDoJulgado, jurCatEquivalentes, jurCatComparar, jurCatFrouxa, jurDiffPalavras, jurHashTese, jurSeloValido, jurSeloConceder, jurSeloTirar, jurQualidade, jurRepetidosDe, jurLinkOficial, jurCatAuditar, jurCatAplicar, jurCatReciboLer, jurCatDesfazer, jurCatCarregar, jurQualidadeChip, jurQualidadePainel, jurConferiNaFonte, jurUsarTeseOficial, jurCitGuardarOficial, jurBibPintarQualidade, jurAudAbrir, jurAudAplicar, jurAudDesfazer, jurAudAtual: () => jurAud, jurBibAbrir, jurBibFiltrados, jurCitNome,
    jurPromptPreencher, jurPedirIA, jurIdentificarProcesso, jurProcessosNoTexto, jurEhPedido, jurDoJsonLote, jurLoteAtivo, jurLoteMarcados, jurSalvarLote, jurEstadoColagem, jurSepararAtivo, jurPromptIA, jurAchatar, jurDeMemoria,
    jurVerificarNoTexto, jurValorNoTexto, jurMarcarConferido,
    jurConferirFormAtual: () => jurConferirForm,
    jurTextoDoPedidoAtual: () => jurUltimoTextoPedido,
    jurTagNormal, jurTagsDe, jurTagsTodas, jurPorTag,
    jurRepararJson, jurEhJson, jurJsonDoTexto, jurDiagnosticoJson,
    jurConteudoVisivel, jurCrescer,
    jurPilulaLimpar, jurPintarTagsForm,
    jurTagsColadasAtual: () => jurTagsColadas,
    jurFiltroTagAtual: () => jurFiltroTag,
    jurIdentidade, jurIguaisA, jurParecidos, jurCitPontoDeDiferenca, jurPendencias, jurComPendencia, jurCorrecaoPedido, jurCorrecaoLer, jurCorrecaoAplicar, diarioLerTempo, diarioTempoCorrigir, diarioTempoDesfazer, diarioCorrigirTempoPerguntar, regTempoPlanejadoAtual: () => regTempoPlanejado, regTempoOrigemAtual: () => regTempoOrigem, regTempoDefinir, regPintarTempo, qsTempoAtivo, qsCartoesIndice, qsCartoesDaQuestao, qsUiCartoesVer, qsEtiquetaDaQuestao, qsMover, qsDesfazerMover, qsUiMoverAbrir, qsUiMoverConfirmar, qsUiMoverDestinos, qsGrBolhaMontar, qsGrBolhaAtualizar, qsGrBolhaEsconder, qsNavFlutPintar, qsNavFlutAtualizar, qsTeclaResponder, citRepintarAposLeis, citLigarAtravessando, citConfirmarNaTela, jurEscCriar, jurRepetidosDoTopico, jurUnir,
    jurPromptComparar, jurPintarRepetidos, jurUnirPar, jurCopiarPrompt,
    jurEscreverTese,
    /* jurisprudencia como material: chaves em cache, rotulo do topico,
       completar o que faltou e o botao principal da entrada */
    jurChavesComJulgado, jurEsquecerChaves, jurRotuloDe,
    jurFaltando, jurPromptCompletar, jurCompletar, JUR_CAMPOS_META,
    jurPareceDoisProcessos,
    jurCompletarPedir, jurCompletarLer, jurNomeCampo, jurCplMostrarErroJson,
    jurCompletarAbrir, jurCplPintarFalta, jurCplPintarLer, jurCplAoColar,
    jurCplIdAtual: () => jurCplId,
    jurPromptMelhorar, jurMelAbrir, jurMelConferir, jurMelAplicar,
    jurEstadoDaCaixa, jurPintarPrincipal, jurPrincipal, jurAoColarNaCaixa,
    jurFechar, jurVoltarPara,
    jurVoltaParaPor: (f) => { jurVoltaPara = f; },
    matSoJuris, matListaCheia, matTemJuris, matJurisTexto, MAT_TIPOS,
    matIndiceConcursos, matConcursoDoTopico,
    qsUiJuris, qsUiLei, leiVoltarPara,
    qsUiComentario, qsUiLeiAlvo, qsUiLeiLink, qsUiLeiIr, qsUiLeiEscolher,
    leiVoltaParaPor: (f) => { leiVoltaPara = f; },
    jurTopicoAtualAtual: () => jurTopicoAtual,
    get jurModoAtual() { return jurModo; },
    matAtualAtual, matSelGuardadaAtual,
    matGuardarOffset, matPainelDaSelecao, matEhCromo,
    matSelOrdinalAtual: () => matSelOrdinal, matSelOrdinalPor: (v) => { matSelOrdinal = v; }, matTexParaHtml, matHtmlTexto, matAlvoDaSelecao, matSemSinais, matEquilibrarPares,
    matSelOffsetAtual: () => matSelOffset,
    vkChavePintar, vkRevMedir, vkRevVerLog, vkOferece, vkVinculoUtil,
    vkAbrirPar, vkFaixaReuso, VK_REUSO_ALTA, VK_REUSO_MEDIA,
    vkRevScoresAtual: () => vkRevScores,
    vkRevCorteDe, VK_REV_FRACAO, VK_REV_TETO,
    vkReagir, vkRevDesmarcar, vkRevBotao,
    vkUltimaReacaoAtual: () => vkUltimaReacao,
    vkPromptDuplas,
    get vzDuplasAtuais() { return vzDuplasAtuais; },
    vzDuplasPor: (d) => { vzDuplasAtuais = d || []; },
    /* a faxina e o mapa */
    vkRevisao, vkApagarPares, vkRevAbrir, vkRevPintar, vkRevApagar,
    vkRevMarcarVisiveis, vkRevFontes, vkMapaDados, vkMapaPintar,
    vkArquivar, vkArquivado, vkContarArquivados, vkRevArquivar,
    vkRevAbaTrocar, vkRevVisiveis, vkRevPintarAbas, vkRevDaAba,
    get vkRevAbaAtual() { return vkRevAba; },
    vkRevMarcadosAtual: () => vkRevMarcados,
    qsTamanhoAtual, qsTamanhoTrocar, qsTamanhoPintar, qsTamanhoPor,
    qsUiCopiarNaDica, qsUiPromptNaDica, qsUiExtrasDaDica, qsUiCitBase, plPromptComentar, uiTexto, uiPrompt,
    vkRevDadosAtual: () => vkRevDados,
    vkRevDadosPara: (d) => { vkRevDados = d; },
    vkPintarPares, vkMarcarTodos, vkCopiarLog,
    get vkParesAtual() { return vkPares; }, vkChave,
    vkAbrir, vkGerarPrompt,
    vkConferirColagem, vkAplicarColagem, vkPendentesDoEdital,
    vkTriagemAtual: () => vkTriagem,
    diarioPor: (d) => { edDiario = d; },
    diarioAtual: () => edDiario, medirArmazenamento, falhasGravacaoLista: () => falhasGravacao,
    estadoArmazenTexto: () => estadoArmazen,
    hubRenomearTeste: (id, nome) => {
      const e = editais.find((x) => x.id === id);
      if (!e) return; const antes = e.nome; e.nome = nome; e.renomeado = true;
      edSalvarLista(); reg("EDITAL", "edital renomeado", antes + " → " + e.nome);
    },
    edMarcar, edProgressoAtual: () => edProgresso,
    /* material: marca-texto, rascunho e o fechar que pergunta (8.69) */
    matGravar, matObter, matAbrirEditor, matMarcarSelecao, matLembrarSelecao,
    matSalvarEstado, matPintarSub, qsUiPintarBotaoResumo,
    /* a selecao viva do resumo, para o teste poder simular um trecho
       curto sem depender de window.getSelection */
    matSelGuardadaPor: (v) => { matSelGuardada = v; },
    QS_TRECHO_MIN_ATUAL: () => QS_TRECHO_MIN,
    matSalvarEstado, matFechar, matLimparMarcas, matMapear, matNormalizar,
    matEstaSujo: () => matSujo,
    matPorSelecao: (s) => { matSelGuardada = s; },
    matSelGuardadaTeste: () => matSelGuardada,
    matTextoAtual: () => $("matTexto").value,
    uiModalResponder: (v) => { if (_uiResolve) { const r = _uiResolve; _uiResolve = null; r(v); } else if (typeof edMudResolver !== "undefined" && edMudResolver) edMudancasFechar(v); },
    edMudancasRevisao, edMudancasFechar, edConsertarColagem, edConsertoTexto, edConsertarCaixa,
    /* "esta perguntando alguma coisa agora?" — sem isto nao da para
     * exigir que uma acao NAO pergunte, so que ela pergunte. */
    uiPerguntando: () => !!_uiResolve,
    edFaseAtual, edJanela, edDataPlanejada, hubNovoTexto, hubNovoCriar, edPromptEdital, setLanguage, edPromptRevisao, edAchadosParaIA, edColarModoDefinir, edColarPedidoTexto, edColarTemPlano, edColarSemaforo, edColarPassos, edColarNoEditor, edColarEstruturar, edColarDesestruturar, hubColarEstado, edConferirColagem, edAchadosAtuais, edAchadosPintar, edAchadosSelo, edAchadosDeRevisao, edFixDe, edEstruturarCru, hubNovoEstruturar, hubNovoDesestruturar, edTextoSuspeito, edEhPrompt, edNomeDeModelo, edTirarPrompt, edAgruparDisciplinas, edNomesUnicos, edQualidadeLeitura, edUnirRepetidas, edAvisoLeitura, hubNovoEstadoPlano, hubNovoPintar, hubNovoModo, hubNovoPrevisto, hubNovoValidar, hubNovoCriarConfirmado, hubNovoMontarPrompt, get editaisAtuais() { return editais; }, edVerticalizar, edVertFatias, evAbrir, evPintar, evImprimir, evFolha, evMontar, evLerOpc,
    difLer, difSalvar, difRecarregar, difChave, difDefinir, difApagar, difDe, difFator,
    difMapaFatores, difResumo, difDoHumor, difDias, DIF_VALIDADE, DIF_NIVEIS,
    regDifAtual, regDifPintar, difSeloDe, priorizar,
    edAcertosPorTopico, edCombinarFatores, difMapaDetalhado, ED_AC_TOP, edAcertos,
    REV_PASSOS, edIntervaloRevisao, edRevisaoVenceu, edNRevDaMarca, edMarcaNova, edMarcaDoDiario, edNivelDoFator, regNRevDepois, regTipoPorqueTexto,
    plItemConta, plPorDisciplina, plSinais, plSnapDe, plSnapGravar, plSnapsLer,
    plSnapsDoEdital, plSnapDiferenca, plRelatorio, plArmazenamento, edRiscoDiscursiva, plRelatorioDiagnostico, dsRender, dsPromptTemas, dsDiscursivaDe, dsSugerirTemas, dsPropostasLer, dsPropostaAdicionar, dsPropostas, dsPropostaApagar, dsPropostaMarcarEscrita, dsEstrategia, dsProximoTema, dsFeitasSemana, dsPromptProposta, dsPromptCorrecao, dsCriterios, dsCortes, dsDiscursivaGravar, dsTextoComDiscursiva, dsValidarDiscursiva, dsDiasProva, dsIrPara, hubPintarAgenda, edRegraDiscursiva, edLinhasTxt, dsModeloLer, dsNotaDaCorrecao, dsPropostaAtualizar, dsPromptModelo, dsSecaoIr, dsFluxoIA, mpMini, mpMapaDoDiario, dscMapaResumo, edMapaDeCalor, dsRedacaoAdicionar, dsRedacaoApagar, dsRedacoes, dsRedacoesResumo,
    plPodasDisponiveis, plPodaLogs, plPodaRascunhos, plPodaSnaps, plTamanho,
    plBytes, plAbrir, plPintar, plIniciar, plContexto,
    /* o raio-X em tela cheia: o painel nao cabe numa janela de 500px */
    plTelaAplicar, plTelaAlternar, plTelaEstreita, plColCls, plAbaTrocar,
    plSoltarTamanho, plDevolverTamanho,
    plTamanhoGuardadoAtual: () => plTamanhoGuardado,
    plTabela, plLinha, PL_TELA_ESTREITA, PL_TELA_CHAVE,
    plTelaCheiaAtual: () => plTelaCheia,
    /* "window", não "janela": esta lista é avaliada DENTRO do código do
     * aplicativo, onde o objeto global se chama window. Lá fora ele é a
     * variável "janela" — mesmo objeto, dois nomes, e só um deles existe
     * aqui. */
    larguraTela: (px) => { window.innerWidth = px; },
    /* a seleção de texto do navegador, para o teste poder fingir uma */
    porSelecao: (f) => { window.getSelection = f; },
    /* o seletor de pasta do navegador, que so existe em alguns */
    porSeletorDePasta: (f) => { window.showSaveFilePicker = f; },
 preComparar, preCarimbarDiario, preOrfaos,
    preAplicar, preConfiancaDe, preNaAgenda, preConfLinha, preConfTrocar, preBaseDoEdital, preNomeDaLinha,
    vrIniciar, vrAbrir, vrConferir, vrAplicar, vrAtualizarBotao, vrEhPrevisto, vrPrompt, vrGerarPrompt, vrTextoFinal,
    preDePara, preTirarDePara, preSugerirDestino, preClassificar, vrTextoConferencia, vrCopiarConferencia, preMoverLigacoes, preCabecalhoVirada, preLigacoesDe, preSemelhanca, vrReciboDe, vrDesfazer, vrRecibosLer,
    vrOrfaosAtuais: () => vrOrfaos, vrPassoVer: () => vrPassoAtual, vrPasso, vrLerArquivo, vrEditalMudou, vrRespostaMudou,
    preMaterialOrfao, preDestinos, preRemanejarMaterial, preRemanejarEstudo,
    edCarregarLista, edSalvarLista, edPermitirQueda, edBloqueiosDeProgresso: () => edBloqueiosDeProgresso, edCriar, edApagar, edDuplicar,
    edAbrir, edAberto, edAgrupados, edSituacao, edUrgencia,
    get edProgresso() { return edProgresso; },
    montarPainelDiag, abrirDiagnostico, podarRegistro, pintarDiagnostico, rtErrosAgrupados, rtCobertura, diagPilha, diagTam, registroAtual: () => registro,
    swLinhaDiagnostico, swDiagnostico, swForcarAtualizacao,
    mostrarBarraUpdate, mostrarBarraOrigem,
    VERSAO,
    diagTextoAtual: () => diagTexto,
    get diagTexto() { return diagTexto; },
    get SESSAO() { return SESSAO; },
    get modoAtual() { return modoAtual; },
    guardarVersao, restaurarVersao, abrirHistorico, autoSalvar,
    get historico() { return historico; },
    get correcaoPendente() { return correcaoPendente; },
    get focoLista() { return focoLista; },
    get focoAtual() { return focoAtual; },
    get recortes() { return recortes; },
    get fixPendente() { return fixPendente; },
    get fixBlocos() { return fixBlocos; },
    get fixModo() { return fixModo; },
  };`;
  let api = null;
  try {
    api = new Function(...nomes, codigo + "\n" + exportar)(...nomes.map((n) => janela[n]));
  } catch (e) {
    falhas.push("o app não carregou: " + e.message);
    if (process.env.PILHA) console.log(e.stack);
  }
  if (api) {
    /* o "conferir lado a lado antes de comparar" vem LIGADO no app; a suite antiga exercita o fluxo direto,
     * entao comeca desligado — os testes do lado a lado o ligam de proposito */
    try { api.$("leiUpdLadoAuto").checked = false; } catch (e) {}
    api.segurarAdiados = () => { _adiados = []; };
    api.soltarAdiados = () => {
      const fila = _adiados || []; _adiados = null;
      fila.forEach((fn) => { try { fn(); } catch (e) {} });
      return fila.length;
    };
    /* quantas chamadas estão presas agora — para um teste poder afirmar
     * que algo foi ADIADO, e não apenas que aconteceu */
    api.adiadosPresos = () => (_adiados ? _adiados.length : -1);
  }
  return { falhas, ids: ids.size, api, doc, janela };
}

/* o espelho de diasAtras: "daqui a N dias", para datas de prova */
function emDias(n) { return diasAtras(-n); }

module.exports = { rodar, diasAtras, emDias };

if (require.main === module) {
  const r = rodar();
  r.falhas.forEach((f) => console.log("  FALHA  " + f));
  console.log(r.falhas.length
    ? "\nfumaça: FALHOU\n"
    : `\nfumaça: o app carrega sem erro (${r.ids} ids no HTML)\n`);
  process.exit(r.falhas.length ? 1 : 0);
}
