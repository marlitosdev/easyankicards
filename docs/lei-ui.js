/* =====================================================================
 * A TELA DA LEI SECA
 *
 * A anterior era uma caixa de texto e dois botões. Esta parte de outra
 * pergunta: o que muda quando o app SABE que aquilo é uma lei?
 *
 *   · sabe onde você parou, e diz em artigo ("parei no art. 35"), não em
 *     posição de rolagem — que morre ao mudar a fonte ou o aparelho;
 *   · sabe de onde o texto veio e de quando é, porque lei muda e estudar
 *     redação revogada é pior que não estudar;
 *   · sabe partir a leitura em capítulos, porque 115 artigos não são uma
 *     sessão de estudo;
 *   · sabe esconder o texto e mostrar só a ementa, que é como se confere
 *     se a lei foi realmente aprendida;
 *   · sabe qual artigo mais aparece nas SUAS questões, e quantas você
 *     errou nele.
 *
 * O texto mora na biblioteca (lei-seca.js). Aqui só existe tela.
 * ===================================================================== */

let leiAtual = null;        /* {disciplina, topico, chave} */
let leiIdAtual = "";        /* qual lei da biblioteca está aberta */
let leiModo = "ler";        /* ler | editar | recitar */
let leiSujo = false;
let leiFonte = 15;
let leiRecitados = {};      /* artigos já revelados no modo recitar */
let leiBlocoAberto = "";
let leiCheia = false;       /* leitura ocupando a janela inteira */

function leiModoAtual() { return leiModo; }

/* ---------------------------------------------------------------------
 * REGISTRO PRÓPRIO
 *
 * O registro dos resumos já existe e mistura tudo o que acontece no
 * material. Quando algo falha DENTRO da lei — uma marca que não pegou,
 * um artigo que o leitor não reconheceu, um cartão que não entrou — é
 * preciso garimpar entre centenas de linhas de outra coisa.
 *
 * Aqui fica só o que aconteceu na lei, com a lei e o artigo em cada
 * linha, e com os erros separados. Dois filtros, porque são as duas
 * perguntas que se faz: "o que eu fiz hoje?" e "o que deu errado?".
 * ------------------------------------------------------------------ */

const LEI_LOG_CHAVE = "eac_lei_log";
const LEI_LOG_MAX = 300;
let leiLog = [];
let leiLogSoHoje = true;    /* começa em HOJE: é o caso comum */
let leiLogSoErros = false;

function leiLogCarregar() {
  try { leiLog = JSON.parse(localStorage.getItem(LEI_LOG_CHAVE) || "[]"); }
  catch (e) { leiLog = []; }
  if (!Array.isArray(leiLog)) leiLog = [];
}

function leiReg(tipo, oque, detalhe) {
  /* (19.212.0) NO ASSISTENTE "INCLUIR LEI" (passos 1 a 4), a lei do registro é a que está sendo incluída: o rótulo
   * mostrava a última lei aberta no leitor ("incluir lei: lei principal lida de …pdf" com a Lei 8.987 ao lado) */
  const nova = typeof leiNovaCtx !== "undefined" && leiNovaCtx && !leiNovaCtx.faixa ? leiNovaCtx : null;
  const l = !nova && leiIdAtual ? leiDe(leiIdAtual) : null;
  leiLog.push({
    q: new Date().toISOString(),
    t: String(tipo || ""),
    o: String(oque || ""),
    d: String(detalhe == null ? "" : detalhe).slice(0, 240),
    lei: nova ? "lei nova: " + (nova.nome || nova.origem || "sem nome ainda") : ((l && l.nome) || ""),
    top: nova ? "" : ((leiAtual && leiAtual.topico) || ""),
    modo: leiModo,
  });
  while (leiLog.length > LEI_LOG_MAX) leiLog.shift();
  try { localStorage.setItem(LEI_LOG_CHAVE, JSON.stringify(leiLog)); } catch (e) {}
  /* (v18.66.0) e no registro do fluxo de inclusão em andamento, sem o corte de 240 caracteres */
  try { leiFluxoLinha(tipo, oque, detalhe); } catch (e) {}
  /* continua indo para o registro do material também: quem procura por
   * lá não pode deixar de encontrar */
  try { matReg("lei", oque, detalhe); } catch (e) {}
}

/* TODO BOTÃO DA LEI PASSA POR AQUI.
 * Mesma razão do matBotao: erro dentro de um handler morre no console
 * do navegador, que ninguém abre, e o registro fica mudo justamente no
 * evento que interessa. Envolvendo, a falha vira uma linha com o NOME
 * do botão — que é o que a pessoa consegue relatar. */
/* =====================================================================
 * A LIGAÇÃO DE UM BOTÃO PRECISA FALHAR NA HORA DE LIGAR
 *
 * O DEFEITO REAL, achado no registro do usuário: sete botões desta tela
 * — todos os "fechar" das gavetas — estavam ligados com DOIS argumentos
 * numa função de três: liga("btnLeiProcFechar", () => ...). A arrow
 * caiu no lugar do NOME, "acao" ficou undefined, e o clique produzia
 * "Cannot read properties of undefined (reading 'apply')".
 *
 * O sintoma era o pior possível: o botão existia, respondia ao toque,
 * não fazia nada, e o log dizia
 *
 *   falha em () => $("dlgLeiProc").close() — reading 'apply'
 *
 * ou seja, imprimia o CÓDIGO no lugar do nome, porque o código estava
 * mesmo na variável do nome. Quem lê isso procura um erro dentro do
 * close(), que está perfeito.
 *
 * DUAS DEFESAS, e as duas importam:
 *
 * 1. ACEITAR A FORMA DE DOIS ARGUMENTOS. Um botão nunca deve ficar
 *    morto por causa da ordem dos parâmetros. Sem nome, ele é deduzido
 *    do id — pior que um nome escrito à mão, e infinitamente melhor que
 *    não funcionar.
 * 2. RECUSAR NA LIGAÇÃO O QUE NÃO É FUNÇÃO. Se ainda assim vier lixo no
 *    lugar da ação, isso é anotado AGORA, no arranque, e não daqui a
 *    três dias quando alguém tocar no botão. Erro que espera o clique é
 *    erro que chega junto com a frustração.
 * ===================================================================== */
function leiBotao(id, nome, acao) {
  /* liga(id, fn) — a arrow veio no lugar do nome */
  if (typeof nome === "function" && acao === undefined) {
    acao = nome;
    nome = String(id || "").replace(/^btnLei/, "").replace(/([a-z])([A-Z])/g, "$1 $2")
      .toLowerCase() || String(id || "");
  }
  const b = $(id);
  if (!b) return;
  if (typeof acao !== "function") {
    /* NÃO liga nada: um onclick que estoura é pior que um botão inerte,
     * porque o alerta de erro cobre a tela em cima de um gesto simples */
    try { leiReg("erro", "botão sem ação: " + id,
                 "ligado com " + (typeof acao) + " no lugar da função"); }
    catch (e) {}
    return;
  }
  b.onclick = function () {
    try {
      const r = acao.apply(this, arguments);
      if (r && typeof r.catch === "function") {
        r.catch((e) => leiReg("erro", "falha em " + nome,
          (e && e.message) || String(e)));
      }
      return r;
    } catch (e) {
      leiReg("erro", "falha em " + nome, (e && e.message) || String(e));
      try { uiAlert(t("lei_erro_botao", { b: nome })); } catch (x) {}
    }
  };
}

function leiLogDiaLocal(d) {
  const x = d instanceof Date ? d : new Date(d);
  if (isNaN(x.getTime())) return "";
  return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0")
    + "-" + String(x.getDate()).padStart(2, "0");
}

function leiLogHojeISO() { return leiLogDiaLocal(new Date()); }

/* O DIA É O DIA DA PESSOA, NÃO O DE GREENWICH.
 * O carimbo é gravado em ISO (UTC); "hoje" é o dia do relógio dela. No
 * Brasil, a partir das 21h os dois divergem — e o filtro de hoje,
 * comparando as duas coisas como texto, mostrava ZERO linhas justamente
 * no horário em que mais se estuda. O registro parecia não registrar. */
function leiLogFiltrado() {
  const hoje = leiLogHojeISO();
  return leiLog.filter((x) => {
    if (leiLogSoErros && x.t !== "erro") return false;
    if (leiLogSoHoje && leiLogDiaLocal(x.q) !== hoje) return false;
    return true;
  });
}

function leiLogTexto() {
  const lista = leiLogFiltrado();
  if (!lista.length) return t("lei_log_vazio");
  return lista.map((x) => {
    const d = new Date(x.q);
    const h = isNaN(d.getTime()) ? "--:--:--" : d.toTimeString().slice(0, 8);
    const dia = leiLogDiaLocal(x.q);
    return (leiLogSoHoje ? h : dia + " " + h)
      + "  [" + (x.t || "?") + "] " + (x.o || "")
      + (x.d ? "  — " + x.d : "")
      + (x.lei ? "  (" + x.lei + (x.top ? " · " + x.top : "") + ")" : "");
  }).join("\n");
}

/* RELATÓRIO DE LEIS E VÍNCULOS — para relatar erro de vinculação sem mandar o backup inteiro. Por lei: id, campos
 * guardados × identidade lida do TEXTO (divergência é a pista de nome trocado), tamanho, artigos, se altera outra lei, o
 * começo do texto e os tópicos a que está ligada (com a marca de "preferida" ou "usada por ser a primeira"). Depois, os
 * tópicos com mais de uma lei e qual delas o app abre. Com opc.comTexto, o texto de cada lei vai junto. */
function leiRelatorioVinculos(opc) {
  const comTexto = !!(opc && opc.comTexto);
  const leis = typeof leisLista === "function" ? leisLista() : [];
  const dig = (v) => String(v || "").replace(/\D/g, "").replace(/^0+/, "");
  const resumos = (typeof matResumos !== "undefined" && matResumos) || {};
  const nomeDe = (chave) => {
    const r = resumos[chave];
    if (r && r.topico) return { disciplina: r.disciplina || "", topico: r.topico, concurso: r.concurso || "" };
    const p = String(chave).split("›");
    return { disciplina: p[0] || "", topico: p.slice(1).join("›") || p[0] || "", concurso: "" };
  };
  const preferida = (chave) => {
    const alvo = leisChaveComparavel(chave);
    const k = Object.keys(resumos).find((x) => leisChaveComparavel(x) === alvo && resumos[x] && resumos[x].leiId);
    return k ? resumos[k].leiId : "";
  };
  const L = [];
  L.push("LEIS E VÍNCULOS · EasyAnkiCards " + (typeof VERSAO !== "undefined" ? VERSAO : "?") + " · " + leiQuandoLocal(new Date()).slice(0, 16) + " (" + leiFusoTxt() + ")");
  L.push(leis.length + " lei(s) na biblioteca");
  const chaves = [];
  leis.forEach((l, i) => {
    let x = null, arts = "?", alt = "?";
    const tx = String(l.texto || "");
    try { x = tx ? leiIdentificar(tx) : null; } catch (e) {}
    try { arts = tx ? leiArtigos(tx).length : 0; } catch (e) {}
    try { alt = tx ? (leiEhAlteradora(tx) ? "sim" : "não") : "—"; } catch (e) {}
    const guardada = [l.especie, l.numero, l.ano].filter(Boolean).join(" ");
    const lida = x ? [x.especie, x.numero, x.ano].filter(Boolean).join(" ") : "(o texto não tem cabeçalho reconhecível)";
    /* só é divergência quando o campo guardado EXISTE e discorda (campo vazio é falta de dado, não conflito) */
    const diverge = !!leiIdentidadeDivergente(l);
    L.push("");
    L.push("[" + (i + 1) + "] " + (l.nome || "(sem nome)"));
    L.push("    id: " + l.id);
    L.push("    campos guardados: " + (guardada || "—") + " · identidade lida do texto: " + lida + (diverge ? "  ⚠ DIVERGE" : ""));
    L.push("    " + tx.length + " caracteres · " + arts + " artigo(s) próprios · altera outra lei: " + alt);
    L.push("    começo do texto: " + tx.slice(0, 160).replace(/\s+/g, " ").trim());
    const tops = l.topicos || [];
    L.push("    ligada a " + tops.length + " tópico(s):");
    tops.forEach((c) => {
      if (chaves.indexOf(c) < 0) chaves.push(c);
      const n = nomeDe(c);
      const abre = (typeof leiDoTopicoAtual === "function" ? leiDoTopicoAtual(c) : null);
      const pref = preferida(c);
      const marca = pref === l.id ? "preferida do tópico" : (pref ? "há outra preferida" : (abre && abre.id === l.id ? "sem preferida: usada por ser a 1ª ligada" : "sem preferida"));
      let bate = null;
      try { bate = typeof ramLeiCombina === "function" ? ramLeiCombina(n.topico, l) : null; } catch (e) {}
      L.push("      - " + (n.disciplina ? n.disciplina + " › " : "") + n.topico + (n.concurso ? " [" + n.concurso + "]" : "") + " · " + marca
        + (bate === false ? " · ⚠ NÃO BATE com o nome do tópico" : ""));
    });
  });
  const multi = chaves.filter((c) => (typeof leisDoTopico === "function" ? leisDoTopico(c) : []).length > 1);
  L.push("");
  L.push("TÓPICOS COM MAIS DE UMA LEI (" + multi.length + "):");
  multi.forEach((c) => {
    const n = nomeDe(c), pref = preferida(c);
    const abre = leiDoTopicoAtual(c);
    L.push("  - " + (n.disciplina ? n.disciplina + " › " : "") + n.topico + " · o app abre: " + (abre ? abre.nome : "—")
      + " · preferida guardada: " + (pref ? ((leiDe(pref) || {}).nome || pref) : "nenhuma (vale a 1ª ligada, em ordem alfabética)"));
    leisDoTopico(c).forEach((l) => L.push("      · " + l.nome));
  });
  L.push("");
  L.push("LEIS QUE ALTERAM OUTRAS (alvo → lei da biblioteca que o app consultaria):");
  let algumaAlteradora = false;
  leis.forEach((l) => {
    let al = [];
    try { al = leiAlteracoesDe(l, leis); } catch (e) {}
    al.forEach((p) => {
      algumaAlteradora = true;
      L.push("  - " + (l.nome || l.id) + " altera " + p.curto + ": " + p.artigos + " artigo(s) citado(s) · "
        + (p.candidata ? "consultaria «" + p.candidata.nome + "» (" + p.candidata.confianca + "; " + p.candidata.motivo + ") · achou " + p.achados + " artigo(s), " + p.comLacuna + " com trecho omitido, " + p.jaTrazem + " já constam na lei consultada"
          : "⚠ " + p.curto + " NÃO está na biblioteca"));
    });
  });
  if (!algumaAlteradora) L.push("  (nenhuma)");
  if (comTexto) {
    leis.forEach((l, i) => {
      L.push("");
      L.push("==== TEXTO [" + (i + 1) + "] " + (l.nome || "") + " ====");
      L.push(String(l.texto || ""));
    });
  }
  return L.join("\n");
}

/* a tela: lista o que vai mudar, pergunta, corrige, e deixa desfazer. `confirmar` existe para o teste. */
function leiIdentBotoes() {
  const b = $("btnLeiLogIdentDesfazer");
  if (b) b.hidden = !leiIdentidadesRecibo().length;
}
async function leiIdentidadeTela(confirmar) {
  const fmt = (x) => [x.especie, x.numero, x.ano].filter(Boolean).join(" ") || "—";
  const lista = leiIdentidadesDivergentes();
  if (!lista.length) { if ($("leiLogTexto")) $("leiLogTexto").value = t("lei_ident_nenhuma"); return []; }
  const linhas = lista.map((x) => "• " + x.nome + ": " + fmt(x.de) + " → " + fmt(x.para)).join("\n");
  const conf = confirmar || uiConfirm;
  if (!(await conf(t("lei_ident_conf", { n: lista.length, l: linhas })))) return [];
  const r = leiCorrigirIdentidades();
  try { leiReg("lei", "identificação das leis corrigida", r.length + " lei(s)"); } catch (e) {}
  if ($("leiLogTexto")) $("leiLogTexto").value = t("lei_ident_ok", { n: r.length, l: linhas });
  leiIdentBotoes();
  return r;
}
function leiIdentidadeDesfazerTela() {
  const n = leiIdentidadesDesfazer();
  try { leiReg("lei", "identificação das leis desfeita", n + " lei(s)"); } catch (e) {}
  if ($("leiLogTexto")) $("leiLogTexto").value = t("lei_ident_desfeita", { n });
  leiIdentBotoes();
  return n;
}

function leiLogPintar() {
  if (!$("leiLogTexto")) return;
  $("leiLogTexto").value = leiLogTexto();
  const erros = leiLog.filter((x) => x.t === "erro").length;
  const hoje = leiLog.filter((x) =>
    leiLogDiaLocal(x.q) === leiLogHojeISO()).length;
  /* O RESUMO DIZ O QUE O FILTRO ESTÁ ESCONDENDO.
   * Sem isto, "0 linhas" com o filtro de hoje ligado parece registro
   * vazio — e a pessoa conclui que o app não registra nada. */
  $("leiLogResumo").textContent = t("lei_log_resumo", {
    v: leiLogFiltrado().length, tot: leiLog.length, hoje, erros,
  });
  const bh = $("btnLeiLogHoje");
  if (bh && bh.classList) bh.classList.toggle("btn-min-ok", leiLogSoHoje);
  const be = $("btnLeiLogErros");
  if (be && be.classList) be.classList.toggle("btn-min-ok", leiLogSoErros);
  /* erro é o único estado que merece cor: é o que se procura */
  if (be && be.classList) be.classList.toggle("btn-min-perigo", erros > 0);
}

function leiLogAbrir() {
  leiLogPintar();
  leiIdentBotoes();
  abrirModal("dlgLeiLog");
}

/* ---------------------------------------------------------------------
 * QUAL LEI ESTÁ ABERTA
 * ------------------------------------------------------------------ */

/* A lei preferida do tópico é a que ele apontou; na falta, a primeira
 * ligada a ele. O ponteiro fica no tópico, o texto fica na lei — é o
 * contrário de antes, e é o que impede cinco cópias da 4.320. */
function leiDoTopicoAtual(chave) {
  if (!chave && leiAtual && !leiAtual.chave && leiIdAtual) return leiDe(leiIdAtual);
  const r = (typeof matResumos !== "undefined" && matResumos[chave]) || {};
  if (r.leiId && leiDe(r.leiId)) return leiDe(r.leiId);
  const lista = leisDoTopico(chave);
  /* SEM PREFERIDA GUARDADA, a lei que BATE com o nome do tópico ("Emenda Constitucional nº 132/2023") vence a ordem
   * alfabética: com a Constituição e a emenda ligadas ao mesmo tópico, "CONSTITUIÇÃO…" vinha primeiro e era ela que abria
   * (e alimentava o índice dos ramos). Nome sem número de norma: nada a comparar, vale a primeira, como sempre. */
  if (lista.length > 1 && typeof ramLeiCombina === "function") {
    const nome = String(chave || "").split("›").slice(1).join("›");
    const boa = nome ? lista.find((l) => ramLeiCombina(nome, l) === true) : null;
    if (boa) return boa;
  }
  return lista[0] || null;
}

function leiTem(chave) {
  const r = (typeof matResumos !== "undefined" && matResumos[chave]) || null;
  /* o campo antigo continua valendo enquanto não for migrado: quem tem
   * lei colada na versão anterior não pode ver o botão apagar */
  if (r && String(r.leiTexto || "").trim()) return true;
  const l = leiDoTopicoAtual(chave);
  return !!(l && String(l.texto || "").trim());
}

/* PONTES PARA O RESTO DO APP.
 * As marcas, as dúvidas e o "abrir onde está" perguntam pelo texto da
 * lei de um tópico. Antes iam direto ao registro; agora passam por aqui,
 * que sabe se a lei está na biblioteca ou ainda no campo antigo. */
function leiTextoDoTopico(chave) {
  if (leiAtual && leiAtual.chave === chave
      && $("dlgLeiSeca") && $("dlgLeiSeca").open && $("leiTexto")) {
    return String($("leiTexto").value || "");
  }
  const l = leiDoTopicoAtual(chave);
  if (l) return String(l.texto || "");
  const r = (typeof matResumos !== "undefined" && matResumos[chave]) || {};
  return String(r.leiTexto || "");
}

function leiAplicarNoTopico(chave, novo) {
  const l = leiDoTopicoAtual(chave);
  if (l) leiGuardar({ id: l.id, texto: novo });
  else if (typeof matResumos !== "undefined" && matResumos[chave]) {
    matResumos[chave].leiTexto = novo;
    matSalvar();
  }
  if (leiAtual && leiAtual.chave === chave
      && $("dlgLeiSeca") && $("dlgLeiSeca").open && $("leiTexto")) {
    $("leiTexto").value = novo;
    leiSujo = false;
    leiPintar();
  }
  return true;
}

/* ---------------------------------------------------------------------
 * ABRIR
 * ------------------------------------------------------------------ */

/* AVISO: a lei aberta não bate com o nome do tópico (o tópico cita "EC 132/2023" e a lei é a Constituição). Só avisa — a
 * escolha é da pessoa ("usar uma lei já guardada" troca; o editor de ramos também deixa fixar). */
function leiAvisoNomePintar() {
  const el = $("leiAvisoNome");
  if (!el) return false;
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  const nome = leiAtual && leiAtual.topico;
  const ruim = !!(l && nome && typeof ramLeiCombina === "function" && ramLeiCombina(nome, l) === false);
  el.hidden = !ruim;
  el.textContent = ruim ? t("lei_aviso_nome", { t: nome, l: l.nome }) : "";
  return ruim;
}

function leiAbrir(disciplina, topico, id, opc) {
  /* (19.212.0) com a biblioteca aberta (por baixo ou por cima do leitor), ela dá lugar ao leitor e volta quando ele
   * fechar — vale para todo caminho que abre uma lei: os botões da biblioteca, as leis do edital, o destaque do tópico */
  try { if ($("dlgLeiBib") && $("dlgLeiBib").open && typeof leiBibTrocar === "function") leiBibTrocar(); } catch (e) {}
  try { if (typeof matLembrarRecente === "function" && disciplina && topico) matLembrarRecente("lei", disciplina, topico); } catch (e) {}
  /* abrir outra lei descarta o desenho em andamento da anterior */
  leiPinturaCancelar();
  /* SEM TÓPICO (aberta pela Biblioteca), a chave é vazia — e tudo o que
   * depende de um tópico (registrar leitura, cartões, a fila) sabe disso */
  leiAtual = { disciplina, topico, chave: (disciplina || topico) ? matChave(disciplina, topico) : "" };
  /* migra na primeira abertura: quem tinha lei colada no campo antigo
   * encontra a mesma lei aqui, sem precisar refazer nada */
  try { leisMigrarDe(typeof matResumos !== "undefined" ? matResumos : {}); }
  catch (e) {}

  let l = id ? leiDe(id) : (opc && opc.nova ? null : leiDoTopicoAtual(leiAtual.chave));
  /* "capítulo lido" agora se guarda pelo id do bloco: traduz o que já estava gravado por nome */
  try { if (l && leisMigrarBlocosDe(l.id)) l = leiDe(l.id) || l; } catch (e) {}
  leiIdAtual = l ? l.id : "";
  leiRecitados = {};
  leiBlocoAberto = "";
  leiGavetaFechar();
  leiFlutLimpar();
  leiFilaAberta = false;
  leiSujo = false;
  /* (19.183.0) o aviso do grifo ("✓ grifo salvo") é da lei que estava aberta: não atravessa para a próxima */
  if ($("leiEstado")) $("leiEstado").textContent = "";

  $("leiTexto").value = l ? String(l.texto || "") : "";
  /* UMA PINTURA SÓ. Antes o modo era trocado aqui (o que já pintava a
   * leitura inteira) e leiPintar() pintava tudo de novo logo em seguida.
   * Com lei para ler, só se ajusta o modo — quem pinta é leiPintar, uma
   * vez; e se a lei for grande, ele pinta em pedaços, com o diálogo já
   * aberto (leiAdiarPintura). */
  if (l && String(l.texto || "").trim()) {
    leiModo = "ler";
    leiAdiarPintura = true;
  } else {
    leiTrocarModo("editar");
  }
  try { leiPintar(); } finally { leiAdiarPintura = false; }
  leiAvisoNomePintar();
  abrirModal("dlgLeiSeca");
  /* só agora há layout: o botão flutuante do marcador mede a posição dos artigos */
  leiFlutAtualizar();
  /* RETOMAR: a lei abre já no marcador. Quem chega por uma citação ou por uma questão passa
   * semRetomar: o artigo citado (ou o topo) manda, o marcador não. */
  if (!(opc && opc.semRetomar)) leiRetomar();
  try { leiReg("lei", "lei seca aberta", topico + " · "
      + (l ? l.nome + " · " + leiArtigos(l.texto).length + " artigos"
           : "nenhuma lei ligada ainda"));
  } catch (e) {}
  /* (19.182.0) sem lei, mas a biblioteca tem a lei que o tópico cita pelo número: a faixa "ligar e ler" e o AVISO no registro */
  leiSugVinculoPintar(disciplina, topico, l);
}
function leiSugVinculoPintar(disciplina, topico, l) {
  const el = $("leiSugVinculo");
  if (!el) return [];
  el.innerHTML = "";
  let sug = [];
  try { sug = !l && topico && typeof lvSugestoesDoTopico === "function" ? lvSugestoesDoTopico(disciplina, topico) : []; } catch (e) { sug = []; }
  el.hidden = !sug.length;
  if (!sug.length) return sug;
  const tx = document.createElement("span");
  tx.textContent = t(sug.length > 1 ? "lv_faixa_n" : "lv_faixa", { l: sug[0].lei.nome, n: sug.length, r: sug[0].rotulo }) + " ";
  el.append(tx);
  sug.slice(0, 3).forEach((o, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "btn-min btn-min-ok"; b.id = "btnLeiSugLigar_" + i;
    b.textContent = t("lv_ligar_ler", { l: o.lei.nome });
    b.onclick = () => lvLigarEAbrir(disciplina, topico, o.lei.id, "lei seca vazia");
    el.append(b);
  });
  try { reg("LEI", "lei seca aberta sem lei, mas a biblioteca tem lei sem vínculo que o tópico cita", topico + " · " + sug.map((o) => o.lei.nome).join(", ")); } catch (e) {}
  return sug;
}

/* =====================================================================
 * A ÚNICA PORTA PARA "ABRIR A LEI NUM ARTIGO"
 *
 * Todo caminho novo — o link de citação dentro do comentário, o popover
 * do ⚖ quando o tópico tem duas leis, o "ir ao artigo" vindo de fora —
 * entra por aqui, e não por leiAbrir + leiIrArtigo soltos.
 *
 * A ORDEM NÃO É DETALHE. leiIrArtigo procura "#leiArt_N", e esse
 * elemento só existe depois que leiPintar desenhou o modo LER. Chamado
 * antes, ele devolve false e não rola nada — e um botão que às vezes
 * não faz nada ensina a não confiar nos outros. leiAbrir já pinta;
 * garantir "ler" aqui torna isto independente da decisão dele, que
 * escolhe "editar" quando a lei ainda está vazia.
 *
 * DEVOLVE SE ACHOU. O comentário pode citar o art. 195 numa lei que só
 * foi colada até o 40 — nesse caso a lei abre (o que é útil) mas quem
 * chamou precisa saber que o salto não aconteceu, para dizer isso em vez
 * de deixar a pessoa procurando na tela.
 * ===================================================================== */
function leiAbrirNoArtigo(disciplina, topico, idLei, num, sub) {
  leiAbrir(disciplina, topico, idLei, { semRetomar: true });
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  const temTexto = !!(l && String(l.texto || "").trim());
  if (temTexto && leiModo !== "ler") leiTrocarModo("ler");
  if (!num || !temTexto) return false;
  let achou;
  if (leiPintura) {
    /* LEI GRANDE, AINDA ENTRANDO NA TELA: o artigo pode não estar no DOM
     * ainda, mas a lista de artigos já foi lida — dá para dizer se ele
     * existe, e a pintura vai até ele assim que o pedaço dele entrar */
    const alvo = leiNumNormal(num);
    achou = leiPintura.arts.some((a) => a.num === alvo);
    if (achou) { leiPintura.alvo = alvo; leiPintura.alvoIdx = undefined; }
  } else {
    achou = leiIrArtigo(num);
    /* a citação disse o INCISO/parágrafo: depois do salto ao artigo, rola até ele */
    if (achou && sub) setTimeout(() => leiIrUnidade(num, sub), 450);
  }
  try {
    leiReg("navegar", achou ? "aberta no artigo citado" : "artigo citado não existe nesta lei",
           (l ? l.nome : "—") + " · art. " + num);
  } catch (e) {}
  return achou;
}

/* ---------------------------------------------------------------------
 * PINTAR
 * ------------------------------------------------------------------ */

/* =====================================================================
 * O MARCADOR "PAREI AQUI" — visível, salvo na hora e sem perder o lugar na leitura
 *
 * O QUE ERA. Marcar repintava a lei inteira (leiPintar) e a leitura voltava ao TOPO: quem marcava
 * o art. 200 de uma lei grande via a tela pular para o art. 1º. O gesto (clicar no número do
 * artigo) também não se descobria: o número parece título.
 *
 * O QUE É AGORA.
 *  · leiMarcadorMudar troca o marcador NO LUGAR: grava, ajusta só os dois artigos envolvidos e
 *    refaz a faixa "onde parei" e a fila — a rolagem não se mexe;
 *  · três caminhos, todos para ele: a bandeirinha ⚑ de cada artigo, o número do artigo e o botão
 *    flutuante do canto da leitura, que marca o artigo que está no TOPO da tela;
 *  · o botão flutuante confirma ("Marcado: parei no art. 7º. Já está salvo.") e oferece desfazer;
 *  · o marcador significa "li até este artigo": "continuar" vai ao seguinte.
 * ===================================================================== */
let leiPareiIdx = -1;           /* a POSIÇÃO do artigo marcado agora (-1: nenhum): quem nasce depois já a sabe */
let leiArtsVivos = [];          /* os artigos efetivos da leitura atual: o marcador se resolve por eles */
let leiFlutAtivo = false;       /* há uma lei gravada na leitura: só então o botão flutuante existe */
let leiFlutAviso = null;        /* a confirmação em curso: {tipo, numCru, antes: {num, indice}} */
let leiFlutTimer = null;
let leiTopoTimer = null;

function leiArtClasse(el, cls, sim) {
  const sem = String(el.className || "").split(/\s+/).filter((c) => c && c !== cls);
  el.className = sem.concat(sim ? [cls] : []).join(" ");
}

/* põe UM artigo no estado marcado ou não, sem redesenhar nada */
function leiArtMarcadoAplicar(bloco, marcado) {
  const m = bloco._lei;
  if (!m) return;
  m.marcado = marcado;
  leiArtClasse(bloco, "lei-art-parei", marcado);
  if (m.rot) {
    leiArtClasse(m.rot, "lei-art-num-parei", marcado);
    m.rot.textContent = m.rotulo + (marcado ? " " + t("lei_aqui_sinal") : "");
    m.rot.title = marcado ? t("lei_aqui_ajuda") : t("lei_parar_aqui_ajuda");
    if (marcado) m.rot.setAttribute("aria-current", "location");
    else if (m.rot.removeAttribute) m.rot.removeAttribute("aria-current");
  }
  if (m.flag) m.flag.hidden = marcado;
}

/* "▶ continue aqui": o selo do artigo SEGUINTE ao marcador, onde a leitura recomeça. O elemento só
 * nasce quando é preciso (é um artigo por vez, e não um por artigo da lei). */
function leiArtContAplicar(bloco, cont) {
  const m = bloco._lei;
  if (!m || !m.cab) return;
  m.continua = cont;
  if (cont && !m.cont) {
    const s = document.createElement("span");
    s.className = "lei-art-cont";
    s.textContent = t("lei_cont_aqui");
    s.title = t("lei_cont_aqui_aj");
    m.cab.append(s);
    m.cont = s;
  }
  if (m.cont) m.cont.hidden = !cont;
}

/* põe cada artigo no estado do marcador de AGORA (só os que diferem): serve para a mudança no lugar e
 * para os nós que voltam do desenho guardado */
function leiMarcadorEmTodos(idx) {
  const cx = $("leiLeitura");
  if (!cx) return;
  Array.from(cx.querySelectorAll(".lei-art")).forEach((b) => {
    const m = b._lei;
    if (!m) return;
    const quer = idx >= 0 && m.indice === idx;
    if (m.marcado !== quer) leiArtMarcadoAplicar(b, quer);
    const querCont = idx >= 0 && m.indice === idx + 1;
    if (!!m.continua !== querCont) leiArtContAplicar(b, querCont);
  });
}

function leiNumCruDoIdx(indice, num) {
  const cx = $("leiLeitura");
  const b = cx ? Array.from(cx.querySelectorAll(".lei-art")).filter((x) => x._lei && x._lei.indice === indice)[0] : null;
  return b ? b._lei.numCru : num;
}

/* O alvo de leiMarcadorMudar: nada (= tirar), um artigo {num, indice} ou só o número (o 1º com ele) */
function leiMarcadorAlvo(alvo) {
  if (alvo === null || alvo === undefined || alvo === "") return { num: "", indice: -1 };
  if (typeof alvo === "object") {
    const num = leiNumNormal(alvo.num);
    if (!num) return { num: "", indice: -1 };
    return { num, indice: Number.isInteger(alvo.indice) ? alvo.indice : leiArtsVivos.findIndex((a) => a.num === num) };
  }
  const num = leiNumNormal(alvo);
  return { num, indice: leiArtsVivos.findIndex((a) => a.num === num) };
}

/* Muda o marcador. alvo vazio = tirar. Devolve se mudou. */
function leiMarcadorMudar(alvo, opc) {
  opc = opc || {};
  if (!leiIdAtual) return false;
  const l = leiDe(leiIdAtual);
  if (!l) return false;
  const antes = { num: l.parei || "", indice: leiPareiIdx };
  const novo = leiMarcadorAlvo(alvo);
  if (novo.num === antes.num && novo.indice === antes.indice) return false;
  leiParar(leiIdAtual, novo.num, novo.indice);
  leiPareiIdx = novo.num ? novo.indice : -1;
  leiMarcadorEmTodos(leiPareiIdx);
  leiPintarFila();
  leiPintarOnde();
  if (opc.aviso !== false) {
    const citado = novo.num ? novo : antes;
    leiFlutAvisar(novo.num ? "marcado" : "removido", { numCru: leiNumCruDoIdx(citado.indice, citado.num), antes });
  } else leiFlutAtualizar();
  return true;
}

/* O ARTIGO QUE ESTÁ NO TOPO DA LEITURA: o último cujo começo já passou da borda de cima. Busca
 * binária (a CF tem 424): poucas medidas por rolagem, e nenhum ouvinte por artigo. */
function leiArtigoDoTopo() {
  const cx = $("leiLeitura");
  if (!cx || cx.hidden) return null;
  const caixa = cx.getBoundingClientRect();
  const el = leiBlocoAte(cx, caixa.top + 24);
  return el ? el._lei : null;
}

/* o bloco de artigo cujo começo é o último a já ter passado da linha y (null sem artigos) */
function leiBlocoAte(cx, y) {
  const els = Array.from(cx.querySelectorAll(".lei-art")).filter((e) => e._lei);
  if (!els.length) return null;
  /* SEM LAYOUT (o diálogo ainda fechado, ou a leitura escondida) toda medida é zero e "o último que
   * passou do topo" seria o ÚLTIMO artigo da lei: o começo é a resposta certa */
  if (!cx.getBoundingClientRect().height) return els[0];
  let lo = 0, hi = els.length - 1, achou = 0;
  while (lo <= hi) {
    const meio = (lo + hi) >> 1;
    if (els[meio].getBoundingClientRect().top <= y) { achou = meio; lo = meio + 1; }
    else hi = meio - 1;
  }
  return els[achou];
}

/* =====================================================================
 * (19.43.0) O LOCALIZADOR: EM QUE PARTE DO ARTIGO LONGO EU ESTOU
 *
 * No meio do art. 156-A da CF (dezenas de incisos, em vários parágrafos) o inciso na tela não diz de qual parágrafo
 * ele é, nem de qual artigo. O localizador é uma faixa fina presa no topo da leitura, com o artigo e, embaixo dele,
 * só as partes que JÁ COMEÇARAM ACIMA da tela — empilhadas pela hierarquia (artigo › § › inciso › alínea), uma
 * linha cada, cortada com "…". Some quando o começo do artigo está à vista (não há onde se perder) e cada linha leva
 * de volta ao começo daquela parte. Liga e desliga no × da própria faixa e em "exibição"; a escolha fica guardada.
 * ===================================================================== */
const LEI_LOC_CHAVE = "eac_lei_localizador";
const LEI_LOC_MAX = 4;          /* o artigo e no máximo três níveis: mais que isso tomaria a leitura */
let leiLocQuadro = 0;

function leiLocLigado() {
  try { return localStorage.getItem(LEI_LOC_CHAVE) !== "0"; } catch (e) { return true; }
}

function leiLocDefinir(sim) {
  try { localStorage.setItem(LEI_LOC_CHAVE, sim ? "1" : "0"); } catch (e) {}
  leiLocPintarBotao();
  leiLocAtualizar();
  leiCitaLocAtualizar();
  try { leiReg("leitura", sim ? "localizador ligado" : "localizador desligado", ""); } catch (e) {}
  if (!sim) { try { toastMsg(t("lei_loc_desligado"), 4500); } catch (e) {} }
  return sim;
}

/* (19.218.0) liga e desliga as glosas (a mesma chave da nota ao lado das citações no resumo) e redesenha a leitura */
function leiGlosasDefinir(sim) {
  const ligar = sim === undefined ? !(typeof citNotasVisiveis === "function" ? citNotasVisiveis() : true) : !!sim;
  try { localStorage.setItem(typeof CIT_NOTAS_CHAVE !== "undefined" ? CIT_NOTAS_CHAVE : "eac_cit_notas", ligar ? "1" : "0"); } catch (e) {}
  leiGlosasPintarBotao();
  try { if (leiIdAtual) leiPintarLeitura(); } catch (e) {}
  try { leiReg("leitura", ligar ? "glosas ligadas" : "glosas desligadas", ""); } catch (e) {}
  return ligar;
}
function leiGlosasPintarBotao() {
  const b = $("btnLeiGlosas");
  if (!b) return;
  const sim = typeof citNotasVisiveis === "function" ? citNotasVisiveis() : true;
  b.textContent = t(sim ? "lei_glosas_on" : "lei_glosas_off");
  b.setAttribute("aria-pressed", sim ? "true" : "false");
  b.className = "btn-min" + (sim ? " btn-min-ok" : "");
}

function leiLocPintarBotao() {
  const sim = leiLocLigado();
  const b = $("btnLeiLoc");
  if (b) {
    b.textContent = t(sim ? "lei_loc_on" : "lei_loc_off");
    b.setAttribute("aria-pressed", sim ? "true" : "false");
    b.className = "btn-min" + (sim ? " btn-min-ok" : "");
  }
  /* (19.238.0) O LOCALIZADOR NA BARRA DA LEITURA. Ficava só dentro do "Aa" (exibição) — difícil de achar — e, com ele
   * ligado num artigo curto, a faixa não aparece: não havia como saber se estava ligado. Agora o "📍" fica ao lado do
   * "Aa": verde e com ✓ quando ligado, apagado quando desligado; um toque troca. */
  const bb = $("btnLeiLocBarra");
  if (bb) {
    bb.textContent = t(sim ? "lei_loc_barra_on" : "lei_loc_barra_off");
    bb.title = t(sim ? "lei_loc_barra_on_tip" : "lei_loc_barra_off_tip");
    bb.setAttribute("aria-pressed", sim ? "true" : "false");
    bb.className = "btn-min" + (sim ? " btn-min-ok" : "");
  }
}

/* uma linha do artigo entra na pilha se começa com rótulo (§, inciso, alínea, item): tira da pilha o que é do mesmo
 * nível ou abaixo. Linha sem rótulo é continuação da parte aberta. */
function leiLocEmpilhar(pilha, linha) {
  const txt = String(linha.textContent || "").replace(/\s+/g, " ").trim();
  let rot = null;
  try { rot = leiLerRotulo(txt); } catch (e) { rot = null; }
  if (!rot) return null;
  const nivel = rot.tipo === "paragrafo" ? 1 : rot.tipo === "inciso" ? 2 : rot.tipo === "alinea" ? 3 : 4;
  while (pilha.length && pilha[pilha.length - 1].nivel >= nivel) pilha.pop();
  const p = { nivel, rot, el: linha, txt };
  pilha.push(p);
  return p;
}

/* a cadeia do que já começou acima da linha y: [{nivel, rotulo, txt, el}] — vazia se o começo do artigo está à vista */
function leiLocCadeia(cx, y) {
  const bloco = leiBlocoAte(cx, y);
  if (!bloco || !bloco._lei) return [];
  const corpo = Array.from(bloco.children || []).filter((c) => /\blei-art-txt\b/.test(String(c.className || "")))[0];
  const cad = leiLocCadeiaLinhas(corpo ? Array.from(corpo.children || []) : [], y, bloco._lei.rotulo);
  if (cad.length) cad[0].bloco = bloco;
  return cad;
}

/* a mesma conta sobre as linhas de UM artigo (a 1ª é o caput): serve à leitura e à prévia da citação */
function leiLocCadeiaLinhas(linhas, y, rotuloArt) {
  if (!linhas.length || linhas[0].getBoundingClientRect().top >= y) return [];
  const pilha = [];
  let k = 1;
  for (; k < linhas.length; k++) {
    if (linhas[k].getBoundingClientRect().top >= y) break;
    leiLocEmpilhar(pilha, linhas[k]);
  }
  /* a última parte já acabou e a seguinte (ainda inteira na tela) é irmã ou tia dela: não é mais onde se está */
  const ult = pilha[pilha.length - 1];
  if (ult && ult.el.getBoundingClientRect().bottom <= y) {
    const prox = linhas[k];
    let rp = null;
    try { rp = prox ? leiLerRotulo(String(prox.textContent || "").replace(/\s+/g, " ").trim()) : null; } catch (e) { rp = null; }
    const np = rp ? (rp.tipo === "paragrafo" ? 1 : rp.tipo === "inciso" ? 2 : rp.tipo === "alinea" ? 3 : 4) : 99;
    if (!prox || np <= ult.nivel) pilha.pop();
  }
  /* o artigo também acabou (só sobra o espaço até o próximo): nada a mostrar */
  if (!pilha.length && linhas[linhas.length - 1].getBoundingClientRect().bottom <= y) return [];
  const caput = String(linhas[0].textContent || "").replace(/\s+/g, " ").trim();
  const ini = caput.replace(/^art(?:igo)?\.?\s*[\dº°o]+(?:\s*-\s*[A-Z])?\s*[.\-–—]?\s*/i, "");
  const cad = [{ nivel: 0, rotulo: rotuloArt, txt: ini, el: linhas[0] }];
  pilha.forEach((p) => cad.push({ nivel: p.nivel, rotulo: p.rot.rotulo.replace(/\s*[-–—.:)]\s*$/, ""), txt: p.txt.slice(p.rot.len).trim(), el: p.el }));
  /* mais fundo que o limite: o artigo e os níveis mais perto de onde se está */
  return cad.length > LEI_LOC_MAX ? [cad[0]].concat(cad.slice(cad.length - (LEI_LOC_MAX - 1))) : cad;
}

function leiLocAgendar() {
  if (leiLocQuadro) return;
  const raf = typeof requestAnimationFrame === "function" ? requestAnimationFrame : (f) => setTimeout(f, 16);
  leiLocQuadro = raf(() => { leiLocQuadro = 0; leiLocAtualizar(); }) || 1;
}

function leiLocAtualizar() {
  const linha = $("leiLocLinha"), caixa = $("leiLoc"), cx = $("leiLeitura");
  if (!linha || !caixa) return [];
  const esconder = () => { linha.hidden = true; return []; };
  if (!cx || cx.hidden || !leiLocLigado() || !leiFlutAtivo || leiModo !== "ler") return esconder();
  const r = cx.getBoundingClientRect();
  if (!r.height) return esconder();
  const cad = leiLocMontar(caixa, cx, (y) => leiLocCadeia(cx, y), () => { linha.hidden = false; });
  return cad.length ? cad : esconder();
}

/* a faixa cobre o topo do que rola: o que está embaixo DELA também já saiu de vista. Duas voltas bastam: a
 * altura da faixa depende de quantas linhas ela tem, e as linhas dependem da altura. */
function leiLocMontar(caixa, cx, calc, mostrar) {
  const topo = cx.getBoundingClientRect().top;
  let cad = calc(topo + 4);
  let alt = 0;
  for (let volta = 0; volta < 2 && cad.length; volta++) {
    leiLocDesenhar(caixa, cad, cx);
    mostrar();
    const a2 = caixa.offsetHeight || cad.length * 22;
    if (a2 === alt) break;
    alt = a2;
    const nova = calc(topo + alt);
    /* a faixa cobriria o resto do artigo: fica a de antes (sumir e voltar a cada pixel seria pior) */
    if (!nova.length) break;
    if (nova.length === cad.length && nova.every((x, i) => x.el === cad[i].el)) break;
    cad = nova;
  }
  if (cad.length) { leiLocDesenhar(caixa, cad, cx); mostrar(); }
  return cad;
}

/* (19.43.0) O LOCALIZADOR NA PRÉVIA DA CITAÇÃO: o artigo citado aparece inteiro numa caixa que rola — no art. 156-A
 * da CF são telas e telas de incisos. A mesma faixa, presa no topo da caixa. */
let leiCitaLocQuadro = 0;
function leiCitaLocAgendar() {
  if (leiCitaLocQuadro) return;
  const raf = typeof requestAnimationFrame === "function" ? requestAnimationFrame : (f) => setTimeout(f, 16);
  leiCitaLocQuadro = raf(() => { leiCitaLocQuadro = 0; leiCitaLocAtualizar(); }) || 1;
}

function leiCitaLocAtualizar() {
  const nav = $("leiCitaLoc"), p = $("leiCitaPreviewTexto");
  if (!nav || !p) return [];
  const esconder = () => { nav.hidden = true; return []; };
  const al = leiCitaPreviewAlvo;
  if (!leiLocLigado() || !al || !al.art || !$("dlgLeiCitaPreview") || !$("dlgLeiCitaPreview").open) return esconder();
  if (!p.getBoundingClientRect().height) return esconder();
  const linhas = Array.from(p.children || []);
  const cad = leiLocMontar(nav, p, (y) => leiLocCadeiaLinhas(linhas, y, al.art.rotulo), () => { nav.hidden = false; });
  return cad.length ? cad : esconder();
}

function leiLocDesenhar(caixa, cad, cx) {
  caixa.innerHTML = "";
  cad.forEach((p, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "lei-loc-l lei-loc-n" + p.nivel;
    b.id = "leiLoc_" + i;
    const rot = document.createElement("b");
    rot.textContent = p.rotulo;
    b.append(rot, document.createTextNode(" " + p.txt));
    b.title = t("lei_loc_ir", { u: p.rotulo });
    b.onclick = () => {
      /* leva o começo daquela parte para logo abaixo das linhas que ficam acima dela na faixa */
      try {
        const alvo = i === 0 && p.bloco ? p.bloco : p.el;
        const h = caixa.offsetHeight && cad.length ? caixa.offsetHeight / cad.length : 22;
        cx.scrollTop += alvo.getBoundingClientRect().top - cx.getBoundingClientRect().top - i * h - 4;
      } catch (e) {}
      leiLocAgendar();
    };
    caixa.append(b);
  });
  const x = document.createElement("button");
  x.type = "button";
  x.className = "lei-loc-x";
  x.id = "btnLeiLocFechar";
  x.textContent = "×";
  x.title = t("lei_loc_fechar");
  x.setAttribute("aria-label", t("lei_loc_fechar"));
  x.onclick = () => leiLocDefinir(false);
  caixa.append(x);
}

function leiFlutAvisar(tipo, d) {
  const este = leiFlutAviso = Object.assign({ tipo }, d || {});
  /* a confirmação some sozinha; "desfeito" mais depressa, porque não pede nada */
  clearTimeout(leiFlutTimer);
  leiFlutTimer = setTimeout(() => {
    if (leiFlutAviso === este) { leiFlutAviso = null; leiFlutAtualizar(); }
  }, tipo === "desfeito" ? 2500 : 7000);
  leiFlutAtualizar();
}

function leiFlutLimpar() {
  leiFlutAviso = null;
  leiFlutAtivo = false;
  clearTimeout(leiFlutTimer);
  const linha = $("leiFlutLinha");
  if (linha) linha.hidden = true;
  if ($("leiLocLinha")) $("leiLocLinha").hidden = true;
}

function leiFlutAtualizar() {
  /* o localizador anda junto: repintar, trocar de modo e rolar passam todos por aqui */
  leiLocAgendar();
  const linha = $("leiFlutLinha"), b = $("btnLeiFlut");
  if (!linha || !b) return;
  if (!leiFlutAtivo || leiModo !== "ler") { linha.hidden = true; return; }
  const aviso = $("leiFlutAviso"), desf = $("btnLeiFlutDesfazer");
  if (leiFlutAviso) {
    const av = leiFlutAviso;
    aviso.textContent = t(av.tipo === "marcado" ? "lei_flut_ok" : av.tipo === "removido" ? "lei_flut_tirou" : "lei_flut_desfeito",
      { a: av.numCru });
    aviso.hidden = false;
    b.hidden = true;
    desf.hidden = av.tipo === "desfeito";
    desf.onclick = () => {
      leiMarcadorMudar(av.antes && av.antes.num ? av.antes : null, { aviso: false });
      leiFlutAvisar("desfeito", {});
    };
    linha.hidden = false;
    return;
  }
  aviso.hidden = true;
  desf.hidden = true;
  const topo = leiArtigoDoTopo();
  if (!topo) { linha.hidden = true; return; }
  const marcado = topo.indice === leiPareiIdx;
  b.hidden = false;
  b.className = "lei-flut-btn" + (marcado ? " lei-flut-on" : "");
  b.textContent = t(marcado ? "lei_flut_marcado" : "lei_flut_marcar", { a: topo.numCru });
  b.title = t(marcado ? "lei_flut_marcado_aj" : "lei_flut_marcar_aj", { a: topo.numCru });
  b.onclick = () => leiMarcadorMudar(marcado ? null : topo);
  linha.hidden = false;
}

/* rolar a leitura só recalcula de vez em quando */
function leiFlutAgendar() {
  if (leiTopoTimer) return;
  leiTopoTimer = setTimeout(() => { leiTopoTimer = null; leiFlutAtualizar(); }, 90);
}

function leiPintar() {
  if (!leiAtual) return;
  /* leiPintar é SEMPRE uma repintura completa (marcar, parei aqui, editar
   * um artigo): descarta o desenho em pedaços que ainda estiver rodando —
   * leiTrocarModo, mais abaixo, pintaria por cima de um painel pela metade.
   * Só leiAbrir passa por aqui querendo pintar em pedaços (leiAdiarPintura) */
  if (!leiAdiarPintura) leiPinturaCancelar();
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  const r = (typeof matResumos !== "undefined" && matResumos[leiAtual.chave]) || {};

  $("leiTitulo").textContent = l ? l.nome : t("lei_titulo", { tp: leiAtual.topico });
  $("leiSub").textContent = [r.concurso, leiAtual.disciplina, leiAtual.topico]
    .filter(Boolean).join(" · ") || (leiAtual.chave ? "" : t("lei_avulsa_sub"));

  leiPintarFila();
  leiPintarProcedencia();
  leiPintarOnde();
  leiPintarAnexos();
  leiJanelaAplicar();
  leiCheiaAplicar();
  /* (19.184.0) a consulta ao lado acompanha a lei aberta (repinta só quando algo dela muda) */
  if (typeof leiConsAplicar === "function") leiConsAplicar();
  if (leiModo !== "editar") leiTrocarModo(leiModo);
  else leiPintarEdicaoLivre();
}

/* A FILA DE LEIS DO TÓPICO.
 * Um tópico pode ser servido por mais de uma lei (despesa pública é
 * 4.320 E a LRF). Trocar entre elas tem de ser um clique, e a fila diz
 * quantos artigos cada uma tem — que é a diferença entre "a lei inteira"
 * e "o artigo que eu colei com pressa". */
function leiPintarFila() {
  const cx = $("leiFila");
  if (!cx) return;
  cx.innerHTML = "";
  if (!leiAtual.chave) {
    /* aberta pela Biblioteca: só a própria lei, sem "desligar" nem "colar nova" */
    const atual = leiIdAtual ? leiDe(leiIdAtual) : null;
    if (atual) {
      const rot = document.createElement("span");
      rot.className = "lei-fila-rot";
      rot.textContent = t("lei_avulsa_rot");
      const chip = document.createElement("span");
      chip.className = "lei-chip lei-chip-on";
      chip.textContent = atual.nome;
      cx.append(rot, chip);
    }
    /* (19.188.0) aberta pela Biblioteca (a fuga, a citação): a lei já existe — o "cole aqui só se ela ainda não existe" não cabe */
    const aj = $("leiTextoAjuda");
    if (aj) aj.hidden = true;
    return;
  }
  const lista = leisDoTopico(leiAtual.chave);

  /* (19.140.0) A FILA EM UMA LINHA. Com duas leis, os nomes inteiros ("CONSTITUIÇÃO DA REPÚBLICA FEDERATIVA DO BRASIL DE
   * 1988 · 412 artigos") e os dois botões longos ocupavam duas fileiras do cabeçalho. Agora o chip leva o nome curto
   * (o nome inteiro fica no balão), e a linha rola para o lado em vez de quebrar. */
  lista.forEach((l) => {
    const wrap = document.createElement("span");
    wrap.className = "lei-chip-wrap";
    const b = document.createElement("button");
    b.type = "button";
    b.className = "lei-chip" + (l.id === leiIdAtual ? " lei-chip-on" : "");
    const p = leiProgresso(l.id) || { total: 0, pct: 0 };
    b.textContent = leiNomeCurto(l) + " · " + t("lei_n_artigos", { n: p.total })
      + (p.pct ? " · " + p.pct + "%" : "");
    b.title = l.nome + " — " + t("lei_chip_ajuda", { n: (l.topicos || []).length });
    b.onclick = () => { leiGavetaFechar(); leiTrocarPara(l.id); };
    /* (19.183.0) O "✖" (desligar este tópico desta lei) saiu do leitor: desligar é coisa rara e mora na Biblioteca
     * (cada lei, "desligar" por tópico — leiBibDesligar), a um toque pelo menu ("🗂 biblioteca"). */
    wrap.append(b);
    cx.append(wrap);
  });

  /* A FILA PRECISA DE UM RÓTULO, senão ela é só uma linha de pílulas.
   *
   * O que ela é: a lista das leis LIGADAS A ESTE TÓPICO. Um tópico pode
   * ter mais de uma (o de "Receita pública" tem a 4.320 e a LRF), e é
   * por isso que existe fila em vez de um texto só. Sem dizer isso, os
   * dois botões do fim parecem duas formas de fazer a mesma coisa. */
  if (lista.length) {
    const rot = document.createElement("span");
    rot.className = "lei-fila-rot";
    rot.textContent = t("lei_fila_rot", { n: lista.length });
    rot.title = t("lei_fila_rot_aj");
    cx.prepend(rot);
  }

  /* (19.183.0) COM LEI LIGADA, a fila é o menu do título: trocar de lei, as Leis do edital e a Biblioteca. "Colar uma lei
   * nova" e "usar uma já guardada" saíram daqui: as Leis do edital ligam as leis que o edital cita (uma a uma ou "ligar
   * todas") e incluem as que faltam, e a Biblioteca liga QUALQUER lei a um tópico ("ligar a um tópico") e desliga.
   * SEM LEI NENHUMA, a fila continua à vista e com os dois — é a única saída de quem chega a uma lei seca vazia. */
  const vazio = !lista.length;
  const outras = leisLista().filter((l) =>
    !(l.topicos || []).some((c) => leisChaveComparavel(c)
      === leisChaveComparavel(leiAtual.chave)));
  if (vazio) {
    const bNova = document.createElement("button");
    bNova.className = "lei-chip lei-chip-add";
    bNova.id = "btnLeiNova";
    bNova.textContent = t("lei_colar_nova");
    bNova.title = t("lei_colar_nova_ajuda");
    bNova.onclick = () => leiNovaAbrir();
    let bV = null;
    if (outras.length) {
      /* ID FIXO: o teste procura o botão pelo id, não pela frase (que já mudou uma vez) */
      bV = document.createElement("button");
      bV.className = "lei-chip lei-chip-add lei-chip-destaque";
      bV.id = "btnLeiVincular";
      bV.textContent = t(outras.length === 1 ? "lei_vincular_1" : "lei_vincular", { n: outras.length });
      bV.title = t("lei_vincular_ajuda");
      bV.onclick = () => leiVincularAbrir();
      cx.append(bV);
    }
    cx.append(bNova);
  }
  /* (19.140.0) AS LEIS DO EDITAL a um toque: as do tópico, as do resto do edital por disciplina e peso, e o que falta */
  const edT = typeof ledEditalDoTopico === "function" ? ledEditalDoTopico(leiAtual.disciplina, leiAtual.topico) : "";
  if (edT) {
    const be = document.createElement("button");
    be.type = "button";
    be.className = "lei-chip lei-chip-ed";
    be.id = "btnLeiFilaEdital";
    be.textContent = t("lei_fila_edital");
    be.title = t("lei_fila_edital_aj");
    be.onclick = () => { leiGavetaFechar(); if (typeof ledAbrir === "function") ledAbrir(edT, { disciplina: leiAtual.disciplina, topico: leiAtual.topico }); };
    cx.append(be);
  }
  /* (19.183.0) a Biblioteca: ligar outra lei (mesmo uma que o edital não cita) e desligar */
  if (!vazio && typeof leiBibAbrir === "function") {
    const bb = document.createElement("button");
    bb.type = "button";
    bb.className = "lei-chip lei-chip-add";
    bb.id = "btnLeiFilaBib";
    bb.textContent = t("lei_fila_bib");
    bb.title = t("lei_fila_bib_aj");
    bb.onclick = () => { leiGavetaFechar(); leiBibAbrir(); };
    cx.append(bb);
  }

  const ajuda = $("leiTextoAjuda");
  if (ajuda) {
    ajuda.hidden = !(vazio && outras.length);
    if (!ajuda.hidden) {
      ajuda.textContent = t(outras.length === 1 ? "lei_texto_ajuda_1" : "lei_texto_ajuda",
                            { n: outras.length });
    }
  }
}

/* PROCEDÊNCIA — de onde veio e de quando é.
 *
 * Lei muda. A EC 126/2022 apareceu nas questões do usuário; um texto
 * colado antes dela está errado e não tem como saber olhando. Guardar o
 * link e a data da consulta não impede o texto de envelhecer — mas faz o
 * envelhecimento aparecer, que é tudo o que se pode fazer sem internet. */
const LEI_DIAS_VELHA = 180;

function leiPintarProcedencia() {
  const cx = $("leiProc");
  if (!cx) return;
  cx.innerHTML = "";
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  if (!l) { cx.hidden = true; return; }
  cx.hidden = false;

  /* AS AÇÕES DE PROCEDÊNCIA MORAM NUM MENU ("fonte e versão"): eram quatro botões e um link numa
   * faixa que só precisa dizer de quando é a lei. Os AVISOS (repetidos, numeração) ficam de fora
   * do menu, à vista: são a única pista de que a leitura pode estar errada. */
  const menu = document.createElement("details");
  menu.className = "lei-mais";
  const msm = document.createElement("summary");
  msm.textContent = t("lei_proc_menu") + " ▾";
  msm.title = t("lei_proc_menu_aj");
  const corpo = document.createElement("div");
  corpo.className = "lei-mais-corpo";
  menu.append(msm, corpo);
  const fecha = (fn) => () => { menu.open = false; return fn(); };

  if (l.fonte) {
    const a = document.createElement("a");
    a.href = l.fonte;
    a.target = "_blank";
    a.rel = "noopener";
    a.className = "btn-min lei-mais-item lei-fonte";
    a.textContent = t("lei_menu_fonte");
    a.title = l.fonte;
    corpo.append(a);
  }

  const d = document.createElement("span");
  d.className = "lei-proc-txt";
  if (l.consultadaEm) {
    const dias = Math.round(
      (Date.now() - new Date(l.consultadaEm + "T12:00:00").getTime()) / 86400000);
    d.textContent = t("lei_consultada", { d: l.consultadaEm })
      + (l.versao ? " · " + l.versao : "");
    if (dias > LEI_DIAS_VELHA) {
      d.classList.add("lei-velha");
      d.textContent += " · " + t("lei_velha", { n: dias });
    }
  } else {
    d.classList.add("lei-velha");
    d.textContent = t("lei_sem_procedencia");
  }
  cx.append(d);
  /* (19.226.0) o selo da conferência "está atualizada?" feita com a IA (lei-vigencia.js) */
  if (typeof lvgSeloEl === "function") { try { const sv = lvgSeloEl(l); if (sv) cx.append(sv); } catch (e) {} }
  cx.append(menu);

  const b = document.createElement("button");
  b.className = "btn-min lei-mais-item";
  b.textContent = t("lei_menu_editar");
  b.title = t("lei_procedencia_ajuda");
  b.onclick = fecha(() => leiProcAbrir());
  corpo.append(b);

  /* ATUALIZAR PARA NOVA VERSÃO — só faz sentido com uma base já gravada:
   * sem base não há o que comparar, e "colar nova" (leiNovaAbrir) já
   * resolve o caso de uma lei que ainda não existe. */
  if (String(l.texto || "").trim()) {
    const bA = document.createElement("button");
    bA.className = "btn-min lei-mais-item";
    bA.id = "btnLeiAtualizarVersao";
    bA.textContent = t("lei_menu_atualizar");
    bA.title = t("lei_atualizar_versao_ajuda");
    bA.onclick = fecha(() => leiAtualizarAbrir());
    corpo.append(bA);

    /* MAPA E CONFERÊNCIA: como o app leu esta lei (divisões, artigos) e o que parece
     * lido errado — para a lei que já está guardada, não só na hora de colar */
    const bM = document.createElement("button");
    bM.className = "btn-min lei-mais-item";
    bM.id = "btnLeiMapa";
    bM.textContent = t("lei_menu_mapa");
    bM.title = t("lei_mapa_btn_aj");
    bM.onclick = fecha(() => leiMapaAbrir());
    corpo.append(bM);

    /* (19.226.0) ✦ ESTÁ ATUALIZADA? — a IA confere pela impressão digital da lei; nada é aplicado sozinho */
    if (typeof lvgAbrir === "function") {
      const bV = document.createElement("button");
      bV.className = "btn-min lei-mais-item";
      bV.id = "btnLeiVigencia";
      bV.textContent = t("lvg_menu");
      bV.title = t("lvg_menu_tip");
      bV.onclick = fecha(() => lvgAbrir(l.id));
      corpo.append(bV);
    }

    /* ARTIGOS REPETIDOS NUMA LEI JÁ GUARDADA. A conferência da criação só
     * vale para o que se cola de agora em diante; a lei que entrou antes
     * dela (ou que a pessoa mandou "manter" e mudou de ideia) precisa de
     * um caminho de volta. O botão só aparece quando há o que revisar, e
     * some sozinho depois que a pessoa resolve ou manda manter. */
    const rep = leiRepetidosDaLei(l);
    if (rep.length) {
      const bR = document.createElement("button");
      bR.className = "btn-min btn-min-perigo";
      bR.id = "btnLeiRepetidos";
      bR.textContent = t("lei_dup_aviso", { n: rep.length });
      bR.title = t("lei_dup_aviso_aj", { a: rep.map((g) => "art. " + g.numCru).join(", ") });
      bR.onclick = () => leiRevisarRepetidos();
      cx.append(bR);
    }

    /* (19.228.0) O SUMÁRIO DO PDF QUE FICOU NA LEI GUARDADA: o índice ("LIVRO I … ...... 6") não serve ao app (o "ir
     * para…" e o mapa são o índice daqui) e atrapalha a leitura. Aviso à vista; o toque mostra o que sai e pede o OK. */
    const sumL = typeof leiAcharSumario === "function" ? leiAcharSumario(String(l.texto || "").split("\n")) : null;
    if (sumL) {
      const bS = document.createElement("button");
      bS.className = "btn-min btn-min-perigo";
      bS.id = "btnLeiSumario";
      bS.textContent = t("lei_sum_aviso", { n: sumL.entradas });
      bS.title = t("lei_sum_aviso_aj", { a: sumL.ini, b: sumL.fim });
      bS.onclick = () => leiTirarSumario();
      cx.append(bS);
    }

    /* NUMERAÇÃO FORA DE SEQUÊNCIA: quase sempre é o leitor que entendeu o
     * texto errado (remissão lida como artigo, trecho faltando). Só CRITICA:
     * o toque mostra onde; quem corrige é quem cola. */
    const nm = leiNumeracaoDaLei(l);
    /* o alerta aparece NO MENU (e um ponto no botão dele): a pessoa não precisa abrir para saber.
     * O número é o de ARTIGOS sinalizados — os mesmos que o mapa marca com a borda tracejada. */
    const nAl = Object.keys(leiIrAlertas(String(l.texto || ""))).length;
    if (nAl) {
      const al = document.createElement("span");
      al.className = "lei-mais-alerta";
      al.textContent = t(nAl === 1 ? "lei_menu_alerta_1" : "lei_menu_alerta", { n: nAl });
      bM.append(al);
      menu.className += " lei-mais-alerta-no";
    }
    if (nm.graves.length) {
      const bN = document.createElement("button");
      bN.className = "btn-min btn-min-perigo";
      bN.id = "btnLeiNumeracao";
      bN.textContent = t("lei_num_aviso", { n: nm.graves.length });
      bN.title = t("lei_num_aviso_aj", { a: nm.graves.slice(0, 3).map((p) => "art. " + p.numCru).join(", ") });
      bN.onclick = () => leiMapaAbrir();
      cx.append(bN);
    }
  }
  /* (19.183.0) o selo das leis que esta altera fecha a linha */
  leiAlvoSeloPintar();
}

/* (19.228.0) tira o sumário do PDF de uma lei já guardada: só as linhas dele (do título "SUMÁRIO" à última linha com
 * pontilhado), depois da confirmação, que mostra o começo e quantas linhas saem. Nada mais do texto muda. */
async function leiTirarSumario() {
  if (leiSujo && leiIdAtual) leiGravar();
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  if (!l) return false;
  const L = String(l.texto || "").split("\n");
  const s = leiAcharSumario(L);
  if (!s) return false;
  const amostra = s.linhas.map((ln) => L[ln - 1]).filter((x) => String(x).trim()).slice(0, 3)
    .map((x) => "· " + String(x).replace(/(?:\.\s?){5,}/g, " … ").replace(/\s+/g, " ").trim().slice(0, 90)).join("\n");
  const ok = await uiConfirm(t("lei_sum_conf", { n: s.entradas, a: s.ini, b: s.fim, x: amostra }), { ok: t("lei_sum_conf_ok") });
  if (!ok) { try { leiReg("gravar", "sumário do PDF: mantido", l.nome || l.id); } catch (e) {} return false; }
  const fora = {};
  s.linhas.forEach((ln) => { fora[ln] = true; });
  const novo = L.filter((_, i) => !fora[i + 1]).join("\n").replace(/\n{3,}/g, "\n\n").replace(/^\s+/, "");
  leiGuardar({ id: l.id, texto: novo });
  if ($("leiTexto")) $("leiTexto").value = novo;
  leiSujo = false;
  try { leiReg("gravar", "sumário do PDF tirado da lei", (l.nome || l.id) + " · linhas " + s.ini + "–" + s.fim + " · " + s.entradas + " entrada(s)"); } catch (e) {}
  leiPintar();
  toast("lei_sum_tirado");
  return true;
}

/* Os repetidos de uma lei guardada, sem refazer a leitura a cada repintura
 * (a lei inteira é parseada de novo em leiPintarLeitura, e este aviso roda
 * junto): guarda o último resultado por lei + texto + números já conferidos. */
let leiRepetidosMemo = { chave: "", grupos: [] };
function leiRepetidosDaLei(l) {
  if (!l || !String(l.texto || "").trim()) return [];
  const rec = l.ajustesRecusados || {};
  const chave = l.id + "|" + leiHashTexto(l.texto) + "|" + (l.repetidosOk || []).join(",")
    + "|" + Object.keys(rec).filter((k) => rec[k]).sort().join(",")
    + "|" + leiHashTexto(JSON.stringify(l.alteracoes || {}));
  if (leiRepetidosMemo.chave !== chave) {
    leiRepetidosMemo = { chave, grupos: leiRepetidosVigentes(l, leiDuplicados(l.texto, l.repetidosOk, leiOpcDaLei(l))) };
  }
  return leiRepetidosMemo.grupos;
}

function leiRevisarRepetidos() {
  /* marcas ainda não gravadas entram antes: a revisão parte do texto GUARDADO */
  if (leiSujo && leiIdAtual) leiGravar();
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  if (!l) return false;
  const grupos = leiRepetidosVigentes(l, leiDuplicados(l.texto, l.repetidosOk, leiOpcDaLei(l)));
  if (!grupos.length) { leiPintar(); return false; }
  /* uma alteração já registrada para o número NÃO é sobrescrita: guardar a
   * redação nova como "alteração" apagaria a que a pessoa fez à mão */
  const protegidos = {};
  Object.keys(l.alteracoes || {}).forEach((n) => { protegidos[n] = true; });
  leiDuplicadosAbrir({
    modo: "revisar", texto: l.texto, grupos, protegidos,
    aoConfirmar: (res) => {
      const alt = Object.assign({}, l.alteracoes || {}, res.alteracoes);
      const ok = (l.repetidosOk || []).concat(
        res.resumo.filter((r) => r.acao === "todas" && !r.auto).map((r) => r.num))
        .filter((n, i, a) => a.indexOf(n) === i);
      leiGuardar({ id: l.id, texto: res.texto, alteracoes: alt, repetidosOk: ok });
      $("leiTexto").value = res.texto;
      leiSujo = false;
      try { leiReg("gravar", "artigos repetidos resolvidos na lei",
        l.nome + " · " + res.resumo.map((r) => "art. " + r.num + " → " + r.acao).join(" · ")); }
      catch (e) {}
      if (typeof matRender === "function") { try { matRender(); } catch (e) {} }
      leiPintar();
      toast("lei_dup_revisado");
    },
  });
  return true;
}

/* ONDE PAREI — dito por extenso, com os caminhos de volta como BOTÕES.
 *
 * Antes a frase "parei no art. 35 — 7 de 8 artigos" era um link sublinhado que ninguém sabia ser
 * link, e sem marcador a faixa só dizia "ainda não comecei", sem explicar como marcar. Agora:
 *   · com marcador: "Onde parei: art. 35 · li 7 de 8 artigos (87%)", o botão "Continuar no art.
 *     36 ▶" (o seguinte: o marcador quer dizer "li até aqui") e "ir ao art. 35";
 *   · sem marcador: como marcar, e o botão "Começar do art. 1º ▶". */
function leiPintarOnde() {
  const cx = $("leiOnde");
  if (!cx) return;
  cx.innerHTML = "";
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  const p = l ? leiProgresso(l.id) : null;
  if (!p || !p.total) { cx.hidden = true; return; }
  cx.hidden = false;

  const rot = document.createElement("span");
  rot.className = "lei-onde-rot";
  rot.textContent = t("lei_onde_rot");
  cx.append(rot);

  const txt = document.createElement("span");
  txt.className = "lei-onde-txt";
  txt.textContent = p.lidos
    ? t("lei_onde_li", { a: p.artigo, n: p.lidos, tot: p.total, p: p.pct })
    : t("lei_onde_nada");
  cx.append(txt);

  if (p.lidos) {
    const barra = document.createElement("div");
    barra.className = "lei-barra";
    const dentro = document.createElement("div");
    dentro.className = "lei-barra-in";
    dentro.style.width = p.pct + "%";
    barra.append(dentro);
    cx.append(barra);
  }

  if (p.proximo) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn-min btn-min-ok lei-onde-cont";
    /* uma mudança nunca deve passar despercebida bem no momento de
     * retomar a leitura — o mesmo selo que aparece no corpo do artigo
     * (leiPintarLeitura) aparece aqui, antes mesmo de chegar nele */
    b.textContent = p.lidos
      ? t("lei_continuar", { a: p.proximo.numCru })
        + (p.proximo.alterado ? " " + t("lei_selo_alterado_curto",
            { f: p.proximo.fonteAlteracao || "?" }) : "")
      : t("lei_onde_comecar", { a: p.proximo.numCru });
    b.title = t("lei_continuar_ajuda");
    /* AQUI O ÍNDICE JÁ NÃO É AMBÍGUO: p.proximo veio de arts[lidos], uma
     * posição exata — não de uma busca por número. Se essa posição
     * calhar de ser uma segunda ocorrência (continuar de um título para
     * o próximo, que também começa do art. 1º), passar só o número
     * levaria de volta à PRIMEIRA ocorrência, silenciosamente — o mesmo
     * estrago de sempre, agora no botão que deveria andar para a
     * FRENTE. O índice mantém leiIrArtigo consistente com o que
     * leiProgresso já decidiu. */
    b.onclick = () => {
      leiTrocarModo("ler");
      leiIrArtigo(p.proximo.num, p.proximo.indice);
    };
    cx.append(b);
  } else if (p.lidos) {
    const fim = document.createElement("span");
    fim.className = "lei-onde-txt";
    fim.textContent = t("lei_onde_fim");
    cx.append(fim);
  }

  if (p.lidos) {
    const ir = document.createElement("button");
    ir.type = "button";
    ir.className = "btn-min lei-onde-marc";
    ir.textContent = t("lei_onde_ir", { a: p.artigo });
    ir.title = t("lei_ir_ao_marcador", { a: p.artigo });
    /* A POSIÇÃO VAI JUNTO: o marcador guarda QUAL ocorrência foi marcada (o art. 5º do corpo ou o do ADCT) */
    ir.onclick = () => { leiTrocarModo("ler"); leiIrArtigo(p.artigo, p.indice); };
    cx.append(ir);
  }
}

/* ---------------------------------------------------------------------
 * MODOS DE LEITURA
 * ------------------------------------------------------------------ */

/* ---------------------------------------------------------------------
 * LER MAIOR — tela cheia e letra que fica
 *
 * Ler lei é a atividade mais longa que este app abriga: são dezenas de
 * minutos de olho no texto. E era justamente a que tinha menos espaço —
 * a fila de leis, a procedência, o marcador, a barra de modos, a barra
 * de marcas e a lista de capítulos empurravam a lei para uma faixa de
 * poucos centímetros, com barra de rolagem própria.
 *
 * Tudo isso é referência, e referência só serve ANTES e DEPOIS de ler.
 * Na tela cheia some tudo o que não é a lei; a saída é um clique, e o
 * marcador continua onde estava.
 *
 * O tamanho da letra é guardado. Quem aumenta a letra tem um motivo que
 * não muda de uma sessão para outra, e refazer o ajuste toda vez é o
 * tipo de atrito que faz a pessoa desistir do recurso.
 * ------------------------------------------------------------------ */

const LEI_FONTE_CHAVE = "eac_lei_fonte";

/* A LETRA É UM GRADIENTE, NÃO UM MENU.
 *
 * Cheguei a pôr uma lista de tamanhos com nome — pequeno, médio,
 * grande, enorme, gigante. Era resposta para a pergunta errada. Quem
 * mexe na letra quer um degrau a mais ou a menos do que está vendo, e
 * decide olhando; nomear os degraus só acrescentou sete botões e a
 * necessidade de traduzir "muito grande" para pixels na cabeça.
 *
 * O A+/A− já era a forma certa. O que faltava era o OUTRO eixo — o
 * tamanho da janela —, e é isso que está logo abaixo. */
const LEI_FONTE_MIN = 13;
const LEI_FONTE_MAX = 56;

function leiFonteCarregar() {
  try {
    const v = Number(localStorage.getItem(LEI_FONTE_CHAVE));
    if (v >= LEI_FONTE_MIN && v <= LEI_FONTE_MAX) leiFonte = v;
  } catch (e) {}
  leiFontePintar();
}

/* O NÚMERO, NÃO SÓ O EFEITO. "A+" muda o texto lá embaixo, longe do
 * botão — clicar demais (ou sem querer, feito acidentalmente algumas
 * vezes seguidas) não tem como ser percebido nem desfeito sem contar os
 * cliques de cabeça. O valor ao lado do botão é o que permite notar
 * "isso já está em 56px" antes de abrir um chamado achando que é bug de
 * layout. */
/* Em % do padrão (como no resumo: "15px" não diz nada a quem lê), o MESMO número nas duas barras (a do pop-over
 * "exibição" e a da tela cheia), e o botão que não tem para onde ir fica desligado. */
function leiFonteRotulo(px) { return Math.round(100 * px / 15) + "%"; }
function leiFontePintar() {
  ["leiFonteAtual", "leiCheiaFonte"].forEach((id) => { const el = $(id); if (el) el.textContent = leiFonteRotulo(leiFonte); });
  /* (v18.47.0) o texto do modo EDITAR também cresce (antes ficava nos 13,5px do CSS: a monoespaçada é 0,9 da leitura) */
  if ($("leiTexto") && $("leiTexto").style) $("leiTexto").style.fontSize = (Math.round(leiFonte * 9) / 10) + "px";
  ["btnLeiMenor", "btnLeiCheiaMenor"].forEach((id) => { const el = $(id); if (el) el.disabled = leiFonte <= LEI_FONTE_MIN; });
  ["btnLeiMaior", "btnLeiCheiaMaior"].forEach((id) => { const el = $(id); if (el) el.disabled = leiFonte >= LEI_FONTE_MAX; });
}

/* A COLUNA DA TELA CHEIA (estreita · média · larga), em "em" para crescer junto com a letra. "média" é o mesmo
 * teto da leitura normal (62em). */
const LEI_COLUNA_CHAVE = "eac_lei_coluna";
const LEI_COLUNAS = { estreita: "46em", media: "62em", larga: "none" };
let leiColuna = "media";
function leiColunaCarregar() {
  try { const c = localStorage.getItem(LEI_COLUNA_CHAVE); if (c && LEI_COLUNAS[c]) leiColuna = c; } catch (e) {}
  leiColunaPintar();
}
function leiColunaPintar() {
  const dlg = $("dlgLeiSeca");
  if (dlg && dlg.style && dlg.style.setProperty) dlg.style.setProperty("--lei-coluna", LEI_COLUNAS[leiColuna]);
  [["btnLeiColEstreita", "estreita"], ["btnLeiColMedia", "media"], ["btnLeiColLarga", "larga"]].forEach(([id, c]) => {
    const b = $(id);
    if (b && b.setAttribute) b.setAttribute("aria-pressed", leiColuna === c ? "true" : "false");
  });
}
function leiColunaDefinir(c) {
  if (!LEI_COLUNAS[c]) return leiColuna;
  leiColuna = c;
  try { localStorage.setItem(LEI_COLUNA_CHAVE, c); } catch (e) {}
  leiColunaPintar();
  leiReg("leitura", "coluna da tela cheia", c);
  return leiColuna;
}

function leiFonteDefinir(px) {
  const v = Number(px) || 15;
  leiFonte = Math.max(LEI_FONTE_MIN, Math.min(LEI_FONTE_MAX, v));
  try { localStorage.setItem(LEI_FONTE_CHAVE, String(leiFonte)); } catch (e) {}
  leiFontePintar();
  leiTrocarModo(leiModo);
  leiReg("leitura", "tamanho da letra", leiFonte + "px");
}

function leiFonteMudar(delta) {
  leiFonteDefinir(leiFonte + (delta > 0 ? 2 : -2));
}

/* ---------------------------------------------------------------------
 * O TAMANHO DA JANELA
 *
 * Aumentar a letra e aumentar a janela resolvem coisas diferentes, e eu
 * tinha confundido as duas. Letra maior serve a quem tem dificuldade de
 * enxergar; janela maior serve a quem tem tela sobrando — e num monitor
 * de 27 polegadas a lei estava sendo lida numa coluna do tamanho de um
 * celular, com o resto da tela em branco.
 *
 * São quatro larguras, e a última usa a tela inteira. A altura cresce
 * junto: janela larga e baixa continuaria pedindo rolagem a cada dois
 * artigos.
 *
 * A COLUNA DE TEXTO TEM UM LIMITE PRÓPRIO, em "em" e não em pixels: 62
 * vezes a altura da letra. Assim ela cresce quando a letra cresce, e
 * numa janela muito larga com letra pequena o excedente vira margem em
 * vez de virar linha de 200 caracteres — que ninguém consegue seguir
 * sem perder onde estava ao voltar para a esquerda.
 * ------------------------------------------------------------------ */

const LEI_JANELA_CHAVE = "eac_lei_janela";
const LEI_JANELAS = ["estreita", "media", "larga", "maxima"];
let leiJanela = 1;          /* índice em LEI_JANELAS */

function leiJanelaCarregar() {
  try {
    const cru = localStorage.getItem(LEI_JANELA_CHAVE);
    /* AUSENTE NÃO É ZERO. Number(null) vale 0, e 0 é um índice válido
     * aqui — então quem nunca escolheu nada abriria sempre na janela mais
     * estreita, achando que esse é o tamanho normal do aplicativo. */
    if (cru === null || cru === "") return;
    const v = Number(cru);
    if (Number.isFinite(v) && v >= 0 && v < LEI_JANELAS.length) leiJanela = v;
  } catch (e) {}
}

function leiJanelaAplicar() {
  const dlg = $("dlgLeiSeca");
  if (dlg && dlg.classList) {
    LEI_JANELAS.forEach((nome, i) => {
      dlg.classList.toggle("lei-j-" + nome, i === leiJanela);
    });
  }
  const menos = $("btnLeiJanelaMenos");
  const mais = $("btnLeiJanelaMais");
  /* desligar o botão que não tem para onde ir é mais honesto que deixá-lo
   * clicável sem efeito — o clique sem resposta parece defeito */
  if (menos) menos.disabled = leiJanela <= 0;
  if (mais) mais.disabled = leiJanela >= LEI_JANELAS.length - 1;
  const rot = $("leiJanelaNome");
  if (rot) rot.textContent = t("lei_janela_" + LEI_JANELAS[leiJanela]);
}

function leiJanelaMudar(delta) {
  const novo = Math.max(0, Math.min(LEI_JANELAS.length - 1,
    leiJanela + (delta > 0 ? 1 : -1)));
  if (novo === leiJanela) return;
  leiJanela = novo;
  try { localStorage.setItem(LEI_JANELA_CHAVE, String(leiJanela)); } catch (e) {}
  leiJanelaAplicar();
  leiReg("leitura", "tamanho da janela", LEI_JANELAS[leiJanela]);
}

/* UM LUGAR SÓ decide o que é referência e o que é lei.
 * Espalhar "esconde isto, mostra aquilo" por três funções foi como o
 * app já chegou uma vez a um estado em que a barra de marcas ficava
 * visível no modo errado. Aqui a regra é uma linha por elemento. */
/* A FILA DE LEIS recolhe quando não há o que escolher: com UMA lei no tópico (ou aberta pela
 * Biblioteca) ela repetia o título. O botão "leis" da barra a abre — para trocar, colar uma nova ou
 * usar uma guardada. Com duas ou mais leis, ou nenhuma, a fila fica à vista: aí ela é a escolha. */
let leiFilaAberta = false;
/* O NOME CURTO de uma lei, para o chip: a parte antes do " - " ("Lei 5.172/1966"), "Constituição" para a CF, e no
 * máximo 30 letras — o nome inteiro continua no balão */
function leiNomeCurto(l) {
  const nome = String((l && l.nome) || "").trim();
  let k = null;
  try { k = leiRotuloChave(nome); } catch (e) { k = null; }
  if (k && k.especie === "constituicao" && !k.local && /constitui/i.test(nome) && !/estad|municip|org[aâ]nica/i.test(nome)) return t("lei_nome_cf");
  const corte = nome.split(/\s+[-–—]\s+/)[0].trim() || nome;
  return corte.length > 30 ? corte.slice(0, 29).trim() + "…" : corte;
}

/* (19.183.0) a fila é MENU (pop-over sob o título) quando a lei está aberta pelo tópico; aberta pela Biblioteca, não há
 * fila (o título já diz qual é); sem lei, a fila fica à vista — é o caminho para pôr uma lei no tópico */
function leiFilaModoMenu() {
  return !!(leiAtual && leiAtual.chave && leiIdAtual);
}
/* "194 art. ▾" com uma lei; "lei 1 de 2 · 194 art. ▾" com mais */
function leiFilaMenuRotulo() {
  const lista = leisDoTopico(leiAtual.chave);
  const p = leiProgresso(leiIdAtual) || { total: 0 };
  const i = lista.findIndex((l) => l.id === leiIdAtual);
  return lista.length > 1
    ? t("lei_menu_rot_n", { i: i + 1, n: lista.length, a: p.total })
    : t("lei_menu_rot", { a: p.total });
}
function leiFilaAplicar() {
  const fila = $("leiFila");
  const menu = leiFilaModoMenu();
  const avulsa = !!(leiAtual && !leiAtual.chave);
  if (!menu) leiFilaAberta = false;
  if (fila) {
    if (fila.classList) fila.classList.toggle("lei-fila-menu", menu);
    fila.hidden = leiCheia || avulsa || (menu && !leiFilaAberta);
  }
  const b = $("btnLeiFilaMais");
  if (b) {
    b.hidden = !menu || leiCheia;
    if (!b.hidden) b.textContent = leiFilaMenuRotulo();
    if (b.classList) b.classList.toggle("btn-min-ok", menu && leiFilaAberta);
    if (b.setAttribute) b.setAttribute("aria-expanded", menu && leiFilaAberta ? "true" : "false");
  }
  if (menu && leiFilaAberta && fila && !fila.hidden) leiPopPosicionar(fila, b);
}

function leiCheiaAplicar() {
  const dlg = $("dlgLeiSeca");
  if (dlg && dlg.classList) dlg.classList.toggle("lei-cheia", leiCheia);

  /* NA TELA CHEIA SÓ FICA A LEI e a barra dela (sair, ir para…, letra, coluna). Cabeçalho, barra de trabalho e
   * rodapé saíam só em parte: a "tela cheia" era uma janela de 1100 px com tudo à volta, e a saída morava dentro
   * do pop-over "exibição", que ela mesma deixava de difícil acesso. */
  const ref = ["leiSub", "leiApoio", "leiBarraLinha"];
  ref.forEach((id) => { const el = $(id); if (el) el.hidden = leiCheia; });
  const barra = $("leiCheiaBarra");
  if (barra) barra.hidden = !leiCheia;
  leiFontePintar();
  leiColunaPintar();
  leiFilaAplicar();
  /* (19.184.0) na tela cheia só fica a lei: a consulta ao lado se recolhe (e volta ao sair) */
  if (typeof leiConsAplicar === "function") leiConsAplicar();
  /* procedência e marcador já se escondem sozinhos quando não há o que
   * mostrar; na tela cheia somem de qualquer forma */
  if (leiCheia) {
    ["leiProc", "leiOnde"].forEach((id) => {
      const el = $(id); if (el) el.hidden = true;
    });
  }
  const mc = $("leiMarcas");
  if (mc) mc.hidden = leiCheia || leiModo !== "ler";

  /* (19.183.0) o ⛶ é um ícone no canto do cabeçalho: o nome vai no balão (com a tecla F) */
  const b = $("btnLeiCheia");
  if (b) {
    b.title = t(leiCheia ? "lei_cheia_sair" : "lei_cheia_tip");
    if (b.setAttribute) b.setAttribute("aria-pressed", leiCheia ? "true" : "false");
    if (b.classList) b.classList.toggle("btn-min-ok", leiCheia);
  }
}

function leiCheiaTrocar(sim) {
  leiCheia = sim === undefined ? !leiCheia : !!sim;
  leiGavetaFechar();          /* a janela muda de tamanho: o pop-over ficaria no lugar antigo */
  if (leiCheia) {
    /* TELA CHEIA DE VERDADE (app.js, a mesma do resumo); o navegador saindo sozinho (Esc, F11) tira a lei junto */
    if (typeof telaCheiaPedir === "function") telaCheiaPedir("lei", () => { if (leiCheia) leiCheiaTrocar(false); });
    /* na tela cheia se lê (ou se testa): editar fica para a janela com a barra de gravar */
    leiCheiaAplicar(); leiTrocarModo(leiModo === "editar" ? "ler" : leiModo);
  } else {
    if (typeof telaCheiaSair === "function") telaCheiaSair("lei");
    leiPintar();             /* leiPintar já chama leiCheiaAplicar */
  }
  leiReg("leitura", leiCheia ? "leitura ampliada" : "leitura normal", "");
}

/* "EXIBIÇÃO" É UM POP-OVER, NÃO UMA FAIXA. Ela responde uma pergunta que se faz uma vez por sessão
 * (tamanho da letra, da janela, leitura ampliada); como faixa, empurrava a lei para baixo cada vez
 * que se abria. Agora flutua sob o botão, sem mexer em nada do que está embaixo, e fecha ao clicar
 * fora, com Esc, ou quando a lei fecha. Fixo (position:fixed) e posicionado a partir do botão: um
 * elemento fixed não é recortado pela rolagem da janela. */
let leiPopAberto = null;      /* {fora, tecla} dos ouvintes do pop-over aberto */

/* (19.183.0) TRÊS POP-OVERS, UM POR VEZ: "Aa" (exibição), o menu das leis (título) e as leis que esta altera (selo).
 * [pop-over, botão que o abre] */
const LEI_POPS = [["leiGavExibir", "btnLeiExibir"], ["leiFila", "btnLeiFilaMais"], ["leiFaixaAlvo", "btnLeiAlvoSelo"]];

function leiGavetaFechar() {
  ["leiGavExibir", "leiFaixaAlvo"].forEach((id) => { const g = $(id); if (g) g.hidden = true; });
  ["btnLeiExibir", "btnLeiAlvoSelo"].forEach((id) => { const b = $(id); if (b && b.classList) b.classList.toggle("btn-min-ok", false); });
  if (leiFilaAberta) { leiFilaAberta = false; if (leiAtual) leiFilaAplicar(); }
  if (leiPopAberto) {
    try {
      document.removeEventListener("click", leiPopAberto.fora);
      document.removeEventListener("keydown", leiPopAberto.tecla, true);
    } catch (e) {}
    leiPopAberto = null;
  }
}

/* debaixo do botão, alinhado à esquerda dele e sem sair da janela; sem lugar embaixo, sobe */
function leiPopPosicionar(pop, btn) {
  if (!pop || !btn || pop.hidden !== false || !pop.style) return;
  const r = (btn.getBoundingClientRect && btn.getBoundingClientRect()) || null;
  if (!r) return;
  const jan = (typeof window !== "undefined" && window.innerWidth) || 360;
  const altoJan = (typeof window !== "undefined" && window.innerHeight) || 640;
  const larg = Math.min(pop.offsetWidth || 340, jan - 16);
  pop.style.left = Math.max(8, Math.min(r.left, jan - larg - 8)) + "px";
  const alto = pop.offsetHeight || 0;
  const cabe = r.bottom + 4 + alto <= altoJan - 8;
  pop.style.top = (cabe || r.top - alto - 4 < 8 ? r.bottom + 4 : r.top - alto - 4) + "px";
}
function leiGavetaPosicionar() { leiPopPosicionar($("leiGavExibir"), $("btnLeiExibir")); }

/* Abre o pop-over (ou fecha, se já estava aberto). Devolve se abriu. */
function leiGaveta(qual) {
  const alvo = $(qual);
  const par = LEI_POPS.find((x) => x[0] === qual);
  const b = $(par ? par[1] : "btnLeiExibir");
  const abrindo = alvo ? alvo.hidden !== false : false;
  leiGavetaFechar();
  if (abrindo && alvo) {
    if (qual === "leiFila") { leiFilaAberta = true; leiFilaAplicar(); }
    else {
      alvo.hidden = false;
      if (b && b.classList) b.classList.toggle("btn-min-ok", true);
      leiPopPosicionar(alvo, b);
    }
    /* o clique que ABRE também chega ao documento: quem está dentro do pop-over ou no botão não fecha */
    const fora = (ev) => {
      const alvoClique = ev && ev.target;
      const bAgora = $(par ? par[1] : "btnLeiExibir");
      if (alvoClique && ((alvo.contains && alvo.contains(alvoClique)) || (bAgora && bAgora.contains && bAgora.contains(alvoClique)))) return;
      leiGavetaFechar();
    };
    const tecla = (ev) => {
      if (ev && ev.key === "Escape") {
        /* só o pop-over fecha: a lei continua aberta */
        if (ev.preventDefault) ev.preventDefault();
        if (ev.stopPropagation) ev.stopPropagation();
        leiGavetaFechar();
      }
    };
    leiPopAberto = { fora, tecla };
    try {
      document.addEventListener("click", fora);
      document.addEventListener("keydown", tecla, true);
    } catch (e) {}
  }
  return abrindo;
}

function leiTrocarModo(modo) {
  try { leiFilaNVPintar(); } catch (e) {}
  /* já se estava lendo, com a lei grande ainda entrando na tela: pedir
   * "ler" de novo (o caminho da questão faz isso logo após leiAbrir) não
   * pode jogar fora o desenho em andamento e refazê-lo todo de uma vez */
  const jaEntrando = leiModo === "ler" && !!leiPintura;
  leiModo = ["ler", "editar", "recitar"].indexOf(modo) >= 0 ? modo : "ler";
  const ed = leiModo === "editar";
  const rec = leiModo === "recitar";
  $("leiTexto").hidden = !ed;
  $("leiLeitura").hidden = ed || rec;
  if ($("leiRecitar")) $("leiRecitar").hidden = !rec;
  /* na tela cheia a barra de marcas some junto: ela é ferramenta de
   * quem está trabalhando o texto, não de quem está lendo */
  if ($("leiMarcas")) $("leiMarcas").hidden = ed || rec || leiCheia;
  if ($("leiVer")) $("leiVer").hidden = ed || rec || !leiVerTem;
  /* =================================================================
   * A CAIXA DE COLAR PRECISA DE ALTURA, E A ALTURA NÃO É DELA
   *
   * O DEFEITO. "#leiTexto" já é "flex:1 1 auto" dentro de um diálogo
   * "flex-direction:column" — deveria esticar. Não esticava, e o motivo
   * é que flex-grow reparte ESPAÇO LIVRE: o diálogo tem "max-height",
   * não "height", então ele se dimensiona pelo conteúdo. No modo LER o
   * conteúdo é a lei inteira e transborda até o teto — parece cheio. No
   * modo EDITAR o conteúdo é um textarea de "rows=14", o diálogo encolhe
   * para caber nele, sobra zero, e não há o que o flex-grow reparta.
   *
   * Por isso o conserto é uma CLASSE NO DIÁLOGO e não uma altura no
   * textarea: dar "height: calc(85vh - 120px)" à caixa acertaria hoje e
   * erraria no dia em que a fila de leis quebrasse para duas linhas —
   * os 120px são a soma, medida a olho, de coisas que mudam de tamanho.
   *
   * dvh e não vh: vh ignora a barra do navegador no telefone, e a caixa
   * nasceria mais alta que a tela.
   * ================================================================= */
  if ($("dlgLeiSeca") && $("dlgLeiSeca").classList) {
    $("dlgLeiSeca").classList.toggle("lei-m-editar", ed);
  }

  [["btnLeiModoLer", "ler"], ["btnLeiModoEditar", "editar"],
   ["btnLeiModoRecitar", "recitar"]].forEach(([id, m]) => {
    const b = $(id);
    /* DENTRO DO GRUPO, o escolhido é preenchido e não só realçado:
     * "btn-min-ok" era a mesma cor do "gravar" ao lado, e a barra
     * mostrava dois botões verdes que não têm nada a ver um com o
     * outro. Num seletor, o estado é qual dos três está ligado. */
    if (b && b.classList) b.classList.toggle("lei-modo-on", leiModo === m);
  });

  if (leiModo === "ler" && !jaEntrando) leiPintarLeitura();
  if (rec) leiPintarRecitar();
  leiPintarEdicaoLivre();
  leiFlutAtualizar();

  /* O FOCO PRECISA ESTAR DENTRO DO PAINEL CERTO.
   *
   * O navegador nem sempre põe o foco dentro do painel da leitura sozinho (o "lado a lado" antigo abria a janela sem
   * ser modal, e ainda acontece ao trocar de modo). Sem foco em
   * lugar nenhum do painel, Page Down e as setas rolam o documento por
   * trás em vez do texto da lei. leiTexto já é um campo (foca sozinho);
   * leiLeitura/leiRecitar são <div>s e precisam de tabIndex para aceitar
   * foco — -1 os tira da ordem de Tab normal, mas continuam focáveis por
   * script, que é só o que se precisa aqui. */
  const painel = ed ? $("leiTexto") : (rec ? $("leiRecitar") : $("leiLeitura"));
  if (painel) {
    if (painel !== $("leiTexto") && !painel.hasAttribute("tabindex")) {
      painel.tabIndex = -1;
    }
    try { painel.focus({ preventScroll: true }); }
    catch (e) { try { painel.focus(); } catch (e2) {} }
  }
}

/* A EDIÇÃO LIVRE DO TEXTO INTEIRO SÓ EXISTE ANTES DA PRIMEIRA GRAVAÇÃO.
 *
 * Com a base já gravada, "editar" deixa de ser um caminho para reescrever
 * o texto colado — vira só uma tela de conferência, somente-leitura. Toda
 * mudança depois disso passa pelo ✏ por artigo (leiEdAbrir/leiEdSalvar,
 * que já grava na camada de alteração) ou por "atualizar para nova
 * versão" (leiAtualizarAbrir). É a aplicação literal do pedido: "o
 * usuário só poderá alterar a camada de leitura e edição". */
function leiEmCamada() {
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  return !!(l && String(l.texto || "").trim());
}

function leiPintarEdicaoLivre() {
  const travado = leiEmCamada();
  const cx = $("leiTexto");
  if (cx) cx.readOnly = travado;
  if ($("leiArquivoBox")) $("leiArquivoBox").hidden = travado || leiModo !== "editar";
  try { leiAltFilaPintar(); } catch (e) {}
  /* "GRAVAR" FICA ATIVO — de propósito, mesmo com a base travada.
   *
   * A trava real já é o campo ser somente-leitura: ninguém senta e
   * reescreve o artigo à mão. Mas o valor do campo pode mudar por OUTRO
   * caminho que não é digitação — marcar um trecho (matMarcarSelecao)
   * grava direto em $("leiTexto").value por JS, mesmo com readOnly, e
   * PRECISA do botão de gravar para persistir (a mesma marcação que
   * "Marcado — ainda não salvo" está pedindo para salvar). Desativar o
   * botão aqui já quebrou isso uma vez: a pessoa marcava, via a cor
   * pintar, clicava em "gravar" e nada acontecia — o clique caía num
   * botão morto. Com o campo travado, gravar só pode persistir esse
   * tipo de mudança mesmo, então não há razão para desativar. */
  const b = $("btnLeiSalvar");
  if (b) {
    b.title = t(travado ? "lei_salvar_travado_ajuda" : "lei_salvar_livre_ajuda");
    /* (19.183.0) com a lei gravada, o texto é só leitura e os grifos se gravam sozinhos (leiGrifoGravar): o botão só
     * aparece enquanto a lei ainda é texto livre (colagem nova) — ou se sobrou algo por gravar */
    b.hidden = travado && !leiSujo;
  }
  const nota = $("leiTextoTravado");
  if (nota) {
    nota.hidden = !(travado && leiModo === "editar");
    if (!nota.hidden) nota.textContent = t("lei_texto_travado");
  }
}

/* (19.183.0) O GRIFO SE GRAVA SOZINHO na lei já gravada: o texto é só leitura, então a única mudança possível no campo é
 * a marca. Gravar a marca é uma escrita leve (só o texto, sem repintar nem avisar): desfazer continua sendo marcar de
 * novo ou limpar as marcas. Numa lei ainda livre (colagem que não foi gravada), nada muda — ela tem o "gravar". */
function leiGrifoGravar() {
  if (!leiAtual || !leiIdAtual || !leiEmCamada()) return false;
  const l = leiDe(leiIdAtual);
  const txt = String($("leiTexto").value || "");
  if (!l || txt === String(l.texto || "")) { leiSujo = false; return false; }
  leiGuardar({ id: l.id, texto: txt });
  leiSujo = false;
  if ($("leiEstado")) $("leiEstado").textContent = t("lei_grifo_salvo");
  if ($("btnLeiSalvar")) $("btnLeiSalvar").hidden = true;
  try { leiReg("gravar", "grifo gravado sozinho", l.nome); } catch (e) {}
  return true;
}

/* A LEITURA, ARTIGO A ARTIGO.
 * Cada artigo vira um bloco com âncora própria — é o que permite rolar
 * até ele, marcar "parei aqui" e gerar lacuna só dele. Um texto corrido
 * não permitiria nenhuma das três. */
/* A CITAÇÃO NO LEITOR — só de leitura; o texto guardado não muda. O artigo que ALTERA outra lei ganha um
 * indicador ("altera a Lei nº 5.172/1966 (CTN) · art. 9º"), e cada trecho citado, uma borda e um selo com o
 * artigo da outra lei ("art. 9º de Lei nº 5.172/1966 · caput sem mudança") e a marca do fim ((NR) nova redação). */
function leiChipsDeAlteracao(a, cit) {
  if (!cit || !cit.blocos) return null;
  const bs = cit.blocos.filter((b) => !b.recusado && b.trechos.length && b.linha >= a.linha && b.linha <= a.linhaFim);
  if (!bs.length) return null;
  const box = document.createElement("div");
  box.className = "lei-alt-chips";
  bs.forEach((b) => {
    const s = document.createElement("span");
    s.className = "lei-alt-chip";
    s.textContent = t(b.alvo ? "lei_alt_chip" : "lei_alt_chip_sem", { lei: b.alvo ? b.alvo.curto : "", arts: leiBlocoArtigosTxt(b, 6) });
    if (b.alvo && b.alvo.bruto) s.title = b.alvo.bruto;
    box.append(s);
  });
  return box;
}

/* =====================================================================
 * CONSULTAR A LEI ALTERADA (G6): a faixa no topo, o "…" que diz o que representa e a janela de consulta.
 * Tudo é leitura: nada aqui grava no texto, no tópico nem no marcador. A lei consultada vem da BIBLIOTECA — não precisa estar
 * ligada ao tópico. O app SUGERE a lei; quem decide é a pessoa (a escolha fica guardada na lei que altera: l.alvos).
 * ===================================================================== */
let leiRecebidasAtual = null;       /* o caminho de volta da leitura atual: { mapa, adct } */
let leiAlvoCtx = null;              /* { porCurto: { "Constituição Federal": { cands, escolhida, lei, artigos, ... } } } da leitura atual */
const leiLacunasReg = {};           /* id do "…" → o que ele representa (para a expansão e a consulta) */
const leiAlvoSessao = {};           /* escolha sem lei gravada ainda (colagem inicial) */

function leiAlvosCtx(l, cit) {
  if (!cit || !cit.blocos) return null;
  const porCurto = {};
  const biblioteca = (typeof leisLista === "function" ? leisLista() : []).filter((x) => !l || x.id !== l.id);
  cit.blocos.forEach((b) => {
    if (b.recusado || !b.alvo || !b.alvo.curto || !b.trechos.length) return;
    const cu = b.alvo.curto;
    if (!porCurto[cu]) {
      const cands = leiAlvosCandidatos(b.alvo, biblioteca);
      const pref = (l && l.alvos && l.alvos[cu]) || leiAlvoSessao[(l ? l.id : "") + "|" + cu] || "";
      const esc = cands.find((c) => c.id === pref) || cands[0] || null;
      porCurto[cu] = { curto: cu, cands, sugerida: cands[0] || null, escolhida: esc, decidida: !!(pref && esc && esc.id === pref),
        lei: esc ? leiDe(esc.id) : null, artigos: 0 };
    }
    b.trechos.forEach((tr) => { porCurto[cu].artigos += tr.artigos.length; });
  });
  return Object.keys(porCurto).length ? { porCurto } : null;
}
/* o selo do artigo da lei ALTERADA: "alterado por EC 132/2023 · art. 1º" — clique abre a emenda no artigo que o altera */
function leiChipsRecebidos(a, rc) {
  if (!rc || !rc.mapa) return null;
  const dentroAdct = !!rc.adct && a.indice >= rc.adct.de && a.indice <= rc.adct.ate;
  const lista = (rc.mapa[(dentroAdct ? "adct" : "corpo") + "|" + a.num] || []).concat(rc.mapa["tudo|" + a.num] || []);
  if (!lista.length) return null;
  const box = document.createElement("div");
  box.className = "lei-alt-chips lei-alt-recebidas";
  lista.forEach((x) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "lei-alt-chip lei-alt-chip-rec";
    b.textContent = t("lei_alt_recebida", { e: x.curto, a: x.rotulo });
    b.title = t("lei_alt_recebida_tip", { e: x.nome });
    b.onclick = () => { try { leiAbrirNoArtigo("", "", x.id, x.num); } catch (e) {} };
    box.append(b);
  });
  return box;
}
function leiAlvoEscolher(curto, id) {
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  if (l) leiGuardar({ id: l.id, alvos: Object.assign({}, l.alvos || {}, { [curto]: id }) });
  else leiAlvoSessao["|" + curto] = id;
  try { leiReg("consulta", "lei consultada escolhida", curto + " → " + ((leiDe(id) || {}).nome || id)); } catch (e) {}
  leiPintar();
}
/* (19.183.0) AS LEIS QUE ESTA ALTERA NÃO OCUPAM MAIS A LEITURA. Eram uma faixa larga acima do Art. 1º (com "ver todas"
 * acima de três leis); agora são um selo na linha da procedência ("↗ altera 4 leis · 4 fora da biblioteca") e a lista,
 * inteira, num pop-over que abre no toque. O selo de cada artigo ("altera a Lei X · art. 9º") continua no artigo. */
let leiAlvoCtxDe = "";              /* de que lei é o leiAlvoCtx (a procedência pinta antes da leitura) */
function leiAlvoSeloPintar() {
  const velho = $("btnLeiAlvoSelo");
  if (velho && velho.parentNode && velho.parentNode.removeChild) velho.parentNode.removeChild(velho);
  const ctx = leiAlvoCtx, cx = $("leiProc");
  if (!ctx || !cx || cx.hidden || !leiIdAtual || leiAlvoCtxDe !== leiIdAtual) return null;
  const curtos = Object.keys(ctx.porCurto);
  const fora = curtos.filter((cu) => !ctx.porCurto[cu].cands.length).length;
  const b = document.createElement("button");
  b.type = "button";
  b.id = "btnLeiAlvoSelo";
  b.className = "btn-min lei-alvo-selo" + (fora ? " lei-alvo-falta" : "");
  b.textContent = (curtos.length === 1 ? t("lei_alvo_selo_1", { lei: curtos[0] }) : t("lei_alvo_selo", { n: curtos.length }))
    + (fora ? " · " + t("lei_alvo_selo_fora", { m: fora }) : "");
  b.title = t("lei_alvo_faixa_tip");
  if (b.setAttribute) b.setAttribute("aria-haspopup", "true");
  b.onclick = () => leiGaveta("leiFaixaAlvo");
  cx.append(b);
  return b;
}
/* uma linha da faixa: "esta lei ALTERA a Constituição Federal…", qual lei será consultada e o que fazer se não há */
function leiFaixaAlvoLinha(cu, p) {
  const lin = document.createElement("div");
  lin.className = "lei-faixa-lin";
  lin.title = t("lei_alvo_faixa_tip");
  const tx = document.createElement("span");
  tx.textContent = t("lei_alvo_faixa", { lei: cu, n: p.artigos });
  lin.append(tx);
  if (p.cands.length) {
    const sel = document.createElement("select");
    sel.className = "lei-faixa-sel";
    sel.title = t("lei_alvo_sel_tip");
    p.cands.forEach((c) => {
      const o = document.createElement("option");
      o.value = c.id;
      o.textContent = c.nome + (c.confianca === "alta" ? "" : " (" + t("lei_alvo_media") + ")");
      sel.append(o);
    });
    sel.value = p.escolhida.id;
    sel.onchange = () => leiAlvoEscolher(cu, sel.value);
    const nota = document.createElement("span");
    nota.className = "nota";
    nota.textContent = t(p.decidida ? "lei_alvo_decidida" : "lei_alvo_sugerida", { m: p.escolhida.motivo });
    nota.title = p.escolhida.motivo;
    lin.append(sel, nota);
  } else {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn-min";
    b.textContent = t("lei_alvo_adicionar");
    b.title = t("lei_alvo_adicionar_tip", { lei: cu });
    b.onclick = () => { if (typeof leiBibAbrir === "function") leiBibAbrir(); };
    const nota = document.createElement("span");
    nota.className = "nota";
    nota.textContent = t("lei_alvo_ausente", { lei: cu });
    lin.append(nota, b);
  }
  return lin;
}
function leiFaixaAlvoPintar(ctx) {
  const box = $("leiFaixaAlvo");
  if (!box) return;
  box.innerHTML = "";
  if (!ctx) box.hidden = true;
  leiAlvoSeloPintar();
  if (!ctx) return;
  /* o pop-over traz a lista inteira, uma linha por lei alterada */
  Object.keys(ctx.porCurto).forEach((cu) => { box.append(leiFaixaAlvoLinha(cu, ctx.porCurto[cu])); });
}
/* o "…" de um artigo citado: com o alvo achado, ele diz a que dispositivos corresponde ("= §§ 1º a 3º · art. 43 de Constituição Federal") */
function leiLacunaChip(id, reg) {
  const lac = reg.lacuna;
  if (!lac.n) return '<span class="lei-lacuna lei-lacuna-vazia" title="' + matEscapar(t("lei_lac_vazia_tip")) + '">…</span>';
  const rot = t("lei_lac_de", { d: lac.descricao, a: reg.numCru, lei: reg.alvoCurto });
  return '<span class="lei-lacuna" role="button" tabindex="0" data-lac="' + id + '" title="' + matEscapar(t("lei_lac_tip")) + '">… ' + matEscapar("= " + rot) + "</span>";
}
function leiLacunaClique(ev) {
  let el = ev && ev.target;
  while (el && !(el.getAttribute && el.getAttribute("data-lac"))) el = el.parentNode;
  if (!el) return false;
  const id = el.getAttribute("data-lac");
  const reg = leiLacunasReg[id];
  if (!reg) return false;
  let ancora = el;
  while (ancora.parentNode && ancora.tagName !== "P" && !(ancora.className && /lei-citacao/.test(ancora.className))) ancora = ancora.parentNode;
  if (!ancora.parentNode) ancora = el;
  const pai = ancora.parentNode;
  const ja = Array.from(pai.children || []).find((x) => x.getAttribute && x.getAttribute("data-para") === id);
  if (ja) { pai.removeChild(ja); return true; }
  const box = document.createElement("div");
  box.className = "lei-lac-aberta";
  box.setAttribute("data-para", id);
  const cab = document.createElement("div");
  cab.className = "lei-lac-cab";
  cab.textContent = t("lei_lac_cab", { d: reg.lacuna.descricao, a: reg.numCru, lei: reg.alvoCurto });
  box.append(cab);
  reg.lacuna.entradas.forEach((e) => {
    const lin = document.createElement("div");
    lin.className = "lei-lac-lin";
    lin.style.paddingLeft = (Math.max(0, (e.nivel || 1) - 1) * 14) + "px";
    lin.textContent = ((e.rotulo ? e.rotulo + " " : "") + String(e.texto || "")).trim();
    box.append(lin);
  });
  const bt = document.createElement("button");
  bt.type = "button";
  bt.className = "btn-min lei-lac-bt";
  bt.textContent = t("lei_lac_artigo");
  bt.title = t("lei_lac_artigo_tip");
  bt.onclick = () => leiConsultaAbrir(reg);
  box.append(bt);
  pai.insertBefore(box, ancora.nextSibling);
  try { leiReg("consulta", "trecho omitido aberto", reg.alvoCurto + " art. " + reg.numCru + " · " + reg.lacuna.descricao); } catch (e) {}
  return true;
}
/* a janela de consulta: o artigo INTEIRO da lei alterada, com o que a emenda escreve destacado e o resto em cinza */
function leiConsultaAbrir(reg) {
  const alvoLei = leiDe(reg.leiAlvoId);
  const art = alvoLei ? leiArtigoDoAlvo(alvoLei, reg.alvoCurto, reg.num) : null;
  if (!art) return false;
  const c = leiArtigoParaConsulta(reg.corpo, art.texto);
  $("leiConsultaTit").textContent = t("lei_cons_tit", { a: reg.numCru, lei: reg.alvoCurto });
  $("leiConsultaSub").textContent = t("lei_cons_sub", { l: alvoLei.nome, d: alvoLei.consultadaEm || alvoLei.versao || "—" });
  $("leiConsultaAviso").textContent = t(c.incorpora ? "lei_cons_incorpora" : (c.mesclou ? "lei_cons_previa" : "lei_cons_sem_mudanca"));
  const cx = $("leiConsultaCorpo");
  cx.innerHTML = "";
  c.dispositivos.forEach((d) => {
    const lin = document.createElement("div");
    lin.className = "lei-cons-lin lei-cons-" + d.etiqueta;
    lin.style.paddingLeft = (Math.max(0, (d.nivel || 1) - 1) * 14) + "px";
    const tx = document.createElement("span");
    tx.textContent = ((d.rotulo ? d.rotulo + " " : "") + String(d.texto || "")).trim();
    lin.append(tx);
    /* só o que a emenda ESCREVE leva etiqueta; o resto é cinza (a legenda está no aviso do topo) */
    if (d.etiqueta === "alterado") {
      const tag = document.createElement("small");
      tag.className = "lei-cons-tag";
      tag.textContent = " · " + t("lei_cons_tag_alterado");
      lin.append(tag);
    }
    cx.append(lin);
  });
  try { leiReg("consulta", "consulta à lei alterada", reg.alvoCurto + " art. " + reg.numCru + " · " + alvoLei.nome); } catch (e) {}
  abrirModal("dlgLeiConsulta");
  return true;
}

function leiCitacaoHtml(L, ini, fim, a, b, tr) {
  const lei = b.alvo ? b.alvo.curto : t("lei_cit_lei_outra");
  const cortes = tr.artigos.map((x) => x.linha - a.linha).filter((k) => k >= ini && k <= fim);
  if (!cortes.length || cortes[0] !== ini) cortes.unshift(ini);
  let html = "";
  cortes.forEach((k, i) => {
    const ate = i + 1 < cortes.length ? cortes[i + 1] - 1 : fim;
    const ar = tr.artigos.filter((x) => x.linha - a.linha === k)[0];
    const cab = ar ? t(ar.semMudanca ? "lei_cit_cab_sem" : "lei_cit_cab", { a: ar.numCru, lei }) : "";
    let seg = L.slice(k, ate + 1).join("\n");
    const segOrig = seg;
    let chipInfo = null;
    const pAlvo = leiAlvoCtx && b.alvo ? leiAlvoCtx.porCurto[b.alvo.curto] : null;
    if (pAlvo && pAlvo.lei && ar) {
      try {
        const artAlvo = leiArtigoDoAlvo(pAlvo.lei, b.alvo.curto, ar.num);
        if (artAlvo) {
          const info = leiLacunasDoBloco(seg, artAlvo.texto);
          if (info.casou && info.lacunas.length) {
            let n = 0;
            seg = seg.replace(new RegExp(LEI_RE_OMISSAO.source, "g"), () => "⟦LAC" + (n++) + "⟧").replace(/(^|\n)\.\s+(⟦LAC)/g, "$1$2");
            chipInfo = { info };
          }
        }
      } catch (e) { chipInfo = null; seg = segOrig; }
    }
    let corpoHtml = matParaHtml(leiSemPontilhado(seg));
    if (chipInfo) {
      corpoHtml = corpoHtml.replace(/⟦LAC(\d+)⟧/g, (m, i) => {
        const lac = chipInfo.info.lacunas[Number(i)];
        if (!lac) return "…";
        const id = "lac" + b.linha + "_" + ar.num + "_" + i;
        leiLacunasReg[id] = { alvoCurto: b.alvo.curto, num: ar.num, numCru: ar.numCru, leiAlvoId: pAlvo.escolhida.id, lacuna: lac, corpo: segOrig };
        return leiLacunaChip(id, leiLacunasReg[id]);
      });
    }
    html += '<div class="lei-citacao">' + (cab ? '<div class="lei-cit-cab">' + matEscapar(cab) + "</div>" : "")
      + corpoHtml
      + (ate === fim && tr.marca ? '<div class="lei-cit-fim">' + matEscapar(t("lei_cit_fim_" + tr.marca.toLowerCase())) + "</div>" : "")
      + "</div>";
  });
  return html;
}

/* o § / inciso / alínea que consta como revogado ou vetado no texto: o parágrafo fica esmaecido */
const leiOptLinhaRev = { classeDaLinha: (s) => (leiRevogacaoDaLinha(s) ? "lei-linha-rev" : "") };

function leiCorpoHtml(a, cit) {
  const base = () => matParaHtml(leiSemPontilhado(a.texto), null, leiOptLinhaRev);
  if (!cit || !cit.blocos || a.alterado || a.revogado) return base();
  const itens = [];
  cit.blocos.forEach((b) => {
    if (b.recusado) return;
    b.trechos.forEach((tr) => { if (tr.ini >= a.linha && tr.fim <= a.linhaFim) itens.push({ b, tr }); });
  });
  if (!itens.length) return base();
  itens.sort((x, y) => x.tr.ini - y.tr.ini);
  const L = String(a.texto).split("\n");
  const peca = (de, ate) => matParaHtml(leiSemPontilhado(L.slice(de, ate).join("\n")), null, leiOptLinhaRev);
  let html = "", pos = 0;
  itens.forEach(({ b, tr }) => {
    const ini = tr.ini - a.linha, fim = tr.fim - a.linha;
    if (ini < pos || fim >= L.length) return;
    if (ini > pos) html += peca(pos, ini);
    html += leiCitacaoHtml(L, ini, fim, a, b, tr);
    pos = fim + 1;
  });
  if (pos < L.length) html += peca(pos, L.length);
  return html;
}

/* (v18.90.0) OS CARTÕES DE CADA ARTIGO (etiqueta <lei>-art<n> ou citação no texto do cartão — a mesma conta da
 * Cobertura "por lei"). Guardado enquanto a lei e a biblioteca de cartões não mudam: a leitura repinta muito. */
let leiCartMemo = null;
function leiCartoesPorArtigo(l) {
  if (!l || typeof cqLerBiblioteca !== "function" || typeof covLeiArtigosDoCartao !== "function") return new Map();
  let notas = [];
  try { notas = cqLerBiblioteca(); } catch (e) { notas = []; }
  let tam = 0;
  notas.forEach((n) => { const c = n.card || {}; tam = (tam * 31 + String(c.front || "").length * 7 + String(c.back || "").length + (c.tags || []).length) | 0; });
  const sig = l.id + "|" + String(l.texto || "").length + "|" + JSON.stringify(l.alteracoes || {}).length + "|" + notas.length + "|" + tam;
  if (leiCartMemo && leiCartMemo.sig === sig) return leiCartMemo.mapa;
  const leis = typeof leisLista === "function" ? leisLista() : [];
  const mapa = new Map();
  notas.forEach((n) => {
    let nums = [];
    try { nums = covLeiArtigosDoCartao(n, l, leis); } catch (e) { nums = []; }
    nums.forEach((num) => { if (!mapa.has(num)) mapa.set(num, []); mapa.get(num).push(n); });
  });
  leiCartMemo = { sig, mapa };
  return mapa;
}

function leiPintarLeitura() {
  const cx = $("leiLeitura");
  if (!cx) return;
  /* uma pintura nova cancela a que ainda estiver em andamento (ver
   * leiPinturaProgressiva): as duas escreveriam no mesmo painel */
  leiPinturaCancelar();
  const progressivo = leiAdiarPintura;
  leiAdiarPintura = false;
  cx.innerHTML = "";
  cx.style.fontSize = leiFonte + "px";
  const bruto = String($("leiTexto").value || "");
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  /* COM LEI GRAVADA, a leitura sempre mostra o texto VIGENTE — base mais
   * o que a camada de alteração registrou (leiArtigosEfetivos). Sem lei
   * ainda (colagem inicial, l é null), não há camada nenhuma para somar:
   * o que se lê é exatamente o que está sendo digitado.
   *
   * A BASE VEM DO CAMPO AO VIVO (bruto), NÃO DE l.texto GRAVADO.
   * Marcar um trecho (matMarcarSelecao) muda só $("leiTexto").value —
   * de propósito não grava a cada clique, para dar chance de desistir
   * (ver o comentário em matMarcarSelecao). Ler l.texto aqui faria a
   * marca recém-criada ficar invisível até a próxima gravação: quem
   * marcasse não veria a cor pintar. l.alteracoes continua vindo do
   * registro gravado — essa camada só muda por um fluxo que já grava
   * sozinho (leiArtigoAlterar/leiAtualizarAplicar), nunca por digitação
   * solta, então não tem o mesmo problema. */
  const arts = l ? leiArtigosEfetivos(Object.assign({}, l, { texto: bruto }))
                 : leiArtigos(bruto);
  leiArtsVivos = arts;
  /* as citações de outras leis (só se há uma linha que abre com aspas + "Art."): o custo é zero nas demais */
  const cit = /^\s*[“"«]\s*Art/m.test(bruto) ? leiLerCitacoes(bruto.split("\n"), l ? leiOpcDaLei(l).recusados : {}) : null;
  try { leiAlvoCtx = leiAlvosCtx(l, cit); } catch (e) { leiAlvoCtx = null; }
  leiAlvoCtxDe = l ? l.id : "";
  leiRecebidasAtual = null;
  try { if (l && !leiAlvoCtx) leiRecebidasAtual = { mapa: leiAlteracoesRecebidas(Object.assign({}, l, { texto: bruto })), adct: leiSecoes(bruto).adct }; } catch (e) { leiRecebidasAtual = null; }
  leiFaixaAlvoPintar(leiAlvoCtx);
  leiPareiIdx = l ? leiIndiceDoMarcador(l, arts) : -1;
  leiFlutAtivo = !!l;
  /* a estatística é calculada UMA vez para a lei inteira: fazer a conta
   * dentro do laço releria o banco de questões a cada artigo */
  const ranking = {};
  let rankingFeito = false;
  const prepararRanking = () => {
    if (rankingFeito) return;
    rankingFeito = true;
    try { leiRanking(leiIdAtual).forEach((r) => { ranking[r.num] = r; }); }
    catch (e) {}
  };

  if (!arts.length) {
    const p = document.createElement("p");
    p.className = "nota";
    /* texto colado que não tem artigo nenhum ainda é texto: mostrar o
     * que existe é melhor que uma tela vazia dizendo "cole a lei" */
    p.innerHTML = matParaHtml(bruto) || t("lei_vazia");
    cx.append(p);
    return;
  }
  /* (19.172.0) "lei inteira / só os que caem / só onde erro": a conta é a do placar por artigo (o mesmo do mapa) */
  try { prepararRanking(); leiVerPintar(ranking); } catch (e) {}

  let divisao = "";
  /* quais números já foram desenhados: a Constituição repete quase todos
   * entre o corpo e o ADCT, e é isso que decide o id de cada bloco */
  const vistos = {};
  let cartMapa = null;
  const desenhar = (a) => {
    /* o marcador VIVO, e não o do começo da pintura: numa lei grande que ainda está entrando na
     * tela a pessoa pode marcar, e os artigos que faltam nascem já sabendo */
    const ehMarcado = a.indice === leiPareiIdx;
    const ehCont = leiPareiIdx >= 0 && a.indice === leiPareiIdx + 1;
    if (a.divisao && a.divisao !== divisao) {
      divisao = a.divisao;
      const h = document.createElement("div");
      h.className = "lei-div";
      h.textContent = divisao;
      cx.append(h);
    }

    /* A BORDA LATERAL DIZ ONDE ESTÁ O PERIGO, sem que se leia nada.
     *
     * Na véspera da prova ninguém relê 115 artigos: percorre procurando
     * o que já derrubou. Essa informação já existia — o aviso "cai nas
     * suas questões" embaixo do artigo —, mas ela só aparece DEPOIS de
     * se chegar ao artigo e ler até o fim dele. A borda aparece antes,
     * de relance, enquanto se rola. */
    const risco = ranking[a.num];
    const bloco = document.createElement("div");
    bloco.className = "lei-art"
      + (ehMarcado ? " lei-art-parei" : "")
      + (risco && risco.erros > risco.acertos ? " lei-art-perigo"
         : (risco && risco.prova ? " lei-art-caiu" : ""))
      /* (19.172.0) para o filtro de leitura: cai nas suas questões (ou caiu em prova) / você erra mais do que acerta */
      + (leiVerCai(risco) ? " lei-art-q" : "") + (leiVerErra(risco) ? " lei-art-erro" : "")
      /* (19.189.0) ★ importante para o edital (IA ou você) */
      + (leiImpDe(a.num) ? " lei-art-imp" : "");
    /* =================================================================
     * O NÚMERO DO ARTIGO NÃO É CHAVE ÚNICA
     *
     * Parece que é, e é assim em toda lei ordinária. Não é na
     * Constituição: o corpo vai do art. 1º ao 250, e o ADCT recomeça do
     * art. 1º. Colada inteira do Planalto, ela tem DOIS art. 5º, dois
     * art. 42, dois de quase tudo até o 97.
     *
     * Enquanto o id era só o número, os dois blocos nasciam com o MESMO
     * id — HTML inválido — e "$" devolve sempre o primeiro. Ir ao art.
     * 5º do ADCT levava ao art. 5º da Constituição, silenciosamente, e o
     * texto que aparecia era plausível o bastante para ninguém
     * desconfiar. É o mesmo estrago da marca que caía na ocorrência
     * errada.
     *
     * A PRIMEIRA OCORRÊNCIA GUARDA O ID PELO NÚMERO; as repetidas ganham
     * id pelo ÍNDICE. Assim:
     *  · quem só tem o número na mão — a citação do comentário, "onde
     *    parei", o ranking — continua chamando leiIrArtigo("5") e cai no
     *    art. 5º do CORPO, que é o que a banca cita;
     *  · quem sabe qual ocorrência quer — a grade, que montou a lista a
     *    partir de leiArtigos — passa o índice junto e acerta o ADCT.
     *
     * Um id só por elemento é o que o HTML permite, e por isso são dois
     * NOMES e não dois atributos: getElementById é o único caminho que o
     * aplicativo usa para achar nó, e querySelector não é alternativa
     * aqui porque o simulador dos testes devolve um nó genérico para
     * qualquer seletor — a asserção passaria sem provar nada.
     * ================================================================= */
    /* os cartões vão para a PRIMEIRA ocorrência do número (o corpo; o ADCT da CF repete números) */
    const primeiraOc = !vistos[a.num];
    bloco.id = vistos[a.num]
      ? "leiArtI_" + a.indice
      : "leiArt_" + a.num.replace(/[^A-Z0-9-]/gi, "");
    vistos[a.num] = true;

    const cab = document.createElement("div");
    cab.className = "lei-art-cab";

    /* O NÚMERO DO ARTIGO É O MARCADOR.
     *
     * Antes havia um botão "parei aqui" em CADA artigo. Numa lei de 115
     * artigos isso são 115 alvos disputando espaço com o texto — e o
     * cabeçalho de cada artigo ficava mais pesado que alguns artigos.
     *
     * O número já estava lá, já é único, já é o endereço. Clicar nele
     * marca. Zero elementos novos na tela, mesma capacidade. */
    const rot = document.createElement("button");
    rot.className = "lei-art-num" + (ehMarcado ? " lei-art-num-parei" : "");
    rot.textContent = a.rotulo + (ehMarcado ? " " + t("lei_aqui_sinal") : "");
    rot.title = ehMarcado ? t("lei_aqui_ajuda") : t("lei_parar_aqui_ajuda");
    rot.type = "button";
    /* PARA QUEM NÃO VÊ A COR. O marcador se anuncia por três meios: a
     * cor da borda, o sinal no rótulo e — só agora — o aria-current,
     * que é o único que um leitor de tela entende. "location" é o valor
     * certo: não é a página atual nem um passo de um processo; é o
     * ponto do documento em que a pessoa está. */
    if (ehMarcado) rot.setAttribute("aria-current", "location");
    else if (rot.removeAttribute) rot.removeAttribute("aria-current");
    rot.onclick = () => {
      /* clicar de novo no artigo já marcado TIRA o marcador: sem isso, a
       * única forma de desmarcar seria marcar outro artigo qualquer.
       * Muda NO LUGAR (leiMarcadorMudar): repintar a lei inteira devolvia a leitura ao topo. */
      leiMarcadorMudar(a.indice === leiPareiIdx ? null : a);
    };
    cab.append(rot);
    /* A BANDEIRINHA: o gesto de marcar precisa ser VISÍVEL. O número sozinho parece título, e só
     * o tooltip (que o celular não tem) dizia que era o botão. É um ícone, não 115 pílulas. */
    const flag = document.createElement("button");
    flag.type = "button";
    flag.className = "lei-art-flag";
    flag.textContent = "⚑";
    flag.title = t("lei_flag_ajuda", { a: a.numCru });
    flag.setAttribute("aria-label", t("lei_flag_ajuda", { a: a.numCru }));
    flag.hidden = ehMarcado;
    flag.onclick = () => leiMarcadorMudar(a);
    cab.append(flag);
    /* (v18.90.0) quantos cartões este artigo tem — e estudá-los dali mesmo */
    if (l && primeiraOc) {
      if (!cartMapa) cartMapa = leiCartoesPorArtigo(l);
      const ns = cartMapa.get(a.num) || [];
      if (ns.length) {
        const cb = document.createElement("button");
        cb.type = "button";
        cb.className = "lei-art-cart";
        cb.textContent = "🃏 " + ns.length;
        cb.title = t("lei_art_cart_tip", { n: ns.length, a: a.rotulo });
        cb.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); estcAbrirLista(ns, { rotulo: l.nome + " · " + a.rotulo }); };
        cab.append(cb);
      }
    }
    bloco._lei = { num: a.num, numCru: a.numCru, indice: a.indice, rotulo: a.rotulo, rot, flag, cab, marcado: ehMarcado };
    if (ehCont) leiArtContAplicar(bloco, true);

    /* SELO DE ALTERADO/REVOGADO — a camada de leitura e edição não é
     * invisível: quem lê precisa saber, de relance, que aquele artigo não
     * é mais a redação original, e por qual norma. Clicar mostra a
     * redação de origem, sem escondê-la em lugar nenhum. */
    if (a.alterado || a.revogado) {
      const selo = document.createElement("button");
      selo.type = "button";
      selo.className = "lei-selo-alt" + (a.revogado ? " lei-selo-revogado" : "");
      selo.textContent = t(a.revogado ? "lei_selo_revogado" : "lei_selo_alterado",
                           { f: a.fonteAlteracao || "?" });
      if (a.textoOriginal || a.revogado) {
        selo.title = t("lei_selo_ver_original");
        selo.onclick = () => uiAlert((a.textoOriginal || a.corpo || "").slice(0, 4000));
      }
      cab.append(selo);
    }
    /* O ARTIGO QUE CONSTA COMO REVOGADO/VETADO NO PRÓPRIO TEXTO: selo e esmaecido. Só identificação — o texto
     * continua guardado e visível, e a camada de alteração (acima), quando existe, manda. */
    if (a.revogacao && !a.alterado && !a.revogado) {
      const selo = document.createElement("span");
      selo.className = "lei-selo-alt lei-selo-revogado lei-selo-txt";
      selo.textContent = t("lei_selo_txt_" + a.revogacao.tipo) + (a.revogacao.fonte ? " · " + a.revogacao.fonte : "");
      selo.title = t("lei_selo_txt_ajuda");
      cab.append(selo);
      bloco.classList.add("lei-art-rev");
    }
    /* o artigo tem texto, mas alguns dos seus parágrafos/incisos/alíneas constam como revogados ou vetados */
    if (a.dispRevogados && !a.revogacao && !a.revogado) {
      const dr = document.createElement("span");
      dr.className = "lei-art-disp-rev";
      dr.textContent = t("lei_art_disp_rev", { n: a.dispRevogados });
      dr.title = t("lei_art_disp_rev_ajuda", { n: a.dispRevogados });
      cab.append(dr);
    }

    const bCloze = document.createElement("button");
    bCloze.className = "btn-min lei-art-b";
    bCloze.textContent = t("lei_cloze_art");
    bCloze.title = t("lei_cloze_art_ajuda");
    bCloze.onclick = () => leiClozeAbrir(a);

    /* editar ESTE artigo, sem abrir a lei inteira num campo de texto */
    const bEd = document.createElement("button");
    bEd.className = "btn-min lei-art-b";
    bEd.textContent = t("lei_art_editar");
    bEd.title = t("lei_art_editar_ajuda");
    bEd.onclick = () => leiEdAbrir(a.num, "alteracao");

    /* (19.163.0) ✎ corrigir um erro de leitura deste artigo (sem virar "alteração da lei") */
    const bCorr = document.createElement("button");
    bCorr.className = "btn-min lei-art-b";
    bCorr.textContent = "✎";
    bCorr.title = t("lei_art_corr_bt_tip");
    bCorr.setAttribute("aria-label", t("lei_art_corr_bt_tip"));
    bCorr.onclick = () => leiEdAbrir(a.num, "correcao");
    const seloCorr = l && typeof leiCorrSeloEl === "function" ? leiCorrSeloEl(l, a) : null;
    if (seloCorr) cab.append(seloCorr);

    /* A NOTA — "do que trata este artigo", em poucas palavras. Ela é o
     * que ajuda a reconhecer uma citação sem abrir a lei: "art. 151" não
     * diz nada de cabeça, "art. 151 — isenção na exportação" diz. */
    const temNota = l ? leiNotaDeEm(l, a.num) : "";
    const bNota = document.createElement("button");
    bNota.className = "btn-min lei-art-b" + (temNota ? " lei-art-b-nota" : "");
    bNota.textContent = temNota ? "📝" : t("lei_nota_add");
    bNota.title = temNota || t("lei_nota_add_ajuda");
    bNota.onclick = () => leiNotaAbrir(a);

    /* (19.189.0) ★ importante: tocar marca ou tira (o motivo, quando há, no balão) */
    const imp = leiImpDe(a.num);
    const bImp = document.createElement("button");
    bImp.type = "button";
    bImp.className = "btn-min lei-art-b lei-art-imp-b" + (imp ? " lei-art-imp-on lei-art-imp-" + (imp.de === "ia" ? "ia" : "voce") : "");
    bImp.textContent = imp ? "★" : "☆";
    bImp.title = imp ? t(imp.de === "ia" ? "li_estrela_ia" : "li_estrela_voce") + (imp.motivo ? " — " + imp.motivo : "") : t("li_estrela_add");
    bImp.setAttribute("aria-label", bImp.title);
    bImp.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); if (typeof liAlternar === "function") liAlternar(a.num); };
    cab.append(bCloze, bEd, bCorr, bNota, bImp);
    const chips = leiChipsDeAlteracao(a, cit);
    const recebidas = leiChipsRecebidos(a, leiRecebidasAtual);

    const corpo = document.createElement("div");
    corpo.className = "lei-art-txt" + (a.revogacao && !a.alterado && !a.revogado ? " lei-art-txt-rev" : "");
    corpo.innerHTML = leiCorpoHtml(a, cit);

    /* VER A NOTA ANTES DE CLICAR. A marca "nota" carrega texto — sem
     * mostrar ele em algum lugar, a única forma de saber o que foi
     * escrito é clicar e abrir o editor, que é exatamente o que o
     * pedido de baixo tira do caminho (clicar abre um MENU, não o
     * editor direto). O title já é a dica nativa do navegador (mouse
     * parado em cima, ou toque longo no celular) — sem componente novo. */
    if (l) {
      corpo.querySelectorAll('mark[data-marca="nota"]').forEach((mk) => {
        const nota = leiNotaTrechoDeEm(l, mk.textContent || "");
        if (nota) mk.title = nota.texto;
      });
    }

    /* CITAÇÃO DENTRO DA PRÓPRIA LEI TAMBÉM VIRA LINK — "nos termos do
     * art. 5º da Lei 8.666" passa a abrir um preview daquele artigo,
     * sem sair da leitura atual (ver leiLigarCitacoesEm). */
    leiLigarCitacoesEm(corpo, a.num, false, l);
    try { leiRelativasResolver(corpo, a); } catch (e) {}
    /* (19.218.0) ao lado de cada referência, o que ela diz (a nota ou o trecho): sem voltar no texto para lembrar */
    try { leiGlosasPintar(corpo, l); } catch (e) {}

    bloco.append(cab);
    if (chips) bloco.append(chips);
    if (recebidas) bloco.append(recebidas);
    bloco.append(corpo);

    /* A NOTA DE ESTUDO DO PARECER — quando a mudança veio com explicação
     * (da IA, no fluxo de atualização), ela mora aqui: embaixo do artigo,
     * onde a dúvida sobre "por que mudou" acontece. */
    if (a.explicacao) {
      const nt = document.createElement("div");
      nt.className = "lei-nota-explica nota";
      nt.textContent = t("lei_nota_explica") + " — " + a.explicacao;
      bloco.append(nt);
    }

    /* AVISO DO ARTIGO QUE MAIS CAI.
     * O ranking já existia, mas numa janela à parte — e quem está lendo a
     * lei não vai abrir outra tela para conferir se aquele artigo é
     * cobrado. A informação tem de estar onde o olho já está: embaixo do
     * artigo, no momento em que ele está sendo lido.
     *
     * O texto é deliberadamente modesto. Não diz "este é dos mais
     * cobrados do país" — a amostra é o banco de questões da própria
     * pessoa, e prometer mais do que se sabe é o começo de estudar a
     * coisa errada com confiança. */
    const est = ranking[a.num];
    if (est) {
      const av = document.createElement("div");
      av.className = "lei-art-cai"
        + (est.erros > est.acertos ? " lei-art-cai-erro" : "");
      const partes = [];
      if (est.questoes) partes.push(t("lei_cai_questoes", { n: est.questoes }));
      if (est.prova) partes.push(t("lei_cai_prova", { n: est.prova }));
      if (est.erros || est.acertos) {
        partes.push(t("lei_cai_placar", { e: est.erros, a: (est.acertosN || 0) + (est.chutes || 0) }));
      }
      if (est.incisos.length) {
        partes.push(t("lei_cai_incisos", { i: est.incisos.join(", ") }));
      }
      av.textContent = t("lei_cai_aviso") + " " + partes.join(" · ");
      bloco.append(av);
    }

    cx.append(bloco);
  };

  /* LEI PEQUENA: síncrona, como sempre foi. LEI GRANDE ABRINDO: o diálogo
   * abre primeiro, com o andamento à vista, e os artigos entram em
   * pedaços (ver leiPinturaProgressiva). Repintar depois (marcar, parei
   * aqui, trocar de modo) é sempre síncrono: a pessoa já está dentro. */
  /* JÁ FOI DESENHADA ANTES, EXATAMENTE ASSIM? Só lei grande e só com lei
   * gravada. A pergunta barata vem primeiro (há entrada desta lei?): na
   * primeira abertura ninguém paga o custo de montar a chave. */
  const grande = !!l && arts.length > LEI_GRANDE;
  /* lei grande: o navegador só desenha o que está na tela (content-visibility,
   * ver .lei-cv no CSS); e leiIrArtigo sabe que ali o salto precisa de cuidado */
  if (cx.classList) cx.classList.toggle("lei-cv", arts.length > LEI_GRANDE);
  const chaveFn = () => leiChavePintura(l, bruto, ranking);
  if (grande && leiCache.some((e) => e.id === l.id)) {
    prepararRanking();
    const nos = leiCacheLer(l.id, chaveFn());
    if (nos) { nos.forEach((n) => cx.append(n)); leiMarcadorEmTodos(leiPareiIdx); return; }
  }
  if (progressivo && arts.length > LEI_GRANDE) {
    leiPinturaProgressiva(arts, desenhar, prepararRanking, l ? l.nome : "",
      grande ? () => leiCacheGuardar(l.id, chaveFn(), Array.from(cx.children)) : null);
    return;
  }
  prepararRanking();
  arts.forEach(desenhar);
  if (grande) leiCacheGuardar(l.id, chaveFn(), Array.from(cx.children));
}

/* =====================================================================
 * O DESENHO PRONTO DE UMA LEI GRANDE FICA GUARDADO
 *
 * Reabrir a CF/88 desenhava os 424 artigos de novo, do zero — e quem
 * estuda por questões faz isso o tempo todo: cada citação de uma questão
 * abre a mesma lei. O que fica guardado são os PRÓPRIOS NÓS do DOM, não o
 * HTML deles: cada botão do artigo (marcar "parei", lacuna, editar, nota,
 * link de citação) é uma função ligada ao nó, e HTML escrito de volta
 * perderia todas.
 *
 * A CHAVE É TUDO DE QUE O DESENHO DEPENDE, e nada além:
 *   · o idioma (os rótulos dos botões);
 *   · o registro da lei SEM o texto — notas, alterações, "parei aqui",
 *     capítulos lidos, o que mais houver nele: guardar o desenho e servir
 *     um "parei aqui" velho seria mentir sobre onde a pessoa está;
 *   · o texto do painel (é dele que vêm as marcas, e marcar muda o texto);
 *   · o ranking das questões (a borda vermelha e o aviso "cai nas suas
 *     questões" vêm dele).
 * Qualquer diferença, e o desenho é refeito — e o novo substitui o velho.
 * Os links de citação não entram: eles só descobrem a lei citada no
 * CLIQUE (leiCitacaoBotao), então não há o que envelheça no nó.
 *
 * SÓ LEI GRANDE, e no máximo duas: é onde o desenho pesa, e cada uma
 * segura alguns milhares de nós na memória.
 * ===================================================================== */
const LEI_CACHE_MAX = 2;
let leiCache = [];            /* [{ id, chave, nos }] — a mais recente por último */

/* dois hashes de 32 bits (DJB2 e FNV-1a) e o tamanho: 300 mil caracteres
 * em poucos milissegundos, e uma colisão exigiria as três coisas iguais */
function leiHashTexto(s) {
  const x = String(s);
  let a = 5381, b = 2166136261;
  for (let i = 0; i < x.length; i++) {
    const c = x.charCodeAt(i);
    a = (((a << 5) + a) + c) | 0;
    b = Math.imul(b ^ c, 16777619);
  }
  return (a >>> 0).toString(36) + "." + (b >>> 0).toString(36) + "." + x.length;
}

/* JSON com os campos em ORDEM: o registro da lei é reconstruído a cada gravação e a ordem dos campos
 * muda (vimos com o marcador) — sem isto, o MESMO registro dava chaves diferentes e o desenho guardado
 * nunca era reaproveitado depois de gravar qualquer coisa. */
function leiJsonEstavel(x) {
  if (Array.isArray(x)) return "[" + x.map(leiJsonEstavel).join(",") + "]";
  if (x && typeof x === "object") {
    return "{" + Object.keys(x).sort().map((k) => JSON.stringify(k) + ":" + leiJsonEstavel(x[k])).join(",") + "}";
  }
  return JSON.stringify(x === undefined ? null : x);
}

function leiChavePintura(l, bruto, ranking) {
  const resto = Object.assign({}, l);
  delete resto.texto;
  /* o marcador NÃO entra na chave: ele muda no lugar (leiMarcadorMudar) e é reaplicado aos nós ao
   * reabrir (leiMarcadorEmTodos). Com ele na chave, cada "parei aqui" derrubava o desenho guardado —
   * e um nó alterado no lugar podia ser servido com a chave de um estado que já não era o dele. */
  delete resto.parei;
  delete resto.pareiIndice;
  delete resto.pareiEm;
  /* "tocado" é só a hora da última gravação: muda a cada gravação e nada no desenho depende dela */
  delete resto.tocado;
  /* só registra o que o app já mostrou de ajustes (para o log): nada no desenho depende disso */
  delete resto.ajustesVistos;
  /* (19.202.0) OS IMPORTANTES (★) moram fora do registro da lei (eac_lei_importantes, por lei e edital), mas o desenho
   * depende deles (a estrela de cada artigo e a classe que o filtro "★ importantes" mostra). Fora da chave, guardar os
   * da IA repintava com o desenho de antes: o botão contava 139 e o filtro deixava a tela vazia. */
  let imp = {};
  try { imp = typeof liDaLei === "function" ? liDaLei(l.id, liEditalAtual()) : {}; } catch (e) { imp = {}; }
  /* (19.248.0) OS VÍNCULOS À MÃO (eac_cit_vinculos) mudam o desenho — o trecho ligado vira link, o desligado deixa de ser
   * — e valem por tópico. Fora da chave, a Resolução CGIBS 6 (617 artigos, desenho guardado) reabria com o desenho de
   * antes: "§ 3º do art. 44" ligado à mão ficava gravado e nunca aparecia; o "desligar" também não. */
  let vinc = "";
  try {
    const ch = (leiAtual && leiAtual.chave) || "";
    vinc = ch + "#" + leiJsonEstavel(typeof citVinculosLer === "function" ? citVinculosLer().filter((v) => !v.chave || v.chave === ch) : []);
  } catch (e) { vinc = ""; }
  return [LANG, l.id, leiHashTexto(bruto), leiHashTexto(leiJsonEstavel(resto)),
    leiHashTexto(JSON.stringify(ranking || {})), leiHashTexto(leiJsonEstavel(imp)), leiHashTexto(vinc)].join("|");
}

function leiCacheLer(id, chave) {
  const i = leiCache.findIndex((e) => e.id === id && e.chave === chave);
  if (i < 0) return null;
  const e = leiCache.splice(i, 1)[0];
  leiCache.push(e);
  return e.nos;
}

function leiCacheGuardar(id, chave, nos) {
  if (!chave || !nos || !nos.length) return;
  /* UMA ENTRADA POR LEI: a versão nova substitui a velha, que já não serve */
  leiCache = leiCache.filter((e) => e.id !== id);
  leiCache.push({ id, chave, nos });
  while (leiCache.length > LEI_CACHE_MAX) leiCache.shift();
}

function leiCacheLimpar() { leiCache = []; }

/* =====================================================================
 * ABRIR UMA LEI GRANDE SEM CONGELAR A TELA
 *
 * O PROBLEMA. leiAbrir pintava a lei inteira ANTES de abrir o diálogo, e
 * a thread principal ocupada não deixa o navegador desenhar nada: a
 * pessoa tocava no link e a tela ficava parada por segundos (a CF/88 tem
 * 424 artigos, o CTN 231), sem saber se o toque pegou.
 *
 * O CONSERTO tem duas metades. (1) O diálogo abre primeiro, com um painel
 * dizendo qual lei e quanto falta, e o navegador ganha DOIS quadros para
 * realmente desenhá-lo antes do trabalho pesado. (2) Os artigos entram em
 * pedaços curtos, cedendo um quadro entre um e outro — e vão aparecendo
 * na tela em vez de tudo de uma vez no fim.
 *
 * NA ORDEM DO DOCUMENTO, SEMPRE. matGuardarOffset conta as ocorrências
 * de um trecho a partir do início do painel: desenhar o artigo pedido
 * primeiro, ou de trás para a frente, faria uma marca cair na ocorrência
 * errada — em silêncio. Em ordem, tudo o que vem antes de qualquer ponto
 * onde a pessoa possa tocar já está desenhado.
 *
 * QUALQUER REPINTURA CANCELA A EM ANDAMENTO (leiPintarLeitura começa por
 * leiPinturaCancelar): marcar, trocar de modo ou abrir outra lei durante
 * o carregamento apenas refaz o painel por inteiro, na hora. Por isso
 * nada precisa ficar desativado enquanto carrega.
 * ===================================================================== */
const LEI_GRANDE = 60;        /* artigos: acima disso a abertura mostra andamento */
let LEI_FATIA_MS = 12;        /* quanto se desenha por quadro antes de ceder (let: o teste o zera) */
let leiAdiarPintura = false;  /* leiAbrir pede: a PRÓXIMA pintura é a de abertura */
let leiPintura = null;        /* a pintura em pedaços que está rodando, se houver */

/* Cede o controle ao navegador até o próximo quadro. rAF sozinho não
 * basta: numa aba escondida ele nunca dispara, e a lei ficaria pela
 * metade para sempre — o setTimeout garante que o desenho continua. */
function leiCedeQuadro() {
  return new Promise((resolve) => {
    let feito = false;
    const fim = () => { if (!feito) { feito = true; resolve(); } };
    try { requestAnimationFrame(fim); } catch (e) {}
    setTimeout(fim, 60);
  });
}

/* resolve quando NÃO há mais pintura em pedaços em andamento (terminou ou
 * foi cancelada) — para o teste, e para quem precise do texto todo */
function leiPinturaPronta() {
  return leiPintura ? leiPintura.pronta : Promise.resolve();
}

function leiPinturaCancelar() {
  const p = leiPintura;
  if (!p) return;
  leiPintura = null;
  leiCargaOcultar();
  p.fim();
}

function leiCargaMostrar(texto, frac) {
  const cx = $("leiCarga");
  if (!cx) return;
  cx.hidden = false;
  if ($("leiCargaTxt")) $("leiCargaTxt").textContent = texto;
  if ($("leiCargaBarra")) $("leiCargaBarra").style.width = Math.round((frac || 0) * 100) + "%";
}

function leiCargaOcultar() {
  const cx = $("leiCarga");
  if (cx) cx.hidden = true;
}

/* se a pessoa pediu um artigo específico e o pedaço dele já entrou, vai
 * até ele (uma vez só) */
function leiPinturaIrAoAlvo(p) {
  if (!p.alvo) return;
  /* com a POSIÇÃO do artigo pedido, espera ELE ser desenhado: o número sozinho já existe (a 1ª
   * ocorrência) e o salto cairia no artigo errado, antes da hora */
  if (p.alvoIdx !== undefined && p.feitos <= p.alvoIdx) return;
  const el = p.alvoIdx !== undefined ? leiBlocoDoArtigo(p.alvo, p.alvoIdx) : $("leiArt_" + p.alvo.replace(/[^A-Z0-9-]/gi, ""));
  if (!el) return;
  const num = p.alvo, idx = p.alvoIdx;
  p.alvo = "";
  p.alvoIdx = undefined;
  leiIrArtigo(num, idx);
  try {
    leiReg("navegar", "chegou ao artigo citado durante o carregamento",
           "art. " + num + " · " + p.feitos + " de " + p.total + " artigos já na tela");
  } catch (e) {}
}

function leiPinturaProgressiva(arts, desenhar, preparar, nome, aoTerminar) {
  const dlg = $("dlgLeiSeca");
  let fim = () => {};
  const pronta = new Promise((resolve) => { fim = resolve; });
  const p = leiPintura = { arts, total: arts.length, feitos: 0, alvo: "", pronta, fim };
  const nomeLei = nome || t("lei_carga_sem_nome");
  leiCargaMostrar(t("lei_carga_abrindo", { nome: nomeLei }), 0);

  const texto = () => t("lei_carga_desenhando", { i: p.feitos, n: p.total })
    + (p.alvo ? " · " + t("lei_carga_indo", { a: p.alvo }) : "");

  (async () => {
    try {
      await leiCedeQuadro();
      await leiCedeQuadro();
      if (leiPintura !== p) return;
      preparar();
      while (p.feitos < p.total) {
        if (leiPintura !== p) return;
        if (dlg && !dlg.open) { leiPinturaCancelar(); return; }
        const t0 = performance.now();
        do { desenhar(arts[p.feitos++]); }
        while (p.feitos < p.total && performance.now() - t0 < LEI_FATIA_MS);
        leiCargaMostrar(texto(), p.feitos / p.total);
        leiPinturaIrAoAlvo(p);
        if (p.feitos < p.total) await leiCedeQuadro();
      }
      if (leiPintura === p) {
        leiPintura = null;
        leiCargaOcultar();
        leiPinturaIrAoAlvo(p);
        leiFlutAtualizar();
        /* desenhada inteira, sem interrupção: vale guardar */
        if (aoTerminar) { try { aoTerminar(); } catch (e) {} }
        fim();
      }
    } catch (e) {
      /* um defeito no meio do desenho não pode deixar a lei pela metade
       * em silêncio: registra, termina o que falta de uma vez e libera */
      try { leiReg("erro", "falha ao desenhar a lei em pedaços", (e && e.message) || ""); } catch (x) {}
      try { while (p.feitos < p.total) desenhar(arts[p.feitos++]); } catch (x) {}
      if (leiPintura === p) leiPintura = null;
      leiCargaOcultar();
      fim();
    }
  })();
}

/* =====================================================================
 * CITAÇÃO DENTRO DA PRÓPRIA LEI — abre um preview, não a lei inteira
 *
 * "Nos termos do art. 156-A, §1º, da CF/88" dentro do texto de OUTRA lei
 * já tinha tudo pronto para virar link — leiCitacoesNoTexto (posição +
 * número + rótulo) e leiCasarRotulo (acha a lei certa na biblioteca, ou
 * devolve null em caso de dúvida) já existiam para o mesmo gesto vindo
 * do comentário de uma questão (qsUiComentario, docs/questoes-ui.js).
 * Só nunca tinham sido ligados DENTRO do leitor da lei.
 *
 * POR QUE PREVIEW, E NÃO ABRIR A LEI CITADA: abrir substituiria a leitura
 * atual inteira (só existe um <dialog id="dlgLeiSeca">, ver leiAtual/
 * leiIdAtual) — trocar de tela e ter que voltar para uma pergunta que
 * "o que esse artigo diz" já responde em duas linhas. Quem realmente quer
 * navegar tem o botão "abrir a lei inteira" dentro do preview, que aí sim
 * reaproveita leiAbrirNoArtigo — a MESMA porta que a questão já usa,
 * inclusive o mesmo "voltar de onde vim" (leiVoltaPara).
 * ===================================================================== */

/* Percorre o HTML já desenhado (marcas, negrito, parágrafos) SÓ NOS NÓS
 * DE TEXTO — nunca mexe nos elementos que matParaHtml já montou. Walker
 * escrito à mão (não document.createTreeWalker) porque childNodes/
 * nodeType já são o que o simulador dos testes sabe navegar; a API mais
 * nova não tinha por que existir ali. */
/* lei (v19.5.0): a lei que está sendo desenhada — para a citação interna sem reler a biblioteca a cada nó */
function leiLigarCitacoesEm(el, origemNum, dentro, lei) {
  if (!el || !el.childNodes) return;
  /* (v18.53.0) na chamada de fora: o vínculo manual que atravessa um grifo ou uma formatação (citLigarAtravessando) */
  if (!dentro) {
    try {
      if (typeof citLigarAtravessando === "function" && typeof citVinculosLer === "function" && citVinculosLer().length) {
        citLigarAtravessando(el, (leiAtual && leiAtual.chave) || "", (c) => (c._jur ? null : leiCitacaoBotao(c, origemNum)));
      }
    } catch (e) {}
  }
  Array.from(el.childNodes).forEach((no) => {
    if (no.nodeType === 3) {                       // nó de texto
      leiCitarNoTexto(no, origemNum, lei);
    } else if (no.nodeType === 1) {                 // elemento — desce
      /* botão já feito (o link de um vínculo atravessado) não se mexe */
      if (String(no.tagName || "").toUpperCase() === "BUTTON") return;
      leiLigarCitacoesEm(no, origemNum, true, lei);
    }
  });
}

function leiCitarNoTexto(noTexto, origemNum, lei) {
  /* textContent, não nodeValue: os dois valem o mesmo num nó de texto de
   * verdade, mas o texto que nasce do innerHTML (matParaHtml) só ganha
   * textContent no simulador dos testes — nodeValue ficava vazio ali. */
  const txt = String(noTexto.textContent || "");
  let cits = [];
  try { if (typeof leiCitacoesNoTexto === "function") cits = leiCitacoesNoTexto(txt); }
  catch (e) { cits = []; }
  /* SÓ CITAÇÃO A OUTRA LEI, NOMEADA. Sem isto, o "Art. 5º." com que o
   * PRÓPRIO artigo começa (o texto guardado carrega o número junto — ver
   * leiArtigoAlterar) batia como citação de rótulo vazio e virava um
   * link morto em cima do próprio título de cada artigo, em toda lei. */
  /* (v19.5.0) A CITAÇÃO SEM LEI NOMEADA, NO TEXTO DA LEI, É DESTA LEI ("conforme o art. 32 desta Lei", "nos termos do
   * art. 15"): vira link para a prévia do artigo, sem rolar a lei até lá e voltar. Fora: o "Art. 5º." com que o próprio
   * artigo começa; artigo que não existe nesta lei (link morto); e a lei que ALTERA outra (dentro das aspas o "art. 9º"
   * é da lei alterada). "arts. 7º e 8º da CF": a sem nome herda a lei da citação logo seguinte. */
  const mesma = leiMesmaLeiCtx(lei);
  cits = cits.filter((c, i) => {
    if (!c) return false;
    if (c.rotulo) return true;
    /* (19.289.0) o "Art. 1º" com que o PRÓPRIO artigo começa nunca é citação — nem herdando a lei da citação seguinte:
     * "Art. 1º O art. 617 do Regulamento do IBS…" (o " O " passava por conectivo e o Art. 1º da Resolução 13 virava
     * link para o art. 1º da Resolução 6) */
    if (!txt.slice(0, c.ini).trim() && /^Art/.test(c.texto)) return false;
    const prox = cits[i + 1];
    if (prox && prox.rotulo && /^\s*(?:,|e|ou)\s*(?:[dn]?[oa]s?\s+)?$/i.test(txt.slice(c.fim, prox.ini))) { c.rotulo = prox.rotulo; return true; }
    if (!mesma) return false;
    if (!mesma.nums.has(c.num)) return false;
    c.mesmaLei = true;
    return true;
  });
  /* (19.43.0) "no inciso V", "o § 2º", "a alínea b" — a parte DESTE artigo (leiRefsRelativas); qual § ou inciso, quem
   * decide é o lugar da frase no artigo (leiRelativasResolver, depois de desenhado) */
  if (mesma && origemNum && mesma.nums.has(origemNum) && typeof leiRefsRelativas === "function") {
    try {
      leiRefsRelativas(txt).forEach((r) => {
        if (cits.some((c) => c.ini < r.fim && r.ini < c.fim)) return;
        cits.push(Object.assign(r, { num: origemNum, numCru: origemNum, rotulo: "", mesmaLei: true, relativa: true }));
      });
      cits.sort((x, y) => x.ini - y.ini);
    } catch (e) {}
  }
  /* (v18.47.0) OS VÍNCULOS MANUAIS valem aqui também (eac_cit_vinculos): o trecho ligado à mão vira link, o desligado
   * deixa de ser. Do tópico aberto; aberta pela Biblioteca (sem tópico), só os de todo o app. */
  try {
    if (typeof citVinculosAplicar === "function" && typeof citVinculosLer === "function" && citVinculosLer().length) {
      cits = citVinculosAplicar(txt, cits, (leiAtual && leiAtual.chave) || "");
    }
  } catch (e) {}
  if (!cits.length) return;
  const pai = noTexto.parentNode;
  if (!pai || !pai.insertBefore) return;

  let pos = 0;
  cits.forEach((c) => {
    if (c.ini > pos) pai.insertBefore(document.createTextNode(txt.slice(pos, c.ini)), noTexto);
    pai.insertBefore(leiCitacaoBotao(c, origemNum), noTexto);
    pos = c.fim;
  });
  if (pos < txt.length) pai.insertBefore(document.createTextNode(txt.slice(pos)), noTexto);
  pai.removeChild(noTexto);
}

function leiCitacaoBotao(c, origemNum) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "lei-cita-link";
  b.textContent = c.texto;
  b.title = t("lei_cita_link_ajuda");
  if (c.permanente) b.className += " lei-cita-perm";
  b.onclick = (ev) => {
    if (ev && ev.stopPropagation) ev.stopPropagation();
    /* (v18.47.0) com o contexto DE DENTRO do leitor: a prévia oferece "desligar" e "ligar a outro", e a volta repinta a
     * leitura (o "abrir a lei inteira" continua o de dentro: volta para esta lei) */
    leiCitacaoPreviewAbrir(c, origemNum, { ctx: leiCtxDoLeitor(), lei: c.mesmaLei ? leiDe(leiIdAtual) : undefined });
  };
  if (c.mesmaLei) { b.className += " lei-cita-interna"; b.title = t("lei_cita_interna_ajuda", { a: c.numCru || c.num }); }
  if (c.relativa && !c.permanente) { b.className += " lei-cita-rel"; b.title = t("lei_cita_rel_ajuda", { u: c.texto }); }
  b._cit = c;
  return b;
}

/* (19.43.0) A REFERÊNCIA SOLTA GANHA O LUGAR DE ONDE FOI ESCRITA. "Ressalvado o disposto no inciso V", dentro do § 1º,
 * é o inciso V DO § 1º — e só o caput, se o § não tiver inciso V. Percorre as linhas do artigo desenhado com a mesma
 * pilha do localizador (leiLocPilhaDe) e acerta o endereço de cada link relativo ali dentro. */
function leiRelativasResolver(corpo, art) {
  if (!corpo || !corpo.children || !art || !art.texto) return 0;
  let n = 0;
  const tem = (sub) => { try { return leiAcharUnidades(art.texto, sub).length > 0; } catch (e) { return false; } };
  const pilha = [];
  Array.from(corpo.children).forEach((linha, i) => {
    if (i > 0) leiLocEmpilhar(pilha, linha);
    const par = pilha.filter((p) => p.rot.tipo === "paragrafo")[0];
    const inc = pilha.filter((p) => p.rot.tipo === "inciso")[0];
    const chPar = par ? (par.rot.unico ? "único" : par.rot.valor + "º" + (par.rot.sufixo ? "-" + par.rot.sufixo : "")) : "";
    const chInc = inc ? leiValorRomano(inc.rot.valor) + (inc.rot.sufixo || "") : "";
    const bs = [];
    const descer = (el) => Array.from((el && el.children) || []).forEach((x) => {
      if (/\blei-cita-rel\b/.test(String(x.className || ""))) bs.push(x); else descer(x);
    });
    descer(linha);
    bs.forEach((b) => {
      const c = b._cit;
      if (!c || !c.relativa) return;
      if (c.tipo === "inciso" && !c.base && chPar) {
        const sub = { paragrafos: [chPar], incisos: c.incisos, alineas: [] };
        if (tem(sub)) { c.paragrafos = [chPar]; n++; }
      } else if (c.tipo === "alinea" && !c.base && chInc) {
        const sub = { paragrafos: chPar ? [chPar] : [], incisos: [chInc], alineas: c.alineas };
        if (tem(sub)) { c.paragrafos = sub.paragrafos; c.incisos = [chInc]; n++; }
      }
    });
  });
  return n;
}
/* (v19.5.0) a lei aberta, para a citação interna: os números de artigo que existem nela (uma vez por versão do texto) */
let leiMesmaLeiCache = null;
function leiMesmaLeiCtx(lei) {
  /* a lei vem de quem desenha (uma leitura por abertura, não uma por nó de texto — ler a biblioteca é caro) */
  const l = lei || null;
  if (!l || !l.texto) return null;
  const k = l.id + "|" + l.texto.length + "|" + Object.keys(l.alteracoes || {}).length;
  if (leiMesmaLeiCache && leiMesmaLeiCache.k === k) return leiMesmaLeiCache.v;
  let v = null;
  try {
    if (!(typeof leiPareceAlteradora === "function" && leiPareceAlteradora(l.texto).sim)) {
      v = { lei: l, nums: new Set(leiArtigosEfetivos(l).map((a) => a.num)) };
    }
  } catch (e) { v = null; }
  leiMesmaLeiCache = { k, v };
  return v;
}
function leiCtxDoLeitor() {
  return { dentro: true, disciplina: (leiAtual && leiAtual.disciplina) || "", topico: (leiAtual && leiAtual.topico) || "",
    aoVoltar: () => { try { leiPintar(); } catch (e) {} } };
}

let leiCitaPreviewOrigemArt = "";

/* Resolve a lei citada, busca o artigo VIGENTE nela (leiArtigosEfetivos —
 * mostra a redação alterada, se houver, com o mesmo selo da leitura
 * normal) e abre um diálogo pequeno por cima, sem tocar em leiAtual/
 * leiIdAtual da lei que está sendo lida agora. */
/* opc (vindo de FORA do leitor, ex.: o resumo): {lei, ctx: {disciplina, topico, aoVoltar}}.
 * A lei já vem resolvida por quem chamou (vínculo fixo, lei única do tópico…);
 * o ctx diz para qual tópico "abrir a lei inteira" vai e o que repintar na volta. */
/* (v18.49.0) "este vínculo é seu": quando a citação vem de um vínculo guardado, a prévia diz desde quando e onde vale */
function leiCitaVincInfoPintar(c) {
  const el = $("leiCitaVincInfo");
  if (!el) return;
  if (!c || !c.permanente) { el.hidden = true; el.textContent = ""; return; }
  let v = null;
  try { v = citVinculosLer().find((x) => x.k === c.vinculoK) || null; } catch (e) { v = null; }
  const d = v && v.criado ? new Date(v.criado).toLocaleDateString() : "";
  el.textContent = t(d ? "lei_cita_vinc_info" : "lei_cita_vinc_info_sem_data", { d, alc: t(c.soTopico ? "qs_vinc_alc_topico" : "qs_vinc_alc_tudo_curto") });
  el.hidden = false;
}

/* (19.148.0) A PRÉVIA ANDA. "‹ Art. 172" e "Art. 174 ›" mostram os vizinhos, e as citações de dentro do artigo ("art. 134",
 * "no inciso V", "art. 5º da CF") abrem aqui mesmo — tudo com "↩ voltar". leiCitaPilha guarda por onde se passou; a
 * abertura de fora (resumo, cartão, questão, leitor) começa do zero. "Desligar" e "ligar a outro" só valem para a
 * citação de origem: navegando, eles somem. */
let leiCitaPilha = [];
let leiCitaAtual = null;
let leiCitaTrechoAberto = false;

function leiCitacaoPreviewAbrir(c, origemNum, opc) {
  if (!$("dlgLeiCitaPreview")) return;
  const o = opc || {};
  /* (19.184.0) com a consulta ao lado aberta, a citação do leitor (e a do painel) abre NELE, sem tapar a lei */
  if (typeof leiConsReceberCitacao === "function" && leiConsReceberCitacao(c, origemNum, o)) return;
  if (!o._nav) leiCitaPilha = [];
  leiCitaAtual = { c, origemNum: origemNum || "", opc: o };
  leiCitaTrechoAberto = false;
  leiCitaVincInfoPintar(leiCitaPilha.length ? null : c);
  leiCitaPreviewOrigemArt = origemNum || "";
  let lei = o.lei || (c.leiId ? leiDe(c.leiId) : null);   /* (v18.47.0) vínculo manual: a lei é a que a pessoa escolheu */
  /* (19.286.0) havia duas leis com este número: a linha diz por que foi esta (e o vínculo manual nunca precisa dizer) */
  let desempate = null;
  if (!lei) {
    try { const r = leiCasarRotuloDetalhe(c.rotulo, leisLista()); lei = r.lei; desempate = r.desempate; } catch (e) { lei = null; }
  }
  if ($("leiCitaPreviewPorque")) {
    $("leiCitaPreviewPorque").hidden = !(lei && desempate);
    $("leiCitaPreviewPorque").textContent = lei && desempate
      ? t("lei_cita_porque_" + desempate.motivo, { n: desempate.n, x: desempate.x, l: leiLugarRotulo(leiLugarDe(lei)) || lei.nome }) : "";
  }

  if ($("leiCitaPreviewTrecho")) $("leiCitaPreviewTrecho").hidden = true;
  if (!lei) {
    $("leiCitaPreviewTitulo").textContent = c.rotulo
      ? t("lei_cita_nao_achou_rotulo", { l: c.rotulo }) : t("lei_cita_nao_achou");
    $("leiCitaPreviewArtigo").textContent = "";
    $("leiCitaPreviewTexto").textContent = "";
    $("btnLeiCitaPreviewAbrir").hidden = true;
    if ($("leiCitaNotaBox")) $("leiCitaNotaBox").hidden = true;
    leiCitaPreviewAlvo = { lei: null, num: c.num, sub: c, ctx: o.ctx || null, art: null, vz: {} };
    leiCitaBotoesDoLink();
    leiCitaBarraPintar();
    if (!$("dlgLeiCitaPreview").open) abrirModal("dlgLeiCitaPreview");
    return;
  }

  const efetivos = leiArtigosEfetivos(lei);
  const iArt = efetivos.findIndex((x) => x.num === c.num);
  const art = iArt >= 0 ? efetivos[iArt] : null;
  const vz = art ? { ant: iArt > 0 ? efetivos[iArt - 1] : null, prox: iArt < efetivos.length - 1 ? efetivos[iArt + 1] : null } : {};
  $("leiCitaPreviewTitulo").textContent = lei.nome;
  if (!art) {
    $("leiCitaPreviewArtigo").textContent = "";
    $("leiCitaPreviewTexto").textContent = t("lei_cita_artigo_nao_achou", { a: c.numCru || c.num });
    if ($("leiCitaNotaBox")) $("leiCitaNotaBox").hidden = true;
  } else {
    $("leiCitaPreviewArtigo").textContent = art.rotulo
      + (art.alterado ? " " + t("lei_selo_alterado_curto", { f: art.fonteAlteracao || "?" }) : "")
      + (art.revogado ? " " + t("lei_selo_revogado", { f: art.fonteAlteracao || "?" }) : "")
      + (!art.revogado && art.revogacao ? " · " + t("lei_selo_txt_" + art.revogacao.tipo) + (art.revogacao.fonte ? " · " + art.revogacao.fonte : "") : "");
    /* (v19.5.0) O TRECHO CITADO NO TOPO, EM DESTAQUE, e marcado no artigo inteiro logo abaixo. Antes ele vinha no fim,
     * em texto corrido e com o rótulo repetido ("inciso II — II - a transmissão…"); e as marcas de estudo da lei
     * ("==texto==") apareciam cruas na prévia. Agora: o cabeçalho diz qual parte é (art. 156 · inciso II), o texto
     * aparece uma vez, e as marcas saem (a prévia mostra a LEI; as marcas continuam no leitor). */
    const linhas = leiSemMarcasDeEstudo(art.texto).split("\n");
    const alvo = new Set();
    let un = [];
    try { un = leiAcharUnidades(art.texto, c) || []; } catch (e) { un = []; }
    un.forEach((u) => { for (let i = u.linha; i <= u.linhaFim; i++) alvo.add(i); });
    leiCitaTrechoPintar(art, un, linhas);
    const p = $("leiCitaPreviewTexto");
    p.textContent = "";
    /* (19.43.0) uma linha por bloco: é por elas que o localizador sabe em que § e inciso a leitura está.
     * (19.148.0) Sem o recuo de 8 espaços que vem do texto da lei e sem as linhas vazias (o espaço entre blocos é do
     * CSS): no celular eles comiam um quinto da largura e meia tela de altura. O degrau que importa — inciso, alínea,
     * item — vem do próprio começo da linha (leiCitaNivelClasse). */
    linhas.forEach((l, i) => {
      const txt = String(l).replace(/^\s+/, "");
      if (!txt.trim()) return;
      const d = document.createElement("div");
      d.className = "lei-cita-l" + leiCitaNivelClasse(txt);
      if (alvo.has(i)) {
        const m = document.createElement("mark");
        m.className = "lei-cita-alvo";
        m.append(document.createTextNode(txt));
        d.append(m);
      } else d.append(document.createTextNode(txt));
      p.append(d);
    });
    try { leiCitaLigarCitacoes(p, lei, art); } catch (e) {}
  }
  leiCitaPreviewAlvo = { lei, num: c.num, sub: c, ctx: o.ctx || null, art: art || null, vz };
  if (art) leiCitaNotaPintar();
  leiCitaBotoesDoLink();
  leiCitaBarraPintar();
  $("btnLeiCitaPreviewAbrir").hidden = false;
  if (!$("dlgLeiCitaPreview").open) abrirModal("dlgLeiCitaPreview");
  /* o artigo inteiro rola até a parte citada; o vizinho começa do topo */
  try {
    const m = $("leiCitaPreviewTexto").querySelector("mark.lei-cita-alvo");
    if (m && m.scrollIntoView) m.scrollIntoView({ block: "center" });
    else if ($("leiCitaPreviewTexto").scrollTop) $("leiCitaPreviewTexto").scrollTop = 0;
  } catch (e) {}
  if ($("leiCitaPreviewTexto")) $("leiCitaPreviewTexto").onscroll = leiCitaLocAgendar;
  leiCitaLocAgendar();
  try { leiReg("citacao", o._nav ? "prévia da citação: navegou" : "preview de citação aberto", lei.nome + " · art. " + (c.numCru || c.num) + (c.mesmaLei ? " (desta lei)" : "")); }
  catch (e) {}
}

/* o degrau da linha, pelo começo dela: § e parágrafo único, inciso (I -), alínea (a)), item (1.) */
function leiCitaNivelClasse(txt) {
  const s = String(txt || "");
  if (/^(?:§|Par[áa]grafo\s+[úu]nico)/i.test(s)) return " lcl-par";
  if (/^[IVXLC]+(?:-[A-Z])?\s*[-–—]/.test(s)) return " lcl-inc";
  if (/^[a-z](?:-[a-z])?\)/.test(s)) return " lcl-ali";
  if (/^\d+(?:-[A-Z])?[.)]\s/.test(s)) return " lcl-item";
  return "";
}

/* AS CITAÇÕES DE DENTRO DO ARTIGO VIRAM LINKS — as mesmas regras do leitor (leiCitarNoTexto: outra lei nomeada, "desta
 * Lei", e "no inciso V" deste artigo) —, mas o toque abre AQUI, empilhando o que se estava vendo. */
function leiCitaLigarCitacoes(p, lei, art) {
  if (!p || !art || typeof leiCitarNoTexto !== "function") return 0;
  const nos = [];
  const juntar = (el) => Array.from((el && el.childNodes) || []).forEach((x) => {
    if (x.nodeType === 3) nos.push(x); else if (x.nodeType === 1) juntar(x);
  });
  juntar(p);
  nos.forEach((no) => { try { leiCitarNoTexto(no, art.num, lei); } catch (e) {} });
  try { if (typeof leiRelativasResolver === "function") leiRelativasResolver(p, art); } catch (e) {}
  const bts = [];
  const descer = (el) => Array.from((el && el.children) || []).forEach((x) => {
    if (/\blei-cita-link\b/.test(String(x.className || ""))) bts.push(x); else descer(x);
  });
  descer(p);
  bts.forEach((b) => {
    const c = b._cit;
    b.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); leiCitaSeguir(c); };
  });
  /* (19.218.0) as referências de dentro da prévia também dizem o que são */
  try { leiGlosasPintar(p, lei); } catch (e) {}
  return bts.length;
}

/* (19.218.0) AS GLOSAS DO LEITOR. Depois de desenhado um artigo (e resolvidas as referências soltas — "o inciso V" é o
 * do § em que a frase está), cada link de referência ganha ao lado uma glosa curta: "📝 sua nota" ou "≈ o trecho
 * citado". Uma vez por alvo em cada artigo: "art. 195" citado cinco vezes no mesmo artigo não ganha cinco glosas. Tocar
 * na glosa é o mesmo que tocar no link. Liga e desliga junto com a nota ao lado das citações (Aa). */
function leiGlosasPintar(raiz, lei) {
  if (!raiz || !raiz.children) return 0;
  if (typeof citNotasVisiveis === "function" && !citNotasVisiveis()) return 0;
  if (typeof leiGancho !== "function") return 0;
  let lista = null;
  const leiDaCit = (c) => {
    if (c.mesmaLei || c.relativa) return lei || null;
    if (c.leiId) { try { return leiDe(c.leiId); } catch (e) { return null; } }
    if (!c.rotulo) return null;
    try { if (!lista) lista = leisLista(); return leiCasarRotulo(c.rotulo, lista); } catch (e) { return null; }
  };
  const bts = [];
  const descer = (el) => Array.from((el && el.children) || []).forEach((x) => {
    if (/\blei-cita-link\b/.test(String(x.className || ""))) bts.push(x); else descer(x);
  });
  descer(raiz);
  const vistos = new Set();
  let n = 0;
  bts.forEach((b) => {
    const c = b._cit;
    if (!c || b._glosa) return;
    const L = leiDaCit(c);
    if (!L) return;
    const k = L.id + "|" + c.num + "|" + (c.paragrafos || []).join(",") + "|" + (c.incisos || []).join(",") + "|" + (c.alineas || []).join(",");
    if (vistos.has(k)) return;
    vistos.add(k);
    let g = null;
    try { g = leiGancho(L, c, 60); } catch (e) { g = null; }
    if (!g || !g.texto) return;
    const s = document.createElement("span");
    s.className = "lei-glosa" + (g.de === "nota" ? " lei-glosa-nota" : "");
    /* pelo CSS (::after): aparece ao lado, mas não entra no texto da lei (copiar, buscar e grifar não a veem) */
    s.setAttribute("data-glosa", (g.de === "nota" ? "📝 " : "≈ ") + g.texto);
    s.title = t(g.de === "nota" ? "cit_nota_tit" : "cit_gancho_tit", { n: g.texto });
    s.onclick = (ev) => {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      if (b.onclick) b.onclick(ev || {});
      if (g.de !== "nota") { try { if ($("dlgLeiCitaPreview") && $("dlgLeiCitaPreview").open) leiCitaNotaEditar(); } catch (e) {} }
    };
    const pai = b.parentNode;
    if (!pai || !pai.insertBefore) return;
    pai.insertBefore(s, b.nextSibling || null);
    b._glosa = s;
    n++;
  });
  return n;
}

function leiCitaCtxOriginal() {
  const base = leiCitaPilha.length ? leiCitaPilha[0] : leiCitaAtual;
  return (base && base.opc && base.opc.ctx) || null;
}
function leiCitaEmpilhar() {
  if (leiCitaAtual) leiCitaPilha.push(leiCitaAtual);
  while (leiCitaPilha.length > 30) leiCitaPilha.shift();
}
/* segue uma citação de dentro do artigo mostrado */
function leiCitaSeguir(c) {
  const al = leiCitaPreviewAlvo;
  if (!c || !al) return false;
  let lei = null;
  if (c.mesmaLei || c.relativa) lei = al.lei;
  else if (c.leiId) lei = leiDe(c.leiId);
  else { try { lei = leiCasarRotulo(c.rotulo, leisLista()); } catch (e) { lei = null; } }
  leiCitaEmpilhar();
  leiCitacaoPreviewAbrir(c, al.art ? al.art.num : "", { lei: lei || undefined, ctx: leiCitaCtxOriginal(), _nav: true });
  return true;
}
/* o artigo anterior (delta < 0) ou o seguinte, da mesma lei */
function leiCitaVizinho(delta) {
  const al = leiCitaPreviewAlvo;
  const a = al && al.vz ? (delta < 0 ? al.vz.ant : al.vz.prox) : null;
  if (!a) return false;
  leiCitaEmpilhar();
  leiCitacaoPreviewAbrir({ num: a.num, numCru: a.num, incisos: [], paragrafos: [], alineas: [] }, "",
    { lei: al.lei, ctx: leiCitaCtxOriginal(), _nav: true });
  return true;
}
function leiCitaVoltar() {
  const prev = leiCitaPilha.pop();
  if (!prev) return false;
  leiCitacaoPreviewAbrir(prev.c, prev.origemNum, Object.assign({}, prev.opc, { _nav: true }));
  return true;
}
function leiCitaRotuloArt(a) { return a ? (a.rotulo || "Art. " + a.num) : ""; }

/* a barra de cima do artigo: ‹ anterior · seguinte › · ↩ voltar · ✎ nota · A− 100% A+ */
function leiCitaBarraPintar() {
  const al = leiCitaPreviewAlvo || {};
  const vz = al.vz || {};
  const ant = $("btnLeiCitaAnt"), prox = $("btnLeiCitaProx"), volta = $("btnLeiCitaVoltar");
  if (ant) { ant.hidden = !vz.ant; ant.textContent = vz.ant ? "‹ " + leiCitaRotuloArt(vz.ant) : ""; }
  if (prox) { prox.hidden = !vz.prox; prox.textContent = vz.prox ? leiCitaRotuloArt(vz.prox) + " ›" : ""; }
  if (volta) {
    const prev = leiCitaPilha[leiCitaPilha.length - 1];
    volta.hidden = !prev;
    volta.textContent = prev ? t("lei_cita_voltar", { a: prev.c && (prev.c.numCru || prev.c.num) ? "art. " + (prev.c.numCru || prev.c.num) : "" }) : "";
  }
  if (!al.art && $("btnLeiCitaNotaNova")) $("btnLeiCitaNotaNova").hidden = true;
  leiCitaFontePintar();
}

/* A LETRA DA PRÉVIA É A DO LEITOR DE LEI (leiFonte, o mesmo A−/A+, guardado no mesmo lugar). No celular o CSS não deixa
 * descer de 16 px; no computador a janela acompanha a letra para a linha ficar em torno de 70 letras. */
function leiCitaFontePintar() {
  const d = $("dlgLeiCitaPreview");
  if (d && d.style) {
    if (d.style.setProperty) d.style.setProperty("--lei-cita-fs", leiFonte + "px");
    else d.style["--lei-cita-fs"] = leiFonte + "px";
  }
  if (d && d.setAttribute) d.setAttribute("data-lei-fs", String(leiFonte));
  if ($("leiCitaFonte")) $("leiCitaFonte").textContent = leiFonteRotulo(leiFonte);
  if ($("btnLeiCitaMenor")) $("btnLeiCitaMenor").disabled = leiFonte <= LEI_FONTE_MIN;
  if ($("btnLeiCitaMaior")) $("btnLeiCitaMaior").disabled = leiFonte >= LEI_FONTE_MAX;
}
function leiCitaFonteMudar(delta) {
  leiFonte = Math.max(LEI_FONTE_MIN, Math.min(LEI_FONTE_MAX, leiFonte + (delta > 0 ? 2 : -2)));
  try { localStorage.setItem(LEI_FONTE_CHAVE, String(leiFonte)); } catch (e) {}
  leiFontePintar();
  try { if ($("dlgLeiSeca") && $("dlgLeiSeca").open) leiTrocarModo(leiModo); } catch (e) {}
  leiCitaFontePintar();
  leiCitaLocAgendar();
  try { leiReg("leitura", "tamanho da letra (prévia da citação)", leiFonte + "px"); } catch (e) {}
  return leiFonte;
}

/* o trecho citado já vem marcado no artigo logo abaixo: a caixa de cima fica numa linha; tocar abre (e fecha) */
function leiCitaTrechoTrocar() {
  leiCitaTrechoAberto = !leiCitaTrechoAberto;
  const box = $("leiCitaPreviewTrecho");
  if (box) box.className = "lei-cita-trecho" + (leiCitaTrechoAberto ? "" : " curto");
  return leiCitaTrechoAberto;
}

/* (v19.5.0) o texto da lei SEM as marcas de estudo (==…==, ==!…==, ==?…==, ==§…==, ==*…==, ==~…==, ==@…==): a prévia
 * mostra a lei; destacar e anotar continua no leitor */
function leiSemMarcasDeEstudo(s) { return String(s == null ? "" : s).replace(/==[!?§*~@]?/g, ""); }

/* (v19.5.0) a caixa do trecho citado: "Trecho citado · Art. 156 · inciso II" e o texto, uma vez só */
function leiCitaTrechoPintar(art, un, linhas) {
  const box = $("leiCitaPreviewTrecho");
  if (!box) return;
  box.hidden = !un.length;
  if (!un.length) return;
  /* (19.148.0) recolhida numa linha: o trecho inteiro já está marcado no artigo logo abaixo */
  box.className = "lei-cita-trecho" + (leiCitaTrechoAberto ? "" : " curto");
  box.title = t("lei_cita_trecho_aj");
  const rev = un.some((u) => { try { return leiRevogacaoDoArtigo(String(art.texto).split("\n").slice(u.linha, u.linhaFim + 1)); } catch (e) { return false; } });
  $("leiCitaPreviewTrechoCab").textContent = t("lei_cita_trecho_cab", { a: art.rotulo, u: un.map(leiRotuloDaUnidade).join(" · ") });
  $("leiCitaPreviewTrechoRev").hidden = !rev;
  $("leiCitaPreviewTrechoRev").textContent = rev ? t("lei_cita_trecho_rev") : "";
  $("leiCitaPreviewTrechoTxt").textContent = un.map((u) => linhas.slice(u.linha, u.linhaFim + 1).join(" ").replace(/\s+/g, " ").trim()).join("\n");
}

/* =====================================================================
 * A NOTA DO ARTIGO, ESCRITA DA PRÓPRIA CITAÇÃO (v18.31.0)
 *
 * "I - As pessoas referidas no art. 134" não diz nada a quem não decorou o
 * art. 134. A nota de artigo (leiNotaDe/leiNotaGuardar) já existia, mas só
 * se escrevia no leitor da lei. Agora a prévia da citação mostra a nota e
 * deixa escrever ali mesmo; ela aparece AO LADO de cada citação do artigo —
 * no resumo, nos cartões, no comentário das questões — e no leitor da lei.
 * ===================================================================== */
function leiCitaNotaPintar() {
  const al = leiCitaPreviewAlvo;
  const box = $("leiCitaNotaBox");
  if (!box) return;
  const nova = $("btnLeiCitaNotaNova");
  if (!al || !al.lei || !al.art) { box.hidden = true; if (nova) nova.hidden = true; return; }
  const nota = leiNotaDe(al.lei.id, al.art.num);
  /* (19.148.0) sem nota, a caixa sai e fica só o "✎ nota" na barra de cima: no celular ela ocupava uma faixa inteira */
  box.hidden = !nota && !!nova;
  if (nova) nova.hidden = !!nota;
  const tx = $("leiCitaNotaTxt");
  tx.textContent = nota ? "📝 " + nota : t("lei_cita_nota_vazia");
  tx.className = "lei-cita-nota-txt" + (nota ? "" : " vazia");
  $("btnLeiCitaNotaEditar").textContent = t(nota ? "lei_cita_nota_editar" : "lei_cita_nota_escrever");
  $("leiCitaNotaVer").hidden = false;
  $("leiCitaNotaEd").hidden = true;
  $("leiCitaNotaPrompt").hidden = true;
  $("leiCitaNotaMsg").textContent = "";
}

function leiCitaNotaEditar() {
  const al = leiCitaPreviewAlvo;
  if (!al || !al.lei || !al.art) return;
  $("leiCitaNotaCampo").value = leiNotaDe(al.lei.id, al.art.num);
  $("leiCitaNotaCampo").placeholder = t("lei_nota_placeholder");
  $("leiCitaNotaBox").hidden = false;
  if ($("btnLeiCitaNotaNova")) $("btnLeiCitaNotaNova").hidden = true;
  $("leiCitaNotaVer").hidden = true;
  $("leiCitaNotaEd").hidden = false;
  try { $("leiCitaNotaCampo").focus(); } catch (e) {}
}

function leiCitaNotaGuardar() {
  const al = leiCitaPreviewAlvo;
  if (!al || !al.lei || !al.art) return false;
  const texto = String($("leiCitaNotaCampo").value || "").trim();
  const ok = leiNotaGuardar(al.lei.id, al.art.num, texto);
  if (!ok) { $("leiCitaNotaMsg").textContent = t("qs_vinc_erro_gravar"); return false; }
  try { leiReg("nota", texto ? "nota guardada pela citação" : "nota apagada pela citação", al.lei.nome + " · " + al.art.rotulo); } catch (e) {}
  leiCitaNotaPintar();
  /* quem está atrás (resumo, cartão, questão) repinta: a nota passa a aparecer ao lado do link */
  try { if (al.ctx && typeof al.ctx.aoVoltar === "function") al.ctx.aoVoltar(); } catch (e) {}
  try { if ($("dlgLeiSeca") && $("dlgLeiSeca").open && leiIdAtual === al.lei.id) leiPintarLeitura(); } catch (e) {}
  return true;
}

function leiCitaNotaSugerir() {
  const al = leiCitaPreviewAlvo;
  if (!al || !al.art) return;
  const p = t("lei_nota_prompt", { artigo: al.art.rotulo, texto: al.art.texto });
  $("leiCitaNotaPrompt").value = p;
  $("leiCitaNotaPrompt").hidden = false;
  $("leiCitaNotaMsg").textContent = t("lei_cita_nota_copiado");
  try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(p).catch(() => {}); } catch (e) {}
}

/* (v18.34.0) DESLIGAR O LINK OU LIGAR A OUTRO — só para a citação vinda de fora do
 * leitor (resumo, cartão, questão): é onde o trecho tem dono e tópico */
function leiCitaBotoesDoLink() {
  const al = leiCitaPreviewAlvo;
  const ok = !!(al && al.ctx && al.sub && al.sub.texto) && !leiCitaPilha.length;
  if ($("btnLeiCitaDesligar")) $("btnLeiCitaDesligar").hidden = !ok;
  if ($("btnLeiCitaOutro")) $("btnLeiCitaOutro").hidden = !ok;
}
/* ligar À MÃO um trecho selecionado no leitor: a mesma janela do resumo e das questões (com prévia do artigo) */
function leiBolhaAtualizar(selFake) {
  const b = $("leiBolha");
  if (!b) return false;
  let rect = null, txt = "";
  try {
    const dlg = $("dlgLeiSeca"), p = $("leiLeitura");
    const sel = selFake || (typeof window !== "undefined" && window.getSelection ? window.getSelection() : null);
    if (dlg && dlg.open && leiModo === "ler" && p && !p.hidden && sel && !sel.isCollapsed && String(sel).trim()
        && sel.anchorNode && p.contains && p.contains(sel.anchorNode)) {
      txt = String(sel).replace(/\s+/g, " ").trim();
      rect = sel.rangeCount && sel.getRangeAt ? sel.getRangeAt(0).getBoundingClientRect() : { top: 0, bottom: 0, left: 0, width: 0 };
    }
  } catch (e) { rect = null; }
  if (!rect || !txt) { b.hidden = true; return false; }
  leiBolhaTrecho = txt.slice(0, 300);
  b.hidden = false;
  if (b.style) {
    const alto = b.offsetHeight || 36, larg = b.offsetWidth || 200;
    const jan = (typeof window !== "undefined" && window.innerWidth) || 1000;
    let topo = rect.top - alto - 8;
    if (topo < 8) topo = rect.bottom + 8;
    b.style.top = Math.round(topo) + "px";
    b.style.left = Math.round(Math.max(8, Math.min(rect.left + (rect.width || 0) / 2 - larg / 2, jan - larg - 8))) + "px";
  }
  return true;
}
let leiBolhaTrecho = "";
function leiBolhaVincular() {
  const trecho = String(leiBolhaTrecho || "").trim();
  if (!trecho || typeof qsVincEscolherPara !== "function") return false;
  if ($("leiBolha")) $("leiBolha").hidden = true;
  const ctx = leiCtxDoLeitor();
  qsVincEscolherPara({ disciplina: ctx.disciplina, topico: ctx.topico, comentario: trecho, _aoVoltar: ctx.aoVoltar, _onde: "resumo" },
    { trecho, cit: null });
  /* aberta pela Biblioteca, não há tópico: o vínculo vale em todo o app */
  if (!(leiAtual && leiAtual.chave) && $("qsVincAlcTudo")) {
    $("qsVincAlcTudo").checked = true;
    if ($("qsVincAlcTopico")) $("qsVincAlcTopico").checked = false;
    try { qsVincPintarEsc(); } catch (e) {}
  }
  try { leiReg("citacao", "ligar trecho à lei (leitor)", trecho); } catch (e) {}
  return true;
}

function leiCitaChaveDoCtx(ctx) {
  return ctx && ctx.disciplina && ctx.topico && typeof matChave === "function" ? matChave(ctx.disciplina, ctx.topico) : "";
}
function leiCitaDesligar() {
  const al = leiCitaPreviewAlvo;
  if (!al || !al.ctx || !al.sub) return false;
  const r = citVinculoSalvar({ trecho: al.sub.texto, nenhum: true, chave: leiCitaChaveDoCtx(al.ctx) });
  $("dlgLeiCitaPreview").close();
  try { leiReg("citacao", "link de lei desligado", al.sub.texto); } catch (e) {}
  try { if (typeof al.ctx.aoVoltar === "function") al.ctx.aoVoltar(); } catch (e) {}
  /* (v18.49.0) a confirmação do que foi feito, como ao ligar */
  try { if (r) toastMsg(t("lei_cita_desligado_feito", { tr: String(al.sub.texto || "").slice(0, 60) }), 3500); } catch (e) {}
  return !!r;
}
function leiCitaOutro() {
  const al = leiCitaPreviewAlvo;
  if (!al || !al.ctx || !al.sub || typeof qsVincEscolherPara !== "function") return false;
  $("dlgLeiCitaPreview").close();
  qsVincEscolherPara({ disciplina: al.ctx.disciplina, topico: al.ctx.topico, comentario: al.sub.texto,
    _aoVoltar: al.ctx.aoVoltar, _onde: "resumo" }, { trecho: al.sub.texto, cit: al.sub, atual: al.lei });
  return true;
}

let leiCitaPreviewAlvo = null;

/* O ESCAPE HATCH — quem realmente quer navegar. Reaproveita 100% do
 * caminho que a questão já usa: leiAbrirNoArtigo empilha via
 * showModal(), e leiVoltaPara volta para a lei e o artigo de origem
 * quando a lei citada for fechada. */
function leiCitacaoPreviewAbrirLeiInteira() {
  if (!leiCitaPreviewAlvo || !leiCitaPreviewAlvo.lei) return;
  const alvo = leiCitaPreviewAlvo;
  /* DE FORA DO LEITOR (o resumo): a lei sobe por cima de quem chamou e, ao
   * fechar, quem chamou repinta — nada de "voltar para a lei de origem" */
  if (alvo.ctx && !alvo.ctx.dentro) {
    $("dlgLeiCitaPreview").close();
    leiVoltaPara = alvo.ctx.aoVoltar || null;
    const achou = leiAbrirNoArtigo(alvo.ctx.disciplina, alvo.ctx.topico, alvo.lei.id, alvo.num, alvo.sub);
    if (alvo.num && !achou) {
      try { uiAlert(t("qs_lei_link_nao_achou", { a: alvo.sub.numCru || alvo.num, l: alvo.lei.nome })); } catch (e) {}
    }
    return;
  }
  const disciplina = leiAtual && leiAtual.disciplina;
  const topico = leiAtual && leiAtual.topico;
  const idOrigem = leiIdAtual;
  const artOrigem = leiCitaPreviewOrigemArt;
  $("dlgLeiCitaPreview").close();
  if (disciplina && topico) {
    leiVoltaPara = () => {
      try { leiAbrirNoArtigo(disciplina, topico, idOrigem, artOrigem); } catch (e) {}
    };
  }
  leiAbrirNoArtigo(disciplina, topico, alvo.lei.id, alvo.num, alvo.sub);
}

/* =====================================================================
 * A NOTA DO ARTIGO — "do que ele trata", para reconhecer sem abrir
 *
 * Uma citação sozinha ("art. 151") não diz nada de cabeça a quem não
 * decorou a lei — a diferença entre "onde estava mesmo isso?" e
 * reconhecer de relance. A nota é curta de propósito: não é um resumo
 * do artigo, é o gancho que lembra do assunto ("isenção na
 * exportação"), não o texto reescrito.
 *
 * A IA PODE SUGERIR; QUEM DECIDE SE FICA É QUEM ESTUDA — a mesma regra
 * da tese e do resumo da jurisprudência. Por isso não há "aplicar
 * direto": a sugestão cai na MESMA caixa que se edita à mão, e só vira
 * nota de verdade quando a pessoa clica em guardar.
 * ===================================================================== */
let leiNotaArt = null;
/* A NOTA POR TRECHO usa a MESMA janela (dlgLeiNota), em vez de uma
 * segunda janela quase idêntica — só troca o que está em `leiNotaArt`
 * (nota de artigo) por `leiNotaTrechoAlvo` (nota de trecho), os dois
 * mutuamente exclusivos: abrir um zera o outro. leiNotaSugerir/
 * leiNotaSalvar abaixo checam qual dos dois está ativo. */
let leiNotaTrechoAlvo = "";

function leiNotaAbrir(a) {
  if (!a || !$("dlgLeiNota")) return;
  leiNotaArt = a;
  leiNotaTrechoAlvo = "";
  $("leiNotaTitulo").textContent = t("lei_nota_titulo", { a: a.rotulo });
  $("leiNotaTexto").placeholder = t("lei_nota_placeholder");
  $("leiNotaTexto").value = leiIdAtual ? leiNotaDe(leiIdAtual, a.num) : "";
  $("leiNotaPrompt").hidden = true;
  $("leiNotaPromptTxt").value = "";
  abrirModal("dlgLeiNota");
}

/* Chamada depois que a marca "nota" já pegou de verdade
 * (matMarcarSelecao devolveu true) — o trecho é o mesmo que estava
 * selecionado, capturado ANTES da marcação (leiNotaTrechoMarcar). */
function leiNotaTrechoAbrir(trecho) {
  if (!trecho || !$("dlgLeiNota")) return;
  leiNotaArt = null;
  leiNotaTrechoAlvo = trecho;
  $("leiNotaTitulo").textContent = t("lei_nota_trecho_titulo",
    { t: trecho.length > 60 ? trecho.slice(0, 60) + "…" : trecho });
  $("leiNotaTexto").placeholder = t("lei_nota_trecho_placeholder");
  const existente = leiIdAtual ? leiNotaTrechoDe(leiIdAtual, trecho) : null;
  $("leiNotaTexto").value = existente ? existente.texto : "";
  $("leiNotaPrompt").hidden = true;
  $("leiNotaPromptTxt").value = "";
  abrirModal("dlgLeiNota");
}

function leiNotaSugerir() {
  if (leiNotaArt) {
    $("leiNotaPromptTxt").value = t("lei_nota_prompt",
      { artigo: leiNotaArt.rotulo, texto: leiNotaArt.texto });
    $("leiNotaPrompt").hidden = false;
    try { leiReg("nota", "sugestão de nota copiada", leiNotaArt.rotulo); } catch (e) {}
    return;
  }
  if (leiNotaTrechoAlvo) {
    $("leiNotaPromptTxt").value = t("lei_nota_trecho_prompt",
      { texto: leiNotaTrechoAlvo });
    $("leiNotaPrompt").hidden = false;
    try { leiReg("nota", "sugestão de nota de trecho copiada",
             leiNotaTrechoAlvo.slice(0, 60)); } catch (e) {}
  }
}

function leiNotaCopiarPrompt() {
  try { navigator.clipboard.writeText($("leiNotaPromptTxt").value); } catch (e) {}
}

function leiNotaSalvar() {
  if (!leiIdAtual) return false;
  const texto = String($("leiNotaTexto").value || "").trim();

  if (leiNotaTrechoAlvo) {
    const ok = leiNotaTrechoGuardar(leiIdAtual, leiNotaTrechoAlvo, texto);
    if (ok) {
      $("dlgLeiNota").close();
      try { leiReg("nota", texto ? "nota de trecho guardada" : "nota de trecho apagada",
               leiNotaTrechoAlvo.slice(0, 60)); }
      catch (e) {}
      leiPintarLeitura();
    }
    return ok;
  }

  if (!leiNotaArt) return false;
  const ok = leiNotaGuardar(leiIdAtual, leiNotaArt.num, texto);
  if (ok) {
    $("dlgLeiNota").close();
    try { leiReg("nota", texto ? "nota guardada" : "nota apagada", leiNotaArt.rotulo); }
    catch (e) {}
    leiPintarLeitura();
  }
  return ok;
}

/* Botão da barra de marcas: marca o trecho selecionado como "nota" e,
 * se pegou de verdade, já abre a caixa para escrever a anotação — o
 * gesto vira um só (selecionar → clicar → escrever), sem uma parada
 * extra só para "confirmar que marcou". */
function leiNotaTrechoMarcar() {
  const trecho = matSelGuardada;
  if (!matMarcarSelecao("nota", "lei")) return;
  leiNotaTrechoAbrir(trecho);
}

/* ---------------------------------------------------------------------
 * EDITAR UM ARTIGO
 *
 * A edição era uma caixa de texto com a lei inteira dentro. Para trocar
 * a redação do art. 35 numa lei de 115 artigos era preciso rolar até
 * achar, mexer no meio de cinco mil palavras e torcer para não ter
 * apagado o vizinho — sem contar as marcas coloridas espalhadas pelo
 * texto, que somem junto com o trecho errado sem avisar.
 *
 * Aqui a unidade de edição é o artigo, porque é a unidade em que a lei
 * muda. Uma emenda troca a redação de UM artigo, ou acrescenta UM artigo
 * — nunca "reescreve o arquivo". A janela mostra só aquele pedaço, e o
 * resto do texto é intocado por construção: a substituição é feita por
 * endereço de linha, não por busca e troca.
 *
 * A caixa com a lei inteira continua existindo, para colar uma lei nova
 * de uma vez. Ela deixou de ser o único caminho, que era o problema.
 * ------------------------------------------------------------------ */

let leiEdNum = "";          /* "" = artigo novo */
/* (19.163.0) o que é a mudança, numa lei já gravada: "correcao" (erro de leitura, sem selo) ou "alteracao" (outra norma) */
let leiEdModo = "alteracao";

function leiEdAbrir(num, modo) {
  if (!$("dlgLeiArt")) return;
  if (modo) leiEdModo = modo === "correcao" ? "correcao" : "alteracao";
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  const texto = String($("leiTexto").value || "");
  const camada = leiEmCamada();
  leiEdNum = num ? leiNumNormal(num) : "";

  const arts = camada ? leiArtigosEfetivos(l) : leiArtigos(texto);
  const a = leiEdNum ? arts.filter((x) => x.num === leiEdNum)[0] : null;

  /* (19.163.0) a pergunta só faz sentido num artigo que já existe numa lei gravada */
  const temTipo = !!(camada && a);
  const corr = temTipo && leiEdModo === "correcao";
  const tipoCx = $("leiArtTipoCx");
  if (tipoCx) {
    tipoCx.hidden = !temTipo;
    if ($("leiArtTipoCorr")) { $("leiArtTipoCorr").checked = corr; $("leiArtTipoCorr").onchange = () => { leiEdModo = "correcao"; leiEdModoPintar(a); }; }
    if ($("leiArtTipoAlt")) { $("leiArtTipoAlt").checked = !corr; $("leiArtTipoAlt").onchange = () => { leiEdModo = "alteracao"; leiEdModoPintar(a); }; }
  }
  $("leiArtTitulo").textContent = a
    ? t(corr ? "lei_art_corr_titulo" : "lei_art_ed_titulo", { a: a.rotulo })
    : t("lei_art_novo_titulo");
  $("leiArtSub").textContent = a
    ? [(l && l.nome) || "", a.divisao].filter(Boolean).join(" · ")
    : t("lei_art_novo_ajuda");
  $("leiArtTexto").value = a ? a.texto : "";
  $("leiArtAviso").textContent = "";
  $("btnLeiArtApagar").hidden = !a;

  /* o campo da norma alteradora só aparece depois que a lei já tem base:
   * é a mesma distinção da janela inteira — colagem inicial não tem
   * "norma que alterou", porque nada foi alterado ainda */
  const cxFonte = $("leiArtFonteCx");
  if (cxFonte) {
    cxFonte.hidden = !camada || corr;
    if (camada) $("leiArtFonte").value = (a && a.fonteAlteracao) || "";
  }
  if ($("btnLeiArtApagar")) $("btnLeiArtApagar").hidden = !a || corr;

  /* a lista de artigos ao lado: trocar de artigo sem fechar e reabrir */
  const cx = $("leiArtLista");
  if (cx) {
    cx.innerHTML = "";
    arts.forEach((x) => {
      const b = document.createElement("button");
      b.className = "lei-art-item" + (x.num === leiEdNum ? " lei-art-item-on" : "")
        + (x.alterado || x.revogado ? " lei-art-item-alt" : "");
      b.textContent = x.rotulo + (x.ementa ? " — " + x.ementa : "");
      b.title = x.divisao || "";
      b.onclick = () => leiEdTrocar(x.num);
      cx.append(b);
    });
    const bNovo = document.createElement("button");
    bNovo.className = "lei-art-item lei-art-item-novo";
    bNovo.textContent = t("lei_art_novo");
    bNovo.title = t("lei_art_novo_ajuda");
    bNovo.onclick = () => leiEdTrocar("");
    cx.append(bNovo);
  }

  abrirModal("dlgLeiArt");
  leiReg("editar", a ? "edição de artigo aberta" : "artigo novo",
         a ? a.rotulo : "");
}

/* (19.163.0) trocar entre "correção de leitura" e "alteração da lei" sem perder o que foi digitado */
function leiEdModoPintar(a) {
  const corr = leiEdModo === "correcao" && !!a;
  if (a) $("leiArtTitulo").textContent = t(corr ? "lei_art_corr_titulo" : "lei_art_ed_titulo", { a: a.rotulo });
  if ($("leiArtFonteCx")) $("leiArtFonteCx").hidden = !leiEmCamada() || corr;
  if ($("btnLeiArtApagar")) $("btnLeiArtApagar").hidden = !a || corr;
  if ($("leiArtAviso")) $("leiArtAviso").textContent = corr ? t("lei_art_corr_aviso") : "";
}

/* Trocar de artigo dentro da janela SEM perder o que foi digitado sem
 * querer: se há alteração pendente, ela é salva antes. Perguntar a cada
 * clique da lista transformaria navegar em interrogatório. */
function leiEdTrocar(num) {
  if (leiEdSujo()) leiEdSalvar(true);
  leiEdAbrir(num);
}

function leiEdSujo() {
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  const texto = String($("leiTexto").value || "");
  const a = leiEdNum
    ? (leiEmCamada() ? leiArtigosEfetivos(l) : leiArtigos(texto))
        .filter((x) => x.num === leiEdNum)[0]
    : null;
  const agora = String(($("leiArtTexto") || {}).value || "").replace(/\s+$/, "");
  if (!a) return !!agora.trim();
  return agora !== String(a.texto || "").replace(/\s+$/, "");
}

function leiEdSalvar(silencioso) {
  const novo = String(($("leiArtTexto") || {}).value || "").replace(/\s+$/, "");
  const texto = String($("leiTexto").value || "");
  if (!novo.trim()) {
    $("leiArtAviso").textContent = t("lei_art_vazio");
    return false;
  }
  /* o texto tem de continuar sendo um artigo: sem o "Art. N" na frente,
   * o pedaço deixaria de ser encontrável e o marcador, os cartões e a
   * estatística perderiam a âncora de uma vez */
  const lido = leiArtigos(novo)[0];
  /* o guarda vale por si: sem ele, qualquer caminho abaixo que use
   * "lido" estoura com pilha de erro em vez de dizer o que faltou */
  if (!lido || lido.linha !== 1) {
    $("leiArtAviso").textContent = t("lei_art_sem_numero");
    return false;
  }

  /* (19.163.0) CORREÇÃO DE LEITURA: no lugar onde o artigo mora, sem selo de alteração, guardada na lei com o antes */
  if (leiEmCamada() && leiEdModo === "correcao" && leiEdNum && typeof leiCorrArtigoSalvar === "function") {
    const r = leiCorrArtigoSalvar(leiIdAtual, leiEdNum, novo);
    if (r.erro) { $("leiArtAviso").textContent = r.erro; return false; }
    try { toastMsg(t("lei_corr_art_ok", { a: r.entrada.rotulo }), 4500); } catch (e) {}
    /* (19.165.0) a mesma troca nos outros artigos que têm o mesmo trecho, com confirmação */
    { const idL = leiIdAtual, ent = r.entrada; if (typeof leiCorrArtigoOferecer === "function") setTimeout(() => { try { leiCorrArtigoOferecer(idL, ent); } catch (e) {} }, 0); }
    if (!silencioso) {
      $("dlgLeiArt").close();
      leiTrocarModo("ler");
      leiIrArtigo(r.num);
    }
    leiPintar();
    return true;
  }
  if (leiEmCamada()) {
    const fonte = String(($("leiArtFonte") || {}).value || "").trim();
    const l = leiDe(leiIdAtual);
    const efetivos = leiArtigosEfetivos(l);
    if (!leiEdNum) {
      if (efetivos.some((x) => x.num === lido.num)) {
        $("leiArtAviso").textContent = t("lei_art_ja_existe", { a: lido.numCru });
        return false;
      }
    } else if (lido.num !== leiEdNum) {
      /* renumerar: sai do número antigo (revogado se era da base, ou
       * simplesmente esquecido se era só da camada) e entra no novo */
      const eraDaBase = !!leiArtigo(l.texto, leiEdNum);
      leiArtigoAlterar(leiIdAtual, leiEdNum,
        eraDaBase ? { revogado: true, fonteAlteracao: fonte } : null);
    }
    leiArtigoAlterar(leiIdAtual, lido.num, { texto: novo, fonteAlteracao: fonte });
    leiEdNum = lido.num;
    leiReg("editar", "artigo alterado (camada de leitura e edição)",
           lido.rotulo + (fonte ? " · " + fonte : ""));
    if (!silencioso) {
      $("dlgLeiArt").close();
      leiTrocarModo("ler");
      leiIrArtigo(lido.num);
    }
    leiPintar();
    return true;
  }

  let final;
  if (leiEdNum) {
    if (lido.num !== leiEdNum) {
      /* renumerar é trocar de artigo: some do lugar antigo e entra no
       * novo, senão ficariam dois */
      const semVelho = leiSubstituirArtigo(texto, leiEdNum, "");
      final = leiInserirArtigo(String(semVelho || "").replace(/\n{3,}/g, "\n\n"), novo);
    } else {
      final = leiSubstituirArtigo(texto, leiEdNum, novo);
    }
  } else {
    final = leiInserirArtigo(texto, novo);
    if (final === null) {
      $("leiArtAviso").textContent = t("lei_art_ja_existe", { a: lido.numCru });
      return false;
    }
  }
  if (final === null) { $("leiArtAviso").textContent = t("lei_art_nao_achou"); return false; }

  $("leiTexto").value = final;
  leiSujo = true;
  leiGravar();
  leiEdNum = lido.num;
  if (!silencioso) {
    $("dlgLeiArt").close();
    leiTrocarModo("ler");
    leiIrArtigo(lido.num);
  }
  leiReg("editar", "artigo gravado", lido.rotulo);
  return true;
}

async function leiEdApagar() {
  if (!leiEdNum) return false;

  if (leiEmCamada()) {
    const l = leiDe(leiIdAtual);
    const a = leiArtigosEfetivos(l).filter((x) => x.num === leiEdNum)[0];
    if (!a) return false;
    const eraDaBase = !!leiArtigo(l.texto, leiEdNum);
    const conf = await uiConfirm(t(eraDaBase ? "lei_art_revogar_conf" : "lei_art_apagar_conf", {
      a: a.rotulo, txt: (a.corpo || "").slice(0, 160) }));
    leiDecApagar(eraDaBase ? "apagar.revogar" : "apagar.artigo", leiDecNomeAtual(), a.rotulo, a.texto || a.corpo || "", !!conf);
    if (!conf) return false;
    const fonte = String(($("leiArtFonte") || {}).value || "").trim();
    leiArtigoAlterar(leiIdAtual, leiEdNum, eraDaBase ? { revogado: true, fonteAlteracao: fonte } : null);
    $("dlgLeiArt").close();
    leiTrocarModo("ler");
    leiPintar();
    return true;
  }

  const texto = String($("leiTexto").value || "");
  const a = leiArtigo(texto, leiEdNum);
  if (!a) return false;
  /* mostra O QUE se perde antes de perguntar: "apagar o art. 35?" sem o
   * texto na frente é perguntar sobre um número */
  const conf2 = await uiConfirm(t("lei_art_apagar_conf", {
    a: a.rotulo, txt: a.corpo.slice(0, 160) }));
  leiDecApagar("apagar.artigo", leiDecNomeAtual(), a.rotulo, a.texto || a.corpo || "", !!conf2);
  if (!conf2) return false;
  $("leiTexto").value = String(leiSubstituirArtigo(texto, leiEdNum, "") || "")
    .replace(/\n{3,}/g, "\n\n");
  leiSujo = true;
  leiGravar();
  leiReg("editar", "artigo apagado", a.rotulo);
  $("dlgLeiArt").close();
  leiTrocarModo("ler");
  return true;
}

/* MODO RECITAR — só o número e a ementa; o texto fica escondido.
 *
 * É a diferença entre reconhecer e lembrar. Reler a lei dá a sensação de
 * que se sabe, porque cada linha parece familiar quando está na frente.
 * Ver "Art. 167 — São vedados:" e ter de completar mostra o que
 * realmente ficou. */
/* UM EXERCÍCIO SÓ: o artigo fechado. Houve um segundo, "texto com lacunas"
 * (o artigo inteiro com prazos, percentuais e "salvo/vedado/somente"
 * apagados), escolhido por um botão no alto da lista. Saiu: era lento — cada
 * troca repintava todos os artigos, e a cada repintura o texto de cada um
 * passava por leiComLacunas — e só escondia informação de pouca serventia
 * para quem estava treinando. A necessidade de treinar com lacunas passa a
 * ser atendida pela criação de cartões (leiClozeAbrir e o que vier dela),
 * que é o lugar de repetir espaçado. leiComLacunas e leiQuantasLacunas
 * ficam: os cartões de lacuna usam as duas. */
function leiPintarRecitar() {
  const cx = $("leiRecitar");
  if (!cx) return;
  cx.innerHTML = "";
  cx.style.fontSize = leiFonte + "px";
  const todas = leiArtigos(String($("leiTexto").value || ""));
  /* o que consta como revogado ou vetado não se recita */
  const arts = todas.filter((a) => !leiArtigoRevogado(a));
  const foraRev = todas.length - arts.length;
  if (!arts.length) {
    const p = document.createElement("p");
    p.className = "nota";
    p.textContent = t("lei_recitar_vazio");
    cx.append(p);
    return;
  }

  const cab = document.createElement("p");
  cab.className = "nota";
  /* QUAL EXERCÍCIO ESTÁ VALENDO, escrito antes de tudo. Sem esta linha
   * a tela mostra dois desenhos muito diferentes — artigos fechados ou
   * artigos com buracos — e nada dizia qual dos dois era, nem que havia
   * dois. */
  cab.textContent = t("lei_rec_modo_esc")
    + " " + t("lei_recitar_ajuda", {
      n: arts.length, v: Object.keys(leiRecitados).length,
    });
  cx.append(cab);
  if (foraRev) {
    const fr = document.createElement("p");
    fr.className = "nota lei-rec-rev";
    fr.textContent = t("lei_rec_rev_fora", { n: foraRev });
    cx.append(fr);
  }

  arts.forEach((a) => {
    const bloco = document.createElement("div");
    bloco.className = "lei-rec";

    const b = document.createElement("button");
    b.className = "lei-rec-cab";
    b.textContent = a.rotulo + (a.ementa ? " — " + a.ementa : "");
    b.title = t("lei_recitar_ver");
    b.onclick = () => {
      leiRecitados[a.num] = !leiRecitados[a.num];
      leiPintarRecitar();
    };
    bloco.append(b);

    if (leiRecitados[a.num]) {
      const d = document.createElement("div");
      d.className = "lei-rec-txt";
      d.innerHTML = matParaHtml(a.texto);
      bloco.append(d);
    }
    cx.append(bloco);
  });
}

/* ---------------------------------------------------------------------
 * NAVEGAR
 * ------------------------------------------------------------------ */

/* O ÍNDICE, QUANDO QUEM CHAMA SABE QUAL OCORRÊNCIA QUER.
 * Sem ele, "ir ao art. 5º" na Constituição inteira sempre cai no do
 * corpo — inclusive quando o clique veio do art. 5º do ADCT, que está
 * quatrocentos artigos abaixo. Com ele, a grade acerta os dois. O
 * número continua valendo sozinho: é o que a citação de uma questão
 * tem para oferecer. */
function leiIrArtigo(num, indice) {
  const alvo = leiNumNormal(num);
  const el = (indice !== undefined && indice !== null && $("leiArtI_" + indice))
    || $("leiArt_" + alvo.replace(/[^A-Z0-9-]/gi, ""));
  if (!el) return false;
  /* (19.238.0) O FILTRO DE LEITURA ESCONDIA O ALVO. Com "★ importantes" (ou "só os que caem", "só onde erro") ligado,
   * os outros artigos ficam com display:none — e "ir ao art. 544, onde você parou" não fazia nada, sem dizer por quê.
   * O salto pedido vale mais que o filtro: volta para a lei inteira e avisa. */
  try {
    if (typeof leiVerFiltro !== "undefined" && leiVerFiltro && el.classList) {
      const cls = leiVerFiltro === "caem" ? "lei-art-q" : leiVerFiltro === "imp" ? "lei-art-imp" : "lei-art-erro";
      if (!el.classList.contains(cls)) {
        leiVerDefinir("");
        try { toastMsg(t("lei_ver_saiu_para", { a: String(num) }), 3500); } catch (e) {}
      }
    }
  } catch (e) {}
  /* "center" E NÃO "start" ERA O DEFEITO, para artigo mais alto que a
   * tela. O CASO REAL: uma Emenda Constitucional cujo Art. 1º cita, por
   * inteiro, a nova redação de dezenas de artigos da Constituição — um
   * bloco de milhares de pixels. "center" mira o MEIO desse bloco, não
   * o começo: quem tocava "continuar no art. 1º" caía no meio de um
   * parágrafo qualquer, sem o cabeçalho "Art. 1º" à vista em lugar
   * nenhum — e não tinha como saber que chegou aonde pediu. "start" põe
   * o topo do bloco — o cabeçalho — no topo da tela, que é o que "ir a
   * um artigo" promete: mostrar ONDE ele começa. */
  /* EM LEI GRANDE O SALTO É INSTANTÂNEO, E DADO DUAS VEZES.
   *
   * Os artigos fora da tela não têm layout (content-visibility): ficam com
   * um tamanho ESTIMADO. Um salto suave mira a posição calculada no
   * começo e, conforme os artigos entram e ganham o tamanho real, o alvo
   * se afasta — medido, terminava ~2400 px (dez artigos) antes do pedido.
   * O salto instantâneo cai perto; o segundo, depois que o navegador
   * desenhou os vizinhos, acerta o resto. Em lei pequena nada disso vale
   * e o salto continua suave. */
  const painelLei = $("leiLeitura");
  const grandeLei = !!(painelLei && painelLei.classList && painelLei.classList.contains("lei-cv"));
  if (el.scrollIntoView) {
    try { el.scrollIntoView({ block: "start", behavior: grandeLei ? "auto" : "smooth" }); }
    catch (e) {}
    if (grandeLei) {
      setTimeout(() => {
        try { if (el.isConnected !== false) el.scrollIntoView({ block: "start", behavior: "auto" }); }
        catch (e) {}
      }, 120);
    }
  }
  if (el.classList) {
    el.classList.add("lei-art-pisca");
    /* 2200ms = os quatro pulsos de ".55s" da animação matPisca inteiros —
     * tirar a classe antes cortaria o contorno no meio de um pulso */
    setTimeout(() => { try { el.classList.remove("lei-art-pisca"); } catch (e) {} }, 2200);
  }
  return true;
}

/* =====================================================================
 * ROLAR ATÉ O INCISO CITADO
 *
 * "arts. 148, I, 153, I, II, IV e V; e 154, II" — a citação diz o INCISO, e
 * levar só ao artigo obriga a procurar o inciso dentro dele. leiAcharUnidades
 * (lei-seca.js) lê a estrutura do artigo (parágrafo, inciso, alínea, item) e
 * diz quais linhas são as citadas; aqui a tela rola até a primeira e destaca
 * todas. Quando o inciso vem no meio de um trecho corrido (uma linha só, "I -
 * …; II - …"), a linha inteira é destacada: é o menor pedaço que a tela tem.
 * ===================================================================== */
function leiBlocoDoArtigo(num, indice) {
  const alvo = leiNumNormal(num);
  return (indice !== undefined && indice !== null && $("leiArtI_" + indice))
    || $("leiArt_" + alvo.replace(/[^A-Z0-9-]/gi, ""));
}

/* os elementos de texto do artigo desenhado, na ordem em que aparecem */
function leiLinhasDesenhadas(el, acc) {
  acc = acc || [];
  Array.from((el && el.children) || []).forEach((c) => {
    const tag = String(c.tagName || c.tag || "").toUpperCase();
    if (tag === "P" || tag === "LI" || (c.className && /mat-num/.test(c.className))) acc.push(c);
    else leiLinhasDesenhadas(c, acc);
  });
  return acc;
}

function leiIrUnidade(num, sub) {
  if (!sub || !((sub.incisos || []).length || (sub.paragrafos || []).length)) return false;
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  if (!l) return false;
  const a = leiArtigosEfetivos(l).filter((x) => x.num === leiNumNormal(num))[0];
  const bloco = leiBlocoDoArtigo(num);
  if (!a || !bloco) return false;
  const unidades = leiAcharUnidades(a.texto, sub);
  if (!unidades.length) return false;
  return leiRolarParaUnidades(bloco, a.texto, unidades, num);
}

/* Rola até as linhas desenhadas que correspondem às unidades e as destaca. As unidades vêm de
 * leiEstruturaArtigo (cada uma sabe a linha do artigo em que começa); a tela é achada pelo início
 * do texto da linha, o que funciona tanto para uma citação ("art. 148, I") quanto para o toque no
 * mapa. */
function leiRolarParaUnidades(bloco, textoArt, unidades, num) {
  const linhas = String(textoArt || "").split("\n");
  const so = (s) => String(s || "").replace(/==[!?§*~@]?|\*\*|_/g, "").replace(/[^0-9A-Za-zÀ-ú]/g, "").slice(0, 14).toLowerCase();
  const desenhadas = leiLinhasDesenhadas(bloco);
  const alvos = [];
  unidades.forEach((u) => {
    const ini = so(linhas[u.linha]);
    if (!ini) return;
    const el = desenhadas.filter((e) => so(e.textContent) === ini)[0];
    if (el && alvos.indexOf(el) < 0) alvos.push(el);
  });
  if (!alvos.length) return false;
  alvos.forEach((e) => { if (e.classList) e.classList.add("lei-unidade-alvo"); });
  try { alvos[0].scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) {}
  setTimeout(() => alvos.forEach((e) => { try { e.classList.remove("lei-unidade-alvo"); } catch (x) {} }), 4500);
  try { leiReg("navegar", "rolou até o trecho citado", "art. " + num + " · " + unidades.map(leiRotuloDaUnidade).join(", ")); }
  catch (e) {}
  return true;
}

/* =====================================================================
 * IR PARA… — O MAPA DA LEI
 *
 * Eram três botões atrás de "ir para…": "capítulos", "ir ao artigo" e "artigos que mais
 * caem". Agora "ir para…" abre UMA tela, o mapa da lei:
 *   · a árvore de divisões (Livro › Título › Capítulo › Seção), com os artigos de cada uma;
 *   · cada artigo é um toque que leva até ele; a seta ▾ abre os parágrafos, incisos e alíneas
 *     dele, e cada um leva direto ao trecho;
 *   · o que era "artigos que mais caem" vive nos próprios artigos: o número de questões suas,
 *     a borda laranja de "caiu em prova", a vermelha de "erra mais do que acerta", o inciso que
 *     já apareceu nas suas questões — e um filtro que lista só esses, na ordem do ranking;
 *   · o que era "capítulos" vive nos próprios capítulos: quantos artigos e minutos, "marcar
 *     lido" (que leva o marcador ao fim do capítulo) e, ao tocar o nome, o registro de estudo
 *     passa a contar só aquele capítulo;
 *   · uma busca: "150", "148 I", "40 §4", o nome de um capítulo ou uma palavra do artigo.
 *
 * Nada aqui é desenhado até ser aberto: lei de 424 artigos abre com os títulos, e os artigos
 * de um capítulo só entram na tela quando ele se abre.
 * ===================================================================== */
const LEI_IR_FILTROS = ["todos", "caem", "erros", "prova", "parei", "ineditos", "semcartao", "importantes"];
let leiIrFiltro = "todos";
let leiIrAbertos = null;          /* ids dos nós abertos: sobrevivem a repintar */
let leiIrPrimeiro = null;         /* o que o Enter da busca faz */

/* Os artigos que a conferência apontou (título dentro de artigo, sufixo sem base, numeração grave)
 * ganham um sinal no mapa. As "divisões sem nome" NÃO entram: são leves e não afetam o artigo.
 * A conferência lê o texto todo, então o resultado fica guardado por texto. */
let leiIrAlertasCache = { texto: null, alertas: {} };
function leiIrAlertas(texto, opc) {
  /* a chave leva também o que a pessoa mandou manter no original: mudar isso muda a leitura */
  const chave = texto + "§§" + leiJsonEstavel((opc && opc.recusados) || {});
  if (leiIrAlertasCache.texto === chave) return leiIrAlertasCache.alertas;
  const alertas = {};
  try {
    leiDiagnosticarLei(texto, opc).itens.forEach((it) => {
      if (it.indice >= 0 && (it.gravidade === "grave" || it.tipo === "titulo_no_artigo" || it.tipo === "sufixo_sem_base")) alertas[it.indice] = true;
    });
  } catch (e) {}
  leiIrAlertasCache = { texto: chave, alertas };
  return alertas;
}

function leiIrDados() {
  const texto = String(($("leiTexto") || {}).value || "");
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  const opc = l ? leiOpcDaLei(l) : undefined;
  const est = leiEstruturaLei(texto, opc);
  const ranking = {};
  let lista = [];
  try { lista = leiRanking(leiIdAtual); } catch (e) { lista = []; }
  lista.forEach((r) => { ranking[r.num] = r; });
  const blocosPorNo = {};
  (l ? leiBlocos(texto, opc) : []).forEach((b) => { (blocosPorNo[b.divisaoId] = blocosPorNo[b.divisaoId] || []).push(b); });
  const efetivos = l ? leiArtigosEfetivos(l) : est.artigos;
  /* (v18.82.0) a régua da barrinha "o quanto cai": o artigo que mais cai nesta lei */
  const calorMax = lista.reduce((m, r) => Math.max(m, (r.questoes || 0) + 2 * (r.prova || 0)), 0);
  return { texto, l, est, arts: est.artigos, ranking, lista, calorMax, blocosPorNo, lidos: (l && l.blocos) || {},
    parei: l ? l.parei : "", pareiIdx: l ? leiIndiceDoMarcador(l, efetivos) : -1, efetivos, alertas: leiIrAlertas(texto, opc) };
}

function leiIrIr(num, indice) {
  if ($("dlgLeiIr") && $("dlgLeiIr").open) $("dlgLeiIr").close();
  if (leiModo === "editar") leiTrocarModo("ler");
  /* o índice viaja junto: é o que separa o art. 5º do corpo do art. 5º do ADCT */
  return leiIrArtigo(num, indice);
}

function leiIrIrUnidade(a, u, textoArt) {
  if ($("dlgLeiIr") && $("dlgLeiIr").open) $("dlgLeiIr").close();
  if (leiModo === "editar") leiTrocarModo("ler");
  const bloco = leiBlocoDoArtigo(a.num, a.indice);
  if (bloco && leiRolarParaUnidades(bloco, textoArt, [u], a.num)) return true;
  return leiIrArtigo(a.num, a.indice);
}

function leiIrResumoNo(d, no) {
  let min = 0, blocos = 0, lidos = 0;
  const visita = (n) => {
    (d.blocosPorNo[n.id] || []).forEach((b) => { blocos++; min += b.minutos; if (d.lidos[b.chave]) lidos++; });
    n.filhos.forEach(visita);
  };
  visita(no);
  return { min, blocos, lidos };
}

/* os parágrafos, incisos e alíneas de UM artigo — desenhados só quando a seta é tocada */
function leiIrUnidadesEl(d, a, est) {
  const painel = document.createElement("div");
  painel.className = "lei-ir-un";
  const ef = (d.efetivos && d.efetivos[a.indice]) || a;
  const e = leiEstruturaArtigo(ef.texto);
  if (!e.unidades.length) {
    const n = document.createElement("div");
    n.className = "nota";
    n.textContent = t("lei_ir_sem_unidades");
    painel.append(n);
    return painel;
  }
  const cobrados = (est && est.incisos) || [];
  e.unidades.forEach((u) => {
    const b = document.createElement("button");
    b.type = "button";
    const rom = u.tipo === "inciso" ? ((u.rotulo.match(/^[IVXLCDM]+/i) || [""])[0]).toUpperCase() : "";
    const cai = !!rom && cobrados.indexOf(rom) >= 0;
    b.className = "lei-ir-u lei-ir-u" + Math.min(4, Math.max(1, u.nivel || 1)) + (cai ? " lei-ir-u-cai" : "") + (u.revogacao ? " lei-ir-u-rev" : "");
    const r = document.createElement("span");
    r.className = "lei-ir-u-rot";
    r.textContent = String(u.rotulo || u.chave).replace(/\s*[-–]$/, "");
    const x = document.createElement("span");
    x.className = "lei-ir-u-tx";
    x.textContent = String(u.texto || "").replace(/\s+/g, " ").slice(0, 80);
    b.append(r, x);
    b.title = u.revogacao ? t("lei_ir_u_rev") : cai ? t("lei_ir_u_cai") : String(u.texto || "").replace(/\s+/g, " ").slice(0, 200);
    b.onclick = () => leiIrIrUnidade(a, u, ef.texto);
    painel.append(b);
  });
  return painel;
}

/* "art. 1º" quando o ramo tem um artigo só; "arts. 2º a 5º (4)" nos outros */
function leiMapaArtsTxt(no, arts) {
  if (!no.total) return t("lei_mapa_vazio");
  const de = arts[no.de].numCru, ate = arts[no.ate].numCru;
  return no.total === 1 || de === ate ? t("lei_mapa_art_1", { de }) : t("lei_mapa_arts", { de, ate, n: no.total });
}

/* A CLASSE DE UM NÓ DA ÁRVORE. Livro e Título (nível 1 a 3) pesam mais que Capítulo e Seção, e
 * o recuo PARA no 4º nível: a árvore não vira uma escada que empurra tudo para a direita. */
function leiMapaNoClasse(no, fundo) {
  return "lei-mapa-no" + (!no.virtual && no.nivel >= 1 && no.nivel <= 3 ? " lei-mapa-no-alto" : "")
    + (fundo >= 3 ? " lei-mapa-no-raso" : "");
}

/* O artigo tem parágrafo, inciso ou alínea? Uma olhada barata no texto, para nem oferecer a seta
 * onde não há o que abrir (a maioria dos artigos é só o caput). */
function leiIrTemUnidades(texto) {
  return /§\s*\d|[Pp]ar[áa]grafo\s+[úu]nico|(?:^|\n|[:;]\s*)(?:[IVXLCDM]{1,6}\s*[-–—)]|[a-z]\))\s/.test(String(texto || ""));
}

/* (v18.82.0) O DOMÍNIO REAL DO ARTIGO, pelas questões que o citam: o acerto no chute vale 1/4 (qsValorAcerto, já somado
 * em r.acertos). Sem tentativa, nada (null). verde ≥ 80% · amarelo ≥ 55% · vermelho abaixo. */
function leiIrDominio(r) {
  const tot = r ? (r.acertosN || 0) + (r.chutes || 0) + (r.erros || 0) : 0;
  if (!tot) return null;
  const pct = (r.acertos || 0) / tot;
  return { pct, faixa: pct >= 0.8 ? "verde" : pct >= 0.55 ? "amarelo" : "vermelho", tot };
}
/* O QUANTO CAI, relativo ao artigo que mais cai nesta lei (questões + 2 × "caiu na prova"), de 0 a 100 */
function leiIrCalor(r, max) {
  const p = r ? (r.questoes || 0) + 2 * (r.prova || 0) : 0;
  return p && max ? Math.max(8, Math.round((p / max) * 100)) : 0;
}

/* UM COMPONENTE POR ARTIGO: o número (leva ao artigo), o selo de questões e a seta (abre a
 * estrutura) numa pílula só, com a cor do estado. Cada parte continua com o seu toque.
 * (v18.82.0) TRÊS SINAIS ao mesmo tempo, em vez de uma borda que vencia as outras: o FUNDO diz o
 * domínio real (verde/amarelo/vermelho), a BARRINHA de baixo diz o quanto o artigo cai, e 🎲 diz
 * que houve acerto no chute. A borda continua dizendo onde parou, caiu em prova, erra mais. */
function leiIrChipEl(d, a) {
  const cel = document.createElement("span");
  const est = d.ranking[a.num];
  const ehErro = !!(est && est.erros > est.acertos), ehProva = !!(est && est.prova), ehParei = a.indice === d.pareiIdx;
  const sel = ehErro ? "erro" : ehProva ? "prova" : ehParei ? "parei" : "";
  const alerta = !!(d.alertas && d.alertas[a.indice]);
  const revogado = leiArtigoRevogado(a);
  const dom = leiIrDominio(est);
  cel.className = "lei-ir-cel" + (sel ? " lei-ir-cel-" + sel : "") + (alerta ? " lei-ir-cel-alerta" : "") + (revogado ? " lei-ir-cel-rev" : "")
    + (dom ? " lei-ir-dom-" + dom.faixa : "");
  const b = document.createElement("button");
  b.type = "button";
  b.className = "lei-ir-n" + (ehParei ? " lei-ir-parei" : "") + (ehProva ? " lei-ir-prova" : "") + (ehErro ? " lei-ir-erro" : "");
  b.textContent = a.numCru;
  const dicas = [];
  if (ehParei) dicas.push(t("lei_ir_dica_parei"));
  if (ehProva) dicas.push(t("lei_ir_dica_prova", { n: est.prova }));
  if (est && est.questoes) dicas.push(t("lei_ir_dica_q", { n: est.questoes }));
  if (dom) dicas.push(t("lei_ir_dica_dom", { p: Math.round(dom.pct * 100), n: dom.tot }) + (est.chutes ? " " + t("lei_ir_dica_chutes", { n: est.chutes }) : ""));
  const bcs = est && est.bancas ? Object.keys(est.bancas).sort((x, y) => est.bancas[y] - est.bancas[x]) : [];
  if (bcs.length) dicas.push(t("lei_ir_dica_bancas", { b: bcs.map((k) => k + " " + est.bancas[k]).join(", ") }));
  if (alerta) dicas.push(t("lei_ir_dica_alerta"));
  if (revogado) dicas.push(t("lei_ir_dica_rev"));
  b.title = dicas.length ? dicas.join(" · ") : t("lei_ir_dica_simples", { a: a.rotulo });
  b.onclick = () => leiIrIr(a.num, a.indice);
  cel.append(b);
  if (est && est.questoes) {
    const q = document.createElement("span");
    q.className = "lei-ir-q";
    q.textContent = String(est.questoes) + (est.chutes ? " 🎲" : "");
    q.title = t("lei_ir_dica_q", { n: est.questoes }) + (est.chutes ? " " + t("lei_ir_dica_chutes", { n: est.chutes }) : "");
    cel.append(q);
  }
  const calor = leiIrCalor(est, d.calorMax);
  if (calor) {
    const bar = document.createElement("i");
    bar.className = "lei-ir-calor";
    bar.style.width = calor + "%";
    cel.append(bar);
  }
  const ef = (d.efetivos && d.efetivos[a.indice]) || a;
  if (leiIrTemUnidades(ef.texto)) {
    const m = document.createElement("button");
    m.type = "button";
    m.className = "lei-ir-mais";
    m.textContent = "▾";
    m.title = t("lei_ir_unidades");
    let painel = null;
    m.onclick = () => {
      if (!painel) { painel = leiIrUnidadesEl(d, a, est); cel.append(painel); }
      else painel.hidden = !painel.hidden;
      m.textContent = painel.hidden ? "▾" : "▴";
      if (cel.classList) cel.classList.toggle("lei-ir-cel-aberta", !painel.hidden);
    };
    cel.append(m);
  }
  return cel;
}

/* ler só este bloco (o registro de estudo passa a contar só ele) e marcar como lido */
function leiIrLerBloco(b, ev) {
  if (ev && ev.preventDefault) ev.preventDefault();
  if (ev && ev.stopPropagation) ev.stopPropagation();
  const de = b.artigos[0];
  leiBlocoAberto = b.chave;
  leiIrIr(de.num, de.indice);
}
function leiIrMarcarBloco(d, b, lido, ev) {
  if (ev && ev.preventDefault) ev.preventDefault();
  if (ev && ev.stopPropagation) ev.stopPropagation();
  leiBlocoLido(d.l.id, b.chave, !lido);
  /* marcar o capítulo lido move o marcador para o último artigo dele: as duas coisas dizem a
   * mesma verdade, e deixá-las discordando é o começo de "o app não sabe onde eu estou" */
  if (!lido) leiParar(d.l.id, b.ate, b.artigos[b.artigos.length - 1].indice);
  try { leiReg("bloco", lido ? "capítulo desmarcado" : "capítulo lido", d.l.nome + " · " + b.nome); }
  catch (e) {}
  leiPintar();
  leiIrPintar();
}
function leiIrBotaoLido(d, b) {
  const lido = !!d.lidos[b.chave];
  const chk = document.createElement("button");
  chk.type = "button";
  chk.className = "btn-min lei-bloco-chk" + (lido ? " btn-min-ok" : "");
  chk.textContent = lido ? t("lei_bloco_lido", { d: d.lidos[b.chave] }) : t("lei_bloco_marcar");
  chk.title = t("lei_bloco_marcar_ajuda");
  chk.onclick = (ev) => leiIrMarcarBloco(d, b, lido, ev);
  return chk;
}

/* as ações do capítulo NO CABEÇALHO dele (quando o capítulo é um bloco só): sem linha extra */
function leiIrAcoesBloco(d, b) {
  const cx = document.createElement("span");
  cx.className = "lei-ir-acoes";
  const de = b.artigos[0], ate = b.artigos[b.artigos.length - 1];
  const ler = document.createElement("button");
  ler.type = "button";
  ler.className = "lei-ir-ler";
  ler.textContent = t("lei_ir_bloco_ler_curto");
  ler.title = t("lei_ir_bloco_ler", { de: de.numCru, ate: ate.numCru });
  ler.onclick = (ev) => leiIrLerBloco(b, ev);
  cx.append(ler);
  if (d.l) cx.append(leiIrBotaoLido(d, b));
  return cx;
}

/* capítulo partido em VÁRIOS blocos de leitura: uma linha por bloco, com o tempo dele */
function leiIrBlocoEl(d, b) {
  const lido = !!d.lidos[b.chave];
  const linha = document.createElement("div");
  linha.className = "lei-bloco" + (lido ? " lei-bloco-lido" : "");
  const de = b.artigos[0], ate = b.artigos[b.artigos.length - 1];
  const nome = document.createElement("button");
  nome.type = "button";
  nome.className = "lei-bloco-nome";
  nome.textContent = t("lei_ir_bloco_ler", { de: de.numCru, ate: ate.numCru });
  nome.title = t("lei_bloco_ir", { de: b.de, ate: b.ate });
  nome.onclick = (ev) => leiIrLerBloco(b, ev);
  const meta = document.createElement("span");
  meta.className = "lei-bloco-meta";
  meta.textContent = t("lei_bloco_meta", { n: b.quantos, min: b.minutos });
  linha.append(nome, meta);
  if (d.l) linha.append(leiIrBotaoLido(d, b));
  return linha;
}

function leiIrNoEl(d, no, fundo) {
  const det = document.createElement("details");
  /* a partir do 4º nível o recuo para: a árvore não vira uma escada que empurra tudo para a direita */
  det.className = leiMapaNoClasse(no, fundo);
  const sm = document.createElement("summary");
  const rs = leiIrResumoNo(d, no);
  let txt = no.rotulo;
  if (no.total) txt += " · " + leiMapaArtsTxt(no, d.arts);
  if (d.l && rs.blocos) {
    txt += " · ~" + rs.min + " min";
    if (rs.lidos && rs.blocos > 1) txt += " · " + t("lei_ir_lidos", { k: rs.lidos, n: rs.blocos });
  }
  const todosLidos = !!(d.l && rs.blocos && rs.lidos === rs.blocos);
  const rot = document.createElement("span");
  rot.className = "lei-mapa-no-txt" + (todosLidos ? " lei-mapa-no-lido" : "");
  rot.textContent = (todosLidos ? "✓ " : "") + txt;
  sm.append(rot);
  const blocos = d.blocosPorNo[no.id] || [];
  if (blocos.length === 1) sm.append(leiIrAcoesBloco(d, blocos[0]));
  det.append(sm);
  let pronto = false;
  const encher = () => {
    if (pronto) return;
    pronto = true;
    if (blocos.length > 1) blocos.forEach((b) => det.append(leiIrBlocoEl(d, b)));
    if (no.artigos.length) {
      const g = document.createElement("div");
      g.className = "lei-ir-grade";
      no.artigos.forEach((i) => g.append(leiIrChipEl(d, d.arts[i])));
      det.append(g);
    }
    no.filhos.forEach((f) => det.append(leiIrNoEl(d, f, fundo + 1)));
  };
  det.ontoggle = () => {
    if (det.open) { leiIrAbertos.add(no.id); encher(); }
    else leiIrAbertos.delete(no.id);
  };
  det.encher = encher;
  if (leiIrAbertos.has(no.id)) { det.open = true; encher(); }
  return det;
}

/* uma linha da lista (filtro ou busca): o artigo, o que se sabe dele, e o botão de ir */
function leiIrLinhaEl(d, a, r, u, textoArt) {
  const item = document.createElement("div");
  item.className = "duv-item";
  const tit = document.createElement("div");
  tit.className = "duv-titulo";
  tit.textContent = a.rotulo + (u ? " · " + String(u.rotulo || u.chave).replace(/\s*[-–]$/, "") : "")
    + (!u && a.ementa ? " — " + a.ementa : "");
  const sub = document.createElement("div");
  sub.className = "nota";
  if (u) sub.textContent = String(u.texto || "").replace(/\s+/g, " ").slice(0, 160);
  else {
    const partes = [];
    /* "17 questões · 14 acertos · 3 erros": no plural certo e sem contar o que é zero */
    const pl = (n, k) => t(k + (n === 1 ? "_1" : ""), { n });
    if (r && r.questoes) partes.push(pl(r.questoes, "lei_rank_questoes"));
    if (r && r.acertosN) partes.push(pl(r.acertosN, "lei_rank_acertos"));
    if (r && r.chutes) partes.push(t("lei_rank_chutes", { n: r.chutes }));
    if (r && r.erros) partes.push(pl(r.erros, "lei_rank_erros"));
    if (r && r.prova) partes.push(pl(r.prova, "lei_rank_prova"));
    if (r && r.incisos.length) partes.push(t("lei_rank_incisos", { i: r.incisos.join(", ") }));
    if (a.indice === d.pareiIdx) partes.unshift(t("lei_ir_dica_parei"));
    sub.textContent = partes.join(" · ");
    if (r && r.erros > r.acertos) sub.classList.add("lei-velha");
  }
  const b = document.createElement("button");
  b.type = "button";
  b.className = "btn-min";
  b.textContent = t("lei_rank_ver");
  b.onclick = () => (u ? leiIrIrUnidade(a, u, textoArt) : leiIrIr(a.num, a.indice));
  item.append(tit, sub, b);
  return item;
}

/* =====================================================================
 * OS ARTIGOS QUE VOCÊ NUNCA VIU (v18.83.0)
 *
 * "Visto" é o que o app já sabe, sem tabela nova: está antes do "parei"
 * (leitura em ordem), num capítulo marcado como lido, tem cartão, tem
 * questão respondida, tem nota, ou foi marcado "já vi". O resto é inédito.
 *
 * Trezentos inéditos em ordem numérica paralisam — e o estudante cansa no
 * art. 20 e perde o que cai. Três camadas, nesta ordem:
 *  🔥 os que CAEM (questões suas ou "caiu na prova") e você nunca viu;
 *  🎯 os vizinhos deles (o mesmo capítulo/seção de um artigo que cai);
 *  📚 o resto da lei, para fechar a leitura.
 * Revogados ficam de fora.
 * ===================================================================== */
function leiNuncaVistos(d) {
  const l = d.l;
  if (!l) return { cobrados: [], vizinhos: [], resto: [], vistos: 0, total: 0 };
  const opc = leiOpcDaLei(l);
  const lidosIdx = new Set();
  try {
    leiBlocos(d.texto, opc).forEach((b) => { if (d.lidos && d.lidos[b.nome]) b.artigos.forEach((a) => lidosIdx.add(a.indice)); });
  } catch (e) {}
  const comCartao = new Set();
  try {
    const leis = leisLista();
    cqLerBiblioteca().forEach((n) => covLeiArtigosDoCartao(n, l, leis).forEach((num) => comCartao.add(num)));
  } catch (e) {}
  const vistosMao = l.artVistos || {}, notas = l.notasArtigos || {};
  const respondido = (r) => !!r && ((r.acertosN || 0) + (r.chutes || 0) + (r.erros || 0)) > 0;
  const cai = (r) => !!r && ((r.questoes || 0) + (r.prova || 0)) > 0;
  const divQueCai = new Set();
  const jaDiv = new Set();
  d.arts.forEach((a) => { if (!jaDiv.has(a.num) && cai(d.ranking[a.num])) divQueCai.add(a.divisaoId || ""); jaDiv.add(a.num); });
  const out = { cobrados: [], vizinhos: [], resto: [], vistos: 0, total: 0 };
  /* NÚMERO REPETIDO (corpo × ADCT da CF): as questões contam por número, e a citação aponta a PRIMEIRA ocorrência — a
   * mesma regra da nota do artigo. A repetição não herda "cai"/"respondido" (senão o art. 5º do ADCT entraria nos 🔥) */
  const jaNum = new Set();
  d.arts.forEach((a) => {
    const ef = (d.efetivos && d.efetivos[a.indice]) || a;
    const primeira = !jaNum.has(a.num);
    jaNum.add(a.num);
    if (leiArtigoRevogado(ef)) return;
    out.total++;
    const r = primeira ? (d.ranking[a.num] || null) : null;
    const visto = (d.pareiIdx >= 0 && a.indice <= d.pareiIdx) || lidosIdx.has(a.indice) || comCartao.has(leiNumNormal(a.num))
      || respondido(r) || !!notas[leiNumNormal(a.num)] || !!vistosMao[leiNumNormal(a.num)];
    if (visto) { out.vistos++; return; }
    const it = { a, r, ef };
    if (cai(r)) out.cobrados.push(it);
    else if (divQueCai.has(a.divisaoId || "")) out.vizinhos.push(it);
    else out.resto.push(it);
  });
  out.cobrados.sort((x, y) => ((y.r.questoes || 0) + 2 * (y.r.prova || 0)) - ((x.r.questoes || 0) + 2 * (x.r.prova || 0)));
  return out;
}
/* os 5 primeiros da fila de prioridade e o tempo de leitura (≈150 palavras por minuto, pelo menos 1 por artigo) */
function leiNuncaVistosPrioritarios(nv, n) {
  const lista = nv.cobrados.concat(nv.vizinhos, nv.resto).slice(0, n || 5);
  const min = lista.reduce((s, it) => s + Math.max(1, Math.round(String(it.ef.texto || "").split(/\s+/).length / 150)), 0);
  return { lista, min };
}
let leiFilaNV = null;   /* { lei, itens:[{num, indice, rotulo}], i } */
function leiFilaNVIniciar(itens) {
  if (!itens || !itens.length || !leiIdAtual) return false;
  leiFilaNV = { lei: leiIdAtual, itens: itens.map((it) => ({ num: it.a.num, indice: it.a.indice, rotulo: it.a.rotulo })), i: 0 };
  try { leiReg("navegar", "nunca vistos: fila de " + itens.length, itens.map((x) => x.a.rotulo).join(", ")); } catch (e) {}
  leiFilaNVIr();
  return true;
}
function leiFilaNVIr() {
  if (!leiFilaNV) return leiFilaNVPintar();
  const it = leiFilaNV.itens[leiFilaNV.i];
  if (it) leiIrIr(it.num, it.indice);
  leiFilaNVPintar();
  return !!it;
}
/* "✓ li — próximo": marca o da vez como visto e vai ao seguinte; no fim, a faixa diz que acabou */
function leiFilaNVProximo() {
  if (!leiFilaNV) return false;
  const it = leiFilaNV.itens[leiFilaNV.i];
  if (it) leiArtigoVistoMarcar(leiFilaNV.lei, it.num, true);
  leiFilaNV.i++;
  if (leiFilaNV.i >= leiFilaNV.itens.length) { leiFilaNV.fim = true; leiFilaNVPintar(); return false; }
  return leiFilaNVIr();
}
function leiFilaNVSair() { leiFilaNV = null; leiFilaNVPintar(); }
/* as questões que citam o artigo da vez (a mesma decisão de lei das irmãs) */
function leiQuestoesDoArtigo(idLei, num) {
  const k = idLei + ":" + leiNumNormal(num);
  let banco = [];
  try { banco = qsTodas() || []; } catch (e) { banco = []; }
  return banco.filter((q) => { try { return qsArtigosDaQuestao(q).some((a) => a.chave === k); } catch (e) { return false; } });
}
function leiFilaNVPintar() {
  const bar = $("leiFilaNV");
  if (!bar) return;
  bar.innerHTML = "";
  bar.hidden = !leiFilaNV || leiFilaNV.lei !== leiIdAtual;
  if (bar.hidden) return;
  const tx = document.createElement("span");
  const bt = (rot, fn, cls, tip) => { const b = document.createElement("button"); b.type = "button"; b.className = "btn-min" + (cls ? " " + cls : ""); b.textContent = rot; if (tip) b.title = tip; b.onclick = fn; return b; };
  if (leiFilaNV.fim) {
    tx.textContent = t("lei_nv_fila_fim", { n: leiFilaNV.itens.length });
    bar.append(tx, bt(t("lei_nv_fila_mais"), () => { leiFilaNV = null; leiFilaNVPintar(); leiIrAbrir({ filtro: "ineditos" }); }), bt(t("lei_nv_fila_sair"), leiFilaNVSair));
    return;
  }
  const it = leiFilaNV.itens[leiFilaNV.i];
  tx.textContent = t("lei_nv_fila", { a: it.rotulo, i: leiFilaNV.i + 1, n: leiFilaNV.itens.length });
  bar.append(tx, bt(t("lei_nv_fila_li"), leiFilaNVProximo, "btn-min-ok"));
  const qs = leiQuestoesDoArtigo(leiFilaNV.lei, it.num);
  if (qs.length && typeof qsUiResponderAbrir === "function") {
    bar.append(bt(t("lei_nv_fila_qs", { n: qs.length }), () => qsUiResponderAbrir(qs, "aba", "art:" + leiFilaNV.lei + ":" + it.num), "", t("lei_nv_fila_qs_tip")));
  }
  bar.append(bt(t("lei_nv_fila_sair"), leiFilaNVSair));
}
/* o filtro "nunca vistos" no mapa: as três camadas, "já vi" por artigo e a fila dos 5 prioritários */
function leiIrPintarIneditos(cx, d) {
  cx.className = "lei-ir-corpo";
  const nv = leiNuncaVistos(d);
  const cab = document.createElement("p");
  cab.className = "nota";
  cab.textContent = t("lei_nv_cab", { n: nv.total - nv.vistos, t: nv.total });
  cx.append(cab);
  if (nv.total - nv.vistos === 0) return;
  const pr = leiNuncaVistosPrioritarios(nv, 5);
  const go = document.createElement("button");
  go.type = "button";
  go.className = "btn btn-azul lei-nv-ir";
  go.id = "btnLeiNvEstudar";
  go.textContent = t("lei_nv_estudar", { n: pr.lista.length, m: pr.min });
  go.title = t("lei_nv_estudar_tip");
  go.onclick = () => leiFilaNVIniciar(pr.lista);
  cx.append(go);
  const camada = (k, itens, limite, fechada) => {
    if (!itens.length) return;
    const box = document.createElement("details");
    box.className = "lei-nv-camada lei-nv-" + k;
    box.open = !fechada;
    const sm = document.createElement("summary");
    sm.textContent = t("lei_nv_" + k, { n: itens.length });
    box.append(sm);
    const pinta = (lim) => {
      Array.from(box.children).slice(1).forEach((x) => box.removeChild(x));
      itens.slice(0, lim).forEach((it) => {
        const el = leiIrLinhaEl(d, it.a, it.r);
        const ja = document.createElement("button");
        ja.type = "button";
        ja.className = "btn-min";
        ja.textContent = t("lei_nv_ja_vi");
        ja.title = t("lei_nv_ja_vi_tip");
        ja.onclick = () => { leiArtigoVistoMarcar(leiIdAtual, it.a.num, true); leiIrPintar(); };
        el.append(ja);
        box.append(el);
      });
      if (itens.length > lim) {
        const mais = document.createElement("button");
        mais.type = "button"; mais.className = "btn-min"; mais.textContent = t("lei_nv_mais", { n: itens.length - lim });
        mais.onclick = () => pinta(itens.length);
        box.append(mais);
      }
    };
    pinta(limite);
    cx.append(box);
  };
  camada("cobrados", nv.cobrados, 50, false);
  camada("vizinhos", nv.vizinhos, 30, false);
  camada("resto", nv.resto, 50, true);
  leiIrPrimeiro = pr.lista[0] ? () => leiIrIr(pr.lista[0].a.num, pr.lista[0].a.indice) : null;
}

function leiIrPrimeiroArtigo(d, num) {
  return d.arts.filter((a) => a.num === num)[0] || null;
}

/* o filtro: os artigos do ranking (mais caem, erros, caiu em prova) ou o do "parei" */
/* (v18.90.0) OS ARTIGOS EM VIGOR SEM NENHUM CARTÃO: primeiro os que caem em questão (do que mais cai ao que menos), depois
 * o resto na ordem da lei. Cada número uma vez (o ADCT da CF repete números: vale o primeiro). */
const LEI_IR_SC_MAX = 200;
function leiIrSemCartao(d) {
  const mapa = leiCartoesPorArtigo(d.l);
  const vistos = new Set();
  const caem = [], resto = [];
  let total = 0;
  (d.arts || []).forEach((a) => {
    if (vistos.has(a.num)) return;
    vistos.add(a.num);
    const ef = (d.efetivos && d.efetivos[a.indice]) || a;
    try { if (leiArtigoRevogado(ef)) return; } catch (e) {}
    total++;
    if ((mapa.get(a.num) || []).length) return;
    const r = d.ranking[a.num] || null;
    (r && (r.questoes || r.prova) ? caem : resto).push({ a, r });
  });
  caem.sort((x, y) => ((y.r.questoes || 0) + 2 * (y.r.prova || 0)) - ((x.r.questoes || 0) + 2 * (x.r.prova || 0)));
  return { itens: caem.concat(resto), caem: caem.length, total };
}

function leiIrItensDoFiltro(d, filtro) {
  if (filtro === "parei") {
    const a = d.pareiIdx >= 0 ? d.arts[d.pareiIdx] : null;
    return a ? [{ a, r: d.ranking[a.num] || null }] : [];
  }
  let rs = d.lista.slice();
  if (filtro === "erros") rs = rs.filter((r) => r.erros > r.acertos).sort((x, y) => (y.erros - y.acertos) - (x.erros - x.acertos));
  if (filtro === "prova") rs = rs.filter((r) => r.prova > 0).sort((x, y) => y.prova - x.prova);
  return rs.map((r) => ({ a: leiIrPrimeiroArtigo(d, r.num), r })).filter((x) => x.a);
}

/* A BUSCA. "150", "art. 150", "148 I", "40 §4", "12-A"; senão o nome de uma divisão ou uma
 * palavra do artigo. Com endereço ("148 I") o resultado é o INCISO, com o artigo logo acima. */
function leiIrBuscarItens(d, q) {
  const s = String(q || "").trim();
  const itens = [];
  const norm = (x) => leisChaveComparavel(x);
  const m = s.match(/^(?:art(?:igos?)?\.?\s*)?(\d{1,4})\s*[ºo°ª]?\s*(?:-\s*([A-Za-z]))?\s*(.*)$/i);
  if (m) {
    const num = leiNumNormal(m[1] + (m[2] ? "-" + m[2] : ""));
    const resto = String(m[3] || "").trim();
    const exatos = d.arts.filter((a) => a.num === num);
    if (resto && exatos.length) {
      const cita = leiCitacoesNoTexto("art. " + m[1] + (m[2] ? "-" + m[2] : "") + " " + resto)[0];
      exatos.forEach((a) => {
        const ef = (d.efetivos && d.efetivos[a.indice]) || a;
        itens.push({ a, r: d.ranking[a.num] || null });
        if (cita) leiAcharUnidades(ef.texto, cita).forEach((u) => itens.push({ a, r: null, u, textoArt: ef.texto }));
      });
      return itens;
    }
    if (!resto) {
      exatos.forEach((a) => itens.push({ a, r: d.ranking[a.num] || null }));
      d.arts.filter((a) => a.num !== num && a.num.indexOf(num) === 0).slice(0, 30)
        .forEach((a) => itens.push({ a, r: d.ranking[a.num] || null }));
      if (itens.length) return itens;
    }
  }
  const k = norm(s);
  if (!k) return itens;
  Object.keys(d.est.nos).map((id) => d.est.nos[id]).filter((no) => norm(no.rotulo).indexOf(k) >= 0 && no.total)
    .slice(0, 12).forEach((no) => itens.push({ no }));
  d.arts.filter((a) => norm(a.rotulo + " " + a.ementa + " " + a.corpo).indexOf(k) >= 0).slice(0, 30)
    .forEach((a) => itens.push({ a, r: d.ranking[a.num] || null }));
  return itens;
}

function leiIrPintar() {
  const cx = $("leiIrGrade");
  if (!cx) return;
  cx.innerHTML = "";
  const d = leiIrDados();
  if ($("leiIrSub")) $("leiIrSub").textContent = t(d.arts.length === 1 ? "lei_ir_sub_1" : "lei_ir_sub", { n: d.arts.length });
  /* a legenda só faz sentido diante da árvore (nas listas e nos estados vazios ela é ruído) */
  const leg = $("leiIrLegenda");
  if (leg) leg.hidden = true;
  LEI_IR_FILTROS.forEach((f) => {
    const b = $("btnLeiIrF_" + f);
    if (b && b.classList) b.classList.toggle("mat-ligado", leiIrFiltro === f);
  });
  leiIrPrimeiro = null;
  const q = String(($("leiIrBusca") || {}).value || "").trim();
  const lista = (itens, vazio) => {
    cx.className = "lei-ir-corpo";
    if (leiIrFiltro === "caem" && !q) {
      const aj = document.createElement("p");
      aj.className = "nota";
      aj.textContent = t("lei_rank_ajuda");
      cx.append(aj);
    }
    if (!itens.length) {
      const p = document.createElement("p");
      p.className = "nota";
      p.textContent = vazio;
      cx.append(p);
      if (leiIrFiltro === "parei" && !q && d.arts.length) {
        /* "onde parei" sem marcador: em vez de um beco sem saída, o começo da lei */
        const b0 = document.createElement("button");
        b0.type = "button";
        b0.className = "btn-min lei-ir-comecar";
        b0.textContent = t("lei_ir_comecar", { a: d.arts[0].numCru });
        b0.onclick = () => leiIrIr(d.arts[0].num, d.arts[0].indice);
        cx.append(b0);
        leiIrPrimeiro = () => leiIrIr(d.arts[0].num, d.arts[0].indice);
      }
      return;
    }
    itens.forEach((it) => {
      if (it.no) {
        const linha = document.createElement("div");
        linha.className = "duv-item";
        const tit = document.createElement("div");
        tit.className = "duv-titulo";
        tit.textContent = it.no.rotulo;
        const sub = document.createElement("div");
        sub.className = "nota";
        sub.textContent = leiMapaArtsTxt(it.no, d.arts);
        const b = document.createElement("button");
        b.type = "button";
        b.className = "btn-min";
        b.textContent = t("lei_rank_ver");
        const a0 = d.arts[it.no.de];
        b.onclick = () => leiIrIr(a0.num, a0.indice);
        linha.append(tit, sub, b);
        cx.append(linha);
        return;
      }
      cx.append(leiIrLinhaEl(d, it.a, it.r, it.u, it.textoArt));
    });
    const p0 = itens[0];
    if (p0) leiIrPrimeiro = () => (p0.no ? leiIrIr(d.arts[p0.no.de].num, d.arts[p0.no.de].indice)
      : p0.u ? leiIrIrUnidade(p0.a, p0.u, p0.textoArt) : leiIrIr(p0.a.num, p0.a.indice));
  };
  if (q) return lista(leiIrBuscarItens(d, q), t("lei_ir_busca_vazia", { q }));
  if (leiIrFiltro === "ineditos") return leiIrPintarIneditos(cx, d);
  if (leiIrFiltro === "semcartao") {
    const sc = leiIrSemCartao(d);
    cx.className = "lei-ir-corpo";
    const cab = document.createElement("p");
    cab.className = "nota lei-ir-sc-cab";
    cab.textContent = sc.itens.length ? t("lei_ir_sc_cab", { n: sc.itens.length, t: sc.total, q: sc.caem }) : t("lei_ir_sc_vazio");
    cx.append(cab);
    sc.itens.slice(0, LEI_IR_SC_MAX).forEach((it) => cx.append(leiIrLinhaEl(d, it.a, it.r)));
    if (sc.itens.length > LEI_IR_SC_MAX) { const p = document.createElement("p"); p.className = "nota"; p.textContent = t("lei_ir_sc_mais", { n: sc.itens.length - LEI_IR_SC_MAX }); cx.append(p); }
    const p0 = sc.itens[0];
    if (p0) leiIrPrimeiro = () => leiIrIr(p0.a.num, p0.a.indice);
    return;
  }
  /* (19.189.0) os ★ importantes da lei para o edital, na ordem da lei */
  if (leiIrFiltro === "importantes") {
    let nums = [];
    try { nums = typeof liLista === "function" ? liLista(leiIdAtual, liEditalAtual()) : []; } catch (e) { nums = []; }
    return lista(nums.map((n) => ({ a: leiIrPrimeiroArtigo(d, n), r: d.ranking[n] || null })).filter((x) => x.a), t("li_ir_vazio"));
  }
  if (leiIrFiltro !== "todos") {
    return lista(leiIrItensDoFiltro(d, leiIrFiltro),
      leiIrFiltro === "parei" ? t("lei_ir_sem_parei") : t("lei_rank_vazio"));
  }

  /* a árvore */
  if (leg) {
    leg.hidden = false;
    if ($("leiIrLegAlerta")) $("leiIrLegAlerta").hidden = !Object.keys(d.alertas).length;
  }
  const raiz = d.est.raiz;
  if (raiz.length === 1 && raiz[0].virtual) {
    /* lei sem nenhuma divisão: só os artigos */
    cx.className = "lei-ir-corpo lei-ir-grade";
    raiz[0].artigos.forEach((i) => cx.append(leiIrChipEl(d, d.arts[i])));
    return;
  }
  cx.className = "lei-ir-corpo";
  if (leiIrAbertos === null) {
    /* lei pequena abre inteira; lei grande abre só o ramo onde a pessoa parou */
    leiIrAbertos = new Set();
    const total = Object.keys(d.est.nos).length;
    const pos = d.pareiIdx;
    const marcar = (n) => {
      if (total <= 8 || (pos >= 0 && n.de >= 0 && n.de <= pos && pos <= n.ate)) leiIrAbertos.add(n.id);
      n.filhos.forEach(marcar);
    };
    raiz.forEach(marcar);
  }
  raiz.forEach((no) => cx.append(leiIrNoEl(d, no, 0)));
}

function leiIrAbrir(opc) {
  const texto = String(($("leiTexto") || {}).value || "");
  const arts = leiArtigos(texto);
  if (!arts.length) { uiAlert(t("lei_sem_artigos")); return; }
  if (!$("leiIrGrade")) {
    /* sem o mapa no HTML, a caixa antiga — nunca ficar sem caminho */
    return leiIrDigitando(arts);
  }
  leiIrFiltro = (opc && opc.filtro) || "todos";
  leiIrAbertos = null;
  if ($("leiIrBusca")) $("leiIrBusca").value = "";
  leiIrPintar();
  abrirModal("dlgLeiIr");
  try { leiReg("navegar", "mapa da lei aberto", arts.length + " artigos"); }
  catch (e) {}
}

/* O caminho antigo, guardado inteiro: só entra se o mapa não existir no HTML. */
async function leiIrDigitando(lista) {
  const arts = lista || leiArtigos(String($("leiTexto").value || ""));
  if (!arts.length) { uiAlert(t("lei_sem_artigos")); return; }
  const v = await uiTexto(t("lei_ir_pergunta", {
    de: arts[0].numCru, ate: arts[arts.length - 1].numCru }), "");
  if (v === null) return;
  if (!leiIrArtigo(v)) uiAlert(t("lei_ir_nao_achou", { a: v }));
}

/* =====================================================================
 * MAPA E CONFERÊNCIA DE UMA LEI GUARDADA
 *
 * A mesma leitura que a colagem faz, agora sobre o texto que já está guardado — para qualquer
 * lei, a qualquer hora (botão "mapa e conferência" na lei aberta e na Biblioteca). Mostra o que
 * o app entendeu (a árvore de divisões, com os artigos de cada uma), o que parece ler errado
 * (numeração fora de sequência, título dentro de artigo…) e leva a qualquer artigo. Nada aqui
 * reescreve o texto guardado: consertar é pelo ✏ do artigo ou por "atualizar para nova versão".
 * ===================================================================== */
function leiMapaIr(num, indice) {
  if ($("dlgLeiMapa") && $("dlgLeiMapa").open) $("dlgLeiMapa").close();
  leiTrocarModo("ler");
  return leiIrArtigo(num, indice);
}

/* Um nó da árvore: recolhido, com os artigos dele só quando se abre (lei grande não pesa) */
function leiMapaNoEl(no, arts, pos, fundo) {
  fundo = fundo || 0;
  const det = document.createElement("details");
  det.className = leiMapaNoClasse(no, fundo);
  const sm = document.createElement("summary");
  /* (19.168.0) quantos artigos deste ramo mudaram (correção sua, alteração por norma, ajuste do leitor) */
  const nMud = typeof leiMapaMudouNo === "function" ? leiMapaMudouNo(no, arts) : 0;
  sm.textContent = no.rotulo + " · " + leiMapaArtsTxt(no, arts) + (nMud ? " · ✎ " + nMud : "");
  det.append(sm);
  const soMudou = typeof leiMapaSoMudou !== "undefined" && leiMapaSoMudou;
  if (soMudou && !nMud) { det.hidden = true; return det; }
  let pronto = false;
  const encher = () => {
    if (pronto) return;
    pronto = true;
    if (soMudou) {
      const lm = leiMapaCtx && typeof leiMapaLinhasMudouEl === "function" ? leiMapaLinhasMudouEl(leiDe(leiMapaCtx.id), no, arts) : null;
      if (lm) det.append(lm);
    } else if (no.artigos.length) {
      const g = document.createElement("div");
      g.className = "lei-ir-grade";
      no.artigos.forEach((i) => {
        const a = arts[i];
        const b = document.createElement("button");
        b.type = "button";
        const mudou = typeof leiMapaMudAtual !== "undefined" && leiMapaMudAtual && leiMapaMudAtual.get(a.num);
        b.className = "lei-ir-n" + (mudou ? " lei-ir-n-mudou" : "");
        b.textContent = a.numCru;
        b.title = a.rotulo + (a.ementa ? " — " + a.ementa : "") + (mudou ? " · " + leiMapaMarcaTip(mudou) : "");
        b.onclick = () => leiMapaIr(a.num, a.indice);
        g.append(b);
      });
      det.append(g);
    }
    no.filhos.forEach((f) => det.append(leiMapaNoEl(f, arts, pos, fundo + 1)));
  };
  det.ontoggle = () => { if (det.open) encher(); };
  det.encher = encher;
  /* o ramo onde a pessoa parou já vem aberto, até o capítulo; em "só o que mudou", os ramos marcados */
  if (soMudou || (pos >= 0 && no.de >= 0 && no.de <= pos && pos <= no.ate)) { det.open = true; encher(); }
  return det;
}

let leiMapaCtx = null;        /* o que o mapa está mostrando: o relatório da tela lê daqui */

function leiMapaFrase(it) {
  const f = it.tipo === "isolado" || it.tipo === "volta" || it.tipo === "salto" || it.tipo === "recomeco"
    ? leiNumeracaoLinhas([it])[0].texto
    : t("lei_mapa_s_" + it.tipo, { n: it.numCru, l: it.linha, t: it.texto, b: it.base, r: it.rotulo });
  return f + (it.tipo === "divisao_sem_nome" && it.nota ? " " + t("lei_mapa_nota_no_lugar", { o: it.nota }) : "");
}

/* O rótulo curto de um ATO de topo: o ADCT aparece como "ADCT" */
function leiRotuloAto(rot) {
  return /TRANSIT[ÓO]RIAS/i.test(String(rot || "")) ? "ADCT" : String(rot || "");
}

/* a linha curta de um ponto: onde está e o quê, em UMA linha. A frase inteira (com a explicação) vai
 * na dica do ponto e no relatório. */
function leiMapaFraseCurta(it) {
  if (it.tipo === "divisao_sem_nome") {
    return t("lei_mapa_sem_nome_linha", { r: it.rotulo, l: it.linha, n: it.numCru })
      + (it.nota ? " " + t("lei_mapa_nota_no_lugar", { o: it.nota }) : "");
  }
  return t("lei_mapa_c_" + it.tipo, { n: it.numCru, l: it.linha, t: it.texto, b: it.base, de: it.de || "—", k: it.nFaltam || 0 });
}

/* UM PONTO A CONFERIR, EM UMA LINHA: a bolinha da gravidade (vermelha, âmbar ou cinza), onde está e o
 * quê, "ir ao artigo" e "ver no texto" (o trecho com os vizinhos). Antes eram três blocos por ponto. */
function leiMapaItemEl(l, it) {
  const el = document.createElement("div");
  el.className = "duv-item lei-mapa-item lei-mapa-item-compacto lei-mapa-g-" + (it.gravidade || "leve");
  el.title = leiMapaFrase(it);
  const tx = document.createElement("div");
  tx.className = "nota";
  tx.textContent = leiMapaFraseCurta(it);
  el.append(tx);
  const acoes = document.createElement("div");
  acoes.className = "lei-mapa-acoes";
  if (it.indice >= 0) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn-min";
    b.textContent = t("lei_mapa_ir");
    b.onclick = () => leiMapaIr(it.num, it.indice);
    acoes.append(b);
  }
  /* (19.238.0) o relatório SÓ DESTE PONTO: o da tela leva a lei inteira (todos os pontos, os ajustes, a árvore, o registro) */
  const rel = document.createElement("button");
  rel.type = "button";
  rel.className = "btn-min";
  rel.textContent = t("lei_mapa_rel");
  rel.title = t("lei_mapa_rel_tip");
  rel.onclick = () => leiRelatorioPontoCopiar(l, it);
  acoes.append(rel);
  el.append(acoes);
  el.append(leiDupContextoEl(l.texto, { linha: it.linha, linhaFim: it.linhaFim }));
  return el;
}

/* um grupo RECOLHIDO de pontos, com uma frase que explica o que ele é */
function leiMapaGrupoEl(l, titulo, expl, itens) {
  const g = document.createElement("details");
  g.className = "lei-mapa-grupo";
  const sm = document.createElement("summary");
  sm.textContent = titulo;
  const ex = document.createElement("p");
  ex.className = "nota";
  ex.textContent = expl;
  g.append(sm, ex);
  itens.slice(0, 40).forEach((it) => g.append(leiMapaItemEl(l, it)));
  return g;
}

/* ---------------------------------------------------------------------
 * O QUE O APP AJUSTOU AO LER
 *
 * O leitor arruma sozinho alguns detalhes (separa a nota de alteração do nome do capítulo, tira o link
 * grudado no nome, lê "42O" como "42º", lê "Art. 178 - A isenção" como o art. 178) e deixa de fora as
 * linhas que não são de artigo nenhum. Antes isso era silencioso. Agora cada ajuste aparece aqui, com o
 * que era e o que virou, e a pessoa pode MANTER O ORIGINAL — um a um ou todos de um tipo. O texto guardado
 * nunca muda: é só o jeito de ler, e voltar atrás é o mesmo botão. Cada decisão vai para o histórico de
 * decisões (decisoes.js), e a primeira vez que a pessoa vê cada tipo fica registrada como "automático".
 * ------------------------------------------------------------------ */
const LEI_AJ_TIPOS = ["nota", "link", "ordinal", "sufixo", "citacao", "fora"];
let leiAjAbertos = {};        /* os grupos abertos: sobrevivem a repintar */

/* a frase de um ajuste; `a.recusado` diz se a frase é a do original mantido */
function leiAjusteFrase(a) {
  return t("aj_r_" + a.tipo + (a.manteve ? "_man" : "") + (a.recusado && !a.informativo ? "_orig" : ""), { r: a.rotulo || (a.tipo === "citacao" ? t("dec_linha", { l: a.linha }) : a.rotulo),
    lei: a.alvo || t("lei_cit_lei_outra"), nota: a.nota, nome: a.nome,
    link: a.link, de: a.de, para: a.para, letra: a.letra, n: a.n, antes: String(a.antes || "").slice(0, 120) });
}

function leiAjusteRisco(tipo, itens) {
  if (tipo === "sufixo") return "alto";                       /* pode esconder um artigo de verdade (178-A) */
  if (tipo === "citacao") return "medio";                     /* muda quais linhas contam como artigo */
  if (tipo === "fora") return decRiscoDoTexto(itens.map((a) => a.antes));
  return "baixo";
}

/* uma linha no histórico de decisões, para um tipo de ajuste (um ou vários itens). Nunca quebra o fluxo. */
function leiAjusteRegistrar(l, tipo, itens, decisao, via) {
  try {
    const proposto = (a) => leiAjusteFrase(Object.assign({}, a, { recusado: false }));
    decRegistrar({
      area: "ajuste", regra: "ajuste." + tipo, origem: decisao === "automatico" ? "app" : "pessoa",
      lei: l.nome, ref: itens.length === 1 ? t("dec_linha", { l: itens[0].linha }) : "",
      motivo: t("aj_p_" + tipo), risco: leiAjusteRisco(tipo, itens), decisao, via,
      proposta: {
        acao: decTituloDaRegra("ajuste." + tipo),
        amostra: itens.slice(0, 3).map((a) => a.antes).join(" | "),
        depois: itens.length === 1 ? proposto(itens[0]) : "",
        n: itens.length,
        linhas: itens.slice(0, 60).map((a) => ({ linha: a.linha, texto: a.antes + "  →  " + proposto(a) })),
      },
    });
  } catch (e) {}
}

/* a primeira vez que a pessoa vê cada tipo de ajuste desta lei: fica no histórico como "automático" */
function leiAjusteVistos(l, ajs) {
  const vistos = Object.assign({}, l.ajustesVistos || {});
  let novo = false;
  LEI_AJ_TIPOS.forEach((tipo) => {
    const itens = ajs.filter((a) => a.tipo === tipo);
    if (!itens.length || vistos[tipo]) return;
    leiAjusteRegistrar(l, tipo, itens, "automatico", "mapa");
    vistos[tipo] = 1;
    novo = true;
  });
  if (novo) leiGuardar({ id: l.id, ajustesVistos: vistos });
}

/* Manter o original (recusar) ou voltar ao ajuste, para um ou vários. Devolve quantos mudaram. */
function leiAjusteDecidir(idLei, ids, recusar) {
  const l = leiDe(idLei);
  if (!l) return 0;
  const dg = leiDiagnosticarLei(l.texto, leiOpcDaLei(l));
  const alvo = dg.ajustes.filter((a) => ids.indexOf(a.id) >= 0 && !a.informativo && !!a.recusado !== !!recusar);
  if (!alvo.length) return 0;
  leiAjusteRecusar(idLei, alvo.map((a) => a.id), !!recusar);
  LEI_AJ_TIPOS.forEach((tipo) => {
    const itens = alvo.filter((a) => a.tipo === tipo);
    if (itens.length) leiAjusteRegistrar(l, tipo, itens, recusar ? "recusou" : "aceitou", alvo.length > 1 ? "todos" : "item");
  });
  /* o mapa se repinta com a leitura nova, e o leitor também (é o que a pessoa vê ao voltar) */
  leiMapaAbrir(true);
  if (leiAtual && leiIdAtual === idLei) { try { leiPintar(); } catch (e) {} }
  toastMsg(t(recusar ? "aj_fez_manter" : "aj_fez_usar", { n: alvo.length }), 3200);
  return alvo.length;
}

function leiAjusteItemEl(l, a) {
  const el = document.createElement("div");
  el.className = "duv-item lei-aj-item" + (a.recusado ? " lei-aj-recusado" : "");
  el.title = a.antes;
  const tx = document.createElement("div");
  tx.className = "nota";
  tx.textContent = t("dec_linha", { l: a.linha }) + " · " + leiAjusteFrase(a);
  el.append(tx);
  const acoes = document.createElement("div");
  acoes.className = "lei-mapa-acoes";
  if (!a.informativo) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn-min lei-aj-alt";
    /* (v19.132.0) o sufixo MANTIDO: os botões dizem a leitura ("ler sem a letra" ⇄ "ler com a letra") */
    b.textContent = t(a.manteve ? (a.recusado ? "aj_man_com" : "aj_man_sem") : (a.recusado ? "aj_usar" : "aj_manter"));
    b.onclick = () => leiAjusteDecidir(l.id, [a.id], !a.recusado);
    acoes.append(b);
  }
  el.append(acoes);
  el.append(leiDupContextoEl(l.texto, { linha: a.linha, linhaFim: a.linhaFim }));
  return el;
}

/* o grupo inteiro: um recolhido por tipo, com a explicação e "manter todos" / "usar todos" */
function leiAjustesEl(l, ajs) {
  const g = document.createElement("details");
  g.className = "lei-aj-grupo";
  g.id = "leiAjGrupo";
  g.open = !!leiAjAbertos.grupo;
  g.ontoggle = () => { leiAjAbertos.grupo = g.open; };
  const sm = document.createElement("summary");
  sm.textContent = t("aj_titulo", { n: ajs.length });
  const ex = document.createElement("p");
  ex.className = "nota";
  ex.textContent = t("aj_expl");
  g.append(sm, ex);
  LEI_AJ_TIPOS.forEach((tipo) => {
    const itens = ajs.filter((a) => a.tipo === tipo);
    if (!itens.length) return;
    const d = document.createElement("details");
    d.className = "lei-aj-tipo lei-aj-tipo-" + tipo;
    d.open = !!leiAjAbertos[tipo];
    d.ontoggle = () => { leiAjAbertos[tipo] = d.open; };
    const s2 = document.createElement("summary");
    s2.textContent = t("aj_t_" + tipo, { n: itens.length });
    const p = document.createElement("p");
    p.className = "nota";
    p.textContent = t("aj_p_" + tipo);
    d.append(s2, p);
    if (!itens[0].informativo) {
      const ids = itens.map((a) => a.id);
      const todos = document.createElement("div");
      todos.className = "lei-mapa-acoes";
      if (itens.some((a) => !a.recusado)) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "btn-min lei-aj-todos";
        b.textContent = t("aj_manter_todos");
        b.onclick = () => leiAjusteDecidir(l.id, ids, true);
        todos.append(b);
      }
      if (itens.some((a) => a.recusado)) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "btn-min lei-aj-todos lei-aj-usar-todos";
        b.textContent = t("aj_usar_todos");
        b.onclick = () => leiAjusteDecidir(l.id, ids, false);
        todos.append(b);
      }
      d.append(todos);
    }
    itens.slice(0, 40).forEach((a) => d.append(leiAjusteItemEl(l, a)));
    if (itens.length > 40) {
      const m = document.createElement("p");
      m.className = "nota";
      m.textContent = t("aj_mais", { n: itens.length - 40 });
      d.append(m);
    }
    g.append(d);
  });
  return g;
}

/* A NUMERAÇÃO DE UMA LEI QUE ALTERA OUTRA, SÓ COMO INFORMAÇÃO. Os artigos que ela cita vêm soltos no meio
 * dela, então "faltam 154 artigos" e "a numeração recomeça" não são aviso de nada — mas a pessoa pode querer
 * saber. Um bloco RECOLHIDO, à parte da conferência: não entra na linha de estado nem na contagem de avisos. */
function leiNumInfoEl(l, pontos) {
  const g = document.createElement("details");
  g.className = "lei-aj-grupo lei-info-grupo";
  g.id = "leiInfoGrupo";
  g.open = !!leiAjAbertos.info;
  g.ontoggle = () => { leiAjAbertos.info = g.open; };
  const sm = document.createElement("summary");
  sm.textContent = t("lei_info_num_titulo", { n: pontos.length });
  const ex = document.createElement("p");
  ex.className = "nota";
  ex.textContent = t("lei_info_num_expl");
  g.append(sm, ex);
  pontos.slice(0, 40).forEach((it) => g.append(leiMapaItemEl(l, it)));
  if (pontos.length > 40) {
    const m = document.createElement("p");
    m.className = "nota";
    m.textContent = t("lei_info_num_mais", { n: pontos.length - 40 });
    g.append(m);
  }
  return g;
}

function leiMapaAbrir(repintar) {
  const dlg = $("dlgLeiMapa");
  if (!dlg) return false;
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  if (!l || !String(l.texto || "").trim()) return false;
  const dg = leiDiagnosticarLei(l.texto, leiOpcDaLei(l));
  const r = dg.resumo;
  leiMapaCtx = { id: l.id, dg };
  $("leiMapaTitulo").textContent = t("lei_mapa_titulo", { lei: l.nome });
  /* o corpo da lei e, à parte, cada ATO de topo (o ADCT): "1º a 250 · ADCT de 1º a 138" */
  $("leiMapaResumo").textContent = t("lei_mapa_resumo", { n: r.artigos, d: r.divisoes, de: r.de || "—", ate: r.ate || "—" })
    + (r.atos || []).map((a) => " · " + t("lei_mapa_resumo_ato", { r: leiRotuloAto(a.rotulo), de: a.de, ate: a.ate })).join("");

  /* A TELA É QUIETA: uma linha diz se há o que fazer. Só os pontos GRAVES ficam à vista; os avisos e as
   * divisões sem nome (o mais comum, e o mais leve) ficam em grupos recolhidos. */
  const cf = $("leiMapaConferir");
  cf.innerHTML = "";
  const graves = dg.itens.filter((it) => it.gravidade === "grave");
  const semNome = dg.itens.filter((it) => it.tipo === "divisao_sem_nome");
  const avisos = dg.itens.filter((it) => it.gravidade !== "grave" && it.tipo !== "divisao_sem_nome");
  const pl = (n, k) => t(k + (n === 1 ? "_1" : ""), { n });
  const resto = [];
  if (avisos.length) resto.push(pl(avisos.length, "lei_mapa_n_avisos"));
  if (semNome.length) resto.push(pl(semNome.length, "lei_mapa_n_sem_nome"));
  const est = document.createElement("div");
  if (!dg.itens.length) {
    est.className = "lei-mapa-estado lei-mapa-estado-ok";
    est.textContent = t(dg.alteradora ? "lei_mapa_ok_alt" : "lei_mapa_ok");
  } else {
    est.className = "lei-mapa-estado " + (graves.length ? "lei-mapa-estado-grave" : "lei-mapa-estado-ok");
    est.textContent = (graves.length ? t("lei_mapa_est_grave", { n: graves.length }) : t("lei_mapa_est_ok"))
      + resto.map((x) => " · " + x).join("");
  }
  cf.append(est);
  graves.slice(0, 40).forEach((it) => cf.append(leiMapaItemEl(l, it)));
  if (avisos.length) cf.append(leiMapaGrupoEl(l, t("lei_mapa_grupo_avisos", { n: avisos.length }), t("lei_mapa_avisos_expl"), avisos));
  if (semNome.length) {
    /* DIVISÃO SEM NOME é o mais leve dos avisos e o mais comum: o nome se perde na cópia */
    cf.append(leiMapaGrupoEl(l, t("lei_mapa_grupo_sem_nome", { n: semNome.length }), t("lei_mapa_sem_nome_expl"), semNome));
  }
  const mais = Math.max(0, graves.length - 40) + Math.max(0, avisos.length - 40) + Math.max(0, semNome.length - 40);
  if (mais > 0) {
    const m = document.createElement("p");
    m.className = "nota";
    m.textContent = t("lei_mapa_mais", { n: mais });
    cf.append(m);
  }

  /* O QUE O APP AJUSTOU: um grupo recolhido, à parte (não mexe na linha de estado nem na conferência) */
  const ajCx = $("leiMapaAjustes");
  if (ajCx) {
    ajCx.innerHTML = "";
    if (dg.ajustes && dg.ajustes.length) ajCx.append(leiAjustesEl(l, dg.ajustes));
  }
  if (!repintar) { try { leiAjusteVistos(l, dg.ajustes || []); } catch (e) {} }
  /* (19.162.0) AS DECISÕES TOMADAS: as suas correções à mão e o que a limpeza da colagem fez (recolhido) */
  const dcCx = $("leiMapaDecisoes");
  if (dcCx) {
    dcCx.innerHTML = "";
    let dEl = null;
    /* (19.170.0) as decisões antigas, gravadas como "(lei nova)", vão para a lei certa antes de listar (uma vez por sessão) */
    try { if (typeof leiDecLigarAntigas === "function") leiDecLigarAntigas(); } catch (e) {}
    try { dEl = typeof leiCorrMapaEl === "function" ? leiCorrMapaEl(l, dg.estrutura.artigos) : null; } catch (e) { dEl = null; }
    if (dEl) dcCx.append(dEl);
    /* (19.168.0) a linha do tempo da lei */
    let lt = null;
    try { lt = typeof leiMapaLinhaTempoEl === "function" ? leiMapaLinhaTempoEl(l) : null; } catch (e) { lt = null; }
    if (lt) dcCx.append(lt);
  }
  const infoCx = $("leiMapaInfo");
  if (infoCx) {
    infoCx.innerHTML = "";
    if (dg.numeracaoInfo && dg.numeracaoInfo.length) infoCx.append(leiNumInfoEl(l, dg.numeracaoInfo));
  }

  const av = $("leiMapaArvore");
  av.innerHTML = "";
  const arts = dg.estrutura.artigos;
  const pos = leiIndiceDoMarcador(l, arts);
  /* (19.168.0) o que mudou em cada artigo, a marca ✎ na árvore e o filtro "só o que mudou" */
  if (!repintar) leiMapaSoMudou = false;
  try { leiMapaMudAtual = typeof leiMapaMudancas === "function" ? leiMapaMudancas(l, dg) : null; } catch (e) { leiMapaMudAtual = null; }
  const fx = $("leiMapaFiltro");
  if (fx) { fx.innerHTML = ""; if (typeof leiMapaFiltroEl === "function") fx.append(leiMapaFiltroEl(leiMapaMudAtual ? leiMapaMudAtual.size : 0)); }
  dg.estrutura.raiz.forEach((no) => av.append(leiMapaNoEl(no, arts, pos)));
  /* (19.168.0) os acrescentados por norma, que não estão no texto colado */
  { const fora = typeof leiMapaForaDoTextoEl === "function" ? leiMapaForaDoTextoEl(l, arts) : null; if (fora) av.append(fora); }
  if (repintar) return true;
  abrirModal("dlgLeiMapa");
  try { leiReg("navegar", "mapa e conferência aberto", l.nome + " · " + r.artigos + " artigos · " + dg.itens.length + " a conferir"); }
  catch (e) {}
  return true;
}

/* ---------------------------------------------------------------------
 * GRAVAR, COLAR E VINCULAR
 * ------------------------------------------------------------------ */

/* (19.297.0) A LEI NASCE AQUI, sem tela: do leitor (leiGravar) e da esteira (lei-etapas.js). Id sempre livre: nunca por
 * cima do registro de outra lei. o = { nome, ente, texto, topicos, ident, alteracoes, ajustesRecusados, repetidosOk, anexos, apelido, fonte } */
function leiCriarRegistro(o) {
  return leiGuardar(Object.assign({ id: leiIdLivre(o.nome, o.ente),
    nome: o.nome, texto: o.texto, topicos: o.topicos || [], consultadaEm: leisHojeISO() },
    o.ente ? { ente: o.ente } : {},
    (o.ajustesRecusados && Object.keys(o.ajustesRecusados).length) ? { ajustesRecusados: o.ajustesRecusados } : {},
    Object.keys(o.alteracoes || {}).length ? { alteracoes: o.alteracoes } : {},
    (o.repetidosOk && o.repetidosOk.length) ? { repetidosOk: o.repetidosOk } : {},
    (o.anexos && o.anexos.length) ? { anexos: o.anexos } : {},
    o.ident ? { especie: o.ident.especie, numero: o.ident.numero, ano: o.ident.ano } : {},
    o.fonte ? { fonte: o.fonte } : {},
    o.apelido ? { chamadas: leiChamadasDoTexto(o.apelido) } : {}));
}
function leiGravar(opc) {
  if (!leiAtual) return;
  const txt = String($("leiTexto").value || "");
  let l = leiIdAtual ? leiDe(leiIdAtual) : null;
  const leiNova = !l;

  if (!l) {
    /* (v18.66.0) a 1ª gravação de uma lei nova abre (ou continua) o registro da inclusão */
    if (!opc) {
      const fx = leiFluxoGarantir("criar", null);
      if (!fx.etapas.some((e) => e.etapa === "entrada")) {
        leiFluxoEtapa("entrada", t("lei_fx_r_colado", { c: txt.length, l: txt.split("\n").length, a: leiArtigos(txt).length }),
          [t("lei_fx_d_comeco") + " " + txt.replace(/\s+/g, " ").slice(0, 200)]);
      }
    }
    /* ARTIGOS REPETIDOS: ANTES de a lei nascer, a pessoa vê a lista e
     * escolhe qual fica (leiDuplicadosAbrir). A lei só é criada no
     * "confirmar", que volta aqui já com o texto resolvido e a marca
     * "conferido" — sem ela, um número que a pessoa mandou manter nas
     * duas cópias (corpo e ADCT) reabriria a conferência para sempre.
     * Devolve "pendente" para quem chamou não fechar nem trocar de lei
     * no meio da escolha. */
    /* TEXTO NUMA LINHA SÓ vem ANTES dos repetidos: só depois de separado o
     * leitor enxerga os artigos (e os que se repetem) */
    if (!(opc && opc.separado)) {
      const sep = leiSepararColagem(txt);
      if (sep.aplicavel) {
        /* (v18.64.0) avisa, separa e mostra para conferir (leiSepConferir) */
        leiSepConferir(txt, sep, "criar").then((res) => {
          try { leiReg("gravar", res ? "texto numa linha só: separado e conferido"
                                    : "texto numa linha só: a pessoa voltou para revisar",
                       sep.artigos.length + " artigos" + (res ? " · " + res.juntados + " juntado(s) ao anterior · " + res.conferidos + " conferido(s)" : "")); } catch (e) {}
          if (!res) return;
          $("leiTexto").value = res.texto;
          leiGravar({ separado: true });
        });
        return "pendente";
      }
    }
    /* LIMPEZA DO TEXTO DE PDF vem antes dos repetidos: só depois de corrigir
     * "Art . 382" e de unir a remissão partida o leitor enxerga os artigos
     * (e os que se repetem) do jeito que são. A pessoa vê e aprova tudo em
     * leiRevisarColagemAbrir; a marca "limpo" impede de perguntar de novo. */
    if (!(opc && opc.limpo)) {
      const an = leiPreAnalisar(txt);
      if (an.deve) {
        leiRevisarColagemAbrir({
          modo: "criar", texto: txt, pre: an.pre, opcPre: undefined,
          aoConfirmar: (res) => {
            $("leiTexto").value = res.texto;
            leiGravar({ separado: true, limpo: true, anexos: res.anexos, ajustesRecusados: res.ajustesRecusados });
          },
        });
        return "pendente";
      }
    }
    const grupos = (opc && opc.conferido) ? [] : leiDuplicados(txt);
    if (grupos.length) {
      leiDuplicadosAbrir({
        modo: "criar", texto: txt, grupos,
        aoConfirmar: (res) => {
          $("leiTexto").value = res.texto;
          leiGravar({ separado: true, limpo: true, conferido: true,
            anexos: opc && opc.anexos, alteracoes: res.alteracoes, ajustesRecusados: opc && opc.ajustesRecusados,
            repetidosOk: res.resumo.filter((r) => r.acao === "todas" && !r.auto).map((r) => r.num) });
        },
      });
      return "pendente";
    }
    /* primeira colagem: a lei nasce aqui, já identificada pelo próprio
     * cabeçalho quando ele veio junto */
    const ident = leiIdentificar(txt);
    const ente = leiEnteDoTexto(txt);
    /* (19.49.0) o nome escolhido no assistente (passo 2) vence o do cabeçalho */
    const escolhido = typeof leiNovaNomeEscolhido === "function" ? leiNovaNomeEscolhido() : null;
    /* (19.228.0) sem nome reconhecido e sem tópico aberto (a lei incluída pela biblioteca), o nome era " — ": agora é
     * a primeira linha que diz o que é a norma (o título), e só na falta dela "Lei sem nome" */
    const semTopico = !String(leiAtual.disciplina || "").trim() && !String(leiAtual.topico || "").trim();
    const nome = (escolhido && escolhido.nome) || (ident ? ident.nome
      : (semTopico ? leiNomeDoTitulo(txt) : (leiAtual.disciplina + " — " + leiAtual.topico)));
    /* A LEI JÁ EXISTE NA BIBLIOTECA? Sem esta pergunta, colar a mesma lei num
     * segundo tópico caía no mesmo registro e SUBSTITUÍA o texto e a lista de
     * tópicos do primeiro. A pessoa escolhe: usar a que existe, usar e
     * comparar, ou criar outra separada de propósito. */
    if (!(opc && opc.jaVerificado)) {
      const igual = leiAcharIgual({ nome, especie: ident ? ident.especie : "",
        numero: ident ? ident.numero : "", ano: ident ? ident.ano : "", ente });
      if (igual) {
        leiJaAbrir({
          igual, artigosColados: leiArtigos(txt).length,
          iguais: leiNormalizaComparacao(igual.texto) === leiNormalizaComparacao(txt),
          aoEscolher: (esc) => {
            if (esc === "separada") {
              leiGravar(Object.assign({}, opc || {},
                { jaVerificado: true, separada: true, separado: true, limpo: true, conferido: true }));
            } else leiUsarExistente(igual, txt, esc === "atualizar");
          },
        });
        return "pendente";
      }
    }
    const alteracoes = (opc && opc.alteracoes) || {};
    /* um id LIVRE, sempre: se o id do nome já é de outra lei (mesmo número em
     * outra cidade), esta nasce com outro — nunca por cima do registro alheio */
    l = leiCriarRegistro({ nome, ente, texto: txt, topicos: [leiAtual.chave], ident, alteracoes,
      ajustesRecusados: opc && opc.ajustesRecusados, repetidosOk: opc && opc.repetidosOk, anexos: opc && opc.anexos, apelido: escolhido && escolhido.apelido });
    if (!l) return;
    leiIdAtual = l.id;
    /* (19.162.0) as decisões da colagem desta lei nasceram como "(lei nova)": passam a ter o nome dela */
    if (typeof leiDecBatizar === "function") leiDecBatizar(l.nome);
  } else {
    /* CONTINUA GRAVANDO O TEXTO INTEIRO — de propósito.
     *
     * "A base não se reescreve mais" (leiPintarEdicaoLivre) trava a
     * DIGITAÇÃO: o textarea fica somente-leitura e o botão "gravar"
     * desativado, então uma pessoa não senta e reescreve o artigo à mão
     * por aqui depois que a lei já existe.
     *
     * Mas leiGravar() continua sendo o caminho de gravação de QUEM MEXE
     * no valor por JS sem ser reescrita de conteúdo — o caso real é a
     * marcação (matMarcarSelecao insere "==destaque==" etc. direto no
     * texto e conta com leiGravar() para persistir ao fechar/trocar de
     * lei). Bloquear esta função também travaria os grifos, que são um
     * recurso à parte e ninguém pediu para travar. A trava certa é só na
     * ENTRADA (textarea + botão), não nesta função. */
    leiGuardar({ id: l.id, texto: txt });
    leiLigar(l.id, leiAtual.chave);
  }
  /* (19.162.0) as correções à mão da revisão que acabou de ser confirmada entram na lei */
  if (typeof leiCorrGravarPendentes === "function" && leiIdAtual) leiCorrGravarPendentes(leiIdAtual, "criar");

  /* o tópico guarda o PONTEIRO, não o texto — mas só ATUALIZA um resumo
   * que já existe. Criar um aqui de graça é o mesmo defeito que
   * matDuvidas e matTirarMarcaDe já consertaram do lado deles: um tópico
   * pode ter lei sem ter resumo, e salvar a lei não é motivo para esse
   * tópico ganhar um. Quem precisa achar a lei de um tópico sem resumo
   * já faz isso por leisDoTopico/leisLista, não por matResumos. */
  if (typeof matResumos !== "undefined" && matResumos[leiAtual.chave]) {
    const antigo = matResumos[leiAtual.chave];
    matResumos[leiAtual.chave] = Object.assign({}, antigo, {
      leiId: leiIdAtual,
      concurso: antigo.concurso
        || (typeof concursoAtual === "function" ? concursoAtual().nome : ""),
      tocado: new Date().toISOString(),
    });
    matSalvar();
  }

  leiSujo = false;
  try { leiReg("gravar", "lei gravada",
           leiDe(leiIdAtual).nome + " · " + leiArtigos(txt).length + " artigos");
  } catch (e) {}
  /* (v18.66.0) a lei nasceu: o registro da inclusão passa a ser dela */
  if (leiNova && leiFluxo && leiFluxo.tipo === "criar" && leiFluxo.situacao === "em andamento") {
    const lc = leiDe(leiIdAtual);
    leiFluxo.leiId = lc.id;
    leiFluxo.lei = lc.nome;
    leiFluxoEtapa("lei", t("lei_fx_r_lei", { n: lc.nome, a: leiArtigos(lc.texto).length, r: Object.keys(lc.alteracoes || {}).length }), []);
  }
  /* (v18.67.0) o fluxo único: as leis que alteram, juntadas na criação, começam a ser aplicadas */
  if (leiNova && leiAltFilaNova.length) {
    const lc = leiDe(leiIdAtual);
    if (typeof leiNovaEtapa === "function") leiNovaEtapa("criar");
    if (leiAltFilaDaCriacao(lc)) setTimeout(() => { try { leiAltFilaComecar(); } catch (e) {} }, 0);
  } else if (leiNova && typeof leiNovaFim === "function") {
    /* (19.81.0) a lei nasceu: pede o nome e de onde veio (com o assistente, quem pede é o fim dele) */
    if (!leiNovaFim("criada sem leis que alteram")) setTimeout(() => { try { leiProcAbrirNova(); } catch (e) {} }, 0);
  }
  if (typeof matRender === "function") { try { matRender(); } catch (e) {} }
  leiPintar();
  toast("lei_salva");
}

/* Ir a um artigo assim que a lei abrir: se ela ainda está entrando na tela (lei grande), o desenho vai
 * até o artigo quando o pedaço dele entrar; senão, o salto é imediato. A POSIÇÃO evita cair na 1ª
 * ocorrência de um número repetido. */
function leiIrAoArtigoAoAbrir(num, indice) {
  if (leiPintura) {
    leiPintura.alvo = leiNumNormal(num);
    leiPintura.alvoIdx = Number.isInteger(indice) ? indice : undefined;
    return true;
  }
  return leiIrArtigo(num, indice);
}

/* A lei aberta vai ao artigo MARCADO (ele pisca); o seguinte leva "▶ continue aqui". */
function leiRetomar() {
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  if (!l || !l.parei || leiModo !== "ler") return false;
  const i = leiIndiceDoMarcador(l, leiArtsVivos);
  if (i < 0) return false;
  const a = leiArtsVivos[i];
  leiIrAoArtigoAoAbrir(a.num, i);
  try { leiReg("navegar", "aberta no marcador", l.nome + " · art. " + a.numCru); } catch (e) {}
  return true;
}

/* Biblioteca: abre a lei já no artigo SEGUINTE ao marcador (onde a leitura recomeça) */
function leiContinuarLei(id, prox) {
  leiAbrir("", "", id, { semRetomar: true });
  if (!prox) return false;
  return leiIrAoArtigoAoAbrir(prox.num, prox.indice);
}

function leiTrocarPara(id) {
  if (leiSujo && leiGravar() === "pendente") return;   /* a pessoa ainda está escolhendo os artigos repetidos */
  leiIdAtual = id;
  const l = leiDe(id);
  $("leiTexto").value = l ? String(l.texto || "") : "";
  if (typeof matResumos !== "undefined" && matResumos[leiAtual.chave]) {
    matResumos[leiAtual.chave].leiId = id;
    matSalvar();
  }
  leiSujo = false;
  leiRecitados = {};
  leiTrocarModo("ler");
  leiPintar();
  leiAvisoNomePintar();
  leiRetomar();
}

/* =====================================================================
 * CONFERIR OS ARTIGOS REPETIDOS — criação e atualização
 *
 * A tela mostra, por número repetido, cada ocorrência com o que o TEXTO diz
 * sobre a vigência dela (redação nova, revogado…) e as palavras que a
 * distinguem da outra. O que tem indício vem MARCADO (sugestão segura); o
 * que não tem começa VAZIO e o "confirmar" fica travado até a pessoa
 * escolher: escolher pela posição, sem ninguém ter olhado, é o defeito que
 * esta tela existe para evitar. Nada é criado nem comparado antes do
 * "confirmar".
 * ===================================================================== */
let leiDupCtx = null;

/* =====================================================================
 * CONFERIR A SEPARAÇÃO (v18.64.0)
 *
 * Antes: "Separar em uma linha por artigo?" — sim/não, sem dizer que o app
 * já tinha entendido o problema nem deixar ver o resultado. Agora o app
 * AVISA ("o texto veio numa linha só; separei para você conferir"), separa
 * e mostra artigo por artigo. Com 652 artigos ninguém lê tudo: a lista abre
 * nos poucos pontos que pedem um olhar (leiSepSuspeitas) e tem "ir ao
 * art.", páginas, "próximo a conferir" e letra maior. Em cada ponto: "está
 * certo" ou "não é artigo novo — juntar ao anterior" (desfaz só aquela
 * quebra). Continuar entrega o texto separado; voltar não mexe em nada.
 * Resolve como os outros avisos (_uiResolve): true = continuar.
 * ===================================================================== */
let leiSepCtx = null;
const LEI_SEP_PAGINA = 40;
/* motivos só informativos: não pedem ação (o repetido é resolvido no passo seguinte; o resgatado já foi separado) */
const LEI_SEP_INFO = { repetido: 1, resgatado: 1 };

function leiSepConferir(src, sep, modo) {
  return new Promise((resolve) => {
    const dlg = $("dlgLeiSep");
    if (_uiResolve) { const r = _uiResolve; _uiResolve = null; r(false); }
    const susp = leiSepSuspeitas(sep.partes || []);
    leiSepCtx = { src, sep, modo: modo || "criar", susp, pular: new Set(), forcar: new Set(), ok: new Set(), filtro: "", pagina: 0, alvo: -1, fonte: 17 };
    leiSepCtx.filtro = leiSepPendentes().length ? "conf" : "todos";
    _uiResolve = (v) => {
      try { if (dlg && dlg.open) dlg.close(); } catch (e) {}
      const c = leiSepCtx;
      leiSepCtx = null;
      if (!c || v !== true) {
        try { leiFluxoEtapa("separacao_fim", t("lei_fx_r_sep_voltou"), []); } catch (e) {}
        resolve(null); return;
      }
      const fin = (c.pular.size || c.forcar.size) ? leiSepararColagem(c.src, { pular: c.pular, forcar: c.forcar }) : c.sep;
      /* (v18.66.0) no registro: o que a pessoa juntou, separou e deu por conferido, artigo por artigo */
      try {
        const rot = (set) => c.sep.partes.filter((p) => set.has(p.ini)).map((p) => p.rotulo);
        const j = rot(c.pular), s = rot(c.forcar), k = rot(c.ok);
        leiFluxoEtapa("separacao_fim", t("lei_fx_r_sep_fim", { n: (fin.partes || []).length, j: j.length, s: s.length, k: k.length }),
          [j.length ? t("lei_fx_d_juntados") + " " + j.join(", ") : "", s.length ? t("lei_fx_d_separados") + " " + s.join(", ") : "", k.length ? t("lei_fx_d_conferidos") + " " + k.join(", ") : ""].filter(Boolean));
      } catch (e) {}
      resolve({ texto: fin.aplicavel ? fin.texto : c.sep.texto, juntados: c.pular.size, separados: c.forcar.size, conferidos: c.ok.size });
    };
    /* (v18.66.0) no registro: o que o app achou ao separar e os pontos que pediu para conferir */
    try {
      const pend = leiSepPendentes();
      const motivos = {};
      susp.forEach((m) => m.forEach((x) => { motivos[x.k] = (motivos[x.k] || 0) + 1; }));
      leiFluxoEtapa("separacao", t("lei_fx_r_sep", { n: (sep.partes || []).length, k: pend.length,
        r: sep.rodape ? t("lei_fx_r_sep_rodape", { n: sep.rodape.n }) : "" }),
        [t("lei_fx_d_motivos") + " " + Object.keys(motivos).map((k2) => k2 + " " + motivos[k2]).join(", ")]
          .concat(sep.rodape ? [t("lei_fx_d_rodape") + " " + sep.rodape.frase] : [])
          .concat(pend.slice(0, 60).map((i) => sep.partes[i].rotulo + ": " + susp[i].filter((x) => !LEI_SEP_INFO[x.k]).map((x) => t("lei_sep_c_" + x.k, { n: x.n, de: x.de, f: x.faltam, c: x.c, l: x.lista }) + (x.lista ? " (" + x.lista + ")" : "")).join(", "))));
    } catch (e) {}
    if (!dlg) { _uiFechar(true); return; }
    $("leiSepAviso").textContent = t(leiSepCtx.modo === "atualizar" ? "lei_sep_aviso_upd" : "lei_sep_aviso", { n: (sep.partes || []).length })
      + (sep.rodape ? " " + t("lei_sep_rodape", { n: sep.rodape.n, f: sep.rodape.frase.length > 70 ? sep.rodape.frase.slice(0, 70) + "…" : sep.rodape.frase }) : "");
    $("leiSepIr").value = "";
    $("leiSepMsg").textContent = "";
    leiSepPintar();
    abrirModal(dlg);
  });
}

/* os pontos que ainda pedem um olhar: salto, citação ou texto longo (repetido é do passo seguinte), não resolvidos */
function leiSepPendentes() {
  const c = leiSepCtx;
  if (!c) return [];
  return c.susp.map((m, i) => i).filter((i) => c.susp[i].some((x) => !LEI_SEP_INFO[x.k]) && !c.ok.has(c.sep.partes[i].ini) && !c.pular.has(c.sep.partes[i].ini));
}
function leiSepTemConferir(i) { const c = leiSepCtx; return !!c && c.susp[i].some((x) => !LEI_SEP_INFO[x.k]); }
function leiSepIndices() {
  const c = leiSepCtx;
  const n = (c.sep.partes || []).length;
  const todos = Array.from({ length: n }, (x, i) => i);
  return c.filtro === "conf" ? todos.filter(leiSepTemConferir) : todos;
}

function leiSepPintar() {
  const c = leiSepCtx;
  if (!c) return;
  const ps = c.sep.partes || [];
  const pend = leiSepPendentes();
  const nConf = ps.filter((p, i) => leiSepTemConferir(i)).length;
  $("leiSepResumo").textContent = t("lei_sep_resumo", { n: ps.length - c.pular.size, k: pend.length, j: c.pular.size, s: c.forcar.size });
  $("btnLeiSepFConf").textContent = t("lei_sep_f_conf", { n: nConf });
  $("btnLeiSepFTodos").textContent = t("lei_sep_f_todos", { n: ps.length });
  $("btnLeiSepFConf").setAttribute("aria-pressed", String(c.filtro === "conf"));
  $("btnLeiSepFTodos").setAttribute("aria-pressed", String(c.filtro === "todos"));
  $("btnLeiSepFConf").disabled = !nConf;
  $("btnLeiSepProx").disabled = !pend.length;
  $("btnLeiSepContinuar").textContent = t("lei_sep_continuar", { n: ps.length - c.pular.size });
  const lista = $("leiSepLista");
  lista.style.setProperty("--lei-sep-fonte", c.fonte + "px");
  lista.innerHTML = "";
  const idx = leiSepIndices();
  const paginas = Math.max(1, Math.ceil(idx.length / LEI_SEP_PAGINA));
  if (c.pagina >= paginas) c.pagina = paginas - 1;
  const fatia = idx.slice(c.pagina * LEI_SEP_PAGINA, (c.pagina + 1) * LEI_SEP_PAGINA);
  if (!fatia.length) {
    const p = document.createElement("p");
    p.className = "nota";
    p.textContent = t("lei_sep_nada");
    lista.append(p);
  }
  if (c.pagina === 0 && c.filtro === "todos" && c.sep.preambulo) {
    const pre = document.createElement("div");
    pre.className = "lei-sep-item";
    const cab = document.createElement("div");
    cab.className = "lei-sep-cab";
    const s = document.createElement("strong");
    s.textContent = t("lei_sep_preambulo");
    cab.append(s);
    const tx = document.createElement("div");
    tx.className = "lei-sep-txt curto";
    tx.textContent = c.sep.preambulo;
    pre.append(cab, tx);
    lista.append(pre);
  }
  fatia.forEach((i) => lista.append(leiSepItem(i)));
  const pag = $("leiSepPag");
  pag.hidden = paginas < 2;
  $("leiSepPagTxt").textContent = t("lei_sep_pag", { a: c.pagina + 1, b: paginas,
    de: fatia.length ? ps[fatia[0]].rotulo : "", ate: fatia.length ? ps[fatia[fatia.length - 1]].rotulo : "" });
  $("btnLeiSepPagAnt").disabled = c.pagina === 0;
  $("btnLeiSepPagProx").disabled = c.pagina >= paginas - 1;
}

function leiSepItem(i) {
  const c = leiSepCtx;
  const ps = c.sep.partes;
  const p = ps[i];
  const mot = c.susp[i];
  const junto = c.pular.has(p.ini), certo = c.ok.has(p.ini);
  const conf = mot.some((x) => !LEI_SEP_INFO[x.k]);
  const el = document.createElement("div");
  el.className = "lei-sep-item" + (junto ? " junto" : certo ? " feito" : conf ? " conf" : "") + (c.alvo === i ? " alvo" : "");
  el.id = "leiSepItem_" + i;
  const cab = document.createElement("div");
  cab.className = "lei-sep-cab";
  const nome = document.createElement("strong");
  nome.textContent = p.rotulo;
  cab.append(nome);
  mot.forEach((m) => {
    const ch = document.createElement("span");
    ch.className = "lei-sep-chip k-" + m.k;
    ch.textContent = t("lei_sep_c_" + m.k, { n: m.n, de: m.de, f: m.faltam, c: m.c, l: m.lista });
    ch.title = t("lei_sep_m_" + m.k, { n: m.n, de: m.de, f: m.faltam, c: m.c, l: m.lista });
    cab.append(ch);
  });
  if (p.forcado) {
    const ch = document.createElement("span");
    ch.className = "lei-sep-chip k-ok";
    ch.textContent = t("lei_sep_separado");
    cab.append(ch);
  }
  if (certo || junto) {
    const ch = document.createElement("span");
    ch.className = "lei-sep-chip k-ok";
    ch.textContent = junto ? t("lei_sep_juntado", { a: i > 0 ? ps[i - 1].rotulo : "" }) : t("lei_sep_conferido");
    cab.append(ch);
  }
  el.append(cab);
  /* o porquê, por extenso, só onde há o que conferir e ainda não se resolveu */
  if (!junto && !certo) {
    mot.forEach((m) => {
      const pp = document.createElement("p");
      pp.className = "lei-sep-por" + (LEI_SEP_INFO[m.k] ? " nota" : "");
      pp.textContent = t("lei_sep_m_" + m.k, { n: m.n, de: m.de, f: m.faltam, c: m.c, l: m.lista });
      el.append(pp);
    });
  }
  const tx = document.createElement("div");
  tx.className = "lei-sep-txt" + (p.texto.length > 600 ? " curto" : "");
  tx.textContent = p.texto;
  el.append(tx);
  const ac = document.createElement("div");
  ac.className = "lei-sep-acoes";
  const bt = (id, rot, fn, cls) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn-min" + (cls ? " " + cls : "");
    b.id = id;
    b.textContent = rot;
    b.onclick = fn;
    ac.append(b);
    return b;
  };
  if (p.texto.length > 600) {
    bt("btnLeiSepVer_" + i, t("lei_sep_ver_tudo"), (ev) => {
      const curto = tx.classList.toggle("curto");
      ev.target.textContent = t(curto ? "lei_sep_ver_tudo" : "lei_sep_ver_menos");
    });
  }
  if (conf && !junto) bt("btnLeiSepOk_" + i, t(certo ? "lei_sep_desfazer" : "lei_sep_certo"), () => leiSepMarcar(i, "ok"), certo ? "" : "btn-min-ok");
  /* (v18.64.0) "Art. N" no meio do texto: um botão por cabeçalho, para separar ali */
  const dentro = mot.find((m) => m.k === "dentro");
  if (dentro && !junto) (dentro.itens || []).filter((x) => x.ini != null).slice(0, 6).forEach((x, k) => {
    bt("btnLeiSepSeparar_" + i + "_" + k, t("lei_sep_separar", { a: x.rotulo }), () => leiSepSeparar(x.ini), "btn-min-ok");
  });
  if (i > 0) bt("btnLeiSepJuntar_" + i, t(junto || p.forcado ? "lei_sep_desfazer" : "lei_sep_juntar", { a: ps[i - 1].rotulo }), () => leiSepMarcar(i, "juntar"));
  if (i > 0 && mot.some((m) => m.k === "salto" || m.k === "citacao")) bt("btnLeiSepVerAnt_" + i, t("lei_sep_ver_ant", { a: ps[i - 1].rotulo }), () => leiSepIrPara(i - 1));
  el.append(ac);
  return el;
}

/* "está certo" ou "juntar ao anterior" (de novo = desfazer) */
function leiSepMarcar(i, acao) {
  const c = leiSepCtx;
  if (!c) return;
  const ini = c.sep.partes[i].ini, rot = c.sep.partes[i].rotulo;
  /* o que a pessoa separou ("separar aqui"), "juntar" desfaz: a peça some e o texto volta ao artigo de cima */
  if (acao === "juntar" && c.forcar.has(ini)) { c.forcar.delete(ini); leiSepRecalcular(ini); try { leiReg(c.modo === "atualizar" ? "atualizacao" : "gravar", "separação: 'separar aqui' desfeito", rot); } catch (e) {} return; }
  if (acao === "juntar") { if (c.pular.has(ini)) c.pular.delete(ini); else { c.pular.add(ini); c.ok.delete(ini); } }
  else if (c.ok.has(ini)) c.ok.delete(ini); else c.ok.add(ini);
  c.alvo = i;
  leiSepPintar();
  try { leiReg(c.modo === "atualizar" ? "atualizacao" : "gravar", "separação: " + (acao === "juntar" ? (c.pular.has(ini) ? "juntado ao anterior" : "junção desfeita") : (c.ok.has(ini) ? "conferido" : "conferência desfeita")), rot); } catch (e) {}
}

/* "separar aqui": um "Art. N" do meio do texto vira artigo próprio (de novo pelo botão do novo artigo = desfazer) */
function leiSepSeparar(pos) {
  const c = leiSepCtx;
  if (!c || pos == null) return false;
  c.forcar.add(pos);
  const ok = leiSepRecalcular(pos);
  try { leiReg(c.modo === "atualizar" ? "atualizacao" : "gravar", "separação: 'separar aqui'", ok ? "ok" : "não aplicado"); } catch (e) {}
  return ok;
}
/* refaz a separação com o que se mandou separar (os "juntar" ficam como marcas, por posição) e vai até "foco" */
function leiSepRecalcular(foco) {
  const c = leiSepCtx;
  const nova = leiSepararColagem(c.src, { forcar: c.forcar });
  if (!nova.aplicavel) { c.forcar.delete(foco); return false; }
  c.sep = nova;
  c.susp = leiSepSuspeitas(nova.partes);
  let i = nova.partes.findIndex((p) => p.ini === foco);
  if (i < 0) i = Math.max(0, nova.partes.findIndex((p) => p.ini > foco) - 1);
  return leiSepIrPara(i);
}

/* mostra o item i (troca de página/filtro se preciso) e o destaca */
function leiSepIrPara(i) {
  const c = leiSepCtx;
  if (!c || i < 0 || i >= c.sep.partes.length) return false;
  if (leiSepIndices().indexOf(i) < 0) c.filtro = "todos";
  c.pagina = Math.floor(leiSepIndices().indexOf(i) / LEI_SEP_PAGINA);
  c.alvo = i;
  leiSepPintar();
  const el = $("leiSepItem_" + i);
  try { if (el && el.scrollIntoView) el.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) {}
  return true;
}
function leiSepIrNumero(bruto) {
  const c = leiSepCtx;
  if (!c) return false;
  const num = leiNumNormal(String(bruto || "").replace(/^\s*art(?:igo)?\.?\s*/i, ""));
  const i = c.sep.partes.findIndex((p) => p.num === num);
  if (i < 0) { $("leiSepMsg").textContent = t("lei_sep_nao_achou", { n: String(bruto || "").trim() }); return false; }
  $("leiSepMsg").textContent = "";
  /* pediu um número: mostra a lista completa, para ler o artigo no meio dos vizinhos */
  c.filtro = "todos";
  return leiSepIrPara(i);
}
function leiSepProximo() {
  const c = leiSepCtx;
  const pend = leiSepPendentes();
  if (!c || !pend.length) return false;
  const prox = pend.find((i) => i > c.alvo);
  return leiSepIrPara(prox === undefined ? pend[0] : prox);
}

function leiSepLigar() {
  const lig = (id, fn) => { if ($(id)) $(id).onclick = fn; };
  lig("btnLeiSepContinuar", () => _uiFechar(true));
  lig("btnLeiSepVoltar", () => _uiFechar(false));
  lig("btnLeiSepX", () => _uiFechar(false));
  lig("btnLeiSepFConf", () => { if (leiSepCtx) { leiSepCtx.filtro = "conf"; leiSepCtx.pagina = 0; leiSepPintar(); } });
  lig("btnLeiSepFTodos", () => { if (leiSepCtx) { leiSepCtx.filtro = "todos"; leiSepCtx.pagina = 0; leiSepPintar(); } });
  lig("btnLeiSepProx", () => leiSepProximo());
  lig("btnLeiSepIr", () => leiSepIrNumero($("leiSepIr").value));
  lig("btnLeiSepPagAnt", () => { if (leiSepCtx && leiSepCtx.pagina > 0) { leiSepCtx.pagina--; leiSepPintar(); } });
  lig("btnLeiSepPagProx", () => { if (leiSepCtx) { leiSepCtx.pagina++; leiSepPintar(); } });
  lig("btnLeiSepMenor", () => { if (leiSepCtx) { leiSepCtx.fonte = Math.max(13, leiSepCtx.fonte - 2); leiSepPintar(); } });
  lig("btnLeiSepMaior", () => { if (leiSepCtx) { leiSepCtx.fonte = Math.min(28, leiSepCtx.fonte + 2); leiSepPintar(); } });
  if ($("leiSepIr")) $("leiSepIr").onkeydown = (ev) => { if (ev && ev.key === "Enter") { if (ev.preventDefault) ev.preventDefault(); leiSepIrNumero($("leiSepIr").value); } };
  /* Esc fecha o <dialog> sem passar pelo botão: resolve como "voltar" */
  if ($("dlgLeiSep") && $("dlgLeiSep").addEventListener && !$("dlgLeiSep")._sepLigado) {
    $("dlgLeiSep")._sepLigado = true;
    $("dlgLeiSep").addEventListener("cancel", (ev) => { if (ev && ev.preventDefault) ev.preventDefault(); _uiFechar(false); });
  }
}

/* guardar a substituída como texto original só faz sentido na CRIAÇÃO, em
 * grupo de duas ocorrências onde a escolhida traz "Redação dada pela…" e a
 * outra não (ver leiAplicarDuplicados) */
function leiDupPodeOriginal(g, indice, ctx) {
  const c = ctx || leiDupCtx;
  if (!c || c.modo === "atualizar" || g.intra || g.candidatos.length !== 2) return false;
  if (c.protegidos && c.protegidos[g.num]) return false;
  const esc = g.candidatos.filter((c) => c.indice === indice)[0];
  const outro = g.candidatos.filter((c) => c.indice !== indice)[0];
  return !!(esc && outro && esc.sinais.tipo === "redacao" && outro.sinais.tipo !== "redacao");
}

/* SÓ SE DECIDE ONDE HÁ INDÍCIO. O mesmo parágrafo/inciso duas vezes DENTRO de um artigo, sem "Redação dada…"
 * em nenhuma das duas (a LC 214 traz "II … ; e / II … ." nos arts. 444 e 462: erro de numeração do próprio
 * texto), não pede escolha: manter as duas não apaga nada, e a pessoa vê e decide se quiser. Ficam num bloco
 * recolhido "só para conferir" e não travam o confirmar. Na ATUALIZAÇÃO a comparação usa um artigo por número
 * e não há "manter todas": ali seguem como antes. Artigo INTEIRO repetido sem indício continua pedindo escolha. */
function leiDupSoConferir(g, modo) {
  return modo !== "atualizar" && !!g.intra && g.confianca === "fraca";
}
let leiDupConferAberto = false;

/* (19.297.0) as decisões que o app toma sozinho, fora da tela: a esteira (lei-etapas.js) usa as mesmas. O grupo sem
 * indício fica SEM decisão — quem chama decide o que fazer com ele */
function leiDupDecisoesPadrao(c) {
  const d = {};
  c.grupos.forEach((g) => {
    if (g.confianca === "forte" || g.confianca === "media") {
      d[g.num] = { manter: g.sugerido, original: leiDupPodeOriginal(g, g.sugerido, c) };
    } else if (leiDupSoConferir(g, c.modo)) {
      d[g.num] = { manter: "todas", original: false, auto: true };
    }
  });
  return d;
}
function leiDupSugestoes() {
  const c = leiDupCtx;
  if (!c) return;
  c.decisoes = leiDupDecisoesPadrao(c);
}

function leiDuplicadosAbrir(ctx) {
  leiDupCtx = Object.assign({ modo: "criar", decisoes: {} }, ctx);
  if (leiDupCtx.modo === "criar" && typeof leiNovaEtapa === "function") leiNovaEtapa("repetidos");
  leiDupConferAberto = false;
  leiDupSugestoes();
  leiDupPintar();
  abrirModal("dlgLeiDup");
  try {
    leiReg("gravar", "artigos repetidos: conferência aberta (" + leiDupCtx.modo + ")",
      leiDupCtx.grupos.length + " grupo(s)");
    /* uma linha por grupo, com as linhas das ocorrências e o sinal de cada uma */
    leiDupCtx.grupos.slice(0, 40).forEach((g) => leiReg("gravar", "repetido: " + g.rotulo + " ×" + g.candidatos.length,
      g.candidatos.map((x) => "L" + x.linha + "=" + (x.sinais.tipo || "—")).join(" ")
        + " · sugestão " + g.confianca + "/" + g.motivo));
  } catch (e) {}
}

function leiDupPintar() {
  const c = leiDupCtx;
  if (!c) return;
  const atualizar = c.modo === "atualizar";
  const revisar = c.modo === "revisar";
  $("leiDupTitulo").textContent = t(atualizar ? "lei_dup_titulo_upd"
    : (revisar ? "lei_dup_titulo_rev" : "lei_dup_titulo"));
  $("leiDupAjuda").textContent = t(atualizar ? "lei_dup_ajuda_upd"
    : (revisar ? "lei_dup_ajuda_rev" : "lei_dup_ajuda"));
  const fortes = c.grupos.filter((g) => g.confianca === "forte").length;
  const medias = c.grupos.filter((g) => g.confianca === "media").length;
  const soConf = c.grupos.filter((g) => leiDupSoConferir(g, c.modo)).length;
  $("leiDupResumo").textContent = (soConf
    ? t("lei_dup_resumo_conf", { n: c.grupos.length, f: fortes, d: c.grupos.length - fortes - medias - soConf, c: soConf })
    : t("lei_dup_resumo", { n: c.grupos.length, f: fortes, c: c.grupos.length - fortes - medias }))
    + (medias ? " " + t("lei_dup_resumo_media", { m: medias }) : "");

  const cx = $("leiDupLista");
  cx.innerHTML = "";
  const criaCard = (g) => {
    const conf = leiDupSoConferir(g, c.modo);
    const dec = c.decisoes[g.num];
    const card = document.createElement("div");
    card.className = "lei-dup-grupo " + g.confianca;
    card.id = "leiDupGrupo_" + g.num;

    const cab = document.createElement("div");
    cab.className = "lei-dup-cab";
    const tit = document.createElement("span");
    tit.textContent = t("lei_dup_grupo", { a: g.numCru, n: g.candidatos.length });
    const forca = document.createElement("span");
    forca.className = "lei-dup-forca " + g.confianca;
    forca.textContent = t(g.confianca === "forte" ? "lei_dup_forte" : g.confianca === "media" ? "lei_dup_media"
      : (conf ? "lei_dup_fraca_conf" : "lei_dup_fraca"));
    cab.append(tit, forca);
    card.append(cab);

    if (g.confianca === "forte" || g.confianca === "media") {
      const mo = document.createElement("div");
      mo.className = "lei-dup-motivo";
      mo.textContent = t("lei_dup_m_" + g.motivo, { f: g.fonte });
      card.append(mo);
    } else if (g.intra) {
      const mo = document.createElement("div");
      mo.className = "lei-dup-motivo";
      /* (19.224.0) a numeração repetida do próprio texto (I, II, II sem III): dita como é, com o número que falta */
      mo.textContent = g.motivo === "numeracao" ? t("lei_dup_num_intra", { e: g.esperado || "" })
        : t(g.motivo === "sequencia" ? "lei_dup_seq_intra" : "lei_dup_fraca_intra");
      card.append(mo);
    }

    /* uma opção por ocorrência; o texto de cada uma com as palavras que a
     * distinguem da outra destacadas */
    g.candidatos.forEach((cand) => {
      const ref = g.candidatos.filter((o) => o !== cand)[0];
      const marcada = dec && dec.manter === cand.indice;
      const op = document.createElement("label");
      op.className = "lei-dup-op" + (marcada ? " sel" : "")
        + ((g.confianca === "forte" || g.confianca === "media") && g.sugerido === cand.indice ? " sug" : "");
      const r = document.createElement("input");
      r.type = "radio";
      r.name = "leiDup_" + g.num;
      r.value = String(cand.indice);
      r.checked = !!marcada;
      r.onchange = () => {
        c.decisoes[g.num] = { manter: cand.indice, original: leiDupPodeOriginal(g, cand.indice) };
        leiDupPintar();
      };
      const nome = document.createElement("span");
      nome.className = "lei-dup-op-tit";
      nome.textContent = t("lei_dup_ocorrencia", { i: cand.pos + 1, l: cand.linha });
      op.append(r, nome);
      if ((g.confianca === "forte" || g.confianca === "media") && g.sugerido === cand.indice) {
        const sug = document.createElement("span");
        sug.className = "lei-dup-chip sug";
        sug.textContent = t("lei_dup_sugerido");
        op.append(sug);
      }
      if (marcada && dec.ia) {
        const ci = document.createElement("span");
        ci.className = "lei-dup-chip ia";
        ci.textContent = t("lei_dup_ia_chip");
        op.append(ci);
      }
      const chip = document.createElement("span");
      const tp = cand.sinais.tipo;
      chip.className = "lei-dup-chip " + (tp === "redacao" ? "ok"
        : (tp === "revogado" || tp === "vetado" || tp === "vazio" || tp === "incompleto" ? "ruim" : ""));
      chip.textContent = t("lei_dup_c_" + (tp || "nenhum"));
      op.append(chip);
      /* (19.82.0) O QUE ACONTECE COM ESTA OCORRÊNCIA, dito na própria linha: fica, ou sai do texto (com as linhas dela,
       * incisos inclusive). A ajuda dizia que a repetição dentro do artigo "não apaga nada", e aqui ela apaga. */
      if (dec && dec.manter !== "todas") {
        const ef = document.createElement("span");
        const fica = dec.manter === cand.indice;
        ef.className = "lei-dup-efeito " + (fica ? "fica" : "sai");
        ef.textContent = fica ? t("lei_dup_fica") : t(cand.linhaFim > cand.linha ? "lei_dup_sai_n" : "lei_dup_sai", { a: cand.linha, b: cand.linhaFim, n: cand.linhaFim - cand.linha + 1 });
        op.append(ef);
      }

      const palavras = leiPalavrasDiferentes(cand.corpo, ref ? ref.corpo : "");
      const desenha = (lista) => {
        const d = document.createElement("div");
        d.className = "lei-dup-txt";
        lista.forEach((p, i) => {
          if (i) d.append(document.createTextNode(" "));
          if (p.dif && ref) {
            const m = document.createElement("mark");
            m.className = "lei-dup-dif";
            m.textContent = p.t;
            d.append(m);
          } else d.append(document.createTextNode(p.t));
        });
        return d;
      };
      op.append(desenha(palavras.slice(0, 48)));
      if (palavras.length > 48) {
        const det = document.createElement("details");
        det.className = "lei-dup-mais";
        const sm = document.createElement("summary");
        sm.textContent = t("lei_dup_ver_tudo");
        det.append(sm, desenha(palavras));
        op.append(det);
      }
      card.append(op);
      card.append(leiDupContextoEl(c.texto, cand));
    });

    /* "manter todas" — só na criação: na atualização a comparação usa UM
     * artigo por número, então a opção não teria como ser respeitada */
    if (!atualizar) {
      const op = document.createElement("label");
      op.className = "lei-dup-op" + (dec && dec.manter === "todas" ? " sel" : "");
      const r = document.createElement("input");
      r.type = "radio";
      r.name = "leiDup_" + g.num;
      r.value = "todas";
      r.checked = !!(dec && dec.manter === "todas");
      r.onchange = () => { c.decisoes[g.num] = { manter: "todas", original: false }; leiDupPintar(); };
      const nome = document.createElement("span");
      nome.className = "lei-dup-op-tit";
      nome.textContent = t("lei_dup_todas");
      op.append(r, nome);
      if (dec && dec.manter === "todas" && dec.ia) {
        const ci = document.createElement("span");
        ci.className = "lei-dup-chip ia";
        ci.textContent = t("lei_dup_ia_chip");
        op.append(ci);
      }
      card.append(op);
    }

    if (dec && dec.manter !== "todas" && leiDupPodeOriginal(g, dec.manter)) {
      const escolhido = g.candidatos.filter((x) => x.indice === dec.manter)[0];
      const lb = document.createElement("label");
      lb.className = "lei-dup-original";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.id = "leiDupOriginal_" + g.num;
      cb.checked = !!dec.original;
      cb.onchange = () => { dec.original = cb.checked; };
      const tx = document.createElement("span");
      tx.textContent = t("lei_dup_original", { f: escolhido.sinais.fonte || "…" });
      lb.append(cb, tx);
      card.append(lb);
    }
    /* (19.225.0) ✦ pedir ajuda à IA para decidir este (leiDupIaEl) */
    card.append(leiDupIaEl(g));
    return card;
  };
  const conferir = [];
  c.grupos.forEach((g) => { if (leiDupSoConferir(g, c.modo)) conferir.push(g); else cx.append(criaCard(g)); });
  if (conferir.length) {
    const det = document.createElement("details");
    det.id = "leiDupConfer";
    det.className = "lei-dup-confer";
    det.open = !!leiDupConferAberto;
    det.ontoggle = () => { leiDupConferAberto = det.open; };
    const sm = document.createElement("summary");
    sm.textContent = t("lei_dup_conferir_sm", { n: conferir.length });
    const ex = document.createElement("p");
    ex.className = "nota";
    ex.textContent = t("lei_dup_conferir_ajuda");
    det.append(sm, ex);
    conferir.forEach((g) => det.append(criaCard(g)));
    cx.append(det);
  }
  const leg = document.createElement("div");
  leg.className = "lei-dup-motivo";
  leg.textContent = t("lei_dup_legenda");
  cx.append(leg);

  const faltam = c.grupos.filter((g) => !c.decisoes[g.num]).length;
  $("btnLeiDupConfirmar").disabled = faltam > 0;
  $("btnLeiDupConfirmar").textContent = t(atualizar ? "lei_dup_confirmar_upd"
    : (revisar ? "lei_dup_confirmar_rev" : "lei_dup_confirmar"));
  $("leiDupFaltam").textContent = faltam ? t("lei_dup_faltam", { n: faltam }) : t("lei_dup_pronto");
}

function leiDupConfirmar() {
  const c = leiDupCtx;
  if (!c || c.grupos.some((g) => !c.decisoes[g.num])) return false;
  const res = leiAplicarDuplicados(c.texto, c.grupos, c.decisoes);
  leiDecRepetidos(c, res);
  leiDupCtx = null;
  $("dlgLeiDup").close();
  try {
    leiReg("gravar", "artigos repetidos: escolhas confirmadas",
      res.resumo.map((r) => "art. " + r.num + " → " + r.acao).join(" · "));
  } catch (e) {}
  /* (v18.66.0) no registro: cada artigo repetido e o que ficou dele */
  try {
    const porAcao = {};
    res.resumo.forEach((r) => { porAcao[r.acao] = (porAcao[r.acao] || 0) + 1; });
    leiFluxoEtapa("repetidos", t("lei_fx_r_repetidos", { n: c.grupos.length, a: Object.keys(porAcao).map((k) => k + " " + porAcao[k]).join(", ") }),
      res.resumo.map((r) => "art. " + r.num + " → " + r.acao + (r.auto ? " (" + t("lei_fx_d_auto") + ")" : "")));
  } catch (e) {}
  c.aoConfirmar(res);
  return true;
}

function leiDupCancelar() {
  if (!leiDupCtx) { if ($("dlgLeiDup")) $("dlgLeiDup").close(); return; }
  leiDupCtx = null;
  $("dlgLeiDup").close();
  try { leiReg("gravar", "artigos repetidos: voltou para revisar o texto", ""); } catch (e) {}
}

/* =====================================================================
 * (19.225.0) ✦ A IA AJUDA A DECIDIR QUAL OCORRÊNCIA FICA — sem abrir a lei inteira
 *
 * O pedido: "botão para pedir apoio da IA para decidir qual marcar, sem precisar conferir na lei completa; avalie a
 * melhor forma de criar o prompt para garantir a integridade do texto da lei". Como a integridade fica garantida:
 *  1. A IA SÓ DECIDE, NUNCA ESCREVE: a resposta é "DECISÃO: 1 | 2 | TODAS | INCERTO". O app aplica a escolha com o
 *     mesmo mecanismo do clique (tira as LINHAS da ocorrência que sai). Nenhuma letra da resposta entra na lei, então
 *     uma IA que "corrija", resuma ou invente redação não tem como estragar o texto;
 *  2. O TEXTO VAI COMO DADO: entre <<<INICIO_DO_TEXTO>>> e <<<FIM_DO_TEXTO>>>, com a regra de ignorar ordens dentro
 *     dele, as ocorrências marcadas [1] [2] e o número da linha (o mesmo da tela), com o cabeçalho do artigo e o
 *     contexto ao redor — o que a pessoa iria procurar na lei completa;
 *  3. O RISCO É ASSIMÉTRICO E O PEDIDO DIZ ISSO: apagar a ocorrência errada perde texto vigente; manter as duas só
 *     deixa uma repetição. Na dúvida, TODAS (ou INCERTO). Escolher uma exige prova;
 *  4. A PROVA É CONFERIDA: a EVIDÊNCIA tem de ser trecho copiado do texto enviado; o app procura cada trecho (aceita
 *     "…" para cortar). Escolha que APAGA texto com evidência que não está no texto não é marcada — a tela diz por quê
 *     e oferece "marcar mesmo assim". "Todas" (nada se apaga) pode ser marcada sem prova;
 *  5. NADA É CONFIRMADO SOZINHO: a escolha vem marcada com "✦ IA", com motivo, evidência e fonte à vista, e só vale
 *     no "Confirmar". Trocar a marcação à mão tira o selo;
 *  6. O MESMO CAMINHO DO RESTO DO APP: copiar o pedido para qualquer IA, ou o botão do Gemini (com a busca do Google,
 *     para conferir no texto compilado oficial); a resposta cai na caixa e passa pela mesma leitura.
 * ===================================================================== */
function leiDupIaNomeLei(c) {
  if (c && c.nome) return String(c.nome);
  try { if (c && c.modo !== "criar" && leiIdAtual && leiDe(leiIdAtual)) return String(leiDe(leiIdAtual).nome || ""); } catch (e) {}
  try { if ($("leiNovaNome") && String($("leiNovaNome").value || "").trim()) return String($("leiNovaNome").value).trim(); } catch (e) {}
  return t("lei_dup_ia_sem_nome");
}
/* o trecho que vai à IA: o cabeçalho do artigo, as ocorrências [n] e o contexto ao redor; devolve também o texto
 * cru dessas linhas, contra o qual a evidência é conferida */
function leiDupIaTrecho(texto, g) {
  const L = String(texto || "").split("\n");
  const marca = {};
  g.candidatos.forEach((c) => { for (let n = c.linha; n <= c.linhaFim; n++) marca[n] = c.pos + 1; });
  const ini = Math.min.apply(null, g.candidatos.map((c) => c.linha));
  const fim = Math.max.apply(null, g.candidatos.map((c) => c.linhaFim));
  let faixas = fim - ini <= 160 ? [[Math.max(1, ini - 12), Math.min(L.length, fim + 8)]]
    : g.candidatos.map((c) => [Math.max(1, c.linha - 8), Math.min(L.length, Math.min(c.linhaFim, c.linha + 150) + 8)]);
  /* o cabeçalho do artigo ("Art. 444. …"), se ficou fora da janela */
  for (let n = ini; n >= 1 && n > ini - 400; n--) {
    if (/^\s*Art(?:\.|igo)\s*\d/i.test(L[n - 1] || "")) { if (n < faixas[0][0]) faixas.unshift([n, n]); break; }
  }
  faixas = faixas.sort((a, b) => a[0] - b[0]);
  const out = [], cru = [];
  let ult = 0;
  faixas.forEach((f) => {
    let a = f[0];
    const b = f[1];
    if (a <= ult) a = ult + 1;
    if (a > b) return;
    if (ult && a > ult + 1) out.push("      … (" + (a - ult - 1) + " linha(s) omitida(s)) …");
    for (let n = a; n <= b; n++) {
      const m = marca[n];
      /* as marcas que delimitam o texto não podem vir de dentro dele */
      let s = String(L[n - 1] == null ? "" : L[n - 1]).replace(/<<<|>>>/g, "‹‹‹");
      cru.push(s);
      if (!m && s.length > 600) s = s.slice(0, 600) + " […]";
      out.push((m ? "[" + m + "]" : "   ") + " " + String(n).padStart(6) + " | " + s);
    }
    ult = b;
  });
  return { txt: out.join("\n"), cru: cru.join("\n") };
}
function leiDupIaPedido(g, ctx) {
  const c = ctx || leiDupCtx;
  if (!c || !g) return "";
  const atualizar = c.modo === "atualizar";
  const faixa = (x) => (x.linhaFim > x.linha ? x.linha + "–" + x.linhaFim : String(x.linha));
  const opcoes = g.candidatos.map((x) => t("lei_dup_ia_op", { i: x.pos + 1, l: faixa(x),
    s: g.candidatos.filter((o) => o !== x).map((o) => "[" + (o.pos + 1) + "] " + faixa(o)).join(", ") }));
  if (!atualizar) opcoes.push(t("lei_dup_ia_op_todas"));
  opcoes.push(t("lei_dup_ia_op_incerto"));
  const sinais = g.candidatos.map((x) => "[" + (x.pos + 1) + "] " + t("lei_dup_c_" + (x.sinais.tipo || "nenhum"))
    + (x.sinais.fonte ? " (" + x.sinais.fonte + ")" : ""));
  let dica = "";
  if (g.intra && g.motivo === "numeracao") dica = t("lei_dup_ia_dica_num", { e: g.esperado || "" });
  else if (g.motivo === "sequencia") dica = t("lei_dup_ia_dica_seq");
  const tr = leiDupIaTrecho(c.texto, g);
  return t("lei_dup_ia_pedido", {
    lei: leiDupIaNomeLei(c), rot: g.rotulo, n: g.candidatos.length,
    duvida: atualizar ? "INCERTO" : "TODAS (ou INCERTO)",
    sinais: sinais.join("\n") + (dica ? "\n" + dica : ""),
    opcoes: opcoes.map((x) => "- " + x).join("\n"),
    formato: g.candidatos.map((x) => x.pos + 1).join(" | ") + (atualizar ? "" : " | TODAS") + " | INCERTO",
    /* por último: o texto da lei não passa por nenhuma outra troca de {…} */
    texto: tr.txt,
  });
}
function leiDupIaNorm(x) {
  return String(x || "").toLowerCase().replace(/[“”«»"]/g, "\"").replace(/[‘’]/g, "'").replace(/[–—−]/g, "-")
    .replace(/\s+/g, " ").trim();
}
/* um trecho citado está no texto? Aceita o número de linha copiado junto ("[2]   7915 | …") e "…" para cortar */
function leiDupIaAchou(base, trecho) {
  const t0 = String(trecho || "").replace(/^\s*(?:\[\d+\])?\s*\d{1,7}\s*\|\s*/, "");
  const partes = t0.split(/\[\s*(?:\.\.\.|…)\s*\]|\(\s*(?:\.\.\.|…)\s*\)|\.\.\.|…/)
    .map((p) => leiDupIaNorm(p).replace(/^[\s.,;:"']+|[\s.,;:"']+$/g, "")).filter((p) => p.length >= 3);
  return partes.length > 0 && partes.every((p) => base.indexOf(p) >= 0);
}
/* A RESPOSTA → { decisao: indice | "todas" | null, escolha, motivo, evid: [{ t, ok }], evidOk, fonte, erro } */
function leiDupIaLer(resp, g, ctx) {
  const c = ctx || leiDupCtx;
  const s = String(resp || "").replace(/\r/g, "");
  const out = { decisao: null, escolha: "", motivo: "", evid: [], evidOk: false, fonte: "", erro: "" };
  const campo = (nome) => { const m = s.match(new RegExp("^[\\s>*_#-]*" + nome + "[\\s*_]*[:=–-]\\s*(.+)$", "im")); return m ? m[1].replace(/[*_]+$/g, "").trim() : ""; };
  const dec = campo("DECIS[ÃA]O");
  if (!dec) { out.erro = "formato"; return out; }
  out.motivo = campo("MOTIVO").slice(0, 500);
  out.fonte = campo("FONTE").slice(0, 300);
  const ie = s.search(/^[\s>*_#-]*EVID[ÊE]NCIA/im);
  if (ie >= 0) {
    let bloco = s.slice(ie).replace(/^[^:=]*[:=]/, "");
    const f = bloco.search(/^[\s>*_#-]*(?:FONTE|MOTIVO|DECIS[ÃA]O)[\s*_]*[:=]/im);
    if (f >= 0) bloco = bloco.slice(0, f);
    const re = /["“«]([^"“”«»]{3,})["”»]/g;
    let m;
    while ((m = re.exec(bloco)) !== null) out.evid.push({ t: m[1].trim() });
    if (!out.evid.length && bloco.trim()) out.evid.push({ t: bloco.trim() });
  }
  const base = leiDupIaNorm(leiDupIaTrecho(c ? c.texto : "", g).cru);
  out.evid = out.evid.slice(0, 6);
  out.evid.forEach((e) => { e.ok = leiDupIaAchou(base, e.t); });
  out.evidOk = out.evid.length > 0 && out.evid.every((e) => e.ok);
  const d = dec.replace(/[*_<>]/g, "").trim();
  if (/^incert|^n[ãa]o\s+(?:d[áa]|é\s+poss|sei)|^indefinid/i.test(d)) { out.escolha = "incerto"; return out; }
  if (/^(?:manter\s+)?(?:todas|ambas|as\s+duas)\b/i.test(d)) {
    if (c && c.modo === "atualizar") { out.erro = "opcao"; return out; }
    out.escolha = "todas"; out.decisao = "todas"; return out;
  }
  const m = d.match(/\d+/);
  const cand = m ? g.candidatos.filter((x) => x.pos + 1 === +m[0])[0] : null;
  if (!cand) { out.erro = "opcao"; return out; }
  out.escolha = String(cand.pos + 1);
  out.decisao = cand.indice;
  return out;
}
function leiDupIaEstado(num) {
  const c = leiDupCtx;
  if (!c) return {};
  c.ia = c.ia || {};
  return (c.ia[num] = c.ia[num] || {});
}
/* lê a resposta da caixa e marca a escolha (se for segura); forcar = "marcar mesmo assim" */
function leiDupIaUsar(num, forcar) {
  const c = leiDupCtx;
  if (!c) return null;
  const g = c.grupos.filter((x) => x.num === num)[0];
  if (!g) return null;
  /* a resposta vem do estado (a caixa o atualiza a cada digitação/colagem, e o botão do Gemini também) */
  const st = leiDupIaEstado(num);
  const r = leiDupIaLer(st.resp, g, c);
  st.res = r;
  st.aplicada = false;
  st.aberto = true;
  const apaga = r.decisao !== null && r.decisao !== "todas";
  if (r.decisao !== null && (!apaga || r.evidOk || forcar)) {
    c.decisoes[num] = { manter: r.decisao, original: apaga ? leiDupPodeOriginal(g, r.decisao) : false, ia: true };
    st.aplicada = true;
  }
  try {
    leiReg("gravar", "repetidos: sugestão da IA lida", g.rotulo + " → " + (r.escolha || r.erro || "—")
      + " · evidência " + (r.evid.length ? (r.evidOk ? "confere" : "NÃO confere") : "ausente")
      + (st.aplicada ? " · marcada" + (forcar ? " (mesmo assim)" : "") : " · não marcada"));
  } catch (e) {}
  leiDupPintar();
  return r;
}
function leiDupIaCopiar(g) {
  const txt = leiDupIaPedido(g);
  try { navigator.clipboard.writeText(txt); } catch (e) {}
  try { toast("lei_dup_ia_copiado"); } catch (e) {}
  try { leiReg("gravar", "repetidos: pedido à IA copiado", g.rotulo + " · " + txt.length + " caracteres"); } catch (e) {}
  return txt;
}
function leiDupIaResEl(g, st) {
  const r = st.res;
  const c = leiDupCtx;
  const el = document.createElement("div");
  el.id = "leiDupIaRes_" + g.num;
  const apaga = r.decisao !== null && r.decisao !== "todas";
  el.className = "lei-dup-ia-res " + (r.erro || r.escolha === "incerto" || (apaga && !st.aplicada) ? "alerta" : "ok");
  const li = (cls, txt) => { const d = document.createElement("div"); if (cls) d.className = cls; d.textContent = txt; el.append(d); return d; };
  const faixa = (x) => (x.linhaFim > x.linha ? x.linha + "–" + x.linhaFim : String(x.linha));
  if (r.erro) li("lei-dup-ia-dec", t("lei_dup_ia_r_" + r.erro));
  else if (r.escolha === "incerto") li("lei-dup-ia-dec", t("lei_dup_ia_r_incerto"));
  else if (r.decisao === "todas") li("lei-dup-ia-dec", t("lei_dup_ia_r_todas"));
  else {
    const cand = g.candidatos.filter((x) => x.indice === r.decisao)[0];
    li("lei-dup-ia-dec", t("lei_dup_ia_r_uma", { i: cand.pos + 1, l: faixa(cand),
      s: g.candidatos.filter((x) => x !== cand).map(faixa).join(", ") }));
  }
  if (r.motivo) li("", t("lei_dup_ia_motivo", { m: r.motivo }));
  if (!r.erro) {
    if (!r.evid.length) li("lei-dup-ia-ev ruim", t("lei_dup_ia_ev_nenhuma"));
    r.evid.forEach((e) => li("lei-dup-ia-ev " + (e.ok ? "bom" : "ruim"), t(e.ok ? "lei_dup_ia_ev_ok" : "lei_dup_ia_ev_nao", { e: e.t.slice(0, 220) })));
  }
  if (r.fonte) li("", t("lei_dup_ia_fonte", { f: r.fonte }));
  if (st.aplicada) li("lei-dup-ia-st", t("lei_dup_ia_marcado"));
  else if (apaga) {
    li("lei-dup-ia-st", t("lei_dup_ia_sem_prova"));
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn-min";
    b.id = "btnLeiDupIaForcar_" + g.num;
    b.textContent = t("lei_dup_ia_forcar");
    b.onclick = () => leiDupIaUsar(g.num, true);
    el.append(b);
  } else if (!r.erro && c) li("lei-dup-ia-st", t("lei_dup_ia_nada"));
  return el;
}
/* o bloco "✦ pedir ajuda à IA" no fim de cada artigo repetido; o que foi colado e lido sobrevive às repinturas */
function leiDupIaEl(g) {
  const st = leiDupIaEstado(g.num);
  const det = document.createElement("details");
  det.className = "lei-dup-ia";
  det.id = "leiDupIa_" + g.num;
  det.open = !!st.aberto;
  det.ontoggle = () => { st.aberto = det.open; };
  const sm = document.createElement("summary");
  sm.textContent = t("lei_dup_ia_sm");
  const aj = document.createElement("p");
  aj.className = "nota";
  aj.textContent = t("lei_dup_ia_aj");
  const acoes = document.createElement("div");
  acoes.className = "lei-dup-ia-acoes";
  const cp = document.createElement("button");
  cp.type = "button";
  cp.className = "btn-min";
  cp.id = "btnLeiDupIaCopiar_" + g.num;
  cp.textContent = t("lei_dup_ia_copiar");
  cp.onclick = () => leiDupIaCopiar(g);
  acoes.append(cp);
  if (typeof jurIaBotao === "function") {
    try {
      acoes.append(jurIaBotao({ id: "leiDupIaGm_" + g.num, pedido: () => leiDupIaPedido(g), destino: "leiDupIaResp_" + g.num,
        busca: true, rotulo: "artigos repetidos", modulo: "LEI", depois: () => leiDupIaUsar(g.num) }));
    } catch (e) {}
  }
  const ta = document.createElement("textarea");
  ta.id = "leiDupIaResp_" + g.num;
  ta.rows = 4;
  ta.placeholder = t("lei_dup_ia_ph");
  ta.value = st.resp || "";
  ta.oninput = () => { st.resp = ta.value; };
  const ler = document.createElement("button");
  ler.type = "button";
  ler.className = "btn-min btn-min-ok";
  ler.id = "btnLeiDupIaLer_" + g.num;
  ler.textContent = t("lei_dup_ia_ler");
  ler.onclick = () => leiDupIaUsar(g.num);
  det.append(sm, aj, acoes, ta, ler);
  if (st.res) det.append(leiDupIaResEl(g, st));
  return det;
}

/* =====================================================================
 * VER O TRECHO NO TEXTO, SEM FECHAR A TELA
 *
 * Escolher qual redação de um artigo repetido fica exige olhar como ela está
 * na lei: o que vem antes, o que vem depois, se o vizinho já traz a redação
 * nova. Antes só havia o texto da própria ocorrência; para conferir era
 * preciso fechar a caixa e perder a escolha. Agora cada ocorrência tem um
 * "ver no texto" que abre, DENTRO da mesma tela, as linhas ao redor, com as
 * da ocorrência destacadas.
 * ===================================================================== */
function leiDupContextoEl(texto, cand) {
  const det = document.createElement("details");
  det.className = "lei-dup-mais lei-dup-ctx-det";
  const sm = document.createElement("summary");
  sm.textContent = t("lei_dup_ver_contexto");
  det.append(sm);
  const corpo = document.createElement("div");
  corpo.className = "lei-ctx";
  det.append(corpo);
  const encher = () => {
    if (corpo.dataset && corpo.dataset.pronto) return;
    if (corpo.dataset) corpo.dataset.pronto = "1";
    const ajuda = document.createElement("div");
    ajuda.className = "lei-pre-ctx";
    ajuda.textContent = t("lei_dup_ctx_ajuda");
    corpo.append(ajuda);
    leiContextoDeLinhas(texto, cand.linha, cand.linhaFim, 8, 8).forEach((x) => {
      const s = document.createElement("span");
      s.className = "lei-ctx-l" + (x.alvo ? " lei-ctx-alvo" : "");
      const n = document.createElement("span");
      n.className = "lei-ctx-n";
      n.textContent = String(x.n);
      s.append(n, document.createTextNode(String(x.texto).slice(0, 320) || " "));
      corpo.append(s);
    });
  };
  det.ontoggle = () => { if (det.open) encher(); };
  det.encher = encher;
  return det;
}

/* =====================================================================
 * O RELATÓRIO DO FLUXO DE ATUALIZAÇÃO
 *
 * Quando algo dá errado numa tela do fluxo (colar, limpar, repetidos,
 * conferir, comparar), a pessoa precisa mostrar O QUE ESTAVA NA TELA — o
 * que o app entendeu, o que sugeriu, o que ela escolheu — e não só "deu
 * errado". O botão "copiar relatório desta tela" junta isso, com a versão
 * do app e as últimas linhas do registro, num texto só para colar numa
 * conversa. Nada é enviado sozinho.
 * ===================================================================== */
/* (19.205.0) a hora LOCAL "AAAA-MM-DD HH:MM:SS" de um instante (ISO ou Date), e o fuso: os relatórios da lei saíam em
 * UTC ("2026-11-26T10:52:10.175Z", e o registro só com a hora em UTC, sem a data — 10:15 vinha antes de 01:55) */
function leiQuandoLocal(q) {
  const d = q instanceof Date ? q : new Date(q);
  if (isNaN(d.getTime())) return String(q || "?");
  const p2 = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()) + " " + p2(d.getHours()) + ":" + p2(d.getMinutes()) + ":" + p2(d.getSeconds());
}
function leiFusoTxt() {
  try { if (typeof diagFuso === "function") return diagFuso(); } catch (e) {}
  const m = -new Date().getTimezoneOffset(), a = Math.abs(m);
  return "UTC" + (m >= 0 ? "+" : "-") + String(Math.floor(a / 60)).padStart(2, "0") + ":" + String(a % 60).padStart(2, "0");
}
function leiRelatorioFluxo(tela, opc) {
  const p = [];
  const cortar = (s, n) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, n || 200);
  p.push("EasyAnkiCards " + (typeof VERSAO !== "undefined" ? VERSAO : "?")
    + " — relatório do fluxo da lei — " + leiQuandoLocal(new Date()) + " (" + leiFusoTxt() + ")");
  p.push("Tela: " + (tela || "?"));
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  if (l) {
    p.push("Lei aberta: " + l.nome + " (" + l.id + ") · " + leiArtigos(l.texto).length + " artigos · "
      + (l.topicos || []).length + " tópico(s) · consultada em " + (l.consultadaEm || "?")
      + " · versão: " + (l.versao || "—") + " · alterações: " + Object.keys(l.alteracoes || {}).length);
  } else p.push("Lei aberta: nenhuma");
  if ($("leiUpdFonte") && $("leiUpdFonte").value) p.push("Norma informada: " + cortar($("leiUpdFonte").value, 120));
  if ($("leiUpdTexto") && $("leiUpdTexto").value) {
    const tx = $("leiUpdTexto").value;
    p.push("Texto colado: " + tx.length + " caracteres, " + tx.split("\n").length + " linhas, "
      + leiArtigos(tx).length + " artigos reconhecidos · começa com: " + cortar(tx, 140));
  }
  if (leiPreCtx) {
    const c = leiPreCtx;
    p.push("— Revisão da colagem (" + c.modo + "): " + c.pre.mudancas.length + " mudança(s) sugerida(s)");
    {
      const tx = String(c.texto || "");
      p.push("  texto colado: " + tx.length + " caracteres · " + tx.split("\n").length + " linhas · " + leiArtigos(tx).length + " artigos antes da limpeza · começa com: " + cortar(tx, 120));
    }
    /* (v19.24.0) PRIMEIRO, O QUE PRECISA DE ATENÇÃO: as conferências do texto como ficaria e os grupos que apagam ou
     * mudam a estrutura — o resto (a lista técnica) vem depois */
    try {
      const resR = leiAplicarPreprocesso(c.texto, c.pre.mudancas, c.decisoes);
      /* (v19.132.0) a mesma leitura da tela: com as escolhas dos números com letra */
      const lidaR = leiLerLei(resR.texto, { recusados: c.ajRec });
      const artsR = lidaR.artigos;
      const comoR = leiComoConferencias(c, resR, artsR);
      p.push("  PONTOS PARA CONFERIR (" + comoR.conferir.length + "):" + (comoR.conferir.length ? "" : " nenhum"));
      comoR.conferir.forEach((q) => p.push("    " + (q.gravidade === "grave" ? "✖ GRAVE" : q.gravidade === "aviso" ? "⚠ AVISO" : "· leve") + " — " + leiComoTexto(q)));
      p.push("  COMO VAI FICAR: " + artsR.length + " artigos (" + comoR.primeiro + " a " + comoR.ultimo + ") · " + comoR.anexos.length + " anexo(s)"
        + Object.keys(comoR.divisoes).map((k) => " · " + k + " " + comoR.divisoes[k]).join(""));
      /* (v19.24.0) MAIS DO QUE A TELA MOSTRA, para relatar erro com precisão: os maiores artigos (um artigo que engoliu
       * tabela aparece aqui), os anexos como vão ficar, linhas de letras espaçadas e a numeração escrita por extenso */
      const maiores = artsR.map((a) => ({ num: a.num, n: String(a.texto || "").length })).sort((x, y) => y.n - x.n).slice(0, 3);
      if (maiores.length) p.push("  maiores artigos: " + maiores.map((a) => "Art. " + a.num + " " + a.n + " car.").join(" · "));
      if (comoR.anexos.length) p.push("  anexos como vão ficar: " + comoR.anexos.map((a) => (a.rom || "?") + (a.revogado ? " (revogado)" : "") + " " + a.n + " car.").join(" · "));
      const esp = resR.texto.split("\n").map((x, i) => ({ x, i })).filter((o) => /^\s*(?:\S ){6,}\S\s*$/.test(o.x)).slice(0, 3);
      if (esp.length) p.push("  exemplos de letras espaçadas: " + esp.map((o) => "«" + cortar(o.x, 60) + "»").join(" · "));
      if (artsR.length >= LEI_NUMERACAO_MIN_ARTIGOS && !c.semNumeracao && !leiEhAlteradora(c.texto)) {
        const numR = leiNumeracao(artsR);
        leiNumeracaoLinhas(numR.problemas).slice(0, 12).forEach((q) => p.push("    numeração [" + q.gravidade + "]: " + q.texto));
        if (numR.problemas.length > 12) p.push("    …e mais " + (numR.problemas.length - 12) + " ponto(s) de numeração");
      }
      /* (v19.132.0) os números com letra no texto: como o app leu cada um e o que a pessoa trocou */
      const sufR = (lidaR.ajustes || []).filter((a) => a.tipo === "sufixo");
      const sufCertos = sufR.filter((a) => a.semDuvida);
      const sufDuv = sufR.filter((a) => !a.semDuvida);
      if (sufCertos.length) p.push("  números com traço antes do texto, lidos sem dúvida: " + sufCertos.length + " (ex.: linha " + sufCertos[0].linha + " · " + cortar(sufCertos[0].antes, 60) + ")");
      if (sufDuv.length) {
        p.push("  números com letra — para conferir (" + sufDuv.length + "):");
        sufDuv.slice(0, 30).forEach((a) => {
          const lidoCom = a.manteve ? !a.recusado : !!a.recusado;
          p.push("    linha " + a.linha + " · Art. " + a.de + " → lido como Art. " + (lidoCom ? a.de : a.para)
            + (a.recusado ? " (trocado por você)" : "") + " · " + cortar(a.antes, 90));
        });
        if (sufDuv.length > 30) p.push("    …e mais " + (sufDuv.length - 30));
      }
    } catch (e) { p.push("  (conferência indisponível: " + (e && e.message) + ")"); }
    /* (19.107.0) a janela do texto de cada sugestão, com as mesmas marcas da tela */
    p.push("  janelas do texto: [-sai-] [+entra+] [^junta à linha de cima^] {trecho de outra lei} [#vira anexo à parte#] · ▸ = linha afetada");
    const janela = (itens) => { try { leiPreJanelaTexto(c, itens).forEach((x) => p.push(x)); } catch (e) { p.push("        (janela indisponível: " + (e && e.message) + ")"); } };
    LEI_PRE_GRUPOS.slice().sort((a, b) => (leiPreGravidade(a) === "segura") - (leiPreGravidade(b) === "segura")).forEach((g) => {
      const it = c.pre.mudancas.filter((m) => m.grupo === g);
      if (!it.length) return;
      const gv = leiPreGravidade(g);
      p.push("  · " + (gv === "apaga" ? "[APAGA LINHAS] " : gv === "estrutura" ? "[MUDA A ESTRUTURA] " : "[limpeza segura] ") + g + ": " + it.length + " (aceitas " + it.filter((m) => leiPreAceita(c, m)).length + ")");
      if (g === "anexo") {
        /* todos os anexos, com a escolha de cada um (a tela pede uma decisão por anexo); a janela dos 6 primeiros */
        it.slice(0, 40).forEach((m, q) => {
          p.push("      " + m.titulo + " · linhas " + m.linhas[0] + "-" + m.linhas[1] + " · " + m.tamanho + " car."
            + (m.revogado ? " · revogado" : "") + " · escolha: " + (c.decisoes[m.id] || "—"));
          if (q < 6) janela([m]);
        });
        if (it.length > 40) p.push("      …e mais " + (it.length - 40));
        return;
      }
      if (g === "remissao") {
        /* as listas como a tela as mostra: um cartão por lista, com o artigo como vai ficar */
        leiPreCadeias(it).slice(0, 20).forEach((k, q) => {
          p.push("      " + (k.length > 1 ? "lista " : "") + "linha(s) " + k.map((m) => m.linhas[0]).join(",")
            + " [" + k.map((m) => m.motivo).join(",") + "] aceitas " + k.filter((m) => leiPreAceita(c, m)).length + "/" + k.length
            + "  =>  " + leiPreCadeiaResultado(c, k).map((x) => cortar(x, 160)).join("  ||  "));
          if (q < 6) janela(k);
        });
        return;
      }
      it.slice(0, 6).forEach((m) => {
        p.push("      " + m.id + " linha(s) " + (m.linhas || []).slice(0, 4).join(",")
          + " · " + cortar(m.antes, 110) + (m.depois ? "  =>  " + cortar(m.depois, 110) : "") + " · escolha: " + (leiPreAceita(c, m) ? "aceita" : "recusada"));
        janela([m]);
      });
      if (it.length > 6) p.push("      …e mais " + (it.length - 6));
    });
    /* o que a pessoa RECUSOU: é aí que mora a divergência entre o que o app sugeriu e o que ela viu */
    const recusadas = c.pre.mudancas.filter((m) => m.grupo !== "anexo" && !leiPreAceita(c, m));
    p.push("  recusadas por você: " + (recusadas.length ? recusadas.length : "nenhuma"));
    recusadas.slice(0, 30).forEach((m) => p.push("      " + m.grupo + " linha(s) " + (m.linhas || []).slice(0, 4).join(",") + " · " + cortar(m.antes, 120)));
    if (recusadas.length > 30) p.push("      …e mais " + (recusadas.length - 30));
    if (typeof leiCorrRelatorio === "function") leiCorrRelatorio(c).forEach((x) => p.push(x));
    if ((c.pre.identificadores || []).length) {
      p.push("  · identificadores revogados mantidos (informativo, sem decisão — nunca são removidos): " + c.pre.identificadores.length);
    }
  }
  if (leiDupCtx) {
    const c = leiDupCtx;
    p.push("— Artigos repetidos (" + c.modo + "): " + c.grupos.length + " grupo(s)");
    c.grupos.slice(0, 40).forEach((g) => {
      const d = c.decisoes[g.num];
      p.push("  · " + g.rotulo + " ×" + g.candidatos.length + " [" + g.confianca + "/" + g.motivo + "] escolha: "
        + (d ? (d.manter === "todas" ? "manter todas" : "linha " + ((g.candidatos.filter((x) => x.indice === d.manter)[0] || {}).linha)) : "—")
        + (d && d.ia ? " (✦ IA)" : "")
        + ((c.ia && c.ia[g.num] && c.ia[g.num].res) ? " · IA leu: " + (c.ia[g.num].res.escolha || c.ia[g.num].res.erro || "—")
          + ", evidência " + (c.ia[g.num].res.evidOk ? "confere" : "não confere") : ""));
      g.candidatos.forEach((x) => p.push("      linha " + x.linha + "-" + x.linhaFim + " (" + (x.sinais.tipo || "sem indício") + "): " + cortar(x.texto, 160)));
    });
  }
  /* (19.288.0) O LADO A LADO: o que a tela mostra (contagens), as escolhas por linha e as linhas diferentes, com
   * a escolha de cada uma — para relatar "o app apontou diferença onde não há" ou "a linha juntada ficou errada" */
  if (leiLadoCtx && $("dlgLeiLado") && $("dlgLeiLado").open) {
    try { leiRelatorioLado(leiLadoCtx).forEach((x) => p.push(x)); } catch (e) { p.push("— Lado a lado: (indisponível: " + (e && e.message) + ")"); }
  }
  if (leiCobCtx) {
    p.push("— Conferência da versão nova: " + leiCobCtx.g.avisos.map((a) => a.k).join(", ")
      + " · escolha: " + (leiCobCtx.escolha || "—"));
  }
  if (leiUpdComparo) {
    const it = leiUpdComparo;
    p.push("— Comparação: " + it.length + " itens · aceitos " + it.filter((x) => x.aceito).length
      + " · recusados " + it.filter((x) => x.recusado).length + " · modo dos ausentes: " + leiUpdModoAusentes);
    it.slice(0, 40).forEach((x) => p.push("  · art. " + x.numCru + " " + x.tipo
      + ((x.alertas || []).length ? " [" + x.alertas.map((a) => a.k).join(",") + "]" : "")));
  }
  if (leiJaCtx) p.push("— Lei já existente: " + leiJaCtx.igual.nome + " · escolha: " + (leiJaCtx.escolha || "—"));
  if (leiMapaCtx && /mapa/i.test(tela || "")) {
    /* O QUE O MAPA VIU, para quem relata: os números, cada item com o trecho do texto ao redor
     * (o que a pessoa veria em "ver no texto") e a árvore de divisões. */
    const lm = leiDe(leiMapaCtx.id);
    const dg = leiMapaCtx.dg;
    if (lm) {
      const r = dg.resumo;
      p.push("— Mapa e conferência de " + lm.nome + " (" + lm.id + "): " + r.artigos + " artigos · " + r.divisoes + " divisões ("
        + Object.keys(r.porTipo).map((k) => k + " " + r.porTipo[k]).join(", ") + ") · numeração de " + r.de + " a " + r.ate
        + (r.atos || []).map((a) => " · " + leiRotuloAto(a.rotulo) + " " + a.de + " a " + a.ate).join(""));
      const porTipo = {};
      dg.itens.forEach((x) => { porTipo[x.tipo] = (porTipo[x.tipo] || 0) + 1; });
      p.push("  a conferir: " + dg.itens.length + " (graves: " + r.graves + ")"
        + (dg.itens.length ? " — " + Object.keys(porTipo).map((k) => k + " " + porTipo[k]).join(", ") : ""));
      const linhas = String(lm.texto || "").split("\n");
      dg.itens.slice(0, 30).forEach((x) => {
        p.push("  · [" + x.tipo + "/" + x.gravidade + "] linha " + x.linha + (x.numCru ? " · art. " + x.numCru : "") + " — " + cortar(leiMapaFrase(x), 220));
        for (let k = Math.max(1, x.linha - 1); k <= Math.min(linhas.length, (x.linhaFim || x.linha) + 2); k++) {
          p.push("      " + (k >= x.linha && k <= (x.linhaFim || x.linha) ? ">" : " ") + String(k).padStart(5) + "| " + cortar(linhas[k - 1], 130));
        }
      });
      if (dg.itens.length > 30) p.push("  …e mais " + (dg.itens.length - 30) + " item(ns)");
      if (dg.numeracaoInfo && dg.numeracaoInfo.length) {
        p.push("  numeração (só informação; lei que altera outra): " + dg.numeracaoInfo.length + " — "
          + dg.numeracaoInfo.map((x) => x.tipo + " art. " + x.numCru + " linha " + x.linha).join(" · "));
      }
      /* (19.162.0) as correções à mão guardadas na lei */
      if (typeof leiCorrMapaTexto === "function") leiCorrMapaTexto(lm).forEach((x) => p.push("  " + x));
      const ajs = dg.ajustes || [];
      if (ajs.length) {
        const pt = {};
        ajs.forEach((x) => { pt[x.tipo] = (pt[x.tipo] || 0) + 1; });
        p.push("  ajustes do leitor: " + ajs.length + " (recusados: " + ajs.filter((x) => x.recusado).length + ") — "
          + Object.keys(pt).map((k) => k + " " + pt[k]).join(", "));
        ajs.slice(0, 20).forEach((x) => p.push("  · [" + x.tipo + (x.recusado ? "/original mantido" : "") + "] linha " + x.linha + " — " + cortar(x.antes, 150)));
        if (ajs.length > 20) p.push("  …e mais " + (ajs.length - 20) + " ajuste(s)");
      }
      p.push("  árvore de divisões:");
      let feitas = 0;
      const anda = (no, fundo) => {
        if (feitas >= 140) return;
        feitas++;
        p.push("    " + "  ".repeat(fundo) + no.rotulo + " · " + leiMapaArtsTxt(no, dg.estrutura.artigos)
          + (no.nota ? " [nota: " + cortar(no.nota, 60) + "]" : ""));
        no.filhos.forEach((f) => anda(f, fundo + 1));
      };
      dg.estrutura.raiz.forEach((no) => anda(no, 0));
      if (feitas >= 140) p.push("    …(árvore cortada em 140 linhas)");
    }
  }
  /* (v18.66.0) com um fluxo em andamento, vai o registro DELE inteiro (resumo por etapa + linha do tempo);
   * as 60 últimas linhas do registro geral cortavam o começo do fluxo */
  if (opc && opc.semRegistro) return p.join("\n");
  if (leiFluxo && leiFluxo.situacao === "em andamento") {
    p.push("— " + t("lei_fx_rel_titulo"));
    leiFluxoTexto(leiFluxo).split("\n").forEach((x) => p.push("  " + x));
    return p.join("\n");
  }
  p.push("— Registro (últimas 60 linhas)");
  leiLog.slice(-60).forEach((x) => p.push("  " + leiQuandoLocal(x.q) + " [" + x.t + "] " + x.o + (x.d ? " — " + x.d : "")));
  return p.join("\n");
}

/* =====================================================================
 * (19.238.0) O RELATÓRIO DE UM PONTO SÓ
 * O "📋 relatório" do mapa leva a lei inteira: os 25 pontos a conferir com o trecho de cada um, 75 ajustes, a árvore de
 * 140 linhas e o registro. Para relatar UM erro (o "LUIZ INÁCIO LULA DA SILVA" dentro do art. 544) isso é ruído. Aqui vai
 * só o ponto: a lei, o que o app viu, o trecho com 8 linhas de cada lado, os ajustes do leitor por perto e as correções
 * à mão do mesmo artigo.
 * ===================================================================== */
function leiRelatorioPonto(l, it) {
  const p = [];
  const cortar = (s, n) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, n || 200);
  p.push("EasyAnkiCards " + (typeof VERSAO !== "undefined" ? VERSAO : "?")
    + " — relatório de um ponto da lei — " + leiQuandoLocal(new Date()) + " (" + leiFusoTxt() + ")");
  if (!l || !it) return p.concat(["(nada a relatar)"]).join("\n");
  let nArts = 0;
  try { nArts = leiArtigos(l.texto).length; } catch (e) { nArts = 0; }
  p.push("Lei: " + l.nome + " (" + l.id + ") · " + nArts + " artigos · consultada em " + (l.consultadaEm || "?")
    + " · versão: " + (l.versao || "—"));
  p.push("Ponto: [" + it.tipo + "/" + (it.gravidade || "leve") + "] linha " + it.linha + (it.numCru ? " · art. " + it.numCru : "")
    + " — " + cortar(leiMapaFrase(it), 300));
  const linhas = String(l.texto || "").split("\n");
  const fim = it.linhaFim || it.linha;
  const de = Math.max(1, it.linha - 8), ate = Math.min(linhas.length, fim + 8);
  p.push("Trecho (linhas " + de + " a " + ate + "; > = linha do ponto):");
  for (let k = de; k <= ate; k++) {
    p.push("  " + (k >= it.linha && k <= fim ? ">" : " ") + String(k).padStart(6) + "| " + cortar(linhas[k - 1], 200));
  }
  if (ate === linhas.length) p.push("  (fim do texto guardado)");
  try {
    const dg = leiMapaCtx && leiMapaCtx.id === l.id ? leiMapaCtx.dg : leiDiagnosticarLei(l.texto, leiOpcDaLei(l));
    const perto = (dg.ajustes || []).filter((a) => Math.abs((a.linha || 0) - it.linha) <= 30);
    if (perto.length) {
      p.push("Ajustes do leitor a até 30 linhas: " + perto.length);
      perto.slice(0, 12).forEach((a) => p.push("  · [" + a.tipo + (a.recusado ? "/original mantido" : "") + "] linha " + a.linha + " — " + cortar(a.antes, 150)));
    }
    const outros = (dg.itens || []).filter((x) => x !== it && x.tipo === it.tipo).length;
    if (outros) p.push("Outros pontos do mesmo tipo nesta lei: " + outros + " (não vão neste relatório)");
  } catch (e) {}
  try {
    if (typeof leiCorrMapaTexto === "function") {
      const cs = leiCorrMapaTexto(l).filter((x) => it.numCru && new RegExp("\\b(?:art\\.?|Art\\.?)\\s*" + String(it.numCru).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b").test(x));
      if (cs.length) { p.push("Correções à mão neste artigo:"); cs.forEach((x) => p.push("  " + x)); }
    }
  } catch (e) {}
  return p.join("\n");
}
/* (19.238.0) O RELATÓRIO DAS ÚLTIMAS 24 HORAS: só o registro da lei desse período (no horário local), inteiro — sem a
 * tela, a árvore nem o corte das 60 últimas linhas (que, num dia cheio, perdia a manhã). */
function leiRelatorio24h(agora) {
  const fim = agora instanceof Date ? agora : new Date(agora || Date.now());
  const ini = new Date(fim.getTime() - 24 * 3600 * 1000);
  const p = [];
  p.push("EasyAnkiCards " + (typeof VERSAO !== "undefined" ? VERSAO : "?")
    + " — relatório das últimas 24 horas — " + leiQuandoLocal(fim) + " (" + leiFusoTxt() + ")");
  p.push("Período: " + leiQuandoLocal(ini) + " a " + leiQuandoLocal(fim) + " (horário local)");
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  p.push("Lei aberta: " + (l ? l.nome + " (" + l.id + ")" : "nenhuma"));
  const linhas = (leiLog || []).filter((x) => { const q = Date.parse(x && x.q); return q && q >= ini.getTime() && q <= fim.getTime() + 60000; });
  const erros = linhas.filter((x) => /erro|falh/i.test(String(x.t) + " " + String(x.o)));
  p.push("— Registro: " + linhas.length + " linha(s)" + (erros.length ? " · " + erros.length + " com erro/falha" : ""));
  if (!linhas.length) p.push("  (nada registrado nas últimas 24 horas)");
  linhas.forEach((x) => p.push("  " + leiQuandoLocal(x.q) + " [" + x.t + "] " + x.o + (x.d ? " — " + x.d : "")
    + (x.lei && (!l || x.lei !== l.nome) ? " · lei: " + x.lei : "")));
  if (leiLog.length >= LEI_LOG_MAX && linhas.length === leiLog.length) p.push("  (o registro guarda as últimas " + LEI_LOG_MAX + " linhas: o começo do período pode ter saído)");
  return p.join("\n");
}
function leiRelatorio24hCopiar() {
  const txt = leiRelatorio24h();
  try { leiReg("relatorio", "relatório das últimas 24 horas pedido", ""); } catch (e) {}
  leiCopiarOuMostrar(txt);
  return txt;
}
function leiRelatorioPontoCopiar(l, it) {
  const txt = leiRelatorioPonto(l, it);
  try { leiReg("relatorio", "relatório de um ponto pedido", (l && l.nome || "") + " · " + (it && it.tipo) + " · linha " + (it && it.linha)); } catch (e) {}
  leiCopiarOuMostrar(txt);
  return txt;
}
/* copia; sem área de transferência, abre no visor do registro */
function leiCopiarOuMostrar(txt) {
  const ok = () => { try { toast("lei_rel_copiado"); } catch (e) {} };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(ok, () => leiRelatorioMostrar(txt));
      return true;
    }
  } catch (e) {}
  leiRelatorioMostrar(txt);
  return false;
}

function leiRelatorioCopiar(tela) {
  const txt = leiRelatorioFluxo(tela);
  try { leiReg("relatorio", "relatório do fluxo pedido", tela || ""); } catch (e) {}
  const ok = () => { try { toast("lei_rel_copiado"); } catch (e) {} };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(ok, () => leiRelatorioMostrar(txt));
      return txt;
    }
  } catch (e) {}
  leiRelatorioMostrar(txt);
  return txt;
}

/* sem área de transferência (navegador recusou), o relatório abre no visor do registro para copiar à mão */
function leiRelatorioMostrar(txt) {
  if ($("leiLogTexto")) $("leiLogTexto").value = txt;
  abrirModal("dlgLeiLog");
}

/* =====================================================================
 * O REGISTRO DA INCLUSÃO DE UMA LEI (v18.66.0)
 *
 * Incluir o CTM de Caruaru é um fluxo longo: abrir o arquivo, separar 654
 * artigos, limpar o rodapé de 296 páginas, escolher entre 160 redações
 * repetidas, criar a lei e depois aplicar três leis que a alteram, cada
 * uma com dezenas de artigos. O registro geral guarda 300 linhas de tudo
 * e cortava cada detalhe em 240 caracteres; o relatório da tela levava só
 * as 60 últimas — o começo do fluxo já tinha sumido quando algo dava
 * errado no fim. Aqui, cada fluxo (criar uma lei / atualizar uma lei) tem
 * o SEU registro:
 *  · um RESUMO por etapa (entrada, separação, limpeza, repetidos, lei
 *    criada, cada lei que altera: o que o app entendeu, o que sugeriu, o
 *    que a pessoa escolheu), em ordem;
 *  · a LINHA DO TEMPO inteira do fluxo (toda linha do registro da lei
 *    enquanto ele durar, com o detalhe sem corte curto);
 *  · consultável e copiável a qualquer momento, pelo "📋 registro" de cada
 *    tela do fluxo; os últimos 5 fluxos ficam guardados.
 * ===================================================================== */
const LEI_FLUXO_CHAVE = "eac_lei_fluxos";
const LEI_FLUXO_MAX = 5;
const LEI_FLUXO_LINHAS = 2000;
let leiFluxo = null;

function leiFluxosLer() {
  try { const v = JSON.parse(localStorage.getItem(LEI_FLUXO_CHAVE) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; }
}
function leiFluxoSalvar() {
  if (!leiFluxo) return;
  const todos = leiFluxosLer().filter((f) => f.id !== leiFluxo.id);
  todos.push(leiFluxo);
  while (todos.length > LEI_FLUXO_MAX) todos.shift();
  /* o localStorage é pouco: se não couber, os fluxos ANTIGOS perdem a linha do tempo primeiro (o resumo fica) */
  for (let k = 0; k < todos.length; k++) {
    try { localStorage.setItem(LEI_FLUXO_CHAVE, JSON.stringify(todos)); return; } catch (e) {
      if (todos[k] === leiFluxo) leiFluxo.linhas = leiFluxo.linhas.slice(-300); else todos[k].linhas = [];
    }
  }
}
/* começa (ou continua) o fluxo: mesma lei e mesmo tipo nas últimas 6 horas = o mesmo fluxo; a criação de uma lei
 * continua no fluxo de atualização dela (o fluxo único: criar e aplicar as leis que a alteram) */
function leiFluxoGarantir(tipo, l, novo) {
  const agora = Date.now();
  const recente = (f) => f && agora - Date.parse(f.tocado || f.inicio) < 6 * 3600 * 1000;
  const mesmaLei = l ? (!leiFluxo || !leiFluxo.leiId || leiFluxo.leiId === l.id) : !(leiFluxo && leiFluxo.leiId);
  if (!novo && leiFluxo && recente(leiFluxo) && leiFluxo.situacao === "em andamento"
      && (leiFluxo.tipo === tipo ? mesmaLei : (tipo === "atualizar" && l && leiFluxo.leiId === l.id))) {
    if (l && !leiFluxo.leiId) { leiFluxo.leiId = l.id; leiFluxo.lei = l.nome; }
    return leiFluxo;
  }
  /* o fluxo anterior que já tinha criado ou atualizado a lei terminou; o que parou antes disso, foi interrompido */
  if (leiFluxo && leiFluxo.situacao === "em andamento") {
    leiFluxo.situacao = leiFluxo.etapas.some((e) => e.etapa === "lei" || e.etapa === "aplicada") ? "concluído" : "interrompido";
    leiFluxoSalvar();
  }
  const ini = new Date().toISOString();
  leiFluxo = { id: "fx" + agora.toString(36) + Math.random().toString(36).slice(2, 6), tipo, inicio: ini, tocado: ini, situacao: "em andamento",
    leiId: (l && l.id) || "", lei: (l && l.nome) || "", etapas: [], linhas: [] };
  leiFluxoSalvar();
  return leiFluxo;
}
/* uma etapa do resumo: o que se resolveu nela, numa linha, e o detalhe */
function leiFluxoEtapa(etapa, resumo, detalhe) {
  if (!leiFluxo) return null;
  const e = { q: new Date().toISOString(), etapa, resumo: String(resumo || ""), detalhe: (detalhe || []).map(String).slice(0, 400) };
  leiFluxo.etapas.push(e);
  leiFluxo.tocado = e.q;
  leiFluxoSalvar();
  return e;
}
/* cada linha do registro da lei entra também no fluxo ativo (leiReg chama) */
function leiFluxoLinha(tipo, oque, detalhe) {
  if (!leiFluxo || leiFluxo.situacao !== "em andamento") return;
  leiFluxo.linhas.push({ q: new Date().toISOString(), t: String(tipo || ""), o: String(oque || ""), d: String(detalhe == null ? "" : detalhe).slice(0, 2000) });
  while (leiFluxo.linhas.length > LEI_FLUXO_LINHAS) leiFluxo.linhas.shift();
  leiFluxo.tocado = new Date().toISOString();
  if (tipo === "erro") leiFluxo.etapas.push({ q: leiFluxo.tocado, etapa: "erro", resumo: oque + (detalhe ? " — " + String(detalhe).slice(0, 300) : ""), detalhe: [] });
  leiFluxoSalvar();
}
function leiFluxoFim(situacao) {
  if (!leiFluxo) return;
  leiFluxo.situacao = situacao || "concluído";
  leiFluxo.tocado = new Date().toISOString();
  leiFluxoSalvar();
}

/* o texto do registro: cabeçalho, resumo por etapa, (detalhes), linha do tempo, (a tela agora) */
/* a situação guardada em português ("em andamento"…) é o código; na tela, traduzida */
function leiFluxoSit(s) { return t({ "em andamento": "lei_fx_sit_and", "concluído": "lei_fx_sit_ok", "interrompido": "lei_fx_sit_int" }[s] || "lei_fx_sit_and"); }
/* "17/10 11:32:15", na hora local */
function leiFluxoHora(iso) { const d = new Date(iso); return isNaN(d) ? "?" : String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + " " + d.toTimeString().slice(0, 8); }
function leiFluxoTexto(f, opc) {
  const o = opc || {};
  if (!f) return t("lei_fx_nenhum");
  const h = leiFluxoHora;
  const p = [];
  p.push(t("lei_fx_cab", { v: typeof VERSAO !== "undefined" ? VERSAO : "?" }));
  p.push(t("lei_fx_tipo_" + (f.tipo === "atualizar" ? "atualizar" : "criar")) + " · " + t("lei_fx_inicio") + " " + h(f.inicio) + " · " + t("lei_fx_situacao") + " " + leiFluxoSit(f.situacao));
  p.push(t("lei_fx_lei") + " " + (f.lei || t("lei_fx_lei_ainda")) + (f.leiId ? " (" + f.leiId + ")" : ""));
  p.push("");
  p.push(t("lei_fx_resumo"));
  if (!f.etapas.length) p.push("  " + t("lei_fx_sem_etapa"));
  f.etapas.forEach((e, i) => p.push("  " + (i + 1) + ". [" + h(e.q).slice(6) + "] " + t("lei_fx_e_" + e.etapa) + " — " + e.resumo));
  if (o.soResumo) return p.join("\n");
  const comDet = f.etapas.filter((e) => e.detalhe && e.detalhe.length);
  if (comDet.length) {
    p.push("");
    p.push(t("lei_fx_detalhes"));
    f.etapas.forEach((e, i) => {
      if (!e.detalhe || !e.detalhe.length) return;
      p.push("  " + (i + 1) + ". " + t("lei_fx_e_" + e.etapa) + ":");
      e.detalhe.forEach((d) => p.push("      " + d));
    });
  }
  p.push("");
  p.push(t("lei_fx_tempo", { n: f.linhas.length }));
  f.linhas.forEach((x) => p.push("  " + h(x.q).slice(6) + " [" + x.t + "] " + x.o + (x.d ? " — " + x.d : "")));
  if (o.tela) {
    p.push("");
    p.push(t("lei_fx_tela", { s: o.tela }));
    try { leiRelatorioFluxo(o.tela, { semRegistro: true }).split("\n").slice(1).forEach((x) => p.push("  " + x)); } catch (e) {}
  }
  return p.join("\n");
}

/* a janela do registro: o fluxo atual (ou um dos anteriores), para ler e copiar */
let leiFluxoTela = "";
let leiFluxoVer = "";
function leiFluxoAbrir(tela) {
  leiFluxoTela = tela || "";
  const todos = leiFluxosLer();
  leiFluxoVer = leiFluxo ? leiFluxo.id : (todos.length ? todos[todos.length - 1].id : "");
  const sel = $("leiFxSel");
  if (sel) {
    sel.innerHTML = "";
    todos.slice().reverse().forEach((f) => {
      const op = document.createElement("option");
      op.value = f.id;
      op.textContent = (f.lei || t("lei_fx_lei_ainda")) + " · " + t("lei_fx_tipo_" + (f.tipo === "atualizar" ? "atualizar" : "criar")) + " · " + leiFluxoHora(f.inicio).slice(0, 11) + " · " + leiFluxoSit(f.situacao);
      sel.append(op);
    });
    sel.value = leiFluxoVer;
  }
  leiFluxoPintar();
  abrirModal("dlgLeiFluxoReg");
  try { leiReg("relatorio", "registro do fluxo aberto", tela || ""); } catch (e) {}
  return true;
}
function leiFluxoEscolhido() {
  const id = leiFluxoVer;
  if (leiFluxo && leiFluxo.id === id) return leiFluxo;
  return leiFluxosLer().find((f) => f.id === id) || null;
}
function leiFluxoPintar() {
  const f = leiFluxoEscolhido();
  const atual = !!(f && leiFluxo && f.id === leiFluxo.id);
  if ($("leiFxTexto")) $("leiFxTexto").value = leiFluxoTexto(f, { tela: atual ? leiFluxoTela : "" });
  if ($("leiFxInfo")) $("leiFxInfo").textContent = f ? t("lei_fx_info", { e: f.etapas.length, n: f.linhas.length }) : "";
}
function leiFluxoCopiar(soResumo) {
  const txt = leiFluxoTexto(leiFluxoEscolhido(), { soResumo, tela: soResumo ? "" : leiFluxoTela });
  const ok = () => { try { toast("lei_rel_copiado"); } catch (e) {} };
  try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(txt).then(ok, () => {}); } } catch (e) {}
  try { leiReg("relatorio", soResumo ? "registro do fluxo copiado (resumo)" : "registro do fluxo copiado", String(txt.length) + " caracteres"); } catch (e) {}
  return txt;
}

/* =====================================================================
 * A FILA DAS LEIS QUE ALTERAM, NA TELA (v18.67.0)
 *
 * Na criação: "Leis que alteram esta (opcional)" — adicionar arquivos
 * (.docx/.htm, vários de uma vez) ou colar o texto. Criada a lei, a fila
 * vai com ela e começa sozinha: a tela de atualizar abre no modo "lei que
 * altera", já com a primeira, e uma faixa diz "alteração 1 de 3 · depois:
 * …", com "pular esta" e "parar e continuar depois". Aplicada uma, vem a
 * próxima. Depois (ou numa lei que já existe): a mesma caixa mostra o que
 * espera na fila, deixa acrescentar e "aplicar agora". Tudo no registro.
 * ===================================================================== */
let leiAltFilaNova = [];
let leiAltFilaCtx = null;
let leiAltFilaAbrindo = false;

function leiAltFilaLista() {
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  return l ? (Array.isArray(l.altPendentes) ? l.altPendentes : []) : leiAltFilaNova;
}
function leiAltFilaGravar(lista) {
  const ord = leiFilaOrdenar(lista);
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  if (l) leiGuardar({ id: l.id, altPendentes: ord }); else leiAltFilaNova = ord;
  leiAltFilaPintar();
  return ord;
}
function leiAltFilaAdicionar(texto, origem) {
  const tx = String(texto || "").trim();
  if (!tx) return null;
  const item = leiFilaItem(tx, origem);
  leiAltFilaGravar(leiFilaJuntar(leiAltFilaLista(), item));
  try {
    if (!leiFluxo || leiFluxo.situacao !== "em andamento") leiFluxoGarantir(leiIdAtual ? "atualizar" : "criar", leiIdAtual ? leiDe(leiIdAtual) : null);
    leiFluxoEtapa("fila", t("lei_fx_r_fila_add", { n: item.nome, d: item.dataLei || "?", c: item.chars, o: item.origem || t("lei_fx_colado") }),
      item.alteradora ? [] : [t("lei_fx_d_nao_alteradora")]);
  } catch (e) {}
  if (!item.alteradora) toastMsg(t("lei_altfila_nao_alt", { n: item.nome }), 9000);
  return item;
}
async function leiAltFilaArquivos(files) {
  let n = 0;
  for (const f of Array.from(files || [])) {
    const lido = await leiLerArquivoLei(f);
    if (lido && leiAltFilaAdicionar(lido.r.texto, f.name)) n++;
  }
  if (n) toastMsg(t("lei_altfila_add_ok", { n }), 5000);
  return n;
}
function leiAltFilaRemover(id) {
  const it = leiAltFilaLista().find((x) => x.id === id);
  leiAltFilaGravar(leiAltFilaLista().filter((x) => x.id !== id));
  try { if (it) leiFluxoEtapa("fila", t("lei_fx_r_fila_tirou", { n: it.nome }), []); } catch (e) {}
}

function leiAltFilaPintar() {
  const cx = $("leiAltFilaBox");
  if (!cx) return;
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  const lista = leiAltFilaLista();
  const criando = !l && leiModo === "editar";
  cx.hidden = !(criando || lista.length);
  if (cx.hidden) return;
  $("leiAltFilaTit").textContent = criando
    ? t(lista.length ? "lei_altfila_tit_criar_n" : "lei_altfila_tit_criar", { n: lista.length })
    : t("lei_altfila_tit_lei", { n: lista.length });
  $("btnLeiAltFilaComecar").hidden = !l || !lista.length;
  $("btnLeiAltFilaComecar").textContent = t("lei_altfila_comecar", { n: lista.length });
  const ul = $("leiAltFilaLista");
  ul.innerHTML = "";
  lista.forEach((x, i) => {
    const li = document.createElement("div");
    li.className = "lei-altfila-item" + (x.alteradora ? "" : " suspeita");
    li.id = "leiAltFilaItem_" + i;
    const nome = document.createElement("span");
    nome.textContent = (i + 1) + ". " + x.nome + " · " + (x.dataLei ? x.dataLei.split("-").reverse().join("/") : t("lei_altfila_sem_data"))
      + " · " + t("lei_altfila_chars", { c: Math.round(x.chars / 1000) }) + (x.alteradora ? "" : " · " + t("lei_altfila_suspeita"));
    nome.title = x.origem || "";
    const bx = document.createElement("button");
    bx.type = "button";
    bx.className = "btn-min";
    bx.id = "btnLeiAltFilaTirar_" + i;
    bx.textContent = "✕";
    bx.title = t("lei_altfila_tirar");
    bx.setAttribute("aria-label", t("lei_altfila_tirar") + " " + x.nome);
    bx.onclick = () => leiAltFilaRemover(x.id);
    li.append(nome, bx);
    ul.append(li);
  });
}

/* começa (ou continua) a aplicar a fila na lei aberta */
function leiAltFilaComecar() {
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  if (!l || !leiAltFilaLista().length) return false;
  leiAltFilaCtx = { leiId: l.id, pulados: new Set(), atual: "", feitas: 0, total: leiAltFilaLista().length };
  try {
    leiFluxoGarantir("atualizar", l);
    leiFluxoEtapa("fila", t("lei_fx_r_fila_comecou", { n: leiAltFilaLista().length, l: leiAltFilaLista().map((x) => x.nome).join(", ") }), []);
  } catch (e) {}
  return leiAltFilaProxima();
}
/* abre a tela de atualizar com a próxima da fila (a que não foi pulada), ou encerra */
function leiAltFilaProxima() {
  const c = leiAltFilaCtx;
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  if (!c || !l || l.id !== c.leiId) { leiAltFilaCtx = null; return false; }
  const lista = leiAltFilaLista();
  const resto = lista.filter((x) => !c.pulados.has(x.id));
  if (!resto.length) {
    leiAltFilaCtx = null;
    if ($("dlgLeiAtualizar") && $("dlgLeiAtualizar").open) $("dlgLeiAtualizar").close();
    try { leiFluxoEtapa("fila", t("lei_fx_r_fila_fim", { a: c.feitas, p: lista.length }), []); } catch (e) {}
    leiAltFilaPintar();
    if (typeof leiNovaFim === "function") leiNovaFim("fila terminada: " + c.feitas + " aplicada(s)");
    uiAlert(t(lista.length ? "lei_altfila_fim_pend" : "lei_altfila_fim", { a: c.feitas, p: lista.length }));
    return false;
  }
  const it = resto[0];
  c.atual = it.id;
  leiAltFilaAbrindo = true;
  try { leiAtualizarAbrir(); } finally { leiAltFilaAbrindo = false; }
  if ($("leiUpdModoAlt")) { $("leiUpdModoAlt").checked = true; if ($("leiUpdModoCompleta")) $("leiUpdModoCompleta").checked = false;
    try { if ($("leiUpdModoAlt").onchange) $("leiUpdModoAlt").onchange(); } catch (e) {} }
  $("leiUpdFonte").value = it.nome;
  $("leiUpdTexto").value = it.texto;
  leiAltFilaFaixa();
  if (typeof leiNovaEtapa === "function") leiNovaEtapa("alt:" + it.id);
  try { leiReg("atualizacao", "fila: próxima lei que altera", it.nome + " · " + (lista.indexOf(it) + 1) + " de " + lista.length); } catch (e) {}
  return true;
}
function leiAltFilaFaixa() {
  const fx = $("leiUpdFilaFaixa");
  if (!fx) return;
  const c = leiAltFilaCtx;
  fx.hidden = !c || !c.atual;
  if (fx.hidden) return;
  const lista = leiAltFilaLista();
  const i = lista.findIndex((x) => x.id === c.atual);
  const it = lista[i];
  const depois = lista.filter((x, k) => k > i && !c.pulados.has(x.id)).map((x) => x.nome);
  /* a posição na RODADA: as já aplicadas saíram da fila, mas contam */
  const total = Math.max(c.total || 0, c.feitas + lista.length);
  $("leiUpdFilaTxt").textContent = t("lei_altfila_faixa", { a: c.feitas + c.pulados.size + 1, b: total, n: it ? it.nome : "?",
    d: it && it.dataLei ? it.dataLei.split("-").reverse().join("/") : "?" })
    + (depois.length ? " " + t("lei_altfila_depois", { l: depois.join(", ") }) : " " + t("lei_altfila_ultima"));
}
function leiAltFilaPular() {
  const c = leiAltFilaCtx;
  if (!c || !c.atual) return false;
  c.pulados.add(c.atual);
  const it = leiAltFilaLista().find((x) => x.id === c.atual);
  try { leiFluxoEtapa("fila", t("lei_fx_r_fila_pulou", { n: it ? it.nome : "?" }), []); } catch (e) {}
  return leiAltFilaProxima();
}
function leiAltFilaParar() {
  const c = leiAltFilaCtx;
  leiAltFilaCtx = null;
  if ($("dlgLeiAtualizar") && $("dlgLeiAtualizar").open) $("dlgLeiAtualizar").close();
  try { leiFluxoEtapa("fila", t("lei_fx_r_fila_parou", { a: c ? c.feitas : 0, p: leiAltFilaLista().length }), []); } catch (e) {}
  leiAltFilaPintar();
  if (typeof leiNovaFim === "function") leiNovaFim("parou com " + leiAltFilaLista().length + " na fila");
  toastMsg(t("lei_altfila_parou", { p: leiAltFilaLista().length }), 6000);
  return true;
}
/* aplicada a da vez: sai da fila; a próxima abre quando a pessoa fechar o aviso de "pronto" */
function leiAltFilaAplicada(aviso) {
  const c = leiAltFilaCtx;
  if (!c || !c.atual) return false;
  const l = leiDe(c.leiId);
  if (!l) return false;
  leiGuardar({ id: l.id, altPendentes: (l.altPendentes || []).filter((x) => x.id !== c.atual) });
  c.feitas++;
  c.atual = "";
  leiAltFilaPintar();
  Promise.resolve(aviso).then(() => leiAltFilaProxima());
  return true;
}
/* (v19.2.0) o assistente "Incluir lei" entrega a fila da criação de uma vez */
function leiAltFilaNovaDefinir(lista) {
  leiAltFilaNova = leiFilaOrdenar(lista || []);
  leiAltFilaPintar();
  return leiAltFilaNova.length;
}
/* criada a lei, a fila da criação vai com ela e começa sozinha (o fluxo único) */
function leiAltFilaDaCriacao(l) {
  if (!l || !leiAltFilaNova.length) return false;
  leiGuardar({ id: l.id, altPendentes: leiFilaOrdenar(leiAltFilaNova) });
  leiAltFilaNova = [];
  leiAltFilaPintar();
  return true;
}

function leiAltFilaLigar() {
  const lig = (id, fn) => { if ($(id)) $(id).onclick = fn; };
  lig("btnLeiAltFilaArq", () => { if ($("leiAltFilaArquivo")) $("leiAltFilaArquivo").click(); });
  lig("btnLeiAltFilaColar", () => { $("leiAltFilaColarCx").hidden = false; $("leiAltFilaColarTexto").value = ""; $("leiAltFilaColarTexto").placeholder = t("lei_altfila_colar_ph"); try { $("leiAltFilaColarTexto").focus(); } catch (e) {} });
  lig("btnLeiAltFilaColarOk", () => {
    const it = leiAltFilaAdicionar($("leiAltFilaColarTexto").value, "");
    if (it) { $("leiAltFilaColarCx").hidden = true; $("leiAltFilaColarTexto").value = ""; toastMsg(t("lei_altfila_add_ok", { n: 1 }), 4000); }
  });
  lig("btnLeiAltFilaColarCancelar", () => { $("leiAltFilaColarCx").hidden = true; });
  lig("btnLeiAltFilaComecar", () => leiAltFilaComecar());
  lig("btnLeiUpdFilaPular", () => leiAltFilaPular());
  lig("btnLeiUpdFilaParar", () => leiAltFilaParar());
  const inp = $("leiAltFilaArquivo");
  if (inp && inp.addEventListener && !inp._filaLigada) {
    inp._filaLigada = true;
    inp.addEventListener("change", () => { leiAltFilaArquivos(inp.files).then(() => { try { inp.value = ""; } catch (e) {} }); });
  }
}

/* UMA FALHA NO FLUXO NÃO PODE SER SILENCIOSA. Cada etapa do fluxo de colar e
 * atualizar é envolvida: se estourar, vira uma linha [erro] no registro, com a
 * etapa, e a pessoa é avisada de que pode copiar o relatório da tela. */
let leiFluxoEnvolvido = false;
function leiSeguro(nome, fn) {
  return function () {
    try { return fn.apply(this, arguments); }
    catch (e) {
      try { leiReg("erro", "falha em " + nome, ((e && e.message) || String(e)) + " · " + String((e && e.stack) || "").split("\n")[1]); }
      catch (x) {}
      try { uiAlert(t("lei_erro_fluxo", { e: nome })); } catch (x) {}
      return false;
    }
  };
}

function leiEnvolverFluxo() {
  if (leiFluxoEnvolvido) return;
  leiFluxoEnvolvido = true;
  /* eslint-disable no-func-assign */
  leiAtualizarComparar = leiSeguro("atualizar: comparar", leiAtualizarComparar);
  leiAtualizarAplicar = leiSeguro("atualizar: finalizar", leiAtualizarAplicar);
  leiRevisarColagemAbrir = leiSeguro("revisar a colagem", leiRevisarColagemAbrir);
  leiPreConfirmar = leiSeguro("revisar a colagem: finalizar", leiPreConfirmar);
  leiDuplicadosAbrir = leiSeguro("artigos repetidos", leiDuplicadosAbrir);
  leiDupConfirmar = leiSeguro("artigos repetidos: confirmar", leiDupConfirmar);
  leiUpdGuardaAbrir = leiSeguro("conferir a versão nova", leiUpdGuardaAbrir);
  leiUpdMostrar = leiSeguro("comparação: mostrar", leiUpdMostrar);
}

/* =====================================================================
 * A LEI JÁ ESTÁ NA BIBLIOTECA — antes de criar outra por cima
 *
 * Colar a 4.320 num segundo tópico substituía o texto e apagava o vínculo
 * do primeiro (ver "A LEI EXISTE UMA VEZ SÓ", lei-seca.js). Agora, quando o
 * texto colado é de uma lei que a biblioteca já tem, a pessoa escolhe:
 * usar a que existe (só liga este tópico), usar e comparar (atualizar
 * versão) ou, de propósito, criar outra separada.
 * ===================================================================== */
let leiJaCtx = null;

function leiJaAbrir(ctx) {
  leiJaCtx = Object.assign({ escolha: "" }, ctx);
  leiJaPintar();
  abrirModal("dlgLeiJa");
  try {
    leiReg("gravar", "a lei colada já existe na biblioteca",
      ctx.igual.nome + " · " + (ctx.igual.topicos || []).length + " tópico(s)");
  } catch (e) {}
}

function leiJaPintar() {
  const c = leiJaCtx;
  if (!c) return;
  const n = leiArtigos(c.igual.texto).length;
  $("leiJaMsg").textContent = t("lei_ja_msg", { nome: c.igual.nome, n, t: (c.igual.topicos || []).length,
    m: c.artigosColados, igual: t(c.iguais ? "lei_ja_igual" : "lei_ja_dif") });
  const ox = $("leiJaOpcoes");
  ox.innerHTML = "";
  ["usar", "atualizar", "separada"].forEach((v) => {
    if (v === "atualizar" && c.iguais) return;      /* texto igual: nada a comparar */
    const lb = document.createElement("label");
    lb.className = "lei-dup-op" + (c.escolha === v ? " sel" : "");
    const r = document.createElement("input");
    r.type = "radio";
    r.name = "leiJa";
    r.value = v;
    r.checked = c.escolha === v;
    r.onchange = () => { c.escolha = v; leiJaPintar(); };
    const tx = document.createElement("span");
    tx.className = "lei-dup-op-tit";
    tx.textContent = t("lei_ja_o_" + v);
    lb.append(r, tx);
    ox.append(lb);
  });
  $("btnLeiJaConfirmar").disabled = !c.escolha;
}

function leiJaConfirmar() {
  const c = leiJaCtx;
  if (!c || !c.escolha) return false;
  leiJaCtx = null;
  $("dlgLeiJa").close();
  try { leiReg("gravar", "lei já existente: escolha", c.escolha); } catch (e) {}
  c.aoEscolher(c.escolha);
  return true;
}

function leiJaCancelar() {
  if ($("dlgLeiJa")) $("dlgLeiJa").close();
  if (!leiJaCtx) return;
  leiJaCtx = null;
  try { leiReg("gravar", "lei já existente: voltou para revisar o texto", ""); } catch (e) {}
}

/* usar a lei que já existe neste tópico (e, se pedido, abrir a comparação) */
function leiUsarExistente(igual, txt, comparar) {
  leiSujo = false;
  leiLigar(igual.id, leiAtual.chave);
  leiTrocarPara(igual.id);
  try { leiReg("gravar", "tópico ligado à lei que já existia", igual.nome + " · " + leiAtual.topico); } catch (e) {}
  if (comparar) {
    leiAtualizarAbrir();
    $("leiUpdTexto").value = txt;
  }
  toast("lei_ligada");
}

/* =====================================================================
 * A BIBLIOTECA DE LEIS — as leis do usuário, fora de qualquer tópico
 *
 * Cada lei existe uma vez; os tópicos só guardam o ponteiro. Aqui se vê o
 * conjunto: onde cada lei é usada, quais não têm vínculo, e se faz o que a
 * fonte única exige — ligar, desligar, apagar SABENDO onde é usada, e
 * mesclar as que parecem a mesma.
 * ===================================================================== */
let leiBibFiltro = "todas";
let leiBibTexto = "";
/* (v19.12.0) a pasta escolhida na fileira (pastas.js): "" = todas; "ed:<concurso>" = a do edital; senão, a livre */
let leiBibPasta = "";
let leiBibMeta = {};
/* (19.230.0) A BIBLIOTECA ORGANIZADA: na pasta de um edital, duas ABAS — "Estudar" (as leis, com os filtros) e
 * "Pendências" (o que falta incluir, ligar ou conferir) —; uma barra de filtros só (leitura · cobrança · ordem · agrupar ·
 * limpar), com a contagem de cada opção; e os filtros LEMBRADOS POR PASTA (a do edital e a livre não se misturam). */
let leiBibAba = "estudar";
let leiBibOrdem = "padrao";
let leiBibCob = "todas";
/* (19.285.0) ONDE VALE: "todas", "fed", "uf:AL", "mun:caruaru/PE" ou "sem" (lugar não informado) */
let leiBibLugar = "todas";
function leiBibLugarDe(l) { return leiLugarChave(leiLugarDe(l)) || "sem"; }
const LEI_BIB_FILTROS = "eac_lb_filtros";
const LEI_BIB_ESTADOS = ["todas", "nao", "lendo", "ok", "falta"];
const LEI_BIB_ORDENS = ["padrao", "progresso", "nome"];
const LEI_BIB_COBS = ["todas", "expresso", "assunto", "fora"];
function leiBibChavePasta() { return leiBibFiltro === "sem" ? "#sem" : (leiBibPasta || "*"); }
function leiBibFiltrosGuardar() {
  try {
    const m = JSON.parse(localStorage.getItem(LEI_BIB_FILTROS) || "{}") || {};
    m[leiBibChavePasta()] = { estado: leiBibEstado, ordem: leiBibOrdem, cob: leiBibCob, lugar: leiBibLugar };
    localStorage.setItem(LEI_BIB_FILTROS, JSON.stringify(m));
  } catch (e) {}
}
function leiBibFiltrosCarregar() {
  let f = null;
  try { f = (JSON.parse(localStorage.getItem(LEI_BIB_FILTROS) || "{}") || {})[leiBibChavePasta()]; } catch (e) { f = null; }
  f = f || {};
  leiBibEstado = LEI_BIB_ESTADOS.indexOf(f.estado) >= 0 ? f.estado : "todas";
  leiBibOrdem = LEI_BIB_ORDENS.indexOf(f.ordem) >= 0 ? f.ordem : "padrao";
  leiBibCob = LEI_BIB_COBS.indexOf(f.cob) >= 0 ? f.cob : "todas";
  leiBibLugar = typeof f.lugar === "string" && f.lugar ? f.lugar : "todas";
}
function leiBibFiltroAtivo() {
  return leiBibEstado !== "todas" || leiBibCob !== "todas" || leiBibOrdem !== "padrao" || leiBibLugar !== "todas" || !!String(leiBibTexto || "").trim();
}
function leiBibLimparFiltros() {
  leiBibEstado = "todas"; leiBibOrdem = "padrao"; leiBibCob = "todas"; leiBibLugar = "todas"; leiBibTexto = "";
  if ($("leiBibBusca")) $("leiBibBusca").value = "";
  leiBibFiltrosGuardar();
  try { leiReg("lei", "biblioteca de leis: filtros limpos", leiBibChavePasta()); } catch (e) {}
  leiBibPintar({ reusar: true });
  return true;
}
function leiBibAbaTrocar(a) {
  leiBibAba = a === "pend" ? "pend" : "estudar";
  try { leiReg("lei", "biblioteca de leis: aba", leiBibAba === "pend" ? "pendências" : "estudar"); } catch (e) {}
  leiBibPintar({ reusar: true });
  try { if ($("ledCorpo")) $("ledCorpo").scrollTop = 0; } catch (e) {}
  try { if ($("leiBibRolagem")) $("leiBibRolagem").scrollTop = 0; } catch (e) {}
  return leiBibAba;
}
/* (19.230.0) o nome sem a sobra de separador no fim ("Lei Complementar 214/2025 -") */
function leiNomeVisivel(nome) { return String(nome || "").replace(/[\s\-–—:·|]+$/, ""); }

function leiConcursoAtualNome() {
  try { return (typeof concursoAtual === "function" && (concursoAtual() || {}).nome) || ""; }
  catch (e) { return ""; }
}

/* Onde a lei é usada: uma linha por tópico ligado, com o concurso que o
 * edital diz (ou o do resumo). */
function leiUsosDaLei(l, idx) {
  const atual = leiConcursoAtualNome();
  const porNorm = {};
  if (typeof matResumos !== "undefined" && matResumos) {
    Object.keys(matResumos).forEach((k) => { porNorm[leisChaveComparavel(k)] = matResumos[k]; });
  }
  return (l.topicos || []).map((chave) => {
    const r = porNorm[leisChaveComparavel(chave)] || {};
    const partes = String(chave).split("›");
    const disciplina = r.disciplina || partes[0] || "";
    const topico = r.topico || partes.slice(1).join("›") || "";
    let concurso = r.concurso || "";
    if (!concurso && typeof matConcursoDoTopico === "function") {
      try { concurso = matConcursoDoTopico(disciplina, topico, atual, idx) || ""; } catch (e) { concurso = ""; }
    }
    return { chave, disciplina, topico, concurso };
  });
}

/* quantos artigos e quantos alterados — memorizado: a lei inteira é lida de novo a cada desenho */
function leiBibMetaDe(l) {
  const k = l.id + "|" + (l.tocado || "") + "|" + String(l.texto || "").length;
  if (!leiBibMeta[k]) {
    const arts = leiArtigosEfetivos(l);
    leiBibMeta[k] = { n: arts.length, alt: arts.filter((a) => a.alterado || a.revogado || a.novo).length,
      parei: l.parei, pct: (leiProgresso(l.id) || {}).pct || 0,
      prox: (() => { const p = leiProgresso(l.id); return p && p.lidos && p.proximo ? { num: p.proximo.num, indice: p.proximo.indice, numCru: p.proximo.numCru } : null; })() };
  }
  return leiBibMeta[k];
}

/* (19.140.0) o estado de leitura de uma lei na biblioteca: "nao" (sem marcador), "lendo", "ok" (marcador no fim) */
let leiBibEstado = "todas";
function leiBibEstadoDe(l) {
  const m = leiBibMetaDe(l);
  if (m.pct >= 100) return "ok";
  return m.parei ? "lendo" : "nao";
}
/* (19.230.0) semEstado: sem o filtro da leitura (para contar a fileira dela) */
function leiBibLista(semEstado) {
  const idx = (typeof matIndiceConcursos === "function") ? matIndiceConcursos() : null;
  const atual = leiConcursoAtualNome();
  const q = leiTxtChave(leiBibTexto);
  /* a pasta de um edital: o conjunto das Leis do edital (ledConjunto), com a cobrança e a ordem pelo peso */
  const edId = leiBibEdDaPasta();
  const M = edId && typeof ledUltimo !== "undefined" && ledUltimo && String(ledUltimo.edId) === String(edId) ? ledUltimo : null;
  if (M && typeof ledConjunto === "function") {
    const C = (M.conjunto || ledConjunto(M)).filter((c) => (semEstado || leiBibEstado === "todas" || c.estados.has(leiBibEstado))
      && (leiBibCob === "todas" || c.cob === leiBibCob) && (leiBibLugar === "todas" || leiBibLugarDe(c.l) === leiBibLugar) && leiBibCasaBusca(c.l, q));
    /* (19.231.0) as que faltam incluir, junto das outras (com o selo "pendente de inclusão") */
    const F = (semEstado || leiBibEstado === "todas" || leiBibEstado === "falta") && typeof ledCobLacuna === "function"
      ? (M.lacunas || []).filter((G) => !G.dispensada && (leiBibCob === "todas" || ledCobLacuna(G) === leiBibCob) && ledFaltaCasa(G, q)) : [];
    return leiBibOrdenar(C.map((c) => ({ l: c.l, usos: leiUsosDaLei(c.l, idx), c }))
      .concat(F.map((G) => ({ l: { id: "", nome: G.rotulo }, falta: G, c: { peso: (G.pesoDisc || 0) * 1000 + (G.peso || 0), pct: 0 } }))));
  }
  return leiBibOrdenar(leisLista().map((l) => ({ l, usos: leiUsosDaLei(l, idx) })).filter(({ l, usos }) => {
    if (!semEstado && leiBibEstado !== "todas" && leiBibEstadoDe(l) !== leiBibEstado) return false;
    if (leiBibPasta && typeof pasContem === "function" && !pasContem(leiBibPasta, { t: "lei", id: l.id, topicos: l.topicos || [] }, idx)) return false;
    if (leiBibFiltro === "sem" && usos.length) return false;
    if (leiBibFiltro === "concurso" && !(atual && usos.some((u) => u.concurso === atual))) return false;
    if (leiBibLugar !== "todas" && leiBibLugarDe(l) !== leiBibLugar) return false;
    return leiBibCasaBusca(l, q);
  }));
}
/* a ordem: "padrao" (no edital, o peso da disciplina e dos tópicos; fora dele, o nome), "progresso" (as menos lidas
 * primeiro) e "nome" */
function leiBibOrdenar(lista) {
  const nome = (x) => String(x.l.nome || "");
  const pct = (x) => (x.c ? x.c.pct : (leiBibMetaDe(x.l).pct || 0));
  /* (19.231.0) as que faltam incluir vêm antes das começadas em "menos lidas primeiro" (0% lido) */
  if (leiBibOrdem === "progresso") return lista.slice().sort((a, b) => pct(a) - pct(b) || nome(a).localeCompare(nome(b)));
  if (leiBibOrdem === "nome") return lista.slice().sort((a, b) => nome(a).localeCompare(nome(b)));
  if (lista.some((x) => x.c)) return lista.slice().sort((a, b) => ((b.c && b.c.peso) || 0) - ((a.c && a.c.peso) || 0) || nome(a).localeCompare(nome(b)));
  return lista;
}
function leiBibCasaBusca(l, q) {
  if (!q) return true;
  const g = leiLugarDe(l);
  const palheiro = leiTxtChave([l.nome, l.apelido, leiChamadasDe(l).join(" "), l.numero, leiNumeroNorm(l.numero), l.ano,
    l.ente, l.especie, leiLugarRotulo(g), g.uf ? LEI_UFS[g.uf] : ""].join(" "));
  return palheiro.indexOf(q) >= 0;
}

/* (19.204.0) A PASTA DE UM EDITAL tem duas vistas: "por disciplina" (as Leis do edital, que eram uma janela à parte —
 * leis-edital.js) e "lista" (a de sempre). A escolha fica lembrada; quem abre pelo ⚖ de um tópico cai na de disciplina. */
const LEI_BIB_VISTA = "eac_lb_vista";
let leiBibVista = null;
function leiBibVistaLer() {
  if (leiBibVista === null) { try { leiBibVista = localStorage.getItem(LEI_BIB_VISTA) === "lista" ? "lista" : "disc"; } catch (e) { leiBibVista = "disc"; } }
  return leiBibVista;
}
function leiBibVistaTrocar(v) {
  leiBibVista = v === "lista" ? "lista" : "disc";
  try { localStorage.setItem(LEI_BIB_VISTA, leiBibVista); } catch (e) {}
  try { leiReg("lei", "biblioteca de leis: vista da pasta do edital", leiBibVista === "disc" ? "por disciplina" : "lista"); } catch (e) {}
  leiBibPintar();
  return leiBibVista;
}
/* o edital da pasta escolhida ("" se a pasta não é de um edital cadastrado) */
function leiBibEdDaPasta() {
  if (!leiBibPasta || !/^ed:/.test(leiBibPasta) || leiBibFiltro === "sem") return "";
  let ed = null;
  try { ed = typeof pasEdAchar === "function" ? pasEdAchar(leiBibPasta) : null; } catch (e) { ed = null; }
  return ed && typeof ledEdital === "function" && ledEdital(ed.id) ? String(ed.id) : "";
}
/* (19.230.0) nas duas vistas: a lista também tem o topo do edital (resumo, faixa) e a aba das pendências */
function leiBibVendoEdital() { return leiBibEdDaPasta(); }
/* a porta das "Leis do edital" (ledAbrir): a biblioteca na pasta do edital, por disciplina, sem busca nem filtro */
function leiBibAbrirNoEdital(edId) {
  /* (19.212.0) aberta de novo pela porta: uma volta antiga para a biblioteca não vale mais (ela já está aqui) */
  if (typeof voltarLimpar === "function") voltarLimpar("dlgLeiBib");
  leiBibPasta = "ed:" + edId;
  leiBibFiltro = "todas";
  leiBibFiltrosCarregar();
  leiBibEstado = "todas";
  leiBibAba = "estudar";
  leiBibVista = "disc";
  leiBibTexto = "";
  if ($("leiBibBusca")) $("leiBibBusca").value = "";
  leiBibPintar({ carregando: true });
  abrirModal("dlgLeiBib");
  try { leiBibCheiaTrocar(localStorage.getItem(LEI_BIB_CHEIA) === "1", false); } catch (e) {}
  return true;
}

/* (v18.47.0) "＋ Nova lei": colar uma lei na biblioteca sem ligá-la a tópico nenhum (liga-se depois, por "ligar a um
 * tópico…"). O leitor abre vazio, no modo editar; gravar cria a lei com topicos = []. */
/* (v19.2.0) "＋ Nova lei" abre o assistente de 3 passos (lei-nova.js); o leitor no modo editar continua a um link
 * ("prefiro o editor completo") e é o que o assistente usa por baixo, no passo 3 */
function leiBibNova() {
  if (typeof leiNovaAbrir === "function") return leiNovaAbrir();
  return leiBibNovaEditor();
}
function leiBibNovaEditor() {
  leiBibTrocar("btnLeiBibNova");
  leiIdAtual = "";
  leiAbrir("", "", null, { nova: true, semRetomar: true });
  try { leiFluxoGarantir("criar", null, true); } catch (e) {}
  try { leiReg("lei", "nova lei pela biblioteca", "sem tópico"); } catch (e) {}
  return true;
}

/* =====================================================================
 * (19.212.0) A BIBLIOTECA DÁ LUGAR AO LEITOR, E VOLTA
 *
 * O RELATO: "ao abrir uma nova janela e depois fechá-la não está voltando para a janela anterior, mas sim pra janela
 * inicial do material de estudo". Abrir uma lei (Abrir, Continuar, mapa e conferência, o editor completo, o "ler" das
 * leis do edital) FECHAVA a biblioteca antes de abrir o leitor — e fechar o leitor não tinha para onde voltar.
 *
 * Por que trocar e não empilhar: o leitor tem a gaveta com "📚 biblioteca", e a biblioteca aberta por baixo dele
 * ficaria escondida (abrir uma janela já aberta não a traz para cima). Então ela sai, guardando como estava — pasta,
 * filtro, leitura, vista, busca e rolagem —, e volta assim quando o leitor fecha (✕, Esc ou "salvar e sair"), com o
 * foco no botão que abriu a lei. O "＋ Nova lei" não troca: o assistente abre POR CIMA da biblioteca.
 * ===================================================================== */
let leiBibReabertaEm = 0;
function leiBibEstadoAgora() {
  const dlg = $("dlgLeiBib");
  const lista = $("leiBibLista");
  /* na vista por disciplina (as leis do edital), quem rola é o #ledCorpo, não a lista */
  const corpo = $("ledCorpo");
  return { rolCorpo: corpo && corpo.scrollTop ? corpo.scrollTop : 0, pasta: leiBibPasta, filtro: leiBibFiltro, estado: leiBibEstado, vista: leiBibVista, texto: leiBibTexto,
    aba: leiBibAba, ordem: leiBibOrdem, cob: leiBibCob,
    busca: $("leiBibBusca") ? String($("leiBibBusca").value || "") : "",
    rolLista: lista && lista.scrollTop ? lista.scrollTop : 0, rolDlg: dlg && dlg.scrollTop ? dlg.scrollTop : 0,
    /* (19.292.0) quem rola agora é a caixa abaixo dos filtros */
    rolCaixa: $("leiBibRolagem") && $("leiBibRolagem").scrollTop ? $("leiBibRolagem").scrollTop : 0 };
}
function leiBibReabrir(st) {
  const s = st || {};
  if (s.pasta !== undefined) leiBibPasta = s.pasta;
  if (s.filtro !== undefined) leiBibFiltro = s.filtro;
  if (s.estado !== undefined) leiBibEstado = s.estado;
  if (s.vista !== undefined) leiBibVista = s.vista;
  if (s.aba !== undefined) leiBibAba = s.aba;
  if (s.ordem !== undefined) leiBibOrdem = s.ordem;
  if (s.cob !== undefined) leiBibCob = s.cob;
  leiBibTexto = s.texto || "";
  if ($("leiBibBusca")) $("leiBibBusca").value = s.busca || "";
  leiBibPintar();
  abrirModal("dlgLeiBib");
  leiBibReabertaEm = Date.now();
  try { leiBibCheiaTrocar(localStorage.getItem(LEI_BIB_CHEIA) === "1", false); } catch (e) {}
  /* a rolagem só "pega" com a janela aberta (fechada, ela mede zero): agora e de novo depois da pintura */
  const rolar = () => {
    try {
      if (s.rolLista && $("leiBibLista")) $("leiBibLista").scrollTop = s.rolLista;
      if (s.rolCorpo && $("ledCorpo")) $("ledCorpo").scrollTop = s.rolCorpo;
      if (s.rolDlg && $("dlgLeiBib")) $("dlgLeiBib").scrollTop = s.rolDlg;
      if (s.rolCaixa && $("leiBibRolagem")) $("leiBibRolagem").scrollTop = s.rolCaixa;
    } catch (e) {}
  };
  rolar();
  setTimeout(rolar, 0);
  try { leiReg("lei", "biblioteca de leis de volta", [s.pasta ? "pasta " + s.pasta : "", s.busca ? "busca \"" + s.busca + "\"" : "", (s.rolLista || s.rolCorpo) ? "rolagem " + Math.round(s.rolLista || s.rolCorpo) : ""].filter(Boolean).join(" · ")); } catch (e) {}
  return true;
}
/* a biblioteca sai para dar lugar a outra janela e volta quando ela fechar; foco: o botão que levou adiante */
function leiBibTrocar(foco) {
  const dlg = $("dlgLeiBib");
  if (!dlg || !dlg.open) return false;
  if (typeof janelaTrocar !== "function") { dlg.close(); return false; }
  const st = leiBibEstadoAgora();
  return janelaTrocar("dlgLeiBib", t("lei_bib_titulo"), () => leiBibReabrir(st), { foco: foco || "" });
}

/* (19.98.0) tela cheia, lembrada neste aparelho */
const LEI_BIB_CHEIA = "eac_lb_cheia";
/* (19.292.0) a linha dos filtros: aberta ("1") ou recolhida (o padrão) */
const LEI_BIB_FILTROS_ABERTOS = "eac_lb_filtros_abertos";
/* "Filtros: Não começadas · Todos · peso no edital · por disciplina   mudar ▾" — o escolhido em cada linha visível, sem
 * as contagens */
function leiBibFiltrosResumoPintar() {
  const sum = $("leiBibFiltrosSum");
  if (!sum) return;
  const partes = [];
  [["leiBibEstados", ""], ["leiBibLugar", "leiBibLugarLin"], ["leiBibCob", "leiBibCobLin"], ["leiBibOrdem", ""], ["leiBibVista", "leiBibVista"]].forEach(([id, lin]) => {
    if (lin && $(lin) && $(lin).hidden) return;
    const cx = $(id);
    if (!cx) return;
    const b = Array.from(cx.children || []).find((x) => x.getAttribute && x.getAttribute("aria-pressed") === "true");
    if (b) partes.push(String(b.textContent || "").replace(/\s*(?:·\s*\d+|\(\d+\))\s*$/, "").trim());
  });
  sum.innerHTML = "";
  const mk = (cls, txt) => { const s = document.createElement("span"); s.className = cls; s.textContent = txt; return s; };
  sum.append(mk("lb-filtros-rot", t("lei_bib_filtros_rot")), mk("lb-filtros-sel", partes.join(" · ")),
    mk("lb-filtros-mudar", t("lei_bib_filtros_mudar")), mk("lb-filtros-fechar", t("lei_bib_filtros_fechar")));
  const ativo = typeof leiBibFiltroAtivo === "function" && leiBibFiltroAtivo();
  sum.className = "lb-filtros-sum" + (ativo ? " lb-filtros-ativo" : "");
  sum.title = t("lei_bib_filtros_aj");
}
function leiBibCheiaTrocar(sim, lembrar) {
  const dlg = $("dlgLeiBib");
  if (!dlg) return false;
  const quer = sim === undefined ? !dlg.classList.contains("lb-cheia") : !!sim;
  dlg.classList.toggle("lb-cheia", quer);
  const b = $("btnLeiBibCheia");
  if (b) { b.textContent = t(quer ? "dom_cheia_sair" : "dom_cheia"); if (b.setAttribute) b.setAttribute("aria-pressed", String(quer)); }
  if (quer) { if (lembrar && typeof telaCheiaPedir === "function") telaCheiaPedir("leibib", () => { if (dlg.classList.contains("lb-cheia")) leiBibCheiaTrocar(false, false); }); }
  else if (typeof telaCheiaSair === "function") telaCheiaSair("leibib");
  if (lembrar) { try { localStorage.setItem(LEI_BIB_CHEIA, quer ? "1" : "0"); } catch (e) {} }
  return quer;
}
function leiBibAbrir() {
  if (typeof voltarLimpar === "function") voltarLimpar("dlgLeiBib");
  leiBibTexto = "";
  /* aberta pelo menu (não pelo ⚖ de um tópico): sem o destaque de um tópico antigo */
  if (typeof ledLimparFoco === "function") ledLimparFoco();
  if ($("leiBibBusca")) $("leiBibBusca").value = "";
  leiBibAba = "estudar";
  leiBibFiltrosCarregar();
  leiBibPintar();
  abrirModal("dlgLeiBib");
  try { leiBibCheiaTrocar(localStorage.getItem(LEI_BIB_CHEIA) === "1", false); } catch (e) {}
  try { leiReg("lei", "biblioteca de leis aberta", leisLista().length + " leis"); } catch (e) {}
}

/* (19.291.0) TROCAR DE PASTA SEM PARECER TRAVADO. Desenhar a pasta de um edital leva ~0,2-0,5 s (montar as Leis do
 * edital); antes o clique só respondia depois disso — nem o botão mudava de cor. Agora: o chip escolhido acende e a
 * lista diz "carregando" NA HORA; o desenho pesado vem no quadro seguinte (o navegador já mostrou a resposta). Cliques
 * seguidos: só o último desenha. O tempo vai para o registro. */
let leiBibPintarVez = 0;
function leiBibAdiar(fn) {
  const depois = () => setTimeout(fn, 0);
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(depois); else depois();
}
function leiBibEscolherPasta(id) {
  leiBibPasta = id;
  if (id) leiBibFiltro = "todas";
  leiBibAba = "estudar";
  leiBibFiltrosCarregar();
  leiBibCarregandoMostrar(id);
  const vez = ++leiBibPintarVez;
  const t0 = Date.now();
  leiBibAdiar(() => {
    if (vez !== leiBibPintarVez) return;
    /* desenho = o trabalho de verdade; espera = até o navegador dar a vez (aba em segundo plano a estica) */
    const t1 = Date.now();
    leiBibPintar({ topo: true });
    /* outra pasta começa do topo */
    try { if ($("leiBibRolagem")) $("leiBibRolagem").scrollTop = 0; } catch (e) {}
    const ms = Date.now() - t1;
    try { reg("DESEMPENHO", "biblioteca de leis: pasta desenhada", (id ? leiBibPastaNome(id) : t("pas_todas")) + " · desenho " + ms + " ms · espera " + (t1 - t0) + " ms"); } catch (e) {}
  });
}
function leiBibPastaNome(id) {
  try { const p = pasTodas(pasIndice()).find((x) => x.id === id); return p ? p.nome : id; } catch (e) { return id; }
}
/* a resposta imediata: o chip aceso e o aviso no lugar da lista (barato: nada é calculado) */
function leiBibCarregandoMostrar(id) {
  const cx = $("leiBibPastas");
  if (cx && cx.children) {
    Array.from(cx.children).forEach((b) => {
      if (!b.getAttribute || b.getAttribute("data-pasta") == null) return;
      const on = b.getAttribute("data-pasta") === id;
      b.setAttribute("aria-pressed", on ? "true" : "false");
      b.className = b.className.replace(/\s*mat-ligado\b/g, "") + (on ? " mat-ligado" : "");
    });
  }
  if ($("ledCorpo")) $("ledCorpo").hidden = true;
  if ($("ledTopo")) $("ledTopo").hidden = true;
  const lista = $("leiBibLista");
  if (lista) {
    lista.hidden = false;
    lista.innerHTML = "";
    const p = document.createElement("p");
    p.className = "nota lb-carregando";
    p.setAttribute("role", "status");
    p.textContent = t("lei_bib_pasta_carregando", { p: id ? leiBibPastaNome(id) : t("pas_todas") });
    lista.append(p);
  }
}

function leiBibPintar(opc) {
  const o = opc || {};
  /* (19.291.0) AS LEIS AINDA ESTÃO CHEGANDO do IndexedDB (logo depois de abrir a página): "nenhuma lei" seria mentira.
   * A lista diz que está carregando e se redesenha sozinha quando elas chegam (lei-seca.js, depois de leisIdbMigrar) */
  const chegando = typeof leisChegando === "function" && leisChegando();
  if (chegando) o.carregando = true;
  const dlg = $("dlgLeiBib");
  const rolagem = dlg && dlg.scrollTop ? dlg.scrollTop : 0;
  /* (19.292.0) a caixa que rola: mudar um filtro não leva a pessoa de volta ao topo */
  const caixaRol = $("leiBibRolagem");
  const rolCaixa = caixaRol && caixaRol.scrollTop ? caixaRol.scrollTop : 0;
  /* (19.204.0) o "ⓘ" do título guarda a explicação (era uma frase fixa no topo) */
  if ($("btnLeiBibAjuda") && $("leiBibAjuda")) {
    $("btnLeiBibAjuda").onclick = () => {
      const abrir = !!$("leiBibAjuda").hidden;
      $("leiBibAjuda").hidden = !abrir;
      $("btnLeiBibAjuda").setAttribute("aria-expanded", String(abrir));
    };
  }
  if ($("leiBibBusca")) $("leiBibBusca").placeholder = t("lei_bib_busca");
  const todas = leisLista();
  /* (19.230.0) a pasta de um edital monta as Leis do edital ANTES da fileira das pastas: o chip dela conta o mesmo
   * conjunto que a tela mostra */
  const idxP = typeof pasIndice === "function" ? pasIndice() : null;
  if (leiBibPasta && typeof pasTodas === "function" && !pasTodas(idxP).some((p) => p.id === leiBibPasta)) leiBibPasta = "";
  const edVista = leiBibEdDaPasta();
  if (!edVista) leiBibAba = "estudar";
  const emLista = leiBibVistaLer() === "lista";
  const pend = !!edVista && leiBibAba === "pend";
  /* fora do edital, "nome" é a ordem de sempre */
  if (!edVista && leiBibOrdem === "nome") leiBibOrdem = "padrao";
  if (!edVista && leiBibEstado === "falta") leiBibEstado = "todas";
  let M = null;
  if (edVista && typeof ledMontarNaBib === "function") {
    if (o.carregando) {
      if ($("ledTopo")) $("ledTopo").innerHTML = "";
      if ($("ledCorpo")) { $("ledCorpo").innerHTML = ""; const p = document.createElement("p"); p.className = "nota"; p.textContent = t("led_carregando"); $("ledCorpo").append(p); }
    } else {
      M = ledMontarNaBib(edVista, o);
      if (M && typeof ledContagemGuardar === "function") ledContagemGuardar(M);
    }
  }
  /* (v19.12.0) as pastas: a fileira acima da lista (uma pasta apagada deixa de estar escolhida) */
  if (typeof pasFileira === "function" && $("leiBibPastas")) {
    pasFileira({ cx: $("leiBibPastas"), idx: idxP, itens: todas.map((l) => ({ t: "lei", id: l.id, topicos: l.topicos || [] })), sel: leiBibPasta,
      contar: (p) => (p && p.edital && !p.encerrado && typeof ledContagemPasta === "function" ? ledContagemPasta(p) : null),
      escolher: (id) => leiBibEscolherPasta(id) });
    /* (19.98.0) "sem tópico" no fim da mesma fileira (era uma segunda fileira com "Todas / Do concurso atual") */
    const nSem = todas.filter((l) => !(l.topicos || []).length).length;
    if (nSem || leiBibFiltro === "sem") {
      const b = document.createElement("button");
      b.type = "button";
      b.id = "btnLeiBibSem";
      const on = leiBibFiltro === "sem";
      b.className = "btn-min pas-chip lb-sem-chip" + (on ? " mat-ligado" : "");
      b.setAttribute("aria-pressed", on ? "true" : "false");
      b.textContent = t("lei_bib_f_sem_n", { n: nSem });
      b.title = t("lei_bib_f_sem_aj");
      b.onclick = () => { leiBibFiltro = on ? "todas" : "sem"; if (!on) leiBibPasta = ""; leiBibFiltrosCarregar(); leiBibPintar(); };
      $("leiBibPastas").append(b);
    }
    /* (19.204.0) as pastas numa linha só, que rola de lado: a escolhida fica à vista */
    try {
      let sel = null;
      const fil = $("leiBibPastas").children || [];
      for (let i = 0; i < fil.length && !sel; i++) {
        const b = fil[i];
        if (b.getAttribute && b.getAttribute("aria-pressed") === "true" && /pas-edital|pas-livre|lb-sem-chip/.test(b.className)) sel = b;
      }
      if (sel && sel.scrollIntoView && !o.carregando) sel.scrollIntoView({ block: "nearest", inline: "nearest" });
    } catch (e) {}
  }
  const mkBt = (id, cls, rot, ligado, fn) => {
    const b = document.createElement("button");
    b.type = "button";
    b.id = id;
    b.className = cls + (ligado ? " mat-ligado" : "");
    b.setAttribute("aria-pressed", String(!!ligado));
    b.textContent = rot;
    b.onclick = fn;
    return b;
  };
  /* (19.230.0) AS ABAS da pasta de um edital: "Estudar" e "Pendências" */
  const nPend = M && M.pendencias ? M.pendencias.total : 0;
  if ($("leiBibAbas")) {
    const cxA = $("leiBibAbas");
    cxA.hidden = !edVista;
    cxA.innerHTML = "";
    cxA.setAttribute("aria-label", t("lei_bib_aba_aj"));
    if (edVista) [["estudar", t("lei_bib_aba_estudar", { n: M && M.conjunto ? M.conjunto.length : 0 })],
      ["pend", nPend ? t("lei_bib_aba_pend", { n: nPend }) : t("lei_bib_aba_pend_ok")]].forEach(([k, rot]) => {
      const b = mkBt("btnLeiBibAba_" + k, "lb-aba" + (k === "pend" && nPend ? " lb-aba-alerta" : ""), rot, false, () => leiBibAbaTrocar(k));
      b.setAttribute("role", "tab");
      b.removeAttribute && b.removeAttribute("aria-pressed");
      b.setAttribute("aria-selected", String(leiBibAba === k));
      b.setAttribute("aria-controls", k === "pend" ? "ledPendCorpo" : (emLista ? "leiBibLista" : "ledCorpo"));
      cxA.append(b);
    });
  }
  /* A BARRA DE FILTROS (só na aba Estudar): leitura · cobrança (no edital) · ordem · agrupar (no edital) · limpar */
  if ($("leiBibFiltros")) $("leiBibFiltros").hidden = pend;
  /* (19.292.0) recolhidos numa linha; abertos ou não, como a pessoa deixou da última vez */
  const caixaF = $("leiBibFiltrosBox");
  if (caixaF) {
    caixaF.hidden = pend;
    /* cada abrir/recolher é gravado na hora (ontoggle): ler aqui sempre dá o estado em que a pessoa deixou */
    try { caixaF.open = localStorage.getItem(LEI_BIB_FILTROS_ABERTOS) === "1"; } catch (e) {}
    caixaF.ontoggle = () => {
      try { localStorage.setItem(LEI_BIB_FILTROS_ABERTOS, caixaF.open ? "1" : "0"); } catch (e) {}
      try { leiReg("lei", "biblioteca de leis: filtros " + (caixaF.open ? "abertos" : "recolhidos"), ""); } catch (e) {}
    };
  }
  const q = leiTxtChave(leiBibTexto);
  let contaEst = { todas: 0, nao: 0, lendo: 0, ok: 0 }, contaCob = null;
  if (M && typeof ledContar === "function") { const F = ledContar(M, q); contaEst = F.est; contaCob = F.cob; }
  else if (!edVista) leiBibLista(true).forEach(({ l }) => { contaEst.todas++; contaEst[leiBibEstadoDe(l)]++; });
  /* (19.140.0) A LEITURA: todas · não começadas · em leitura · lidas */
  if ($("leiBibEstados")) {
    const cxE = $("leiBibEstados");
    cxE.innerHTML = "";
    const estados = [["todas", t("lei_bib_e_todas", { n: contaEst.todas })], ["nao", t("lei_bib_e_nao", { n: contaEst.nao })], ["lendo", t("lei_bib_e_lendo", { n: contaEst.lendo })], ["ok", t("lei_bib_e_ok", { n: contaEst.ok })]];
    if (edVista && (contaEst.falta || leiBibEstado === "falta")) estados.push(["falta", t("lei_bib_e_falta", { n: contaEst.falta || 0 })]);
    estados.forEach(([k, rot]) => {
      cxE.append(mkBt("btnLeiBibE_" + k, "btn-min pas-chip" + (k === "falta" ? " lb-e-falta" : ""), rot, leiBibEstado === k, () => { leiBibEstado = k; leiBibFiltrosGuardar(); leiBibPintar({ reusar: true }); }));
    });
  }
  /* (19.285.0) ONDE VALE: só aparece quando há leis de mais de um lugar (federal, um estado, uma cidade) */
  if ($("leiBibLugar")) {
    const cxL = $("leiBibLugar");
    cxL.innerHTML = "";
    const conta = {}, rot = {};
    todas.forEach((l) => {
      const k = leiBibLugarDe(l);
      conta[k] = (conta[k] || 0) + 1;
      if (!rot[k]) { const g = leiLugarDe(l); rot[k] = k === "sem" ? t("lei_bib_lugar_sem") : (g.esfera === "federal" ? t("lei_lugar_federal") : leiLugarRotulo(Object.assign({}, g, { orgao: "" }))); }
    });
    const chaves = Object.keys(conta);
    /* o lugar escolhido que sumiu (a última lei dele foi apagada) volta a "todos" */
    if (leiBibLugar !== "todas" && !conta[leiBibLugar]) leiBibLugar = "todas";
    const mostra = chaves.length >= 2 || leiBibLugar !== "todas";
    if ($("leiBibLugarLin")) $("leiBibLugarLin").hidden = !mostra || pend;
    if (mostra) {
      const ordem = (k) => (k === "fed" ? "0" : k.indexOf("uf:") === 0 ? "1" + rot[k] : k.indexOf("mun:") === 0 ? "2" + rot[k] : "3");
      cxL.setAttribute("aria-label", t("lei_bib_rot_lugar"));
      cxL.append(mkBt("btnLeiBibLugar_todas", "btn-min pas-chip", t("lei_bib_lugar_todas", { n: todas.length }), leiBibLugar === "todas",
        () => { leiBibLugar = "todas"; leiBibFiltrosGuardar(); leiBibPintar({ reusar: true }); }));
      chaves.sort((a, b) => ordem(a).localeCompare(ordem(b))).forEach((k, i) => {
        cxL.append(mkBt("btnLeiBibLugar_" + i, "btn-min pas-chip", t("lei_bib_lugar_n", { l: rot[k], n: conta[k] }), leiBibLugar === k, () => {
          leiBibLugar = k; leiBibFiltrosGuardar();
          try { leiReg("lei", "biblioteca de leis: filtro onde vale", rot[k] + " (" + conta[k] + ")"); } catch (e) {}
          leiBibPintar({ reusar: true });
        }));
      });
    }
  }
  /* (19.230.0) A COBRANÇA (pasta de edital): citadas no edital · prováveis pelo assunto · fora do edital */
  if ($("leiBibCobLin")) $("leiBibCobLin").hidden = !edVista;
  if ($("leiBibCob")) {
    const cxC = $("leiBibCob");
    cxC.innerHTML = "";
    cxC.title = t("lei_bib_cob_aj");
    if (edVista && contaCob) LEI_BIB_COBS.forEach((k) => {
      if (k !== "todas" && !contaCob[k] && leiBibCob !== k) return;
      cxC.append(mkBt("btnLeiBibCob_" + k, "btn-min pas-chip", t("lei_bib_cob_" + k, { n: contaCob[k] }), leiBibCob === k,
        () => { leiBibCob = k; leiBibFiltrosGuardar(); leiBibPintar({ reusar: true }); }));
    });
  }
  /* (19.230.0) A ORDEM */
  if ($("leiBibOrdem")) {
    const cxO = $("leiBibOrdem");
    cxO.innerHTML = "";
    (edVista ? LEI_BIB_ORDENS : ["padrao", "progresso"]).forEach((k) => {
      const rot = k === "padrao" ? t(edVista ? "lei_bib_ordem_padrao_ed" : "lei_bib_ordem_nome") : t("lei_bib_ordem_" + k);
      cxO.append(mkBt("btnLeiBibOrdem_" + k, "btn-min pas-chip", rot, leiBibOrdem === k, () => { leiBibOrdem = k; leiBibFiltrosGuardar(); leiBibPintar({ reusar: true }); }));
    });
  }
  /* (19.204.0) AGRUPAR: "por disciplina | lista" (só na pasta de um edital) */
  if ($("leiBibVistaRot")) $("leiBibVistaRot").hidden = !edVista;
  if ($("leiBibVista")) {
    const cxV = $("leiBibVista");
    cxV.hidden = !edVista;
    cxV.innerHTML = "";
    cxV.setAttribute("aria-label", t("lei_bib_vista_aj"));
    if (edVista) [["disc", t("lei_bib_vista_disc")], ["lista", t("lei_bib_vista_lista")]].forEach(([k, rot]) => {
      cxV.append(mkBt("btnLeiBibVista_" + k, "btn-min pas-chip", rot, leiBibVista === k, () => leiBibVistaTrocar(k)));
    });
  }
  if ($("btnLeiBibLimpar")) {
    $("btnLeiBibLimpar").hidden = !leiBibFiltroAtivo();
    $("btnLeiBibLimpar").textContent = t("lei_bib_limpar");
    $("btnLeiBibLimpar").onclick = () => leiBibLimparFiltros();
  }
  leiBibFiltrosResumoPintar();
  /* O QUE APARECE: o topo do edital (resumo, faixa) na aba Estudar; o corpo (disciplinas ou pendências) ou a lista */
  const mostraCorpo = !!edVista && (pend || !emLista || !!o.carregando);
  if ($("ledCorpo")) $("ledCorpo").hidden = !mostraCorpo;
  if ($("ledTopo")) $("ledTopo").hidden = !edVista || pend || !!o.carregando;
  const lista = mostraCorpo ? [] : leiBibLista();
  const semVinculo = todas.filter((l) => !(l.topicos || []).length).length;
  $("leiBibResumo").textContent = t("lei_bib_resumo", { n: lista.length, v: semVinculo });
  $("leiBibResumo").hidden = !!edVista;

  const dup = leiDuplicadasNaBiblioteca();
  /* (19.96.0) leis usadas em vínculos de um tópico e ainda não ligadas a ele */
  if ($("leiBibLigSug") && typeof citLigacoesSugeridas === "function") {
    let pares = [];
    try { pares = citLigacoesSugeridas(); } catch (e) { pares = []; }
    $("leiBibLigSug").hidden = !pares.length || pend;
    if (pares.length) {
      $("leiBibLigSugTxt").textContent = t("lei_lig_sug_txt", { n: pares.length });
      $("btnLeiBibLigSug").onclick = async () => {
        const lista = pares.map((p) => "• " + p.nome + " → " + p.topico).join("\n");
        if (!(await uiConfirm(t("lei_lig_sug_conf", { n: pares.length, l: lista }), { ok: t("lei_lig_sug_ok", { n: pares.length }) }))) return;
        const n = citLigarSugeridas(pares);
        try { toastMsg(t("lei_lig_sug_feito", { n }), 5000); } catch (e) {}
        leiBibPintar();
      };
    }
  }
  $("leiBibDup").hidden = !dup.length || pend;
  if (dup.length) $("btnLeiBibDup").textContent = t("lei_bib_dup_aviso", { n: dup.length });

  const cx = $("leiBibLista");
  cx.innerHTML = "";
  cx.hidden = mostraCorpo;
  if (chegando) {
    cx.hidden = false;
    if ($("ledCorpo")) $("ledCorpo").hidden = true;
    $("leiBibResumo").hidden = true;
    const p = document.createElement("p");
    p.className = "nota lb-carregando";
    p.setAttribute("role", "status");
    p.textContent = t("lei_bib_chegando");
    cx.append(p);
  } else if (!lista.length && !mostraCorpo) {
    const p = document.createElement("p");
    p.className = "nota";
    p.textContent = t(leiBibFiltroAtivo() ? "led_vazio_filtro" : "lei_bib_vazio");
    cx.append(p);
  }
  lista.forEach((it) => cx.append(it.falta && typeof ledFaltaEl === "function" && M ? ledFaltaEl(M, it.falta, "l") : leiBibCartao(it)));
  if (dlg && rolagem) dlg.scrollTop = rolagem;
  if (caixaRol && rolCaixa && !o.topo) caixaRol.scrollTop = rolCaixa;
}

function leiBibCartao({ l, usos }) {
  const m = leiBibMetaDe(l);
  const card = document.createElement("div");
  const est = leiBibEstadoDe(l);
  card.className = "lei-bib-card lb-linha lb-" + est;
  card.id = "leiBib_" + l.id;
  /* (19.140.0) o anel do quanto já foi lido, o mesmo das "Leis do edital" */
  if (typeof ledAnel === "function") card.append(ledAnel(m.pct || 0, est, t("lei_bib_anel_aj", { p: m.pct || 0 })));
  const txt = document.createElement("div");
  txt.className = "lb-txt";
  card.append(txt);

  const tit = document.createElement("div");
  tit.className = "lei-bib-tit";
  tit.textContent = leiNomeVisivel(l.nome);
  /* (19.285.0) ONDE VALE, num selo ao lado do nome: o estado ou a cidade (a federal só quando tem órgão — 9 em cada 10
   * leis do concurso são federais, e um selo "Federal" em todas não diria nada) */
  {
    const g = leiLugarDe(l);
    if (g.esfera && (g.esfera !== "federal" || g.orgao)) {
      const sp = document.createElement("span");
      sp.className = "lb-lugar lb-lugar-" + g.esfera;
      sp.textContent = leiLugarRotulo(g, true);
      sp.title = t("lei_bib_lugar_tip", { l: leiLugarRotulo(g) });
      tit.append(sp);
    }
  }
  /* (19.98.0) quanto já foi lido, num selo ao lado do nome */
  if (m.parei && m.pct) {
    const sl = document.createElement("span");
    sl.className = "lb-lida";
    sl.textContent = t("lei_bib_lida", { p: m.pct });
    sl.title = t("lei_bib_meta_parei", { a: String(m.parei).toUpperCase(), p: m.pct });
    tit.append(sl);
  }
  txt.append(tit);

  /* (19.98.0) uma linha só de detalhes: artigos, sigla, alterados, anexos, onde é usada */
  const meta = [];
  meta.push(t("lei_bib_meta_artigos", { n: m.n }));
  { const ch = leiChamadasDe(l); if (ch.length) meta.push(t("lei_bib_sigla", { s: ch.join(" · ") })); }
  if (m.alt) meta.push(t("lei_bib_meta_alt", { n: m.alt }));
  if ((l.anexos || []).length) meta.push(t("lei_bib_meta_anexos", { n: l.anexos.length }));
  const cons = new Set(usos.map((u) => u.concurso).filter(Boolean));
  meta.push(usos.length ? t("lei_bib_meta_uso", { t: usos.length, c: cons.size }) : t("lei_bib_meta_sem"));
  const l1 = document.createElement("div");
  l1.className = "lei-bib-meta" + (usos.length ? "" : " lei-bib-sem");
  l1.textContent = meta.join(" · ");
  txt.append(l1);

  if (usos.length) {
    const det = document.createElement("details");
    det.className = "lei-bib-usos";
    const sm = document.createElement("summary");
    sm.textContent = t("lei_bib_usos");
    det.append(sm);
    usos.forEach((u) => {
      const li = document.createElement("div");
      li.className = "lei-bib-uso";
      const tx = document.createElement("span");
      tx.textContent = [u.concurso, u.disciplina, u.topico].filter(Boolean).join(" › ");
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn-min";
      b.textContent = t("lei_bib_desvincular");
      b.onclick = () => leiBibDesligar(l, u);
      li.append(tx, b);
      det.append(li);
    });
    txt.append(det);
  }

  /* (19.98.0) AS AÇÕES: "Abrir" (ou "Continuar no art. X"), o 📁 das pastas e o "⋯" com o resto por extenso. Eram cinco
   * botões do mesmo tamanho em cada lei — abrir, mapa e conferência, ligar a um tópico, pastas e apagar (em vermelho,
   * ao lado dos outros). */
  const acoes = document.createElement("div");
  acoes.className = "lei-bib-acoes lb-acoes";
  const ab = document.createElement("button");
  ab.type = "button"; ab.className = "btn-min btn-min-ok"; ab.id = "btnLeiBibAbrir_" + l.id;
  ab.textContent = t("lei_bib_abrir");
  ab.onclick = () => { leiBibTrocar(ab.id); leiAbrirAvulsa(l.id); };
  acoes.append(ab);
  if (m.prox) {
    /* tem marcador e ainda falta ler: um botão que já abre no artigo em que a leitura recomeça */
    const bc = document.createElement("button");
    bc.type = "button";
    bc.className = "btn-min btn-min-ok";
    bc.id = "btnLeiBibCont_" + l.id;
    bc.textContent = t("lei_bib_continuar", { a: m.prox.numCru });
    bc.onclick = () => { leiBibTrocar(bc.id); leiContinuarLei(l.id, m.prox); };
    acoes.append(bc);
  }
  /* (19.182.0) sem vínculo, mas tópicos dos editais em andamento a citam pelo número: ligar a eles num toque */
  if (!usos.length && typeof lvTopicosQueCitam === "function") {
    let alvo = [];
    try { alvo = lvTopicosQueCitam(l.id); } catch (e) { alvo = []; }
    if (alvo.length) {
      const bl = document.createElement("button");
      bl.type = "button"; bl.className = "btn-min btn-min-ok"; bl.id = "btnLeiBibLigarCitam_" + l.id;
      bl.textContent = t("lv_bib_ligar", { n: alvo.length });
      bl.title = t("lv_bib_ligar_tip", { t: alvo.map((x) => x.nome + " (" + x.edital + ")").join("; ") });
      bl.onclick = () => { lvLigarVarios(alvo, "biblioteca"); leiBibPintar(); };
      acoes.append(bl);
    }
  }
  leiBibAcoesDaLei(l, "").forEach((el) => acoes.append(el));
  card.append(acoes);
  return card;
}

/* (19.204.0) o 📁 e o "⋯" de uma lei — os mesmos na lista e na vista por disciplina (lá a lei pode aparecer em duas
 * disciplinas: o sufixo mantém os ids únicos) */
function leiBibAcoesDaLei(l, suf) {
  const s = suf || "";
  const out = [];
  /* (v19.12.0) em que pastas está (e pôr/tirar) */
  if (typeof pasBotaoItem === "function") {
    const pb = pasBotaoItem("lei", l.id, l.nome, () => leiBibPintar());
    if (s) pb.id += s;
    out.push(pb);
  }
  const bm = document.createElement("button");
  bm.type = "button"; bm.className = "btn-min ed-mais-bt"; bm.id = "btnLeiBibMais_" + l.id + s;
  bm.textContent = "⋯";
  bm.title = t("lei_bib_mais_tip");
  bm.setAttribute("aria-label", t("lei_bib_mais_aria", { l: l.nome }));
  bm.setAttribute("aria-haspopup", "menu");
  bm.setAttribute("aria-expanded", "false");
  const menu = document.createElement("div");
  menu.className = "ed-menu"; menu.setAttribute("role", "menu"); menu.hidden = true;
  bm.onclick = (ev) => {
    if (ev && ev.stopPropagation) ev.stopPropagation();
    if (typeof edMenuAbrir !== "function") return;
    edMenuAbrir(bm, menu, () => [
      { id: "btnLeiBibMapa_" + l.id + s, rot: t("lei_bib_m_mapa"), dica: t("lei_mapa_btn"), faz: () => { leiBibTrocar(bm.id); leiAbrirAvulsa(l.id); leiMapaAbrir(); } },
      { id: "btnLeiBibLigar_" + l.id + s, rot: t("lei_bib_m_ligar"), faz: () => leiTopicoAbrir(l) },
      { id: "btnLeiBibApagar_" + l.id + s, cls: "ed-menu-perigo", rot: t("lei_bib_m_apagar"), faz: () => leiBibApagar(l) },
    ]);
  };
  out.push(bm, menu);
  return out;
}

/* abrir uma lei SEM tópico: o que depende de um tópico (registrar leitura,
 * criar cartões, a fila de leis) fica de fora e diz por quê */
function leiAbrirAvulsa(id) { leiAbrir("", "", id); }

async function leiBibDesligar(l, u) {
  const cons = leiConsequenciaDesligar(l, u.chave);
  const msg = cons.eraPreferida && cons.proxima
    ? t("lei_bib_desv_conf_troca", { l: l.nome, tp: u.topico || u.chave, outra: cons.proxima.nome })
    : t("lei_bib_desv_conf", { l: l.nome, tp: u.topico || u.chave });
  const ok = await uiConfirm(msg);
  if (!ok) return false;
  leiDesligarTopico(l, u.chave);
  try { reg("LEI", "lei desvinculada do tópico (biblioteca)", l.nome + " · " + u.chave); } catch (e) {}
  try { leiAposDesligar(l, u.chave); } catch (e) {}
  leiBibPintar();
  return true;
}

/* (19.183.0) DESLIGAR PELA BIBLIOTECA COM A LEI ABERTA NO TÓPICO (o "🗂 biblioteca" do menu do título abre por cima do
 * leitor): a leitura acompanha — se era ESTA a lei na tela, pula para qualquer outra que sobre no tópico (mesmo que não
 * seja a "preferida"); sem nenhuma, volta ao estado "sem lei". Era o que o "✖" do chip fazia no leitor. */
function leiAposDesligar(l, chave) {
  const dlg = $("dlgLeiSeca");
  if (!l || !leiAtual || !leiAtual.chave || !dlg || !dlg.open) return false;
  if (leisChaveComparavel(leiAtual.chave) !== leisChaveComparavel(chave)) return false;
  if (leiIdAtual === l.id) {
    const resto = leisDoTopico(leiAtual.chave);
    if (resto[0]) leiTrocarPara(resto[0].id);
    else {
      leiIdAtual = "";
      $("leiTexto").value = "";
      leiTrocarModo("editar");
      leiPintar();
    }
  } else leiPintar();
  return true;
}

/* APAGAR sabendo onde é usada */
async function leiBibApagar(l) {
  const usos = leiUsosDaLei(l, null);
  const lista = usos.slice(0, 8).map((u) => "• " + [u.disciplina, u.topico].filter(Boolean).join(" › ")).join("\n")
    + (usos.length > 8 ? "\n" + t("lei_num_mais", { n: usos.length - 8 }) : "");
  const ok = await uiConfirm(usos.length
    ? t("lei_bib_apagar_conf", { l: l.nome, t: usos.length, lista })
    : t("lei_bib_apagar_livre", { l: l.nome }));
  leiDecApagar("apagar.lei", l.nome, t("dec_lei_ref", { n: leiArtigos(l.texto || "").length, u: usos.length }),
    (l.nome || "") + " — " + t("dec_lei_ref", { n: leiArtigos(l.texto || "").length, u: usos.length }), !!ok,
    { n: leiArtigos(l.texto || "").length });
  if (!ok) return false;
  leiApagar(l.id);
  if (leiIdAtual === l.id) leiIdAtual = "";
  leiBibPintar();
  if (typeof matRender === "function") { try { matRender(); } catch (e) {} }
  toast("lei_bib_apagada");
  return true;
}

/* ---- ligar uma lei a um tópico, a partir da Biblioteca ---- */
let leiTopCtx = null;

/* todos os tópicos que o app conhece: os dos editais (mesmo sem material
 * ainda) e os que já têm resumo */
function leiTopicosDisponiveis() {
  const mapa = new Map();
  const norm = (c) => leisChaveComparavel(c);
  if (typeof editais !== "undefined" && Array.isArray(editais) && typeof lerEdital === "function") {
    editais.forEach((e) => {
      let r = null;
      try { r = lerEdital(e.texto); } catch (x) { return; }
      const cc = String(((r && r.cfg) || {}).concurso || "").trim();
      ((r && r.disciplinas) || []).forEach((d) => (d.topicos || []).forEach((tp) => {
        const chave = matChave(d.nome, tp.nome);
        if (!mapa.has(norm(chave))) mapa.set(norm(chave), { chave, disciplina: d.nome, topico: tp.nome, concurso: cc });
      }));
    });
  }
  if (typeof matListaCheia === "function") {
    try {
      matListaCheia().forEach((x) => {
        if (!x.chave || mapa.has(norm(x.chave))) return;
        mapa.set(norm(x.chave), { chave: x.chave, disciplina: x.disciplina || "", topico: x.topico || "", concurso: x.concurso || "" });
      });
    } catch (e) {}
  }
  return Array.from(mapa.values());
}

function leiTopicoAbrir(l) {
  leiTopCtx = { l, busca: "" };
  if ($("leiTopBusca")) $("leiTopBusca").value = "";
  leiTopicoPintar();
  abrirModal("dlgLeiTopico");
}

function leiTopicoPintar() {
  const c = leiTopCtx;
  if (!c) return;
  const l = leiDe(c.l.id) || c.l;
  $("leiTopTitulo").textContent = t("lei_top_titulo", { l: l.nome });
  $("leiTopBusca").placeholder = t("lei_top_busca");
  const q = leiTxtChave(c.busca);
  const ja = new Set((l.topicos || []).map((x) => leisChaveComparavel(x)));
  const todos = leiTopicosDisponiveis().filter((x) => !q
    || leiTxtChave([x.concurso, x.disciplina, x.topico].join(" ")).indexOf(q) >= 0);
  const cx = $("leiTopLista");
  cx.innerHTML = "";
  if (!todos.length) {
    const p = document.createElement("p");
    p.className = "nota";
    p.textContent = t("lei_top_vazio");
    cx.append(p);
  }
  todos.slice(0, 60).forEach((x) => {
    const li = document.createElement("div");
    li.className = "lei-bib-uso";
    const tx = document.createElement("span");
    tx.textContent = [x.concurso, x.disciplina, x.topico].filter(Boolean).join(" › ");
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn-min btn-min-ok";
    const ligada = ja.has(leisChaveComparavel(x.chave));
    b.textContent = t(ligada ? "lei_top_ja" : "lei_top_ligar");
    b.disabled = ligada;
    b.onclick = () => {
      leiLigar(l.id, x.chave);
      try { reg("LEI", "lei ligada a tópico (biblioteca)", l.nome + " · " + x.chave); } catch (e) {}
      if (typeof matRender === "function") { try { matRender(); } catch (e2) {} }
      leiTopicoPintar();
      leiBibPintar();
    };
    li.append(tx, b);
    cx.append(li);
  });
  if (todos.length > 60) {
    const p = document.createElement("p");
    p.className = "nota";
    p.textContent = t("lei_top_mais", { n: 60 });
    cx.append(p);
  }
}

/* ---- leis que parecem a mesma: escolher qual fica ---- */
let leiMesCtx = null;

function leiMesAbrir() {
  const grupos = leiDuplicadasNaBiblioteca();
  if (!grupos.length) { leiBibPintar(); return false; }
  leiMesCtx = { grupos, i: 0, manter: "" };
  leiMesPintar();
  abrirModal("dlgLeiMes");
  return true;
}

function leiMesInfo(l) {
  return t("lei_mes_info", { a: leiArtigos(l.texto).length, t: (l.topicos || []).length,
    n: Object.keys(l.notasArtigos || {}).length + (l.notasTrechos || []).length, c: String(l.texto || "").length });
}

function leiMesPintar() {
  const c = leiMesCtx;
  if (!c) return;
  const g = c.grupos[c.i].map((l) => leiDe(l.id)).filter(Boolean);
  if (g.length < 2) { leiMesProximo(); return; }
  /* sugestão: a mais ligada a tópicos; empate, a de texto maior */
  if (!c.manter || !g.some((l) => l.id === c.manter)) {
    c.manter = g.slice().sort((a, b) => ((b.topicos || []).length - (a.topicos || []).length)
      || (String(b.texto || "").length - String(a.texto || "").length))[0].id;
  }
  $("leiMesPasso").textContent = t("lei_mes_passo", { i: c.i + 1, n: c.grupos.length });
  const cx = $("leiMesLista");
  cx.innerHTML = "";
  g.forEach((l) => {
    const lb = document.createElement("label");
    lb.className = "lei-dup-op" + (c.manter === l.id ? " sel" : "");
    const r = document.createElement("input");
    r.type = "radio";
    r.name = "leiMes";
    r.value = l.id;
    r.checked = c.manter === l.id;
    r.onchange = () => { c.manter = l.id; leiMesPintar(); };
    const nome = document.createElement("span");
    nome.className = "lei-dup-op-tit";
    nome.textContent = t("lei_mes_manter") + ": " + l.nome;
    const info = document.createElement("div");
    info.className = "lei-pre-ctx";
    info.textContent = leiMesInfo(l);
    lb.append(r, nome, info);
    cx.append(lb);
  });
  const mantida = g.filter((l) => l.id === c.manter)[0];
  const maior = g.filter((l) => l.id !== c.manter
    && leiArtigos(l.texto).length > leiArtigos(mantida.texto).length)[0];
  $("leiMesAviso").hidden = !maior;
  if (maior) $("leiMesAviso").textContent = t("lei_mes_texto_maior",
    { a: leiArtigos(maior.texto).length, b: leiArtigos(mantida.texto).length });
}

function leiMesProximo() {
  const c = leiMesCtx;
  if (!c) return;
  c.i++;
  c.manter = "";
  if (c.i >= c.grupos.length) {
    leiMesCtx = null;
    $("dlgLeiMes").close();
    leiBibPintar();
    return;
  }
  leiMesPintar();
}

function leiMesConfirmar() {
  const c = leiMesCtx;
  if (!c || !c.manter) return false;
  const g = c.grupos[c.i].map((l) => l.id);
  const res = leiMesclar(c.manter, g.filter((id) => id !== c.manter));
  if (res) {
    if (leiIdAtual && g.indexOf(leiIdAtual) >= 0) leiIdAtual = c.manter;
    if (typeof matRender === "function") { try { matRender(); } catch (e) {} }
    toast("lei_mes_pronto");
  }
  leiMesProximo();
  return !!res;
}

function leiMesDistintas() {
  const c = leiMesCtx;
  if (!c) return false;
  leiMarcarDistintas(c.grupos[c.i].map((l) => l.id));
  leiMesProximo();
  return true;
}

function leiMesFechar() {
  if ($("dlgLeiMes")) $("dlgLeiMes").close();
  leiMesCtx = null;
  leiBibPintar();
}

/* =====================================================================
 * REVISAR A COLAGEM — limpeza do texto de um PDF, na criação e na atualização
 *
 * leiPreprocessar (lei-seca.js) SUGERE; esta tela mostra tudo — o que sairia
 * riscado em vermelho, o que ficaria em verde —, deixa recusar grupo a grupo
 * e item a item, e só o "finalizar" entrega o texto limpo a quem chamou.
 * Enquanto isso NADA é criado, comparado ou gravado. Junto vai a CRÍTICA da
 * numeração (leiNumeracao): artigos fora de sequência quase sempre são o
 * leitor errando, e a pessoa vê onde antes de seguir.
 * ===================================================================== */
/* (19.228.0) + "sumario" (o índice do PDF, que sai) e "quebra" (as linhas partidas pelo PDF, que se juntam) */
const LEI_PRE_GRUPOS = ["sumario", "tachado", "invisiveis", "cabecalho", "pagina", "grafia", "letras", "remissao", "quebra", "anexo"];
/* trecho colado com poucos artigos não tem sequência a criticar */
const LEI_NUMERACAO_MIN_ARTIGOS = 8;
/* (v19.24.0) A GRAVIDADE DE CADA GRUPO, a mesma cor na tela inteira e no relatório:
 *  · "apaga"     (vermelho) — linhas inteiras saem do texto: se o app errou, some conteúdo;
 *  · "estrutura" (amarelo)  — muda onde as coisas ficam: une linhas, separa anexos;
 *  · "segura"    (cinza)    — limpeza que não muda o conteúdo (riscado = texto revogado, que fica no histórico;
 *    número de página; caractere invisível; grafia de cabeçalho de artigo).
 * Os dois primeiros PRECISAM DO SEU OLHO e vêm primeiro; as limpezas seguras ficam recolhidas, já aceitas. */
const LEI_PRE_GRAVIDADE = { cabecalho: "apaga", sumario: "apaga", remissao: "estrutura", quebra: "estrutura", anexo: "estrutura",
  tachado: "segura", invisiveis: "segura", pagina: "segura", grafia: "segura", letras: "segura" };
function leiPreGravidade(g) { return LEI_PRE_GRAVIDADE[g] || "segura"; }
let leiPreCtx = null;

/* Há o que limpar OU a numeração está fora de sequência? */
function leiPreAnalisar(texto, opc) {
  const pre = leiPreprocessar(texto, opc);
  const arts = leiArtigos(texto);
  /* numeração não se critica numa lei que ALTERA: ela só cita artigos soltos */
  const num = (arts.length >= LEI_NUMERACAO_MIN_ARTIGOS && !(opc && opc.semNumeracao) && !leiEhAlteradora(texto))
    ? leiNumeracao(arts) : { problemas: [], graves: [] };
  return { pre, num, deve: pre.mudancas.length > 0 || num.graves.length > 0 };
}

/* os problemas de numeração já escritos em frase, na ordem do texto */
function leiNumeracaoLinhas(problemas) {
  return (problemas || []).map((p) => ({
    gravidade: p.gravidade,
    texto: t("lei_num_" + p.tipo, { n: p.numCru, l: p.linha, de: p.de || "—",
      f: (p.faltam || []).join(", ") + ((p.nFaltam || 0) > (p.faltam || []).length ? "…" : "") }),
  }));
}

function leiRevisarColagemAbrir(ctx) {
  leiPreCtx = Object.assign({ modo: "criar", decisoes: {}, ajRec: {} }, ctx);
  if (leiPreCtx.modo === "criar" && typeof leiNovaEtapa === "function") leiNovaEtapa("limpeza");
  leiPreAvisar("");
  leiPreCtx.texto = String(leiPreCtx.texto == null ? "" : leiPreCtx.texto).replace(/\r\n?/g, "\n");
  /* (19.162.0) o texto como veio fica guardado; as correções à mão vão por cima dele */
  if (typeof leiCorrIniciar === "function") leiCorrIniciar(leiPreCtx);
  if (typeof leiCorrPendente !== "undefined") leiCorrPendente = null;
  leiPreSugestoes();
  leiPrePintar();
  abrirModal("dlgLeiPre");
  try {
    leiReg(leiPreCtx.modo === "atualizar" ? "atualizacao" : "gravar", "revisão da colagem aberta",
      leiPreCtx.pre.mudancas.length + " mudanças sugeridas: "
      + LEI_PRE_GRUPOS.map((g) => g + " " + leiPreCtx.pre.mudancas.filter((m) => m.grupo === g).length)
          .filter((x) => !/ 0$/.test(x)).join(" · ")
      + ((leiPreCtx.pre.blocos || []).length ? " · " + leiPreCtx.pre.blocos.length + " bloco(s) de alteração de outras leis mantido(s) como vieram" : "")
      + ((leiPreCtx.pre.identificadores || []).length ? " · " + leiPreCtx.pre.identificadores.length + " identificador(es) revogado(s) mantido(s) (informativo, sem decisão)" : ""));
  } catch (e) {}
}

/* tudo começa ACEITO — é a sugestão do app —, e anexos começam "separar" */
function leiPreDecisaoPadrao(m) { return m.grupo === "anexo" ? "separar" : !m.mantido; }
function leiPreSugestoes() {
  const c = leiPreCtx;
  if (!c) return;
  c.decisoes = {};
  c.pre.mudancas.forEach((m) => { c.decisoes[m.id] = leiPreDecisaoPadrao(m); });
}

function leiPreAceita(c, m) {
  const d = c.decisoes[m.id];
  return m.grupo === "anexo" ? (d === "separar" || d === "descartar") : !!d;
}

/* O CONTEÚDO DE UM ANEXO, para quem vai decidir o que fazer com ele. Antes a tela dizia só "ANEXO IV · 6830
 * caracteres" e pedia para escolher entre guardar, manter ou descartar: a pessoa confirmava 29 anexos sem ver
 * nenhum. Agora cada um mostra uma amostra e abre o texto inteiro (recolhido, e continua aberto ao repintar). */
function leiPreLinhasDaColagem(c) {
  if (!c._linhas) c._linhas = String(c.texto || "").split("\n");
  return c._linhas;
}
function leiPreAnexoVerEl(c, m) {
  const det = document.createElement("details");
  det.className = "lei-pre-anexo-ver";
  c.anexoAberto = c.anexoAberto || {};
  det.open = !!c.anexoAberto[m.id];
  const sm = document.createElement("summary");
  const nl = m.linhas[1] - m.linhas[0] + 1;
  sm.textContent = t("lei_pre_anexo_ver" + (nl === 1 ? "_1" : ""), { n: nl });
  const box = document.createElement("div");
  box.className = "lei-pre-anexo-txt";
  const encher = () => {
    if (box._pronto) return;
    box._pronto = true;
    box.textContent = leiPreLinhasDaColagem(c).slice(m.linhas[0] - 1, m.linhas[1]).join("\n");
  };
  det.ontoggle = () => { c.anexoAberto[m.id] = det.open; if (det.open) encher(); };
  det.encher = encher;
  det.append(sm, box);
  if (det.open) encher();
  return det;
}

/* =====================================================================
 * (19.107.0) A JANELA DO TEXTO EM CADA SUGESTÃO
 *
 * Antes cada sugestão mostrava só a linha solta ("aparece 3 vezes (linhas 3057, 3069, 3105)", a linha riscada e o
 * "ficará:") e uma caixa de marcar: para decidir era preciso LER a explicação e imaginar onde aquilo estava. Agora a
 * sugestão mostra o TRECHO DO TEXTO onde ela age, com as linhas de cima e de baixo, e a parte afetada PINTADA:
 *   · vermelho riscado = sai do texto       · verde = entra (ou fica assim)
 *   · laranja sublinhado = junta à linha de cima   · roxo = trecho de outra lei (protegido, a limpeza não mexe)
 * "marcado" mostra a sugestão pintada; "como fica" mostra o trecho com a SUA escolha de agora. A linha repetida mostra
 * uma ocorrência por vez (1, 2, 3…), cada uma com o artigo onde está e se há um número de página perto — a prova de que
 * é cabeçalho de página. A caixa de marcar virou dois botões com o nome da ação ("Tirar as 3" / "Manter").
 * ===================================================================== */
const LEI_PRE_JAN_CTX = 2;          /* linhas com texto antes e depois do trecho */
const LEI_PRE_JAN_LARG = 260;       /* caracteres de uma linha-alvo à vista (centrada na parte pintada) */
const LEI_PRE_JAN_CTX_LARG = 150;   /* e de uma linha de contexto */
const LEI_PRE_JAN_MAX_ALVO = 6;     /* linhas-alvo à vista numa corrida de riscados */
const LEI_PRE_OCORRENCIAS = ["cabecalho", "pagina", "invisiveis"];
/* as linhas (1..) que estão dentro de um trecho citado de outra lei (protegidas da limpeza) */
function leiPreProtegidas(c) {
  if (!c._prot) {
    const s = new Set();
    ((c.pre && c.pre.blocos) || []).forEach((b) => {
      if (b.recusado) return;
      (b.trechos || []).forEach((tr) => { for (let k = tr.ini; k <= tr.fim; k++) s.add(k); });
    });
    c._prot = s;
  }
  return c._prot;
}
function leiPreSemInvisiveis(s) { return typeof LEI_RE_INVISIVEIS !== "undefined" ? String(s).replace(LEI_RE_INVISIVEIS, "") : String(s); }
/* a linha como se lê: sem as marcas do riscado (o texto fica) e sem caracteres invisíveis */
function leiPreLinhaLimpa(s) { return leiPreSemInvisiveis(leiTirarTachado(String(s == null ? "" : s), false)); }
/* as linhas COM TEXTO vizinhas de n (para cima, dir = -1; para baixo, dir = 1) */
function leiPreVizinhas(L, n, dir, quantas) {
  const out = [];
  for (let k = n + dir; k >= 1 && k <= L.length && out.length < quantas; k += dir) if (String(L[k - 1]).trim()) out.push(k);
  return dir < 0 ? out.reverse() : out;
}
/* o pedaço que muda entre duas versões da mesma linha, em palavras inteiras: { pre, a, b, suf } */
function leiPreDiff(a, b) {
  a = String(a == null ? "" : a); b = String(b == null ? "" : b);
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  let j = 0;
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  while (i > 0 && !/\s/.test(a[i - 1])) i--;
  while (j > 0 && !/\s/.test(a[a.length - j])) j--;
  return { pre: a.slice(0, i), a: a.slice(i, a.length - j), b: b.slice(i, b.length - j), suf: a.slice(a.length - j) };
}
/* uma linha longa vira uma janela em volta da primeira parte pintada (contexto: o fim da de cima, o começo da de baixo) */
function leiPreCortarPartes(partes, larg, onde) {
  const total = partes.reduce((a, p) => a + p.t.length, 0);
  if (total <= larg) return partes;
  let ini;
  if (onde === "antes") ini = total - larg;
  else if (onde === "depois") ini = 0;
  else {
    let pos = 0, foco = 0;
    for (const p of partes) { if (p.k) { foco = pos; break; } pos += p.t.length; }
    ini = Math.max(0, Math.min(foco - 60, total - larg));
  }
  const fim = ini + larg;
  const out = [];
  let pos = 0;
  partes.forEach((p) => {
    const a = Math.max(ini, pos), b = Math.min(fim, pos + p.t.length);
    if (b > a) out.push({ t: p.t.slice(a - pos, b - pos), k: p.k });
    pos += p.t.length;
  });
  if (ini > 0) out.unshift({ t: "…", k: "" });
  if (fim < total) out.push({ t: "…", k: "" });
  return out;
}
/* os caracteres invisíveis de uma linha, à vista: cada um vira "◌" pintado de "sai" */
function leiPrePartesInvisiveis(orig) {
  const limpo = leiPreSemInvisiveis(orig);
  const out = [];
  let j = 0, buf = "";
  for (let i = 0; i < orig.length; i++) {
    if (j < limpo.length && orig[i] === limpo[j]) { buf += orig[i]; j++; continue; }
    if (buf) { out.push({ t: buf, k: "" }); buf = ""; }
    out.push({ t: "◌", k: "sai" });
  }
  if (buf) out.push({ t: buf, k: "" });
  return out;
}
/* uma linha riscada: o que está entre ~~ sai */
function leiPrePartesRiscado(linha) {
  const s = leiPreSemInvisiveis(String(linha == null ? "" : linha));
  const out = [];
  let k = 0;
  s.replace(/~~([^~\n]+?)~~/g, (m, x, off) => {
    if (off > k) out.push({ t: s.slice(k, off), k: "" });
    out.push({ t: x, k: "sai" });
    k = off + m.length;
    return m;
  });
  if (k < s.length) out.push({ t: s.slice(k), k: "" });
  return out;
}
/* a linha corrigida de uma sugestão de grafia ou de letras (inteira, não só a prévia) */
function leiPreLinhaCorrigida(m, orig) {
  let novo = null;
  try {
    if (m.grupo === "grafia") novo = m.novo || leiGrafiaDaLinha(orig, { manterAspas: !!m.manterAspas });
    else if (m.grupo === "letras") novo = leiDesdobrarLetras(orig) || leiDesespacarNota(orig);
  } catch (e) { novo = null; }
  return novo === null || novo === undefined ? null : String(novo);
}
/* AS EVIDÊNCIAS de uma linha que o app quer tirar como cabeçalho: o artigo onde ela está e se há número de página perto */
function leiPreProvas(c, m, n) {
  const L = leiPreLinhasDaColagem(c);
  const out = [];
  if (m.grupo !== "cabecalho" && m.grupo !== "pagina") return out;
  if (m.grupo === "cabecalho") {
    const pags = new Set(((c.pre.mudancas || []).find((x) => x.grupo === "pagina") || { linhas: [] }).linhas);
    let perto = false;
    for (let k = Math.max(1, n - 6); k <= Math.min(L.length, n + 6); k++) {
      if (k !== n && (pags.has(k) || /^\s*\d{1,4}\s*$/.test(String(L[k - 1])))) { perto = true; break; }
    }
    out.push({ cls: perto ? "ok" : "aviso", txt: t(perto ? "lei_pre_prova_pagina" : "lei_pre_prova_sem_pagina") });
  }
  let art = "";
  for (let k = n - 1; k >= 1 && k >= n - 400; k--) {
    const a = leiCasarArtigo(leiPreLinhaLimpa(L[k - 1]));
    if (a) { art = typeof leiNumCruLimpo === "function" ? leiNumCruLimpo(a[1]) : a[1]; break; }
  }
  out.push({ cls: "", txt: art ? t("lei_pre_prova_art", { a: art }) : t("lei_pre_prova_inicio") });
  return out;
}
/* O MODELO DA JANELA: as linhas do trecho, com as partes pintadas.
 *   itens: [m] (uma sugestão) ou a cadeia de remissões; vista: "marcado" | "fica"; oc: a ocorrência (linha repetida)
 *   => { linhas: [{ n, partes:[{t,k}], alvo } | { corte: n } ], provas, mais, igual } */
function leiPreJanelaModelo(c, itens, vista, oc) {
  const L = leiPreLinhasDaColagem(c);
  const prot = leiPreProtegidas(c);
  const m = itens[0];
  const g = m.grupo;
  const fica = vista === "fica";
  const aceitas = itens.filter((x) => leiPreAceita(c, x)).length;
  const ctx = (n, onde) => ({ n, alvo: false, partes: leiPreCortarPartes([{ t: leiPreLinhaLimpa(L[n - 1]), k: prot.has(n) ? "prot" : "" }], LEI_PRE_JAN_CTX_LARG, onde) });
  const alvo = (n, partes) => ({ n, alvo: true, partes: leiPreCortarPartes(partes.filter((p) => p.t), LEI_PRE_JAN_LARG) });
  const semMarca = (partes) => partes.map((p) => ({ t: p.t, k: p.k === "prot" ? "prot" : "" }));
  const out = [];
  let provas = [], mais = 0;
  if (g === "anexo") {
    const ini = m.linhas[0], fim = m.linhas[1];
    const legivel = (x) => { const s0 = leiPreLinhaLimpa(x); let r = null; try { r = leiDesdobrarLetras(s0) || leiDesespacarNota(s0); } catch (e) { r = null; } return r || s0; };
    leiPreVizinhas(L, ini, -1, LEI_PRE_JAN_CTX).forEach((n) => out.push(ctx(n, "antes")));
    const nums = [];
    for (let k = ini; k <= fim; k++) if (String(L[k - 1]).trim()) nums.push(k);
    const d = c.decisoes[m.id];
    if (fica && d === "descartar") { out.push({ corte: nums.length }); return { linhas: out, provas, mais: 0, igual: false }; }
    if (fica && d === "separar") out.push({ sep: t("lei_pre_jan_anexo_sep") });
    nums.slice(0, 3).forEach((n) => out.push(alvo(n, [{ t: legivel(L[n - 1]), k: fica ? "" : "anexo" }])));
    return { linhas: out, provas, mais: Math.max(0, nums.length - 3), maisChave: "lei_pre_jan_mais_anexo", igual: false,
      nota: fica && d === "manter" ? t("lei_pre_jan_anexo_dentro") : "" };
  }
  if (g === "remissao") {
    const anc = m.ancora || Math.max(1, m.linhas[0] - 1);
    leiPreVizinhas(L, anc, -1, LEI_PRE_JAN_CTX - 1).forEach((n) => out.push(ctx(n, "antes")));
    const linhaAnc = { n: anc, alvo: false, partes: [{ t: leiPreLinhaLimpa(L[anc - 1]), k: "" }] };
    out.push(linhaAnc);
    let atual = linhaAnc;
    itens.forEach((x) => {
      const n = x.linhas[0];
      const tx = leiPreLinhaLimpa(L[n - 1]).trim();
      if (fica && leiPreAceita(c, x)) { atual.partes.push({ t: " ", k: "" }, { t: tx, k: "junta" }); return; }
      atual = { n, alvo: true, partes: [{ t: tx, k: fica ? "" : "junta" }] };
      out.push(atual);
    });
    out.forEach((r, i) => { if (r.n === anc || r.alvo) out[i] = Object.assign({}, r, { partes: leiPreCortarPartes(r.partes, LEI_PRE_JAN_LARG * (r.n === anc && fica ? 2 : 1), r.n === anc && !fica ? "antes" : undefined) }); });
    const ult = itens[itens.length - 1].linhas[0];
    leiPreVizinhas(L, ult, 1, LEI_PRE_JAN_CTX).forEach((n) => out.push(ctx(n, "depois")));
    return { linhas: out, provas, mais, igual: fica && !aceitas };
  }
  if (g === "sumario") {
    const nums = (m.linhas || []).filter((n) => String(L[n - 1]).trim());
    leiPreVizinhas(L, m.linhas[0], -1, LEI_PRE_JAN_CTX).forEach((n) => out.push(ctx(n, "antes")));
    if (fica && aceitas) out.push({ corte: nums.length });
    else nums.slice(0, LEI_PRE_JAN_MAX_ALVO).forEach((n) => out.push(alvo(n, [{ t: leiPreLinhaLimpa(L[n - 1]), k: fica ? "" : "sai" }])));
    leiPreVizinhas(L, m.linhas[m.linhas.length - 1], 1, LEI_PRE_JAN_CTX).forEach((n) => out.push(ctx(n, "depois")));
    return { linhas: out, provas, mais: fica && aceitas ? 0 : Math.max(0, nums.length - LEI_PRE_JAN_MAX_ALVO), maisChave: "lei_pre_jan_mais_sumario", igual: fica && !aceitas };
  }
  if (g === "quebra") {
    (m.pares || []).slice(0, 3).forEach((p, q) => {
      if (q) out.push({ sep: "⋯" });
      const a = leiPreLinhaLimpa(L[p[0] - 1]).trim(), b = leiPreLinhaLimpa(L[p[1] - 1]).trim();
      if (fica && aceitas) out.push({ n: p[0], alvo: true, partes: leiPreCortarPartes([{ t: a, k: "" }, { t: " ", k: "" }, { t: b, k: "junta" }], LEI_PRE_JAN_LARG * 2) });
      else { out.push(ctx(p[0], "antes")); out.push(alvo(p[1], [{ t: b, k: fica ? "" : "junta" }])); }
    });
    return { linhas: out, provas, mais: Math.max(0, (m.pares || []).length - 3), maisChave: "lei_pre_jan_mais_quebra", igual: fica && !aceitas };
  }
  let alvos;
  if (LEI_PRE_OCORRENCIAS.indexOf(g) >= 0) alvos = [m.linhas[Math.max(0, Math.min(oc || 0, m.linhas.length - 1))]];
  else if (g === "tachado") { alvos = (m.linhas || []).filter((n) => String(L[n - 1]).trim()); mais = Math.max(0, alvos.length - LEI_PRE_JAN_MAX_ALVO); alvos = alvos.slice(0, LEI_PRE_JAN_MAX_ALVO); }
  else alvos = [m.linhas[0]];
  if (g === "cabecalho" || g === "pagina") provas = leiPreProvas(c, m, alvos[0]);
  leiPreVizinhas(L, alvos[0], -1, LEI_PRE_JAN_CTX).forEach((n) => out.push(ctx(n, "antes")));
  const aceita = aceitas > 0;
  let cortadas = 0;
  const fechaCorte = () => { if (cortadas) { out.push({ corte: cortadas }); cortadas = 0; } };
  alvos.forEach((n, i) => {
    if (i > 0) {
      /* entre duas linhas-alvo de uma corrida: só linhas em branco (não se mostram) */
    }
    const raw = L[n - 1];
    let marcado, depois;
    if (g === "cabecalho" || g === "pagina") {
      marcado = [{ t: leiPreLinhaLimpa(raw), k: "sai" }];
      depois = null;
    } else if (g === "invisiveis") {
      const orig = leiTirarTachado(String(raw), false);
      marcado = leiPrePartesInvisiveis(orig);
      depois = [{ t: leiPreSemInvisiveis(orig), k: "" }];
    } else if (g === "tachado") {
      marcado = leiPrePartesRiscado(raw);
      const rot = m.cabecalhos && m.cabecalhos[n];
      const r = rot ? leiTirarTachadoComCabecalho(leiPreSemInvisiveis(raw), rot) : leiTirarTachado(leiPreSemInvisiveis(raw), true);
      depois = String(r).trim() ? [{ t: r, k: rot ? "entra" : "" }] : null;
    } else {
      const orig = leiPreLinhaLimpa(raw);
      const novo = leiPreLinhaCorrigida(m, orig);
      const d = novo !== null ? leiPreDiff(orig, novo) : leiPreDiff(m.antes, m.depois);
      marcado = [{ t: d.pre, k: "" }, { t: d.a, k: "sai" }, { t: d.b, k: "entra" }, { t: d.suf, k: "" }];
      depois = [{ t: d.pre, k: "" }, { t: d.b, k: "entra" }, { t: d.suf, k: "" }];
    }
    if (!fica) { out.push(alvo(n, marcado)); return; }
    if (!aceita) { out.push(alvo(n, semMarca(marcado.filter((p) => p.k !== "entra")).map((p) => ({ t: p.t === "◌" ? "" : p.t, k: p.k })))); return; }
    if (depois === null) { cortadas++; return; }
    fechaCorte();
    out.push(alvo(n, depois));
  });
  fechaCorte();
  leiPreVizinhas(L, alvos[alvos.length - 1], 1, LEI_PRE_JAN_CTX).forEach((n) => out.push(ctx(n, "depois")));
  return { linhas: out, provas, mais, igual: fica && !aceita };
}
/* a janela como texto, para o relatório: [-sai-] [+entra+] [^junta^] {outra lei} [#anexo#] */
function leiPreJanelaTexto(c, itens, vista, oc) {
  const mod = leiPreJanelaModelo(c, itens, vista || "marcado", oc || 0);
  const marca = (p) => (p.k === "sai" ? "[-" + p.t + "-]" : p.k === "entra" ? "[+" + p.t + "+]" : p.k === "junta" ? "[^" + p.t + "^]" : p.k === "prot" ? "{" + p.t + "}" : p.k === "anexo" ? "[#" + p.t + "#]" : p.t);
  return mod.linhas.map((r) => (r.corte ? "        ✂ " + r.corte + " linha(s) tirada(s)" : r.sep ? "        ── " + r.sep
    : "        " + String(r.n).padStart(5, " ") + (r.alvo ? " ▸ " : " | ") + r.partes.map(marca).join("").replace(/\s+/g, " ").slice(0, 220)))
    .concat(mod.mais ? ["        … e mais " + mod.mais + (itens[0].grupo === "anexo" ? " linha(s) do anexo" : itens[0].grupo === "sumario" ? " linha(s) do sumário" : itens[0].grupo === "quebra" ? " junção(ões)" : " linha(s) riscada(s)")] : [])
    .concat(mod.nota ? ["        (" + mod.nota + ")"] : []);
}
function leiPreJanelaEl(c, itens) {
  const m = itens[0];
  const id = m.id;
  c.janVista = c.janVista || {};
  c.janOc = c.janOc || {};
  const box = document.createElement("div");
  box.className = "lei-pre-jan";
  box.id = "leiPreJan_" + id;
  const el = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt !== undefined) x.textContent = txt; return x; };
  const pintar = () => {
    box.innerHTML = "";
    const vista = c.janVista[id] === "fica" ? "fica" : "marcado";
    const nOc = LEI_PRE_OCORRENCIAS.indexOf(m.grupo) >= 0 ? (m.linhas || []).length : 1;
    const oc = Math.max(0, Math.min(c.janOc[id] || 0, nOc - 1));
    const mod = leiPreJanelaModelo(c, itens, vista, oc);
    const cab = el("div", "lei-pre-jan-cab");
    if (nOc > 1) {
      for (let k = 0; k < Math.min(nOc, 8); k++) {
        const b = el("button", "lei-pre-ocor" + (k === oc ? " on" : ""), String(k + 1));
        b.type = "button";
        b.id = "leiPreOc_" + id + "_" + k;
        b.title = t("lei_pre_ocor_tip", { i: k + 1, n: nOc, l: m.linhas[k] });
        b.setAttribute("aria-pressed", k === oc ? "true" : "false");
        b.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); c.janOc[id] = k; pintar(); };
        cab.append(b);
      }
      if (nOc > 8) cab.append(el("span", "lei-pre-jan-nota-cab", t("lei_pre_ocor_mais", { n: nOc - 8 })));
    }
    mod.provas.forEach((p) => cab.append(el("span", "lei-pre-prova" + (p.cls ? " " + p.cls : ""), p.txt)));
    const vs = el("span", "lei-pre-vista");
    vs.title = t("lei_pre_vista_tip");
    [["marcado", "lei_pre_vista_marcado"], ["fica", "lei_pre_vista_fica"]].forEach(([v, k]) => {
      const b = el("button", vista === v ? "on" : "", t(k));
      b.type = "button";
      b.id = "leiPreVista_" + id + "_" + v;
      b.setAttribute("aria-pressed", vista === v ? "true" : "false");
      b.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); c.janVista[id] = v; pintar(); };
      vs.append(b);
    });
    cab.append(vs);
    box.append(cab);
    const corpo = el("div", "lei-pre-jan-txt");
    mod.linhas.forEach((r) => {
      if (r.corte) { corpo.append(el("span", "lei-pre-jan-corte", t("lei_pre_jan_corte", { n: r.corte }))); return; }
      if (r.sep) { corpo.append(el("span", "lei-pre-jan-sep", r.sep)); return; }
      const l = el("span", "lei-pre-jan-l" + (r.alvo ? " alvo" : ""));
      l.append(el("span", "lei-pre-jan-n", String(r.n)));
      r.partes.forEach((p) => {
        if (!p.t) return;
        if (!p.k) { l.append(document.createTextNode(p.t)); return; }
        const s = el("span", "lei-pre-" + p.k, p.t);
        if (p.t === "◌") s.title = t("lei_pre_jan_invis_tip");
        l.append(s);
      });
      /* (19.162.0) o ✎ da linha e a caixa de edição aberta nela (lei-correcoes.js) */
      if (typeof leiCorrLinhaEl === "function" && r.n) leiCorrLinhaEl(c, l, r.n, corpo, box.id); else corpo.append(l);
    });
    if (mod.mais) corpo.append(el("span", "lei-pre-jan-nota", t(mod.maisChave || "lei_pre_jan_mais", { n: mod.mais })));
    if (mod.nota) corpo.append(el("span", "lei-pre-jan-nota", mod.nota));
    if (mod.igual) corpo.append(el("span", "lei-pre-jan-nota", t("lei_pre_jan_igual")));
    box.append(corpo);
    /* (19.162.0) a barra da seleção (Riscar · Tirar o risco · Separar · Juntar), escondida até selecionar aqui */
    if (typeof leiCorrBarraSelEl === "function") leiCorrBarraSelEl(c, box);
  };
  box.pintar = pintar;
  pintar();
  return box;
}
/* =====================================================================
 * (19.108.0) O TOPO ENXUTO DA REVISÃO
 *   · TRÊS NÚMEROS no lugar do parágrafo de abertura, da linha do contador e dos atalhos por grupo: o que é para você
 *     decidir (o que apaga linhas ou muda a estrutura), os avisos do "como a lei vai ficar" e as já aceitas. Cada um
 *     leva ao lugar dele;
 *   · O MAPA DO TEXTO: uma faixa com o texto inteiro e uma marca (na cor da gravidade) onde cada sugestão age — os
 *     trechos de outras leis em roxo e os anexos em azul. Um toque leva até a sugestão (e à ocorrência certa);
 *   · a explicação de cada grupo fica no "ⓘ", fechada.
 * ===================================================================== */
function leiPreEl(tag, cls, txt) { const x = document.createElement(tag); if (cls) x.className = cls; if (txt !== undefined) x.textContent = txt; return x; }
function leiPreRolarAte(alvo) { try { if (alvo && alvo.scrollIntoView) alvo.scrollIntoView({ block: "start" }); } catch (e) {} }
function leiPreNumsPintar(c, o) {
  const box = $("leiPreResumo");
  if (!box) return;
  box.innerHTML = "";
  const total = c.pre.mudancas.length;
  box.title = o.soNum ? "" : t("lei_pre_resumo", { n: total, a: o.aceitas }) + (o.nRever ? " · " + t("lei_pre_resumo_rever", { r: o.nRever }) : "");
  const peca = (cls, num, rot, id, faz) => {
    const b = leiPreEl("button", "lei-pre-num-t " + cls);
    b.type = "button";
    b.id = id;
    b.append(leiPreEl("b", "", String(num)), leiPreEl("span", "", rot));
    b.onclick = faz;
    box.append(b);
  };
  if (!o.soNum) peca(o.nRever ? "decidir" : "ok", o.nRever, t("lei_pre_num_decidir"), "btnLeiPreNumDecidir",
    () => leiPreRolarAte(o.rever.length ? $("leiPreGrupo_" + o.rever[0].g) : $("leiPreLista")));
  const conf = (o.como && o.como.conferir) || [];
  peca(conf.length ? (conf.some((p) => p.gravidade === "grave") ? "grave" : "aviso") : "ok", conf.length, t(conf.length === 1 ? "lei_pre_num_avisos_1" : "lei_pre_num_avisos"), "btnLeiPreNumAvisos",
    () => leiPreRolarAte($("leiPreComo") && !$("leiPreComo").hidden ? $("leiPreComo") : $("leiPreNumeracao")));
  if (!o.soNum) peca("aceitas", o.aceitas, t("lei_pre_num_aceitas", { n: total }), "btnLeiPreNumAceitas", () => {
    if ($("leiPreSeguras")) { c.segurasAbertas = true; $("leiPreSeguras").open = true; leiPreRolarAte($("leiPreSeguras")); }
    else leiPreRolarAte($("leiPreLista"));
  });
}
/* levar a pessoa até uma sugestão: abre o que estiver fechado, escolhe a ocorrência certa e destaca o cartão */
function leiPreIrPara(c, m, linha) {
  if (leiPreGravidade(m.grupo) === "segura" && $("leiPreSeguras")) { c.segurasAbertas = true; $("leiPreSeguras").open = true; }
  const det = $("leiPreDet_" + m.grupo);
  if (det) { c.gruposAbertos = c.gruposAbertos || {}; c.gruposAbertos[m.grupo] = true; det.open = true; }
  let alvo = $("leiPreItem_" + m.id);
  if (!alvo && m.grupo === "remissao") {
    const k = leiPreCadeias(c.pre.mudancas.filter((x) => x.grupo === "remissao")).find((q) => q.some((x) => x.id === m.id));
    if (k) alvo = $("leiPreCadeia_" + k[0].id);
  }
  if (LEI_PRE_OCORRENCIAS.indexOf(m.grupo) >= 0 && linha) {
    const i = (m.linhas || []).indexOf(linha);
    if (i >= 0) { c.janOc = c.janOc || {}; c.janOc[m.id] = i; const jan = $("leiPreJan_" + m.id); if (jan && jan.pintar) jan.pintar(); }
  }
  if (alvo) {
    try { if (alvo.scrollIntoView) alvo.scrollIntoView({ block: "center" }); } catch (e) {}
    if (alvo.classList) {
      alvo.classList.add("lei-pre-foco");
      if (typeof setTimeout === "function") { const tm = setTimeout(() => alvo.classList.remove("lei-pre-foco"), 1600); if (tm && tm.unref) tm.unref(); }
    }
  }
  return alvo;
}
const LEI_PRE_MAPA_CASAS = 100;
function leiPreMapaPintar(c, soNum) {
  const box = $("leiPreMapa");
  if (!box) return;
  box.innerHTML = "";
  const mud = (c.pre && c.pre.mudancas) || [];
  if (soNum || !mud.length) { box.hidden = true; return; }
  box.hidden = false;
  const total = Math.max(1, leiPreLinhasDaColagem(c).length);
  const pos = (ln) => Math.max(0, Math.min(99.4, ((ln - 1) / total) * 100));
  const cab = leiPreEl("div", "lei-pre-mapa-cab");
  cab.append(leiPreEl("span", "lei-pre-mapa-tit", t("lei_pre_mapa_tit", { n: total })), leiPreEl("span", "lei-pre-mapa-dica", t("lei_pre_mapa_dica")));
  const barra = leiPreEl("div", "lei-pre-mapa-barra");
  barra.id = "leiPreMapaBarra";
  const faixa = (ini, fim, cls, titulo, faz) => {
    const f = leiPreEl("button", "lei-pre-mapa-f " + cls);
    f.type = "button";
    f.style.left = pos(ini).toFixed(2) + "%";
    f.style.width = Math.max(0.6, ((fim - ini + 1) / total) * 100).toFixed(2) + "%";
    f.title = titulo;
    f.setAttribute("aria-label", titulo);
    if (faz) f.onclick = faz;
    barra.append(f);
  };
  ((c.pre && c.pre.blocos) || []).forEach((b) => {
    if (b.recusado) return;
    (b.trechos || []).forEach((tr) => faixa(tr.ini, tr.fim, "prot", t("lei_pre_mapa_prot", { a: tr.ini, b: tr.fim }), () => leiPreRolarAte($("leiPreGrupo_alteracao"))));
  });
  mud.filter((m) => m.grupo === "sumario").forEach((m) => faixa(m.ini, m.fim, "sumario", t("lei_pre_mapa_sumario", { i: m.ini, f: m.fim, n: m.ocorrencias }), () => leiPreIrPara(c, m)));
  mud.filter((m) => m.grupo === "anexo").forEach((m) => faixa(m.linhas[0], m.linhas[1], "anexo", t("lei_pre_mapa_anexo", { a: m.titulo, i: m.linhas[0], f: m.linhas[1] }), () => leiPreIrPara(c, m)));
  /* uma casa por 1% do texto; em cada uma, a sugestão mais grave (e quantas há ali) */
  const peso = { apaga: 3, estrutura: 2, segura: 1 };
  const casas = {};
  mud.forEach((m) => {
    if (m.grupo === "anexo" || m.grupo === "sumario") return;
    const lns = LEI_PRE_OCORRENCIAS.indexOf(m.grupo) >= 0 ? (m.linhas || []) : [(m.linhas || [])[0]];
    lns.forEach((ln) => {
      if (!ln) return;
      const k = Math.min(LEI_PRE_MAPA_CASAS - 1, Math.floor(pos(ln)));
      const gv = leiPreGravidade(m.grupo);
      const x = casas[k] || (casas[k] = { n: 0, m, ln, gv });
      x.n++;
      if (peso[gv] > peso[x.gv]) { x.m = m; x.ln = ln; x.gv = gv; }
    });
  });
  Object.keys(casas).forEach((k) => {
    const x = casas[k];
    const b = leiPreEl("button", "lei-pre-mapa-m " + x.gv);
    b.type = "button";
    b.id = "leiPreMapaM_" + k;
    b.style.left = k + "%";
    b.title = t(x.n > 1 ? "lei_pre_mapa_marca_n" : "lei_pre_mapa_marca", { g: t("lei_pre_curto_" + x.m.grupo), l: x.ln, n: x.n });
    b.setAttribute("aria-label", b.title);
    b.onclick = () => leiPreIrPara(c, x.m, x.ln);
    barra.append(b);
  });
  box.append(cab, barra);
}
/* a explicação de um grupo, fechada atrás do "ⓘ" (continua no texto do cartão para quem a abrir) */
function leiPreAjudaEl(c, cab, card, chave, texto) {
  c.ajudaAberta = c.ajudaAberta || {};
  const aj = leiPreEl("div", "lei-pre-ajuda", texto);
  aj.id = "leiPreAjuda_" + chave;
  aj.hidden = !c.ajudaAberta[chave];
  const b = leiPreEl("button", "lei-pre-info", "ⓘ");
  b.type = "button";
  b.id = "btnLeiPreInfo_" + chave;
  b.title = t("lei_pre_info_tip");
  b.setAttribute("aria-label", t("lei_pre_info_tip"));
  b.setAttribute("aria-expanded", aj.hidden ? "false" : "true");
  b.onclick = (ev) => {
    if (ev && ev.stopPropagation) ev.stopPropagation();
    c.ajudaAberta[chave] = !c.ajudaAberta[chave];
    aj.hidden = !c.ajudaAberta[chave];
    b.setAttribute("aria-expanded", aj.hidden ? "false" : "true");
  };
  cab.append(b);
  card.append(aj);
  return aj;
}
/* A SEQUÊNCIA EM VOLTA de um ponto da numeração: os números de antes e de depois, o fora do lugar pintado */

/* =====================================================================
 * (19.157.0) CONSERTAR O PROBLEMA ONDE ELE APARECE
 *
 * O RELATO (LC 116/2003, do Planalto): "Art. 8o-A" e "Art. 8º-B" não eram lidos (o ordinal antes da letra); o Art. 9
 * que vinha depois parecia voltar na numeração, virava "remissão", era juntado à linha de cima e SUMIA; e a "Lista de
 * serviços anexa à Lei Complementar nº 116" ficava dentro do Art. 10 (29 mil caracteres). A tela dizia que havia
 * problema, mas não dizia a causa nem como corrigir — e o trecho do texto vinha numa caixinha com rolagem própria.
 *
 * AGORA, em cada problema de numeração:
 *  · a CAUSA PROVÁVEL: a sugestão aceita que junta um "Art. N" (com N na faixa do problema) à linha de cima — com o
 *    botão "É artigo — não juntar", que recusa aquela sugestão e refaz a conta na hora;
 *  · o TRECHO do texto ali mesmo: duas linhas antes e depois, sem rolagem dentro de rolagem, e "mostrar mais linhas".
 * E no "Art. N ficaria com X mil caracteres": as linhas com cara de TÍTULO dentro dele ("Lista…", "Tabela…", "ANEXO…"),
 * cada uma com "Separar daqui como anexo" — o anexo entra no grupo Anexos, onde dá para voltar a "manter".
 * ===================================================================== */
function leiPreBaseNum(num) { const o = leiNumOrdem(num); return o >= 999999 ? null : Math.floor(o / 100); }
/* as sugestões aceitas que juntam um "Art. N" à linha de cima, com N na faixa do problema */
function leiPreCausasNum(c, q) {
  const L = String(c.texto || "").split("\n");
  const n = leiPreBaseNum(q.numCru), de = leiPreBaseNum(q.de);
  const faltam = (q.faltam || []).map(Number);
  let lo = null, hi = null;
  if (n != null && de != null) { lo = Math.min(n, de); hi = Math.max(n, de); }
  return (c.pre.mudancas || []).filter((m) => m.grupo === "remissao" && leiPreAceita(c, m)).map((m) => {
    const l = (m.linhas || [])[0];
    const txt = leiPreLinhaLimpa(L[(l || 1) - 1] || "").trim();
    const mm = txt.match(/^[\s>*]*Art\.?\s*(\d{1,4})/i);
    return mm ? { m, linha: l, txt, num: Number(mm[1]) } : null;
  }).filter((x) => x && (faltam.indexOf(x.num) >= 0 || (lo != null && x.num >= lo && x.num <= hi)));
}
/* =====================================================================
 * (19.246.0) A CAUSA AO CONTRÁRIO: A JUNÇÃO RECUSADA QUE VIROU ARTIGO FALSO
 *
 * O RELATO (Resolução CGIBS 6): as 29 junções "art. 521 a cada débito…" foram recusadas e a lei ganhou 28 artigos
 * falsos e 40 problemas de numeração. Cada cartão dizia só "confira o trecho logo abaixo…" — o mesmo parágrafo 12
 * vezes. Agora o cartão MOSTRA a junção (a linha de cima, a recusada, e como fica juntando) com "↩ juntar à linha de
 * cima"; e o topo do painel junta todas de uma vez.
 * ===================================================================== */
function leiPreRecusadas(c) {
  const L = String(c.texto || "").split("\n");
  return ((c.pre && c.pre.mudancas) || []).filter((m) => m.grupo === "remissao" && !leiPreAceita(c, m)).map((m) => {
    const l = (m.linhas || [])[0];
    return { m, linha: l, txt: leiPreLinhaLimpa(L[(l || 1) - 1] || "").trim() };
  }).filter((x) => x.txt.length >= 4);
}
/* as recusadas que abriram o artigo do problema (ou o de antes dele, no "volta") */
function leiPreRecusadasNum(c, res, arts, q, rec) {
  const T = String(res.texto || "").split("\n");
  const i = (arts || []).findIndex((a) => a.linha === q.linha);
  const lns = [q.linha];
  if (i > 0) lns.push(arts[i - 1].linha);
  /* linhas iguais ("art. 26; e" em vários incisos): a k-ésima do texto limpo é a k-ésima recusada com aquele texto */
  const lista = rec || leiPreRecusadas(c);
  const out = [];
  lns.forEach((n) => {
    const alvo = String(T[(n || 1) - 1] || "").trim().slice(0, 50);
    if (alvo.length < 4) return;
    let k = 0;
    for (let j = 0; j < n - 1; j++) if (String(T[j] || "").trim().slice(0, 50) === alvo) k++;
    const iguais = lista.filter((x) => x.txt.slice(0, 50) === alvo).sort((a, b) => a.linha - b.linha);
    const x = iguais[Math.min(k, iguais.length - 1)];
    if (x && out.indexOf(x) < 0) out.push(x);
  });
  return out;
}
/* as recusadas que começam com o nome de uma divisão repetida ("LIVRO I" ↔ "Livro I: 10 (dez) UPF;", não "Livro II") */
function leiPreRecusadasDivisao(c, p, rec) {
  const nomes = ((p && p.itens) || []).map((r) => String(r.div || "").trim()).filter(Boolean);
  if (!nomes.length) return [];
  const res = nomes.map((n) => new RegExp("^" + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+") + "(?![IVXLCDM0-9])", "i"));
  return (rec || leiPreRecusadas(c)).filter((x) => res.some((re) => re.test(x.txt)));
}
function leiPreJuntar(c, ms, onde) {
  ms.forEach((m) => { c.decisoes[m.id] = true; });
  try { leiReg("gravar", "numeração: 'juntar à linha de cima' (" + onde + ")", ms.length + " junção(ões) · linhas " + ms.map((m) => (m.linhas || [])[0]).slice(0, 12).join(", ")); } catch (e) {}
  leiPrePintar();
  leiPreAvisar(t("lei_pre_juntou", { n: ms.length }));
}
/* a junção desenhada: a linha de cima, a recusada (↩) e como fica — a parte que entra, marcada */
function leiPreJuntaEl(c, x) {
  const L = String(c.texto || "").split("\n");
  const box = leiPreEl("div", "lei-pre-junta");
  box.id = "leiPreJunta_" + x.m.id;
  const cima = leiPreLinhaAcima(L, x.linha);
  const lin = (cls, n, s, marca) => {
    const d = leiPreEl("div", "lei-pre-junta-l " + cls);
    d.append(leiPreEl("span", "lei-pre-junta-n", (marca || "") + String(n)), document.createTextNode(String(s).length > 160 ? String(s).slice(0, 159) + "…" : String(s)));
    return d;
  };
  if (cima) box.append(lin("cima", cima, leiPreLinhaLimpa(L[cima - 1]).trim()));
  box.append(lin("sobe", x.linha, x.txt, "↩ "));
  /* como fica juntando: o fim da linha de cima e, marcada, a parte que sobe */
  const dep = String(x.m.depois || "").replace(/\s+/g, " ").trim();
  const k = dep.indexOf(x.txt.slice(0, 30));
  if (dep && k > 0) {
    const fica = leiPreEl("div", "lei-pre-junta-fica");
    const ini = Math.max(0, k - 70);
    const mk = leiPreEl("mark", "lei-pre-junta-mk", dep.slice(k, k + 90) + (dep.length > k + 90 ? "…" : ""));
    fica.append(leiPreEl("span", "lei-pre-junta-rot", t("lei_pre_juntar_fica")), document.createTextNode((ini ? "…" : "") + dep.slice(ini, k)), mk);
    box.append(fica);
  }
  const b = leiPreEl("button", "btn-min btn-min-ok", t("lei_pre_juntar_bt"));
  b.type = "button"; b.id = "btnLeiPreJuntar_" + x.m.id;
  b.title = t("lei_pre_juntar_tip");
  b.onclick = () => leiPreJuntar(c, [x.m], "um");
  const v = leiPreEl("button", "btn-min", t("lei_pre_causa_ver"));
  v.type = "button";
  v.onclick = () => leiPreIrPara(c, x.m, x.linha);
  const acoes = leiPreEl("div", "lei-pre-causa-acoes");
  acoes.append(b, v);
  box.append(acoes);
  return box;
}
/* a linha viva logo acima de n (no texto colado) */
function leiPreLinhaAcima(L, n) { for (let k = n - 1; k >= 1; k--) if (String(L[k - 1] || "").trim()) return k; return 0; }
function leiPreNumCausaEl(c, q, res, arts, rec) {
  const box = leiPreEl("div", "lei-pre-causa");
  const juntas = res ? leiPreRecusadasNum(c, res, arts, q, rec) : [];
  juntas.slice(0, 2).forEach((x) => box.append(leiPreJuntaEl(c, x)));
  box.temJunta = juntas.length > 0;
  const causas = leiPreCausasNum(c, q);
  if (!causas.length) return box;
  causas.slice(0, 3).forEach((x) => {
    const p = leiPreEl("p", "lei-pre-causa-tx", t("lei_pre_causa_remissao", { t: x.txt.length > 90 ? x.txt.slice(0, 89) + "…" : x.txt, l: x.linha }));
    const b = leiPreEl("button", "btn-min btn-min-ok", t("lei_pre_causa_bt"));
    b.type = "button"; b.id = "btnLeiPreNaoJuntar_" + x.m.id;
    b.onclick = () => {
      c.decisoes[x.m.id] = false;
      try { leiReg("gravar", "numeração: 'é artigo — não juntar'", "linha " + x.linha + " · " + x.txt.slice(0, 60)); } catch (e) {}
      leiPrePintar();
    };
    const v = leiPreEl("button", "btn-min", t("lei_pre_causa_ver"));
    v.type = "button";
    v.onclick = () => leiPreIrPara(c, x.m, x.linha);
    const acoes = leiPreEl("div", "lei-pre-causa-acoes");
    acoes.append(b, v);
    box.append(p, acoes);
  });
  return box;
}
/* o trecho do texto, sem caixa com rolagem: 2 linhas em volta; "mostrar mais linhas" abre 8 */
function leiPreCtxInline(texto, linha, linhaFim) {
  const box = leiPreEl("div", "lei-pre-ctxi");
  let mais = false;
  const pintar = () => {
    box.innerHTML = "";
    leiContextoDeLinhas(texto, linha, linhaFim || linha, mais ? 8 : 2, mais ? 8 : 2).forEach((x) => {
      const s = leiPreEl("div", "lei-pre-ctxi-l" + (x.alvo ? " alvo" : "") + (String(x.texto || "").trim() ? "" : " vazia"));
      s.append(leiPreEl("span", "lei-pre-ctxi-n", String(x.n)), document.createTextNode(String(x.texto || "").slice(0, 400)));
      box.append(s);
    });
    const b = leiPreEl("button", "btn-min lei-pre-ctxi-bt", t(mais ? "lei_pre_ctx_menos" : "lei_pre_ctx_mais"));
    b.type = "button";
    b.onclick = () => { mais = !mais; pintar(); };
    box.append(b);
  };
  pintar();
  return box;
}
/* AS LINHAS COM CARA DE TÍTULO dentro de um artigo grande demais: onde um anexo pode começar */
const LEI_PRE_ANX_PALAVRA = /\b(anex[oa]s?|lista|tabela|quadro|rela[çc][ãa]o|planilha|modelo|formul[áa]rio)\b/i;
function leiPreAnexoCandidatos(c, res, arts, num) {
  const T = String(res.texto || "").split("\n");
  const i = arts.findIndex((a) => a.numCru === num || leiNumNormal(a.numCru) === leiNumNormal(num));
  if (i < 0) return [];
  const ini = arts[i].linha, fim = i + 1 < arts.length ? arts[i + 1].linha - 1 : T.length;
  const out = [];
  for (let k = ini; k < fim; k++) {
    const s = String(T[k] || "").trim();
    if (s.length < 6 || s.length > 180) continue;
    if (/[;,]$/.test(s) || /^[a-zà-ú]/.test(s)) continue;
    if (LEI_RE_INCISO.test(s) || LEI_RE_ALINEA.test(s) || LEI_RE_PARAGRAFO.test(s) || /^\d+(?:\.\d+)*\s*[–\-.)]/.test(s)) continue;
    const ant = String(T[k - 1] || "").trim();
    let nota = 0;
    if (LEI_PRE_ANX_PALAVRA.test(s)) nota += 3;
    if (/^ANEXO\b/.test(s)) nota += 3;
    if (!ant) nota += 1;
    if (nota >= 3) out.push({ txt: s, nota, linhaRes: k + 1 });
  }
  return out.sort((a, b) => b.nota - a.nota || a.linhaRes - b.linhaRes).slice(0, 4);
}
/* marca um anexo à mão: da linha do título (no texto ORIGINAL) até antes do próximo "Art." ou o fim */
function leiPreAnexoManual(c, cand) {
  const L = String(c.texto || "").split("\n");
  const alvo = cand.txt.trim();
  let ini = -1;
  for (let k = 0; k < L.length; k++) { if (leiPreLinhaLimpa(L[k]).trim() === alvo) { ini = k; break; } }
  if (ini < 0) return null;
  let fim = L.length - 1;
  for (let j = ini + 1; j < L.length; j++) { if (/^[\s>*]*Art\.?\s*\d/i.test(leiPreLinhaLimpa(L[j]))) { fim = j - 1; break; } }
  while (fim > ini && !String(L[fim]).trim()) fim--;
  const id = "anx:m" + (ini + 1);
  if ((c.pre.mudancas || []).some((m) => m.id === id || (m.grupo === "anexo" && m.linhas[0] === ini + 1))) return null;
  let tam = 0;
  for (let j = ini; j <= fim; j++) tam += String(L[j]).length;
  const mud = { id, grupo: "anexo", linhas: [ini + 1, fim + 1], titulo: alvo.slice(0, 140), tamanho: tam, decisaoPadrao: "separar", antes: alvo.slice(0, 140), depois: "", manual: true };
  c.pre.mudancas.push(mud);
  /* nasce escolhido como "guardar à parte" (a escolha que quem tocou fez), e não como "para você decidir" */
  c.decisoes[id] = "separar";
  try { leiReg("gravar", "anexo marcado à mão na revisão", alvo.slice(0, 80) + " · linhas " + (ini + 1) + "–" + (fim + 1)); } catch (e) {}
  return mud;
}
function leiPreAnexoAcoesEl(c, res, arts, p) {
  const box = leiPreEl("div", "lei-pre-causa");
  const cs = leiPreAnexoCandidatos(c, res, arts, p.num);
  if (!cs.length) { box.append(leiPreEl("p", "lei-pre-causa-tx", t("lei_pre_anx_nada"))); return box; }
  box.append(leiPreEl("p", "lei-pre-causa-tx", t("lei_pre_anx_tit")));
  cs.forEach((x, k) => {
    const lin = leiPreEl("div", "lei-pre-causa-acoes");
    const b = leiPreEl("button", "btn-min btn-min-ok", t("lei_pre_anx_bt"));
    b.type = "button"; b.id = "btnLeiPreAnexoDaqui_" + k;
    b.onclick = () => {
      const m = leiPreAnexoManual(c, x);
      leiPreAvisar(m ? t("lei_pre_anx_ok", { t: m.titulo, a: m.linhas[0], b: m.linhas[1] }) : t("lei_pre_anx_ja"));
      leiPrePintar();
    };
    lin.append(b, leiPreEl("span", "lei-pre-causa-tit", "«" + (x.txt.length > 110 ? x.txt.slice(0, 109) + "…" : x.txt) + "»"));
    box.append(lin);
  });
  return box;
}

function leiPreSeqEl(arts, q) {
  const box = leiPreEl("div", "lei-pre-seq");
  const i = (arts || []).findIndex((a) => a.linha === q.linha);
  if (i < 0) return box;
  for (let k = Math.max(0, i - 3); k <= Math.min(arts.length - 1, i + 2); k++) {
    if (k === i && q.tipo === "salto" && (q.faltam || []).length) {
      box.append(leiPreEl("span", "lei-pre-seq-falta", t("lei_pre_seq_falta", { f: q.faltam.slice(0, 3).join(", ") + ((q.nFaltam || 0) > 3 ? "…" : "") })));
    }
    box.append(leiPreEl("span", "lei-pre-seq-n" + (k === i ? " mal " + q.gravidade : ""), arts[k].numCru));
  }
  return box;
}

/* (v19.132.0) COMO O APP LEU os números com letra no texto ("Art. 3º - A Dívida…" virou o art. 3º;
 * "Art. 18 - A Para fins…" ficou o 18-A): cada um com o "ver no texto" e a troca na hora. A escolha
 * fica em c.ajRec e nasce gravada na lei (ajustesRecusados) — vale no leitor e no mapa depois. */
function leiPreSufixosEl(c, res, todos) {
  /* (19.134.0) SÓ O QUE É DÚVIDA fica na lista. Na Lei 6.830 eram 40 itens para conferir — todos os artigos no estilo
   * "Art. 2º - Constitui…", nenhum com dúvida de verdade (leiSufixosSemDuvida). Esses viram uma linha, recolhida. */
  const sufixos = todos.filter((a) => !a.semDuvida);
  const certos = todos.filter((a) => a.semDuvida);
  const box = leiPreEl("div", "lei-pre-suf-box" + (sufixos.length ? "" : " lei-pre-suf-calmo"));
  if (sufixos.length) {
    box.append(leiPreEl("div", "lei-pre-cab", t("lei_pre_suf_tit", { n: sufixos.length })));
    box.append(leiPreEl("p", "nota", t("lei_pre_suf_expl")));
  }
  const lista = sufixos.length ? box : null;
  let dentro = null;
  if (certos.length) {
    const det = leiPreEl("details", "lei-pre-suf-certos");
    det.id = "leiPreSufCertos";
    det.append(leiPreEl("summary", "", "✓ " + t("lei_pre_suf_certos", { n: certos.length, ex: String(certos[0].antes || "").slice(0, 34).trim() })));
    det.append(leiPreEl("p", "nota", t("lei_pre_suf_certos_expl")));
    dentro = det;
  }
  const montar = (onde, a) => {
    const item = leiPreEl("div", "lei-pre-suf-item");
    item.id = "leiPreSuf_" + a.linha;
    const lidoCom = a.manteve ? !a.recusado : !!a.recusado;
    item.append(leiPreEl("div", "nota", t(lidoCom ? "lei_pre_suf_com" : "lei_pre_suf_sem",
      { l: a.linha, de: a.de, para: a.para, letra: a.letra })));
    const caixa = leiPreEl("span", "lei-pre-escolha");
    caixa.setAttribute("role", "group");
    [["sem", false], ["com", true]].forEach(([k, com]) => {
      const b = leiPreEl("button", "btn-min lei-pre-op lei-pre-suf-op" + (com === lidoCom ? " on" : ""),
        t("lei_pre_suf_btn", { n: com ? a.de : a.para }));
      b.type = "button";
      b.id = item.id + (com ? "_com" : "_sem");
      b.setAttribute("aria-pressed", com === lidoCom ? "true" : "false");
      b.onclick = () => {
        if (com === lidoCom) return;
        c.ajRec = c.ajRec || {};
        if (a.recusado) delete c.ajRec[a.id]; else c.ajRec[a.id] = true;
        leiPrePintar();
        leiPreAvisar(t("lei_pre_suf_aviso", { n: com ? a.de : a.para }));
      };
      caixa.append(b);
    });
    item.append(caixa);
    item.append(leiDupContextoEl(res.texto, { linha: a.linha, linhaFim: a.linhaFim || a.linha }));
    onde.append(item);
  };
  if (lista) sufixos.slice(0, 60).forEach((a) => montar(lista, a));
  if (sufixos.length > 60) box.append(leiPreEl("p", "nota", t("lei_num_mais", { n: sufixos.length - 60 })));
  if (dentro) {
    certos.slice(0, 60).forEach((a) => montar(dentro, a));
    if (certos.length > 60) dentro.append(leiPreEl("p", "nota", t("lei_num_mais", { n: certos.length - 60 })));
    box.append(dentro);
  }
  return box;
}

/* OS DOIS BOTÕES DA DECISÃO, com o nome da ação ("Tirar as 3" / "Manter"): o ligado fica cheio e com o visto */
function leiPreRotulos(g, n, cadeia) {
  if (cadeia) return { sim: t("lei_pre_op_sim_cadeia", { n }), nao: t("lei_pre_op_nao_cadeia") };
  const k = (x) => "lei_pre_op_" + x + "_" + g;
  return { sim: n > 1 && (g === "cabecalho" || g === "pagina") ? t(k("sim") + "_n", { n }) : t(k("sim")), nao: t(k("nao")) };
}
function leiPreEscolhaEl(c, itens, rotulos, grupoAviso) {
  const nAce = itens.filter((m) => leiPreAceita(c, m)).length;
  const caixa = document.createElement("span");
  caixa.className = "lei-pre-escolha";
  caixa.setAttribute("role", "group");
  [["sim", true], ["nao", false]].forEach(([k, v]) => {
    const on = v ? nAce === itens.length : nAce === 0;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn-min lei-pre-op lei-pre-op-" + k + (on ? " on" : "");
    b.id = "leiPre" + (v ? "Sim_" : "Nao_") + itens[0].id;
    b.setAttribute("aria-pressed", on ? "true" : "false");
    b.textContent = rotulos[k];
    b.onclick = (ev) => {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      itens.forEach((m) => { c.decisoes[m.id] = v; });
      leiPrePintar();
      leiPreAvisar(t(v ? "lei_pre_av_sim" : "lei_pre_av_nao", { g: t("lei_pre_g_" + (grupoAviso || itens[0].grupo)), l: leiDecRefLinhas(itens.reduce((a, m) => a.concat(m.linhas || []), [])) }));
    };
    caixa.append(b);
  });
  return caixa;
}

function leiPreItemEl(c, m) {
  const aceita = leiPreAceita(c, m);
  const el = document.createElement("div");
  el.className = "lei-pre-item" + (aceita ? "" : " off");
  el.id = "leiPreItem_" + m.id;
  const linhasTxt = (m.linhas || []).slice(0, 6).join(", ") + ((m.linhas || []).length > 6 ? "…" : "");
  const linha = (cls, txt) => {
    const s = document.createElement("span");
    s.className = cls;
    s.textContent = txt;
    return s;
  };

  if (m.grupo === "anexo") {
    const tit = document.createElement("div");
    tit.className = "lei-pre-ctx";
    tit.textContent = m.titulo + " · " + t("lei_pre_anexo_tam", { n: m.tamanho });
    el.append(tit);
    if (m.revogado) {
      const rv = document.createElement("div");
      rv.className = "lei-pre-anexo-rev";
      rv.textContent = t("lei_pre_anx_rev", { f: m.revogado.fonte || "—" });
      el.append(rv);
    }
    /* (19.108.0) A JANELA PINTADA no lugar da amostra: o fim do último artigo, a FRONTEIRA do anexo e as primeiras
     * linhas dele (com as letras dobradas/espaçadas já desfeitas); "como fica" mostra a escolha de agora */
    el.append(leiPreJanelaEl(c, [m]));
    el.append(leiPreAnexoVerEl(c, m));
    const op = document.createElement("div");
    op.className = "lei-pre-anexo-op";
    [["separar", c.modo === "atualizar" ? "lei_pre_anexo_separar_upd" : "lei_pre_anexo_separar"],
     ["manter", "lei_pre_anexo_manter"], ["descartar", "lei_pre_anexo_descartar"]].forEach(([v, k]) => {
      const lb = document.createElement("label");
      const r = document.createElement("input");
      r.type = "radio";
      r.name = "leiPreAx_" + m.id;
      r.value = v;
      r.checked = c.decisoes[m.id] === v;
      r.onchange = () => {
        c.decisoes[m.id] = v;
        leiPrePintar();
        leiPreAvisar(t("lei_pre_av_anx_" + v, { a: m.titulo }));
      };
      const tx = document.createElement("span");
      tx.textContent = t(k);
      lb.append(r, tx);
      op.append(lb);
    });
    el.append(op);
    return el;
  }

  /* (19.107.0) uma linha curta do que é, os dois botões da decisão e a JANELA DO TEXTO pintada */
  const cab = document.createElement("div");
  cab.className = "lei-pre-item-cab";
  let rot;
  if (m.grupo === "invisiveis" || m.grupo === "pagina") rot = t("lei_pre_item_linhas_n", { n: m.ocorrencias });
  else if (m.grupo === "cabecalho") rot = t("lei_pre_item_linhas", { n: m.ocorrencias, l: linhasTxt });
  else if (m.grupo === "tachado") rot = t("lei_pre_tch_item", { n: m.ocorrencias, l: linhasTxt }) + " — " + t("lei_pre_tch_" + m.tipo);
  else if (m.grupo === "grafia" || m.grupo === "letras") rot = t("lei_pre_item_linha", { l: m.linhas[0] });
  else if (m.grupo === "sumario") rot = t("lei_pre_item_sumario", { n: m.ocorrencias, a: m.ini, b: m.fim });
  else if (m.grupo === "quebra") rot = t("lei_pre_item_quebra", { n: m.ocorrencias });
  else rot = t("lei_pre_item_linha", { l: m.linhas[0] }) + " — " + t("lei_pre_rem_" + m.motivo);
  cab.append(linha("lei-pre-ctx", rot), leiPreEscolhaEl(c, [m], leiPreRotulos(m.grupo, (m.linhas || []).length, false)));
  el.append(cab);
  /* (19.232.0) a sugestão alcança linha com cara de texto de lei: veio desmarcada, e diz quais */
  if ((m.riscoLei || []).length) el.append(linha("lei-pre-risco-lei", t("lei_pre_risco_lei", { n: m.riscoLei.length, l: m.riscoLei.slice(0, 6).join(", ") + (m.riscoLei.length > 6 ? "…" : "") })));
  el.append(leiPreJanelaEl(c, [m]));
  /* de ONDE vem: o trecho da colagem ao redor da primeira linha do item */
  if ((m.linhas || []).length) el.append(leiDupContextoEl(c.texto, { linha: m.linhas[0], linhaFim: m.linhas[0] }));
  return el;
}

/* O RETORNO DA REVISÃO DA COLAGEM. Apertar "aceitar todos" / "recusar todos" só apagava ou acendia os itens lá
 * embaixo e mexia num contador que sai da tela; quando tudo já estava aceito (o padrão), "aceitar todos" não
 * mudava NADA e parecia morto. Agora: uma frase fixa no topo diz o que aconteceu (e o que NÃO mudou), e os dois
 * botões mostram o ESTADO do grupo o tempo todo — ver leiPreGrupoEl. (Antes o botão só piscava verde por 1,6 s e
 * voltava ao normal: não dizia se estava ligado.) */
let leiPreAvisoTimer = null;
function leiPreAvisar(txt) {
  const el = $("leiPreAviso");
  if (!el) return;
  el.textContent = txt || "";
  el.hidden = !txt;
  if (typeof clearTimeout === "function") clearTimeout(leiPreAvisoTimer);
  if (txt && typeof setTimeout === "function") {
    leiPreAvisoTimer = setTimeout(() => { el.hidden = true; }, 12000);
    if (leiPreAvisoTimer && leiPreAvisoTimer.unref) leiPreAvisoTimer.unref();
  }
}

/* "art. 9º, art. 44, art. 3º …": os artigos que o bloco cita */
function leiBlocoArtigosTxt(b, max) {
  const nums = [];
  b.trechos.forEach((tr) => tr.artigos.forEach((a) => nums.push(t("lei_cit_art_curto", { a: a.numCru }))));
  return nums.slice(0, max).join(", ") + (nums.length > max ? " …" : "");
}

/* OS BLOCOS DE ALTERAÇÃO DE OUTRAS LEIS, na revisão da colagem: só informação, sem decisão. O artigo desta
 * lei diz "passa a vigorar com as seguintes alterações" e o texto novo vem entre aspas; as linhas com pontos
 * ("Art. 9º ......") dizem qual artigo da outra lei muda. As limpezas de cabeçalho, grafia e remissão NÃO
 * mexem nesse texto — e aqui se vê o que foi poupado. */
function leiPreBlocosEl(c) {
  const bl = (c.pre && c.pre.blocos) || [];
  const card = document.createElement("div");
  card.className = "lei-pre-grupo lei-pre-alt";
  card.id = "leiPreGrupo_alteracao";
  const cab = document.createElement("div");
  cab.className = "lei-pre-cab";
  const tit = document.createElement("span");
  tit.textContent = t("lei_pre_alt_titulo", { n: bl.length });
  cab.append(tit);
  card.append(cab);
  leiPreAjudaEl(c, cab, card, "alteracao", t("lei_pre_alt_ajuda"));
  const det = document.createElement("details");
  const sm = document.createElement("summary");
  sm.textContent = t("lei_pre_ver_itens", { n: bl.length });
  det.append(sm);
  bl.forEach((b) => {
    const it = document.createElement("div");
    it.className = "lei-pre-item lei-pre-alt-item";
    const tx = document.createElement("div");
    tx.className = "lei-pre-ctx";
    tx.textContent = t(b.alvo ? "lei_pre_alt_item" : "lei_pre_alt_item_sem", {
      r: b.rotulo || t("dec_linha", { l: b.linha }), lei: b.alvo ? b.alvo.curto : "", arts: leiBlocoArtigosTxt(b, 6) });
    if (b.alvo && b.alvo.nome) tx.title = b.alvo.nome;
    it.append(tx);
    it.append(leiDupContextoEl(c.texto, { linha: b.linha, linhaFim: Math.min(b.fim, b.linha + 2) }));
    det.append(it);
  });
  card.append(det);
  return card;
}

/* OS IDENTIFICADORES REVOGADOS RISCADOS ("Art. 217.", "ANEXO XIV", "§ 5º"...): só informação, nunca decisão — ver
 * o comentário de leiPreprocessar/leiAcharTachados. Tirá-los apagaria QUAL dispositivo foi revogado, então nem
 * aparecem como algo para marcar; a pessoa só vê que existem e por que ficam. */
function leiPreIdentificadoresEl(c) {
  const it = (c.pre && c.pre.identificadores) || [];
  const card = document.createElement("div");
  card.className = "lei-pre-grupo lei-pre-alt";
  card.id = "leiPreGrupo_identificador";
  const cab = document.createElement("div");
  cab.className = "lei-pre-cab";
  const tit = document.createElement("span");
  tit.textContent = t("lei_pre_ident_titulo", { n: it.length });
  cab.append(tit);
  card.append(cab);
  leiPreAjudaEl(c, cab, card, "identificador", t("lei_pre_ident_ajuda"));
  const det = document.createElement("details");
  const sm = document.createElement("summary");
  sm.textContent = t("lei_pre_ver_itens", { n: it.length });
  det.append(sm);
  it.forEach((m) => {
    const el = document.createElement("div");
    el.className = "lei-pre-item lei-pre-alt-item";
    const tx = document.createElement("div");
    tx.className = "lei-pre-ctx";
    tx.textContent = t("lei_pre_ident_item", { l: m.linhas[0], t: m.antes });
    el.append(tx);
    el.append(leiDupContextoEl(c.texto, { linha: m.linhas[0], linhaFim: m.linhas[m.linhas.length - 1] }));
    det.append(el);
  });
  card.append(det);
  return card;
}

/* (v19.24.0) O TEXTO DE UMA CONFERÊNCIA de leiComoVaiFicar — o mesmo na tela e no relatório */
function leiComoTexto(p) {
  if (p.tipo === "gigante") return t("lei_como_gigante", { a: p.num, n: Math.round(p.n / 1000) });
  if (p.tipo === "longo") return t("lei_como_longo", { a: p.num, n: Math.round(p.n / 1000) });
  if (p.tipo === "divisao_repetida") return t("lei_como_div_rep", { lista: p.itens.map((r) => r.div + " ×" + r.n + " ("
    + r.depoisDe.map((x) => (x ? t("lei_como_onde_art", { a: x }) : t("lei_como_onde_inicio"))).join("; ") + ")").join(" · ") });
  if (p.tipo === "anexo_vazio") return t("lei_como_anexo_vazio", { r: p.rom, k: p.pos });
  if (p.tipo === "anexo_repetido") return t("lei_como_anexo_rep", { r: p.rom, n: p.n });
  if (p.tipo === "anexo_faltando") return t("lei_como_anexo_falta", { l: p.lista.join(", ") });
  if (p.tipo === "espacado") return t("lei_como_espacado", { n: p.n });
  if (p.tipo === "numeracao") return t("lei_como_num", { n: p.n });
  if (p.tipo === "risco_lei") return t(p.marcadas ? "lei_como_risco_lei_marcada" : "lei_como_risco_lei", { n: p.n });
  /* (19.235.0) as conferências da árvore (leiConferirArvore) */
  if (p.tipo === "artigo_vazio") return t("lei_como_art_vazio", { n: p.n, l: (p.lista || []).join(", ") });
  if (p.tipo === "dispositivos") {
    const ex = (p.exemplos || []).map((e) => t("lei_como_disp_ex_" + p.sub, { a: e.art, r: e.rot === "§" ? "§" : e.rot, de: e.rot === "§" ? e.de + "º" : e.de, para: e.rot === "§" ? e.para + "º" : e.para })).join("; ");
    return t("lei_como_disp_" + p.sub, { n: p.n, ex });
  }
  if (p.tipo === "divisao_ordem") return t("lei_como_div_ordem", { n: p.n, ex: (p.exemplos || []).map((e) => e.rot + (e.sub === "repetido" ? " " + t("lei_como_div_rep2") : "")).join("; ") });
  if (p.tipo === "moldura_site") return t("lei_como_moldura", { n: p.n, ex: (p.exemplos || []).map((e) => "«" + e.texto + "»").join("; ") });
  return p.tipo;
}
/* a lista de conferências do texto como ficaria (a numeração entra como uma linha que aponta o painel de baixo) */
function leiComoConferencias(c, res, arts) {
  const como = leiComoVaiFicar(res.texto, res.anexos, arts);
  if (arts.length >= LEI_NUMERACAO_MIN_ARTIGOS && !c.semNumeracao && !leiEhAlteradora(c.texto)) {
    const num = leiNumeracao(arts);
    if (num.problemas.length) como.conferir.push({ gravidade: num.graves.length ? "grave" : "leve", tipo: "numeracao", n: num.problemas.length });
  }
  /* (19.235.0) dentro da árvore: artigo sem texto, dispositivos e divisões fora de ordem, moldura de site — em toda lei
   * com artigos (a numeração pede um mínimo de artigos; isto não) */
  if (arts.length && !leiEhAlteradora(c.texto)) {
    try { leiConferirArvore(res.texto, arts).forEach((p) => como.conferir.push(p)); } catch (e) {}
  }
  /* (19.232.0) NADA DE LEI SAI SEM PROVA: a sugestão de apagar que alcança linha com cara de texto de lei veio desmarcada;
   * marcada pela pessoa, o aviso fica GRAVE */
  const risco = ((c.pre && c.pre.mudancas) || []).filter((m) => (m.riscoLei || []).length);
  if (risco.length) {
    const marcadas = risco.filter((m) => leiPreAceita(c, m));
    como.conferir.push({ gravidade: marcadas.length ? "grave" : "aviso", tipo: "risco_lei", marcadas: marcadas.length,
      n: (marcadas.length ? marcadas : risco).reduce((a, m) => a + m.riscoLei.length, 0) });
  }
  const ordem = { grave: 0, aviso: 1, leve: 2 };
  como.conferir.sort((x, y) => ordem[x.gravidade] - ordem[y.gravidade]);
  return como;
}
/* O PAINEL "COMO A LEI VAI FICAR", no topo da revisão: a estrutura que vai ser criada e o que nela parece errado */
function leiPreComoPintar(c, res, arts) {
  const box = $("leiPreComo");
  if (!box) return null;
  box.innerHTML = "";
  if (!arts.length || leiEhAlteradora(c.texto)) { box.hidden = true; return null; }
  const como = leiComoConferencias(c, res, arts);
  box.hidden = false;
  box.className = "lei-pre-como" + (como.conferir.some((p) => p.gravidade === "grave") ? " grave" : como.conferir.length ? " aviso" : " ok");
  const cab = document.createElement("div");
  cab.className = "lei-pre-cab";
  cab.textContent = t("lei_como_tit") + " — " + (como.conferir.length ? t("lei_como_n", { n: como.conferir.length }) : t("lei_como_ok"));
  const est = document.createElement("div");
  est.className = "lei-pre-como-est";
  const div = como.divisoes;
  const partes = [t("lei_como_artigos", { n: como.artigos, p: como.primeiro, u: como.ultimo })];
  [["livro", "lei_como_livros"], ["titulo", "lei_como_titulos"], ["capitulo", "lei_como_capitulos"], ["secao", "lei_como_secoes"]]
    .forEach(([k, ch]) => { if (div[k]) partes.push(t(ch, { n: div[k] })); });
  if (como.anexos.length) {
    const roms = como.anexos.map((a) => a.rom).filter(Boolean);
    /* (19.157.0) anexo sem número romano ("Lista de serviços…"): sem os parênteses vazios */
    partes.push(roms.length ? t("lei_como_anexos", { n: como.anexos.length, f: roms[0] + (roms.length > 1 ? "–" + roms[roms.length - 1] : "") }) : t("lei_como_anexos_sem", { n: como.anexos.length }));
  }
  est.textContent = partes.join(" · ");
  box.append(cab, est);
  if (como.conferir.length) {
    const ul = document.createElement("ul");
    como.conferir.forEach((p) => {
      const li = document.createElement("li");
      li.className = "lei-como-" + p.gravidade;
      li.textContent = (p.gravidade === "grave" ? "✖ " : p.gravidade === "aviso" ? "⚠ " : "· ") + leiComoTexto(p);
      /* (19.157.0) o artigo grande demais: onde um anexo pode começar, com "separar daqui" */
      if ((p.tipo === "gigante" || p.tipo === "longo") && p.num) { try { li.append(leiPreAnexoAcoesEl(c, res, arts, p)); } catch (e) {} }
      /* (19.235.0) o ponto com linha: "ver no texto", ali mesmo (o texto como vai ficar) */
      if (p.linha && /^(?:artigo_vazio|dispositivos|divisao_ordem|moldura_site)$/.test(p.tipo)) { try { li.append(leiDupContextoEl(res.texto, { linha: p.linha, linhaFim: p.linha })); } catch (e) {} }
      /* (19.247.0) a divisão repetida que nasceu de uma junção recusada ("Livro I: 10 (dez) UPF;" — o fim de "…do Título II
       * do Livro I: 10 (dez) UPF;"): a junção desenhada, com "↩ juntar à linha de cima" */
      if (p.tipo === "divisao_repetida") { try { leiPreRecusadasDivisao(c, p).slice(0, 3).forEach((x) => li.append(leiPreJuntaEl(c, x))); } catch (e) {} }
      ul.append(li);
    });
    box.append(ul);
  }
  return como;
}

/* (v19.24.0) OS ITENS DE UMA MESMA LISTA, NUM CARTÃO SÓ. "Art. 2º … assim distribuída:" e, cada um na sua linha,
 * "LIVRO I – …;", "LIVRO II – …;", "LIVRO III – …;", "LIVRO IV – … ." viravam QUATRO cartões, e o "ficará" de cada um
 * mostrava só a linha de cima mais a sua — o segundo dizia "LIVRO I …; LIVRO II …", como se o LIVRO I não fosse
 * parar dentro do Art. 2º. A pessoa não via o resultado em lugar nenhum. Uma CADEIA é a sequência de remissões em
 * que cada uma se une à anterior (a âncora de uma é a linha da outra); ela vira um cartão com o artigo inteiro como
 * vai ficar. Uma caixa decide a cadeia toda; "escolher item a item" continua lá dentro. */
function leiPreCadeias(itens) {
  const ord = itens.slice().sort((a, b) => a.linhas[0] - b.linhas[0]);
  const out = [];
  ord.forEach((m) => {
    const ult = out.length ? out[out.length - 1] : null;
    if (ult && m.ancora && m.ancora === ult[ult.length - 1].linhas[0]) ult.push(m);
    else out.push([m]);
  });
  return out;
}
/* o texto como fica, com as escolhas de agora: cada item aceito entra na frase de cima; um recusado começa outra */
function leiPreCadeiaResultado(c, cadeia) {
  const partes = [cadeia[0].contexto];
  cadeia.forEach((m) => {
    if (leiPreAceita(c, m)) partes[partes.length - 1] += " " + m.antes;
    else partes.push(m.antes);
  });
  return partes;
}
function leiPreCadeiaEl(c, cadeia) {
  const nAce = cadeia.filter((m) => leiPreAceita(c, m)).length;
  const el = document.createElement("div");
  el.className = "lei-pre-item lei-pre-cadeia" + (nAce ? "" : " off");
  el.id = "leiPreCadeia_" + cadeia[0].id;
  const linha = (cls, txt) => { const s = document.createElement("span"); s.className = cls; s.textContent = txt; return s; };
  const ini = cadeia[0].linhas[0], fim = cadeia[cadeia.length - 1].linhas[0];
  /* (19.107.0) os dois botões decidem a lista toda; a janela mostra o artigo com os itens pintados (e "como fica") */
  const cab = document.createElement("div");
  cab.className = "lei-pre-item-cab";
  cab.append(linha("lei-pre-ctx", t("lei_pre_cadeia_tit", { n: cadeia.length, a: ini, b: fim })),
    leiPreEscolhaEl(c, cadeia, leiPreRotulos("remissao", cadeia.length, true), "remissao"));
  el.append(cab);
  el.append(leiPreJanelaEl(c, cadeia));
  /* item a item, para quem precisar recusar um só (recolhido; continua aberto ao repintar) */
  const det = document.createElement("details");
  det.className = "lei-pre-cadeia-itens";
  c.cadeiaAberta = c.cadeiaAberta || {};
  det.open = !!c.cadeiaAberta[cadeia[0].id];
  det.ontoggle = () => { c.cadeiaAberta[cadeia[0].id] = det.open; };
  const sm = document.createElement("summary");
  sm.textContent = t("lei_pre_cadeia_um_a_um", { a: nAce, n: cadeia.length });
  det.append(sm);
  cadeia.forEach((m) => {
    const l2 = document.createElement("label");
    l2.className = "lei-pre-cadeia-um";
    const c2 = document.createElement("input");
    c2.type = "checkbox";
    c2.id = "leiPreUm_" + m.id;
    c2.checked = leiPreAceita(c, m);
    c2.onchange = () => {
      c.decisoes[m.id] = c2.checked;
      leiPrePintar();
      leiPreAvisar(t(c2.checked ? "lei_pre_av_sim" : "lei_pre_av_nao", { g: t("lei_pre_g_remissao"), l: leiDecRefLinhas(m.linhas) }));
    };
    l2.append(c2, linha("lei-pre-ctx", t("lei_pre_item_linha", { l: m.linhas[0] }) + " — " + m.antes));
    det.append(l2);
  });
  el.append(det);
  el.append(leiDupContextoEl(c.texto, { linha: cadeia[0].ancora || ini, linhaFim: fim }));
  return el;
}

function leiPreGrupoEl(c, g, itens) {
  const card = document.createElement("div");
  const grav = leiPreGravidade(g);
  card.className = "lei-pre-grupo lei-pre-grav-" + grav;
  card.id = "leiPreGrupo_" + g;
  const cab = document.createElement("div");
  cab.className = "lei-pre-cab";
  const tit = document.createElement("span");
  tit.textContent = t("lei_pre_g_" + g) + " (" + itens.length + ")";
  const selo = document.createElement("span");
  selo.className = "lei-pre-grav-selo " + grav;
  selo.textContent = t("lei_pre_grav_" + grav);
  cab.append(selo, tit);
  /* (19.108.0) com UM item, os botões dele já decidem: "aceitar todos" / "recusar todos" só repetiam */
  if (g !== "anexo" && itens.length > 1) {
    /* O ESTADO DO GRUPO, sempre à vista: quantas estão aceitas, e qual dos dois botões descreve o grupo agora
     * (todas aceitas → "aceitar todos" ligado; nenhuma → "recusar todos" ligado; misto → nenhum dos dois).
     * É recalculado a cada repintura, então acompanha também as escolhas item a item. */
    const aceitas = itens.filter((m) => leiPreAceita(c, m)).length;
    const cont = document.createElement("span");
    cont.className = "lei-pre-cont";
    cont.id = "leiPreCont_" + g;
    cont.textContent = t("lei_pre_g_cont", { a: aceitas, n: itens.length });
    cab.append(cont);
    [["lei_pre_todos", true], ["lei_pre_nenhum", false]].forEach(([k, v]) => {
      const b = document.createElement("button");
      b.type = "button";
      const ligado = itens.length > 0 && aceitas === (v ? itens.length : 0);
      b.className = "btn-min" + (ligado ? " lei-pre-on" + (v ? "" : " lei-pre-nao") : "");
      b.id = "btnLeiPre" + (v ? "Todos_" : "Nenhum_") + g;
      b.setAttribute("aria-pressed", ligado ? "true" : "false");
      b.textContent = t(k);
      b.onclick = () => {
        const mudaram = itens.filter((m) => !!leiPreAceita(c, m) !== v).length;
        itens.forEach((m) => { c.decisoes[m.id] = v; });
        leiPrePintar();
        leiPreAvisar(t("lei_pre_av_" + (v ? "todos" : "nenhum") + (mudaram ? "" : "_ja"), { g: t("lei_pre_g_" + g), n: itens.length, c: mudaram }));
      };
      cab.append(b);
    });
  }
  card.append(cab);
  leiPreAjudaEl(c, cab, card, g, t("lei_pre_h_" + g));

  let lista = card;
  if (itens.length > 30) {
    const det = document.createElement("details");
    det.id = "leiPreDet_" + g;
    c.gruposAbertos = c.gruposAbertos || {};
    det.open = !!c.gruposAbertos[g];
    det.ontoggle = () => { c.gruposAbertos[g] = det.open; };
    const sm = document.createElement("summary");
    sm.textContent = t("lei_pre_ver_itens", { n: itens.length });
    det.append(sm);
    card.append(det);
    lista = det;
  }
  if (g === "remissao") leiPreCadeias(itens).forEach((k) => lista.append(k.length > 1 ? leiPreCadeiaEl(c, k) : leiPreItemEl(c, k[0])));
  else itens.forEach((m) => lista.append(leiPreItemEl(c, m)));

  if (itens.some((m) => !leiPreAceita(c, m))) {
    const co = document.createElement("div");
    co.className = "lei-pre-consequencia";
    co.textContent = t("lei_pre_c_" + g);
    card.append(co);
  }
  return card;
}

function leiPrePintar() {
  const c = leiPreCtx;
  if (!c) return;
  const dlg = $("dlgLeiPre");
  const rolagem = dlg && dlg.scrollTop ? dlg.scrollTop : 0;
  const atualizar = c.modo === "atualizar";
  const soNum = !c.pre.mudancas.length;
  $("leiPreTitulo").textContent = t(soNum ? "lei_pre_titulo_num"
    : (atualizar ? "lei_pre_titulo_upd" : "lei_pre_titulo_criar"));
  /* (19.108.0) a explicação longa fica a um toque ("ⓘ como funciona"), fechada */
  $("leiPreAjuda").textContent = t(soNum ? "lei_pre_ajuda_num" : "lei_pre_ajuda");
  $("leiPreAjuda").hidden = !c.ajudaGeral;
  const bAj = $("btnLeiPreAjudaVer");
  if (bAj) {
    bAj.textContent = t(c.ajudaGeral ? "lei_pre_como_funciona_fechar" : "lei_pre_como_funciona");
    bAj.setAttribute("aria-expanded", c.ajudaGeral ? "true" : "false");
    bAj.onclick = () => { c.ajudaGeral = !c.ajudaGeral; leiPrePintar(); };
  }
  const aceitas = c.pre.mudancas.filter((m) => leiPreAceita(c, m)).length;
  const grupos = LEI_PRE_GRUPOS.map((g) => ({ g, itens: c.pre.mudancas.filter((m) => m.grupo === g) })).filter((x) => x.itens.length);
  const rever = grupos.filter((x) => leiPreGravidade(x.g) !== "segura");
  const seguras = grupos.filter((x) => leiPreGravidade(x.g) === "segura");
  const nRever = rever.reduce((a, x) => a + x.itens.length, 0);
  $("btnLeiPreOriginal").hidden = soNum;
  /* o texto como ficaria com as escolhas de agora: o "como vai ficar", os avisos e a numeração saem dele */
  const res = leiAplicarPreprocesso(c.texto, c.pre.mudancas, c.decisoes);
  /* (v19.132.0) a leitura respeita as escolhas dos números com letra (o bloco "como o app leu"),
   * e os ajustes dela são o que aquele bloco mostra */
  const lida = leiLerLei(res.texto, { recusados: c.ajRec });
  const arts = lida.artigos;
  const como = leiPreComoPintar(c, res, arts);
  /* (19.232.0) a ajuda da IA para decidir e corrigir (lei-pre-ia.js) */
  try { if (typeof lpiPintar === "function") lpiPintar(c, como); } catch (e) {}
  /* (19.108.0) OS TRÊS NÚMEROS no lugar do parágrafo, da linha do contador e dos atalhos */
  leiPreNumsPintar(c, { soNum, nRever, rever, seguras, aceitas, como });
  /* (19.108.0) O MAPA DO TEXTO: uma marca onde cada sugestão age; um toque leva até ela */
  leiPreMapaPintar(c, soNum);

  /* (19.107.0) A LEGENDA DAS CORES da janela do texto: só as que aparecem nesta revisão */
  const leg = $("leiPreLegenda");
  if (leg) {
    leg.innerHTML = "";
    const tem = (gs) => c.pre.mudancas.some((m) => gs.indexOf(m.grupo) >= 0);
    const cores = [["sai", tem(["cabecalho", "pagina", "tachado", "invisiveis", "grafia", "letras", "sumario"])],
      ["entra", tem(["grafia", "letras"]) || c.pre.mudancas.some((m) => m.grupo === "tachado" && m.cabecalhos && Object.keys(m.cabecalhos).length)],
      ["junta", tem(["remissao", "quebra"])], ["anexo", tem(["anexo"])], ["prot", ((c.pre && c.pre.blocos) || []).length > 0]].filter((x) => x[1]);
    cores.forEach(([k]) => {
      const it = document.createElement("span");
      it.className = "lei-pre-leg";
      const am = document.createElement("span");
      am.className = "lei-pre-" + k + " lei-pre-leg-cor";
      am.textContent = "\u00a0\u00a0\u00a0\u00a0";
      it.append(am, document.createTextNode(" " + t("lei_pre_leg_" + k)));
      leg.append(it);
    });
    leg.hidden = soNum || !cores.length;
  }

  const cx = $("leiPreLista");
  cx.innerHTML = "";
  /* (19.162.0) "✎ Corrigir o texto à mão": ir para uma linha, a lista das correções e o desfazer */
  const corrCx = $("leiPreCorrCx");
  if (corrCx) { corrCx.innerHTML = ""; if (typeof leiCorrPainelEl === "function") corrCx.append(leiCorrPainelEl(c)); }
  if (rever.length && seguras.length) {
    /* o que precisa do seu olho primeiro; as limpezas seguras num bloco recolhido (já aceitas) */
    rever.forEach((x) => cx.append(leiPreGrupoEl(c, x.g, x.itens)));
    const det = document.createElement("details");
    det.className = "lei-pre-seguras";
    det.id = "leiPreSeguras";
    det.open = !!c.segurasAbertas;
    det.ontoggle = () => { c.segurasAbertas = det.open; };
    const sm = document.createElement("summary");
    const nSeg = seguras.reduce((a, x) => a + x.itens.length, 0);
    const aSeg = seguras.reduce((a, x) => a + x.itens.filter((m) => leiPreAceita(c, m)).length, 0);
    sm.textContent = t("lei_pre_seguras", { n: nSeg, a: aSeg });
    det.append(sm);
    seguras.forEach((x) => det.append(leiPreGrupoEl(c, x.g, x.itens)));
    cx.append(det);
  } else {
    grupos.forEach((x) => cx.append(leiPreGrupoEl(c, x.g, x.itens)));
  }
  if (((c.pre && c.pre.blocos) || []).length) cx.append(leiPreBlocosEl(c));
  if (((c.pre && c.pre.identificadores) || []).length) cx.append(leiPreIdentificadoresEl(c));

  /* A CRÍTICA DA NUMERAÇÃO, sobre o texto COMO FICARIA com as escolhas de
   * agora: recusar uma limpeza pode fazer aparecer (ou sumir) um salto. (19.108.0) Mora logo abaixo do "como a lei
   * vai ficar" (não mais no fim da tela), e cada ponto mostra a SEQUÊNCIA em volta, com o número fora do lugar pintado. */
  const pn = $("leiPreNumeracao");
  pn.innerHTML = "";
  if (arts.length < LEI_NUMERACAO_MIN_ARTIGOS || c.semNumeracao || leiEhAlteradora(c.texto)) {
    pn.hidden = true;
  } else {
    const num = leiNumeracao(arts);
    pn.hidden = false;
    pn.className = "lei-pre-num" + (num.graves.length ? "" : " ok");
    const cabN = document.createElement("div");
    cabN.className = "lei-pre-cab";
    cabN.textContent = num.graves.length ? t("lei_pre_num_aviso", { n: num.problemas.length }) : t("lei_pre_num_ok", { n: arts.length });
    pn.append(cabN);
    /* (19.246.0) as junções recusadas que viraram artigo falso: todas de uma vez, no topo */
    const rec = leiPreRecusadas(c);
    if (num.problemas.length) {
      const ids = {};
      num.problemas.forEach((q) => leiPreRecusadasNum(c, res, arts, q, rec).forEach((x) => { ids[x.m.id] = x.m; }));
      rec.filter((x) => x.m.motivo === "minuscula").forEach((x) => { ids[x.m.id] = x.m; });
      const todas = Object.keys(ids).map((k) => ids[k]);
      if (todas.length) {
        const fx = leiPreEl("div", "lei-pre-junta-topo");
        fx.id = "leiPreJuntaTopo";
        fx.append(leiPreEl("span", "lei-pre-junta-topo-tx", t("lei_pre_juntar_topo", { n: todas.length })));
        const bt = leiPreEl("button", "btn-min btn-min-ok", t("lei_pre_juntar_todas", { n: todas.length }));
        bt.type = "button"; bt.id = "btnLeiPreJuntarTodas";
        bt.onclick = () => leiPreJuntar(c, todas, "todas");
        fx.append(bt);
        pn.append(fx);
      } else pn.append(leiPreEl("p", "nota lei-pre-num-dica", t("lei_pre_num_dica")));
    }
    if (num.problemas.length) {
      const ul = document.createElement("ul");
      const ord = num.problemas.slice().sort((x, y) => (x.gravidade === y.gravidade ? 0 : x.gravidade === "grave" ? -1 : 1));
      ord.slice(0, 12).forEach((q) => {
        const p = leiNumeracaoLinhas([q])[0];
        const li = document.createElement("li");
        li.className = "lei-pre-numq " + p.gravidade;
        li.append(leiPreEl("div", "lei-pre-numq-tit", (p.gravidade === "grave" ? "✖ " : "⚠ ") + p.texto));
        li.append(leiPreSeqEl(arts, q));
        /* (19.157.0) a causa provável, com a correção na mão; e o trecho do texto ali mesmo (sem caixa com rolagem) */
        const causa = leiPreNumCausaEl(c, q, res, arts, rec);
        li.append(causa);
        /* (19.247.0) com a junção desenhada, o mesmo trecho de novo só repetia: fica de fora */
        if (!causa.temJunta) li.append(leiPreCtxInline(res.texto, q.linha, q.linhaFim || q.linha));
        ul.append(li);
      });
      if (ord.length > 12) {
        const li = document.createElement("li");
        li.textContent = t("lei_num_mais", { n: ord.length - 12 });
        ul.append(li);
      }
      pn.append(ul);
    }
  }

  /* (v19.132.0) OS NÚMEROS COM LETRA NO TEXTO, como o app leu — com a troca na hora. Só na criação:
   * a escolha nasce junto com a lei (ajustesRecusados); na atualização, a mesma conferência fica
   * no mapa da lei ("o que o app ajustou ao ler") depois de gravar. */
  const ps = $("leiPreSufixos");
  if (ps) {
    ps.innerHTML = "";
    const sufixos = c.modo === "criar" ? (lida.ajustes || []).filter((a) => a.tipo === "sufixo") : [];
    ps.hidden = !sufixos.length;
    if (sufixos.length) ps.append(leiPreSufixosEl(c, res, sufixos));
  }

  const r = res.resumo;
  $("leiPreFim").textContent = t("lei_pre_res", { cab: r.cabecalho + r.pagina, gra: r.grafia,
    rem: r.remissao, anx: r.anexosSeparados, inv: r.invisiveis }) + (r.letras ? " " + t("lei_pre_res_letras", { n: r.letras }) : "") + " " + t("lei_pre_fim");
  $("btnLeiPreConfirmar").textContent = t(atualizar ? "lei_pre_confirmar_upd" : "lei_pre_confirmar_criar");
  if (dlg && rolagem) dlg.scrollTop = rolagem;
}

/* ---------------------------------------------------------------------
 * DECISÕES (decisoes.js): o que foi proposto, por quê, e o que a pessoa decidiu. Cada fluxo que
 * sugere tirar ou trocar algo entrega aqui o que sugeriu e o que ficou decidido. Nunca quebra o
 * fluxo: se o registro falhar, a decisão da pessoa vale do mesmo jeito.
 * ------------------------------------------------------------------ */
function leiDecNomeAtual() {
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  return (l && l.nome) || "";
}

function leiDecRefLinhas(nums) {
  const L = nums || [];
  return L.length === 1 ? t("dec_linha", { l: L[0] })
    : t("dec_linhas", { l: L.slice(0, 5).join(", ") + (L.length > 5 ? "…" : "") });
}

/* A REVISÃO DO TEXTO COLADO: uma decisão por mudança sugerida, com as linhas que sairiam por inteiro
 * (para poder restaurar depois). original = a pessoa usou o texto original: recusou tudo. */
function leiDecColagem(c, original) {
  try {
    const mud = (c.pre && c.pre.mudancas) || [];
    if (!mud.length) return;
    const nome = leiDecNomeAtual() || t("dec_lei_nova");
    const L = String(c.texto || "").split("\n");
    decRegistrarLote(mud.map((m) => {
      const anexo = m.grupo === "anexo";
      const padrao = anexo ? "separar" : !m.mantido;
      const d = original ? (anexo ? "manter" : false) : (c.decisoes || {})[m.id];
      let decisao, escolha = "";
      if (anexo) {
        decisao = d === "separar" ? "aceitou" : d === "descartar" ? "mudou" : "recusou";
        escolha = d === "descartar" ? "descartar" : "";
      } else decisao = d ? "aceitou" : "recusou";
      const sai = m.grupo === "cabecalho" || m.grupo === "pagina" || m.grupo === "tachado" || m.grupo === "sumario" || anexo;
      let nums = m.linhas || [];
      if (anexo) { nums = []; for (let k = m.linhas[0]; k <= m.linhas[1] && nums.length < 60; k++) nums.push(k); }
      const linhas = sai ? nums.slice(0, 60).map((k) => ({ linha: k, texto: L[k - 1] || "" })) : [];
      const risco = m.grupo === "grafia" || m.grupo === "letras" || m.grupo === "invisiveis" ? "baixo"
        : m.grupo === "remissao" || m.grupo === "tachado" || m.grupo === "quebra" || m.grupo === "sumario" ? "medio"
        : anexo ? (d === "descartar" ? "alto" : "medio")
        : decRiscoDoTexto(linhas.map((x) => x.texto));
      return {
        area: "colagem", regra: "colagem." + m.grupo, origem: "app", lei: nome,
        ref: anexo ? t("dec_linhas", { l: m.linhas[0] + "–" + m.linhas[1] }) : leiDecRefLinhas(m.linhas),
        motivo: t("lei_pre_h_" + m.grupo) + (m.motivo ? " [" + m.motivo + "]" : ""),
        risco, decisao, escolha,
        /* (19.232.0) "ia": a escolha que ficou é a que a IA sugeriu e a pessoa usou (lei-pre-ia.js) */
        via: original ? "texto_original" : (c.ia && c.ia.aplicadas && c.ia.aplicadas[m.id] !== undefined && c.ia.aplicadas[m.id] === d ? "ia"
          : (d === padrao ? "padrao" : "manual")),
        proposta: { acao: anexo ? "separar" : (sai ? "remover" : "corrigir"), amostra: m.antes || "", depois: m.depois || "",
          n: m.ocorrencias || nums.length || 1, linhas },
      };
    }));
  } catch (e) {}
}

/* OS ARTIGOS REPETIDOS: uma decisão por número. "aceitou" = ficou o que o app sugeriu.
 * O que SAIU DE VERDADE vem do resultado aplicado (res.resumo), e não do que a sugestão previa: numa lei
 * guardada, a redação nova pode virar ALTERAÇÃO — a base fica com o texto antigo e é o texto novo que sai
 * da base. As linhas gravadas são as que saíram, por inteiro, para dar para restaurar. */
function leiDecRepetidos(c, res) {
  try {
    const nome = leiDecNomeAtual() || t("dec_lei_nova");
    decRegistrarLote((c.grupos || []).map((g) => {
      const d = (c.decisoes || {})[g.num] || {};
      const aceitou = d.manter !== undefined && d.manter !== "todas" && d.manter === g.sugerido;
      const cands = g.candidatos || [];
      const ap = ((res && res.resumo) || []).filter((x) => x.num === g.num)[0] || {};
      const sairia = cands.filter((x) => x.indice !== g.sugerido);
      const saiu = ap.acao === "manter" ? cands.filter((x) => x.indice !== ap.indice)
        : ap.acao === "alteracao" ? cands.filter((x) => x.indice === d.manter) : [];
      const tirar = saiu;
      return {
        area: "repetidos", regra: "repetidos." + (g.intra ? "intra" : (g.motivo || "posicao")), origem: "app", lei: nome,
        ref: "art. " + g.numCru,
        motivo: (g.motivo || "") + (g.fonte ? " · " + g.fonte : "") + " · " + t("dec_confianca", { c: g.confianca }),
        risco: g.confianca === "forte" ? "baixo" : "alto",
        decisao: d.auto ? "automatico" : (aceitou ? "aceitou" : "recusou"),
        escolha: aceitou ? "" : (d.manter === "todas" || d.manter === undefined ? t("dec_manter_todas") : t("dec_outra_ocorrencia")),
        via: "item",
        proposta: { acao: ap.acao === "alteracao" ? t("dec_rep_alteracao") : (ap.acao === "manter" ? t("dec_rep_remover") : t("dec_rep_nada")),
          amostra: sairia[0] ? sairia[0].texto : "", n: tirar.length,
          linhas: tirar.map((x) => ({ linha: x.linha, texto: x.texto })) },
      };
    }));
  } catch (e) {}
}

/* A VERSÃO NOVA: uma decisão por artigo comparado (troca de redação, artigo novo, artigo que
 * não aparece). Os alertas da comparação dizem o risco. */
function leiDecVersao(itens, fonte) {
  try {
    const nome = leiDecNomeAtual();
    decRegistrarLote((itens || []).map((item) => {
      const al = item.alertas || [];
      const alertas = al.map((a) => a.k + (a.sev ? ":" + a.sev : ""));
      const tipo = /^ANEXO:/.test(item.num) ? "anexo" : item.tipo;
      return {
        area: "versao", regra: "versao." + tipo, origem: "app", lei: nome,
        ref: /^ANEXO:/.test(item.num) ? String(item.num).replace(/^ANEXO:\s*/, "") : "art. " + (item.numCru || item.num),
        motivo: (fonte || "") + (alertas.length ? " · " + t("dec_alertas") + " " + alertas.join(", ") : ""),
        risco: al.some((a) => a.sev === "alerta") ? "alto" : (al.some((a) => a.sev === "aviso") ? "medio" : "baixo"),
        decisao: item.aceito ? "aceitou" : (item.recusado ? "recusou" : "sem_decisao"),
        via: item.explicacao ? "com_explicacao" : (item.viaLote ? "lote_sem_risco" : "item"),
        proposta: { acao: tipo === "revogado" ? "marcar como revogado (o artigo some da leitura)"
            : /_texto$/.test(tipo) ? "marcar como revogado (o próprio texto novo já diz isso)"
            : tipo === "mudou" ? "trocar a redação" : tipo === "novo" ? "acrescentar o artigo" : "substituir o anexo",
          amostra: item.antigo || "", depois: item.novo || "", n: 1, alertas },
      };
    }));
  } catch (e) {}
}

/* O QUE A PESSOA PEDE PARA APAGAR (artigo, lei): também fica, com o que se perdia */
function leiDecApagar(regra, lei, ref, amostra, aceitou, extra) {
  try {
    decRegistrar({
      area: "apagar", regra, origem: "pessoa", lei, ref, motivo: t("dec_apagar_motivo"),
      risco: regra === "apagar.lei" ? "alto" : "medio", decisao: aceitou ? "aceitou" : "recusou", via: "pedido",
      proposta: Object.assign({ acao: regra === "apagar.lei" ? "apagar a lei da biblioteca" : (regra === "apagar.revogar" ? "marcar o artigo como revogado" : "apagar o artigo"),
        amostra, n: 1 }, extra || {}),
    });
  } catch (e) {}
}

function leiPreConfirmar() {
  const c = leiPreCtx;
  if (!c) return false;
  leiDecColagem(c, false);
  const res = leiAplicarPreprocesso(c.texto, c.pre.mudancas, c.decisoes);
  /* (19.162.0) as correções à mão esperam a lei ser gravada (e entram no histórico de decisões) */
  if (typeof leiCorrConfirmadas === "function") { const cr = leiCorrConfirmadas(c); if (cr.length) res.correcoes = cr; }
  const aceitas = c.pre.mudancas.filter((m) => leiPreAceita(c, m)).length;
  /* (v19.132.0) as escolhas dos números com letra nascem junto com a lei (modo criar) */
  const ajRec = c.modo === "criar" && c.ajRec && Object.keys(c.ajRec).length ? Object.assign({}, c.ajRec) : null;
  if (ajRec) res.ajustesRecusados = ajRec;
  leiPreCtx = null;
  $("dlgLeiPre").close();
  leiPreAvisar("");
  try {
    leiReg(c.modo === "atualizar" ? "atualizacao" : "gravar", "revisão da colagem: escolhas confirmadas",
      JSON.stringify(res.resumo) + (ajRec ? " · números com letra trocados: " + Object.keys(ajRec).join(", ") : "")
      + ((c.correcoes || []).length ? " · " + c.correcoes.length + " correção(ões) à mão" : ""));
  } catch (e) {}
  /* (v18.66.0) no registro: grupo a grupo, quantas sugestões e quantas a pessoa aceitou */
  try {
    const det = [];
    LEI_PRE_GRUPOS.forEach((g) => {
      const it = c.pre.mudancas.filter((m) => m.grupo === g);
      if (!it.length) return;
      det.push(g + ": " + it.length + " · " + t("lei_fx_d_aceitas") + " " + it.filter((m) => leiPreAceita(c, m)).length
        + " — " + it.slice(0, 3).map((m) => String(m.antes || "").replace(/\s+/g, " ").slice(0, 90)).join(" | "));
    });
    if ((c.correcoes || []).length && typeof leiCorrRelatorio === "function") leiCorrRelatorio(c).forEach((x) => det.push(x.trim()));
    leiFluxoEtapa("limpeza", t("lei_fx_r_limpeza", { n: c.pre.mudancas.length, a: aceitas, x: (res.resumo && res.resumo.anexosSeparados) || 0 }), det);
  } catch (e) {}
  toastMsg(t("lei_pre_t_confirmado", { n: aceitas, a: (res.resumo && res.resumo.anexosSeparados) || 0 }), 3200);
  c.aoConfirmar(res);
  return true;
}

/* "usar o texto original": segue sem limpar nada */
function leiPreOriginal() {
  const c = leiPreCtx;
  if (!c) return false;
  leiDecColagem(c, true);
  leiPreCtx = null;
  $("dlgLeiPre").close();
  leiPreAvisar("");
  try {
    leiReg(c.modo === "atualizar" ? "atualizacao" : "gravar", "revisão da colagem: seguiu com o texto original", "");
  } catch (e) {}
  try { leiFluxoEtapa("limpeza", t("lei_fx_r_limpeza_original", { n: c.pre.mudancas.length }), []); } catch (e) {}
  toastMsg(t("lei_pre_t_original"), 3200);
  /* (19.162.0) as correções à mão valem também aqui: são suas, não do app */
  if (typeof leiCorrConfirmadas === "function") leiCorrConfirmadas(c);
  /* "o texto original" mantém tudo, mas as marcas do tachado (só da colagem) nunca ficam */
  c.aoConfirmar({ texto: leiTirarMarcasTachado(c.texto), anexos: [], resumo: {} });
  return true;
}

/* COLAR COM FORMATAÇÃO: o Planalto risca o texto antigo/revogado, e o risco só viaja no HTML da área de
 * transferência. Se o HTML traz trecho riscado, o texto puro (o de sempre) entra com ~~ em volta do que estava
 * riscado, e a revisão da colagem mostra esses trechos para a pessoa decidir. Se as duas versões não batem
 * letra por letra, cola como veio e avisa — nunca marca no lugar errado. Sem trecho riscado, nada muda. */
/* põe o texto no campo, no lugar do cursor (ou da seleção), e deixa o cursor depois dele */
function leiInserirNoCampo(ta, texto) {
  const a = ta.selectionStart || 0, b = ta.selectionEnd || 0;
  ta.value = String(ta.value || "").slice(0, a) + texto + String(ta.value || "").slice(b);
  ta.selectionStart = ta.selectionEnd = a + texto.length;
  try { if (ta.dispatchEvent && typeof Event === "function") ta.dispatchEvent(new Event("input", { bubbles: true })); } catch (e) {}
}

/* ABRIR O ARQUIVO .htm SALVO DA PÁGINA da lei: o risco do texto antigo, as tabelas e os acentos vêm completos, sem
 * depender da área de transferência. Vai para o campo como o colar com formatação: os trechos riscados entram com
 * ~~ e a revisão da colagem pergunta o que fazer com eles. */
/* (v18.67.0) ler um arquivo de lei (.docx, .htm ou — v19.3.0 — .pdf) → { r, tipo } ou null, avisando o motivo quando não dá */
async function leiLerArquivoLei(file) {
  let r = null, tipo = "htm";
  try {
    const bytes = await file.arrayBuffer();
    tipo = leiTipoDeArquivo(file.name, bytes);
    /* (v19.3.0) PDF: lido direto (lei-pdf.js), com o risco do texto revogado. Sem texto (escaneado) ou sem o leitor
     * (primeira vez sem internet), diz o motivo. */
    if (tipo === "pdf" && typeof leiTextoDePdf === "function") {
      let ultimo = 0;
      r = await leiTextoDePdf(bytes, { onProgresso: (p, n) => {
        if (n >= 10 && (p === 1 || p - ultimo >= 25)) { ultimo = p; toastMsg(t("lei_pdf_lendo", { p, n }), 4000); }
      } });
      if (r && /^pdf_/.test(r.motivo || "")) {
        toastMsg(t("lei_" + r.motivo), 12000);
        try { leiReg("gravar", "arquivo .pdf: " + r.motivo, String(file.name || "") + " · " + (r.paginas || 0) + " página(s)"); } catch (e) {}
        return null;
      }
      try { leiReg("gravar", "arquivo .pdf convertido: " + r.paginas + " página(s), " + (r.n || 0) + " trecho(s) riscado(s)", String(file.name || "")); } catch (e) {}
    } else if (tipo !== "htm" && tipo !== "docx") {
      toastMsg(t(tipo === "pdf" ? "lei_arq_pdf" : "lei_arq_tipo", { x: "." + tipo }), 12000);
      try { leiReg("gravar", "arquivo ." + tipo + ": tipo que o app não lê", String(file.name || "")); } catch (e) {}
      return null;
    }
    if (tipo !== "pdf") r = tipo === "docx" ? await leiTextoDeDocx(bytes) : leiTextoDeArquivoHtml(bytes);
  } catch (e) { r = null; }
  if (!r || !String(r.texto || "").trim()) {
    toastMsg(t(!r || r.motivo === "nao_docx" || r.motivo === "sem_zip" ? (tipo === "docx" ? "lei_arq_erro_docx" : "lei_arq_erro") : "lei_arq_vazio"), 8000);
    try { leiReg("gravar", "arquivo ." + tipo + ": não foi possível ler", String(file.name || "")); } catch (e) {}
    return null;
  }
  return { r, tipo };
}

async function leiArquivoHtmlLido(file, alvoId) {
  const ta = $(alvoId);
  if (!ta || !file) return false;
  const lido = await leiLerArquivoLei(file);
  if (!lido) return false;
  const { r, tipo } = lido;
  leiInserirNoCampo(ta, r.texto);
  /* (v18.66.0) o arquivo é a ENTRADA do registro da inclusão (criar a lei, ou a versão nova / lei que altera) */
  try {
    if (alvoId === "leiUpdTexto") leiFluxoGarantir("atualizar", leiIdAtual ? leiDe(leiIdAtual) : null);
    else if (!leiIdAtual) leiFluxoGarantir("criar", null);
    /* (19.233.0) a moldura do site (menu, rodapé, formulários) que ficou de fora: quanto e o começo dela, para conferir */
    const det = [t("lei_fx_d_comeco") + " " + r.texto.replace(/\s+/g, " ").slice(0, 200)];
    if (r.bloco) det.push(t("lei_fx_d_moldura", { c: r.bloco.fora, a: r.bloco.amostra }));
    leiFluxoEtapa("entrada", t("lei_fx_r_arquivo", { a: String(file.name || "?"), x: "." + tipo, c: r.texto.length, l: r.texto.split("\n").length, n: r.n }), det);
  } catch (e) {}
  toastMsg((r.n ? t("lei_arq_ok", { n: r.n }) : t(tipo === "docx" ? "lei_arq_ok0_docx" : "lei_arq_ok0", { c: r.texto.length }))
    + (r.bloco ? " " + t("lei_arq_moldura", { c: r.bloco.fora }) : ""), 9000);
  try { leiReg("gravar", "arquivo ." + tipo + " lido: " + r.texto.length + " caractere(s), " + r.n + " trecho(s) riscado(s)"
    + (r.bloco ? " · moldura do site de fora: " + r.bloco.fora + " caractere(s)" : ""), String(file.name || "")); } catch (e) {}
  return true;
}

function leiColarComTachado(ev) {
  const cd = ev && ev.clipboardData;
  if (!cd || !cd.getData || ev.defaultPrevented) return false;
  const html = cd.getData("text/html");
  if (!html || !/line-through|<strike|<s[\s>]|<del[\s>]/i.test(html)) return false;
  const plain = cd.getData("text/plain");
  if (!plain) return false;
  const r = leiMarcarTachado(plain, html);
  if (!r.n) {
    if (r.motivo === "nao_alinhou") { toastMsg(t("lei_col_tch_nao"), 6000); try { leiReg("gravar", "colagem com tachado: não foi possível localizar os trechos", ""); } catch (e) {} }
    return false;
  }
  if (ev.preventDefault) ev.preventDefault();
  leiInserirNoCampo(ev.target, r.texto);
  toastMsg(t("lei_col_tch_ok", { n: r.n }), 6000);
  try { leiReg("gravar", "colagem com tachado: " + r.n + " trecho(s) riscado(s) identificado(s)", ""); } catch (e) {}
  return true;
}

function leiPreCancelar() {
  if ($("dlgLeiPre")) $("dlgLeiPre").close();
  if (!leiPreCtx) return;
  const modo = leiPreCtx.modo;
  leiPreCtx = null;
  leiPreAvisar("");
  try { leiReg(modo === "atualizar" ? "atualizacao" : "gravar", "revisão da colagem: voltou para revisar o texto", ""); }
  catch (e) {}
  toastMsg(t("lei_pre_t_voltar"), 3200);
}

/* =====================================================================
 * ANTES DE COMPARAR UMA VERSÃO NOVA — o texto é desta lei? é a lei inteira?
 *
 * Três coisas que a comparação artigo a artigo não sabe sozinha:
 *   · o texto novo se apresenta como OUTRA lei (número/ano diferentes);
 *   · o texto é de uma lei que ALTERA (traz "[...]", "(NR)", "passa a
 *     vigorar…"): comparar trocaria artigos inteiros por trechos;
 *   · o texto novo tem só uma fração dos artigos: colagem incompleta, ou
 *     só as alterações. Nesse caso "não apareceu" NÃO é "foi revogado".
 * A pessoa escolhe; escolher "só os presentes" é o modo seguro.
 * ===================================================================== */
let leiUpdModoAusentes = "revogar";
let leiUpdAlteradora = null;      /* {texto, par}: a lei que ALTERA, lida, enquanto se decide */
let leiUpdInfo = null;
let leiCobCtx = null;

function leiUpdGuardas(l, novoTexto) {
  const antigos = leiArtigos(l.texto);
  const novos = leiArtigos(novoTexto);
  const ident = leiConfereIdentidade(l, novoTexto);
  const alt = leiPareceAlteradora(novoTexto);
  const cob = leiCoberturaDaAtualizacao(antigos, novos);
  const baixa = cob.total >= 10 && cob.pct < 0.5;
  const avisos = [];
  /* (19.287.0) O TEXTO É A PRÓPRIA LEI ABERTA, e ela é uma lei que altera OUTRA (a Resolução CGIBS 13 colada na própria
   * Resolução 13). "Tratar como lei que altera esta" mesclava nela mesma o artigo que ela muda em outra lei (o art. 617
   * da Resolução 6 virava "artigo novo" da 13). Agora: levar as mudanças para a lei alterada, ou comparar como a mesma lei. */
  const propria = alt.sim && leiUpdEhPropria(l, novoTexto, ident);
  let alvo = null;
  if (propria) alvo = leiUpdAlvoDaPropria(l, novoTexto);
  if (ident.conflito) avisos.push({ k: "identidade", novo: ident.novo.nome, gravada: l.nome });
  if (propria) avisos.push({ k: "propria", nome: l.nome, alvo: alvo ? alvo.nome : t("lei_cob_outra_lei") });
  else if (alt.sim) avisos.push({ k: "alteradora", s: alt.sinais.map((x) => t("lei_cob_s_" + x)).join(", ") });
  if (baixa && !propria) avisos.push({ k: "cobertura", n: cob.presentes, total: cob.total });
  return { avisos, baixa: baixa && !propria, alt: alt.sim && !propria, ident: ident.conflito, cob, propria, alvo };
}
/* o texto colado se apresenta como ESTA lei (mesma espécie, número e ano)? */
function leiUpdEhPropria(l, texto, ident) {
  const id = ident || leiConfereIdentidade(l, texto);
  return !!(l && id && id.novo && !id.conflito && l.numero && leiNumeroNorm(id.novo.numero) === leiNumeroNorm(l.numero));
}
/* a lei que ela altera, se estiver na biblioteca (a mais provável, nunca ela mesma): { id, nome } ou null */
function leiUpdAlvoDaPropria(l, texto) {
  try {
    /* o alvo de cada bloco de alteração (a introdução "o art. 617 do Regulamento…, divulgado pela Resolução CGIBS nº 6…
     * passa a vigorar"), nunca o título da própria lei */
    const blocos = (leiLerCitacoes(String(texto || "").split("\n"), {}).blocos || []).filter((b) => b && b.alvo);
    for (const b of blocos) {
      const c = leiAlvosCandidatos(b.alvo).filter((x) => x.id !== l.id);
      if (c.length) return { id: c[0].id, nome: c[0].nome };
    }
    return null;
  } catch (e) { return null; }
}
/* LEVAR AS MUDANÇAS PARA A LEI ALTERADA: abre a outra lei e já começa a atualização dela com este texto, no modo
 * "lei que altera" (o texto já passou pela limpeza) */
function leiUpdLevarParaAlvo(alvoId, texto) {
  const alvo = leiDe(alvoId);
  if (!alvo) return false;
  const de = leiDe(leiIdAtual);
  const disc = (leiAtual && leiAtual.disciplina) || "", top = (leiAtual && leiAtual.topico) || "";
  if ($("dlgLeiAtualizar") && $("dlgLeiAtualizar").open) $("dlgLeiAtualizar").close();
  try { leiReg("atualizacao", "o texto é a própria lei aberta: as mudanças vão para a lei que ela altera", (de ? de.nome : "?") + " → " + alvo.nome); } catch (e) {}
  leiAbrir(disc, top, alvoId);
  leiAtualizarAbrir();
  $("leiUpdTexto").value = texto;
  if ($("leiUpdModoAlt")) { $("leiUpdModoAlt").checked = true; if ($("leiUpdModoCompleta")) $("leiUpdModoCompleta").checked = false; }
  const idf = leiIdentificar(texto);
  if (idf) $("leiUpdFonte").value = idf.curto;
  try { toastMsg(t("lei_upd_levado", { a: alvo.nome, d: de ? de.nome : "" }), 6000); } catch (e) {}
  leiAtualizarComparar({ modoAlt: true, limpo: true });
  return true;
}

function leiUpdGuardaAbrir(g, aoContinuar) {
  leiCobCtx = { g, escolha: "", aoContinuar };
  leiCobPintar();
  abrirModal("dlgLeiCob");
  try {
    leiReg("atualizacao", "conferência da versão nova aberta",
      g.avisos.map((a) => a.k).join(" · "));
  } catch (e) {}
}

function leiCobPintar() {
  const c = leiCobCtx;
  if (!c) return;
  $("leiCobAjuda").textContent = t("lei_cob_ajuda");
  const av = $("leiCobAvisos");
  av.innerHTML = "";
  c.g.avisos.forEach((a) => {
    const d = document.createElement("div");
    d.className = "lei-upd-al alerta";
    d.textContent = t("lei_cob_a_" + a.k, a);
    av.append(d);
  });
  const ops = [];
  /* (19.287.0) a própria lei: levar para a lei alterada (quando ela está na biblioteca) ou comparar como a mesma lei */
  if (c.g.propria) {
    if (c.g.alvo) ops.push("levar");
    ops.push("mesma");
  }
  if (c.g.alt) ops.push("alteracoes");
  if (c.g.baixa || c.g.alt) ops.push("presentes");
  if (c.g.baixa && !c.g.alt) ops.push("revogar");
  if (!c.g.baixa && !c.g.alt && c.g.ident) ops.push("continuar");
  const ox = $("leiCobOpcoes");
  ox.innerHTML = "";
  ops.forEach((v) => {
    const lb = document.createElement("label");
    lb.className = "lei-dup-op" + (c.escolha === v ? " sel" : "");
    const r = document.createElement("input");
    r.type = "radio";
    r.name = "leiCob";
    r.value = v;
    r.checked = c.escolha === v;
    r.onchange = () => { c.escolha = v; leiCobPintar(); };
    const tx = document.createElement("span");
    tx.className = "lei-dup-op-tit";
    tx.textContent = t("lei_cob_o_" + v, { alvo: c.g.alvo ? c.g.alvo.nome : "", nome: (c.g.avisos.find((a) => a.k === "propria") || {}).nome || "" });
    lb.append(r, tx);
    ox.append(lb);
  });
  $("btnLeiCobConfirmar").disabled = !c.escolha;
  $("leiCobFim").textContent = t(c.escolha ? "lei_cob_pronto" : "lei_cob_escolha");
}

function leiCobConfirmar() {
  const c = leiCobCtx;
  if (!c || !c.escolha) return false;
  leiCobCtx = null;
  $("dlgLeiCob").close();
  try { leiReg("atualizacao", "conferência da versão nova: escolha", c.escolha); } catch (e) {}
  try {
    decRegistrar({ area: "versao", regra: "versao.cobertura", origem: "app", lei: leiDecNomeAtual(),
      motivo: ((c.g && c.g.avisos) || []).map((a) => a.k).join(" · "),
      risco: c.escolha === "revogar" ? "alto" : "medio", decisao: "escolheu", escolha: c.escolha, via: "item",
      proposta: { acao: t("lei_cob_o_" + c.escolha), n: 1 } });
  } catch (e) {}
  c.aoContinuar(c.escolha);
  return true;
}

function leiCobCancelar() {
  if ($("dlgLeiCob")) $("dlgLeiCob").close();
  if (!leiCobCtx) return;
  leiCobCtx = null;
  try { leiReg("atualizacao", "conferência da versão nova: voltou para revisar o texto", ""); } catch (e) {}
}

/* A numeração de uma lei JÁ GUARDADA: o aviso ao lado dos repetidos */
let leiNumeracaoMemo = { chave: "", res: null };
function leiNumeracaoDaLei(l) {
  const vazio = { problemas: [], graves: [] };
  if (!l || !String(l.texto || "").trim()) return vazio;
  const chave = l.id + "|" + leiHashTexto(l.texto) + "|" + leiHashTexto(leiJsonEstavel(l.ajustesRecusados || {}));
  if (leiNumeracaoMemo.chave !== chave) {
    const arts = leiArtigos(l.texto, leiOpcDaLei(l));
    leiNumeracaoMemo = { chave, res: arts.length >= LEI_NUMERACAO_MIN_ARTIGOS && !leiEhAlteradora(l.texto) ? leiNumeracao(arts) : vazio };
  }
  return leiNumeracaoMemo.res;
}

/* ESCONDER OS 29 ANEXOS DE UMA LEI GRANDE, SEM APAGAR NADA.
 * Cada anexo já nasce recolhido (um <details> fechado) — mas numa lei como a LC 214/2025,
 * só as 29 LINHAS de "▸ ANEXO N · tal caracteres" empurram a leitura para baixo da tela.
 * Um interruptor único esconde a lista inteira (lembrado entre leis, do mesmo jeito que
 * "ver maior" em Horas por assunto e "ampliar" na Biblioteca de cartões): quem está lendo
 * o corpo da lei não vê nenhuma linha de anexo até pedir para ver. */
let _leiAnexosOcultos = null;
function leiAnexosOcultosLer() {
  if (_leiAnexosOcultos === null) {
    try { _leiAnexosOcultos = localStorage.getItem("eac_lei_anexos_ocultos") === "1"; }
    catch (e) { _leiAnexosOcultos = false; }
  }
  return _leiAnexosOcultos;
}
function leiAnexosAlternar() {
  _leiAnexosOcultos = !leiAnexosOcultosLer();
  try { localStorage.setItem("eac_lei_anexos_ocultos", _leiAnexosOcultos ? "1" : "0"); } catch (e) {}
  leiPintarAnexos();
}

/* Os ANEXOS separados na colagem: sob o texto da lei, um bloco recolhível por anexo */
function leiPintarAnexos() {
  const cx = $("leiAnexos");
  if (!cx) return;
  cx.innerHTML = "";
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  const an = (l && l.anexos) || [];
  if (!an.length) { cx.hidden = true; return; }
  cx.hidden = false;
  const ocultos = leiAnexosOcultosLer();
  const h = document.createElement("div");
  h.className = "duv-titulo lei-anexos-cab";
  const tit = document.createElement("span");
  tit.textContent = t("lei_anexos_titulo", { n: an.length });
  h.append(tit);
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn-min lei-anexos-alternar";
  btn.textContent = t(ocultos ? "lei_anexos_mostrar" : "lei_anexos_ocultar");
  btn.title = t("lei_anexos_ocultar_tip");
  btn.onclick = leiAnexosAlternar;
  h.append(btn);
  cx.append(h);
  if (ocultos) return;
  an.forEach((a) => {
    const det = document.createElement("details");
    det.className = "lei-anexo";
    const sm = document.createElement("summary");
    const ult = (a.historico || []).slice(-1)[0];
    sm.textContent = a.titulo + " · " + t("lei_anexo_tam", { n: String(a.texto || "").length })
      + (a.revogado ? " · " + t("lei_anexo_revogado", { f: (ult && ult.fonte) || "—" })
        : (a.textoOriginal !== undefined ? " · " + t("lei_anexo_subst", { f: (ult && ult.fonte) || "—" }) : ""));
    const tx = document.createElement("div");
    tx.className = "lei-anexo-txt";
    tx.textContent = a.texto || "";
    det.append(sm, tx);
    if (a.textoOriginal !== undefined && String(a.textoOriginal).trim() && a.textoOriginal !== a.texto) {
      const ant = document.createElement("details");
      ant.className = "lei-anexo lei-anexo-anterior";
      const s2 = document.createElement("summary");
      s2.textContent = t("lei_anexo_anterior");
      const t2 = document.createElement("div");
      t2.className = "lei-anexo-txt";
      t2.textContent = a.textoOriginal;
      ant.append(s2, t2);
      det.append(ant);
    }
    cx.append(det);
  });
}

/* Pinta o texto com as palavras que NÃO existem no outro lado marcadas,
 * preservando as quebras de linha (leiPalavrasDiferentes as achata) */
function leiMarcarDiferencas(el, txt, contra, cls) {
  const limpa = (w) => String(w).toLowerCase().replace(/^[^a-z0-9à-ú]+|[^a-z0-9à-ú]+$/gi, "");
  const contagem = {};
  String(contra || "").split(/\s+/).forEach((w) => {
    const k = limpa(w);
    if (k) contagem[k] = (contagem[k] || 0) + 1;
  });
  String(txt || "").split(/(\s+)/).forEach((tok) => {
    if (!tok) return;
    if (/^\s+$/.test(tok)) { el.append(document.createTextNode(tok)); return; }
    const k = limpa(tok);
    if (k && contagem[k] > 0) { contagem[k]--; el.append(document.createTextNode(tok)); return; }
    if (!k) { el.append(document.createTextNode(tok)); return; }
    const m = document.createElement("mark");
    m.className = cls || "lei-upd-marca";
    m.textContent = tok;
    el.append(m);
  });
}

function leiNovaAbrir() {
  leiIdAtual = "";
  $("leiTexto").value = "";
  leiSujo = false;
  leiTrocarModo("editar");
  leiPintar();
  uiAlert(t("lei_colar_instrucao"));
}

/* De qual(is) disciplina(s) uma lei já serve, lido pelos próprios tópicos
 * ligados a ela — sem campo novo no dado, porque a lei pode legitimamente
 * servir mais de uma disciplina ao mesmo tempo (a 4.320 em "Receita
 * pública" E "Despesa pública", disciplinas diferentes do mesmo edital
 * ou de editais diferentes). */
function leiDisciplinasDe(l) {
  const vistas = {};
  (l.topicos || []).forEach((c) => {
    const disc = String(c).split("›")[0];
    if (disc) vistas[disc] = true;
  });
  return Object.keys(vistas);
}

function leiVincularAbrir(siglaParaLembrar) {
  const cx = $("leiVincCx");
  if (!cx) return;
  if (!leiAtual || !leiAtual.chave) return;
  cx.innerHTML = "";
  /* VINCULAR À FORÇA, POR ESTA PORTA TAMBÉM: quando a janela foi aberta
   * a partir de uma citação de sigla desconhecida ("CTN"), escolher a
   * lei aqui é dizer o que a sigla significa — e a sigla vira apelido
   * da lei escolhida. A sigla fica na CLOSURE desta chamada, e não numa
   * variável global à espera: uma variável esquecida vazaria para a
   * próxima vez que alguém abrisse esta janela por outro motivo. */
  const sigla = String(siglaParaLembrar || "");
  if ($("leiVincLembrar")) {
    $("leiVincLembrar").hidden = !sigla;
    if (sigla) $("leiVincLembrar").textContent = t("lei_vinc_lembrar", { l: sigla });
  }
  const minha = leisChaveComparavel(leiAtual.chave);
  const outras = leisLista().filter((l) =>
    !(l.topicos || []).some((c) => leisChaveComparavel(c) === minha));
  if (!outras.length) { uiAlert(t("lei_vincular_vazio")); return; }

  /* (19.81.0) A JANELA COM BUSCA. Com 30+ leis guardadas, achar a 4.320 rolando uma lista era o trabalho todo. Agora:
   * uma busca que acha pelo nome, pela sigla (CTN), pelo número com ou sem ponto ("4320" acha "4.320") e pelos tópicos
   * em que a lei já é usada; filtros desta disciplina / outras / todas; ordem por uso ou A–Z; e Enter liga a lei quando
   * só sobra uma. A lista mostra o que decide: nome, siglas, artigos e onde já é usada. */
  const desta = outras.filter((l) => leiDisciplinasDe(l).some((d) =>
    leisChaveComparavel(d) === leisChaveComparavel(leiAtual.disciplina)));
  const ligar = (l) => {
    leiLigar(l.id, leiAtual.chave);
    if (sigla) {
      try {
        if (leiApelidoAdicionar(l.id, sigla)) {
          leiReg("vinculo", "sigla vinculada à lei à força", sigla + " → " + l.nome);
        }
      } catch (e) {}
    }
    $("dlgLeiVincular").close();
    leiTrocarPara(l.id);
  };
  const st = { q: "", grupo: desta.length ? "desta" : "todas", ordem: "uso" };
  const barra = $("leiVincBarra");
  if (barra) {
    barra.innerHTML = "";
    const busca = document.createElement("input");
    busca.type = "search"; busca.id = "leiVincBusca"; busca.className = "lei-vinc-busca";
    busca.placeholder = t("lei_vinc_busca_ph");
    busca.setAttribute("aria-label", t("lei_vinc_busca_ph"));
    busca.oninput = () => { st.q = busca.value; pinta(); };
    busca.onkeydown = (ev) => {
      if (ev.key !== "Enter") return;
      ev.preventDefault();
      const vis = leiVincFiltrar(outras, desta, st);
      if (vis.length === 1) ligar(vis[0]);
    };
    const linha = document.createElement("div");
    linha.className = "lei-vinc-filtros";
    const chips = document.createElement("div");
    chips.className = "lei-vinc-chips"; chips.setAttribute("role", "group");
    [["desta", t("lei_vinc_f_desta", { n: desta.length })], ["outras", t("lei_vinc_f_outras", { n: outras.length - desta.length })], ["todas", t("lei_vinc_f_todas", { n: outras.length })]]
      .forEach(([k, rot]) => {
        if (k === "desta" && !desta.length) return;
        if (k === "outras" && outras.length === desta.length) return;
        const b = document.createElement("button");
        b.type = "button"; b.id = "leiVincF_" + k; b.className = "di-per"; b.textContent = rot;
        b.onclick = () => { st.grupo = k; pinta(); };
        chips.append(b);
      });
    const ord = document.createElement("select");
    ord.id = "leiVincOrdem"; ord.className = "lei-vinc-ordem";
    [["uso", t("lei_vinc_o_uso")], ["az", t("lei_vinc_o_az")], ["artigos", t("lei_vinc_o_artigos")]].forEach(([v, rot]) => {
      const o = document.createElement("option"); o.value = v; o.textContent = rot; ord.append(o);
    });
    ord.onchange = () => { st.ordem = ord.value; pinta(); };
    linha.append(chips, ord);
    const conta = document.createElement("div");
    conta.id = "leiVincConta"; conta.className = "nota lei-vinc-conta";
    barra.append(busca, linha, conta);
  }

  const item = (l) => {
    const el = document.createElement("div");
    el.className = "duv-item lei-vinc-item";
    const corpo = document.createElement("div");
    corpo.className = "lei-vinc-corpo";
    const tit = document.createElement("div");
    tit.className = "duv-titulo lei-vinc-nome";
    leiVincMarcar(tit, l.nome, st.q);
    /* só as siglas de verdade: as palavras que já estão no nome ("CÓDIGO", "TRIBUTÁRIO") não ajudam a reconhecer a lei */
    const doNome = leiVincNorm(l.nome).split(/[^a-z0-9]+/);
    const aps = String(l.apelido || "").split(/[\s/,]+/).filter(Boolean)
      .filter((a, i, arr) => arr.findIndex((b) => leiVincNorm(b) === leiVincNorm(a)) === i)
      .filter((a) => a.length <= 10 && doNome.indexOf(leiVincNorm(a)) < 0);
    if (aps.length) {
      const sg = document.createElement("span");
      sg.className = "lei-vinc-siglas";
      aps.slice(0, 4).forEach((a) => { const c = document.createElement("span"); c.className = "lei-vinc-sigla"; c.textContent = a; sg.append(c); });
      tit.append(" ", sg);
    }
    const sub = document.createElement("div");
    sub.className = "nota lei-vinc-sub";
    /* dizer QUEM já usa a lei é o que dá confiança de que é a mesma: "a 4.320 que você já leu em Receita" */
    const tops = (l.topicos || []).map((c) => String(c).split("›").pop());
    const onde = tops.slice(0, 3).join(", ") + (tops.length > 3 ? " " + t("lei_vinc_mais", { n: tops.length - 3 }) : "");
    sub.textContent = t("lei_vinc_sub2", { n: leiArtigos(l.texto).length, u: tops.length, onde: onde || "—" });
    if (tops.length > 3) sub.title = tops.join(", ");
    corpo.append(tit, sub);
    const b = document.createElement("button");
    b.className = "btn-min btn-min-ok lei-vinc-ligar";
    b.textContent = t("lei_vincular_este");
    b.onclick = () => ligar(l);
    el.append(corpo, b);
    return el;
  };

  function pinta() {
    cx.innerHTML = "";
    ["desta", "outras", "todas"].forEach((k) => {
      const b = $("leiVincF_" + k);
      if (b) { b.classList.toggle("ativa", st.grupo === k); b.setAttribute("aria-pressed", st.grupo === k ? "true" : "false"); }
    });
    const vis = leiVincFiltrar(outras, desta, st);
    const total = st.grupo === "desta" ? desta.length : st.grupo === "outras" ? outras.length - desta.length : outras.length;
    if ($("leiVincConta")) $("leiVincConta").textContent = st.q.trim() ? t("lei_vinc_conta", { n: vis.length, t: total }) : t("lei_vinc_conta_tudo", { t: total });
    if (!vis.length) {
      const v = document.createElement("p");
      v.className = "nota lei-vinc-vazio";
      v.textContent = st.q.trim() ? t("lei_vinc_nada", { q: st.q.trim() }) : t("lei_vincular_vazio");
      cx.append(v);
      if (st.q.trim() && st.grupo !== "todas" && leiVincFiltrar(outras, desta, Object.assign({}, st, { grupo: "todas" })).length) {
        const b = document.createElement("span");
        b.className = "lei-vinc-link"; b.setAttribute("role", "link"); b.tabIndex = 0;
        b.textContent = t("lei_vinc_buscar_todas");
        b.onclick = () => { st.grupo = "todas"; pinta(); };
        cx.append(b);
      }
      return;
    }
    /* em "todas", sem busca, os dois grupos continuam separados (a disciplina do tópico primeiro) */
    if (st.grupo === "todas" && !st.q.trim() && desta.length && desta.length < outras.length) {
      const rot1 = document.createElement("div");
      rot1.className = "lei-vinc-grupo";
      rot1.textContent = t("lei_vinc_grupo_disc", { d: leiAtual.disciplina });
      cx.append(rot1);
      vis.filter((l) => desta.indexOf(l) >= 0).forEach((l) => cx.append(item(l)));
      const rot2 = document.createElement("div");
      rot2.className = "lei-vinc-grupo";
      rot2.textContent = t("lei_vinc_grupo_outras");
      cx.append(rot2);
      vis.filter((l) => desta.indexOf(l) < 0).forEach((l) => cx.append(item(l)));
    } else vis.forEach((l) => cx.append(item(l)));
  }
  pinta();
  abrirModal("dlgLeiVincular");
  try { if ($("leiVincBusca")) setTimeout(() => { try { $("leiVincBusca").focus(); } catch (e) {} }, 0); } catch (e) {}
}

/* (19.81.0) PURA: as leis que passam no filtro e na busca, na ordem pedida. A busca casa cada palavra (todas precisam
 * aparecer) no nome, nas siglas, no número e nos tópicos/disciplinas em que a lei já é usada; sem acento, sem
 * maiúscula, e com os números sem ponto ("4320" acha "Lei 4.320/1964"). */
function leiVincNorm(s) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/(\d)\.(?=\d)/g, "$1").replace(/\s+/g, " ").trim();
}
function leiVincFiltrar(outras, desta, st) {
  const base = st.grupo === "desta" ? desta : st.grupo === "outras" ? outras.filter((l) => desta.indexOf(l) < 0) : outras.slice();
  const termos = leiVincNorm(st.q).split(" ").filter(Boolean);
  const casa = (l) => {
    if (!termos.length) return true;
    const alvo = leiVincNorm([l.nome, l.apelido, leiChamadasDe(l).join(" "), l.numero, l.especie, (l.topicos || []).join(" ").replace(/›/g, " ")].join(" "));
    return termos.every((x) => alvo.indexOf(x) >= 0);
  };
  const vis = base.filter(casa);
  const uso = (l) => (l.topicos || []).length;
  if (st.ordem === "az") vis.sort((a, b) => String(a.nome || "").localeCompare(String(b.nome || ""), "pt"));
  else if (st.ordem === "artigos") vis.sort((a, b) => leiArtigos(b.texto).length - leiArtigos(a.texto).length);
  else vis.sort((a, b) => uso(b) - uso(a) || String(a.nome || "").localeCompare(String(b.nome || ""), "pt"));
  /* com busca, o que casa no NOME vem antes do que só casa nos tópicos */
  if (termos.length) {
    const noNome = (l) => termos.every((x) => leiVincNorm(l.nome + " " + leiChamadasDe(l).join(" ")).indexOf(x) >= 0) ? 0 : 1;
    vis.sort((a, b) => noNome(a) - noNome(b));
  }
  return vis;
}
/* o nome com os trechos buscados em destaque (sem innerHTML: texto e <mark>) */
function leiVincMarcar(el, nome, q) {
  const txt = String(nome || "");
  const termos = leiVincNorm(q).split(" ").filter((x) => x.length >= 2);
  if (!termos.length) { el.textContent = txt; return; }
  const n = leiVincNorm(txt);
  /* o normalizado tira acentos e pontos entre números: o mapa leva cada posição do normalizado à do original */
  const mapa = [];
  let norm = "";
  for (let i = 0; i < txt.length; i++) {
    const ch = txt[i];
    if (ch === "." && /\d/.test(txt[i - 1] || "") && /\d/.test(txt[i + 1] || "")) continue;
    const c = ch.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    for (let k = 0; k < c.length; k++) { norm += c[k]; mapa.push(i); }
  }
  const marca = new Array(txt.length).fill(false);
  termos.forEach((x) => { let p = norm.indexOf(x); while (p >= 0) { for (let k = p; k < p + x.length; k++) marca[mapa[k]] = true; p = norm.indexOf(x, p + 1); } });
  let i = 0;
  while (i < txt.length) {
    let j = i;
    while (j < txt.length && marca[j] === marca[i]) j++;
    if (marca[i]) { const m = document.createElement("mark"); m.textContent = txt.slice(i, j); el.append(m); }
    else el.append(document.createTextNode(txt.slice(i, j)));
    i = j;
  }
  if (n === "") el.textContent = txt;
}

/* ---------------------------------------------------------------------
 * PROCEDÊNCIA (link, data, versão)
 * ------------------------------------------------------------------ */

function leiProcAbrir() {
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  if (!l) { uiAlert(t("lei_proc_sem_lei")); return; }
  $("leiProcNome").value = l.nome || "";
  $("leiProcFonte").value = l.fonte || "";
  /* (19.81.0) aberta pelo menu, sem o aviso de "lei recém-criada" nem as marcas de sugestão */
  if ($("leiProcNovaAviso")) $("leiProcNovaAviso").hidden = true;
  ["leiProcNome", "leiProcFonte", "leiProcData", "leiProcVersao", "leiProcApelido", "leiProcUf", "leiProcMunicipio", "leiProcOrgao"].forEach((id) => { const x = $(id); if (x && x.classList) x.classList.remove("lei-proc-sug"); });
  /* SEM DATA SALVA, O CAMPO NASCE VAZIO — nunca "hoje" por padrão.
   * Chutar hoje fazia abrir esta janela só para corrigir o link e
   * clicar "guardar" registrar "consultada hoje" mesmo que ninguém
   * tivesse conferido nada agora: uma data que parece confirmada e
   * nunca foi. leiPintarProcedencia já trata a ausência corretamente
   * ("nunca conferida") — quem decide que hoje É a data é a pessoa,
   * escolhendo, não o formulário chutando por ela. */
  $("leiProcData").value = l.consultadaEm || "";
  $("leiProcVersao").value = l.versao || "";
  leiProcLugarIniciar(l);
  if ($("leiProcApelido")) $("leiProcApelido").value = "";
  leiProcChamIniciar(l, false);
  abrirModal("dlgLeiProc");
}

/* =====================================================================
 * (19.284.0) "COMO AS CITAÇÕES CHAMAM ESTA LEI" EM ETIQUETAS. Cada nome é uma etiqueta inteira, com ✕ para tirar; o
 * app mostra o que já reconhece sozinho (não precisa escrever) e SUGERE o resto — a pessoa só toca para aceitar.
 * leiProcCham = { lista: [{ t, sug }], sugeridas: [], nao: [], auto: [] }; nada é gravado antes de "guardar".
 * ===================================================================== */
let leiProcCham = null;
/* as sugestões: a sigla consagrada, o título que o próprio nome traz ("Lei 14.133/2021 Lei de Licitações" →
 * "Lei de Licitações") e o "denominado …" do começo do texto ("Denominado Código Tributário Nacional pelo art. 7º…") */
function leiChamadasSugeridas(l, auto) {
  if (!l) return [];
  const out = [];
  const poe = (x) => { const v = String(x || "").replace(/\s+/g, " ").trim().replace(/^[-–—:,;(]+|[-–—:,;)]+$/g, "").trim(); if (v) out.push(v); };
  try {
    const c = leiCamposDoNome(l.nome || "");
    const k = String(c.especie || "").toLowerCase() + "|" + String(c.numero || "").replace(/\./g, "").replace(/^0+(?=\d)/, "") + "|" + String(c.ano || "");
    if (LEI_SIGLAS_CONHECIDAS[k]) poe(LEI_SIGLAS_CONHECIDAS[k]);
  } catch (e) {}
  const resto = String(l.nome || "").replace(/^\s*(?:Lei\s+Complementar|Lei\s+(?:Estadual|Municipal|Ordin[áa]ria)|Lei|LCP?|Decreto-Lei|Decreto|EC|Emenda\s+Constitucional|Medida\s+Provis[óo]ria|MP|Resolu[çc][ãa]o(?:\s+[A-Z]{2,12})?|Portaria(?:\s+[A-Z]{2,12})?|IN(?:\s+[A-Z]{2,12})?)\s*(?:n[ºo°.]*\s*)?[\d.]+(?:\s*\/\s*\d{2,4})?\s*/i, "");
  if (resto !== String(l.nome || "")) {
    resto.split(/\s+[-–—]\s+|^\s*[-–—]\s*/).forEach((p0) => {
      const p = String(p0 || "").trim();
      if (!p || /\d/.test(p)) return;
      if (/\s/.test(p)) poe(p);
      else if (/^[A-ZÀ-Ú]{2,10}$/.test(p)) poe(p);
    });
  }
  const den = String(l.texto || "").slice(0, 3000).match(/denominad[oa]s?\s+(?:de\s+)?[“"']?([A-ZÀ-Ú][\wÀ-ú]*(?:\s+(?:d[aeo]s?|e|[A-ZÀ-Ú][\wÀ-ú]*))*)/);
  if (den) poe(den[1].replace(/\s+(?:d[aeo]s?|e)$/i, ""));
  const ja = leiChamadasDe(l).concat(auto || [], l.chamadasNao || [], [l.nome || ""]).map((x) => leiTxtChave(x));
  return leiChamLimpar(out).filter((x) => ja.indexOf(leiTxtChave(x)) < 0);
}
function leiProcChamIniciar(l, nova) {
  const auto = leiChamadasAutomaticas(l);
  const lista = leiChamadasDe(l).map((x) => ({ t: x, sug: false }));
  let sugeridas = leiChamadasSugeridas(l, auto);
  /* lei recém-criada: as sugestões já entram na lista, marcadas (borda amarela) — "guardar" as confirma */
  if (nova) { sugeridas.forEach((x) => lista.push({ t: x, sug: true })); sugeridas = []; }
  leiProcCham = { lista, sugeridas, nao: (l.chamadasNao || []).slice(), auto };
  leiProcChamPintar();
  return leiProcCham;
}
function leiProcChamPintar() {
  const c = leiProcCham;
  if (!c) return;
  const a = $("leiProcChamAuto");
  if (a) { a.hidden = !c.auto.length; a.textContent = c.auto.length ? t("lei_proc_cham_auto", { l: c.auto.join(" · ") }) : ""; }
  const box = $("leiProcChamLista");
  if (!box) return;
  box.innerHTML = "";
  c.lista.forEach((it, i) => {
    const ch = document.createElement("span");
    ch.className = "lei-cham-chip" + (it.sug ? " lei-proc-sug" : "");
    ch.id = "leiProcCham_" + i;
    const tx = document.createElement("span");
    tx.className = "lei-cham-txt";
    tx.textContent = it.t;
    const x = document.createElement("button");
    x.type = "button";
    x.className = "lei-cham-x";
    x.id = "btnLeiProcChamTirar_" + i;
    x.textContent = "✕";
    x.title = t("lei_proc_cham_tirar", { n: it.t });
    x.setAttribute("aria-label", x.title);
    x.onclick = () => {
      c.lista.splice(i, 1);
      /* a sugestão do app que a pessoa tirou não volta a ser sugerida */
      if (it.sug && c.nao.indexOf(it.t) < 0) c.nao.push(it.t);
      try { leiReg("procedencia", "nome tirado da lista", it.t); } catch (e) {}
      leiProcChamPintar();
    };
    ch.append(tx, x);
    box.append(ch);
  });
  c.sugeridas.forEach((s, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "lei-cham-chip lei-cham-sugerida";
    b.id = "btnLeiProcChamSug_" + i;
    b.textContent = "+ " + s;
    b.title = t("lei_proc_cham_sug_tip");
    b.onclick = () => {
      c.sugeridas.splice(i, 1);
      c.lista.push({ t: s, sug: false });
      try { leiReg("procedencia", "sugestão de nome aceita", s); } catch (e) {}
      leiProcChamPintar();
    };
    const n = document.createElement("button");
    n.type = "button";
    n.className = "lei-cham-x lei-cham-nao";
    n.id = "btnLeiProcChamNao_" + i;
    n.textContent = "✕";
    n.title = t("lei_proc_cham_nao", { n: s });
    n.setAttribute("aria-label", n.title);
    n.onclick = () => { c.sugeridas.splice(i, 1); if (c.nao.indexOf(s) < 0) c.nao.push(s); leiProcChamPintar(); };
    box.append(b, n);
  });
  if (!c.lista.length && !c.sugeridas.length) {
    const v = document.createElement("span");
    v.className = "nota lei-cham-vazio";
    v.textContent = t(c.auto.length ? "lei_proc_cham_vazio_auto" : "lei_proc_cham_vazio");
    box.append(v);
  }
}
/* o que está escrito no campo vira etiqueta(s); devolve quantas entraram. O que o app já reconhece, ou não é nome
 * (número, "de", "lei"), não entra — e a pessoa fica sabendo */
function leiProcChamIncluir() {
  const c = leiProcCham;
  const inp = $("leiProcApelido");
  if (!c || !inp) return 0;
  const bruto = String(inp.value || "").split(/\s*[,;\n]+\s*/).map((x) => x.trim()).filter(Boolean);
  if (!bruto.length) return 0;
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  const tem = c.lista.map((x) => leiTxtChave(x.t));
  const autoK = c.auto.map((x) => leiTxtChave(x));
  let n = 0;
  const fora = [];
  bruto.forEach((x) => {
    const ok = leiChamLimpar([x], l);
    if (!ok.length || autoK.indexOf(leiTxtChave(ok[0])) >= 0) { fora.push(x); return; }
    if (tem.indexOf(leiTxtChave(ok[0])) >= 0) return;
    c.lista.push({ t: ok[0], sug: false });
    tem.push(leiTxtChave(ok[0]));
    c.sugeridas = c.sugeridas.filter((s) => leiTxtChave(s) !== leiTxtChave(ok[0]));
    n++;
  });
  inp.value = "";
  if (fora.length) toastMsg(t("lei_proc_cham_fora", { x: fora.join(", ") }), 6000);
  leiProcChamPintar();
  return n;
}

/* =====================================================================
 * (19.81.0) IDENTIFICAR A LEI LOGO DEPOIS DE CRIAR. A lei nascia só com o nome tirado do cabeçalho e ninguém pedia o
 * resto: sem link e sem data, o leitor dizia "não dá para saber se está atualizado"; sem a sigla, uma citação "LRF" não
 * achava a LC 101. Agora, ao terminar a criação, a janela "De onde veio esta lei" abre com o aviso e com sugestões
 * tiradas do próprio texto (marcadas como sugestão — nada é gravado sem "guardar"):
 *  · data em que copiou: hoje (é o dia em que o texto entrou);
 *  · até que alteração reflete: a norma mais recente citada nas notas "(Redação dada/Incluído/Revogado pela …)";
 *  · sigla: as consagradas para as leis mais citadas (LRF, CTN, CPC…);
 *  · cidade: "Município de …" no começo do texto, nas leis municipais.
 * ===================================================================== */
const LEI_SIGLAS_CONHECIDAS = {
  "lei complementar|101|2000": "LRF", "lei|5172|1966": "CTN", "lei|14133|2021": "NLLC", "lei|9784|1999": "LPA",
  "lei|8429|1992": "LIA", "lei|12527|2011": "LAI", "lei|13709|2018": "LGPD", "lei|8078|1990": "CDC",
  "lei|10406|2002": "CC", "lei|13105|2015": "CPC", "decreto-lei|2848|1940": "CP", "decreto-lei|3689|1941": "CPP",
  "lei|6404|1976": "LSA", "lei|7210|1984": "LEP", "lei|8069|1990": "ECA", "lei|9503|1997": "CTB",
  "decreto-lei|4657|1942": "LINDB", "decreto-lei|5452|1943": "CLT", "lei|9605|1998": "LCA", "lei|13869|2019": "LAA",
};
function leiAbreviarNorma(s) {
  const m = String(s || "").match(/(Lei Complementar|Emenda Constitucional|Emenda Constitucional de Revisão|Medida Provisória|Decreto-Lei|Decreto Legislativo|Decreto|Lei)\s*(?:n[º°o.]*\s*)?([\d.]+(?:-[A-Z])?)\s*,?\s*de\s*(?:\d{1,2}\s*(?:º|o)?\s*(?:de\s+)?[a-zç]+\s*de\s*|\d{1,2}[./]\d{1,2}[./])?(\d{4})/i);
  if (!m) return String(s || "").replace(/\s+/g, " ").trim();
  const ab = { "lei complementar": "LC", "emenda constitucional": "EC", "medida provisória": "MP", "medida provisoria": "MP", "decreto-lei": "Decreto-Lei", "decreto": "Decreto", "lei": "Lei" }[m[1].toLowerCase()] || m[1];
  return ab + " " + m[2] + "/" + m[3];
}
function leiProcSugestoes(l) {
  const out = { data: typeof hojeISO === "function" ? hojeISO() : new Date().toISOString().slice(0, 10), versao: "", apelido: "", ente: "" };
  const txt = String((l && l.texto) || "");
  /* a alteração mais recente citada (o ano maior; no empate, a última que aparece) */
  let melhor = null;
  const re = /\(\s*(?:Reda[cç][aã]o\s+dada|Inclu[ií]d[oa]s?|Revogad[oa]s?|Acrescid[oa]s?|Acrescentad[oa]s?|Renumerad[oa]s?)\s+(?:pel[ao]s?|por)\s+([^)]{4,160})\)/gi;
  let m;
  while ((m = re.exec(txt))) {
    const anos = String(m[1]).match(/(?:19|20)\d{2}/g);
    const ano = anos ? Number(anos[anos.length - 1]) : 0;
    if (ano && (!melhor || ano >= melhor.ano)) melhor = { ano, fonte: m[1] };
  }
  if (melhor) out.versao = t("lei_proc_sug_versao", { f: leiAbreviarNorma(melhor.fonte) });
  /* a sigla consagrada */
  try {
    const c = leiCamposDoNome((l && l.nome) || "");
    const k = String(c.especie || "").toLowerCase() + "|" + String(c.numero || "").replace(/\./g, "") + "|" + String(c.ano || "");
    if (LEI_SIGLAS_CONHECIDAS[k]) out.apelido = LEI_SIGLAS_CONHECIDAS[k];
  } catch (e) {}
  try { out.chamadas = leiChamadasSugeridas(l); } catch (e) { out.chamadas = []; }
  /* a cidade, nas leis municipais (19.285.0: a mesma leitura do lugar — leiMunicipioDoTexto) */
  out.ente = leiMunicipioDoTexto(txt);
  try { out.lugar = leiLugarDetectar(l); } catch (e) { out.lugar = null; }
  return out;
}
/* =====================================================================
 * (19.285.0) ONDE VALE ESTA LEI — na janela "De onde veio esta lei"
 *
 * Três botões (Federal · Estadual · Municipal), o estado, a cidade e o órgão. Chega preenchido com o que já está
 * guardado; numa lei sem lugar guardado, com o que o app achou (borda amarela) e a linha que diz de onde tirou.
 * ===================================================================== */
let leiProcLugar = null;   /* { esfera, sug, det } — o estado, a cidade e o órgão moram nos próprios campos */
function leiProcLugarIniciar(l) {
  const g = leiLugarDe(l);
  let det = null;
  try { det = leiLugarDetectar(l); } catch (e) { det = null; }
  const usar = g.salvo || !det || !det.esfera ? g : det;
  leiProcLugar = { esfera: usar.esfera || "", sug: !g.salvo && !!(det && det.esfera), det };
  const sel = $("leiProcUf");
  if (sel && (!sel.children || sel.children.length < 2)) {
    sel.innerHTML = "";
    const o0 = document.createElement("option");
    o0.value = ""; o0.textContent = t("lei_proc_uf_vazio");
    sel.append(o0);
    Object.keys(LEI_UFS).forEach((uf) => {
      const o = document.createElement("option");
      o.value = uf; o.textContent = uf + " — " + LEI_UFS[uf];
      sel.append(o);
    });
  }
  if (sel) sel.value = usar.uf || "";
  if ($("leiProcMunicipio")) $("leiProcMunicipio").value = usar.municipio || "";
  if ($("leiProcOrgao")) $("leiProcOrgao").value = usar.orgao || (det && det.orgao) || "";
  ["leiProcUf", "leiProcMunicipio", "leiProcOrgao"].forEach((id) => {
    const x = $(id);
    if (x && x.classList) x.classList.toggle("lei-proc-sug", !!leiProcLugar.sug && !!String(x.value || "").trim());
  });
  leiProcLugarPintar();
}
function leiProcLugarPintar() {
  if (!leiProcLugar) return;
  const es = leiProcLugar.esfera;
  const cx = $("leiProcEsferas");
  if (cx) {
    cx.innerHTML = "";
    cx.setAttribute("aria-label", t("lei_proc_lugar_rot"));
    if (cx.classList) cx.classList.toggle("lei-proc-sug", !!leiProcLugar.sug);
    LEI_ESFERAS.forEach((k) => {
      const b = document.createElement("button");
      b.type = "button";
      b.id = "btnLeiProcEsfera_" + k;
      b.className = "btn-min pas-chip" + (es === k ? " mat-ligado" : "");
      b.setAttribute("aria-pressed", String(es === k));
      b.textContent = t("lei_lugar_" + k);
      b.title = t("lei_proc_esfera_tip_" + k);
      b.onclick = () => leiProcLugarEsfera(k);
      cx.append(b);
    });
  }
  if ($("leiProcUf")) $("leiProcUf").hidden = es !== "estadual" && es !== "municipal";
  if ($("leiProcMunicipio")) $("leiProcMunicipio").hidden = es !== "municipal";
  const d = $("leiProcLugarDet");
  if (d) {
    const det = leiProcLugar.det;
    if (det && det.esfera && det.por) {
      d.hidden = false;
      d.textContent = t("lei_proc_lugar_det", { l: leiLugarRotulo(det), por: t("lei_lugar_por_" + det.por.tipo, { x: det.por.x }) });
    } else if (!es) {
      d.hidden = false;
      d.textContent = t("lei_proc_lugar_nada");
    } else d.hidden = true;
  }
}
/* tocar no botão escolhido de novo desmarca (lugar não informado) */
function leiProcLugarEsfera(k) {
  if (!leiProcLugar) return false;
  leiProcLugar.esfera = leiProcLugar.esfera === k ? "" : k;
  leiProcLugar.sug = false;
  try { leiReg("procedencia", "onde vale: esfera escolhida", leiProcLugar.esfera || "(nenhuma)"); } catch (e) {}
  leiProcLugarPintar();
  return true;
}
/* o que está na janela: só as partes que a esfera usa */
function leiProcLugarLer() {
  const es = leiProcLugar ? leiProcLugar.esfera : "";
  const v = (id) => ($(id) ? String($(id).value || "").replace(/\s+/g, " ").trim() : "");
  return {
    esfera: es,
    uf: es === "estadual" || es === "municipal" ? (leiUfDe(v("leiProcUf")) || "") : "",
    municipio: es === "municipal" ? leiNomeProprio(v("leiProcMunicipio")) : "",
    orgao: v("leiProcOrgao"),
  };
}

function leiProcAbrirNova() {
  const l = leiIdAtual ? leiDe(leiIdAtual) : null;
  if (!l) return false;
  leiProcAbrir();
  const sug = leiProcSugestoes(l);
  const por = (id, v) => { const x = $(id); if (x && !String(x.value || "").trim() && v) { x.value = v; if (x.classList) x.classList.add("lei-proc-sug"); } };
  por("leiProcData", sug.data);
  por("leiProcVersao", sug.versao);
  leiProcChamIniciar(l, true);
  if ($("leiProcNovaAviso")) {
    $("leiProcNovaAviso").hidden = false;
    $("leiProcNovaAviso").textContent = t("lei_proc_nova_aviso", { n: l.nome || "" });
  }
  try { leiReg("procedencia", "identificar a lei recém-criada: janela aberta", l.nome + " · sugestões: " + JSON.stringify(sug)); } catch (e) {}
  setTimeout(() => { try { const f = $("leiProcFonte"); if (f && !f.value) f.focus(); else if ($("leiProcNome")) $("leiProcNome").focus(); } catch (e) {} }, 0);
  return true;
}

/* O NOME É A FONTE DA VERDADE DE ESPÉCIE, NÚMERO E ANO.
 *
 * Sem isto, corrigir o nome corrigia METADE do registro: a Constituição
 * que tinha sido identificada errado como "Emenda Constitucional
 * 106/2020" passava a se CHAMAR Constituição e continuava guardando
 * especie:"Emenda Constitucional" e numero:"106". Ninguém veria — até o
 * dia em que um comentário citasse "a EC 106" e o aplicativo abrisse a
 * Constituição inteira dizendo que era a emenda. É a armadilha de
 * sempre: a mesma informação escrita em dois lugares, e o conserto que
 * só alcança um deles.
 *
 * NÃO PARSEOU, LIMPA. Guardar numero:"106" debaixo de um nome que não
 * diz 106 é manter uma afirmação falsa; e não se perde nada, porque
 * leiCasarRotulo já procura o número dentro do NOME quando o campo está
 * vazio. O apelido é campo à parte e não é tocado. */
function leiCamposDoNome(nome) {
  const k = (typeof leiRotuloChave === "function")
    ? leiRotuloChave(nome) : { especie: "", numero: "" };
  const bonito = {
    "lc": "Lei Complementar", "lei": "Lei", "decreto-lei": "Decreto-Lei",
    "decreto": "Decreto", "ec": "Emenda Constitucional",
    "constituicao": "Constituição",
    /* (19.284.0) sem estas, "Resolução CGIBS 13/2026" era gravada SEM espécie a cada "guardar" da procedência */
    "resolucao": "Resolução", "in": "Instrução Normativa", "portaria": "Portaria",
  }[k.especie] || "";
  const ano = (String(nome || "").match(/\b(1[89]\d{2}|20\d{2})\b/) || [])[1] || "";
  return { especie: bonito, numero: k.numero || "", ano };
}

function leiProcSalvar() {
  if (!leiIdAtual) return false;
  const nome = String($("leiProcNome").value || "").trim();
  const nomeFinal = nome || leiDe(leiIdAtual).nome;
  const campos = leiCamposDoNome(nomeFinal);
  leiGuardar({
    id: leiIdAtual,
    nome: nomeFinal,
    especie: campos.especie,
    numero: campos.numero,
    ano: campos.ano,
    fonte: String($("leiProcFonte").value || "").trim(),
    consultadaEm: String($("leiProcData").value || "").trim(),
    versao: String($("leiProcVersao").value || "").trim(),
    /* (19.285.0) o lugar em partes; `ente` segue como o nome do lugar (a cidade ou o estado), para quem ainda o lê */
    ...(() => {
      const g = leiProcLugar ? leiProcLugarLer() : leiLugarDe(leiDe(leiIdAtual));
      return { esfera: g.esfera, uf: g.uf, municipio: g.municipio, orgao: g.orgao, ente: leiEnteDoLugar(g) };
    })(),
    /* (19.284.0) a lista inteira das etiquetas (e o que ficou escrito no campo); `apelido` (só siglas) sai dela em
     * leiGuardar. Tirar uma daqui é como se desfaz um vínculo à força errado */
    chamadas: leiProcCham
      ? leiProcCham.lista.map((x) => x.t).concat(leiChamadasDoTexto($("leiProcApelido") ? $("leiProcApelido").value : ""))
      : leiChamadasDe(leiDe(leiIdAtual)),
    chamadasNao: leiProcCham ? leiProcCham.nao.slice() : (leiDe(leiIdAtual).chamadasNao || []),
  });
  $("dlgLeiProc").close();
  try { leiReg("procedencia", "procedência atualizada",
           nome + " · " + $("leiProcData").value + " · chamada de: " + (leiChamadasDe(leiDe(leiIdAtual)).join(" · ") || "(só pelo número)")
           + " · vale em: " + (leiLugarRotulo(leiLugarDe(leiDe(leiIdAtual))) || "(não informado)"));
  } catch (e) {}
  leiPintar();
  return true;
}

/* =====================================================================
 * ATUALIZAR PARA NOVA VERSÃO
 *
 * Compara a lei gravada com uma versão nova colada, ARTIGO A ARTIGO — o
 * próprio número do artigo já é a âncora, então o diff é só casar por
 * `leiNumNormal` e comparar o texto depois de normalizar espaço. Nada é
 * gravado até "finalizar": até lá, tudo fica num estado local
 * (leiUpdComparo), e só os itens marcados como aceitos entram na camada
 * de alteração. A base (`l.texto`) nunca é lida por `leiGuardar` aqui.
 * ===================================================================== */
let leiUpdComparo = null;    /* [{num, numCru, tipo, antigo, novo, aceito}] */
let leiUpdIdx = -1;
let leiUpdFonteGlobal = "";

/* =====================================================================
 * CONFERIR LADO A LADO — o texto gravado e o colado, INTEIROS, linha a linha
 *
 * Só leitura: nunca grava nada. leiDiffLinhas (lei-seca.js) devolve as linhas alinhadas; aqui elas
 * viram duas colunas, com as palavras que mudaram marcadas nas linhas alteradas. Quando os dois
 * textos são iguais, o painel EXPLICA isso (em vez de um aviso que some sem deixar rastro).
 * ===================================================================== */
let leiLadoCtx = null;
const LEI_LADO_MAX = 2000;      /* linhas desenhadas de uma vez, sem o filtro "só o que mudou" */
const LEI_LADO_CONTEXTO = 2;    /* linhas iguais mantidas em volta de cada diferença no filtro */

function leiLadoAbrir(antigo, novo, origem, aviso, opc) {
  const d = leiDiffLinhas(antigo, novo);
  const r = d.resumo;
  const o = opc || {};
  /* MODO CONFERÊNCIA (aberto pelo "comparar"): escolha por linha (editavel) e "prosseguir" (aoProsseguir).
   * Textos iguais: nada a escolher nem a prosseguir — a menos que quem chamou force (semTravaIguais). */
  leiLadoCtx = { d, aviso: aviso || "", foco: -1, abertas: new Set(), soMudou: !d.mesmoTexto && d.linhas.length > 300,
    editavel: !!o.editavel && !d.mesmoTexto, aoProsseguir: o.aoProsseguir || null, origem: origem || "",
    prosseguir: !!o.aoProsseguir && (!d.mesmoTexto || !!o.semTravaIguais), esc: {}, linEl: {} };
  if ($("leiLadoSoMudou")) $("leiLadoSoMudou").checked = leiLadoCtx.soMudou;
  $("btnLeiLadoFechar").textContent = t(leiLadoCtx.aoProsseguir ? "lei_lado_voltar" : "help_close");
  leiLadoPintar();
  abrirModal("dlgLeiLado");
  try {
    leiReg("atualizacao", "lado a lado aberto" + (origem ? " (" + origem + ")" : ""),
      d.mesmoTexto ? "textos iguais, linha a linha" + (r.soFormato ? " · só formato em " + r.soFormato : "")
        : r.mudadas + " alterada(s) · " + r.soAntigo + " só no gravado · " + r.soNovo + " só no colado");
  } catch (e) {}
  return d;
}

function leiLadoPintar() {
  const c = leiLadoCtx;
  if (!c) return;
  const r = c.d.resumo;
  const res = $("leiLadoResumo");
  res.className = "lei-upd-al " + (c.d.mesmoTexto ? "aviso" : "alerta");
  res.textContent = c.d.mesmoTexto
    ? t("lei_lado_iguais") + (r.soFormato ? " " + t("lei_lado_so_formato", { n: r.soFormato }) : "")
    : t("lei_lado_resumo", { m: r.mudadas, a: r.soAntigo, n: r.soNovo, i: r.iguais });
  const soMudou = !!($("leiLadoSoMudou") && $("leiLadoSoMudou").checked);
  c.soMudou = soMudou;
  const cx = $("leiLadoGrade");
  cx.innerHTML = "";
  c.dif = [];
  const linhas = c.d.linhas;
  /* quais linhas aparecem: no filtro, as diferentes + um pouco de contexto; as outras viram faixa */
  const mostrar = new Array(linhas.length).fill(!soMudou);
  if (soMudou) {
    linhas.forEach((l, i) => {
      if (l.tipo === "igual") return;
      for (let k = Math.max(0, i - LEI_LADO_CONTEXTO); k <= Math.min(linhas.length - 1, i + LEI_LADO_CONTEXTO); k++) mostrar[k] = true;
    });
    c.abertas.forEach((i) => { if (i >= 0 && i < mostrar.length) mostrar[i] = true; });
  }
  let desenhadas = 0, cortou = false, i = 0;
  while (i < linhas.length) {
    if (!mostrar[i]) {
      let j = i;
      while (j < linhas.length && !mostrar[j]) j++;
      const ini = i, n = j - i;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "lei-lado-faixa";
      b.textContent = t("lei_lado_faixa", { n });
      b.onclick = () => { for (let k = ini; k < ini + n; k++) c.abertas.add(k); leiLadoPintar(); };
      cx.append(b);
      i = j;
      continue;
    }
    if (!soMudou && desenhadas >= LEI_LADO_MAX) { cortou = true; break; }
    const l = linhas[i];
    const lin = document.createElement("div");
    lin.className = "lei-lado-lin " + l.tipo;
    const idxLinha = i;
    [["esq", l.esq, l.dir], ["dir", l.dir, l.esq]].forEach(([, lado, contra]) => {
      const cel = document.createElement("div");
      cel.className = "lei-lado-cel";
      if (lado) {
        const n = document.createElement("span");
        n.className = "lei-lado-n";
        n.textContent = String(lado.n);
        const tx = document.createElement("span");
        if (l.tipo === "mudou") leiMarcarDiferencas(tx, lado.txt, contra ? contra.txt : "");
        else tx.textContent = lado.txt;
        cel.append(n, tx);
      }
      lin.append(cel);
    });
    if (l.tipo !== "igual") c.dif.push(lin);
    if (c.editavel && l.tipo !== "igual") {
      const ac = document.createElement("div");
      ac.className = "lei-lado-acoes";
      const ops = l.tipo === "mudou" ? [["g", "lei_lado_ac_g"], ["c", "lei_lado_ac_c"], ["n", "lei_lado_ac_n"]]
        : l.tipo === "so_antigo" ? [["g", "lei_lado_ac_manter"], ["n", "lei_lado_ac_n"]]
        : [["c", "lei_lado_ac_usar"], ["n", "lei_lado_ac_n"]];
      const botoes = {};
      ops.forEach(([v, chave]) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "btn-min lei-lado-esc";
        b.textContent = t(chave);
        b.onclick = () => leiLadoEscolher(idxLinha, v);
        botoes[v] = b;
        ac.append(b);
      });
      lin.append(ac);
      c.linEl[idxLinha] = { lin, botoes };
      leiLadoMarcarEscolha(idxLinha);
    }
    cx.append(lin);
    desenhadas++;
    i++;
  }
  $("leiLadoNota").textContent = [c.aviso, cortou ? t("lei_lado_cortado", { n: LEI_LADO_MAX }) : ""].filter(Boolean).join(" ");
  $("leiLadoBarra").hidden = c.d.mesmoTexto;
  $("btnLeiLadoProsseguir").hidden = !c.prosseguir;
  $("btnLeiLadoRestaurar").hidden = !c.editavel;
  leiLadoContar();
  leiLadoPos();
}

/* a escolha atual de uma linha diferente (a padrão, se a pessoa não mexeu) */
function leiLadoEscolhaDe(i) {
  const c = leiLadoCtx;
  return (c.esc[i]) || leiLadoPadrao(c.d.linhas[i].tipo);
}

function leiLadoMarcarEscolha(i) {
  const c = leiLadoCtx;
  const e = c.linEl[i];
  if (!e) return;
  const v = leiLadoEscolhaDe(i);
  e.lin.className = e.lin.className.replace(/ esc-[gcn]/g, "") + " esc-" + v;
  Object.keys(e.botoes).forEach((k) => {
    const on = k === v;
    e.botoes[k].className = "btn-min lei-lado-esc" + (on ? " on" : "");
    e.botoes[k].setAttribute("aria-pressed", on ? "true" : "false");
  });
}

function leiLadoContar() {
  const c = leiLadoCtx;
  const n = Object.keys(c.esc).length;
  $("leiLadoContador").textContent = c.editavel && n ? t("lei_lado_esc_n", { n }) : "";
}

/* escolher (sem repintar a grade: rolagem e foco ficam onde estão) */
function leiLadoEscolher(i, v) {
  const c = leiLadoCtx;
  if (!c || !c.editavel || !c.d.linhas[i] || c.d.linhas[i].tipo === "igual") return;
  if (v === leiLadoPadrao(c.d.linhas[i].tipo)) delete c.esc[i]; else c.esc[i] = v;
  leiLadoMarcarEscolha(i);
  leiLadoContar();
}

function leiLadoRestaurar() {
  const c = leiLadoCtx;
  if (!c) return;
  c.esc = {};
  leiLadoPintar();
}

/* PROSSEGUIR: monta o texto com as escolhas (null = nenhuma fora do padrão) e devolve para quem abriu */
function leiLadoProsseguir() {
  const c = leiLadoCtx;
  if (!c || !c.aoProsseguir) return false;
  const f = c.editavel ? leiLadoTextoFinal(c.d.linhas, c.esc) : null;
  const cb = c.aoProsseguir;
  $("dlgLeiLado").close();
  leiLadoCtx = null;
  try {
    leiReg("atualizacao", "lado a lado: prosseguir", f
      ? f.fora + " escolha(s) fora do padrão · " + f.mantidas + " linha(s) da gravada mantida(s) · " + f.excluidas + " excluída(s)"
      : "sem escolhas fora do padrão — texto colado intocado");
  } catch (e) {}
  cb(f ? f.texto : null, f);
  return true;
}

/* (19.288.0) as linhas do relatório do lado a lado */
const LEI_REL_LADO_MAX = 60;
function leiRelatorioLado(c) {
  const p = [];
  const cortar = (s, n) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, n || 160);
  const r = c.d.resumo;
  const nomeEsc = { g: "manter a gravada", c: "usar a colada", n: "excluir a linha" };
  p.push("— Lado a lado" + (c.origem ? " (" + c.origem + ")" : "") + ": "
    + (c.d.mesmoTexto ? "textos iguais, linha a linha" + (r.soFormato ? " · só formato em " + r.soFormato : "")
      : r.mudadas + " alterada(s) · " + r.soAntigo + " só no gravado · " + r.soNovo + " só no colado · " + r.iguais + " igual(is)"));
  p.push("  modo: " + (c.editavel ? "conferência (escolha por linha)" : "só leitura") + (c.prosseguir ? " · com 'prosseguir'" : "")
    + " · mostrar só o que mudou: " + (c.soMudou ? "sim" : "não") + (c.aviso ? " · aviso: " + cortar(c.aviso, 120) : ""));
  const fora = Object.keys(c.esc || {});
  p.push("  escolhas fora do padrão: " + (fora.length ? fora.length : "nenhuma"));
  const dif = [];
  c.d.linhas.forEach((l, i) => { if (l.tipo !== "igual") dif.push(i); });
  if (dif.length) p.push("  linhas diferentes (" + dif.length + ") — [gravado → colado] · escolha:");
  dif.slice(0, LEI_REL_LADO_MAX).forEach((i) => {
    const l = c.d.linhas[i];
    const v = (c.esc && c.esc[i]) || leiLadoPadrao(l.tipo);
    const lado = (x) => x ? "L" + x.n + " «" + cortar(x.txt, 110) + "»" : "—";
    p.push("    · " + (l.tipo === "mudou" ? "alterada" : l.tipo === "so_antigo" ? "só no gravado" : "só no colado") + " · "
      + lado(l.esq) + " → " + lado(l.dir) + " · " + nomeEsc[v] + (c.esc && c.esc[i] ? " (escolhida por você)" : ""));
  });
  if (dif.length > LEI_REL_LADO_MAX) p.push("    …e mais " + (dif.length - LEI_REL_LADO_MAX) + " linha(s)");
  return p;
}

function leiLadoPos() {
  const c = leiLadoCtx;
  if (!c) return;
  const n = c.dif.length;
  $("leiLadoPos").textContent = n && c.foco >= 0 ? t("lei_lado_pos", { i: c.foco + 1, n }) : (n ? String(n) : "");
  $("btnLeiLadoAnt").disabled = !n;
  $("btnLeiLadoProx").disabled = !n;
}

function leiLadoIr(delta) {
  const c = leiLadoCtx;
  if (!c || !c.dif || !c.dif.length) return;
  const n = c.dif.length;
  if (c.foco >= 0 && c.dif[c.foco]) c.dif[c.foco].className = c.dif[c.foco].className.replace(/ lei-lado-atual/g, "");
  c.foco = c.foco < 0 ? (delta > 0 ? 0 : n - 1) : (c.foco + delta + n) % n;
  const el = c.dif[c.foco];
  el.className += " lei-lado-atual";
  try { el.scrollIntoView({ block: "center" }); } catch (e) {}
  leiLadoPos();
}

/* Passo 1 / Passo 2 do atualizar: o texto GRAVADO da lei aberta × o texto que está na caixa */
function leiLadoDoAtualizar() {
  const l = leiDe(leiIdAtual);
  if (!l) return false;
  const novo = String($("leiUpdTexto").value || "");
  if (!novo.trim()) { uiAlert(t("lei_lado_sem_novo")); return false; }
  const modoAlt = !!($("leiUpdModoAlt") && $("leiUpdModoAlt").checked);
  leiLadoAbrir(l.texto, novo, "atualizar versão" + (modoAlt ? ", só alterações" : ""), modoAlt ? t("lei_lado_so_inteira") : "");
  return true;
}

/* QUAL LEI está sendo atualizada — sempre visível, nunca implícito. Um tópico com mais de
 * uma lei ligada (ex.: a Constituição e uma emenda dela, as duas guardadas) ganha um
 * seletor aqui: sem ele, "atualizar versão" agia sobre QUALQUER lei que por acaso estivesse
 * aberta (leiIdAtual) sem dizer qual — foi assim que uma pessoa atualizou o registro da
 * própria emenda em vez da Constituição, sem perceber, e só descobriu pelos resultados
 * estranhos da comparação. */
function leiUpdLeiAtualPintar() {
  const cx = $("leiUpdLeiAtualCx");
  if (!cx) return;
  cx.innerHTML = "";
  const l = leiDe(leiIdAtual);
  const lista = (leiAtual && leiAtual.chave) ? leisDoTopico(leiAtual.chave) : [];
  if (lista.length > 1) {
    const rot = document.createElement("div");
    rot.className = "nota";
    rot.textContent = t("lei_upd_qual_lei");
    cx.append(rot);
    const linha = document.createElement("div");
    linha.className = "lei-upd-lei-lista";
    lista.forEach((x) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "lei-chip" + (x.id === leiIdAtual ? " lei-chip-on" : "");
      b.textContent = x.nome;
      b.onclick = () => { leiTrocarPara(x.id); leiUpdLeiAtualPintar(); };
      linha.append(b);
    });
    cx.append(linha);
  } else {
    const rot = document.createElement("div");
    rot.className = "nota";
    rot.textContent = t("lei_upd_lei_atual", { l: l ? l.nome : "" });
    cx.append(rot);
  }
}

function leiAtualizarAbrir() {
  if (!$("dlgLeiAtualizar") || !leiIdAtual) return;
  leiUpdLeiAtualPintar();
  $("leiUpdFonte").value = "";
  $("leiUpdTexto").value = "";
  $("leiUpdAviso1").textContent = "";
  $("leiUpdAviso1").className = "nota";
  $("leiUpdPasso1").hidden = false;
  $("leiUpdPasso2").hidden = true;
  leiUpdComparo = null;
  leiUpdIdx = -1;
  leiUpdModoAusentes = "revogar";
  leiUpdInfo = null;
  leiUpdAlteradora = null;
  if ($("leiUpdModoCompleta")) { $("leiUpdModoCompleta").checked = true; $("leiUpdModoAlt").checked = false; }
  if ($("leiUpdGuardarAltCx")) $("leiUpdGuardarAltCx").hidden = true;
  if ($("leiUpdLadoAutoCx")) $("leiUpdLadoAutoCx").hidden = false;
  if ($("leiUpdModoCx")) $("leiUpdModoCx").hidden = false;
  if ($("leiUpdIntro")) $("leiUpdIntro").hidden = false;
  if (!leiAltFilaAbrindo) leiAltFilaCtx = null;
  leiAltFilaFaixa();
  abrirModal("dlgLeiAtualizar");
  leiUpdCheiaTrocar(leiUpdCheiaPreferida(), false);
  /* (v18.66.0) atualizar uma lei é um fluxo com registro próprio — ou continua o da criação dela */
  try { leiFluxoGarantir("atualizar", leiDe(leiIdAtual)); } catch (e) {}
  leiReg("atualizacao", "janela de atualização aberta", "");
}

/* (v18.66.0) no registro: a comparação aberta — de qual norma, de que jeito, e o que ela traz artigo a artigo */
function leiFluxoComparacao(fonte, modoAlt, itens) {
  try {
    const porTipo = {};
    (itens || []).forEach((x) => { porTipo[x.tipo] = (porTipo[x.tipo] || 0) + 1; });
    leiFluxoEtapa("comparacao", t(modoAlt ? "lei_fx_r_comp_alt" : "lei_fx_r_comp", { f: fonte || "?", n: (itens || []).length,
      d: Object.keys(porTipo).map((k) => k + " " + porTipo[k]).join(", ") }),
      (itens || []).slice(0, 300).map((x) => "art. " + (x.numCru || x.num) + " — " + x.tipo + ((x.alertas || []).length ? " [" + x.alertas.map((a) => a.k).join(",") + "]" : "")));
  } catch (e) {}
}

function leiAtualizarComparar(opc) {
  const o = opc || {};
  $("leiUpdAviso1").className = "nota";
  const l = leiDe(leiIdAtual);
  if (!l) return false;
  const novoTexto = String($("leiUpdTexto").value || "");
  const modoAlt = !!(o.modoAlt || ($("leiUpdModoAlt") && $("leiUpdModoAlt").checked));
  let fonte = String($("leiUpdFonte").value || "").trim();
  /* lei que ALTERA: a norma que motivou a atualização é ela mesma — o título serve de fonte */
  if (!fonte && modoAlt) {
    const idf = leiIdentificar(novoTexto);
    if (idf) { fonte = idf.curto; $("leiUpdFonte").value = fonte; }
  }
  if (!fonte) {
    $("leiUpdAviso1").textContent = t("lei_upd_sem_fonte");
    $("leiUpdAviso1").className = "nota lei-upd-al alerta";
    $("leiUpdFonte").focus();
    return false;
  }
  if (modoAlt) return leiAtualizarAlteracoes(l, fonte, novoTexto, o);
  /* cada etapa que abre uma tela volta aqui, dizendo o que já foi feito */
  const seguinte = (extra) => leiAtualizarComparar(Object.assign({}, o, extra));

  /* 1. TEXTO NOVO NUMA LINHA SÓ: propõe separar antes de tudo (sem isso dava
   * "nenhum artigo" e a atualização morria com o texto certo na mão) */
  if (!o.separado) {
    const sep = leiSepararColagem(novoTexto);
    if (sep.aplicavel) {
      leiSepConferir(novoTexto, sep, "atualizar").then((res) => {
        try { leiReg("atualizacao", res ? "texto novo numa linha só: separado e conferido"
                                        : "texto novo numa linha só: a pessoa voltou para revisar",
                     sep.artigos.length + " artigos" + (res ? " · " + res.juntados + " juntado(s) ao anterior" : "")); } catch (e) {}
        if (!res) return;
        $("leiUpdTexto").value = res.texto;
        seguinte({ separado: true });
      });
      return false;
    }
  }

  /* 2. LIMPEZA DO TEXTO DE PDF (cabeçalho de página, anexos, "Art . 382",
   * remissão partida) — a pessoa vê e aprova antes de qualquer comparação */
  if (!o.limpo) {
    const opcAn = leiPareceAlteradora(novoTexto).sim ? { semAnexos: true } : undefined;
    const an = leiPreAnalisar(novoTexto, opcAn);
    if (an.deve) {
      leiRevisarColagemAbrir({
        modo: "atualizar", texto: novoTexto, pre: an.pre, opcPre: opcAn,
        aoConfirmar: (res) => {
          $("leiUpdTexto").value = res.texto;
          seguinte({ separado: true, limpo: true });
        },
      });
      return false;
    }
  }

  const novos = leiArtigos(novoTexto);
  if (!novos.length) {
    $("leiUpdAviso1").textContent = t("lei_upd_sem_artigo");
    $("leiUpdAviso1").className = "nota lei-upd-al alerta";
    $("leiUpdTexto").focus();
    return false;
  }

  /* 3. A COMPARAÇÃO É POR NÚMERO, UM ARTIGO POR NÚMERO. Com um artigo repetido
   * no texto novo (o antigo tachado e o novo, como sai de um PDF), o mapa
   * deixava a ÚLTIMA ocorrência ganhar sem dizer nada — e se a ordem fosse a
   * inversa, valeria a antiga. A pessoa escolhe antes. Os números que a lei
   * gravada repete DE VERDADE (corpo e ADCT) já foram conferidos. */
  if (!o.conferido) {
    const grupos = leiDuplicados(novoTexto, l.repetidosOk);
    if (grupos.length) {
      leiDuplicadosAbrir({
        modo: "atualizar", texto: novoTexto, grupos,
        aoConfirmar: (res) => {
          $("leiUpdTexto").value = res.texto;
          seguinte({ separado: true, limpo: true, conferido: true });
        },
      });
      return false;
    }
  }

  /* 4. É desta lei? É a lei inteira? Ou só as alterações? */
  if (!o.guardado) {
    const g = leiUpdGuardas(l, novoTexto);
    if (g.avisos.length) {
      leiUpdGuardaAbrir(g, (escolha) => {
        /* o texto é de uma lei que ALTERA: recomeça no modo "só alterações" */
        if (escolha === "alteracoes") {
          if ($("leiUpdModoAlt")) $("leiUpdModoAlt").checked = true;
          leiAtualizarComparar({ modoAlt: true });
          return;
        }
        if (escolha === "levar" && g.alvo) { leiUpdLevarParaAlvo(g.alvo.id, String($("leiUpdTexto").value || novoTexto)); return; }
        leiUpdModoAusentes = escolha === "presentes" || escolha === "mesma" ? "presentes" : "revogar";
        seguinte({ separado: true, limpo: true, conferido: true, guardado: true });
      });
      return false;
    }
    leiUpdModoAusentes = "revogar";
  }

  /* 5. a comparação em si (leiCompararVersoes), com os alertas de cada item */
  /* O LADO A LADO É O PRIMEIRO PASSO DO "COMPARAR": a pessoa vê os dois textos inteiros, linha a linha,
   * escolhe por linha qual lado vale (ou exclui) e só então prossegue para os artigos. */
  if (!o.ladoVisto && $("leiUpdLadoAuto") && $("leiUpdLadoAuto").checked) {
    leiLadoAbrir(l.texto, novoTexto, "comparar", "", {
      editavel: true,
      aoProsseguir: (texto) => {
        if (texto != null) $("leiUpdTexto").value = texto;
        seguinte({ separado: true, limpo: true, conferido: true, guardado: true, ladoVisto: true });
      },
    });
    return false;
  }
  const cmp = leiCompararVersoes(l.texto, novoTexto,
    { ausentes: leiUpdModoAusentes, ignorar: l.repetidosOk });
  if (!cmp.itens.length) {
    const soFmt = cmp.soFormatacao.length ? " " + t("lei_upd_soformat", { n: cmp.soFormatacao.length }) : "";
    /* (19.287.0) POR ARTIGO NADA MUDA, MAS O TEXTO É OUTRO: a cópia nova do PDF, com as linhas partidas já juntadas.
     * Antes o app dizia "nada a atualizar" e o texto quebrado ficava. Agora oferece trocar — só quando os artigos são
     * os mesmos e o texto guardado não tem marcas de estudo (==…==), que se perderiam */
    if (leiUpdSoFormatacaoDifere(l, novoTexto)) {
      leiUpdTrocarFormatacao(l, novoTexto);
      return false;
    }
    if (o.ladoVisto) {
      /* a pessoa já viu os dois textos e prosseguiu: só diz que, por artigo, não sobrou nada a atualizar */
      try { leiReg("atualizacao", "comparação por artigo: nenhuma diferença", ""); } catch (e) {}
      uiAlert(t("lei_upd_sem_mudanca") + soFmt);
      return false;
    }
    /* NENHUMA DIFERENÇA por artigo (conferência desligada): o painel lado a lado mostra os dois textos
     * e explica que são iguais (ou o que difere só na formatação) */
    leiLadoAbrir(l.texto, novoTexto, "nenhuma diferença");
    return false;
  }

  leiUpdComparo = cmp.itens;
  leiUpdInfo = cmp;
  leiUpdIdx = 0;
  leiUpdFonteGlobal = fonte;
  $("leiUpdPasso1").hidden = true;
  $("leiUpdPasso2").hidden = false;
  leiUpdParecerFechar();
  leiUpdMostrar();
  leiFluxoComparacao(fonte, false, cmp.itens);
  leiReg("atualizacao", "comparação aberta", fonte + " · " + cmp.itens.length + " diferenças"
    + (cmp.soFormatacao.length ? " · " + cmp.soFormatacao.length + " só de formatação" : "")
    + (leiUpdModoAusentes === "presentes" ? " · só os artigos presentes" : ""));
  return true;
}

/* (19.287.0) o texto novo difere do guardado SÓ na formatação: mesmos artigos (números), mesmo texto sem contar
 * espaços e quebras de linha, e nenhuma marca de estudo no guardado */
function leiUpdSoFormatacaoDifere(l, novo) {
  const a = String((l && l.texto) || ""), b = String(novo || "");
  const sp = (x) => x.replace(/\s+/g, " ").trim();
  if (!b.trim() || a.replace(/\r\n/g, "\n").trim() === b.replace(/\r\n/g, "\n").trim()) return false;
  if (/==[^=\n]+==/.test(a)) return false;
  const na = leiArtigos(a).map((x) => x.num).join("|"), nb = leiArtigos(b).map((x) => x.num).join("|");
  if (!na || na !== nb) return false;
  return sp(leiArtigos(a).map((x) => x.texto).join(" ")) === sp(leiArtigos(b).map((x) => x.texto).join(" "));
}
async function leiUpdTrocarFormatacao(l, novo) {
  const na = String(l.texto || "").split("\n").length, nb = String(novo || "").split("\n").length;
  const ok = await uiConfirm(t("lei_upd_fmt_conf", { nome: l.nome, a: na, b: nb }), { ok: t("lei_upd_fmt_ok") });
  try { leiReg("atualizacao", ok ? "só a formatação mudou: texto trocado pela cópia nova" : "só a formatação mudou: a pessoa manteve o texto guardado", na + " → " + nb + " linha(s)"); } catch (e) {}
  if (!ok) return false;
  leiGuardar({ id: l.id, texto: novo });
  /* (19.288.0) o leitor desenha da caixa #leiTexto: sem trocá-la, a tela seguia com as linhas partidas até reabrir a lei */
  if (leiIdAtual === l.id && $("leiTexto")) { $("leiTexto").value = novo; leiSujo = false; }
  if ($("dlgLeiAtualizar") && $("dlgLeiAtualizar").open) $("dlgLeiAtualizar").close();
  try { toastMsg(t("lei_upd_fmt_feito", { nome: l.nome, a: na, b: nb }), 6000); } catch (e) {}
  try { leiPintar(); } catch (e) {}
  return true;
}

/* =====================================================================
 * ATUALIZAR COM UMA LEI QUE ALTERA — "só alterações"
 *
 * O texto colado é a LC 95/2022, 112/2023 ou 145/2024: não traz o Código
 * inteiro, traz artigos citados com "[...]", (NR), (AC) e REVOGADO. Aqui não
 * se compara "lei inteira contra lei inteira": lê-se cada artigo-alvo por
 * endereço (parágrafo, inciso, alínea), mescla-se no artigo VIGENTE e a
 * pessoa decide, artigo a artigo, com o texto proposto ao lado do atual —
 * e pode editar o texto proposto antes de aceitar. Os artigos que a lei
 * alteradora NÃO cita nunca são tocados (nada vira "revogado" por ausência).
 * ===================================================================== */
function leiAtualizarAlteracoes(l, fonte, novoTexto, o) {
  const seguinte = (extra) => leiAtualizarComparar(Object.assign({}, o, { modoAlt: true }, extra));
  /* 1. limpeza (cabeçalho de página, anexos…) SEM tirar as aspas que separam o artigo citado */
  if (!o.limpo) {
    const an = leiPreAnalisar(novoTexto, { manterAspas: true, semNumeracao: true, semAnexos: true });
    if (an.deve) {
      leiRevisarColagemAbrir({
        modo: "atualizar", texto: novoTexto, pre: an.pre, semNumeracao: true, opcPre: { manterAspas: true, semNumeracao: true, semAnexos: true },
        aoConfirmar: (res) => { $("leiUpdTexto").value = res.texto; seguinte({ limpo: true }); },
      });
      return false;
    }
  }
  const texto = String($("leiUpdTexto").value || novoTexto);
  /* (19.287.0) a lei que altera não altera a si mesma: com o texto dela aberto nela, as mudanças vão para a lei alterada */
  if (leiUpdEhPropria(l, texto)) {
    const alvo = leiUpdAlvoDaPropria(l, texto);
    try { leiReg("atualizacao", "lei que altera colada nela mesma: recusado", l.nome + " · altera: " + (alvo ? alvo.nome : "(não está na biblioteca)")); } catch (e) {}
    if (alvo) {
      uiConfirm(t("lei_upd_alt_propria_levar", { nome: l.nome, alvo: alvo.nome }), { ok: t("lei_upd_alt_propria_ok", { alvo: alvo.nome }) })
        .then((sim) => { if (sim) leiUpdLevarParaAlvo(alvo.id, texto); });
    } else uiAlert(t("lei_upd_alt_propria", { nome: l.nome }));
    return false;
  }
  const par = leiLerAlteradora(texto, l);
  if (!par.blocos.length && !par.revogacoes.length) { uiAlert(t("lei_upd_alt_nenhuma")); return false; }
  /* 2. o texto fala DESTA lei? */
  if (!o.guardado && !leiAlteradoraCitaLei(texto, l)) {
    leiUpdGuardaAbrir({ avisos: [{ k: "nao_cita", nome: l.nome }], baixa: false, alt: false, ident: true },
      () => seguinte({ limpo: true, guardado: true }));
    return false;
  }
  /* (19.35.0) sem o "lado a lado" aqui: o texto colado é uma lei que ALTERA
   * outra, e o diff de 571 artigos contra 58 só dizia que eram diferentes
   * ("6155 só no gravado") — nada a escolher, um passo a mais antes do trabalho */
  const itens = leiItensDaAlteradora(l, par);
  if (!itens.length) { uiAlert(t("lei_upd_sem_mudanca")); return false; }
  leiUpdComparo = itens;
  leiUpdInfo = { soFormatacao: [], naoComparados: [], cobertura: { pct: 1 }, avisos: itens.avisos || par.avisos, alteradora: par };
  leiUpdModoAusentes = "presentes";
  leiUpdAlteradora = { texto, par };
  leiUpdIdx = leiUpdPrimeiroAtencao(itens);
  leiUpdFonteGlobal = fonte;
  $("leiUpdPasso1").hidden = true;
  $("leiUpdPasso2").hidden = false;
  leiUpdParecerFechar();
  leiUpdMostrar();
  leiFluxoComparacao(fonte, true, itens);
  leiReg("atualizacao", "comparação de lei que altera aberta", fonte + " · " + itens.length + " artigos-alvo · "
    + par.proprios + " artigos próprios da lei alteradora · " + leiUpdInfo.avisos.length + " aviso(s)"
    + ((par.anexos || []).length ? " · " + par.anexos.length + " anexo(s) na lei alteradora" : ""));
  return true;
}

/* guardar também o texto da lei que ALTERA, como lei própria (sem vínculo com tópicos) */
function leiGuardarAlteradora() {
  const a = leiUpdAlteradora;
  if (!a || !a.par.ident) return null;
  const ident = a.par.ident;
  const ente = leiEnteDoTexto(a.texto);
  if (leiAcharIgual({ nome: ident.nome, especie: ident.especie, numero: ident.numero, ano: ident.ano, ente })) return null;
  const r = leiGuardar({ id: leiIdLivre(ident.nome, ente), nome: ident.nome, especie: ident.especie,
    numero: ident.numero, ano: ident.ano, texto: a.par.textoSemAnexos || a.texto, topicos: [], consultadaEm: leisHojeISO(),
    ...((a.par.anexos || []).length ? { anexos: a.par.anexos.map((x) => ({ titulo: x.proprio || x.titulo, texto: x.texto })) } : {}),
    ...(ente ? { ente } : {}) });
  try { leiReg("atualizacao", "lei que altera guardada na biblioteca", ident.nome); } catch (e) {}
  return r;
}

/* (19.35.0) "JÁ APLICADA": a mescla não muda nada no artigo gravado — a lei
 * alteradora já tinha entrado antes (o CTM de Caruaru tinha a LC 95 aplicada
 * duas vezes: 16 dos 38 itens eram isso). Não é risco, é ruído: tem grupo
 * próprio, sai da conta do "precisa de atenção" e se dispensa de uma vez. */
function leiUpdJaAplicada(it) {
  return !!it && (it.alertas || []).some((a) => a.k === "sem_efeito");
}
function leiUpdPrecisaAtencao(it) {
  return !!it && it.seguro === false && !it.aceito && !it.recusado && !leiUpdJaAplicada(it);
}

/* o primeiro item que precisa de atenção de verdade (nem seguro, nem já decidido, nem já aplicado) — ou o
 * primeiro sem decisão, ou 0. É para onde a tela abre e para onde "aceitar os sem risco" pula: o primeiro
 * clique da pessoa cai em algo que importa, não num item óbvio. */
function leiUpdPrimeiroAtencao(itens) {
  const L = itens || [];
  let i = L.findIndex(leiUpdPrecisaAtencao);
  if (i < 0) i = L.findIndex((it) => !it.aceito && !it.recusado);
  return i >= 0 ? i : 0;
}

/* ACEITA DE UMA VEZ os itens SEM RISCO ainda sem decisão — nunca os que têm alerta de "alerta" ou "aviso".
 * Ver o comentário de leiItensDaAlteradora/leiCompararVersoes sobre o que conta como seguro. */
function leiUpdAceitarSeguros() {
  if (!leiUpdComparo) return;
  let n = 0;
  leiUpdComparo.forEach((it) => {
    if (it.seguro && !it.aceito && !it.recusado) { it.aceito = true; it.recusado = false; it.viaLote = true; n++; }
  });
  if (!n) return;
  leiUpdIdx = leiUpdPrimeiroAtencao(leiUpdComparo);
  leiUpdMostrar();
  toastMsg(t("lei_upd_seguros_aceitos", { n }), 3500);
  try { leiReg("atualizacao", "aceitou de uma vez os itens sem risco", n + " item(ns)"); } catch (e) {}
}

/* DISPENSA DE UMA VEZ os já aplicados ainda sem decisão: viram "recusados" (não entram na gravação — não
 * mudariam nada) com o selo "já aplicada", que é o que a pessoa lê na lista */
function leiUpdDispensarJaAplicadas() {
  if (!leiUpdComparo) return;
  let n = 0;
  leiUpdComparo.forEach((it) => {
    if (leiUpdJaAplicada(it) && !it.aceito && !it.recusado) { it.recusado = true; it.jaAplicada = true; n++; }
  });
  if (!n) return;
  leiUpdIdx = leiUpdPrimeiroAtencao(leiUpdComparo);
  leiUpdMostrar();
  toastMsg(t("lei_upd_ja_dispensadas", { n }), 3500);
  try { leiReg("atualizacao", "dispensou de uma vez os itens já aplicados", n + " item(ns)"); } catch (e) {}
}

/* O GRUPO de cada item na lista lateral: o que ele pede da pessoa agora */
function leiUpdGrupo(it) {
  if (it.viaIA) return "ia";
  if (it.aceito || it.recusado) return "dec";
  if (leiUpdJaAplicada(it)) return "ja";
  return it.seguro === false ? "atencao" : "seguro";
}
const LEI_UPD_GRUPOS = ["atencao", "ia", "seguro", "ja", "dec"];

/* a nota de vigência "(Redação dada por…)", "(Incluído…)", "(NR)" não é o conteúdo da norma */
function leiUpdSemNota(s) {
  return String(s == null ? "" : s)
    .replace(/\((?:Reda[çc][ãa]o dada|Inclu[íi]d[oa]|Acrescid[oa]|Renumerad[oa])[^)]*\)/gi, "")
    .replace(/\((?:NR|AC)\)/gi, "").replace(/\s+/g, " ").trim()
    .replace(/^[.:;,\s–—-]+(?=\S)/, "");                /* o caput sem o "Art. 106" começava com ". A multa…" */
}

/* O QUE MUDA, DISPOSITIVO A DISPOSITIVO: caput, §§, incisos e alíneas do artigo antes e depois, pareados pelo
 * endereço. Devolve só o que difere (mudou / entrou / revogado / saiu), mais quantos ficaram iguais e quantos
 * só ganharam a nota de vigência. É o que a tela mostra no lugar de três cópias do artigo inteiro. */
function leiUpdDispositivosDif(antigo, novo) {
  let A = [], N = [];
  try { A = leiDispositivos(String(antigo || "")); N = leiDispositivos(String(novo || "")); } catch (e) { return null; }
  const porA = {};
  A.forEach((d) => { if (!porA[d.chave]) porA[d.chave] = d; });
  const vistos = {};
  const out = { mudou: [], iguais: 0, soNota: 0 };
  const revog = (s) => /^\(?\s*(revogad|vetad|suprimid)[oa]/i.test(s);
  const rot = (d) => (d.tipo === "caput" ? "caput" : String(d.rotulo || d.chave).replace(/\s*[-–—.]\s*$/, "").trim());
  N.forEach((d) => {
    if (vistos[d.chave]) return;
    vistos[d.chave] = true;
    const a = porA[d.chave];
    const dn = leiUpdSemNota(d.texto);
    if (!a) { out.mudou.push({ chave: d.chave, rotulo: rot(d), tipo: revog(dn) ? "revogado" : "entrou", antes: "", depois: d.texto }); return; }
    const da = leiUpdSemNota(a.texto);
    if (da === dn) { if (String(a.texto).trim() !== String(d.texto).trim()) out.soNota++; else out.iguais++; return; }
    out.mudou.push({ chave: d.chave, rotulo: rot(d), tipo: revog(dn) && !revog(da) ? "revogado" : "mudou", antes: a.texto, depois: d.texto });
  });
  A.forEach((d) => {
    if (vistos[d.chave]) return;
    vistos[d.chave] = true;
    out.mudou.push({ chave: d.chave, rotulo: rot(d), tipo: "saiu", antes: d.texto, depois: "" });
  });
  return out;
}

/* A FRASE do item: o que esta alteração faz, em linguagem de decisão — no lugar de "mudou de redação" */
function leiUpdResumoItem(it, dif) {
  if (leiUpdJaAplicada(it)) return t("lei_upd_rs_ja");
  if (it.tipo === "revogado") return t("lei_upd_rs_revoga");
  if (it.tipo === "novo") return t("lei_upd_rs_novo");
  if (it.tipo === "anexo_subst") return t("lei_upd_rs_anexo");
  if (it.tipo === "anexo_rev") return t("lei_upd_rs_anexo_rev");
  if (!dif || !dif.mudou.length) return t("lei_upd_tipo_" + it.tipo);
  const por = { mudou: [], entrou: [], revogado: [], saiu: [] };
  dif.mudou.forEach((m) => por[m.tipo].push(m.rotulo));
  const lista = (L) => (L.length > 3 ? L.slice(0, 3).join(", ") + " +" + (L.length - 3) : L.join(", "));
  return ["mudou", "entrou", "revogado", "saiu"].filter((k) => por[k].length)
    .map((k) => t("lei_upd_rs_" + k, { l: lista(por[k]) })).join(" · ");
}

/* os alertas do item JUNTADOS por tipo: "§ 1º já existe… / § 2º já existe… / …" (14 caixas no art. 273-A)
 * viram uma linha com os dispositivos listados. Os que a frase do item já diz não se repetem. */
function leiUpdAlertasJuntos(it) {
  const calados = { parcial: 1, sem_efeito: 1, revogado_pela_lei: 1 };
  const por = {};
  const ordem = [];
  (it.alertas || []).forEach((a) => {
    if (calados[a.k]) return;
    if (!por[a.k]) { por[a.k] = Object.assign({}, a, { us: [], trechos: [] }); ordem.push(a.k); }
    if (a.u) por[a.k].us.push(a.u);
    /* (19.36.0) de onde veio: o trecho da lei alteradora (e o que está gravado hoje, quando há) */
    if (a.trecho && !por[a.k].trechos.some((x) => x.trecho === a.trecho)) por[a.k].trechos.push({ u: a.u || "", trecho: a.trecho, atual: a.atual || "" });
  });
  return ordem.map((k) => {
    const a = por[k];
    const us = a.us.filter((u, i) => a.us.indexOf(u) === i);
    return Object.assign(a, { u: us.length ? us.join(", ") : a.u });
  });
}

function leiUpdMostrar() {
  if (!leiUpdComparo || leiUpdIdx < 0) return;
  const item = leiUpdComparo[leiUpdIdx];
  const rotuloAtual = item.rotulo || "Art. " + item.numCru;
  /* (19.35.0) no passo 2 o topo não repete a escolha do modo nem a introdução: a tela é da decisão */
  ["leiUpdModoCx", "leiUpdIntro"].forEach((id) => { if ($(id)) $(id).hidden = true; });
  if ($("btnLeiUpdLado2")) $("btnLeiUpdLado2").hidden = !!(leiUpdInfo && leiUpdInfo.alteradora);
  /* o contador carrega a identificação: navegar entre 38 itens sem saber qual
   * artigo está na tela era o grande defeito desta navegação. */
  $("leiUpdConta").textContent = t("lei_upd_item_x_de", { k: leiUpdIdx + 1, n: leiUpdComparo.length })
    + " · " + rotuloAtual;
  const ac = leiUpdComparo.filter((x) => x.aceito).length;
  const re = leiUpdComparo.filter((x) => x.recusado).length;
  $("leiUpdResumo").textContent = t("lei_upd_placar",
    { a: ac, r: re, p: leiUpdComparo.length - ac - re });
  /* (19.36.0) com a redação gravada TROCADA (o 343-A por cima do 343), o que muda se mede contra a ORIGINAL — senão
   * tudo aparece como mudança; o "como está" (o que sai) continua no artigo inteiro e o aviso explica */
  const difBase = item.base || item.antigo;
  const dif = (item.tipo === "mudou" && difBase && item.novo) ? leiUpdDispositivosDif(difBase, item.novo) : null;
  /* faixa do item em exame: número grande, O QUE A ALTERAÇÃO FAZ e a decisão em cor */
  if ($("leiUpdAtual")) {
    const st = item.aceito ? "st-aceito" : item.recusado ? "st-recusado" : "st-pend";
    $("leiUpdAtual").hidden = false;
    $("leiUpdAtual").className = "lei-upd-atual " + st + (leiUpdJaAplicada(item) ? " ja" : "");
    $("leiUpdAtualNum").textContent = rotuloAtual;
    $("leiUpdAtualInfo").textContent = leiUpdResumoItem(item, dif)
      + (item.revogacao && item.revogacao.fonte ? " · " + item.revogacao.fonte : "")
      + (item.viaIA ? " · " + t("lei_upd_via_ia") : "");
    $("leiUpdAtualSt").textContent = item.jaAplicada ? t("lei_upd_st_ja") : item.aceito ? t("lei_upd_ok")
      : item.recusado ? t("lei_upd_recusada") : leiUpdPrecisaAtencao(item) ? t("lei_upd_atencao_badge") : t("lei_upd_st_pend");
  }
  const pendTot = leiUpdComparo.length - ac - re;
  if ($("btnLeiUpdFinalizar")) {
    $("btnLeiUpdFinalizar").textContent = ac ? t("lei_upd_finalizar_n", { n: ac })
      : t("lei_upd_finalizar");
    /* (19.36.0) GRAVAR fica verde (o passo final) quando não falta decidir nada e há o que gravar */
    $("btnLeiUpdFinalizar").className = "btn " + (ac && !pendTot ? "btn-verde" : "btn-azul");
  }
  /* o que falta, ao lado do gravar: o que fica de fora se gravar agora */
  if ($("leiUpdFalta")) $("leiUpdFalta").textContent = pendTot ? t("lei_upd_falta", { p: pendTot }) : t("lei_upd_falta_zero");
  if ($("btnLeiUpdIA")) $("btnLeiUpdIA").textContent = pendTot ? t("lei_upd_ia_n", { n: pendTot }) : t("lei_upd_ia");
  /* a barra dos atalhos de lote: aceitar os sem risco, dispensar os já aplicados */
  const segPend = leiUpdComparo.filter((x) => x.seguro && !x.aceito && !x.recusado).length;
  const atnPend = leiUpdComparo.filter(leiUpdPrecisaAtencao).length;
  const jaPend = leiUpdComparo.filter((x) => leiUpdJaAplicada(x) && !x.aceito && !x.recusado).length;
  if ($("leiUpdSegurosBar")) {
    $("leiUpdSegurosBar").hidden = segPend === 0 && jaPend === 0;
    $("leiUpdSegurosTxt").textContent = t("lei_upd_seguros_txt", { n: segPend, a: atnPend })
      + (jaPend ? " · " + t("lei_upd_ja_txt", { j: jaPend }) : "");
    $("btnLeiUpdAceitarSeguros").hidden = segPend === 0;
    if (segPend) $("btnLeiUpdAceitarSeguros").textContent = t("lei_upd_seguros_btn", { n: segPend });
    if ($("btnLeiUpdDispensarJa")) {
      $("btnLeiUpdDispensarJa").hidden = jaPend === 0;
      if (jaPend) $("btnLeiUpdDispensarJa").textContent = t("lei_upd_ja_btn", { n: jaPend });
    }
  }
  $("btnLeiUpdAnterior").disabled = leiUpdIdx <= 0;
  $("btnLeiUpdProximo").disabled = leiUpdIdx >= leiUpdComparo.length - 1;

  const cx = $("leiUpdItem");
  cx.innerHTML = "";

  /* O QUE O APP SABE SOBRE ESTA MUDANÇA, antes de a pessoa decidir — um alerta por tipo */
  const als = leiUpdAlertasJuntos(item);
  if (als.length) {
    const bx = document.createElement("div");
    bx.className = "lei-upd-als";
    const fonteIt = item.fonteItem || leiUpdFonteGlobal || "";
    als.forEach((a) => {
      const d = document.createElement("div");
      d.className = "lei-upd-al " + a.sev;
      const msg = document.createElement("div");
      msg.textContent = t("lei_upd_al_" + a.k, a);
      d.append(msg);
      /* DE ONDE SAIU: o dispositivo da lei alteradora, entre aspas, e — no conflito — a redação gravada hoje */
      (a.trechos || []).slice(0, 8).forEach((x) => {
        const o = document.createElement("div");
        o.className = "lei-upd-al-origem";
        const r = document.createElement("span");
        r.className = "lei-upd-al-rot";
        r.textContent = t("lei_upd_al_origem", { f: fonteIt || "—", a: rotuloAtual, u: x.u }) + " ";
        const q = document.createElement("q");
        q.textContent = leiUpdSemNota(x.trecho) || x.trecho;
        o.append(r, q);
        if (x.atual) {
          const h = document.createElement("div");
          const rh = document.createElement("span");
          rh.className = "lei-upd-al-rot";
          rh.textContent = t("lei_upd_al_hoje") + " ";
          const qh = document.createElement("q");
          qh.textContent = leiUpdSemNota(x.atual);
          h.append(rh, qh);
          o.append(h);
        }
        d.append(o);
      });
      if ((a.trechos || []).length > 8) {
        const mais = document.createElement("div");
        mais.className = "lei-upd-al-origem";
        mais.textContent = t("lei_upd_al_mais", { n: a.trechos.length - 8 });
        d.append(mais);
      }
      bx.append(d);
    });
    cx.append(bx);
  }

  /* o parecer da IA, quando já foi colado para este item */
  if (item.explicacao) {
    const ex = document.createElement("div");
    ex.className = "lei-upd-ia-nota";
    ex.textContent = t("lei_upd_com_explicacao") + ": " + item.explicacao;
    cx.append(ex);
  }

  /* O QUE MUDA: só os dispositivos que diferem, com a palavra que sai riscada e a que entra marcada.
   * O artigo inteiro (como está, como ficaria, o texto para editar) fica recolhido logo abaixo. */
  const inteiro = document.createElement("details");
  inteiro.className = "lei-upd-inteiro";
  const sm = document.createElement("summary");
  sm.className = "nota";
  inteiro.append(sm);
  if (dif && dif.mudou.length) {
    const lista = document.createElement("div");
    lista.className = "lei-upd-muda";
    dif.mudou.forEach((m) => {
      const lin = document.createElement("div");
      lin.className = "lei-upd-muda-lin m-" + m.tipo;
      const r = document.createElement("div");
      r.className = "lei-upd-muda-rot";
      const nome = document.createElement("b");
      nome.textContent = m.rotulo;
      const tag = document.createElement("span");
      tag.className = "lei-upd-muda-tag";
      tag.textContent = t("lei_upd_dp_" + m.tipo);
      r.append(nome, tag);
      lin.append(r);
      if (m.antes && m.tipo !== "entrou") {
        const a = document.createElement("div");
        a.className = "lei-upd-muda-antes";
        const ra = document.createElement("span");
        ra.className = "lei-upd-muda-ad";
        ra.textContent = t("lei_upd_dp_antes") + ": ";
        a.append(ra);
        if (m.tipo === "mudou") leiMarcarDiferencas(a, leiUpdSemNota(m.antes), leiUpdSemNota(m.depois), "lei-upd-sai");
        else a.append(document.createTextNode(leiUpdSemNota(m.antes)));
        lin.append(a);
      }
      if (m.depois && m.tipo !== "saiu" && m.tipo !== "revogado") {
        const d = document.createElement("div");
        d.className = "lei-upd-muda-depois";
        if (m.tipo === "mudou") {
          const rd = document.createElement("span");
          rd.className = "lei-upd-muda-ad";
          rd.textContent = t("lei_upd_dp_depois") + ": ";
          d.append(rd);
          leiMarcarDiferencas(d, leiUpdSemNota(m.depois), leiUpdSemNota(m.antes), "lei-upd-entra");
        } else d.textContent = leiUpdSemNota(m.depois);
        lin.append(d);
      }
      lista.append(lin);
    });
    cx.append(lista);
    const resto = [];
    if (dif.iguais) resto.push(t("lei_upd_dp_iguais", { n: dif.iguais }));
    if (dif.soNota) resto.push(t("lei_upd_dp_sonota", { n: dif.soNota }));
    if (resto.length) {
      const n = document.createElement("div");
      n.className = "nota lei-upd-muda-resto";
      n.textContent = resto.join(" · ");
      cx.append(n);
    }
    sm.textContent = t(item.parcial ? "lei_upd_inteiro_editar" : "lei_upd_inteiro");
  } else if (leiUpdJaAplicada(item)) {
    const n = document.createElement("p");
    n.className = "nota";
    n.textContent = t("lei_upd_ja_expl");
    cx.append(n);
    sm.textContent = t("lei_upd_inteiro");
  } else {
    /* artigo novo, revogação, tabela de anexo: o texto do item É a mudança — aberto */
    inteiro.open = true;
    sm.textContent = t("lei_upd_inteiro");
  }

  /* o texto INTEIRO de cada lado, com as palavras que só existem ali marcadas. "Novo" não tem "como está";
   * "revogado" não tem "como ficaria" — mas o lado FALTANTE continua aparecendo, dizendo isso, em vez de
   * simplesmente sumir da tela: sem essa nota, quem via só "COMO FICARIA" (sem nenhum "COMO ESTÁ" do lado)
   * não tinha como saber se o artigo já existia antes ou não — parecia faltar metade da tela.
   * (19.35.0) Já aplicada: os dois lados são iguais — vai só um. Com o texto editável (parcial), o
   * "como ficaria" seria a mesma coisa que a caixa logo abaixo — vai só a caixa. */
  const editavel = item.parcial && item.tipo !== "revogado";
  /* (19.36.0) os DOIS lados de novo, com as diferenças em cor: no "como está", em vermelho riscado o que sai; no
   * "como ficaria", em verde o que entra. A nota de vigência "(Incluído por…)" não conta como diferença (senão
   * cada linha ficaria verde). A caixa para editar vem por último, recolhida — ela não tem cor. */
  const notas = (x) => (String(x || "").match(/\((?:Reda[çc][ãa]o dada|Inclu[íi]d[oa]|Revogad[oa]|Acrescid[oa])[^)]*\)/gi) || []).join(" ");
  const lados = [["cm_mel_antes", item.antigo, "qm-antes", item.novo, "lei_upd_nao_existia", "lei-upd-sai"],
    ["cm_mel_depois", item.novo, "qm-depois", item.antigo, "lei_upd_revogado_texto", "lei-upd-entra"]]
    .slice(0, leiUpdJaAplicada(item) ? 1 : 2);
  lados.forEach(([rot, txt, cls, contra, faltaChave, marca]) => {
    const r1 = document.createElement("div");
    r1.className = "qm-rot";
    r1.textContent = t(rot);
    const d = document.createElement("div");
    d.className = "qm-lado lei-upd-lado " + cls + (txt ? "" : " nota");
    if (!txt) d.textContent = t(faltaChave);
    else if ((item.tipo === "mudou" && !leiUpdJaAplicada(item)) || (item.tipo === "anexo_subst" && item.antigo)) leiMarcarDiferencas(d, txt, contra + " " + notas(txt), marca);
    else d.textContent = String(txt);
    inteiro.append(r1, d);
  });

  /* PARCIAL: o texto proposto é uma MESCLA — a pessoa pode conferir e corrigir antes de aceitar */
  if (editavel) {
    const ed = document.createElement("details");
    ed.className = "lei-upd-editar";
    const es = document.createElement("summary");
    es.className = "qm-rot";
    es.textContent = t("lei_upd_proposto");
    const ta = document.createElement("textarea");
    ta.id = "leiUpdProposto";
    ta.rows = 8;
    ta.style.width = "100%";
    ta.style.boxSizing = "border-box";
    ta.value = item.novo;
    ta.oninput = () => { item.novo = ta.value; };
    ed.append(es, ta);
    inteiro.append(ed);
  }
  cx.append(inteiro);

  /* os avisos da LEITURA (valem para a lei inteira, não para este item): recolhidos, uma vez */
  const gerais = [];
  if (leiUpdInfo && leiUpdInfo.avisos && leiUpdInfo.avisos.length) {
    leiUpdInfo.avisos.slice(0, 6).forEach((a) => gerais.push(t(a.k === "anexo" ? "lei_upd_anexo_nota" : a.k === "anexo_sem_texto" ? "lei_upd_anexo_sem_texto"
      : "lei_upd_revogar_ausente", { t: a.texto, a: a.texto })));
  }
  if (leiUpdInfo) {
    if (leiUpdInfo.soFormatacao.length) gerais.push(t("lei_upd_soformat", { n: leiUpdInfo.soFormatacao.length }));
    if (leiUpdInfo.naoComparados.length) gerais.push(t("lei_upd_naocomp", { n: leiUpdInfo.naoComparados.length }));
  }
  if (gerais.length) {
    const g = document.createElement("details");
    g.className = "lei-upd-gerais";
    const s = document.createElement("summary");
    s.className = "nota";
    s.textContent = t("lei_upd_gerais", { n: gerais.length });
    g.append(s);
    gerais.forEach((x) => {
      const n = document.createElement("div");
      n.className = "nota";
      n.textContent = x;
      g.append(n);
    });
    cx.append(g);
  }

  $("btnLeiUpdAceitar").textContent = t(item.aceito ? "lei_upd_aceito" : "lei_upd_aceitar");
  /* (19.29.1) o pedido e a resposta da IA valem para TODAS as pendentes: andar
   * entre os itens não os esconde nem apaga o que foi colado (antes, uma seta
   * ou um toque na visão geral jogava fora a resposta inteira). */
  leiUpdVisaoPintar();
}

/* fecha e limpa a caixa do parecer — só numa comparação NOVA */
function leiUpdParecerFechar() {
  { const d = $("dlgLeiUpdIA"); if (d && d.open) { try { d.close(); } catch (e) { d.open = false; } } }
  ["leiUpdPrompt", "leiUpdPromptBarra", "leiUpdExplicaRot", "leiUpdExplica"].forEach((id) => { if ($(id)) $(id).hidden = true; });
  if ($("leiUpdPrompt")) $("leiUpdPrompt").value = "";
  if ($("leiUpdExplica")) $("leiUpdExplica").value = "";
}

/* A LISTA de todos os itens, sempre à vista ao lado do item em exame, AGRUPADA pelo que cada um pede:
 * precisa de você → a IA decidiu, confira → sem risco → já aplicadas → decididos. Dentro do grupo, a ordem
 * da lei. O item em exame tem contorno; toque numa linha para ir direto a ele. Em cima, a BARRA do
 * andamento: aceitos, recusados, decididos pela IA e o que falta, na proporção. */
function leiUpdVisaoPintar() {
  const cx = $("leiUpdVisao");
  if (!cx || !leiUpdComparo) return;
  const L = leiUpdComparo;
  $("leiUpdVisaoTit").textContent = t("lei_upd_visao_tit", { n: L.length });
  const ia = L.filter((x) => x.viaIA).length;
  const ac = L.filter((x) => x.aceito && !x.viaIA).length;
  const re = L.filter((x) => x.recusado && !x.viaIA).length;
  const falta = L.length - ia - ac - re;
  const br = $("leiUpdBarra");
  if (br) {
    br.innerHTML = "";
    [["b-aceito", ac], ["b-recusado", re], ["b-ia", ia]].forEach(([c, n]) => {
      if (!n) return;
      const s = document.createElement("span");
      s.className = c;
      s.style.width = (100 * n / L.length).toFixed(2) + "%";
      br.append(s);
    });
    const txt = t("lei_upd_barra", { a: ac, r: re, ia, p: falta });
    br.title = txt;
    if (br.setAttribute) br.setAttribute("aria-label", txt);
  }
  cx.innerHTML = "";
  const grupos = {};
  LEI_UPD_GRUPOS.forEach((g) => { grupos[g] = []; });
  L.forEach((it, i) => grupos[leiUpdGrupo(it)].push(i));
  LEI_UPD_GRUPOS.forEach((g) => {
    if (!grupos[g].length) return;
    const h = document.createElement("div");
    h.className = "lei-upd-grp g-" + g;
    const ht = document.createElement("span");
    ht.textContent = t("lei_upd_grp_" + g);
    const hn = document.createElement("span");
    hn.textContent = String(grupos[g].length);
    h.append(ht, hn);
    cx.append(h);
    grupos[g].forEach((i) => {
      const it = L[i];
      const d = document.createElement("div");
      d.className = "lei-upd-visao-item " + (it.viaIA ? "st-ia" : it.jaAplicada ? "st-ja" : it.aceito ? "st-aceito" : it.recusado ? "st-recusado" : "st-pend")
        + (i === leiUpdIdx ? " atual" : "");
      d.dataset.i = String(i);
      const rot = document.createElement("span");
      rot.textContent = it.rotulo || "Art. " + it.numCru;
      const st = document.createElement("span");
      st.className = "lei-upd-st";
      st.textContent = it.jaAplicada ? t("lei_upd_st_ja") : it.aceito ? t("lei_upd_ok") : it.recusado ? t("lei_upd_recusada")
        : g === "atencao" ? "⚠" : "";
      d.append(rot, st);
      d.onclick = () => leiUpdIrPara(i);
      cx.append(d);
    });
  });
}

function leiUpdIrPara(i) {
  if (!leiUpdComparo || i < 0 || i >= leiUpdComparo.length) return;
  leiUpdIdx = i;
  leiUpdMostrar();
  const alvo = $("leiUpdAtual");
  if (alvo && alvo.scrollIntoView) try { alvo.scrollIntoView({ block: "nearest" }); } catch (e) {}
}

/* PULAR DIRETO para o próximo item que ainda precisa de decisão — "⚠ com atenção"
 * vai à primeira coisa que tem alerta; "○ sem decisão" vai a qualquer um ainda
 * em aberto (atenção ou não). Volta ao início da lista quando não acha depois. */
function leiUpdPularPara(quem) {
  if (!leiUpdComparo || !leiUpdComparo.length) return;
  const prova = (it) => quem === "atencao" ? leiUpdPrecisaAtencao(it) : !it.aceito && !it.recusado;
  for (let k = 1; k <= leiUpdComparo.length; k++) {
    const i = (leiUpdIdx + k) % leiUpdComparo.length;
    if (prova(leiUpdComparo[i])) { leiUpdIrPara(i); return; }
  }
  toastMsg(t(quem === "atencao" ? "lei_upd_sem_at" : "lei_upd_sem_pend"), 2600);
}

/* TELA CHEIA da janela de atualização — a mesma tela-cheia de verdade dos
 * leitores (telaCheiaPedir, app.js): a página pede ao navegador e a janela,
 * por cima, passa a ocupá-la. Sem a API (iPhone), o CSS sozinho já estica.
 * (19.35.0) Como a Biblioteca de julgados: botão com nome no cabeçalho, para
 * o fluxo inteiro (colar, revisar, decidir), e a escolha fica lembrada —
 * a janela abre do jeito que foi usada da última vez (tela cheia, de saída). */
const LEI_UPD_CH_CHEIA = "eac_lei_upd_cheia";
function leiUpdCheiaPreferida() { try { return localStorage.getItem(LEI_UPD_CH_CHEIA) !== "0"; } catch (e) { return true; } }
function leiUpdCheiaTrocar(forcar, lembrar) {
  const dg = $("dlgLeiAtualizar");
  if (!dg) return false;
  const quer = typeof forcar === "boolean" ? forcar : !dg.classList.contains("lei-upd-cheia");
  dg.classList.toggle("lei-upd-cheia", quer);
  const b = $("btnLeiUpdCheia");
  if (b) { b.textContent = t(quer ? "dom_cheia_sair" : "dom_cheia"); if (b.setAttribute) b.setAttribute("aria-pressed", String(quer)); }
  if (quer) { if (typeof telaCheiaPedir === "function") telaCheiaPedir("lei-upd", () => { if (dg.classList.contains("lei-upd-cheia")) leiUpdCheiaTrocar(false, false); }); }
  else if (typeof telaCheiaSair === "function") telaCheiaSair("lei-upd");
  if (lembrar) { try { localStorage.setItem(LEI_UPD_CH_CHEIA, quer ? "1" : "0"); } catch (e) {} }
  return quer;
}

/* PRÉVIA DO RESULTADO: o texto de cada item ACEITO com o que entra em destaque
 * (e o que sai riscado, nas revogações). Nada é gravado aqui — é só leitura. */
let leiUpdPrevIdx = 0;
let leiUpdPrevAlvos = [];

function leiUpdPreviaAbrir() {
  if (!leiUpdComparo) return;
  const aceitos = leiUpdComparo.filter((x) => x.aceito);
  const corpo = $("leiUpdPrevCorpo");
  corpo.innerHTML = "";
  leiUpdPrevAlvos = [];
  const fonte = (it) => it.fonteItem || leiUpdFonteGlobal || "";
  if (!aceitos.length) {
    const v = document.createElement("p");
    v.className = "nota";
    v.textContent = t("lei_upd_previa_vazio");
    corpo.append(v);
    $("leiUpdPrevConta").textContent = "";
    $("leiUpdPrevResumo").textContent = "";
  } else {
    aceitos.forEach((it) => {
      /* o mesmo critério da gravação (leiAtualizarAplicar): "revogado/vetado/suprimido
       * (consta no texto novo)" também apaga o artigo — não pode aparecer como "muda" */
      const ehRev = it.tipo === "revogado" || /_texto$/.test(it.tipo) || it.tipo === "anexo_rev";
      const d = document.createElement("div");
      d.className = "lei-upd-prev-art" + (ehRev ? " rev" : "");
      const rot = document.createElement("div");
      rot.className = "lei-upd-prev-rot";
      rot.textContent = (it.rotulo || "Art. " + it.numCru) + " — " + t("lei_upd_tipo_" + it.tipo)
        + (fonte(it) ? " · " + fonte(it) : "");
      d.append(rot);
      const tx = document.createElement("div");
      if (ehRev) {
        tx.textContent = it.antigo || it.novo || "";
        tx.style.textDecoration = "line-through";
        tx.style.opacity = ".65";
      } else if (it.tipo === "novo") {
        /* tudo é novo: contra vazio marca cada palavra */
        leiMarcarDiferencas(tx, it.novo, "");
      } else if (it.tipo === "mudou" || it.tipo === "anexo_subst") {
        leiMarcarDiferencas(tx, it.novo, it.antigo || "");
      } else {
        tx.textContent = String(it.novo || "");
      }
      d.append(tx);
      corpo.append(d);
      leiUpdPrevAlvos.push(d);
    });
    leiUpdPrevIdx = 0;
    const ac = aceitos.length, re = leiUpdComparo.filter((x) => x.recusado).length;
    $("leiUpdPrevResumo").textContent = t("lei_upd_placar", { a: ac, r: re, p: leiUpdComparo.length - ac - re });
    leiUpdPreviaNav(0);
  }
  const dg = $("dlgLeiUpdPrevia");
  if (dg && dg.showModal) dg.showModal();
}

function leiUpdPreviaNav(delta) {
  if (!leiUpdPrevAlvos.length) return;
  leiUpdPrevIdx = (leiUpdPrevIdx + delta + leiUpdPrevAlvos.length) % leiUpdPrevAlvos.length;
  $("leiUpdPrevConta").textContent = t("lei_upd_previa_alts", { k: leiUpdPrevIdx + 1, n: leiUpdPrevAlvos.length });
  const alvo = leiUpdPrevAlvos[leiUpdPrevIdx];
  if (alvo.scrollIntoView) try { alvo.scrollIntoView({ block: "start", behavior: "smooth" }); } catch (e) {}
}

function leiUpdMover(delta) {
  if (!leiUpdComparo) return;
  const novo = leiUpdIdx + delta;
  if (novo < 0 || novo >= leiUpdComparo.length) return;
  leiUpdIdx = novo;
  leiUpdMostrar();
}

function leiUpdAceitar() {
  if (!leiUpdComparo) return;
  leiUpdDecidirAMao(leiUpdComparo[leiUpdIdx], true);
  leiUpdMostrar();
}

/* DECISÃO À MÃO. A caixa de texto agora guarda o parecer de TODAS as
 * pendentes — copiá-la para o item (como antes, quando ela era a explicação
 * de um artigo só) gravava o parecer inteiro como nota daquele artigo.
 * Quem decide à mão revisou: o selo "decidido pela IA" sai; e, se a decisão
 * CONTRARIA a da IA, o motivo dela também sai (senão o artigo aceito
 * levaria como nota de estudo "RECUSAR — texto não confere"). */
function leiUpdDecidirAMao(item, aceitar) {
  if (!item) return;
  if (item.viaIA && (aceitar ? item.recusado : item.aceito)) item.explicacao = "";
  item.viaIA = false;
  item.aceito = !!aceitar;
  item.recusado = !aceitar;
}

/* RECUSAR é uma decisão, não um "depois": o artigo fica marcado como recusado
 * (e não entra na gravação), e a contagem mostra quantos ainda esperam decisão */
function leiUpdPular() {
  if (!leiUpdComparo) return;
  leiUpdDecidirAMao(leiUpdComparo[leiUpdIdx], false);
  if (leiUpdIdx < leiUpdComparo.length - 1) leiUpdMover(1);
  else leiUpdMostrar();
}

/* PEDIR PARECER DA IA — um único prompt com TODAS as alterações ainda sem
 * decisão, pedindo o que a pessoa precisa para decidir depressa: "aceite /
 * recuse, porque". A resposta colada vira decisão com um clique
 * (leiUpdIAAplicar) — e o motivo fica gravado no artigo como nota de estudo.
 * Nada é aplicado sem a pessoa colar e confirmar. */
function leiUpdIA() {
  if (!leiUpdComparo) return;
  const pendentes = leiUpdComparo.filter((it) => !it.aceito && !it.recusado);
  if (!pendentes.length) { toastMsg(t("lei_upd_ia_sem_pend"), 3000); return; }
  const l = leiDe(leiIdAtual);
  /* (19.29.1) o corte é DITO à IA — antes ela recebia 320 caracteres sem
   * saber que faltava o resto, e o critério "o texto não bate → RECUSAR"
   * recusava artigo longo só por estar incompleto */
  const corta = (s, n) => {
    const x = String(s == null ? "" : s).replace(/\s+/g, " ").trim();
    return x.length <= n ? x : x.slice(0, n).trim() + " […" + t("lei_upd_ia_cortado", { n: x.length }) + "]";
  };
  /* os alertas vão no texto que a pessoa lê na tela, não no nome interno */
  const alerta = (a) => String(t("lei_upd_al_" + a.k, a) || a.k).replace(/\s+/g, " ").trim();
  const blocos = pendentes.map((it, i) => {
    const rot = it.rotulo || "Art. " + it.numCru;
    const al = (it.alertas || []).map(alerta).join(" / ");
    return (i + 1) + ") " + rot + " — " + t("lei_upd_tipo_" + it.tipo)
      + (al ? " · " + t("lei_upd_ia_alertas") + ": " + al : "")
      + "\n   COMO ESTÁ: " + corta(it.antigo || "(não existia)", LEI_UPD_IA_CORTE)
      + "\n   COMO FICARIA: " + corta(it.novo || "(revogado)", LEI_UPD_IA_CORTE);
  });
  $("leiUpdPrompt").value = t("lei_upd_ia_prompt", {
    lei: (l && l.nome) || "—",
    fonte: leiUpdFonteGlobal || "—",
    itens: blocos.join("\n\n"),
  });
  $("leiUpdPrompt").hidden = false;
  $("leiUpdPromptBarra").hidden = false;
  $("leiUpdExplicaRot").textContent = t("lei_upd_explica_rot");
  $("leiUpdExplicaRot").hidden = false;
  $("leiUpdExplica").placeholder = t("lei_upd_explica_ph");
  $("leiUpdExplica").hidden = false;
  /* (19.36.0) numa janela própria, em passos: copiar o pedido, colar a resposta, aplicar */
  if ($("leiUpdIATit")) $("leiUpdIATit").textContent = t("lei_upd_ia_tit_n", { n: pendentes.length });
  if ($("leiUpdPromptInfo")) $("leiUpdPromptInfo").textContent = t("lei_upd_ia_info", { n: pendentes.length });
  leiUpdIAContar();
  const dg = $("dlgLeiUpdIA");
  if (dg && !dg.open) { try { if (dg.showModal) dg.showModal(); else dg.open = true; } catch (e) { dg.open = true; } }
  leiReg("atualizacao", "parecer da IA pedido", pendentes.length + " item(ns) pendente(s)");
}

/* enquanto a resposta é colada: quantas decisões o app reconhece nela, para quantas pendentes — antes de aplicar */
function leiUpdIAContar() {
  const el = $("leiUpdIALidas");
  const b = $("btnLeiUpdIAAplicar");
  if (!el || !leiUpdComparo) return 0;
  const txt = String(($("leiUpdExplica") || {}).value || "");
  const lidas = txt.trim() ? leiUpdLerParecer(txt) : [];
  const pend = leiUpdComparo.filter((it) => !it.aceito && !it.recusado);
  let casam = 0, amb = 0;
  pend.forEach((it) => {
    const ch = [leiUpdChaveRotulo(it.rotulo || ""), leiUpdChaveRotulo(it.numCru)].filter(Boolean);
    const p = lidas.filter((x) => ch.indexOf(x.chave) >= 0)[0];
    if (!p) return;
    if (p.dec === "?") amb++; else casam++;
  });
  el.textContent = !txt.trim() ? t("lei_upd_ia_lidas_vazio")
    : t("lei_upd_ia_lidas", { n: casam, p: pend.length }) + (amb ? " · " + t("lei_upd_ia_ambiguas", { n: amb }) : "");
  if (b) b.textContent = casam ? t("lei_upd_ia_aplicar_n", { n: casam }) : t("lei_upd_ia_aplicar");
  return casam;
}

const LEI_UPD_IA_CORTE = 900;
const LEI_UPD_DEC_ACEITA = /\b(aceitar|aceito|aceita|aplicar|accept|accepted)\b/i;
const LEI_UPD_DEC_RECUSA = /\b(recusar|recusado|recusada|recusa|pular|refuse|refused|reject|rejected)\b/i;
const LEI_UPD_DEC_QUALQUER = /\b(aceitar|aceito|aceita|aplicar|accept|accepted|recusar|recusado|recusada|recusa|pular|refuse|refused|reject|rejected)\b/i;

/* a chave de um rótulo de item: "Art. 35-A" → "35a", "art 35 A" → "35a",
 * "Art. 1º" → "1", "ANEXO XVI" → "anexoxvi". Comparada por IGUALDADE —
 * por isso "35" não casa com "35-A" e o número citado no motivo não conta. */
function leiUpdChaveRotulo(s) {
  return String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/\bart(igo)?s?\b\.?/g, "").replace(/[º°ª]/g, "").replace(/[^a-z0-9]+/g, "");
}

/* LÊ O PARECER: uma linha por item, "<rótulo> — <ACEITAR|RECUSAR> — <motivo>".
 * O rótulo é só o que vem ANTES da decisão (o "Art. 35" citado no motivo de
 * outro item não conta); a decisão é lida no campo dela — "ACEITO? Não:
 * RECUSAR" tem as duas e fica AMBÍGUA (sem decisão), em vez de virar a
 * primeira palavra que aparecer. Tolera "1)", negrito e crases da IA. */
function leiUpdLerParecer(txt) {
  const out = [];
  String(txt || "").split(/\r?\n/).forEach((bruta) => {
    const linha = bruta.replace(/[*_`#>]+/g, "").replace(/^\s*[-•]\s+/, "").replace(/^\s*\d{1,3}\s*[).]\s*/, "").trim();
    if (!linha || !LEI_UPD_DEC_QUALQUER.test(linha)) return;
    const campos = linha.split(/\s+[—–]\s+|\s+-\s+|\s*\|\s*|\t+/).map((x) => x.trim()).filter(Boolean);
    let rotulo, decCampo, motivo;
    if (campos.length >= 2 && LEI_UPD_DEC_QUALQUER.test(campos[1]) && !LEI_UPD_DEC_QUALQUER.test(campos[0])) {
      rotulo = campos[0]; decCampo = campos[1]; motivo = campos.slice(2).join(" — ");
    } else {
      /* sem os travessões: "Art. 35: ACEITAR, porque…" */
      const m = linha.match(LEI_UPD_DEC_QUALQUER);
      rotulo = linha.slice(0, m.index).replace(/[\s:,;.—–-]+$/, "");
      decCampo = m[0];
      motivo = linha.slice(m.index + m[0].length).replace(/^[\s:,;.—–-]+/, "");
    }
    const aceita = LEI_UPD_DEC_ACEITA.test(decCampo), recusa = LEI_UPD_DEC_RECUSA.test(decCampo);
    const chave = leiUpdChaveRotulo(rotulo);
    if (!chave) return;
    out.push({ chave, dec: aceita && recusa ? "?" : aceita ? "a" : "r", motivo: motivo.trim(), linha: bruta.trim() });
  });
  return out;
}

/* APLICAR O PARECER: marca aceitar/recusar nos itens ainda sem decisão.
 * O que já foi decidido (à mão ou antes) não muda. O MOTIVO — sem o rótulo
 * e a palavra da decisão — vira a nota de estudo do artigo. */
function leiUpdIAAplicar() {
  if (!leiUpdComparo) return;
  const lidas = leiUpdLerParecer(($("leiUpdExplica") || {}).value);
  if (!lidas.length) { toastMsg(t("lei_upd_ia_nada"), 3200); return; }
  let a = 0, r = 0, amb = 0;
  leiUpdComparo.forEach((it) => {
    if (it.aceito || it.recusado) return; /* o que já foi decidido não muda */
    const ch = [leiUpdChaveRotulo(it.rotulo || ""), leiUpdChaveRotulo(it.numCru)].filter(Boolean);
    const p = lidas.filter((x) => ch.indexOf(x.chave) >= 0)[0];
    if (!p) return;
    if (p.dec === "?") { amb++; return; }
    const dec = p.dec === "r";
    it.aceito = !dec;
    it.recusado = dec;
    it.viaIA = true;
    it.explicacao = p.motivo.length > 200 ? p.motivo.slice(0, 200).trim() + "…" : p.motivo;
    if (dec) r++; else a++;
  });
  if (!a && !r) { toastMsg(t(amb ? "lei_upd_ia_ambiguas" : "lei_upd_ia_nada", { n: amb }), 4200); return; }
  leiUpdMostrar();
  /* a revisão começa no que a IA decidiu — é o que merece olho humano */
  const primeiroIA = leiUpdComparo.findIndex((x) => x.viaIA);
  if (primeiroIA >= 0) leiUpdIrPara(primeiroIA);
  toastMsg(t("lei_upd_ia_aplicado", { a, r }) + (amb ? " " + t("lei_upd_ia_ambiguas", { n: amb }) : ""), 5600);
  leiReg("atualizacao", "parecer da IA aplicado", a + " aceita(s), " + r + " recusada(s)" + (amb ? ", " + amb + " ambígua(s)" : ""));
  { const d = $("dlgLeiUpdIA"); if (d && d.open) { try { d.close(); } catch (e) { d.open = false; } } }
}

/* FINALIZAR — só aqui algo é gravado, e só os itens aceitos. A base
 * (`l.texto`) não faz parte deste payload em nenhuma hipótese. */
function leiAtualizarAplicar() {
  const l = leiDe(leiIdAtual);
  if (!l || !leiUpdComparo) return false;
  const aceitos = leiUpdComparo.filter((x) => x.aceito);
  if (!aceitos.length) { uiAlert(t("lei_upd_nenhum_aceito")); return false; }

  const alt = Object.assign({}, l.alteracoes || {});
  let anexos = null;
  aceitos.forEach((item) => {
    /* ANEXO: a tabela nova SUBSTITUI a antiga (que fica em textoOriginal) ou o anexo é marcado revogado */
    if (/^ANEXO:/.test(item.num)) {
      anexos = leiAplicarAnexo(anexos || l.anexos || [], item,
        { fonte: item.fonteItem || leiUpdFonteGlobal, data: leisHojeISO() });
      return;
    }
    /* HISTÓRICO POR ARTIGO: cada lei que mexeu nele fica registrada, na ordem em que foi
     * aplicada, com a data DA LEI (para avisar de aplicação fora de ordem) */
    const prev = alt[item.num];
    const hoje = leisHojeISO();
    const hist = (prev && Array.isArray(prev.historico)) ? prev.historico.slice()
      : (prev ? [{ fonte: prev.fonteAlteracao || "", data: prev.data || "", dataLei: prev.dataLei || "", tipo: "anterior" }] : []);
    hist.push({ fonte: item.fonteItem || leiUpdFonteGlobal, data: hoje, dataLei: item.dataLei || "", tipo: item.tipo });
    const fontes = [];
    hist.forEach((h) => { if (h.fonte && fontes.indexOf(h.fonte) < 0) fontes.push(h.fonte); });
    const ehRevogado = item.tipo === "revogado" || /_texto$/.test(item.tipo);
    alt[item.num] = {
      texto: ehRevogado ? "" : item.novo,
      fonteAlteracao: fontes.join("; "),
      data: hoje,
      revogado: ehRevogado,
      historico: hist,
      dataLei: item.dataLei || "",
      explicacao: String(item.explicacao || ""),
    };
  });

  leiGuardar({
    id: leiIdAtual,
    alteracoes: alt,
    ...(anexos ? { anexos } : {}),
    consultadaEm: leisHojeISO(),
    versao: (l.versao ? l.versao + "; " : "")
      + t("lei_upd_versao_sufixo", { f: leiUpdFonteGlobal }),
  });
  /* (19.162.0) as correções à mão da revisão desta atualização entram na lei */
  if (typeof leiCorrGravarPendentes === "function") leiCorrGravarPendentes(leiIdAtual, "atualizar");
  /* (19.163.0) as correções de leitura feitas no leitor: reaplicadas onde o mesmo texto errado voltou */
  if (typeof leiCorrReaplicar === "function") {
    const rc = leiCorrReaplicar(leiIdAtual);
    if (rc.reaplicadas || rc.atras) {
      try { toastMsg([rc.reaplicadas ? t("lei_corr_reaplic", { n: rc.reaplicadas }) : "", rc.atras ? t("lei_corr_atras", { n: rc.atras }) : ""].filter(Boolean).join(" "), 7000); } catch (e) {}
    }
  }

  leiReg("atualizacao", "versão atualizada",
         leiUpdFonteGlobal + " · " + aceitos.length + " artigos");
  /* (v18.66.0) no registro: o que entrou, o que a pessoa recusou e o que ficou sem decisão */
  try {
    const rec = leiUpdComparo.filter((x) => x.recusado), sem = leiUpdComparo.filter((x) => !x.aceito && !x.recusado);
    const nums = (L) => L.map((x) => (x.numCru || x.num) + " (" + x.tipo + ")").join(", ");
    leiFluxoEtapa("aplicada", t("lei_fx_r_aplicada", { f: leiUpdFonteGlobal, a: aceitos.length, r: rec.length, s: sem.length }),
      [t("lei_fx_d_aceitos") + " " + nums(aceitos)].concat(rec.length ? [t("lei_fx_d_recusados") + " " + nums(rec)] : []).concat(sem.length ? [t("lei_fx_d_sem") + " " + nums(sem)] : []));
  } catch (e) {}
  leiDecVersao(leiUpdComparo, leiUpdFonteGlobal);
  if (leiUpdAlteradora && $("leiUpdGuardarAlt") && $("leiUpdGuardarAlt").checked) leiGuardarAlteradora();
  leiUpdAlteradora = null;
  $("dlgLeiAtualizar").close();
  leiUpdComparo = null;
  leiPintar();
  const aviso = uiAlert(t("lei_upd_pronto", { n: aceitos.length }));
  /* (v18.67.0) na fila: esta sai, e a próxima abre quando a pessoa fechar o aviso */
  try { leiAltFilaAplicada(aviso); } catch (e) {}
  return true;
}

/* ---------------------------------------------------------------------
 * CLOZE DE UM ARTIGO
 *
 * Lacuna feita à mão num artigo de dez linhas é trabalho de minutos e
 * sai ruim: esconde-se a palavra errada, ou esconde-se tanto que o
 * cartão vira adivinhação. O prompt aqui é específico — pede lacuna nos
 * NÚMEROS e nos VERBOS DE COMANDO, que é o que a banca troca.
 * ------------------------------------------------------------------ */

let leiClozeArt = null;
let leiClozeLidos = [];

function leiClozeAbrir(a, confirmado) {
  if (!a || !$("dlgLeiCloze")) return;
  /* o artigo que consta como revogado/vetado: cartão dele é estudar o que não vale — pergunta antes */
  if (!confirmado && leiArtigoRevogado(a)) {
    uiConfirm(t("lei_cloze_rev_conf", { a: a.rotulo })).then((sim) => { if (sim) leiClozeAbrir(a, true); });
    return;
  }
  leiClozeArt = a;
  leiClozeLidos = [];
  const l = leiDe(leiIdAtual) || {};
  /* os § / incisos / alíneas revogados ficam de fora do que a IA vê (o artigo INTEIRO revogado foi confirmado acima) */
  const limpo = a.revogacao || a.revogado ? { texto: a.texto, n: 0 } : leiSemDispositivosRevogados(a.texto);
  $("leiClozeTitulo").textContent = t("lei_cloze_titulo", { a: a.rotulo });
  $("leiClozePrompt").value = t("lei_cloze_prompt", {
    lei: l.nome || "—",
    artigo: a.rotulo,
    etiqueta: leiEtiquetaDe(l, a),
    texto: limpo.texto,
  });
  if (limpo.n) toastMsg(t("lei_cloze_rev_fora", { n: limpo.n }), 5000);
  $("leiClozeColar").value = "";
  $("leiClozePrevia").innerHTML = "";
  $("leiClozePrevia").hidden = true;
  $("btnLeiClozeAplicar").hidden = true;
  abrirModal("dlgLeiCloze");
}

/* A ETIQUETA CARREGA O ARTIGO.
 * Cartão de lei sem número de artigo é cartão órfão: quando ele erra na
 * revisão, não há como voltar ao texto. Com "lei4320-art35" na etiqueta,
 * o cartão aponta de volta para a linha exata. */
function leiEtiquetaDe(l, a) {
  const base = String((l && (l.numero || l.nome)) || "lei")
    .toLowerCase().replace(/[^a-z0-9]+/g, "");
  return base + "-art" + String(a.num).toLowerCase();
}

function leiClozeConferir() {
  const cru = String(($("leiClozeColar") || {}).value || "").trim();
  if (!cru) { uiAlert(t("lei_cloze_vazio")); return false; }
  let lidos = [];
  try { lidos = (parseText(cru).cards || []); } catch (e) { lidos = []; }
  lidos = lidos.filter((c) => c && String(c.front || "").trim());
  if (!lidos.length) { uiAlert(t("lei_cloze_nao_leu")); return false; }

  /* CARTÃO DE LEI SEM LACUNA NENHUMA quase sempre é a IA devolvendo o
   * artigo copiado. Avisa, mas não recusa: pode ser um cartão de
   * pergunta-e-resposta legítimo sobre o artigo. */
  const semLacuna = lidos.filter((c) => !/\{\{c\d+::/.test(String(c.front || "")));
  leiClozeLidos = lidos;

  const cx = $("leiClozePrevia");
  cx.innerHTML = "";
  cx.hidden = false;
  lidos.forEach((c, i) => {
    const d = document.createElement("div");
    d.className = "qm-lado qm-depois";
    const fr = document.createElement("div");
    fr.textContent = (i + 1) + ". " + String(c.front || "").slice(0, 400);
    d.append(fr);
    if (String(c.back || "").trim()) {
      const v = document.createElement("div");
      v.className = "qm-gab";
      v.textContent = t("cm_mel_verso") + " " + String(c.back);
      d.append(v);
    }
    cx.append(d);
  });
  $("btnLeiClozeAplicar").hidden = false;
  $("btnLeiClozeAplicar").textContent = t("lei_cloze_aplicar", { n: lidos.length });
  if (semLacuna.length) {
    uiAlert(t("lei_cloze_sem_lacuna", { n: semLacuna.length }));
  }
  return true;
}

function leiClozeAplicar() {
  if (!leiClozeLidos.length || !leiAtual) return false;
  if (!leiAtual.chave) { uiAlert(t("lei_avulsa_sem_topico")); return false; }
  const ch = leiAtual.chave;
  const antigo = String(((typeof matResumos !== "undefined" && matResumos[ch]) || {}).cartoes || "");
  const linhas = leiClozeLidos.map((c) => {
    const etq = (c.ownTags && c.ownTags.length) ? c.ownTags.join(" ")
      : leiEtiquetaDe(leiDe(leiIdAtual) || {}, leiClozeArt);
    return String(c.front || "") + " :: " + String(c.back || "") + " :: " + etq;
  });
  const texto = (antigo ? antigo.replace(/\s+$/, "") + "\n" : "") + linhas.join("\n");
  matGravarCartoes(ch, texto,
    { disciplina: leiAtual.disciplina, topico: leiAtual.topico });
  $("dlgLeiCloze").close();
  try {
    leiReg("cartoes", "cartões gerados de um artigo",
           (leiClozeArt ? leiClozeArt.rotulo : "?") + " · " + linhas.length);
  } catch (e) {}
  uiAlert(t("lei_cloze_pronto", { n: linhas.length }));
  leiClozeLidos = [];
  return true;
}

/* ---------------------------------------------------------------------
 * ARTIGOS QUE MAIS CAEM
 *
 * A estatística não vem de fora: vem das questões que a própria pessoa
 * salvou e das marcas de "caiu na prova" que ela pôs. É pequena, e por
 * isso mesmo é honesta — não diz "o art. 167 é o mais cobrado do país",
 * diz "o art. 167 apareceu em 3 das SUAS questões e você errou 2".
 * ------------------------------------------------------------------ */

/* =====================================================================
 * (19.172.0) LER SÓ O QUE CAI — o "atalho da perfeição" da lei seca
 *
 * Na revisão rápida não se relê a lei inteira: lê-se o núcleo cobrado. O leitor já sabia, artigo por artigo, quantas
 * questões suas o citam, se caiu em prova e se você erra mais do que acerta (o placar do mapa, leiRanking). Agora dá
 * para LER só esses: "só os que caem" (citado nas suas questões ou marcado "caiu em prova") e "só onde erro". Os
 * títulos de capítulo e seção ficam, para situar; nada muda no texto. Sem nenhum artigo citado, o seletor não aparece.
 * ===================================================================== */
let leiVerFiltro = "";          /* "" | "caem" | "erro" | "imp" */
/* (19.189.0) o artigo é importante (★) para o edital da lei aberta? */
function leiImpDe(num) {
  try { return typeof liEh === "function" && leiIdAtual ? liEh(leiIdAtual, liEditalAtual(), num) : null; } catch (e) { return null; }
}
let leiVerTem = false;
function leiVerCai(r) { return !!r && ((r.questoes || 0) > 0 || (r.prova || 0) > 0); }
function leiVerErra(r) { return !!r && (r.erros || 0) > (r.acertos || 0); }
function leiVerContar(ranking) {
  const vs = Object.keys(ranking || {}).map((k) => ranking[k]);
  return { caem: vs.filter(leiVerCai).length, erro: vs.filter(leiVerErra).length };
}
/* os títulos que encabeçam um artigo mostrado ficam; os vazios somem (sem isto, no "só onde erro" do CTN apareciam 4
 * artigos no meio de dezenas de "CAPÍTULO…/SEÇÃO…" empilhados). Sobe do artigo pelos títulos logo acima dele. */
function leiVerTitulos() {
  const cx = $("leiLeitura");
  if (!cx || !cx.children) return 0;
  const kids = Array.from(cx.children);
  const tem = (el, c) => (" " + String(el.className || "") + " ").indexOf(" " + c + " ") >= 0;
  const ehTit = (el) => tem(el, "lei-div");
  kids.forEach((el) => { if (ehTit(el) && el.classList) el.classList.remove("lei-ver-tit"); });
  if (!leiVerFiltro) return 0;
  const cls = leiVerFiltro === "caem" ? "lei-art-q" : leiVerFiltro === "imp" ? "lei-art-imp" : "lei-art-erro";
  let n = 0;
  kids.forEach((el, k) => {
    if (!tem(el, cls)) return;
    /* sobe pulando os artigos escondidos até o bloco de títulos do trecho; outro artigo mostrado antes dele já levou os títulos */
    let achou = false;
    for (let j = k - 1; j >= 0; j--) {
      const x = kids[j];
      if (ehTit(x)) { if (x.classList) x.classList.add("lei-ver-tit"); n++; achou = true; continue; }
      if (achou || tem(x, cls)) break;
    }
  });
  return n;
}
function leiVerClasses() {
  const cx = $("leiLeitura");
  if (cx && cx.classList) { cx.classList.toggle("lei-ver-caem", leiVerFiltro === "caem"); cx.classList.toggle("lei-ver-erro", leiVerFiltro === "erro"); cx.classList.toggle("lei-ver-imp", leiVerFiltro === "imp"); }
  ["btnLeiVerTudo", "btnLeiVerCaem", "btnLeiVerErro", "btnLeiVerImp"].forEach((id, k) => {
    const b = $(id); if (!b) return;
    const on = leiVerFiltro === ["", "caem", "erro", "imp"][k];
    b.setAttribute("aria-pressed", on ? "true" : "false");
    if (b.classList) b.classList.toggle("on", on);
  });
  try { leiVerTitulos(); } catch (e) {}
}
function leiVerPintar(ranking) {
  const n = leiVerContar(ranking);
  /* (19.189.0) os importantes (★) da lei para o edital */
  let nImp = 0;
  try { nImp = typeof liLista === "function" && leiIdAtual ? liLista(leiIdAtual, liEditalAtual()).length : 0; } catch (e) { nImp = 0; }
  n.imp = nImp;
  /* o seletor aparece com artigo citado OU com lei aberta pelo tópico (é onde a IA pode sugerir os importantes)
   * (19.222.0) OU com um edital em jogo: é onde moram o "★ importantes" e o "✦ pedir à IA" */
  let edImp = "";
  try { edImp = typeof liEditalAtual === "function" ? liEditalAtual() : ""; } catch (e) { edImp = ""; }
  leiVerTem = n.caem > 0 || nImp > 0 || !!(leiAtual && leiAtual.chave && leiIdAtual) || !!(edImp && leiIdAtual);
  try { leiImpAvisoPintar(nImp, edImp); } catch (e) {}
  if (leiVerFiltro === "erro" && !n.erro) leiVerFiltro = "";
  if (leiVerFiltro === "caem" && !n.caem) leiVerFiltro = "";
  if (leiVerFiltro === "imp" && !nImp) leiVerFiltro = "";
  const box = $("leiVer");
  if (box) {
    const cx = $("leiLeitura");
    box.hidden = !leiVerTem || !!(cx && cx.hidden);
    [["btnLeiVerTudo", "", "lei_ver_tudo", 0], ["btnLeiVerCaem", "caem", "lei_ver_caem", n.caem], ["btnLeiVerErro", "erro", "lei_ver_erro", n.erro], ["btnLeiVerImp", "imp", "li_ver_imp", nImp]].forEach(([id, f, k, q]) => {
      const b = $(id);
      if (!b) return;
      b.textContent = t(k, { n: q });
      b.disabled = !!f && !q;
    });
  }
  leiVerClasses();
  /* os títulos só se decidem com os artigos desenhados: na pintura em partes, quando ela termina */
  Promise.resolve().then(() => {
    const lp = typeof leiPintura !== "undefined" ? leiPintura : null;
    if (lp && lp.pronta && lp.pronta.then) lp.pronta.then(() => { try { leiVerTitulos(); } catch (e) {} });
    else { try { leiVerTitulos(); } catch (e) {} }
  });
  return n;
}
/* (19.222.0) A LEI SEM OS ARTIGOS IMPORTANTES INDICADOS. O "★ importantes (0)" ficava num botão apagado da barra, que
 * nem aparecia quando a lei não tinha artigo citado: abrir uma lei longa sem saber que ninguém (nem você, nem a IA)
 * apontou o que importa dela para o edital é ler tudo com o mesmo peso. Agora uma faixa diz isso, com o caminho:
 * "✦ pedir à IA" (a mesma janela do botão da barra) ou marcar com ☆ no artigo; "agora não" a esconde para esta lei e
 * este edital. Só com um edital em jogo (o importante é PARA um edital) e com a lei aberta na leitura. */
const LEI_IMP_AVISO_CH = "eac_lei_imp_aviso_fora";
function leiImpAvisoFora() { try { const o = JSON.parse(localStorage.getItem(LEI_IMP_AVISO_CH) || "{}"); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; } }
function leiImpAvisoPintar(nImp, edId) {
  const el = $("leiImpAviso");
  if (!el) return false;
  const cx = $("leiLeitura");
  const k = (leiIdAtual || "") + "|" + (edId || "");
  const mostra = !!(leiIdAtual && edId && !nImp && !(cx && cx.hidden) && !leiImpAvisoFora()[k]);
  el.hidden = !mostra;
  el.innerHTML = "";
  if (!mostra) return false;
  let nomeEd = "";
  try { const e = (typeof editais !== "undefined" && Array.isArray(editais) ? editais : []).find((x) => String(x.id) === String(edId)); nomeEd = (e && e.nome) || ""; } catch (x) { nomeEd = ""; }
  const tx = document.createElement("span");
  tx.className = "lei-imp-aviso-txt";
  tx.textContent = t(nomeEd ? "li_aviso_sem" : "li_aviso_sem_ed", { e: nomeEd });
  const ia = document.createElement("button");
  ia.type = "button"; ia.className = "btn-min btn-min-ok"; ia.id = "btnLeiImpAvisoIA";
  ia.textContent = t("li_ia_btn");
  ia.title = t("li_ia_btn_tip");
  ia.onclick = () => { if (typeof liAbrir === "function") liAbrir(leiIdAtual, edId); };
  const nao = document.createElement("button");
  nao.type = "button"; nao.className = "btn-min"; nao.id = "btnLeiImpAvisoNao";
  nao.textContent = t("li_aviso_nao");
  nao.title = t("li_aviso_nao_tip");
  nao.onclick = () => {
    const o = leiImpAvisoFora();
    o[k] = 1;
    try { localStorage.setItem(LEI_IMP_AVISO_CH, JSON.stringify(o)); } catch (e) {}
    el.hidden = true;
    try { leiReg("leitura", "aviso de importantes dispensado", leiIdAtual + " · " + edId); } catch (e) {}
  };
  el.append(tx, ia, nao);
  return true;
}
function leiVerDefinir(f) {
  leiVerFiltro = f === "caem" || f === "erro" || f === "imp" ? f : "";
  leiVerClasses();
  try { leiReg("leitura", "ler: " + (leiVerFiltro || "lei inteira"), leiIdAtual || ""); } catch (e) {}
  return leiVerFiltro;
}

function leiRanking(id) {
  const l = leiDe(id || leiIdAtual);
  if (!l) return [];
  const arts = leiArtigos(l.texto);
  const porNum = {};
  arts.forEach((a) => {
    porNum[a.num] = { num: a.num, rotulo: a.rotulo, ementa: a.ementa,
                      questoes: 0, erros: 0, acertos: 0, acertosN: 0, chutes: 0, prova: 0, incisos: [], bancas: {} };
  });

  /* 1. as questões salvas — cada uma conta para a lei que ela CITA (v18.79.0). Antes, qualquer "art. 43" contava para a lei
   * aberta: o art. 43 do CTN e o da EC 132 viravam "11 questões" do art. 43 da CF no mapa. A decisão é a dos links. */
  let banco = [];
  try { banco = (typeof qsTodas === "function" ? qsTodas() : []) || []; }
  catch (e) { banco = []; }
  const lista = leisLista();
  const doTopicoDe = {};
  banco.forEach((q) => {
    const alvo = [q.enunciado, q.comentario, q.gabarito].filter(Boolean).join(" ");
    let cits = [];
    try { cits = leiCitacoesNoTexto(alvo); } catch (e) { cits = []; }
    try { if (typeof citVinculosAplicar === "function") cits = citVinculosAplicar(alvo, cits, q.chave); } catch (e) {}
    if (!cits.length) return;
    const ch = q.chave || "";
    if (!doTopicoDe[ch]) {
      try { doTopicoDe[ch] = ch ? leisDoTopico(ch) : []; } catch (e) { doTopicoDe[ch] = []; }
      /* a lei aberta A PARTIR deste tópico, sem estar ligada a ele, é a lei dele para as questões dele */
      if (!doTopicoDe[ch].length && ch && leiAtual && leiAtual.chave === ch) doTopicoDe[ch] = [l];
    }
    const contou = {};
    cits.forEach((c) => {
      const res = c.leiId ? { lei: { id: c.leiId } } : leiResolverCitacao(c, lista, doTopicoDe[ch]);
      if (!res.lei || res.lei.id !== l.id) return;
      const nums = (c.artigos && c.artigos.length) ? c.artigos.map((a) => a.num) : [c.num];
      nums.forEach((n0) => {
        const r = porNum[n0] || porNum[leiNumNormal(n0)];
        if (!r) return;                  /* a lei não tem este artigo */
        (c.incisos || []).forEach((i) => { if (r.incisos.indexOf(i) < 0) r.incisos.push(i); });
        if (contou[r.num]) return;       /* a mesma questão conta uma vez por artigo */
        contou[r.num] = true;
        r.questoes++;
        /* (v18.82.0) de que banca é a questão — o balão do mapa conta por banca */
        const bc = String(q.banca || "").trim();
        if (bc && bc !== "—" && bc !== "-") r.bancas[bc] = (r.bancas[bc] || 0) + 1;
        (q.tentativas || []).forEach((tt) => {
          if (!tt) return;
          /* (v18.80.0) o acerto no chute vale 1/4 na conta; para mostrar, acertos firmes e chutes à parte */
          if (tt.acertou) { r.acertos += (typeof qsValorAcerto === "function" ? qsValorAcerto(tt) : (tt && tt.acertou ? 1 : 0)); if (tt.chute) r.chutes++; else r.acertosN++; }
          else r.erros++;
        });
      });
    });
  });

  /* 2. as marcas de "caiu na prova" dentro da própria lei */
  try {
    const marcas = matMarcasNoTexto(leiAtual ? leiAtual.chave : "", "lei") || [];
    marcas.filter((m) => m.tipo === "prova").forEach((m) => {
      /* a marca não diz o artigo: descobre-se por onde ela caiu no texto */
      const antes = String(l.texto || "").slice(0, m.pos);
      const ultimo = leiArtigos(antes).pop();
      if (ultimo && porNum[ultimo.num]) porNum[ultimo.num].prova++;
    });
  } catch (e) {}

  return Object.keys(porNum).map((k) => porNum[k])
    .filter((r) => r.questoes || r.prova)
    .sort((a, b) => (b.questoes + b.prova * 2) - (a.questoes + a.prova * 2)
                 || b.erros - a.erros);
}

/* ---------------------------------------------------------------------
 * REGISTRAR LEITURA
 * ------------------------------------------------------------------ */

/* Se um capítulo estiver selecionado, o tempo é o DELE — registrar a lei
 * inteira depois de ler um capítulo infla o estudo e desmonta o plano. */
function leiRegistrarLeitura() {
  if (!leiAtual) return;
  if (!leiAtual.chave) { uiAlert(t("lei_avulsa_sem_topico")); return; }
  const txt = String($("leiTexto").value || "");
  let palavras = (txt.match(/\S+/g) || []).length;
  let rotulo = "";
  if (leiBlocoAberto) {
    const b = leiBlocos(txt, leiOpcDaLei(leiIdAtual ? leiDe(leiIdAtual) : null)).filter((x) => x.chave === leiBlocoAberto)[0];
    if (b) {
      palavras = b.artigos.reduce((s, a) => s + (a.texto.match(/\S+/g) || []).length, 0);
      rotulo = b.nome;
    }
  }
  const min = Math.max(5, Math.round(palavras / 75));

  let item = null;
  try {
    const r = lerEdital($("editalTexto").value);
    const plano = montarPlano(r, { horas: Number($("edHoras").value) || r.cfg.horas,
      prova: $("edProva").value, feitos: edProgresso });
    item = edAcharItemDoTopico(plano.itens, leiAtual.chave);
  } catch (e) { item = null; }
  if (item) item = Object.assign({}, item, { minutos: min });
  else item = { disciplina: leiAtual.disciplina, nome: leiAtual.topico,
                chave: leiAtual.chave, minutos: min, bruto: 0,
                disciplinaPeso: null, peso: null, avulso: true };

  /* =================================================================
   * O REGISTRO PASSA PELA MESMA TELA DE TODO O RESTO DO APLICATIVO
   *
   * Até aqui este botão gravava SOZINHO: chamava edMarcar com os
   * minutos que ele mesmo tinha calculado, e avisava depois. Duas
   * coisas erradas nisso, e a segunda é a grave.
   *
   * 1. É A ÚNICA PORTA ASSIM. Agenda, material e questões todas abrem
   *    o mesmo formulário — minutos, forma de estudo, questões feitas,
   *    dificuldade, onde parei, observação. Aqui não havia nada disso:
   *    quem leu a lei com o livro do lado e resolveu vinte questões
   *    registrava "leitura, 193 min, humor médio" e ponto.
   *
   * 2. OS MINUTOS ERAM UM PALPITE APRESENTADO COMO FATO. Ninguém
   *    cronometrou nada: "min" é palavras ÷ 75, ou seja "quanto tempo
   *    ESTA lei levaria para ser lida inteira, a 75 palavras por
   *    minuto". Para a EC 132/2023, 14465 palavras, isso dá 193
   *    minutos — e iam para o diário como três horas de estudo por
   *    causa de um botão. Um erro assim não fica no diário: ele entra
   *    no cálculo de cobertura, muda a prioridade da disciplina e
   *    desloca as horas das outras.
   *
   * O palpite continua útil — é um bom ponto de partida, e melhor que
   * um campo em branco. Ele passa a ser o valor SUGERIDO num campo que
   * se corrige em dois toques, que é a diferença entre estimar e
   * afirmar.
   * ================================================================= */
  if (typeof abrirRegistro !== "function") {
    /* sem a tela, o caminho antigo — é melhor registrar de forma tosca
     * do que não registrar; mas isto não acontece no app montado */
    if (typeof edMarcar === "function") {
      const ja = typeof edProgresso !== "undefined" && edProgresso[leiAtual.chave];
      edMarcar(item, ja ? "revisado" : "feito",
        { minutos: min, formas: ["leitura"], humor: "media" });
    }
    return;
  }
  /* O REGISTRO SÓ É ANOTADO DEPOIS DE CONFIRMADO.
   * Anotar aqui diria "leitura registrada" mesmo quando a pessoa
   * fechasse o formulário sem gravar — e um registro que mente sobre o
   * que aconteceu é pior que registro nenhum, porque é para ele que se
   * olha quando algo não bate. */
  const quanto = palavras + " palavras" + (rotulo ? " · " + rotulo : "");
  regDepois = (m2) => {
    try { leiReg("leitura", "leitura registrada", m2 + " min · " + quanto); }
    catch (e) {}
  };
  abrirRegistro(item);
  /* O "ONDE PAROU" DO REGISTRO JÁ VEM SUGERIDO com o marcador (ou o capítulo escolhido): eram dois
   * "onde parei" que não se falavam. É só sugestão: o campo continua editável e o marcador não muda. */
  try {
    const oc = $("regOnde");
    if (oc && !String(oc.value || "").trim()) {
      const lp = leiIdAtual ? leiDe(leiIdAtual) : null;
      const pp = lp && lp.parei ? leiProgresso(lp.id) : null;
      if (pp && pp.lidos) oc.value = t("lei_reg_onde", { lei: lp.nome, a: pp.artigo });
      else if (rotulo) oc.value = rotulo;
    }
  } catch (e) {}
  try { leiReg("leitura", "tela de registro aberta",
               "sugestão de " + min + " min · " + quanto); } catch (e) {}
}

/* =====================================================================
 * DE ONDE A LEI FOI ABERTA — E PARA ONDE ELA DEVOLVE
 *
 * Mesmo desenho do "jurVoltaPara" da jurisprudência, e pelo mesmo
 * motivo: a gaveta da lei passou a ser aberta DE DENTRO de uma sessão
 * de questões, e quem consulta o artigo no meio de uma prova quer
 * voltar para a MESMA questão, com o rascunho e os grifos intactos.
 *
 * A sessão não é fechada — o <dialog> empilha no top layer e a lei sobe
 * por cima dela. O que sobra para este retorno é repintar a tela de
 * trás: o botão dela conta os artigos da lei, e esse número pode ter
 * mudado enquanto a gaveta esteve aberta.
 *
 * DE UM USO SÓ, e zerado ao disparar: um retorno que sobrevive dispara
 * na próxima abertura da lei, vinda de outra tela.
 * ===================================================================== */
let leiVoltaPara = null;

function leiVoltarPara() {
  const f = leiVoltaPara;
  leiVoltaPara = null;
  if (typeof f === "function") { try { f(); } catch (e) {} }
}

async function leiFechar() {
  if (leiSujo) {
    const r = await matPerguntarSaida();
    if (r !== "salvar" && r !== "sair") return;
    if (r === "salvar") {
      /* a conferência de artigos repetidos abriu: não se fecha a lei por
       * baixo dela, senão o "confirmar" voltaria para uma lei já fechada */
      if (leiGravar() === "pendente") return;
    } else {
      try { leiReg("gravar", "alterações descartadas",
                   leiAtual && leiAtual.topico); } catch (e) {}
    }
  }
  leiSujo = false;
  /* sair da tela cheia ao fechar: reabrir a lei amputada de tudo, sem
   * ter pedido, parece defeito e nao recurso */
  if (leiCheia) leiCheiaTrocar(false);
  leiGavetaFechar();
  leiFlutLimpar();
  $("dlgLeiSeca").close();
  leiAtual = null;
  leiVoltarPara();
}


/* ---------------------------------------------------------------------
 * LIGAR OS BOTÕES
 * ------------------------------------------------------------------ */

function leiIniciar() {
  leiEnvolverFluxo();
  leiLogCarregar();
  leiFonteCarregar();
  leiColunaCarregar();
  leiJanelaCarregar();
  /* leiBotao no lugar de um onclick nu: qualquer falha vira linha de
   * registro com o nome do botão, em vez de morrer no console */
  const liga = (id, nome, fn) => leiBotao(id, nome, fn);

  /* (19.186.0) a faixa das leis alteradas virou selo (19.183.0): a escolha "ver todas" que ela guardava não serve mais */
  try { localStorage.removeItem("eac_lei_faixa_alvo_expandida"); } catch (e) {}
  liga("btnLeiModoLer", "ler", () => leiTrocarModo("ler"));
  /* (19.172.0) ler só o que cai / só onde erro */
  liga("btnLeiVerTudo", "ler a lei inteira", () => leiVerDefinir(""));
  liga("btnLeiVerCaem", "ler só os que caem", () => leiVerDefinir("caem"));
  liga("btnLeiVerErro", "ler só onde erro", () => leiVerDefinir("erro"));
  /* (19.189.0) os artigos importantes (★) e a IA que os sugere */
  liga("btnLeiVerImp", "ler só os importantes", () => leiVerDefinir("imp"));
  liga("btnLeiImpIA", "artigos importantes (IA)", () => { if (typeof liAbrir === "function") liAbrir(leiIdAtual, liEditalAtual()); });
  liga("btnLeiModoEditar", "editar", () => leiTrocarModo("editar"));
  liga("btnLeiModoRecitar", "recitar", () => leiTrocarModo("recitar"));
  liga("btnLeiSalvar", "gravar", () => leiGravar());
  liga("btnLeiIrFechar", "fechar o mapa da lei", () => $("dlgLeiIr").close());
  LEI_IR_FILTROS.forEach((f) => liga("btnLeiIrF_" + f, "mapa: " + f, () => { leiIrFiltro = f; leiIrPintar(); }));
  if ($("leiIrBusca")) {
    $("leiIrBusca").addEventListener("input", () => leiIrPintar());
    $("leiIrBusca").addEventListener("keydown", (ev) => {
      if (ev && ev.key === "Enter" && leiIrPrimeiro) { ev.preventDefault(); leiIrPrimeiro(); }
    });
  }
  liga("btnLeiMapaFechar", "fechar o mapa", () => $("dlgLeiMapa").close());
  liga("btnLeiMapaX", "fechar o mapa", () => $("dlgLeiMapa").close());
  /* "IR PARA…" ABRE O MAPA DA LEI, direto. A gaveta de exibição continua gaveta. */
  liga("btnLeiNavegar", "ir para (mapa da lei)", () => leiIrAbrir());
  liga("btnLeiExibir", "gaveta exibição", () => leiGaveta("leiGavExibir"));
  /* mexer na letra ou na janela pode deslocar o botão: o pop-over acompanha */
  if ($("leiGavExibir")) $("leiGavExibir").onclick = () => leiGavetaPosicionar();
  /* o botão flutuante do marcador acompanha a rolagem da leitura */
  if ($("leiLeitura")) $("leiLeitura").onscroll = () => { leiFlutAgendar(); leiLocAgendar(); if (typeof leiConsAgendar === "function") leiConsAgendar(); };
  liga("btnLeiLoc", "localizador (exibição)", () => leiLocDefinir(!leiLocLigado()));
  liga("btnLeiLocBarra", "localizador (barra da leitura)", () => leiLocDefinir(!leiLocLigado()));
  leiLocPintarBotao();
  /* (19.218.0) as glosas ao lado das referências: o mesmo ajuste da nota ao lado das citações no resumo */
  liga("btnLeiGlosas", "glosas das referências (exibição)", () => leiGlosasDefinir());
  leiGlosasPintarBotao();
  liga("btnLeiFilaMais", "menu das leis do tópico", () => leiGaveta("leiFila"));
  if (typeof leiConsIniciar === "function") leiConsIniciar();
  liga("btnLeiCheia", "tela cheia", () => leiCheiaTrocar());
  liga("btnLeiLog", "registro", () => leiLogAbrir());
  liga("btnLeiFechar", "fechar", () => leiFechar());
  liga("btnLeiLido", "li este material", () => leiRegistrarLeitura());
  liga("btnLeiMaior", "letra maior", () => leiFonteMudar(2));
  liga("btnLeiMenor", "letra menor", () => leiFonteMudar(-2));
  liga("btnLeiFonteReset", "letra padrão", () => leiFonteDefinir(15));
  /* clicar no número também volta ao padrão (como no resumo) */
  liga("leiFonteAtual", "letra padrão (número)", () => leiFonteDefinir(15));
  /* a barra da tela cheia */
  liga("btnLeiCheiaSair", "sair da tela cheia", () => leiCheiaTrocar(false));
  liga("btnLeiCheiaIr", "ir para (tela cheia)", () => leiIrAbrir());
  liga("btnLeiCheiaMenor", "letra menor (tela cheia)", () => leiFonteMudar(-2));
  liga("btnLeiCheiaMaior", "letra maior (tela cheia)", () => leiFonteMudar(2));
  liga("leiCheiaFonte", "letra padrão (tela cheia)", () => leiFonteDefinir(15));
  [["btnLeiColEstreita", "estreita"], ["btnLeiColMedia", "media"], ["btnLeiColLarga", "larga"]]
    .forEach(([id, c]) => liga(id, "coluna " + c, () => leiColunaDefinir(c)));
  /* uma vez só: leiIniciar pode rodar de novo, e ouvinte repetido contaria a tecla duas vezes */
  if ($("dlgLeiSeca") && $("dlgLeiSeca").addEventListener && !$("dlgLeiSeca")._eacCheiaOuvinte) {
    $("dlgLeiSeca")._eacCheiaOuvinte = true;
    /* ESC SAI DA TELA CHEIA ANTES de fechar a lei (sem a API de tela cheia, é o Esc que chega aqui) */
    $("dlgLeiSeca").addEventListener("cancel", (e) => {
      if (!leiCheia) return;
      if (e && e.preventDefault) e.preventDefault();
      leiCheiaTrocar(false);
    });
    /* na tela cheia, + e − mudam a letra; nunca enquanto se digita (o "testar" tem campo de resposta) */
    $("dlgLeiSeca").addEventListener("keydown", (e) => {
      if (!e || e.ctrlKey || e.metaKey || e.altKey) return;
      const alvo = e.target || {};
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName || "") || alvo.isContentEditable) return;
      /* (19.183.0) F liga e desliga a tela cheia (o ⛶ do canto faz o mesmo) */
      if (e.key === "f" || e.key === "F") { leiCheiaTrocar(); if (e.preventDefault) e.preventDefault(); return; }
      if (!leiCheia) return;
      if (e.key === "+" || e.key === "=") { leiFonteMudar(2); if (e.preventDefault) e.preventDefault(); }
      else if (e.key === "-" || e.key === "_") { leiFonteMudar(-2); if (e.preventDefault) e.preventDefault(); }
    });
  }
  liga("btnLeiJanelaMais", "janela maior", () => leiJanelaMudar(1));
  liga("btnLeiJanelaMenos", "janela menor", () => leiJanelaMudar(-1));

  liga("btnLeiLogHoje", "filtro de hoje", () => {
    leiLogSoHoje = !leiLogSoHoje; leiLogPintar();
  });
  liga("btnLeiLogErros", "filtro de erros", () => {
    leiLogSoErros = !leiLogSoErros; leiLogPintar();
  });
  liga("btnLeiLogCopiar", "copiar registro", () => {
    try { navigator.clipboard.writeText($("leiLogTexto").value); } catch (e) {}
    const b = $("btnLeiLogCopiar");
    const r = b.textContent;
    b.textContent = t("copied");
    setTimeout(() => { b.textContent = r; }, 1800);
  });
  /* copiar SÓ o que interessa a um erro de vinculação: as leis, o que o app lê nelas e a que tópicos estão ligadas */
  const copiaVinc = (idBtn, comTexto) => {
    let txt = "";
    try { txt = leiRelatorioVinculos({ comTexto }); } catch (e) { txt = "erro ao montar o relatório: " + (e && e.message); }
    if ($("leiLogTexto")) $("leiLogTexto").value = txt;
    try { navigator.clipboard.writeText(txt); } catch (e) {}
    const b = $(idBtn), r = b.textContent;
    b.textContent = t("copied");
    setTimeout(() => { b.textContent = r; }, 1800);
  };
  liga("btnLeiConsultaFechar", "fechar a consulta", () => $("dlgLeiConsulta").close());
  if ($("leiLeitura")) {
    $("leiLeitura").addEventListener("click", (ev) => leiLacunaClique(ev));
    $("leiLeitura").addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { if (leiLacunaClique(ev)) ev.preventDefault(); } });
  }
  liga("btnLeiLogIdent", "corrigir identificação das leis", () => leiIdentidadeTela());
  liga("btnLeiLogIdentDesfazer", "desfazer a correção da identificação", () => leiIdentidadeDesfazerTela());
  liga("btnLeiLogVinc", "copiar leis e vínculos", () => copiaVinc("btnLeiLogVinc", false));
  liga("btnLeiLogVincTexto", "copiar leis e vínculos com o texto", () => copiaVinc("btnLeiLogVincTexto", true));
  /* o caminho para ENVIAR: o relatório completo (com período, erros e
   * o texto pronto para copiar/baixar/compartilhar), já em "Leis e vínculos" */
  liga("btnLeiLogEnviar", "enviar relatório", () => {
    if (typeof abrirDiagnostico === "function") abrirDiagnostico({ assunto: "leis" });
  });
  liga("btnLeiLogLimpar", "apagar registro", async () => {
    if (!(await uiConfirm(t("lei_log_limpar_conf", { n: leiLog.length })))) return;
    leiLog = [];
    try { localStorage.setItem(LEI_LOG_CHAVE, "[]"); } catch (e) {}
    leiLogPintar();
  });
  liga("btnLeiLogFechar", "fechar registro", () => $("dlgLeiLog").close());

  liga("btnLeiArtSalvar", "gravar artigo", () => leiEdSalvar(false));
  liga("btnLeiArtApagar", "apagar artigo", () => leiEdApagar());
  liga("btnLeiArtFechar", "fechar artigo", () => {
    /* fechar com alteração pendente não pode jogar fora em silêncio: a
     * pessoa acabou de digitar a nova redação de um artigo */
    if (leiEdSujo()) leiEdSalvar(true);
    $("dlgLeiArt").close();
    leiTrocarModo("ler");
  });

  liga("btnLeiProcSalvar", "guardar procedência", () => leiProcSalvar());
  liga("btnLeiProcChamIncluir", "incluir nome da lei", () => leiProcChamIncluir());
  if ($("leiProcApelido")) $("leiProcApelido").addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === ",") { e.preventDefault(); leiProcChamIncluir(); }
  });
  liga("btnLeiProcFechar", "fechar a procedência", () => $("dlgLeiProc").close());

  liga("btnLeiUpdComparar", "comparar versão nova", () => leiAtualizarComparar());
  liga("btnLeiDupConfirmar", "confirmar artigos repetidos", () => leiDupConfirmar());
  liga("btnLeiDupCancelar", "voltar da conferência de repetidos", () => leiDupCancelar());
  liga("btnLeiDupX", "fechar conferência de repetidos", () => leiDupCancelar());
  liga("btnLeiDupSugestoes", "voltar às sugestões", () => { leiDupSugestoes(); leiDupPintar(); });
  liga("btnLeiPreConfirmar", "confirmar a revisão da colagem", () => leiPreConfirmar());
  /* uma vez só por campo: dois ouvintes colariam o texto duas vezes */
  liga("btnLeiArquivo", "abrir arquivo (.docx ou .htm)", () => { if ($("leiArquivoHtml")) $("leiArquivoHtml").click(); });
  leiSepLigar();
  leiAltFilaLigar();
  /* (v18.73.0) a cobertura desta lei por cartões, artigo a artigo */
  if ($("btnLeiCobertura")) $("btnLeiCobertura").onclick = () => {
    if (!leiIdAtual || typeof covAbrirLei !== "function") { toastMsg(t("cov_lei_nenhuma"), 4000); return; }
    try { if ($("dlgLeiIr") && $("dlgLeiIr").open) $("dlgLeiIr").close(); } catch (e) {}
    covAbrirLei(leiIdAtual);
  };
  /* (v18.66.0) o registro da inclusão: um botão em cada tela do fluxo */
  [["btnLeiFxReg", "a lei (colar o texto)"], ["btnLeiSepFx", "separar artigos"], ["btnLeiPreFx", "revisar a colagem"], ["btnLeiDupFx", "artigos repetidos"],
    ["btnLeiUpdFx1", "atualizar a lei"], ["btnLeiUpdFx", "atualizar a lei — comparação"]].forEach(([id, tela]) => {
    if ($(id)) $(id).onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); leiFluxoAbrir(tela); };
  });
  if ($("leiFxSel")) $("leiFxSel").onchange = () => { leiFluxoVer = $("leiFxSel").value; leiFluxoPintar(); };
  if ($("btnLeiFxCopiar")) $("btnLeiFxCopiar").onclick = () => leiFluxoCopiar(false);
  if ($("btnLeiFxCopiarResumo")) $("btnLeiFxCopiarResumo").onclick = () => leiFluxoCopiar(true);
  ["btnLeiFxFechar", "btnLeiFxX"].forEach((id) => { if ($(id)) $(id).onclick = () => { if ($("dlgLeiFluxoReg")) $("dlgLeiFluxoReg").close(); }; });
  /* (v18.63.0) a dica curta: a lei está em PDF? */
  ["btnLeiArqDica", "btnLeiUpdArqDica"].forEach((id) => {
    if ($(id)) $(id).onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); dicaMostrar($(id), t(id === "btnLeiUpdArqDica" ? "lei_arq_dica_txt_upd" : "lei_arq_dica_txt")); };
  });
  liga("btnLeiUpdArquivo", "abrir arquivo (.docx ou .htm) (atualização)", () => { if ($("leiUpdArquivoHtml")) $("leiUpdArquivoHtml").click(); });
  [["leiArquivoHtml", "leiTexto"], ["leiUpdArquivoHtml", "leiUpdTexto"]].forEach(([inp, alvo]) => {
    const el = $(inp);
    if (el && el.addEventListener && !el._arquivoLigado) {
      el._arquivoLigado = true;
      el.addEventListener("change", () => {
        const f = el.files && el.files[0];
        if (f) leiArquivoHtmlLido(f, alvo).then(() => { try { el.value = ""; } catch (e) {} });
      });
    }
  });
  ["leiTexto", "leiUpdTexto"].forEach((id) => {
    const ta = $(id);
    if (ta && ta.addEventListener && !ta._colarTachado) { ta._colarTachado = true; ta.addEventListener("paste", leiColarComTachado); }
  });
  liga("btnLeiPreVoltar", "voltar da revisão da colagem", () => leiPreCancelar());
  liga("btnLeiPreX", "fechar a revisão da colagem", () => leiPreCancelar());
  liga("btnLeiPreOriginal", "usar o texto original", () => leiPreOriginal());
  liga("btnLeiCobConfirmar", "continuar depois da conferência", () => leiCobConfirmar());
  liga("btnLeiCobVoltar", "voltar da conferência da versão nova", () => leiCobCancelar());
  liga("btnLeiCobX", "fechar a conferência da versão nova", () => leiCobCancelar());
  liga("btnMatLeis", "abrir a biblioteca de leis", () => leiBibAbrir());
  if ($("leiUpdModoAlt")) {
    const mostrar = () => {
      $("leiUpdGuardarAltCx").hidden = !$("leiUpdModoAlt").checked;
      /* o lado a lado não vale para a lei que altera: a caixa some nesse modo */
      if ($("leiUpdLadoAutoCx")) $("leiUpdLadoAutoCx").hidden = $("leiUpdModoAlt").checked;
    };
    $("leiUpdModoAlt").onchange = mostrar;
    $("leiUpdModoCompleta").onchange = mostrar;
  }
  liga("btnQsVincX", "fechar vínculos de lei", () => $("dlgQsVinc").close());
  liga("btnQsVincFechar", "fechar vínculos de lei", () => $("dlgQsVinc").close());
  liga("btnQsVincEscX", "fechar escolha de lei", () => $("dlgQsVincEsc").close());
  liga("btnQsVincEscCancelar", "cancelar escolha de lei", () => $("dlgQsVincEsc").close());
  liga("btnQsVincEscOk", "gravar vínculo de lei", () => qsVincSalvar());
  /* a janela de vincular repinta a prévia a cada mudança de lei, destino ou "guardar" */
  if ($("qsVincLei")) $("qsVincLei").onchange = () => { try { if (qsVincCtx) qsVincCtx.leiManual = $("qsVincLei").value; qsVincPintarEsc(); } catch (e) {} };
  if ($("qsVincArts")) $("qsVincArts").oninput = () => { try { qsVincPintarEsc(); } catch (e) {} };
  /* (19.49.0) a busca de lei filtra o select e repinta a prévia (a escolha pode ter mudado: uma lei só no filtro) */
  /* (19.49.0) a lei ainda não está na biblioteca: incluir por aqui e voltar ao vínculo com ela escolhida */
  if ($("btnQsVincNovaLei")) $("btnQsVincNovaLei").onclick = () => { try { qsVincNovaLei(); } catch (e) {} };
  if ($("qsVincLeiBusca")) $("qsVincLeiBusca").oninput = () => {
    try { qsVincLeiBusca = $("qsVincLeiBusca").value || ""; qsVincPintarLeis(); qsVincPintarEsc(); } catch (e) {}
  };
  if ($("qsVincPerm")) $("qsVincPerm").onchange = () => { try { qsVincPintarEsc(); } catch (e) {} };
  liga("btnLeiRelDup", "relatório: artigos repetidos", () => leiRelatorioCopiar("artigos repetidos"));
  liga("btnLeiRelMapa", "relatório: mapa e conferência", () => leiRelatorioCopiar("mapa e conferência"));
  liga("btnLeiRel24Mapa", "relatório: últimas 24 horas", () => leiRelatorio24hCopiar());
  liga("btnLeiRel24Log", "relatório: últimas 24 horas", () => leiRelatorio24hCopiar());
  liga("btnLeiRelPre", "relatório: revisar a colagem", () => leiRelatorioCopiar("revisar a colagem"));
  liga("btnLeiRelCob", "relatório: conferir a versão nova", () => leiRelatorioCopiar("conferir a versão nova"));
  liga("btnLeiRelLado", "relatório: conferir lado a lado", () => leiRelatorioCopiar("conferir lado a lado"));
  liga("btnLeiRelUpd", "relatório: atualizar a lei", () => leiRelatorioCopiar("atualizar a lei"));
  liga("btnLeiRelUpd1", "relatório: atualizar a lei", () => leiRelatorioCopiar("atualizar a lei"));
  liga("btnLeiUpdLado2", "ver lado a lado (passo 2)", () => leiLadoDoAtualizar());
  liga("btnLeiLadoAnt", "diferença anterior", () => leiLadoIr(-1));
  liga("btnLeiLadoProx", "próxima diferença", () => leiLadoIr(1));
  liga("btnLeiLadoFechar", "fechar lado a lado", () => $("dlgLeiLado").close());
  liga("btnLeiLadoProsseguir", "lado a lado: prosseguir", () => leiLadoProsseguir());
  liga("btnLeiLadoRestaurar", "lado a lado: restaurar o padrão", () => leiLadoRestaurar());
  liga("btnLeiLadoX", "fechar lado a lado (x)", () => $("dlgLeiLado").close());
  if ($("leiLadoSoMudou")) $("leiLadoSoMudou").onchange = () => leiLadoPintar();
  liga("btnLeiRelJa", "relatório: lei já existente", () => leiRelatorioCopiar("lei já existente"));
  liga("btnLeiBibX", "fechar a biblioteca de leis", () => $("dlgLeiBib").close());
  liga("btnLeiBibCheia", "biblioteca de leis: tela cheia", () => leiBibCheiaTrocar(undefined, true));
  liga("btnLeiBibDup", "biblioteca: leis que parecem a mesma", () => leiMesAbrir());
  if ($("leiBibBusca")) $("leiBibBusca").oninput = () => { leiBibTexto = $("leiBibBusca").value; leiBibPintar({ reusar: true }); };
  liga("btnLeiTopX", "fechar ligar a tópico", () => $("dlgLeiTopico").close());
  liga("btnLeiTopFechar", "fechar ligar a tópico", () => $("dlgLeiTopico").close());
  if ($("leiTopBusca")) $("leiTopBusca").oninput = () => { if (leiTopCtx) { leiTopCtx.busca = $("leiTopBusca").value; leiTopicoPintar(); } };
  liga("btnLeiJaConfirmar", "confirmar lei já existente", () => leiJaConfirmar());
  liga("btnLeiJaVoltar", "voltar da lei já existente", () => leiJaCancelar());
  liga("btnLeiJaX", "fechar lei já existente", () => leiJaCancelar());
  liga("btnLeiMesConfirmar", "mesclar leis", () => leiMesConfirmar());
  liga("btnLeiMesDistintas", "leis diferentes", () => leiMesDistintas());
  liga("btnLeiMesFechar", "fechar mesclagem", () => leiMesFechar());
  liga("btnLeiMesX", "fechar mesclagem", () => leiMesFechar());
  liga("btnLeiUpdFechar1", "fechar atualização", () => $("dlgLeiAtualizar").close());
  liga("btnLeiUpdFechar2", "fechar atualização", () => $("dlgLeiAtualizar").close());
  liga("btnLeiUpdAnterior", "artigo anterior da comparação", () => leiUpdMover(-1));
  liga("btnLeiUpdProximo", "próximo artigo da comparação", () => leiUpdMover(1));
  liga("btnLeiUpdProxAt", "ir à próxima alteração com atenção", () => leiUpdPularPara("atencao"));
  liga("btnLeiUpdProxPend", "ir à próxima alteração sem decisão", () => leiUpdPularPara("pend"));
  /* (19.36.0) o botão faz o mesmo que a tecla A: aceita e já vai ao próximo sem decisão */
  liga("btnLeiUpdAceitar", "aceitar alteração", () => {
    const eraAceito = leiUpdComparo && leiUpdComparo[leiUpdIdx] && leiUpdComparo[leiUpdIdx].aceito;
    leiUpdAceitar();
    if (!eraAceito && leiUpdComparo && leiUpdComparo.some((x) => !x.aceito && !x.recusado)) leiUpdPularPara("pend");
  });
  liga("btnLeiUpdPular", "pular alteração", () => leiUpdPular());
  /* FINALIZAR pede confirmação com as três contagens — "só os aceitos entram"
   * tem que ser explícito antes de gravar, não um segredo de implementação. */
  liga("btnLeiUpdFinalizar", "finalizar atualização", async () => {
    if (!leiUpdComparo) return;
    const a = leiUpdComparo.filter((x) => x.aceito).length;
    if (!a) { uiAlert(t("lei_upd_nenhum_aceito")); return; }
    const r = leiUpdComparo.filter((x) => x.recusado).length;
    const p = leiUpdComparo.length - a - r;
    if (!(await uiConfirm(t("lei_upd_conf", { a, r, p })))) return;
    leiAtualizarAplicar();
  });
  liga("btnLeiUpdPrevia", "ver como vai ficar a lei com o aceito", () => leiUpdPreviaAbrir());
  liga("btnLeiUpdPrevAnt", "alteração anterior da prévia", () => leiUpdPreviaNav(-1));
  liga("btnLeiUpdPrevProx", "próxima alteração da prévia", () => leiUpdPreviaNav(1));
  liga("btnLeiUpdPreviaX", "fechar prévia", () => { if ($("dlgLeiUpdPrevia")) $("dlgLeiUpdPrevia").close(); });
  liga("btnLeiUpdPreviaSair", "voltar aos itens", () => { if ($("dlgLeiUpdPrevia")) $("dlgLeiUpdPrevia").close(); });
  liga("btnLeiUpdCheia", "tela cheia na atualização", () => leiUpdCheiaTrocar(undefined, true));
  liga("btnLeiUpdDispensarJa", "dispensar de uma vez os itens já aplicados", () => leiUpdDispensarJaAplicadas());
  /* fechar a janela por qualquer caminho (botões, fila, ESC) sai da tela cheia junto */
  if ($("dlgLeiAtualizar")) $("dlgLeiAtualizar").addEventListener("close", () => {
    $("dlgLeiAtualizar").classList.remove("lei-upd-cheia");
    if (typeof telaCheiaSair === "function") telaCheiaSair("lei-upd");
  });
  /* setas do teclado navegam pelos itens enquanto a comparação está aberta
   * (a prévia aberta tem prioridade e não navega os itens por baixo) */
  if (typeof document !== "undefined" && document.addEventListener) document.addEventListener("keydown", (ev) => {
    const dg = $("dlgLeiAtualizar");
    if (!dg || !dg.open || $("leiUpdPasso2").hidden) return;
    if ($("dlgLeiUpdPrevia") && $("dlgLeiUpdPrevia").open) return;
    if ($("dlgLeiUpdIA") && $("dlgLeiUpdIA").open) return;
    /* (19.29.1) dentro de uma caixa de texto a seta move o CURSOR: antes ela
     * trocava de item e levava junto a resposta da IA que estava sendo colada */
    if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    const alvo = ev.target || {};
    if (/^(INPUT|TEXTAREA|SELECT)$/i.test(alvo.tagName || "") || alvo.isContentEditable) return;
    if (ev.key === "ArrowRight") { leiUpdMover(1); ev.preventDefault(); }
    else if (ev.key === "ArrowLeft") { leiUpdMover(-1); ev.preventDefault(); }
    /* (19.35.0) decidir sem o mouse: A aceita, R recusa, J vai ao próximo sem decisão */
    else if (/^a$/i.test(ev.key)) { leiUpdAceitar(); leiUpdPularPara("pend"); ev.preventDefault(); }
    else if (/^r$/i.test(ev.key)) { leiUpdPular(); ev.preventDefault(); }
    else if (/^j$/i.test(ev.key)) { leiUpdPularPara("pend"); ev.preventDefault(); }
  });
  liga("btnLeiUpdAceitarSeguros", "aceitar de uma vez os itens sem risco", () => leiUpdAceitarSeguros());
  liga("btnLeiUpdIA", "pedir parecer da IA para as pendentes", () => leiUpdIA());
  liga("btnLeiUpdIAAplicar", "aplicar o parecer da IA nas decisões", () => leiUpdIAAplicar());
  const iaFechar = () => { const d = $("dlgLeiUpdIA"); if (d && d.open) { try { d.close(); } catch (e) { d.open = false; } } };
  liga("btnLeiUpdIAX", "fechar o parecer da IA", iaFechar);
  liga("btnLeiUpdIAFechar", "fechar o parecer da IA", iaFechar);
  liga("btnLeiUpdIAColar", "colar a resposta da IA", async () => {
    try {
      const txt = await navigator.clipboard.readText();
      if (txt) { $("leiUpdExplica").value = txt; leiUpdIAContar(); }
    } catch (e) { try { $("leiUpdExplica").focus(); } catch (x) {} toastMsg(t("lei_upd_ia_colar_falhou"), 3500); }
  });
  if ($("leiUpdExplica")) $("leiUpdExplica").addEventListener("input", () => leiUpdIAContar());
  liga("btnLeiUpdIACopiar", "copiar prompt de apoio", () => {
    try { navigator.clipboard.writeText($("leiUpdPrompt").value); } catch (e) {}
    const b = $("btnLeiUpdIACopiar");
    const r = b.textContent;
    b.textContent = t("copied");
    setTimeout(() => { b.textContent = r; }, 1800);
  });

  liga("btnLeiNotaSugerir", "sugerir nota do artigo", () => leiNotaSugerir());
  liga("btnLeiNotaCopiar", "copiar sugestão de nota", () => leiNotaCopiarPrompt());
  liga("btnLeiNotaSalvar", "guardar nota do artigo", () => leiNotaSalvar());
  liga("btnLeiNotaFechar", "fechar a nota do artigo", () => $("dlgLeiNota").close());
  liga("btnLeiCitaPreviewAbrir", "abrir a lei inteira da citação",
    () => leiCitacaoPreviewAbrirLeiInteira());
  liga("btnLeiCitaPreviewFechar", "fechar o preview da citação",
    () => $("dlgLeiCitaPreview").close());
  liga("btnLeiCitaNotaEditar", "escrever a nota do artigo pela citação", () => leiCitaNotaEditar());
  liga("btnLeiCitaDesligar", "desligar o link de lei", () => leiCitaDesligar());
  liga("btnLeiCitaOutro", "ligar a citação a outra lei/artigo", () => leiCitaOutro());
  liga("btnLeiCitaNotaGuardar", "guardar a nota do artigo pela citação", () => leiCitaNotaGuardar());
  liga("btnLeiCitaNotaSugerir", "sugerir a nota do artigo com IA", () => leiCitaNotaSugerir());
  liga("btnLeiCitaNotaCancelar", "cancelar a nota do artigo", () => leiCitaNotaPintar());
  /* (19.148.0) a barra da prévia: vizinhos, voltar, nota e letra */
  liga("btnLeiCitaAnt", "prévia: artigo anterior", () => leiCitaVizinho(-1));
  liga("btnLeiCitaProx", "prévia: artigo seguinte", () => leiCitaVizinho(1));
  liga("btnLeiCitaVoltar", "prévia: voltar", () => leiCitaVoltar());
  liga("btnLeiCitaNotaNova", "escrever a nota do artigo pela citação", () => leiCitaNotaEditar());
  liga("btnLeiCitaMenor", "prévia: letra menor", () => leiCitaFonteMudar(-1));
  liga("btnLeiCitaMaior", "prévia: letra maior", () => leiCitaFonteMudar(1));
  if ($("leiCitaPreviewTrecho")) $("leiCitaPreviewTrecho").onclick = () => leiCitaTrechoTrocar();
  liga("btnLeiVincFechar", "fechar o vínculo", () => $("dlgLeiVincular").close());
  /* (v18.47.0) a bolha da seleção do leitor e a lei nova pela biblioteca */
  liga("btnLeiBolhaVinc", "ligar trecho à lei (leitor)", () => leiBolhaVincular());
  liga("btnLeiBibNova", "nova lei pela biblioteca", () => leiBibNova());
  /* o toque no botão não pode desfazer a seleção antes do clique (o mesmo cuidado da bolha do resumo) */
  if ($("btnLeiBolhaVinc") && $("btnLeiBolhaVinc").addEventListener) $("btnLeiBolhaVinc").addEventListener("mousedown", (ev) => ev.preventDefault());
  try { document.addEventListener("selectionchange", () => { try { leiBolhaAtualizar(); } catch (e) {} }); } catch (e) {}
  liga("btnLeiClozeFechar", "fechar a lacuna", () => $("dlgLeiCloze").close());
  liga("btnLeiClozeConferir", "conferir a lacuna", () => leiClozeConferir());
  liga("btnLeiClozeAplicar", "aplicar a lacuna", () => leiClozeAplicar());
  liga("btnLeiClozeCopiar", "copiar o prompt da lacuna", () => {
    try { navigator.clipboard.writeText($("leiClozePrompt").value); } catch (e) {}
    const b = $("btnLeiClozeCopiar");
    const r = b.textContent;
    b.textContent = t("copied");
    setTimeout(() => { b.textContent = r; }, 1800);
  });

  /* as seis marcas, as MESMAS do resumo */
  [["btnLeiMarcaDest", "destaque"], ["btnLeiMarcaImp", "importante"],
   ["btnLeiMarcaDuv", "duvida"], ["btnLeiMarcaProva", "prova"],
   ["btnLeiMarcaPeg", "pegadinha"]].forEach(([id, tipo]) => {
    liga(id, "marca " + tipo, () => matMarcarSelecao(tipo, "lei"));
  });
  /* a sétima é diferente: marca E já abre a caixa de anotação, em vez de
   * só pintar (ver leiNotaTrechoMarcar) */
  liga("btnLeiMarcaNota", "marcar nota", () => leiNotaTrechoMarcar());

  if ($("leiTexto")) {
    $("leiTexto").addEventListener("input", () => { leiSujo = true; });
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    leiAbrir, leiGravar, leiTem, leiFechar, leiRegistrarLeitura, leiIniciar,
    leiAbrirNoArtigo, leiIrAbrir, leiNovaAbrir,
    leiTrocarModo, leiModoAtual, leiPintar, leiIrArtigo, leiTrocarPara,
    leiVincularAbrir, leiProcAbrir, leiProcSalvar, leiCamposDoNome, leiClozeAbrir,
    leiClozeConferir, leiClozeAplicar, leiRanking, leiIrPintar, leiIrIr,
    leiTextoDoTopico, leiAplicarNoTopico, leiEtiquetaDe, leiDoTopicoAtual,
    leiReg, leiLogTexto, leiLogAbrir, leiLogPintar, leiLogFiltrado,
    leiCheiaTrocar, leiFonteMudar, LEI_LOG_CHAVE, leiGrifoGravar, leiFilaMenuRotulo,
    leiGaveta, leiMarcadorMudar, leiArtigoDoTopo, leiFlutAtualizar, leiRetomar, leiContinuarLei,
    leiEdAbrir, leiEdSalvar, leiEdApagar, leiEdTrocar, leiEdSujo, leiEmCamada,
    leiFonteDefinir, leiFontePintar, leiFonteCarregar, leiJanelaMudar, leiJanelaAplicar, LEI_JANELAS,
    leiColunaDefinir, LEI_COLUNAS, leiColunaAtual: () => leiColuna, leiFonteAtualPx: () => leiFonte, leiCheiaAtual: () => leiCheia,
    leiJanelaAtual: () => leiJanela,
    leiDisciplinasDe,
    leiAtualizarAbrir, leiAtualizarComparar, leiUpdMostrar, leiUpdMover,
    leiUpdAceitar, leiUpdPular, leiUpdIA, leiAtualizarAplicar,
    leiUpdComparoAtual: () => leiUpdComparo,
    leiUpdIdxAtual: () => leiUpdIdx,
    leiPintarEdicaoLivre,
    leiNotaAbrir, leiNotaTrechoAbrir, leiNotaTrechoMarcar,
    leiNotaSugerir, leiNotaCopiarPrompt, leiNotaSalvar,
    leiLigarCitacoesEm, leiCitarNoTexto, leiCitacaoBotao,
    leiCitacaoPreviewAbrir, leiCitacaoPreviewAbrirLeiInteira,
    leiCitaPreviewAlvoAtual: () => leiCitaPreviewAlvo,
  };
}
