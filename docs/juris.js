/* =====================================================================
 * JURISPRUDÊNCIA
 *
 * O quarto material de um tópico, ao lado do resumo, dos cartões, das
 * questões e da lei seca. Guarda o que os tribunais decidiram — e o que
 * se decora de uma decisão não é a decisão inteira: é a TESE, aquela
 * frase que a banca transcreve na assertiva.
 *
 * POR QUE NÃO É UMA LEI COM OUTRO NOME.
 *
 * A lei seca é um texto ARTICULADO e estável: dividida em artigos, lida
 * em ordem, e o marcador é "parei no art. 35". Um julgado não tem
 * artigos, não se lê em ordem, e o que importa dele cabe em três linhas.
 * Guardá-lo como lei obrigaria a inventar artigos onde não há, e o
 * leitor de lei — que existe para percorrer capítulos — mostraria uma
 * ementa como se fosse um código.
 *
 * E também não é uma questão: questão tem gabarito e se responde. Uma
 * tese se lê, se reconhece na prova e se revisa. São três verbos
 * diferentes, e o app já erra pouco justamente por não misturá-los.
 *
 * O QUE ELE FAZ DE DIFERENTE: colar uma ementa crua e sair com os
 * campos preenchidos. Quem estuda copia do sítio do tribunal um bloco
 * com "RE 574706 / PR - PARANÁ, Relator(a): Min. CÁRMEN LÚCIA,
 * Julgamento: 15/03/2017" e não deveria ter de redigitar nada disso.
 * ===================================================================== */

const JUR_CHAVE = "eac_juris";

/* Os tribunais que aparecem em edital de concurso. A lista é fechada de
 * propósito: reconhecer uma sigla qualquer de três letras encheria o
 * campo com lixo tirado do meio da ementa. */
const JUR_TRIBUNAIS = ["STF", "STJ", "TST", "TSE", "STM", "TCU", "TNU",
  "TRF1", "TRF2", "TRF3", "TRF4", "TRF5", "TRF6", "CARF"];

/* DE QUAL TRIBUNAL É CADA CLASSE.
 *
 * "RE 574706" já diz que é do Supremo, e a página do tribunal nem
 * sempre repete a sigla no bloco que se copia — ela está no cabeçalho
 * do site, que fica de fora da seleção. Deduzir daqui poupa uma
 * digitação em quase todo julgado colado.
 *
 * É DEDUÇÃO, e por isso só vale quando a sigla não aparece no texto: o
 * que está escrito manda sempre. E só entram as classes que pertencem a
 * um tribunal só — "MS" e "HC" existem em todos, e chutar ali seria
 * inventar procedência. */
const JUR_CASA = {
  "RE": "STF", "ARE": "STF", "ADI": "STF", "ADC": "STF",
  "ADPF": "STF", "ADO": "STF", "Súmula Vinculante": "STF",
  "REsp": "STJ", "AREsp": "STJ", "EREsp": "STJ",
  "AgRg no REsp": "STJ", "AgRg no AREsp": "STJ",
  "AgInt no REsp": "STJ", "EDcl no REsp": "STJ",
  "RR": "TST", "AIRR": "TST", "E-RR": "TST",
};

/* As classes processuais que a banca cita pelo nome. Ordem importa: as
 * compostas antes das simples, senão "AgRg no REsp" vira "REsp" e o
 * agravo se perde. */
const JUR_CLASSES = [
  "Súmula Vinculante", "Súmula", "Tema", "Repercussão Geral",
  "AgRg no REsp", "AgRg no AREsp", "AgInt no REsp", "EDcl no REsp",
  "AgRg", "AgInt", "EDcl", "EREsp", "AREsp", "REsp", "RE", "ARE",
  "ADI", "ADC", "ADPF", "ADO", "RMS", "MS", "HC", "RHC", "MI", "Rcl",
  "IRDR", "IAC", "RR", "AIRR", "E-RR",
];

/* (v18.44.0, JM6) depois de migrar para o IndexedDB (idb-juris.js) a leitura vem do cache — que é o TEXTO JSON, então
 * cada leitura continua devolvendo um objeto novo, como quando vinha do localStorage */
function jurLerTudo() {
  try {
    const bruto = (typeof _jurCache === "string" && _jurCache) ? _jurCache : localStorage.getItem(JUR_CHAVE);
    const o = JSON.parse(bruto || "{}");
    return (o && typeof o === "object" && !Array.isArray(o)) ? o : {};
  } catch (e) { return {}; }
}

function jurGravarTudo(tudo) {
  /* (v19.19.0) os julgados ainda estão chegando do IndexedDB: gravar agora trocaria todos pelos da memória */
  if (typeof idbGuardaPodeGravar === "function" && !idbGuardaPodeGravar("juris")) return false;
  jurEsquecerChaves();
  try {
    const s = JSON.stringify(tudo || {});
    /* já migrou: a memória muda na hora (quem ler em seguida vê) e o IndexedDB grava em segundo plano */
    if (typeof _jurCache === "string" && _jurCache) {
      _jurCache = s;
      _jurGravando = jurIdbGravarTudo(JSON.parse(s)).catch((e) => {
        idbGuardaRecusou("juris", e);
        try { uiAlert(t("jur_sem_espaco")); } catch (e2) {}
      });
      return true;
    }
    if (typeof guardar === "function") return guardar(JUR_CHAVE, s) !== false;
    localStorage.setItem(JUR_CHAVE, s);
    return true;
  } catch (e) { return false; }
}
/* começa a migração em segundo plano assim que JUR_CHAVE existe — não trava nada (no Node não há indexedDB: não faz nada) */
if (typeof jurIdbMigrar === "function") jurIdbMigrar();

/* ------------------------------------------------------------------
 * QUAIS TÓPICOS TÊM JULGADO — UMA VEZ, NÃO UMA VEZ POR LINHA
 *
 * A estante de material pergunta "este tópico tem julgado?" para cada
 * linha da lista, e mais uma vez por tipo ao contar os filtros. Com
 * jurTem() isso seria um localStorage.getItem + JSON.parse por
 * pergunta: com 300 materiais e 4 tipos, mais de mil leituras da
 * gaveta inteira para desenhar uma tela.
 *
 * O cache é apagado por jurGravarTudo — ou seja, por TODA escrita, que
 * é o único jeito de o conjunto mudar. Cache que se invalida sozinho no
 * único ponto de escrita não tem como ficar velho; cache invalidado à
 * mão em cinco chamadores é onde nasce a lista que não atualiza.
 * ------------------------------------------------------------------ */
let jurChavesCache = null;
function jurEsquecerChaves() { jurChavesCache = null; }
function jurChavesComJulgado() {
  if (jurChavesCache) return jurChavesCache;
  const s = new Set();
  jurLista().forEach((j) => (j.topicos || []).forEach((c) => {
    const k = jurChaveComparavel(c);
    if (k) s.add(k);
  }));
  jurChavesCache = s;
  return s;
}

function jurLista() {
  const tudo = jurLerTudo();
  return Object.keys(tudo).map((k) => tudo[k])
    .sort((a, b) => String(b.tocado || "").localeCompare(String(a.tocado || "")));
}

/* A MESMA COMPARAÇÃO DE CHAVE DA LEI SECA.
 * Um acento de diferença entre o que o edital escreveu e o que ficou
 * gravado abriria duas gavetas para o mesmo tópico. */
function jurChaveComparavel(c) {
  return String(c || "").toLowerCase().normalize("NFD")
    .replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
}

function jurDoTopico(chave) {
  const alvo = jurChaveComparavel(chave);
  if (!alvo) return [];
  return jurLista().filter((j) =>
    (j.topicos || []).some((c) => jurChaveComparavel(c) === alvo));
}

function jurContarDoTopico(chave) { return jurDoTopico(chave).length; }

/* =====================================================================
 * Q3 — O RAMO DE UM JULGADO, POR TÓPICO
 *
 * Um julgado pode estar em vários tópicos (j.topicos), então o ramo é guardado por tópico: j.ramos = { chave comparável:
 * { id, nome } }. id "" = o ramo foi apagado (o nome fica, para dizer de onde veio). Ligar/desligar não mexe na data do
 * julgado ("tocado"): a lista não muda de ordem só porque se escolheu um ramo.
 * ===================================================================== */
function jurRamoDe(j, chave) {
  const r = j && j.ramos ? j.ramos[jurChaveComparavel(chave)] : null;
  return r && r.id ? r : null;
}
function jurGravarRamos(id, fn) {
  const tudo = jurLerTudo();
  const j = tudo[String(id)];
  if (!j) return false;
  j.ramos = Object.assign({}, j.ramos || {});
  fn(j);
  if (!Object.keys(j.ramos).length) delete j.ramos;
  return jurGravarTudo(tudo);
}
/* liga (ramoId) ou desliga ("") o julgado de um ramo NESTE tópico; devolve o recibo { id, alvo, antes } */
function jurLigarRamo(id, chave, ramoId, ramoNome) {
  const alvo = jurChaveComparavel(chave);
  let recibo = null;
  const ok = jurGravarRamos(id, (j) => {
    recibo = { id: String(id), alvo, antes: j.ramos[alvo] ? Object.assign({}, j.ramos[alvo]) : null };
    if (ramoId) j.ramos[alvo] = { id: String(ramoId), nome: String(ramoNome || "") };
    else delete j.ramos[alvo];
  });
  return ok ? recibo : null;
}
/* volta o que jurLigarRamo / jurMigrarRamos fizeram */
function jurDesfazerRamo(recibos) {
  let n = 0;
  (recibos || []).filter(Boolean).forEach((r) => {
    if (jurGravarRamos(r.id, (j) => { if (r.antes) j.ramos[r.alvo] = Object.assign({}, r.antes); else delete j.ramos[r.alvo]; })) n++;
  });
  return n;
}
/* quantos julgados do tópico estão em cada ramo: { idDoRamo: n, _sem: n } */
function jurContarPorRamo(chave) {
  const m = { _sem: 0 };
  jurDoTopico(chave).forEach((j) => {
    const r = jurRamoDe(j, chave);
    const k = r ? r.id : "_sem";
    m[k] = (m[k] || 0) + 1;
  });
  return m;
}
/* o ramo foi renomeado (mapa antigo → novo) ou apagado (→ ""): os julgados do tópico acompanham. Apagado: o vínculo
 * fica sem id, mas guarda o nome. nomes: { idNovo: "Nome novo" }. Devolve os recibos (para o desfazer). */
function jurMigrarRamos(chave, mapa, nomes) {
  const rec = [];
  if (!mapa || !mapa.size) return rec;
  const alvo = jurChaveComparavel(chave);
  jurDoTopico(chave).forEach((j) => {
    const r = j.ramos && j.ramos[alvo];
    if (!r || !r.id || !mapa.has(r.id)) return;
    const novo = mapa.get(r.id);
    jurGravarRamos(j.id, (jj) => {
      rec.push({ id: jj.id, alvo, antes: Object.assign({}, jj.ramos[alvo]) });
      jj.ramos[alvo] = novo ? { id: novo, nome: (nomes && nomes[novo]) || novo } : { id: "", nome: r.nome || r.id };
    });
  });
  return rec;
}
function jurTem(chave) { return jurDoTopico(chave).length > 0; }

/* ------------------------------------------------------------------
 * COLAR COM FORMATAÇÃO
 *
 * Recebe o bloco cru copiado do sítio do tribunal e devolve os campos
 * separados. Nada aqui é adivinhação sobre o CONTEÚDO — só leitura de
 * formatos que os tribunais escrevem sempre igual.
 *
 * O que não for reconhecido fica em branco, e o texto inteiro é sempre
 * preservado: um extrator que "limpa" o que não entendeu apaga
 * justamente o que era diferente, e diferente costuma ser importante.
 * ------------------------------------------------------------------ */
/* =====================================================================
 * JSON TAMBÉM SERVE — MAS NÃO É EXIGIDO
 *
 * Uma proposta era o "ler e preencher" passar a EXIGIR um JSON limpo.
 * Isso inverteria o valor do botão: hoje você copia da página do
 * tribunal e cola; exigindo JSON, seria copiar, pedir a uma IA que
 * converta, e só então colar — três passos onde havia um, e nenhum
 * deles possível sem chave de API.
 *
 * Mas JSON é ÓTIMO quando já se tem: vem sem ambiguidade, sem ruído de
 * diário oficial, com a data já normalizada. Então ele é aceito, e não
 * exigido. O extrator olha o texto: se for um objeto JSON com campos
 * que ele conhece, lê de lá; senão, faz o que sempre fez.
 *
 * OS DOIS NOMES DE CADA CAMPO. "data_julgamento" e "data", "tese_curta"
 * e "tese": quem gera o JSON é uma IA seguindo um exemplo, e exemplo
 * nunca é seguido à risca. Aceitar as duas grafias custa uma linha e
 * evita "não reconheci nada" num JSON quase certo.
 * ===================================================================== */
/* A RESPOSTA NOVA TEM DOIS BLOCOS: "do_texto" (o que o texto colado diz) e
 * "de_memoria" (o que a IA lembra). Achatar o primeiro por cima do nível
 * de cima deixa o leitor antigo — que só conhece campos soltos — servindo
 * às duas formas: uma resposta do prompt de antes continua sendo lida. */
function jurAchatar(o) {
  if (!o || typeof o !== "object") return {};
  const dt = (o.do_texto && typeof o.do_texto === "object") ? o.do_texto : null;
  return dt ? Object.assign({}, o, dt) : o;
}

/* O QUE A IA DISSE DE MEMÓRIA, só as chaves que o app sabe usar. Nunca vem
 * tese aqui: a tese é do texto ou é da pessoa. */
const JUR_CAMPOS_VERIFICAVEIS = ["tribunal", "classe", "numero", "tema", "data", "orgao",
  "relator", "fonte", "precedentes"];

function jurDeMemoria(o) {
  const m = (o && o.de_memoria && typeof o.de_memoria === "object") ? o.de_memoria : {};
  const pega = function () {
    for (let i = 0; i < arguments.length; i++) {
      const v = m[arguments[i]];
      if (v !== undefined && v !== null && String(v).trim()) return String(v).trim();
    }
    return "";
  };
  return {
    tribunal: pega("tribunal").toUpperCase(), classe: pega("classe"),
    numero: pega("numero", "número"), tema: pega("tema"),
    data: pega("data_julgamento", "data"), orgao: pega("orgao", "órgao"),
    relator: pega("relator"), fonte: pega("fonte"),
    precedentes: (function () {
      const v = m.precedentes;
      if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean).join("; ");
      return v === undefined || v === null ? "" : String(v).trim();
    })(),
  };
}

/* A RESPOSTA DA IA como objeto: estrita, ou tolerante à cerca de markdown e à frase em volta (jurJsonDoTexto).
 * SEM GUARDA DE PRIMEIRO CARACTERE: uma ementa de tribunal não é JSON válido, então o parse já a recusa. */
function jurObjetoDoJson(bruto) {
  const txt = String(bruto || "").trim();
  try { return JSON.parse(txt); } catch (e) { return jurJsonDoTexto(txt); }
}

/* UM julgado. A resposta pode ser um objeto, uma lista ou {"julgados": [...]} (a IA separou vários): aqui sai o primeiro;
 * jurDoJsonLote devolve todos. */
function jurDoJson(bruto) {
  const o0 = jurObjetoDoJson(bruto);
  if (!o0) return null;
  const o = Array.isArray(o0) ? o0[0] : (Array.isArray(o0.julgados) ? o0.julgados[0] : o0);
  return jurAchadoDeObjeto(o);
}

/* TODOS os julgados da resposta: [achado, ...] ou null. É o que permite guardar vários de uma vez. */
function jurDoJsonLote(bruto) {
  const o0 = jurObjetoDoJson(bruto);
  if (!o0 || typeof o0 !== "object") return null;
  const lista = Array.isArray(o0) ? o0 : (Array.isArray(o0.julgados) ? o0.julgados : [o0]);
  const achados = lista.map(jurAchadoDeObjeto).filter(Boolean);
  return achados.length ? achados : null;
}

