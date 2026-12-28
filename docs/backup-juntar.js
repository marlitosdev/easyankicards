/* =====================================================================
 * JUNTAR OS DOIS LADOS (19.335.0)
 *
 * POR QUE EXISTE. A pessoa estuda no computador e no celular, cada um com o seu app. Quando os dois andavam, restaurar trocava
 * tudo: ganhava-se o de um lado e perdia-se o do outro. A 19.333.0 passou a dizer "cada um tem algo que o outro não tem", e
 * faltava a saída: ficar com tudo.
 *
 * AS GARANTIAS
 *  1. NADA DO QUE ESTÁ AQUI SOME. O resultado parte do que o app tem, e só ganha. Antes de gravar, bkjConferir relê o resultado
 *     item por item: se sumiu ou mudou algo que a janela não disse, a junção é recusada e nada é gravado.
 *  2. A PESSOA VÊ ANTES. A janela diz o que entra, com nomes; o texto que mudou dos dois lados, ela escolhe.
 *  3. TEM VOLTA. É o caminho do restauro: cópia completa de antes, gravação tudo-ou-nada (também a do banco do navegador, e relida no
 *     fim: bkjSumiram), "voltar ao estado de antes". O que o app não conseguiu ler nesta abertura não se junta (bkNaoLidas).
 *  4. O ARQUIVO DO OUTRO NÃO É TOCADO. Ele recebe o que é daqui quando abrir o app lá e tocar em "Trazer as novidades".
 *
 * COMO SE JUNTA CADA COISA
 *  · o que só existe lá entra (menos o que já esteve aqui e a pessoa tirou: backup-comparar.js, regra 2);
 *  · o que só mudou lá fica na versão de lá; o que só mudou aqui fica como está. Quem diz é a cópia de partida (bkcBase);
 *  · mudou dos dois lados: respostas, etiquetas e ligações SOMAM (BKJ_SOMAM); o que é um estado num dia (a marca de um tópico,
 *    a agenda de um cartão) fica com o mais novo, inteiro (BKJ_POR_DATA); o texto de resumo, lei, julgado, plano do edital e
 *    questão (BKJ_PERGUNTA) fica com as duas mudanças, se foram em linhas diferentes, e se foram na mesma linha a pessoa escolhe;
 *  · cartão: a mesma pergunta com outra resposta é o cartão EDITADO, e não um segundo; o mesmo cartão em outro tópico é o
 *    cartão MOVIDO;
 *  · o mesmo edital cadastrado nos dois aparelhos tem dois códigos: vale um só (bkjApelidar);
 *  · as cores, os tamanhos e os outros ajustes de tela ficam os daqui; o que está escondido da agenda (BKC_ESCOLHAS) não se soma: vale a
 *    lista de quem a mudou, e a daqui se os dois mudaram.
 *
 * "descartados" (eac_bk_auto): o que o arquivo juntado tinha e não ficou igual aqui (foi somado, a pessoa preferiu o daqui, ou já
 * tinha tirado), pela assinatura, para não voltar como novidade (bkjFora). Vai no arquivo (bkjMarcar): o outro aparelho sabe que a
 * versão dele já foi vista e não pergunta de novo. "linhagem": os arquivos de onde este app já veio.
 * ===================================================================== */

/* o estado mais novo vale inteiro: misturar os campos de dois momentos daria um cartão com o prazo de um e a contagem do outro */
const BKJ_POR_DATA = new Set(["eac_cartao_estudo", "eac_dificuldade", "eac_fora_da_agenda", "eac_rascunhos", "eac_ce_revisados", "eac_cartao_avaliacao",
  "eac_rv360", "eac_mat_lidas", "eac_mm_treino", "eac_led_ia", "eac_virada_recibos", "eac_esteira", "eac_qs_sessao", "eac_tinta", "eac_estudo_grade"]);
/* listas e mapas que somam o que há dos dois lados (o resto dos campos vai pela data) */
const BKJ_SOMAM = { eac_questoes: ["tentativas"], eac_pastas: ["itens"], eac_lei_importantes: ["arts"],
  eac_leis: ["topicos", "chamadas", "chamadasNao", "repetidosOk", "notasTrechos", "notasArtigos", "alteracoes", "ajustesVistos", "blocos"],
  eac_juris: ["topicos", "tags", "rotulos", "ramos"] };
/* o texto que, mudado dos dois lados, a pessoa escolhe */
const BKJ_PERGUNTA = { eac_editais: ["texto"], eac_leis: ["texto"], eac_juris: ["tese", "texto"], eac_questoes: ["enunciado", "gabarito"] };
/* "descartados" cabe nisto (em letras): os mais antigos saem primeiro */
const BKJ_FORA_MAX = 120000, BKJ_LINHAGEM_MAX = 8;

function bkjIgual(a, b) { return a === b || JSON.stringify(bkcOrdenado(a)) === JSON.stringify(bkcOrdenado(b)); }
function bkjVazio(v) { return v === undefined || v === null || v === "" || (typeof v === "object" && !Object.keys(v).length); }
/* quando o item nasceu, para entrar no lugar certo da lista */
function bkjNasceu(v) {
  if (!v || typeof v !== "object") return "";
  for (const f of ["criado", "q", "t", "em", "quando", "d"]) { const s = bkcData({ [f]: v[f] }); if (s) return s; }
  return "";
}
/* uma chave aberta: { bruto, x, itens: Map(id → { tp, v, q, s, onde }) } */
function bkjAbrirChave(dados, k) {
  let bruto = null;
  Object.keys(dados || {}).forEach((g) => { if (dados[g] && dados[g][k] != null) bruto = String(dados[g][k]); });
  const itens = new Map();
  const x = bkcPercorrer(k, bruto, (id, tp, v, data, onde) => itens.set(id, { tp, v, q: bkcData(data), s: bkcAssina(v), onde }));
  return { bruto, x, itens };
}

/* ---------------- um texto que mudou dos dois lados ---------------- */
/* para cada linha de B, onde ela está em X (-1 = não está): a maior sequência comum. null = textos grandes e diferentes demais */
function bkjCasar(B, X) {
  const r = new Array(B.length).fill(-1);
  let i = 0, fb = B.length, fx = X.length;
  while (i < fb && i < fx && B[i] === X[i]) { r[i] = i; i++; }
  while (fb > i && fx > i && B[fb - 1] === X[fx - 1]) { fb--; fx--; r[fb] = fx; }
  const n = fb - i, m = fx - i;
  if (!n || !m) return r;
  if (n * m > 4000000) return null;
  const T = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let p = n - 1; p >= 0; p--) for (let q = m - 1; q >= 0; q--) T[p][q] = B[i + p] === X[i + q] ? T[p + 1][q + 1] + 1 : Math.max(T[p + 1][q], T[p][q + 1]);
  for (let p = 0, q = 0; p < n && q < m;) {
    if (B[i + p] === X[i + q]) { r[i + p] = i + q; p++; q++; } else if (T[p + 1][q] >= T[p][q + 1]) p++; else q++;
  }
  return r;
}
/* a = daqui, o = de lá, b = como era. As mudanças em linhas diferentes ficam as duas; as linhas novas dos dois lados no mesmo lugar
 * também (as daqui antes). A mesma linha mudada nos dois: null */
function bkjTresTextos(a, o, b) {
  const A = String(a).split("\n"), O = String(o).split("\n"), B = String(b).split("\n"), ma = bkjCasar(B, A), mo = bkjCasar(B, O), out = [];
  if (!ma || !mo) return null;
  const igual = (x, y) => x.length === y.length && x.every((l, i) => l === y[i]);
  for (let ib = 0, ia = 0, io = 0; ;) {
    let i = ib;
    while (i < B.length && (ma[i] < 0 || mo[i] < 0)) i++;
    const fim = i >= B.length, fa = fim ? A.length : ma[i], fo = fim ? O.length : mo[i], tb = B.slice(ib, i), ta = A.slice(ia, fa), to = O.slice(io, fo);
    if (igual(ta, tb)) out.push(...to);
    else if (igual(to, tb) || igual(ta, to)) out.push(...ta);
    else if (!tb.length) out.push(...ta, ...to);
    else return null;
    if (fim) return out.join("\n");
    out.push(B[i]);
    ib = i + 1; ia = fa + 1; io = fo + 1;
  }
}
/* o texto que fica sem precisar perguntar, ou null: um contém o outro, ou as mudanças cabem juntas */
function bkjTextoJunto(a, o, b) {
  const A = String(a), O = String(o), at = A.trim(), ot = O.trim();
  if (at === ot || ot.indexOf(at) >= 0) return O;
  if (at.indexOf(ot) >= 0) return A;
  return typeof b === "string" && b.trim() ? bkjTresTextos(A, O, b) : null;
}

