/* ===================================================================
 * MELHORAR CARTÕES (antes "elevar ao padrão" + revisão manual: uma ferramenta só)
 *
 * Medido num baralho real: verso com menos de 100 caracteres em 759 de
 * 843 cartões, só 16% citando artigo, cloze sem dica e "pergunta+resposta"
 * na mesma frase. Os bons baralhos de referência têm resposta com o
 * fundamento, artigo, literalidade em "saiba mais" e lacuna com dica.
 *
 * COMO O CARTÃO É AVALIADO (16.78.0)
 * Antes: uma nota de 0 a 100 somando "descontos". Ninguém entendia "nota 50 → 60"
 * e, pior, alguns descontos eram IMPOSSÍVEIS de tirar: o cartão sem artigo na fonte
 * (uma súmula, uma emenda, um esquema) voltava da IA sem artigo — porque a IA foi mandada
 * não inventar — e ficava "abaixo do padrão" para sempre, voltando a cada rodada.
 * Agora o cartão tem REQUISITOS, cada um cumprido ou não, e um NÍVEL:
 *   Fraco     — falta algo ESSENCIAL (resposta completa, "saiba mais", texto limpo);
 *   Quase lá  — o essencial está; faltam itens DESEJÁVEIS (base legal, dica na lacuna);
 *   Completo  — tudo cumprido.
 * Só o nível "Fraco" entra na fila do elevar: é o que a IA sabe e pode consertar. O
 * que já passou por uma rodada aceita, ou voltou sem melhorar duas vezes, sai da fila.
 *
 * COMO É USADO: um roteiro em 3 passos (copiar o prompt · colar a resposta · conferir e
 * aplicar), com os botões sempre no rodapé, a próxima rodada já preparada e nada que
 * se perca por um clique repetido.
 *
 * Reaproveita: conferirCorrecaoParcial / coberturaConteudo (parser.js),
 * cqLerBiblioteca (cartao-qualidade.js) e pcPadrao (prompts-cartao.js).
 * =================================================================== */
const CE_LIM = {
  versoCurto: 100,     // resposta abaixo disto não ensina: é só o dado solto
  lote: 15,            // cartões por prompt (o prompt precisa caber na IA)
  visiveis: 40,
  fonteMax: 3000,      // do resumo de cada tópico
  fonteTotal: 9000,
  encolheu: 0.9,       // devolvido com menos de 90% do tamanho...
  coberturaOk: 95,     // ...E perdendo palavras (cobertura < 95%) = encolheu de verdade
  tentativas: 2,       // voltou sem melhorar tantas vezes = difícil: sai da fila
  lacunas: 3,          // mais que isto numa frase só = lacunas demais
  frenteLei: 350,      // (19.242.0) frente de letra de lei acima disto = longa: um ponto por cartão
};

/* Os requisitos. "essencial" decide o nível; o peso só ordena (piores primeiro). */
const CE_REQ = [
  { id: "verso_curto", essencial: true, peso: 40 },
  { id: "sem_mais", essencial: true, peso: 35 },
  { id: "fonte_no_texto", essencial: true, peso: 25 },
  { id: "sem_artigo", essencial: false, peso: 10 },
  { id: "cloze_sem_dica", essencial: false, peso: 5 },
  { id: "lacunas_demais", essencial: false, peso: 5 },
  /* (19.242.0) só no cartão de letra de lei: a frente com o dispositivo inteiro (700, 1.000 caracteres) é leitura, não
   * lembrança — desejável, não essencial; entra no "Dividir cartões longos" */
  { id: "frente_longa", essencial: false, peso: 10 },
];
/* a ordem em que as faltas são listadas (a mesma de sempre, para os textos e os testes) */
const CE_ORDEM = ["verso_curto", "sem_artigo", "sem_mais", "cloze_sem_dica", "lacunas_demais", "frente_longa", "fonte_no_texto"];

/* Base legal = qualquer forma de citar de onde vem: artigo, § ou inciso, súmula, lei/LC/EC/MP nº,
 * emenda constitucional, decreto, CF, CTN. (Antes só valia "art." e "§": a Súmula 160/STJ e a EC nº 03/1993
 * não contavam, e o cartão ficava eternamente sem base legal.) */
const CE_ART_RE = new RegExp([
  String.raw`\bart(?:igo|s)?\.?\s*\d`, String.raw`§\s*\d`, String.raw`\binciso\b`, String.raw`\bcaput\b`,
  String.raw`\bs[úu]mula\b`, String.raw`\b(?:lei|lc|ec|mp|dl)\s*(?:complementar\s*|ordin[áa]ria\s*)?(?:n[ºo°.]?\s*)?\d`,
  String.raw`\bemenda constitucional\b`, String.raw`\bdecreto(?:-lei)?\s*n`, String.raw`\bcf\s*\/?\s*(?:88|1988)\b`,
  String.raw`\bctn\b`, String.raw`\bconstitui[cç][aã]o federal\b`,
].join("|"), "i");

function ceEhCloze(c) { return !!c && (c.kind === "cloze" || /\{\{c\d+::/.test(String(c.front || ""))); }
/* (19.239.3) O CARTÃO DE LETRA DE LEI: lacuna na própria redação do artigo — a frente JÁ É a letra da lei. O "saiba
 * mais" existe para guardar a literalidade que fundamenta um cartão tirado de resumo; aqui ele repetiria a frente. Os
 * 281 cartões da LC 214 (lotes da lei) ficavam todos "Fraco" só por isso — e "deixar de fora os Fracos", na exportação,
 * tirava a lei inteira do pacote. Reconhece-se pela etiqueta do artigo ("214-art12", de leiEtiquetaDe) ou pela frente
 * que começa com "Art. N". */
/* a frente sem a marcação das lacunas ({{c1::x::dica}} → x) e sem HTML: o texto que a pessoa lê */
function ceFrenteNua(c) {
  return String((c && c.front) || "").replace(/\{\{c\d+::([^}]*?)(?:::[^}]*)?\}\}/g, "$1").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}
function ceEhLetraDeLei(c) {
  if (!ceEhCloze(c)) return false;
  const tags = Array.isArray(c.tags) ? c.tags : String(c.tags || "").split(/\s+/);
  if (tags.some((x) => /^[a-z0-9]+-art\d[a-z0-9-]*$/i.test(String(x || "").trim()))) return true;
  const frente = String(c.front || "").replace(/\{\{c\d+::([^}]*?)(?:::[^}]*)?\}\}/g, "$1").replace(/<[^>]+>/g, "");
  return /^\s*Art(?:igo)?\.?\s*\d/i.test(frente);
}

/* Lacunas do cartão: [{ resposta, dica }] */
function ceLacunas(f) {
  return (String(f || "").match(/\{\{c\d+::[^}]*\}\}/g) || []).map((x) => {
    const p = x.slice(2, -2).replace(/^c\d+::/, "").split("::");
    return { resposta: (p[0] || "").trim(), dica: (p[1] || "").trim() };
  });
}

