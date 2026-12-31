/* =====================================================================
 * MATERIAL DE ESTUDO
 * O terceiro modo deixa de ser esqueleto. Ele guarda o CONTEÚDO de cada
 * tópico do edital, indexado pela MESMA chave do progresso — sem tabela de
 * ligação, sem id novo: se a chave serve para dizer "estudei isto", serve
 * para dizer "e o que eu estudei foi isto aqui".
 *
 * O ciclo que isso fecha:
 *   edital decide o assunto → material guarda o conteúdo → cartões fixam
 * ===================================================================== */

let matResumos = {};
let matAtual = null;      /* chave em edição */

function matCarregar() {
  /* (v19.20.0) moram no IndexedDB (idb-resumos.js): chegam em segundo plano — até lá, gravar é recusado */
  if (typeof matNoIdb === "function" && matNoIdb()) {
    if (!_matCarregando) { matResumos = {}; matIdbCarregar((o) => { matResumos = o; }); }
    return;
  }
  try { matResumos = JSON.parse(localStorage.getItem("eac_resumos") || "{}"); }
  catch (e) { matResumos = {}; }
  if (!matResumos || typeof matResumos !== "object") matResumos = {};
  /* ainda no localStorage, e o navegador tem IndexedDB: muda de casa em segundo plano (só apaga daqui conferido) */
  if (typeof matIdbMigrar === "function" && matIdbSuportado()) matIdbMigrar();
}

/* Carrega AGORA, no carregamento do arquivo, e não só no matIniciar(): a
 * agenda do edital é desenhada pelo edIniciar(), que roda antes — e desenhava
 * com a lista vazia, deixando todos os indicadores apagados mesmo havendo
 * material. Estado que outra tela consulta precisa existir desde o começo. */
try { matCarregar(); } catch (e) {}

function matSalvar(chave) {
  if (typeof matNoIdb === "function" && matNoIdb()) {
    /* (v19.20.0) ainda chegando do IndexedDB: gravar agora trocaria TODOS os resumos pelos da memória (idb-guarda.js) */
    if (!idbGuardaPodeGravar("resumos")) return false;
    matIdbGravar(JSON.stringify(matResumos));
  } else {
    try { guardar("eac_resumos", JSON.stringify(matResumos)); }
    catch (e) {}
  }
  /* GRAVAR E DESENHAR ERAM DOIS MUNDOS SEM PONTE: criar um cartão
   * gravava certo e a agenda só mostrava depois de um F5. Quem não sabe
   * disso conclui que a gravação falhou e refaz o trabalho. */
  try { if (typeof edAvisarMudanca === "function") edAvisarMudanca(chave); }
  catch (e) {}
}

function matChave(disciplina, topico) {
  return (disciplina + "›" + topico).toLowerCase();
}

/* A CHAVE QUE REALMENTE TEM O MATERIAL.
 *
 * matChave é exata: um acento de diferença entre o nome no edital e o
 * nome com que o resumo foi salvo produz duas gavetas, e a agenda passa
 * a procurar na gaveta vazia. O sintoma é o pior possível — a lâmpada
 * de "tem resumo/cartão" apaga, e o material parece perdido embora
 * esteja inteiro do lado.
 *
 * matRepararChaves conserta isso no arranque, mas só alcança registros
 * que guardaram disciplina e tópico. Aqui a pergunta é outra e mais
 * honesta: "existe material PARA ESTE TÓPICO?" — comparando as chaves
 * sem acento, que é como uma pessoa leria as duas. Devolve a chave
 * exata quando ela existe, senão a variante encontrada, senão a
 * calculada (para quem vai CRIAR). */
function matChaveNormal(ch) {
  return String(ch || "").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/\s+/g, " ").trim();
}
/* (19.292.0) o índice "chave normalizada → chave" das gavetas: a pasta de um edital perguntava 533 vezes por desenho,
 * e cada vez normalizava TODAS as chaves (~29 mil normalizações). Feito uma vez e refeito se o número de gavetas mudar;
 * some no fim da rodada (microtarefa), para nunca ficar velho entre um toque e outro. */
let matChaveIdx = null;
function matChaveIdxDe() {
  const ks = Object.keys(matResumos);
  if (matChaveIdx && matChaveIdx.fonte === matResumos && matChaveIdx.n === ks.length) return matChaveIdx.m;
  const m = new Map();
  ks.forEach((k) => { const n = matChaveNormal(k); if (!m.has(n)) m.set(n, k); });
  const novo = { fonte: matResumos, n: ks.length, m };
  matChaveIdx = novo;
  Promise.resolve().then(() => { if (matChaveIdx === novo) matChaveIdx = null; });
  return m;
}
function matChaveViva(disciplina, topico) {
  const exata = matChave(disciplina, topico);
  if (matResumos[exata]) return exata;
  const alvo = matChaveNormal(exata);
  const achada = matChaveIdxDe().get(alvo);
  if (!achada) return exata;
  if (matResumos[achada]) return achada;
  /* o índice ficou para trás (uma gaveta trocou de nome nesta mesma rodada): o caminho de sempre */
  const lenta = Object.keys(matResumos).filter((k) => matChaveNormal(k) === alvo)[0];
  return lenta || exata;
}

/* CONSERTO DE CHAVES ÓRFÃS.
 * Até a v8.78 os cartões salvos pelo fluxo "Salvar no material" iam para
 * uma chave normalizada de outro jeito (sem acento, sem pontuação). Eram
 * gavetas invisíveis: o editor e a agenda procuram pela chave de matChave.
 * Como cada registro guarda disciplina e tópico, dá para recalcular a chave
 * certa e juntar o conteúdo — sem perder nada dos dois lados. */
function matRepararChaves() {
  let movidos = 0, juntados = 0;
  Object.keys(matResumos).forEach((k) => {
    const r = matResumos[k];
    if (!r || !r.disciplina || !r.topico) return;
    const certa = matChave(r.disciplina, r.topico);
    if (certa === k) return;
    const destino = matResumos[certa];
    if (!destino) {
      matResumos[certa] = r;
      movidos++;
    } else {
      /* junta sem sobrescrever: texto do destino manda, cartões somam */
      destino.texto = destino.texto || r.texto || "";
      const a = String(destino.cartoes || "").trim();
      const b = String(r.cartoes || "").trim();
      if (b) {
        const jaTem = new Set(a.split("\n").map((l) => l.split("::")[0].trim().toLowerCase()));
        const novas = b.split("\n").filter((l) =>
          l.trim() && !jaTem.has(l.split("::")[0].trim().toLowerCase()));
        destino.cartoes = (a ? a + "\n" : "") + novas.join("\n");
      }
      juntados++;
    }
    delete matResumos[k];
  });
  if (movidos || juntados) {
    matSalvar();
    try {
      reg("MATERIAL", "chaves órfãs consertadas",
          movidos + " movidas, " + juntados + " juntadas a um tópico existente");
    } catch (e) {}
  }
  return { movidos, juntados };
}

function matTem(chave) {
  const r = matResumos[chave];
  return !!(r && (String(r.texto || "").trim() || String(r.cartoes || "").trim()));
}

function matObter(chave) { return matResumos[chave] || null; }

function matGravar(chave, texto, meta) {
  const limpo = String(texto || "").trim();
  const antigo = matResumos[chave] || {};
  /* APAGAR SÓ QUANDO NÃO SOBRA NADA.
   * Texto vazio apagava o registro inteiro — e com ele os CARTÕES, que
   * moram no mesmo registro e não têm nada a ver com o texto do resumo. */
  if (!limpo) {
    /* (19.124.0) a impressão da fonte (fonteCob) também é coisa do tópico: com ela, o registro fica */
    if (!String(antigo.cartoes || "").trim() && !antigo.fonteCob) {
      delete matResumos[chave]; matSalvar(); return null;
    }
    matResumos[chave] = Object.assign({}, antigo, { texto: "",
      tocado: new Date().toISOString() });
    matSalvar();
    return matResumos[chave];
  }
  /* Object.assign SOBRE O ANTIGO, não um objeto novo.
   * Esta função montava um registro do zero com seis campos — e jogava fora
   * todos os outros: "cartoes", "leiSeca", "marcador", "cartoesInfo".
   * Resultado: gravar o resumo APAGAVA os cartões do tópico. Abrir o painel
   * de cartões grava o texto antes, então o próprio ato de ir ver os
   * cartões destruía os cartões. Foi por isso que eles "não apareciam em
   * lugar nenhum": eram apagados no caminho. */
  matResumos[chave] = Object.assign({}, antigo, {
    texto: limpo,
    disciplina: (meta && meta.disciplina) || antigo.disciplina || "",
    topico: (meta && meta.topico) || antigo.topico || "",
    /* de qual concurso este material nasceu. Um resumo de Direito Financeiro
     * escrito para o TCE-PE serve para o TCU — mas só dá para dizer isso
     * depois se a origem tiver sido gravada na hora. */
    concurso: (meta && meta.concurso) || antigo.concurso
      || (typeof concursoAtual === "function" ? concursoAtual().nome : ""),
    criado: antigo.criado || new Date().toISOString(),
    tocado: new Date().toISOString(),
  });
  matSalvar(chave);
  return matResumos[chave];
}

/* Estatísticas para o cabeçalho do modo e para o backup. */
/* Os cartões gerados a partir do tópico ficam guardados JUNTO do resumo: o
 * material de um assunto é o texto mais as perguntas que ele gerou. Campo
 * próprio, não emendado no texto, para poder voltar à bancada intacto. */
function matGravarCartoes(chave, texto, meta) {
  const limpo = String(texto || "").trim();
  const antigo = matResumos[chave] || {};
  /* PASTA LIVRE: criada pela pessoa na biblioteca de cartões, fora do plano de qualquer edital. Não herda o
   * edital que estiver aberto (senão "Sem edital" viraria o do momento) e a virada de edital não a trata
   * como material órfão (preMaterialOrfao ignora `pastaLivre`). */
  const livre = !!((meta && meta.pastaLivre) || antigo.pastaLivre);
  matResumos[chave] = Object.assign({}, antigo, livre ? { pastaLivre: true } : {}, {
    texto: antigo.texto || "",
    cartoes: limpo,
    disciplina: (meta && meta.disciplina) || antigo.disciplina || "",
    topico: (meta && meta.topico) || antigo.topico || "",
    concurso: (meta && meta.concurso) || antigo.concurso
      || (livre ? "" : (typeof concursoAtual === "function" ? concursoAtual().nome : "")),
    criado: antigo.criado || new Date().toISOString(),
    tocado: new Date().toISOString(),
  });
  matSalvar();
  return matResumos[chave];
}

function matContarCartoes(chave) {
  const r = matResumos[chave];
  if (!r || !r.cartoes) return 0;
  return (r.cartoes.match(/^[^\n#@+].*::/gm) || []).length;
}

/* QUAIS LINHAS DO CAMPO DE CARTÕES SÃO DE VERDADE (M0).
 *
 * O Cartão Rico guarda, junto de cada cartão, o título ("@ Lei > Tópico") e o "saiba mais" ("+ Literalidade — …"). A conta
 * antiga ("linhas menos cartões") chamava essas linhas de lixo — o aviso aparecia em quase todo tópico — e o "limpar" as
 * APAGAVA, levando os títulos e o "saiba mais" embora.
 * A regra agora é a do próprio leitor de cartões (agruparLinhas, parser.js): havendo ao menos um cartão, TODA linha "@",
 * "+" ou "* " é ligada a algum cartão — "@" ao próximo, "+" ao anterior, mesmo com linha em branco no meio. Então ela é
 * conteúdo, nunca lixo. Lixo é o resto: prosa do prompt, regras numeradas, "Espero ter ajudado!", "#".
 * Devolve um booleano por linha (linhas em branco: false). */
function matLinhasLegitimas(texto) {
  const L = String(texto || "").split("\n");
  const ehMeta = (l) => /^[@+]/.test(l) || /^\*\s+\S/.test(l);
  const ehCartao = (l) => /^[^\n#@+].*::/.test(l) && !ehMeta(l);
  const temCartao = L.some((l) => ehCartao(l.trim()));
  return L.map((l) => {
    const s = l.trim();
    if (!s) return false;
    return ehCartao(s) || (temCartao && ehMeta(s));
  });
}

/* Quanto do que está guardado NÃO é cartão (nem título nem "saiba mais" de um cartão). Enquanto a gravação vinha com o
 * prompt junto, um tópico tinha 155 linhas e 17 cartões — e nada na tela dizia isso. */
function matLixoNosCartoes(chave) {
  const r = matResumos[chave];
  if (!r || !r.cartoes) return { total: 0, cartoes: 0, lixo: 0 };
  const L = String(r.cartoes).split("\n");
  const ok = matLinhasLegitimas(r.cartoes);
  const total = L.filter((l) => l.trim()).length;
  const lixo = L.filter((l, i) => l.trim() && !ok[i]).length;
  return { total, cartoes: matContarCartoes(chave), lixo };
}

/* Tira do campo de cartões tudo que não for cartão. Não apaga em silêncio:
 * quem chama mostra o número antes. */
function matLimparLixoCartoes(chave) {
  const r = matResumos[chave];
  if (!r || !r.cartoes) return 0;
  const L = String(r.cartoes).split("\n");
  const ok = matLinhasLegitimas(r.cartoes);
  const tirados = L.filter((l, i) => l.trim() && !ok[i]).length;
  if (!tirados) return 0;
  /* AS LINHAS EM BRANCO FICAM (só se juntam as repetidas): elas dizem a que cartão um "@" pertence — tirá-las mudaria o
   * dono dos títulos. */
  const fica = L.filter((l, i) => ok[i] || !l.trim());
  r.cartoes = fica.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  matSalvar();
  matReg("cartoes", "limpeza do campo de cartões",
         tirados + " linha(s) que não eram cartão foram retiradas de " + (r.topico || chave));
  return tirados;
}

function matResumo() {
  const ks = Object.keys(matResumos);
  const chars = ks.reduce((a, k) => a + String(matResumos[k].texto || "").length, 0);
  const discs = new Set(ks.map((k) => (matResumos[k].disciplina || "").trim()).filter(Boolean));
  const ccs = new Set(ks.map((k) => (matResumos[k].concurso || "").trim()).filter(Boolean));
  const cartoes = ks.reduce((a, k) => a + matContarCartoes(k), 0);
  /* OS TÓPICOS QUE SÓ TÊM JULGADO CONTAM AQUI TAMBÉM.
   *
   * matRender pergunta "total" antes de qualquer outra coisa e, com
   * zero, desenha "nada guardado ainda" e volta — sem nem chamar a
   * lista. Ou seja: com seis julgados guardados e nenhum resumo, a
   * estante dizia que estava vazia. É o mesmo defeito que este trabalho
   * inteiro veio consertar, um andar acima: material que existe e não é
   * alcançável.
   *
   * A CONTA É SÓ DA TELA. Nada disto é gravado, e "caracteres" e
   * "cartões" continuam vindo só do que está no armazenamento — são
   * medidas do texto escrito, e julgado não é texto de resumo. */
  const so = matSoJuris();
  so.forEach((x) => {
    if ((x.disciplina || "").trim()) discs.add(x.disciplina.trim());
    if ((x.concurso || "").trim()) ccs.add(x.concurso.trim());
  });
  return { total: ks.length + so.length, gravados: ks.length,
           caracteres: chars, disciplinas: discs.size,
           concursos: ccs.size, cartoes };
}

/* Lista para a aba, agrupada por disciplina e ordenada pelo que foi mexido
 * por último — quem abre o Material quer continuar de onde parou. */
/* O QUE ESTÁ GRAVADO. Só isto — quem conta, faz backup ou calcula
 * cobertura precisa da verdade do armazenamento, sem linha inventada. */
function matLista() {
  return Object.keys(matResumos).map((k) => Object.assign({ chave: k }, matResumos[k]))
    .sort((a, b) => String(b.tocado || "").localeCompare(String(a.tocado || "")));
}

/* O QUE A ESTANTE MOSTRA: o gravado mais os tópicos que só têm julgado.
 *
 * São duas funções e não uma porque são duas perguntas diferentes, e
 * juntá-las numa só é o erro que este código já cometeu antes (um campo
 * com dois sentidos, uma função chamada de três lugares com três
 * expectativas). "O que existe guardado" e "o que a pessoa deve ver na
 * estante" só coincidiam enquanto a jurisprudência estava de fora. */
function matListaCheia() {
  return matLista().concat(matSoJuris())
    .sort((a, b) => String(b.tocado || "").localeCompare(String(a.tocado || "")));
}

/* ------------------------------------------------------------------
 * MARCAÇÃO LEVE
 * O texto guardado continua sendo TEXTO — nada de HTML no armazenamento.
 * A formatação são quatro marcas que a pessoa já conhece de qualquer editor,
 * e a conversão para HTML acontece só na hora de ler. Guardar HTML seria
 * amarrar o material ao navegador de hoje e abrir porta para o que for
 * colado de fora.
 * ------------------------------------------------------------------ */
function matEscapar(s) {
  return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/* ------------------------------------------------------------------
 * COLAGEM DE FORA (NotebookLM, Gemini, ChatGPT)
 *
 * O que vem de lá é markdown com hábitos próprios: três e quatro níveis de
 * título, bolinhas em vez de hífen, itálico com asterisco simples, e — a
 * marca registrada do NotebookLM — referências numeradas [1] [2, 3] no meio
 * das frases, que só fazem sentido dentro dele.
 *
 * Converter na colagem, e não na hora de exibir, é deliberado: o material
 * fica guardado no formato do app, legível e editável, em vez de carregar
 * para sempre a sintaxe de quem o gerou.
 * ------------------------------------------------------------------ */
/* O texto copiado de uma PÁGINA não traz marcação: "readText" devolve o que
 * está renderizado, sem os "**" e "##" que só existem no markdown de origem.
 * A formatação viaja na área de transferência como text/html — é de lá que
 * ela tem de ser lida, senão o resumo chega achatado. */
/* (19.66.0) FÓRMULA DESENHADA NUMA PÁGINA (KaTeX, MathJax, MathML, o "data-math" do Gemini): o texto de dentro é o
 * desenho repetido duas vezes (a versão acessível e a visual) e sairia embaralhado. Fica só a fórmula, em LaTeX
 * ("$…$" ou "$$…$$"), que o resumo desenha e que dá para converter em símbolos. null = não é fórmula. */
function matTexDoNo(el) {
  if (!el || el.nodeType !== 1) return null;
  const cls = String(el.getAttribute("class") || "");
  const tag = el.tagName.toLowerCase();
  const bloco = /katex-display|math-block|math-display|MathJax_Display|display/.test(cls) || el.getAttribute("display") === "block" || tag === "div" && el.hasAttribute("data-math");
  if (el.hasAttribute("data-math")) return { tex: el.getAttribute("data-math"), bloco };
  if (/\bkatex(-display)?\b/.test(cls) || tag === "math" || /MathJax|mjx-container/.test(cls) || tag === "mjx-container") {
    const an = el.querySelector && (el.querySelector('annotation[encoding="application/x-tex"]') || el.querySelector("annotation"));
    if (an && an.textContent.trim()) return { tex: an.textContent.trim(), bloco: bloco || !!(el.querySelector && el.querySelector(".katex-display")) };
    const alt = el.getAttribute("alttext") || el.getAttribute("aria-label");
    if (alt) return { tex: alt, bloco };
  }
  if (tag === "script" && /math\/tex/.test(el.getAttribute("type") || "")) return { tex: el.textContent, bloco: /mode=display/.test(el.getAttribute("type") || "") };
  return null;
}
const matTexEmTexto = (m) => (m.bloco ? "$$" + m.tex.trim() + "$$" : "$" + m.tex.trim() + "$");

function matHtmlParaMarcas(html) {
  const doc = document.implementation.createHTMLDocument("");
  doc.body.innerHTML = String(html || "");
  const saida = [];

  const inline = (no) => {
    let s = "";
    no.childNodes.forEach((f) => {
      if (f.nodeType === 3) { s += f.nodeValue.replace(/\s+/g, " "); return; }
      if (f.nodeType !== 1) return;
      const fm = matTexDoNo(f);
      if (fm) { s += matTexEmTexto(fm); return; }
      const tag = f.tagName.toLowerCase();
      const dentro = inline(f);
      if (!dentro.trim()) { s += dentro; return; }
      if (tag === "b" || tag === "strong") s += "**" + dentro.trim() + "**";
      else if (tag === "i" || tag === "em") s += "_" + dentro.trim() + "_";
      else if (tag === "mark") s += "==" + dentro.trim() + "==";
      else if (tag === "br") s += "\n";
      else if (tag === "code") s += dentro;
      else s += dentro;
    });
    return s;
  };

  const anda = (no) => {
    no.childNodes.forEach((f) => {
      if (f.nodeType === 3) {
        const t2 = f.nodeValue.trim();
        if (t2) saida.push(t2);
        return;
      }
      if (f.nodeType !== 1) return;
      const fm = matTexDoNo(f);
      if (fm) { saida.push(matTexEmTexto(Object.assign({}, fm, { bloco: true }))); return; }
      const tag = f.tagName.toLowerCase();
      if (/^h[1-2]$/.test(tag)) { saida.push("# " + inline(f).trim()); return; }
      if (/^h[3-6]$/.test(tag)) { saida.push("## " + inline(f).trim()); return; }
      if (tag === "li") {
        const pai = f.parentNode && f.parentNode.tagName;
        const ord = pai && pai.toLowerCase() === "ol";
        const n = ord ? ([].indexOf.call(f.parentNode.children, f) + 1) + ". " : "- ";
        saida.push(n + inline(f).trim());
        return;
      }
      if (tag === "tr") {
        const celulas = [].map.call(f.children, (c) => inline(c).trim()).filter(Boolean);
        if (celulas.length) saida.push("- " + celulas.join(" — "));
        return;
      }
      if (tag === "p" || tag === "div" || tag === "blockquote") {
        /* só emite o parágrafo quando ele não contém blocos dentro, senão o
         * texto sairia duplicado — uma vez pelo pai e outra pelos filhos */
        if (!f.querySelector("p,div,li,tr,h1,h2,h3,h4,h5,h6,ul,ol,table")) {
          const t3 = inline(f).trim();
          if (t3) saida.push(t3);
          return;
        }
      }
      if (tag === "hr") { saida.push("---"); return; }
      if (tag === "script" || tag === "style") return;
      anda(f);
    });
  };

  anda(doc.body);
  return saida.join("\n\n");
}

function matLimparColagem(txt) {
  let s = String(txt || "").replace(/\r\n?/g, "\n");
  /* referências do NotebookLM: [1], [2, 3], [1-4] — fora do começo da linha,
   * para não comer uma lista escrita como "[1] Conceito" */
  s = s.replace(/(\S)\s*\[\d+(?:\s*[,\-–]\s*\d+)*\]/g, "$1");
  /* títulos de qualquer profundidade viram os dois níveis que o app tem */
  s = s.replace(/^\s*#{3,}\s+/gm, "## ");
  s = s.replace(/^\s*#\s+/gm, "# ");
  /* bolinhas e travessões de lista */
  s = s.replace(/^\s*[•‣▪◦·–—]\s+/gm, "- ");
  s = s.replace(/^\s*\*\s+/gm, "- ");
  /* itálico com asterisco simples vira o sublinhado do app, sem tocar no
     negrito: o passo anterior já removeu os "* " de lista */
  s = s.replace(/(^|[^*])\*([^*\n]{1,200})\*(?!\*)/g, "$1_$2_");
  /* negrito com sublinhado duplo (hábito de alguns modelos) */
  s = s.replace(/__([^_\n]{1,200})__/g, "**$1**");
  /* tabelas simples viram linhas legíveis, em vez de canos soltos */
  s = s.replace(/^\s*\|(.+)\|\s*$/gm, (l, meio) => {
    if (/^[\s|:-]+$/.test(meio)) return "";      /* linha separadora */
    return "- " + meio.split("|").map((c) => c.trim()).filter(Boolean).join(" — ");
  });
  s = s.replace(/[ \t]+$/gm, "");
  s = s.replace(/\n{3,}/g, "\n\n");
  return s.trim();
}

/* Insere a régua do marcador na posição guardada, no fim da linha em que
 * ela cai — cortar a linha ao meio embaralharia o texto. */
function matComMarcador(txt) {
  const r = matAtual && matResumos[matAtual.chave];
  if (!r || !r.marcador) return txt;
  const pos = Math.min(r.marcador, txt.length);
  const quebra = txt.indexOf("\n", pos);
  const corte = quebra < 0 ? txt.length : quebra;
  return txt.slice(0, corte) + "\n\u0001MARCADOR\u0001\n" + txt.slice(corte);
}

/* lembra se você prefere as dicas abertas ou fechadas */
let matDicasAbertas = true;
try { matDicasAbertas = localStorage.getItem("eac_mat_dicas") !== "0"; } catch (e) {}

function matAlternarDicas() {
  matDicasAbertas = !matDicasAbertas;
  try { localStorage.setItem("eac_mat_dicas", matDicasAbertas ? "1" : "0"); } catch (e) {}
  matPintarDicasBotao();
  if (matModo === "ler") matTrocarModo("ler");
  matReg("dica", matDicasAbertas ? "dicas expandidas" : "dicas recolhidas", "");
}

function matPintarDicasBotao() {
  const b = $("btnMatDicas");
  if (!b) return;
  b.textContent = t(matDicasAbertas ? "mat_dicas_recolher" : "mat_dicas_expandir");
}

/* =====================================================================
 * MODO PROVA
 *
 * As questões que JÁ estão escritas no resumo viram respondíveis: o
 * gabarito e o comentário somem até você escolher. O texto NÃO é alterado
 * — isto é desenho. Desligar devolve o resumo exatamente como estava.
 *
 * A escolha é por resumo, não global: há tópico que é quase só questão e
 * tópico que não tem nenhuma.
 * ===================================================================== */
let matProvaLigada = {};
try { matProvaLigada = JSON.parse(localStorage.getItem("eac_mat_prova") || "{}"); }
catch (e) { matProvaLigada = {}; }
let matProvaResp = {};      /* respostas da sessão, por chave › índice do bloco */

function matProvaEstaLigada(chave) { return !!matProvaLigada[chave]; }

function matProvaBlocos(chave) {
  if (typeof qsNoTexto !== "function") return [];
  return qsNoTexto(matTextoVivo(chave, "texto")).filter((b) => b.completa);
}

function matAlternarProva() {
  if (!matAtual) return;
  const c = matAtual.chave;
  matProvaLigada[c] = !matProvaLigada[c];
  if (!matProvaLigada[c]) delete matProvaLigada[c];
  try { localStorage.setItem("eac_mat_prova", JSON.stringify(matProvaLigada)); } catch (e) {}
  matProvaResp[c] = {};      /* religar recomeça: senão você reveria as respostas */
  matPintarProvaBotao();
  matPintarDicasLista();
  if (matModo === "ler") matTrocarModo("ler");
  matReg("prova", matProvaLigada[c] ? "modo prova ligado" : "modo prova desligado",
         matProvaBlocos(c).length + " questões no texto");
}

function matPintarProvaBotao() {
  const b = $("btnMatProva");
  if (!b) return;
  if (!matAtual) { b.hidden = true; return; }
  const n = matProvaBlocos(matAtual.chave).length;
  b.hidden = !n;                 /* sem questão no texto, o botão não serve */
  if (!n) return;
  /* O ESTADO TEM DE SER LEGÍVEL SEM CLICAR.
   * Antes o rótulo alternava entre duas AÇÕES ("ocultar" / "mostrar"), e
   * ação não diz estado: lendo "ocultar gabarito" não dá para saber se ele
   * está oculto agora ou se o clique é que vai ocultar. Agora o rótulo diz
   * COMO ESTÁ, e a cor confirma. */
  const on = matProvaEstaLigada(matAtual.chave);
  b.textContent = t(on ? "prova_on" : "prova_off", { n });
  b.classList.toggle("mat-ligado", on);
  b.setAttribute("aria-pressed", on ? "true" : "false");
  b.title = t(on ? "prova_on_ajuda" : "prova_off_ajuda", { n });
}

function matProvaResponder(idx, letra) {
  if (!matAtual) return;
  const c = matAtual.chave;
  matProvaResp[c] = matProvaResp[c] || {};
  if (matProvaResp[c][idx]) return;          /* uma resposta por passagem */
  matProvaResp[c][idx] = letra;
  const b = matProvaBlocos(c)[idx];
  matReg("prova", "questão do texto respondida",
         (b && b.gabarito === letra ? "acertou" : "errou") + " · " + letra);
  matTrocarModo("ler");
}

/* desenha um bloco de questão como cartão respondível */
function matProvaCartao(b, idx, resp) {
  const esc = matEscapar;
  const cab = t("prova_rotulo") + (b.num ? " " + b.num : "")
    + (b.rotulo ? " · " + b.rotulo : "");
  const opcoes = b.tipo === "ce"
    ? [{ letra: "C", txt: t("qs_certo") }, { letra: "E", txt: t("qs_errado") }]
    : b.opcoes;
  let h = '<div class="qp">';
  h += '<div class="qp-cab">' + esc(cab) + "</div>";
  h += '<div class="qp-en">' + esc(b.enunciado) + "</div>";
  h += '<div class="qp-ops">';
  opcoes.forEach((o) => {
    let cls = "qp-op";
    if (resp) {
      if (o.letra === b.gabarito) cls += " qp-certa";
      else if (o.letra === resp) cls += " qp-errada";
    }
    h += '<button type="button" class="' + cls + '" data-qp="' + idx
      + '" data-let="' + esc(o.letra) + '"' + (resp ? " disabled" : "") + ">"
      + esc(o.letra + ") " + o.txt) + "</button>";
  });
  h += "</div>";
  if (resp) {
    const acertou = resp === b.gabarito;
    h += '<div class="qp-gab ' + (acertou ? "qp-ok" : "qp-nao") + '">'
      + esc((acertou ? t("qs_acertou") : t("qs_errou"))
            + " · " + t("qs_gab_e", { g: b.gabarito })) + "</div>";
    /* comentário RECOLHIDO: dá para passar rápido por muitas questões e
     * abrir só a explicação das que importam */
    if (b.comentario) {
      h += '<details class="qp-cm"><summary>' + esc(t("prova_ver_coment"))
        + "</summary><div>" + esc(b.comentario) + "</div></details>";
    }
  }
  h += "</div>";
  return h;
}

/* =====================================================================
 * (19.65.0) FÓRMULAS NO RESUMO
 * A IA (Gemini, ChatGPT) mostra fórmulas desenhadas, mas o que se COPIA é o código LaTeX delas: "$$\sim(p \wedge q)
 * \equiv \sim p \vee \sim q$$". O resumo mostrava esse código cru — e lógica e estatística ficavam ilegíveis. Aqui o
 * código vira texto com os símbolos (¬ ∧ ∨ → ↔ ≡ ∀ ∃ Σ √ ≤ …), fração empilhada, expoente e índice. Sem biblioteca
 * (funciona sem internet) e sem mudar o texto salvo: a tradução é só na hora de mostrar.
 * Entra o texto JÁ escapado (matEscapar): "&" chega como "&amp;", "<" como "&lt;".
 * ===================================================================== */
const MAT_TEX_SIMB = {
  sim: "~", neg: "¬", lnot: "¬", wedge: "∧", land: "∧", vee: "∨", lor: "∨", oplus: "⊕", veebar: "⊻", barwedge: "⊼",
  rightarrow: "→", to: "→", Rightarrow: "⇒", implies: "⇒", leftarrow: "←", Leftarrow: "⇐", gets: "←",
  leftrightarrow: "↔", Leftrightarrow: "⇔", iff: "⇔", longrightarrow: "⟶", longleftrightarrow: "⟷", mapsto: "↦",
  equiv: "≡", forall: "∀", exists: "∃", nexists: "∄", top: "⊤", bot: "⊥", therefore: "∴", because: "∵", vdash: "⊢", models: "⊨",
  in: "∈", notin: "∉", ni: "∋", subset: "⊂", subseteq: "⊆", supset: "⊃", supseteq: "⊇", nsubseteq: "⊈",
  cap: "∩", cup: "∪", setminus: "∖", emptyset: "∅", varnothing: "∅", complement: "∁", mid: "|", vert: "|", Vert: "‖",
  cdot: "·", times: "×", div: "÷", pm: "±", mp: "∓", ast: "∗", star: "⋆", circ: "∘", bullet: "•",
  leq: "≤", le: "≤", geq: "≥", ge: "≥", neq: "≠", ne: "≠", approx: "≈", sim_: "∼", simeq: "≃", cong: "≅", propto: "∝",
  ll: "≪", gg: "≫", lt: "&lt;", gt: "&gt;", infty: "∞", partial: "∂", nabla: "∇", degree: "°", prime: "′",
  sum: "Σ", prod: "Π", int: "∫", oint: "∮", lim: "lim", log: "log", ln: "ln", exp: "exp", max: "máx", min: "mín",
  sin: "sen", cos: "cos", tan: "tg", ldots: "…", dots: "…", cdots: "⋯", vdots: "⋮", ddots: "⋱",
  langle: "⟨", rangle: "⟩", lfloor: "⌊", rfloor: "⌋", lceil: "⌈", rceil: "⌉", lbrace: "{", rbrace: "}", backslash: "\\",
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ", vartheta: "ϑ",
  iota: "ι", kappa: "κ", lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", rho: "ρ", sigma: "σ", varsigma: "ς", tau: "τ",
  upsilon: "υ", phi: "φ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω",
  Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
  quad: "\u2003", qquad: "\u2003\u2003", checkmark: "✓", square: "□", blacksquare: "■", triangle: "△", angle: "∠", perp: "⊥", parallel: "∥",
};
const MAT_TEX_BB = { R: "ℝ", N: "ℕ", Z: "ℤ", Q: "ℚ", C: "ℂ", P: "ℙ" };

function matTexParaHtml(src) {
  const s = String(src || "");
  let i = 0;
  /* um argumento: {…} (com chaves aninhadas), um comando "\x" ou um caractere */
  const arg = () => {
    while (s[i] === " ") i++;
    if (s[i] === "{") {
      let n = 1, j = i + 1;
      while (j < s.length && n) { if (s[j] === "\\") { j += 2; continue; } if (s[j] === "{") n++; else if (s[j] === "}") n--; j++; }
      const dentro = s.slice(i + 1, j - 1);
      i = j;
      return dentro;
    }
    if (s[i] === "\\") { const m = s.slice(i).match(/^\\([A-Za-z]+|.)/); i += m ? m[0].length : 1; return m ? m[0] : ""; }
    const c = s[i] || "";
    i++;
    return c;
  };
  /* uma "&amp;"/"&lt;" do texto escapado é UM caractere, não quatro */
  const umChar = () => { const m = s.slice(i).match(/^&(?:amp|lt|gt|quot|#\d+);/); if (m) { i += m[0].length; return m[0]; } return s[i++]; };
  let out = "";
  while (i < s.length) {
    const c = s[i];
    if (c === "\\") {
      const m = s.slice(i).match(/^\\([A-Za-z]+|.)/);
      if (!m) { i++; continue; }
      i += m[0].length;
      const cmd = m[1];
      if (/^(text|mathrm|textrm|textbf|mathbf|textit|mathit|mbox|operatorname|textsf|mathsf|texttt)$/.test(cmd)) {
        const a = arg();
        out += /bf/.test(cmd) ? "<b>" + matTexParaHtml(a) + "</b>" : '<span class="mt-txt">' + a.replace(/\\([&%$#_{} ])/g, "$1") + "</span>";
      } else if (cmd === "mathbb" || cmd === "Bbb") { const a = arg(); out += MAT_TEX_BB[a] || a; }
      else if (cmd === "underline") { const a = arg(); out += /^\\(vee|lor)$/.test(a.trim()) ? "⊻" : "<u>" + matTexParaHtml(a) + "</u>"; }
      else if (/^(frac|dfrac|tfrac|cfrac)$/.test(cmd)) {
        const a = arg(), b = arg();
        out += '<span class="mt-frac"><span class="mt-num">' + matTexParaHtml(a) + '</span><span class="mt-den">' + matTexParaHtml(b) + "</span></span>";
      } else if (cmd === "binom") {
        const a = arg(), b = arg();
        out += '(<span class="mt-frac mt-binom"><span>' + matTexParaHtml(a) + "</span><span>" + matTexParaHtml(b) + "</span></span>)";
      } else if (cmd === "sqrt") {
        let ind = "";
        if (s[i] === "[") { const j = s.indexOf("]", i); ind = s.slice(i + 1, j); i = j + 1; }
        const a = arg();
        out += (ind ? "<sup>" + matTexParaHtml(ind) + "</sup>" : "") + '√<span class="mt-raiz">' + matTexParaHtml(a) + "</span>";
      } else if (cmd === "bar" || cmd === "overline") out += '<span class="mt-barra">' + matTexParaHtml(arg()) + "</span>";
      else if (cmd === "hat" || cmd === "widehat") out += matTexParaHtml(arg()) + "\u0302";
      else if (cmd === "vec") out += matTexParaHtml(arg()) + "\u20D7";
      else if (cmd === "tilde" || cmd === "widetilde") out += matTexParaHtml(arg()) + "\u0303";
      else if (cmd === "dot") out += matTexParaHtml(arg()) + "\u0307";
      else if (cmd === "left" || cmd === "right" || cmd === "big" || cmd === "Big" || cmd === "bigg" || cmd === "Bigg" || cmd === "displaystyle" || cmd === "limits" || cmd === "nolimits") { /* só tamanho: some */ }
      else if (cmd === "not") { const a = arg(); const x = matTexParaHtml(a); out += x === "∈" ? "∉" : x === "≡" ? "≢" : x === "=" ? "≠" : x + "\u0338"; }
      else if (cmd === "begin" || cmd === "end") arg();
      else if (cmd === " " || cmd === "," || cmd === ";" || cmd === ":" || cmd === ">") out += " ";
      else if (cmd === "!") { /* espaço negativo */ }
      else if (cmd === "\\") out += "<br>";
      else if (cmd.length === 1 && /[&%$#_{}|]/.test(cmd)) out += cmd === "&" ? "&" : cmd;   /* "\&amp;" → "&" + "amp;" que segue */
      else if (Object.prototype.hasOwnProperty.call(MAT_TEX_SIMB, cmd)) {
        out += MAT_TEX_SIMB[cmd];
        /* a negação gruda no que nega ("\sim p" → "~p"): em LaTeX o espaço depois do comando não conta */
        if (/^(sim|neg|lnot)$/.test(cmd)) while (s[i] === " ") i++;
      }
      else out += cmd;
      continue;
    }
    if (c === "^" || c === "_") {
      i++;
      const a = arg();
      out += (c === "^" ? "<sup>" : "<sub>") + matTexParaHtml(a) + (c === "^" ? "</sup>" : "</sub>");
      continue;
    }
    if (c === "{" || c === "}") { i++; continue; }
    if (c === "&") { out += umChar(); continue; }
    out += c;
    i++;
  }
  return out.replace(/ {2,}/g, " ");
}

/* (19.66.0) LaTeX → TEXTO com símbolos, para GRAVAR (com confirmação). Só o que vira texto sem perder sentido: lógica,
 * conjuntos, comparações, letras gregas, expoente e índice curtos (2ⁿ, xᵢ). Fração empilhada, raiz, combinação e
 * somatório com limites ficam em LaTeX — continuam desenhados na leitura. Devolve o texto ou null (= manter). */
const MAT_SUP = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "+": "⁺", "-": "⁻", "=": "⁼", "(": "⁽", ")": "⁾",
  a: "ᵃ", b: "ᵇ", c: "ᶜ", d: "ᵈ", e: "ᵉ", f: "ᶠ", g: "ᵍ", h: "ʰ", i: "ⁱ", j: "ʲ", k: "ᵏ", l: "ˡ", m: "ᵐ", n: "ⁿ", o: "ᵒ", p: "ᵖ", r: "ʳ", s: "ˢ", t: "ᵗ", u: "ᵘ", v: "ᵛ", w: "ʷ", x: "ˣ", y: "ʸ", z: "ᶻ" };
const MAT_SUB = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉", "+": "₊", "-": "₋", "=": "₌", "(": "₍", ")": "₎",
  a: "ₐ", e: "ₑ", h: "ₕ", i: "ᵢ", j: "ⱼ", k: "ₖ", l: "ₗ", m: "ₘ", n: "ₙ", o: "ₒ", p: "ₚ", r: "ᵣ", s: "ₛ", t: "ₜ", u: "ᵤ", v: "ᵥ", x: "ₓ" };
function matTexParaTexto(latex) {
  const h = matTexParaHtml(matEscapar(latex));
  if (/mt-frac|mt-raiz|mt-binom|<br>/.test(h)) return null;
  if (/[ΣΠ∫]\s*<su[bp]>/.test(h)) return null;
  const troca = (x, mapa, sinal) => {
    const t2 = x.replace(/<[^>]+>/g, "");
    if (t2.split("").every((ch) => mapa[ch])) return t2.split("").map((ch) => mapa[ch]).join("");
    return sinal + (t2.length > 1 ? "(" + t2 + ")" : t2);
  };
  let t2 = h
    .replace(/<sup>([\s\S]*?)<\/sup>/g, (m0, x) => troca(x, MAT_SUP, "^"))
    .replace(/<sub>([\s\S]*?)<\/sub>/g, (m0, x) => troca(x, MAT_SUB, "_"))
    .replace(/<span class="mt-barra">([\s\S]*?)<\/span>/g, (m0, x) => x.replace(/<[^>]+>/g, "").split("").map((ch) => ch + "\u0305").join(""))
    .replace(/<[^>]+>/g, "");
  if (/[<>]/.test(t2.replace(/&lt;|&gt;/g, ""))) return null;
  t2 = t2.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&amp;/g, "&").replace(/\s{2,}/g, " ").trim();
  return t2 || null;
}
/* (19.169.0) SÍMBOLO SOLTO NÃO É FÓRMULA. Num resumo de português, "Espero que você passe $\rightarrow$ Espero ISSO" é
 * só a seta escrita em código pela IA. Chamar isso de "fórmula" e abrir uma janela para perguntar confunde — não há o que
 * decidir: o símbolo é o mesmo, só muda a escrita. Um único comando de símbolo ($\rightarrow$, $\times$, $\geq$…) é
 * trocado direto; a janela fica para fórmula de verdade ($p \wedge q$, $x^2$…). Funções (lim, log, sen) e espaços não
 * contam: sozinhos não são símbolo. */
const MAT_TEX_NAO_SIMB = /^(lim|log|ln|exp|max|min|sin|cos|tan|quad|qquad|lt|gt|backslash|lbrace|rbrace|mid|vert|Vert)$/;
function matTexSoSimbolo(tex) {
  const m = /^\s*\\([A-Za-z]+)\s*$/.exec(String(tex || ""));
  return !!(m && Object.prototype.hasOwnProperty.call(MAT_TEX_SIMB, m[1]) && !MAT_TEX_NAO_SIMB.test(m[1]));
}
/* uma linha: { nova, conv, mant, simb, trocas } — conv = fórmulas convertidas (simb delas eram símbolo solto), mant = as
 * que ficam em LaTeX. modo "simbolos": converte só os símbolos soltos e deixa o resto como está.
 * (19.195.0) trocas = [{ i, de, para }]: onde cada fórmula começa na linha ORIGINAL, o código e o que entra no lugar. */
function matTexConverterLinha(l, modo) {
  let conv = 0, mant = 0, simb = 0;
  const trocas = [];
  const so = modo === "simbolos";
  const bloco = String(l).match(/^(\s*)\$\$([\s\S]+?)\$\$\s*$/) || String(l).match(/^(\s*)\\\[([\s\S]+?)\\\]\s*$/);
  if (bloco) {
    const ehSimb = matTexSoSimbolo(bloco[2]);
    if (so && !ehSimb) return { nova: l, conv: 0, mant: 0, simb: 0, trocas };
    const x = matTexParaTexto(bloco[2].trim());
    if (x == null) return { nova: l, conv: 0, mant: 1, simb: 0, trocas };
    trocas.push({ i: bloco[1].length, de: String(l).slice(bloco[1].length), para: x });
    return { nova: bloco[1] + x, conv: 1, mant: 0, simb: ehSimb ? 1 : 0, trocas };
  }
  const nova = String(l).replace(MAT_TEX_INLINE, (m0, a, b, c, off) => {
    if (c && !matTexTemCara(c)) return m0;
    const tex = (a || b || c).trim();
    const ehSimb = matTexSoSimbolo(tex);
    if (so && !ehSimb) return m0;
    const x = matTexParaTexto(tex);
    if (x == null) { mant++; return m0; }
    conv++;
    if (ehSimb) simb++;
    trocas.push({ i: off, de: m0, para: x });
    return x;
  });
  return { nova, conv, mant, simb, trocas };
}
/* o texto inteiro: { texto, itens:[{linha, antes, depois, conv, simb}], mant, simb } */
function matTexConverterTexto(txt, modo) {
  const L = String(txt || "").split("\n");
  const itens = [];
  let mant = 0, simb = 0;
  const out = L.map((l, k) => {
    if (l.indexOf("$") < 0 && l.indexOf("\\(") < 0 && l.indexOf("\\[") < 0) return l;
    const r = matTexConverterLinha(l, modo);
    mant += r.mant;
    if (r.conv && r.nova !== l) { itens.push({ linha: k, antes: l, depois: r.nova, conv: r.conv, simb: r.simb, trocas: r.trocas }); simb += r.simb; }
    return r.nova;
  });
  return { texto: out.join("\n"), itens, mant, simb };
}
/* (19.195.0) O QUE MUDA, E SÓ O QUE MUDA. A janela mostrava a linha inteira antes e depois, cada uma cortada aos 300
 * caracteres — numa linha longa não dava para achar a troca, e os dois lados eram cortados em pontos diferentes (o
 * vermelho parava em "**PR", o verde em "**PROCV**"). Agora o recorte é UM, calculado sobre a linha original: pedaços
 * de texto que não mudam, as trocas { de, para } e os cortes ("…"). O vermelho desenha "de", o verde desenha "para";
 * o contexto é o mesmo nos dois. Linha curta vai inteira; a longa leva ~ctx caracteres em volta de cada troca, sem
 * partir palavra. Devolve [{ txt } | { de, para } | { corte: true }]. */
function matTexRecortes(linha, trocas, ctx) {
  const L = String(linha || "");
  const ts = (trocas || []).filter((x) => x && x.de).slice().sort((a, b) => a.i - b.i);
  if (!ts.length) return L ? [{ txt: L }] : [];
  ctx = ctx || 40;
  const inteira = L.length <= ctx * 4;
  const jan = [];
  ts.forEach((x) => {
    const fimT = x.i + x.de.length;
    let ini = 0, fim = L.length;
    if (!inteira) {
      ini = Math.max(0, x.i - ctx);
      if (ini > 0) { const sp = L.indexOf(" ", ini); if (sp >= 0 && sp < x.i) ini = sp + 1; }
      fim = Math.min(L.length, fimT + ctx);
      if (fim < L.length) { const sp = L.lastIndexOf(" ", fim); if (sp > fimT) fim = sp; }
    }
    const ult = jan[jan.length - 1];
    if (ult && ini <= ult[1]) ult[1] = Math.max(ult[1], fim);
    else jan.push([ini, fim]);
  });
  const partes = [];
  jan.forEach(([ini, fim]) => {
    if (ini > 0) partes.push({ corte: true });
    let p = ini;
    ts.filter((x) => x.i >= ini && x.i < fim).forEach((x) => {
      if (x.i > p) partes.push({ txt: L.slice(p, x.i) });
      partes.push({ de: x.de, para: x.para });
      p = x.i + x.de.length;
    });
    if (fim > p) partes.push({ txt: L.slice(p, fim) });
  });
  if (jan[jan.length - 1][1] < L.length) partes.push({ corte: true });
  return partes;
}
/* um lado do recorte ("antes" | "depois"), com a troca em <mark class="cns-troca"> */
function matTexLadoRecorte(partes, lado) {
  const el = document.createElement("div");
  el.className = "cns-" + lado;
  (partes || []).forEach((p, k) => {
    /* nas pontas o "…" encosta no texto; entre dois recortes ele se separa dos dois ("disjunção, … com") */
    if (p.corte) { el.append(document.createTextNode(k === 0 || k === partes.length - 1 ? "…" : " … ")); return; }
    if (p.txt != null) { el.append(document.createTextNode(p.txt)); return; }
    const m = document.createElement("mark");
    m.className = "cns-troca";
    m.textContent = lado === "antes" ? p.de : p.para;
    el.append(m);
  });
  return el;
}

/* os símbolos que um texto escreve em código, sem repetir: "→, ×" (para dizer o que foi trocado) */
function matTexSimbolosDe(itens) {
  const vistos = [];
  (itens || []).forEach((p) => String(p.antes).replace(MAT_TEX_INLINE, (m0, a, b, c) => {
    const tex = (a || b || c || "").trim();
    if (matTexSoSimbolo(tex)) { const s = matTexParaTexto(tex); if (s && vistos.indexOf(s) < 0) vistos.push(s); }
    return m0;
  }));
  return vistos.join(" ");
}

/* (19.67.0) DESENHAR AS FÓRMULAS DENTRO DE UM ELEMENTO JÁ MONTADO (o cartão na tela de estudo): percorre os textos e
 * troca cada "$…$", "$$…$$", "\(…\)" e "\[…\]" pelo desenho. Só mexe em nó de texto — links, lacunas e botões ficam.
 * Devolve quantas fórmulas desenhou. */
const MAT_TEX_NO = /\$\$([^$]+?)\$\$|(?<!\\)\\\[([\s\S]+?)(?<!\\)\\\]|(?<!\\)\\\(([\s\S]+?)(?<!\\)\\\)|(?<![\w$\\])\$(?!\s)([^$\n]{1,300}?)(?<![\s\\])\$(?![\w$])/g;
function matTexDesenharEm(raiz) {
  if (!raiz || !raiz.childNodes || typeof document === "undefined") return 0;
  let n = 0;
  const visita = (no) => {
    [].slice.call(no.childNodes || []).forEach((f) => {
      if (f.nodeType === 1) {
        if (!/^(script|style|textarea|input|button)$/i.test(f.tagName || "") && !/\bmt\b/.test(String(f.className || ""))) visita(f);
        return;
      }
      if (f.nodeType !== 3) return;
      const v = String(f.nodeValue || "");
      if (v.indexOf("$") < 0 && v.indexOf("\\(") < 0 && v.indexOf("\\[") < 0) return;
      const partes = [];
      let ult = 0, m, achou = 0;
      MAT_TEX_NO.lastIndex = 0;
      while ((m = MAT_TEX_NO.exec(v))) {
        if (m[4] && !matTexTemCara(m[4])) continue;
        const corpo = (m[1] || m[2] || m[3] || m[4]).trim();
        const bloco = !!(m[1] || m[2]);
        if (m.index > ult) partes.push(document.createTextNode(v.slice(ult, m.index)));
        const sp = document.createElement("span");
        sp.className = bloco ? "mt mt-bloco" : "mt";
        sp.innerHTML = matTexParaHtml(matEscapar(corpo));
        partes.push(sp);
        ult = m.index + m[0].length;
        achou++;
      }
      if (!achou) return;
      if (ult < v.length) partes.push(document.createTextNode(v.slice(ult)));
      partes.forEach((x) => no.insertBefore(x, f));
      no.removeChild(f);
      n += achou;
    });
  };
  try { visita(raiz); } catch (e) { return n; }
  return n;
}

/* fórmula de uma linha só ("$$ … $$" sozinha na linha): bloco centralizado */
function matTexBloco(s) {
  const m = String(s).match(/^\$\$([\s\S]+?)\$\$$|^\\\[([\s\S]+?)\\\]$/);
  return m ? '<div class="mt-bloco">' + matTexParaHtml((m[1] || m[2]).trim()) + "</div>" : "";
}
/* fórmulas dentro da frase: "$$…$$", "\(…\)" e "$…$" — este só quando tem cara de fórmula (não "R$ 100,00") */
/* (19.195.0) "\\(B\\)2" não é fórmula: é a barra escapada do markdown seguida de parêntese (texto de planilha, "$B$2"
 * que passou por um conversor). Sem o "(?<!\\)" o "\(B\\)" do meio casava e a conversão comia a barra: virava "\B2". */
const MAT_TEX_INLINE = /\$\$([^$\n]+?)\$\$|(?<!\\)\\\(([^\n]+?)(?<!\\)\\\)|(?<![\w$\\])\$(?!\s)([^$\n]{1,300}?)(?<![\s\\])\$(?![\w$])/g;
function matTexTemCara(x) {
  return /[\\^_=]/.test(x) || /^[A-Za-z]{1,3}$/.test(x.trim()) || /^[A-Za-z0-9+\-*/().,\s]{1,15}$/.test(x) && /[A-Za-z]/.test(x) && !/\s\w{4,}\s/.test(" " + x + " ");
}

/* =====================================================================
 * (19.127.0) TABELA NO RESUMO
 *
 * A tabela em Markdown (como toda IA devolve) aparecia literal: "| X | f |", "|---|---|". A questão já desenhava tabela
 * (19.116.0); o resumo, não — e matéria de cálculo (frequências, fluxo de caixa, tabela-verdade) é feita delas.
 * Tabela = duas ou mais linhas seguidas que começam e terminam em "|". A linha "| --- | :--: |" não aparece: ela diz que
 * o que veio antes é cabeçalho e como alinhar cada coluna. O texto guardado não muda; cada linha da tabela continua
 * sendo uma linha do resumo (data-l), então marcar, ler e editar seguem valendo.
 * ===================================================================== */
const MAT_TAB_LINHA = /^\|.*\|$/;
/* as células: corta nas barras, menos as de dentro de fórmula ("$|x - \bar{x}|$") e as escapadas ("\|") */
function matTabCelulas(s) {
  const miolo = String(s).trim().replace(/^\|/, "").replace(/\|$/, "");
  const cels = [];
  let atual = "", emTex = false;
  for (let k = 0; k < miolo.length; k++) {
    const ch = miolo[k];
    if (ch === "\\" && miolo[k + 1] === "|") { atual += "|"; k++; continue; }
    if (ch === "$" && miolo[k - 1] !== "\\") emTex = !emTex;
    if (ch === "|" && !emTex) { cels.push(atual.trim()); atual = ""; continue; }
    atual += ch;
  }
  cels.push(atual.trim());
  return cels;
}
function matTabEhSeparador(s) {
  const cels = matTabCelulas(s);
  return cels.length > 0 && cels.every((c) => /^(:?-{2,}:?|:-:?|-:)$/.test(c));
}
function matTabAlinhamentos(s) {
  return matTabCelulas(s).map((c) => (/^:-+:$/.test(c) ? "c" : /-:$/.test(c) ? "d" : /^:-/.test(c) ? "e" : ""));
}

function matParaHtml(txt, prova, opc) {
  const linhas = matEscapar(matComMarcador(txt)).split(/\r?\n/);
  const saida = [];
  /* opc.comLinhas: cada bloco leva data-l = a linha do texto de origem (as duas que o marcador
   * acrescenta — a dele e uma vazia — não contam) — é por ela que a leitura sabe ONDE parou e que parágrafo se quer editar */
  const kMarc = linhas.indexOf("\u0001MARCADOR\u0001");
  const dl = (k) => (opc && opc.comLinhas ? ' data-l="' + (kMarc >= 0 && k > kMarc ? k - 2 : k) + '"' : "");
  let emLista = false;
  /* mapa linha → bloco de questão, para pular as linhas que o cartão
   * já desenhou (enunciado, opções, resposta e comentário) */
  const porLinha = {};
  (prova && prova.blocos ? prova.blocos : []).forEach((b, i) => {
    for (let k = b.ini; k <= b.fim; k++) porLinha[k] = (k === b.ini) ? { b, i } : { pula: true };
  });
  /* (19.65.0) as fórmulas saem antes da formatação ("_" e "*" de LaTeX não podem virar itálico e negrito) e voltam no fim */
  const inline = (s0) => {
    const prot = [];
    const s1 = String(s0).replace(MAT_TEX_INLINE, (m0, a, b, c) => {
      const corpo = a || b || c;
      if (c && !matTexTemCara(c)) return m0;
      prot.push('<span class="mt">' + matTexParaHtml(corpo) + "</span>");
      return "\u0002" + (prot.length - 1) + "\u0002";
    });
    return inlineFmt(s1).replace(/\u0002(\d+)\u0002/g, (m0, k) => prot[Number(k)]);
  };
  const inlineFmt = (s) => s
    .replace(/\*\*([^*\n]{1,200})\*\*/g, "<b>$1</b>")
    /* (19.109.0) o itálico com "_" também vale encostado numa marca ("==!_assim_==", que é como a marca o envolve) */
    .replace(/(^|[\s(]|==[!?\u00a7*~@]?)_([^_\n]{1,200})_(?=[\s).,;:!?]|==|$)/g, "$1<i>$2</i>")
    /* O miolo aceita QUALQUER tamanho e aceita "=" solto — só não aceita
     * "==", que é o fecho. Antes o limite era 300 caracteres e o miolo
     * proibia "=": um trecho grande marcado aparecia com os "==" literais
     * na tela, como se a marca não tivesse pegado. */
    /* o TIPO vai junto no HTML: sem ele, clicar numa marca para tirá-la
       obrigaria a adivinhar a cor pela classe CSS — e classe é aparência,
       não dado. */
    .replace(/==!((?:[^=\n]|=(?!=))+)==/g, '<mark class="m-imp" data-marca="importante">$1</mark>')
    .replace(/==\?((?:[^=\n]|=(?!=))+)==/g, '<mark class="m-duv" data-marca="duvida">$1</mark>')
    .replace(/==§((?:[^=\n]|=(?!=))+)==/g, '<mark class="m-lei" data-marca="lei">$1</mark>')
    .replace(/==\*(?!\*)((?:[^=\n]|=(?!=))+)==/g, '<mark class="m-prova" data-marca="prova">$1</mark>')
    .replace(/==~((?:[^=\n]|=(?!=))+)==/g, '<mark class="m-peg" data-marca="pegadinha">$1</mark>')
    .replace(/==@((?:[^=\n]|=(?!=))+)==/g, '<mark class="m-nota" data-marca="nota">$1</mark>')
    .replace(/==((?:[^=\n]|=(?!=))+)==/g, '<mark data-marca="destaque">$1</mark>')
    /* (19.66.0) *itálico* com um asterisco de cada lado (como o Gemini escreve): depois do negrito e das marcas */
    .replace(MAT_ITALICO_AST, "$1<i>$2</i>");
  /* uma só, fora do laço: era recriada a cada linha, e o cartão de questão
   * precisa dela ANTES do ponto onde estava declarada */
  let emDica = false, emDicaJust = false;
  const fecharLista = () => { if (emLista) { saida.push("</ul>"); emLista = false; } };
  /* (19.127.0) a tabela aberta: { alin: alinhamento por coluna, cab: as próximas linhas são cabeçalho? } */
  let tab = null;
  const fecharTabela = () => { if (tab) { saida.push("</tbody></table></div>"); tab = null; } };
  const ehLinhaTab = (k) => !porLinha[k] && MAT_TAB_LINHA.test(String(linhas[k] || "").trim());
  linhas.forEach((l, kLinha) => {
    if (tab && !ehLinhaTab(kLinha)) fecharTabela();
    if (ehLinhaTab(kLinha) && (tab || ehLinhaTab(kLinha + 1))) {
      const sT = l.trim();
      if (!tab) {
        fecharLista();
        emDica = false;
        /* o separador pode vir na 2ª linha (o comum) — e é ele quem diz o alinhamento e que a 1ª é cabeçalho */
        let kSep = -1;
        for (let k = kLinha; ehLinhaTab(k) && kSep < 0; k++) if (matTabEhSeparador(linhas[k])) kSep = k;
        tab = { alin: kSep >= 0 ? matTabAlinhamentos(linhas[kSep]) : [], sep: kSep };
        saida.push('<div class="mat-tab-cx"><table class="mat-tab"><tbody>');
      }
      if (matTabEhSeparador(sT)) return;
      const cab = tab.sep >= 0 && kLinha < tab.sep;
      const tag = cab ? "th" : "td";
      saida.push("<tr" + dl(kLinha) + ">" + matTabCelulas(sT).map((c, k) => {
        const a = tab.alin[k];
        return "<" + tag + (a ? ' class="mat-tab-' + a + '"' : "") + ">" + inline(c) + "</" + tag + ">";
      }).join("") + "</tr>");
      return;
    }
    /* linha dentro de um bloco de questão: quem desenha é o cartão */
    const alvoQ = porLinha[kLinha];
    if (alvoQ) {
      if (alvoQ.pula) return;
      fecharLista();
      saida.push(matProvaCartao(alvoQ.b, alvoQ.i,
        (prova && prova.respostas && prova.respostas[alvoQ.i]) || "").replace(/^<(\w+)/, (m0) => m0 + dl(kLinha)));
      return;
    }
    const s = l.trim();
    if (!/^&gt;~?\s?/.test(s) || /^&gt;&gt;/.test(s)) emDica = false;
    /* Títulos de 1 a 6 "#". Antes só "#" e "##" eram reconhecidos, e os
     * resumos do NotebookLM usam "###" e "####" o tempo todo — eles
     * apareciam LITERAIS na leitura, com os quatro jogos da velha na tela.
     * Do terceiro nível em diante todos viram h4: mais que dois tamanhos
     * de título num resumo não ajuda ninguém a ler. */
    const tit = s.match(/^(#{1,6})\s+/);
    if (tit) {
      fecharLista();
      const nivel = tit[1].length === 1 ? "h3" : "h4";
      saida.push("<" + nivel + dl(kLinha) + ">" + inline(s.slice(tit[0].length)) + "</" + nivel + ">");
      return;
    }
    if (/^[-*]\s+/.test(s)) {
      if (!emLista) { saida.push("<ul>"); emLista = true; }
      saida.push("<li" + dl(kLinha) + ">" + inline(s.replace(/^[-*]\s+/, "")) + "</li>");
      return;
    }
    /* lista numerada: chega em toda colagem de fora e virava parágrafo solto,
     * perdendo a ordem — que num resumo de etapas é a informação principal */
    if (/^\d+[.)]\s+/.test(s)) {
      fecharLista();
      saida.push("<div class='mat-num'" + dl(kLinha) + "><b>" + s.match(/^\d+/)[0] + ".</b> "
        + inline(s.replace(/^\d+[.)]\s+/, "")) + "</div>");
      return;
    }
    if (s === "\u0001MARCADOR\u0001") {
      fecharLista();
      saida.push('<div class="mat-marcador" data-rot="' + matEscapar(t("mat_marcador_rot")) + '"></div>');
      return;
    }
    /* "> " é DICA: acréscimo seu ao material, com marca visível. */
    /* o texto já passou por matEscapar, então ">" chega como "&gt;" —
     * testar o caractere cru aqui nunca casaria */
    /* "?> " é enunciado de questão e ">> " é o gabarito dela. Precisam ser
     * testados ANTES da dica, senão "&gt;&gt;" cai na regra do "&gt;". */
    if (/^\?&gt;\s?/.test(s)) {
      fecharLista();
      saida.push('<div class="mat-quest"' + dl(kLinha) + '>' + inline(s.replace(/^\?&gt;\s?/, "")) + "</div>");
      return;
    }
    if (/^&gt;&gt;\s?/.test(s)) {
      fecharLista();
      /* gabarito FECHADO por padrão: resposta à vista ao lado da pergunta
       * não deixa você testar a si mesmo, que é o motivo de ter questão. */
      saida.push('<details class="mat-gab"' + dl(kLinha) + '><summary>' + t("mat_gabarito")
        + '</summary><div>' + inline(s.replace(/^&gt;&gt;\s?/, "")) + "</div></details>");
      return;
    }
    if (/^&gt;~?\s?/.test(s)) {
      /* DICA DE VÁRIAS LINHAS É UM BLOCO SÓ.
       * Cada linha virava o seu próprio quadrinho "DICA", e uma explicação
       * de três parágrafos aparecia como três dicas empilhadas. */
      const just = /^&gt;~/.test(s);
      const corpo = inline(s.replace(/^&gt;~?\s?/, ""));
      if (emDica && emDicaJust === just) {
        saida[saida.length - 1] = saida[saida.length - 1]
          .replace(/<\/div><\/details>$/, "") + "<br>" + corpo + "</div></details>";
        return;
      }
      fecharLista();
      emDica = true; emDicaJust = just;
      saida.push('<details class="mat-dica' + (just ? " mat-dica-just" : "") + '"' + dl(kLinha)
        + (matDicasAbertas ? " open" : "")
        + '><summary>' + t("mat_dica_rot") + '</summary><div>'
        + corpo + "</div></details>");
      return;
    }
    if (/^-{3,}$/.test(s)) { fecharLista(); saida.push("<hr" + dl(kLinha) + ">"); return; }
    /* (19.65.0) "$$ … $$" sozinha na linha: a fórmula em destaque, centralizada */
    const blocoTex = matTexBloco(s);
    if (blocoTex) { fecharLista(); saida.push(blocoTex.replace(/^<div/, "<div" + dl(kLinha))); return; }
    if (!s) { fecharLista(); return; }
    fecharLista();
    /* opc.classeDaLinha: uma classe para o parágrafo (a lei esmaece o dispositivo que consta como revogado) */
    const cl = opc && opc.classeDaLinha ? opc.classeDaLinha(s) : "";
    saida.push("<p" + (cl ? ' class="' + cl + '"' : "") + dl(kLinha) + ">" + inline(s) + "</p>");
  });
  if (emLista) saida.push("</ul>");
  fecharTabela();
  return saida.join("\n");
}

/* =====================================================================
 * T2 — O RESUMO DE CADA RAMO É UMA SEÇÃO DO MESMO TEXTO
 *
 * Título canônico "## Ramo — <nome>" (aceita # a ######, "Ramo:", "Ramo -", "Ramo –", maiúsculas e acentos). O que vem
 * antes do primeiro título de ramo é o "resumo geral". A seção vai do seu título até o PRÓXIMO título de ramo — os
 * subtítulos dentro dela são dela. Uma seção cujo nome não casa com nenhum ramo do tópico continua existindo (semRamo):
 * nunca se perde texto. Tudo o que lê o resumo (marcas, dúvidas, busca, cartões, NotebookLM) continua lendo o texto
 * inteiro; ler/editar "só o ramo" é recortar e devolver a seção.
 * ===================================================================== */
const MAT_RAMO_TIT_RE = /^(#{1,6})[ \t]*ramo[ \t]*[—–:-][ \t]*(.+?)[ \t]*#*[ \t]*$/i;
function matIdDeNome(nome) {
  if (typeof edRamoId === "function") return edRamoId(nome);
  return String(nome || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}
function matSecoesDeRamo(texto, ramos) {
  const s = String(texto || "");
  const rs = ramos || [];
  const secoes = [];
  let pos = 0;
  const linhas = s.split("\n");
  linhas.forEach((ln, k) => {
    const m = ln.match(MAT_RAMO_TIT_RE);
    if (m) {
      const nomeTit = m[2].trim();
      const idTit = matIdDeNome(nomeTit);
      const r = rs.find((x) => x.id === idTit || matIdDeNome(x.nome) === idTit);
      secoes.push({ id: r ? r.id : idTit, nome: r ? r.nome : nomeTit, semRamo: !r, ini: pos,
        corpoIni: pos + ln.length + (k < linhas.length - 1 ? 1 : 0) });
    }
    pos += ln.length + 1;
  });
  secoes.forEach((x, k) => {
    x.fim = k + 1 < secoes.length ? secoes[k + 1].ini : s.length;
    x.corpo = s.slice(x.corpoIni, x.fim).replace(/\s+$/, "");
  });
  const fimGeral = secoes.length ? secoes[0].ini : s.length;
  return { geral: { ini: 0, fim: fimGeral, corpo: s.slice(0, fimGeral).replace(/\s+$/, "") }, secoes };
}
/* o texto de um escopo: "" = geral; um id = o corpo da seção (null se o ramo ainda não tem seção) */
function matTextoDaSecao(texto, id, ramos) {
  const sc = matSecoesDeRamo(texto, ramos);
  if (!id) return sc.geral.corpo;
  const x = sc.secoes.find((y) => y.id === id);
  return x ? x.corpo : null;
}
/* troca SÓ um pedaço e devolve o texto inteiro: o geral (id ""), a seção existente do ramo, ou acrescenta a seção no fim */
function matTrocarSecao(texto, id, corpo, nome, ramos) {
  const s = String(texto || "");
  const novo = String(corpo || "").replace(/\s+$/, "");
  const sc = matSecoesDeRamo(s, ramos);
  if (!id) {
    const resto = s.slice(sc.geral.fim);
    return novo + (resto ? (novo ? "\n\n" : "") + resto : "");
  }
  const x = sc.secoes.find((y) => y.id === id);
  if (x) {
    const depois = s.slice(x.fim);
    return s.slice(0, x.corpoIni) + novo + (depois ? "\n\n" + depois : "");
  }
  if (!novo) return s;
  const base = s.replace(/\s+$/, "");
  return base + (base ? "\n\n" : "") + "## Ramo — " + (nome || id) + "\n" + novo;
}

/* Aplica a marca em volta da seleção. Se nada estiver selecionado, insere as
 * marcas e deixa o cursor no meio — quem clicou em "negrito" quer digitar em
 * negrito, não receber "****" e ter de se virar. */
/* a caixa em que se escreve AGORA: o texto inteiro ou, no escopo de um ramo, só a seção (que devolve o texto inteiro a
 * cada mudança — matTexto continua sendo a verdade que se grava) */
function matTA() {
  const sec = $("matTextoSecao");
  return sec && !sec.hidden ? sec : $("matTexto");
}
/* =====================================================================
 * A BARRA DE EDIÇÃO (v18.30.0)
 *
 * Os botões mexiam em ta.value inteiro: o Ctrl+Z não desfazia nada, e apertar
 * de novo acumulava marcas ("****texto****", "## ## título", "- - item"). Agora:
 *  · toda troca passa por matTrocarTrecho, que usa a inserção do próprio
 *    navegador (entra no desfazer) e só cai no ta.value se ela não existir;
 *  · N, I e as marcas LIGAM E DESLIGAM; a marca de outra cor é TROCADA;
 *  · H anda os níveis (## → ### → sem título); a lista vale para todas as
 *    linhas selecionadas e também desliga.
 * ===================================================================== */
function matTrocarTrecho(ta, a, b, novo, s0, s1) {
  if (ta.focus) ta.focus();
  let feito = false;
  try {
    if (typeof document !== "undefined" && typeof document.execCommand === "function" && ta.setSelectionRange) {
      ta.setSelectionRange(a, b);
      feito = document.execCommand("insertText", false, novo) && ta.value.slice(a, a + novo.length) === novo;
    }
  } catch (e) { feito = false; }
  if (!feito) ta.value = ta.value.slice(0, a) + novo + ta.value.slice(b);
  try {
    if (ta.setSelectionRange) ta.setSelectionRange(s0, s1);
    else { ta.selectionStart = s0; ta.selectionEnd = s1; }
  } catch (e) {}
  matSujo = true;
  matSecaoSincronizar();
}

/* Aplica a marca em volta da seleção. Se nada estiver selecionado, insere as
 * marcas e deixa o cursor no meio — quem clicou em "negrito" quer digitar em
 * negrito, não receber "****" e ter de se virar. Já marcado: tira. */
function matEnvolver(ini, fim) {
  const ta = matTA();
  const f = fim === undefined ? ini : fim;
  const v = ta.value;
  const a = ta.selectionStart || 0, b = ta.selectionEnd || 0;
  const sel = v.slice(a, b);
  /* as marcas DENTRO da seleção ("**texto**" selecionado inteiro) */
  if (sel.length >= ini.length + f.length && sel.startsWith(ini) && sel.endsWith(f)) {
    const miolo = sel.slice(ini.length, sel.length - f.length);
    matTrocarTrecho(ta, a, b, miolo, a, a + miolo.length);
    return;
  }
  /* as marcas EM VOLTA da seleção (selecionou só o texto de dentro) */
  if (a >= ini.length && v.slice(a - ini.length, a) === ini && v.slice(b, b + f.length) === f) {
    matTrocarTrecho(ta, a - ini.length, b + f.length, sel, a - ini.length, a - ini.length + sel.length);
    return;
  }
  const novo = ini + sel + f;
  const pos = sel ? a + novo.length : a + ini.length;
  matTrocarTrecho(ta, a, b, novo, sel ? a : pos, pos);
}

/* AS CINCO MARCAS NA EDIÇÃO (destaque, importante, dúvida, caiu na prova,
 * pegadinha). Trecho sem marca: marca. Com a MESMA marca: tira. Com OUTRA:
 * troca a cor, sem empilhar "==!==?…". */
const MAT_RE_MARCA_INTEIRA = /^==([!?§*~@]?)([\s\S]*)==$/;
function matMarcaEdicao(tipo) {
  const pre = MAT_MARCAS[tipo] || "==";
  const ta = matTA();
  const v = ta.value;
  const a = ta.selectionStart || 0, b = ta.selectionEnd || 0;
  const sel = v.slice(a, b);
  let m = sel.match(MAT_RE_MARCA_INTEIRA);
  let de = a, ate = b, miolo = m ? m[2] : null, atual = m ? "==" + m[1] : null;
  if (!m && sel) {
    /* selecionou só o texto de dentro: procura "==X" logo antes e "==" logo depois */
    const antes = v.slice(Math.max(0, a - 3), a).match(/==[!?§*~@]?$/);
    if (antes && v.slice(b, b + 2) === "==") { de = a - antes[0].length; ate = b + 2; miolo = sel; atual = antes[0]; }
  }
  if (miolo !== null) {
    const novo = atual === pre ? miolo : pre + miolo + "==";
    matTrocarTrecho(ta, de, ate, novo, de, de + novo.length);
    return;
  }
  matEnvolver(pre, "==");
}

/* a linha (ou as linhas) em que está a seleção: [início, fim) */
function matLinhasDaSelecao(ta) {
  const v = ta.value;
  const a = ta.selectionStart || 0, b = Math.max(a, ta.selectionEnd || 0);
  const ini = v.lastIndexOf("\n", a - 1) + 1;
  let fim = v.indexOf("\n", b > a && v[b - 1] === "\n" ? b - 1 : b);
  if (fim < 0) fim = v.length;
  return { ini, fim, a, b };
}

/* H: sem título → "## "; "## " → "### "; "### " ou mais → tira; "# " → "## " */
function matTituloAlternar() {
  const ta = matTA();
  const L = matLinhasDaSelecao(ta);
  const linha = ta.value.slice(L.ini, ta.value.indexOf("\n", L.ini) < 0 ? ta.value.length : ta.value.indexOf("\n", L.ini));
  const m = linha.match(/^(#{1,6})\s+/);
  const n = m ? m[1].length : 0;
  const novoPre = n === 0 ? "## " : n === 1 ? "## " : n === 2 ? "### " : "";
  const tira = m ? m[0].length : 0;
  const delta = novoPre.length - tira;
  matTrocarTrecho(ta, L.ini, L.ini + tira, novoPre, Math.max(L.ini, L.a + delta), Math.max(L.ini, L.b + delta));
}

/* lista: todas as linhas da seleção viram itens; se já são todas itens, deixam de ser */
function matListaAlternar() {
  const ta = matTA();
  const L = matLinhasDaSelecao(ta);
  const bloco = ta.value.slice(L.ini, L.fim);
  const linhas = bloco.split("\n");
  const cheias = linhas.filter((l) => l.trim());
  const todas = cheias.length > 0 && cheias.every((l) => /^\s*[-*]\s+/.test(l));
  const novo = linhas.map((l) => {
    if (!l.trim()) return l;
    return todas ? l.replace(/^(\s*)[-*]\s+/, "$1") : (/^\s*[-*]\s+/.test(l) ? l : "- " + l);
  }).join("\n");
  matTrocarTrecho(ta, L.ini, L.fim, novo, L.ini, L.ini + novo.length);
}

/* divisória: numa linha própria, ANTES da linha do cursor (separa o assunto que começa ali) */
function matPrefixo(marca) {
  const ta = matTA();
  const a = ta.selectionStart || 0;
  const ini = ta.value.lastIndexOf("\n", a - 1) + 1;
  matTrocarTrecho(ta, ini, ini, marca, a + marca.length, a + marca.length);
}

/* T3 — O ESCOPO DO EDITOR: "*" = tudo (o texto inteiro, como sempre), "" = só o resumo geral, ou o id de um ramo */
let matEscopo = "*";
function matEscopoAtual() { return matEscopo; }
function matRamosDoAtual() { return (matAtual && matAtual.ramos) || []; }
/* DE QUAL ESCOPO é o texto que está na caixa da seção (null = caixa vazia/escondida). A sincronização usa ESTE, e não o
 * escopo atual: ao trocar de ramo o escopo muda antes de a caixa ser recarregada, e devolver a caixa no escopo novo
 * gravaria o texto do ramo anterior no lugar do outro. */
let matSecaoDe = null;
/* a seção editada devolve o texto inteiro para matTexto (o que se grava) */
function matSecaoSincronizar() {
  const sec = $("matTextoSecao");
  if (!sec || sec.hidden || matSecaoDe === null || matSecaoDe === "*" || !matAtual) return;
  const id = matSecaoDe;
  const r = matRamosDoAtual().find((x) => x.id === id);
  const nome = r ? r.nome : ((matSecoesDeRamo($("matTexto").value, matRamosDoAtual()).secoes.find((x) => x.id === id) || {}).nome || id);
  $("matTexto").value = matTrocarSecao($("matTexto").value, id, sec.value, nome, matRamosDoAtual());
}
function matEscopoEscolher(id) {
  matSecaoSincronizar();
  matEscopo = id === undefined || id === null ? "*" : id;
  matTrocarModo(matModo);
}
function matPintarEscopo() {
  const bx = $("matEscopo");
  if (!bx) return;
  bx.innerHTML = "";
  const ramos = matRamosDoAtual();
  const sc = matSecoesDeRamo(($("matTexto") || {}).value || "", ramos);
  /* os ramos do tópico e, depois, as seções que não casam com nenhum ramo (nada fica escondido) */
  const opcs = [{ id: "*", nome: t("mat_esc_tudo"), tip: t("mat_esc_tudo_tip") }, { id: "", nome: t("mat_esc_geral"), tip: t("mat_esc_geral_tip") }]
    .concat(ramos.map((r) => ({ id: r.id, nome: r.nome, tip: t("mat_esc_ramo_tip", { r: r.nome }), tem: sc.secoes.some((x) => x.id === r.id) })))
    .concat(sc.secoes.filter((x) => x.semRamo).map((x) => ({ id: x.id, nome: x.nome, tip: t("mat_esc_semramo_tip", { r: x.nome }), tem: true })));
  bx.hidden = !ramos.length && !sc.secoes.length;
  if (bx.hidden) { matEscopo = "*"; return; }
  if (!opcs.some((o) => o.id === matEscopo)) matEscopo = "*";
  /* (19.86.0) O QUE JÁ FOI LIDO, NO PRÓPRIO CHIP: "✓" com tudo lido, "2/5" pela metade, nada quando não começou.
   * Antes era preciso abrir cada seção para saber se ela ainda precisava ser lida. */
  const lido = matEscopoLeitura(sc, ramos);
  opcs.forEach((o) => {
    const b = document.createElement("button");
    b.type = "button";
    const lt = lido[o.id];
    const est = !lt || !lt.total ? "" : lt.lidas === lt.total ? " mat-esc-lida" : lt.lidas ? " mat-esc-parcial" : " mat-esc-nao";
    b.className = "btn-min mat-ficha-esc mat-esc" + (o.tem === false ? " mat-esc-vazio" : "") + est;
    b.textContent = (est === " mat-esc-lida" ? "✓ " : "") + o.nome + (est === " mat-esc-parcial" ? " · " + lt.lidas + "/" + lt.total : "");
    b.title = o.tip + (o.tem === false ? " — " + t("mat_esc_sem_secao") : "")
      + (lt && lt.total ? " — " + t(lt.lidas === lt.total ? "mat_esc_lido_tudo" : "mat_esc_lido", { l: lt.lidas, n: lt.total }) : "");
    b.setAttribute("aria-pressed", o.id === matEscopo ? "true" : "false");
    b.onclick = () => matEscopoEscolher(o.id);
    bx.append(b);
  });
}
/* (19.86.0) quanto de cada escopo já foi lido: as seções (títulos) do texto do escopo, casadas com as marcas de leitura
 * do tópico pelo título e pelo conteúdo (a mesma regra do "lida / mudou" da leitura). { id: { lidas, total } } */
function matEscopoLeitura(sc, ramos) {
  const out = {};
  try {
    if (typeof rlsSecoes !== "function" || !matAtual) return out;
    const tudo = ($("matTexto") || {}).value || "";
    const marcas = rlsMarcasDe(matAtual.chave);
    const todas = rlsSecoes(tudo).filter((x) => !x.vazia);
    const linhaDe = (pos) => tudo.slice(0, pos).split("\n").length - 1;
    /* as seções de leitura (títulos) que caem dentro de [ini, fim) — a do próprio título do ramo inclusive */
    const conta = (ini, fimC) => {
      const a = linhaDe(ini), b = linhaDe(fimC);
      const ss = todas.filter((x) => x.l >= a && x.l < Math.max(b, a + 1));
      return { total: ss.length, lidas: ss.filter((x) => rlsEstado(marcas[x.k], x.h) === "lida").length };
    };
    out["*"] = { total: todas.length, lidas: todas.filter((x) => rlsEstado(marcas[x.k], x.h) === "lida").length };
    const s2 = sc || matSecoesDeRamo(tudo, ramos);
    out[""] = conta(s2.geral.ini, s2.geral.fim);
    (s2.secoes || []).forEach((x) => { out[x.id] = conta(x.ini, x.fim); });
  } catch (e) {}
  return out;
}
/* o que a leitura mostra no escopo: tudo, o geral, ou a seção do ramo com o seu título */
function matTextoDoEscopo() {
  const tudo = ($("matTexto") || {}).value || "";
  if (matEscopo === "*") return tudo;
  const ramos = matRamosDoAtual();
  if (matEscopo === "") return matTextoDaSecao(tudo, "", ramos);
  const corpo = matTextoDaSecao(tudo, matEscopo, ramos);
  if (corpo === null) return null;
  const sc = matSecoesDeRamo(tudo, ramos).secoes.find((x) => x.id === matEscopo);
  return "## Ramo — " + (sc ? sc.nome : matEscopo) + "\n" + corpo;
}

/* =====================================================================
 * ONDE PAREI, EM CADA RAMO (v18.74.0)
 *
 * A leitura é UM painel só: trocar de ramo trocava o texto e deixava a
 * rolagem onde estava — o ramo novo abria no meio, no ponto em que o outro
 * tinha parado. Agora cada escopo (Tudo, Geral, cada ramo) de cada tópico
 * guarda o seu lugar; o que nunca foi aberto começa do início.
 *
 * O LUGAR É O PARÁGRAFO, não o pixel: a linha de origem (data-l) do
 * primeiro bloco visível e quanto dele já passou. Mudar a letra, a coluna
 * ou entrar na tela cheia muda a altura de tudo — o pixel guardado cairia
 * em outro parágrafo; a linha continua sendo a mesma.
 * ===================================================================== */
const MAT_ROL_CHAVE = "eac_mat_rolagem";
/* o que a leitura está mostrando agora ("chave|escopo"), para saber quando o escopo MUDOU */
let matRolMostrado = null;
let matRolUltimaGravacao = 0;
function matRolLer() {
  try { const o = JSON.parse(localStorage.getItem(MAT_ROL_CHAVE) || "{}"); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; }
}
function matRolEscopoChave(esc) { return esc === "*" || esc === undefined || esc === null ? "*" : esc === "" ? "_geral" : String(esc); }
function matRolDe(chave, esc) {
  const t0 = matRolLer()[chave];
  return (t0 && t0[matRolEscopoChave(esc)]) || null;
}
function matRolGuardar(chave, esc, pos) {
  if (!chave) return;
  const tudo = matRolLer();
  const k = matRolEscopoChave(esc);
  tudo[chave] = tudo[chave] || {};
  if (!pos) delete tudo[chave][k];
  else tudo[chave][k] = { l: pos.l === undefined ? null : pos.l, d: Math.max(0, Math.round(pos.d || 0)),
    f: Math.round(Math.min(1, Math.max(0, pos.f || 0)) * 1000) / 1000, em: new Date().toISOString() };
  try { localStorage.setItem(MAT_ROL_CHAVE, JSON.stringify(tudo)); } catch (e) {}
}
/* A MEDIDA DA TELA PODE ESTAR EM ESCALA (a janela com transform, o zoom da página): a distância lida em
 * getBoundingClientRect não é a da rolagem. Verificado no navegador: rolar 300 px movia o parágrafo 291 px na tela,
 * e voltar ao lugar errava 27 px. A razão entre a altura do layout e a da tela desfaz a escala. */
function matRolEscala(painel) {
  const h = painel.getBoundingClientRect ? painel.getBoundingClientRect().height : 0;
  return painel.offsetHeight && h ? painel.offsetHeight / h : 1;
}
/* MEDIR: o primeiro bloco com data-l que ainda aparece no alto do painel; sem blocos, só a fração */
function matRolMedir(painel) {
  if (!painel) return null;
  const alto = Math.max(0, (painel.scrollHeight || 0) - (painel.clientHeight || 0));
  const f = alto ? Math.min(1, (painel.scrollTop || 0) / alto) : 0;
  let l = null, d = 0;
  if ((painel.scrollTop || 0) > 0 && painel.querySelectorAll && painel.getBoundingClientRect) {
    const topo = painel.getBoundingClientRect().top;
    const blocos = painel.querySelectorAll("[data-l]");
    for (let i = 0; i < blocos.length; i++) {
      const r = blocos[i].getBoundingClientRect();
      if (r.bottom > topo + 1) { l = Number(blocos[i].getAttribute("data-l")); d = Math.max(0, (topo - r.top) * matRolEscala(painel)); break; }
    }
  }
  return { l, d, f };
}
/* VOLTAR: ao bloco guardado (e ao ponto dentro dele); sem bloco, pela fração; sem nada guardado, ao início */
function matRolAplicar(painel, pos) {
  if (!painel) return;
  if (!pos || (!pos.f && (pos.l === null || pos.l === undefined))) { painel.scrollTop = 0; return; }
  let el = null;
  if (pos.l !== null && pos.l !== undefined && painel.querySelector) {
    el = painel.querySelector('[data-l="' + pos.l + '"]');
    /* a linha sumiu (o texto foi editado): o primeiro bloco depois dela */
    if (!el && painel.querySelectorAll) {
      const bl = painel.querySelectorAll("[data-l]");
      for (let i = 0; i < bl.length && !el; i++) if (Number(bl[i].getAttribute("data-l")) > pos.l) el = bl[i];
    }
  }
  if (el && el.getBoundingClientRect && painel.getBoundingClientRect) {
    painel.scrollTop = 0;
    painel.scrollTop = Math.max(0, (el.getBoundingClientRect().top - painel.getBoundingClientRect().top) * matRolEscala(painel) + (pos.d || 0));
    return;
  }
  const alto = Math.max(0, (painel.scrollHeight || 0) - (painel.clientHeight || 0));
  painel.scrollTop = Math.round((pos.f || 0) * alto);
}
/* a leitura está mesmo à vista? (escondida ou com a janela fechada a rolagem lê 0 — guardar isso apagaria o lugar) */
function matRolVisivel() {
  const p = $("matLeitura"), d = $("dlgMaterial");
  return !!(p && d && d.open && !p.hidden && matModo === "ler");
}
/* guarda o lugar do que ESTÁ na tela (matRolMostrado), antes de trocar o texto */
function matRolSalvarAtual() {
  if (!matRolMostrado || !matRolVisivel()) return false;
  const i = matRolMostrado.lastIndexOf("|");
  matRolGuardar(matRolMostrado.slice(0, i), matRolMostrado.slice(i + 1), matRolMedir($("matLeitura")));
  return true;
}
/* depois de desenhar: se o escopo mudou, vai ao lugar dele (ou ao início) */
function matRolDepoisDeDesenhar() {
  if (!matAtual) return;
  const k = matAtual.chave + "|" + matRolEscopoChave(matEscopo);
  if (k === matRolMostrado) return;
  matRolMostrado = k;
  matRolAplicar($("matLeitura"), matRolDe(matAtual.chave, matEscopo));
}
/* MUDAR A LETRA, A COLUNA OU A JANELA mexe na altura de tudo: o mesmo parágrafo continua no alto (a tela cheia
 * cresce depois de pedida — por isso volta-se ao lugar de novo um instante depois) */
function matRolManter(fn) {
  const p = $("matLeitura");
  const pos = matRolVisivel() ? matRolMedir(p) : null;
  const r = fn();
  if (pos && (pos.l !== null || pos.f)) {
    const voltar = () => { try { if (matRolVisivel()) matRolAplicar($("matLeitura"), pos); } catch (e) {} };
    voltar();
    setTimeout(voltar, 250);
  }
  return r;
}
/* ao rolar: grava de vez em quando (fechar pelo Esc ou pela aba não passa por matFechar) */
function matRolAoRolar() {
  const agora = Date.now();
  if (agora - matRolUltimaGravacao < 400) return;
  matRolUltimaGravacao = agora;
  matRolSalvarAtual();
}

/* =====================================================================
 * A TELA
 * ===================================================================== */

let matModo = "editar";       /* editar | ler */
let matFonte = 15;            /* px do modo leitura */
let matAmpliado = false;
/* A LETRA ANDA EM DEGRAUS QUE SE VEEM. De 1 em 1 px (15 → 16) o clique quase não mudava nada e parecia
 * defeito; e "15px" não diz nada a quem lê. Agora cada clique é ~10% e o número é relativo ao padrão (100%). */
const MAT_FONTES = [12, 13, 14, 15, 17, 19, 21, 24, 28];
const MAT_FONTE_PADRAO = 15;
/* A COLUNA DA TELA CHEIA: numa tela de 1920 px a linha corrida de ponta a ponta tem 200 caracteres e o olho se
 * perde ao voltar para a esquerda (o mesmo motivo da coluna da lei seca). O excedente vira margem. */
const MAT_COLUNAS = { estreita: "62ch", media: "78ch", larga: "100%" };
let matColuna = "media";

function matAbrirEditor(item, comoLer, opc) {
  const o = opc || {};
  try { if (item && item.disciplina && item.nome) matLembrarRecente("resumo", item.disciplina, item.nome); } catch (e) {}
  /* JÁ ABERTO NESTE MESMO TÓPICO: não recarrega.
   * Recarregar do registro descartaria, em silêncio, as marcas que ainda
   * não foram salvas — e era o que "abrir onde está" fazia quando o resumo
   * já estava na tela. Aqui basta trazer a janela para a frente. */
  /* a chave que a tela achou (matChaveViva tolera acento e caixa): recalcular com matChave abria vazio um resumo que existe */
  const alvoChave = item.chave || (typeof matChaveViva === "function" ? matChaveViva(item.disciplina, item.nome) : matChave(item.disciplina, item.nome));
  if (matEditorAberto(alvoChave)) {
    /* (v18.92.0) os ramos são lidos de novo mesmo com a janela já aberta: guardar a lista de antes fazia o resumo seguir
     * sem os ramos criados depois que ele foi aberto */
    matAtual.ramos = o.ramos || matRamosDaFonte(item.disciplina, item.nome);
    if (o.ramo !== undefined) matEscopo = o.ramo;
    matTrocarModo(comoLer || matModo);
    abrirModal("dlgMaterial");
    return;
  }
  /* abre limpo: rascunho pendente é do material anterior — e a caixa da seção também (senão a seção do tópico anterior
   * seria devolvida ao texto deste na primeira troca de modo) */
  if ($("matTextoSecao")) { $("matTextoSecao").hidden = true; $("matTextoSecao").value = ""; }
  matSecaoDe = null;
  matSujo = false;
  matSelGuardada = "";
  /* (a leitura guarda o seu lugar ao ser trocada — mas aqui a janela vinha fechada: o que está nela não é o que se vê) */
  try { matRolSalvarAtual(); } catch (e) {}
  matRolMostrado = null;
  matAtual = { chave: alvoChave,
               disciplina: item.disciplina, topico: item.nome };
  /* os ramos do tópico: de quem abriu (a ficha) ou do edital aberto */
  let ramosAb = o.ramos;
  if (!ramosAb) ramosAb = matRamosDaFonte(item.disciplina, item.nome);
  matAtual.ramos = ramosAb || [];
  matEscopo = o.ramo !== undefined && o.ramo !== null ? o.ramo : "*";
  $("matTitulo").textContent = item.nome;
  matPintarSub();
  /* "r" VOLTOU A SER LIDO AQUI, e não herdado do trecho de cima.
   *
   * Ao mover a montagem do subtítulo para matPintarSub, o "const r"
   * que a alimentava saiu junto — e esta linha continuou usando "r",
   * que passou a não existir. Toda abertura de material estourava com
   * "r is not defined", e o teste pegou na primeira execução.
   *
   * É a armadilha de sempre ao extrair função: a variável que ela
   * levou consigo ainda tinha um segundo leitor logo abaixo. */
  const r = matObter(matAtual.chave);
  $("matTexto").value = (r && r.texto) || "";
  try {
    matFonte = matFonteDegrau(Number(localStorage.getItem("eac_mat_fonte")) || MAT_FONTE_PADRAO);
    matAmpliado = localStorage.getItem("eac_mat_amplo") === "1";
    const col = localStorage.getItem("eac_mat_coluna");
    if (col && MAT_COLUNAS[col]) matColuna = col;
  } catch (e) {}
  /* material que já existe abre para LER; material novo abre para escrever.
   * Quem clica num tópico que já tem resumo quer relê-lo, não editá-lo. */
  /* "existe" = tem TEXTO de resumo: um registro só com cartões abria em leitura, numa página vazia */
  const temTexto = !!(r && String(r.texto || "").trim());
  matTrocarModo(comoLer === "editar" ? "editar" : (comoLer ? "ler" : (temTexto ? "ler" : "editar")));
  abrirModal("dlgMaterial");
  if (matModo === "editar") $("matTexto").focus();
}

/* =====================================================================
 * O SUBTÍTULO TEM DE ACOMPANHAR O QUE FOI SALVO
 *
 * O DEFEITO: ele era escrito UMA vez, ao abrir o material, e nunca mais.
 * Quem abria um tópico em branco via "ainda sem material" — correto — e
 * continuava vendo "ainda sem material" depois de escrever e salvar
 * doze mil caracteres, com o botão ao lado dizendo "criar questões do
 * resumo inteiro (12837 caracteres)". Duas frases sobre a mesma coisa,
 * na mesma tela, uma delas mentindo.
 *
 * Nada estava perdido: o resumo estava salvo, e a contradição era só de
 * exibição. Mas é a espécie de contradição que faz duvidar do resto —
 * quem lê "sem material" ao lado de "12837 caracteres" não sabe mais em
 * qual dos dois acreditar, e o correto é o que parece menos oficial.
 * ===================================================================== */
function matPintarSub() {
  if (!matAtual || !$("matSub")) return;
  const r = matObter(matAtual.chave);
  const temTexto = !!(r && String(r.texto || "").trim());
  $("matSub").textContent = matAtual.disciplina
    + (temTexto
        ? " · " + t("mat_tocado", { d: new Date(r.tocado).toLocaleDateString() })
        : " · " + t("mat_novo"))
    + (r && r.concurso ? " · " + r.concurso : "");
}

function matTrocarModo(modo) {
  /* o lugar do que está na tela, ANTES de esconder o painel ou trocar o texto (escondido, ele lê 0) */
  try { matRolSalvarAtual(); } catch (e) {}
  /* só existem dois modos. Qualquer outra coisa (um true vindo de quem
   * confundiu "comoLer" com booleano) virava um modo inexistente: nem lia
   * nem editava, e o painel de leitura ficava escondido e vazio sem erro. */
  /* o que se escreveu na seção volta ao texto inteiro ANTES de trocar de modo ou de escopo */
  matSecaoSincronizar();
  matModo = modo === "ler" || modo === true ? "ler" : "editar";
  const lendo = matModo === "ler";
  matPintarEscopo();
  const escopado = matEscopo !== "*";
  $("matTexto").hidden = lendo || escopado;
  const sec = $("matTextoSecao");
  if (sec) {
    sec.hidden = lendo || !escopado;
    if (sec.hidden) matSecaoDe = null;
    if (!sec.hidden) {
      const r = matRamosDoAtual().find((x) => x.id === matEscopo);
      const nomeR = r ? r.nome : (matSecoesDeRamo($("matTexto").value, matRamosDoAtual()).secoes.find((x) => x.id === matEscopo) || {}).nome || matEscopo;
      sec.value = matTextoDaSecao($("matTexto").value, matEscopo, matRamosDoAtual()) || "";
      matSecaoDe = matEscopo;
      sec.placeholder = matEscopo === "" ? t("mat_secao_ph_geral") : t("mat_secao_ph", { r: nomeR });
    }
  }
  $("matBarra").hidden = lendo;
  $("matLeitura").hidden = !lendo;
  if ($("dlgMaterial").classList) $("dlgMaterial").classList.toggle("mat-lendo", lendo);
  $("matCtrlLeitura").hidden = !lendo;
  if ($("btnMatSalvar")) $("btnMatSalvar").hidden = false;   /* serve nos dois modos */
  /* NA TELA CHEIA, quem manda no que aparece é matCheiaAplicar. Trocar de ramo (escopo) passava por aqui e
   * devolvia a barra normal — "Marcar trecho… Ampliar · tela cheia" — por cima da barra da tela cheia. */
  if (matCheia) matCheiaAplicar();
  $("btnMatLerReg").hidden = !lendo;
  $("btnMatModo").textContent = t(lendo ? "mat_modo_editar" : "mat_modo_ler");
  /* o mesmo comando no topo: com resumo grande, ir até o rodapé para
   * alternar entre ler e editar é o gesto mais repetido da tela */
  if ($("btnMatModoTopo"))
    $("btnMatModoTopo").textContent = t(lendo ? "mat_modo_editar" : "mat_modo_ler");
  matPintarMarcador();
  matPintarLei();
  matPintarDuvidas();
  matPintarContadores();
  matPintarConserto();
  matPintarProvaBotao();
  matPintarDicasLista();
  /* quantas questões existem para ESTE tópico */
  if (typeof qsUiPintarBotaoResumo === "function") {
    try { qsUiPintarBotaoResumo(); } catch (e) {}
  }
  /* o botão de dicas só faz sentido se este resumo TEM dica incorporada */
  if ($("btnMatDicas")) {
    $("btnMatDicas").hidden = !/^&gt;\s|^>\s/m.test($("matTexto").value || "");
    matPintarDicasBotao();
  }
  $("dlgMaterial").classList.toggle("mat-amplo", matAmpliado);
  matPintarJanela();
  if (lendo) {
    const provaOn = matAtual && matProvaEstaLigada(matAtual.chave);
    const prova = provaOn
      ? { blocos: matProvaBlocos(matAtual.chave),
          respostas: matProvaResp[matAtual.chave] || {} }
      : null;
    /* no escopo de um ramo, a leitura mostra SÓ a seção dele (o modo prova vale no texto inteiro) */
    const txtEsc = matTextoDoEscopo();
    /* o parágrafo em edição (resumo-paragrafo.js) mora dentro da leitura: redesenhar a leva junto */
    if (typeof rpaEd !== "undefined" && rpaEd) rpaEd = null;
    $("matLeitura").innerHTML = (txtEsc === null ? "" : matParaHtml(txtEsc, matEscopo === "*" ? prova : null, { comLinhas: true }))
      || "<p class='nota'>" + t(txtEsc === null ? "mat_secao_vazia" : "mat_vazio_leitura") + "</p>";
    /* as citações de lei viram links DEPOIS do desenho: as marcas já estão no lugar */
    try { matCitacoesLigar($("matLeitura")); } catch (e) {}
    /* (v19.11.0) ○/✓ ao lado de cada título e a faixa "seções lidas" (resumo-lidas.js) */
    try { if (typeof rlsPintar === "function") rlsPintar($("matLeitura")); } catch (e) {}
    try { matPintarJurLote(); } catch (e) {}
    try { matRolDepoisDeDesenhar(); } catch (e) {}
  } else matRolMostrado = null;
  try { matSoGrifosAplicar(lendo); } catch (e) {}
  /* (19.174.0) o mapa do resumo (mapa-mental.js): o botão e, ligado, o mapa no lugar da leitura */
  try { if (typeof matMapaAplicar === "function") matMapaAplicar(lendo); } catch (e) {}
  matPintarFonte();
}

/* =====================================================================
 * (19.172.0) LER SÓ OS MEUS GRIFOS
 *
 * A releitura dos grifos é o carro-chefe da revisão rápida (24 h, 7 dias, 30 dias, véspera): o resumo inteiro em
 * poucos minutos, só o que você mesmo achou que importava. O leitor esconde os blocos sem marca (parágrafo, item de
 * lista, linha de tabela) e esmaece o texto em volta das marcas que ficam; os títulos ficam, para saber onde se está.
 * Nada muda no texto: é só desenho, e vale também na tela cheia. Sem grifo nenhum, o botão não aparece.
 * ===================================================================== */
let matSoGrifos = false;
const MAT_SG_BLOCOS = "p, li, tr, blockquote, dd, dt, pre";
function matSoGrifosConta() {
  const b = $("matLeitura");
  return b && b.querySelectorAll ? b.querySelectorAll("mark").length : 0;
}
function matSoGrifosAplicar(lendo) {
  const box = $("matLeitura");
  if (!box) return 0;
  const n = lendo === false ? 0 : matSoGrifosConta();
  const on = matSoGrifos && n > 0;
  if (box.classList) box.classList.toggle("mat-so-grifos", on);
  Array.from(box.querySelectorAll ? box.querySelectorAll(MAT_SG_BLOCOS) : []).forEach((el) => {
    /* a linha de cabeçalho da tabela fica: sem ela a linha grifada perde o nome das colunas */
    const fora = on && !el.querySelector("mark") && !el.querySelector("th");
    if (el.classList) el.classList.toggle("mat-sg-fora", fora);
  });
  [["btnMatSoGrifos", "mat_sg"], ["btnMatCheiaSoGrifos", "mat_sg"]].forEach(([id, k]) => {
    const b = $(id);
    if (!b) return;
    b.hidden = !n;
    b.textContent = t(on ? "mat_sg_on" : k, { n });
    b.setAttribute("aria-pressed", on ? "true" : "false");
    if (b.classList) b.classList.toggle("on", on);
  });
  return n;
}
function matSoGrifosAlternar(sim) {
  matSoGrifos = sim === undefined ? !matSoGrifos : !!sim;
  matSoGrifosAplicar(!!($("matLeitura") && !$("matLeitura").hidden));
  try { matReg("ler", matSoGrifos ? "só os grifos" : "texto inteiro", matAtual ? matAtual.chave : ""); } catch (e) {}
  return matSoGrifos;
}

/* =====================================================================
 * AS CITAÇÕES DE LEI DO RESUMO VIRAM LINKS
 *
 * "(art. 113, § 1º, do CTN)" no resumo era texto morto: o mesmo motor que
 * liga o comentário da questão à lei (leiCitacoesNoTexto + os vínculos
 * fixados pela pessoa, citVinculosAplicar) nunca tinha sido chamado aqui.
 *
 * SÓ NOS NÓS DE TEXTO, depois do matParaHtml: as marcas (destaque, dúvida…)
 * e o modo prova continuam como estavam; uma citação partida por uma marca
 * fica sem link. O TEXTO DO RESUMO NÃO MUDA — o link é só desenho.
 *
 * TOCAR ABRE UMA PRÉVIA do artigo por cima do resumo (ler o artigo não pode
 * custar o lugar na leitura); "abrir a lei inteira" leva à lei no dispositivo
 * citado e, ao fechar, o resumo volta. Citação que não sabe a lei pergunta,
 * pelo mesmo menu das questões (as leis do tópico primeiro).
 * ===================================================================== */
/* DE ONDE VEIO A CITAÇÃO (v18.27.0): o resumo aberto, ou um cartão (estudo e
 * Biblioteca de cartões). base = {disciplina, topico, chave?, aoVoltar, onde:
 * "resumo"|"cartao"}. Sem tópico (cartão da bancada) a citação ainda abre pela
 * lei que nomeia. */
function citCtxDe(base) {
  const b = base || {};
  let lista = [], doTopico = [];
  try {
    lista = typeof leisLista === "function" ? leisLista() : [];
    if (typeof leisDoTopico === "function") {
      if (b.disciplina && b.topico) doTopico = leisDoTopico(matChave(b.disciplina, b.topico));
      if (!doTopico.length && b.chave) doTopico = leisDoTopico(b.chave);
    }
    /* (19.159.0) sem lei do tópico: as leis que o próprio texto nomeia (a discursiva que só fala do CTN) */
    if (!doTopico.length && typeof b.leisDoTexto === "function") doTopico = b.leisDoTexto() || [];
  } catch (e) {}
  return Object.assign({}, b, { disciplina: b.disciplina || "", topico: b.topico || "", lista, doTopico,
    onde: b.onde || "resumo", aoVoltar: b.aoVoltar || (() => {}) });
}

function matCitBase() {
  const a = matAtual || {};
  return {
    disciplina: a.disciplina || "", topico: a.topico || "", chave: a.chave || "", onde: "resumo",
    /* o texto inteiro do que se lê (o escopo), para achar os OUTROS julgados citados (v18.36.0) */
    textoTodo: () => { try { const x = matTextoDoEscopo(); return x === null ? "" : x; } catch (e) { return ""; } },
    /* na volta da lei: repinta a leitura (uma lei pode ter sido vinculada agora) */
    aoVoltar: () => {
      try { if ($("dlgMaterial") && $("dlgMaterial").open && matModo === "ler") matTrocarModo("ler"); } catch (e) {}
    },
  };
}

function matCitCtx() { return citCtxDe(matCitBase()); }

/* "⚖ criar os julgados citados (N)" no "⋯": só quando há citado sem julgado guardado (v18.36.0) */
function matPintarJurLote() {
  const b = $("btnMatJurLote");
  if (!b) return 0;
  let pend = [];
  try {
    if (matAtual && typeof jurCitPendentes === "function") {
      const base = matCitBase();
      pend = jurCitPendentes(base.textoTodo(), matChave(base.disciplina, base.topico));
    }
  } catch (e) { pend = []; }
  b.hidden = !pend.length;
  b.textContent = t("mat_jur_lote_btn", { n: pend.length });
  b._pend = pend;
  return pend.length;
}

function matCitacoesLigar(painel) {
  if (!matAtual) return 0;
  return citLigarEm(painel, matCitBase());
}

function citLigarEm(painel, base) {
  if (!painel || !painel.childNodes || !base) return 0;
  if (typeof leiCitacoesNoTexto !== "function" || typeof qsUiLeiAlvo !== "function") return 0;
  let temVinc = false;
  try { temVinc = typeof citVinculosLer === "function" && citVinculosLer().length > 0; } catch (e) {}
  let ctx = null, n = 0;
  /* a lei nomeada antes vale para a citação seguinte SEM lei, no mesmo bloco
   * (parágrafo, item de lista): os nós de texto vêm em ordem, um por um */
  let rotAntes = "", blocoAtual = null;
  const BLOCOS = /^(P|LI|H[1-6]|DIV|BLOCKQUOTE|TD|TH|DD|DT|SECTION|UL|OL)$/;
  const blocoDe = (no) => {
    let e = no.parentNode;
    while (e && e !== painel) {
      if (BLOCOS.test(String(e.tagName || "").toUpperCase())) return e;
      e = e.parentNode;
    }
    return painel;
  };
  /* o vínculo "só neste tópico" vale aqui; o de outro tópico, não */
  const chV = base.disciplina && base.topico ? matChave(base.disciplina, base.topico) : "";
  const citar = (no) => {
    const txt = String(no.textContent || "");
    const temJur = typeof jurTemCitacao === "function" && jurTemCitacao(txt);
    if (!temVinc && !temJur && !/\bart/i.test(txt)) return;
    let cits = [];
    try { cits = leiCitacoesNoTexto(txt); } catch (e) { cits = []; }
    try { if (temVinc) cits = citVinculosAplicar(txt, cits, chV); } catch (e) {}
    const bl = blocoDe(no);
    if (bl !== blocoAtual) { blocoAtual = bl; rotAntes = ""; }
    try { if (cits.length && typeof leiDeduzirRotulos === "function") rotAntes = leiDeduzirRotulos(txt, cits, rotAntes); } catch (e) {}
    /* os julgados citados (v18.33.0) e os ligados/desligados à mão (v18.34.0) */
    try { if ((temJur || temVinc) && typeof citJuntarJulgados === "function" && typeof jurCitLink === "function") cits = citJuntarJulgados(txt, cits, chV); } catch (e) {}
    if (!cits.length) return;
    const pai = no.parentNode;
    if (!pai || !pai.insertBefore) return;
    if (!ctx) ctx = citCtxDe(base);
    let pos = 0;
    cits.forEach((c) => {
      if (c.ini > pos) pai.insertBefore(document.createTextNode(txt.slice(pos, c.ini)), no);
      const lk = c._jur ? jurCitLink(c, ctx) : matCitLink(c, ctx);
      pai.insertBefore(lk, no);
      const nt = c._jur ? null : citNotaEl(lk);
      if (nt) pai.insertBefore(nt, no);
      pos = c.fim;
      n++;
    });
    if (pos < txt.length) pai.insertBefore(document.createTextNode(txt.slice(pos)), no);
    pai.removeChild(no);
  };
  /* (v18.53.0) primeiro, os vínculos que atravessam uma formatação (negrito, grifo): ver citLigarAtravessando */
  try {
    if (temVinc && typeof citLigarAtravessando === "function") {
      n += citLigarAtravessando(painel, chV, (c) => {
        if (!ctx) ctx = citCtxDe(base);
        return c._jur ? (typeof jurCitLink === "function" ? jurCitLink(c, ctx) : null) : matCitLink(c, ctx);
      });
    }
  } catch (e) {}
  const andar = (el) => {
    /* elemento-folha cujo texto não veio como nó filho (o simulador dos testes
     * guarda o textContent sem criar o nó; o navegador sempre cria): vira nó */
    if (el !== painel && !(el.childNodes || []).length && el.textContent && el.append) {
      const txt = String(el.textContent);
      el.textContent = "";
      el.append(document.createTextNode(txt));
    }
    Array.from(el.childNodes || []).forEach((no) => {
      if (no.nodeType === 3) citar(no);
      else if (no.nodeType === 1) {
        /* botão (modo prova, link já feito) e campo de texto não se mexem */
        const tag = String(no.tagName || "").toUpperCase();
        if (tag === "BUTTON" || tag === "TEXTAREA" || tag === "INPUT" || tag === "A") return;
        andar(no);
      }
    });
  };
  andar(painel);
  return n;
}

/* (v18.53.0) AS LEIS CHEGARAM DEPOIS DA LEITURA. A biblioteca de leis carrega em segundo plano (IndexedDB); o resumo
 * aberto antes disso desenhou os links sem lei nenhuma ("sem lei", cinza) — e o vínculo feito à mão parecia não ter
 * pegado. Quando as leis chegam, a leitura aberta é redesenhada uma vez, no mesmo ponto da rolagem. */
function citRepintarAposLeis() {
  if (!matAtual || matModo !== "ler" || !$("dlgMaterial") || !$("dlgMaterial").open) return false;
  const lt = $("matLeitura");
  if (!lt || !lt.querySelector || !lt.querySelector("button.qs-lei-link-sem")) return false;
  const rolagens = [];
  for (let e = lt; e; e = e.parentNode) if (typeof e.scrollTop === "number" && e.scrollTop) rolagens.push([e, e.scrollTop]);
  matTrocarModo("ler");
  rolagens.forEach(([e, y]) => { try { e.scrollTop = y; } catch (x) {} });
  try { reg("MATERIAL", "leitura redesenhada: as leis terminaram de carregar", matAtual); } catch (e) {}
  return true;
}

function matCitLink(c, ctx) {
  const b = document.createElement("button");
  b.type = "button";
  const alvo = qsUiLeiAlvo(c, ctx.lista, ctx.doTopico);
  const noCartao = ctx.onde === "cartao";
  const k = noCartao ? "car_lei_link_" : ctx.onde === "discursiva" ? "ds_lei_link_" : "mat_lei_link_";
  /* o estado aparece antes do toque: com lei (sublinhado) ou sem (tracejado, cinza) */
  b.className = "qs-lei-link " + (noCartao ? "car-lei-link" : "mat-lei-link") + (alvo.lei ? "" : " qs-lei-link-sem")
    + (alvo.deduzida ? " qs-lei-link-ded" : "") + (c.permanente ? " qs-lei-link-perm" : "");
  b.textContent = c.texto;
  const nota = alvo.lei && typeof leiNotaDe === "function" ? leiNotaDe(alvo.lei.id, c.num) : "";
  b.title = alvo.lei
    ? t(k + "ir", { l: alvo.lei.nome, a: c.numCru || "—" }) + (nota ? " · " + nota : "")
    : (c.rotulo ? t(k + "sem", { l: c.rotulo }) : t(k + "qual", { a: c.numCru || "—" }));
  if (alvo.deduzida) b.title += " · " + t("qs_lei_link_ded", { l: c.rotuloDeduzido });
  if (alvo.via === "alteradora") b.title += " · " + t("cit_via_alteradora", { a: alvo.alteradora, l: alvo.lei.nome });
  /* (v18.49.0) o vínculo é SEU: dito no balão, além do 🔗 do CSS */
  if (c.permanente) b.title += " · " + t(c.soTopico ? "cit_perm_tip_topico" : "cit_perm_tip_tudo");
  b._citNota = nota;
  /* (19.218.0) sem nota, o gancho vem do próprio texto da lei (o trecho citado, numa linha) */
  if (!nota && alvo.lei && typeof leiGancho === "function") { try { b._citGancho = leiGancho(alvo.lei, c); } catch (e) {} }
  b.onclick = (ev) => {
    if (ev && ev.stopPropagation) ev.stopPropagation();
    citIr(c, b, ctx);
  };
  return b;
}

/* A NOTA DO ARTIGO AO LADO DO LINK (v18.31.0): só quando existe e quando a pessoa
 * não a escondeu (no "Aa"). Tocar nela é o mesmo que tocar no link. */
const CIT_NOTAS_CHAVE = "eac_cit_notas";
function citNotasVisiveis() {
  try { return localStorage.getItem(CIT_NOTAS_CHAVE) !== "0"; } catch (e) { return true; }
}
function citNotaEl(link) {
  const nota = link && link._citNota;
  const g = link && link._citGancho;
  if ((!nota && !(g && g.texto)) || !citNotasVisiveis()) return null;
  const s = document.createElement("span");
  if (nota) {
    s.className = "cit-nota";
    s.textContent = "📝 " + (nota.length > 70 ? nota.slice(0, 69) + "…" : nota);
    s.title = t("cit_nota_tit", { n: nota });
    s.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); if (link.onclick) link.onclick(ev || {}); };
    return s;
  }
  /* (19.218.0) SEM NOTA, O TRECHO DA LEI: "≈ II – imunidades", em itálico, para saber do que se trata sem abrir. Tocar
   * abre a prévia já com a caixa da nota, para trocar o trecho pela sua frase. */
  /* o texto vem do CSS (::after, data-glosa): ele aparece, mas não entra no texto do resumo — copiar, buscar e grifar
   * continuam vendo só o que foi escrito */
  s.className = "cit-gancho";
  s.setAttribute("data-glosa", "≈ " + g.texto);
  s.title = t("cit_gancho_tit", { n: g.texto });
  s.onclick = (ev) => {
    if (ev && ev.stopPropagation) ev.stopPropagation();
    if (link.onclick) link.onclick(ev || {});
    try { const d = document.getElementById("dlgLeiCitaPreview"); if (d && d.open && typeof leiCitaNotaEditar === "function") leiCitaNotaEditar(); } catch (e) {}
  };
  return s;
}

/* =====================================================================
 * OS MESMOS VÍNCULOS DE LEI E DE JULGADO, NO CARTÃO (v19.31.0)
 *
 * O resumo e o comentário da questão já deixavam corrigir um vínculo errado
 * ("este vínculo está errado", qsVincAbrir/qsVincEscolher) e ligar à mão um
 * trecho que a leitura automática não reconheceu — de lei (qsVincAbrir) e de
 * julgado (jurEscAbrir, hoje só na bolha de seleção do resumo). O cartão só
 * tinha a leitura automática (citLigarEm): via o link, mas não tinha como
 * corrigi-lo nem como ligar um trecho que ela não pegou.
 *
 * Esta barra é a MESMA ferramenta, com outra porta de entrada: "comentario"
 * é o texto do verso (e do "saiba mais") no lugar do comentário da questão
 * ou do resumo, e "_onde: cartao" avisa a janela de vínculos para falar de
 * "cartão" em vez de "comentário"/"resumo" (qsVincT). aoVoltar repinta o
 * próprio cartão depois de corrigir ou ligar.
 *
 * A seleção é capturada ao APERTAR o botão (mousedown/touchstart/pointerdown),
 * como em qsVincBotao e na bolha do resumo: em alguns aparelhos o toque no
 * botão tira a seleção antes do clique chegar.
 * ===================================================================== */
function citVincBarra(base, elGetter, comentario) {
  if (typeof qsVincAbrir !== "function" || typeof qsVincSelecao !== "function") return null;
  const b = base || {};
  const barra = document.createElement("div");
  barra.className = "cit-vinc-barra";

  const bl = document.createElement("button");
  bl.type = "button";
  bl.className = "btn-min qs-vinc-btn";
  bl.id = "btnCarVinc";
  bl.textContent = t("qs_vinc_btn");
  bl.title = t("car_vinc_btn_aj");
  let selL = "";
  const guardarL = () => { try { selL = qsVincSelecao(elGetter()); } catch (e) { selL = ""; } };
  bl.onmousedown = guardarL; bl.ontouchstart = guardarL; bl.onpointerdown = guardarL;
  bl.onclick = () => {
    let s = selL;
    if (!s) { try { s = qsVincSelecao(elGetter()); } catch (e) { s = ""; } }
    selL = "";
    qsVincAbrir({ disciplina: b.disciplina || "", topico: b.topico || "", comentario: comentario || "",
      _aoVoltar: b.aoVoltar, _onde: "cartao" }, elGetter(), s);
  };
  barra.append(bl);

  /* ligar um trecho a um julgado só faz sentido com tópico — é dali que vem
   * a lista "deste tópico primeiro" (jurEscPintar); sem tópico (bancada) o
   * botão nem aparece, como "criar mais cartões" já não aparece ali */
  if (b.disciplina && b.topico && typeof jurEscAbrir === "function") {
    const bj = document.createElement("button");
    bj.type = "button";
    bj.className = "btn-min qs-vinc-btn";
    bj.id = "btnCarVincJur";
    bj.textContent = t("mat_bolha_jur_ligar");
    bj.title = t("mat_bolha_jur_ligar_aj");
    let selJ = "";
    const guardarJ = () => { try { selJ = qsVincSelecao(elGetter()); } catch (e) { selJ = ""; } };
    bj.onmousedown = guardarJ; bj.ontouchstart = guardarJ; bj.onpointerdown = guardarJ;
    bj.onclick = () => {
      let s = selJ;
      if (!s) { try { s = qsVincSelecao(elGetter()); } catch (e) { s = ""; } }
      selJ = "";
      if (!s) { try { uiAlert(t("car_vinc_sel_jur_vazio")); } catch (e) {} return; }
      /* (v19.352.0) o texto inteiro do cartão vai junto: o pedido à IA leva a frase em volta do trecho, não só ele */
      jurEscAbrir(s, { disciplina: b.disciplina, topico: b.topico, chave: b.chave, aoVoltar: b.aoVoltar,
        textoTodo: typeof b.textoTodo === "function" ? b.textoTodo : () => String(comentario || "") });
    };
    barra.append(bj);
  }
  return barra;
}

function matCitIr(c, botao) {
  if (!matAtual) return;
  citIr(c, botao, matCitBase());
}

function citIr(c, botao, base) {
  const ctx = citCtxDe(base);          /* de novo: uma lei pode ter sido vinculada desde o desenho */
  /* (19.117.1) e o trecho também: vinculado depois do desenho, o toque vale pelo vínculo de agora */
  try {
    if (typeof citComVinculo === "function") {
      c = citComVinculo(c, ctx.disciplina && ctx.topico ? matChave(ctx.disciplina, ctx.topico) : (ctx.chave || ""));
    }
  } catch (e) {}
  const alvo = qsUiLeiAlvo(c, ctx.lista, ctx.doTopico);
  if (alvo.lei && typeof leiCitacaoPreviewAbrir === "function") {
    leiCitacaoPreviewAbrir(c, "", { lei: alvo.lei,
      ctx: { disciplina: ctx.disciplina, topico: ctx.topico, aoVoltar: ctx.aoVoltar } });
    try { reg(ctx.onde === "questao" ? "QUESTOES" : "MATERIAL",
      "citação " + (ctx.onde === "cartao" ? "do cartão" : ctx.onde === "questao" ? "da dica da questão" : ctx.onde === "discursiva" ? "da discursiva" : "do resumo") + " aberta na prévia",
      alvo.lei.nome + " · art. " + (c.numCru || c.num || "—") + (c.permanente ? " · vínculo seu" : "")); } catch (e) {}
    return;
  }
  /* sem lei certa: a mesma conversa das questões (escolher, vincular, colar) */
  if (ctx.disciplina && ctx.topico && typeof qsUiLeiIr === "function") {
    /* o texto inteiro (v18.51.0): o menu de escolha oferece ligar as OUTRAS citações sem lei dele */
    let txt = "";
    try { txt = typeof ctx.textoTodo === "function" ? String(ctx.textoTodo() || "") : ""; } catch (e) { txt = ""; }
    qsUiLeiIr(c, { disciplina: ctx.disciplina, topico: ctx.topico, _aoVoltar: ctx.aoVoltar, _texto: txt, _onde: ctx.onde }, botao);
    return;
  }
  /* sem tópico (cartão da bancada): a prévia diz que não achou a lei, em vez de não fazer nada */
  if (typeof leiCitacaoPreviewAbrir === "function") leiCitacaoPreviewAbrir(c, "", {});
}

/* "🔗 Vínculos de lei" da leitura: a mesma lista das questões, sobre o texto do escopo */
function matVinculosAbrir(selecao) {
  if (!matAtual || typeof qsVincAbrir !== "function") return;
  const ctx = matCitCtx();
  const txt = matTextoDoEscopo();
  qsVincAbrir({ disciplina: ctx.disciplina, topico: ctx.topico, comentario: txt === null ? "" : txt,
    _aoVoltar: ctx.aoVoltar, _onde: "resumo" }, $("matLeitura"), selecao || "");
  /* com um trecho selecionado, o que se quer é ligá-lo: vai direto para a escolha
   * (a lista fica embaixo, para quem fechar a escolha) */
  if (selecao && typeof qsVincEscolher === "function") qsVincEscolher({ trecho: selecao, cit: null });
}

/* o degrau mais próximo (quem guardou 16 px numa versão antiga cai no 15 ou no 17) */
function matFonteDegrau(px) {
  let melhor = MAT_FONTES[0];
  MAT_FONTES.forEach((f) => { if (Math.abs(f - px) < Math.abs(melhor - px)) melhor = f; });
  return melhor;
}
function matFonteRotulo(px) { return Math.round(100 * px / MAT_FONTE_PADRAO) + "%"; }
/* UM lugar pinta a letra nas duas barras: o número de uma ficava para trás da outra (15px numa, 28px na outra) */
function matPintarFonte() {
  const i = MAT_FONTES.indexOf(matFonte);
  if ($("matLeitura")) $("matLeitura").style.fontSize = matFonte + "px";
  /* e no campo de edição (v18.30.0): antes A+/A− não mudavam nada ali */
  ["matTexto", "matTextoSecao"].forEach((id) => { const ta = $(id); if (ta && ta.style) ta.style.fontSize = matFonte + "px"; });
  ["matFonteVal", "matCheiaFonte"].forEach((id) => { const el = $(id); if (el) el.textContent = matFonteRotulo(matFonte); });
  /* o botão que não tem para onde ir fica desligado: clique sem efeito parece defeito */
  ["btnMatMenor", "btnMatCheiaMenor"].forEach((id) => { const el = $(id); if (el) el.disabled = i <= 0; });
  ["btnMatMaior", "btnMatCheiaMaior"].forEach((id) => { const el = $(id); if (el) el.disabled = i >= MAT_FONTES.length - 1; });
}
function matFonteMudar(d) {
  matRolManter(() => {
    const i = Math.max(0, MAT_FONTES.indexOf(matFonteDegrau(matFonte)));
    matFonte = MAT_FONTES[Math.max(0, Math.min(MAT_FONTES.length - 1, i + (d > 0 ? 1 : -1)))];
    try { localStorage.setItem("eac_mat_fonte", String(matFonte)); } catch (e) {}
    matPintarFonte();
  });
}
/* clicar no número volta ao padrão (100%) */
function matFonteZerar() {
  matRolManter(() => {
    matFonte = MAT_FONTE_PADRAO;
    try { localStorage.setItem("eac_mat_fonte", String(matFonte)); } catch (e) {}
    matPintarFonte();
  });
}

/* A COLUNA (só vale na tela cheia, onde há largura sobrando) */
function matColunaDefinir(c) {
  if (!MAT_COLUNAS[c]) return matColuna;
  matColuna = c;
  try { localStorage.setItem("eac_mat_coluna", c); } catch (e) {}
  matRolManter(matPintarJanela);
  return matColuna;
}

/* JANELA: Normal · Larga · Tela cheia — três estados que se excluem, num grupo só, com o atual aceso.
 * Antes eram dois botões soltos (um que trocava o próprio nome para "Reduzir" e outro verde fixo), e não se
 * sabia em qual tamanho se estava. */
function matPintarJanela() {
  const dlg = $("dlgMaterial");
  if (dlg && dlg.style && dlg.style.setProperty) dlg.style.setProperty("--mat-coluna", MAT_COLUNAS[matColuna]);
  const est = matCheia ? "cheia" : (matAmpliado ? "larga" : "normal");
  [["btnMatJanNormal", "normal"], ["btnMatAmpliar", "larga"], ["btnMatCheia", "cheia"]].forEach(([id, e]) => {
    const b = $(id);
    if (b && b.setAttribute) b.setAttribute("aria-pressed", est === e ? "true" : "false");
  });
  [["btnMatColEstreita", "estreita"], ["btnMatColMedia", "media"], ["btnMatColLarga", "larga"]].forEach(([id, c]) => {
    const b = $(id);
    if (b && b.setAttribute) b.setAttribute("aria-pressed", matColuna === c ? "true" : "false");
  });
  return est;
}

/* ------------------------------------------------------------------
 * LER O RESUMO EM TELA CHEIA
 *
 * UM LUGAR SÓ decide o que sobrevive à tela cheia. Espalhar "esconde
 * isto, mostra aquilo" por várias funções foi como o leitor de lei já
 * chegou uma vez a um estado com a barra de marcas visível no modo
 * errado — e um botão novo criado amanhã apareceria aqui sem que
 * ninguém tivesse decidido isso.
 *
 * Fica: o texto, a saída, o tamanho da letra e o marcador de onde parei
 * — inclusive para MARCAR DE NOVO em outro ponto. Marcar é o gesto que
 * se faz no meio de uma leitura longa; obrigar a sair da tela cheia para
 * guardar o lugar seria perder o lugar para poder guardá-lo.
 * ------------------------------------------------------------------ */
let matCheia = false;

/* OS MENUS DO TOPO ("Aa" e "⋯", v18.29.0): <details> nativos — abrem e fecham
 * sem script, funcionam no teclado. Aqui só o que o <details> não faz: fechar
 * ao clicar fora, e o "⋯" fechar depois de escolher uma ação. */
let matAjudaAberta = false;
function matPopFechar(exceto) {
  ["matPopAa", "matPopMais"].forEach((id) => {
    const d = $(id);
    if (d && d !== exceto && d.open) d.open = false;
  });
}

function matCheiaAplicar() {
  const dlg = $("dlgMaterial");
  if (dlg && dlg.classList) dlg.classList.toggle("mat-cheia", matCheia);

  /* [hidden] ganha do CSS (invariante E8): esconder aqui é o que vale */
  ["matSub", "matTopo", "matBarra", "matCtrlLeitura",
   "matRodape"]
    .forEach((id) => { const el = $(id); if (el) el.hidden = matCheia; });
  /* a ajuda só aparece quando pedida (no "⋯"), e nunca na tela cheia */
  if ($("matAjudaNota")) $("matAjudaNota").hidden = matCheia || !matAjudaAberta;
  matPopFechar();
  const bar = $("matCheiaBarra");
  if (bar) bar.hidden = !matCheia;

  /* NA TELA CHEIA SÓ SE LÊ. Deixar o campo de edição aparecer seria
   * oferecer digitar sem a barra de formatação e sem o botão de salvar
   * — um caminho para perder trabalho. */
  if (matCheia) {
    const ta = $("matTexto");
    if (ta) ta.hidden = true;
    const lt = $("matLeitura");
    if (lt) lt.hidden = false;
  }
  matPintarFonte();
  matPintarJanela();
  matPintarMarcador();
}

/* TELA CHEIA DE VERDADE (telaCheiaPedir/telaCheiaSair, em app.js, a mesma da lei seca). Quando o navegador sai
 * sozinho (Esc, F11), a leitura sai junto — Esc tem de ser UM gesto só. */
function matFsPedir() { return typeof telaCheiaPedir === "function" ? telaCheiaPedir("resumo", () => { if (matCheia) matCheiaTrocar(false); }) : false; }
function matFsSair() { return typeof telaCheiaSair === "function" ? telaCheiaSair("resumo") : false; }

function matCheiaTrocar(sim) { return matRolManter(() => matCheiaTrocarJa(sim)); }
function matCheiaTrocarJa(sim) {
  matCheia = sim === undefined ? !matCheia : !!sim;
  if (matCheia) {
    matFsPedir();
    /* entra sempre LENDO: é o que a tela cheia é */
    if (matModo !== "ler") matTrocarModo("ler");
    matCheiaAplicar();
  } else {
    matFsSair();
    matCheiaAplicar();
    matTrocarModo(matModo);
  }
  try { matReg("leitura", matCheia ? "tela cheia" : "voltou ao tamanho padrão",
    (matAtual && matAtual.topico) || ""); } catch (e) {}
  return matCheia;
}

/* sim: true = janela larga, false = normal, undefined = alterna. Escolher Normal/Larga na tela cheia sai dela. */
function matAmpliar(sim) { return matRolManter(() => matAmpliarJa(sim)); }
function matAmpliarJa(sim) {
  matAmpliado = sim === undefined ? !matAmpliado : !!sim;
  if (matCheia) matCheiaTrocar(false);
  $("dlgMaterial").classList.toggle("mat-amplo", matAmpliado);
  try { localStorage.setItem("eac_mat_amplo", matAmpliado ? "1" : "0"); } catch (e) {}
  matPintarJanela();
  return matAmpliado;
}

/* Ler é estudar. Registrar a leitura fecha o buraco entre "tenho o material"
 * e "usei o material" — sem isto o resumo vira um arquivo morto que ninguém
 * sabe se foi aberto. O tempo sugerido vem do tamanho do texto: cerca de 200
 * palavras por minuto, com piso de 5 minutos. */
/* ------------------------------------------------------------------
 * MARCA-TEXTO NA LEITURA
 *
 * Marcar não é editar: quem está lendo quer grifar e seguir lendo, não
 * entrar num editor e procurar a frase. A marca é gravada NO TEXTO, como
 * "==assim==" — então ela sobrevive ao backup, à exportação e a qualquer
 * versão futura do app, em vez de virar uma tabela de posições que quebra
 * assim que alguém mexe numa vírgula.
 *
 * Limite honesto: a marcação encontra a PRIMEIRA ocorrência ainda não
 * marcada do trecho selecionado. Selecionando uma palavra que se repete,
 * pode grifar a ocorrência errada — por isso o botão exige uma seleção
 * de pelo menos três caracteres, e frases funcionam melhor que palavras.
 * ------------------------------------------------------------------ */
/* Seis cores. Os sufixos são de um caractere só e nenhum deles pode ser
 * "=", senão o fecho "==" fica ambíguo. */
/* O SUFIXO DE COR NÃO PODE COMER O NEGRITO.
 * "==**Ato Complexo:**" tinha o primeiro "*" lido como sufixo da cor
 * "prova": tirar a marca levava um asterisco junto e o negrito ficava
 * aberto — "*Ato Complexo:**". O "*" só é sufixo quando NÃO for seguido de
 * outro "*", porque "**" é negrito. Uma constante só, para os quatro
 * lugares que precisam disso nunca divergirem. */
const MAT_SUF = "(?:[!?\u00a7~@]|\\*(?!\\*))?";

/* "nota" é diferente dos outros seis: as outras marcas são só uma cor —
 * "nota" carrega texto livre preso ao trecho (ver leiNotaTrechoGuardar,
 * lei-seca.js, que reaproveita matChaveDica igual a "dica" nos resumos).
 * Fica de fora de MAT_TIPOS_MENU (a lista de "trocar cor") por isso: não
 * é uma cor alternativa às outras, é a única com conteúdo dela mesma. */
const MAT_MARCAS = { destaque: "==", importante: "==!", duvida: "==?",
                     lei: "==§", prova: "==*", pegadinha: "==~", nota: "==@" };

/* A SELEÇÃO MORRE ANTES DO CLIQUE.
 * Apertar o botão dispara mousedown ANTES de click, e o mousedown já move o
 * foco e recolhe a seleção — quando o onclick roda, getSelection() devolve
 * vazio. Era isto que fazia o app responder "selecione pelo menos três
 * caracteres" para quem tinha selecionado uma frase inteira: a mensagem
 * estava certa sobre o que via, e o que via já era o estrago do clique.
 *
 * Dois cuidados, e os dois são necessários:
 *  - guardar a última seleção válida feita DENTRO do painel de leitura;
 *  - preventDefault no mousedown dos botões, para o navegador não recolher
 *    a seleção nem tirar o foco do texto. */
let matSelGuardada = "";
let matSujo = false;      /* há marcação feita e ainda não salva */

/* Onde, dentro da leitura, a seleção começou — em caracteres do texto
 * visível. É o que permite saber de QUAL "transparência" você falou quando
 * a palavra aparece mais de uma vez. */
let matSelOffset = -1;
let matSelTotal = 0;
/* QUAL OCORRÊNCIA do trecho selecionado, contada na leitura. 0 = a
 * primeira. É esta a resposta certa para "de qual 'entre Estados' você
 * falou?" — e é o que substituiu a regra de proporção. */
let matSelOrdinal = -1;

/* O QUE NA LEITURA NÃO É O DOCUMENTO.
 *
 * O leitor de lei desenha, junto do texto, coisas que NÃO estão no texto
 * guardado: o botão "Art. 156-A" do cabeçalho (que repete as primeiras
 * palavras do próprio artigo), os botões de cloze e editar, e o aviso
 * "este artigo cai em 3 questões suas". Contar ocorrências por cima
 * disso inflaria a conta e a marca cairia no trecho seguinte.
 *
 * A DIVISÃO FICA DE FORA DESTA LISTA, de propósito. "SEÇÃO V-A — Do
 * Imposto de Competência Compartilhada entre Estados…" parece moldura,
 * mas é uma LINHA DO TEXTO — e é justamente ali que está a primeira
 * ocorrência de "entre Estados". Pulá-la faria a contagem dizer
 * "primeira" para a segunda, que é o erro que se está consertando, com o
 * sinal trocado. */
const MAT_CROMO = ["lei-art-cab", "lei-art-num", "lei-art-b", "lei-art-cai"];

function matEhCromo(no) {
  const c = String((no && no.className) || "");
  if (!c) return false;
  return MAT_CROMO.some((k) => (" " + c + " ").indexOf(" " + k + " ") >= 0);
}

/* =====================================================================
 * ONDE, NA LEITURA, A SELEÇÃO COMEÇOU
 *
 * DOIS DEFEITOS CONSERTADOS AQUI, e os dois já apareceram na sua tela.
 *
 * 1. O PAINEL ERA FIXO. "$('matLeitura')" estava cravado, e desde que a
 *    lei seca ganhou marcas são DOIS leitores. Marcando dentro da lei, o
 *    nó da seleção não estava nesse painel, a função saía com
 *    matSelOffset = -1, e matMarcarSelecao caía na regra de último
 *    recurso: "a primeira ocorrência livre". Foi assim que "entre
 *    Estados" foi marcado no título da seção em vez do caput.
 *
 * 2. A CONTA ERA POR PROPORÇÃO. Sabendo o offset, o código fazia
 *    (offset / total) * tamanho e escolhia a ocorrência mais próxima do
 *    resultado. Isso supõe que o texto RENDERIZADO e o texto GUARDADO
 *    têm o mesmo comprimento — e não têm: o guardado carrega "==", "**"
 *    e os sufixos das marcas, e o renderizado carrega cabeçalho de
 *    artigo e avisos que não estão no arquivo. A estimativa errava mais
 *    quanto mais marcado estivesse o documento, que é exatamente quando
 *    ela é mais necessária.
 *
 * O SUBSTITUTO É CONTAR, não estimar: quantas vezes o trecho aparece
 * ANTES do ponto onde a seleção começa. Esse número — o ordinal — é o
 * mesmo nos dois textos, porque não depende de comprimento nenhum.
 *
 * O COMEÇO, E NÃO A ÂNCORA. Selecionando da direita para a esquerda, o
 * anchorNode é o FIM da seleção: contar dali incluiria a própria
 * ocorrência e marcaria a seguinte. getRangeAt(0).startContainer está
 * sempre em ordem de documento.
 * ===================================================================== */
function matGuardarOffset(sel, painelId) {
  matSelOffset = -1; matSelTotal = 0; matSelOrdinal = -1;
  try {
    const painel = $(painelId || "matLeitura");
    if (!painel || !sel || !sel.anchorNode) return;

    let no0 = sel.anchorNode;
    let off0 = sel.anchorOffset || 0;
    try {
      if (sel.rangeCount && sel.getRangeAt) {
        const r = sel.getRangeAt(0);
        if (r && r.startContainer) { no0 = r.startContainer; off0 = r.startOffset || 0; }
      }
    } catch (e) {}

    let todo = "", antes = "", achou = false;
    const anda = (no) => {
      if (!no) return;
      if (no !== painel && matEhCromo(no)) return;
      if (no === no0) {
        const t2 = String(no.textContent || "");
        if (!achou) { antes = todo + t2.slice(0, off0); achou = true; }
        todo += t2;
        return;
      }
      if (!no.childNodes || !no.childNodes.length) {
        todo += String(no.textContent || "");
        return;
      }
      Array.from(no.childNodes).forEach(anda);
    };
    anda(painel);
    matSelTotal = todo.length;
    if (!achou) return;
    matSelOffset = antes.length;

    /* (19.109.0) o texto da tela e a seleção já são o texto visível: só os espaços se normalizam (como no mapa) */
    const alvo = matAlvoDaSelecao(matSelGuardada);
    if (alvo.length >= 3) {
      const antesN = matNormVisivel(antes);
      let k = 0;
      for (let i = antesN.indexOf(alvo); i >= 0; i = antesN.indexOf(alvo, i + 1)) k++;
      matSelOrdinal = k;
    }
  } catch (e) { matSelOffset = -1; matSelOrdinal = -1; }
}

/* Em qual dos dois leitores está este nó. Chamado quando ninguém disse
 * o painel — que é o caso de "selectionchange", ligado ao documento. */
function matPainelDaSelecao(no) {
  const ids = ["matLeitura", "leiLeitura"];
  for (let i = 0; i < ids.length; i++) {
    const p = $(ids[i]);
    if (p && p.contains && no && p.contains(no)) return ids[i];
  }
  return "";
}

/* O painel de onde vem a seleção é PARÂMETRO desde que a lei seca passou
 * a ter marcas também: são dois leitores na tela, e ler a seleção do
 * painel errado marcaria no documento errado. */
/* O TÓPICO ABERTO E A SELEÇÃO GUARDADA, para quem precisa dos dois de
 * fora deste arquivo (a jurisprudência, por exemplo). Ler as variáveis
 * direto de outro módulo seria uma segunda leitura da mesma coisa, e é
 * assim que duas telas passam a discordar sobre qual tópico está
 * aberto. */
function matAtualAtual() { return matAtual; }
function matSelGuardadaAtual() { return matSelGuardada; }

/* O ARGUMENTO NEM SEMPRE É UM PAINEL.
 *
 * Esta função está ligada como OUVINTE em mouseup, touchend, keyup e
 * selectionchange — e um ouvinte recebe o Evento no primeiro parâmetro.
 * "painelId" era então um objeto, "$(objeto)" devolvia null, e a
 * verificação de "a seleção está mesmo dentro do painel?" era pulada
 * inteira. Funcionava por acidente, e o acidente escondia o defeito: o
 * painel nunca chegava ao matGuardarOffset.
 *
 * Agora só string conta como painel; sem ela, o painel é DESCOBERTO
 * pelo nó da seleção. E a seleção continua sendo guardada mesmo fora dos
 * dois leitores — a caixa de questões lê matSelGuardada para oferecer
 * "copiar a questão na dica", e exigir um leitor aqui apagaria isso. O
 * que fica sem offset, nesse caso, é só a escolha de ocorrência, que
 * fora de um leitor não significa nada. */
/* =====================================================================
 * A BOLHA DA SELEÇÃO (v18.28.0)
 *
 * As marcas, o "🔗 ligar à lei", "julgado" e "questões do trecho" ocupavam uma
 * faixa inteira acima do texto o tempo todo — e só servem COM um trecho
 * selecionado. Agora aparecem junto da seleção (acima dela; abaixo, se não
 * couber), e somem quando ela some. No celular (dedo, tela estreita) a bolha
 * encosta no rodapé: o menu nativo de copiar já ocupa o espaço acima do
 * trecho. Vale também na tela cheia, onde antes não havia como marcar.
 * sel (opcional): a seleção a usar — os testes passam uma de mentira.
 * ===================================================================== */
function matBolhaDoca() {
  try {
    if (typeof window === "undefined") return false;
    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) return true;
    return (window.innerWidth || 1000) < 700;
  } catch (e) { return false; }
}

function matBolhaAtualizar(selFake) {
  const b = $("matBolha");
  if (!b) return false;
  let rect = null;
  try {
    const dlg = $("dlgMaterial");
    const p = $("matLeitura");
    const sel = selFake || (typeof window !== "undefined" && window.getSelection ? window.getSelection() : null);
    if (dlg && dlg.open && matModo === "ler" && p && !p.hidden && sel && !sel.isCollapsed
        && String(sel).trim() && sel.anchorNode && p.contains && p.contains(sel.anchorNode)) {
      rect = sel.rangeCount && sel.getRangeAt ? sel.getRangeAt(0).getBoundingClientRect() : { top: 0, bottom: 0, left: 0, width: 0 };
    }
  } catch (e) { rect = null; }
  if (!rect) { b.hidden = true; return false; }
  b.hidden = false;
  /* "questões do trecho" diz o tamanho do trecho: repinta ao aparecer */
  if (typeof qsUiPintarCriadores === "function") { try { qsUiPintarCriadores(); } catch (e) {} }
  const doca = matBolhaDoca();
  if (b.classList) b.classList.toggle("mat-bolha-doca", doca);
  if (!doca && b.style) {
    const alto = (b.offsetHeight || 40), larg = (b.offsetWidth || 320);
    const jan = (typeof window !== "undefined" && window.innerWidth) || 1000;
    let topo = rect.top - alto - 8;
    if (topo < 8) topo = rect.bottom + 8;                 /* sem espaço em cima: vai para baixo */
    const esq = Math.max(8, Math.min(rect.left + (rect.width || 0) / 2 - larg / 2, jan - larg - 8));
    b.style.top = Math.round(topo) + "px";
    b.style.left = Math.round(esq) + "px";
  }
  return true;
}

function matLembrarSelecao(painelId) {
  const sel = window.getSelection && window.getSelection();
  if (!sel || sel.isCollapsed) return;
  const explicito = (typeof painelId === "string" && painelId) ? painelId : "";
  if (explicito) {
    const painel = $(explicito);
    if (painel && sel.anchorNode && painel.contains
        && !painel.contains(sel.anchorNode)) return;
  }
  const txt = String(sel).trim();
  if (!txt) return;
  matSelGuardada = txt;
  matGuardarOffset(sel, explicito || matPainelDaSelecao(sel.anchorNode));
}

/* O QUE SE VÊ NÃO É O QUE ESTÁ GUARDADO.
 * A leitura mostra "créditos suplementares"; o arquivo guarda
 * "**créditos suplementares**". Qualquer seleção que atravesse um marcador
 * simplesmente NÃO EXISTE no texto-fonte, e o indexOf falhava — o app então
 * respondia "não encontrei esse trecho, salve antes de marcar", culpando a
 * pessoa por um defeito dele. Grifar frase inteira, que é o uso normal,
 * quase sempre atravessa um negrito.
 *
 * A ponte é um mapa: percorre a fonte ignorando os marcadores e anotando,
 * para cada caractere visível, de onde ele veio. Assim a busca acontece no
 * texto que a pessoa realmente leu, e a marca é gravada na posição certa
 * do arquivo. */
/* (19.109.0) O MAPA USA AS REGRAS DA LEITURA, NA MESMA ORDEM.
 * A versão anterior era uma cópia à mão de matParaHtml — e ficou para trás: não conhecia o *itálico* de um asterisco
 * (o Gemini escreve assim: "*Regra:* … o conectivo *"e"*"), os sufixos das marcas de prova, pegadinha, lei e nota
 * ("==*", "==~", "==§", "==@"), as linhas de dica, questão e gabarito (">", "?>", ">>"), a lista "1)" que a leitura
 * mostra "1." e as fórmulas ("$\sim p$" aparece "∼p"). Cada uma era um jeito de a seleção não existir no texto-fonte —
 * "Não encontrei esse trecho no texto guardado".
 * Agora cada linha passa pelas MESMAS expressões da leitura (matParaHtml), na mesma ordem, trocando os marcadores por
 * um caractere de máscara do mesmo tamanho: o que sobra é exatamente o que se vê, e cada caractere sabe de onde veio.
 * Devolve também, em posições da fonte: as fórmulas (a marca não as corta ao meio), os PARES de negrito e itálico (a
 * borda da marca não os parte), as marcas que já existem (marca não se aninha) e o "1. " das listas (a marca não começa
 * nele, senão a linha deixa de ser lista).
 *   opc.lei: a lei seca é mostrada sem o pontilhado ("....." vira "…") */
function matHtmlTexto(html) {
  return String(html == null ? "" : html).replace(/<[^>]*>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
}
/* as marcas na ordem em que a leitura as troca (o sufixo decide o tipo; "==" sozinho é o destaque) */
const MAT_MAPA_MARCAS = [["==!", /==!((?:[^=\n]|=(?!=))+)==/g], ["==?", /==\?((?:[^=\n]|=(?!=))+)==/g],
  ["==\u00a7", /==\u00a7((?:[^=\n]|=(?!=))+)==/g], ["==*", /==\*(?!\*)((?:[^=\n]|=(?!=))+)==/g],
  ["==~", /==~((?:[^=\n]|=(?!=))+)==/g], ["==@", /==@((?:[^=\n]|=(?!=))+)==/g], ["==", /==((?:[^=\n]|=(?!=))+)==/g]];
/* o corpo de UMA linha com os marcadores trocados por "\u0003" e as fórmulas por "\u0004" (mesmo tamanho) */
function matMascaraLinha(corpo, opc) {
  let w = String(corpo);
  const formulas = [], pares = [], marcas = [];
  if (opc && opc.lei) {
    w = w.replace(/\.{5,}/g, (m0, off) => { formulas.push({ a: off, b: off + m0.length, txt: "…" }); return "\u0004".repeat(m0.length); });
  }
  w = w.replace(new RegExp(MAT_TEX_INLINE.source, "g"), (m0, a, b, c, off) => {
    if (c && !matTexTemCara(c)) return m0;
    let txt;
    try { txt = matHtmlTexto(matTexParaHtml(a || b || c)); } catch (e) { txt = a || b || c; }
    formulas.push({ a: off, b: off + m0.length, txt });
    return "\u0004".repeat(m0.length);
  });
  w = w.replace(/\*\*([^*\n]{1,200})\*\*/g, (m0, x, off) => {
    pares.push({ a: off, b: off + 2 + x.length, len: 2 });
    return "\u0003\u0003" + x + "\u0003\u0003";
  });
  w = w.replace(/(^|[\s(]|==[!?\u00a7*~@]?)_([^_\n]{1,200})_(?=[\s).,;:!?]|==|$)/g, (m0, pre, x, off) => {
    const a = off + pre.length;
    pares.push({ a, b: a + 1 + x.length, len: 1 });
    return pre + "\u0003" + x + "\u0003";
  });
  MAT_MAPA_MARCAS.forEach(([abre, re]) => {
    w = w.replace(new RegExp(re.source, "g"), (m0, x, off) => {
      marcas.push({ a: off, b: off + m0.length, abre });
      return "\u0003".repeat(abre.length) + x + "\u0003\u0003";
    });
  });
  w = w.replace(new RegExp(MAT_ITALICO_AST.source, "g"), (m0, pre, x, off) => {
    const a = off + pre.length;
    pares.push({ a, b: a + 1 + x.length, len: 1 });
    return pre + "\u0003" + x + "\u0003";
  });
  return { w, formulas, pares, marcas };
}
function matMapear(src, opc) {
  const plano = [], mapa = [];
  const formulas = [], pares = [], marcas = [], prefixos = [];
  let pos = 0;
  const empurra = (c, idx) => { plano.push(c); mapa.push(idx); };
  const espaco = (idx) => {
    if (plano.length && plano[plano.length - 1] !== " ") empurra(" ", idx);
  };
  /* o texto que a fórmula mostra: o primeiro caractere aponta para o começo dela, o último para o fim */
  const formula = (txt, a, b) => {
    const t2 = String(txt).replace(/\s+/g, " ").trim();
    for (let j = 0; j < t2.length; j++) {
      if (t2[j] === " ") espaco(a);
      else empurra(t2[j], j === t2.length - 1 ? b - 1 : a);
    }
  };

  String(src).split(/\r?\n/).forEach((linha) => {
    const ini = pos;
    pos += linha.length + 1;              /* +1 do \n */
    const s = linha.trim();
    const recuo = linha.length - linha.replace(/^\s+/, "").length;
    let i = ini + recuo;
    if (!s || /^-{3,}$/.test(s)) { espaco(i); return; }

    /* os prefixos que a leitura consome, na ordem em que ela os testa */
    const tit = s.match(/^#{1,6}\s+/);
    const bul = !tit && s.match(/^[-*]\s+/);
    const num = !tit && !bul && s.match(/^(\d+)([.)])\s+/);
    const outro = !tit && !bul && !num && (s.match(/^\?>\s?/) || s.match(/^>>\s?/) || s.match(/^>~?\s?/));
    espaco(i);
    let corpo = s;
    if (num) {
      /* a leitura mostra "1." (também para "1)"): os dígitos e o ponto vêm da fonte */
      for (let k = 0; k < num[1].length; k++) empurra(num[1][k], i + k);
      empurra(".", i + num[1].length);
      espaco(i + num[1].length + 1);
      prefixos.push({ a: ini, b: i + num[0].length });
      corpo = s.slice(num[0].length); i += num[0].length;
    } else if (tit || bul || outro) {
      const p = tit || bul || outro;
      /* (19.172.0) o "* " / "- " da lista, o "## " do título e o "> " da dica também são prefixos: a seleção que
       * atravessava de um item para o seguinte punha a marca ANTES do "* " ("== * **Teste…"), a linha deixava de ser
       * item de lista e o "consertar marcação" acendia (o "*" do item contado como asterisco solto). Desde o começo
       * da linha (o recuo junto): a marca começa depois do prefixo. */
      prefixos.push({ a: ini, b: i + p[0].length });
      corpo = s.slice(p[0].length); i += p[0].length;
    } else {
      /* "$$ … $$" sozinha na linha: a fórmula em destaque */
      const bt = s.match(/^\$\$([\s\S]+?)\$\$$|^\\\[([\s\S]+?)\\\]$/);
      if (bt) {
        let txt;
        try { txt = matHtmlTexto(matTexParaHtml((bt[1] || bt[2]).trim())); } catch (e) { txt = s; }
        formulas.push({ a: i, b: i + s.length });
        formula(txt, i, i + s.length);
        return;
      }
    }
    const mk = matMascaraLinha(corpo, opc);
    mk.formulas.forEach((f) => formulas.push({ a: i + f.a, b: i + f.b }));
    mk.pares.forEach((p) => pares.push({ a: i + p.a, b: i + p.b, len: p.len }));
    mk.marcas.forEach((m) => marcas.push({ a: i + m.a, b: i + m.b, abre: m.abre }));
    let k = 0;
    while (k < corpo.length) {
      const c = mk.w[k];
      if (c === "\u0003") { k++; continue; }
      if (c === "\u0004") {
        const f = mk.formulas.find((x) => x.a === k);
        if (f) { formula(f.txt, i + f.a, i + f.b); k = f.b; continue; }
        k++; continue;
      }
      if (/\s/.test(corpo[k])) espaco(i + k); else empurra(corpo[k], i + k);
      k++;
    }
  });
  return { plano: plano.join(""), mapa, formulas, pares, marcas, prefixos };
}

/* o texto sem "*", "_" e "=" (e com os espaços que sobram juntados), com o índice de cada caractere no original */
function matSemSinais(s) {
  const out = [], idx = [];
  const x = String(s == null ? "" : s);
  for (let k = 0; k < x.length; k++) {
    const c = x[k];
    if (c === "*" || c === "_" || c === "=") continue;
    if (c === " " && (!out.length || out[out.length - 1] === " ")) continue;
    out.push(c); idx.push(k);
  }
  return { txt: out.join(""), idx };
}

/* o texto VISÍVEL normalizado: é o que a seleção traz (a leitura já tirou os marcadores) e o que o mapa monta */
/* a SELEÇÃO passa pelo mesmo mapa: a que vem da tela já é visível e fica igual; a que traz os marcadores crus
 * ("**Questão 2:** …", copiada do modo editar ou passada por quem chama) perde os marcadores, como a leitura faria */
function matAlvoDaSelecao(s) { return matNormVisivel(matMapear(String(s == null ? "" : s)).plano); }
function matNormVisivel(s) {
  return String(s == null ? "" : s).replace(/\s+/g, " ").trim();
}

/* A BORDA DA MARCA NÃO PARTE UM PAR: se só a abertura (ou só o fecho) de um negrito ou itálico ficou dentro da faixa,
 * a faixa cresce até o outro — "*Regra:* Nega…" selecionado a partir de "Regra" leva o asterisco de abertura junto */
function matEquilibrarPares(f, pares) {
  let { ini, fim } = f;
  for (let volta = 0; volta < 8; volta++) {
    let mudou = false;
    (pares || []).forEach((p) => {
      const abreDentro = p.a >= ini && p.a < fim, fechaDentro = p.b >= ini && p.b < fim;
      if (abreDentro === fechaDentro) return;
      const a = Math.min(ini, p.a), b = Math.max(fim, p.b + p.len);
      if (a !== ini || b !== fim) { ini = a; fim = b; mudou = true; }
    });
    if (!mudou) break;
  }
  return { ini, fim };
}

/* A borda da marca não pode partir um negrito ao meio.
 * Selecionando "abertura de créditos suplementares" o recorte terminava
 * ANTES do "**" que fecha o negrito, e o texto virava
 * "==abertura de **créditos suplementares==" — negrito aberto e nunca
 * fechado, que estraga a leitura de todo o resto do resumo. Aqui a faixa
 * cresce até que os pares fiquem completos. */
/* Toda recusa de marcação entra no REGISTRO, com o trecho e o motivo.
 * Enquanto elas eram só um uiAlert, o defeito acontecia repetidas vezes na
 * tela do usuário e o log não tinha uma linha sobre isso — eu consertava no
 * escuro, e consertei errado uma vez por causa disso. */
/* TIRAR UMA MARCA SÓ.
 * Existia "limpar marcas", que apaga todas — e quem errou uma cor tinha de
 * refazer a leitura inteira. Aqui some só a marca que contém o trecho
 * selecionado (ou, sem seleção, a marca sob o cursor). */
function matTirarMarca() {
  matLembrarSelecao();
  const ta = $("matTexto");
  const txt = ta.value;
  const alvo = matAlvoDaSelecao(matSelGuardada);

  /* todas as marcas do texto, com onde começam e terminam */
  const re = new RegExp("==" + MAT_SUF + "((?:[^=\\n]|=(?!=))+)==", "g");
  let achou = null, mm;
  while ((mm = re.exec(txt)) !== null) {
    /* (19.109.0) o que a marca MOSTRA (sem os asteriscos do itálico, sem a fórmula crua) */
    const dentro = matNormVisivel(matMapear(mm[1]).plano);
    if (alvo && (dentro.indexOf(alvo) >= 0 || alvo.indexOf(dentro) >= 0)) { achou = mm; break; }
    if (!alvo && ta.selectionStart >= mm.index
        && ta.selectionStart <= mm.index + mm[0].length) { achou = mm; break; }
  }
  if (!achou) { matRecusa("marca_nao_achou", matSelGuardada); return; }

  const abre = achou[0].match(new RegExp("^==" + MAT_SUF))[0];
  ta.value = txt.slice(0, achou.index) + achou[1]
    + txt.slice(achou.index + achou[0].length);
  matReg("marca", "marca retirada (" + abre + ")", achou[1].slice(0, 50));
  matSujo = true;
  matSelGuardada = "";
  matTrocarModo("ler");
  $("matEstado").textContent = t("mat_marcado_nao_salvo");
}

/* =====================================================================
 * REGISTRO PRÓPRIO DOS RESUMOS
 *
 * O registro geral do app mistura tudo — edital, cartões, backup — e para
 * achar por que uma marcação falhou era preciso garimpar. Aqui fica só o
 * que acontece dentro do resumo, com o tópico em cada linha e o trecho
 * exato que a pessoa tentou marcar. Foi o que faltou nas três vezes em que
 * consertei a marcação no escuro.
 * ===================================================================== */
const MAT_LOG_MAX = 400;
let matLog = [];

function matLogCarregar() {
  try { matLog = JSON.parse(localStorage.getItem("eac_mat_log") || "[]"); }
  catch (e) { matLog = []; }
  if (!Array.isArray(matLog)) matLog = [];
}

function matReg(tipo, oque, detalhe) {
  matLog.push({
    q: new Date().toISOString(),
    t: tipo,
    o: String(oque || ""),
    d: String(detalhe || "").slice(0, 200),
    top: (matAtual && matAtual.topico) || "",
    disc: (matAtual && matAtual.disciplina) || "",
    modo: typeof matModo === "string" ? matModo : "",
  });
  while (matLog.length > MAT_LOG_MAX) matLog.shift();
  try {
    if (typeof guardar === "function") guardar("eac_mat_log", JSON.stringify(matLog));
    else localStorage.setItem("eac_mat_log", JSON.stringify(matLog));
  } catch (e) {}
  /* continua indo para o registro geral também: quem procura por lá não
   * pode deixar de encontrar */
  try { reg("MATERIAL-" + tipo.toUpperCase(), oque, detalhe); } catch (e) {}
}

/* TODO BOTÃO DO RESUMO PASSA POR AQUI.
 * Enquanto cada botão chamava sua função direto, um erro dentro dela
 * morria no console do navegador — que ninguém abre — e o registro dos
 * resumos ficava mudo justamente no evento que interessa. Envolvendo os
 * handlers, qualquer falha vira uma linha com o NOME do botão. */
function matBotao(id, nome, acao) {
  const b = $(id);
  if (!b) return;
  b.onclick = function () {
    try {
      const r = acao.apply(this, arguments);
      /* promessa que falha também tem de contar */
      if (r && typeof r.catch === "function") {
        r.catch((e) => matReg("erro", "falha no botão " + nome,
          (e && e.message) || String(e)));
      }
      return r;
    } catch (e) {
      matReg("erro", "falha no botão " + nome, (e && e.message) || String(e));
      try { uiAlert(t("mat_erro_botao", { b: nome })); } catch (x) {}
    }
  };
}

/* SÓ DE HOJE.
 * Com 135 eventos acumulados, procurar o que acabou de acontecer vira
 * garimpo — e é justamente o de hoje que serve para entender o que deu
 * errado agora. O filtro é do dia local, não UTC: quem estuda às 22h não
 * pode ver a sessão de ontem por causa de fuso. */
let matLogSoHoje = false;

function matLogDoDia(quando) {
  const d = new Date(quando);
  if (isNaN(d.getTime())) return false;
  const h = new Date();
  return d.getFullYear() === h.getFullYear() && d.getMonth() === h.getMonth()
    && d.getDate() === h.getDate();
}

function matLogFiltrado() {
  return matLogSoHoje ? matLog.filter((x) => matLogDoDia(x.q)) : matLog;
}

function matLogTexto() {
  const lista = matLogFiltrado();
  if (!lista.length) return matLogSoHoje ? t("mat_log_vazio_hoje") : t("mat_log_vazio");
  const linhas = lista.slice().reverse().map((x) => {
    const q = String(x.q || "").replace("T", " ").slice(0, 19);
    const onde = x.top ? " [" + (x.disc ? x.disc + " › " : "") + x.top + "]" : "";
    return q + "  " + String(x.t).toUpperCase().padEnd(10) + onde
      + "\n      " + x.o + (x.d ? "\n      " + x.d : "");
  });
  return t(matLogSoHoje ? "mat_log_cab_hoje" : "mat_log_cab",
            { n: lista.length, tot: matLog.length }) + "\n\n" + linhas.join("\n\n");
}

/* Marca o material como "lei seca" — letra da lei, não comentário. É o que
 * permite, na hora de revisar, separar o que se lê para decorar do que se
 * lê para entender. */
function matAlternarLei() {
  if (!matAtual) return;
  const r = matResumos[matAtual.chave];
  if (!r) return;
  r.leiSeca = !r.leiSeca;
  matSalvar();
  matReg("tipo", (r.leiSeca ? "marcado" : "desmarcado") + " como lei seca", "");
  matPintarLei();
  if (typeof matRender === "function") { try { matRender(); } catch (e) {} }
}

/* Quantas dúvidas ESTE resumo tem em aberto. Sem o número aqui, a pessoa
 * só descobre indo à lista geral — e marca de dúvida que ninguém revisita
 * é o mesmo que não ter marcado. */
function matPintarDuvidas() {
  const b = $("btnMatDuvidas");
  if (!b) return;
  /* A MESMA CONTA DA LISTA.
   * Aqui havia uma segunda contagem, por conta própria, contando as marcas
   * "==?" cruas do texto. Desde que uma seleção de várias linhas passou a
   * virar UMA dúvida (cada linha carrega a sua marca), as duas contas
   * divergiram: o botão dizia "2 dúvidas aqui" e a lista abria com uma só.
   * Número que discorda de outro número na mesma tela é pior que número
   * nenhum — quem lê não sabe em qual acreditar. */
  const n = matAtual
    ? matDuvidas().filter((d) => d.chave === matAtual.chave).length
    : 0;
  b.hidden = !n;
  if (n) b.textContent = t("mat_duv_conta", { n });
}

function matPintarConserto() {
  try { matPintarFormulas(); } catch (e) {}
  const b = $("btnMatConsertar");
  if (!b) return;
  const q = matAtual ? matNegritoQuebrado(matAtual.chave) : [];
  b.hidden = !q.length;
  if (q.length) b.textContent = t("mat_consertar_btn", { n: q.length });
}

/* (19.66.0) CONVERTER AS FÓRMULAS, COM CONFIRMAÇÃO. A mesma janela do "consertar marcação": cada linha com o antes
 * (riscado, vermelho) e o depois (verde). "Converter para símbolos" troca no editor (vale ao salvar); "Manter como está"
 * não muda nada — e não pergunta de novo pelas mesmas fórmulas deste resumo. origem: "colar" | "salvar" | "botao". */
const matTexRecusado = {};
function matTexPendentes() {
  const ta = $("matTexto");
  return ta ? matTexConverterTexto(ta.value) : { itens: [], mant: 0, texto: "" };
}
function matPintarFormulas() {
  const b = $("btnMatFormulas");
  if (!b) return;
  const p = matAtual ? matTexPendentes() : { itens: [] };
  const n = p.itens.length;
  b.hidden = !n;
  /* (19.169.0) só símbolo escrito em código: o botão não fala em fórmula */
  if (n) b.textContent = t(p.itens.every((x) => x.conv === x.simb) ? "mtx_btn_simb" : "mtx_btn", { n });
}
/* (19.169.0) troca direto os símbolos soltos ($\rightarrow$ → →) e avisa o que trocou; devolve quantos */
function matTexTrocarSimbolos(ta, origem) {
  const ss = matTexConverterTexto(ta.value, "simbolos");
  if (!ss.itens.length) return 0;
  if (typeof matTrocarTrecho === "function") matTrocarTrecho(ta, 0, ta.value.length, ss.texto, 0, 0);
  else ta.value = ss.texto;
  const s = matTexSimbolosDe(ss.itens);
  try { reg("MATERIAL", "símbolos escritos em código trocados pelo próprio símbolo", ss.simb + " símbolo(s) · " + ss.itens.length + " linha(s) · " + s + " · " + origem); } catch (e) {}
  try { toastMsg(t("mtx_simb_feito", { n: ss.simb, l: ss.itens.length, s }), 6000); } catch (e) {}
  return ss.simb;
}
async function matFormulasOferecer(origem) {
  if (!matAtual || !$("matTexto")) return false;
  const ta = $("matTexto");
  /* 1º os símbolos soltos, sem perguntar; depois, se sobrar fórmula de verdade, a janela */
  const nSimb = matTexTrocarSimbolos(ta, origem);
  if (nSimb) {
    if (origem === "salvar" || origem === "botao") matSalvarEstado();
    try { matRender(); } catch (e) {}
    matPintarFormulas();
  }
  const plano = matTexConverterTexto(ta.value);
  if (!plano.itens.length) { if (origem === "botao" && !nSimb) await uiAlert(t("mtx_nada")); return nSimb > 0; }
  const assinatura = plano.itens.map((x) => x.antes).join("\n");
  if (origem !== "botao" && matTexRecusado[matAtual.chave] === assinatura) return false;
  const box = $("cnsLista");
  box.innerHTML = "";
  plano.itens.forEach((p) => {
    const li = document.createElement("div");
    /* (19.195.0) só a troca em destaque, com o MESMO recorte nos dois lados (ver matTexRecortes) */
    li.className = "cns-item cns-recorte";
    const onde = document.createElement("div");
    onde.className = "cns-onde"; onde.textContent = t("cns_linha", { n: p.linha + 1 });
    const partes = matTexRecortes(p.antes, p.trocas);
    li.append(onde, matTexLadoRecorte(partes, "antes"), matTexLadoRecorte(partes, "depois"));
    box.append(li);
  });
  const dlg = $("dlgMatConserto");
  const tit = dlg.querySelector("h3"), aj = dlg.querySelector("p.nota");
  const titAntes = tit ? tit.textContent : "", ajAntes = aj ? aj.textContent : "";
  if (tit) tit.textContent = t("mtx_titulo");
  if (aj) aj.textContent = t("mtx_ajuda");
  $("cnsResumo").textContent = t("mtx_resumo", { n: plano.itens.length }) + (plano.mant ? " " + t("mtx_mantidas", { m: plano.mant }) : "");
  const okAntes = $("btnCnsOk").textContent, naoAntes = $("btnCnsNao").textContent;
  $("btnCnsOk").textContent = t("mtx_ok"); $("btnCnsNao").textContent = t("mtx_nao");
  $("btnCnsOk").disabled = false;
  const sim = await new Promise((resolve) => {
    const fim = (v) => {
      $("btnCnsOk").onclick = null; $("btnCnsNao").onclick = null;
      if (dlg.open) dlg.close();
      resolve(v);
    };
    $("btnCnsOk").onclick = () => fim(true);
    $("btnCnsNao").onclick = () => fim(false);
    abrirModal("dlgMatConserto");
  });
  if (tit) tit.textContent = titAntes;
  if (aj) aj.textContent = ajAntes;
  $("btnCnsOk").textContent = okAntes; $("btnCnsNao").textContent = naoAntes;
  if (!sim) {
    matTexRecusado[matAtual.chave] = assinatura;
    try { reg("MATERIAL", "fórmulas mantidas em LaTeX", plano.itens.length + " linha(s) · " + origem); } catch (e) {}
    return false;
  }
  /* troca no editor como uma edição (dá para desfazer com Ctrl+Z); quem grava é o fluxo de sempre */
  const novo = matTexConverterTexto(ta.value).texto;
  if (typeof matTrocarTrecho === "function") matTrocarTrecho(ta, 0, ta.value.length, novo, 0, 0);
  else ta.value = novo;
  try { reg("MATERIAL", "fórmulas convertidas para símbolos", plano.itens.length + " linha(s) · " + origem); } catch (e) {}
  if (origem === "salvar" || origem === "botao") matSalvarEstado();
  try { matRender(); } catch (e) {}
  matPintarFormulas();
  return true;
}

async function matConsertarAbrir() {
  if (!matAtual) return;
  const plano = matConsertarPlano(matAtual.chave);
  if (!plano.length) { await uiAlert(t("mat_consertar_nada")); matPintarConserto(); return; }

  /* MOSTRA antes de mexer. Um botão que altera o resumo sem dizer o que vai
   * alterar pede confiança cega — e este já errou uma vez, calado. */
  const box = $("cnsLista");
  box.innerHTML = "";
  const mudam = plano.filter((p) => p.mudou);
  const teimam = plano.filter((p) => !p.mudou);
  plano.forEach((p) => {
    const li = document.createElement("div");
    li.className = "cns-item" + (p.mudou ? "" : " cns-teima");
    const onde = document.createElement("div");
    onde.className = "cns-onde";
    onde.textContent = t("cns_linha", { n: p.linha + 1 })
      + (p.onde === "lei" ? " · " + t("duv_na_lei") : "")
      + (p.mudou ? "" : " · " + t("cns_sem_conserto"));  /* só se uma regra futura falhar */
    const a1 = document.createElement("div");
    a1.className = "cns-antes"; a1.textContent = p.antes.slice(0, 300);
    li.append(onde, a1);
    if (p.mudou) {
      const d1 = document.createElement("div");
      d1.className = "cns-depois"; d1.textContent = p.depois.slice(0, 300);
      li.append(d1);
    }
    box.append(li);
  });
  /* Não mostro mais "N sem conserto possível": toda linha que o detector
   * aponta hoje TEM conserto, então o número seria sempre zero — um campo
   * que nunca muda só ocupa espaço e sugere um risco que não existe.
   * A honestidade de verdade está na conferência DEPOIS de aplicar. */
  $("cnsResumo").textContent = t("cns_resumo", { m: mudam.length });
  $("btnCnsOk").disabled = !mudam.length;

  const querFazer = await new Promise((resolve) => {
    const fim = (v) => {
      $("btnCnsOk").onclick = null; $("btnCnsNao").onclick = null;
      if ($("dlgMatConserto").open) $("dlgMatConserto").close();
      resolve(v);
    };
    $("btnCnsOk").onclick = () => fim(true);
    $("btnCnsNao").onclick = () => fim(false);
    abrirModal("dlgMatConserto");
  });
  if (!querFazer) return;

  const n = matConsertarNegrito(matAtual.chave);
  /* CONFERE o resultado em vez de anunciar sucesso: o aviso anterior dizia
   * "consertei 1 linha" sem olhar se algo tinha mudado, e o botão voltava. */
  const restam = matConsertarPlano(matAtual.chave);
  matPintarConserto();
  await uiAlert(restam.length
    ? t("cns_feito_resta", { n, r: restam.length })
    : t("mat_consertado", { n }));
}

/* A LEI SECA SAIU DA BARRA DO RESUMO.
 * Ela continua inteira — com leitor proprio, registro de leitura e o
 * atalho "⚖" na linha da agenda, que e de onde se escolhe o que
 * estudar. Aqui dentro era mais um botao disputando espaco com os que
 * mexem no texto que esta na tela. A funcao fica, sem alvo: se o botao
 * voltar um dia, ela volta a pintar sozinha. */
function matPintarLei() {
  const b = $("btnMatLei");
  if (!b) return;
  const r = matAtual && matResumos[matAtual.chave];
  const on = !!(r && (String(r.leiTexto || "").trim() || r.leiSeca || r.leiId));
  b.textContent = t(on ? "mat_lei_tem" : "mat_lei_btn");
  if (b.classList) b.classList.toggle("btn-min-ok", on);
}

function matLogAbrir() {
  matLogPintarFiltro();
  $("matLogTexto").value = matLogTexto();
  abrirModal("dlgMatLog");
}

function matLogPintarFiltro() {
  const b = $("btnMatLogHoje");
  if (!b) return;
  const n = matLog.filter((x) => matLogDoDia(x.q)).length;
  b.textContent = t(matLogSoHoje ? "mat_log_todos_btn" : "mat_log_hoje_btn", { n });
  b.classList.toggle("mat-ligado", matLogSoHoje);
  b.setAttribute("aria-pressed", matLogSoHoje ? "true" : "false");
  b.title = t(matLogSoHoje ? "mat_log_todos_ajuda" : "mat_log_hoje_ajuda", { n });
}

function matLogAlternarHoje() {
  matLogSoHoje = !matLogSoHoje;
  matLogPintarFiltro();
  $("matLogTexto").value = matLogTexto();
}

function matLogLimpar() {
  const n = matLog.length;
  matLog = [];
  try { localStorage.removeItem("eac_mat_log"); } catch (e) {}
  $("matLogTexto").value = matLogTexto();
  try { reg("MATERIAL", "registro dos resumos apagado", n + " eventos"); } catch (e) {}
}

function matRecusa(motivo, trecho, plano) {
  const t30 = String(trecho || "").slice(0, 60);
  matReg("marca", "recusada: " + motivo, t30);
  if (motivo === "nao_achou" && plano) {
    /* a pista que faltava: o que o app procurou e o que ele tinha */
    matReg("marca", "procurei: " + matNormVisivel(trecho).slice(0, 60),
           "no texto de " + plano.length + " caracteres");
  }
  uiAlert(t(motivo === "curta" ? "mat_marca_curta"
    : motivo === "ja_marcado" ? "mat_marca_ja"
    : motivo === "marca_nao_achou" ? "mat_tirar_nao_achou" : "mat_marca_nao_achou"));
}

/* limites da LINHA onde a posição p está */
function matLimitesDaLinha(src, p) {
  const a = src.lastIndexOf("\n", Math.max(0, p - 1)) + 1;
  const b = src.indexOf("\n", p);
  return { a, b: b < 0 ? src.length : b };
}

/* Um pedaço só vale marca se tiver algum conteúdo de verdade. "**" sozinho
 * passava no teste de "não está vazio" e virava uma dúvida em branco na
 * lista — foi a terceira dúvida fantasma que apareceu na tela. */
function matTemConteudo(s) {
  return /[0-9A-Za-zÀ-ÿ]/.test(String(s));
}

function matEquilibrar(src, ini, fim) {
  /* A borda da marca não pode partir um par de marcadores ao meio.
   * Selecionando "abertura de créditos suplementares" o recorte terminava
   * ANTES do "**" que fecha o negrito, e o texto virava
   * "==abertura de **créditos suplementares==" — negrito aberto e nunca
   * fechado, que estraga a leitura de TODO o resto do resumo.
   *
   * Vale para os dois marcadores: "**" e o "_" do itálico. Na primeira
   * versão só o negrito era equilibrado, e o itálico quebrava igual. */
  const MARCAS = ["**", "_"];
  const conta = (mk, a, b) => {
    let n = 0, k = a;
    while (k < b) {
      if (src.startsWith("**", k)) { if (mk === "**") n++; k += 2; continue; }
      if (src[k] === "_") { if (mk === "_") n++; k++; continue; }
      k++;
    }
    return n;
  };
  let voltas = 0;
  let mudou = true;
  while (mudou && voltas++ < 12) {
    mudou = false;
    for (const mk of MARCAS) {
      if (conta(mk, ini, fim) % 2 === 0) continue;
      /* NUNCA SAIR DA LINHA.
       * indexOf(mk, fim) varria o documento INTEIRO: ao marcar um bloco que
       * terminava com negrito desequilibrado, a marca ia buscar o "**" de
       * fecho parágrafos adiante e engolia texto que ninguém selecionou —
       * uma questão inteira, no caso real. */
      const lim = matLimitesDaLinha(src, fim > ini ? fim - 1 : ini);
      const lim0 = matLimitesDaLinha(src, ini);
      let dep = src.indexOf(mk, fim);
      if (dep < 0 || dep + mk.length > lim.b) dep = -1;
      let ant = src.lastIndexOf(mk, ini - 1);
      if (ant < lim0.a) ant = -1;
      /* prefere crescer para a frente: o fecho costuma estar logo ali, e
       * crescer para trás engoliria palavras que a pessoa não selecionou */
      if (dep >= 0 && (ant < 0 || dep - fim <= ini - ant)) { fim = dep + mk.length; mudou = true; }
      else if (ant >= 0) { ini = ant; mudou = true; }
      else {
        /* não dá para equilibrar sem sair da linha: então ENCOLHE, deixando
         * o marcador solto de fora da marca. Melhor uma marca um pouco
         * menor do que uma que atravessa o resumo. */
        const solto = src.lastIndexOf(mk, fim - mk.length);
        if (solto > ini) { fim = solto; mudou = true; }
      }
    }
  }
  return { ini, fim };
}

function matNormalizar(s) {
  /* o mesmo conjunto de marcadores do matMapear, senão a busca procura uma
   * coisa e o mapa aponta para outra */
  return String(s || "")
    .replace(/^\s*(#{1,6}\s+|[-*]\s+)/gm, "")
    .replace(/(\*\*|==[!?]?|__)/g, "")
    .replace(/(^|[\s(])_([^_\n]{1,200})_(?=[\s).,;:!?]|$)/g, "$1$2")
    .replace(/\s+/g, " ").trim();
}

/* ONDE: "resumo" (padrão) ou "lei". As marcas são as MESMAS seis — a
 * pegadinha é justamente o que mais importa marcar na letra da lei, e
 * ter um jogo de marcas diferente em cada documento seria pedir para a
 * pessoa lembrar de duas convenções. */
/* DEVOLVE SE MARCOU DE VERDADE — false em cada recusa, true no sucesso.
 * Quem chama sem usar o retorno continua funcionando igual (a maioria);
 * é o que permite à nota por trecho (lei-ui.js) saber que a marcação
 * realmente aconteceu antes de abrir a caixa de texto por cima dela. */
function matMarcarSelecao(tipo, onde) {
  const naLei = onde === "lei";
  matLembrarSelecao(naLei ? "leiLeitura" : "matLeitura");
  const trecho = matSelGuardada;
  if (matAlvoDaSelecao(trecho).length < 3) { matRecusa("curta", trecho); return false; }
  const ta = $(naLei ? "leiTexto" : "matTexto");
  if (!ta) return false;
  const marca = MAT_MARCAS[tipo] || "==";

  const { plano, mapa, formulas, pares, marcas, prefixos } = matMapear(ta.value, naLei ? { lei: true } : null);
  /* a seleção da tela já é o texto visível; a que traz marcadores soltos ("Questão 2:** …", copiada do modo editar)
   * cai na normalização antiga, que os tira todos — só quando a primeira não acha nada */
  let alvo = [matAlvoDaSelecao(trecho), matNormalizar(trecho)].find((x) => x.length >= 3 && plano.indexOf(x) >= 0) || matAlvoDaSelecao(trecho);
  /* ÚLTIMA TENTATIVA: um "**" ou "==" SEM PAR (sobra de marcação antiga) aparece cru na leitura, e quem seleciona por
   * cima dele nem sempre o leva junto. Sem "*", "_" e "=" dos dois lados, o trecho se acha; a posição volta pelo índice. */
  let ondeBusca = plano, de = null;
  if (plano.indexOf(alvo) < 0) {
    const sp = matSemSinais(plano), sa = matSemSinais(alvo).txt.trim();
    if (sa.length >= 3 && sp.txt.indexOf(sa) >= 0) { ondeBusca = sp.txt; de = sp.idx; alvo = sa; }
  }

  /* TODAS as ocorrências, não só a primeira.
   * Era plano.indexOf(alvo): selecionar "transparência" numa linha quando a
   * MESMA palavra já estava marcada mais acima fazia o app olhar a
   * ocorrência de cima, ver o "==" e responder "já marcado" — recusando um
   * trecho que estava livre. */
  const ocorrencias = [];
  for (let k = ondeBusca.indexOf(alvo); k >= 0; k = ondeBusca.indexOf(alvo, k + 1))
    ocorrencias.push(k);
  if (!ocorrencias.length) { matRecusa("nao_achou", trecho, plano); return false; }

  /* (19.109.0) A FAIXA DA FONTE de uma ocorrência — sem cortar uma fórmula ao meio — e o que dela está LIVRE.
   * Marca não se aninha (o "==" de dentro fecharia a de fora): a parte que já tem marca fica como está, e só o resto
   * recebe a nova. "Já marcado" é quando não sobra nada livre. */
  const src0 = ta.value;
  const faixa = (p) => {
    const pa = de ? de[p] : p, pb = de ? de[p + alvo.length - 1] : p + alvo.length - 1;
    let a = mapa[pa], b = mapa[pb] + 1;
    formulas.forEach((f) => { if (f.a < b && f.b > a) { a = Math.min(a, f.a); b = Math.max(b, f.b); } });
    return { a, b };
  };
  const livres = (fx) => {
    let partes = [[fx.a, fx.b]];
    marcas.forEach((m) => {
      const nx = [];
      partes.forEach(([a, b]) => {
        if (m.b <= a || m.a >= b) { nx.push([a, b]); return; }
        if (m.a > a) nx.push([a, m.a]);
        if (m.b < b) nx.push([m.b, b]);
      });
      partes = nx;
    });
    /* sem os espaços das pontas: a parte livre entre duas marcas não encosta nelas */
    return partes.map(([a, b]) => {
      while (a < b && /\s/.test(src0[a])) a++;
      while (b > a && /\s/.test(src0[b - 1])) b--;
      return [a, b];
    }).filter(([a, b]) => b > a && matTemConteudo(src0.slice(a, b)));
  };
  const jaMarcada = (p) => !livres(faixa(p)).length;
  /* =================================================================
   * QUAL DAS OCORRÊNCIAS — POR ORDEM, NÃO POR ESTIMATIVA
   *
   * A leitura contou quantas vezes o trecho aparece ANTES do ponto onde
   * a seleção começou. Esse número é o mesmo nos dois textos, porque não
   * depende de comprimento — e comprimento era exatamente o que a regra
   * antiga, de proporção, supunha igual entre o texto renderizado e o
   * guardado. Não é igual, e nunca foi.
   *
   * E SE A OCORRÊNCIA ESCOLHIDA JÁ ESTIVER MARCADA, ISSO É UM "NÃO".
   * A regra antiga procurava outra livre — e marcava um trecho
   * DIFERENTE do que estava selecionado, sem dizer nada. Recusar é a
   * resposta honesta: você apontou para um trecho que já tem marca. */
  let escolhida = -1;
  if (matSelOrdinal >= 0 && matSelOrdinal < ocorrencias.length) {
    const p = ocorrencias[matSelOrdinal];
    if (jaMarcada(p)) { matRecusa("ja_marcado", trecho); return false; }
    escolhida = p;
  } else {
    /* leitura não soube dizer qual (seleção fora dos leitores, ou nó que
     * a contagem não alcançou): a primeira livre, como sempre foi */
    const livre = ocorrencias.find((p) => !jaMarcada(p));
    escolhida = livre === undefined ? -1 : livre;
  }
  if (escolhida < 0) { matRecusa("ja_marcado", trecho); return false; }
  const pos = escolhida;

  const fx0 = faixa(pos);
  const partesLivres = livres(fx0);
  const parcial = partesLivres.length !== 1 || partesLivres[0][0] !== fx0.a || partesLivres[0][1] !== fx0.b;
  /* A checagem de "já marcado" mudou de lugar: agora ela decide QUAL
   * ocorrência usar, em vez de recusar tudo por causa da primeira. Esta
   * linha também tinha um resquício: a regex /==[!?]?$/ não conhecia os
   * marcadores §, * e ~ criados na v8.79, então marca de lei ou de prova
   * não era reconhecida como marca. */
  /* MARCA QUE ATRAVESSA LINHAS FECHA EM CADA UMA.
   * A leitura é montada linha a linha: um "==?" numa linha e o "==" de
   * fecho na seguinte não formam marca nenhuma — as duas aparecem LITERAIS
   * na tela. Então cada linha recebe a sua própria marca.
   *
   * E cada linha é equilibrada SOZINHA. Equilibrar o bloco inteiro de uma
   * vez dava paridade certa no total e errada em cada linha: a soma de dois
   * negritos ímpares é par. */
  const pedacos = [];
  partesLivres.forEach(([ini0, fim0]) => {
    let p = ini0;
    while (p < fim0) {
      const nl = ta.value.indexOf("\n", p);
      const q = nl < 0 || nl >= fim0 ? fim0 : nl;
      if (q > p) pedacos.push([p, q]);
      p = q + 1;
    }
  });
  /* "==*" GRUDADO EM "**" NÃO É MARCA NENHUMA.
   *
   * O sufixo de "caiu na prova" é um asterisco, e a regra que o
   * reconhece exige que ele NÃO seja seguido de outro — senão "==**"
   * (destaque com negrito dentro, que é comum) viraria marca de prova.
   * Marcar uma linha que começa em negrito produzia "==***", que cai
   * fora dessa regra: a marca não pintava, o asterisco ficava contado
   * como negrito solto e o "consertar marcação" acendia no primeiro uso
   * do botão.
   *
   * Tentei antes empurrar os "**" para fora da marca. Funcionava no
   * caso da tela e quebrava outro: seleção que ATRAVESSA um negrito
   * (abre antes, fecha depois) ficava com um "**" ímpar lá dentro — os
   * testes M12, M13, M17 e M18 pegaram na hora.
   *
   * O conserto certo é menor: separar os dois com um espaço. O "*" do
   * sufixo deixa de ter outro "*" atrás, o negrito continua exatamente
   * como estava, e nada mais no texto muda. */
  /* (19.109.0) E NÃO SÓ O ASTERISCO: o destaque ("==", sem sufixo) seguido de um texto que começa com "~", "*", "!",
   * "?", "§" ou "@" vira OUTRA marca — "==~(p ∧ q)…" é lida como pegadinha, "==*Regra:*…" como prova. O mesmo
   * espaço separa. E um "=" na ponta do texto encostaria no "==" da marca. */
  const semColisao = (txt) => {
    let x = txt;
    if ((marca === "==" && /^[!?\u00a7*~@=]/.test(x)) || (marca.slice(-1) === "*" && x.slice(0, 1) === "*") || /^=/.test(x)) x = " " + x;
    if (/=$/.test(x)) x += " ";
    return x;
  };

  let saida = "", cursor = 0, marcados = 0;
  pedacos.forEach(([a00, b0]) => {
    /* a marca não começa no "1. " da lista: a linha deixaria de ser lista */
    let a0 = a00;
    prefixos.forEach((x) => { if (a0 >= x.a && a0 < x.b) a0 = x.b; });
    if (b0 <= a0) return;
    let f = matEquilibrarPares(matEquilibrar(ta.value, a0, b0), pares);
    /* crescer para equilibrar não pode invadir uma marca que já existe */
    if (marcas.some((m) => m.a < f.fim && m.b > f.ini)) f = { ini: a0, fim: b0 };
    const txt = ta.value.slice(f.ini, f.fim);
    if (!matTemConteudo(txt)) return;      /* linha em branco ou só marcação */
    if (f.ini < cursor) return;            /* já coberto pelo pedaço anterior */
    /* marca encostada em outra ("…====…") não se lê: um espaço entre elas */
    const colaAntes = ta.value.slice(Math.max(0, f.ini - 2), f.ini) === "==";
    const colaDepois = ta.value.slice(f.fim, f.fim + 2) === "==";
    saida += ta.value.slice(cursor, f.ini) + (colaAntes ? " " : "") + marca + semColisao(txt) + "==" + (colaDepois ? " " : "");
    cursor = f.fim;
    marcados++;
  });
  if (!marcados) { matRecusa("nao_achou", trecho, plano); return false; }
  saida += ta.value.slice(cursor);
  ta.value = saida;
  /* NÃO grava aqui. Grifar é experimentar: a pessoa marca, olha, desfaz,
   * marca de novo. Gravar a cada clique tira dela a chance de desistir. */
  matSelGuardada = "";
  matReg("marca", "marcado (" + tipo + ")" + (naLei ? " na lei" : ""),
    trecho.slice(0, 60)
    + " · ocorrência " + (ocorrencias.indexOf(pos) + 1) + " de " + ocorrencias.length + (parcial ? " · só a parte livre" : ""));
  if (naLei) {
    leiSujo = true;
    leiTrocarModo("ler");
    if ($("leiEstado")) $("leiEstado").textContent = t(parcial ? "mat_marcado_parcial" : "mat_marcado_nao_salvo");
    /* (19.183.0) na lei já gravada, o grifo se grava sozinho (o rodapé com "gravar" saiu) */
    if (typeof leiGrifoGravar === "function" && leiGrifoGravar() && parcial && $("leiEstado")) $("leiEstado").textContent = t("lei_grifo_salvo_parcial");
    return true;
  }
  matSujo = true;
  matTrocarModo("ler");
  $("matEstado").textContent = t(parcial ? "mat_marcado_parcial" : "mat_marcado_nao_salvo");
  return true;
}

/* =====================================================================
 * LIMPAR MARCAS — com escolha, e sem levar dica e questão junto
 *
 * Antes: um clique apagava TODAS as marcas do resumo, sem perguntar e sem
 * mostrar o quê. Duas consequências:
 *  · não dava para tirar só o amarelo e manter o azul;
 *  · apagar uma marca de dúvida some com ela da lista, e a dica ou a
 *    questão presa àquele trecho fica órfã — o trabalho continua gravado,
 *    mas sem porta de entrada.
 * Agora as marcas com dica ou questão vêm DESMARCADAS e sinalizadas.
 * ===================================================================== */
const MAT_ROTULO_MARCA = { "==": "destaque", "==!": "importante", "==?": "duvida",
                           "==§": "lei", "==*": "prova", "==~": "pegadinha",
                           "==@": "nota" };

function matMarcasNoTexto(chave, campo) {
  const s = matTextoVivo(chave, campo || "texto");
  const re = new RegExp("==" + MAT_SUF + "((?:[^=\\n]|=(?!=))+)==", "g");
  const fora = [];
  let mm;
  while ((mm = re.exec(s)) !== null) {
    const abre = mm[0].slice(0, mm[0].length - mm[1].length - 2);
    const limpo = String(mm[1]).replace(/(\*\*|__|_)/g, "").trim();
    fora.push({
      pos: mm.index, inteiro: mm[0], miolo: mm[1], abre,
      tipo: MAT_ROTULO_MARCA[abre] || "destaque",
      trecho: limpo,
      temDica: !!matDicaDe(chave, limpo),
      temQuestao: !!matQuestaoDe(chave, limpo),
    });
  }
  return fora;
}

async function matLimparMarcas() {
  if (!matAtual) return;
  const marcas = matMarcasNoTexto(matAtual.chave, "texto");
  if (!marcas.length) { await uiAlert(t("lm_nenhuma")); return; }

  const box = $("lmLista");
  box.innerHTML = "";
  const caixas = [];
  marcas.forEach((mk, i) => {
    const li = document.createElement("label");
    li.className = "lm-item" + (mk.temDica || mk.temQuestao ? " lm-guardado" : "");
    const cb = document.createElement("input");
    cb.type = "checkbox";
    /* trecho com dica ou questão NÃO vem marcado: apagar por descuido é o
     * que faz perder trabalho, e o descuido mora no "marcar tudo". */
    cb.checked = !(mk.temDica || mk.temQuestao);
    caixas.push({ cb, mk });
    const corpo = document.createElement("span");
    corpo.className = "lm-corpo";
    const tp = document.createElement("span");
    tp.className = "lm-tipo m-" + mk.tipo;
    tp.textContent = t("mat_marca_" + mk.tipo) || mk.tipo;
    const tx = document.createElement("span");
    tx.className = "lm-txt";
    tx.textContent = mk.trecho.slice(0, 160);
    corpo.append(tp, tx);
    if (mk.temDica || mk.temQuestao) {
      const av = document.createElement("span");
      av.className = "lm-aviso";
      av.textContent = mk.temDica && mk.temQuestao ? t("lm_tem_ambos")
        : mk.temDica ? t("lm_tem_dica") : t("lm_tem_questao");
      corpo.append(av);
    }
    li.append(cb, corpo);
    box.append(li);
  });

  const contar = () => {
    const n = caixas.filter((c) => c.cb.checked).length;
    $("lmResumo").textContent = t("lm_resumo", { n, total: marcas.length });
    $("btnLmOk").disabled = !n;
  };
  caixas.forEach((c) => { c.cb.onchange = contar; });
  $("btnLmTodas").onclick = () => { caixas.forEach((c) => { c.cb.checked = true; }); contar(); };
  $("btnLmNenhuma").onclick = () => { caixas.forEach((c) => { c.cb.checked = false; }); contar(); };
  contar();

  const vai = await new Promise((resolve) => {
    const fim = (v) => {
      $("btnLmOk").onclick = null; $("btnLmNao").onclick = null;
      if ($("dlgLimparMarcas").open) $("dlgLimparMarcas").close();
      resolve(v);
    };
    $("btnLmOk").onclick = () => fim(true);
    $("btnLmNao").onclick = () => fim(false);
    abrirModal("dlgLimparMarcas");
  });
  if (!vai) return;

  /* de trás para frente: tirar uma marca move tudo que vem depois */
  const tirar = caixas.filter((c) => c.cb.checked).map((c) => c.mk)
    .sort((a, b) => b.pos - a.pos);
  const ta = $("matTexto");
  let s = ta.value;
  let n = 0;
  tirar.forEach((mk) => {
    if (s.slice(mk.pos, mk.pos + mk.inteiro.length) !== mk.inteiro) return;
    s = s.slice(0, mk.pos) + mk.miolo + s.slice(mk.pos + mk.inteiro.length);
    n++;
  });
  ta.value = s;
  matSujo = true;                    /* também é rascunho: dá para desistir */
  matTrocarModo("ler");
  $("matEstado").textContent = t("mat_marcas_limpas_nao_salvo");
  matReg("marca", "marcas retiradas em lote",
         n + " de " + marcas.length
         + " · preservadas com dica/questão: "
         + marcas.filter((x) => x.temDica || x.temQuestao).length);
}

/* Confirmação que dá para ver sem procurar.
 * O carimbo "salvo às HH:MM:SS" existia, mas fica embaixo da barra de
 * marcação — longe do botão e fácil de não notar. Aqui o próprio botão
 * responde por um instante, que é onde o olho já está. */
function matPiscarSalvo() {
  ["btnMatSalvar", "btnMatSalvarEstadoTopo"].forEach((id) => {
    const b = $(id);
    if (!b) return;
    if (b._voltar) { clearTimeout(b._voltar); b.textContent = b._rot || b.textContent; }
    b._rot = b._rot || b.textContent;
    b.textContent = t("mat_salvo_ok");
    b.classList.add("btn-salvo");
    b._voltar = setTimeout(() => {
      b.textContent = b._rot;
      b.classList.remove("btn-salvo");
      b._voltar = null;
    }, 1800);
  });
}

function matSalvarEstado() {
  if (!matAtual) return false;
  matSecaoSincronizar();
  /* a dica em edição entra junto: é o mesmo gesto de "guardar o que fiz" */
  try { matSalvarDicasPendentes(); } catch (e) {}
  matGravar(matAtual.chave, $("matTexto").value,
    { disciplina: matAtual.disciplina, topico: matAtual.topico });
  matSujo = false;
  $("matEstado").textContent = t("mat_estado_salvo",
    { d: new Date().toLocaleTimeString() });
  matReg("salvar", "resumo salvo",
         (matAtual && matAtual.topico) + " · "
         + String($("matTexto").value || "").length + " caracteres");
  matPiscarSalvo();
  /* o cabeçalho da própria tela, e não só a lista atrás dela: era ele
   * que continuava dizendo "ainda sem material" depois de salvar */
  matPintarSub();
  matRender();
  /* (19.66.0) salvou com LaTeX? oferece converter (salvo já está; se aceitar, salva de novo com os símbolos) */
  try { if (typeof matFormulasOferecer === "function") setTimeout(() => { matFormulasOferecer("salvar"); }, 0); } catch (e) {}
  return true;
}

/* Fechar com marcação pendente pergunta antes.
 * A alternativa — descartar calado — é a mesma família de erro que apagou
 * 137 cartões: trabalho que some sem ninguém dizer nada. E salvar sozinho
 * também não serve, porque aí "não salvar" deixa de existir. */
async function matFechar() {
  if (matSujo) {
    /* TRÊS saídas, não duas. O uiConfirm só oferecia sim/não, e "não"
     * significava perder o trabalho — sem terceira opção para desistir de
     * fechar. Quem clica em fechar por engano no meio de uma leitura
     * marcada perdia tudo por um clique. */
    const r = await matPerguntarSaida();
    /* Esc e clique fora resolvem como "false". Aqui o padrão seguro é
     * FICAR: sair sem salvar precisa ser um clique deliberado, porque é o
     * único caminho que perde trabalho. */
    if (r !== "salvar" && r !== "sair") return;
    if (r === "salvar") matSalvarEstado();
    else reg("MATERIAL", "marcação descartada ao fechar",
             matAtual && matAtual.topico);
  }
  matSujo = false;
  matSelGuardada = "";
  try { matRolSalvarAtual(); } catch (e) {}
  if (matCheia) matCheiaTrocar(false);
  $("dlgMaterial").close();
  matRolMostrado = null;
  matAtual = null;
}

/* "salvar e sair" · "sair sem salvar" · "continuar aqui" */
function matPerguntarSaida() {
  return new Promise((resolve) => {
    if (typeof uiEscolha === "function") {
      uiEscolha(t("mat_saida_tit"), [
        { valor: "salvar", rot: t("mat_saida_salvar"), classe: "btn-verde" },
        { valor: "sair", rot: t("mat_saida_sair"), classe: "btn-cinza" },
        { valor: "cancelar", rot: t("mat_saida_cancelar"), classe: "btn-cinza" },
      ]).then(resolve);
      return;
    }
    Promise.resolve(uiConfirm(t("mat_fechar_sem_salvar")))
      .then((sim) => resolve(sim ? "salvar" : "sair"));
  });
}

/* ------------------------------------------------------------------
 * MARCADOR DE PÁGINA
 * Resumo de vinte telas sem marcador vira "onde eu estava?" toda vez. O
 * marcador guarda a POSIÇÃO NO TEXTO (não o pixel): mudar o tamanho da
 * letra ou marcar um trecho não desloca o lugar guardado.
 * ------------------------------------------------------------------ */
function matPorMarcador() {
  if (!matAtual) return;
  const ta = $("matTexto");
  /* EM LEITURA, O CURSOR DO TEXTAREA NÃO SERVE.
   * O campo está escondido e o cursor fica onde o navegador deixou — ao
   * atribuir .value o Chrome põe no FIM, e o marcador ia sempre para a
   * última linha. Lendo, o lugar certo é o quanto da leitura já rolou. */
  let pos = 0;
  const lendo = matModo === "ler";
  const painel = $("matLeitura");
  if (lendo && painel && painel.scrollHeight > 0) {
    const alt = painel.clientHeight || 0;
    const total = Math.max(1, painel.scrollHeight - alt);
    const fracao = Math.min(1, Math.max(0, (painel.scrollTop || 0) / total));
    pos = Math.round(fracao * String(ta.value || "").length);
  } else {
    pos = ta.selectionStart || 0;
  }
  const r = matResumos[matAtual.chave];
  if (!r) return;
  r.marcador = pos;
  r.marcadorEm = new Date().toISOString();
  matSujo = true;
  matReg("marcador", "marcador posto", "caractere " + pos + " · modo " + matModo);
  matTrocarModo(matModo);
  $("matEstado").textContent = t("mat_marcado_nao_salvo");
}

function matPintarMarcador() {
  const r = matAtual && matResumos[matAtual.chave];
  const tem = !!(r && r.marcador);
  const ir = $("btnMatIrMarcador");
  if (ir) ir.hidden = !tem;
  /* o mesmo botão existe na barra da tela cheia, e aparece pela mesma
   * regra: só quando há marcador para onde ir */
  const ir2 = $("btnMatCheiaIr");
  if (ir2) ir2.hidden = !tem;
  const info = $("matMarcadorInfo");
  if (!info) return;
  if (!tem) { info.textContent = ""; return; }
  const total = String((r && r.texto) || "").length || 1;
  info.textContent = t("mat_marcador_em", {
    p: Math.min(100, Math.round((r.marcador / total) * 100)) });
}

function matIrMarcador() {
  const r = matAtual && matResumos[matAtual.chave];
  if (!r || !r.marcador) return;
  const ta = $("matTexto");
  if (!$("matTexto").hidden) {
    ta.focus();
    ta.selectionStart = ta.selectionEnd = r.marcador;
    /* rolar até lá: sem isto o cursor vai para o lugar certo e a tela fica
     * onde estava, que é o mesmo que não ir */
    const antes = ta.value.slice(0, r.marcador).split("\n").length;
    ta.scrollTop = Math.max(0, (antes - 3) * 22);
  }
  const alvo = $("matLeitura") && $("matLeitura").querySelector
    ? $("matLeitura").querySelector(".mat-marcador") : null;
  if (alvo && alvo.scrollIntoView) alvo.scrollIntoView({ block: "center" });
  reg("MATERIAL", "voltei ao marcador", matAtual.topico);
}

function matRegistrarLeitura() {
  if (!matAtual) return;
  const txt = $("matTexto").value;
  const palavras = (txt.match(/\S+/g) || []).length;
  const min = Math.max(5, Math.round(palavras / 200));
  /* PESOS DE VERDADE, não zeros.
   * Este item era montado à mão com bruto: 0 e sem disciplinaPeso — o
   * registro saía como "peso undefined×undefined" e o diário guardava peso
   * zero para o estudo, o que estraga toda conta por peso depois. Aqui ele
   * é procurado no plano; só se não existir é que vira item avulso. */
  let item = null;
  try {
    const r = lerEdital($("editalTexto").value);
    const plano = montarPlano(r, { horas: Number($("edHoras").value) || r.cfg.horas,
      prova: $("edProva").value, feitos: edProgresso });
    item = edAcharItemDoTopico(plano.itens, matAtual.chave);
  } catch (e) { item = null; }
  if (item) item = Object.assign({}, item, { minutos: min });
  else item = { disciplina: matAtual.disciplina, nome: matAtual.topico,
                chave: matAtual.chave, minutos: min, bruto: 0,
                disciplinaPeso: null, peso: null, avulso: true };
  /* PERGUNTA ANTES. NÃO FECHA O TÓPICO SOZINHO.
   *
   * Antes daqui saía um edMarcar direto: o app estimava o tempo pelo
   * tamanho do texto (palavras ÷ 200) e dava o assunto por ESTUDADO com
   * esse número. Ler 13 mil caracteres virava "9 minutos" e fechava um
   * tópico planejado para uma hora — um clique apagava o item da agenda
   * com um tempo que ninguém informou.
   *
   * O tempo estimado continua útil como SUGESTÃO, mas quem sabe quanto
   * tempo passou lendo é quem leu. Abre o registro de estudo de sempre,
   * já com a forma "resumo" marcada e os minutos sugeridos, e a decisão
   * de fechar ou não o tópico é de quem confirma. */
  /* O RESUMO FICA ABERTO.
   * Antes daqui saía um close(): registrar a leitura fechava o texto
   * que se acabou de ler. Quem registra costuma querer continuar ali —
   * marcar mais um trecho, conferir uma dúvida, criar um cartão — e
   * tinha de reabrir o tópico inteiro para isso. O registro é uma
   * janela POR CIMA, como o painel de cartões já é. */
  if (typeof abrirRegistro !== "function") { uiAlert(t("mat_lido_sem_edital")); return; }
  abrirRegistro(item);
  if (typeof regDeLeitura === "function") regDeLeitura(min);
  reg("MATERIAL", "registro de leitura aberto: " + matAtual.topico,
      min + " min sugeridos, " + palavras + " palavras");
}

/* Colar já limpo. Duas portas: a área de transferência (um clique) e uma
 * caixa para colar à mão, porque ler a área de transferência exige permissão
 * e no Firefox e no Safari ela simplesmente não existe. */
/* LÊ A ÁREA DE TRANSFERÊNCIA PRESERVANDO A FORMATAÇÃO.
 * O que se copia de uma página traz a formatação em text/html; o texto puro
 * chega achatado, e é por isso que uma dica colada aparecia com "**" e "###"
 * à mostra. Aqui o HTML vem primeiro e vira a marcação do app.
 * Devolve "" quando o navegador não deixa ler — Firefox e Safari não têm
 * clipboard.read(), e nesse caso quem chama oferece a caixa para colar. */
async function matLerColagemFormatada() {
  let txt = "";
  try {
    if (navigator.clipboard && navigator.clipboard.read) {
      const itens = await navigator.clipboard.read();
      for (const it of itens) {
        if (it.types && it.types.includes("text/html")) {
          const b = await it.getType("text/html");
          txt = matHtmlParaMarcas(await b.text());
          break;
        }
      }
    }
  } catch (e) { txt = ""; }
  try {
    if (!txt && navigator.clipboard && navigator.clipboard.readText) {
      txt = await navigator.clipboard.readText();
    }
  } catch (e) { txt = ""; }
  return txt;
}

async function matColarDeFora() {
  let txt = "";
  /* primeiro o HTML, que é onde a formatação está; só depois o texto puro */
  try {
    if (navigator.clipboard && navigator.clipboard.read) {
      const itens = await navigator.clipboard.read();
      for (const it of itens) {
        if (it.types && it.types.includes("text/html")) {
          const b = await it.getType("text/html");
          txt = matHtmlParaMarcas(await b.text());
          break;
        }
      }
    }
  } catch (e) { txt = ""; }
  try {
    if (!txt && navigator.clipboard && navigator.clipboard.readText)
      txt = await navigator.clipboard.readText();
  } catch (e) { txt = ""; }
  if (!txt) {
    /* sem acesso à área de transferência: pede para colar na caixa */
    $("matColarTexto").value = "";
    abrirModal("dlgMatColar");
    $("matColarTexto").focus();
    return;
  }
  matAplicarColagem(txt);
}

function matAplicarColagem(txt) {
  const limpo = matLimparColagem(txt);
  if (!limpo) { uiAlert(t("mat_colar_vazio")); return; }
  const ta = matTA();
  /* NO CURSOR, e não no fim: antes a colagem ia sempre para o fim do resumo */
  const v = ta.value;
  const a = Math.min(ta.selectionStart == null ? v.length : ta.selectionStart, v.length);
  const b = Math.min(Math.max(a, ta.selectionEnd == null ? a : ta.selectionEnd), v.length);
  const antes = v.slice(0, a), depois = v.slice(b);
  const pre = !antes.trim() ? "" : (/\n\n$/.test(antes) ? "" : (/\n$/.test(antes) ? "\n" : "\n\n"));
  const pos = !depois.trim() ? "" : (/^\n\n/.test(depois) ? "" : (/^\n/.test(depois) ? "\n" : "\n\n"));
  const ini = !antes.trim() ? 0 : a;
  const novo = pre + limpo + pos;
  matTrocarTrecho(ta, ini, !depois.trim() ? v.length : b, novo, ini + novo.length, ini + novo.length);
  $("dlgMatColar").close();
  reg("MATERIAL", "colagem limpa", txt.length + " → " + limpo.length + " caracteres");
  /* (19.66.0) colou com LaTeX: primeiro o aviso da colagem, depois a oferta de converter as fórmulas */
  Promise.resolve(uiAlert(t("mat_colado", { n: limpo.split(/\n/).length }))).then(() => { try { matFormulasOferecer("colar"); } catch (e) {} });
}

function matGravarEditor() {
  if (!matAtual) return;
  matSecaoSincronizar();
  matGravar(matAtual.chave, $("matTexto").value,
    { disciplina: matAtual.disciplina, topico: matAtual.topico });
  reg("MATERIAL", "resumo salvo: " + matAtual.topico,
      matAtual.disciplina + " · " + $("matTexto").value.length + " caracteres");
  $("dlgMaterial").close();
  matAtual = null;
  matRender();
  if (typeof edRender === "function") edRender();
}

/* O botão que fecha o ciclo: o resumo vira material do prompt de cartões,
 * já com a disciplina como etiqueta. Sem isto o resumo seria um depósito. */
function matVirarCartoes() {
  if (!matAtual) return;
  const txt = $("matTexto").value;
  matGravar(matAtual.chave, txt, { disciplina: matAtual.disciplina, topico: matAtual.topico });
  const etiqueta = matAtual.disciplina.toLowerCase().replace(/\s+/g, "_");
  $("dlgMaterial").close();
  trocarModo("cartoes");
  abrirGerar(matAtual.topico + "\n\n" + txt + "\n\n[tags sugeridas: " + etiqueta + "]",
    { disciplina: matAtual.disciplina, topico: matAtual.topico });
  reg("MATERIAL", "resumo virou prompt de cartões", matAtual.topico);
  matAtual = null;
}

/* Agrupa concurso → disciplina → tópico. Com dezenas de resumos de dois ou
 * três concursos, uma lista plana ordenada por data vira um monte: o usuário
 * sabe o que procura (a matéria), não quando escreveu. */
/* TIPOS DE MATERIAL.
 * Um tópico pode ter resumo, cartões e lei seca ao mesmo tempo. Filtrar por
 * palavra nunca separaria as três coisas — "lei" aparece no texto de quase
 * todo resumo de Direito. Por isso são marcadores, derivados do conteúdo:
 * cartões e resumo o app sabe sozinho; "lei seca" é uma marca que a pessoa
 * põe, porque só ela sabe se aquilo é a letra da lei ou um comentário. */
/* A JURISPRUDÊNCIA É O QUARTO TIPO, e a diferença dela é onde mora.
 *
 * Resumo, cartões e lei seca são CAMPOS do registro do material: para
 * saber se existem, basta olhar o próprio x. Julgado mora em outra
 * gaveta (eac_juris), ligado ao tópico por chave — e é por isso que ele
 * ficou de fora até agora: a estante lista os registros de material, e
 * um tópico que só tem julgado não tem registro nenhum.
 *
 * Ficar de fora não era detalhe de exibição. Significava que o julgado
 * não contava como material estudado, não aparecia no filtro, e não era
 * achável pela busca — ou seja, estava guardado e fora do alcance de
 * quem o guardou. */
const MAT_TIPOS = ["resumo", "cartoes", "lei", "juris", "questoes"];

function matTemJuris(chave) {
  if (typeof jurChavesComJulgado !== "function") return false;
  const norm = typeof jurChaveComparavel === "function"
    ? jurChaveComparavel : matChaveNormal;
  return jurChavesComJulgado().has(norm(chave));
}

function matTiposDe(x) {
  const tipos = [];
  if (String(x.texto || "").trim()) tipos.push("resumo");
  if (String(x.cartoes || "").trim()) tipos.push("cartoes");
  /* "leiId" é o ponteiro para a biblioteca; "leiTexto" é o campo antigo,
   * que continua contando enquanto houver base não migrada. */
  if (String(x.leiTexto || "").trim() || x.leiSeca || x.leiId
      /* (v18.39.0) a lei ligada pela biblioteca de leis também: a linha já a mostrava (leiTem), a aba não a contava */
      || (typeof leiTem === "function" && x.chave && leiTem(x.chave))) tipos.push("lei");
  if (matTemJuris(x.chave)) tipos.push("juris");
  /* (v18.39.0) as questões do tópico também são material da estante (aba própria e botão na linha) */
  if (typeof qsContarDoTopico === "function" && qsContarDoTopico(x.chave) > 0) tipos.push("questoes");
  return tipos;
}

/* (v18.39.0) QUANTOS ITENS, E EM QUANTOS TÓPICOS. As abas diziam "⚖ Julgados · 4" (4 TÓPICOS) ao lado de linhas com
 * "13 julgado(s)": dois números de natureza diferente com a mesma cara. Agora a aba conta o que o nome dela diz — julgados,
 * cartões, leis, questões — e diz em quantos tópicos estão. Julgado e lei ligados a dois tópicos contam UMA vez. */
function matContarDoTipo(lista, tp) {
  const comTipo = (lista || []).filter((x) => matTiposDe(x).indexOf(tp) >= 0);
  const topicos = comTipo.length;
  let itens = topicos;
  if (tp === "cartoes") itens = comTipo.reduce((a, x) => a + matContarCartoes(x.chave), 0);
  else if (tp === "questoes") itens = comTipo.reduce((a, x) => a + (typeof qsContarDoTopico === "function" ? qsContarDoTopico(x.chave) : 0), 0);
  else if (tp === "juris") {
    const ids = new Set();
    comTipo.forEach((x) => { if (typeof jurDoTopico === "function") jurDoTopico(x.chave).forEach((j) => ids.add(j.id)); });
    itens = ids.size;
  } else if (tp === "lei") {
    const ids = new Set();
    comTipo.forEach((x) => {
      const ls = typeof leisDoTopico === "function" ? leisDoTopico(x.chave) : [];
      ls.forEach((l) => ids.add(l.id));
      if (x.leiId) ids.add(x.leiId);
      if (!ls.length && !x.leiId) ids.add("topico:" + x.chave);   /* lei colada à moda antiga: uma por tópico */
    });
    itens = ids.size;
  }
  return { itens, topicos };
}

/* ------------------------------------------------------------------
 * OS TÓPICOS QUE SÓ TÊM JULGADO
 *
 * matLista() nasce de matResumos: um tópico sem resumo e sem cartões
 * não está lá. Enquanto os julgados eram uma gaveta à parte isso não
 * doía; agora que eles são material, doeria muito — quem guardou seis
 * julgados de um tópico e nenhum resumo abriria a estante e a veria
 * vazia.
 *
 * A saída NÃO é gravar um registro de material vazio para cada tópico
 * com julgado. Isso criaria lixo permanente no armazenamento por causa
 * de uma decisão de tela, e um registro vazio reaparece em toda
 * contagem, todo backup e todo cálculo de cobertura. O que se monta
 * aqui é uma linha DE VISUALIZAÇÃO, viva só durante o desenho: ela não
 * é gravada, e some sozinha se o julgado for apagado.
 * ------------------------------------------------------------------ */
/* O texto pesquisável dos julgados de um tópico. Só é montado quando
 * há busca ativa — a lista inteira concatenada a cada repintura seria
 * trabalho jogado fora nas nove de cada dez vezes em que ninguém está
 * procurando nada. */
function matJurisTexto(chave) {
  if (typeof jurDoTopico !== "function" || !matTemJuris(chave)) return "";
  return jurDoTopico(chave)
    .map((j) => [jurTitulo(j), j.tese, j.resumo, (j.tags || []).join(" ")]
      .filter(Boolean).join(" "))
    .join(" ");
}

/* =====================================================================
 * DE QUE CONCURSO É UM TÓPICO QUE SÓ TEM JULGADO
 *
 * O grupo "Sem concurso registrado" do material recebia todo tópico que
 * tinha julgado e nenhum resumo. O resumo é gravado com o concurso do
 * edital aberto; o julgado NUNCA gravou concurso nenhum — então a linha de
 * visualização (matSoJuris) nascia com concurso "", e a SV 29 de um tópico
 * do ISS Caruaru aparecia como se não fosse de concurso algum.
 *
 * A resposta está nos editais cadastrados: se a disciplina e o tópico
 * aparecem em UM concurso só, é dele. Se aparecem em mais de um, o app não
 * chuta (a menos que um deles seja o concurso aberto agora); e se não
 * aparecem em nenhum, fica sem concurso — dizer "sem concurso" é
 * verdadeiro, dizer o concurso errado não é.
 *
 * Nada disso é GRAVADO: é inferência de tela, feita a cada desenho, e
 * acompanha o edital se ele mudar.
 * ===================================================================== */
function matIndiceConcursos() {
  const idx = new Map();
  if (typeof editais === "undefined" || !Array.isArray(editais)
      || typeof lerEdital !== "function") return idx;
  editais.forEach((e) => {
    let r = null;
    try { r = lerEdital(e.texto); } catch (x) { return; }
    const cc = String(((r && r.cfg) || {}).concurso || "").trim();
    if (!cc) return;
    ((r && r.disciplinas) || []).forEach((d) => (d.topicos || []).forEach((tp) => {
      const k = matChaveNormal(matChave(d.nome, tp.nome));
      const l = idx.get(k) || [];
      if (l.indexOf(cc) < 0) l.push(cc);
      idx.set(k, l);
    }));
  });
  return idx;
}

function matConcursoDoTopico(disciplina, topico, preferido, idx) {
  const lista = (idx || matIndiceConcursos())
    .get(matChaveNormal(matChave(disciplina, topico))) || [];
  if (lista.length === 1) return lista[0];
  if (lista.length > 1 && preferido && lista.indexOf(preferido) >= 0) return preferido;
  return "";
}

function matSoJuris() {
  if (typeof jurLista !== "function") return [];
  const vistas = new Set(Object.keys(matResumos).map(matChaveNormal));
  const porChave = new Map();
  /* o índice dos editais só é montado se algum julgado precisar dele */
  let indice = null;
  const concursoDe = (j, r) => {
    if (j.concurso) return j.concurso;
    if (!indice) indice = matIndiceConcursos();
    return matConcursoDoTopico(r.disciplina, r.topico,
      (typeof concursoAtual === "function" ? concursoAtual().nome : ""), indice);
  };
  jurLista().forEach((j) => {
    (j.topicos || []).forEach((c) => {
      const k = matChaveNormal(c);
      if (!k || vistas.has(k) || porChave.has(k)) return;
      const r = jurRotuloDe(j, c);
      if (!r.topico) return;      /* chave estropiada não vira linha */
      porChave.set(k, {
        chave: c, disciplina: r.disciplina, topico: r.topico,
        concurso: concursoDe(j, r), texto: "", cartoes: "",
        soJuris: true,
        criado: j.criado || "", tocado: j.tocado || j.criado || "",
      });
    });
  });
  return [...porChave.values()];
}

let matFEdital = "";
let matFDisc = "";
let matFTipos = [];

function matAgrupado(filtro) {
  const f = (filtro || "").trim().toLowerCase();
  const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const fe = norm(matFEdital), fd = norm(matFDisc);
  const casa = (x) => {
    /* o edital manda: escolhido ele, a disciplina é procurada só dentro dele */
    if (fe && norm(x.concurso).indexOf(fe) < 0) return false;
    if (fd && norm(x.disciplina).indexOf(fd) < 0) return false;
    if (matFTipos.length) {
      const tps = matTiposDe(x);
      if (!matFTipos.every((tp) => tps.indexOf(tp) >= 0)) return false;
    }
    /* A BUSCA TAMBÉM ENTRA NOS JULGADOS.
     * Procurar "confisco" e não achar o tópico onde está o julgado que
     * fala de confisco é o mesmo defeito de antes por outro caminho: o
     * material existe e não é alcançável. Só a tese e o resumo entram —
     * são o que a pessoa escreveu para ler; a ementa inteira encheria a
     * busca de casamentos que ela não pediu. */
    if (!f) return true;
    /* e nos CARTÕES: "procurei 'nonagesimal' e não achei" quando a palavra está num cartão do tópico */
    const meu = (x.topico + " " + x.disciplina + " "
      + (x.concurso || "") + " " + x.texto + " " + ((matResumos[x.chave] || {}).cartoes || "")).toLowerCase();
    if (meu.includes(f)) return true;
    return matJurisTexto(x.chave).toLowerCase().includes(f);
  };
  const arv = new Map();
  matListaCheia().filter(casa).forEach((x) => {
    const cc = x.concurso || "";
    if (!arv.has(cc)) arv.set(cc, new Map());
    const d = x.disciplina || "";
    if (!arv.get(cc).has(d)) arv.get(cc).set(d, []);
    arv.get(cc).get(d).push(x);
  });
  return arv;
}

let matFiltro = "";
let matFechados = {};

/* As sugestões saem do que EXISTE, não de uma lista fixa: material de um
 * concurso apagado não deve continuar sendo oferecido. */
/* Os selos de tipo, para a linha da lista dizer o que tem ali sem abrir. */
function matSelosDe(x) {
  const cx = document.createElement("span");
  cx.className = "mat-selos";
  matTiposDe(x).forEach((tp) => {
    const s = document.createElement("span");
    s.className = "mat-selo selo-" + tp;
    s.textContent = t("mat_tipo_" + tp);
    cx.append(s);
  });
  return cx;
}

function matPintarSugestoes() {
  /* a lista CHEIA: senão o filtro "jurisprudência" nasceria dizendo
   * "0" justamente nos tópicos que só têm julgado */
  const lista = matListaCheia();
  const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const encher = (id, valores) => {
    const dl = $(id);
    if (!dl) return;
    dl.innerHTML = "";
    valores.forEach((v) => {
      const o = document.createElement("option");
      o.value = v;
      dl.append(o);
    });
  };
  const eds = [];
  lista.forEach((x) => {
    const cc = (x.concurso || "").trim();
    if (cc && eds.indexOf(cc) < 0) eds.push(cc);
  });
  encher("matListaEditais", eds.sort());

  /* disciplinas SÓ do edital escolhido — é o motivo de o edital vir antes */
  const fe = norm(matFEdital);
  const discs = [];
  lista.forEach((x) => {
    if (fe && norm(x.concurso).indexOf(fe) < 0) return;
    const d = (x.disciplina || "").trim();
    if (d && discs.indexOf(d) < 0) discs.push(d);
  });
  encher("matListaDiscs", discs.sort());

  const cx = $("matTipos");
  if (!cx) return;
  cx.innerHTML = "";
  /* ABAS DE ESCOLHA ÚNICA: "Tudo" ou UM tipo. (v18.39.0) O número de cada tipo é de ITENS ("⚖ Julgados · 21"), e logo
   * abaixo da aba ativa uma linha diz em quantos tópicos ("21 julgados em 4 tópicos"); "Tudo" conta tópicos. */
  const ativo = matAbaAtiva();
  const contas = {};
  MAT_TIPOS.forEach((tp) => { contas[tp] = matContarDoTipo(lista, tp); });
  const frase = (tp) => t("mat_aba_itens", { n: contas[tp].itens, it: t("mat_un_" + tp), k: contas[tp].topicos });
  if ($("matAbaConta")) {
    $("matAbaConta").hidden = !ativo;
    $("matAbaConta").textContent = ativo ? MAT_ICONE[ativo] + " " + frase(ativo) : "";
  }
  [""].concat(MAT_TIPOS).forEach((tp) => {
    const n = tp ? contas[tp].itens : lista.length;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "mat-tipo " + (tp ? "tp-" + tp : "tp-tudo") + (ativo === tp ? " ativa" : "");
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", ativo === tp ? "true" : "false");
    b.textContent = (tp ? MAT_ICONE[tp] + " " + t("mat_aba_" + tp) : t("mat_aba_tudo")) + " · " + n;
    b.title = tp ? frase(tp) : t("mat_tipo_conta", { n });
    b.onclick = () => { matFTipos = tp ? [tp] : []; matRender(); };
    cx.append(b);
  });
  /* as ferramentas DO TIPO escolhido, logo abaixo das abas — e nenhuma em "Tudo" */
  const ferr = { cartoes: "matFerrCartoes", lei: "matFerrLei", juris: "matFerrJuris", resumo: "matFerrResumo", questoes: "matFerrQuestoes" };
  Object.keys(ferr).forEach((tp) => { const el = $(ferr[tp]); if (el) el.hidden = ativo !== tp; });
}

/* o ícone de cada tipo: o MESMO na aba, nas ferramentas e (M3) no botão da linha */
const MAT_ICONE = { resumo: "📄", cartoes: "🃏", lei: "§", juris: "⚖", questoes: "❓" };
/* a aba ativa: "" (Tudo) ou um tipo. matFTipos continua sendo a lista do filtro (o motor aceita mais de um); a tela só
 * escolhe um por vez. */
function matAbaAtiva() { return matFTipos.length === 1 ? matFTipos[0] : ""; }

/* Qual linha está com o menu aberto. UMA SÓ: dois menus abertos ao mesmo
 * tempo em linhas vizinhas se sobrepõem e a pessoa clica no item errado.
 * Guardado fora do desenho porque matRender() reconstrói a lista inteira
 * a cada mudança — dentro, o menu fecharia sozinho a cada repintura. */
let matMenuAberto = "";

function matMenuFechar() {
  matMenuAberto = "";
  const box = $("matLista");
  if (!box) return;
  const varrer = (el) => {
    /* Array.from: children e uma HTMLCollection, que nao tem forEach.
     * Sem isto, TODO clique na bancada de material lancava excecao. */
    Array.from(el.children || []).forEach((f) => {
      if (/(^| )mat-menu( |$)/.test(f.className || "")) f.hidden = true;
      varrer(f);
    });
  };
  varrer(box);
}

/* O menu de três pontos de uma linha. `outras` são {rot, dica, faz}. */
function matMenuLinha(chave, outras) {
  const cx = document.createElement("span");
  cx.className = "mat-menu-cx";
  if (!outras || !outras.length) return cx;

  const bt = document.createElement("button");
  bt.type = "button";
  bt.className = "btn-min mat-menu-bt";
  bt.textContent = "⋮";
  /* SÓ O SÍMBOLO NÃO DIZ NADA a quem usa leitor de tela nem a quem passa
   * o dedo em cima. O rótulo acessível diz o que há atrás. */
  bt.title = t("mat_menu_ajuda");
  bt.setAttribute("aria-label", t("mat_menu_ajuda"));
  bt.setAttribute("aria-haspopup", "true");

  const menu = document.createElement("div");
  menu.className = "mat-menu";
  menu.hidden = matMenuAberto !== chave;

  outras.forEach((o) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "mat-menu-item" + (o.cls ? " " + o.cls : "");
    b.textContent = o.rot;
    if (o.dica) b.title = o.dica;
    b.onclick = () => {
      /* FECHA ANTES DE AGIR: a ação costuma abrir outra janela, e um menu
       * aberto atrás dela reaparece quando a janela fecha, sem contexto. */
      matMenuFechar();
      try { o.faz(); } catch (e) {}
    };
    menu.append(b);
  });

  bt.onclick = () => {
    const abrir = menu.hidden;
    matMenuFechar();
    if (abrir) { matMenuAberto = chave; menu.hidden = false; }
  };
  bt.setAttribute("aria-expanded", menu.hidden ? "false" : "true");
  cx.append(bt, menu);
  return cx;
}


/* A FAIXA DO LIXO: quantos tópicos têm, no campo de cartões, texto que não é cartão — com a lista, "limpar" por tópico e
 * "limpar todos". Uma faixa só, no topo da lista, em vez de um aviso em cada linha. */
let matLixoAberto = false;
function matTopicosComLixo() {
  return Object.keys(matResumos).map((k) => ({ chave: k, x: matResumos[k], lx: matLixoNosCartoes(k) }))
    .filter((o) => o.lx.lixo > 0);
}
function matPintarAvisoLixo(box) {
  const com = matTopicosComLixo();
  if (!com.length) return null;
  const linhas = com.reduce((a, o) => a + o.lx.lixo, 0);
  const cx = document.createElement("div");
  cx.className = "mat-lixo-faixa";
  cx.setAttribute("role", "status");
  const tx = document.createElement("span");
  tx.textContent = t("mat_lixo_faixa", { n: com.length, l: linhas });
  const ver = document.createElement("button");
  ver.type = "button"; ver.className = "btn-min";
  ver.textContent = t(matLixoAberto ? "mat_lixo_esconder" : "mat_lixo_ver");
  ver.onclick = () => { matLixoAberto = !matLixoAberto; matRender(); };
  const todos = document.createElement("button");
  todos.type = "button"; todos.className = "btn-min";
  todos.textContent = t("mat_lixo_limpar_todos");
  todos.onclick = async () => {
    if (!(await uiConfirm(t("mat_lixo_conf_todos", { n: com.length, l: linhas })))) return;
    com.forEach((o) => matLimparLixoCartoes(o.chave));
    matRender();
  };
  cx.append(tx, document.createTextNode(" "), ver, todos);
  if (matLixoAberto) {
    const lista = document.createElement("div");
    lista.className = "mat-lixo-lista";
    com.forEach((o) => {
      const li = document.createElement("div");
      li.className = "mat-lixo-item";
      const nome = document.createElement("span");
      nome.textContent = (o.x.topico || o.chave) + " — " + t("mat_lixo_item", { n: o.lx.lixo, c: o.lx.cartoes });
      const bl = document.createElement("button");
      bl.type = "button"; bl.className = "btn-min";
      bl.textContent = t("mat_lixo_limpar");
      bl.onclick = async () => {
        if (!(await uiConfirm(t("mat_lixo_conf", { n: o.lx.lixo, c: o.lx.cartoes })))) return;
        matLimparLixoCartoes(o.chave);
        matRender();
      };
      li.append(nome, document.createTextNode(" "), bl);
      lista.append(li);
    });
    cx.append(lista);
  }
  box.append(cx);
  return cx;
}

/* "Dúvidas · 7": o botão diz quantas há — e some quando não há nenhuma (um atalho para uma lista vazia é ruído) */
function matPintarDuvidasBotao() {
  const b = $("btnDuvidas");
  if (!b) return;
  let n = 0;
  try { n = matDuvidas().length; } catch (e) { n = 0; }
  b.textContent = t("duv_btn_n", { n });
  b.hidden = !n;
}

/* O QUE O TÓPICO TEM — a mesma conta para a linha (M3) e para a ficha (M4) */
function matInfoTopico(x) {
  const tps = matTiposDe(x);
  return {
    temR: tps.indexOf("resumo") >= 0,
    nCart: matContarCartoes(x.chave),
    temL: tps.indexOf("lei") >= 0 || (typeof leiTem === "function" && !!leiTem(x.chave)),
    nJul: typeof jurContarDoTopico === "function" ? jurContarDoTopico(x.chave) : 0,
    chars: String(x.texto || "").length,
  };
}

/* =====================================================================
 * M4 — A FICHA DO TÓPICO
 *
 * Os quatro materiais de um tópico, um embaixo do outro, sempre na mesma ordem e com o ícone e a cor da sua aba:
 * 📄 Resumo · 🃏 Cartões · § Lei seca · ⚖ Julgados. O que existe diz quanto tem e abre; o que falta aparece tracejado,
 * com a ação de criar. Cada ação FECHA a ficha antes de abrir a sua janela — senão a ficha ficaria por baixo e
 * reapareceria ao fechar a outra, sem contexto.
 * ===================================================================== */
let matFichaAtual = null;
/* T1 — A FICHA É O CAMINHO ÚNICO: a mesma janela para o tópico inteiro e para cada ramo. Quem chega pela Agenda (o botão
 * "📚 materiais" ou a ficha de um ramo) ou por "Horas por assunto" cai aqui; o escopo (tópico ou um ramo) é escolhido no
 * topo e as linhas mudam com ele. opc = { ramos, ramo (id), item (do plano, para registrar), editalId }. */
let matFichaOpc = {};
let matFichaEscopo = "";
function matAbrirFicha(x, opc) {
  const dlg = $("dlgMatFicha");
  if (!dlg || !x) return null;
  matFichaAtual = x;
  matFichaOpc = Object.assign({}, opc || {});
  if (!matFichaOpc.ramos) {
    /* aberta pelo Material de estudo: os ramos vêm do edital aberto, quando o tópico está nele */
    let it = null;
    try { it = typeof edItemDoPlano === "function" ? edItemDoPlano(x.disciplina, x.topico) : null; } catch (e) { it = null; }
    matFichaOpc.ramos = (it && it.ramos && it.ramos.length) ? it.ramos : matRamosDaFonte(x.disciplina, x.topico);
    if (it && !matFichaOpc.item) matFichaOpc.item = it;
  }
  /* (19.112.0) sem ramo pedido (o Material de estudo, a agenda sem "ramo da vez"), a ficha volta no último escolhido
   * NESTE tópico — quem pede um ramo (o chip do Domínio, o "▶ Estudar" com a vez) continua mandando */
  /* (19.243.0) SEM RAMO PEDIDO, A FICHA ABRE NO TÓPICO INTEIRO. Voltar no último ramo escolhido (19.112.0) fazia a ficha
   * da LC 214 abrir em «LIVRO I» com "nenhum cartão ainda neste ramo" — e os 281 do tópico pareciam não existir. Quem pede
   * um ramo (o chip do Domínio, o "▶ Estudar" com a vez) continua mandando. */
  const pedido = matFichaOpc.ramo;
  matFichaEscopo = pedido && matFichaOpc.ramos.some((r) => r.id === pedido) ? pedido : "";
  const esc = $("matFichaEscopo");
  if (esc) { esc.scrollTop = 0; esc.scrollLeft = 0; }
  matPintarFicha();
  abrirModal("dlgMatFicha");
  dlg.onkeydown = matFichaTecla;
  /* (19.110.0) o ramo escolhido à vista na lista (com muitos ramos, ele pode estar lá embaixo) — e com o foco, para as
   * setas já funcionarem */
  if (matFichaOpc.ramos.length) matFichaFocarAtual();
  return dlg;
}
/* (19.112.0) O ÚLTIMO RAMO DE CADA TÓPICO: { chave: ramoId } ("" = o tópico inteiro), só neste aparelho */
const MAT_CH_FICHA_RAMO = "eac_ficha_ramo";
function matFichaRamoLembrado(chave) {
  try {
    const m = JSON.parse(localStorage.getItem(MAT_CH_FICHA_RAMO) || "{}");
    return Object.prototype.hasOwnProperty.call(m, chave) ? String(m[chave] || "") : null;
  } catch (e) { return null; }
}
function matFichaRamoLembrar(chave, id) {
  if (!chave) return;
  try {
    const m = JSON.parse(localStorage.getItem(MAT_CH_FICHA_RAMO) || "{}");
    delete m[chave];
    m[chave] = id || "";
    const ks = Object.keys(m);
    ks.slice(0, Math.max(0, ks.length - 300)).forEach((k) => delete m[k]);
    localStorage.setItem(MAT_CH_FICHA_RAMO, JSON.stringify(m));
  } catch (e) {}
}
function matFichaFocarAtual() {
  try {
    const esc = $("matFichaEscopo");
    const at = esc ? Array.from(esc.children).find((b) => b.getAttribute("aria-pressed") === "true") : null;
    if (!at) return null;
    if (at.focus) at.focus();
    if (at.scrollIntoView) at.scrollIntoView({ block: "nearest", inline: "nearest" });
    return at;
  } catch (e) { return null; }
}
/* (19.112.0) O PRÓXIMO RAMO: o mais fraco primeiro (a ordem do Domínio: vermelho, amarelo, não estudado, azul, verde),
 * depois o de maior peso, depois a ordem do edital. "ciclo" anda um passo nessa ordem (o botão); sem ele, o primeiro que
 * não é o atual (depois de registrar o atual). */
/* (19.266.0) OS RAMOS VISTOS (a lista de checagem do tópico): a marca própria de estudo de cada ramo, no edital dono —
 * lida do PROGRESSO (o item que a ficha guarda fica velho depois de um registro); sem progresso à mão, do item do plano
 * (r.visto). Set de ids. */
function matFichaVistos(x, ramos, edId, item) {
  const out = new Set();
  let prog = null;
  try {
    const abertoId = typeof editalAtual !== "undefined" ? String(editalAtual || "") : "";
    if ((!edId || String(edId) === abertoId) && typeof edProgresso !== "undefined") prog = edProgresso;
    else {
      const ed = (typeof editais !== "undefined" ? editais : []).find((e) => e && String(e.id) === String(edId));
      prog = ed ? (ed.progresso || {}) : null;
    }
  } catch (e) { prog = null; }
  if (!prog) {
    ((item && item.ramos) || []).forEach((r) => { if (r && r.visto) out.add(r.id); });
    return out;
  }
  const ch = String(x.chave || ((x.disciplina || "") + "›" + (x.topico || ""))).toLowerCase();
  (ramos || []).forEach((r) => { const m = prog[ch + "›#" + r.id]; if (m && (m.e === "feito" || m.e === "revisado")) out.add(r.id); });
  return out;
}
function matFichaOrdemRamos(x, ramos, edId) {
  const est = matFichaRamosEstado(x, ramos, edId);
  const vis = matFichaVistos(x, ramos, edId, typeof matFichaOpc !== "undefined" && matFichaOpc ? matFichaOpc.item : null);
  const ix = (nv) => { const i = typeof DOM_NIVEIS !== "undefined" ? DOM_NIVEIS.indexOf(nv) : -1; return i >= 0 ? i : (nv === "pulado" ? 99 : 2); };
  /* (19.270.0) A ORDEM ÚNICA: com o item do plano à mão, os não vistos seguem a ordem dele (edOrdemDosRamos — a mesma do
   * "por onde seguir" da agenda e do "▶ Estudar"); sem ela (tópico fora do plano), o domínio e o peso, como antes */
  const it = typeof matFichaOpc !== "undefined" && matFichaOpc ? matFichaOpc.item : null;
  const ordemIds = (it && Array.isArray(it.ramosOrdem)) ? it.ramosOrdem : null;
  const pos = (r, i) => { if (!ordemIds) return i; const k = ordemIds.indexOf(r.id); return k >= 0 ? k : 500 + i; };
  /* (19.266.0) os ainda NÃO VISTOS primeiro; os vistos depois, pelo domínio e o peso, como antes */
  return (ramos || []).map((r, i) => ({ r, i, v: vis.has(r.id) ? 1 : 0, o: pos(r, i), n: ix((est[r.id] || {}).nivel), p: Number(r.peso) || 0 }))
    .sort((a, b) => (a.v - b.v) || (a.v === 0 && ordemIds ? (a.o - b.o) : ((a.n - b.n) || (b.p - a.p) || (a.i - b.i)))).map((o) => o.r);
}
function matFichaProximoRamo(x, ramos, atual, edId, ciclo) {
  const ordem = matFichaOrdemRamos(x, ramos, edId);
  if (!ordem.length) return null;
  if (ciclo) {
    const i = ordem.findIndex((r) => r.id === atual);
    const prox = ordem[(i + 1) % ordem.length];
    return prox && prox.id !== atual ? prox : null;
  }
  return ordem.find((r) => r.id !== atual) || null;
}
/* registrado o ramo pela ficha, ela volta no PRÓXIMO (se nada mais estiver aberto: o registro pode abrir outra janela) */
function matFichaVoltarProximo(x, opc, feito) {
  try { if (typeof _modaisAbertos !== "undefined" && Array.from(_modaisAbertos).some((d) => d && d.open)) return null; } catch (e) {}
  const prox = matFichaProximoRamo(x, opc.ramos, feito, opc.editalId, false);
  if (!prox) return null;
  const reg0 = (typeof matObter === "function" && matObter(x.chave)) || {};
  return matAbrirFicha(Object.assign({}, x, reg0, { chave: x.chave, disciplina: x.disciplina, topico: x.topico }),
    Object.assign({}, opc, { ramo: prox.id, aposRegistro: feito }));
}
/* (19.112.0) O TECLADO: ↑/↓ (e ←/→ na faixa do celular) trocam o ramo; Enter no ramo escolhido abre o resumo dele */
let matFichaAcaoResumo = null;
function matFichaTecla(ev) {
  const ramos = (matFichaOpc && matFichaOpc.ramos) || [];
  if (!ev || !ramos.length) return false;
  const tg = ev.target || {};
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName || "") || tg.isContentEditable) return false;
  const k = ev.key;
  const passo = (k === "ArrowDown" || k === "ArrowRight") ? 1 : (k === "ArrowUp" || k === "ArrowLeft") ? -1 : 0;
  if (passo) {
    const ids = [""].concat(ramos.map((r) => r.id));
    const i = ids.indexOf(matFichaEscopo);
    const j = Math.max(0, Math.min(ids.length - 1, i + passo));
    if (ev.preventDefault) ev.preventDefault();
    if (j !== i) matFichaEscolher(ids[j]);
    return true;
  }
  if (k === "Enter" && /(^| )mat-ficha-esc( |$)/.test(tg.className || "") && tg.getAttribute && tg.getAttribute("aria-pressed") === "true"
      && typeof matFichaAcaoResumo === "function") {
    if (ev.preventDefault) ev.preventDefault();
    matFichaAcaoResumo();
    return true;
  }
  return false;
}
/* (19.110.0) O QUE CADA RAMO TEM, para a lista de ramos da ficha — a cor do domínio e as mesmas contas das linhas da ficha
 * (resumo: a seção do ramo; cartões: a etiqueta; questões e julgados: os LIGADOS ao ramo). "" é o tópico inteiro. */
const MAT_FICHA_ICS = ["resumo", "cartoes", "questoes", "juris"];
function matFichaRamosEstado(x, ramos, edId) {
  const out = {};
  const inf = matInfoTopico(x);
  const pega = (fn, vazio) => { try { return fn(); } catch (e) { return vazio; } };
  const niv = pega(() => (typeof domNiveisDosRamos === "function" ? domNiveisDosRamos(x.disciplina, x.topico, x.chave, edId) : null), null) || { nivel: null, ramos: {} };
  const mat = pega(() => (typeof ramMaterialDoTopico === "function" ? ramMaterialDoTopico(x.chave, ramos) : {}), {});
  const qR = pega(() => (typeof qsContarPorRamo === "function" ? qsContarPorRamo(x.chave) : {}), {});
  const jR = pega(() => (typeof jurContarPorRamo === "function" ? jurContarPorRamo(x.chave) : {}), {});
  const nQ = pega(() => (typeof qsContarDoTopico === "function" ? qsContarDoTopico(x.chave) : 0), 0);
  const texto = String(x.texto || "");
  out[""] = { nivel: niv.nivel, resumo: inf.temR ? 1 : 0, cartoes: inf.nCart, questoes: nQ, juris: inf.nJul };
  (ramos || []).forEach((r) => {
    const sec = pega(() => matTextoDaSecao(texto, r.id, ramos), "");
    out[r.id] = { nivel: niv.ramos[r.id] || null, resumo: sec && sec.trim() ? 1 : 0,
      cartoes: (mat[r.id] || {}).cartoes || 0, questoes: qR[r.id] || 0, juris: jR[r.id] || 0 };
  });
  return out;
}
/* (19.111.0) o tamanho do resumo em poucas letras: "820 caracteres", "1,5 mil caracteres", "25 mil caracteres" */
function matFichaTam(c) {
  const n = Number(c) || 0;
  if (n < 1000) return t("mat_tamanho", { c: n });
  const k = n >= 10000 ? Math.round(n / 1000) : Math.round(n / 100) / 10;
  return t("mat_ficha_mil_car", { n: String(k).replace(".", t("mat_ficha_dec")) });
}
/* o balão do botão do ramo: a cor em palavras e o que ele tem */
function matFichaRamoDica(e) {
  const tem = [];
  if (e.resumo) tem.push(MAT_ICONE.resumo + " " + t("dom_mat_resumo"));
  if (e.cartoes) tem.push(MAT_ICONE.cartoes + " " + e.cartoes);
  if (e.questoes) tem.push(MAT_ICONE.questoes + " " + e.questoes);
  if (e.juris) tem.push(MAT_ICONE.juris + " " + e.juris);
  return [e.nivel && e.nivel !== "pulado" ? t("dom_n_" + e.nivel) : "", tem.length ? t("mat_ficha_esc_tem", { l: tem.join(" · ") }) : t("mat_ficha_esc_nada")]
    .filter(Boolean).join(" · ");
}
/* (19.201.0) trocou o ramo pela lista: o alto da coluna do material pisca uma vez — o olho vai da lista ao material */
let matFichaTrocou = false;
function matFichaEscolher(id) {
  matFichaTrocou = (id || "") !== matFichaEscopo;
  matFichaEscopo = id || "";
  if (matFichaOpc) matFichaOpc.aposRegistro = "";
  if (matFichaAtual) matFichaRamoLembrar(matFichaAtual.chave, matFichaEscopo);
  matPintarFicha();
  matFichaFocarAtual();
}
function matFichaEscopoAtual() { return matFichaEscopo; }
/* (19.271.0) abre a lei do tópico no 1º artigo da faixa do ramo */
function matFichaIrArtigos(x, ramo) {
  if (!x || !ramo) return false;
  const num = typeof ramPrimeiroArtigo === "function" ? ramPrimeiroArtigo(ramo) : "";
  let l = null;
  try { l = typeof leiDoTopicoAtual === "function" ? leiDoTopicoAtual(x.chave) : null; } catch (e) { l = null; }
  try { reg("MATERIAL", "ficha: ir aos artigos do ramo", (x.topico || "") + " › " + ramo.nome + " · " + (typeof ramFaixaTexto === "function" ? ramFaixaTexto(ramo) : "") + (l ? " · " + l.nome : " · sem lei")); } catch (e) {}
  if (!l || !num) { leiAbrir(x.disciplina, x.topico); return false; }
  return leiAbrirNoArtigo(x.disciplina, x.topico, l.id, num);
}
function matPintarFicha() {
  const dlg = $("dlgMatFicha");
  const x = matFichaAtual, o = matFichaOpc || {};
  if (!dlg || !x) return;
  const ramos = o.ramos || [];
  const ramo = matFichaEscopo ? ramos.find((r) => r.id === matFichaEscopo) : null;
  const inf = matInfoTopico(x);
  /* (19.111.0) o título é só o tópico, numa linha (o nome inteiro no balão); o ramo escolhido aparece no alto da coluna
   * do material — antes ele vinha no título E no botão, e o título ocupava 4 linhas */
  $("matFichaTit").textContent = x.topico || x.chave;
  $("matFichaTit").title = (x.topico || x.chave) + (ramo ? " › " + ramo.nome : "");
  $("matFichaSub").textContent = [x.concurso, x.disciplina].filter(Boolean).join(" › ")
    + (x.tocado ? " · " + t("mat_atualizado", { d: new Date(x.tocado).toLocaleDateString() }) : "");
  /* o escopo: "Tópico inteiro" e um botão por ramo — o mesmo lugar para os dois */
  /* (v18.91.0) o próximo passo pelo Domínio: a cor, o porquê e a ação que mais ajuda (fecha a ficha antes de agir) */
  if (typeof domPassoPintar === "function") {
    try { domPassoPintar($("matFichaPasso"), x.disciplina, x.topico, x.chave, o.editalId || "", () => { if ($("dlgMatFicha").open) $("dlgMatFicha").close(); }); }
    catch (e) { if ($("matFichaPasso")) $("matFichaPasso").hidden = true; }
  }
  /* (19.110.0) A LISTA DE RAMOS: a bolinha com a cor do domínio, o nome e quatro ícones (resumo, cartões, questões,
   * julgados), acesos quando o ramo tem — o que falta se vê sem abrir ramo por ramo. Os ícones e a bolinha são
   * elementos vazios (o desenho vem do CSS): o texto do botão continua sendo só o nome. */
  const esc = $("matFichaEscopo");
  const corpo = $("matFichaCorpo");
  if (corpo) corpo.classList.toggle("com-ramos", !!ramos.length);
  if (esc) {
    const rolY = esc.scrollTop || 0, rolX = esc.scrollLeft || 0;
    esc.innerHTML = "";
    esc.hidden = !ramos.length;
    /* (19.201.0) AS DUAS COLUNAS COM NOME: "Escolha o ramo" em cima da lista (o rótulo vem do CSS, pelo data-rot: os
     * botões da lista continuam sendo só os ramos) e "Material de" em cima do escolhido — quem chega desatento vê que a
     * lista manda no que aparece ao lado */
    /* (19.266.0) a lista de checagem à vista: quantos ramos vistos no rótulo da coluna, ✓ em cada visto */
    const vistos = ramos.length ? matFichaVistos(x, ramos, o.editalId, o.item) : new Set();
    const rotCol = ramos.length ? t("mat_ficha_col_ramos_vistos", { f: ramos.filter((r) => vistos.has(r.id)).length, n: ramos.length }) : t("mat_ficha_col_ramos");
    esc.setAttribute("data-rot", rotCol);
    esc.setAttribute("aria-label", rotCol);
    const est = ramos.length ? matFichaRamosEstado(x, ramos, o.editalId) : {};
    [{ id: "", nome: t("mat_ficha_topico_todo") }].concat(ramos).forEach((r) => {
      const e = est[r.id || ""] || {};
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn-min mat-ficha-esc" + (r.id ? "" : " mat-ficha-esc-todo");
      b.setAttribute("aria-pressed", r.id === matFichaEscopo ? "true" : "false");
      const nv = e.nivel && e.nivel !== "pulado" ? e.nivel : "";
      const dot = document.createElement("i");
      dot.className = "mat-ficha-dot" + (nv ? " dom-n-" + nv : "");
      dot.setAttribute("aria-hidden", "true");
      const nm = document.createElement("span");
      nm.className = "mat-ficha-esc-nome";
      nm.textContent = r.nome;
      const ics = document.createElement("span");
      ics.className = "mat-ficha-esc-ics";
      ics.setAttribute("aria-hidden", "true");
      MAT_FICHA_ICS.forEach((tp) => {
        const ic = document.createElement("i");
        ic.className = "mat-ficha-esc-ic ic-" + tp + (e[tp] ? " tem" : "");
        ics.append(ic);
      });
      const visto = !!(r.id && vistos.has(r.id));
      if (visto) {
        b.className += " visto";
        const ck = document.createElement("span"); ck.className = "mat-ficha-visto"; ck.textContent = "✓"; ck.setAttribute("aria-hidden", "true");
        b.append(dot, ck, nm, ics);
      } else b.append(dot, nm, ics);
      b.title = (r.id ? t("mat_ficha_esc_ramo_tip", { r: r.nome }) : t("mat_ficha_esc_topico_tip")) + (visto ? " — " + t("mat_ficha_ramo_visto") : "") + " — " + matFichaRamoDica(e);
      b.onclick = () => matFichaEscolher(r.id);
      esc.append(b);
    });
    esc.scrollTop = rolY; esc.scrollLeft = rolX;
  }
  const box = $("matFichaLista");
  box.innerHTML = "";
  if (ramos.length) {
    const cab = document.createElement("div");
    cab.className = "mat-ficha-escolhido" + (matFichaTrocou ? " mat-ficha-troca" : "");
    cab.setAttribute("data-rot", t("mat_ficha_col_mat"));
    matFichaTrocou = false;
    const nmE = document.createElement("b");
    nmE.textContent = ramo ? ramo.nome : t("mat_ficha_topico_todo");
    cab.append(nmE);
    const info = ramo ? (ramo.peso ? t("mat_ficha_peso", { p: ramo.peso }) : "") : t("mat_ficha_n_ramos", { n: ramos.length });
    if (info) { const sp = document.createElement("span"); sp.className = "nota"; sp.textContent = info; cab.append(sp); }
    /* no tópico inteiro, o caminho para o ramo dito com todas as letras */
    if (!ramo) { const dc = document.createElement("span"); dc.className = "mat-ficha-dica-ramo"; dc.textContent = t("mat_ficha_dica_ramo"); cab.append(dc); }
    /* (19.243.0) NUM RAMO, O FILTRO DITO E A VOLTA À MÃO: "só este ramo" e "↩ ver o tópico inteiro" — sem isto, o ramo
     * escolhido parecia o tópico, e o que é do tópico ("281 cartões") parecia não existir */
    if (ramo) {
      const so = document.createElement("span"); so.className = "mat-ficha-so-ramo"; so.textContent = t("mat_ficha_so_ramo");
      const volta = document.createElement("button"); volta.type = "button"; volta.className = "btn-min"; volta.id = "btnMatFichaTopico";
      volta.textContent = t("mat_ficha_ver_topico"); volta.title = t("mat_ficha_ver_topico_tip");
      volta.onclick = () => matFichaEscolher("");
      cab.append(so, volta);
    }
    const feitoR = o.aposRegistro ? ramos.find((r) => r.id === o.aposRegistro) : null;
    if (feitoR && ramo) {
      const av = document.createElement("div");
      av.className = "mat-ficha-apos";
      av.setAttribute("role", "status");
      av.textContent = t("mat_ficha_apos_reg", { r: feitoR.nome });
      cab.append(av);
    }
    box.append(cab);
  }
  const fechaE = (fn) => () => { try { dlg.close(); } catch (e) {} fn(); };
  const botao = (rot, cls, fn, dica) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = cls; b.textContent = rot;
    if (dica) b.title = dica;
    b.onclick = fechaE(fn);
    return b;
  };
  const item = (tp, nome, tem, estado, acoes) => {
    const it = document.createElement("div");
    it.className = "mat-ficha-item slot-" + tp + (tem ? "" : " falta");
    const ico = document.createElement("span");
    ico.className = "mat-ficha-ico"; ico.setAttribute("aria-hidden", "true");
    ico.textContent = MAT_ICONE[tp];
    const tx = document.createElement("div");
    tx.className = "mat-ficha-txt";
    const nm = document.createElement("b"); nm.textContent = nome;
    const es = document.createElement("div"); es.className = "nota"; es.textContent = estado;
    tx.append(nm, es);
    const ac = document.createElement("div");
    ac.className = "mat-ficha-acoes";
    acoes.forEach((b) => ac.append(b));
    it.append(ico, tx, ac);
    box.append(it);
    return it;
  };
  /* (19.269.0) TÓPICO SEM MATERIAL (sem resumo, cartões nem questões): o "preparar o tópico" vira o caminho principal, em
   * destaque no alto, e os botões de baixo são a outra via — um material (ou um ramo) por vez, à mão */
  let nQTop = 0;
  try { nQTop = typeof qsContarDoTopico === "function" ? qsContarDoTopico(x.chave) : 0; } catch (e) { nQTop = 0; }
  const vazioPrep = !inf.temR && !inf.nCart && !nQTop;
  let destaquePrep = false;
  try { destaquePrep = typeof prepPintarNaFicha === "function" && prepPintarNaFicha(x, ramos, ramo, vazioPrep); } catch (e) { destaquePrep = false; }
  if (destaquePrep) box.append(Object.assign(document.createElement("p"), { className: "nota mat-ficha-um-por-vez", textContent: t(ramo ? "mat_ficha_um_por_vez_ramo" : "mat_ficha_um_por_vez", { r: ramo ? ramo.nome : "" }) }));
  const doTopico = (s) => (ramo ? s + " · " + t("mat_ficha_do_topico") : s);
  const ed = { disciplina: x.disciplina, nome: x.topico, chave: x.chave };
  /* 📄 resumo — do tópico (com as seções que tiver) ou SÓ a seção do ramo; ler e editar abrem o editor já no escopo */
  const textoR = String(x.texto || "");
  const secs = matSecoesDeRamo(textoR, ramos).secoes;
  const opcEd = { ramos, ramo: ramo ? ramo.id : "*" };
  const corpoR = ramo ? matTextoDaSecao(textoR, ramo.id, ramos) : null;
  const temEsc = ramo ? !!(corpoR && corpoR.trim()) : inf.temR;
  matFichaAcaoResumo = fechaE(() => matAbrirEditor(ed, temEsc ? "ler" : "editar", opcEd));
  item("resumo", ramo ? t("mat_slot_resumo_ramo") : t("mat_slot_resumo"), temEsc,
    ramo ? (temEsc ? matFichaTam(corpoR.length) : t("mat_ficha_resumo_ramo_falta"))
      : (inf.temR ? matFichaTam(inf.chars) + (secs.length ? " · " + t("mat_ficha_resumo_secoes", { n: secs.length }) : "") : t("mat_ficha_falta")),
    temEsc
      ? [botao(t("mat_ficha_ler"), "btn-min mat-slot slot-resumo", () => matAbrirEditor(ed, "ler", opcEd), t("mat_slot_resumo_tip", { tp: ramo ? ramo.nome : x.topico })),
        botao(t("mat_ficha_editar"), "btn-min", () => matAbrirEditor(ed, "editar", opcEd), t("mat_ficha_editar_tip", { tp: ramo ? ramo.nome : x.topico }))]
      : [botao(t("mat_ficha_escrever"), "btn-min", () => matAbrirEditor(ed, "editar", opcEd), t(ramo ? "mat_ficha_escrever_ramo_tip" : "mat_add_resumo_ajuda", { tp: x.topico, r: ramo ? ramo.nome : "" }))]);
  /* (19.178.0) 🗺 o mapa do resumo, a um toque (o mapa é do resumo inteiro, mesmo com um ramo escolhido) */
  if (inf.temR && typeof mmTemMapa === "function" && mmTemMapa(x.chave)) {
    const linhaM = box.children[box.children.length - 1];
    const acoesM = linhaM && Array.from(linhaM.children).find((c) => /mat-ficha-acoes/.test(c.className || ""));
    if (acoesM) acoesM.append(mmAtalhoBotao("btnMatFichaMapa", fechaE(() => mmAbrirNoMapa(x.disciplina, x.topico, opcEd, "ficha"))));
  }
  /* (19.344.0) PEDIR À IA em Resumo, Cartões e Questões: a janela de pedir, com o tópico e o tipo marcados (pedir-atalhos.js).
   * O resumo de um ramo só continua na tela de copiar e colar, que sabe escrever uma seção */
  const pedirIA = (parte) => botao(t("ria_btn_ficha"), "btn-min res-ia-btn", () => patAbrir({ disciplina: x.disciplina, topico: x.topico, chave: x.chave, editalId: o.editalId, partes: [parte], de: "ficha" }),
    t("pat_tip_" + parte, { tp: x.topico }));
  const pedeIA = typeof patEdital === "function" && !!patEdital(x.chave, o.editalId);
  /* T4: pedir este resumo (do tópico com os ramos, ou só do ramo) a uma IA */
  if (typeof riaAbrir === "function") {
    const linhaR = box.children[box.children.length - 1];
    const acoesR = linhaR && Array.from(linhaR.children).find((c) => /mat-ficha-acoes/.test(c.className || ""));
    if (acoesR) acoesR.append(pedeIA && !ramo ? pedirIA("resumo") : botao(t("ria_btn_ficha"), "btn-min res-ia-btn",
      () => riaAbrir({ disciplina: x.disciplina, topico: x.topico, chave: x.chave, ramos, ramo: ramo ? ramo.id : "", editalId: o.editalId }),
      t(ramo ? "ria_btn_ficha_ramo_tip" : "ria_btn_ficha_tip", { r: ramo ? ramo.nome : "" })));
  }
  /* 🃏 cartões — do ramo, pela etiqueta ram_ */
  const mexer = () => { mcApontarTopico(x.disciplina, x.topico); try { matCartoesAbrir(); matCartoesVer(); } catch (e) {} };
  /* (19.142.0) CARTÕES DO TÓPICO SEM RAMO: "Distribuir pelos ramos" (o título do cartão diz o ramo quase sempre) e, logo
   * depois, o desfazer. Não fecha a ficha: ela repinta com os cartões já em cada ramo. */
  const semRamo = ramos.length && inf.nCart && typeof ramCartoesSemRamo === "function" ? ramCartoesSemRamo(x.chave).length : 0;
  const extrasCartoes = () => {
    const out = [];
    /* (19.142.0) a PASTA do tópico na Biblioteca de cartões, a um toque: é lá que os cartões guardados se veem, se movem e se
     * ligam a um ramo à mão ("Ramos do tópico…") */
    if (inf.nCart && typeof gerAbrirNoTopico === "function") out.push(botao(t("mat_ficha_pasta"), "btn-min", () => gerAbrirNoTopico(x.disciplina, x.topico), t("mat_ficha_pasta_tip")));
    if (semRamo) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "btn-min btn-min-ok"; b.id = "btnMatFichaDistribuir";
      b.textContent = t("ram_dist_bt", { n: semRamo });
      b.title = t("ram_dist_bt_tip");
      b.onclick = () => ramDistribuirCartoes(x.chave, x.disciplina, x.topico, ramos, () => matPintarFicha());
      out.push(b);
    }
    if (typeof ramDistUltima !== "undefined" && ramDistUltima && ramDistUltima.chave === x.chave) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "btn-min"; b.id = "btnMatFichaDistDesfazer";
      b.textContent = t("ram_dist_desfazer", { n: ramDistUltima.n });
      b.onclick = () => ramDistDesfazer(x.chave, () => matPintarFicha());
      out.push(b);
    }
    if (pedeIA) out.push(pedirIA("cartoes"));
    return out;
  };
  if (ramo) {
    let nR = 0;
    try { nR = ((typeof ramMaterialDoTopico === "function" ? ramMaterialDoTopico(x.chave, [ramo]) : {})[ramo.id] || {}).cartoes || 0; } catch (e) { nR = 0; }
    item("cartoes", t("mat_aba_cartoes"), nR > 0,
      nR ? t("mat_ficha_cartoes_ramo", { n: nR, t: inf.nCart }) : (inf.nCart ? t("mat_ficha_falta_ramo", { t: inf.nCart }) : t("mat_ficha_falta")),
      nR ? [botao(t("mat_ficha_estudar"), "btn-min mat-slot slot-cartoes", () => estcEstudarTopico(x.disciplina, x.topico), t("mat_ver_cartoes_ajuda", { n: nR, tp: x.topico })),
        botao(t("mat_ficha_criar_cartoes"), "btn-min", () => bancAlvoDefinir(x.disciplina, x.topico, { ramo: { id: ramo.id, nome: ramo.nome } }), t("ed_crt_novo", { n: x.topico }))].concat(extrasCartoes())
        : (inf.nCart ? [(() => {
          /* (19.243.0) o ramo sem cartão, o tópico com: o caminho até os do tópico, no mesmo lugar (não fecha a ficha) */
          const b = document.createElement("button"); b.type = "button"; b.className = "btn-min btn-min-ok"; b.id = "btnMatFichaVerCartoesTopico";
          b.textContent = t("mat_ficha_ver_cartoes_topico", { n: inf.nCart }); b.onclick = () => matFichaEscolher("");
          return b;
        })()] : []).concat([botao(t("mat_ficha_criar_cartoes"), "btn-min", () => bancAlvoDefinir(x.disciplina, x.topico, { ramo: { id: ramo.id, nome: ramo.nome } }), t("ed_crt_novo", { n: x.topico }))]).concat(extrasCartoes()));
  } else {
    item("cartoes", t("mat_aba_cartoes"), inf.nCart > 0,
      inf.nCart ? t("mat_n_cartoes", { n: inf.nCart }) : t("mat_ficha_falta"),
      inf.nCart ? [botao(t("mat_ficha_estudar"), "btn-min mat-slot slot-cartoes", () => estcEstudarTopico(x.disciplina, x.topico), t("mat_ver_cartoes_ajuda", { n: inf.nCart, tp: x.topico })),
        botao(t("mat_mexer_cartoes"), "btn-min", mexer, t("mat_mexer_cartoes_ajuda"))].concat(extrasCartoes())
        : [botao(t("mat_ficha_criar_cartoes"), "btn-min", () => bancAlvoDefinir(x.disciplina, x.topico), t("ed_crt_novo", { n: x.topico }))].concat(extrasCartoes()));
  }
  /* ❓ questões — do ramo (ligadas a ele, Q1) ou do tópico inteiro; responder abre só as do escopo, criar já liga ao ramo */
  let nQ = 0;
  try {
    nQ = ramo ? ((typeof qsContarPorRamo === "function" ? qsContarPorRamo(x.chave) : {})[ramo.id] || 0)
      : (typeof qsContarDoTopico === "function" ? qsContarDoTopico(x.chave) : 0);
  } catch (e) { nQ = 0; }
  const abrirQ = () => qsUiResponderDireto(x.disciplina, x.topico, ramo ? { id: ramo.id, nome: ramo.nome } : undefined);
  item("questoes", t("mat_slot_questoes"), nQ > 0,
    nQ ? t(ramo ? "mat_ficha_questoes_ramo" : "mat_ficha_questoes", { n: nQ }) : t("mat_ficha_falta"),
    [nQ ? botao(t("mat_ficha_responder"), "btn-min mat-slot slot-questoes", abrirQ, t("ed_qst_ver", { n: nQ, tp: ramo ? ramo.nome : x.topico }))
      : botao(t("mat_ficha_criar_questoes"), "btn-min", abrirQ, t(ramo ? "ram_qst_criar_tip" : "ed_qst_novo", { n: 0, r: ramo ? ramo.nome : "", tp: x.topico }))].concat(pedeIA ? [pedirIA("questoes")] : []));
  /* § lei seca e ⚖ julgados — do tópico (no ramo, a linha diz isso) */
  /* (19.182.0) sem lei ligada: a lei da biblioteca que o tópico cita pelo número aparece aqui, com "ligar e abrir"; e o
   * "Carregar" passa pela porta única (as Leis do edital, quando se sabe o edital do tópico) */
  let sugL = [];
  try { sugL = !inf.temL && typeof lvSugestoesDoTopico === "function" ? lvSugestoesDoTopico(x.disciplina, x.topico, ramos) : []; } catch (e) { sugL = []; }
  const abrirLeiPorta = () => (typeof lvAbrirLeiDoTopico === "function" ? lvAbrirLeiDoTopico(x.disciplina, x.topico, { editalId: o.editalId, origem: "ficha" }) : leiAbrir(x.disciplina, x.topico));
  /* (19.271.0) O RAMO COM FAIXA DE ARTIGOS (o que veio da árvore da lei): a linha diz a faixa e "⚖ ir aos arts." abre a lei
   * do tópico já no primeiro artigo dele — estudar o ramo é ler aqueles artigos */
  const faixaR = ramo && inf.temL && typeof ramFaixaTexto === "function" ? ramFaixaTexto(ramo) : "";
  const botoesLei = inf.temL ? [botao(t("mat_ficha_abrir"), "btn-min mat-slot slot-lei", () => leiAbrir(x.disciplina, x.topico), t("mat_lei_ver_ajuda", { tp: x.topico }))] : null;
  if (faixaR && botoesLei) botoesLei.unshift(botao(t("mat_ficha_ir_artigos", { f: faixaR }), "btn-min btn-min-ok mat-ficha-ir-arts", () => matFichaIrArtigos(x, ramo), t("mat_ficha_ir_artigos_tip", { f: faixaR, r: ramo.nome })));
  item("lei", t("mat_slot_lei"), inf.temL,
    doTopico(inf.temL ? t("mat_ficha_lei_tem") : sugL.length ? t("lv_ficha_tem_na_bib", { l: sugL[0].lei.nome }) : t("mat_ficha_falta")) + (faixaR ? " · " + t("mat_ficha_ramo_faixa", { f: faixaR }) : ""),
    inf.temL ? botoesLei
      : sugL.length ? [botao(t("lv_ficha_ligar"), "btn-min btn-min-ok", () => lvLigarEAbrir(x.disciplina, x.topico, sugL[0].lei.id, "ficha"), t("lv_ficha_ligar_tip", { l: sugL[0].lei.nome, tp: x.topico })),
        botao(t("lv_ficha_outra"), "btn-min", abrirLeiPorta, t("lv_ficha_outra_tip"))]
      : [botao(t("mat_ficha_carregar"), "btn-min", abrirLeiPorta, t("mat_lei_criar_ajuda", { tp: x.topico }))]);
  /* Q3 — no ramo: os julgados LIGADOS a ele; abrir mostra só eles e guardar já liga ao ramo */
  const nJR = ramo && typeof jurContarPorRamo === "function" ? (jurContarPorRamo(x.chave)[ramo.id] || 0) : 0;
  const nJ = ramo ? nJR : inf.nJul;
  const opcJ = ramo ? { ramo: { id: ramo.id, nome: ramo.nome } } : undefined;
  const jur = nJ
    ? [botao(t("mat_ficha_abrir"), "btn-min mat-slot slot-juris", () => jurAbrir(x.disciplina, x.topico, "ler", opcJ), t("mat_juris_ver_ajuda", { n: nJ, tp: ramo ? ramo.nome : x.topico }))]
    : [botao(t("mat_ficha_guardar"), "btn-min", () => jurAbrir(x.disciplina, x.topico, "incluir", opcJ), t("mat_juris_criar_ajuda", { tp: ramo ? ramo.nome : x.topico }))];
  if (!ramo && inf.nJul && inf.temL) {
    /* (19.184.0) a lei com os julgados ao lado (a consulta ao lado do leitor); só em tela larga */
    const bs = botao(t("lcons_atalho"), "btn-min btn-lei-cons", () => leiConsAbrirTopico(x.disciplina, x.topico, "julgados"), t("lcons_atalho_tip", { tp: x.topico }));
    jur.push(bs);
  }
  item("juris", t("mat_aba_juris"), nJ > 0,
    ramo ? (nJR ? t("mat_ficha_juris_ramo", { n: nJR, t: inf.nJul }) : (inf.nJul ? t("mat_ficha_juris_ramo_falta", { t: inf.nJul }) : t("mat_ficha_falta")))
      : (inf.nJul ? t("mat_slot_juris_n", { n: inf.nJul }) : t("mat_ficha_falta")), jur);
  /* rodapé: registrar o estudo (deste ramo ou do tópico) e ajustar os ramos — o que antes morava no "⋮" */
  const rod = $("matFichaRodape");
  if (rod) {
    rod.innerHTML = "";
    if (o.item && typeof abrirRegistro === "function") {
      /* (19.266.0) o registro é do TÓPICO; com um ramo escolhido, ele já vem marcado entre os ramos cobertos */
      rod.append(botao(ramo ? t("mat_ficha_registrar_ramo", { r: ramo.nome }) : t("mat_ficha_registrar"), "btn-min mat-ficha-reg",
        () => {
          abrirRegistro(o.item, ramo ? { ramo: ramo.id } : undefined);
          /* (19.112.0) confirmado o registro de um ramo, a ficha volta no próximo (fechar sem gravar não traz nada) */
          if (ramo && ramos.length > 1) {
            const xr = x, opr = Object.assign({}, o), feito = ramo.id;
            try { regDepois = () => { setTimeout(() => matFichaVoltarProximo(xr, opr, feito), 0); }; } catch (e) {}
          }
        }, ramo ? t("mat_ficha_registrar_ramo_tip", { r: ramo.nome }) : t("ed_reg_novo")));
    }
    if (ramos.length > 1) {
      const prox = matFichaProximoRamo(x, ramos, matFichaEscopo, o.editalId, true);
      if (prox) {
        const bp = document.createElement("button");
        bp.type = "button"; bp.className = "btn-min mat-ficha-prox";
        bp.textContent = t("mat_ficha_prox");
        bp.title = t("mat_ficha_prox_tip", { r: prox.nome });
        bp.onclick = () => matFichaEscolher(prox.id);
        rod.append(bp);
      }
    }
    if (o.editalId !== undefined && typeof ramAbrirEditor === "function") {
      rod.append(botao(t(ramos.length ? "ram_menu_ajustar" : "ram_menu_criar"), "btn-min ed-menu-ramos",
        () => ramAbrirEditor({ editalId: o.editalId || "", disciplina: x.disciplina, topico: x.topico, chave: x.chave }), t("ram_tip_menu")));
    }
    rod.hidden = !rod.children.length;
  }
}

function matRender() { return naPintura(matRenderJa); }
function matRenderJa() {
  const box = $("matLista");
  if (!box) return;
  box.innerHTML = "";
  const r = matResumo();
  $("matContagem").textContent = r.total
    ? t("mat_contagem", { n: r.total, d: r.disciplinas })
    : t("mat_vazio_curto");
  matPintarDuvidasBotao();

  if (!r.total) {
    const p = document.createElement("div");
    p.className = "esq-vazio"; p.textContent = t("mat_vazio");
    box.append(p);
    return;
  }

  matPintarSugestoes();
  matPintarAvisoLixo(box);
  try { matPintarRecentes(); } catch (e) {}
  const arv = matAgrupado(matFiltro);
  let achou = 0;
  const idxRamos = matIndiceRamos();
  arv.forEach((discs, cc) => {
    const grupo = document.createElement("div");
    /* (v18.39.0) classe própria: ".mat-grupo" é dos grupos de botões da leitura (inline-flex) e punha o edital numa coluna */
    grupo.className = "mat-grupo-ed";
    const cab = document.createElement("div");
    cab.className = "mat-cc";
    cab.textContent = cc || t("mat_sem_concurso");
    grupo.append(cab);

    discs.forEach((itens, disc) => {
      achou += itens.length;
      const bl = document.createElement("div");
      bl.className = "mat-disc";
      const chave = cc + "›" + disc;
      const bt = document.createElement("button");
      bt.type = "button";
      /* (v18.48.0) A DISCIPLINA É UMA FAIXA, não mais uma linha igual às dos tópicos: maiúsculas, barra colorida à
       * esquerda e "· N tópicos"; os tópicos vêm recuados, presos a ela por uma linha-guia (.mat-disc-corpo) */
      bt.className = "mat-disc-cab";
      bt.textContent = (matFechados[chave] ? "▸ " : "▾ ") + (disc || "—")
        + " · " + t("mat_disc_n_topicos", { n: itens.length });
      bt.setAttribute("aria-expanded", matFechados[chave] ? "false" : "true");
      bt.onclick = () => { matFechados[chave] = !matFechados[chave]; matRender(); };
      bl.append(bt);
      const corpoDisc = document.createElement("div");
      corpoDisc.className = "mat-disc-corpo";
      if (!matFechados[chave]) {
        itens.forEach((x) => {
          const li = document.createElement("div");
          li.className = "mat-item";
          const esq = document.createElement("div");
          esq.className = "mat-item-txt";
          const nm = document.createElement("div");
          nm.className = "mat-nome mat-nome-link";
          nm.textContent = x.topico || x.chave;
          /* M4 — O NOME ABRE A FICHA DO TÓPICO: os quatro materiais juntos, o que existe para abrir e o que falta para
           * criar. É o caminho mais claro no celular, onde os botões da linha viram só ícones. */
          nm.setAttribute("role", "button");
          nm.setAttribute("tabindex", "0");
          nm.title = t("mat_ficha_abrir_tip");
          nm.onclick = () => matAbrirFicha(x);
          nm.onkeydown = (ev) => {
            if (ev && (ev.key === "Enter" || ev.key === " ")) { if (ev.preventDefault) ev.preventDefault(); matAbrirFicha(x); }
          };
          /* M3 — OS SELOS VIRARAM OS BOTÕES. Antes, o selo "cartões" dizia que havia cartões e não levava a eles; "Abrir"
           * abria só o resumo; a lei seca morava no ⋮ (e com o mesmo ⚖ dos julgados). Agora cada material que o tópico TEM
           * é um botão com o ícone e a cor da sua aba — 📄 Resumo · 🃏 21 cartões · § Lei seca · ⚖ 6 julgados —, e o ⋮
           * fica só com o que é OUTRA tarefa: acrescentar o que falta, mexer nos cartões, lei e julgados lado a lado. */
          const sub = document.createElement("div");
          sub.className = "mat-sub";
          const nCart = matContarCartoes(x.chave);
          /* (JM7) o estado do estudo vem antes da data do material: é o que se procura ao decidir o que estudar */
          const estTxt = matEstadoTexto(matEstadoEstudo(x));
          sub.textContent = (estTxt ? estTxt + " · " : "") + t("mat_atualizado", { d: new Date(x.tocado).toLocaleDateString() });
          if (estTxt) sub.className = "mat-sub mat-sub-est";
          esq.append(nm, sub);
          /* o lixo no campo de cartões é avisado UMA vez, na faixa do topo (matPintarAvisoLixo) — repetido em cada linha
           * ele virava parede; aqui só um sinal discreto de onde está */
          const lx = matLixoNosCartoes(x.chave);
          if (lx.lixo > 0) {
            const av = document.createElement("span");
            av.className = "mat-lixo-sinal";
            av.textContent = "⚠";
            av.title = t("mat_lixo_aviso", { n: lx.lixo, c: lx.cartoes });
            nm.append(av);
          }
          const acoes = document.createElement("div");
          acoes.className = "mat-acoes";
          const { nJul, temL, temR } = matInfoTopico(x);
          const slot = (tp, principal, rotulo, dica, faz) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "mat-slot slot-" + tp;
            b.append(document.createTextNode(MAT_ICONE[tp] + (principal ? " " + principal : "")));
            const r = document.createElement("span");
            r.className = "slot-rot";
            r.textContent = " " + rotulo;
            b.append(r);
            b.title = dica;
            b.setAttribute("aria-label", (principal ? principal + " " : "") + rotulo);
            b.onclick = faz;
            acoes.append(b);
            return b;
          };
          if (temR) slot("resumo", "", t("mat_slot_resumo"), t("mat_slot_resumo_tip", { tp: x.topico }),
            () => matAbrirEditor({ disciplina: x.disciplina, nome: x.topico }, "ler"));
          if (nCart) slot("cartoes", String(nCart), t("mat_slot_cartoes", { n: nCart }), t("mat_ver_cartoes_ajuda", { n: nCart, tp: x.topico }),
            () => estcEstudarTopico(x.disciplina, x.topico));
          if (temL) slot("lei", "", t("mat_slot_lei"), t("mat_lei_ver_ajuda", { tp: x.topico }),
            () => leiAbrir(x.disciplina, x.topico));
          if (nJul) slot("juris", String(nJul), t("mat_slot_juris", { n: nJul }), t("mat_juris_ver_ajuda", { n: nJul, tp: x.topico }),
            () => jurAbrir(x.disciplina, x.topico, "ler"));
          /* (v18.39.0) as questões do tópico, como os outros materiais */
          const nQst = typeof qsContarDoTopico === "function" ? qsContarDoTopico(x.chave) : 0;
          if (nQst && typeof qsUiResponderDireto === "function") slot("questoes", String(nQst), t("mat_slot_questoes_n"), t("ed_qst_ver", { n: nQst, tp: x.topico }),
            () => qsUiResponderDireto(x.disciplina, x.topico));

          /* (19.344.0) sem resumo: pedir à IA fica à vista, fora do "⋯" */
          if (!temR && typeof patAbrir === "function") {
            const b = document.createElement("button");
            b.type = "button"; b.className = "mat-pedir-ia"; b.textContent = t("pia_titulo");
            b.title = t("pat_tip_resumo", { tp: x.topico }); b.setAttribute("aria-label", b.title);
            b.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); return patAbrir({ disciplina: x.disciplina, topico: x.topico, chave: x.chave, partes: ["resumo"], de: "material" }); };
            acoes.append(b);
          }

          const outras = [];
          if (nCart) {
            outras.push({ rot: t("mat_mexer_cartoes"),
              dica: t("mat_mexer_cartoes_ajuda"),
              faz: () => {
                mcApontarTopico(x.disciplina, x.topico);
                try { matCartoesAbrir(); matCartoesVer(); } catch (e) {}
              } });
          }
          /* (19.184.0) a lei com os julgados ao lado — só quando há os DOIS; a classe btn-lei-cons o esconde em tela estreita */
          if (nJul && temL) {
            outras.push({ rot: t("lcons_atalho"), dica: t("lcons_atalho_tip", { tp: x.topico }), cls: "btn-lei-cons",
              faz: () => leiConsAbrirTopico(x.disciplina, x.topico, "julgados") });
          }
          /* acrescentar o que FALTA — ação de menu: se propõe, não se destaca */
          if (!temR) outras.push({ rot: t("mat_add_resumo"), dica: t("mat_add_resumo_ajuda", { tp: x.topico }),
            faz: () => matAbrirEditor({ disciplina: x.disciplina, nome: x.topico }, "editar") });
          if (!temL) outras.push({ rot: t("mat_lei_criar"), dica: t("mat_lei_criar_ajuda", { tp: x.topico }),
            faz: () => (typeof lvAbrirLeiDoTopico === "function" ? lvAbrirLeiDoTopico(x.disciplina, x.topico, { origem: "material" }) : leiAbrir(x.disciplina, x.topico)) });
          if (!nJul) outras.push({ rot: t("mat_juris_criar"), dica: t("mat_juris_criar_ajuda", { tp: x.topico }),
            faz: () => jurAbrir(x.disciplina, x.topico, "incluir") });

          acoes.append(matMenuLinha(x.chave, outras));
          /* (v18.48.0) OS RAMOS DO TÓPICO, recolhidos: "▸ N ramos"; abertos, um embaixo do outro, mais recuados e com
           * linha tracejada; cada um abre a ficha JÁ no ramo. ✓ = ramo estudado (em qualquer edital). */
          const ramos = matRamosDoTopico(x, idxRamos);
          if (ramos.length) {
            const aberto = !!matRamosAbertos[x.chave];
            const tg = document.createElement("button");
            tg.type = "button";
            tg.className = "mat-ramos-tog";
            tg.textContent = (aberto ? "▾ " : "▸ ") + t("mat_ramos_n", { n: ramos.length });
            tg.setAttribute("aria-expanded", aberto ? "true" : "false");
            tg.title = t("mat_ramos_tog_tip");
            tg.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); matRamosAbertos[x.chave] = !aberto; matRender(); };
            esq.append(tg);
            if (aberto) {
              const lr = document.createElement("div");
              lr.className = "mat-ramos";
              ramos.forEach((r) => {
                const b = document.createElement("button");
                b.type = "button";
                b.className = "mat-ramo" + (r.estudado ? " feito" : "");
                b.textContent = "↳ " + r.nome + (r.estudado ? " ✓" : "");
                b.title = t("mat_ramo_tip", { r: r.nome, tp: x.topico });
                b.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); matAbrirFicha(x, { ramo: r.id, ramos }); };
                lr.append(b);
              });
              esq.append(lr);
            }
          }
          li.append(esq, acoes);
          corpoDisc.append(li);
        });
      }
      bl.append(corpoDisc);
      grupo.append(bl);
    });
    box.append(grupo);
  });

  if (!achou) {
    const p = document.createElement("div");
    p.className = "esq-vazio";
    p.textContent = t("mat_sem_resultado", { f: matFiltro });
    box.append(p);
  }
  try { matPintarSemMaterial(box); } catch (e) {}
}

/* (v18.46.0) LACUNAS QUEBRADAS PELA VERSÃO ANTIGA DO "SALVAR NO MATERIAL".
 *
 * Antes da 16.73.0 o "::" de dentro da lacuna era trocado por " — " ao gravar (cmCampo, cartoes-material.js, conta o
 * defeito): "{{c1::Lista de Serviços}}" virava "{{c1 — Lista de Serviços}}", que não é lacuna nenhuma — o leitor não
 * reconhece o cartão. No backup de 14/10 havia 14 assim (13 em "Normas gerais e características dos tributos
 * municipais" e 1 em "Código Tributário Municipal"), e por isso o Material contava 808 cartões e a Biblioteca 794.
 * "{{cN — " nunca é escrita de propósito: volta a ser "{{cN::". Uma vez, no arranque, sem mexer na data do tópico. */
const MAT_LACUNA_QUEBRADA = /\{\{c(\d+)\s+[—–]\s+/g;
function matRepararLacunas(texto) {
  let n = 0;
  const linhas = String(texto || "").split("\n").map((l) => {
    MAT_LACUNA_QUEBRADA.lastIndex = 0;
    if (!MAT_LACUNA_QUEBRADA.test(l)) return l;
    n++;
    MAT_LACUNA_QUEBRADA.lastIndex = 0;
    return l.replace(MAT_LACUNA_QUEBRADA, "{{c$1::");
  });
  return { texto: linhas.join("\n"), n };
}
function matRepararLacunasTudo() {
  let linhas = 0;
  const topicos = [];
  Object.keys(matResumos).forEach((k) => {
    const r = matResumos[k];
    if (!r || !r.cartoes) return;
    const x = matRepararLacunas(r.cartoes);
    if (!x.n) return;
    r.cartoes = x.texto;          /* direto no registro: consertar não é "atualizar" o tópico (a data fica) */
    linhas += x.n;
    topicos.push((r.topico || k) + " (" + x.n + ")");
  });
  if (linhas) {
    matSalvar();
    try { reg("MATERIAL", "lacunas quebradas consertadas", linhas + " cartão(ões) · " + topicos.join(", ")); } catch (e) {}
    try { if (typeof toastMsg === "function" && typeof t === "function") toastMsg(t("mat_lacunas_consertadas", { n: linhas, t: topicos.join(", ") }), 6000); } catch (e) {}
  }
  return { linhas, topicos };
}

function matIniciar() {
  try { matRepararChaves(); } catch (e) {}
  matCarregar();
  try { matRepararLacunasTudo(); } catch (e) {}
  if (!$("matTexto")) return;
  /* o botão único: grava e CONTINUA aqui */
  matBotao("btnMatSalvar", "salvar resumo", () => matSalvarEstado());
  $("btnMatColar").onclick = matColarDeFora;
  matBotao("btnMarcaD", "marcar destaque", () => matMarcarSelecao("destaque"));
  matBotao("btnMarcaI", "marcar importante", () => matMarcarSelecao("importante"));
  matBotao("btnMarcaQ", "marcar dúvida", () => matMarcarSelecao("duvida"));
  matBotao("btnMarcaProva", "marcar prova", () => matMarcarSelecao("prova"));
  matBotao("btnMarcaPeg", "marcar pegadinha", () => matMarcarSelecao("pegadinha"));
  /* a seleção é guardada ao APERTAR: em alguns aparelhos o toque tira a seleção antes do clique */
  /* mostrar/esconder as notas ao lado das citações (vale no app todo) */
  if ($("matCitNotasVer")) {
    $("matCitNotasVer").checked = citNotasVisiveis();
    $("matCitNotasVer").onchange = () => {
      try { localStorage.setItem(CIT_NOTAS_CHAVE, $("matCitNotasVer").checked ? "1" : "0"); } catch (e) {}
      try { if (matModo === "ler") matTrocarModo("ler"); } catch (e) {}
    };
  }
  if ($("btnMatAjuda")) $("btnMatAjuda").onclick = () => {
    matAjudaAberta = !matAjudaAberta;
    if ($("matAjudaNota")) $("matAjudaNota").hidden = !matAjudaAberta;
  };
  /* escolher uma ação no "⋯" fecha o menu (depois de a ação rodar: o clique sobe do botão até aqui) */
  if ($("matPopMaisCorpo") && $("matPopMaisCorpo").addEventListener) {
    $("matPopMaisCorpo").addEventListener("click", (ev) => {
      const tg = ev && ev.target;
      if (tg && String(tg.tagName || "").toUpperCase() === "BUTTON") matPopFechar();
    });
  }
  /* clicar fora de um menu aberto fecha o menu */
  if ($("dlgMaterial") && $("dlgMaterial").addEventListener) {
    $("dlgMaterial").addEventListener("click", (ev) => {
      const tg = ev && ev.target;
      ["matPopAa", "matPopMais"].forEach((id) => {
        const d = $(id);
        if (d && d.open && d.contains && !d.contains(tg)) d.open = false;
      });
    });
  }
  if ($("btnBolhaJuris")) $("btnBolhaJuris").onclick = () => { if ($("btnMatJuris") && $("btnMatJuris").onclick) $("btnMatJuris").onclick(); };
  if ($("btnMatJurLote")) $("btnMatJurLote").onclick = () => {
    const pend = $("btnMatJurLote")._pend || [];
    if (pend.length && typeof jurCitLoteIniciar === "function") jurCitLoteIniciar(pend, matCitBase());
  };
  /* (v18.34.0) ligar o trecho selecionado a um julgado JÁ guardado */
  if ($("btnBolhaJurLigar")) {
    let selJ = "";
    const guardarJ = () => { try { selJ = qsVincSelecao($("matLeitura")); } catch (e) { selJ = ""; } };
    $("btnBolhaJurLigar").onmousedown = (ev) => { if (ev && ev.preventDefault) ev.preventDefault(); guardarJ(); };
    $("btnBolhaJurLigar").ontouchstart = guardarJ;
    $("btnBolhaJurLigar").onclick = () => {
      let s = selJ;
      if (!s) { try { s = qsVincSelecao($("matLeitura")); } catch (e) { s = ""; } }
      if (!s) s = typeof matSelGuardada === "string" ? matSelGuardada : "";
      selJ = "";
      if (s && typeof jurEscAbrir === "function") jurEscAbrir(s, matCitBase());
    };
  }
  /* a lista de vínculos (sem seleção), na linha da leitura e na tela cheia */
  ["btnMatVincLista", "btnMatCheiaVinc"].forEach((id) => { if ($(id)) $(id).onclick = () => matVinculosAbrir(""); });
  if ($("btnMatVinc")) {
    let selV = "";
    const guardarV = () => { try { selV = qsVincSelecao($("matLeitura")); } catch (e) { selV = ""; } };
    $("btnMatVinc").onmousedown = guardarV;
    $("btnMatVinc").ontouchstart = guardarV;
    $("btnMatVinc").onpointerdown = guardarV;
    $("btnMatVinc").onclick = () => {
      let s = selV;
      if (!s) { try { s = qsVincSelecao($("matLeitura")); } catch (e) { s = ""; } }
      selV = "";
      matVinculosAbrir(s);
    };
  }
  matBotao("btnMatSalvarEstadoTopo", "salvar resumo (topo)", () => matSalvarEstado());
  matBotao("btnMatMarcador", "pôr marcador", matPorMarcador);
  matBotao("btnMatProvaLista", "lista de caiu na prova", () => matPainelMarcas("prova"));
  matBotao("btnMatPegLista", "lista de pegadinhas", () => matPainelMarcas("pegadinha"));
  matBotao("btnMatFecharTopo", "fechar (topo)", () => matFechar());
  matBotao("btnMatDuvidas", "dúvidas deste resumo", matDuvidasAbrir);
  leiIniciar();
  if ($("btnMatLogAba")) $("btnMatLogAba").onclick = matLogAbrir;
  /* o texto não sumiu, mudou de lugar: continua sendo o mesmo mat_intro,
   * agora só para quem pedir */
  if ($("btnMatIntro")) {
    $("btnMatIntro").onclick = () => {
      $("btnMatIntro").title = t("mat_intro_tit");
      $("btnMatIntro").setAttribute("aria-label", t("mat_intro_tit"));
      uiAlert(t("mat_intro") + "\n\n" + t("mat_ajuda"));
    };
  }
  matBotao("btnDuvidas", "minhas dúvidas", matDuvidasAbrir);
  /* (19.38.0) as "bibliotecas" das abas Resumos e Questões, no modelo da de Cartões */
  matBotao("btnMatResDuvidas", "biblioteca de resumos (aba Resumos)", () => resBibAbrir());
  resBibLigar();
  /* (19.38.1) a troca de TELA (modos.js). A função de ler/editar o resumo, mais abaixo, também se chamava
   * "trocarModo" — o botão pegava a dela e quebrava sem resumo aberto ("reading 'chave'"); ela virou matLerEditarTrocar */
  matBotao("btnMatQsBanco", "biblioteca de questões (aba Questões)", () => { if (typeof trocarModo === "function") trocarModo("questoes"); });
  matBotao("btnMatConsertar", "consertar marcação", matConsertarAbrir);
  matBotao("btnMatDicas", "recolher/expandir dicas", matAlternarDicas);
  matBotao("btnMatProva", "modo prova", matAlternarProva);
  matBotao("btnMatDicasLista", "minhas dicas", matDicasListaAbrir);
  if ($("btnDicFechar")) $("btnDicFechar").onclick = () => $("dlgDicas").close();
  if ($("btnMatFichaFechar")) $("btnMatFichaFechar").onclick = () => $("dlgMatFicha").close();
  /* um clique só, delegado: o painel é montado por innerHTML, então não há
   * onde pendurar manipulador em cada botão */
  if ($("matLeitura")) {
    $("matLeitura").onclick = (ev) => {
      const alvo = ev && ev.target;
      if (!alvo || !alvo.dataset || alvo.dataset.qp === undefined) return;
      matProvaResponder(Number(alvo.dataset.qp), alvo.dataset.let || "");
    };
  }
  if ($("btnDuvFechar")) $("btnDuvFechar").onclick = () => $("dlgDuvidas").close();
  if ($("btnMkFechar")) $("btnMkFechar").onclick = () => $("dlgMarcasTipo").close();
  if ($("btnMmFechar")) $("btnMmFechar").onclick = () => $("dlgMarcaMenu").close();
  if ($("btnMmTirar")) $("btnMmTirar").onclick = async () => {
    const m = mmMarcaAberta;
    if (!m) return;
    /* a pergunta mostra o TRECHO MARCADO (não o texto da nota — esse já
     * apareceu no menu, um passo atrás): é o trecho que identifica qual
     * marca some, cor ou nota. */
    const msg = m.tipo === "nota"
      ? t("lei_nota_excluir_conf", { t: String(m.trecho).slice(0, 160) })
      : t("mk_tirar_conf", { t: String(m.trecho).slice(0, 160) });
    if (!(await uiConfirm(msg))) return;
    if (!matTirarMarcaDe(m)) { uiAlert(t("mk_tirar_falhou")); return; }
    $("dlgMarcaMenu").close();
    try { matRender(); } catch (e) {}
    /* a remoção JÁ ACONTECEU e já foi gravada; repintar é cortesia.
     * Vindo do leitor de lei não há tópico de material aberto, e um erro
     * aqui derrubaria o resto do fluxo por causa de um contador. */
    try { matPintarContadores(); } catch (e) {}
  };
  if ($("btnMmLista")) $("btnMmLista").onclick = () => {
    const m = mmMarcaAberta;
    $("dlgMarcaMenu").close();
    if (m) matPainelMarcas(m.tipo);
  };
  if ($("btnMatLog")) $("btnMatLog").onclick = matLogAbrir;
  if ($("btnMatLogFechar")) $("btnMatLogFechar").onclick = () => $("dlgMatLog").close();
  matBotao("btnMatLogHoje", "só de hoje no registro", matLogAlternarHoje);
  if ($("btnMatLogLimpar")) $("btnMatLogLimpar").onclick = matLogLimpar;
  if ($("btnMatLogCopiar")) $("btnMatLogCopiar").onclick = () => {
    try { navigator.clipboard.writeText($("matLogTexto").value); } catch (e) {}
    toast("mat_log_copiado");
  };
  matLogCarregar();
  matBotao("btnMatIrMarcador", "ir ao marcador", matIrMarcador);
  /* btnMatSalvarEstado foi removido do rodapé na v8.94: fazia a mesma
   * gravação do botão Salvar, e dois rótulos diferentes para o mesmo ato
   * sugeriam que salvavam coisas diferentes. */

  /* mantém a última seleção viva: o clique no botão de marcar chega depois
   * de o navegador já ter recolhido a seleção */
  /* =================================================================
   * OS DOIS LEITORES, E NÃO UM
   *
   * Desde que a lei seca ganhou marcas são dois painéis de leitura, mas
   * os ouvintes continuaram ligados só ao do material. O efeito: dentro
   * da lei dava para PÔR marca e não dava para TIRAR — clicar nela não
   * fazia nada, e a única saída era editar a lei à mão e apagar os "=="
   * no meio do texto normativo.
   *
   * A máquina de tirar já sabia lidar com a lei: matMarcaSobPonteiro
   * devolve "onde", e matTrocarCorDaMarca escolhe o campo por ele. Só o
   * fio estava faltando.
   * ================================================================= */
  const cliqueNaMarca = (ev) => {
    const alvo = ev && ev.target;
    if (!alvo || !alvo.getAttribute || !alvo.getAttribute("data-marca")) return;
    /* seleção em curso é gesto de marcar, não de abrir menu */
    if (String(matSelGuardada || "").trim().length > 2) return;
    /* "nota" também passa pelo menu genérico — ver a nota (o title já
     * mostra ela ao passar o mouse) e DEPOIS escolher editar ou excluir,
     * em vez de cair direto no editor (matMenuDaMarca trata o ramo
     * "nota" por dentro). */
    matMenuDaMarca(alvo);
  };
  /* CLIQUE NA MARCA. Um ouvinte só no container, e não um por <mark>:
   * a leitura é redesenhada a cada mudança, e ligar por elemento
   * deixaria ouvintes órfãos a cada repintura. */
  ["matLeitura", "leiLeitura"].forEach((id) => {
    const p = $(id);
    if (!p || !p.addEventListener) return;
    ["mouseup", "touchend", "keyup"].forEach((ev) => {
      /* o id vai por fora do evento: ligado direto, o ouvinte receberia
       * o Evento no lugar do painel */
      p.addEventListener(ev, () => matLembrarSelecao(id));
    });
    p.addEventListener("click", cliqueNaMarca);
  });
  if (document.addEventListener) {
    document.addEventListener("selectionchange", matLembrarSelecao);
    document.addEventListener("selectionchange", () => { try { matBolhaAtualizar(); } catch (e) {} });
  }
  if ($("matLeitura") && $("matLeitura").addEventListener) {
    $("matLeitura").addEventListener("scroll", () => { try { matBolhaAtualizar(); } catch (e) {} });
  }
  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("resize", () => { try { matBolhaAtualizar(); } catch (e) {} });
  }
  if ($("dlgMaterial") && $("dlgMaterial").addEventListener) {
    $("dlgMaterial").addEventListener("scroll", () => { try { matBolhaAtualizar(); } catch (e) {} });
    if ($("matLeitura") && $("matLeitura").addEventListener) $("matLeitura").addEventListener("scroll", () => { try { matRolAoRolar(); } catch (e) {} });
    $("dlgMaterial").addEventListener("close", () => { if ($("matBolha")) $("matBolha").hidden = true; matRolMostrado = null; });
  }
  /* apertar um botão da bolha não pode desfazer a seleção que ele vai usar */
  ["btnMatVinc", "btnBolhaJuris", "btnMatQstTrecho"].forEach((id) => {
    if ($(id) && $(id).addEventListener) $(id).addEventListener("mousedown", (ev) => ev.preventDefault());
  });
  /* e impede o próprio clique de destruí-la */
  ["btnMarcaD", "btnMarcaI", "btnMarcaQ", "btnMarcaProva",
   "btnMarcaPeg"].forEach((id) => {
    if (!$(id)) return;
    if ($(id)) $(id).addEventListener("mousedown", (ev) => ev.preventDefault());
  });
  /* colar na caixa manual também aproveita o HTML */
  if ($("matColarTexto")) {
    $("matColarTexto").addEventListener("paste", (ev) => {
      const html = ev.clipboardData && ev.clipboardData.getData("text/html");
      if (!html) return;
      ev.preventDefault();
      $("matColarTexto").value = typeof semInvisiveis === "function" ? semInvisiveis(matHtmlParaMarcas(html)) : matHtmlParaMarcas(html);
    });
  }
  $("btnMatColarOk").onclick = () => matAplicarColagem($("matColarTexto").value);
  /* (19.66.0) colar direto no editor: se veio LaTeX, oferece converter (depois que o texto entrou) */
  if ($("matTexto")) $("matTexto").addEventListener("paste", (ev) => {
    const tx = ev.clipboardData && ev.clipboardData.getData ? ev.clipboardData.getData("text/plain") : "";
    if (!/\$[^$\n]*\\|\\\(|\\\[|\$\$/.test(tx || "")) return;
    setTimeout(() => { try { matFormulasOferecer("colar"); } catch (e) {} }, 0);
  });
  matBotao("btnMatFormulas", "converter fórmulas", () => matFormulasOferecer("botao"));
  $("btnMatColarFechar").onclick = () => $("dlgMatColar").close();
  const matLerEditarTrocar = () => {
    if (matModo === "editar") matGravar(matAtual.chave, $("matTexto").value,
      { disciplina: matAtual.disciplina, topico: matAtual.topico });
    matTrocarModo(matModo === "editar" ? "ler" : "editar");
  };
  $("btnMatModo").onclick = matLerEditarTrocar;
  if ($("btnMatModoTopo")) $("btnMatModoTopo").onclick = matLerEditarTrocar;
  $("btnMatAmpliar").onclick = () => matAmpliar(true);
  if ($("btnMatJanNormal")) $("btnMatJanNormal").onclick = () => matAmpliar(false);
  if ($("matFonteVal")) $("matFonteVal").onclick = matFonteZerar;
  if ($("matCheiaFonte")) $("matCheiaFonte").onclick = matFonteZerar;
  [["btnMatColEstreita", "estreita"], ["btnMatColMedia", "media"], ["btnMatColLarga", "larga"]]
    .forEach(([id, c]) => { if ($(id)) $(id).onclick = () => matColunaDefinir(c); });
  matBotao("btnMatCheia", "ler em tela cheia", () => matCheiaTrocar(true));
  matBotao("btnMatCheiaTopo", "ler em tela cheia (topo)", () => matCheiaTrocar(true));
  matBotao("btnMatCheiaSair", "voltar do tela cheia", () => matCheiaTrocar(false));
  matBotao("btnMatSoGrifos", "só os grifos", () => matSoGrifosAlternar());
  matBotao("btnMatCheiaSoGrifos", "só os grifos (tela cheia)", () => matSoGrifosAlternar());
  matBotao("btnMatCheiaMaior", "letra maior (tela cheia)", () => matFonteMudar(1));
  matBotao("btnMatCheiaMenor", "letra menor (tela cheia)", () => matFonteMudar(-1));
  /* MESMA função dos botões de cima, de propósito: dois caminhos para o
   * mesmo gesto que não sejam o mesmo código acabam divergindo. */
  matBotao("btnMatCheiaMarcar", "pôr marcador (tela cheia)", matPorMarcador);
  matBotao("btnMatCheiaIr", "ir ao marcador (tela cheia)", matIrMarcador);
  /* ESC SAI DA TELA CHEIA ANTES de fechar o resumo. Sem isto, o gesto
   * mais natural para "voltar ao tamanho normal" fecharia a janela
   * inteira — e quem estava lendo perderia a página. */
  if ($("dlgMaterial")) {
    $("dlgMaterial").addEventListener("cancel", (e) => {
      if (!matCheia) return;
      if (e && e.preventDefault) e.preventDefault();
      matCheiaTrocar(false);
    });
    /* na tela cheia, as teclas + e − mudam a letra (como num leitor de livros); nunca enquanto se digita.
     * F entra e sai da tela cheia (lendo; v18.75.0) */
    $("dlgMaterial").addEventListener("keydown", (e) => {
      if (!e || e.ctrlKey || e.metaKey || e.altKey) return;
      const alvo = e.target || {};
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName || "") || alvo.isContentEditable) return;
      if ((e.key === "f" || e.key === "F") && matModo === "ler") { matCheiaTrocar(!matCheia); if (e.preventDefault) e.preventDefault(); return; }
      if (!matCheia) return;
      if (e.key === "+" || e.key === "=") { matFonteMudar(1); if (e.preventDefault) e.preventDefault(); }
      else if (e.key === "-" || e.key === "_") { matFonteMudar(-1); if (e.preventDefault) e.preventDefault(); }
    });
  }
  $("btnMatMaior").onclick = () => matFonteMudar(1);
  $("btnMatMenor").onclick = () => matFonteMudar(-1);
  $("btnMatLerReg").onclick = matRegistrarLeitura;
  /* T3: escrever na seção de um ramo devolve, a cada tecla, o texto inteiro para matTexto (o que se grava) */
  if ($("matTextoSecao") && $("matTextoSecao").addEventListener) $("matTextoSecao").addEventListener("input", matSecaoSincronizar);
  [["btnFmtB", () => matEnvolver("**")], ["btnFmtI", () => matEnvolver("_")],
   ["btnFmtM", () => matMarcaEdicao("destaque")], ["btnFmtH", () => matTituloAlternar()],
   ["btnFmtL", () => matListaAlternar()], ["btnFmtHr", () => matPrefixo("---\n")],
   ["btnFmtMkI", () => matMarcaEdicao("importante")], ["btnFmtMkQ", () => matMarcaEdicao("duvida")],
   ["btnFmtMkP", () => matMarcaEdicao("prova")], ["btnFmtMkG", () => matMarcaEdicao("pegadinha")],
   ["btnFmtMkD", () => matMarcaEdicao("destaque")]]
    .forEach(([id, fn]) => { if ($(id)) $(id).onclick = () => { fn(); if ($("matPopMarcas")) $("matPopMarcas").open = false; }; });
  /* apertar um botão da barra não pode tirar o foco (e a seleção) do campo */
  ["btnFmtB", "btnFmtI", "btnFmtM", "btnFmtH", "btnFmtL", "btnFmtHr", "btnFmtMkD", "btnFmtMkI", "btnFmtMkQ", "btnFmtMkP", "btnFmtMkG"]
    .forEach((id) => { if ($(id) && $(id).addEventListener) $(id).addEventListener("mousedown", (ev) => ev.preventDefault()); });
  /* DIGITAR É ALTERAÇÃO: antes só as marcas contavam, e fechar depois de escrever
   * no modo edição saía sem perguntar — o texto digitado se perdia */
  ["matTexto", "matTextoSecao"].forEach((id) => {
    const ta = $(id);
    if (!ta || !ta.addEventListener) return;
    ta.addEventListener("input", () => { matSujo = true; });
    /* atalhos: Ctrl+B negrito, Ctrl+I itálico (Ctrl+S salva, no diálogo todo) */
    ta.addEventListener("keydown", (ev) => {
      if (!ev || !(ev.ctrlKey || ev.metaKey) || ev.altKey || ev.shiftKey) return;
      const k = String(ev.key || "").toLowerCase();
      if (k === "b") { if (ev.preventDefault) ev.preventDefault(); matEnvolver("**"); }
      else if (k === "i") { if (ev.preventDefault) ev.preventDefault(); matEnvolver("_"); }
    });
  });
  if ($("dlgMaterial") && $("dlgMaterial").addEventListener) {
    $("dlgMaterial").addEventListener("keydown", (ev) => {
      if (!ev || !(ev.ctrlKey || ev.metaKey) || ev.altKey || String(ev.key || "").toLowerCase() !== "s") return;
      if (ev.preventDefault) ev.preventDefault();
      if ($("btnMatSalvarEstadoTopo") && $("btnMatSalvarEstadoTopo").onclick) $("btnMatSalvarEstadoTopo").onclick();
    });
  }
  /* matVirarCartoes fechava o resumo e trocava o app de modo; agora o
   * painel abre por cima. A função antiga fica como caminho para quem quer
   * mesmo levar o resumo inteiro para a bancada de cartões. */
  matCartoesIniciar();
  $("btnMatFechar").onclick = () => matFechar();
  if ($("matBusca")) {
    $("matBusca").addEventListener("input", () => {
      matFiltro = $("matBusca").value; matRender();
    });
  }
  if ($("matFEdital")) $("matFEdital").addEventListener("input", () => {
    matFEdital = $("matFEdital").value;
    /* trocar de edital limpa a disciplina: a que estava escolhida pode nem
     * existir no novo, e o resultado vazio pareceria "não tenho material" */
    if (matFDisc) { matFDisc = ""; if ($("matFDisc")) $("matFDisc").value = ""; }
    matRender();
  });
  if ($("matFDisc")) $("matFDisc").addEventListener("input", () => {
    matFDisc = $("matFDisc").value; matRender();
  });
  matRender();
}

/* =====================================================================
 * CARTÕES DO TÓPICO — sem sair do resumo
 *
 * O botão antigo fechava o material, trocava o app de modo e abria o
 * gerador: quem estava no meio de uma leitura marcada perdia o lugar. Este
 * painel abre POR CIMA (o navegador empilha <dialog> em camada própria) e,
 * ao fechar, a leitura continua onde estava.
 *
 * Sobre os DADOS, que é o que sustenta o resto do projeto: cada cartão
 * carrega as etiquetas que dizem de onde nasceu (disciplina, tópico,
 * concurso), e cada lote gravado deixa uma linha de procedência em
 * "cartoesInfo". Cartão sem origem é cartão que ninguém consegue devolver
 * ao lugar depois — foi o que nos custou a v8.79 inteira.
 * ===================================================================== */

/* Etiquetas planas. Planas porque "::" é o separador de campos do material:
 * hierarquia do Anki aqui faz o cartão voltar mutilado (medido na v8.76). */
/* A ÚLTIMA ETIQUETA DIZ DE ONDE O CARTÃO VEIO.
 * Era sempre "de_resumo", inclusive nos cartões nascidos de uma questão —
 * uma etiqueta que mente sobre a procedência estraga justamente a busca
 * que ela existe para servir ("quais cartões saíram das questões?"). */
/* Junta listas de etiquetas SEM repetir, preservando a ordem da
 * primeira aparição. A comparação ignora maiúsculas: "Direito_Financeiro"
 * e "direito_financeiro" são a mesma etiqueta para quem procura, e
 * guardar as duas só faz a lista crescer. */
function matJuntarTags() {
  const vistas = {}, saida = [];
  Array.prototype.slice.call(arguments).forEach((lista) => {
    (lista || []).forEach((tg) => {
      const t0 = String(tg || "").trim();
      if (!t0) return;
      const k = t0.toLowerCase();
      if (vistas[k]) return;
      vistas[k] = 1;
      saida.push(t0);
    });
  });
  return saida;
}

function matEtiquetasTopico(disciplina, topico, concurso, origem) {
  const achatar = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  const tags = [];
  if (disciplina) tags.push("disc_" + achatar(disciplina));
  if (topico) tags.push("top_" + achatar(topico));
  if (concurso) tags.push("concurso_" + achatar(concurso));
  tags.push(origem === "questao" ? "de_questao" : "de_resumo");
  return tags.filter(Boolean);
}

/* Quando o painel é aberto de FORA do resumo — de uma questão, por
 * exemplo — o prompt não sai do resumo, e gravar o resumo aqui seria
 * gravar o que estiver na caixa, que pode ser de outro tópico ou vazio. */
let mcPromptDeFora = null;
let mcVoltarPara = null;    /* "questoes" quando o painel veio de uma questão */
/* (v18.57.0) a questão de onde os cartões nascem: cada cartão gravado leva a etiqueta dela (qsEtiquetaDaQuestao), e é por ela
 * que a questão sabe "já virou N cartões" e mostra quais */
let mcOrigemQuestao = null;
function qsEtiquetaDaQuestao(id) { return "qs_" + String(id || "").replace(/[^A-Za-z0-9]/g, ""); }

function matCartoesAbrir(opts) {
  if (!matAtual) return;
  const o = opts || {};
  mcPromptDeFora = o.prompt ? String(o.prompt) : null;
  mcVoltarPara = o.voltarPara || null;
  mcOrigemQuestao = o.origemQuestao ? String(o.origemQuestao) : null;
  if ($("btnMcFechar")) {
    $("btnMcFechar").textContent = t(o.voltarPara === "questoes"
      ? "mc_voltar_questoes"
      : (o.voltarPara === "cartoes" ? "mc_voltar_cartoes" : "mc_voltar"));
  }
  /* grava o texto antes: o prompt sai do que está escrito agora, e o
   * resumo em si não é rascunho */
  if (!o.semGravarResumo) {
    matGravar(matAtual.chave, $("matTexto").value,
      { disciplina: matAtual.disciplina, topico: matAtual.topico });
  }
  const r = matResumos[matAtual.chave] || {};
  const jaTem = matContarCartoes(matAtual.chave);
  $("mcSub").textContent = (o.sub || t("mc_sub", {
    d: matAtual.disciplina, tp: matAtual.topico, n: jaTem }));
  $("mcTexto").value = "";
  if ($("mcTipo") && typeof pcEscolhaLer === "function") { const e = pcEscolhaLer(); $("mcTipo").value = e.tipo; $("mcQtd").value = e.qtd; }
  if ($("mcPromptVer")) { $("mcPromptVer").hidden = true; $("mcPromptVer").open = false; }
  if ($("mcPromptTexto")) $("mcPromptTexto").value = "";
  $("mcAviso").hidden = true;
  $("mcPreview").innerHTML = "";
  if ($("btnMcVer")) $("btnMcVer").hidden = !jaTem;
  if ($("mcAcoesSalvos")) $("mcAcoesSalvos").hidden = false;
  abrirModal("dlgMatCartoes");
  reg("MATERIAL-CARTOES", "painel aberto", matAtual.topico
      + " · " + String(r.texto || "").length + " caracteres de resumo, "
      + jaTem + " cartões já salvos");
}

function matCartoesPrompt() {
  if (!matAtual) return;
  const r = matResumos[matAtual.chave] || {};
  const txt = mcPromptDeFora || t("mc_prompt", {
    d: matAtual.disciplina, tp: matAtual.topico,
    frentes: pcFrentesDoTopico(matAtual.disciplina, matAtual.topico),
    tipo: $("mcTipo") && $("mcTipo").value ? $("mcTipo").value : "rico",
    qtd: $("mcQtd") && $("mcQtd").value ? $("mcQtd").value : "auto",
    resumo: String(r.texto || ""),
    tags: matEtiquetasTopico(matAtual.disciplina, matAtual.topico,
      r.concurso || (typeof concursoAtual === "function" ? concursoAtual().nome : ""),
      mcPromptDeFora ? "questao" : "resumo").join(" "),
  });

  /* MOSTRA O QUE FOI COPIADO, E DIZ SE COPIOU.
   * Antes o botão copiava calado: não dava para saber se tinha funcionado
   * nem o que tinha ido para a área de transferência — e, nos navegadores
   * que negam acesso à área de transferência, nada acontecia mesmo.
   * Agora o texto fica à vista, para conferir e para colar à mão. */
  if ($("mcPromptTexto")) $("mcPromptTexto").value = txt;
  if ($("mcPromptVer")) $("mcPromptVer").hidden = false;

  let copiou = false;
  try {
    const p = navigator.clipboard && navigator.clipboard.writeText(txt);
    copiou = true;
    if (p && p.catch) p.catch(() => { matCartoesPromptFalhou(); });
  } catch (e) { copiou = false; }
  if (!copiou) matCartoesPromptFalhou();
  else {
    const b = $("btnMcPrompt");
    if (b) {
      if (b._voltar) clearTimeout(b._voltar);
      /* se a tradução ainda não tiver sido aplicada, textContent está
       * vazio — guardar o vazio faria o rótulo sumir depois do aviso */
      b._rot = b._rot || b.textContent || t("mc_prompt_btn");
      b.textContent = t("mc_prompt_copiado_btn", { n: txt.length });
      b.classList.add("btn-salvo");
      b._voltar = setTimeout(() => {
        b.textContent = b._rot;
        b.classList.remove("btn-salvo");
        b._voltar = null;
      }, 2200);
    }
  }
  reg("MATERIAL-CARTOES", copiou ? "prompt copiado" : "prompt gerado (sem copiar)",
      matAtual.topico + " · " + txt.length + " caracteres"
      + (mcPromptDeFora ? " · de uma questão" : ""));
  try {
    gerReg("cartoes", "prompt",
      copiou ? "prompt copiado" : "prompt gerado (a área de transferência recusou)",
      txt.length + " caracteres" + (mcPromptDeFora ? " · a partir de uma questão" : ""),
      { topico: matAtual.topico, disciplina: matAtual.disciplina });
  } catch (e) {}
  if (copiou) toast("mc_prompt_copiado");
}

/* o navegador negou a área de transferência: o texto já está à mostra,
 * então basta abrir o bloco e explicar */
function matCartoesPromptFalhou() {
  if ($("mcPromptVer")) $("mcPromptVer").open = true;
  const b = $("btnMcPrompt");
  if (b) {
    if (b._voltar) clearTimeout(b._voltar);
    b._rot = b._rot || b.textContent || t("mc_prompt_btn");
    b.textContent = t("mc_prompt_falhou_btn");
    b._voltar = setTimeout(() => { b.textContent = b._rot; b._voltar = null; }, 3000);
  }
}

/* Lê com o parser do próprio app: o que não passa aqui não passaria na
 * exportação depois, e é melhor a pessoa saber agora. */
function matCartoesLer() {
  const bruto = $("mcTexto").value;
  if (!bruto.trim())
    return { cards: [], avisos: [], ignorados: [], suspeitos: [], repetidos: 0 };
  const r = parseText(bruto);
  const jaTem = new Set(
    String((matResumos[matAtual.chave] || {}).cartoes || "")
      .split("\n").map((l) => l.split("::")[0].trim().toLowerCase()).filter(Boolean));
  let repetidos = 0;
  r.cards.forEach((c) => {
    c._repetido = jaTem.has(String(c.front || "").trim().toLowerCase());
    if (c._repetido) repetidos++;
  });
  /* O PARSER JÁ SABIA DE TUDO ISSO — qual linha foi recusada, o número
   * dela, o texto e a frase do motivo — e esta função jogava fora
   * `ignorados` e as `issues` de cada cartão no caminho de volta. O que
   * sobrava era a CONTAGEM: "1 aviso(s)", sem nenhum caminho para
   * descobrir qual. Contar um problema sem dizer qual é pior do que não
   * contar: a pessoa fica sabendo que algo deu errado e sem saída. */
  const suspeitos = r.cards
    .filter((c) => c.issues && c.issues.length)
    .map((c) => ({ linha: c.line, txt: String(c.front || "").slice(0, 90),
                   motivos: c.issues.slice() }));
  return { cards: r.cards, avisos: r.warnings || [],
           ignorados: r.ignorados || [], suspeitos, repetidos };
}

/* As linhas recusadas viram uma lista com número, motivo e o texto que
 * foi jogado fora. O texto inteiro importa: sem ele, "linha 1 sem ::"
 * obriga a pessoa a contar linhas no campo acima para achar o culpado. */
/* (19.118.0) O MOTIVO EM POUCAS PALAVRAS. A frase do leitor ("Linha 5: sem o delimitador '::' — ignorada. Conteúdo:
 * '…'") repetia o número da linha e o texto, que a tela já mostra ao lado — e descrevia o sintoma, não a causa. A frase
 * inteira continua no registro; aqui fica o que a pessoa precisa para decidir. */
function mcMotivoCurto(x) {
  const m = String((x && x.motivo) || "");
  if (x && x.tipo === "recusada") {
    if (typeof ehLinhaContinuacao === "function" && ehLinhaContinuacao(x.txt)) return t("mc_mot_continua");
    if (/'::'/.test(m)) return t("mc_mot_sem_delim");
    return m.replace(/^\s*(?:Linha|Line)\s+\d+\s*:\s*/i, "").replace(/\s*(?:Conteúdo|Content)\s*:[\s\S]*$/i, "").trim() || m;
  }
  return m;
}

/* virar explicação: a linha recusada ganha o "+" e passa a ser o "saiba mais" do cartão de cima (as linhas coladas
 * logo abaixo dela vão junto — o leitor já as junta à explicação) */
function mcVirarExplicacao(linhas) {
  const ta = $("mcTexto");
  if (!ta || !linhas || !linhas.length) return 0;
  const ls = String(ta.value).split("\n");
  let n = 0;
  linhas.forEach((l) => {
    const k = l - 1;
    if (k < 0 || k >= ls.length) return;
    const s = ls[k].trim();
    if (!s || /^[+@#]/.test(s) || /^\*\s/.test(s)) return;
    ls[k] = "+ " + s;
    n++;
  });
  if (!n) return 0;
  ta.value = ls.join("\n");
  mcUltimaLeitura = "";
  try { gerReg("cartoes", "leitura", "linha(s) viraram explicação do cartão de cima", "linha(s) " + linhas.join(", "), { topico: (matAtual && matAtual.topico) || "" }); } catch (e) {}
  matCartoesConferir();
  return n;
}

/* tocar no aviso leva à linha no campo, selecionada — sem contar linhas à mão */
function mcIrParaLinha(n) {
  const ta = $("mcTexto");
  if (!ta || !n) return false;
  const ls = String(ta.value).split("\n");
  if (n > ls.length) return false;
  let a = 0;
  for (let i = 0; i < n - 1; i++) a += ls[i].length + 1;
  try { ta.focus(); } catch (e) {}
  try { ta.setSelectionRange(a, a + ls[n - 1].length); } catch (e) {}
  try {
    const lh = parseFloat(getComputedStyle(ta).lineHeight) || 18;
    ta.scrollTop = Math.max(0, (n - 3) * lh);
    if (ta.scrollIntoView) ta.scrollIntoView({ block: "center", behavior: "smooth" });
  } catch (e) {}
  return true;
}

function matCartoesPintarRecusadas(r) {
  const cx = $("mcRecusadas"), ul = $("mcRecusadasLista");
  if (!cx || !ul) return [];
  ul.innerHTML = "";
  const itens = [];
  (r.avisos || []).forEach((msg, i) => {
    const ig = (r.ignorados || [])[i] || {};
    itens.push({ tipo: "recusada", linha: ig.line || 0,
                 motivo: msg, txt: ig.texto || "" });
  });
  (r.suspeitos || []).forEach((sp) => {
    itens.push({ tipo: "suspeito", linha: sp.linha || 0,
                 motivo: sp.motivos.join(" · "), txt: sp.txt || "" });
  });
  if ($("mcRecusadasN")) $("mcRecusadasN").textContent = itens.length ? "(" + itens.length + ")" : "";
  if (!itens.length) { cx.hidden = true; return itens; }
  cx.hidden = false;
  /* há cartão ACIMA da linha? só então "virar explicação do cartão de cima" faz sentido */
  const linhasDeCartao = (r.cards || []).map((c) => c.line || 0);
  const temCartaoAntes = (l) => linhasDeCartao.some((c) => c && c < l);
  itens.forEach((x) => {
    x.curto = mcMotivoCurto(x);
    x.explicacao = x.tipo === "recusada" && temCartaoAntes(x.linha);
  });
  /* (19.118.0) AGRUPADAS PELA CAUSA: três avisos iguais em vermelho cansavam e escondiam que era UM problema só */
  const grupos = [];
  itens.forEach((x) => {
    const k = x.tipo + "|" + x.curto;
    let g = grupos.filter((y) => y.k === k)[0];
    if (!g) { g = { k, tipo: x.tipo, curto: x.curto, itens: [] }; grupos.push(g); }
    g.itens.push(x);
  });
  const botao = (rot, tip, fn, cls) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn-min mc-rec-bt" + (cls ? " " + cls : "");
    b.textContent = rot;
    if (tip) b.title = tip;
    b.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); fn(); };
    return b;
  };
  grupos.forEach((g) => {
    const emGrupo = g.itens.length > 1;
    if (emGrupo) {
      const gh = document.createElement("li");
      gh.className = "mc-grupo mc-grupo-" + g.tipo;
      const gt = document.createElement("span");
      gt.className = "mc-grupo-tit";
      gt.textContent = t("mc_grupo_tit", { n: g.itens.length, m: g.curto });
      gh.append(gt);
      const comCima = g.itens.filter((x) => x.explicacao).map((x) => x.linha);
      if (comCima.length > 1) {
        gh.append(botao(t("mc_virar_exp_n", { n: comCima.length }), t("mc_virar_exp_aj"), () => mcVirarExplicacao(comCima), "mc-rec-bt-forte"));
      }
      ul.append(gh);
    }
    g.itens.forEach((x) => {
      const li = document.createElement("li");
      li.className = "mc-recusada mc-recusada-" + x.tipo + (emGrupo ? " mc-no-grupo" : "");
      li.title = t("mc_ir_linha_aj");
      /* tocar (ou Enter, no teclado) leva à linha: um botão "ir para a linha" em cada item era mais texto repetido */
      li.tabIndex = 0;
      li.onclick = () => mcIrParaLinha(x.linha);
      li.onkeydown = (ev) => {
        if (ev && (ev.key === "Enter" || ev.key === " ") && ev.target === li) { ev.preventDefault(); mcIrParaLinha(x.linha); }
      };
      const cab = document.createElement("div");
      cab.className = "mc-recusada-cab";
      /* RECUSADA e A CONFERIR são coisas diferentes e precisam parecer
       * diferentes: uma não virou cartão, a outra virou e pode estar
       * torta. Numa lista só, a pessoa apaga o que estava bom.
       * (19.118.0) A cor fica no SELO, não na frase inteira. */
      const selo = document.createElement("span");
      selo.className = "mc-selo mc-selo-" + x.tipo;
      selo.textContent = t(x.tipo === "recusada" ? "mc_selo_rec" : "mc_selo_susp", { l: x.linha || "?" });
      cab.append(selo);
      if (!emGrupo) {
        const mo = document.createElement("span");
        mo.className = "mc-motivo";
        mo.textContent = x.curto;
        cab.append(mo);
      }
      li.append(cab);
      if (x.txt) {
        const tx = document.createElement("div");
        tx.className = "mc-recusada-txt";
        tx.textContent = x.txt;
        li.append(tx);
        if (x.txt.length > 140) {
          tx.classList.add("mc-curto");
          const mais = botao(t("mc_ver_mais"), "", () => {
            const curto = tx.classList.toggle("mc-curto");
            mais.textContent = t(curto ? "mc_ver_mais" : "mc_ver_menos");
          }, "mc-rec-bt-link");
          li.append(mais);
        }
      }
      if (x.explicacao) {
        const ac = document.createElement("div");
        ac.className = "mc-recusada-acoes";
        ac.append(botao(t("mc_virar_exp"), t("mc_virar_exp_aj"), () => mcVirarExplicacao([x.linha])));
        li.append(ac);
      }
      ul.append(li);
    });
  });
  return itens;
}

/* (19.118.0) A LINHA DE STATUS: contadores curtos, no lugar da faixa amarela de frase inteira — amarelo só quando há
 * aviso. O texto continua dizendo "N cartão(ões)" e "N aviso(s)". */
function mcPintarStatus(av, n, a, rep) {
  av.className = "mc-status" + (a ? " mc-status-av" : "");
  av.textContent = "";
  const chip = (txt, cls) => {
    const s = document.createElement("span");
    s.className = "mc-chip " + cls;
    s.textContent = txt;
    av.append(s);
  };
  chip(t("mc_chip_lidos", { n }), "mc-chip-ok");
  chip(t(a ? "mc_chip_avisos" : "mc_chip_sem_aviso", { a }), a ? "mc-chip-av" : "mc-chip-ok");
  if (rep) chip(t("mc_chip_rep", { r: rep }), "mc-chip-rep");
}

/* A CONFERÊNCIA RODA A CADA TECLA DIGITADA — está no "input" do campo.
 * Registrar toda vez encheria o log com trezentas linhas iguais e ele
 * deixaria de servir para o que foi feito. Então só entra quando o
 * RESULTADO muda: outra contagem, outro motivo. Digitar sem alterar o
 * que o parser entende não produz linha nenhuma. */
let mcUltimaLeitura = "";

function matCartoesRegistrarLeitura(r, recusadas) {
  if (typeof gerReg !== "function") return;
  const assinatura = [r.cards.length, r.repetidos,
    (recusadas || []).map((x) => x.linha + ":" + x.motivo).join("|")].join("/");
  if (assinatura === mcUltimaLeitura) return;
  mcUltimaLeitura = assinatura;
  /* campo vazio não é evento: é o estado de partida */
  if (!r.cards.length && !(recusadas || []).length) return;
  try {
    gerReg("cartoes", "leitura", "texto conferido",
      r.cards.length + " lido(s) · " + (recusadas || []).length
      + " aviso(s) · " + r.repetidos + " já existia(m)",
      { topico: (matAtual && matAtual.topico) || "",
        disciplina: (matAtual && matAtual.disciplina) || "",
        motivos: (recusadas || []).map((x) => ({
          linha: x.linha, txtMotivo: x.motivo, txt: x.txt })),
        numeros: { lidos: r.cards.length, avisos: (recusadas || []).length,
                   repetidos: r.repetidos } });
  } catch (e) {}
}

/* ------------------------------------------------------------------
 * CONSERTAR O TEXTO COLADO — o mesmo mecanismo da bancada de cartões.
 *
 * A bancada já tinha uma cadeia de correções seguras (juntar linha
 * partida, tirar marcador de lista, converter markdown, separar título
 * grudado) e um prompt de correção para o que nenhuma regra adivinha. O
 * painel de cartões do material não tinha nem um nem outro: quem colava
 * cinquenta cartões tortos via cinquenta avisos e nenhuma saída.
 *
 * A REDE DE SEGURANÇA É A PARTE IMPORTANTE. Uma correção automática que
 * "arruma" perdendo três cartões ou as etiquetas de todos é pior do que
 * não corrigir — e o estrago só apareceria dias depois, no Anki. Por
 * isso o conserto é medido antes e depois, e recusado se qualquer uma
 * das duas contagens cair.
 * ------------------------------------------------------------------ */
/* A REDE DE SEGURANÇA, separada de quem a usa.
 *
 * Fica em função própria por duas razões. A primeira é que ela é a parte
 * que não pode errar: um conserto que "arruma" perdendo três cartões ou
 * as etiquetas de todos é pior do que não consertar, e o estrago só
 * apareceria dias depois, dentro do Anki. A segunda é que assim ela se
 * testa sozinha, com números na mão, sem precisar fabricar um texto que
 * provoque a perda — e um teste que depende de provocar o desastre é um
 * teste que deixa de valer quando o desastre muda de forma.
 *
 * CARTÕES REAIS, não `cartoes`: juntar uma linha partida REDUZ a
 * contagem bruta sem perder nada, e alarme falso aqui treinaria a pessoa
 * a ignorar o alarme. */
function matConsertoPerdas(antes, depois) {
  const perdas = [];
  if (depois.cartoesReais < antes.cartoesReais) {
    perdas.push(t("mc_perde_cartoes",
      { c1: antes.cartoesReais, c2: depois.cartoesReais }));
  }
  if (depois.tags < antes.tags) {
    perdas.push(t("mc_perde_tags", { t1: antes.tags, t2: depois.tags }));
  }
  return perdas;
}

async function matCartoesConsertar() {
  const bruto = $("mcTexto").value;
  if (!bruto.trim()) { uiAlert(t("mc_nada_lido")); return false; }
  if (typeof correcaoDeTudo !== "function") return false;

  const fn = correcaoDeTudo(bruto);
  if (!fn) { await uiAlert(t("mc_consertar_nada")); return false; }
  const novo = fn(bruto);
  if (novo === bruto) { await uiAlert(t("mc_consertar_nada")); return false; }

  const antes = resumoTexto(bruto), depois = resumoTexto(novo);
  const perdas = matConsertoPerdas(antes, depois);
  if (perdas.length) {
    try {
      gerReg("cartoes", "descarte", "conserto recusado pela rede de segurança",
        perdas.join(" · "),
        { topico: (matAtual && matAtual.topico) || "" });
    } catch (e) {}
    await uiAlert(t("mc_consertar_perde", { p: perdas.join(" · ") }));
    return false;
  }

  const oque = String(fn.name || "").replace(/corrigir|remover/gi, "").trim()
    || t("mc_consertar");
  if (!(await uiConfirm(t("mc_consertar_conf", {
    o: oque, c1: antes.cartoes, c2: depois.cartoes,
    t1: antes.tags, t2: depois.tags,
    a1: antes.avisos + antes.suspeitos, a2: depois.avisos + depois.suspeitos,
  })))) return false;

  $("mcTexto").value = novo;
  mcUltimaLeitura = "";
  const r = matCartoesConferir();
  try {
    gerReg("cartoes", "leitura", "texto consertado automaticamente",
      oque + " · " + antes.cartoes + "→" + depois.cartoes + " cartões · "
      + (antes.avisos + antes.suspeitos) + "→"
      + (depois.avisos + depois.suspeitos) + " avisos",
      { topico: (matAtual && matAtual.topico) || "",
        disciplina: (matAtual && matAtual.disciplina) || "" });
  } catch (e) {}
  await uiAlert(t("mc_consertado", { c: r.cards.length,
    a: depois.avisos + depois.suspeitos }));
  return true;
}

/* O CAMINHO DA IA, para o que nenhuma regra consegue adivinhar: o mesmo
 * prompt da bancada, com as linhas numeradas e o problema de cada uma. */
function matCartoesPromptCorrecao() {
  const bruto = $("mcTexto").value;
  if (!bruto.trim()) { uiAlert(t("mc_nada_lido")); return false; }
  if (typeof montarPromptCorrecao !== "function") return false;
  const r = parseText(bruto);
  if (!r.warnings.length && !r.nSuspicious) {
    uiAlert(t("mc_prompt_fix_nada"));
    return false;
  }
  const txt = montarPromptCorrecao(bruto, r);
  try { navigator.clipboard.writeText(txt); } catch (e) {}
  try {
    gerReg("cartoes", "prompt", "prompt de correção copiado",
      txt.length + " caracteres · " + r.warnings.length + " aviso(s), "
      + r.nSuspicious + " a conferir",
      { topico: (matAtual && matAtual.topico) || "" });
  } catch (e) {}
  uiAlert(t("mc_prompt_fix_copiado", { n: txt.length }));
  return true;
}

function matCartoesConferir() {
  const r = matCartoesLer();
  const av = $("mcAviso");
  const pv = $("mcPreview");
  pv.innerHTML = "";
  const recusadas = matCartoesPintarRecusadas(r);
  if (!r.cards.length) {
    av.hidden = !$("mcTexto").value.trim();
    av.className = "ed-nao-cabe";
    av.textContent = t("mc_nada_lido");
    matCartoesRegistrarLeitura(r, recusadas);
    return r;
  }
  av.hidden = false;
  /* a contagem agora soma as duas coisas que a lista embaixo mostra —
   * antes contava só os avisos do parser e escondia os cartões tortos */
  mcPintarStatus(av, r.cards.length, recusadas.length, r.repetidos);
  matCartoesRegistrarLeitura(r, recusadas);

  const concurso = (matResumos[matAtual.chave] || {}).concurso
    || (typeof concursoAtual === "function" ? concursoAtual().nome : "");
  const tags = matEtiquetasTopico(matAtual.disciplina, matAtual.topico, concurso,
    mcPromptDeFora ? "questao" : "resumo");
  r.cards.slice(0, 40).forEach((c) => {
    const d = document.createElement("div");
    d.className = "mc-card";
    const f = document.createElement("div");
    f.className = "mc-frente"; f.textContent = c.front;
    const v = document.createElement("div");
    v.className = "mc-verso"; v.textContent = String(c.back || "").slice(0, 160);
    const tg = document.createElement("div");
    tg.className = "mc-tags"; tg.textContent = tags.join(" · ");
    d.append(f, v, tg);
    /* ver aumentado e apagar, cartão a cartão: julgar um cartão exige
     * vê-lo do jeito que ele vai aparecer, não numa linha espremida */
    const ac = document.createElement("div");
    ac.className = "mc-card-acoes";
    const bAmp = document.createElement("button");
    bAmp.type = "button"; bAmp.className = "btn-min";
    bAmp.textContent = t("mc_ampliar");
    bAmp.title = t("mc_ampliar_ajuda");
    /* a lista da CONFERÊNCIA, não a dos salvos — e com a resposta à vista,
     * porque aqui a pessoa está julgando o cartão, não se testando */
    bAmp.onclick = () => mcEstudarAbrir(r.cards.indexOf(c),
      { lista: r.cards, revelado: true, deOnde: "conferencia" });
    ac.append(bAmp);
    if (c._repetido) {
      const bDel = document.createElement("button");
      bDel.type = "button"; bDel.className = "btn-min btn-min-perigo";
      bDel.textContent = t("mc_apagar_este");
      bDel.title = t("mc_apagar_ajuda");
      bDel.onclick = () => {
        mcEstCartoes = mcCartoesSalvos();
        const k = mcEstCartoes.findIndex((x) =>
          String(x.front || "").trim().toLowerCase() === String(c.front || "").trim().toLowerCase());
        if (k >= 0) mcApagarCartao(k);
      };
      ac.append(bDel);
    }
    d.append(ac);
    if (c._repetido) {
      const j = document.createElement("div");
      j.className = "mc-jatem"; j.textContent = t("mc_ja_existe");
      d.append(j);
    }
    pv.append(d);
  });
  return r;
}

async function matCartoesSalvar() {
  if (!matAtual) return;
  const r = matCartoesLer();
  const novos = r.cards.filter((c) => !c._repetido);
  if (!novos.length) {
    reg("MATERIAL-CARTOES", "nada a salvar",
        r.cards.length + " lidos, " + r.repetidos + " já existiam");
    try {
      gerReg("cartoes", "descarte", "nada a salvar",
        r.cards.length + " lido(s), " + r.repetidos + " já existia(m)",
        { topico: matAtual.topico, disciplina: matAtual.disciplina });
    } catch (e) {}
    uiAlert(t(r.cards.length ? "mc_todos_repetidos" : "mc_nada_lido"));
    return;
  }
  if (!(await uiConfirm(t("mc_conf_salvar", {
    n: novos.length, tp: matAtual.topico, r: r.repetidos })))) {
    reg("MATERIAL-CARTOES", "gravação cancelada por você", novos.length + " cartões");
    try {
      gerReg("cartoes", "descarte", "gravação cancelada por você",
        novos.length + " cartão(ões) que estavam prontos",
        { topico: matAtual.topico, disciplina: matAtual.disciplina });
    } catch (e) {}
    return;
  }

  const reg0 = matResumos[matAtual.chave] || {};
  const concurso = reg0.concurso
    || (typeof concursoAtual === "function" ? concursoAtual().nome : "");
  const tags = matEtiquetasTopico(matAtual.disciplina, matAtual.topico, concurso,
    mcPromptDeFora ? "questao" : "resumo");
  const limpa = cmCampo;
  const linhas = novos.map((c) => {
    const ex = cmExtrasCartao(c);
    return ex.antes.concat([
    limpa(c.front) + " :: " + limpa(c.back) + " :: "
    /* SEM REPETIR. O prompt manda a IA escrever exatamente as etiquetas
     * do tópico no terceiro campo, e aqui elas eram acrescentadas OUTRA
     * VEZ — toda linha salva saía com as quatro tags em dobro, e a tela
     * de estudo as mostrava duas vezes seguidas. O Anki junta iguais na
     * importação, então o estrago era invisível lá e permanente aqui. */
    + matJuntarTags(tags,
        (c.tags || []).map((x) => String(x).replace(/::/g, "_"))
          .concat(mcOrigemQuestao ? [qsEtiquetaDaQuestao(mcOrigemQuestao)] : [])).join(" ")
    ], ex.depois);
  }).reduce((a, b) => a.concat(b), []);

  const antes = String(reg0.cartoes || "").replace(/\s*$/, "");
  matGravarCartoes(matAtual.chave, (antes ? antes + "\n" : "") + linhas.join("\n"),
    { disciplina: matAtual.disciplina, topico: matAtual.topico, concurso });

  /* PROCEDÊNCIA. Isto não é enfeite: é o que permite, meses depois,
   * responder "de qual resumo saiu este cartão e quando". */
  const alvo = matResumos[matAtual.chave];
  alvo.cartoesInfo = (alvo.cartoesInfo || []).concat([{
    quando: new Date().toISOString(), n: novos.length,
    origem: mcOrigemQuestao ? "questao" : "resumo", concurso,
    qid: mcOrigemQuestao || undefined,
    resumoChars: String(alvo.texto || "").length,
    app: (typeof VERSAO === "string" ? VERSAO : ""),
  }]);
  matSalvar();

  reg("MATERIAL-CARTOES", "gravados no tópico",
      novos.length + " cartões em " + matAtual.topico
      + " (" + r.repetidos + " repetidos ignorados) · etiquetas: " + tags.join(" "));
  try {
    gerReg("cartoes", "gravacao", "gravados no tópico",
      novos.length + " cartão(ões) · " + r.repetidos + " repetido(s) ignorado(s)"
      + " · etiquetas: " + tags.join(" "),
      { topico: matAtual.topico, disciplina: matAtual.disciplina,
        numeros: { gravados: novos.length, repetidos: r.repetidos } });
  } catch (e) {}
  $("mcTexto").value = "";
  mcUltimaLeitura = "";
  matCartoesConferir();
  if ($("btnMcVer")) $("btnMcVer").hidden = false;
  await uiAlert(t("mc_salvos", { n: novos.length, tp: matAtual.topico }));
}

/* Ver o que já está salvo, sem sair do painel. */
function matCartoesVer() {
  const txt = String((matResumos[matAtual.chave] || {}).cartoes || "");
  $("mcTexto").value = txt;
  matCartoesConferir();
  reg("MATERIAL-CARTOES", "cartões salvos trazidos para conferência",
      matContarCartoes(matAtual.chave) + " cartões");
}

function matCartoesIniciar() {
  if ($("btnMatCartoes")) $("btnMatCartoes").onclick = matCartoesAbrir;
  if ($("btnMcPrompt")) $("btnMcPrompt").onclick = matCartoesPrompt;
  const guardaEscolha = () => { if ($("mcTipo") && typeof pcEscolhaGuardar === "function") pcEscolhaGuardar($("mcTipo").value, $("mcQtd").value); };
  if ($("mcTipo")) $("mcTipo").onchange = guardaEscolha;
  if ($("mcQtd")) $("mcQtd").onchange = guardaEscolha;
  if ($("btnMcSalvar")) $("btnMcSalvar").onclick = matCartoesSalvar;
  if ($("btnMcVer")) $("btnMcVer").onclick = matCartoesVer;
  /* pelos dois botões novos passa o envoltório que registra a falha: um
   * erro dentro de um conserto automático é justamente o que ninguém
   * consegue relatar sem uma linha de log */
  matBotao("btnMcConsertar", "consertar o texto colado", matCartoesConsertar);
  matBotao("btnMcPromptFix", "prompt de correção dos cartões",
    matCartoesPromptCorrecao);
  /* VOLTAR PARA ONDE SE VEIO.
   * O botão dizia sempre "Voltar ao resumo". Quem chegou aqui de uma
   * questão era despejado no resumo, com a rodada de questões fechada
   * atrás — e tinha de reabrir tudo para continuar de onde estava. */
  if ($("btnMcFechar")) {
    $("btnMcFechar").onclick = () => {
      $("dlgMatCartoes").close();
      if (mcVoltarPara === "questoes" && typeof qsUiVoltarASessao === "function") {
        qsUiVoltarASessao();
      } else if (mcVoltarPara === "cartoes" && matAtual) {
        try { estcEstudarTopico(matAtual.disciplina, matAtual.topico); } catch (e) {}
      }
      mcVoltarPara = null;
    };
  }
  if ($("mcTexto")) $("mcTexto").addEventListener("input", matCartoesConferir);
  /* (19.118.0) COLAR DEIXA RASTRO: os mesmos avisos voltando depois de um conserto não diziam se o texto tinha sido
   * colado de novo — agora o registro da geração diz */
  if ($("mcTexto")) $("mcTexto").addEventListener("paste", () => {
    setTimeout(() => {
      try {
        const v = String($("mcTexto").value || "");
        gerReg("cartoes", "leitura", "texto colado no campo", v.length + " caracteres · " + v.split("\n").length + " linha(s)",
          { topico: (matAtual && matAtual.topico) || "" });
      } catch (e) {}
    }, 0);
  });
  mcEstudoIniciar();
}

/* =====================================================================
 * ESTUDAR OS CARTÕES DO TÓPICO EM TELA
 *
 * No MESMO desenho do módulo de cartões (renderCartaoEstilizado): o que se
 * vê aqui é o que vai para o Anki. Serve para revisar sem exportar, e para
 * julgar se o cartão presta — porque cartão ruim só se revela quando você
 * tenta responder a ele.
 * ===================================================================== */
let mcEstCartoes = [];
let mcEstIdx = 0;
let mcEstMostra = false;

function mcCartoesSalvos() {
  if (!matAtual) return [];
  const bruto = String((matResumos[matAtual.chave] || {}).cartoes || "");
  if (!bruto.trim()) return [];
  try { return parseText(bruto).cards; } catch (e) { return []; }
}

/* CONFERIR NÃO É ESTUDAR.
 *
 * "Ampliar", na lista do que acabou de ser colado, serve para OLHAR o
 * cartão inteiro e julgar se presta — a resposta tem de estar à vista.
 * "Estudar em tela" é o contrário: a resposta só aparece quando você
 * pedir, senão não é teste, é leitura.
 *
 * E havia um defeito pior: ampliar indexava nos cartões JÁ SALVOS, e não
 * nos que estavam na conferência. Ampliar o terceiro cartão colado abria
 * o terceiro cartão antigo do tópico — outro cartão, sem aviso nenhum.
 */
let mcEstDeOnde = null;

/* ONDE PAREI, POR TÓPICO.
 *
 * A sessão de questões já voltava de onde parou; a pilha de cartões
 * recomeçava do primeiro. Com cinquenta cartões, "continuar amanhã"
 * significava passar por trinta que já tinham sido vistos — e a saída
 * prática vira não voltar mais.
 *
 * Guardado por TÓPICO, e não um número global: cada pilha tem o seu
 * lugar, e um índice compartilhado abriria o cartão 30 de uma pilha de
 * 5. Guardado também o TAMANHO da pilha de então: se ela mudou de
 * tamanho — cartões apagados, cartões novos — o índice velho aponta
 * para outro cartão, e recomeçar do início é mais honesto do que abrir
 * um cartão qualquer dizendo que foi ali que você parou. */
const MC_PAREI_CHAVE = "eac_mc_parei";

function mcPareiLer() {
  try { return JSON.parse(localStorage.getItem(MC_PAREI_CHAVE) || "{}") || {}; }
  catch (e) { return {}; }
}

function mcPareiGuardar(chave, idx, total) {
  if (!chave) return false;
  const tudo = mcPareiLer();
  if (idx <= 0) delete tudo[chave];       /* no primeiro, não há o que guardar */
  else tudo[chave] = { i: idx, n: total, q: new Date().toISOString() };
  try { localStorage.setItem(MC_PAREI_CHAVE, JSON.stringify(tudo)); } catch (e) {}
  return true;
}

function mcPareiDe(chave, total) {
  const r = mcPareiLer()[chave];
  if (!r) return 0;
  if (Number(r.n) !== Number(total)) return 0;   /* a pilha mudou */
  const i = Number(r.i) || 0;
  return i > 0 && i < total ? i : 0;
}

function mcEstudarAbrir(indice, opts) {
  const o = opts || {};
  mcEstCartoes = (o.lista && o.lista.length) ? o.lista.slice() : mcCartoesSalvos();
  if (!mcEstCartoes.length) { uiAlert(t("mc_est_vazio")); return; }
  /* RETOMAR só quando ninguém pediu um cartão específico: "ampliar o
   * terceiro da conferência" é um pedido, e sobrepô-lo com o marcador
   * abriria outro cartão sem avisar. */
  const chaveP = (matAtual && matAtual.chave) || "";
  const pedido = indice || 0;
  const retomar = (!o.lista && !pedido && !o.revelado)
    ? mcPareiDe(chaveP, mcEstCartoes.length) : 0;
  mcEstIdx = Math.max(0, Math.min(mcEstCartoes.length - 1, pedido || retomar));
  mcEstMostra = !!o.revelado;
  mcEstDeOnde = o.deOnde || null;
  $("mcEstTitulo").textContent = t(o.revelado ? "mc_est_titulo_conf" : "mc_est_titulo",
    { tp: (matAtual && matAtual.topico) || "" });
  $("mcEstSub").textContent = t("mc_est_sub",
    { d: (matAtual && matAtual.disciplina) || "" });
  if ($("btnMcEstCriar")) {
    /* criar mais cartões DAQUI, sem passar pelo resumo */
    $("btnMcEstCriar").hidden = !!o.revelado;
  }
  if ($("btnMcEstFechar")) {
    $("btnMcEstFechar").textContent = t(o.deOnde === "conferencia"
      ? "mc_est_voltar_conf" : "help_close");
  }
  mcEstPintar();
  abrirModal("dlgMcEstudo");
  matReg("estudo", o.revelado ? "cartão ampliado na conferência" : "estudo em tela aberto",
         mcEstCartoes.length + " cartões"
         + (retomar ? " · retomado no cartão " + (retomar + 1) : ""));
}

function mcEstMenuFechar() {
  const m = $("mcEstMenu");
  if (m) m.hidden = true;
}

function mcEstPintar() {
  /* o menu não sobrevive à troca de cartão: aberto sobre o cartão
   * seguinte, o "apagar" que estava embaixo do dedo passa a valer para
   * OUTRO cartão */
  mcEstMenuFechar();
  const cx = $("mcEstCartao");
  cx.innerHTML = "";
  const c = mcEstCartoes[mcEstIdx];
  if (!c) return;
  const div = document.createElement("div");
  /* a MESMA função do módulo de cartões: se o desenho divergir aqui, a
   * revisão em tela deixa de valer como ensaio do que vai para o Anki */
  /* CONFERIR mostra o cartão como AUTOR (título, selo, etiquetas);
   * ESTUDAR mostra como ALUNO. É a mesma função, com o que é de autoria
   * desligado. */
  try { renderCartaoEstilizado(div, c, mcEstMostra, { estudo: !mcEstDeOnde, tituloPadrao: (matAtual && matAtual.topico) || "" }); }
  catch (e) {
    div.textContent = String(c.front || "") + (mcEstMostra ? "\n" + String(c.back || "") : "");
  }
  cx.append(div);
  $("mcEstPos").textContent = t("mc_est_pos", {
    n: mcEstIdx + 1, t: mcEstCartoes.length });
  $("btnMcEstVirar").textContent = t(mcEstMostra ? "mc_est_esconder" : "mc_est_virar");

  /* O CARTÃO RUIM SE ANUNCIA.
   * Sem isto, descobrir que um cartão é lixo depende de a pessoa parar
   * para julgar cada um — e no meio de uma revisão ninguém para. */
  const bm = $("btnMcEstMelhorar");
  if (bm) {
    let d = [];
    try { d = cmDefeitosDoCartao(c); } catch (e) { d = []; }
    bm.hidden = false;
    bm.textContent = d.length ? t("cm_mel_btn_n", { n: d.length }) : t("cm_mel_btn");
    bm.title = t("cm_mel_btn_ajuda");
    bm.className = "btn-min" + (d.length ? " qm-alerta" : "");
  }
}

function mcEstAndar(passo) {
  if (!mcEstCartoes.length) return;
  mcEstIdx = (mcEstIdx + passo + mcEstCartoes.length) % mcEstCartoes.length;
  mcEstMostra = false;
  /* guardado a cada passo, e não ao fechar: quem estuda no telefone
   * fecha o app pelo gesto do sistema, e um "salvar ao sair" que depende
   * de o usuário sair pela porta certa não guarda nada nesse caso */
  if (!mcEstDeOnde) {
    mcPareiGuardar((matAtual && matAtual.chave) || "", mcEstIdx, mcEstCartoes.length);
  }
  mcEstPintar();
}

/* APAGAR UM CARTÃO — com duas perguntas.
 * A primeira mostra o cartão inteiro; a segunda exige confirmar que é
 * mesmo aquele. Cartão apagado não volta, e apagar o errado é fácil quando
 * se está passando rápido por uma pilha deles. */
/* APAGAR UM CARTÃO DO TEXTO — PELO LUGAR, NÃO PELO TEXTO.
 *
 * Dois defeitos moravam aqui, e o segundo é pior que o primeiro.
 *
 * 1. A busca comparava a frente JÁ PROCESSADA com o texto CRU da linha.
 *    Num cartão de lacuna o cru tem "{{c1::30 dias}}" e a tela mostra
 *    "[...]" — nunca casam, e o app respondia "não achei esse cartão no
 *    texto salvo". Era por isso que só o primeiro apagava: o primeiro
 *    era um cartão comum, os seguintes eram cloze.
 *
 * 2. Mesmo quando achava, apagava UMA linha. O "+ Saiba mais" do cartão
 *    ficava órfão logo abaixo — e o leitor, que junta o "+" ao cartão
 *    ACIMA dele, passava a grudar aquela explicação no cartão seguinte.
 *    O cartão errado ganhava um "saiba mais" que não era dele, sem
 *    ninguém ver.
 *
 * O parser já devolve, para cada cartão, a LINHA em que ele está. É por
 * ela que se apaga, levando junto o que pertence ao cartão: o título
 * "@" de cima e as continuações "+"/"*" de baixo. */
function mcTextoSemCartao(bruto, c, saida) {
  const linhas = String(bruto || "").split("\n");
  let k = (c && c.line ? c.line - 1 : -1);

  /* confere que a linha é mesmo a dele: o texto pode ter sido editado
   * desde que a lista foi montada, e apagar por número às cegas apagaria
   * o cartão errado — que é o acidente que este recurso não pode ter */
  const igual = (l) => String(l || "").trim() === String((c && c.raw) || "").trim();
  if (k < 0 || !igual(linhas[k])) {
    k = linhas.findIndex(igual);
  }
  if (k < 0) {
    /* último recurso: compara só a frente crua, antes do "::" */
    const alvo = String((c && c.raw) || "").split("::")[0].trim().toLowerCase();
    if (!alvo) return null;
    k = linhas.findIndex((l) => l.split("::")[0].trim().toLowerCase() === alvo);
  }
  if (k < 0) return null;

  let de = k, ate = k;
  /* as continuações de baixo ("+ saiba mais") são deste cartão */
  while (ate + 1 < linhas.length && /^\s*[+*]\s/.test(linhas[ate + 1])) ate++;
  /* o título "@" de cima também: ele existe para o cartão abaixo dele */
  if (de > 0 && /^\s*@\s/.test(linhas[de - 1])) de--;

  const sepAntes = de > 0 && !String(linhas[de - 1]).trim();
  const sepDepois = ate + 1 < linhas.length && !String(linhas[ate + 1]).trim();
  const tirado = linhas.splice(de, ate - de + 1);
  /* quem quer guardar o que saiu (a lixeira) pede em `saida`: o bloco, a linha de onde saiu e se havia
   * linha em branco de cada lado */
  if (saida) { saida.bloco = tirado.join("\n"); saida.linha = de + 1; saida.sep = { antes: sepAntes, depois: sepDepois }; }
  /* não deixa dois brancos seguidos onde o cartão estava */
  return linhas.join("\n").replace(/\n{3,}/g, "\n\n").replace(/^\s+|\s+$/g, "");
}

async function mcApagarCartao(indice) {
  const c = mcEstCartoes[indice];
  if (!c || !matAtual) return;
  const frente = String(c.front || "").slice(0, 120);
  const ondeLix = [matAtual.disciplina, matAtual.topico].filter(Boolean).join(" · ");
  const riscoLix = { bloco: String(c.front || "") + "\n" + String(c.back || "") };
  const aviso = typeof lixAvisoRisco === "function" ? lixAvisoRisco("cartao", riscoLix) : "";
  if (!(await uiConfirm(t("mc_apagar_1", { f: frente, v: String(c.back || "").slice(0, 120) }) + aviso))) {
    try { lixRecusou("cartao", ondeLix, frente, riscoLix); } catch (e) {}
    return;
  }
  if (!(await uiConfirm(t("mc_apagar_2", { f: frente })))) {
    matReg("cartoes", "exclusão de cartão cancelada na segunda pergunta", frente);
    try { lixRecusou("cartao", ondeLix, frente, riscoLix); } catch (e) {}
    return;
  }

  const bruto = String((matResumos[matAtual.chave] || {}).cartoes || "");
  const saida = {};
  const novo = mcTextoSemCartao(bruto, c, saida);
  if (novo === null) { uiAlert(t("mc_apagar_nao_achou")); return; }
  matGravarCartoes(matAtual.chave, novo,
    { disciplina: matAtual.disciplina, topico: matAtual.topico });
  matReg("cartoes", "cartão apagado do tópico", frente);
  try {
    lixJogar({ tipo: "cartao", via: "material", rotulo: frente, onde: ondeLix,
      dados: { chave: matAtual.chave, disciplina: matAtual.disciplina, topico: matAtual.topico, bloco: saida.bloco, linha: saida.linha, sep: saida.sep } });
  } catch (e) {}

  mcEstCartoes = mcCartoesSalvos();
  if (!mcEstCartoes.length) { $("dlgMcEstudo").close(); }
  else { mcEstIdx = Math.min(mcEstIdx, mcEstCartoes.length - 1); mcEstMostra = false; mcEstPintar(); }
  try { matCartoesVer(); } catch (e) {}
  try { matRender(); } catch (e) {}
}

/* IMPORTAR de arquivo: quem tem os cartões num .txt não deveria abrir o
 * arquivo, copiar e colar. O conteúdo entra na caixa e passa pela mesma
 * conferência da colagem. */
function mcImportarArquivo(arq) {
  if (!arq) return;
  const leitor = new FileReader();
  leitor.onload = () => {
    const txt = String(leitor.result || "");
    const antes = $("mcTexto").value;
    $("mcTexto").value = (antes.trim() ? antes.replace(/\s*$/, "") + "\n" : "") + txt;
    matReg("cartoes", "arquivo importado para a caixa de cartões",
           (arq.name || "?") + " · " + txt.length + " caracteres");
    matCartoesConferir();
  };
  leitor.onerror = () => uiAlert(t("mc_import_erro"));
  leitor.readAsText(arq);
}

/* Aponta o "tópico atual" SEM abrir a janela do resumo.
 * Consultar os cartões não deveria obrigar a abrir o texto — são duas
 * coisas diferentes, e quem quer revisar cartão não quer ler resumo. */
function mcApontarTopico(disciplina, topico) {
  /* pela chave VIVA: apontar para a grafia exata quando o material está
   * guardado numa variante levava a um tópico vazio, com os cartões e o
   * resumo intactos numa gaveta ao lado. */
  matAtual = { disciplina, topico, chave: matChaveViva(disciplina, topico) };
  return matAtual;
}

function mcEstudarDireto(disciplina, topico) {
  mcApontarTopico(disciplina, topico);
  mcEstudarAbrir(0);
}

function mcEstudoIniciar() {
  /* "estudar em tela" leva ao player da biblioteca (o leitor antigo só resta na conferência dos cartões colados) */
  if ($("btnMcEstudar")) $("btnMcEstudar").onclick = () => {
    if (!matAtual || typeof estcEstudarTopico !== "function") { mcEstudarAbrir(0); return; }
    $("dlgMatCartoes").close();
    estcEstudarTopico(matAtual.disciplina, matAtual.topico);
  };
  if ($("btnMcEstAnt")) $("btnMcEstAnt").onclick = () => mcEstAndar(-1);
  if ($("btnMcEstProx")) $("btnMcEstProx").onclick = () => mcEstAndar(1);
  if ($("btnMcEstVirar")) $("btnMcEstVirar").onclick = () => {
    mcEstMostra = !mcEstMostra; mcEstPintar();
  };
  if ($("btnMcEstApagar")) {
    $("btnMcEstApagar").onclick = () => {
      mcEstMenuFechar();
      mcApagarCartao(mcEstIdx);
    };
  }
  if ($("btnMcEstMais")) {
    $("btnMcEstMais").onclick = () => {
      const m = $("mcEstMenu");
      if (m) m.hidden = !m.hidden;
    };
  }
  if ($("btnMcEstMelhorar")) {
    $("btnMcEstMelhorar").onclick = () => {
      const c = mcEstCartoes[mcEstIdx];
      if (!c) return;
      cmMelAbrir(c, { disciplina: matAtual && matAtual.disciplina,
                      topico: matAtual && matAtual.topico });
    };
  }
  try { cmMelIniciar(); } catch (e) {}
  if ($("btnMcEstFechar")) {
    $("btnMcEstFechar").onclick = () => {
      $("dlgMcEstudo").close();
      /* veio da conferência: devolve para lá, senão a pessoa perde de vista
       * a lista que estava julgando */
      if (mcEstDeOnde === "conferencia") abrirModal("dlgMatCartoes");
      mcEstDeOnde = null;
    };
  }
  if ($("btnMcEstCriar")) {
    $("btnMcEstCriar").onclick = () => {
      mcEstMenuFechar();
      $("dlgMcEstudo").close();
      /* sem abrir o resumo: os cartões novos são deste mesmo tópico */
      matCartoesAbrir({ semGravarResumo: true, voltarPara: "cartoes" });
    };
  }
  if ($("btnMcImportar")) $("btnMcImportar").onclick = () => $("mcArquivo").click();
  if ($("mcArquivo")) $("mcArquivo").onchange = (ev) => {
    const f = ev && ev.target && ev.target.files && ev.target.files[0];
    mcImportarArquivo(f);
    if (ev && ev.target) ev.target.value = "";
  };
}

/* A LEI SECA MUDOU DE ARQUIVO: virou docs/lei-seca.js (a lei como
 * documento, com artigos e biblioteca) e docs/lei-ui.js (a tela).
 * O que ficou aqui era um segundo campo de texto por tópico — e era
 * essa a limitação, não a tela. */


/* =====================================================================
 * MINHAS DÚVIDAS
 *
 * Marcar em azul o que não se entendeu só serve se der para voltar depois.
 * Espalhadas por vinte resumos, as dúvidas somem — e o que era "vou ver
 * isso" vira "esqueci que não sabia". Aqui elas viram uma lista única,
 * atravessando todos os tópicos e concursos.
 *
 * A lista é DERIVADA do texto, não uma cópia: apagar a marca no resumo tira
 * a dúvida daqui, e nada fica fora de sincronia.
 * ===================================================================== */
/* AS MARCAS DE UM TIPO, JUNTANDO AS QUE SAO UM GESTO SO.
 * Mesma maquina das duvidas, com o prefixo como parametro: "caiu na
 * prova" e "pegadinha" precisam exatamente do mesmo agrupamento (a marca
 * reabre a cada linha, e um grifo de tres linhas nao pode virar tres
 * itens na lista). Duplicar o codigo teria feito as tres listas
 * divergirem na primeira correcao. */
/* O RECONHECEDOR DE CADA COR, e ele precisa cobrir TODAS.
 *
 * "destaque" faltava aqui. A linha que l\u00ea este objeto terminava em
 * `|| "\\?"`, e "\\?" \u00e9 o prefixo da D\u00daVIDA \u2014 um valor de reserva que
 * parece certo e \u00e9 de outra coisa. Resultado: matMarcasDe("destaque")
 * devolvia a lista das d\u00favidas, o contador contava d\u00favidas, e o menu da
 * marca nunca achava o item correspondente. Sem o item, ele ca\u00eda no
 * plano B, que remonta o trecho a partir do texto RENDERIZADO \u2014 sem os
 * "**" do negrito \u2014 e procurar isso no fonte n\u00e3o acha nada. A resposta
 * era "n\u00e3o consegui achar este trecho", numa marca vis\u00edvel na tela.
 * Um destaque, uma vez posto, n\u00e3o sa\u00eda mais.
 *
 * O destaque n\u00e3o tem letra depois do "==". Por isso o reconhecedor dele
 * \u00e9 uma NEGA\u00c7\u00c3O de largura zero: "== n\u00e3o seguido de nenhum dos outros
 * sinais". Sem ela, o padr\u00e3o do destaque casaria tamb\u00e9m com ==!isto== e
 * ==?aquilo==, e o erro s\u00f3 trocaria de dire\u00e7\u00e3o. */
/* O SINAL DE CADA COR, DERIVADO DE MAT_MARCAS — não escrito de novo.
 *
 * Antes havia uma segunda lista, MAT_PREFIXO_RE, mantida à mão. Ela não
 * tinha entrada para "destaque", e quem a lia terminava em `|| "\\?"`:
 * um valor de reserva que parece certo e é de outra coisa — "\\?" é o
 * sinal da DÚVIDA. Então matMarcasDe("destaque") devolvia a lista das
 * dúvidas. O contador contava dúvidas, e o menu da marca nunca achava o
 * item correspondente; sem ele caía no plano B, que remonta o trecho a
 * partir do texto RENDERIZADO — sem os "**" do negrito — e procurar isso
 * no fonte não acha nada. A resposta era "não consegui achar este
 * trecho", numa marca visível na tela. Um destaque, uma vez posto, não
 * saía mais.
 *
 * Duas listas para a mesma coisa é uma que vai ficar para trás. Esta é
 * construída a partir da outra, então uma cor nova já nasce reconhecida. */
const MAT_TIPO_POR_SINAL = {};
Object.keys(MAT_MARCAS).forEach((tp) => {
  MAT_TIPO_POR_SINAL[String(MAT_MARCAS[tp]).slice(2)] = tp;
});
const MAT_SINAIS = Object.keys(MAT_TIPO_POR_SINAL).filter(Boolean).join("");

/* UMA VARREDURA SÓ, para todas as cores.
 *
 * Procurar cor por cor parece equivalente e não é. O destaque não tem
 * sinal ("==assim=="), então o padrão dele começa em "==" puro — e uma
 * busca independente pode começar no "==" que FECHA outra marca. Em
 * "==?duvida==, o ==*prova==" ela casava o fecha-dúvida com o abre-prova
 * e devolvia ", o " como se fosse um destaque: pedaços de texto que a
 * pessoa nunca marcou, na lista, contados no contador e oferecidos para
 * apagar. Varrendo da esquerda para a direita e consumindo cada marca
 * inteira, um fecha nunca é lido como um abre. */
function matVarrerMarcas(s) {
  const re = new RegExp("==([" + MAT_SINAIS.replace(/[\\\]^-]/g, "\\$&")
    + "]?)((?:[^=\\n]|=(?!=))+)==", "g");
  const achados = [];
  let mm;
  while ((mm = re.exec(s)) !== null) {
    const tp = MAT_TIPO_POR_SINAL[mm[1] || ""];
    if (!tp) continue;
    achados.push({ tipo: tp, bruto: mm[2], pos: mm.index });
  }
  return achados;
}

function matMarcasDe(tipo) { return matDuvidas(tipo); }

function matContarMarcas(tipo, chave) {
  return matMarcasDe(tipo).filter((m) => !chave || m.chave === chave).length;
}

function matDuvidas(tipo) {
  const fora = [];
  /* =================================================================
   * TÓPICO COM LEI E SEM RESUMO TAMBÉM TEM MARCAS
   *
   * A varredura começava e terminava em matResumos — e um tópico que só
   * tem lei não tem registro de resumo, porque abrir o leitor de lei não
   * cria um. Resultado: a marca feita dentro da lei existia no texto,
   * pintava na tela e NÃO aparecia em lista nenhuma. E o que não aparece
   * na lista não tem como ser tirado, nem contado, nem revisado — é a
   * velha história do material que existe e é inalcançável.
   * ================================================================= */
  const chaves = Object.keys(matResumos || {});
  try {
    if (typeof leisLista === "function") {
      leisLista().forEach((l) => (l.topicos || []).forEach((c) => {
        if (c && chaves.indexOf(c) < 0) chaves.push(c);
      }));
    }
  } catch (e) {}

  chaves.forEach((chave) => {
    const r = matResumos[chave] || {};
    /* texto VIVO: dúvida marcada e ainda não salva também conta — foi ela
     * que a pessoa acabou de criar e quer encontrar */
    [["texto", matResumos[chave] ? matTextoVivo(chave, "texto") : ""],
     ["lei", matTextoVivo(chave, "lei")]].forEach(([onde, txt]) => {
      const s = String(txt || "");
      if (!s) return;
      /* SEM VALOR DE RESERVA. Uma cor que não exista devolve lista vazia
       * e deixa um registro — em vez de virar, calada, a lista de outra
       * cor. Errar alto custa uma tela vazia; errar baixo custou uma
       * marca que não saía. */
      const tp = tipo || "duvida";
      if (!MAT_MARCAS[tp]) {
        try { matReg("erro", "cor de marca desconhecida: " + tp, ""); } catch (e) {}
        return;
      }
      const crus = matVarrerMarcas(s)
        .filter((x) => x.tipo === tp)
        .map((x) => ({ bruto: x.bruto, pos: x.pos,
                       linha: s.slice(0, x.pos).split("\n").length - 1 }));
      /* UMA SELEÇÃO = UMA DÚVIDA.
       * A marca é reaberta a cada linha (a leitura é montada linha a linha),
       * então grifar um parágrafo de três linhas criava TRÊS dúvidas na
       * lista para um único gesto. Aqui as linhas vizinhas — pulando as
       * linhas em branco que separam parágrafos — voltam a ser uma coisa só.
       * Só o que ficou separado por conteúdo de verdade conta como outra. */
      const linhas = s.split("\n");
      const soBranco = (de, ate) => {
        for (let i = de + 1; i < ate; i++) if (linhas[i].trim()) return false;
        return true;
      };
      const grupos = [];
      crus.forEach((c) => {
        const ult = grupos[grupos.length - 1];
        /* só junta o que está em linhas DIFERENTES: duas marcas na MESMA
         * linha são dois gestos distintos, não um bloco partido. */
        if (ult && c.linha > ult.fimLinha && soBranco(ult.fimLinha, c.linha)) {
          ult.pedacos.push(c.bruto); ult.fimLinha = c.linha;
        } else {
          grupos.push({ pedacos: [c.bruto], pos: c.pos, fimLinha: c.linha });
        }
      });
      const limpar = (x) => String(x).replace(/(\*\*|__|_)/g, "").trim();
      grupos.forEach((g) => {
        fora.push({
          chave, onde,
          disciplina: r.disciplina || "", topico: r.topico || "",
          concurso: r.concurso || "",
          /* junta com QUEBRA DE LINHA, não com espaço: quem procura a
           * dúvida no texto usa a primeira linha, e com tudo numa linha só
           * não havia primeira linha para usar. */
          trecho: g.pedacos.map(limpar).join("\n"),
          /* âncora = primeiro pedaço: é por ele que se acha a dúvida no
           * texto, porque nenhuma LINHA contém o trecho inteiro */
          ancora: limpar(g.pedacos[0]),
          pedacos: g.pedacos.slice(),
          pos: g.pos,
          tipo: tipo || "duvida",
        });
      });
    });
  });
  return fora;
}

/* Resolver = tirar a marca de dúvida, mantendo o texto. Não apaga nada do
 * resumo: a dúvida deixa de ser dúvida, o conteúdo fica. */
function matResolverDuvida(d) {
  const r = matResumos[d.chave];
  if (!r) return false;
  const campo = d.onde === "lei" ? "lei" : "texto";
  let s = matTextoVivo(d.chave, campo);
  /* uma dúvida pode ocupar VÁRIAS linhas, cada uma com a sua marca: tirar
   * só a primeira deixaria o resto azul e a dúvida voltaria à lista. */
  const pedacos = d.pedacos && d.pedacos.length ? d.pedacos : [d.trecho];
  let tirou = 0;
  pedacos.forEach((p) => {
    const inteiro = "==?" + p + "==";
    const k = s.indexOf(inteiro);
    if (k < 0) return;
    s = s.slice(0, k) + p + s.slice(k + inteiro.length);
    tirou++;
  });
  if (!tirou) return false;
  matAplicarTexto(d.chave, campo, s);
  matReg("duvida", "dúvida marcada como resolvida",
         (r.topico || d.chave) + " · " + String(d.trecho).slice(0, 60)
         + (tirou > 1 ? " · " + tirou + " trechos" : ""));
  return true;
}

/* ======================= PAINEL DE UMA MARCA =======================
 *
 * A lista das dúvidas já existia e resolvia bem um problema: ver de
 * uma vez tudo que foi grifado, achar no texto e mexer. "Caiu na
 * prova" e "pegadinha" precisavam do mesmo, e por um motivo mais forte
 * ainda: são as marcas que a pessoa consulta na véspera da prova.
 *
 * As ações são três, e todas mostram o trecho antes de agir — nenhuma
 * marca some sem que se veja o que vai sumir. */
let mkTipoAberto = null;

/* TIRAR UMA MARCA, PELOS SEUS PEDAÇOS.
 * Reaproveita a mesma mecânica da dúvida resolvida: a marca reabre a
 * cada linha, e tirar só a primeira deixaria o resto pintado. */
function matTirarMarcaDe(m) {
  const campo = m.onde === "lei" ? "lei" : "texto";
  /* O REGISTRO DE RESUMO SÓ É EXIGIDO PARA O RESUMO.
   * A lei mora na biblioteca desde a reforma, e um tópico pode ter lei
   * sem ter resumo nenhum — foi o que este guarda não previu. Ele
   * recusava a remoção com "não consegui achar este trecho", que é uma
   * frase sobre o texto quando o problema era outro. */
  if (campo !== "lei" && !matResumos[m.chave]) return false;
  let s2 = matTextoVivo(m.chave, campo);
  const abre = MAT_MARCAS[m.tipo] || "==";
  const pedacos = m.pedacos && m.pedacos.length ? m.pedacos : [m.trecho];
  let tirou = 0;
  pedacos.forEach((p2) => {
    const inteiro = abre + p2 + "==";
    const k = s2.indexOf(inteiro);
    if (k < 0) return;
    s2 = s2.slice(0, k) + p2 + s2.slice(k + inteiro.length);
    tirou++;
  });
  if (!tirou) return false;
  matAplicarTexto(m.chave, campo, s2);
  /* A NOTA MORA À PARTE (notasTrechos), NÃO NO "==@...==" QUE ACABOU DE
   * SUMIR. Sem isto a nota fica órfã, presa a um trecho que não está mais
   * marcado em lugar nenhum. No-op seguro para as outras seis marcas, que
   * nunca têm entrada em notasTrechos. */
  if (m.onde === "lei" && typeof leiNotaTrechoGuardar === "function")
    leiNotaTrechoGuardar(leiIdAtual, m.trecho, "");
  matReg("marca", "marca retirada pela lista (" + m.tipo + ")",
         String(m.trecho).slice(0, 60) + (tirou > 1 ? " · " + tirou + " trechos" : ""));
  return true;
}

/* EDITAR O TEXTO DE DENTRO DA MARCA.
 * Só vale para marca de uma linha: partida em várias, cada pedaço tem a
 * sua marca e não há um "texto" único para substituir sem adivinhar
 * onde recolocar as quebras. Nesse caso o botão leva ao texto. */
function matEditarMarca(m, novoTexto) {
  const r = matResumos[m.chave];
  if (!r) return false;
  if (!m.pedacos || m.pedacos.length !== 1) return false;
  const campo = m.onde === "lei" ? "lei" : "texto";
  let s2 = matTextoVivo(m.chave, campo);
  const abre = MAT_MARCAS[m.tipo] || "==";
  const inteiro = abre + m.pedacos[0] + "==";
  const k = s2.indexOf(inteiro);
  if (k < 0) return false;
  const limpo = String(novoTexto || "").replace(/[\r\n]+/g, " ").trim();
  if (!limpo) return false;
  s2 = s2.slice(0, k) + abre + limpo + "==" + s2.slice(k + inteiro.length);
  matAplicarTexto(m.chave, campo, s2);
  matReg("marca", "texto da marca editado (" + m.tipo + ")", limpo.slice(0, 60));
  return true;
}

function matPainelMarcas(tipo) {
  mkTipoAberto = tipo;
  const lista = matMarcasDe(tipo)
    .filter((m) => !matAtual || m.chave === matAtual.chave);
  const box = $("mkLista");
  if (!box) return;
  box.innerHTML = "";
  $("mkTitulo").textContent = t("mk_titulo_" + tipo);
  $("mkAjuda").textContent = t("mk_ajuda_" + tipo);
  $("mkResumo").textContent = lista.length
    ? t("mk_resumo", { n: lista.length })
    : t("mk_vazio");

  lista.forEach((m) => {
    const li = document.createElement("div");
    li.className = "duv-item";
    const tr = document.createElement("div");
    tr.className = "duv-trecho";
    tr.textContent = "\u201c" + String(m.trecho).slice(0, 260) + "\u201d";
    li.append(tr);

    const ac = document.createElement("div");
    ac.className = "duv-acoes";

    const bVer = document.createElement("button");
    bVer.type = "button"; bVer.className = "btn-min";
    bVer.textContent = t("mk_ver");
    bVer.title = t("mk_ver_ajuda");
    bVer.onclick = () => {
      $("dlgMarcasTipo").close();
      matAbrirEditor({ disciplina: m.disciplina, nome: m.topico }, "ler");
      const achou = matIrPara(m.ancora || m.trecho, m.onde);
      matReg("marca", achou ? "aberto no trecho da marca" : "trecho da marca não localizado",
             String(m.trecho).slice(0, 50));
    };

    const bEd = document.createElement("button");
    bEd.type = "button"; bEd.className = "btn-min";
    bEd.textContent = t("mk_editar");
    bEd.title = t("mk_editar_ajuda");
    bEd.onclick = () => {
      /* a caixa aparece NO ITEM, com o texto atual dentro: editar é
       * corrigir o que está ali, e para isso é preciso ver o que está
       * ali sem abrir outra janela por cima */
      if (li.querySelector(".mk-edit")) return;
      const ta = document.createElement("textarea");
      ta.className = "mk-edit";
      ta.value = String(m.trecho);
      const salvar = document.createElement("button");
      salvar.type = "button"; salvar.className = "btn-min btn-min-ok";
      salvar.textContent = t("mk_editar_salvar");
      salvar.onclick = () => {
        if (m.pedacos && m.pedacos.length !== 1) { uiAlert(t("mk_editar_varias")); return; }
        if (!matEditarMarca(m, ta.value)) { uiAlert(t("mk_editar_falhou")); return; }
        matPainelMarcas(tipo);
        try { matRender(); } catch (e) {}
      };
      li.append(ta, salvar);
    };

    const bTirar = document.createElement("button");
    bTirar.type = "button"; bTirar.className = "btn-min";
    bTirar.textContent = t("mk_tirar");
    bTirar.title = t("mk_tirar_ajuda");
    bTirar.onclick = async () => {
      /* o trecho inteiro na pergunta: quem confirma tem de estar vendo
       * exatamente o que perde a cor */
      if (!(await uiConfirm(t("mk_tirar_conf", { t: String(m.trecho).slice(0, 160) })))) return;
      if (!matTirarMarcaDe(m)) { uiAlert(t("mk_tirar_falhou")); return; }
      matPainelMarcas(tipo);
      try { matRender(); } catch (e) {}
      matPintarContadores();
    };

    ac.append(bVer, bEd, bTirar);
    li.append(ac);
    box.append(li);
  });
  abrirModal("dlgMarcasTipo");
}

/* ============ CLICAR NA PRÓPRIA MARCA ============
 *
 * O botão "tirar esta marca" pedia para a pessoa DESCREVER, com a
 * seleção, qual marca queria mexer — e então adivinhava, sem mostrar
 * nada, casando por pedaço de texto. Selecionar uma palavra que
 * aparecia dentro de duas marcas tirava a primeira que ele achasse.
 *
 * Apontar é mais simples do que descrever: clicar no trecho pintado
 * abre um menu ali mesmo, e o que vai acontecer se refere ao que está
 * embaixo do dedo. Não há mais o que adivinhar. */
function matMarcaSobPonteiro(el) {
  if (!el) return null;
  const tipo = el.getAttribute && el.getAttribute("data-marca");
  if (!tipo) return null;
  const texto = String(el.textContent || "").trim();
  if (!texto) return null;
  /* acha o item correspondente na lista do tipo: é ele que carrega os
   * pedaços, e são os pedaços que sabem tirar a marca de várias linhas */
  const iguais = matMarcasDe(tipo).filter((m) =>
    (matAtual ? m.chave === matAtual.chave : true)
    && (matNormalizar(m.trecho).indexOf(matNormalizar(texto)) >= 0
        || matNormalizar(texto).indexOf(matNormalizar(m.trecho)) >= 0));
  return iguais[0] || { tipo, trecho: texto,
    chave: matAtual && matAtual.chave, onde: "texto",
    disciplina: matAtual && matAtual.disciplina,
    topico: matAtual && matAtual.topico, pedacos: [texto] };
}

const MAT_TIPOS_MENU = ["destaque", "importante", "duvida", "prova", "pegadinha"];
const MAT_ROT_MARCA = { destaque: "mat_marca_d", importante: "mat_marca_i",
  duvida: "mat_marca_q", lei: "mat_marca_lei", prova: "mat_marca_prova",
  pegadinha: "mat_marca_peg", nota: "lei_marca_nota" };
const MAT_CLASSE_MARCA = { destaque: "marca-d", importante: "marca-i",
  duvida: "marca-q", lei: "marca-lei", prova: "marca-prova",
  pegadinha: "marca-peg", nota: "marca-nota" };

let mmMarcaAberta = null;

function matMenuDaMarca(el) {
  const m = matMarcaSobPonteiro(el);
  if (!m || !$("dlgMarcaMenu")) return;
  mmMarcaAberta = m;
  $("mmTitulo").textContent = t("mk_menu_titulo",
    { cor: t(MAT_ROT_MARCA[m.tipo] || "mat_marca_d") });
  $("mmTrecho").textContent = "\u201c" + String(m.trecho).slice(0, 200) + "\u201d";

  const cx = $("mmCores");
  cx.innerHTML = "";
  const ehNota = m.tipo === "nota";
  /* "trocar por:" só faz sentido para as seis cores — nota não troca
   * de cor nenhuma, e o rótulo sobrando ali parecia introduzir o botão
   * de editar como se fosse uma opção de cor. */
  if ($("mmTrocarRot")) $("mmTrocarRot").hidden = ehNota;

  if (ehNota) {
    /* NOTA N\u00c3O TEM COR PARA TROCAR \u2014 tem texto para editar. O menu
     * mostra a nota (o title da marca j\u00e1 mostrou ao passar o mouse) e
     * um bot\u00e3o s\u00f3, no lugar da fileira de cores. */
    if (typeof leiNotaTrechoDe === "function" && typeof leiIdAtual !== "undefined" && leiIdAtual) {
      const existente = leiNotaTrechoDe(leiIdAtual, m.trecho);
      if (existente) {
        const prev = document.createElement("p");
        prev.className = "nota";
        prev.textContent = existente.texto;
        cx.append(prev);
      }
    }
    const bEd = document.createElement("button");
    bEd.type = "button";
    bEd.className = "marca marca-nota";
    bEd.textContent = t("lei_nota_editar");
    bEd.onclick = () => {
      $("dlgMarcaMenu").close();
      if (typeof leiNotaTrechoAbrir === "function") leiNotaTrechoAbrir(m.trecho);
    };
    cx.append(bEd);
  } else {
    /* TODAS as cores numa fileira, com a cor de cada uma no proprio botao:
     * escolher cor lendo nome de cor e mais lento do que apontar a cor. */
    MAT_TIPOS_MENU.filter((x) => x !== m.tipo).forEach((x) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "marca " + (MAT_CLASSE_MARCA[x] || "");
      b.textContent = t(MAT_ROT_MARCA[x]);
      b.onclick = () => {
        if (!matTrocarCorDaMarca(m, x)) return;
        $("dlgMarcaMenu").close();
        try { matRender(); } catch (e) {}
        matPintarContadores();
      };
      cx.append(b);
    });
  }

  $("btnMmTirar").textContent = t(ehNota ? "lei_nota_excluir" : "mk_menu_tirar");
  $("btnMmTirar").title = t(ehNota ? "lei_nota_excluir_ajuda" : "mk_tirar_ajuda");
  const temLista = m.tipo === "prova" || m.tipo === "pegadinha";
  $("btnMmLista").hidden = !temLista;
  $("btnMmLista").textContent = t("mk_menu_lista");
  abrirModal("dlgMarcaMenu");
}

function matTrocarCorDaMarca(m, novoTipo) {
  const campo = m.onde === "lei" ? "lei" : "texto";
  let s2 = matTextoVivo(m.chave, campo);
  const abre = MAT_MARCAS[m.tipo] || "==";
  const novoAbre = MAT_MARCAS[novoTipo] || "==";
  const pedacos = m.pedacos && m.pedacos.length ? m.pedacos : [m.trecho];
  let trocou = 0;
  pedacos.forEach((p2) => {
    const inteiro = abre + p2 + "==";
    const k = s2.indexOf(inteiro);
    if (k < 0) return;
    s2 = s2.slice(0, k) + novoAbre + p2 + "==" + s2.slice(k + inteiro.length);
    trocou++;
  });
  if (!trocou) { uiAlert(t("mk_tirar_falhou")); return false; }
  matAplicarTexto(m.chave, campo, s2);
  matReg("marca", "cor da marca trocada (" + m.tipo + " → " + novoTipo + ")",
         String(m.trecho).slice(0, 60));
  /* O MENU SEGURA ESTE MESMO OBJETO. Deixá-lo com a cor velha faz a ação
   * seguinte — tirar, ou trocar de novo — procurar pelo sinal errado no
   * texto e falhar com "não consegui achar este trecho". */
  m.tipo = novoTipo;
  return true;
}

/* os contadores da barra, sempre a partir do texto VIVO */
function matPintarContadores() {
  [["prova", "btnMatProvaLista"], ["pegadinha", "btnMatPegLista"]].forEach(([tp, id]) => {
    const b = $(id);
    if (!b) return;
    if (!matAtual) { b.hidden = true; return; }
    const n = matContarMarcas(tp, matAtual.chave);
    b.hidden = false;
    b.disabled = !n;
    b.textContent = t(n ? "mk_conta_" + tp : "mk_conta_" + tp + "_zero", { n });
    b.title = t(n ? "mk_conta_ajuda" : "mk_conta_zero_ajuda");
  });
}

/* CONSERTO DE NEGRITO QUEBRADO.
 * Até a v8.88, tirar a marca de um trecho que começava com "**negrito**"
 * levava um asterisco junto (o "*" era lido como sufixo de cor). O texto
 * ficava com número ímpar de "*" e a leitura embaralhava dali em diante.
 * Isto encontra as linhas nesse estado e mostra ANTES de mexer. */
/* Marca ABERTA e nunca fechada na mesma linha: "==?Ato Complexo:**" sem o
 * "==" de fecho. A leitura mostra o "==?" literal, como se fosse texto. */
function matMarcaOrfa(linha) {
  const abre = new RegExp("==" + MAT_SUF, "g");
  const fecha = /==/g;
  const total = (String(linha).match(fecha) || []).length;
  return total % 2 === 1;
}

function matNegritoQuebrado(chave) {
  const r = matResumos[chave];
  if (!r) return [];
  const fora = [];
  /* texto VIVO: o conserto tem de olhar o que está NA TELA. Enquanto olhava
   * só o registro, ele "consertava" uma cópia que o próximo salvamento
   * sobrescrevia — e o contador do botão nunca baixava. */
  [["texto", matTextoVivo(chave, "texto")], ["lei", matTextoVivo(chave, "lei")]]
    .forEach(([onde, txt]) => {
    String(txt || "").split("\n").forEach((l, k) => {
      if (!matLinhaTorta(l)) return;
      fora.push({ onde, linha: k, txt: l.slice(0, 120),
                  marca: matMarcaOrfa(l) });
    });
  });
  return fora;
}

/* Tira os asteriscos órfãos, sem tocar nos pares. Não adivinha onde o
 * negrito deveria terminar: só limpa o que sobrou solto, que é o que
 * atrapalha a leitura. */
/* =====================================================================
 * CONSERTO DE UMA LINHA
 *
 * Devolve { nova, mudou, motivo }. Não grava nada — quem chama decide.
 * Isolar isto permite MOSTRAR o que vai mudar antes de mudar, que era o
 * pedido, e permite não mentir: se a linha não tem conserto, dizemos.
 *
 * O defeito típico é um asterisco perdido de um par: "**Titulo:*" ou
 * "*Titulo:**". A versão anterior só sabia o segundo caso — o primeiro
 * passava batido e ainda assim era CONTADO como consertado, então o
 * aviso "(1)" reaparecia para sempre.
 * ===================================================================== */
/* UMA regra só para "esta linha está torta?".
 * Estava escrita duas vezes, e as duas contavam o marcador de lista
 * ("* item") como asterisco solto: qualquer resumo com lista virava um
 * aviso permanente de "consertar marcação (1)" que nada consertava,
 * porque a linha estava certa desde o começo. */
/* O "*" DA MARCA "caiu na prova" NÃO É NEGRITO.
 *
 * Esta conta somava TODO asterisco da linha, inclusive o que abre a
 * marca "==*". Marcar uma linha com "caiu na prova" passava a linha de
 * par para ímpar e o "consertar marcação" acendia sozinho — no primeiro
 * uso do botão, sem que nada estivesse torto. Antes de contar, saem os
 * delimitadores de marca; o que sobra é só formatação de verdade. */
/* (19.66.0) "*texto*" é ITÁLICO (o Gemini e o Markdown escrevem assim), não negrito quebrado: o "consertar marcação"
 * propunha trocar por "**texto**" — 27 linhas de um resumo de lógica viravam negrito. Asterisco colado num lado só
 * ("**Titulo:*") continua sendo defeito. */
const MAT_ITALICO_AST = /(^|[^*\w\\])\*(?![\s*])([^*\n]{1,200}?)(?<![\s*\\])\*(?!\*)/g;
function matSemItalico(l) { return String(l).replace(MAT_ITALICO_AST, "$1$2"); }

function matSemMarcas(l) {
  return String(l).replace(new RegExp("==" + MAT_SUF, "g"), "");
}

/* (19.172.0) A MARCA ANTES DO PREFIXO DE LISTA: "== * **Teste…==" (ou "==! 1. …") — a linha deixa de ser item e o "*"
 * do item vira asterisco solto. O conserto certo é pôr a marca DEPOIS do prefixo ("* == **Teste…=="), não mexer nos
 * asteriscos: antes, ele trocava "* " por "** " e tirava o "**" do fim — estragava o negrito que estava certo. */
/* o sufixo da marca é lido inteiro: sem a trava (?!…), "==* **1." (prova em cima de negrito) voltava atrás e lia o "*"
 * da prova como o "* " de uma lista */
const MAT_RE_MARCA_ANTES_LISTA = new RegExp("^(\\s*)(==" + MAT_SUF + ")(?![!?\\u00a7~@]|\\*(?!\\*))(\\s*)([-*]\\s+|\\d+[.)]\\s+)");
function matMarcaAntesDaLista(l) { return MAT_RE_MARCA_ANTES_LISTA.test(String(l)); }
function matPorMarcaDepoisDaLista(l) {
  return String(l).replace(MAT_RE_MARCA_ANTES_LISTA, (m0, rec, abre, esp, pre) => rec + pre + abre + (esp || ""));
}

function matLinhaTorta(l) {
  if (matMarcaAntesDaLista(l)) return true;
  const cru = String(l).replace(/^(\s*[-*]\s+)/, "");
  const s = matSemItalico(matSemMarcas(cru));
  const pares = (s.match(/\*\*/g) || []).length;
  const soltos = (s.match(/\*/g) || []).length - pares * 2;
  return pares % 2 === 1 || soltos > 0 || matMarcaOrfa(cru);
}

function matConsertarLinha(l0) {
  let l = String(l0);
  const motivos = [];

  /* (19.172.0) a marca que ficou antes do "* " da lista vai para depois dele — e só isso */
  if (matMarcaAntesDaLista(l)) {
    l = matPorMarcaDepoisDaLista(l);
    motivos.push("marca_depois_da_lista");
    if (!matLinhaTorta(l)) return { nova: l, mudou: l !== String(l0), motivo: motivos.join("+") };
  }

  /* marca de cor aberta e nunca fechada: tira o abridor. Não inventamos
   * onde ela deveria terminar — inventar é pintar o que não foi escolhido. */
  if (matMarcaOrfa(l)) {
    l = l.replace(new RegExp("==" + MAT_SUF), "");
    motivos.push("marca_aberta");
  }

  /* o marcador de lista no começo é um "*" legítimo: fica de fora da conta */
  const mBul = l.match(/^(\s*[-*]\s+)/);
  const bullet = mBul ? mBul[1] : "";
  let corpo = bullet ? l.slice(bullet.length) : l;

  /* trabalha por SEQUÊNCIAS de asterisco: "**"=par, "*"=solto.
   * Sequência de tamanho ímpar = alguém perdeu um asterisco; devolve. */
  /* os delimitadores de marca saem de cena enquanto o asterisco é
   * consertado, e voltam no lugar exato: sem isto, "==*" virava "==**"
   * e a marca de prova deixava de ser marca. */
  const GUARDA = "\u0001";
  const guardados = [];
  const antesAst = corpo;
  corpo = corpo.replace(new RegExp("==" + MAT_SUF, "g"), (m) => {
    guardados.push(m); return GUARDA;
  });
  /* (19.66.0) o itálico "*texto*" também sai de cena: ele está certo */
  const ITA = "\u0003", italicos = [];
  corpo = corpo.replace(MAT_ITALICO_AST, (m0) => { italicos.push(m0); return ITA; });
  corpo = corpo.replace(/\*+/g, (seq) => (seq.length % 2 === 1 ? seq + "*" : seq));
  let ii = 0;
  corpo = corpo.replace(new RegExp(ITA, "g"), () => italicos[ii++]);
  let gi = 0;
  corpo = corpo.replace(new RegExp(GUARDA, "g"), () => guardados[gi++]);
  if (corpo !== antesAst) motivos.push("asterisco_devolvido");

  /* sobrou número ímpar de delimitadores "**"? então há negrito que abre e
   * nunca fecha. Tira o que ficou aberto, como se faz com a marca de cor. */
  const dels = (corpo.match(/\*\*/g) || []).length;
  if (dels % 2 === 1) {
    const ult = corpo.lastIndexOf("**");
    corpo = corpo.slice(0, ult) + corpo.slice(ult + 2);
    /* tirar o delimitador costuma deixar dois espaços colados onde antes
     * havia " * " — juntar de volta é parte de deixar o texto apresentável */
    if (corpo.slice(ult - 1, ult + 1) === "  ") corpo = corpo.slice(0, ult) + corpo.slice(ult + 1);
    motivos.push("negrito_aberto_removido");
  }

  const nova = bullet + corpo;
  return { nova, mudou: nova !== String(l0), motivo: motivos.join("+") };
}

/* O PLANO: o que mudaria, sem mudar nada. É isto que a janela mostra. */
function matConsertarPlano(chave) {
  const itens = [];
  [["texto", matTextoVivo(chave, "texto")], ["lei", matTextoVivo(chave, "lei")]]
    .forEach(([onde, txt]) => {
      String(txt || "").split("\n").forEach((l, k) => {
        if (!matLinhaTorta(l)) return;
        const r = matConsertarLinha(l);
        itens.push({ onde, linha: k, antes: l, depois: r.nova,
                     mudou: r.mudou, motivo: r.motivo });
      });
    });
  return itens;
}

function matConsertarNegrito(chave) {
  const plano = matConsertarPlano(chave);
  let n = 0, teimosas = 0;
  ["texto", "lei"].forEach((campo) => {
    const desteCampo = plano.filter((p) => p.onde === campo && p.mudou);
    if (!desteCampo.length) return;
    const linhas = matTextoVivo(chave, campo).split("\n");
    desteCampo.forEach((p) => { linhas[p.linha] = p.depois; n++; });
    matAplicarTexto(chave, campo, linhas.join("\n"));
  });
  teimosas = plano.filter((p) => !p.mudou).length;
  if (n || teimosas) {
    matReg("conserto", n ? "marcação consertada" : "nada tinha conserto",
           n + " linha(s) mudada(s)"
           + (teimosas ? " · " + teimosas + " sem conserto possível" : ""));
  }
  return n;
}

/* DICAS.
 * Uma dúvida sem resposta é só um lembrete de que você não sabe. A dica é a
 * explicação que você escreve quando finalmente entende — e ela precisa
 * ficar ONDE a dúvida está, senão você a escreve e nunca mais encontra.
 *
 * Guardada no registro do material, atrelada ao TRECHO (não à posição): o
 * texto muda de lugar quando você edita o resumo, o trecho não. */
/* =====================================================================
 * O TEXTO VIVO
 *
 * Existem DUAS cópias do resumo: a da caixa de edição (o que você está
 * vendo e mexendo) e a do registro (o que está gravado). Enquanto elas
 * viviam separadas:
 *  · marcar uma dúvida e não salvar fazia a lista de dúvidas não vê-la;
 *  · incorporar uma dica escrevia no registro e a tela continuava a mesma —
 *    e o próximo "salvar" jogava a dica fora, porque a caixa tinha o texto
 *    antigo;
 *  · "abrir onde está" recarregava do registro e descartava, em silêncio,
 *    o que ainda não tinha sido salvo.
 *
 * Daqui em diante, quem lê usa matTextoVivo e quem escreve usa
 * matAplicarTexto. As duas cópias andam juntas.
 * ===================================================================== */
function matEditorAberto(chave) {
  return !!(matAtual && matAtual.chave === chave
    && $("dlgMaterial") && $("dlgMaterial").open);
}

function matTextoVivo(chave, campo) {
  const c = campo === "lei" ? "leiTexto" : "texto";
  if (c === "texto" && matEditorAberto(chave)) return String($("matTexto").value || "");
  /* O TEXTO DA LEI NÃO MORA MAIS AQUI. Ele foi para a biblioteca, onde
   * uma lei só serve vários tópicos. Quem sabe encontrá-lo é lei-ui.js —
   * inclusive quando a janela está aberta e o texto ainda não foi
   * gravado, que é o caso em que duas cópias divergem. */
  if (c === "leiTexto") {
    if (typeof leiTextoDoTopico === "function") return leiTextoDoTopico(chave);
    const r0 = matResumos[chave];
    return String((r0 && r0.leiTexto) || "");
  }
  const r = matResumos[chave];
  return String((r && r[c]) || "");
}

function matAplicarTexto(chave, campo, novo) {
  const c = campo === "lei" ? "leiTexto" : "texto";
  if (c === "leiTexto" && typeof leiAplicarNoTopico === "function") {
    return leiAplicarNoTopico(chave, novo);
  }
  const r = matResumos[chave];
  if (!r) return false;
  r[c] = novo;
  r.tocado = new Date().toISOString();
  matSalvar();
  /* e a TELA, se estiver mostrando este mesmo texto */
  if (c === "texto" && matEditorAberto(chave)) {
    $("matTexto").value = novo;
    matSujo = false;
    matTrocarModo(matModo);
    $("matEstado").textContent = t("mat_estado_salvo",
      { d: new Date().toLocaleTimeString() });
  }
  return true;
}

/* ABRIR ONDE ESTÁ
 * Abrir o resumo não basta: num texto de 6.000 caracteres, a pessoa continua
 * sem saber onde está o trecho. Aqui rolamos até ele e o piscamos. */
function matIrPara(trecho, onde) {
  const alvo = String(trecho || "").trim().slice(0, 60);
  if (!alvo) return false;
  const caixa = onde === "lei" ? $("leiLeitura") : $("matLeitura");
  const area = onde === "lei" ? $("leiTexto") : $("matTexto");
  const modo = onde === "lei" ? leiModo : matModo;
  /* compara sem marcação e sem espaço sobrando dos dois lados: o texto da
   * tela já perdeu os "**" e o do registro não */
  const limpo = (s) => String(s || "").replace(/\*\*|__|_/g, "")
    .replace(/\s+/g, " ").trim().toLowerCase();
  /* DUAS chaves de busca, não uma.
   * A âncora da dúvida começa no cabeçalho ("Questão 2 (Cebraspe):"), mas o
   * cartão do modo "ocultar gabarito" mostra só o enunciado — o cabeçalho
   * virou o rótulo do cartão. Procurando só pelo começo, nunca casava, e a
   * função caía na edição achando que o trecho não existia. */
  const semCab = String(alvo).replace(
    /^\s*[-*•]?\s*(?:\*\*)?\s*Quest[ãa]o\b\s*\d*\s*(?:\([^)]*\))?\s*:?\s*(?:\*\*)?\s*/i, "");
  const chaves = [limpo(alvo).slice(0, 30), limpo(semCab).slice(0, 30)]
    .filter((x) => x.length >= 8);
  const casa = (txt) => {
    const t0 = limpo(txt);
    return chaves.some((c) => t0.indexOf(c) >= 0);
  };
  const chave = chaves[0] || "";

  if (modo === "ler" && caixa && caixa.querySelectorAll) {
    /* PROCURA ALÉM DO <mark>.
     * Só as marcas eram varridas. Com o "ocultar gabarito" ligado, as linhas
     * de questão viram cartões e o <mark> azul deixa de existir na tela —
     * então nada era encontrado e a função caía no último recurso, que é
     * abrir a edição. Era isto que jogava "abrir onde está" no texto cru.
     * A ordem vai do mais preciso ao mais amplo. */
    const grupos = ["mark", ".qp", ".mat-dica", "p", "li", "div"];
    for (let g = 0; g < grupos.length; g++) {
      const nos = caixa.querySelectorAll(grupos[g]);
      for (let i = 0; i < nos.length; i++) {
        if (!casa(nos[i].textContent)) continue;
        try { nos[i].scrollIntoView({ block: "center" }); } catch (e) {}
        nos[i].classList.add("mat-piscando");
        const alvoNo = nos[i];
        setTimeout(() => { try { alvoNo.classList.remove("mat-piscando"); } catch (e) {} }, 2400);
        return true;
      }
    }
    /* não achou nem assim: aí sim vale trocar para a edição, onde a busca é
     * no texto puro. Melhor levar a pessoa a um lugar certo num modo que
     * ela não pediu do que deixá-la sem resposta. */
    if (casa(area && area.value)) {
      matTrocarModo("editar");
      return matIrPara(trecho, onde);
    }
    return false;
  }
  /* modo editar: seleciona o trecho na caixa, que rola sozinha */
  if (area) {
    const cru = String(area.value || "");
    let pos = cru.indexOf(alvo.slice(0, 30));
    if (pos < 0) {
      /* o trecho vem sem "**"; o texto cru tem. Procura pela versão limpa. */
      const alvo2 = limpo(alvo).slice(0, 24);
      const idx = limpo(cru).indexOf(alvo2);
      if (idx >= 0) {
        const primeira = alvo.replace(/\*\*|__|_/g, "").trim().split(/\s+/)[0];
        pos = primeira ? cru.indexOf(primeira) : -1;
      }
    }
    if (pos < 0) return false;
    try {
      area.focus();
      area.setSelectionRange(pos, pos + alvo.length);
    } catch (e) {}
    return true;
  }
  return false;
}

/* =====================================================================
 * TODAS AS DICAS DE UM RESUMO
 *
 * Elas vivem em dois lugares, e as duas contam:
 *  · SOLTAS — presas ao trecho de uma dúvida, ainda não escritas no texto
 *    (r.dicas[]);
 *  · NO TEXTO — já incorporadas, como linha começando por ">".
 *
 * Listar só as soltas esconderia justamente as que a pessoa já achou boas o
 * bastante para guardar no resumo.
 *
 * ALINHAMENTO: ">" é à esquerda e ">~" é justificado. Um caractere depois do
 * marcador, como já se faz com "==!" e "==?" nas marcas. É o único jeito de
 * a escolha sobreviver no texto, que é onde a dica incorporada mora — não há
 * objeto para guardar a preferência.
 * ===================================================================== */
function matDicasDoResumo(chave) {
  const r = matResumos[chave];
  if (!r) return [];
  const fora = [];
  (r.dicas || []).forEach((d) => {
    fora.push({ tipo: "solta", k: d.k, trecho: d.trecho || "",
                texto: d.texto || "", align: d.align === "justificado" ? "justificado" : "esquerda" });
  });
  /* LINHAS SEGUIDAS SÃO UMA DICA SÓ.
   * Dica de estudo raramente cabe numa linha. Enquanto cada linha ">" era
   * uma dica separada, uma explicação de três parágrafos aparecia como três
   * dicas na lista — e, pior, o pedido de melhoria à IA saía com "responda
   * em uma linha", que era a minha limitação virando ordem para ela
   * resumir. A pessoa recebia de volta um resumo do que tinha escrito. */
  const linhas = matTextoVivo(chave, "texto").split("\n");
  let bloco = null;
  const fecharBloco = () => {
    if (bloco) { fora.push(bloco); bloco = null; }
  };
  linhas.forEach((l, i) => {
    const mm = l.match(/^>(~?)\s?(.*)$/);
    const ehDica = mm && !/^>/.test(l.slice(1));   /* ">>" é gabarito */
    if (!ehDica) { fecharBloco(); return; }
    const al = mm[1] === "~" ? "justificado" : "esquerda";
    if (bloco && bloco.align === al && bloco.fim === i - 1) {
      bloco.texto += "\n" + mm[2];
      bloco.fim = i;
    } else {
      fecharBloco();
      bloco = { tipo: "no_texto", linha: i, fim: i, texto: mm[2], align: al };
    }
  });
  fecharBloco();
  return fora;
}

function matDicasContar(chave) { return matDicasDoResumo(chave).length; }

/* grava a dica de volta no lugar de onde ela veio */
function matDicaSalvar(chave, ref, texto, align) {
  const r = matResumos[chave];
  if (!r) return false;
  /* preserva as quebras: eram esmagadas em espaço, e era isso que obrigava
   * a dica a caber numa linha só */
  const limpo = String(texto == null ? "" : texto)
    .split("\n").map((x) => x.trim()).filter((x, k, arr) => x || (k > 0 && k < arr.length - 1))
    .join("\n").trim();
  const marca = align === "justificado" ? ">~ " : "> ";
  if (ref.tipo === "no_texto") {
    const linhas = matTextoVivo(chave, "texto").split("\n");
    const fim = ref.fim === undefined ? ref.linha : ref.fim;
    if (ref.linha < 0 || fim >= linhas.length) return false;
    if (!/^>(~?)\s?/.test(linhas[ref.linha])) return false;
    const quantas = fim - ref.linha + 1;
    if (!limpo) linhas.splice(ref.linha, quantas);   /* dica vazia sai do texto */
    else linhas.splice(ref.linha, quantas,
      ...limpo.split("\n").map((x) => marca + x));
    matAplicarTexto(chave, "texto", linhas.join("\n"));
  } else {
    const d = (r.dicas || []).filter((x) => x.k === ref.k)[0];
    if (!d) return false;
    if (!limpo) r.dicas = r.dicas.filter((x) => x.k !== ref.k);
    else { d.texto = limpo; d.align = align === "justificado" ? "justificado" : "esquerda"; }
    r.tocado = new Date().toISOString();
    matSalvar();
  }
  matReg("dica", limpo ? "dica alterada" : "dica apagada",
         (ref.tipo === "no_texto" ? "linha " + (ref.linha + 1) : "presa ao trecho")
         + " · " + align);
  return true;
}

/* negrito no que estiver selecionado DENTRO de uma caixa de texto */
/* recebe a CAIXA, não o id dela: estes campos nascem na hora, e procurar
 * por id o que se acabou de criar é depender de o elemento já estar no
 * documento — funciona por acaso, e some quando alguém muda a ordem. */
function matNegritoNaCaixa(ta) {
  if (typeof ta === "string") ta = $(ta);
  if (!ta) return false;
  const v = String(ta.value || "");
  const a = Number(ta.selectionStart) || 0;
  const b = Number(ta.selectionEnd) || 0;
  if (b <= a) return false;                    /* nada selecionado */
  const dentro = v.slice(a, b);
  /* já está em negrito? então tira — o mesmo botão desfaz */
  const jaTem = v.slice(Math.max(0, a - 2), a) === "**" && v.slice(b, b + 2) === "**";
  if (jaTem) {
    ta.value = v.slice(0, a - 2) + dentro + v.slice(b + 2);
    try { ta.setSelectionRange(a - 2, b - 2); } catch (e) {}
  } else {
    ta.value = v.slice(0, a) + "**" + dentro + "**" + v.slice(b);
    try { ta.setSelectionRange(a + 2, b + 2); } catch (e) {}
  }
  return true;
}

/* O QUE VOLTA DA IA, ARRUMADO
 *
 * O prompt diz quais marcas o app entende, mas pedido não é garantia. Isto
 * conserta o que costuma escapar, em vez de deixar aparecer como texto
 * solto no meio da dica: título com "#", marcador de lista, linha de
 * separação, e a fileira de linhas em branco que algumas respostas trazem.
 *
 * O que NÃO se mexe: "**negrito**" e "_itálico_" passam intactos, porque
 * são exatamente o que a leitura sabe desenhar.
 */
function matDicaLimparColagem(txt) {
  const linhas = String(txt == null ? "" : txt).split(/\r?\n/);
  const fora = [];
  linhas.forEach((l0) => {
    let l = l0.trim();
    if (/^-{3,}$/.test(l) || /^_{3,}$/.test(l) || /^={3,}$/.test(l)) return;
    /* LaTeX que a IA às vezes devolve. Vem com uma barra ou com duas —
     * markdown escapa a barra —, e o app não desenha fórmula: sem isto os
     * delimitadores apareciam como texto no meio da dica. */
    l = l.replace(/\\{1,2}[[\]()]/g, "")
         .replace(/\\{1,2}text\s*\{([^}]*)\}/g, "$1")
         .replace(/\\{1,2}bf\s*/g, "")
         .replace(/\\{1,2}([$%&#])/g, "$1")
         .replace(/\\{2}/g, " ")
         .replace(/\s{2,}/g, " ")
         .trim();
    l = l.replace(/^#{1,6}\s+/, "");            /* título vira linha normal */
    l = l.replace(/^\s*[-*•]\s+/, "• ");        /* marcador de lista padronizado */
    l = l.replace(/^\s*\d+[.)]\s+/, (mm) => mm.trim() + " ");
    if (!l) { if (fora.length && fora[fora.length - 1] !== "") fora.push(""); return; }
    fora.push(l);
  });
  while (fora.length && fora[fora.length - 1] === "") fora.pop();
  while (fora.length && fora[0] === "") fora.shift();
  return fora.join("\n");
}

function matDicaPrompt(texto, trecho) {
  return t("dica_prompt", { texto: String(texto || ""),
                            trecho: String(trecho || "").slice(0, 400) });
}

/* ---------------------------------------------------------------------
 * O PAINEL DAS DICAS
 * Uma por bloco: onde ela está, o texto editável, e o que dá para fazer
 * com ele. Salvar é explícito — dica é texto que a pessoa escreveu, e
 * gravar a cada tecla tira dela a chance de desistir.
 * ------------------------------------------------------------------- */
let matDicaAlinhos = {};      /* alinhamento escolhido antes de salvar */
let matDicaEditando = -1;     /* qual dica está aberta para edição (uma por vez) */
let matDicaCaixas = [];       /* campos em edição, para o "Salvar resumo" alcançar */

function matDicasListaAbrir() {
  if (!matAtual) return;
  const chave = matAtual.chave;
  const lista = matDicasDoResumo(chave);
  const box = $("dicLista");
  box.innerHTML = "";
  matDicaCaixas = [];
  $("dicResumo").textContent = lista.length
    ? t("dic_resumo", { n: lista.length,
        s: lista.filter((x) => x.tipo === "solta").length,
        i: lista.filter((x) => x.tipo === "no_texto").length })
    : t("dic_vazio");

  lista.forEach((d, idx) => {
    const li = document.createElement("div");
    li.className = "dic-item";

    const onde = document.createElement("div");
    onde.className = "dic-onde";
    onde.textContent = d.tipo === "no_texto"
      ? t("dic_no_texto", { l: d.linha + 1 })
      : t("dic_presa", { t: String(d.trecho).slice(0, 90) });
    li.append(onde);

    const editando = matDicaEditando === idx;

    /* ---------- MODO LEITURA (o padrão) ----------
     * Abrir tudo em caixa de edição transformava a lista num formulário de
     * dez campos: para LER as suas dicas você tinha de encarar o texto cru,
     * com os "**" à mostra. Aqui a dica aparece como ela é na tela, e só
     * a que você escolher vira campo. */
    if (!editando) {
      const vis = document.createElement("div");
      vis.className = "dic-vista" + (d.align === "justificado" ? " dic-just" : "");
      vis.innerHTML = matParaHtml(d.texto)
        .replace(/^<p>/, "").replace(/<\/p>$/, "");
      li.append(vis);

      const ac = document.createElement("div");
      ac.className = "dic-acoes";

      const bV = document.createElement("button");
      bV.type = "button"; bV.className = "btn-min";
      bV.textContent = t("dic_ver_texto");
      bV.title = t(d.tipo === "no_texto" ? "dic_ver_texto_ajuda" : "dic_ver_trecho_ajuda");
      bV.onclick = () => {
        $("dlgDicas").close();
        matTrocarModo("ler");
        const alvo = d.tipo === "no_texto" ? d.texto : d.trecho;
        const achou = matIrPara(String(alvo).split("\n")[0], "texto");
        matReg("dica", achou ? "aberto no lugar da dica" : "lugar da dica não encontrado",
               String(alvo).slice(0, 60));
      };

      const bEd = document.createElement("button");
      bEd.type = "button"; bEd.className = "btn-min btn-min-ok";
      bEd.textContent = t("dic_editar");
      bEd.title = t("dic_editar_ajuda");
      bEd.onclick = () => { matDicaEditando = idx; matDicasListaAbrir(); };

      const bX = document.createElement("button");
      bX.type = "button"; bX.className = "btn-min btn-min-perigo";
      bX.textContent = t("dic_apagar");
      bX.title = t("dic_apagar_ajuda");
      bX.onclick = async () => {
        if (!(await uiConfirm(t("dic_apagar_conf",
          { t: String(d.texto).slice(0, 140) })))) return;
        matDicaSalvar(chave, d, "", d.align);
        matDicaEditando = -1;
        matDicasListaAbrir();
        matPintarDicasLista();
        try { matRender(); } catch (e) {}
        if (matModo === "ler") matTrocarModo("ler");
      };

      ac.append(bV, bEd, bX);
      li.append(ac);
      box.append(li);
      return;
    }

    /* ---------- MODO EDIÇÃO (só a escolhida) ---------- */
    const ta = document.createElement("textarea");
    ta.className = "dic-campo" + (d.align === "justificado" ? " dic-just" : "");
    ta.rows = Math.min(14, Math.max(4, String(d.texto).split("\n").length + 2));
    ta.value = d.texto;
    li.append(ta);
    matDicaAlinhos[idx] = d.align;
    /* fica registrado para o "Salvar resumo" poder gravar junto */
    matDicaCaixas.push({ ref: d, ta, idx, original: d.texto });

    const ac = document.createElement("div");
    ac.className = "dic-acoes";

    const bN = document.createElement("button");
    bN.type = "button"; bN.className = "btn-min dic-neg";
    bN.textContent = t("dic_negrito");
    bN.title = t("dic_negrito_ajuda");
    bN.onclick = () => { matNegritoNaCaixa(ta); };
    ac.append(bN);

    const pintaAlinho = () => {
      const j = matDicaAlinhos[idx] === "justificado";
      bJ.classList.toggle("mat-ligado", j);
      bE.classList.toggle("mat-ligado", !j);
      ta.className = "dic-campo" + (j ? " dic-just" : "");
    };
    const bJ = document.createElement("button");
    bJ.type = "button"; bJ.className = "btn-min";
    bJ.textContent = t("dic_justificar");
    bJ.title = t("dic_justificar_ajuda");
    bJ.onclick = () => { matDicaAlinhos[idx] = "justificado"; pintaAlinho(); };
    const bE = document.createElement("button");
    bE.type = "button"; bE.className = "btn-min";
    bE.textContent = t("dic_esquerda");
    bE.title = t("dic_esquerda_ajuda");
    bE.onclick = () => { matDicaAlinhos[idx] = "esquerda"; pintaAlinho(); };
    ac.append(bJ, bE);
    pintaAlinho();

    const bS = document.createElement("button");
    bS.type = "button"; bS.className = "btn-min btn-min-ok";
    bS.textContent = t("dic_salvar");
    bS.title = t("dic_salvar_ajuda");
    bS.onclick = () => {
      matDicaSalvar(chave, d, ta.value, matDicaAlinhos[idx]);
      matDicaEditando = -1;
      matDicasListaAbrir();
      matPintarDicasLista();
      try { matRender(); } catch (e) {}
      if (matModo === "ler") matTrocarModo("ler");
    };
    ac.append(bS);

    const bC = document.createElement("button");
    bC.type = "button"; bC.className = "btn-min";
    bC.textContent = t("cancel_btn");
    bC.title = t("dic_cancelar_ajuda");
    bC.onclick = () => { matDicaEditando = -1; matDicasListaAbrir(); };
    ac.append(bC);

    const bX = document.createElement("button");
    bX.type = "button"; bX.className = "btn-min btn-min-perigo";
    bX.textContent = t("dic_apagar");
    bX.title = t("dic_apagar_ajuda");
    bX.onclick = async () => {
      if (!(await uiConfirm(t("dic_apagar_conf",
        { t: String(d.texto).slice(0, 140) })))) return;
      matDicaSalvar(chave, d, "", d.align);
      matDicaEditando = -1;
      matDicasListaAbrir();
      matPintarDicasLista();
      try { matRender(); } catch (e) {}
      if (matModo === "ler") matTrocarModo("ler");
    };
    ac.append(bX);
    li.append(ac);

    /* melhorar com IA */
    const det = document.createElement("details");
    det.className = "dic-ia";
    const sm = document.createElement("summary");
    sm.textContent = t("dic_ia_titulo");
    sm.title = t("dic_ia_ajuda");
    det.append(sm);
    const pr = document.createElement("textarea");
    pr.className = "dic-prompt"; pr.rows = 3; pr.readOnly = true;
    pr.value = matDicaPrompt(d.texto, d.tipo === "solta" ? d.trecho : "");
    const bc = document.createElement("button");
    bc.type = "button"; bc.className = "btn-min";
    bc.textContent = t("copy_btn");
    bc.title = t("dic_copiar_ajuda");
    bc.onclick = () => {
      try { navigator.clipboard.writeText(pr.value); } catch (e) {}
      const r0 = bc.textContent;
      bc.textContent = t("copied");
      setTimeout(() => { bc.textContent = r0; }, 1800);
    };
    const resp = document.createElement("textarea");
    resp.className = "dic-resp"; resp.rows = 3;
    resp.placeholder = t("dic_colar_aqui");
    const bp = document.createElement("button");
    bp.type = "button"; bp.className = "btn-min";
    bp.textContent = t("dic_colar_btn");
    bp.title = t("dic_colar_btn_ajuda");
    bp.onclick = async () => {
      let lido = "";
      try { lido = await navigator.clipboard.readText(); } catch (e) { lido = ""; }
      if (!String(lido).trim()) { await uiAlert(t("dic_colar_vazio")); return; }
      resp.value = matDicaLimparColagem(lido);
      matReg("dica", "resposta da IA colada", String(lido).length + " caracteres");
    };
    const ba = document.createElement("button");
    ba.type = "button"; ba.className = "btn-min btn-min-ok";
    ba.textContent = t("dic_usar");
    ba.title = t("dic_usar_ajuda");
    ba.onclick = async () => {
      const novo = matDicaLimparColagem(resp.value);
      if (!novo) { await uiAlert(t("dic_nada_colado")); return; }
      const encolheu = String(d.texto).length > 200
        && novo.length < String(d.texto).length * 0.6;
      const msg = encolheu
        ? t("dic_usar_conf_curta", { a: String(d.texto).slice(0, 160),
            b: novo.slice(0, 160), de: String(d.texto).length, para: novo.length })
        : t("dic_usar_conf", { a: String(d.texto).slice(0, 160), b: novo.slice(0, 160) });
      if (!(await uiConfirm(msg))) return;
      ta.value = novo;
      matReg("dica", "dica melhorada pela IA",
             String(d.texto).length + " → " + novo.length + " caracteres");
    };
    det.append(pr, bc, resp, bp, ba);
    li.append(det);
    box.append(li);
  });
  abrirModal("dlgDicas");
  matReg("dica", "lista de dicas aberta", lista.length + " dicas");
}

/* O "Salvar resumo" grava também a dica que estiver em edição.
 * Sem isto, quem escrevia a dica e apertava o botão grande de salvar —
 * o gesto natural — perdia o que tinha escrito, porque o painel tem o seu
 * próprio salvar e o de fora não sabia dele. */
function matSalvarDicasPendentes() {
  if (!matAtual) return 0;
  if (!$("dlgDicas") || !$("dlgDicas").open) return 0;
  let n = 0;
  matDicaCaixas.forEach((c) => {
    if (!c.ta || c.ta.value === c.original) return;
    if (matDicaSalvar(matAtual.chave, c.ref, c.ta.value, matDicaAlinhos[c.idx])) n++;
  });
  if (n) {
    matDicaEditando = -1;
    matDicasListaAbrir();
    matPintarDicasLista();
  }
  return n;
}

function matPintarDicasLista() {
  const b = $("btnMatDicasLista");
  if (!b) return;
  const n = matAtual ? matDicasContar(matAtual.chave) : 0;
  b.hidden = !n;
  if (n) {
    b.textContent = t("dic_conta", { n });
    b.title = t("dic_conta_ajuda", { n });
  }
}

function matChaveDica(trecho) {
  return String(trecho || "").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 120);
}

function matDicaDe(chave, trecho) {
  const r = matResumos[chave];
  if (!r || !r.dicas) return null;
  const k = matChaveDica(trecho);
  return r.dicas.find((d) => d.k === k) || null;
}

function matGravarDica(chave, trecho, texto) {
  const r = matResumos[chave];
  if (!r) return null;
  const k = matChaveDica(trecho);
  const anterior = (r.dicas || []).filter((d) => d.k === k)[0];
  r.dicas = (r.dicas || []).filter((d) => d.k !== k);
  const limpo = String(texto || "").trim();
  /* salvar vazio APAGA a dica que existia: vai para a lixeira (lixeira.js), com o trecho a que estava presa */
  if (!limpo && anterior && anterior.texto) {
    try {
      lixJogar({ tipo: "dica", via: "material", motivo: "vazio", rotulo: anterior.texto.slice(0, 80),
        onde: [r.topico || chave, String(anterior.trecho || trecho).slice(0, 50)].filter(Boolean).join(" · "),
        dados: { chave, trecho: anterior.trecho || String(trecho).slice(0, 200), texto: anterior.texto } });
    } catch (e) {}
  }
  if (limpo) {
    r.dicas.push({ k, trecho: String(trecho).slice(0, 200), texto: limpo,
                   criado: new Date().toISOString() });
  }
  r.tocado = new Date().toISOString();
  matSalvar();
  matReg("dica", limpo ? "dica guardada" : "dica apagada",
         (r.topico || chave) + " · " + String(trecho).slice(0, 50));
  return limpo ? r.dicas[r.dicas.length - 1] : null;
}

/* INCORPORAR: a dica vira parte do resumo, como linha própria logo depois
 * do trecho, marcada com ">" para a leitura desenhá-la como DICA. Sai da
 * lista de dicas soltas e passa a ser texto — que é o destino de uma dica
 * que já se provou útil. */
/* =====================================================================
 * QUESTÃO PRESA AO TRECHO
 * Mesmo desenho da dica: enunciado + gabarito ficam presos ao TRECHO
 * (não à posição), sobrevivem à edição do texto, e podem ser incorporados
 * ao resumo como bloco marcado QUESTÃO / GABARITO.
 * ===================================================================== */
function matQuestaoDe(chave, trecho) {
  const r = matResumos[chave];
  if (!r || !r.questoes) return null;
  const k = matChaveDica(trecho);
  return r.questoes.filter((q) => q.k === k)[0] || null;
}

function matGravarQuestao(chave, trecho, enunciado, gabarito) {
  const r = matResumos[chave];
  if (!r) return null;
  const k = matChaveDica(trecho);
  r.questoes = (r.questoes || []).filter((q) => q.k !== k);
  const en = String(enunciado || "").trim();
  const ga = String(gabarito || "").trim();
  if (en) {
    r.questoes.push({ k, trecho: String(trecho).slice(0, 200), enunciado: en,
                      gabarito: ga, criado: new Date().toISOString() });
  }
  r.tocado = new Date().toISOString();
  matSalvar();
  matReg("questao", en ? "questão guardada" : "questão apagada",
         (r.topico || chave) + " · " + en.slice(0, 50));
  return en ? r.questoes[r.questoes.length - 1] : null;
}

function matIncorporarQuestao(chave, trecho, onde) {
  const r = matResumos[chave];
  const q = matQuestaoDe(chave, trecho);
  if (!r || !q) return false;
  const campo = onde === "lei" ? "lei" : "texto";
  const s = matTextoVivo(chave, campo);
  /* mesma busca da dica: matChaveDica normaliza marcas e negrito */
  /* nenhuma LINHA contém um trecho de várias linhas: procura pela primeira */
  const alvoN = matChaveDica(String(trecho).split("\n")[0].slice(0, 120));
  const linhas = s.split("\n");
  const k = linhas.findIndex((l) => matChaveDica(l).indexOf(alvoN) >= 0);
  if (k < 0) return false;
  const novas = ["?> " + q.enunciado.replace(/\n+/g, " ")];
  if (q.gabarito) novas.push(">> " + q.gabarito.replace(/\n+/g, " "));
  linhas.splice(k + 1, 0, ...novas);
  matAplicarTexto(chave, campo, linhas.join("\n"));
  r.questoes = (r.questoes || []).filter((x) => x.k !== q.k);
  matSalvar();
  matReg("questao", "questão incorporada ao resumo",
         (r.topico || chave) + " · linha " + (k + 2));
  return true;
}

function matIncorporarDica(chave, trecho, onde) {
  const r = matResumos[chave];
  const d = matDicaDe(chave, trecho);
  if (!r || !d) return false;
  const campo = onde === "lei" ? "lei" : "texto";
  const s = matTextoVivo(chave, campo);
  /* acha a linha que contém o trecho, mesmo com marcas em volta */
  /* nenhuma LINHA contém um trecho de várias linhas: procura pela primeira */
  const alvoN = matChaveDica(String(trecho).split("\n")[0].slice(0, 120));
  const linhas = s.split("\n");
  const k = linhas.findIndex((l) => matChaveDica(l).indexOf(alvoN) >= 0);
  if (k < 0) return false;
  /* Não checo aqui se já foi incorporada: a dica sai da lista assim que
   * entra no texto, então matDicaDe() acima já devolve null na segunda
   * tentativa. Guardar a checagem seria código que nenhuma sabotagem
   * consegue quebrar — e código assim mente sobre o que protege. */
  /* uma linha ">" por linha da dica: colapsar tudo num parágrafo só era o
   * que fazia a dica longa virar um bloco ilegível */
  linhas.splice(k + 1, 0, ...String(d.texto).split("\n")
    .map((x) => x.trim()).filter(Boolean).map((x) => "> " + x));
  matAplicarTexto(chave, campo, linhas.join("\n"));
  r.dicas = (r.dicas || []).filter((x) => x.k !== d.k);
  matSalvar();
  matReg("dica", "dica incorporada ao resumo",
         (r.topico || chave) + " · linha " + (k + 2));
  return true;
}

function matDuvidasAbrir() {
  const lista = matDuvidas();
  const box = $("duvLista");
  box.innerHTML = "";
  $("duvResumo").textContent = lista.length
    ? t("duv_resumo", { n: lista.length,
        d: new Set(lista.map((x) => x.disciplina)).size })
    : t("duv_vazio");

  lista.forEach((d) => {
    const li = document.createElement("div");
    li.className = "duv-item";
    const tr = document.createElement("div");
    tr.className = "duv-trecho";
    tr.textContent = "“" + d.trecho.slice(0, 220) + "”";
    const onde = document.createElement("div");
    onde.className = "duv-onde";
    onde.textContent = (d.concurso ? d.concurso + " · " : "")
      + (d.disciplina || "?") + " › " + (d.topico || "?")
      + (d.onde === "lei" ? " · " + t("duv_na_lei") : "");
    const ac = document.createElement("div");
    ac.className = "duv-acoes";
    const bAbrir = document.createElement("button");
    bAbrir.type = "button"; bAbrir.className = "btn-min";
    bAbrir.textContent = t("duv_abrir");
    bAbrir.title = t("duv_abrir_ajuda");
    bAbrir.onclick = () => {
      $("dlgDuvidas").close();
      if (d.onde === "lei") leiAbrir(d.disciplina, d.topico);
      /* abre LENDO, sempre. A dúvida é uma marca azul, e azul só existe na
       * leitura: abrir no modo de edição joga a pessoa no texto cru, com a
       * marcação "==?" à mostra, para procurar algo que ela reconhece pela
       * cor. Antes ele mantinha o modo em que o resumo já estava. */
      else matAbrirEditor({ disciplina: d.disciplina, nome: d.topico }, "ler");
      /* abrir não basta: rola até o trecho e o pisca */
      const achou = matIrPara(d.ancora || d.trecho, d.onde);
      matReg("duvida", achou ? "aberto no trecho da dúvida" : "aberto, trecho não localizado",
             (d.topico || "?") + " · " + d.trecho.slice(0, 50));
    };
    const bOk = document.createElement("button");
    bOk.type = "button"; bOk.className = "btn-min btn-min-ok";
    bOk.textContent = t("duv_resolvida");
    bOk.title = t("duv_resolvida_ajuda");
    bOk.onclick = async () => {
      if (!(await uiConfirm(t("duv_conf", { t: d.trecho.slice(0, 90) })))) return;
      matResolverDuvida(d);
      matDuvidasAbrir();
      try { matRender(); } catch (e) {}
    };
    /* DICA: escrever a explicação, ver a que já existe, e incorporá-la */
    const jaTem = matDicaDe(d.chave, d.trecho);
    const bDica = document.createElement("button");
    bDica.type = "button"; bDica.className = "btn-min";
    bDica.textContent = t(jaTem ? "duv_dica_editar" : "duv_dica_incluir");
    bDica.title = t("duv_dica_ajuda");
    bDica.onclick = async () => {
      const txt = await uiTexto(t("duv_dica_tit", { t: d.trecho.slice(0, 90) }),
        jaTem ? jaTem.texto : "");
      if (txt === null) return;
      matGravarDica(d.chave, d.trecho, txt);
      matDuvidasAbrir();
    };
    ac.append(bAbrir, bDica);
    if (jaTem) {
      const bInc = document.createElement("button");
      bInc.type = "button"; bInc.className = "btn-min btn-min-ok";
      bInc.textContent = t("duv_dica_incorporar");
      bInc.title = t("duv_dica_incorporar_ajuda");
      bInc.onclick = async () => {
        if (!(await uiConfirm(t("duv_dica_inc_conf", { t: jaTem.texto.slice(0, 120) })))) return;
        const ok2 = matIncorporarDica(d.chave, d.trecho, d.onde);
        if (!ok2) { uiAlert(t("duv_dica_inc_erro")); return; }
        matDuvidasAbrir();
        try { matRender(); } catch (e) {}
      };
      ac.append(bInc);
    }
    /* QUESTÃO: mesmo desenho da dica */
    const jaQ = matQuestaoDe(d.chave, d.trecho);
    const bQ = document.createElement("button");
    bQ.type = "button"; bQ.className = "btn-min";
    bQ.textContent = t(jaQ ? "duv_quest_editar" : "duv_quest_incluir");
    bQ.title = t("duv_quest_ajuda");
    bQ.onclick = async () => {
      const v = await uiTexto(t("duv_quest_tit", { t: d.trecho.slice(0, 90) }),
        jaQ ? jaQ.enunciado : "",
        { rotulo2: t("duv_quest_gab"), valor2: jaQ ? jaQ.gabarito : "", simbolos: true });
      if (v === null) return;
      matGravarQuestao(d.chave, d.trecho, v.a, v.b);
      matDuvidasAbrir();
    };
    ac.append(bQ);
    if (jaQ) {
      const bQi = document.createElement("button");
      bQi.type = "button"; bQi.className = "btn-min btn-min-ok";
      bQi.textContent = t("duv_quest_incorporar");
      bQi.title = t("duv_quest_incorporar_ajuda");
      bQi.onclick = async () => {
        if (!(await uiConfirm(t("duv_quest_inc_conf", { t: jaQ.enunciado.slice(0, 120) })))) return;
        if (!matIncorporarQuestao(d.chave, d.trecho, d.onde)) { uiAlert(t("duv_dica_inc_erro")); return; }
        matDuvidasAbrir();
        try { matRender(); } catch (e) {}
      };
      ac.append(bQi);
    }
    ac.append(bOk);
    li.append(tr, onde, ac);
    if (jaTem) {
      const cx = document.createElement("div");
      cx.className = "duv-dica";
      /* mesma razão da dica da questão: texto cru mostra os "**" */
      try { cx.innerHTML = matParaHtml(jaTem.texto); }
      catch (e) { cx.textContent = jaTem.texto; }
      li.append(cx);
    }
    if (jaQ) {
      const cq = document.createElement("div");
      cq.className = "duv-quest";
      cq.textContent = jaQ.enunciado + (jaQ.gabarito ? "  →  " + jaQ.gabarito : "");
      li.append(cq);
    }
    box.append(li);
  });
  abrirModal("dlgDuvidas");
  matReg("duvida", "lista de dúvidas aberta", lista.length + " dúvidas");
}

/* =====================================================================
 * JM7 — O MATERIAL DE ESTUDO MAIS PRÁTICO (v18.45.0)
 *
 * (1) CONTINUAR DE ONDE PAREI: os últimos materiais abertos (resumo, cartões, lei, julgados, questões), de qualquer
 *     lugar do app, a um toque — guardados só neste aparelho (é conveniência, não dado de estudo).
 * (2) O QUE AINDA FALTA: os tópicos do edital sem material nenhum ficavam invisíveis (a estante só lista quem já tem
 *     algo). Um grupo recolhível no fim da lista; tocar abre a ficha, que já sabe criar o que falta.
 * (3) O ESTADO DO ESTUDO na linha: "✓ estudado em 03/10" / "↻ revisado em 12/10" / "em andamento (2 de 9 ramos)",
 *     lido do progresso do edital — a estante dizia só quando o material foi mexido.
 * ===================================================================== */
const MAT_RECENTES_CHAVE = "eac_mat_recentes";
const MAT_RECENTES_MAX = 6;

function matRecentesLer() {
  try { const v = JSON.parse(localStorage.getItem(MAT_RECENTES_CHAVE) || "[]"); return Array.isArray(v) ? v : []; }
  catch (e) { return []; }
}

/* um registro por tipo+tópico: abrir de novo sobe para o topo (sem repetir) */
function matLembrarRecente(tipo, disciplina, topico) {
  if (!tipo || !disciplina || !topico) return;
  const k = matChaveNormal(matChave(disciplina, topico));
  const lista = matRecentesLer().filter((r) => !(r.tipo === tipo && matChaveNormal(matChave(r.disciplina, r.topico)) === k));
  lista.unshift({ tipo, disciplina, topico, q: new Date().toISOString() });
  try { localStorage.setItem(MAT_RECENTES_CHAVE, JSON.stringify(lista.slice(0, MAT_RECENTES_MAX))); } catch (e) {}
}

function matReabrirRecente(r) {
  if (!r) return;
  if (r.tipo === "resumo") matAbrirEditor({ disciplina: r.disciplina, nome: r.topico }, "ler");
  else if (r.tipo === "cartoes" && typeof estcEstudarTopico === "function") estcEstudarTopico(r.disciplina, r.topico);
  else if (r.tipo === "lei" && typeof leiAbrir === "function") leiAbrir(r.disciplina, r.topico);
  else if (r.tipo === "juris" && typeof jurAbrir === "function") jurAbrir(r.disciplina, r.topico, "ler");
  else if (r.tipo === "questoes" && typeof qsUiResponderDireto === "function") qsUiResponderDireto(r.disciplina, r.topico);
}

function matPintarRecentes() {
  const cx = $("matRecentes");
  if (!cx) return;
  cx.innerHTML = "";
  const lista = matRecentesLer();
  cx.hidden = !lista.length;
  if (!lista.length) return;
  const rot = document.createElement("span");
  rot.className = "mat-rec-rot";
  rot.textContent = t("mat_rec_rot");
  cx.append(rot);
  lista.forEach((r, i) => {
    const b = document.createElement("button");
    b.type = "button";
    /* (19.38.0) LINK, não botão: com o mesmo contorno dos botões de material e das abas, o "Continuar" parecia mais
     * uma fileira de ações e a tela virava um mar de pílulas. Texto discreto, separado por "·", sublinhado ao passar. */
    b.className = "mat-rec mat-rec-link rec-" + r.tipo;
    b.id = "btnMatRecente_" + i;
    b.textContent = (MAT_ICONE[r.tipo] || "•") + " " + r.topico;
    b.title = t("mat_rec_tip", { tp: t("mat_tipo_" + r.tipo), d: r.disciplina, t: r.topico, q: r.q ? new Date(r.q).toLocaleString() : "" });
    b.onclick = () => matReabrirRecente(r);
    cx.append(b);
  });
}

/* (3) o estado do estudo do tópico, nos editais que o têm: a marca mais recente do tópico; sem ela, quantos ramos */
function matEstadoEstudo(x) {
  if (!x || typeof editais === "undefined" || !Array.isArray(editais)) return null;
  const alvo = matChaveNormal(matChave(x.disciplina, x.topico));
  let melhor = null, ramosFeitos = 0, melhorRamo = null;
  editais.forEach((e) => {
    const prog = e.progresso || {};
    Object.keys(prog).forEach((k) => {
      const v = prog[k];
      const m = v && typeof v === "object" ? v : (v === true ? { e: "feito" } : (typeof v === "string" ? { e: v } : null));
      if (!m || (m.e !== "feito" && m.e !== "revisado")) return;
      const partes = String(k).split("›#");
      if (matChaveNormal(partes[0]) !== alvo) return;
      if (partes.length > 1) {
        ramosFeitos++;
        if (!melhorRamo || String(m.d || "") > String(melhorRamo.d || "")) melhorRamo = m;
        return;
      }
      if (!melhor || String(m.d || "") > String(melhor.d || "")) melhor = m;
    });
  });
  /* com marca do tópico: vale a mais recente entre ela e a dos ramos (revisar todos os ramos em 03/10 é mais novo que
   * "estudado em 07/09" no tópico) */
  if (melhor) {
    if (melhorRamo && String(melhorRamo.d || "") > String(melhor.d || "")) return { e: melhorRamo.e, d: melhorRamo.d || "" };
    return { e: melhor.e, d: melhor.d || "" };
  }
  if (ramosFeitos) return { e: "andamento", n: ramosFeitos };
  return null;
}
function matEstadoTexto(est) {
  if (!est) return "";
  const dia = (d) => d ? String(d).split("-").reverse().slice(0, 2).join("/") : "";
  if (est.e === "revisado") return t("mat_est_revisado", { d: dia(est.d) });
  if (est.e === "feito") return t("mat_est_feito", { d: dia(est.d) });
  if (est.e === "andamento") return t("mat_est_andamento", { n: est.n });
  return "";
}

/* (2) os tópicos dos editais (do edital filtrado, se houver) que não estão na estante */
function matTopicosSemMaterial() {
  if (typeof editais === "undefined" || !Array.isArray(editais) || typeof lerEdital !== "function") return [];
  const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const fe = norm(matFEdital), fd = norm(matFDisc);
  const tem = new Set(matListaCheia().map((x) => matChaveNormal(x.chave)));
  const vistos = new Set(), out = [];
  editais.forEach((e) => {
    let r = null;
    try { r = lerEdital(e.texto || ""); } catch (x) { return; }
    const cc = String(((r && r.cfg) || {}).concurso || e.nome || "").trim();
    if (fe && norm(cc).indexOf(fe) < 0) return;
    ((r && r.disciplinas) || []).forEach((d) => {
      if (fd && norm(d.nome).indexOf(fd) < 0) return;
      if (d.inativa) return;
      (d.topicos || []).forEach((tp) => {
        const chave = matChave(d.nome, tp.nome);
        const k = matChaveNormal(chave);
        if (tem.has(k) || vistos.has(k)) return;
        vistos.add(k);
        out.push({ chave, disciplina: d.nome, topico: tp.nome, concurso: cc, texto: "", cartoes: "", semMaterial: true });
      });
    });
  });
  return out;
}

let matVerSemMaterial = false;

/* (v18.48.0) os ramos de cada tópico, lidos dos editais (uma vez por desenho): chave comparável → ramos do primeiro
 * edital que tem o tópico com ramos */
let matRamosAbertos = {};
function matIndiceRamos() {
  const idx = new Map();
  if (typeof editais === "undefined" || !Array.isArray(editais) || typeof lerEdital !== "function") return idx;
  editais.forEach((e) => {
    let r = null;
    try { r = lerEdital(e.texto || ""); } catch (x) { return; }
    ((r && r.disciplinas) || []).forEach((d) => (d.topicos || []).forEach((tp) => {
      if (!tp.ramos || !tp.ramos.length) return;
      const k = matChaveNormal(matChave(d.nome, tp.nome));
      if (!idx.has(k)) idx.set(k, tp.ramos.map((rm) => ({ id: rm.id, nome: rm.nome, peso: rm.peso })));
    }));
  });
  return idx;
}
/* (v18.92.0) OS RAMOS DE UM TÓPICO, PARA O RESUMO: do plano do edital aberto (com a situação de cada ramo); se o edital
 * aberto não tem o tópico, de QUALQUER edital que o tenha — a mesma fonte da lista do Material e da Biblioteca. Antes o
 * resumo só olhava o edital aberto, e a Biblioteca mostrava ramos que o resumo não mostrava. */
function matRamosDaFonte(disciplina, topico) {
  let it = null;
  try { it = typeof edItemDoPlano === "function" ? edItemDoPlano(disciplina, topico) : null; } catch (e) { it = null; }
  if (it && it.ramos && it.ramos.length) return it.ramos;
  try { return matRamosDoTopico({ disciplina, topico }); } catch (e) { return []; }
}
/* depois de salvar os ramos de um tópico, o resumo aberto nele (e a ficha) passam a usá-los na hora */
function matRamosRecarregar(disciplina, topico) {
  const mesmo = (x) => x && matChaveNormal(matChave(x.disciplina || "", x.topico || "")) === matChaveNormal(matChave(disciplina || "", topico || ""));
  let feito = false;
  if (matAtual && mesmo(matAtual) && $("dlgMaterial") && $("dlgMaterial").open) {
    try { matSecaoSincronizar(); } catch (e) {}
    matAtual.ramos = matRamosDaFonte(disciplina, topico);
    try { matTrocarModo(matModo); } catch (e) {}
    feito = true;
  }
  if (typeof matFichaAtual !== "undefined" && matFichaAtual && mesmo(matFichaAtual) && $("dlgMatFicha") && $("dlgMatFicha").open) {
    matFichaOpc.ramos = matRamosDaFonte(disciplina, topico);
    try { matPintarFicha(); } catch (e) {}
    feito = true;
  }
  return feito;
}
function matRamosDoTopico(x, idx) {
  const base = (idx || matIndiceRamos()).get(matChaveNormal(matChave(x.disciplina, x.topico))) || [];
  if (!base.length) return [];
  /* estudado: alguma marca feito/revisado do ramo, em qualquer edital */
  const ch = matChaveNormal(matChave(x.disciplina, x.topico));
  const feitos = new Set();
  (typeof editais !== "undefined" && Array.isArray(editais) ? editais : []).forEach((e) => {
    Object.keys(e.progresso || {}).forEach((k) => {
      const v = e.progresso[k];
      const m = v && typeof v === "object" ? v.e : v;
      if (m !== "feito" && m !== "revisado" && m !== true) return;
      const p = String(k).split("›#");
      if (p.length > 1 && matChaveNormal(p[0]) === ch) feitos.add(p[1]);
    });
  });
  return base.map((r) => Object.assign({}, r, { estudado: feitos.has(r.id) }));
}

function matPintarSemMaterial(box) {
  /* só na visão "Tudo" e sem busca: numa aba de tipo, ou procurando, "o que falta" não é o que se está olhando */
  if (matFTipos.length || String(matFiltro || "").trim()) return;
  const lista = matTopicosSemMaterial();
  if (!lista.length) return;
  const cx = document.createElement("div");
  cx.className = "mat-sem-cx";
  const bt = document.createElement("button");
  bt.type = "button";
  bt.className = "mat-disc-cab mat-sem-cab";
  bt.id = "btnMatSemMaterial";
  bt.textContent = (matVerSemMaterial ? "▾ " : "▸ ") + t("mat_sem_mat_tit", { n: lista.length });
  bt.title = t("mat_sem_mat_tip");
  bt.onclick = () => { matVerSemMaterial = !matVerSemMaterial; matRender(); };
  cx.append(bt);
  if (matVerSemMaterial) {
    let discAtual = null;
    lista.forEach((x) => {
      if (x.disciplina !== discAtual) {
        discAtual = x.disciplina;
        const h = document.createElement("div");
        h.className = "mat-sub mat-sem-disc";
        h.textContent = x.disciplina;
        cx.append(h);
      }
      const li = document.createElement("div");
      li.className = "mat-item mat-sem-item";
      const nm = document.createElement("div");
      nm.className = "mat-nome mat-nome-link";
      nm.textContent = x.topico;
      nm.setAttribute("role", "button");
      nm.setAttribute("tabindex", "0");
      nm.title = t("mat_sem_mat_abrir");
      nm.onclick = () => matAbrirFicha(x);
      const esq = document.createElement("div");
      esq.className = "mat-item-txt";
      esq.append(nm);
      const est = matEstadoTexto(matEstadoEstudo(x));
      if (est) { const s = document.createElement("div"); s.className = "mat-sub"; s.textContent = est; esq.append(s); }
      const b = document.createElement("button");
      b.type = "button";
      b.className = "mat-slot mat-sem-criar";
      b.textContent = t("mat_sem_mat_criar");
      b.title = t("mat_sem_mat_abrir");
      b.onclick = () => matAbrirFicha(x);
      li.append(esq, b);
      cx.append(li);
    });
  }
  box.append(cx);
}

/* =====================================================================
 * (19.38.0) BIBLIOTECA DE RESUMOS
 *
 * Os resumos só se achavam pela estante, tópico a tópico. Aqui ficam todos, como a biblioteca de julgados e a de
 * cartões: procurar no tópico E no texto (com o trecho achado à vista), filtrar por edital e disciplina, ver os que
 * têm dúvida marcada ou são curtos, ordenar. Tocar abre o resumo para ler. Tela cheia lembrada, como a de julgados.
 * ===================================================================== */
const RES_BIB_CH_CHEIA = "eac_res_bib_cheia";
let resBib = { busca: "", edital: "", disc: "", sit: "", ordem: "topico" };
function resBibCheiaPreferida() { try { return localStorage.getItem(RES_BIB_CH_CHEIA) !== "0"; } catch (e) { return true; } }
function resBibCheiaTrocar(sim, lembrar) {
  const dlg = $("dlgResBib");
  if (!dlg) return false;
  const quer = sim === undefined ? !dlg.classList.contains("res-bib-cheia") : !!sim;
  dlg.classList.toggle("res-bib-cheia", quer);
  const b = $("btnResBibCheia");
  if (b) { b.textContent = t(quer ? "dom_cheia_sair" : "dom_cheia"); if (b.setAttribute) b.setAttribute("aria-pressed", String(quer)); }
  if (quer) { if (typeof telaCheiaPedir === "function") telaCheiaPedir("resbib", () => { if (dlg.classList.contains("res-bib-cheia")) resBibCheiaTrocar(false, false); }); }
  else if (typeof telaCheiaSair === "function") telaCheiaSair("resbib");
  if (lembrar) { try { localStorage.setItem(RES_BIB_CH_CHEIA, quer ? "1" : "0"); } catch (e) {} }
  return quer;
}

/* só o que tem RESUMO escrito (a estante também mostra tópicos só com cartões ou julgados) */
function resBibTodos() {
  return matLista().filter((x) => String(x.texto || "").trim());
}
const RES_BIB_CURTO = 120;          /* palavras: abaixo disso o resumo provavelmente ainda é um esboço */
function resBibPalavras(x) { return (String(x.texto || "").match(/\S+/g) || []).length; }

function resBibAbrir(opc) {
  if (!$("dlgResBib")) return false;
  const o = opc || {};
  /* entra com o filtro que estava no Material de estudo: quem filtrou por um edital quer ver os resumos dele */
  resBib = { busca: o.busca || "", edital: o.edital !== undefined ? o.edital : (typeof matFEdital === "string" ? matFEdital : ""),
    disc: o.disc !== undefined ? o.disc : (typeof matFDisc === "string" ? matFDisc : ""), sit: "", ordem: resBib.ordem || "topico" };
  resBibCheiaTrocar(resBibCheiaPreferida(), false);
  $("resBibBusca").value = resBib.busca;
  $("resBibSit").value = resBib.sit;
  $("resBibOrdem").value = resBib.ordem;
  resBibPintar();
  abrirModal("dlgResBib");
  try { reg("MATERIAL", "biblioteca de resumos aberta", resBibTodos().length + " resumos"); } catch (e) {}
  return true;
}

function resBibPintar() {
  if (!$("dlgResBib")) return;
  const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const todos = resBibTodos();
  /* os selects só com o que existe, com quantos */
  const opcoes = (sel, campo, valor, rotTodos) => {
    if (!sel) return;
    const cont = {};
    todos.forEach((x) => { const v = String(x[campo] || "").trim(); if (v) cont[v] = (cont[v] || 0) + 1; });
    sel.innerHTML = "";
    const o0 = document.createElement("option"); o0.value = ""; o0.textContent = t(rotTodos); sel.append(o0);
    Object.keys(cont).sort((a, b) => a.localeCompare(b)).forEach((v) => {
      const o = document.createElement("option"); o.value = v; o.textContent = v + " (" + cont[v] + ")"; sel.append(o);
    });
    /* o filtro herdado do Material pode ser só um pedaço do nome: casa com a primeira opção que o contém */
    const alvo = norm(valor);
    const achada = alvo ? Object.keys(cont).filter((v) => norm(v) === alvo)[0] || Object.keys(cont).filter((v) => norm(v).indexOf(alvo) >= 0)[0] : "";
    sel.value = achada || "";
    return sel.value;
  };
  resBib.edital = opcoes($("resBibEdital"), "concurso", resBib.edital, "res_bib_edital_todos") || "";
  resBib.disc = opcoes($("resBibDisc"), "disciplina", resBib.disc, "res_bib_disc_todas") || "";
  const duvidasDe = {};
  try { matDuvidas().forEach((d) => { duvidasDe[d.chave] = (duvidasDe[d.chave] || 0) + 1; }); } catch (e) {}
  const f = norm(resBib.busca);
  const lista = todos.filter((x) => {
    if (resBib.edital && String(x.concurso || "").trim() !== resBib.edital) return false;
    if (resBib.disc && String(x.disciplina || "").trim() !== resBib.disc) return false;
    if (resBib.sit === "duvidas" && !duvidasDe[x.chave]) return false;
    if (resBib.sit === "curtos" && resBibPalavras(x) >= RES_BIB_CURTO) return false;
    if (f && norm(x.topico + " " + x.disciplina + " " + (x.concurso || "") + " " + x.texto).indexOf(f) < 0) return false;
    return true;
  });
  const ordem = {
    topico: (a, b) => String(a.disciplina || "").localeCompare(String(b.disciplina || "")) || String(a.topico || "").localeCompare(String(b.topico || "")),
    recente: (a, b) => String(b.tocado || "").localeCompare(String(a.tocado || "")),
    tamanho: (a, b) => resBibPalavras(b) - resBibPalavras(a),
  }[resBib.ordem] || (() => 0);
  lista.sort(ordem);
  const discs = new Set(lista.map((x) => x.disciplina || ""));
  $("resBibConta").textContent = t("res_bib_conta", { n: lista.length, d: discs.size, t: todos.length });
  const cx = $("resBibLista");
  cx.innerHTML = "";
  if (!lista.length) {
    const v = document.createElement("p");
    v.className = "nota";
    v.textContent = t(todos.length ? "res_bib_nada" : "res_bib_vazia");
    cx.append(v);
    return;
  }
  let grupo = null;
  lista.forEach((x) => {
    /* agrupado pela disciplina só na ordem por tópico — nas outras ordens o grupo partiria a sequência */
    if (resBib.ordem === "topico" && grupo !== (x.disciplina || "")) {
      grupo = x.disciplina || "";
      const g = document.createElement("div");
      g.className = "jur-bib-grupo";
      g.textContent = grupo || "—";
      cx.append(g);
    }
    const b = document.createElement("button");
    b.type = "button";
    b.className = "res-bib-item";
    const tt = document.createElement("div");
    tt.className = "res-bib-top";
    tt.textContent = "📄 " + (x.topico || "—");
    const meta = document.createElement("div");
    meta.className = "res-bib-meta";
    const partes = [];
    if (resBib.ordem !== "topico" && x.disciplina) partes.push(x.disciplina);
    if (x.concurso) partes.push(x.concurso);
    partes.push(t("res_bib_palavras", { n: resBibPalavras(x) }));
    if (x.tocado) { try { partes.push(t("res_bib_tocado", { d: new Date(x.tocado).toLocaleDateString() })); } catch (e) {} }
    meta.textContent = partes.join(" · ");
    if (duvidasDe[x.chave]) {
      const dv = document.createElement("span");
      dv.className = "res-bib-duv";
      dv.textContent = " · " + t("res_bib_duvidas", { n: duvidasDe[x.chave] });
      meta.append(dv);
    }
    b.append(tt, meta);
    /* o trecho onde a busca achou a palavra no TEXTO (no tópico, o título já mostra) */
    if (f) {
      const txt = String(x.texto || "").replace(/\s+/g, " ");
      const i = norm(txt).indexOf(f);
      if (i >= 0 && norm(x.topico).indexOf(f) < 0) {
        const tr = document.createElement("div");
        tr.className = "res-bib-trecho";
        const ini = Math.max(0, i - 60), fim = Math.min(txt.length, i + f.length + 80);
        tr.append(document.createTextNode((ini ? "…" : "") + txt.slice(ini, i)));
        const m = document.createElement("mark");
        m.textContent = txt.slice(i, i + f.length);
        tr.append(m, document.createTextNode(txt.slice(i + f.length, fim) + (fim < txt.length ? "…" : "")));
        b.append(tr);
      }
    }
    b.title = t("res_bib_abrir_aj");
    b.onclick = () => {
      try { $("dlgResBib").close(); } catch (e) {}
      matAbrirEditor({ disciplina: x.disciplina, nome: x.topico, chave: x.chave }, "ler");
    };
    cx.append(b);
  });
}

function resBibLigar() {
  if (!$("dlgResBib")) return;
  const fechar = () => { try { $("dlgResBib").close(); } catch (e) {} };
  if ($("btnResBibX")) $("btnResBibX").onclick = fechar;
  if ($("btnResBibFechar")) $("btnResBibFechar").onclick = fechar;
  if ($("btnResBibCheia")) $("btnResBibCheia").onclick = () => resBibCheiaTrocar(undefined, true);
  if ($("resBibBusca")) $("resBibBusca").addEventListener("input", () => { resBib.busca = $("resBibBusca").value; resBibPintar(); });
  [["resBibEdital", "edital"], ["resBibDisc", "disc"], ["resBibSit", "sit"], ["resBibOrdem", "ordem"]].forEach(([id, campo]) => {
    if ($(id)) $(id).addEventListener("change", () => { resBib[campo] = $(id).value; resBibPintar(); });
  });
  $("dlgResBib").addEventListener("close", () => {
    $("dlgResBib").classList.remove("res-bib-cheia");
    if (typeof telaCheiaSair === "function") telaCheiaSair("resbib");
  });
}