/* ---------------- um item que existe dos dois lados ---------------- */
/* listas e mapas: a = daqui, o = de lá, b = como era (se se sabe). O que eu tirei desde então não volta */
function bkjSomar(a, o, b, novo) {
  if (Array.isArray(a) && Array.isArray(o)) {
    const quem = (i) => (i && typeof i === "object" ? (i.id !== undefined ? "i:" + (Object.keys(i).length === 2 && i.t ? i.t + ":" : "") + i.id : i.k !== undefined ? "k:" + i.k : i.q ? "q:" + i.q + "|" + (i.qid || "") : "s:" + bkcAssina(i)) : "v:" + i);
    const ma = new Set(a.map(quem)), mo = new Map(o.map((i) => [quem(i), i])), mb = new Set(Array.isArray(b) ? b.map(quem) : []);
    const entram = o.filter((i) => !ma.has(quem(i)) && !mb.has(quem(i)));
    /* o mesmo item com outro conteúdo (a dica reescrita): fica o mais novo */
    const meus = a.map((i) => { const x = mo.get(quem(i)); return x !== undefined && bkcData(x) > bkcData(i) ? x : i; });
    if (!entram.length) return meus;
    /* lá já tem tudo o que há aqui: fica a ordem de lá, e os dois lados terminam iguais */
    if (a.every((i) => mo.has(quem(i)))) { const m = new Map(meus.map((i) => [quem(i), i])); return o.filter((i) => ma.has(quem(i)) || !mb.has(quem(i))).map((i) => m.get(quem(i)) || i); }
    const L = meus.concat(entram);
    return L.every((i) => bkjNasceu(i)) ? L.sort((x, y) => (bkjNasceu(x) < bkjNasceu(y) ? -1 : bkjNasceu(x) > bkjNasceu(y) ? 1 : 0)) : L;
  }
  if (bkEhObjeto(a) && bkEhObjeto(o)) {
    const r = Object.assign({}, a), B = bkEhObjeto(b) ? b : {};
    Object.keys(o).forEach((c) => {
      if (!(c in a)) { if (!(c in B && bkjIgual(B[c], o[c]))) r[c] = o[c]; return; }
      if (bkjIgual(a[c], o[c]) || (c in B && bkjIgual(B[c], o[c]))) return;
      if ((c in B && bkjIgual(B[c], a[c]) && !bkjVazio(o[c])) || (!(c in B) && novo)) r[c] = o[c];
    });
    return r;
  }
  return novo && !bkjVazio(o) ? o : a;
}
/* a versão de lá, que só mudou lá, sem deixar um texto daqui virar vazio, sem perder resposta e com o ponto de leitura mais novo */
function bkjSemPerder(k, a, o) {
  if (BKC_ESCOLHAS.has(k)) return o;
  if (!bkEhObjeto(a) || !bkEhObjeto(o)) return bkjVazio(o) ? a : o;
  const r = Object.assign({}, o);
  (BKJ_PERGUNTA[k] || []).forEach((f) => { if (bkjVazio(o[f]) && !bkjVazio(a[f])) r[f] = a[f]; });
  if (Array.isArray(a.tentativas)) r.tentativas = bkjSomar(a.tentativas, o.tentativas || []);
  return bkjLeitura(r, a, o);
}
function bkjLeitura(r, a, o) {
  const dono = String(o.pareiEm || "") > String(a.pareiEm || "") || bkjVazio(a.parei) ? o : a;
  ["parei", "pareiEm", "pareiIndice"].forEach((f) => { if (dono[f] !== undefined) r[f] = dono[f]; else delete r[f]; });
  if (a.tocado && o.tocado) r.tocado = a.tocado > o.tocado ? a.tocado : o.tocado;
  if (a.criado && o.criado) r.criado = a.criado < o.criado ? a.criado : o.criado;
  return r;
}
/* mudou dos dois lados (ou não se sabe): campo a campo. "la" decide os textos em disputa; "novo", o resto */
function bkjCampos(k, a, o, b, la, novo, disputa) {
  const r = {}, soma = BKJ_SOMAM[k] || [], pergunta = BKJ_PERGUNTA[k] || [], B = bkEhObjeto(b) ? b : {};
  Object.keys(Object.assign({}, a, o)).forEach((c) => {
    if (!(c in o)) { r[c] = a[c]; return; }
    if (!(c in a)) { if (!(c in B && bkjIgual(B[c], o[c]))) r[c] = o[c]; return; }
    if (bkjIgual(a[c], o[c])) { r[c] = a[c]; return; }
    if (bkjVazio(a[c]) || bkjVazio(o[c])) { r[c] = bkjVazio(a[c]) ? o[c] : a[c]; return; }
    if (soma.indexOf(c) >= 0) { r[c] = bkjSomar(a[c], o[c], B[c], novo); return; }
    if (c in B && bkjIgual(B[c], a[c])) { r[c] = o[c]; return; }
    if (c in B && bkjIgual(B[c], o[c])) { r[c] = a[c]; return; }
    if (pergunta.indexOf(c) >= 0) {
      const junto = bkjTextoJunto(a[c], o[c], B[c]);
      if (junto === null) disputa.push(c);
      r[c] = junto !== null ? junto : la ? o[c] : a[c];
      return;
    }
    r[c] = novo ? o[c] : a[c];
  });
  return bkjLeitura(r, a, o);
}
/* o que fica de um item que está dos dois lados, diferente: { v, como, campo, escolha }. "como": "muda" (a versão de lá), "soma" (um
 * pouco de cada), "pergunta" (a pessoa escolhe; "escolha" é a que vale agora) ou "" (fica o daqui) */
function bkjDecidir(c, id, a, o) {
  const b = c.lb ? c.lb.itens.get(id) : null, esc = c.escolhas[id], novo = o.q > a.q;
  /* só lá mudou; ou lá já viram a versão daqui, e ficou outra */
  if (c.decididos[id] === a.s || (b && b.s === a.s)) {
    const v = bkjSemPerder(c.k, a.v, o.v);
    return { v, como: bkcAssina(v) === a.s ? "" : "muda" };
  }
  if (!bkEhObjeto(a.v) || !bkEhObjeto(o.v) || o.tp === "marcados" || BKJ_POR_DATA.has(c.k))
    return novo && !bkjVazio(o.v) ? { v: o.v, como: "muda" } : { v: a.v, como: "" };
  const disputa = [], v = bkjCampos(c.k, a.v, o.v, b && b.v, esc ? esc === "la" : novo, novo, disputa), s = bkcAssina(v);
  if (disputa.length) return { v, como: "pergunta", campo: disputa[0], escolha: esc || (novo ? "la" : "ca") };
  return { v, como: s === a.s ? "" : s === o.s ? "muda" : "soma" };
}

/* ---------------- listas, mapas e o que vale inteiro ---------------- */
function bkjPor(x, w, v) {
  if ("s" in w) x[w.c][w.s] = v;
  else if ("c" in w && "i" in w) x[w.c][w.i] = v;
  else if ("c" in w) x[w.c] = v;
  else x[w.i] = v;
}
/* cada um no lugar da data dele, na ordem que a lista já tem (as rodadas de questões vão da mais nova para a mais antiga) */
function bkjInserir(lista, novos, k) {
  const n = lista.length, a = bkjNasceu(lista[0]), z = bkjNasceu(lista[n - 1]), desce = n > 1 && a && z && a !== z ? a > z : k === "eac_qs_hist";
  novos.forEach((v) => {
    const d = bkjNasceu(v);
    let p = desce ? 0 : lista.length;
    if (d && desce) while (p < lista.length && bkjNasceu(lista[p]) > d) p++;
    else if (d) while (p > 0 && bkjNasceu(lista[p - 1]) > d) p--;
    lista.splice(p, 0, v);
  });
}
/* o registro de estudo corrigido lá (o mesmo dia e ação, no mesmo tópico ou com tudo igual menos o nome do tópico) toma o lugar do
 * daqui, em vez de o estudo contar duas vezes: só quando o daqui é o da cópia de partida e lá ele não existe mais */
function bkjCorrigido(c, o) {
  if (c.k !== "eac_edital_diario" || !c.lb) return null;
  const v = o.v, resto = (x) => JSON.stringify(["disc", "m", "p", "hu", "q", "f", "g"].map((f) => (x[f] == null ? null : x[f])));
  for (const [id, a] of c.la.itens) {
    const w = a.v, b = c.lb.itens.get(id);
    if (w.d !== v.d || w.a !== v.a || (w.c !== v.c && resto(w) !== resto(v))) continue;
    if (b && b.s === a.s && !c.lo.itens.has(id) && !c.usados.has(id)) { c.usados.add(id); return { id, i: a.onde.i }; }
  }
  return null;
}
function bkjGeral(c) {
  const de = c.lo.x, forma = Array.isArray(de) ? "lista" : bkEhObjeto(de) ? "mapa" : "", tem = !!c.la.bruto && c.la.bruto !== "null";
  const daqui = Array.isArray(c.la.x) ? "lista" : bkEhObjeto(c.la.x) ? "mapa" : "", x = tem ? c.la.x : forma === "lista" ? [] : {};
  let inteiro = null;
  const entram = new Map();
  c.ids.forEach((id) => {
    const o = c.lo.itens.get(id), a = c.la.itens.get(id), w = o.onde;
    if (a) {
      const d = bkjDecidir(c, id, a, o);
      if (d.como) { if ("c" in a.onde || "i" in a.onde) bkjPor(x, a.onde, d.v); else inteiro = typeof d.v === "string" ? d.v : JSON.stringify(d.v); }
      return c.feito(id, d.como, { disputa: d.campo && { campo: d.campo, escolha: d.escolha, meu: a.v[d.campo], dele: o.v[d.campo], qm: a.q, qd: o.q } });
    }
    /* o que vale inteiro: só entra se aqui não há nada */
    if (!("c" in w) && !("i" in w)) { if (tem && !bkjVazio(c.la.x === undefined ? c.la.bruto : c.la.x)) return c.feito(id, ""); inteiro = c.lo.bruto; return c.feito(id, "novo"); }
    if (tem && daqui !== forma) return c.feito(id, "");
    /* a ligação com um edital que não existe aqui apontaria para o nada */
    if (c.k === "eac_vinculos" && o.v.editalB && !c.temEdital(o.v.editalB)) return c.feito(id, "");
    if ("i" in w) {
      if ("c" in w && x[w.c] === undefined) x[w.c] = [];
      const dest = "c" in w ? x[w.c] : x;
      if (!Array.isArray(dest)) return c.feito(id, "");
      const velho = bkjCorrigido(c, o);
      if (velho) { dest[velho.i] = o.v; return c.feito(id, "muda", { sai: [velho.id] }); }
      /* a pasta de mesmo nome, criada nos dois aparelhos, é uma só */
      const pasta = c.k === "eac_pastas" ? dest.filter((p) => p && pasNomeNormal(p.nome) === pasNomeNormal(o.v.nome))[0] : null;
      if (pasta) { pasta.itens = bkjSomar(pasta.itens || [], o.v.itens || []); return c.feito(id, "soma", { mexe: [c.k + "|" + pasta.id] }); }
      if (!entram.has(dest)) entram.set(dest, []);
      /* a fila de propostas tem teto (esteira.js), e quem passa dele sairia calado: as daqui ficam */
      if (c.k === "eac_esteira" && dest.length + entram.get(dest).length >= EST_PEND_MAX) return c.feito(id, "");
      entram.get(dest).push(o.v);
    } else if ("s" in w) {
      if (x[w.c] === undefined) x[w.c] = {};
      if (!bkEhObjeto(x[w.c])) return c.feito(id, "");
      x[w.c][w.s] = o.v;
    } else x[w.c] = o.v;
    return c.feito(id, "novo");
  });
  entram.forEach((novos, dest) => bkjInserir(dest, novos, c.k));
  return inteiro !== null ? inteiro : JSON.stringify(x);
}