/* O que este requisito diz do cartão: { aplica, ok } */
function ceChecar(id, c) {
  const f = String((c && c.front) || ""), b = String((c && c.back) || ""), m = String((c && c.more) || "");
  const cloze = ceEhCloze(c);
  const lac = cloze ? ceLacunas(f) : [];
  switch (id) {
    case "verso_curto": return { aplica: !cloze, ok: b.trim().length >= CE_LIM.versoCurto };
    case "sem_mais": return { aplica: true, ok: !!m.trim() };
    case "fonte_no_texto": return { aplica: true, ok: !/\(\s*fonte\s*:/i.test(f + " " + b) };
    case "sem_artigo": return { aplica: true, ok: CE_ART_RE.test(f + " " + b + " " + m) };
    case "cloze_sem_dica": {
      /* dica só faz falta quando a lacuna é uma escolha ("30 ou 60?"); "Sim/Não" não precisa de dica */
      const util = lac.filter((x) => !/^(sim|n[aã]o)$/i.test(x.resposta));
      return { aplica: cloze && util.length > 0, ok: util.some((x) => x.dica) };
    }
    case "lacunas_demais": return { aplica: cloze && lac.length > 0, ok: lac.length <= CE_LIM.lacunas };
    case "frente_longa": return { aplica: ceEhLetraDeLei(c), ok: ceFrenteNua(c).length <= CE_LIM.frenteLei };
    default: return { aplica: false, ok: true };
  }
}

/* A AVALIAÇÃO — o objeto que a tela e o aplicativo leem:
 *   { nivel: "fraco"|"medio"|"bom", nota, falhas: [ids], essenciais: [ids],
 *     requisitos: [{ id, essencial, aplica, ok }], cumpridos, total } */
function ceAvaliar(c) {
  /* (19.239.3) no cartão de letra de lei o "saiba mais" é DESEJÁVEL, não essencial: sem ele o cartão fica "Quase lá"
   * (a falta continua à vista e ele entra no "Melhorar cartões"), mas não vira "Fraco" — que tirava a lei inteira da
   * exportação "sem os fracos". O pedido dos lotes da lei passou a pedir o "saiba mais" com o que a frente não diz. */
  const lei = ceEhLetraDeLei(c);
  const requisitos = CE_REQ.map((r) => { const x = ceChecar(r.id, c); return { id: r.id, essencial: r.essencial && !(lei && r.id === "sem_mais"), aplica: x.aplica, ok: x.ok }; });
  const aplicaveis = requisitos.filter((r) => r.aplica);
  const falhasSet = new Set(aplicaveis.filter((r) => !r.ok).map((r) => r.id));
  const falhas = CE_ORDEM.filter((id) => falhasSet.has(id));
  const essenciais = falhas.filter((id) => requisitos.find((r) => r.id === id).essencial);
  const nota = Math.max(0, 100 - falhas.reduce((s, id) => s + CE_REQ.find((r) => r.id === id).peso, 0));
  return {
    nivel: essenciais.length ? "fraco" : (falhas.length ? "medio" : "bom"),
    nota, falhas, essenciais, requisitos,
    cumpridos: aplicaveis.filter((r) => r.ok).length, total: aplicaveis.length,
  };
}

/* Compatibilidade: o resto do app (gerenciador, pacote, testes) usa estes três. */
function ceDefeitos(c) { return ceAvaliar(c).falhas; }
function ceNota(c) { return ceAvaliar(c).nota; }
function ceNivel(c) { return ceAvaliar(c).nivel; }
/* "Abaixo do padrão" = nível Fraco: falta algo essencial. */
function ceAbaixo(c) { return ceAvaliar(c).nivel === "fraco"; }
function ceRotuloNivel(c) { return t("ce_nivel_" + ceNivel(c)); }

/* ---- o registro do que já foi trabalhado ---- */
const CE_CHAVE_REV = "eac_ce_revisados";

/* OS OBJETIVOS (o que se quer melhorar). "completar" é o de sempre (níveis e requisitos). Os outros vieram da revisão
 * manual antiga, agora no mesmo fluxo: conferir os fatos (números, datas, artigos), dividir cartões longos e arrumar a
 * forma (curtos, sem resposta, sem pergunta). Cada um tem a sua fila, o seu prompt e a sua memória de "já trabalhado" —
 * um cartão completado ainda pode precisar de conferência de fatos. */
const CE_OBJETIVOS = ["completar", "fatos", "dividir", "forma"];
let ceObjetivo = "completar";
/* O ESCOPO e a BUSCA: "fila" é a lista do objetivo; "bancada" só os cartões do texto da bancada; "todos" a biblioteca
 * inteira SEM o filtro do objetivo (é aqui que se marca à mão qualquer cartão, achando-o pela busca). O prompt pode ser
 * o CURTO, para IA com pouco espaço: sem a fonte e com as regras em poucas linhas. */
const CE_ESCOPOS = ["fila", "bancada", "todos"];
let ceEscopo = "fila", ceBusca = "", ceCurto = false;
function ceFiltrarBusca(lista) {
  const q = cqNormal(ceBusca);
  if (!q) return lista;
  return lista.filter((n) => cqNormal(cqRevelado(n.card) + " " + String(n.card.back || "") + " " + [n.disciplina, n.topico].join(" ")).indexOf(q) >= 0);
}
const CE_RISCO_RE = /\b(art\.?|artigo|s[úu]mula|lei|inciso)\b|§|\d{2,}|\d+\s*%|R\$|\b(19|20)\d{2}\b/i;
const CE_ALVO = {
  fatos: (c) => CE_RISCO_RE.test(String(c.front || "") + " " + String(c.back || "") + " " + String(c.more || "")),
  /* (19.242.0) e o cartão de letra de lei com a frente longa (o "longo" geral olha frente + verso, e o verso da lei é curto) */
  dividir: (c) => (ceEhLetraDeLei(c) ? ceFrenteNua(c).length > CE_LIM.frenteLei : cartaoLongo(c)),
  forma: (c) => (String(c.front || "") + " " + String(c.back || "")).replace(/\{\{c\d+::|\}\}/g, "").trim().length < 25
    || (c.kind !== "cloze" && c.kind !== "mc" && !String(c.back || "").trim())
    || (c.kind === "basic" && !/\?\s*$/.test(String(c.front || "").trim())),
};
function ceServeAoObjetivo(obj, c) { return !!c && (obj === "completar" || !CE_ALVO[obj] ? true : CE_ALVO[obj](c)); }

/* a chave leva frente E verso: cartão editado depois (ou outro com a mesma pergunta) é candidato de novo.
 * Fora do objetivo "completar" a chave leva o objetivo junto (a memória de cada um é separada). */
function ceChaveCartao(c, obj) {
  const o = obj === undefined ? ceObjetivo : obj;
  return cqHash(cqNormal(cqRevelado(c) + " | " + String((c && c.back) || "")) + (o && o !== "completar" ? " |obj:" + o : ""));
}

function ceRevLer() {
  try { const m = JSON.parse(localStorage.getItem(CE_CHAVE_REV) || "{}"); return m && typeof m === "object" ? m : {}; } catch (e) { return {}; }
}
function ceRevGravar(m) {
  try {
    const ks = Object.keys(m);
    if (ks.length > 6000) ks.slice(0, ks.length - 6000).forEach((k) => { delete m[k]; });
    localStorage.setItem(CE_CHAVE_REV, JSON.stringify(m));
  } catch (e) {}
}

/* saiu de uma rodada aceita: não volta para a fila */
function ceMarcarRevisados(cards) {
  const m = ceRevLer();
  (cards || []).forEach((c) => { m[ceChaveCartao(c)] = { ok: 1, q: new Date().toISOString().slice(0, 10) }; });
  ceRevGravar(m);
}
/* voltou (ou não voltou) e não foi aceito: conta uma tentativa */
function ceMarcarTentativa(cards) {
  const m = ceRevLer();
  (cards || []).forEach((c) => { const k = ceChaveCartao(c); const r = m[k] || {}; if (!r.ok) m[k] = { t: (r.t || 0) + 1, q: new Date().toISOString().slice(0, 10) }; });
  ceRevGravar(m);
}
function ceRevisado(c, mapa) {
  const r = (mapa || ceRevLer())[ceChaveCartao(c)];
  return !!r && (!!r.ok || (r.t || 0) >= CE_LIM.tentativas);
}
function ceRevLimpar() { try { localStorage.removeItem(CE_CHAVE_REV); } catch (e) {} }

/* Etiquetas usadas uma vez só na biblioteca: quase sempre ruído do gerador
 * (num baralho real eram 139 etiquetas para 955 cartões). */
function ceTagsUnicas(notas) {
  const cont = new Map();
  (notas || []).forEach((n) => ((n.card && n.card.ownTags) || []).forEach((tg) => {
    const k = String(tg).toLowerCase();
    cont.set(k, (cont.get(k) || 0) + 1);
  }));
  return [...cont.entries()].filter((e) => e[1] === 1).map((e) => e[0]).sort();
}

/* MIGRAÇÃO DO "JÁ REVISADO" DA REVISÃO MANUAL ANTIGA. Ela guardava só a FRENTE (normalizada) de cada cartão revisado em
 * "eac_revisados". Uma vez só, cada cartão da biblioteca cuja frente está nesse registro entra na memória do Elevar como
 * "trabalhado" nos 4 objetivos — a revisão antiga era geral —, para não voltar à fila. Não apaga nada do registro antigo
 * (continua no backup) e não pisa em marca que o Elevar já tenha. */
const CE_CHAVE_MIG = "eac_ce_migrou_revisados";
let ceUltimaMigracao = null;
function ceFrenteAntiga(c) { return String((c && c.front) || "").toLowerCase().replace(/\s+/g, " ").trim(); }
function ceMigrarRevisados() {
  try { if (localStorage.getItem(CE_CHAVE_MIG)) return null; } catch (e) { return null; }
  const hoje = new Date().toISOString().slice(0, 10);
  let antigos = new Set();
  try {
    const g = JSON.parse(localStorage.getItem("eac_revisados") || "[]");
    if (Array.isArray(g)) antigos = new Set(g.map((x) => String(x)));
  } catch (e) { antigos = new Set(); }
  const res = { antigos: antigos.size, migrados: 0 };
  if (antigos.size) {
    const m = ceRevLer();
    cqLerBiblioteca().forEach((n) => {
      if (!antigos.has(ceFrenteAntiga(n.card))) return;
      CE_OBJETIVOS.forEach((o) => { const k = ceChaveCartao(n.card, o); if (!m[k]) m[k] = { ok: 1, q: hoje, mig: 1 }; });
      res.migrados++;
    });
    ceRevGravar(m);
  }
  try { localStorage.setItem(CE_CHAVE_MIG, JSON.stringify({ q: hoje, antigos: res.antigos, migrados: res.migrados })); } catch (e) {}
  try { matReg("cartoes", "revisão manual antiga migrada para o Melhorar cartões", res.migrados + " cartão(ões) de " + res.antigos + " no registro antigo"); } catch (e) {}
  ceUltimaMigracao = res;
  return res;
}

/* Classifica a biblioteca: cada nota ganha { nivel, nota, defeitos, revisado }. */
function ceClassificar(notas) {
  ceMigrarRevisados();
  const rev = ceRevLer();
  return (notas || []).map((n) => {
    const a = ceAvaliar(n.card);
    return Object.assign({ nivel: a.nivel, nota: a.nota, defeitos: a.falhas, revisado: ceRevisado(n.card, rev) }, n);
  });
}

const cePiores = (a, b) => a.nota - b.nota || String(a.topico).localeCompare(String(b.topico));

/* A fila do elevar: nível Fraco, ainda não trabalhado, os piores primeiro.
 * opc.incluirMedios: entra também o "Quase lá"; opc.incluirRevisados: o que já foi trabalhado. */
function ceLerAbaixo(opc) {
  const o = opc || {};
  return ceClassificar(cqLerBiblioteca())
    .filter((n) => (n.nivel === "fraco" || (o.incluirMedios && n.nivel === "medio")) && (o.incluirRevisados || !n.revisado))
    .sort(cePiores);
}

/* O resumo de cada tópico do lote vira FONTE: sem ela a IA só teria o próprio
 * cartão, e "citar o artigo" vira invenção. */
function ceFontes(itens) {
  const vistos = new Set(), partes = [];
  let total = 0;
  (itens || []).forEach((n) => {
    if (vistos.has(n.chave)) return;
    vistos.add(n.chave);
    const r = (typeof matResumos === "object" && matResumos[n.chave]) || {};
    const txt = String(r.texto || "").trim();
    if (!txt || total >= CE_LIM.fonteTotal) return;
    const corte = txt.slice(0, Math.min(CE_LIM.fonteMax, CE_LIM.fonteTotal - total));
    total += corte.length;
    partes.push("### " + [n.disciplina, n.topico].filter(Boolean).join(" · ") + "\n" + corte);
  });
  return partes.join("\n\n");
}

function ceMontarPrompt(itens) {
  const blocos = itens.map((n, i) => ({ id: i + 1, texto: cardToLine(n.card), cartoesOriginais: 1 }));
  const trechos = blocos.map((b) => "@@ " + b.id + "\n" + b.texto).join("\n\n");
  const fontes = ceFontes(itens);
  /* (19.240.0) o que você apontou nos cartões (o motivo e a observação): a IA conserta isso primeiro */
  const marcas = typeof cavBlocoPrompt === "function" ? cavBlocoPrompt(itens) : "";
  /* (19.242.0) DIVIDIR LETRA DE LEI NÃO É DIVIDIR RESUMO. O pedido geral do "Dividir" devolve "pergunta :: resposta"
   * reescrita (150 a 500 caracteres): na LC 214 trocaria a lacuna no texto literal por paráfrase. Lote só de cartões de
   * lei usa o pedido próprio (literal, um inciso por cartão, lacuna curta com dica, "+ Saiba mais"); lote misturado leva,
   * no fim, as regras de lei para as âncoras que são de lei. */
  const ancorasLei = ceObjetivo === "dividir" ? itens.map((n, i) => (ceEhLetraDeLei(n.card) ? i + 1 : 0)).filter(Boolean) : [];
  const soLei = !ceCurto && ancorasLei.length > 0 && ancorasLei.length === itens.length;
  const chave = soLei ? "ce_prompt_dividir_lei" : (ceObjetivo === "completar" || CE_OBJETIVOS.indexOf(ceObjetivo) < 0 ? "ce_prompt" : "ce_prompt_" + ceObjetivo);
  const blocoLei = ancorasLei.length && !soLei ? "\n\n" + t("ce_dividir_lei_bloco", { a: ancorasLei.map((x) => "@@ " + x).join(", ") }) : "";
  return {
    blocos,
    texto: (ceCurto
      ? t("ce_prompt_curto", { n: itens.length, trechos, objetivo: t("ce_curto_" + (CE_OBJETIVOS.indexOf(ceObjetivo) < 0 ? "completar" : ceObjetivo)) })
      : t(chave, { n: itens.length, trechos, fontes: fontes || t("ce_sem_fonte") })) + blocoLei + (marcas ? "\n\n" + marcas : ""),
  };
}

/* Troca o cartão (com o "@" de cima e os "+" de baixo) pelo texto novo. */
function ceSubstituir(bruto, c, novo) {
  const linhas = String(bruto || "").split("\n");
  const raw = String((c && c.raw) || "").trim();
  let k = c && c.line ? c.line - 1 : -1;
  if (k < 0 || String(linhas[k] || "").trim() !== raw) k = linhas.findIndex((l) => l.trim() === raw);
  if (k < 0) return null;
  let de = k, ate = k;
  while (ate + 1 < linhas.length && /^\s*[+*]\s/.test(linhas[ate + 1])) ate++;
  if (de > 0 && /^\s*@\s/.test(linhas[de - 1])) de--;
  linhas.splice(de, ate - de + 1, ...String(novo).replace(/\s+$/, "").split(/\r?\n/));
  return linhas.join("\n");
}

function ceSemFonte(s) { return String(s || "").replace(/\(\s*fonte\s*:[^)]*\)/gi, ""); }