/* (v19.352.0) uma lista de textos curtos, venha como lista ou como texto ("a; b" ou uma por linha) */
function jurListaDeTextos(v) {
  if (v === undefined || v === null) return [];
  const L = Array.isArray(v) ? v : (typeof v === "string" ? v.split(/\n|;\s+/) : []);
  const vistos = {};
  return L.map((x) => (x && typeof x === "object") ? String(x.url || x.link || x.texto || "") : String(x))
    .map((x) => x.replace(/\s+/g, " ").trim()).filter((x) => x && !vistos[x] && (vistos[x] = true));
}
/* (v19.353.0) O ENDEREÇO LIMPO DE UMA FONTE, ou "". A IA manda o link do jeito que escreveria numa conversa:
 * "[https://…](https://…)" (markdown), com ponto final colado, entre <>, com "&amp;amp;" no lugar de "&". Fica só o
 * endereço; o que não é http(s) não é fonte. */
function jurUrlLimpa(v) {
  let s = String(v || "").trim();
  const md = s.match(/\]\(\s*<?(https?:\/\/[^\s)>]+)>?\s*\)/i);
  if (md) s = md[1];
  else { const u = s.match(/https?:\/\/[^\s<>"'\]\[]+/i); s = u ? u[0] : ""; }
  for (let i = 0; i < 3 && /&amp;/i.test(s); i++) s = s.replace(/&amp;/gi, "&");
  s = s.replace(/[.,;:!?)\]}>'"]+$/, "");
  return /^https?:\/\/[^/\s]+\.[^/\s]+/i.test(s) ? s : "";
}
/* (v19.353.0) OS CAMPOS QUE A PRÓPRIA RESPOSTA DIZ QUE NÃO CONFIRMOU. "confirmação da data de julgamento (aparece só
 * em trecho secundário)" em "pendente" quer dizer que a data que veio preenchida é palpite: o campo vai "a conferir". */
function jurCamposPendentes(pendente) {
  const L = Array.isArray(pendente) ? pendente : jurListaDeTextos(pendente);
  const k = new Set();
  L.forEach((x) => {
    const s = String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (/julgament|judgment|judged/.test(s)) k.add("data");
    if (/publica|publication|\bdje?\b|\bdju\b/.test(s)) k.add("dataPublicacao");
    if (/relator|rapporteur/.test(s)) k.add("relator");
    if (/orgao|turma|judging body|camara|secao/.test(s)) k.add("orgao");
  });
  return Array.from(k);
}
/* (v19.352.0) aaaa-mm-dd, ou "" — aceita também dd/mm/aaaa */
function jurDataIso(v) {
  const s = String(v || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const br = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  return br ? br[3] + "-" + br[2].padStart(2, "0") + "-" + br[1].padStart(2, "0") : "";
}

function jurAchadoDeObjeto(o) {
  if (!o || typeof o !== "object") return null;
  const bruto0 = o;
  o = jurAchatar(o);
  const pega = function () {
    for (let i = 0; i < arguments.length; i++) {
      const v = o[arguments[i]];
      if (v !== undefined && v !== null && String(v).trim()) return String(v).trim();
    }
    return "";
  };
  const achado = {
    tribunal: pega("tribunal", "corte").toUpperCase(),
    classe: pega("classe", "tipo"),
    numero: pega("numero", "n\u00famero", "processo"),
    data: pega("data_julgamento", "data", "julgamento"),
    relator: pega("relator", "relatora"),
    orgao: pega("orgao", "\u00f3rgao", "orgao_julgador"),
    fonte: pega("fonte", "onde_encontrei", "link", "url"),
    precedentes: (function () {
      const v = o.precedentes !== undefined ? o.precedentes : o.precedentes_representativos;
      if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean).join("; ");
      return v === undefined || v === null ? "" : String(v).trim();
    })(),
    /* (v19.6.0) o tema fixado neste processo, ou o processo que fixou este tema */
    tema: pega("tema", "tema_repercussao_geral", "tema_repetitivo", "numero_do_tema").replace(/^\s*tema\s*(?:n[º°o.]?\s*)?/i, ""),
    paradigma: pega("processo_paradigma", "paradigma", "processo_que_fixou"),
    tese: pega("tese_curta", "tese", "ementa"),
    resumo: pega("resumo_prova", "resumo", "resumo_curto", "explicacao"),
    /* A EMENTA LIMPA, quando a IA a devolveu. É ela que vai para o
     * campo do texto — nunca o JSON.
     *
     * O DEFEITO QUE ISTO CONSERTA: o "ver ementa completa" mostrava o
     * objeto JSON cru, com chaves e aspas. A colagem virava o texto
     * guardado sem ninguém perguntar se aquilo era leitura. JSON é
     * transporte; o que se lê é ementa. */
    texto: pega("ementa_limpa", "ementa", "texto", "inteiro_teor"),
    /* As etiquetas de assunto, quando vierem. */
    tags: (function () {
      const v = o.hashtags || o.tags || o.assuntos;
      /* SEM O "#" JÁ NA ENTRADA: guardar com e ler sem seriam duas
       * representações da mesma coisa, e a comparação erraria em
       * algum dos dois lados. */
      const limpa = (x) => String(x).replace(/^#+/, "").trim();
      if (Array.isArray(v)) return v.map(limpa).filter(Boolean);
      if (typeof v === "string") {
        return v.split(/[,;\s]+/).map(limpa).filter(Boolean);
      }
      return [];
    })(),
    categoria: pega("categoria", "classificacao").toUpperCase(),
    /* (v18.36.0) o pedido pela citação pergunta quão certa está a tese que veio de memória */
    certeza: pega("certeza_da_tese").toLowerCase().replace(/é/g, "e"),
    ano: "", tribunalDeduzido: false,
    /* O QUE A IA DIZ SOBRE O PRÓPRIO TEXTO que recebeu — e o que lembra.
     * O app não confia em nenhum dos dois: ver jurVerificarNoTexto. */
    tipoDoTexto: pega("tipo_do_texto"),
    teseOficial: (typeof o.tese_e_transcricao_oficial === "boolean")
      ? o.tese_e_transcricao_oficial : null,
    ondeConferir: pega("onde_conferir"),
    identificacao: pega("identificacao"),
    deMemoria: jurDeMemoria(bruto0),
    /* o que a IA APONTOU de errado no que já estava guardado (só aviso) */
    conferencia: Array.isArray(bruto0.conferencia) ? bruto0.conferencia : [],
    semConteudo: false,
    /* QUANDO A IA SEPAROU VÁRIOS: o pedaço do texto que é DESTE julgado, e se o texto não distingue as partes */
    trecho: pega("trecho_do_texto"),
    compartilhado: o.texto_compartilhado === true,
    /* (v19.352.0) A CHECAGEM DO PEDIDO PELA CITAÇÃO. A data em que saiu no Diário (é a que as citações trazem: "DJU de
     * 28/01/1998"), separada da do julgamento; o que o MATERIAL diz que o julgado sustenta, separado da tese oficial (um
     * julgado antigo sem ementa à mão não fica vazio); e o que a pesquisa achou: os links, o que confirmou e o que não. */
    dataPublicacao: jurDataIso(pega("data_publicacao", "data_da_publicacao", "publicacao")),
    entendimento: pega("entendimento_no_material", "entendimento"),
    fontes: jurListaDeTextos(o.fontes).map(jurUrlLimpa).filter((x, i, a) => x && a.indexOf(x) === i).slice(0, 12),
    confirmado: jurListaDeTextos(o.confirmado).slice(0, 12),
    pendente: jurListaDeTextos(o.pendente).slice(0, 12),
  };
  if (!achado.texto && achado.trecho) achado.texto = achado.trecho;
  /* (v19.6.0) "classe: Tema, numero: 1140, processo_paradigma: RE 1.320.054" → o processo na classe/número e o tema no
   * campo dele: os dois nítidos, como a pessoa os cita */
  if (jurEhTemaClasse(achado.classe) && achado.paradigma) {
    const pp = jurProcessosNoTexto(achado.paradigma)[0];
    const tn = jurTemaNums(achado.numero);
    if (pp && tn.length === 1) { achado.tema = tn[0]; achado.classe = pp.classe; achado.numero = pp.numero; }
  }
  if (achado.tema && jurEhTemaClasse(achado.classe)) achado.tema = "";
  /* DATA SÓ SE FOR DATA: a caixa da tela é <input type="date"> e só
   * entende aaaa-mm-dd. Um ano solto vai para o campo do ano. */
  if (!/^\d{4}-\d{2}-\d{2}$/.test(achado.data)) {
    const br = achado.data.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
    if (br) {
      achado.data = br[3] + "-" + br[2].padStart(2, "0") + "-"
        + br[1].padStart(2, "0");
    } else {
      const so = achado.data.match(/^((?:19|20)\d{2})$/);
      achado.ano = so ? so[1] : "";
      achado.data = "";
    }
  }
  if (!achado.tribunal && achado.classe && JUR_CASA[achado.classe]) {
    achado.tribunal = JUR_CASA[achado.classe];
    achado.tribunalDeduzido = true;
  }
  if (!achado.categoria) achado.categoria = jurCategoria(achado.classe);
  /* SEM NADA RECONHECÍVEL não é um julgado: pode ser qualquer outro
   * objeto colado por engano, e fingir que entendeu seria pior do que
   * cair no extrator de texto. */
  const mem = achado.deMemoria;
  if (!achado.classe && !achado.numero && !achado.tese
      && !mem.classe && !mem.numero) {
    /* UMA RESPOSTA DA IA SEM NENHUM DADO CONTINUA SENDO UMA RESPOSTA DA IA.
     *
     * O CASO REAL: a IA recebeu o pedido sem texto, respondeu um JSON perfeito com tipo_do_texto "vazio" e tudo em
     * branco (só a "identificacao" em frase). Devolver null mandava esse JSON para o extrator de TEXTO, que o tomou
     * por ementa: o objeto inteiro foi parar na caixa da tese, e a pílula dizia "Detectado: STF · Tema 214" lendo as
     * chaves. Quem tem o formato da resposta é resposta — e a tela precisa dizer que ela veio vazia, e por quê. */
    const ehResposta = ["tipo_do_texto", "identificacao", "do_texto", "de_memoria", "conferencia", "onde_conferir",
      "entendimento_no_material", "pendente", "confirmado", "fontes"]
      .some((k) => bruto0[k] !== undefined);
    if (!ehResposta) return null;
    achado.semConteudo = true;
  }
  return achado;
}

/* =====================================================================
 * NÃO CONFIAR: CONFERIR NO TEXTO, MECANICAMENTE
 *
 * O CASO REAL. Pedi à IA que completasse data, órgão, relator e fonte da
 * Súmula Vinculante 29, dada só pelo título. Ela respondeu de memória —
 * e errou três dos quatro (a data era a da PUBLICAÇÃO, a fonte era outro
 * número do DJe, o "relator" era o presidente da sessão; súmula vinculante
 * nem tem relator). O app gravou tudo com a mesma cara de dado verificado.
 *
 * Pedir à IA que "não invente" é pedir por favor. O que funciona é um
 * teste que o app faz sozinho: o valor devolvido APARECE no texto que a
 * pessoa colou? Aparece → veio do texto (✓). Não aparece → a IA lembrou
 * ou supôs, e o campo fica marcado "a conferir" até alguém conferir na
 * fonte. Preencher continua permitido; o que não se permite é parecer
 * verificado sem estar.
 *
 * Sem texto nenhum de base, nada é verificável: tudo o que a IA trouxe
 * fica "a conferir". É o lado seguro do erro — custa um toque em
 * "conferi"; o contrário custa decorar uma data errada.
 * ===================================================================== */
const JUR_MESES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function jurSemAcento(s) {
  return String(s || "").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/* o valor está no texto? Cada campo tem a sua régua: número e data têm
 * grafias, nome se compara sem acento e sem caixa. */
function jurValorNoTexto(campo, valor, base) {
  const v = String(valor || "").trim();
  const b = String(base || "");
  if (!v || !b.trim()) return false;
  const bn = jurSemAcento(b);
  if (campo === "data") {
    const m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return false;
    const dia = String(Number(m[3]));
    const ano = m[1];
    const re = new RegExp("(^|\\D)0?" + dia + "\\s*[./-]\\s*0?" + Number(m[2])
      + "\\s*[./-]\\s*" + ano + "(\\D|$)");
    if (re.test(b)) return true;
    const extenso = new RegExp("(^|\\D)0?" + dia + "\\s*(?:de|d[oa])?\\s*"
      + JUR_MESES[Number(m[2]) - 1] + "\\s*(?:de|do)?\\s*" + ano);
    return extenso.test(bn);
  }
  if (campo === "numero" || campo === "tema") {
    const d = v.replace(/\D+/g, "");
    if (!d) return bn.indexOf(jurSemAcento(v)) >= 0;
    /* por FICHAS numéricas do texto ("574.706/PR" -> 574706): remover os
     * separadores do texto todo casaria pedaços de números diferentes */
    const fichas = (b.match(/\d[\d.]*/g) || []).map((x) => x.replace(/\D/g, ""));
    return fichas.indexOf(d) >= 0;
  }
  if (campo === "relator") {
    /* o sobrenome basta: "Cármen Lúcia" no texto confirma "Min. Cármen
     * Lúcia da Rocha". Palavras de título não contam. */
    const nomes = jurSemAcento(v).replace(/\(.*?\)/g, " ")
      .split(/[^a-z]+/).filter((p) => p.length >= 4
        && !/^(ministro|ministra|relator|relatora|desembargador|conselheiro)$/.test(p));
    return nomes.length > 0 && nomes.every((p) => bn.indexOf(p) >= 0);
  }
  if (campo === "fonte" || campo === "precedentes") {
    /* uma fonte é confirmada quando TODOS os números dela (edição do DJe,
     * página, dia) estão no texto; uma fonte sem número nenhum ("portal do
     * tribunal") não se confere num texto */
    /* "576.321" e "576321" são o mesmo número: compara por fichas sem o
     * ponto de milhar, e ainda aceita os pedaços soltos ("40/2010") */
    const fichas = (x) => (String(x).match(/\d[\d.]*/g) || [])
      .map((f) => f.replace(/\D/g, "")).filter(Boolean);
    const grupos = fichas(v);
    if (!grupos.length) return false;
    const soNum = fichas(b).concat(b.match(/\d+/g) || []);
    return grupos.every((g) => soNum.indexOf(g) >= 0);
  }
  /* tribunal, classe, órgão: a expressão inteira, sem acento nem caixa;
   * a sigla de tribunal como palavra isolada */
  const vn = jurSemAcento(v);
  if (campo === "tribunal") {
    return new RegExp("(^|[^a-z0-9])" + vn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      + "([^a-z0-9]|$)").test(bn);
  }
  return bn.replace(/\s+/g, " ").indexOf(vn.replace(/\s+/g, " ")) >= 0;
}

/* Recebe { campo: valor } do que a IA trouxe e o texto de base. Devolve
 * { confirmados:[campos], aConferir:[campos] }. */
function jurVerificarNoTexto(valores, base) {
  const confirmados = [], aConferir = [];
  JUR_CAMPOS_VERIFICAVEIS.forEach((k) => {
    const v = String((valores || {})[k] || "").trim();
    if (!v) return;
    (jurValorNoTexto(k, v, base) ? confirmados : aConferir).push(k);
  });
  /* O TRIBUNAL QUE A CLASSE JÁ DIZ. "RE 574706" está no texto e a sigla
   * STF não: o app já deduz um do outro (JUR_CASA), e essa dedução é regra
   * dele, não palpite da IA — desde que a própria classe tenha sido
   * confirmada no texto. */
  const iT = aConferir.indexOf("tribunal");
  const cl = String((valores || {}).classe || "").trim();
  if (iT >= 0 && confirmados.indexOf("classe") >= 0
      && JUR_CASA[cl] === String(valores.tribunal || "").trim().toUpperCase()) {
    aConferir.splice(iT, 1);
    confirmados.push("tribunal");
  }
  return { confirmados, aConferir };
}

/* "conferi": tira a marca de campos (ou de todos, sem lista) */
function jurMarcarConferido(id, campos) {
  const j = jurDe(id);
  if (!j) return false;
  const atuais = Array.isArray(j.aConferir) ? j.aConferir : [];
  const resto = campos && campos.length
    ? atuais.filter((k) => campos.indexOf(k) < 0) : [];
  return !!jurGravar({ id, aConferir: resto });
}

/* =====================================================================
 * AS ETIQUETAS DE ASSUNTO
 *
 * "#dação em pagamento", "#licitação". Elas cruzam julgados de tópicos
 * diferentes: a mesma etiqueta liga uma ADI do Supremo estudada em
 * Tributário a um repetitivo do STJ estudado em Administrativo — o que
 * a árvore do edital, por ser uma árvore, não consegue fazer.
 *
 * GUARDADAS SEM O "#" e comparadas sem acento e sem caixa, pelo mesmo
 * motivo das chaves de tópico: "#Licitação" e "#licitacao" são a mesma
 * etiqueta, e duas grafias fariam duas listas.
 * ===================================================================== */
function jurTagNormal(t2) {
  return String(t2 || "").replace(/^#+/, "").toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ").trim();
}

function jurTagsDe(j) {
  return ((j && j.tags) || []).map((x) => String(x).replace(/^#+/, "").trim())
    .filter(Boolean);
}

/* Todas as etiquetas que existem, com quantos julgados cada uma tem. */
function jurTagsTodas() {
  const c = {};
  jurLista().forEach((j) => {
    jurTagsDe(j).forEach((t2) => {
      const k = jurTagNormal(t2);
      if (!k) return;
      if (!c[k]) c[k] = { nome: t2, chave: k, n: 0 };
      c[k].n++;
    });
  });
  return Object.keys(c).map((k) => c[k]).sort((a, b) => b.n - a.n
    || a.nome.localeCompare(b.nome));
}

function jurPorTag(tag) {
  const alvo = jurTagNormal(tag);
  if (!alvo) return [];
  return jurLista().filter((j) =>
    jurTagsDe(j).some((x) => jurTagNormal(x) === alvo));
}

/* =====================================================================
 * A CATEGORIA — o que muda o jeito de estudar
 *
 * Não é enfeite: súmula vinculante se decora literal, tema repetitivo
 * se decora pela tese, e um acórdão isolado se lê pelo raciocínio. O
 * selo diz qual dos três está na sua frente antes de você abrir.
 *
 * DEDUZIDA DA CLASSE quando ninguém informou: a classe já carrega essa
 * informação, e pedir para digitá-la de novo é pedir o mesmo dado duas
 * vezes.
 * ===================================================================== */
const JUR_CATEGORIAS = {
  "S\u00famula Vinculante": "S\u00daMULA VINCULANTE",
  "S\u00famula": "S\u00daMULA",
  "Tema": "REPETITIVO",
  "Repercuss\u00e3o Geral": "REPERCUSS\u00c3O GERAL",
  "ADI": "CONTROLE CONCENTRADO",
  "ADC": "CONTROLE CONCENTRADO",
  "ADPF": "CONTROLE CONCENTRADO",
  "ADO": "CONTROLE CONCENTRADO",
};

function jurCategoria(classe) {
  const c = String(classe || "").trim();
  return c ? (JUR_CATEGORIAS[c] || "") : "";
}

function jurIdentificar(txt) {
  const bruto = String(txt || "");
  const achado = { tribunal: "", classe: "", numero: "", data: "",
                   relator: "", orgao: "", fonte: "", tese: "", ano: "",
                   precedentes: "",
                   categoria: "", tribunalDeduzido: false };
  if (!bruto.trim()) return achado;
  /* JSON PRIMEIRO, quando for JSON: o resto do extrator trabalha com
   * texto de página de tribunal e não teria o que fazer com chaves. */
  const doJson = jurDoJson(bruto);
  if (doJson) return doJson;

  /* TRIBUNAL: sigla isolada, não pedaço de palavra. "STF" dentro de
   * "MANIFESTO" não é tribunal nenhum. */
  const tri = JUR_TRIBUNAIS.filter((s) =>
    new RegExp("(^|[^A-Za-z])" + s + "([^A-Za-z0-9]|$)").test(bruto))[0];
  if (tri) achado.tribunal = tri;

  /* CLASSE E NÚMERO juntos: é o par que identifica o julgado, e separá-los
   * em duas buscas independentes casaria a classe de uma citação com o
   * número de outra. */
  for (let i = 0; i < JUR_CLASSES.length; i++) {
    const c = JUR_CLASSES[i];
    const re = new RegExp("(^|[^A-Za-zÀ-ú])"
      + c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")
      + "\\s*(?:n?[º°.]?\\s*)?([\\d][\\d.\\-/]*)", "i");
    const m = bruto.match(re);
    if (m) {
      achado.classe = c;
      /* o "/PR" do fim é o estado, não parte do número */
      achado.numero = String(m[2]).replace(/[.\-/]+$/, "");
      break;
    }
  }

  /* "SV 29" — a abreviação que se digita à mão quando não há ementa
   * nenhuma para colar, só o nome do julgado. */
  if (!achado.classe) {
    const sv = bruto.match(/(^|[^A-Za-z])SV\s*n?[º°.]?\s*(\d{1,3})(?!\d)/);
    if (sv) { achado.classe = "Súmula Vinculante"; achado.numero = sv[2]; }
  }

  /* A CASA DA CLASSE, quando a sigla não está escrita. O que aparece no
   * texto tem precedência: dedução não corrige ninguém. */
  if (!achado.tribunal && achado.classe && JUR_CASA[achado.classe]) {
    achado.tribunal = JUR_CASA[achado.classe];
    achado.tribunalDeduzido = true;
  }

  /* DATA DE JULGAMENTO. "Julgamento: 15/03/2017", "j. 15.03.2017",
   * "DJe 02/10/2017" — e a primeira data do bloco quando nenhuma delas
   * aparece rotulada. */
  const dRot = bruto.match(
    /(?:julgamento|julgado em|j\.|DJe|DJ)\s*:?\s*(\d{1,2}[./-]\d{1,2}[./-]\d{2,4})/i);
  const dQualquer = bruto.match(/\b(\d{1,2}[./-]\d{1,2}[./-]\d{4})\b/);
  const data = (dRot && dRot[1]) || (dQualquer && dQualquer[1]) || "";
  if (data) {
    const p = data.split(/[./-]/);
    const ano = p[2].length === 2 ? "20" + p[2] : p[2];
    achado.data = ano + "-" + String(p[1]).padStart(2, "0")
      + "-" + String(p[0]).padStart(2, "0");
  } else {
    /* SÓ O ANO, quando é só o que o texto diz.
     *
     * Muito texto de estudo cita "no julgamento da ADI 2405, em 2019" —
     * sem dia nem mês. A caixa de data pede dd/mm/aaaa e não aceita um
     * ano sozinho, então antes isto virava campo vazio e a pessoa não
     * ficava sabendo que havia um ano ali. Ele fica guardado à parte, e
     * a tela diz "2019 (só o ano)". */
    const anoSo = bruto.match(/\b(?:em|de|ano de)\s+((?:19|20)\d{2})\b/i)
      || bruto.match(/\b((?:19|20)\d{2})\b/);
    if (anoSo) achado.ano = anoSo[1];
  }

  /* OS PRECEDENTES, para súmula e tema: os processos que os originaram.
   * "Precedentes representativos: RE 576.321 QO-RG, AI 441038 AgR" */
  const prec = bruto.match(/Precedentes?(?:\s+representativos?)?\s*:\s*([^\n]{4,300})/i);
  if (prec) achado.precedentes = prec[1].trim();

  const rel = bruto.match(/Relator(?:\(a\))?\s*:?\s*(?:Min(?:istro|istra)?\.?\s*)?([^\n,;]{3,60})/i);
  if (rel) achado.relator = rel[1].trim();

  const org = bruto.match(/\b(Tribunal Pleno|Plenário|Corte Especial|Órgão Especial|Primeira Turma|Segunda Turma|Terceira Turma|Quarta Turma|Quinta Turma|Sexta Turma|Primeira Seção|Segunda Seção|Terceira Seção|[12]ª\s*Turma|[12]ª\s*Seção)\b/i);
  if (org) achado.orgao = org[1].trim();

  /* A TESE é o que se decora, e quase sempre está numa linha que começa
   * com "Tese:" ou dentro do bloco de ementa. Sem marcação nenhuma,
   * sugere-se a primeira frase longa — que quem cola confere e corrige,
   * porque é o campo que vai ser lido na revisão. */
  /* AS QUEBRAS DE LINHA SÃO PRESERVADAS ATÉ A LIMPEZA.
   *
   * Antes o texto era achatado com \s+ ANTES de tirar a marcação, e aí
   * "### 1." deixava de estar em início de linha: a regra de título,
   * que é ancorada em ^, não pegava mais nada e o "###" chegava inteiro
   * na tese. Quem colapsa é jurSemMarcacao, no fim. */
  const tRot = bruto.match(/(?:^|\n)\s*(?:tese|ementa)\s*:?\s*([\s\S]{20,600}?)(?:\n\s*\n|$)/i);
  if (tRot) achado.tese = tRot[1];
  else {
    const frase = bruto.split(/\n\s*\n/).map((x) => x.trim())
      .filter((x) => x.replace(/\s+/g, " ").length >= 40)[0];
    if (frase) achado.tese = frase.slice(0, 900);
  }
  /* A TESE VAI SEM MARCAÇÃO DE MARKDOWN.
   *
   * Quem cola de uma resposta de IA ou de um material de estudo traz
   * "**ADI 2405/RS**" e "### 1." junto. O app não desenha markdown na
   * citação da tese: os asteriscos apareciam LITERALMENTE na tela, em
   * texto que se vai reler dezenas de vezes até a prova.
   *
   * Só a TESE é limpa. O texto colado inteiro fica como veio — é a
   * regra que este arquivo tem desde o começo: o extrator não joga fora
   * o que não entendeu. */
  achado.tese = jurSemMarcacao(achado.tese).slice(0, 600);
  achado.categoria = jurCategoria(achado.classe);
  return achado;
}

/* ONDE CONFERIR, POR TRIBUNAL. Só a página de busca de cada um — não um
 * endereço por julgado, que eu não teria como saber sem errar. O que a
 * pessoa faz ali é digitar "Súmula Vinculante 29" e ler o texto oficial;
 * o app não sabe mais do que isso, e não finge saber. */
const JUR_PORTAIS = {
  STF: { nome: "portal do STF", url: "https://portal.stf.jus.br/jurisprudencia/" },
  STJ: { nome: "SCON — STJ", url: "https://scon.stj.jus.br/SCON/" },
  TST: { nome: "jurisprudência do TST", url: "https://jurisprudencia.tst.jus.br/" },
  TSE: { nome: "jurisprudência do TSE", url: "https://jurisprudencia.tse.jus.br/" },
  TCU: { nome: "pesquisa do TCU", url: "https://pesquisa.apps.tcu.gov.br/" },
  /* (v19.353.0) OS TRFs, cada um pelo link "Jurisprudência" do próprio portal do tribunal (conferido em 31/12/2026).
   * O TRF1 manda para a pesquisa do CJF já filtrada nele; o TRF2 só tem o endereço em http. (v19.354.0) O TRF5 é a
   * pesquisa Julia, endereço que a pessoa mandou: o Portal da Jurisprudência do TRF5 só tem dois atalhos (TRF 5ª Região,
   * que é a Julia, e Turmas Recursais) e nenhuma página própria de súmulas, então súmula do TRF5 também abre a Julia. */
  TRF1: { nome: "jurisprudência do TRF1", url: "https://jurisprudencia.cjf.jus.br/?tribunal=trf1" },
  TRF2: { nome: "jurisprudência do TRF2", url: "http://jurisprudencia.trf2.jus.br/" },
  TRF3: { nome: "jurisprudência do TRF3", url: "https://web.trf3.jus.br/jurisprudencia" },
  TRF4: { nome: "jurisprudência do TRF4", url: "https://eproc-jur.trf4.jus.br/eproc2trf4/externo_controlador.php?acao=jurisprudencia@jurisprudencia/pesquisar" },
  TRF5: { nome: "Julia — jurisprudência do TRF5", url: "https://juliapesquisa.trf5.jus.br/julia-pesquisa/pesquisa" },
  TRF6: { nome: "jurisprudência do TRF6", url: "https://eproc-jur.trf6.jus.br/" },
};

function jurPortalOficial(tribunal) {
  return JUR_PORTAIS[String(tribunal || "").trim().toUpperCase()] || null;
}

/* Tira o que é marcação de texto, mantendo o que é texto. Não usa o
 * limpador da dica porque aquele preserva quebras de linha e marcadores
 * de lista, que numa tese de três linhas viram sujeira. */
function jurSemMarcacao(txt) {
  return String(txt || "")
    .replace(/^#{1,6}\s+/gm, "")            /* ### título */
    .replace(/\*\*([^*]+)\*\*/g, "$1")      /* **negrito** */
    .replace(/__([^_]+)__/g, "$1")
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:!?]|$)/g, "$1$2")  /* *itálico* */
    .replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,;:!?]|$)/g, "$1$2")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s*[-*•]\s+/gm, "")          /* marcador de lista */
    .replace(/\s+/g, " ")
    .trim();
}