/* ---------------- editais: o plano e as marcas ---------------- */
function bkjEditais(c) {
  const L = Array.isArray(c.la.x) ? c.la.x : [], entrou = new Set();
  c.ids.forEach((id) => {
    const o = c.lo.itens.get(id), E = c.lo.x[o.onde.i], marca = "m" in o.onde;
    const e = L.filter((x) => x && String(x.id) === String(E.id))[0];
    /* não existe aqui: vem inteiro (até quando a pessoa o apagou aqui, se lá ela continuou estudando nele) */
    if (!e) {
      const N = bkjNomeLivre(E, L, c.de);
      L.push(N);
      entrou.add(E.id);
      c.feito("eac_editais|e:" + E.id, "novo", { tp: "editais", nome: N.nome, marcas: Object.keys(E.progresso || {}).length });
      if (marca) c.feito(id, "junto");
      return;
    }
    if (entrou.has(E.id)) { if (marca) c.feito(id, "junto"); return; }
    const a = c.la.itens.get(id), d = a ? bkjDecidir(c, id, a, o) : { v: o.v, como: "novo" }, sai = [], mexe = [];
    if (d.como && String(E.tocado || "") > String(e.tocado || "")) e.tocado = E.tocado;
    if (marca) {
      /* a marca daqui que acabou de acompanhar o ramo renomeado (abaixo), se for mais nova, fica */
      const acomp = a ? undefined : (e.progresso || {})[o.onde.m];
      if (acomp !== undefined && bkcData(acomp) >= o.q) return c.feito(id, "junto");
      if (d.como) { e.progresso = e.progresso || {}; e.progresso[o.onde.m] = d.v; }
      c.feito(id, d.como, { grupo: e.nome });
      return;
    }
    if (d.como) {
      /* o nome sai do cabeçalho do plano: em disputa, vai com o texto escolhido */
      const nome = d.como === "pergunta" ? (d.escolha === "la" ? E.nome : e.nome) : d.v.nome;
      if (nome !== e.nome) { e.nome = nome; if (E.renomeado) e.renomeado = true; }
      /* o retrato dos ramos é do texto gravado (ramos.js): mudou o texto, ele se refaz ao abrir */
      if (d.v.texto !== String(e.texto || "")) {
        e.texto = d.v.texto;
        delete e.ramosBase;
        /* a data do plano é a da versão que ficou; do que é um pouco de cada, a mais nova das duas */
        const em = d.v.texto === String(E.texto || "") ? E.planoEm : String(E.planoEm || "") > String(e.planoEm || "") ? E.planoEm : e.planoEm;
        if (em) e.planoEm = em; else delete e.planoEm;
        /* o ramo que trocou de nome lá: a marca de estudado daqui vai junto (edMigrarRamos) */
        const hist = e.ramosHist || [], m0 = "eac_editais|m:" + e.id + ":";
        (E.ramosHist || []).filter((h) => h && h.de && h.para && !hist.some((x) => bkjIgual(x, h)))
          .forEach((h) => edMigrarRamos(e.progresso || {}, [], h.c, { [h.de]: h.para }).prog.forEach((m) => { sai.push(m0 + m.k); mexe.push(m0 + m.k2); }));
      }
      if (Array.isArray(E.ramosHist)) e.ramosHist = bkjSomar(e.ramosHist || [], E.ramosHist);
    }
    c.feito(id, d.como, { nome: e.nome, sai, mexe, disputa: d.campo && { campo: d.campo, escolha: d.escolha, meu: a.v[d.campo], dele: o.v[d.campo], qm: a.q, qd: o.q } });
  });
  return JSON.stringify(L);
}
/* dois editais DIFERENTES com o mesmo nome travariam a gravação dos dois (edPodeGravarNo): o que chega ganha o nome do aparelho, no
 * nome e no cabeçalho do texto */