/* A IA tem hábitos: escreve a explicação com "*" em vez de "+", deixa uma linha em branco entre o
 * cartão e a explicação, e repete linhas. Cada rodada acrescentava mais uma explicação órfã (o
 * "+" que vem depois de uma linha em branco não é levado junto na hora de trocar o cartão), e o
 * mesmo "Esquema —" aparecia duas vezes no "antes". Aqui a resposta é arrumada ANTES de conferir:
 * "*" vira "+", a explicação cola no cartão, e linha "+" repetida no mesmo cartão sai. */
function ceNormalizarResposta(txt) {
  const saida = [];
  let ultimoNaoVazio = "";
  let vistas = new Set();
  String(txt || "").split(/\r?\n/).forEach((linha) => {
    let l = linha;
    if (/^\s*@@\s*\d+\s*$/.test(l)) { saida.push(l); ultimoNaoVazio = l; vistas = new Set(); return; }
    if (/^\s*\*\s+\S/.test(l) && ultimoNaoVazio && !/^\s*@@/.test(ultimoNaoVazio) && !/^\s*@\s/.test(ultimoNaoVazio)) l = l.replace(/^\s*\*\s+/, "+ ");
    if (/^\s*\+\s/.test(l)) {
      const k = l.toLowerCase().replace(/\s+/g, " ").trim();
      if (vistas.has(k)) return;
      vistas.add(k);
      /* a explicação cola no cartão: sem linha em branco no meio */
      if (ultimoNaoVazio && !/^\s*@@/.test(ultimoNaoVazio) && !/^\s*@\s/.test(ultimoNaoVazio)) { while (saida.length && !saida[saida.length - 1].trim()) saida.pop(); }
    } else if (l.trim() && !/^\s*@\s/.test(l)) { vistas = new Set(); }
    saida.push(l);
    if (l.trim()) ultimoNaoVazio = l;
  });
  return saida.join("\n");
}

/* Confere a resposta da IA ANTES de tocar em qualquer coisa.
 * Devolve { erros, avisos, itens } — cada item já com o que mudou. */
function ceConferir(resposta, itens, blocos) {
  const r = conferirCorrecaoParcial(ceNormalizarResposta(resposta), blocos);
  const saida = [];
  r.aplicar.forEach((a) => {
    const n = itens[a.id - 1];
    if (!n) return;
    const av = [];
    /* tirar "(Fonte: ...)" do texto é justamente o pedido: não conta como perda */
    const cob = coberturaConteudo(ceSemFonte(a.texto), a.novo);
    /* MENOR só é problema se perdeu palavras: um original com linhas repetidas encolhe ao ser limpo */
    if (String(a.novo).length < String(a.texto).length * CE_LIM.encolheu && cob.pct < CE_LIM.coberturaOk) av.push({ id: "encolheu", n: a.id });
    if (cob.pct < COBERTURA_MIN) av.push({ id: "perdeu", n: a.id, p: cob.pct, termos: cob.faltando.slice(0, 6).join(", ") });
    let novos = [];
    try { novos = parseText(a.novo, []).cards; } catch (e) {}
    const avs = novos.map(ceAvaliar);
    const pior = avs.length ? avs.slice().sort((x, y) => x.nota - y.nota)[0] : null;
    if (ceObjetivo === "completar" && pior && pior.nivel === "fraco") av.push({ id: "continua", n: a.id });
    const antes = ceAvaliar(n.card);
    saida.push({ nota: n, id: a.id, antes: a.texto, depois: a.novo, cartoes: a.cartoes, cobertura: cob.pct,
                 notaDepois: pior ? pior.nota : 0, nivelAntes: antes.nivel, nivelDepois: pior ? pior.nivel : "fraco",
                 reqAntes: antes, reqDepois: pior, novosCards: novos, avisos: av });
  });
  /* o aviso de "perdeu conteúdo" já sai por cartão, com a caixa de aceitar */
  const perdeu = new Set(r.aplicar.filter((a) => a.cobertura < COBERTURA_MIN)
    .map((a) => t("fixpart_perdeu", { n: a.id, p: a.cobertura, termos: a.faltando.slice(0, 6).join(", ") })));
  return { erros: r.erros, avisos: r.avisos.filter((x) => !perdeu.has(x)), itens: saida };
}

/* ---- desfazer a última rodada ---- */
const CE_CHAVE_RECIBO = "eac_ce_recibo";

function ceAplicarLote(aceitos) {
  const antes = {}, tocados = new Set();
  let trocados = 0, naoAchou = 0;
  aceitos.forEach((it) => {
    const ch = it.nota.chave;
    const bruto = cqTexto(ch);
    if (!(ch in antes)) { antes[ch] = bruto; cqVersaoBancada("antes de elevar cartões ao padrão", [ch]); }
    const novo = ceSubstituir(bruto, it.nota.card, it.depois);
    if (novo === null) { naoAchou++; return; }
    cqGravar(ch, novo, { disciplina: it.nota.disciplina, topico: it.nota.topico });
    tocados.add(ch); trocados++;
    /* (19.240.0) melhorado, o cartão deixa de estar marcado por você */
    try { if (typeof cavTirar === "function") cavTirar(it.nota); } catch (e) {}
    /* o que voltou de uma rodada aceita sai da fila, sobre o que sobrar de falta desejável */
    try { ceMarcarRevisados(it.novosCards || parseText(it.depois, []).cards); } catch (e) {}
  });
  const itens = [...tocados].map((ch) => ({ chave: ch, antes: antes[ch], depois: cqTexto(ch),
    disciplina: (matResumos[ch] || {}).disciplina, topico: (matResumos[ch] || {}).topico }));
  if (itens.length) {
    try { localStorage.setItem(CE_CHAVE_RECIBO, JSON.stringify({ quando: new Date().toISOString(), itens })); } catch (e) {}
  }
  try { matReg("cartoes", "cartões elevados ao padrão", trocados + " trocado(s), " + naoAchou + " não achado(s)"); } catch (e) {}
  return { trocados, naoAchou };
}

function ceRecibo() {
  try { return JSON.parse(localStorage.getItem(CE_CHAVE_RECIBO) || "null"); } catch (e) { return null; }
}

/* Só desfaz o tópico que continua exatamente como a rodada o deixou: se a
 * pessoa mexeu depois, desfazer apagaria o trabalho dela. */
function ceDesfazerLote() {
  const rec = ceRecibo();
  if (!rec || !rec.itens) return { desfeitos: 0, pulados: 0 };
  let desfeitos = 0, pulados = 0;
  rec.itens.forEach((it) => {
    if (cqTexto(it.chave) !== it.depois) { pulados++; return; }
    cqVersaoBancada("antes de desfazer a rodada", [it.chave]);
    cqGravar(it.chave, it.antes, { disciplina: it.disciplina, topico: it.topico });
    desfeitos++;
  });
  if (!pulados) { try { localStorage.removeItem(CE_CHAVE_RECIBO); } catch (e) {} }
  try { matReg("cartoes", "rodada de melhoria desfeita", desfeitos + " tópico(s), " + pulados + " pulado(s)"); } catch (e) {}
  return { desfeitos, pulados };
}

/* ---- a tela: um roteiro em 3 passos ----
 *   passo 1  copiar o prompt da rodada        (a rodada já vem escolhida)
 *   passo 2  colar a resposta da IA           (confere sozinha ao colar)
 *   passo 3  conferir o antes/depois e aplicar (e a próxima rodada já fica pronta)
 * Os botões ficam SEMPRE no rodapé (nada de rolar a tela atrás deles), cada clique mostra
 * na hora o que fez, e nada da rodada em andamento se perde por um clique repetido. */