/* O TÍTULO CURTO, para caber numa linha de lista. */
function jurTitulo(j) {
  if (!j) return "";
  const partes = [j.tribunal, j.classe, j.numero].filter(Boolean);
  /* (v19.6.0) com o tema fixado no processo: "STF RE 1320054 · Tema 1140" */
  if (partes.length) return partes.join(" ") + (String(j.tema || "").trim() && !jurEhTemaClasse(j.classe) ? " · Tema " + String(j.tema).trim() : "");
  return String(j.tese || j.texto || "").replace(/\s+/g, " ").slice(0, 60)
    || "(sem identificação)";
}

function jurId(j) {
  const base = jurChaveComparavel(jurTitulo(j)).replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return (base || "jur") + "-" + Math.random().toString(36).slice(2, 7);
}

/* Grava um julgado. Sem id, cria; com id, atualiza. */
function jurGravar(dados0) {
  if (!dados0) return null;
  /* (v18.94.0) CAMPO "undefined" É CAMPO NÃO INFORMADO. Object.assign copia o undefined por cima do antigo: o "Salvar"
   * da edição manda topicos: undefined (não mexe nos tópicos) e isso APAGAVA os tópicos do julgado — sobrava só o
   * aberto, religado logo depois. Quem quer limpar um campo manda "" ou [], nunca undefined. */
  const dados = {};
  Object.keys(dados0).forEach((k) => { if (dados0[k] !== undefined) dados[k] = dados0[k]; });
  const tudo = jurLerTudo();
  const id = dados.id || jurId(dados);
  const antigo = tudo[id] || {};
  const r = Object.assign({
    id, tribunal: "", classe: "", numero: "", tema: "", orgao: "", relator: "",
    data: "", tese: "", texto: "", fonte: "", precedentes: "", concurso: "", topicos: [], tags: [],
    /* O RESUMO É UM CAMPO À PARTE, e essa separação é o ponto.
     *
     * A tese é a proposição jurídica como ela é — a frase que se
     * reconhece na prova, e que não pode ser parafraseada por ninguém:
     * uma reescrita que troca "lei complementar" por "lei ordinária",
     * ou que perde um "não", vira resposta errada memorizada. O resumo
     * é a explicação, e explicação pode ser reescrita à vontade.
     *
     * Por isso a IA preenche o RESUMO, e nunca reescreve a tese em cima
     * dela. Foi a diferença entre acrescentar e substituir. */
    resumo: "", categoria: "",
    /* campos que a IA trouxe e que o texto colado NÃO confirma — ficam
     * marcados até alguém conferir na fonte (jurMarcarConferido) */
    aConferir: [],
    criado: new Date().toISOString(),
  }, antigo, dados, { id, tocado: new Date().toISOString() });
  r.topicos = (r.topicos || []).filter((x, i, a) => x && a.indexOf(x) === i);
  tudo[id] = r;
  if (!jurGravarTudo(tudo)) return null;
  return r;
}

function jurDe(id) { return jurLerTudo()[String(id)] || null; }

function jurApagar(id) {
  const tudo = jurLerTudo();
  if (!tudo[String(id)]) return false;
  delete tudo[String(id)];
  return jurGravarTudo(tudo);
}

/* LIGAR E DESLIGAR DE UM TÓPICO.
 * O mesmo julgado serve a vários tópicos e a vários editais — uma tese
 * de repercussão geral encosta em meia dúzia de assuntos. Por isso a
 * ligação é uma lista, e desligar de um tópico não apaga o julgado. */
