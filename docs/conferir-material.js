/* =====================================================================
 * CONFERÊNCIA AUTOMÁTICA DO MATERIAL (19.328.0)
 *
 * POR QUE EXISTE. O que a IA escrevia chegava em "Para conferir" como "sem alerta" mesmo com a resposta solta, com um
 * artigo que a lei não tem ou com a "literalidade" trocada: o app sabia ver cada um desses defeitos, mas só depois de o
 * cartão estar guardado (Melhorar cartões). Aqui a conferência acontece ANTES de a pessoa ver, e vale para todo caminho:
 * Claude, resposta colada e "Preparar o tópico".
 *
 * ┌── MAPA DO ARQUIVO ───────────────────────────────────────────────┐
 * │ cnfContexto      as leis da biblioteca, lidas uma vez por rodada  │
 * │ cnfCitacoes      cada artigo citado: existe na lei guardada?      │
 * │ cnfAlinhar       o trecho "igual ao da lei" × o artigo, palavra   │
 * │                  a palavra                                        │
 * │ cnfCartao, cnfQuestao, cnfResumo   os defeitos de cada tipo       │
 * │ cnfPlano, cnfItem   aplica num plano ou num item da esteira       │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * REGRAS DE OURO ao mexer aqui:
 *  1. SÓ ACUSA O QUE PROVA. Lei fora da biblioteca, lei guardada pela metade ou citação sem lei não viram alerta: ficam
 *     como "não conferido". Alarme falso ensina a pessoa a ignorar o alerta.
 *  2. NÃO DIZ QUE ESTÁ CERTO. O app confere o artigo, a cópia da lei e a forma do cartão; a explicação continua sendo da IA.
 *  3. NUNCA ESCREVE NO MATERIAL. Devolve avisos; quem decide é a pessoa, na esteira.
 *
 * O item ganha it.conf = { v, ok:[…artigos conferidos], sem:[…leis que faltam], igual:true, corrigido:[…] } e avisos com
 * c = um dos CNF_AVISOS (os outros avisos do item não são tocados).
 * ===================================================================== */
const CNF_V = 1;
const CNF_AVISOS = ["fraco", "art_nao_existe", "lei_difere", "lei_outro_art", "q_defeito"];
const CNF_TIPOS = { cartao_novo: 1, cartao_alterado: 1, questao: 1, resumo: 1 };
const CNF_IGUAL_MIN = 0.6;       /* menos parecido que isto com o artigo citado: não é cópia dele */
const CNF_OUTRO_MIN = 0.85;      /* para dizer "este texto é do art. X", tem de ser quase todo dele */
const CNF_DUVIDA_MIN = 0.75;     /* a citação não diz a lei: a do tópico só vale se o texto casar bem com ela */
const CNF_TRECHO_MIN = 6;        /* trecho com menos palavras que isto não prova nada */
const CNF_PULO = 6;              /* até aqui, palavras da lei que faltam no meio são omissão; mais que isso, trecho pulado */
/* palavras que não mudam o sentido: diferença só nelas não é defeito. "não", "salvo", "ou", "até" ficam de fora de propósito */
const CNF_LEVES = new Set("a o as os um uma uns umas de do da dos das em no na nos nas ao aos e que se por pelo pela pelos pelas para com sua seu suas seus n art arts artigo inciso caput paragrafo lei".split(" "));
/* a palavra da lei que, faltando, muda a regra */
const CNF_GRAVES = new Set("nao salvo exceto excetuado excetuados ressalvado ressalvada ressalvados ressalvadas somente apenas vedado vedada vedados vedadas nem sem desde nunca exclusivamente privativamente facultado facultada".split(" "));

/* ---------------- palavras ---------------- */
function cnfNorm(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
function cnfPalavras(s) { return (String(s || "").match(/[A-Za-zÀ-ÿ0-9]+/g) || []).map((x) => ({ x, n: cnfNorm(x).replace(/^(\d+)o$/, "$1") })); }
/* "25% (vinte e cinco por cento)", "(Redação dada pela Lei…)", "(art. 30, I)": o que está entre parênteses não entra na comparação */
function cnfSemParenteses(s) {
  let v = String(s || ""), antes = "";
  while (v !== antes) { antes = v; v = v.replace(/\((?!\s*(?:\.{3}|…)\s*\))[^()]*\)/g, " "); }
  /* as notas que a página do Planalto põe soltas entre os dispositivos */
  return v.replace(/^\s*(?:Vig[êe]ncia|Regulamento|Produ[çc][ãa]o de efeitos?|Vide [^\n]{0,80})\s*$/gim, " ");
}