let ceForcadas = null, ceNotas = [], ceSel = new Set(), ceMostrando = CE_LIM.visiveis, ceConf = null, cePedido = null;
let cePasso = 1, ceRodada = 1, ceStats = { total: 0, fracos: 0, medios: 0, bons: 0, escondidos: 0 }, ceIncluirMedios = false;
/* =====================================================================
 * DE ONDE VEIO A ESCOLHA (v19.13.0)
 *
 * O RELATO: "o tópico Administração tributária tinha 12 cartões restantes; melhorei os 12; depois apareceram centenas
 * de outros que não estavam naquele tópico". A 1ª rodada eram os cartões marcados na Biblioteca; ao aplicar, a 2ª
 * passava a ser a fila da biblioteca INTEIRA (415 fracos, de todos os tópicos), sem aviso. E "Fechar" não voltava à
 * Biblioteca. Agora a escolha tem ORIGEM: as rodadas seguintes ficam nos tópicos de onde os cartões vieram; a janela
 * diz quantos ainda faltam ali e que os outros são de outros tópicos; ir além é um botão. A fila larga vem agrupada por
 * tópico (o pior tópico primeiro). Fechar (e "← Voltar à Biblioteca") reabre a Biblioteca na mesma pasta.
 * ceOrigem = { chaves: [tópicos], nome, volta: {pasta} | null, fora: false }
 * ===================================================================== */
let ceOrigem = null;

/* A explicação de cada botão desta janela: id → chave do texto (o teste confere que nenhum fica de fora). */
/* ATALHOS DE MARCAÇÃO (vieram da revisão manual antiga): marcam de uma vez os cartões que atendem a um critério.
 * Sempre olham a lista SEM o filtro do objetivo ("todos"), e respeitam o limite de cartões por rodada. */
const CE_CRIT = {
  todos: () => true,
  curtos: (c) => (String(c.front || "") + " " + String(c.back || "")).replace(/\{\{c\d+::|\}\}/g, "").trim().length < 25,
  semResp: (c) => c.kind !== "cloze" && c.kind !== "mc" && !String(c.back || "").trim(),
  semPerg: (c) => c.kind === "basic" && !/\?\s*$/.test(String(c.front || "").trim()),
  longos: (c) => cartaoLongo(c),
  risco: (c) => CE_RISCO_RE.test(String(c.front || "") + " " + String(c.back || "") + " " + String(c.more || "")),
};
const CE_ATALHOS = { btnCeAtTodos: "todos", btnCeAtCurtos: "curtos", btnCeAtSemResp: "semResp", btnCeAtSemPerg: "semPerg",
  btnCeAtLongos: "longos", btnCeAtRisco: "risco", btnCeAtRepetidos: "repetidos" };
function ceMarcarPor(chave) {
  if (cePasso > 1) return null;
  if (ceForcadas) { ceForcadas = null; }
  if (ceEscopo !== "todos") { ceEscopo = "todos"; if ($("ceEscopo")) $("ceEscopo").value = "todos"; ceSel = new Set(); ceCalcular(); }
  const alvos = [];
  if (chave === "repetidos") {
    const grupos = cqAgrupar(ceNotas.map((n) => n.card));
    grupos.forEach((g) => g.forEach((i) => alvos.push(i)));
    alvos.sort((a, b) => a - b);
  } else {
    const f = CE_CRIT[chave];
    if (!f) return null;
    ceNotas.forEach((n, i) => { if (f(n.card)) alvos.push(i); });
  }
  let marcou = 0;
  alvos.forEach((i) => { if (!ceSel.has(i) && ceSel.size < CE_LIM.lote) { ceSel.add(i); marcou++; } });
  const maxI = alvos.length ? Math.max(...alvos.filter((i) => ceSel.has(i)), 0) : 0;
  ceMostrando = Math.max(ceMostrando, maxI + 1);
  cePintar();
  const corte = alvos.filter((i) => !ceSel.has(i)).length;
  ceStatus(alvos.length ? t("ce_at_ok", { n: marcou, m: alvos.length, c: t("ce_at_" + chave) }) + (corte ? " " + t("ce_at_corte", { max: CE_LIM.lote }) : "") : t("ce_at_nenhum", { c: t("ce_at_" + chave) }), alvos.length ? (corte ? "aviso" : "ok") : "aviso");
  return { marcou, achou: alvos.length, corte };
}

/* AS CORREÇÕES AUTOMÁTICAS DO PAINEL ANTIGO, agora na resposta colada: prompt que vazou, "+" repetido, lacuna repetida,
 * tags na explicação, título grudado, "+" órfão, alternativa longa na lacuna, tags que são texto, marcadores.
 * Cada bloco "@@ N" é corrigido separadamente (as âncoras não são tocadas) e só vale se não perder cartão. */
const CE_AUTO = [
  ["corrigirPromptVazado", (x) => temPromptVazado(x), (x) => corrigirPromptVazado(x)],
  ["corrigirMaisRepetido", (x) => temMaisRepetido(x), (x) => corrigirMaisRepetido(x)],
  ["corrigirClozeRepetida", (x) => temClozeRepetida(x), (x) => corrigirClozeRepetida(x)],
  ["corrigirTagsNaExplicacao", (x) => temTagsNaExplicacao(x), (x) => corrigirTagsNaExplicacao(x)],
  ["corrigirTituloGrudado", (x) => temTituloGrudado(x), (x) => corrigirTituloGrudado(x)],
  ["corrigirOrfaosExplicacao", (x) => temOrfaosExplicacao(x), (x) => corrigirOrfaosExplicacao(x)],
  ["corrigirLacunaOpcoesLongas", (x) => temLacunaOpcoesLongas(x), (x) => corrigirLacunaOpcoesLongas(x)],
  ["corrigirTagsQueSaoTexto", (x) => temTagsQueSaoTexto(x), (x) => corrigirTagsQueSaoTexto(x)],
  ["removerMarcadoresTexto", (x) => temMarcadores(x), (x) => removerMarcadoresTexto(x)],
];
function ceCorrigirBloco(txt, ajustes) {
  let t2 = txt;
  CE_AUTO.forEach(([nome, detecta, corrige]) => {
    let dispara = false;
    try { dispara = !!detecta(t2); } catch (e) { dispara = false; }
    if (!dispara) return;
    let novo = t2;
    try { novo = corrige(t2); } catch (e) { return; }
    if (typeof novo !== "string" || novo === t2) return;
    let antes = 0, depois = 0;
    try { antes = parseText(t2, []).cards.length; depois = parseText(novo, []).cards.length; } catch (e) { return; }
    if (depois < antes) return;
    t2 = novo; ajustes.push(nome);
  });
  return t2;
}
function ceAutoCorrigir(resposta) {
  const ajustes = [];
  const txt = String(resposta || "");
  let blocos = null;
  try { blocos = separarBlocosMarcados(txt); } catch (e) { blocos = null; }
  if (!blocos || !blocos.size) return { texto: ceCorrigirBloco(txt, ajustes), ajustes };
  const partes = [];
  blocos.forEach((corpo, id) => { partes.push("@@ " + id + "\n" + ceCorrigirBloco(corpo, ajustes).replace(/^\s+|\s+$/g, "")); });
  return { texto: partes.join("\n\n"), ajustes };
}

const CE_DICAS = {
  btnCeMarcar: "ce_tip_marcar", btnCeLimpar: "ce_tip_limpar", btnCeMais: "ce_tip_mais", btnCeMostrarRev: "ce_tip_mostrar_rev",
  btnCePrompt: "ce_tip_prompt", btnCeCopiar: "ce_tip_copiar", btnCeColarClip: "ce_tip_colar", btnCeConferir: "ce_tip_conferir",
  btnCeAplicar: "ce_tip_aplicar", btnCeNova: "ce_tip_nova", btnCeDescartar: "ce_tip_descartar",
  btnCeDesfazer: "ce_tip_desfazer", btnCeFechar: "ce_tip_fechar", ceObjetivo: "ce_tip_obj",
  ceEscopo: "ce_tip_escopo", ceBusca: "ce_tip_busca", ceCurto: "ce_tip_curto",
  btnCeAtTodos: "ce_tip_at_todos", btnCeAtCurtos: "ce_tip_at_curtos", btnCeAtSemResp: "ce_tip_at_semResp", btnCeAtSemPerg: "ce_tip_at_semPerg",
  btnCeAtLongos: "ce_tip_at_longos", btnCeAtRisco: "ce_tip_at_risco", btnCeAtRepetidos: "ce_tip_at_repetidos", cePrompt: "ce_tip_prompt_edit",
};

/* troca o objetivo: refaz a fila e já marca os piores. Só antes de gerar o prompt (depois, a rodada está em andamento). */
function ceTrocarObjetivo(obj) {
  if (cePasso > 1 || CE_OBJETIVOS.indexOf(obj) < 0) return false;
  ceObjetivo = obj;
  ceForcadas = null;
  ceMostrando = CE_LIM.visiveis; ceSel = new Set(); ceConf = null; cePedido = null;
  ceCalcular();
  ceMarcarPiores();
  ceStatus(ceNotas.length ? t("ce_msg_rodada", { r: ceRodada, n: ceSel.size }) : t("ce_msg_nada_obj"), ceNotas.length ? "" : "ok");
  try { matReg("cartoes", "melhorar cartões: objetivo " + obj, ceNotas.length + " na fila"); } catch (e) {}
  return true;
}

/* escopo, busca e prompt curto: refazem a lista (só antes de gerar o prompt) */
function ceMudarFiltro(campo, valor) {
  if (cePasso > 1) return false;
  if (campo === "escopo") { if (CE_ESCOPOS.indexOf(valor) < 0) return false; ceEscopo = valor; }
  else if (campo === "busca") ceBusca = String(valor || "").trim().slice(0, 80);
  else if (campo === "curto") { ceCurto = !!valor; return true; }
  else return false;
  ceMostrando = CE_LIM.visiveis; ceSel = new Set(); ceConf = null; cePedido = null;
  ceCalcular();
  if (campo === "escopo" && ceEscopo !== "todos") ceMarcarPiores(); else cePintar();
  ceStatus(ceNotas.length ? t("ce_msg_rodada", { r: ceRodada, n: ceSel.size }) : t("ce_msg_nada_obj"), ceNotas.length ? "" : "ok");
  return true;
}

function cePintarObjetivos() {
  const sel = $("ceObjetivo");
  if (!sel) return;
  sel.innerHTML = "";
  CE_OBJETIVOS.forEach((o) => { const op = document.createElement("option"); op.value = o; op.textContent = t("ce_obj_" + o); sel.append(op); });
  sel.value = ceObjetivo;
  const es = $("ceEscopo");
  if (es) { es.innerHTML = ""; CE_ESCOPOS.forEach((o) => { const op = document.createElement("option"); op.value = o; op.textContent = t("ce_esc_" + o); es.append(op); }); es.value = ceEscopo; }
  if ($("ceBusca")) $("ceBusca").value = ceBusca;
  if ($("ceCurto")) $("ceCurto").checked = ceCurto;
}