/* O RÓTULO VIAJA JUNTO COM O VÍNCULO.
 *
 * A chave é "direito tributário›princípios" — minúscula, com "›" no
 * meio, porque é feita para COMPARAR, não para ler. Enquanto o julgado
 * só aparecia dentro do tópico, isso bastava: o nome bonito estava no
 * cabeçalho da gaveta.
 *
 * Agora que o julgado entra na estante de material, ele precisa dizer
 * de qual disciplina e de qual tópico é — e num tópico que NÃO tem
 * resumo não existe registro nenhum de onde tirar o nome com maiúscula
 * e acento. Reconstruir a partir da chave devolveria "direito
 * tributário" na lista, ao lado de "Direito Tributário" escrito
 * certo: duas linhas para a mesma disciplina.
 *
 * Então o nome é guardado NA HORA DO VÍNCULO, que é o único momento em
 * que ele existe sem ambiguidade. Julgado antigo não tem o mapa, e
 * para esse o app volta a partir da chave — pior, mas nunca errado. */
function jurLigar(id, chave, disciplina, topico) {
  const j = jurDe(id);
  if (!j || !chave) return false;
  const alvo = jurChaveComparavel(chave);
  if (disciplina || topico) {
    j.rotulos = Object.assign({}, j.rotulos || {});
    j.rotulos[alvo] = { d: disciplina || "", t: topico || "" };
  }
  if ((j.topicos || []).some((c) => jurChaveComparavel(c) === alvo)) {
    /* já ligado: mas se o rótulo chegou agora, ele vale a gravação */
    return (disciplina || topico) ? !!jurGravar(j) : true;
  }
  j.topicos = (j.topicos || []).concat([chave]);
  return !!jurGravar(j);
}

/* O nome legível de um tópico, do mapa quando existe e da chave quando
 * não. Um só lugar decide isso — dois lugares reconstruindo a chave de
 * jeitos parecidos é como nascem as duas linhas para o mesmo tópico. */
function jurRotuloDe(j, chave) {
  const alvo = jurChaveComparavel(chave);
  const r = (j && j.rotulos && j.rotulos[alvo]) || null;
  if (r && (r.d || r.t)) return { disciplina: r.d || "", topico: r.t || "" };
  const p = String(chave || "").split("›");
  return { disciplina: (p[0] || "").trim(), topico: (p.slice(1).join("›")).trim() };
}

function jurDesligar(id, chave) {
  const j = jurDe(id);
  if (!j) return false;
  const alvo = jurChaveComparavel(chave);
  j.topicos = (j.topicos || []).filter((c) => jurChaveComparavel(c) !== alvo);
  return !!jurGravar(j);
}

/* O TEXTO PARA REVISÃO, em uma linha por julgado. */
function jurTexto(lista) {
  return (lista || []).map((j) => {
    const cab = jurTitulo(j)
      + (j.data ? " · " + String(j.data).split("-").reverse().join("/") : "")
      + (j.orgao ? " · " + j.orgao : "");
    return cab + (j.tese ? "\n" + j.tese : "")
      + (j.entendimento ? "\n" + t("jur_entend_rot") + ": " + j.entendimento : "")
      + (j.precedentes ? "\nPrecedentes: " + j.precedentes : "");
  }).join("\n\n");
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    JUR_CHAVE, JUR_TRIBUNAIS, JUR_CLASSES, JUR_CASA,
    jurLerTudo, jurGravarTudo, jurLista, jurChaveComparavel,
    jurDoTopico, jurContarDoTopico, jurTem, jurIdentificar, jurTitulo,
    jurGravar, jurDe, jurApagar, jurLigar, jurDesligar, jurTexto,
  };
}

/* =====================================================================
 * O MESMO JULGADO GUARDADO DUAS VEZES
 *
 * Aconteceu no uso real: "ADI 2405" e "ADI 2.405" viraram dois cartões
 * na mesma tela. São o mesmo processo — o ponto que os separou foi o
 * ponto de milhar.
 *
 * DUAS PERGUNTAS DIFERENTES, E SÓ UMA PRECISA DE IA:
 *
 *  · MESMO PROCESSO? É aritmética. Tribunal, classe e número, com o
 *    número sem pontuação. Não há dúvida a resolver, e mandar isto para
 *    uma IA seria pagar por uma resposta que a comparação de strings dá
 *    com certeza.
 *  · MESMA COISA, PROCESSOS DIFERENTES? Aí sim: dois julgados sem
 *    número, ou dois números distintos que decidiram a mesma tese, ou o
 *    acórdão e a súmula que dele nasceu. Isso é leitura, e é o que o
 *    prompt vai perguntar.
 * ===================================================================== */
function jurSoDigitos(s) { return String(s || "").replace(/\D+/g, ""); }

/* A identidade de PROCESSO. Vazia quando não há classe nem número — e
 * vazia não casa com vazia, senão todo julgado sem número seria
 * "repetido" de todos os outros sem número. */
function jurIdentidade(j) {
  if (!j) return "";
  const num = jurSoDigitos(j.numero);
  const cls = String(j.classe || "").toLowerCase().replace(/\s+/g, " ").trim();
  if (!num || !cls) return "";
  return [String(j.tribunal || "").toUpperCase().trim(), cls, num].join("|");
}

/* Os outros julgados que são o MESMO PROCESSO deste. */
function jurIguaisA(j, lista) {
  const id = jurIdentidade(j);
  if (!id) return [];
  return (lista || jurLista()).filter((x) =>
    x && x.id !== (j && j.id) && jurIdentidade(x) === id);
}

/* =====================================================================
 * JÁ EXISTE ALGO IGUAL OU PARECIDO? (v18.52.0)
 *
 * O pedido: "quando um usuário tentar criar um julgado, deve haver checagem
 * se já existe julgado ou jurisprudência igual ou bastante similar; o
 * usuário deve poder ver este julgado e decidir se quer mesmo criar".
 * Três graus, do mais certo ao menos:
 *  - "mesmo": mesma classe e número (e o mesmo tribunal, ou um dos dois
 *    sem tribunal) — é o mesmo processo/súmula/tema;
 *  - "numero": o mesmo número, e um dos dois sem classe — provável;
 *  - "tese": as palavras da tese e do resumo em boa parte iguais — outro
 *    julgado com o MESMO entendimento (jurisprudência repetida).
 * Só aponta: quem decide é a pessoa (usar o que existe, ou criar).
 * ===================================================================== */
const JUR_PAL_VAZIAS = new Set(("para pela pelo pelos pelas como sobre entre quando desde sendo cada esta este essa esse "
  + "isto isso aquele aquela deve devem pode podem nao contra mesmo mesma apenas ainda tambem qualquer outro outra outros "
  + "outras seus suas dele dela deles delas forma caso casos onde qual quais quem cujo cuja sera seria foram fora seja "
  + "sejam tese julgado julgados entendimento tribunal").split(" "));
function jurPalavrasTese(j) {
  const s = jurSemAcento(String([j && j.tese, j && j.resumo].filter(Boolean).join(" "))).toLowerCase();
  return new Set(s.replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 3 && !JUR_PAL_VAZIAS.has(w)));
}
function jurMesmaIdentidade(a, b) {
  const ka = jurIdentidadesDe(a).map((x) => x.cc + "|" + x.numero);
  if (!ka.length) return false;
  if (jurIdentidadesDe(b).some((x) => ka.indexOf(x.cc + "|" + x.numero) >= 0)) return true;
  try { if (typeof jurRepetidosDe === "function" && typeof jurCatPronto === "function" && jurCatPronto()) return jurRepetidosDe(a, [b]).length > 0; } catch (e) {}
  return false;
}
function jurParecidos(novo, lista, opc) {
  if (!novo) return [];
  const L = (lista || jurLista()).filter((j) => j && j.id && j.id !== novo.id);
  const cls = (x) => String((x && x.classe) || "").toLowerCase().replace(/\s+/g, " ").trim();
  const tri = (x) => String((x && x.tribunal) || "").toUpperCase().trim();
  const numN = jurSoDigitos(novo.numero), clsN = cls(novo), triN = tri(novo);
  const pN = jurPalavrasTese(novo);
  const out = [];
  L.forEach((j) => {
    const numJ = jurSoDigitos(j.numero), clsJ = cls(j), triJ = tri(j);
    const triOk = !triN || !triJ || triN === triJ;
    let motivo = "", pct = 0;
    if (numN && numN === numJ && clsN && clsN === clsJ && triOk) { motivo = "mesmo"; pct = 100; }
    /* (v19.6.0) "Tema 1140" × o "RE 1320054" guardado com o tema 1140 (ou o catálogo dizendo que são o mesmo) */
    else if (triOk && jurMesmaIdentidade(novo, j)) { motivo = "mesmo"; pct = 100; }
    else if (numN.length >= 3 && numN === numJ && (!clsN || !clsJ) && triOk) { motivo = "numero"; pct = 95; }
    else {
      const pJ = jurPalavrasTese(j);
      const menor = Math.min(pN.size, pJ.size);
      if (menor >= 5) {
        let comuns = 0;
        pN.forEach((w) => { if (pJ.has(w)) comuns++; });
        const jac = comuns / (pN.size + pJ.size - comuns);
        const cont = comuns / menor;
        if (jac >= 0.45 || (cont >= 0.75 && menor >= 8)) { motivo = "tese"; pct = Math.round((jac + cont) / 2 * 100); }
      }
    }
    if (motivo) out.push({ j, motivo, pct });
  });
  return out.sort((a, b) => b.pct - a.pct).slice(0, (opc && opc.max) || 5);
}

/* Os pares repetidos de um tópico, para a tela oferecer a união. */
function jurRepetidosDoTopico(chave) {
  const lista = jurDoTopico(chave);
  const vistos = {};
  const pares = [];
  lista.forEach((j) => {
    const id = jurIdentidade(j);
    if (!id) return;
    if (vistos[id]) pares.push({ fica: vistos[id], vai: j, id });
    else vistos[id] = j;
  });
  return pares;
}

/* =====================================================================
 * UNIR DOIS JULGADOS
 *
 * O QUE NÃO SE PERDE: nada. A tese que sai vai para o fim do texto do
 * que fica, com uma linha dizendo de onde veio, e os tópicos dos dois
 * se somam. Este arquivo inteiro é construído sobre "o extrator não
 * joga fora o que não entendeu" — unir não pode ser a exceção.
 *
 * QUEM FICA é quem tem mais matéria: a tese mais longa costuma ser a
 * que a pessoa escreveu com cuidado, e a curta a que veio de um resumo
 * automático. Empatado, fica o mais antigo, que é o que já está
 * apontado pelos outros tópicos.
 * ===================================================================== */
function jurUnir(idFica, idVai) {
  /* MEXE NO OBJETO GUARDADO, e não na cópia que jurDe devolve: a leitura
   * é feita do localStorage a cada chamada, então alterar o retorno de
   * jurDe muda uma cópia que ninguém mais vai ver. */
  const tudo = jurLerTudo();
  const a = tudo[String(idFica)], b = tudo[String(idVai)];
  if (!a || !b || a.id === b.id) return null;
  const tA = String(a.tese || "").trim(), tB = String(b.tese || "").trim();
  const extra = [];
  if (tB && jurChaveComparavel(tB) !== jurChaveComparavel(tA)) {
    extra.push(t("jur_unir_veio", { t: jurTitulo(b) }));
    extra.push(tB);
  }
  const txB = String(b.texto || "").trim();
  if (txB && txB !== String(a.texto || "").trim()) {
    extra.push(t("jur_unir_ementa", { t: jurTitulo(b) }));
    extra.push(txB);
  }
  if (extra.length) {
    a.texto = String(a.texto || "").replace(/\s*$/, "")
      + (String(a.texto || "").trim() ? "\n\n" : "") + extra.join("\n");
  }
  /* os campos que faltavam de um lado vêm do outro: unir tem de somar */
  const confA = Array.isArray(a.aConferir) ? a.aConferir.slice() : [];
  ["tribunal", "classe", "numero", "data", "orgao", "relator", "fonte", "precedentes", "concurso"]
    .forEach((k) => {
      if (!String(a[k] || "").trim() && b[k]) {
        a[k] = b[k];
        /* o campo que veio do outro lado leva a marca dele junto */
        if ((b.aConferir || []).indexOf(k) >= 0 && confA.indexOf(k) < 0) confA.push(k);
      }
    });
  a.aConferir = confA;
  (b.topicos || []).forEach((c) => {
    if (!(a.topicos || []).some((x) => jurChaveComparavel(x) === jurChaveComparavel(c))) {
      a.topicos = (a.topicos || []).concat([c]);
    }
  });
  a.tocado = new Date().toISOString();
  delete tudo[String(b.id)];
  if (!jurGravarTudo(tudo)) return null;
  return a;
}

/* =====================================================================
 * O PROMPT QUE PREENCHE OS CAMPOS
 *
 * O extrator de texto acerta o que está escrito com rótulo — classe,
 * número, data, órgão. O que ele não sabe fazer é ler trinta linhas de
 * ementa e dizer, em três, o que aquilo decidiu. Isso é leitura, e é
 * para isso que a IA serve aqui.
 *
 * A REGRA QUE ESTE PROMPT CARREGA, e que é o motivo de ele existir na
 * forma em que está: a IA preenche o RESUMO e NÃO reescreve a tese.
 * Tese é proposição jurídica — uma paráfrase que troca "lei
 * complementar" por "lei ordinária", ou que perde um "não", vira
 * resposta errada memorizada, e memorizada com a confiança de quem
 * copiou do tribunal. O resumo é explicação, e explicação pode ser
 * escrita com outras palavras sem custo nenhum.
 *
 * A RESPOSTA VEM EM JSON porque o app já sabe lê-lo (jurDoJson), e
 * porque campo nomeado não se confunde: "tese" no lugar de "resumo" é
 * um erro que um formato livre esconderia.
 * ===================================================================== */
function jurPromptPreencher(texto, tituloTopico, campos) {
  const t2 = String(texto || "").trim();
  if (!t2) return "";
  return jurPromptIA({ topico: tituloTopico, texto: t2, campos });
}

/* =====================================================================
 * UM PEDIDO SÓ À IA, MONTADO A PARTIR DO QUE EXISTE
 *
 * Eram dois textos com contratos opostos. O de ENTRADA dizia "não deduza
 * número, data nem relator"; o de COMPLETAR dizia "preencha data, órgão,
 * relator e fonte" — e, dado só o título do julgado, isso só se responde
 * de memória. Quem colou uma frase solta da Súmula Vinculante 29 precisou
 * dos dois em sequência, e o segundo devolveu de memória uma data, uma
 * fonte e um "relator" que não conferem com o que os sítios oficiais
 * publicam — gravados no julgado com a mesma cara do que veio do texto.
 *
 * AGORA UM PEDIDO, UM FORMATO, UMA LEITURA. O estado de quem pede (o
 * formulário na entrada, o julgado guardado no completar) entra pelo
 * mesmo montador, e a resposta tem dois blocos:
 *   · "do_texto"   — só o que está escrito no texto colado;
 *   · "de_memoria" — só a IDENTIDADE (tribunal, classe, número), a menos
 *                    que a pessoa peça mais (opc.memoria === "tudo");
 * e a IA diz de que TIPO é o texto que recebeu (ementa, enunciado
 * oficial, paráfrase de terceiros…). Uma frase de resumo copiada como
 * "tese" deixa de passar por transcrição do tribunal.
 *
 * O prompt PEDE isso; quem GARANTE é o app (jurVerificarNoTexto). Rodar a
 * régua no que volta é o que torna a regra "não invente" verificável.
 *
 * estado: { topico, texto, tese, resumo, campos:{tribunal,classe,numero,
 *   data,orgao,relator,fonte}, tags, titulo }
 * ===================================================================== */