/* ---------------- a biblioteca, uma vez por rodada ---------------- */
function cnfContexto(chave) {
  let lista = [], topico = [];
  try { lista = leisLista(); } catch (e) { lista = []; }
  try { topico = chave && typeof leisDoTopico === "function" ? leisDoTopico(chave) : []; } catch (e) { topico = []; }
  return { lista, topico, arts: new Map() };
}
function cnfArtigos(cx, l) {
  if (!cx.arts.has(l.id)) { let a = []; try { a = leiArtigosEfetivos(l); } catch (e) { a = []; } cx.arts.set(l.id, a); }
  return cx.arts.get(l.id);
}
/* o maior número de artigo da lei guardada */
function cnfUltimo(cx, l) { return cnfArtigos(cx, l).reduce((m, a) => Math.max(m, parseInt(a.num, 10) || 0), 0); }
function cnfLeiNome(l) { return String((l && l.nome) || "").trim(); }

/* ---------------- as citações ---------------- */
/* [{ num, rotulo, lei, estado: "ok" | "nao_existe" | "sem_lei" | "duvida", texto }], uma por artigo e lei */
function cnfCitacoes(texto, cx) {
  const out = [], ja = new Set();
  let L = [];
  try { L = leiCitacoesNoTexto(texto); } catch (e) { L = []; }
  L.forEach((c) => {
    let r = {};
    try { r = leiResolverCitacao(c, cx.lista, cx.topico) || {}; } catch (e) { r = {}; }
    const l = r.lei || null, rotulo = String(c.rotulo || "").replace(/\s+/g, " ").trim();
    const ch = (l ? l.id : cnfNorm(rotulo)) + "|" + c.num;
    if (ja.has(ch)) return;
    ja.add(ch);
    const it = { num: c.num, rotulo, lei: l, texto: c.texto, estado: "duvida" };
    if (!l) it.estado = rotulo && r.motivo === "desconhecida" ? "sem_lei" : "duvida";
    else if (leiTemArtigo(l, c.num)) it.estado = "ok";
    /* só acusa além do fim da lei: um número que falta no meio pode ser texto guardado com buraco */
    else if (rotulo && r.via !== "alteradora" && (parseInt(c.num, 10) || 0) > cnfUltimo(cx, l) && cnfUltimo(cx, l) > 0) it.estado = "nao_existe";
    out.push(it);
  });
  return out;
}
/* o artigo que mais fala do assunto do cartão, só quando ganha com folga: { num } ou null */
function cnfSugerir(texto, l, cx) {
  const util = (s) => new Set(cnfPalavras(s).map((x) => x.n).filter((n) => n.length > 3 && !CNF_LEVES.has(n) && !/^\d+$/.test(n)));
  const q = util(texto), A = cnfArtigos(cx, l).map((a) => ({ num: a.num, p: util(a.texto) }));
  if (q.size < 5 || A.length < 3) return null;
  const df = {};
  A.forEach((a) => a.p.forEach((w) => { if (q.has(w)) df[w] = (df[w] || 0) + 1; }));
  const peso = (w) => Math.log(1 + A.length / df[w]);
  let total = 0;
  q.forEach((w) => { total += df[w] ? peso(w) : Math.log(1 + A.length); });
  const R = A.map((a) => { let s = 0; q.forEach((w) => { if (a.p.has(w)) s += peso(w); }); return { num: a.num, s: s / total }; }).sort((x, y) => y.s - x.s);
  return R[0].s >= 0.35 && R[0].s >= (R[1] ? R[1].s : 0) * 1.35 ? { num: R[0].num } : null;
}

/* ---------------- a cópia da lei, palavra a palavra ---------------- */
/* alinha o trecho Q dentro do artigo A (alinhamento local; pular um pedaço da lei custa o mesmo, curto ou longo).
 * Devolve { igual (0 a 1), dif: [{ q, a }], falta: [palavras da lei que sumiram do meio] } */