function ceEl(tag, cls, txt) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt != null) e.textContent = txt;
  return e;
}

/* o selo do nível: bolinha colorida + palavra (nunca só a cor) */
function ceSelo(nivel) {
  const s = ceEl("span", "ce-nivel ce-nivel-" + nivel, t("ce_nivel_" + nivel));
  s.title = t("ce_nivel_ajuda_" + nivel);
  return s;
}

/* a lista de requisitos de um cartão: ✓ cumpriu · ✗ falta · — não se aplica */
function ceChecklist(av) {
  const ul = ceEl("ul", "ce-checks");
  av.requisitos.forEach((r) => {
    if (!r.aplica) return;
    ul.append(ceEl("li", "ce-check " + (r.ok ? "ce-ok" : (r.essencial ? "ce-falta" : "ce-desej")), (r.ok ? "✓ " : (r.essencial ? "✗ " : "○ ")) + t("ce_req_" + r.id)));
  });
  return ul;
}

function ceCalcular() {
  const todas = ceClassificar(cqLerBiblioteca());
  ceStats = { total: todas.length, fracos: 0, medios: 0, bons: 0, escondidos: 0 };
  todas.forEach((n) => {
    /* "fracos" são os DA FILA; os já trabalhados aparecem à parte, senão a conta nunca chega a zero */
    if (n.nivel === "fraco") { if (n.revisado) ceStats.escondidos++; else ceStats.fracos++; } else if (n.nivel === "medio") ceStats.medios++; else ceStats.bons++;
  });
  if (ceForcadas) {
    ceNotas = ceForcadas.map((n) => { const a = ceAvaliar(n.card); return Object.assign({ nivel: a.nivel, nota: a.nota, defeitos: a.falhas }, n); });
  } else if (ceEscopo === "todos") {
    ceNotas = ceFiltrarBusca(todas.slice().sort(cePiores));
  } else {
    let base;
    if (ceObjetivo !== "completar") {
      /* (19.242.0) no "Dividir", também os que VOCÊ marcou como "longo demais" no estudo */
      const pediuDividir = (n) => ceObjetivo === "dividir" && typeof cavDe === "function" && ((cavDe(n) || {}).m || []).indexOf("longo") >= 0;
      const alvo = todas.filter((n) => ceServeAoObjetivo(ceObjetivo, n.card) || pediuDividir(n));
      ceStats.fila = alvo.filter((n) => !n.revisado).length;
      ceStats.escondidos = alvo.length - ceStats.fila;
      base = alvo.filter((n) => !n.revisado || pediuDividir(n)).sort((a, b) => ((pediuDividir(b) ? 1 : 0) - (pediuDividir(a) ? 1 : 0)) || cePiores(a, b));
    } else {
      /* (19.240.0) os que VOCÊ marcou no estudo e os que você erra muito (sanguessuga) entram e vêm primeiro, mesmo
       * que a regra os ache bons e mesmo já trabalhados: a marca é sua, e só sai quando o cartão for melhorado */
      const regs = cavRegsAgenda();
      const marcado = (n) => (cavDe(n) || cavSanguessuga(n, regs) ? 1 : 0);
      base = todas.filter((n) => marcado(n) || ((n.nivel === "fraco" || (ceIncluirMedios && n.nivel === "medio")) && !n.revisado))
        .sort((a, b) => (marcado(b) - marcado(a)) || cePiores(a, b));
    }
    if (ceEscopo === "bancada") base = base.filter((n) => cqEhBancada(n.chave));
    ceStats.foraFila = 0; ceStats.foraTopicos = 0; ceStats.origemMedios = 0;
    if (ceOrigem) {
      const dentro = (n) => ceOrigem.chaves.indexOf(n.chave) >= 0;
      const fora = base.filter((n) => !dentro(n));
      ceStats.foraFila = fora.length;
      ceStats.foraTopicos = new Set(fora.map((n) => n.chave)).size;
      ceStats.origemMedios = todas.filter((n) => dentro(n) && n.nivel === "medio").length;
      if (!ceOrigem.fora) base = base.filter(dentro);
    }
    ceNotas = ceFiltrarBusca(ceAgrupar(base));
  }
  ceSel = new Set([...ceSel].filter((i) => i < ceNotas.length));
  return ceNotas;
}

/* a fila em GRUPOS de tópico: os da origem primeiro, depois o tópico com o pior cartão; dentro, os piores primeiro */
function ceAgrupar(lista) {
  const L = (lista || []).slice();
  const pior = {};
  L.forEach((n) => { if (pior[n.chave] === undefined || n.nota < pior[n.chave]) pior[n.chave] = n.nota; });
  const naOrigem = (n) => (ceOrigem && ceOrigem.chaves.indexOf(n.chave) >= 0 ? 0 : 1);
  /* (19.240.0) o que VOCÊ marcou (e a sanguessuga) vem antes: o tópico que tem um, e dentro dele o cartão marcado */
  const regs = typeof cavRegsAgenda === "function" ? cavRegsAgenda() : {};
  const marc = new Map(L.map((n) => [n, typeof cavDe === "function" && (cavDe(n) || cavSanguessuga(n, regs)) ? 1 : 0]));
  const topMarc = {};
  L.forEach((n) => { if (marc.get(n)) topMarc[n.chave] = 1; });
  const tm = (n) => topMarc[n.chave] || 0;
  return L.sort((a, b) => naOrigem(a) - naOrigem(b) || tm(b) - tm(a) || pior[a.chave] - pior[b.chave]
    || String(a.chave).localeCompare(String(b.chave)) || marc.get(b) - marc.get(a) || a.nota - b.nota);
}
/* o nome do tópico de um cartão (a Bancada tem nome próprio) */
function ceNomeTopico(n) {
  if (!n) return "";
  if (typeof cqEhBancada === "function" && cqEhBancada(n.chave)) return t("ce_bancada_nome");
  return [n.disciplina, n.topico].filter(Boolean).join(" › ") || String(n.chave || "");
}
/* a faixa da origem: o tópico escolhido, o que falta nele, e o caminho para os outros */
function cePintarOrigem() {
  const cx = $("ceOrigem");
  if (!cx) return;
  cx.innerHTML = "";
  cx.hidden = !ceOrigem || !!ceForcadas;
  if (cx.hidden) return;
  const o = ceOrigem, s = ceStats;
  const nNaOrigem = ceNotas.filter((n) => o.chaves.indexOf(n.chave) >= 0).length;
  const p = ceEl("p", "ce-ori-txt");
  if (!o.fora) {
    p.textContent = (nNaOrigem ? t("ce_ori_fila", { t: o.nome, n: nNaOrigem }) : t("ce_ori_feito", { t: o.nome }))
      + (s.origemMedios ? t("ce_ori_quase", { n: s.origemMedios }) : "");
    cx.className = "ce-origem" + (nNaOrigem ? "" : " ce-origem-feita");
  } else {
    p.textContent = t("ce_ori_todos", { n: ceNotas.length, k: new Set(ceNotas.map((n) => n.chave)).size });
    cx.className = "ce-origem ce-origem-larga";
  }
  cx.append(p);
  const bts = ceEl("div", "qm-bts");
  if (!o.fora && s.foraFila) {
    const fora = ceEl("p", "nota ce-ori-fora", t("ce_ori_fora", { n: s.foraFila, k: s.foraTopicos }));
    cx.append(fora);
    const b = ceEl("button", "btn-min", t("ce_b_outros", { n: s.foraFila })); b.type = "button"; b.id = "btnCeOutros"; b.title = t("ce_tip_outros");
    b.disabled = cePasso > 1;
    b.onclick = () => ceIrOutros(true);
    bts.append(b);
  }
  if (o.fora) {
    const b = ceEl("button", "btn-min", t("ce_b_so_origem", { t: o.nome })); b.type = "button"; b.id = "btnCeSoOrigem"; b.title = t("ce_tip_so_origem");
    b.disabled = cePasso > 1;
    b.onclick = () => ceIrOutros(false);
    bts.append(b);
  }
  if (o.volta) {
    const b = ceEl("button", "btn-min", t("ce_b_voltar_bib")); b.type = "button"; b.id = "btnCeVoltarBib"; b.title = t("ce_tip_voltar_bib");
    b.onclick = () => ceFecharEVoltar();
    bts.append(b);
  }
  if (bts.children.length) cx.append(bts);
}
/* sair da origem para a fila de todos os tópicos (ou voltar a ela) — só antes de gerar o prompt */
function ceIrOutros(sim) {
  if (!ceOrigem || cePasso > 1) return false;
  ceOrigem.fora = !!sim;
  ceForcadas = null;
  ceMostrando = CE_LIM.visiveis; ceSel = new Set(); ceConf = null; cePedido = null;
  ceCalcular(); ceMarcarPiores();
  ceStatus(ceNotas.length ? t("ce_msg_rodada", { r: ceRodada, n: ceSel.size }) : t("ce_msg_nada"), ceNotas.length ? "" : "ok");
  try { matReg("cartoes", sim ? "melhorar cartões: outros tópicos" : "melhorar cartões: de volta ao tópico", ceOrigem.nome); } catch (e) {}
  return true;
}
/* fechar e, se veio da Biblioteca, voltar a ela (na mesma pasta) */
async function ceFecharEVoltar() {
  if (cePasso > 1 && !(await uiConfirm(t("ce_conf_fechar")))) return false;
  $("dlgCartElevar").close();
  const v = ceOrigem && ceOrigem.volta;
  if (v && typeof gerAbrir === "function") {
    try {
      gerAbrir();
      if (v.pasta) {
        gerPasta = v.pasta;
        if (v.pasta.chave && typeof gerAbrirCaminho === "function") gerAbrirCaminho(v.pasta.chave);
        gerRefiltrar(); gerPintar();
      }
    } catch (e) {}
    try { matReg("cartoes", "melhorar cartões: de volta à Biblioteca", ceOrigem.nome); } catch (e) {}
    /* (19.45.0) veio do player de estudo: a lista reabre no mesmo cartão */
    if (v.estudo && typeof estcRetomar === "function") { try { estcRetomar(v.estudo); } catch (e) {} }
  }
  return true;
}

function ceContarSel() {
  $("ceSel").textContent = t("ce_sel", { n: ceSel.size, max: CE_LIM.lote });
  $("ceEscolhaTit").textContent = t("ce_escolha_tit", { n: ceSel.size, t: ceNotas.length });
}