function jurPromptIA(estado, opc) {
  const e = estado || {};
  const o = opc || {};
  const campos = e.campos || {};
  const tem = JUR_CAMPOS_META
    .filter((c) => c.k !== "resumo" && String(campos[c.k] || "").trim())
    .map((c) => t(c.i) + ": " + String(campos[c.k]).trim());
  if (String(campos.precedentes || "").trim()) {
    tem.push(t("jur_f_precedentes") + ": " + String(campos.precedentes).trim());
  }
  const tags = e.tags || [];
  if (tags.length) tem.push(t("jur_f_tags") + ": " + tags.join(", "));
  const resumo = String(e.resumo || "").trim();
  const falta = JUR_CAMPOS_META
    .filter((c) => c.k === "resumo" ? !resumo : !String(campos[c.k] || "").trim())
    .map((c) => c.k);
  if (!tags.length) falta.push("tags");
  if (e.pedirPrecedentes && !String(campos.precedentes || "").trim()) falta.push("precedentes");
  const tudo = o.memoria === "tudo";
  const vals = {
    tp: e.topico || "",
    tit: e.titulo || [campos.tribunal, campos.classe, campos.numero]
      .filter(Boolean).join(" ") || "(?)",
    tem: tem.length ? tem.join("\n") : t("jur_nada_preenchido"),
    falta: falta.length ? falta.join(", ") : t("jur_nada_faltando"),
    txt: String(e.texto || "").trim().slice(0, 6000) || "(vazio)",
    tese: String(e.tese || "").trim() || "(vazia)",
    resumo: resumo || "(vazio)",
    schema_memoria: t(tudo ? "jur_prompt_mem_tudo_schema" : "jur_prompt_mem_ident_schema"),
    regra_memoria: t(tudo ? "jur_prompt_mem_tudo_regra" : "jur_prompt_mem_ident_regra"),
  };
  /* UMA PASSADA SÓ: o texto colado pode conter "{tese}" ou "{resumo}", e
   * substituir marcador por marcador, em sequência, reescreveria o que veio
   * de fora dentro do que já foi montado */
  /* VÁRIOS JULGADOS: quando "separar" está ligado o pedido é outro — um objeto por julgado, na ordem do texto */
  if (o.separar) {
    vals.txt = String(e.texto || "").trim().slice(0, 9000) || "(vazio)";
    return t("jur_prompt_lote").replace(/\{(\w+)\}/g,
      (m, k) => (Object.prototype.hasOwnProperty.call(vals, k) ? vals[k] : m));
  }
  return t("jur_prompt_unico").replace(/\{(\w+)\}/g,
    (m, k) => (Object.prototype.hasOwnProperty.call(vals, k) ? vals[k] : m));
}

/* =====================================================================
 * O JULGADO JÁ GUARDADO, INCOMPLETO
 *
 * O prompt de cima serve à ENTRADA: existe uma ementa colada, e a IA a
 * lê. Depois de guardado o cenário é outro e mais comum do que parece —
 * a ementa foi colada pela metade, ou nem foi colada (a tese foi
 * escrita à mão), e sobraram seis campos vazios: classe, data, órgão,
 * fonte, e nenhum assunto.
 *
 * Isso não é cosmético. Sem classe e número o julgado não se identifica
 * na busca; sem assunto ele não se cruza com os outros; sem data não se
 * sabe se foi superado. E, principalmente: o texto guardado pode estar
 * torto — o resumo desta base tem "tetos teto diferenciados", que
 * entrou na gravação e ninguém releu.
 *
 * DUAS TAREFAS NUM PEDIDO SÓ, e é de propósito. "Complete o que falta"
 * e "confira o que está escrito" olham o mesmo texto; separá-los em
 * dois botões faria a pessoa colar a mesma ementa duas vezes numa IA.
 *
 * O QUE ELE NUNCA PEDE: reescrever a tese. A regra é a mesma do outro
 * prompt e pelo mesmo motivo — tese parafraseada é resposta errada
 * decorada. Erro NA TESE é APONTADO, com o trecho e o problema, para
 * quem estuda decidir; nunca corrigido por conta própria.
 * ===================================================================== */
const JUR_CAMPOS_META = [
  { k: "tribunal", i: "jur_f_tribunal" },
  { k: "classe", i: "jur_f_classe" },
  { k: "numero", i: "jur_f_numero" },
  { k: "data", i: "jur_f_data" },
  { k: "orgao", i: "jur_f_orgao" },
  { k: "relator", i: "jur_f_relator" },
  { k: "fonte", i: "jur_f_fonte" },
  { k: "resumo", i: "jur_f_resumo" },
];

/* Quais campos estão vazios. "tags" entra pela contagem e não pelo
 * valor: uma lista vazia é falsy só depois de se olhar o comprimento —
 * e `[]` sozinho é verdadeiro, que é como uma checagem descuidada
 * concluiria que o julgado tem assunto. */
/* súmula (vinculante ou não), tema repetitivo e repercussão geral nascem de
 * processos anteriores; é para eles que "precedentes" faz sentido */
function jurTemPrecedentes(j) {
  if (!j) return false;
  const cat = j.categoria || jurCategoria(j.classe);
  return /S[U\u00da]MULA|REPETITIVO|REPERCUSS/i.test(cat || "");
}

/* (v18.94.0) SÚMULA (vinculante ou não) NÃO TEM RELATOR: o pedido à IA já diz isso, e cobrar o campo deixava o
 * "🩹 completar" aceso para sempre em toda súmula. */
function jurEhSumula(j) {
  if (!j) return false;
  return /S[UÚ]MULA/i.test(String(j.categoria || "")) || /^s[uú]mula/i.test(String(j.classe || "").trim());
}

function jurFaltando(j) {
  if (!j) return [];
  const ehSum = jurEhSumula(j);
  const falta = JUR_CAMPOS_META
    .filter((c) => !(ehSum && c.k === "relator") && !String(j[c.k] || "").trim())
    .map((c) => c.k);
  /* PRECEDENTES SÓ SE COBRAM DE SÚMULA E TEMA: um acórdão isolado não
   * tem "processos que o originaram", e contar o campo como vazio em todo
   * julgado inflaria o "faltam N" de quem nunca teria o que preencher. */
  if (jurTemPrecedentes(j) && !String(j.precedentes || "").trim()) falta.push("precedentes");
  if (!(jurTagsDe(j) || []).length) falta.push("tags");
  return falta;
}

/* =====================================================================
 * DOIS PROCESSOS NUMA FICHA SÓ
 *
 * O CASO REAL: "551/RJ e 938.538 AgR/ES" — dois julgados do STF viraram
 * um número só. Data, órgão e relator descrevem UMA decisão; juntar duas
 * nesta mesma ficha deixa esses três campos sem resposta certa para
 * sempre — não é falha de prompt nem de IA, "completar" vai (com razão)
 * recusar todos os três, porque não existe uma data única para dois
 * julgamentos diferentes. Foi exatamente o que aconteceu ao pedir para
 * completar este julgado: a IA devolveu os três vazios e explicou por
 * quê, em vez de inventar uma resposta.
 *
 * SÓ APONTA, NUNCA SEPARA SOZINHO — a mesma regra dos outros detectores
 * desta tela (jurFaltando, a conferência do "completar"): qual dos dois
 * leva a tese, que assuntos cada um leva, é decisão de quem estuda.
 *
 * O SINAL: um " e " (conjunção, palavra inteira — \b nas duas pontas
 * para não casar o "e" dentro de "AgRE" ou "Resp") entre dois números.
 * Não tenta reconhecer o FORMATO do número (variam demais entre
 * tribunais) — só que há dígito antes E depois da conjunção. */
const JUR_NUMERO_DUPLO = /\d.*\be\b.*\d/i;
function jurPareceDoisProcessos(j) {
  return !!(j && j.numero && JUR_NUMERO_DUPLO.test(String(j.numero)));
}

function jurPromptCompletar(j, tituloTopico, opc) {
  if (!j) return "";
  const campos = {};
  JUR_CAMPOS_META.forEach((c) => { campos[c.k] = j[c.k]; });
  campos.precedentes = j.precedentes;
  return jurPromptIA({
    pedirPrecedentes: jurTemPrecedentes(j),
    topico: tituloTopico || (j.topicos || [])[0] || "",
    titulo: jurTitulo(j),
    texto: String(j.texto || "").slice(0, 4000),
    tese: j.tese, resumo: j.resumo, campos,
    tags: jurTagsDe(j) || [],
  }, opc);
}

/* =====================================================================
 * MELHORAR SÓ O RESUMO — nunca a tese
 *
 * "Completar e conferir" (acima) preenche o que falta e aponta erro,
 * sem reescrever nada. Este é o prompt que FALTAVA: quando o resumo
 * está preenchido mas mal escrito, a única saída até aqui era reescrever
 * à mão. Tese e ementa entram como CONTEXTO — para a IA entender do que
 * o julgado trata — mas a regra que vale em todo prompt desta tela vale
 * aqui também: tese é transcrição do tribunal, nunca reescrita. Por
 * isso o prompt pede texto simples, não JSON — é UM campo só, e cada
 * chave a mais no formato é uma chance a mais de a IA errar o que
 * devolver. */
function jurPromptMelhorar(tituloTopico, tese, ementa, resumo) {
  return t("jur_prompt_melhorar", {
    tp: tituloTopico || "",
    tese: String(tese || "").trim() || "(vazia)",
    ementa: String(ementa || "").trim().slice(0, 3000) || "(não guardei a ementa)",
    resumo: String(resumo || "").trim() || "(vazio)",
  });
}

/* =====================================================================
 * APLICAR A RESPOSTA SEM APAGAR O QUE JÁ EXISTIA
 *
 * Esta é a metade perigosa. Uma IA que devolve o objeto inteiro — com
 * os campos que ela leu E os que ela deduziu — sobrescreveria a tese
 * conferida à mão por uma transcrição aproximada, e o estrago só
 * apareceria na prova.
 *
 * Então a regra é dura e vale para TODOS os campos: campo com conteúdo
 * fica como está. O que a resposta traz para um campo já preenchido
 * não é gravado — vira aviso, e quem estuda decide.
 *
 * Devolve { mudou:[...], ignorados:[...] } para a tela poder dizer o
 * que aconteceu. Gravação silenciosa aqui seria pedir fé.
 * ===================================================================== */
/* =====================================================================
 * O JSON QUE VEM COM ROUPA EM VOLTA
 *
 * QUATRO RECUSAS SEGUIDAS NO REGISTRO DO USUÁRIO, todas "não era JSON",
 * e o objeto estava lá. O que vem de uma IA quase nunca vem limpo: vem
 * dentro de uma cerca de markdown (```json … ```), ou com uma frase de
 * cortesia antes ("Claro! Aqui está o JSON:"), ou com um parágrafo
 * depois. O prompt pede sem nada disso e as IAs desobedecem — todas,
 * o tempo todo.
 *
 * Recusar isso é fazer a pessoa editar texto à mão para agradar o
 * programa. O trabalho de achar as chaves é do app: tirar a cerca e
 * pegar do primeiro "{" ao último "}" resolve os três casos com duas
 * linhas.
 *
 * NÃO É "TENTAR CONSERTAR JSON QUEBRADO". Se o que está entre as chaves
 * não for JSON válido, continua sendo recusado — inventar vírgula que
 * falta produziria um objeto que ninguém escreveu, e campos errados
 * entrando calados num julgado é pior que uma recusa clara.
 * ===================================================================== */
function jurJsonDoTexto(bruto) {
  let t2 = String(bruto || "").trim();
  if (!t2) return null;
  /* a cerca de markdown, com ou sem a palavra "json" na abertura */
  t2 = t2.replace(/^```[a-zA-Z]*\s*/, "").replace(/\s*```$/, "").trim();
  const tenta = (x) => {
    try {
      const v = JSON.parse(x);
      return (v && typeof v === "object" && !Array.isArray(v)) ? v : null;
    } catch (e) { return null; }
  };
  const direto = tenta(t2);
  if (direto) return direto;
  /* do primeiro "{" ao último "}": cobre a frase antes e o parágrafo
   * depois de uma vez só */
  const a = t2.indexOf("{");
  const b = t2.lastIndexOf("}");
  if (a >= 0 && b > a) return tenta(t2.slice(a, b + 1));
  return null;
}

/* =====================================================================
 * QUANDO NÃO DEU: DIZER ONDE, NÃO SÓ QUE DEU ERRADO
 *
 * O CASO REAL: a IA citou a própria tese oficial (que já vem entre aspas
 * no enunciado do tribunal) dentro de "sugestao", sem escapar as aspas
 * internas com \". O JSON quebrava, jurJsonDoTexto recusava a resposta
 * inteira, e a única coisa na tela era a mesma frase fixa — a pessoa não
 * tinha como saber SE colou a coisa errada, SE a resposta veio cortada,
 * ou ONDE, no meio de um texto longo, a sintaxe quebrou.
 *
 * O JSON.parse do próprio motor já sabe a posição exata onde desistiu de
 * entender ("... at position N") — só falta perguntar a ele. Chamada só
 * DEPOIS que jurJsonDoTexto já devolveu null: continua "SÓ APONTA", nunca
 * tenta consertar nada — só descreve com mais precisão o que já foi
 * recusado, para a pessoa corrigir com a própria mão.
 * ===================================================================== */
function jurDiagnosticoJson(bruto) {
  const s = String(bruto || "");
  if (!s.trim()) return { motivo: "vazio" };
  const a = s.indexOf("{");
  if (a < 0) return { motivo: "sem_chaves" };
  const b = s.lastIndexOf("}");
  if (b <= a) return { motivo: "sem_fechamento", ini: a, fim: s.length };
  const fatia = s.slice(a, b + 1);
  let erro = null;
  try { JSON.parse(fatia); } catch (e) { erro = e; }
  /* parseou aqui, mas jurJsonDoTexto tinha recusado (array, string solta
   * etc.) — não há uma posição de erro para apontar */
  if (!erro) return { motivo: "outro" };
  const msg = String(erro.message || "");
  if (/Unexpected end of JSON input/.test(msg)) return { motivo: "sem_fechamento", ini: a, fim: s.length };
  const m = /position (\d+)/.exec(msg);
  if (!m) return { motivo: "outro" };
  const posAbs = a + Number(m[1]);
  const linha = s.slice(a, posAbs).split("\n").length;
  const trecho = s.slice(Math.max(a, posAbs - 24), Math.min(b + 1, posAbs + 24))
    .replace(/\s+/g, " ").trim();
  /* ASPAS FECHANDO CEDO DEMAIS: o caractere logo onde o parser desistiu
   * não é vírgula, chave, colchete, aspas nem espaço — é texto solto, o
   * padrão exato de "uma aspas interna fechou o valor sem querer e o
   * resto do texto citado sobrou de fora". Vírgula faltando entre dois
   * campos aponta para uma aspas (o início do próximo campo), não para
   * uma letra — por isso o teste exclui "\"". */
  const seguinte = s[posAbs];
  const aspas = seguinte !== undefined && !/[\s,}\]"]/.test(seguinte);
  return { motivo: "sintaxe", ini: posAbs, fim: Math.min(s.length, posAbs + 1),
    linha, trecho, causa: aspas ? "aspas" : "outro" };
}