function cnfAlinhar(trecho, artigo) {
  const Q = cnfPalavras(trecho), A = cnfPalavras(artigo), n = Q.length, m = A.length;
  if (!n || !m) return { igual: 0, dif: [], falta: [] };
  const W = m + 1, H = new Float32Array((n + 1) * W), G = new Float32Array((n + 1) * W), T = new Uint8Array((n + 1) * W), TG = new Uint8Array((n + 1) * W);
  let bi = 0, bj = 0, best = 0;
  for (let j = 0; j <= m; j++) G[j] = -99;
  for (let i = 1; i <= n; i++) {
    G[i * W] = -99;
    for (let j = 1; j <= m; j++) {
      const p = i * W + j, abre = H[p - 1] - 3, segue = G[p - 1];
      G[p] = abre >= segue ? abre : segue; TG[p] = abre >= segue ? 1 : 0;      /* 1: o pulo começa aqui */
      const d = H[p - W - 1] + (Q[i - 1].n === A[j - 1].n ? 2 : -1), u = H[p - W] - 1;
      let v = 0, t0 = 0;
      if (d > v) { v = d; t0 = 1; }
      if (u > v) { v = u; t0 = 2; }
      if (G[p] > v) { v = G[p]; t0 = 3; }
      H[p] = v; T[p] = t0;
      if (v > best) { best = v; bi = i; bj = j; }
    }
  }
  /* o caminho de volta */
  const par = new Array(n).fill(-1);        /* a palavra da lei que casa (>= 0) ou que está no lugar (-2 - j) */
  const falta = [];
  let i = bi, j = bj;
  while (i > 0 && j > 0 && T[i * W + j]) {
    const p = i * W + j;
    if (T[p] === 1) { par[i - 1] = Q[i - 1].n === A[j - 1].n ? j - 1 : -2 - (j - 1); i--; j--; }
    else if (T[p] === 2) i--;
    else { const fim = j; while (j > 1 && !TG[i * W + j]) j--; j--; if (fim - j <= CNF_PULO) falta.unshift(...A.slice(j, fim)); }
  }
  const iguais = par.filter((x) => x >= 0).length, dif = [];
  for (let k = 0; k < n; k++) {
    if (par[k] >= 0) continue;
    const d = { q: [], a: [], de: k };
    while (k < n && par[k] < 0) { d.q.push(Q[k]); if (par[k] <= -2) d.a.push(A[-2 - par[k]]); k++; }
    dif.push(d);
  }
  return { igual: iguais / n, dif, falta };
}
/* numeral romano e letra solta são o endereço do dispositivo, não o texto dele */
function cnfPesa(L) { return L.some((x) => !CNF_LEVES.has(x.n) && !/^(?:[a-z]|[ivxl]+)$/.test(x.n)); }
/* "contrário" × "contrária", "importar" × "importe": a mesma palavra, flexionada */
function cnfFlexao(d) {
  const tira = (L) => L.filter((x) => !CNF_LEVES.has(x.n)), q = tira(d.q), a = tira(d.a);
  return q.length === a.length && q.length > 0 && q.every((x, i) => {
    const y = a[i].n, n = Math.min(x.n.length, y.length);
    let k = 0;
    while (k < n && x.n[k] === y[k]) k++;
    return !/\d/.test(x.n + y) && k >= 4 && k >= Math.max(x.n.length, y.length) - 3;
  });
}
/* o endereço do dispositivo ("Art. 12, § 2º, I a III"), que o cartão escreve e a lei não repete */
function cnfEndereco(d) {
  const e = (x) => /^(?:\d+|[a-z]|[ivxl]+|arts?|artigo|inciso|incisos|alinea|alineas|caput|paragrafo|unico)$/.test(x.n);
  if (!d.q.every(e)) return false;
  if (!d.q.some((x) => /\d/.test(x.n))) return !d.a.some((x) => x.n === "ou" || CNF_GRAVES.has(x.n));      /* "II", "e" */
  return d.a.every(e) && (d.de === 0 || !d.q.every((x) => /^\d+$/.test(x.n)));      /* número sozinho no meio da frase é valor ou prazo */
}
function cnfDifConta(d) {
  if (cnfFlexao(d) || cnfEndereco(d)) return false;
  if (d.q.length === 1 && !d.a.length && !CNF_GRAVES.has(d.q[0].n) && d.q[0].n.length < 3) return false;      /* um "ou" a mais */
  return cnfPesa(d.q) || cnfPesa(d.a);
}
/* os trechos que o cartão apresenta como cópia: as linhas "Literalidade — …" e, no cartão de letra de lei, a própria frente */
function cnfTrechos(c) {
  const L = [];
  String((c && c.more) || "").split(/\n|<br\s*\/?>/i).forEach((l) => {
    const m = l.match(/^\s*(?:\+\s*)?(?:literalidade|letra da lei|texto da lei)\s*[—–:-]\s*(.+)$/i);
    if (m) L.push(m[1]);
  });
  if (ceEhLetraDeLei(c)) L.push(ceFrenteNua(c));
  return L;
}
const CNF_RE_ENDERECO = /^\s*Art(?:igo)?\.?\s*\d+(?:\.\d+)?\s*[ºo°]?(?:-[A-Z]\b)?(?:[\s,.]*(?:§+\s*\d+\s*[ºo°]?(?:-[A-Z]\b)?|[Pp]ar[áa]grafo único|[IVXL]+(?:-[A-Z])?(?![A-Za-zÀ-ÿ])|["“]?[a-z]["”]?(?=[\s,.)])|caput))*/;
/* o que comparar: o que está entre aspas, se houver; senão a linha sem o endereço do começo ("Art. 30, § 1º, da LC 101:") */
function cnfMiolo(trecho) {
  const s = String(trecho || ""), asp = s.match(/[“"]([^“”"]{20,})[”"]/g);
  const v = asp ? asp.map((x) => x.slice(1, -1)).join(" … ") : s;
  /* "[atual competência municipal]": nota de quem escreveu o cartão */
  return cnfSemParenteses(v.replace(/\[(?!\s*(?:\.{3}|…))[^\[\]]*\]/g, " ").replace(/^\s*(?:art(?:igo)?\.?\s*\d[^:–—]{0,60}[:–—])\s*/i, " ").replace(CNF_RE_ENDERECO, " "));
}
/* { estado: "igual" | "quase" | "difere" | "outro_art" | "nada", … } — "quase": só flexão ou palavra leve, sem alerta e sem
 * selo; "nada": não deu para comparar */
function cnfComparar(trecho, cits, cx) {
  const miolo = cnfMiolo(trecho), partes = miolo.split(/\s*(?:\(?\s*(?:\.{3,}|…)\s*\)?|\[\s*(?:\.{3}|…)\s*\])\s*/).filter((x) => cnfPalavras(x).length >= CNF_TRECHO_MIN);
  let alvo = cits.filter((c) => c.estado === "ok"), min = CNF_IGUAL_MIN;
  /* "Art. 12" sem dizer a lei, num tópico com mais de uma: o próprio texto diz de qual é */
  if (!alvo.length) { min = CNF_DUVIDA_MIN; cits.filter((c) => c.estado === "duvida" && !c.lei).forEach((c) => cx.topico.forEach((l) => { if (leiTemArtigo(l, c.num)) alvo.push({ num: c.num, lei: l }); })); }
  if (!partes.length || !alvo.length) return { estado: "nada" };
  const txt = (a) => cnfSemParenteses(a.texto);
  const mede = (a) => {
    const R = partes.map((x) => cnfAlinhar(x, txt(a))), n = partes.map((x) => cnfPalavras(x).length), tot = n.reduce((s, x) => s + x, 0);
    return { igual: R.reduce((s, r, i) => s + r.igual * n[i], 0) / tot, dif: [].concat(...R.map((r) => r.dif)), falta: [].concat(...R.map((r) => r.falta)) };
  };
  let top = null;
  alvo.forEach((c) => cnfArtigos(cx, c.lei).filter((a) => leiNumNormal(a.num) === leiNumNormal(c.num)).forEach((a) => { const r = mede(a); if (!top || r.igual > top.igual) top = Object.assign(r, { lei: c.lei, num: c.num }); }));
  if (!top) return { estado: "nada" };
  if (top.igual >= min) {
    const dif = top.dif.filter(cnfDifConta), falta = top.falta.filter((x) => CNF_GRAVES.has(x.n));
    if (!dif.length && !falta.length) return { estado: top.dif.some((d) => cnfPesa(d.q) || cnfPesa(d.a)) || cnfPesa(top.falta) ? "quase" : "igual", lei: top.lei, num: top.num };
    const frase = (P) => P.map((x) => x.x).join(" ");
    return { estado: "difere", lei: top.lei, num: top.num, igual: top.igual, dif: dif.map((d) => ({ q: frase(d.q), a: frase(d.a) })), falta: falta.map((x) => x.x) };
  }
  if (min === CNF_DUVIDA_MIN) return { estado: "nada" };
  /* não é cópia do artigo citado: é de outro artigo da mesma lei? */
  const q = new Set([].concat(...partes.map(cnfPalavras)).map((x) => x.n).filter((x) => !CNF_LEVES.has(x)));
  let outro = null;
  Array.from(new Set(alvo.map((c) => c.lei))).forEach((l) => cnfArtigos(cx, l).forEach((a) => {
    const tem = new Set(cnfPalavras(a.texto).map((x) => x.n));
    let k = 0; q.forEach((w) => { if (tem.has(w)) k++; });
    if (k < q.size * 0.85) return;
    const r = mede(a);
    if (r.igual >= CNF_OUTRO_MIN && (!outro || r.igual > outro.igual)) outro = { igual: r.igual, lei: l, num: a.num };
  }));
  if (outro) return { estado: "outro_art", lei: outro.lei, num: outro.num, citado: top.num };
  return { estado: "nada" };
}

/* ---------------- cada tipo ---------------- */
function cnfVazio() { return { avisos: [], ok: [], sem: [] }; }
function cnfAnotaCitacoes(r, cits, texto, cx) {
  cits.forEach((c) => {
    if (c.estado === "ok") r.ok.push({ a: c.num, l: cnfLeiNome(c.lei) });
    else if (c.estado === "sem_lei") { if (r.sem.indexOf(c.rotulo) < 0) r.sem.push(c.rotulo); }
    else if (c.estado === "nao_existe") {
      const s = cnfSugerir(texto, c.lei, cx);
      r.avisos.push(Object.assign({ c: "art_nao_existe", a: c.num, l: cnfLeiNome(c.lei), u: String(cnfUltimo(cx, c.lei)), lei: c.lei.id }, s ? { s: s.num } : {}));
    }
  });
}
/* cartão que PERGUNTA "certo ou errado" pode trazer um artigo errado de propósito na frente */
function cnfFrenteAfirma(c) { return !/\b(?:certo ou errado|julgue|verdadeiro ou falso|c\s*\/\s*e|v ou f)\b/i.test(String((c && c.front) || "")); }
function cnfCartao(c, cx, antes) {
  const r = cnfVazio(), av = ceAvaliar(c);
  /* o cartão que já era fraco e foi editado não é novidade */
  if (av.nivel === "fraco" && !(antes && ceAvaliar(antes).nivel === "fraco")) r.avisos.push({ c: "fraco", f: av.essenciais.slice() });
  r.nivel = av.nivel;
  const corpo = [cnfFrenteAfirma(c) ? ceFrenteNua(c) : "", c.back, c.more].filter(Boolean).join("\n");
  const cits = cnfCitacoes(corpo, cx);
  cnfAnotaCitacoes(r, cits, ceFrenteNua(c) + " " + (c.back || ""), cx);
  cnfTrechos(c).forEach((tr) => {
    const daLinha = cnfCitacoes(tr, cx).filter((x) => x.estado === "ok" && x.rotulo), x = cnfComparar(tr, daLinha.length ? daLinha.concat(cits) : cits, cx);
    if (x.estado === "igual") r.igual = true;
    else if (x.estado === "difere") r.avisos.push({ c: "lei_difere", a: x.num, l: cnfLeiNome(x.lei), lei: x.lei.id, dif: x.dif.slice(0, 6), falta: x.falta.slice(0, 6) });
    else if (x.estado === "outro_art") r.avisos.push({ c: "lei_outro_art", a: x.citado, s: x.num, l: cnfLeiNome(x.lei), lei: x.lei.id });
  });
  if (r.avisos.some((a) => /^lei_/.test(a.c))) delete r.igual;
  return r;
}
/* na questão, só o comentário afirma: o enunciado e as alternativas podem estar errados de propósito */
function cnfQuestao(q, cx) {
  const r = cnfVazio();
  let d = [];
  try { d = qsDefeitos(q); } catch (e) { d = []; }
  if (d.length) r.avisos.push({ c: "q_defeito", d: d.map((x) => x.id) });
  cnfAnotaCitacoes(r, cnfCitacoes(q.comentario || "", cx), (q.enunciado || "") + " " + (q.comentario || ""), cx);
  return r;
}
/* no resumo, só o que é novo */
function cnfResumo(antes, depois, cx) {
  const r = cnfVazio(), ja = new Set(String(antes || "").split("\n").map((l) => l.trim()));
  const novo = String(depois || "").split("\n").filter((l) => !ja.has(l.trim())).join("\n");
  cnfAnotaCitacoes(r, cnfCitacoes(novo, cx), "", cx);
  return r;
}

/* "art. 2" → "art. 2º": como a lei escreve do 1º ao 9º */
function cnfOrd(s) { return String(s == null ? "" : s).replace(/\b(arts?\.|artigo|article) ([1-9])(?![\dº°]|\.\d)/g, "$1 $2º"); }

/* ---------------- na esteira ---------------- */
function cnfMeu(a) { return CNF_AVISOS.indexOf(a.c) >= 0; }
/* o que a IA consegue consertar: os defeitos daqui e a linha que o leitor não entendeu */
function cnfConserta(it) { return (it.forma === "cartao" || it.forma === "questao") && (it.avisos || []).some((a) => cnfMeu(a) || a.c === "leitor"); }
/* o tópico do item: é por ele que "art. 12" sem lei acha as leis certas */
function cnfChave(it, dados) { return it.chave || (dados && dados.chave) || (it.dado && it.dado.chave) || ""; }
/* confere um item (muda it.avisos e it.conf; it.marcado fica com quem chama) */
function cnfItem(it, dados, cx) {
  const ch = cnfChave(it, dados);
  cx.tops = cx.tops || new Map();
  if (!cx.tops.has(ch)) { let L = []; try { L = ch ? leisDoTopico(ch) : []; } catch (e) { L = []; } cx.tops.set(ch, L); }
  cx.topico = cx.tops.get(ch);
  const R = [];
  if (it.forma === "cartao") {
    const era = it.antes ? estBlocos(it.antes)[0] : null;
    estBlocos(it.depois).forEach((b) => R.push(cnfCartao(b.card, cx, era && era.card)));
  } else if (it.forma === "questao") R.push(cnfQuestao(it.dado || {}, cx));
  else if (it.forma === "texto") R.push(cnfResumo(it.antes, it.depois, cx));
  else return it;
  const novos = [].concat(...R.map((r) => r.avisos)), ok = [], ja = new Set();
  [].concat(...R.map((r) => r.ok)).forEach((x) => { const c = x.a + "|" + x.l; if (!ja.has(c)) { ja.add(c); ok.push(x); } });
  it.avisos = (it.avisos || []).filter((a) => !cnfMeu(a)).concat(novos);
  it.conf = { v: CNF_V, ok: ok.slice(0, 6), n: ok.length, sem: Array.from(new Set([].concat(...R.map((r) => r.sem)))).slice(0, 4) };
  if (R.length && R.some((r) => r.igual)) it.conf.igual = true;
  return it;
}
/* os planos de um comando, antes de virarem proposta: o agente vê o defeito já na simulação */
function cnfPlanos(tipo, planos) {
  if (!CNF_TIPOS[tipo]) return null;
  const cx = cnfContexto(""), t0 = Date.now();
  let n = 0, com = 0;
  planos.forEach((pl) => pl.itens.forEach((it) => { cnfItem(it, pl.dados, cx); n++; if (it.avisos.length) com++; }));
  try { reg("CONFERIR", "material conferido", tipo + " · " + n + " item(ns) · " + com + " com aviso · " + cx.lista.length + " lei(s) na biblioteca · " + (Date.now() - t0) + " ms"); } catch (e) {}
  return com;
}
/* a biblioteca de agora: se mudou (a pessoa incluiu a lei que faltava), as propostas que esperam são conferidas de novo */
function cnfBiblioteca() { let s = 0, n = 0; try { leisLista().forEach((l) => { n++; s += String(l.texto || "").length + Object.keys(l.alteracoes || {}).length; }); } catch (e) {} return n + "/" + s; }
async function cnfRever() {
  const b = cnfBiblioteca(), velhas = (p) => p.estado === "pendente" && CNF_TIPOS[p.tipo] && p.confB !== b;
  if (!estLista.some(velhas)) return 0;
  return estMudar((lista) => {
    const cx = cnfContexto("");
    let n = 0;
    lista.filter(velhas).forEach((p) => {
      p.itens.forEach((it) => {
        const era = JSON.stringify((it.avisos || []).map((a) => a.c));
        try { cnfItem(it, p.dados, cx); } catch (e) { return; }
        /* o que a pessoa já marcou na tela vale; aqui muda só o que nasce marcado */
        if (JSON.stringify(it.avisos.map((a) => a.c)) !== era) { it.marcado = !it.avisos.length; n++; }
      });
      p.confB = b;
    });
    try { reg("CONFERIR", "propostas conferidas de novo", n + " item(ns) mudaram · biblioteca " + b); } catch (e) {}
    return n;
  });
}

/* ---------------- a correção ---------------- */
/* a questão no formato que o app lê */
function cnfQuestaoTexto(q) {
  const L = ["? " + (q.tipo === "ce" ? "CE" : "ME") + " :: " + (q.banca || "") + " :: " + String(q.enunciado || "").trim()];
  (q.opcoes || []).forEach((o) => L.push(o.letra + ") " + o.txt));
  L.push("= " + (q.gabarito || "") + " :: " + String(q.comentario || "").trim());
  return L.join("\n");
}
function cnfItemTexto(it) { return it.forma === "questao" ? cnfQuestaoTexto(it.dado || {}) : it.depois; }
/* o pedaço do artigo que interessa: as linhas que falam do que o item diz (o artigo inteiro pode ter páginas) */
function cnfPedacoDaLei(l, num, texto, max) {
  const a = cnfArtigos({ arts: new Map() }, l).filter((x) => leiNumNormal(x.num) === leiNumNormal(num));
  if (!a.length) return "";
  const util = (s) => new Set(cnfPalavras(s).map((x) => x.n).filter((n) => n.length > 3 && !CNF_LEVES.has(n)));
  const q = util(texto), nota = (s) => { let k = 0; util(s).forEach((w) => { if (q.has(w)) k++; }); return k; };
  const art = a.map((x) => ({ x, k: nota(x.texto) })).sort((x, y) => y.k - x.k)[0].x;
  const L = String(art.texto || "").split("\n").map((s) => s.trim()).filter(Boolean), m = max || 700;
  if (L.join("\n").length <= m) return L.join("\n");
  const fica = new Set([0]);
  let soma = L[0].length;
  L.map((s, i) => ({ i, k: nota(s), n: s.length })).filter((x) => x.i && x.k > 1).sort((x, y) => y.k - x.k || x.i - y.i).forEach((x) => { if (soma + x.n <= m) { fica.add(x.i); soma += x.n; } });
  const out = [];
  let ult = -1;
  Array.from(fica).sort((x, y) => x - y).forEach((i) => { if (i - ult > 1 && ult >= 0) out.push("(…)"); out.push(L[i]); ult = i; });
  if (ult < L.length - 1) out.push("(…)");
  return out.join("\n");
}
function cnfCorpo(it) { return it.forma === "questao" ? [it.dado.enunciado, it.dado.comentario].join(" ") : String(it.depois || ""); }
/* a lei que vai ao lado do item: { lei, num, texto, talvez } — talvez: é um palpite do app */
function cnfLeiDoItem(it, max) {
  const a = (it.avisos || []).find((x) => x.lei && (x.c === "lei_difere" || x.s));
  const l = a ? leiDe(a.lei) : null;
  if (!l) return null;
  const num = a.s || a.a, texto = cnfPedacoDaLei(l, num, cnfCorpo(it), max);
  return texto ? { lei: l, num, texto, talvez: a.c === "art_nao_existe" } : null;
}
/* o pedido de correção: cada item com o defeito dito e, quando a biblioteca tem, o texto da lei */
function cnfPedido(itens) {
  return t("cnf_p", { n: itens.length, l: itens.map((it, i) => {
    const lei = cnfLeiDoItem(it, 2500);
    return ["@@ " + (i + 1), t("cnf_p_def") + " " + (it.avisos || []).filter((a) => cnfMeu(a) || a.c === "leitor").map((a) => (estAvisoTxt(a) + ". " + cnfPorQue(a)).trim()).join(" "),
      lei ? cnfOrd(t("cnf_p_lei", { a: lei.num, l: cnfLeiNome(lei.lei) })) + "\n" + lei.texto : "", t("cnf_p_item"), cnfItemTexto(it)].filter(Boolean).join("\n");
  }).join("\n\n") });
}
/* a resposta → { número do item: texto } */
function cnfLerCorrecao(txt) {
  const out = {};
  let n = 0;
  String(semInvisiveis(txt) || "").replace(/\r\n?/g, "\n").split("\n").forEach((l) => {
    const m = l.match(/^[\s*#`>]*@@\s*(\d+)[\s*`:]*$/);
    if (m) { n = +m[1]; out[n] = out[n] || []; return; }
    if (n && !/^\s*```/.test(l) && !/^\s*(?:DEFEITO|DEFECT|ITEM|LEI \(|LAW \()[^\n]*:?\s*$/.test(l)) out[n].push(l);
  });
  Object.keys(out).forEach((k) => { out[k] = out[k].join("\n").trim(); if (!out[k]) delete out[k]; });
  return out;
}
/* o texto corrigido vira o item: { depois, dado?, avisos (os que não são daqui) } ou null se não dá para ler */
function cnfVira(it, texto) {
  const resto = (it.avisos || []).filter((a) => !cnfMeu(a) && a.c !== "leitor" && a.c !== "perde" && a.c !== "cortado");
  if (it.forma === "questao") {
    const d = it.dado, r = qsLerResposta(texto, { disciplina: d.disciplina, topico: d.topico, chave: d.chave, concurso: d.concurso, ramos: [] }), q = (r.achados || [])[0];
    if (!q) return null;
    return { dado: Object.assign({}, d, { tipo: q.tipo, enunciado: q.enunciado, opcoes: q.opcoes, gabarito: q.gabarito, comentario: q.comentario }), depois: q.enunciado, avisos: resto };
  }
  const era = estBlocos(it.depois)[0], b = estBlocos(ceNormalizarResposta(texto));
  if (!b.length) return null;
  const depois = b.map((x) => estBlocoComTags(x.card, (x.card.tags || []).length ? [] : ((era && era.card.tags) || []).map(String))).join("\n");
  const av = resto.concat(...b.map((x) => (x.card.issues || []).map((y) => ({ c: "leitor", x: String(y) }))));
  if (it.antes) { const p = coberturaConteudo(it.antes, depois).pct; if (p < 60) av.push({ c: "perde", p: 100 - p }); }
  return { depois, avisos: av };
}
/* continua sendo o mesmo assunto? A IA às vezes devolve outro cartão no lugar */
function cnfMesmoAssunto(it, novo) {
  const f = (x) => new Set(cnfPalavras(it.forma === "questao" ? x : (estBlocos(x)[0] ? ceFrenteNua(estBlocos(x)[0].card) + " " + (estBlocos(x)[0].card.back || "") : x)).map((y) => y.n).filter((n) => n.length > 3 && !CNF_LEVES.has(n)));
  const a = f(it.depois), b = f(novo.depois);
  if (!a.size) return true;
  let k = 0;
  a.forEach((w) => { if (b.has(w)) k++; });
  return k >= a.size * 0.4;
}
/* troca itens de uma proposta que ainda espera. trocas = [{ k, texto }]. Só entra o que ficou MELHOR; o resto fica como
 * estava, marcado como tentado. Devolve { feitos: [k], iguais: [k], naoLidos: [k], fora: bool } */
function cnfCorrigir(id, trocas, quem) {
  const out = { feitos: [], iguais: [], naoLidos: [], fora: false };
  return estMudar((lista) => {
    const p = lista.find((x) => x.id === id);
    if (!p || p.estado !== "pendente") { out.fora = true; return out; }
    const cx = cnfContexto(""), conta = (x) => (x.avisos || []).filter((a) => cnfMeu(a) || a.c === "leitor" || a.c === "perde").length;
    trocas.forEach((tr) => {
      const it = p.itens.find((x) => x.k === tr.k);
      if (!it || (it.forma !== "cartao" && it.forma !== "questao")) { out.naoLidos.push(tr.k); return; }
      it.tentou = (it.tentou || 0) + 1;
      const novo = cnfVira(it, tr.texto);
      if (!novo) { out.naoLidos.push(tr.k); return; }
      const c = cnfItem(Object.assign({}, it, novo), p.dados, cx);
      if (conta(c) >= conta(it) || !cnfMesmoAssunto(it, novo)) { out.iguais.push(tr.k); return; }
      const foi = it.avisos.filter((a) => cnfMeu(a) || a.c === "leitor").map((a) => a.c).filter((x) => !c.avisos.some((a) => a.c === x));
      if (!it.original) it.original = it.depois;     /* é por ele que a recusa reconhece o item */
      Object.assign(it, c, { corrigido: Array.from(new Set((it.corrigido || []).concat(foi))), marcado: !c.avisos.length });
      out.feitos.push(tr.k);
    });
    try { reg("CONFERIR", "correção recebida", (quem || "") + " · " + out.feitos.length + " de " + trocas.length + " entraram · " + out.iguais.length + " não melhoraram · " + out.naoLidos.length + " não lidos"); } catch (e) {}
    return out;
  });
}