/* uma frase de estado, no alto, que se lê sem rolar; some sozinha da vista só quando muda */
function ceStatus(texto, tipo) {
  const m = $("ceMsg");
  m.textContent = texto || "";
  m.className = "ce-msg" + (tipo ? " ce-msg-" + tipo : "");
}

/* o botão mostra que foi apertado: "✓ …" por um instante, e a frase de estado fica */
function ceFlash(id, texto) {
  const b = $(id);
  if (!b) return;
  b.dataset.feito = texto;
  b.classList.add("btn-feito");
  const antes = b.dataset.rotulo || b.textContent;
  b.dataset.rotulo = antes;
  b.textContent = texto;               /* o "✓" vem do CSS (.btn-feito::before) */
  setTimeout(() => { b.classList.remove("btn-feito"); b.textContent = b.dataset.rotulo; }, 1600);
}

function cePintarRodape() {
  const p = cePasso, temRec = (() => { const r = ceRecibo(); return !!(r && r.itens && r.itens.length); })();
  const n = ceSel.size;
  const rot = (id, txt) => { const b = $(id); b.textContent = txt; b.dataset.rotulo = txt; };
  rot("btnCePrompt", p === 1 ? t("ce_b_prompt", { n }) : t("ce_b_prompt_de_novo"));
  $("btnCePrompt").hidden = false;
  $("btnCePrompt").disabled = p === 1 ? !n : !cePedido;
  $("btnCePrompt").className = "btn " + (p === 1 ? "btn-verde ce-prim" : "btn-cinza");
  $("btnCeColarClip").hidden = p === 1;
  $("btnCeConferir").hidden = p !== 2;
  $("btnCeAplicar").hidden = !(p === 3 && ceConf && ceConf.itens.length);
  $("btnCeDescartar").hidden = p === 1;
  $("btnCeNova").hidden = p === 1;
  $("btnCeDesfazer").hidden = !temRec;
  [1, 2, 3].forEach((i) => {
    const li = $("cePasso" + i);
    li.className = "ce-passo" + (i === p ? " ce-passo-atual" : (i < p ? " ce-passo-feito" : ""));
  });
  /* enquanto há prompt/resposta em andamento, a escolha dos cartões fica travada: nenhum clique a desfaz */
  const travada = p > 1;
  ["btnCeMarcar", "btnCeLimpar", "ceObjetivo", "ceEscopo", "ceBusca", "ceCurto"].forEach((id) => { if ($(id)) $(id).disabled = travada; });
  try { $("ceEscolha").open = p === 1; } catch (e) {}
  $("cePromptCx").hidden = p !== 2 || !cePedido;
  $("ceColarCx").hidden = p !== 2;
  $("ceComparar").hidden = !(p === 3 && ceConf);
}

function cePintar() {
  const r = ceStats;
  $("ceResumo").textContent = r.total && !ceForcadas && (ceEscopo !== "fila" || ceBusca)
    ? t("ce_resumo_escopo", { n: ceNotas.length, e: t("ce_esc_" + ceEscopo) })
    : r.total && !ceForcadas && ceObjetivo !== "completar"
    ? t("ce_resumo_obj", { n: r.fila, esc: r.escondidos || 0 })
    : r.total
    ? t("ce_resumo", { r: ceRodada, f: r.fracos, m: r.medios, b: r.bons, n: r.total })
      + (r.escondidos ? " · " + t("ce_resumo_esc", { n: r.escondidos }) : "")
    : t("cq_sem_cartoes");
  $("btnCeMostrarRev").hidden = !r.escondidos;
  const cx = $("ceLista");
  cx.innerHTML = "";
  if (r.total && !ceNotas.length) cx.append(ceEl("p", "nota", t(ceForcadas ? "ce_nenhum" : "ce_nada_fila")));
  const nPorTopico = {};
  ceNotas.forEach((n) => { nPorTopico[n.chave] = (nPorTopico[n.chave] || 0) + 1; });
  const variosTopicos = Object.keys(nPorTopico).length > 1;
  let topicoAnt = null;
  ceNotas.slice(0, ceMostrando).forEach((n, i) => {
    /* (v19.13.0) o tópico como cabeçalho: dá para ver de onde é cada grupo de cartões (o da origem sinalizado) */
    if (variosTopicos && n.chave !== topicoAnt) {
      topicoAnt = n.chave;
      const daOrigem = ceOrigem && ceOrigem.chaves.indexOf(n.chave) >= 0;
      cx.append(ceEl("div", "ce-grupo" + (daOrigem ? " ce-grupo-origem" : ""),
        ceNomeTopico(n) + " · " + nPorTopico[n.chave] + (daOrigem ? " · " + t("ce_grupo_origem") : "")));
    }
    const lin = ceEl("label", "ce-item");
    const ck = ceEl("input"); ck.type = "checkbox"; ck.checked = ceSel.has(i); ck.disabled = cePasso > 1;
    ck.onchange = () => {
      if (cePasso > 1) { ck.checked = ceSel.has(i); return; }
      if (ck.checked) {
        if (ceSel.size >= CE_LIM.lote) { ck.checked = false; ceStatus(t("ce_lote_cheio", { max: CE_LIM.lote }), "aviso"); return; }
        ceSel.add(i);
      } else ceSel.delete(i);
      ceContarSel(); cePintarRodape();
    };
    const corpo = ceEl("span", "ce-corpo");
    const topo = ceEl("span", "ce-topo");
    topo.append(ceSelo(n.nivel), ceEl("span", "ce-f", " " + cqTrecho(cqRevelado(n.card), 120)));
    corpo.append(topo);
    const falta = n.defeitos.length ? t("ce_falta", { x: n.defeitos.map((d) => t("ce_def_" + d)).join(" · ") }) : "";
    if (falta) corpo.append(ceEl("span", "ce-def", falta));
    /* o tópico na linha só quando nada mais o diz: nem cabeçalho (vários tópicos) nem a faixa da origem */
    if (!variosTopicos && !(ceOrigem && !ceOrigem.fora && !ceForcadas)) corpo.append(ceEl("span", "cq-onde", [n.disciplina, n.topico].filter(Boolean).join(" · ")));
    /* prévia do cartão inteiro, como ele fica no baralho (a lista mostra só um trecho) */
    const acoesI = ceEl("span", "ce-acoes-item");
    const previa = ceEl("div", "ce-previa"); previa.hidden = true;
    const bv = ceEl("button", "btn-min ce-ver", t("ce_ver_cartao")); bv.type = "button"; bv.title = t("ce_ver_cartao_tip");
    bv.onclick = (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      previa.hidden = !previa.hidden;
      bv.textContent = t(previa.hidden ? "ce_ver_cartao" : "ce_ocultar_cartao");
      if (!previa.hidden && !previa.children.length) { try { renderCartaoEstilizado(previa, n.card, true); } catch (e) { previa.textContent = cardToLine(n.card); } }
    };
    acoesI.append(bv);
    /* cartão da BANCADA: leva ao texto dele no editor */
    if (cePasso === 1 && cqEhBancada(n.chave) && n.card && n.card.line) {
      const bt = ceEl("button", "btn-min ce-ver", t("ce_no_texto")); bt.type = "button"; bt.title = t("ce_no_texto_tip");
      bt.onclick = (ev) => { ev.preventDefault(); ev.stopPropagation(); try { $("dlgCartElevar").close(); irParaLinha(n.card.line); } catch (e) {} };
      acoesI.append(bt);
    }
    corpo.append(acoesI, previa);
    lin.append(ck, corpo);
    cx.append(lin);
  });
  $("btnCeMais").hidden = ceNotas.length <= ceMostrando;
  /* com origem, o placar da biblioteca inteira só confunde: a faixa da origem diz o que importa */
  $("ceResumo").hidden = !!(ceOrigem && !ceForcadas);
  cePintarOrigem();
  ceContarSel();
  cePintarRodape();
}

/* a rodada: os piores da fila, já escolhidos */
function ceMarcarPiores() {
  if (cePasso > 1) return;
  ceSel = new Set();
  for (let i = 0; i < Math.min(CE_LIM.lote, ceNotas.length); i++) ceSel.add(i);
  ceMostrando = Math.max(ceMostrando, CE_LIM.lote);
  cePintar();
}

/* Passo 1. Gera o prompt (uma vez por rodada) e COPIA. Clicar de novo só copia de novo: não refaz
 * a rodada nem apaga a resposta que já foi colada. */
function ceGerarPrompt() {
  if (!cePedido) {
    const itens = [...ceSel].sort((a, b) => a - b).map((i) => ceNotas[i]);
    if (!itens.length) return;
    cePedido = { itens, ...ceMontarPrompt(itens) };
    ceConf = null;
    try { matReg("cartoes", "prompt em lote para elevar ao padrão", itens.length + " cartões"); } catch (e) {}
  }
  $("cePrompt").value = cePedido.texto;
  try { mostrarTamanho("cePromptTam", $("cePrompt").value); } catch (e) {}
  if (cePasso === 1) cePasso = 2;
  cePintar();
  try { $("ceColar").focus(); } catch (e) {}
  try { $("ceColarCx").scrollIntoView(); } catch (e) {}
  return ceCopiarPrompt();
}

async function ceCopiarPrompt() {
  try {
    await navigator.clipboard.writeText($("cePrompt").value);
    ceStatus(t("ce_msg_copiado"), "ok"); ceFlash("btnCePrompt", t("ce_flash_copiado"));
  } catch (e) {
    let copiou = false;
    try { $("cePrompt").select(); copiou = !!document.execCommand("copy"); } catch (e2) {}
    if (copiou) { ceStatus(t("ce_msg_copiado"), "ok"); ceFlash("btnCePrompt", t("ce_flash_copiado")); }
    else ceStatus(t("ce_copiar_manual"), "aviso");
  }
}

/* Passo 2. Cola da área de transferência (se o navegador deixar) e já confere. */
async function ceColarDaArea() {
  try {
    const txt = await navigator.clipboard.readText();
    if (!String(txt || "").trim()) { ceStatus(t("ce_colar_vazio"), "aviso"); return; }
    $("ceColar").value = txt;
    ceFlash("btnCeColarClip", t("ce_flash_colado"));
    ceConferirColagem();
  } catch (e) {
    try { $("ceColar").focus(); } catch (e2) {}
    ceStatus(t("ce_msg_sem_area"), "aviso");
  }
}