function jurCompletar(id, dados) {
  const j = jurDe(id);
  if (!j || !dados || typeof dados !== "object") {
    return { mudou: [], ignorados: [], ok: false };
  }
  const plano = jurAchatar(dados);
  const vindo = {
    tribunal: plano.tribunal, classe: plano.classe, numero: plano.numero,
    data: plano.data_julgamento || plano.data, orgao: plano.orgao,
    relator: plano.relator, fonte: plano.fonte, resumo: plano.resumo,
    categoria: plano.categoria,
    precedentes: Array.isArray(plano.precedentes)
      ? plano.precedentes.join("; ") : plano.precedentes,
  };
  /* O QUE A IA LEMBROU só entra onde o texto não trouxe nada — e
   * a verificação logo abaixo o marca "a conferir" se o texto não o
   * confirmar. Nunca substitui campo já preenchido. */
  const mem = jurDeMemoria(dados);
  JUR_CAMPOS_VERIFICAVEIS.forEach((k) => {
    if (!String(vindo[k] === undefined || vindo[k] === null ? "" : vindo[k]).trim() && mem[k]) {
      vindo[k] = mem[k];
    }
  });
  const mudou = [], ignorados = [];
  const novo = {};
  Object.keys(vindo).forEach((k) => {
    const v = String(vindo[k] === undefined || vindo[k] === null ? "" : vindo[k]).trim();
    if (!v) return;
    if (String(j[k] || "").trim()) {
      /* só conta como conflito se for DIFERENTE: a IA repetir o que já
       * está lá é o caso comum, e anunciá-lo como "ignorei" faria a
       * pessoa procurar um problema que não existe */
      if (String(j[k]).trim() !== v) ignorados.push(k);
      return;
    }
    novo[k] = v;
    mudou.push(k);
  });
  /* ASSUNTOS SE SOMAM, não se substituem: são o único campo em que a
   * sugestão da IA e o que a pessoa escreveu podem conviver. */
  const sug = Array.isArray(dados.assuntos) ? dados.assuntos
    : (Array.isArray(dados.tags) ? dados.tags : []);
  if (sug.length) {
    const atuais = jurTagsDe(j) || [];
    const juntas = atuais.slice();
    sug.forEach((tg) => {
      const s = String(tg || "").trim();
      if (!s) return;
      if (!juntas.some((x) => jurTagNormal(x) === jurTagNormal(s))) juntas.push(s);
    });
    if (juntas.length > atuais.length) { novo.tags = juntas; mudou.push("tags"); }
  }
  /* A TESE NUNCA ENTRA AQUI. Nem vazia: uma tese "transcrita" por quem
   * não tem a ementa na frente é invenção, e inventada ela seria
   * decorada exatamente como se fosse do tribunal. */
  if (!mudou.length) return { mudou: [], ignorados, aConferir: [], ok: true };
  /* CADA CAMPO NOVO É CONFERIDO NO TEXTO GUARDADO (ementa e tese). O que
   * não aparece lá fica "a conferir" — ver jurVerificarNoTexto. */
  const novos = {};
  JUR_CAMPOS_VERIFICAVEIS.forEach((k) => { if (novo[k]) novos[k] = novo[k]; });
  const ver = jurVerificarNoTexto(novos,
    [j.texto, j.tese].filter(Boolean).join("\n"));
  const antes = Array.isArray(j.aConferir) ? j.aConferir : [];
  const juntas = antes.slice();
  ver.aConferir.forEach((k) => { if (juntas.indexOf(k) < 0) juntas.push(k); });
  novo.aConferir = juntas;
  novo.id = j.id;
  return { mudou, ignorados, aConferir: ver.aConferir, ok: !!jurGravar(novo) };
}

/* =====================================================================
 * O PROMPT: "estes julgados dizem a mesma coisa?"
 *
 * Ele existe para o caso em que a aritmética não responde — dois
 * julgados sem número, números diferentes que decidiram a mesma tese, o
 * acórdão e a súmula que dele nasceu.
 *
 * ELE NÃO UNE NADA. Devolve uma leitura, e unir continua sendo um
 * toque seu num botão. É a mesma regra do resto do aplicativo: a IA
 * ordena e sugere, quem decide é quem estuda — inclusive porque uma
 * resposta errada aqui funde duas teses distintas num registro só, e
 * isso não se desfaz no dia da prova.
 * ===================================================================== */
function jurPromptComparar(lista) {
  const L = (lista || []).filter(Boolean);
  if (L.length < 2) return "";
  const blocos = L.map((j, i) => [
    "[" + (i + 1) + "] " + (jurTitulo(j) || t("jur_sem_titulo")),
    (j.data ? String(j.data).split("-").reverse().join("/") + " · " : "")
      + (j.orgao || ""),
    String(j.tese || j.texto || "").replace(/\s+/g, " ").slice(0, 900),
  ].filter((x) => String(x).trim()).join("\n"));
  return t("jur_prompt_texto", { n: L.length, blocos: blocos.join("\n\n") });
}

/* =====================================================================
 * O CONSERTO DO QUE JÁ ESTÁ GUARDADO
 *
 * Corrigir a ENTRADA não conserta o que entrou antes dela. Os julgados
 * salvos enquanto o defeito existia têm o objeto JSON gravado no campo
 * do texto — e é ele que o "ver ementa completa" mostra, com chaves e
 * aspas, e que o botão de copiar exporta.
 *
 * Isto roda uma vez, no arranque, e é DIFERENTE de reescrever a tela:
 * ali (o negrito do markdown) a decisão certa foi desenhar melhor e não
 * tocar no dado, porque o dado estava certo e só a exibição estava
 * feia. Aqui o dado está errado: JSON não é ementa. Uma coisa é mostrar
 * bem o que está guardado; outra é guardar o que não devia.
 *
 * O QUE ELE NUNCA FAZ: sobrescrever campo que já tem conteúdo. A tese e
 * o resumo são texto de estudo — se a pessoa corrigiu algum, a correção
 * dela vale mais que o JSON. Só campo VAZIO é preenchido, e o resto do
 * JSON é descartado depois que tudo o que ele tinha de útil saiu de lá.
 * ===================================================================== */
function jurEhJson(txt) {
  /* SEM GUARDA DE PRIMEIRO CARACTERE, pelo mesmo motivo de jurDoJson: o
   * JSON.parse já recusa uma ementa, e um número ou uma string solta
   * reprovam no teste de objeto. Guarda que não guarda nada engana quem
   * lê depois.
   * Tolerante à cerca de markdown e à frase de cortesia em volta (jurJsonDoTexto): uma resposta assim era tomada por
   * ementa e entrava inteira na tese. */
  try {
    const o = JSON.parse(String(txt || "").trim());
    return !!o && typeof o === "object";
  } catch (e) { return !!jurJsonDoTexto(txt); }
}

/* A IDENTIDADE DE UM JULGADO A PARTIR DE UMA FRASE ("Recurso Extraordinário 582.461/SP do STF (Tema 214…)").
 * O extrator de ementas põe "Tema" na frente de "RE" (numa ementa de tema, o tema é o assunto); numa frase que NOMEIA o
 * julgado, o que identifica é o PROCESSO, e o tema é só um apelido dele. Por isso aqui o processo vem primeiro, e os
 * nomes por extenso viram sigla. Só sugere: quem usa marca "a conferir". */
const JUR_NOMES_CLASSE = [
  [/recurso extraordin[aá]rio com agravo/i, "ARE"], [/recurso extraordin[aá]rio/i, "RE"],
  [/a[cç][aã]o direta de inconstitucionalidade por omiss[aã]o/i, "ADO"], [/a[cç][aã]o direta de inconstitucionalidade/i, "ADI"],
  [/a[cç][aã]o declarat[oó]ria de constitucionalidade/i, "ADC"],
  [/argui[cç][aã]o de descumprimento de preceito fundamental/i, "ADPF"],
  [/recurso especial/i, "REsp"],
];
function jurIdentificarProcesso(frase) {
  const f = String(frase || "");
  const out = { tribunal: "", classe: "", numero: "", tema: "" };
  const tri = JUR_TRIBUNAIS.filter((s) => new RegExp("(^|[^A-Za-z])" + s + "([^A-Za-z0-9]|$)").test(f))[0];
  if (tri) out.tribunal = tri;
  const num = "\\s*(?:n?[º°.]?\\s*)?(\\d[\\d.\\-/]*)";
  const limpa = (n) => String(n).replace(/[.\-/]+$/, "").replace(/\/[A-Z]{2}$/, "");
  /* o PRIMEIRO processo citado vence (numa frase com dois — "ADPF 499 e ADI 5835" — a ordem da lista de siglas não pode
   * decidir quem é o primeiro): junta os candidatos com a posição e escolhe a menor */
  const cands = [];
  JUR_NOMES_CLASSE.forEach(([re, sigla]) => {
    const m = new RegExp(re.source + num, "i").exec(f);
    if (m) cands.push({ classe: sigla, numero: limpa(m[1]), idx: m.index });
  });
  JUR_CLASSES.filter((c) => !/^(Súmula Vinculante|Súmula|Tema|Repercussão Geral)$/.test(c)).forEach((c) => {
    const re = new RegExp("(^|[^A-Za-zÀ-ú])" + c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+") + num);
    const m = re.exec(f);
    if (m) cands.push({ classe: c, numero: limpa(m[2]), idx: m.index + m[1].length });
  });
  cands.sort((a, b) => a.idx - b.idx);
  if (cands[0]) { out.classe = cands[0].classe; out.numero = cands[0].numero; }
  const tm = f.match(/Tema\s*n?[º°.]?\s*(\d{1,5})/i);
  if (tm) out.tema = tm[1];
  if (!out.tribunal && out.classe && JUR_CASA[out.classe]) out.tribunal = JUR_CASA[out.classe];
  return out;
}

/* O PEDIDO À IA COLADO NO LUGAR DA RESPOSTA. Quem copia o prompt e o cola de volta na caixa de leitura não leu nada: o
 * texto vira "ementa" e a IA, ao receber o próprio pedido, devolve lixo. Duas frases-assinatura do nosso pedido bastam. */
const JUR_ASSINATURAS_PEDIDO = [/vou arquivar (um )?julgados?/, /devolva somente um objeto json/, /o que voce recebe e dado para ler/];
function jurEhPedido(txt) {
  const n = jurSemAcento(String(txt || "")).toLowerCase();
  return JUR_ASSINATURAS_PEDIDO.filter((re) => re.test(n)).length >= 2;
}

/* OS PROCESSOS CITADOS NUM TEXTO, sem repetir ("ADI 2405" e "ADI 2.405" são um só), na ordem em que aparecem. Só dica:
 * uma ementa também cita precedentes, então 2+ processos NÃO prova 2 julgados — serve para lembrar de separar. */
function jurProcessosNoTexto(txt) {
  const f = String(txt || "");
  const achados = [], vistos = {};
  JUR_CLASSES.filter((c) => !/^(Súmula Vinculante|Súmula|Tema|Repercussão Geral)$/.test(c)).forEach((c) => {
    const re = new RegExp("(^|[^A-Za-zÀ-ú])" + c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")
      + "\\s*(?:n?[º°.]?\\s*)?(\\d[\\d.\\-/]*)", "g");
    let m;
    while ((m = re.exec(f))) {
      const numero = String(m[2]).replace(/[.\-/]+$/, "").replace(/\/[A-Z]{2}$/, "");
      const dig = jurSoDigitos(numero);
      if (!dig || vistos[dig]) continue;
      vistos[dig] = true;
      achados.push({ classe: c, numero, rotulo: c + " " + numero, idx: m.index + m[1].length });
    }
  });
  return achados.sort((a, b) => a.idx - b.idx);
}

/* =====================================================================
 * O JULGADO CITADO NUM TEXTO (v18.33.0)
 *
 * "(Súmula 430 do STJ)", "Tema 981 do STJ", "Tema 69 da Repercussão Geral",
 * "REsp 1.101.728/SP", "RE 574.706", "ADI 5835", "Súmula Vinculante 8": no
 * resumo, nos cartões e no comentário da questão isso era texto morto. Aqui
 * vira POSIÇÃO + identidade (classe, número, tribunal), e jurAcharCitado
 * procura o julgado GUARDADO que é aquele. Quem desenha faz o link.
 * ===================================================================== */
/* o ")" só entra quando a própria citação abriu o "(" — "(Súmula 430 do STJ)" não pode levar o parêntese de fora */
const JUR_TRIB_ALT = "(STF|STJ|TST|TSE|STM|TCU|TNU|CARF|TRF[1-6]|Supremo\\s+Tribunal\\s+Federal|Superior\\s+Tribunal\\s+de\\s+Justi[çc]a|Tribunal\\s+Superior\\s+do\\s+Trabalho|Repercuss[ãa]o\\s+Geral|RG|repetitivo)(?![A-Za-zÀ-ú])";
const JUR_RE_TRIB_DEPOIS = new RegExp("^\\s*(?:\\(\\s*" + JUR_TRIB_ALT + "\\s*\\)|(?:[,\\/–-]\\s*)?(?:d[oa]s?\\s+|pel[oa]\\s+)?" + JUR_TRIB_ALT + ")", "i");
function jurTribunalDepois(resto) {
  const m = String(resto || "").match(JUR_RE_TRIB_DEPOIS);
  if (!m) return { tribunal: "", len: 0 };
  const s = m[1] || m[2];
  let tr = s.toUpperCase();
  if (/supremo|repercuss|^rg$/i.test(s)) tr = "STF";
  else if (/superior\s+tribunal\s+de\s+justi|repetitivo/i.test(s)) tr = "STJ";
  else if (/superior\s+do\s+trabalho/i.test(s)) tr = "TST";
  return { tribunal: tr, len: m[0].length };
}

/* filtro barato antes do leitor completo: só textos com cara de citação de julgado passam */
const JUR_RE_RAPIDO = /S[úu]mula|\bTema\b|\bSV\b|\b(?:RE|ARE|REsp|AREsp|EREsp|ADI|ADC|ADPF|ADO|HC|RHC|MS|RMS|MI|Rcl|AgRg|AgInt|EDcl|IRDR|IAC|RR|AIRR|E-RR)\s*n?[º°.]?\s*\d/;
function jurTemCitacao(txt) { return JUR_RE_RAPIDO.test(String(txt || "")); }

function jurClasseChave(c) {
  const k = jurSemAcento(String(c || "")).toLowerCase().replace(/\s+/g, " ").trim();
  /* (v18.94.0) "Tema Repetitivo", "Tema de Repercussão Geral", "Repercussão Geral" e "Tema" são a mesma classe; "SV" é a
   * súmula vinculante. Sem isto, o julgado guardado como "Tema Repetitivo 1134" não era achado por "Tema 1134". */
  if (/^(tema( repetitivo| de repercussao geral| rg)?|repercussao geral|tema\/rg)$/.test(k)) return "tema";
  if (k === "sv") return "sumula vinculante";
  return k;
}

/* =====================================================================
 * AS IDENTIDADES DE UM JULGADO GUARDADO (v18.94.0)
 *
 * A pessoa guarda como dá: "Tema 1134 (REsp 1.914.902/SP)" num campo só, "863 / 827" (dois temas numa ficha),
 * "259.976 / 250.844" com classe "RE-AgR / RE", "2405/RS" (a UF colada). Cada julgado tem UMA OU MAIS identidades
 * {classe, numero}; a citação casa com qualquer uma delas. O que vem entre parênteses depois de um tema ou súmula é o
 * PROCESSO que o fixou — identidade também, marcada "paradigma": quem cita o REsp está citando aquele tema.
 * ===================================================================== */
function jurIdentidadesDe(j) {
  if (!j) return [];
  const out = [];
  const vistos = {};
  const poe = (classe, numero, paradigma) => {
    const cc = jurClasseChave(classe), n = jurNumChave(numero);
    if (!cc || !n || vistos[cc + "|" + n]) return;
    vistos[cc + "|" + n] = true;
    out.push({ classe, numero: n, cc, paradigma: !!paradigma });
  };
  /* (v19.6.0) O TEMA FIXADO NESTE PROCESSO, num campo próprio: "ARE 1.234.567" que fixou o "Tema 1140" é UM julgado com
   * DUAS identidades — quem cita o tema e quem cita o processo chegam ao mesmo lugar */
  jurTemaNums(j.tema).forEach((x) => poe("Tema", x));
  const classe = String(j.classe || "").trim();
  const numero = String(j.numero || "").trim();
  const cc = jurClasseChave(classe);
  /* os processos entre parênteses (e "Tema 1134" escrito dentro do próprio número) */
  const dentro = (numero.match(/\(([^)]*)\)/g) || []).join(" ");
  const fora = numero.replace(/\([^)]*\)/g, " ");
  if (cc === "tema" || cc === "sumula" || cc === "sumula vinculante") {
    const nums = fora.replace(/^\s*(tema|s[uú]mula( vinculante)?)\s*(n[º°o.]?)?/i, "")
      .split(/\s*(?:\/|;|,|\be\b)\s*/).map((x) => x.trim()).filter((x) => /^\d[\d.]*$/.test(x));
    nums.forEach((x) => poe(classe, x));
    if (dentro) jurProcessosNoTexto(dentro).forEach((p) => poe(p.classe, p.numero, true));
  } else if (classe) {
    /* "RE-AgR / RE" com "259.976 / 250.844": as partes andam juntas; "/RS" colado ao número é a UF, não separa */
    const classes = classe.split(/\s+\/\s+/);
    const numeros = fora.split(/\s+(?:\/|e)\s+/).map((x) => x.trim()).filter(Boolean);
    if (classes.length > 1 && classes.length === numeros.length) {
      classes.forEach((c, i) => poe(c.replace(/-AgR$/i, ""), numeros[i]));
    } else {
      numeros.forEach((x) => poe(classes[0], x));
    }
    if (dentro) jurProcessosNoTexto(dentro).forEach((p) => poe(p.classe, p.numero, true));
  }
  return out;
}
function jurNumChave(n) { return jurSoDigitos(n).replace(/^0+/, ""); }