function bkjNomeLivre(E, L, de) {
  const N = JSON.parse(JSON.stringify(E)), sufixo = " (" + (de || t("bkj_outro")) + ")", tem = (n) => L.some((x) => x && edMesmoNome(x.nome, n));
  const cab = edConcursoDoTexto(N.texto);
  if (tem(N.nome)) { N.nome = String(N.nome || "") + sufixo; N.renomeado = true; }
  if (cab && tem(cab)) {
    let feito = false;
    N.texto = String(N.texto || "").split("\n").map((l) => { if (feito || !/^\s*#/.test(l) || l.indexOf(cab) < 0) return l; feito = true; return l.replace(cab, () => cab + sufixo); }).join("\n");
  }
  return N;
}
/* O MESMO EDITAL, CADASTRADO NOS DOIS APARELHOS, TEM DOIS CÓDIGOS. Com o mesmo nome e pelo menos metade dos tópicos em comum, é um só:
 * o código de lá vira o daqui no arquivo inteiro (marcas, ligações, metas). O arquivo na pasta não muda: é a leitura dele que troca */
function bkjTopicos(txt) {
  const m = new Map();      /* o nome só para comparar → o nome como está escrito */
  (String(txt || "").match(/^[ \t]*\+[^\n]*/gm) || []).forEach((l) => { const n = l.replace(/^[ \t+]+/, "").replace(/::[\s\S]*$/, "").trim(), k = vkNormal(n); if (!m.has(k)) m.set(k, n); });
  return m;
}
function bkjApelidar(bk) {
  const lista = (s) => { try { const x = JSON.parse(s || "[]"); return Array.isArray(x) ? x.filter((e) => e && e.id) : []; } catch (e) { return []; } };
  const D = (bk || {}).dados || {}, dele = lista((D.edital || {}).eac_editais), meus = lista(bkLer("eac_editais"));
  if (!dele.length || !meus.length) return bk;
  const ids = (L) => new Set(L.map((e) => String(e.id))), im = ids(meus), id = ids(dele), sei = bkaEstado().apelidos || {}, troca = [];
  dele.forEach((E) => {
    if (im.has(String(E.id)) || String(E.id).length < 8) return;
    const T = bkjTopicos(E.texto);
    const e = meus.filter((m) => {
      if (id.has(String(m.id)) || troca.some((x) => x[1] === String(m.id))) return false;
      if (sei[E.id] === m.id) return true;
      if (!edMesmoNome(m.nome, E.nome)) return false;
      const M = bkjTopicos(m.texto), comum = Array.from(T.keys()).filter((x) => M.has(x)).length;
      return comum > 0 && comum * 2 >= Math.min(T.size, M.size);
    })[0];
    if (e) troca.push([String(E.id), String(e.id)]);
  });
  if (!troca.length) return bk;
  const por = (s) => (typeof s === "string" ? troca.reduce((r, x) => r.split(x[0]).join(x[1]), s) : s), dados = {};
  Object.keys(D).forEach((g) => { dados[g] = {}; Object.keys(D[g] || {}).forEach((k) => { dados[g][k] = por(D[g][k]); }); });
  return Object.assign({}, bk, { dados, descartados: JSON.parse(por(JSON.stringify(bk.descartados || {}))), apelidos: troca });
}

/* ---------------- resumos e cartões ---------------- */
/* a pergunta e a resposta de uma linha de cartão, só para comparar (o "::" de dentro da lacuna não separa nada) */
function bkjPartes(l) {
  const p = String(l).replace(/\{\{c\d+::([\s\S]*?)\}\}/g, (m, x) => "{" + x.split("::")[0] + "}").split("::");
  return [vkNormal(p[0]), vkNormal(p[1])];
}
function bkjTextoCartoes(r) { const v = (r || {}).cartoes; return Array.isArray(v) ? v.join("\n") : String(v || ""); }
function bkjTopicoNome(r, ch) { return String((r || {}).topico || String(ch).split("›").pop() || ch); }
function bkjResumos(c) {
  const X = bkEhObjeto(c.la.x) ? c.la.x : {}, Y = c.lo.x, K = c.k + "|", mesas = {}, levou = {}, texto = (r) => String((r || {}).texto || "");
  /* o último uso de cada tópico, daqui (lido antes de a junção mexer nele) e de lá: diz a versão que já vem marcada */
  const uso = {}, usoLa = (T) => String((Y[T] || {}).tocado || "");
  Object.keys(X).forEach((T) => { uso[T] = String((X[T] || {}).tocado || ""); });
  /* a mesa de um tópico daqui: as linhas, os cartões que elas formam e o que entra no fim */
  const mesa = (T) => {
    if (mesas[T]) return mesas[T];
    const txt = bkjTextoCartoes(X[T]);
    return (mesas[T] = { L: txt.split("\n"), blocos: bkcBlocos(txt), fim: [], mexeu: false, vaos: /\n[ \t]*\n/.test(txt.trim() || bkjTextoCartoes(Y[T]).trim()) });
  };
  const la = {}, blocosLa = (T) => (la[T] = la[T] || (Y[T] ? bkcBlocos(bkjTextoCartoes(Y[T])) : [])), temLa = (T, l) => blocosLa(T).some((b) => b.l === l);
  const base = (T, l) => !!(c.lb && c.lb.itens.has(K + "c:" + T + ":" + l));
  const Z = c.lb && bkEhObjeto(c.lb.x) ? c.lb.x : {}, eram = {}, blocosBase = (T) => (eram[T] = eram[T] || (Z[T] ? bkcBlocos(bkjTextoCartoes(Z[T])) : []));
  /* as linhas de um cartão, e a pergunta e a resposta dele (cada linha se abre uma vez) */
  const bl = (b) => b.b.join("\n"), abertas = new Map(), partes = (l) => { let p = abertas.get(l); if (!p) abertas.set(l, p = bkjPartes(l)); return p; };
  /* o mesmo cartão, com a resposta ou a pergunta trocada: em L, o de mesma pergunta (de outro tópico, só se ela é longa); ou o de
   * mesma resposta, se ela é longa e única dos dois lados (M: os cartões de onde l veio) */
  const parecido = (l, L, M, longe) => {
    const p = partes(l), f = p[0].length >= (longe ? 12 : 1) ? L.filter((b) => partes(b.l)[0] === p[0]) : [];
    if (f.length && (!longe || f.length === 1)) return f[0];
    const r = p[1].length >= 12 ? L.filter((b) => partes(b.l)[1] === p[1]) : [];
    return r.length === 1 && M.filter((b) => partes(b.l)[1] === p[1]).length === 1 ? r[0] : null;
  };
  const bloco = (T, l) => (X[T] ? mesa(T).blocos.filter((b) => b.l === l && !b.saiu)[0] : null) || null;
  /* o cartão de lá, na cópia de partida: { T, b }, a mesma linha ou o parecido, num tópico em que lá ele não está mais */
  const antepassado = (T, l) => {
    const tops = Object.keys(Z).filter((x) => x !== T), x = tops.filter((y) => base(y, l) && !temLa(y, l))[0];
    if (x) return { T: x, b: blocosBase(x).filter((b) => b.l === l)[0] };
    for (const y of [T].concat(tops)) { const b = parecido(l, blocosBase(y).filter((i) => !temLa(y, i.l)), blocosLa(T), y !== T); if (b) return { T: y, b }; }
    return null;
  };
  /* e onde ele está aqui, mudado de lugar ou não, editado ou não: { T, b } (null = foi apagado aqui) */
  const daqui = (era) => {
    const x = [era.T].concat((lugares.get(era.b.l) || []).filter((y) => y !== era.T && !base(y, era.b.l))).filter((y) => bloco(y, era.b.l))[0];
    if (x) return { T: x, b: bloco(x, era.b.l) };
    for (const y of [era.T].concat(Object.keys(X).filter((i) => i !== era.T))) {
      const b = X[y] ? parecido(era.b.l, mesa(y).blocos.filter((i) => !i.saiu && !base(y, i.l) && !temLa(y, i.l)), blocosBase(era.T), y !== era.T) : null;
      if (b) return { T: y, b };
    }
    return null;
  };
  const lugares = new Map();
  Object.keys(X).forEach((T) => bkcBlocos(bkjTextoCartoes(X[T])).forEach((b) => { if (!lugares.has(b.l)) lugares.set(b.l, []); if (lugares.get(b.l).indexOf(T) < 0) lugares.get(b.l).push(T); }));
  /* os códigos de um cartão daqui (o repetido no mesmo tópico tem mais de um) */
  const codigos = (T, l) => { const L = [], id = K + "c:" + T + ":" + l; for (let n = 1; c.la.itens.has(n > 1 ? id + "~" + n : id); n++) L.push(n > 1 ? id + "~" + n : id); return L; };
  const entrada = (T) => {
    if (X[T]) return X[T];
    X[T] = Object.assign({}, Y[T], { texto: "", cartoes: "" });
    return X[T];
  };
  const tirar = (T, l, noLugar) => {
    const m = mesa(T);
    m.blocos.filter((b) => b.l === l).forEach((b, n) => { b.ds.forEach((i) => { m.L[i] = null; }); if (!n && noLugar) m.L[b.ds[0]] = noLugar.b.join("\n"); b.saiu = true; });
    m.mexeu = true;
  };
  const acrescentar = (T, b) => { entrada(T); const m = mesa(T); m.fim.push(b.b.join("\n")); m.mexeu = true; };
  /* o que anda com o material: de onde vieram os cartões, as dicas, a lei ligada */
  const acompanha = (T) => {
    const e = X[T], R = Y[T];
    ["cartoesInfo", "dicas"].forEach((f) => { if (Array.isArray(R[f])) e[f] = bkjSomar(e[f] || [], R[f]); });
    if (R.leiId && !e.leiId) e.leiId = R.leiId;
    if (String(R.tocado || "") > String(e.tocado || "")) e.tocado = R.tocado;
  };
  const vieram = (de, para) => { levou[de] = levou[de] || {}; levou[de][para] = (levou[de][para] || 0) + 1; };

  c.ids.forEach((id) => {
    const o = c.lo.itens.get(id), a = c.la.itens.get(id), T = o.onde.c, quem = { grupo: bkjTopicoNome(Y[T], T) };
    /* o texto do resumo */
    if (!("l" in o.onde)) {
      const nome = { nome: quem.grupo };
      if (!a) {
        /* o mesmo texto está aqui em outro tópico: mudou de lugar lá, ou já é daqui */
        const T1 = Object.keys(X).filter((x) => x !== T && texto(X[x]) === o.v && !texto(Y[x]).trim())[0];
        if (T1 && !(c.lb && c.lb.itens.has(K + "r:" + T1))) return c.feito(id, "");
        const e = entrada(T);
        e.texto = o.v;
        ["marcador", "marcadorEm", "fonteCob"].forEach((f) => { if (Y[T][f] !== undefined) e[f] = Y[T][f]; });
        acompanha(T);
        if (!T1) return c.feito(id, "novo", nome);
        X[T1].texto = "";
        vieram(T1, T);
        return c.feito(id, "muda", Object.assign({ sai: [K + "r:" + T1] }, nome));
      }
      const b = c.lb ? c.lb.itens.get(id) : null, certo = c.decididos[id] === a.s || (b && b.s === a.s);
      const junto = certo ? null : bkjTextoJunto(a.v, o.v, b && b.v);
      if (junto !== null) {
        if (junto === a.v) return c.feito(id, "", nome);
        X[T].texto = junto;
        acompanha(T);
        return c.feito(id, junto === o.v ? "muda" : "soma", nome);
      }
      const esc = c.escolhas[id] || (o.q > a.q ? "la" : "ca"), fica = certo || esc === "la";
      if (fica) {
        X[T].texto = o.v;
        ["marcador", "marcadorEm", "fonteCob"].forEach((f) => { if (Y[T][f] !== undefined) X[T][f] = Y[T][f]; else if (f !== "fonteCob") delete X[T][f]; });
        acompanha(T);
      }
      return c.feito(id, certo ? "muda" : "pergunta", Object.assign(certo ? {} : { disputa: { campo: "texto", escolha: esc, meu: a.v, dele: o.v, qm: a.q, qd: o.q } }, nome));
    }
    /* o cartão */
    const l = o.onde.l, dele = blocosLa(T).filter((b) => b.l === l)[0], maisNovo = (x) => usoLa(T) > (uso[x] || "");
    if (id !== K + "c:" + T + ":" + l) return c.feito(id, "");      /* o mesmo cartão duas vezes no tópico: um basta */
    if (a) {
      /* a mesma linha, com outro título ou outra explicação */
      const b = c.lb ? c.lb.itens.get(id) : null;
      const fica = c.decididos[id] === a.s || (b && b.s === a.s) ? o.v !== "1" : a.v === "1" || (o.v !== "1" && o.q > a.q);
      if (fica) { tirar(T, l, dele); acompanha(T); }
      return c.feito(id, fica ? "muda" : "", Object.assign(fica ? { mexe: codigos(T, l), sai: codigos(T, l).slice(1) } : {}, quem));
    }
    /* O MESMO CARTÃO, EDITADO OU MUDADO DE LUGAR, por um lado ou pelos dois. O lugar: o daqui, se foi aqui que ele mudou; senão o de
     * lá. O texto: o de quem editou; editado nos dois, a pessoa escolhe */
    const era = c.lb ? antepassado(T, l) : null, meu = era ? daqui(era) : null, outros = (lugares.get(l) || []).filter((x) => x !== T && !temLa(x, l));
    if (meu) {
      const la = bl(dele) !== bl(era.b), ca = bl(meu.b) !== bl(era.b), para = meu.T !== era.T ? meu.T : T;
      const disputa = la && ca && l !== meu.b.l, esc = c.escolhas[id] || (maisNovo(meu.T) ? "la" : "ca");
      const fica = la && (!ca || esc === "la") ? dele : meu.b, sai = [];
      if (fica !== meu.b || para !== meu.T) {
        sai.push(...codigos(meu.T, meu.b.l));
        if (para === meu.T) tirar(para, meu.b.l, fica);
        else { tirar(meu.T, meu.b.l); vieram(meu.T, para); acrescentar(para, fica); }
        /* repetido aqui em mais de um tópico, e lá juntado num só */
        if (l === era.b.l) outros.filter((x) => x !== meu.T && base(x, l) && bloco(x, l)).forEach((x) => { sai.push(...codigos(x, l)); tirar(x, l); vieram(x, para); });
        if (para === T) acompanha(T); else if (usoLa(T) > String(X[para].tocado || "")) X[para].tocado = Y[T].tocado;
      }
      return c.feito(id, disputa ? "pergunta" : sai.length ? "muda" : "", Object.assign(disputa ? { disputa: { campo: "cartao", escolha: esc, meu: bl(meu.b), dele: bl(dele), qm: uso[meu.T] || "", qd: usoLa(T) } } : {},
        { sai, em: K + "c:" + para + ":" + fica.l }, { grupo: bkjTopicoNome(X[para], para) }));
    }
    /* já está aqui, em outro tópico; ou só mudou de lugar lá, e aqui foi apagado */
    if (outros.length || (era && era.b.l === l)) return c.feito(id, "");
    /* a mesma pergunta com outra resposta, sem se saber de quem é a mudança */
    const velho = X[T] ? parecido(l, mesa(T).blocos.filter((b) => !b.saiu && !temLa(T, b.l) && partes(b.l)[0] === partes(l)[0]), blocosLa(T)) : null;
    if (!velho) { acrescentar(T, dele); acompanha(T); return c.feito(id, "novo", quem); }
    const esc = c.escolhas[id] || (maisNovo(T) ? "la" : "ca"), sai = esc === "la" ? codigos(T, velho.l) : [];
    if (esc === "la") { tirar(T, velho.l, dele); acompanha(T); }
    return c.feito(id, "pergunta", Object.assign({ disputa: { campo: "cartao", escolha: esc, meu: bl(velho), dele: bl(dele), qm: uso[T] || "", qd: usoLa(T) }, sai }, quem));
  });

  /* para onde foi o que saiu de um tópico; e se lá ele trocou de NOME: o nome novo não existia na partida, e o material foi junto (o texto,
   * ou mais de um cartão). Um cartão que só mudou de tópico não leva o resumo que a pessoa escreveu aqui */
  const destino = (de) => Object.keys(levou[de]).sort((p, q) => levou[de][q] - levou[de][p])[0];
  const trocouNome = (de, para) => !Y[de] && !!Z[de] && !Z[para] && (texto(Z[de]).trim() ? !!texto(Y[para]).trim() : blocosBase(de).filter((b) => temLa(para, b.l)).length > 1);
  /* o tópico que lá mudou de nome: o que ainda ficou aqui no nome antigo vai junto para o novo */
  Object.keys(levou).forEach((de) => {
    const para = destino(de), sai = [];
    if (!X[de] || !trocouNome(de, para)) return;
    mesa(de).blocos.filter((b) => !b.saiu).forEach((b) => { codigos(de, b.l).forEach((i) => sai.push(i)); if (!temLa(para, b.l)) acrescentar(para, b); tirar(de, b.l); });
    if (texto(X[de]).trim() && !texto(X[para]).trim()) { X[para].texto = X[de].texto; X[de].texto = ""; sai.push(K + "r:" + de); }
    c.R.feitos.push({ id: "", k: c.k, tp: "cartoes", como: "junto", sai });
  });
  Object.keys(mesas).forEach((T) => {
    const m = mesas[T];
    if (!m.mexeu || !X[T]) return;
    const txt = m.L.filter((l) => l !== null).join("\n").replace(/\n{3,}/g, "\n\n").trim();
    X[T].cartoes = (txt ? [txt] : []).concat(m.fim).join(m.vaos ? "\n\n" : "\n");
  });
  /* o tópico que ficou vazio por ter mudado de lugar sai, e as anotações dele vão junto; as dicas, só se ele trocou de nome */
  Object.keys(levou).forEach((T) => {
    if (!X[T] || texto(X[T]).trim() || bkjTextoCartoes(X[T]).trim()) return;
    if ((X[T].dicas || []).length && !trocouNome(T, destino(T))) return;
    const para = X[destino(T)];
    ["cartoesInfo", "dicas"].forEach((f) => { if (para && Array.isArray(X[T][f])) para[f] = bkjSomar(para[f] || [], X[T][f]); });
    delete X[T];
  });
  return JSON.stringify(X);
}

/* ---------------- a bancada ---------------- */
function bkjBancada(c) {
  const aqui = String(c.la.bruto || ""), blocos = bkcBlocos(c.lo.bruto), entram = [];
  /* o que já é cartão de um tópico não volta a ser rascunho */
  const salvos = new Set();
  let R = {};
  try { R = JSON.parse((c.R.dados.material || {}).eac_resumos || (c.A.material || {}).eac_resumos || "{}") || {}; } catch (e) { R = {}; }
  Object.keys(R).forEach((T) => bkcBlocos(bkjTextoCartoes(R[T])).forEach((b) => salvos.add(b.l)));
  c.ids.forEach((id) => {
    const o = c.lo.itens.get(id), l = o.onde.l;
    if (c.la.itens.has(id) || id !== c.k + "|" + l || salvos.has(l)) return c.feito(id, "");
    entram.push(blocos.filter((b) => b.l === l)[0]);
    return c.feito(id, "novo");
  });
  if (!entram.length) return aqui;
  /* a bancada só com o exemplo do app está vazia */
  const vazia = aqui.split("\n").every((l) => !l.trim() || bkcEhExemplo(l.trim()));
  return (vazia ? "" : aqui.replace(/\s+$/, "") + "\n\n") + "# " + t("bkj_bancada", { a: c.de || "?" }) + "\n" + entram.map((b) => b.b.join("\n")).join("\n\n") + "\n";
}

/* ---------------- a junção inteira (pura: nada é gravado aqui) ----------------
 * O, A, B: os "dados" de lá, daqui e da cópia de partida (ou null). lista: as novidades, [[id, item]] (bkcInvestigar).
 * opc: { escolhas: { id: "la" | "ca" }, decididos: { id: assinatura }, de: o nome do outro aparelho }.
 * Devolve { dados: só as chaves que mudam, feitos: [{ id, k, tp, como, nome, grupo, disputa, entrou, sai, mexe }], problemas } */
function bkjMontar(O, A, B, lista, opc) {
  const p = opc || {}, R = { dados: {}, feitos: [], problemas: [], foram: [] }, por = {}, ordem = [];
  (lista || []).forEach((x) => { const id = x[0], k = id.slice(0, id.indexOf("|")); (por[k] = por[k] || []).push(id); });
  Object.keys(BK_CHAVES).forEach((g) => BK_CHAVES[g].forEach((k) => { if (por[k] && !BKC_SOZINHAS.has(k)) ordem.push([g, k]); }));
  /* os editais primeiro (as ligações dependem deles), a bancada por último (depende dos tópicos) */
  const peso = (k) => (k === "eac_editais" ? 0 : k === "eac_texto" ? 2 : 1);
  ordem.sort((a, b) => peso(a[1]) - peso(b[1]));
  const temEdital = (id) => { let L = []; try { L = JSON.parse((R.dados.edital || {}).eac_editais || (A.edital || {}).eac_editais || "[]"); } catch (e) {} return (L || []).some((e) => e && String(e.id) === String(id)); };
  ordem.forEach(([g, k]) => {
    const c = { k, R, A, de: p.de || "", lo: bkjAbrirChave(O, k), la: bkjAbrirChave(A, k), lb: B ? bkjAbrirChave(B, k) : null,
      escolhas: p.escolhas || {}, decididos: p.decididos || {}, temEdital, usados: new Set() };
    c.ids = por[k].filter((id) => c.lo.itens.has(id));
    /* o daqui está gravado e não abre: pôr o de lá no lugar apagaria o que talvez ainda se recupere */
    if ((k === "eac_editais" || k === "eac_resumos") && c.la.bruto && c.la.x === undefined) { R.problemas.push("não abre aqui: " + k); return; }
    c.feito = (id, como, mais) => { const o = c.lo.itens.get(id); R.feitos.push(Object.assign({ id, k, tp: o ? o.tp : "outros", como }, bkjNome(c, o), mais)); };
    const depois = (k === "eac_texto" ? bkjBancada : k === "eac_editais" ? bkjEditais : k === "eac_resumos" ? bkjResumos : bkjGeral)(c);
    const tocou = R.feitos.some((f) => f.k === k && f.como), M = tocou ? bkjAbrirChave({ [g]: { [k]: depois } }, k) : c.la;
    /* a disputa em que ficou a versão daqui não muda nada: não há o que gravar */
    const mudou = tocou && (M.itens.size !== c.la.itens.size || Array.from(c.la.itens).some(([id, a]) => (M.itens.get(id) || {}).s !== a.s));
    if (mudou) { (R.dados[g] = R.dados[g] || {})[k] = depois; R.problemas = R.problemas.concat(bkjConferir(c, M)); }
    R.feitos.forEach((f) => { if (f.k === k && f.disputa) f.entrou = (M.itens.get(f.id) || {}).s !== (c.la.itens.get(f.id) || {}).s; });
  });
  bkjEspelho(R, A, O);
  if (Object.keys(R.dados).length) { bkjRetratos(R, A, O); bkjPontoDeLeitura(R, A, O); }
  return R;
}
/* onde está, no resultado, o que a junção disse que saiu do lugar: o mesmo resumo, o mesmo cartão, ou o que a pessoa ou o outro aparelho
 * pôs na vez dele ("" = em lugar nenhum) */
function bkjFoiPara(c, M, f, id, n) {
  const a = c.la.itens.get(id);
  if (f.em || f.disputa || c.k !== "eac_resumos") { const i = f.em || (f.mexe || [])[n] || f.id; return M.itens.has(i) ? i : ""; }
  for (const [i, m] of M.itens) if ("l" in a.onde ? m.onde.l === a.onde.l : !("l" in m.onde) && m.v === a.v) return i;
  return "";
}
/* A PROVA DE QUE NADA SUMIU: tudo o que havia aqui está no resultado, igual, ou mudou de um jeito que a janela disse; o que saiu do lugar
 * está noutro; e o que a janela disse que entra, entrou. Devolve os códigos do que não passa (vazio = pode gravar) */
function bkjConferir(c, M) {
  const muda = new Set(), sai = new Set(), out = [];
  c.R.feitos.forEach((f) => {
    if (f.k !== c.k || !f.como) return;
    muda.add(f.id);
    (f.mexe || []).forEach((i) => muda.add(i));
    (f.sai || []).forEach((id, n) => {
      sai.add(id);
      if (M.itens.has(id) || !c.la.itens.has(id) || bkjVazio(c.la.itens.get(id).v)) return;
      const onde = bkjFoiPara(c, M, f, id, n);
      if (onde) c.R.foram.push(onde); else out.push("saiu do lugar e sumiu: " + id);
    });
  });
  c.la.itens.forEach((a, id) => {
    const m = M.itens.get(id);
    if (!m) { if (!sai.has(id) && !bkjVazio(a.v)) out.push("sumiu: " + id); return; }
    if (m.s !== a.s && !muda.has(id)) out.push("mudou: " + id);
    if (bkEhObjeto(a.v) && Array.isArray(a.v.tentativas) && a.v.tentativas.some((x) => !((m.v || {}).tentativas || []).some((y) => bkjIgual(x, y)))) out.push("perdeu resposta: " + id);
    if (bkEhObjeto(a.v)) (BKJ_PERGUNTA[c.k] || []).forEach((f) => { if (!bkjVazio(a.v[f]) && bkjVazio((m.v || {})[f])) out.push("ficou vazio: " + id); });
  });
  c.R.feitos.forEach((f) => { if (f.k === c.k && (f.como === "novo" || f.como === "muda") && !M.itens.has(f.em || f.id)) out.push("não entrou: " + f.id); });
  return out;
}
/* A ÚLTIMA PROVA, com o que ficou gravado de verdade: tudo o que havia aqui antes continua no app, e o que saiu do lugar está no novo */
function bkjSumiram(R, antes, agora) {
  const cache = {}, n = bkcItens(agora, cache), sai = new Set(), out = [];
  R.feitos.forEach((f) => (f.sai || []).forEach((i) => sai.add(i)));
  bkcItens(antes, cache).forEach((x, id) => { if (!n.has(id) && !sai.has(id)) out.push(id); });
  (R.foram || []).forEach((id) => { if (!n.has(id)) out.push(id); });
  return out;
}
/* a bancada do edital é a cópia do edital aberto: mudou ele na lista, muda ela (senão, ao abrir, a cópia velha voltaria por cima) */
function bkjEspelho(R, A, O) {
  const novo = (R.dados.edital || {}).eac_editais, E = A.edital || {};
  if (!novo) return;
  const L = JSON.parse(novo);
  let antes = [];
  try { antes = JSON.parse(E.eac_editais || "[]") || []; } catch (e) { antes = []; }
  /* sem edital nenhum aqui, abre o que estava aberto lá */
  const id = antes.length ? E.eac_edital_atual : (O.edital || {}).eac_edital_atual, e = L.filter((x) => x && String(x.id) === String(id))[0];
  if (!e) return;
  const v = antes.filter((x) => x && String(x.id) === String(id))[0];
  if (v && String(v.texto || "") === String(e.texto || "") && bkjIgual(v.progresso || {}, e.progresso || {})) return;
  Object.assign(R.dados.edital, { eac_edital_atual: String(id), eac_edital_texto: String(e.texto || ""), eac_edital_progresso: JSON.stringify(e.progresso || {}) });
}
/* os retratos do dia (os gráficos de evolução): os dias em que só o outro aparelho foi aberto preenchem os vãos daqui */
function bkjRetratos(R, A, O) {
  [["eac_plano_snaps", PL_SNAP_MAX], ["eac_dominio_snaps", DOM_SNAP_MAX]].forEach(([k, max]) => {
    const ler = (D) => { try { const x = JSON.parse((D.edital || {})[k] || "[]"); return Array.isArray(x) ? x : []; } catch (e) { return []; } };
    const a = ler(A), quem = (x) => [x.d, x.ed].join("|"), tem = new Set(a.map(quem));
    const faltam = ler(O).filter((x) => x && x.d && !tem.has(quem(x))).slice(-Math.max(0, max - a.length));
    if (!faltam.length || a.length >= max) return;
    bkjInserir(a, faltam, k);
    (R.dados.edital = R.dados.edital || {})[k] = JSON.stringify(a);
  });
}
/* onde a pessoa parou em cada lei: vale a leitura mais nova (a lei pode estar igual nos dois lados, com a leitura mais adiante lá) */
function bkjPontoDeLeitura(R, A, O) {
  const ler = (D) => { try { const x = JSON.parse((D.material || {}).eac_leis || "{}"); return bkEhObjeto(x) ? x : {}; } catch (e) { return {}; } };
  const dele = ler(O), L = Object.keys(dele).filter((i) => dele[i] && dele[i].pareiEm), meu = L.length ? ler((R.dados.material || {}).eac_leis ? R.dados : A) : {};
  const novas = L.filter((i) => meu[i] && String(dele[i].pareiEm) > String(meu[i].pareiEm || ""));
  if (!novas.length) return;
  novas.forEach((i) => bkjLeitura(meu[i], Object.assign({}, meu[i]), { parei: dele[i].parei, pareiEm: dele[i].pareiEm, pareiIndice: dele[i].pareiIndice }));
  (R.dados.material = R.dados.material || {}).eac_leis = JSON.stringify(meu);
}
/* como a janela chama cada item */
const BKJ_GRUPO = { eac_cartao_estudo: "bkj_g_agenda", eac_vinculos: "bkj_g_ligacoes", eac_cit_vinculos: "bkj_g_ligacoes", eac_mat_lidas: "bkj_g_lidas", eac_melhorias: "bkj_g_melhorias" };
function bkjNome(c, o) {
  if (!o) return {};
  const v = bkEhObjeto(o.v) ? o.v : {};
  if (o.tp === "leis") return { nome: typeof leiNomeCurto === "function" ? leiNomeCurto(v) || v.nome || "" : v.nome || "" };
  if (o.tp === "juris") return { nome: [v.tribunal, v.classe, v.numero].filter(Boolean).join(" ") };
  if (o.tp === "questoes") return { grupo: v.topico || "" };
  if (o.tp === "diario") return { grupo: v.n || "" };
  if (o.tp === "discursivas") return { nome: v.tema || "" };
  if (o.tp === "propostas") return { nome: v.titulo || "" };
  if (o.tp === "outros") return { grupo: t(BKJ_GRUPO[c.k] || "bkj_g_ajustes") };
  return {};
}
/* o que entra, somado por tipo: tudo, só o novo ("novo"), só o que já existia aqui e se atualiza ("muda"), ou o que entrou de verdade
 * depois das escolhas ("entrou": a pergunta em que ficou a versão daqui não trouxe nada) */
function bkjEntra(f, qual) {
  if (!f.como || f.como === "junto") return false;
  if (qual === "entrou") return f.como !== "pergunta" || !!f.entrou;
  return !qual || (qual === "novo" ? f.como === "novo" : f.como === "muda" || f.como === "soma");
}
function bkjContar(R, qual) {
  const c = {};
  R.feitos.forEach((f) => { const k = bkcNaConta(f.tp, f.como === "novo"); if (bkjEntra(f, qual)) c[k] = (c[k] || 0) + 1; });
  return c;
}

/* ---------------- a marca no arquivo e no estado ---------------- */
/* de quem é o arquivo, de onde este app já veio e o que já foi visto e não ficou igual (fora de "dados": não conta como mudança) */
function bkjMarcar(bk) {
  try {
    const est = bkaEstado();
    bk.aparelho = bkaSlug(bkaAparelho());
    bk.aparelho_id = bknId();      /* (19.348.0) o nome pode se repetir; o código, não (backup-aparelhos.js) */
    if ((est.linhagem || []).length) bk.linhagem = est.linhagem;
    if ((est.desfeitos || []).length) bk.desfeitos = est.desfeitos;
    if (Object.keys(est.descartados || {}).length) bk.descartados = est.descartados;
  } catch (e) {}
  return bk;
}
function bkjLinhagem(O, nome, resto) {
  return [{ de: O.gerado || "", nome: nome || "", aparelho: O.aparelho || (bkaLerNome(nome) || {}).aparelho || "", quando: new Date(bkaRelogio()).toISOString(), desde: bkcDesde(O) }].concat((resto || []).filter((x) => x && x.de !== O.gerado)).slice(0, BKJ_LINHAGEM_MAX);
}
/* o que o arquivo tem e não está igual aqui: a versão que a pessoa não quis, a que foi somada, o que ela já tinha tirado ou mudado.
 * Quem sabia disto era a cópia de partida, e ela sai da pasta: a cópia do dia se regrava em cima dela mesma */
function bkjFora(deles, meus) {
  const n = bkcItens(meus), r = {};
  bkcItens(deles).forEach((x, id) => { const m = n.get(id); if (!(m && m.s === x.s)) r[id] = x.s; });
  return r;
}
/* depois de gravar. A cópia deste mesmo aparelho (meu) não é de onde o app veio: dela só voltou o que um restauro tinha desfeito, e o que
 * a pessoa não quis de volta fica anotado, para não se oferecer outra vez */
function bkjDepoisDeJuntar(O, nome, meu) {
  const est = bkaEstado();
  if (!meu || bkcDesfeita(O.gerado)) {
    const novos = bkjFora(O.dados, bkcComLapis(montarBackup().dados, O.dados));
    const D = meu ? Object.assign({}, novos, est.descartados) : Object.assign({}, O.descartados, est.descartados, novos);
    let tam = 0;
    Object.keys(D).reverse().forEach((k) => { tam += k.length + String(D[k]).length + 6; if (tam > BKJ_FORA_MAX) delete D[k]; });
    est.descartados = D;
    if (!meu) est.linhagem = bkjLinhagem(O, nome, bkcPartiuDe(bkcEu()));
  }
  if (O.apelidos) est.apelidos = Object.assign({}, est.apelidos, ...O.apelidos.map((x) => ({ [x[0]]: x[1] })));
  /* o que foi junto ainda não está na pasta: a próxima cópia grava (bkaIniciar a adianta) */
  if (est.ultimo) { est.ultimo = Object.assign({}, est.ultimo, { hash: null }); delete est.ultimo.trab; }
  if (est.ignorado && est.ignorado.nome === nome) delete est.ignorado;
  delete est.travado; delete est.separado; delete est.vistos;
  bkaEstadoGravar(est);
  bkaMaisNovo = null;
}

/* =====================================================================
 * A JANELA (dlgBkJuntar)
 *
 * Diz, antes de gravar: o que entra, o que se atualiza e o que fica; pergunta só o que mudou nos dois aparelhos na mesma parte (já com
 * a versão de quem mexeu por último marcada); e lembra que há volta. Nada é gravado até o toque em "Juntar".
 * bkjJan: { a, O, de, meu, quando, inv, escolhas, estado: "lendo" | "pronto" | "nada" | "erro" | "gravando", trab, erro, aviso }.
 * ===================================================================== */
const BKJ_PERG_MAX = 3, BKJ_NOMES_MAX = 12;
let bkjJan = null, bkjVez = 0;
function bkjPerguntas(R) { return R ? R.feitos.filter((f) => f.disputa) : []; }

/* a: um arquivo da pasta ou escolhido à mão ({ nome, h, quando, meu }), ou o que a conferência já abriu ({ nome, bk, meu }) */
async function bkjAbrir(a) {
  const vez = ++bkjVez, j = bkjJan = { a, escolhas: {}, estado: "lendo" };
  bkjPintar();
  abrirModal("dlgBkJuntar");
  try {
    await bkEsperarDados();
    /* o que não carregou parece vazio: juntar gravaria, por cima, só o que veio do outro */
    const cegas = bkNaoLidas();
    if (cegas.length) throw new Error(t("bkj_nao_lidas", { g: cegas.join(", ") }));
    j.O = a.bk ? bkjApelidar(a.bk) : await bkaLerCopia(a.h);
    const dono = bkcDono(bkcArquivo(a.nome, null, 0), j.O);
    j.de = dono.aparelho;
    j.meu = a.meu !== undefined ? !!a.meu : dono.meu;
    j.quando = a.quando || Date.parse(j.O.gerado || "") || bkaRelogio();
    await bkjInvestigar(j);
    if (vez !== bkjVez) return null;
    const c = bkjContar(j.inv.plano), n = bkcSoma(c);
    j.estado = n ? "pronto" : "nada";
    try {
      reg("BACKUP", "junção aberta", [j.de || "?", a.nome, n ? bkcFrase(c) : "nada a trazer", bkjPerguntas(j.inv.plano).length + " pergunta(s)", j.meu ? "cópia deste aparelho" : j.inv.base ? "com a cópia de partida" : "sem a cópia de partida", j.inv.lidas + " cópia(s) daqui conferida(s)"].join(" · "));
    } catch (e) {}
  } catch (e) {
    if (vez !== bkjVez) return null;
    j.estado = "erro";
    j.erro = String((e && e.message) || e);
    try { reg("BACKUP", "junção: não deu para comparar", (a.nome || "?") + " · " + j.erro); } catch (x) {}
  }
  bkjPintar();
  return j;
}
async function bkjInvestigar(j) {
  j.inv = await bkcInvestigar(j.O, { nome: j.a.nome, quando: j.quando, aparelho: j.de, meu: j.meu });
  j.trab = bkcTrabalho(montarBackup().dados);
}
function bkjFechar() {
  if (bkjJan && bkjJan.estado === "gravando") return false;
  bkjVez++;
  bkjJan = null;
  if ($("dlgBkJuntar").open) $("dlgBkJuntar").close();
  return true;
}

/* o primeiro trecho em que as duas versões são diferentes: [daqui, de lá] */
function bkjTrecho(a, o) {
  const L = (s) => String(s == null ? "" : s).split("\n").map((l) => l.trim()).filter(Boolean), A = L(a), O = L(o);
  let i = 0, p = 0;
  while (i < A.length && i < O.length && A[i] === O[i]) i++;
  const x = A.slice(i, i + 3).join(" / "), y = O.slice(i, i + 3).join(" / ");
  while (p < x.length && x[p] === y[p]) p++;
  const de = p > 90 ? p - 60 : 0, corta = (s) => (s.length > de ? (de ? "…" : "") + s.slice(de, de + 220) + (s.length > de + 220 ? "…" : "") : t("bkj_nada_aqui"));
  return [corta(x), corta(y)];
}
/* o que entra sem perguntar, por tipo, com os nomes: [{ k, n, nomes: [[nome, quantos]] }] */
function bkjDetalhe(R) {
  const por = {};
  R.feitos.forEach((f) => {
    if (!bkjEntra(f) || f.como === "pergunta") return;
    const k = bkcNaConta(f.tp, f.como === "novo"), p = por[k] = por[k] || { n: 0, nomes: new Map() }, nm = String(f.nome || f.grupo || "").trim();
    p.n++;
    if (nm) p.nomes.set(nm, (p.nomes.get(nm) || 0) + 1);
  });
  return BKC_ORDEM.filter((k) => por[k]).map((k) => ({ k, n: por[k].n, nomes: Array.from(por[k].nomes) }));
}
function bkjPintar() {
  const j = bkjJan, cx = $("bkjCorpo"), resp = $("bkjResp"), bt = $("btnBkjJuntar");
  if (!j || !cx) return;
  const inv = j.inv, R = inv && inv.plano, a = (j.de || t("bkj_outro")) + (j.meu ? t("bk_conf_or_este") : ""), q = j.quando ? bkcQuando(j.quando) : "";
  const pode = j.estado === "pronto" || j.estado === "gravando", dois = !!(inv && inv.falta.length), pergs = pode ? bkjPerguntas(R) : [];
  cx.innerHTML = "";
  $("bkjTit").textContent = t(inv && !dois ? "bkj_tit_outro" : "bkj_tit_dois");
  bt.hidden = !pode;
  bt.disabled = j.estado === "gravando";
  bt.textContent = t(j.estado === "gravando" ? "bkj_gravando" : dois ? "bkj_bt" : "bkj_bt_trazer");
  $("btnBkjCancelar").textContent = t(pode ? "bk_conf_cancelar" : "help_close");
  $("btnBkjCancelar").disabled = j.estado === "gravando";
  resp.className = "bkc-resp" + (j.estado === "erro" || j.aviso ? " bkc-dois" : j.estado === "nada" ? " bkc-ok" : pode ? " bkc-outro" : "");
  const la = () => { if (dois && !j.meu) bkcEl("p", "nota", t("bkj_la", { a, l: bkcFrase(bkcContar(inv.falta)) }), cx); };
  if (j.estado === "lendo") { resp.textContent = t("bkj_lendo"); return; }
  if (j.estado === "erro") { resp.textContent = t("bka_av_erro", { e: j.erro }); return; }
  if (j.estado === "nada") { resp.textContent = t(j.meu ? "bkj_nada_meu" : "bkj_nada", { a, q }); la(); return; }
  resp.textContent = j.aviso || t("bkj_pronto", { a, q, b: t(dois ? "bkj_bt" : "bkj_bt_trazer") });

  const ul = bkcEl("ul", "bkj-res", undefined, cx), novo = bkjContar(R, "novo"), muda = bkjContar(R, "muda");
  if (bkcSoma(novo)) bkcEl("li", "bkj-mais", "▲ " + t("bkj_entra", { l: bkcFrase(novo) }), ul);
  if (bkcSoma(muda)) bkcEl("li", "bkj-mais", "▲ " + t("bkj_muda", { l: bkcFrase(muda) }), ul);
  bkcEl("li", "", "✓ " + t(pergs.length ? "bkj_fica_menos" : "bkj_fica"), ul);

  if (pergs.length) {
    const s = bkcEl("section", "bkj-pergs", undefined, cx);
    bkcEl("h4", "", estN("bkj_perg_tit", pergs.length), s);
    bkcEl("p", "nota", t("bkj_perg_nota", { a }), s);
    pergs.slice(0, BKJ_PERG_MAX).forEach((f) => bkjPintarPergunta(s, f, a, j));
    if (pergs.length > BKJ_PERG_MAX) {
      const d = bkcEl("details", "bkj-det", undefined, s);
      bkcEl("summary", "", estN("bkj_perg_mais", pergs.length - BKJ_PERG_MAX), d);
      pergs.slice(BKJ_PERG_MAX).forEach((f) => bkjPintarPergunta(d, f, a, j));
    }
  }

  const L = bkjDetalhe(R);
  if (L.length) {
    const d = bkcEl("details", "bkj-det", undefined, cx);
    bkcEl("summary", "", t("bkj_ver"), d);
    const lista = bkcEl("ul", "", undefined, d);
    L.forEach((x) => {
      const li = bkcEl("li", "", undefined, lista), ns = x.nomes.slice(0, BKJ_NOMES_MAX).map((n) => n[0] + (n[1] > 1 ? " (" + n[1] + ")" : "")), resto = x.nomes.length - ns.length;
      bkcEl("b", "", estN("bkc_" + x.k, x.n), li);
      if (ns.length) bkcEl("span", "", ": " + ns.join("; ") + (resto > 0 ? "; " + t("bkj_e_mais", { n: resto }) : ""), li);
    });
  }
  bkcEl("p", "nota", t("bkj_copia"), cx);
  la();
  if (!j.meu && !inv.base && !inv.lidas) bkcEl("p", "nota", t("bkj_sem_base"), cx);
}
/* os tópicos que o plano x tem e o plano y não */
function bkjSoNele(x, y) { const Y = bkjTopicos(y); return Array.from(bkjTopicos(x)).filter((p) => !Y.has(p[0])).map((p) => p[1]); }
/* o que mostrar de cada versão, para a pessoa escolher: do plano, os tópicos que só ela tem; dos outros textos, o primeiro ponto diferente */
function bkjMostra(f) {
  const d = f.disputa, so = f.tp === "editais" ? [bkjSoNele(d.meu, d.dele), bkjSoNele(d.dele, d.meu)] : [[], []];
  if (!so[0].length && !so[1].length) return bkjTrecho(d.meu, d.dele);
  return so.map((L) => {
    if (!L.length) return t("bkj_so_nenhum");
    let n = 0, letras = 0;
    while (n < L.length && n < 6 && (!n || letras + L[n].length < 170)) letras += L[n++].length;
    return t("bkj_so_nesta", { l: L.slice(0, n).join("; ") + (n < L.length ? "; " + t("bkj_e_mais", { n: L.length - n }) : "") });
  });
}
/* o tamanho de uma versão, para comparar com a outra: o plano, em tópicos (e quantos só ela tem); o resto, em letras */
function bkjTamanho(f, x, y) {
  if (f.tp === "editais") {
    const n = (String(x).match(/^[ \t]*\+/gm) || []).length, so = bkjSoNele(x, y).length;
    return " · " + estN("bkj_topicos", n) + (so ? ", " + estN("bkj_topicos_so", so) : "");
  }
  return String(x).length > 80 ? " · " + t("bkj_letras", { n: String(x).length.toLocaleString() }) : "";
}
/* o que mudou nos dois aparelhos: as duas versões lado a lado; tocar numa a escolhe */
function bkjPintarPergunta(onde, f, a, j) {
  const d = f.disputa, tr = bkjMostra(f), cx = bkcEl("div", "bkj-perg", undefined, onde), nome = t("bkj_p_" + (d.campo === "gabarito" ? "gabarito" : f.tp), { n: f.nome || f.grupo || "?" });
  bkcEl("p", "bkj-perg-nome", nome, cx);
  const g = bkcEl("div", "bkj-lados", undefined, cx);
  g.setAttribute("role", "radiogroup");
  g.setAttribute("aria-label", nome);
  const lados = [["ca", t("bkj_daqui"), d.qm, bkjTamanho(f, d.meu, d.dele), tr[0]], ["la", t("bkj_de", { a }), d.qd, bkjTamanho(f, d.dele, d.meu), tr[1]]].map(([k, rot, quando, tam, trecho], i) => {
    const b = bkcEl("button", "bkj-lado", undefined, g);
    b.type = "button";
    b.setAttribute("role", "radio");
    bkcEl("span", "bkj-lado-t", rot + (quando ? " · " + bkQuandoCurto(quando) : "") + tam, b);
    bkcEl("span", "bkj-tx", trecho, b);
    const marca = bkcEl("span", "bkj-marca", "", b);
    b.disabled = j.estado === "gravando";
    b.onclick = () => { j.escolhas[f.id] = k; pinta(); };
    b.onkeydown = (ev) => {
      if (!ev || ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].indexOf(ev.key) < 0) return;
      if (ev.preventDefault) ev.preventDefault();
      const o = lados[1 - i];
      o.b.onclick();
      try { o.b.focus(); } catch (e) {}
    };
    return { k, b, marca };
  });
  const pinta = () => {
    const esc = j.escolhas[f.id] || d.escolha;
    lados.forEach((l) => { const sim = l.k === esc; l.b.setAttribute("aria-checked", sim ? "true" : "false"); l.b.tabIndex = sim ? 0 : -1; l.marca.textContent = t(sim ? "bkj_fica_esta" : "bkj_ficar_esta"); });
  };
  pinta();
}

/* JUNTAR DE VERDADE: a conta é refeita com o app de agora e provada (bkjConferir); a cópia de antes; tudo ou nada; recarregar */
async function bkjConfirmar() {
  const j = bkjJan;
  if (!j || j.estado !== "pronto") return false;
  const a = j.de || t("bkj_outro"), voltar = (aviso) => { j.estado = "pronto"; j.aviso = aviso || ""; bkjPintar(); return false; };
  j.estado = "gravando";
  j.aviso = "";
  bkjPintar();
  try {
    if (bkcTrabalho(montarBackup().dados) !== j.trab) {
      /* o app mudou com a janela aberta: se isso trouxe outra pergunta, a pessoa vê antes */
      const havia = new Set(bkjPerguntas(j.inv.plano).map((f) => f.id));
      await bkjInvestigar(j);
      if (bkjPerguntas(j.inv.plano).some((f) => !havia.has(f.id))) return voltar(t("bkj_mudou"));
    }
    const R = bkjMontar(j.O.dados, bkcComLapis(montarBackup().dados, j.O.dados), j.inv.base, j.inv.cand, { escolhas: j.escolhas, decididos: j.meu ? {} : j.O.descartados, de: j.de });
    if (R.problemas.length) {
      /* a conta não fechou: algo daqui ficaria de fora sem a janela ter dito. Nada é gravado */
      try { reg("BLOQUEIO", "junção recusada: o resultado perderia algo daqui", R.problemas.length + " · " + R.problemas.slice(0, 3).map((x) => x.slice(0, 120)).join(" | ")); } catch (e) {}
      return voltar(estN("bkj_recusada", R.problemas.length));
    }
    try { await bkGuardarAntes(t("bkj_antes_motivo", { a })); }
    catch (e) {
      reg("BACKUP", "cópia de antes da junção falhou", (e && e.message) || "");
      if (!(await uiConfirm(t("bkj_antes_falhou", { e: (e && e.message) || "?" }), { perigo: true, ok: t("bkj_antes_falhou_ok") }))) return voltar();
    }
    /* a cópia de antes leva um ou dois segundos: se algo mudou no app nesse meio (um agente entregou, por exemplo), nem a conta nem a cópia
     * valem mais. Refaz as duas; mudou de novo, desiste e diz */
    if (j.trab !== bkcTrabalho(montarBackup().dados)) {
      j.estado = "pronto";
      j.voltas = (j.voltas || 0) + 1;
      if (j.voltas < 2) return bkjConfirmar();
      j.voltas = 0;
      try { reg("BACKUP", "junção adiada: o app mudou enquanto a cópia de antes se gravava", j.a.nome || "?"); } catch (e) {}
      return voltar(t("bkj_mudou_agora", { b: t(j.inv.falta.length ? "bkj_bt" : "bkj_bt_trazer") }));
    }
    try { guardarVersao("antes de juntar com outro backup"); } catch (e) {}
    const l = bkcFrase(bkjContar(R, "entrou"));
    /* a disputa em que ficou tudo daqui: não há o que gravar, só o que anotar */
    if (Object.keys(R.dados).length) await bkGravarConferido({ app: "EasyAnkiCards", dados: R.dados }, { prova: (antes, agora) => bkjSumiram(R, antes, agora) });
    bkjDepoisDeJuntar(j.O, j.a.nome, j.meu);
    reg("BACKUP", "juntado", (l || "nada entrou") + " · de " + (j.O.gerado || "?") + " · " + (j.a.nome || "?"));
    bkRestauroGravar({ ok: true, juntou: true, arquivo: j.a.nome, origem: a, gerado: j.O.gerado || "", entrou: l });
    if ($("dlgBkJuntar").open) $("dlgBkJuntar").close();
    bkjJan = null;
    location.reload();
    return true;
  } catch (e) {
    const parcial = !!(e && e.desfeito === false), m = (e && e.message) || "?";
    reg("BACKUP", "junção recusada", ((e && e.chave) || "") + " · " + m);
    bkRestauroGravar({ ok: false, juntou: true, arquivo: j.a.nome, motivo: m, parcial });
    voltar();
    try { bkPintarPainel(); } catch (x) {}
    uiAlert(t(parcial ? "bk_erro_restaurar_parcial" : "bkj_erro", { e: m }));
    return false;
  }
}
/* acabou de juntar? A cópia na pasta sai em segundos, e não em minutos: é dela que o outro aparelho precisa (bkaIniciar) */
function bkjAcabou() {
  const r = bkRestauroLer();
  return !!(r && r.ok && r.juntou && Date.now() - Date.parse(r.quando) < 10 * 60 * 1000);
}
function bkjIniciar() {
  const liga = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  liga("btnBkjX", bkjFechar);
  liga("btnBkjCancelar", bkjFechar);
  liga("btnBkjJuntar", () => bkjConfirmar());
}