async function ceConferirColagem() {
  if (!cePedido) return;
  let resposta = $("ceColar").value;
  if (!resposta.trim()) { ceStatus(t("ce_colar_vazio"), "aviso"); uiAlert(t("ce_colar_vazio")); return; }
  /* 1) as correções automáticas do painel antigo */
  const auto = ceAutoCorrigir(resposta);
  resposta = auto.texto;
  /* 2) resposta SEM âncoras: se vieram exatamente tantos cartões quanto os marcados, dá para associar NA ORDEM — só com
   *    a sua confirmação e com o antes/depois à vista (associar errado troca um cartão pelo de outro assunto) */
  let semAncora = false;
  if (!/^\s*@@\s*\d+\s*$/m.test(resposta)) {
    let cards = [];
    try { cards = parseText(resposta, []).cards; } catch (e) { cards = []; }
    const n = cePedido.itens.length;
    if (cards.length === n && n > 0) {
      const ok = await uiConfirm(t("ce_sem_ancora_conf", { n }));
      if (!ok) { ceStatus(t("ce_sem_ancora_recusou"), "aviso"); return; }
      resposta = cards.map((c, k) => "@@ " + (k + 1) + "\n" + cardToLine(c)).join("\n\n");
      semAncora = true;
    } else if (cards.length) {
      ceStatus(t("ce_sem_ancora_erro", { k: cards.length, n }), "aviso");
      uiAlert(t("ce_sem_ancora_erro", { k: cards.length, n }));
      return;
    }
  }
  ceConf = ceConferir(resposta, cePedido.itens, cePedido.blocos);
  ceConf.autoAjustes = auto.ajustes;
  ceConf.semAncora = semAncora;
  cePasso = 3;
  cePintarComparacao();
  cePintarRodape();
  const n = ceConf.itens.length;
  const naoMelhoraram = ceConf.itens.filter((x) => x.avisos.some((a) => a.id === "continua")).length;
  ceStatus((ceConf.erros.length && !n ? t("ce_msg_conf_erro") : t("ce_msg_colou", { n }))
    + (auto.ajustes.length ? " " + t("ce_auto_msg", { n: auto.ajustes.length }) : "")
    + (semAncora ? " " + t("ce_sem_ancora_msg") : "")
    + (naoMelhoraram ? " " + t("ce_continua_msg", { n: naoMelhoraram }) : ""), (ceConf.erros.length || naoMelhoraram) ? "aviso" : "ok");
  try { $("ceComparar").scrollIntoView(); } catch (e) {}
}

function cePintarComparacao() {
  const cx = $("ceComparar");
  cx.innerHTML = ""; cx.hidden = false;
  const c = ceConf;
  const atualizaBotao = () => { $("btnCeAplicar").textContent = t("ce_aplicar", { n: c.itens.filter((x) => x.aceitar).length }); $("btnCeAplicar").dataset.rotulo = $("btnCeAplicar").textContent; };
  c.erros.forEach((e) => cx.append(ceEl("div", "ce-erro", e)));

  c.itens.forEach((it) => {
    const box = ceEl("div", "ce-cmp");
    const ck = ceEl("input"); ck.type = "checkbox";
    it.aceitar = !it.avisos.some((a) => a.id === "encolheu" || a.id === "perdeu" || a.id === "continua");
    ck.checked = it.aceitar;
    ck.onchange = () => { it.aceitar = ck.checked; atualizaBotao(); };
    const cab = ceEl("label", "cq-grupo-tit ce-cmp-cab");
    cab.append(ck, ceSelo(it.nivelAntes), ceEl("span", "ce-seta", "→"), ceSelo(it.nivelDepois),
      ceEl("span", "", " " + t("ce_cmp_tit", { a: it.antes.length, d: it.depois.length })));
    box.append(cab);
    /* o que mudou, em requisitos: ganhou / perdeu */
    const ganhou = [], perdeu = [];
    if (it.reqDepois) it.reqAntes.requisitos.forEach((r, i) => {
      const d = it.reqDepois.requisitos[i];
      if (!r.aplica || !d.aplica) return;
      if (!r.ok && d.ok) ganhou.push(t("ce_req_" + r.id));
      if (r.ok && !d.ok) perdeu.push(t("ce_req_" + r.id));
    });
    const resumo = ceEl("div", "ce-mudou");
    if (it.reqDepois) resumo.append(ceEl("span", "", t("ce_cmp_req", { a: it.reqAntes.cumpridos, d: it.reqDepois.cumpridos, t: it.reqDepois.total })));
    if (ganhou.length) resumo.append(ceEl("span", "ce-ok", " · " + t("ce_ganhou", { x: ganhou.join(", ") })));
    if (perdeu.length) resumo.append(ceEl("span", "ce-falta", " · " + t("ce_perdeu_req", { x: perdeu.join(", ") })));
    box.append(resumo);
    if (it.reqDepois) { const faltam = it.reqDepois.requisitos.filter((r) => r.aplica && !r.ok); if (faltam.length) box.append(ceChecklist(it.reqDepois)); }
    it.avisos.forEach((a) => box.append(ceEl("div", "ce-aviso", t("ce_av_" + a.id, a))));
    const det = ceEl("details", "ce-det");
    det.append(ceEl("summary", "", t("ce_ver_texto")));
    const par = ceEl("div", "ce-par");
    const a1 = ceEl("div", "ce-lado"); a1.append(ceEl("b", "", t("ce_antes")), ceEl("pre", "", it.antes));
    const a2 = ceEl("div", "ce-lado"); a2.append(ceEl("b", "", t("ce_depois")), ceEl("pre", "", it.depois));
    par.append(a1, a2);
    det.append(par);
    box.append(det);
    cx.append(box);
  });
  /* os avisos de âncora vão DEPOIS dos cartões: o que importa (o antes e depois) aparece primeiro */
  c.avisos.forEach((e) => cx.append(ceEl("div", "ce-aviso", e)));
  atualizaBotao();
}

/* Passo 3. Aplica, guarda o que voltou sem melhorar como tentativa, e JÁ deixa a próxima rodada pronta. */
async function ceAplicar() {
  if (!ceConf) return;
  const aceitos = ceConf.itens.filter((x) => x.aceitar);
  if (!aceitos.length) { ceStatus(t("ce_nenhum_aceito"), "aviso"); uiAlert(t("ce_nenhum_aceito")); return; }
  if (!(await uiConfirm(t("ce_conf_aplicar", { n: aceitos.length })))) return;
  const naoAceitos = ceConf.itens.filter((x) => !x.aceitar).map((x) => x.nota.card)
    .concat(cePedido ? cePedido.itens.filter((n, i) => !ceConf.itens.some((x) => x.id === i + 1)).map((n) => n.card) : []);
  const r = ceAplicarLote(aceitos);
  try { ceMarcarTentativa(naoAceitos); } catch (e) {}
  ceProximaRodada();
  try { matRender(); } catch (e) {}
  ceStatus(t("ce_msg_aplicada2", { r: ceRodada - 1, n: r.trocados }) + (r.naoAchou ? " " + t("ce_msg_nao_achou", { m: r.naoAchou }) : "")
    + (ceNotas.length ? " " + t("ce_msg_rodada", { r: ceRodada, n: ceSel.size }) : ""), "ok");
}

/* limpa a rodada e escolhe a seguinte */
function ceProximaRodada() {
  ceConf = null; cePedido = null; ceSel = new Set(); ceForcadas = null; cePasso = 1; ceRodada++;
  $("ceColar").value = ""; $("cePrompt").value = "";
  ceCalcular(); ceMarcarPiores();
}

/* descartar a rodada: o que voltou e não foi aplicado conta como tentativa */
async function ceDescartar() {
  if (cePasso === 1) return;
  if (!(await uiConfirm(t("ce_conf_descartar")))) return;
  try { if (cePedido) ceMarcarTentativa(cePedido.itens.map((n) => n.card)); } catch (e) {}
  ceConf = null; cePedido = null; cePasso = 1; $("ceColar").value = ""; $("cePrompt").value = "";
  ceCalcular(); ceMarcarPiores();
  ceStatus(t("ce_msg_descartada"), "aviso");
}

/* trocar a seleção: só depois de avisar que descarta o prompt e a resposta */
async function ceTrocarSelecao() {
  if (cePasso === 1) return;
  if (!(await uiConfirm(t("ce_conf_nova")))) return;
  ceConf = null; cePedido = null; cePasso = 1; $("ceColar").value = ""; $("cePrompt").value = "";
  cePintar();
  ceStatus(t("ce_msg_selecao"), "aviso");
  try { $("ceEscolha").open = true; } catch (e) {}
}

async function ceDesfazer() {
  if (!(await uiConfirm(t("ce_conf_desfazer")))) return;
  const r = ceDesfazerLote();
  ceCalcular(); cePintar();
  try { matRender(); } catch (e) {}
  ceStatus(t("ce_desfeito", { n: r.desfeitos, m: r.pulados }), "ok");
}

/* opc.notas: abre com ESTES cartões (vindos do gerenciador), fracos ou não. */
function ceAbrir(opc) {
  ceForcadas = opc && Array.isArray(opc.notas) ? opc.notas : null;
  ceOrigem = null;
  if (ceForcadas && ceForcadas.length) {
    const chs = [...new Set(ceForcadas.map((n) => n.chave))];
    ceOrigem = { chaves: chs, nome: chs.length === 1 ? ceNomeTopico(ceForcadas[0]) : t("ce_origem_n", { n: chs.length }),
      volta: (opc && opc.volta) || null, fora: false };
  }
  ceObjetivo = opc && CE_OBJETIVOS.indexOf(opc.objetivo) >= 0 ? opc.objetivo : "completar";
  ceEscopo = opc && CE_ESCOPOS.indexOf(opc.escopo) >= 0 ? opc.escopo : "fila";
  ceBusca = ""; ceCurto = false;
  cePintarObjetivos();
  ceMostrando = CE_LIM.visiveis; ceSel = new Set(); ceConf = null; cePedido = null; cePasso = 1; ceRodada = 1;
  $("ceColar").value = ""; $("cePrompt").value = "";
  ceUltimaMigracao = null;
  ceCalcular();
  ceMarcarPiores();
  ceStatus((ceNotas.length ? t("ce_msg_rodada", { r: ceRodada, n: ceSel.size }) : t("ce_msg_nada"))
    + (ceUltimaMigracao && ceUltimaMigracao.migrados ? " " + t("ce_mig_msg", { n: ceUltimaMigracao.migrados }) : ""), ceNotas.length ? "" : "ok");
  dicasDosBotoes(CE_DICAS);
  abrirModal("dlgCartElevar");
  try { matReg("cartoes", "elevar ao padrão aberto", ceNotas.length + " na fila"); } catch (e) {}
}