/* =====================================================================
 * TEMA + PROCESSO NO MESMO JULGADO (v19.6.0)
 *
 * O RELATO: "o ARE está com vínculo mas o tema aparece para preencher; ao tentar vincular não consigo". O julgado guardado
 * era o processo (ARE, RE, REsp) e o tema que ele fixou não estava em lugar nenhum — a citação "Tema 1140" não achava
 * nada, e criar a partir dela gravava o processo que a IA devolveu e perdia o tema: o link continuava "não guardado".
 * Agora o julgado tem o campo TEMA ao lado de classe e número, e os dois são identidade.
 * ===================================================================== */
/* "1140", "Tema 1.140", "863 / 827" → ["1140"], ["863", "827"] */
function jurTemaNums(s) {
  return String(s || "").replace(/\([^)]*\)/g, " ").replace(/^\s*tema\s*(?:n[º°o.]?\s*)?/i, "")
    .split(/\s*(?:\/|;|,|\be\b)\s*/).map((x) => x.replace(/^\s*tema\s*/i, "").trim())
    .filter((x) => /^\d[\d.]*$/.test(x)).map(jurNumChave).filter(Boolean);
}
function jurEhTemaClasse(classe) { return jurClasseChave(classe) === "tema"; }
/* um processo (não súmula, não tema): é o que pode carregar um tema */
function jurEhProcessoClasse(classe) {
  const cc = jurClasseChave(classe);
  return !!cc && cc !== "tema" && cc !== "sumula" && cc !== "sumula vinculante";
}
/* o julgado guardado como "Tema 1134 (REsp 1.914.902/SP)" — tudo num campo — vira os dois campos nítidos:
 * {tema: "1134", classe: "REsp", numero: "1.914.902/SP"}. Só com UM tema e UM processo; senão null (fica como está). */