if (typeof document !== "undefined" && $("btnCartElevar")) {
  $("btnCartElevar").onclick = () => ceAbrir();
  /* na bancada o "Melhorar cartões" já abre só nos cartões dela (onde a revisão manual antiga agia) */
  if ($("btnBancaElevar")) $("btnBancaElevar").onclick = () => ceAbrir({ escopo: "bancada" });
  if ($("ceObjetivo")) $("ceObjetivo").onchange = () => { if (!ceTrocarObjetivo($("ceObjetivo").value)) $("ceObjetivo").value = ceObjetivo; };
  if ($("ceEscopo")) $("ceEscopo").onchange = () => { if (!ceMudarFiltro("escopo", $("ceEscopo").value)) $("ceEscopo").value = ceEscopo; };
  if ($("ceBusca")) $("ceBusca").oninput = () => { if (!ceMudarFiltro("busca", $("ceBusca").value)) $("ceBusca").value = ceBusca; };
  if ($("ceCurto")) $("ceCurto").onchange = () => { if (!ceMudarFiltro("curto", $("ceCurto").checked)) $("ceCurto").checked = ceCurto; };
  Object.keys(CE_ATALHOS).forEach((id) => { if ($(id)) $(id).onclick = () => { ceMarcarPor(CE_ATALHOS[id]); }; });
  if ($("cePrompt")) $("cePrompt").oninput = () => { try { mostrarTamanho("cePromptTam", $("cePrompt").value); } catch (e) {} };
  if ($("btnCeFechar")) $("btnCeFechar").onclick = () => ceFecharEVoltar();
  if ($("btnCeMais")) $("btnCeMais").onclick = () => { ceMostrando += CE_LIM.visiveis; cePintar(); flashBotao($("btnCeMais")); };
  if ($("btnCeMarcar")) $("btnCeMarcar").onclick = () => { ceMarcarPiores(); if (cePasso === 1) flashBotao($("btnCeMarcar")); };
  if ($("btnCeLimpar")) $("btnCeLimpar").onclick = () => { if (cePasso > 1) return; ceSel = new Set(); cePintar(); flashBotao($("btnCeLimpar")); };
  if ($("btnCePrompt")) $("btnCePrompt").onclick = () => (cePasso === 1 ? ceGerarPrompt() : ceCopiarPrompt());
  if ($("btnCeCopiar")) $("btnCeCopiar").onclick = () => { flashBotao($("btnCeCopiar")); return ceCopiarPrompt(); };
  if ($("btnCeColarClip")) $("btnCeColarClip").onclick = ceColarDaArea;
  if ($("btnCeConferir")) $("btnCeConferir").onclick = ceConferirColagem;
  if ($("btnCeAplicar")) $("btnCeAplicar").onclick = ceAplicar;
  if ($("btnCeDescartar")) $("btnCeDescartar").onclick = ceDescartar;
  if ($("btnCeNova")) $("btnCeNova").onclick = ceTrocarSelecao;
  if ($("btnCeDesfazer")) $("btnCeDesfazer").onclick = ceDesfazer;
  if ($("btnCeMostrarRev")) $("btnCeMostrarRev").onclick = async () => {
    if (cePasso > 1) return;
    if (!(await uiConfirm(t("ce_conf_mostrar_rev")))) return;
    ceRevLimpar(); ceCalcular(); ceMarcarPiores();
    ceStatus(t("ce_msg_rev_limpo"), "ok");
  };
  if ($("ceColar")) $("ceColar").onpaste = () => setTimeout(() => { if (cePedido && $("ceColar").value.trim()) ceConferirColagem(); }, 60);
}

/* =====================================================================
 * (19.240.0) A SUA AVALIAÇÃO DO CARTÃO — além da regra automática
 *
 * A regra (ceAvaliar) mede a FORMA: resposta completa, "saiba mais", dica na lacuna. Ela não sabe se o cartão está
 * ERRADO, se é CONFUSO ou se a lacuna escondeu a palavra errada — isso só quem estuda percebe, na hora de responder.
 * Como no Anki (as bandeiras) e na prática de revisão espaçada: a nota de MEMÓRIA (1–4) mede você; esta marca mede o
 * CARTÃO. Marca-se num toque, sem parar o estudo; o motivo e a observação são opcionais; conserta-se depois, em lote.
 *  · a marca: { m: [motivos], obs, em, top, f } por cartão (o tópico + a frente normalizada);
 *  · o cartão que você ERRA muito (a "sanguessuga" da agenda: ESTC_LEECH_LIMIAR erros) também é sinal de cartão mal
 *    feito: entra na mesma fila, mesmo sem marca;
 *  · no "Melhorar cartões" os marcados vêm primeiro, mesmo que a regra os ache bons, e o motivo vai no pedido à IA;
 *    melhorado o cartão, a marca sai.
 * ===================================================================== */
const CAV_CH = "eac_cartao_avaliacao";
/* (19.242.0) "longo" — longo demais: vai para o "Dividir cartões longos" */
const CAV_MOTIVOS = ["errado", "confuso", "incompleto", "lacuna", "longo", "inutil"];
function cavLer() {
  try { const o = JSON.parse(localStorage.getItem(CAV_CH) || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch (e) { return {}; }
}
function cavGravar(o) { try { localStorage.setItem(CAV_CH, JSON.stringify(o || {})); } catch (e) {} }
function cavChave(n) {
  const c = (n && n.card) || {};
  const norm = typeof cqNormal === "function" ? cqNormal(String(c.front || "")) : String(c.front || "").toLowerCase().replace(/\s+/g, " ").trim();
  return String((n && n.chave) || "") + "|" + norm.slice(0, 240);
}
function cavDe(n) { if (!n || !n.card) return null; return cavLer()[cavChave(n)] || null; }
function cavTotal() { return Object.keys(cavLer()).length; }
/* marca (ou troca a marca de) um cartão; devolve como ele estava antes (para o desfazer) */
function cavMarcar(n, motivos, obs) {
  if (!n || !n.card) return null;
  const o = cavLer(), k = cavChave(n);
  const antes = o[k] ? JSON.parse(JSON.stringify(o[k])) : null;
  const m = (motivos || []).filter((x) => CAV_MOTIVOS.indexOf(x) >= 0);
  o[k] = { m: [...new Set(m)], obs: String(obs == null ? ((antes && antes.obs) || "") : obs).slice(0, 300), em: new Date().toISOString(),
    top: [n.disciplina, n.topico].filter(Boolean).join(" › "), f: String(n.card.front || "").replace(/\s+/g, " ").slice(0, 90) };
  cavGravar(o);
  try { matReg("cartoes", "cartão marcado para melhorar", o[k].top + " · " + (o[k].m.join(", ") || "sem motivo") + " · " + o[k].f.slice(0, 50)); } catch (e) {}
  return antes;
}
/* volta a marca ao que era (null = sem marca) */
function cavRestaurar(n, antes) {
  if (!n || !n.card) return false;
  const o = cavLer(), k = cavChave(n);
  if (antes) o[k] = antes; else delete o[k];
  cavGravar(o);
  return true;
}
function cavTirar(n) {
  const o = cavLer(), k = cavChave(n);
  if (!o[k]) return null;
  const antes = o[k];
  delete o[k];
  cavGravar(o);
  try { matReg("cartoes", "marca de 'melhorar' tirada do cartão", (antes.top || "") + " · " + String(antes.f || "").slice(0, 50)); } catch (e) {}
  return antes;
}
function cavMotivosTxt(a) { return a && a.m && a.m.length ? a.m.map((x) => t("cav_m_" + x)).join(", ") : t("cav_sem_motivo"); }
/* (19.244.0) O CARTÃO ERRADO SAI DA AGENDA até ser corrigido — como o "suspender" do Anki, mas sem um passo a mais:
 * revisar um cartão errado é decorar o erro. A marca "errado" basta; ela é a própria suspensão, então volta sozinho
 * quando o cartão é melhorado (a marca sai), quando você desliga o motivo "errado" ou desfaz. Na SEQUÊNCIA (passar
 * pela lista, sem agenda) ele continua aparecendo, com o selo, para você poder conferir. */
function cavEhFora(a) { return !!(a && Array.isArray(a.m) && a.m.indexOf("errado") >= 0); }
function cavForaDaAgenda(n) { return cavEhFora(cavDe(n)); }
/* um teste rápido para muitas notas (lê as marcas uma vez só) */
function cavFiltroFora() {
  const o = cavLer();
  if (!Object.keys(o).some((k) => cavEhFora(o[k]))) return () => false;
  return (n) => !!(n && n.card) && cavEhFora(o[cavChave(n)]);
}
/* o cartão que você erra muito (a sanguessuga da agenda) */
function cavRegsAgenda() {
  try {
    if (typeof ESTC_CH_REGS !== "undefined" && typeof estcLerJSON === "function") return estcLerJSON(ESTC_CH_REGS, {}) || {};
    if (typeof estcRegs !== "undefined" && estcRegs) return estcRegs;
  } catch (e) {}
  return {};
}
function cavSanguessuga(n, regs) {
  if (!n || !n.card || typeof estcIdsDoCard !== "function") return false;
  const lim = typeof ESTC_LEECH_LIMIAR !== "undefined" ? ESTC_LEECH_LIMIAR : 8;
  const R = regs || cavRegsAgenda();
  let ids = [];
  try { ids = estcIdsDoCard(n.card) || []; } catch (e) { ids = []; }
  return ids.some((id) => ((R[id] || {}).l || 0) >= lim);
}
/* o que vai no pedido à IA sobre os cartões marcados (vazio se nenhum) */
function cavBlocoPrompt(itens) {
  const regs = cavRegsAgenda();
  const linhas = [];
  (itens || []).forEach((n, i) => {
    const a = cavDe(n), s = cavSanguessuga(n, regs);
    if (!a && !s) return;
    const partes = [];
    if (a) partes.push(t("cav_prompt_marca", { m: cavMotivosTxt(a) }) + (a.obs ? " — “" + a.obs + "”" : ""));
    if (s) partes.push(t("cav_prompt_sang"));
    linhas.push(t("cav_prompt_item", { n: i + 1, x: partes.join("; ") }));
  });
  return linhas.length ? t("cav_prompt_tit") + "\n" + linhas.join("\n") : "";
}