function jurSepararTemaProcesso(j) {
  if (!j || !jurEhTemaClasse(j.classe) || String(j.tema || "").trim()) return null;
  const num = String(j.numero || "");
  const temas = jurTemaNums(num);
  const dentro = (num.match(/\(([^)]*)\)/g) || []).join(" ");
  const procs = dentro ? jurProcessosNoTexto(dentro) : [];
  if (temas.length !== 1 || procs.length !== 1) return null;
  const uf = (dentro.match(new RegExp(procs[0].numero.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&") + "\\s*(\\/\\s*[A-Z]{2})(?![A-Za-z])")) || [])[1] || "";
  return { tema: temas[0], classe: procs[0].classe, numero: procs[0].numero + uf.replace(/\s+/g, "") };
}
/* a identidade para LER, em duas partes nítidas: {proc: "RE 1320054", tema: "1140"}. O guardado à moda antiga — "Tema 1134
 * (REsp 1.914.902/SP)" num campo só — também sai separado. */
function jurIdentPartes(j) {
  if (!j) return { proc: "", tema: "" };
  const sp = jurSepararTemaProcesso(j);
  const x = sp ? Object.assign({}, j, sp) : j;
  const proc = [x.classe, x.numero].filter((v) => String(v || "").trim()).join(" ");
  const tm = String(x.tema || "").trim() && !jurEhTemaClasse(x.classe) ? (jurTemaNums(x.tema).join(" / ") || String(x.tema).trim()) : "";
  return { proc, tema: tm };
}
/* "RE 1320054 · Tema 1140" (os dois, quando há os dois) */
function jurIdentTexto(j) {
  const p = jurIdentPartes(j);
  return [p.proc, p.tema ? "Tema " + p.tema : ""].filter(Boolean).join(" · ");
}

/* O TEMA E O PROCESSO CITADOS JUNTOS: "Tema 1140 (RE 1320054)", "Tema 211 do STF - RE 648.245", "RE 688.223 / Tema 590".
 * Cada citação de julgado ganha _par: a vizinha COMPLEMENTAR (um é tema, o outro é processo) separada só por pontuação —
 * é o mesmo precedente escrito duas vezes. Tema ao lado de tema, ou súmula, não formam par. */
const JUR_PAR_ENTRE = /^[\s\-–—\/,:;()]*(?:(?:d[ae]\s+)?(?:repercuss[ãa]o\s+geral|rg)\b[\s\-–—\/,:;()]*)?(?:(?:fixado|firmado|julgado)\s+no\s*)?$/i;
function jurParesTemaProcesso(txt, jcs) {
  const s = String(txt || "");
  const L = (jcs || []).filter((c) => c && c.classe && c.numero && !c.jurId).slice().sort((a, b) => a.ini - b.ini);
  const tipo = (c) => jurEhTemaClasse(c.classe) ? "tema" : jurEhProcessoClasse(c.classe) ? "proc" : "";
  for (let i = 0; i + 1 < L.length; i++) {
    const a = L[i], b = L[i + 1];
    const ta = tipo(a), tb = tipo(b);
    if (!ta || !tb || ta === tb) continue;
    if (a.tribunal && b.tribunal && a.tribunal !== b.tribunal) continue;
    if (!JUR_PAR_ENTRE.test(s.slice(a.fim, b.ini))) continue;
    const par = (x) => ({ classe: x.classe, numero: x.numero, tribunal: x.tribunal || "", texto: x.texto, ini: x.ini, fim: x.fim });
    if (!a._par) a._par = par(b);
    if (!b._par) b._par = par(a);
  }
  return jcs;
}

/* JUNTAR no julgado guardado a outra identidade do MESMO precedente, citada junto:
 *  · o julgado é o processo e a citação é o tema → o tema vai para o campo "tema";
 *  · o julgado é o tema e a citação é o processo → o processo vai para classe/número e o tema para o campo "tema".
 * Devolve {ok, j} ou {ok:false, motivo}. Nada é apagado: só se preenche o que faltava. */
function jurJuntarIdentidade(id, cit) {
  const j = jurDe(id);
  if (!j || !cit || !cit.numero) return { ok: false, motivo: "sem_dados" };
  if (cit.tribunal && j.tribunal && String(j.tribunal).toUpperCase() !== String(cit.tribunal).toUpperCase()) return { ok: false, motivo: "tribunal" };
  const n = jurNumChave(cit.numero);
  if (jurEhTemaClasse(cit.classe)) {
    if (!jurEhProcessoClasse(j.classe)) return { ok: false, motivo: "nao_e_processo" };
    const tem = jurTemaNums(j.tema);
    if (tem.indexOf(n) >= 0) return { ok: true, j, ja: true };
    if (tem.length) return { ok: false, motivo: "outro_tema", tema: String(j.tema) };
    const r = jurGravar({ id: j.id, tema: n });
    return r ? { ok: true, j: r } : { ok: false, motivo: "gravar" };
  }
  if (jurEhProcessoClasse(cit.classe)) {
    if (!jurEhTemaClasse(j.classe)) return { ok: false, motivo: "nao_e_tema" };
    const temas = jurTemaNums(j.numero);
    if (temas.length !== 1) return { ok: false, motivo: "varios_temas" };
    if (jurIdentidadesDe(j).some((x) => x.paradigma)) return { ok: false, motivo: "ja_tem_processo" };
    const r = jurGravar({ id: j.id, tema: temas[0], classe: cit.classe, numero: String(cit.numero).trim(),
      tribunal: j.tribunal || cit.tribunal || JUR_CASA[cit.classe] || "" });
    return r ? { ok: true, j: r } : { ok: false, motivo: "gravar" };
  }
  return { ok: false, motivo: "nao_complementar" };
}

function jurCitacoesNoTexto(texto) {
  const s = String(texto || "");
  const achados = [];
  const ok = (ini, fim, classe, numero, triPadrao) => {
    const td = jurTribunalDepois(s.slice(fim));
    achados.push({ ini, fim: fim + td.len, classe, numero, tribunal: td.tribunal || triPadrao || "",
      texto: s.slice(ini, fim + td.len) });
  };
  const ANTES = "(^|[^A-Za-zÀ-ú0-9])";
  const NUM = "\\s*(?:n[º°o.]?\\s*)?";
  let re, m;
  /* súmula vinculante (do STF) */
  /* (v18.52.0) o número pode vir com ponto de milhar ("Tema 1.093"): sem isto, virava "Tema 1" */
  const MIL = "(\\d{1,3}(?:\\.\\d{3})+|";
  re = new RegExp(ANTES + "(S[úu]mula\\s+Vinculante|SV)" + NUM + MIL + "\\d{1,4})(?!\\d)", "gi");
  while ((m = re.exec(s))) ok(m.index + m[1].length, m.index + m[0].length, "Súmula Vinculante", m[3], "STF");
  /* súmula (o tribunal vem depois: "do STJ", "/STF") */
  re = new RegExp(ANTES + "(S[úu]mula)" + NUM + MIL + "\\d{1,4})(?!\\d)", "gi");
  while ((m = re.exec(s))) ok(m.index + m[1].length, m.index + m[0].length, "Súmula", m[3], "");
  /* tema (repetitivo do STJ ou de repercussão geral do STF) */
  re = new RegExp(ANTES + "(Tema(?:\\s+(?:Repetitivo|de\\s+Repercuss[ãa]o\\s+Geral))?)" + NUM + MIL + "\\d{1,5})(?!\\d)", "gi");
  while ((m = re.exec(s))) {
    ok(m.index + m[1].length, m.index + m[0].length, "Tema", m[3], /repetitivo/i.test(m[2]) ? "STJ" : /repercuss/i.test(m[2]) ? "STF" : "");
  }
  /* processos: a classe em maiúsculas, como se escreve ("RE", não "re"), e um número de verdade (2+ dígitos) */
  JUR_CLASSES.filter((c) => !/^(Súmula Vinculante|Súmula|Tema|Repercussão Geral)$/.test(c)).forEach((c) => {
    const cl = c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    const r2 = new RegExp(ANTES + "(" + cl + ")" + NUM + "(\\d{1,3}(?:\\.\\d{3})+|\\d{2,})(?:\\s*\\/\\s*[A-Z]{2}(?![A-Za-z]))?(?!\\d)", "g");
    let mm;
    while ((mm = r2.exec(s))) ok(mm.index + mm[1].length, mm.index + mm[0].length, c, mm[3], JUR_CASA[c] || "");
  });
  /* "AgRg no REsp 123" também casou "REsp 123": fica a citação mais longa que começa antes */
  achados.sort((a, b) => a.ini - b.ini || (b.fim - b.ini) - (a.fim - a.ini));
  const out = [];
  achados.forEach((a) => { if (!out.some((o) => a.ini < o.fim && o.ini < a.fim)) out.push(a); });
  return out;
}

/* qual julgado GUARDADO é o citado: mesma classe e número (só os dígitos), tribunal compatível. Tema também casa
 * com o julgado que DIZ "Tema 69" (o RE que fixou a tese). Dois candidatos: os do tópico vencem; ainda dois, dúvida. */
function jurAcharCitado(c, lista, chave) {
  if (!c) return { julgado: null };
  /* ligado à mão a um julgado (citVinculosAplicarJur): é ele, sem procurar */
  if (c.jurId) return { julgado: jurDe(c.jurId) || null, fixo: true };
  const L = lista || jurLista();
  const cc = jurClasseChave(c.classe), n = jurNumChave(c.numero);
  if (!n) return { julgado: null };
  const triOk = (j) => !c.tribunal || !j.tribunal || String(j.tribunal).toUpperCase() === c.tribunal;
  let cand = [];
  const via = {};
  L.forEach((j) => {
    if (!triOk(j)) return;
    const hit = jurIdentidadesDe(j).find((x) => x.cc === cc && x.numero === n);
    if (hit) { cand.push(j); via[j.id] = hit.paradigma ? "paradigma" : "eh"; }
  });
  /* (v18.61.0) QUEM É VENCE QUEM SÓ CITA. O caso real: "Tema 981 do STJ" casava com o julgado do Tema 981 E com o do Tema
   * 962, porque o 962 MENCIONA o 981 no texto — e a pessoa via "2 julgados casam", como se um deles estivesse errado. A busca
   * pelo texto ("o RE que diz Tema 69") só vale quando nenhum guardado É aquele tema. */
  /* (v18.95.0) PELO CATÁLOGO OFICIAL: o texto cita "RE 593.849" e o guardado é o "Tema 201" (ou o contrário) — o
   * catálogo sabe que o RE é o processo que fixou o tema. Só quando nada guardado É a citação. */
  if (!cand.length && typeof jurCatEquivalentes === "function" && typeof jurCatPronto === "function" && jurCatPronto()) {
    const eq = jurCatEquivalentes({ cc, numero: n, tribunal: c.tribunal });
    L.forEach((j) => {
      if (cand.indexOf(j) >= 0) return;
      const tj = String(j.tribunal || "").toUpperCase();
      if (jurIdentidadesDe(j).some((x) => !x.paradigma && eq.some((e) => e.cc === x.cc && e.numero === x.numero && (!tj || e.tribunal === tj)))) {
        cand.push(j); via[j.id] = "catalogo";
      }
    });
  }
  if (cc === "tema" && !cand.length) {
    /* "Tema 1.093" escrito com ponto de milhar também conta (v18.52.0) */
    const re = new RegExp("\\bTema\\s*(?:n[º°o.]?\\s*)?0*" + n.split("").join("\\.?") + "(?!\\d)", "i");
    L.forEach((j) => {
      if (cand.indexOf(j) >= 0 || !triOk(j)) return;
      const onde = [j.tese, j.resumo, j.texto, j.precedentes, (j.tags || []).join(" ")].join(" ");
      if (re.test(onde)) { cand.push(j); via[j.id] = "cita"; }
    });
  }
  if (cand.length > 1 && chave) {
    const k = jurChaveComparavel(chave);
    const doT = cand.filter((j) => (j.topicos || []).some((x) => jurChaveComparavel(x) === k));
    if (doT.length) cand = doT;
  }
  /* quem É vence quem é só o paradigma entre parênteses, que vence quem só menciona */
  if (cand.length > 1) {
    const peso = { eh: 3, paradigma: 2, catalogo: 2, cita: 1 };
    const melhor = Math.max(...cand.map((j) => peso[via[j.id]] || 0));
    cand = cand.filter((j) => (peso[via[j.id]] || 0) === melhor);
  }
  if (cand.length === 1) return { julgado: cand[0], via: via[cand[0].id] || "eh" };
  if (cand.length > 1) return { julgado: null, ambiguos: cand };
  /* (v18.94.0) O MESMO PROCESSO, OUTRA DECISÃO: "AgRg no REsp 123" e o "REsp 123" guardado são o mesmo processo, mas não o
   * mesmo julgamento — não casa (seria dar a tese de um pelo outro), mas a prévia avisa que ele existe */
  const base = (k) => k.replace(/^(agrg|agint|edcl)( no| nos| na)? /, "");
  const parentes = L.filter((j) => triOk(j) && jurIdentidadesDe(j).some((x) => x.numero === n && base(x.cc) === base(cc)));
  return parentes.length ? { julgado: null, parentes } : { julgado: null };
}

function jurRepararJson() {
  const tudo = jurLerTudo();
  const ids = Object.keys(tudo);
  let consertados = 0;
  ids.forEach((id) => {
    const j = tudo[id];
    if (!j || !jurEhJson(j.texto)) return;
    const doJson = jurDoJson(j.texto);
    /* SEM CONSEGUIR LER, NÃO MEXE. Um JSON que o extrator não entende
     * pode ser outra coisa que alguém colou de propósito, e apagá-lo
     * seria destruir sem saber o quê. */
    if (!doJson) return;

    ["tribunal", "classe", "numero", "data", "orgao", "relator",
     "tese", "resumo", "categoria"].forEach((k) => {
      if (!String(j[k] || "").trim() && String(doJson[k] || "").trim()) {
        j[k] = doJson[k];
      }
    });
    if (!(j.tags || []).length && (doJson.tags || []).length) {
      j.tags = doJson.tags.slice();
    }
    /* e o texto vira a ementa limpa, ou nada */
    j.texto = String(doJson.texto || "").trim();
    consertados++;
  });
  if (consertados) {
    jurGravarTudo(tudo);
    try {
      reg("JURIS", "ementas em JSON consertadas",
          consertados + " julgado(s): o objeto JSON saiu do campo do "
          + "texto e o que faltava foi preenchido a partir dele");
    } catch (e) {}
  }
  return consertados;
}

/* =====================================================================
 * JM4 — A JURISPRUDÊNCIA CONTINUA VALENDO? (v18.42.0)
 *
 * Súmula cancelada, tema revisto, entendimento superado: a tese guardada
 * há um ano pode estar errada hoje, e nada no app dizia isso. Aqui: um
 * pedido à IA com a lista (tribunal, número, tese), a resposta em JSON
 * por julgado (vigente/alterada/superada/cancelada/nao_sei, tese atual,
 * fonte), a conferência antes de gravar e o desfazer. Campos novos, todos
 * opcionais (registro antigo continua igual): situacao, situacaoFonte,
 * situacaoNota, conferidoEm (AAAA-MM-DD) e teseAnterior.
 * "nao_sei" não grava nada — nem a data: não verificou, não conta.
 * ===================================================================== */
const JUR_SITUACOES = ["vigente", "alterada", "superada", "cancelada", "nao_sei"];
const JUR_REVER_DIAS = 180;

function jurHojeISO(hoje) {
  /* "AAAA-MM-DD" vale como está: new Date("2026-10-14") é meia-noite UTC, que no Brasil ainda é o dia 13 */
  if (typeof hoje === "string" && /^\d{4}-\d{2}-\d{2}$/.test(hoje)) return hoje;
  const d = hoje ? new Date(hoje) : new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

/* nunca verificado, ou verificado há mais de 180 dias */
function jurPrecisaRever(j, hoje) {
  if (!j) return false;
  if (!j.conferidoEm) return true;
  const a = new Date(String(j.conferidoEm) + "T00:00:00"), b = new Date(jurHojeISO(hoje) + "T00:00:00");
  if (isNaN(a)) return true;
  return Math.round((b - a) / 86400000) > JUR_REVER_DIAS;
}

/* superada, cancelada ou alterada: a tese guardada não é (só) o que vale hoje */
function jurForaDeVigor(j) {
  return !!j && (j.situacao === "superada" || j.situacao === "cancelada" || j.situacao === "alterada");
}

/* =====================================================================
 * (v18.62.0) CORRIGIR COM A IA OS JULGADOS COM PENDÊNCIA
 *
 * A varredura do backup de 17/10 achou: teses "de memória" (sem ementa,
 * vindas da IA) que são paráfrase e não o texto oficial — o Tema 962 dizia
 * "não pode atingir o sócio-gerente que não exercia a administração…", a
 * tese firmada fala do sócio que "dele regularmente se retirou"; a Súmula
 * 160 trocou "Município" por "Poder Executivo" —, campos "a conferir"
 * (data, órgão) e um repetido. Aqui: as pendências de cada julgado, um
 * pedido à IA pela tese OFICIAL copiada da fonte (não reescrita), a
 * leitura da resposta com o antes × depois de cada campo, e a aplicação
 * com recibo. O selo "de memória" FICA (a IA também erra): a ficha passa a
 * dizer "corrigido pela IA em DD/MM", com a fonte, até a pessoa conferir.
 * ===================================================================== */
function jurPendencias(j, lista) {
  const p = [];
  if (!j) return p;
  if (j.deMemoria) p.push("memoria");
  if ((Array.isArray(j.aConferir) ? j.aConferir : []).length) p.push("conferir");
  if (jurIguaisA(j, lista || jurLista()).length) p.push("repetido");
  return p;
}
function jurComPendencia(lista) {
  const L = lista || jurLista();
  return L.filter((j) => jurPendencias(j, L).length);
}
function jurCorrecaoPedido(lista) {
  const linhas = (lista || []).map((j) => {
    const conf = (Array.isArray(j.aConferir) ? j.aConferir : []);
    return "- id: " + j.id + " | " + [j.tribunal, [j.classe, j.numero].filter(Boolean).join(" ")].filter(Boolean).join(" ")
      + " | tese guardada: " + String(j.tese || j.resumo || "—").replace(/\s+/g, " ").trim()
      + (j.data ? " | data: " + j.data : "") + (j.orgao ? " | órgão: " + j.orgao : "")
      + (conf.length ? " | a conferir: " + conf.join(", ") : "") + (j.deMemoria ? " | (veio da memória de uma IA, sem ementa)" : "");
  });
  return t("jur_corrigir_prompt", { lista: linhas.join("\n") });
}
function jurCorrecaoLer(bruto, lista) {
  const txt = String(bruto || "").trim();
  if (!txt) return { est: "vazio", itens: [] };
  let v = null;
  const sem = txt.replace(/^```[a-zA-Z]*\s*/, "").replace(/\s*```$/, "").trim();
  try { v = JSON.parse(sem); } catch (e) {
    const a = sem.indexOf("{"), b = sem.lastIndexOf("}");
    if (a >= 0 && b > a) { try { v = JSON.parse(sem.slice(a, b + 1)); } catch (e2) { v = null; } }
  }
  if (!v) return { est: "erro", itens: [], erro: typeof jurDiagnosticoJson === "function" ? jurDiagnosticoJson(txt) : "" };
  const arr = Array.isArray(v) ? v : (Array.isArray(v.julgados) ? v.julgados : []);
  const porId = new Map((lista || []).map((j) => [String(j.id), j]));
  const norm = (s) => String(s || "").replace(/\s+/g, " ").trim();
  const itens = [];
  let fora = 0;
  arr.forEach((x) => {
    if (!x || typeof x !== "object") return;
    const j = porId.get(String(x.id || ""));
    if (!j) { fora++; return; }
    const tese = norm(x.tese_oficial || x.teseOficial);
    const confere = ["sim", "nao", "nao_sei"].indexOf(String(x.tese_confere || "").toLowerCase()) >= 0 ? String(x.tese_confere).toLowerCase() : "nao_sei";
    const data = /^\d{4}-\d{2}-\d{2}$/.test(String(x.data || "").trim()) ? String(x.data).trim() : "";
    const orgao = norm(x.orgao), fonte = norm(x.fonte);
    const certeza = ["alta", "media", "baixa"].indexOf(String(x.certeza || "").toLowerCase().replace(/é/g, "e")) >= 0 ? String(x.certeza).toLowerCase().replace(/é/g, "e") : "";
    const mudancas = [];
    if (tese && tese !== norm(j.tese)) mudancas.push({ campo: "tese", antes: norm(j.tese), depois: tese });
    if (data && data !== String(j.data || "")) mudancas.push({ campo: "data", antes: String(j.data || ""), depois: data });
    if (orgao && orgao !== norm(j.orgao)) mudancas.push({ campo: "orgao", antes: norm(j.orgao), depois: orgao });
    if (fonte && fonte !== norm(j.fonte)) mudancas.push({ campo: "fonte", antes: norm(j.fonte), depois: fonte });
    itens.push({ id: j.id, j, tese, confere, data, orgao, fonte, certeza, explicacao: norm(x.explicacao), mudancas,
      marcado: mudancas.length > 0 && certeza !== "baixa" });
  });
  if (!itens.length) return { est: "erro", itens: [], fora, erro: "" };
  return { est: "ok", itens, fora, faltam: (lista || []).length - itens.length };
}
function jurCorrecaoAplicar(itens, hoje) {
  const dia = jurHojeISO(hoje);
  const recibo = [];
  (itens || []).filter((x) => x && x.marcado && x.mudancas && x.mudancas.length).forEach((x) => {
    const j = jurDe(x.id);
    if (!j) return;
    const antes = {};
    ["tese", "teseAnterior", "data", "orgao", "fonte", "corrigidoIA", "corrigidoNota"].forEach((k) => { antes[k] = j[k] === undefined ? "" : j[k]; });
    recibo.push({ id: j.id, antes });
    const dados = { id: j.id, corrigidoIA: dia, corrigidoNota: [x.explicacao, x.fonte, x.certeza ? "certeza " + x.certeza : ""].filter(Boolean).join(" · ") };
    x.mudancas.forEach((m) => {
      if (m.campo === "tese") { dados.teseAnterior = j.tese || ""; dados.tese = m.depois; }
      else dados[m.campo] = m.depois;
    });
    jurGravar(dados);
  });
  return recibo;
}

function jurAtualPedido(lista, hoje) {
  const linhas = (lista || []).map((j) => "- id: " + j.id + " | " + [j.tribunal, [j.classe, j.numero].filter(Boolean).join(" ")].filter(Boolean).join(" ")
    + (j.data ? " (" + j.data + ")" : "") + " | tese: " + String(j.tese || j.resumo || "").replace(/\s+/g, " ").trim());
  return t("jur_atual_prompt", { hoje: jurHojeISO(hoje), lista: linhas.join("\n") });
}

/* lê a resposta: {"julgados":[…]} ou uma lista; só ids que estão no pedido; situação fora da lista = nao_sei */
function jurAtualLer(bruto, lista) {
  const txt = String(bruto || "").trim();
  if (!txt) return { est: "vazio", itens: [] };
  let v = null;
  const sem = txt.replace(/^```[a-zA-Z]*\s*/, "").replace(/\s*```$/, "").trim();
  try { v = JSON.parse(sem); } catch (e) {
    const a = sem.indexOf("{"), b = sem.lastIndexOf("}");
    if (a >= 0 && b > a) { try { v = JSON.parse(sem.slice(a, b + 1)); } catch (e2) { v = null; } }
  }
  if (!v) return { est: "erro", itens: [], erro: typeof jurDiagnosticoJson === "function" ? jurDiagnosticoJson(txt) : "" };
  const arr = Array.isArray(v) ? v : (Array.isArray(v.julgados) ? v.julgados : []);
  const porId = new Map((lista || []).map((j) => [String(j.id), j]));
  const itens = [];
  let fora = 0;
  arr.forEach((x) => {
    if (!x || typeof x !== "object") return;
    const j = porId.get(String(x.id || ""));
    if (!j) { fora++; return; }
    const sit = JUR_SITUACOES.indexOf(String(x.situacao || "").toLowerCase()) >= 0 ? String(x.situacao).toLowerCase() : "nao_sei";
    const teseAtual = String(x.tese_atual || x.teseAtual || "").trim();
    const muda = (sit === "alterada" || sit === "superada") && !!teseAtual && teseAtual !== String(j.tese || "").trim();
    itens.push({ id: j.id, j, situacao: sit, teseAtual, fonte: String(x.fonte || "").trim(), data: String(x.data || "").trim(),
      explicacao: String(x.explicacao || "").trim(), muda, marcado: sit !== "nao_sei" });
  });
  if (!itens.length) return { est: "erro", itens: [], fora, erro: "" };
  return { est: "ok", itens, fora, faltam: (lista || []).length - itens.length };
}

/* grava os marcados e devolve o recibo (o estado de antes de cada um) */
function jurAtualAplicar(itens, hoje) {
  const dia = jurHojeISO(hoje);
  const recibo = [];
  (itens || []).filter((x) => x && x.marcado && x.situacao !== "nao_sei").forEach((x) => {
    const j = jurDe(x.id);
    if (!j) return;
    recibo.push({ id: j.id, antes: { situacao: j.situacao || "", situacaoFonte: j.situacaoFonte || "", situacaoNota: j.situacaoNota || "",
      conferidoEm: j.conferidoEm || "", tese: j.tese || "", teseAnterior: j.teseAnterior || "" } });
    const dados = { id: j.id, situacao: x.situacao, situacaoFonte: [x.fonte, x.data].filter(Boolean).join(" · "),
      situacaoNota: x.explicacao, conferidoEm: dia };
    if (x.muda) { dados.teseAnterior = j.tese || ""; dados.tese = x.teseAtual; }
    jurGravar(dados);
  });
  return recibo;
}

function jurAtualDesfazer(recibo) {
  let n = 0;
  (recibo || []).forEach((r) => { if (jurDe(r.id)) { jurGravar(Object.assign({ id: r.id }, r.antes)); n++; } });
  return n;
}

/* =====================================================================
 * JM5 — INFORMATIVO → JULGADOS NO TÓPICO CERTO (v18.43.0)
 *
 * Um informativo do STF/STJ traz dez julgados de assuntos diferentes; o
 * lote já os separa, mas guardava todos no tópico aberto. Aqui cada ficha
 * ganha um destino: o app SUGERE o tópico do edital cujo nome mais combina
 * com as etiquetas, a tese e o resumo do julgado; a pessoa confere e troca.
 * Só sugere quando a combinação é clara (metade ou mais das palavras do
 * nome do tópico) e MELHOR que a do tópico aberto — na dúvida, fica onde
 * está.
 * ===================================================================== */
const JUR_PALAVRAS_VAZIAS = new Set(["para", "pelo", "pela", "pelos", "pelas", "como", "sobre", "entre", "com", "sem", "dos", "das", "nos", "nas",
  "que", "uma", "uns", "umas", "seu", "sua", "seus", "suas", "este", "esta", "esse", "essa", "geral", "gerais", "normas", "noções", "nocoes",
  "aspectos", "disposições", "disposicoes", "lei", "leis", "direito", "regime", "tema", "temas"]);

function jurPalavras(s) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !JUR_PALAVRAS_VAZIAS.has(w))
    /* plural e gênero, grosseiros: "tributos" ~ "tributo", "tributária" ~ "tributário" */
    .map((w) => w.replace(/(oes|aes|ais|eis|is|es|s)$/, "").replace(/[ao]$/, ""));
}

/* o quanto o julgado combina com o nome do tópico: fração das palavras do tópico que aparecem no julgado */
function jurCombina(f, topico) {
  const tp = [...new Set(jurPalavras(topico))];
  if (!tp.length) return 0;
  const doc = new Set(jurPalavras([(f.tags || []).join(" "), f.tese, f.resumo, f.ident, f.categoria].join(" ")));
  const achou = tp.filter((w) => doc.has(w)).length;
  return achou / tp.length;
}

/* candidatos = [{chave, disciplina, topico}]; devolve o melhor {chave, disciplina, topico, nota, peso} ou null.
 *
 * DUAS RÉGUAS. (1) cobertura: metade ou mais das palavras do NOME do tópico estão no julgado; (2) peso: cada palavra
 * achada vale pela sua RARIDADE entre os nomes dos tópicos (log N/df). No edital real, "Normas gerais de Direito
 * Tributário" vira só "tributário" — a cobertura dava 100% para qualquer julgado tributário; com o peso, uma palavra que
 * está em vinte tópicos não decide nada. Exige-se ao menos o peso de UMA palavra que aparece em até dois tópicos
 * (log N/2), e o vencedor tem de pesar MAIS que o tópico aberto. */
function jurSugerirTopico(f, candidatos, atualChave) {
  const cand = candidatos || [];
  const N = cand.length;
  if (!N) return null;
  const df = new Map();
  const palavrasDe = cand.map((c) => [...new Set(jurPalavras(c.topico))]);
  palavrasDe.forEach((ws) => ws.forEach((w) => df.set(w, (df.get(w) || 0) + 1)));
  const doc = new Set(jurPalavras([(f.tags || []).join(" "), f.tese, f.resumo, f.ident, f.categoria].join(" ")));
  /* as ETIQUETAS são o assunto declarado do julgado; a tese cita outros institutos de passagem ("o inadimplemento da
   * obrigação tributária... não gera responsabilidade") — palavra achada nas etiquetas vale o dobro */
  const nasTags = new Set(jurPalavras((f.tags || []).join(" ")));
  const minimo = Math.log(Math.max(1, N / 2));
  let melhor = null, pesoAtual = 0;
  cand.forEach((c, i) => {
    const ws = palavrasDe[i];
    if (!ws.length) return;
    const achou = ws.filter((w) => doc.has(w));
    const nota = achou.length / ws.length;
    const peso = achou.reduce((a, w) => a + Math.log(N / df.get(w)) * (nasTags.has(w) ? 2 : 1), 0);
    const ehAtual = atualChave && jurChaveComparavel(c.chave) === jurChaveComparavel(atualChave);
    if (ehAtual) { pesoAtual = nota >= 0.5 ? peso : 0; return; }
    if (nota < 0.5 || peso < minimo) return;
    if (!melhor || peso > melhor.peso) melhor = Object.assign({}, c, { nota, peso });
  });
  if (!melhor || melhor.peso <= pesoAtual) return null;
  return melhor;
}
