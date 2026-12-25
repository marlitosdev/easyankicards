/* =====================================================================
 * QUAL BACKUP ESTÁ MAIS AVANÇADO (19.333.0)
 *
 * POR QUE EXISTE. Em 25/12/2026 o backup automático do computador ficou o dia inteiro parado: "há backup mais novo do
 * celular". O do celular era IGUAL ao último do computador; só a hora de abrir era outra. A pessoa abriu a conferência dos
 * dois, leu "troca · 1 ajuste" em ambas, e não soube dizer qual estava mais avançado: "tenho dificuldades em identificar
 * qual destes está mais avançado". O app comparava datas de arquivo e contagens; agora compara o TRABALHO, item por item.
 *
 * AS REGRAS
 *  1. Só conta o que a pessoa fez. O retrato do dia, a hora de abrir, a cópia do edital aberto e o jeito da tela mudam
 *     sozinhos (BKC_SOZINHAS) e não deixam um backup mais avançado que outro.
 *  2. NOVIDADE é o que o outro tem e que NUNCA passou por este aparelho. O que já esteve aqui e saiu (um cartão apagado, um
 *     repetido juntado) não volta a ser novidade só porque uma cópia antiga ainda o tem.
 *  3. O que só cresce (respostas, dias de estudo) ninguém apaga: se uma cópia DESTE aparelho tem mais disso do que o app, o
 *     app voltou no tempo, e a tela diz.
 *  4. Nada é restaurado sozinho. Daqui saem respostas e botões; a troca passa pela conferência de sempre (backup-ui.js).
 *
 * Quem usa: backup-auto.js (parar ou não, guardar à parte), backup-ui.js (a conferência). Moram aqui também a frase "Qual está
 * mais avançado?" do painel (bkaAv…) e a janela "Qual backup restaurar?" (bkw…).
 * ===================================================================== */

/* muda sem a pessoa fazer nada, ou é só o jeito da tela deste aparelho */
const BKC_SOZINHAS = new Set(["eac_plano_snaps", "eac_dominio_snaps", "eac_mat_log", "eac_edital_atual", "eac_edital_texto", "eac_edital_progresso",
  "eac_edital_texto_de", "eac_cm_recibo", "eac_mc_parei", "eac_lixeira", "eac_cartao_estudo_dia", "eac_ag_ritmo_real", "eac_decisoes_resumo",
  "eac_deck", "eac_titulo", "eac_lang", "eac_theme", "eac_cor", "eac_style", "eac_alinha", "eac_2col", "eac_destaque", "eac_gaveta", "eac_maisCampos", "eac_modo",
  "eac_ampliar", "eac_edital_vista", "eac_qs_tamanho", "eac_est_modo", "eac_est_novos_dia", "eac_estudo_dias", "eac_estudo_inicio"]);
/* o nome de cada tipo de item na tela (i18n: bkc_<tipo>); o que não está aqui é "outros registros" */
const BKC_TIPO = { eac_fatos: "respostas", eac_edital_diario: "diario", eac_questoes: "questoes", eac_leis: "leis", eac_juris: "juris", eac_decisoes: "decisoes",
  eac_esteira: "propostas", eac_recortes: "bancada", eac_disc_treino: "discursivas", eac_disc_redacoes: "discursivas", eac_disc_propostas: "discursivas" };
/* a ordem em que a tela os diz: primeiro o que mais pesa no estudo */
const BKC_ORDEM = ["respostas", "diario", "marcados", "resumos", "cartoes", "questoes", "leis", "juris", "decisoes", "discursivas", "editais", "bancada", "propostas", "outros"];
const BKC_SO_CRESCE = new Set(["respostas", "diario"]);
/* valem como uma coisa só, e não campo a campo */
const BKC_INTEIRAS = new Set(["eac_qs_sessao", "eac_meta_ramos", "eac_ag_modo", "eac_ag_meta_min", "eac_agentes", "eac_ed_conferencia"]);
/* as listas sem código: os campos que dizem qual item é. Sem isto, um registro de estudo editado viraria "um a mais e um a
 * menos" (visto nos backups de verdade: um registro de 12/12 ganhou a fase do edital dias depois) */
const BKC_QUEM = { eac_edital_diario: ["d", "c", "a"], eac_vinculos: ["a", "b", "editalB"], eac_cit_vinculos: ["chave", "k", "leiId"] };
/* mudam só de abrir ou de ler: não fazem parte do que o item é */
const BKC_FORA = new Set(["tocado", "parei", "pareiEm"]);

function bkcOrdenado(x, raso) {
  if (Array.isArray(x)) return x.map((i) => bkcOrdenado(i));
  if (!x || typeof x !== "object") return x;
  const r = {};
  Object.keys(x).sort().forEach((k) => { if (!(raso && BKC_FORA.has(k))) r[k] = bkcOrdenado(x[k]); });
  return r;
}
/* a assinatura de um item: a mesma para o mesmo conteúdo, escrito em qualquer ordem */
function bkcAssina(v) { return bkaHash(typeof v === "string" ? v : JSON.stringify(bkcOrdenado(v, true))); }
/* a última vez que mexeram no item ("" se ele não diz) */
function bkcData(v) {
  if (typeof v === "string") return v;
  if (!v || typeof v !== "object") return "";
  let max = "";
  ["tocado", "t", "q", "em", "quando", "d", "criado"].forEach((k) => {
    const x = v[k], s = typeof x === "number" && x > 1e12 && x < 1e13 ? new Date(x).toISOString() : typeof x === "string" && /^\d{4}-\d\d-\d\d/.test(x) ? x : "";
    if (s > max) max = s;
  });
  return max;
}
/* os itens de uma chave do backup: [id, tipo, assinatura, data] */
function bkcItensDaChave(k, bruto) {
  const L = [], tipo = BKC_TIPO[k] || "outros", s = bruto == null ? "" : String(bruto), vez = new Map(), quem = BKC_QUEM[k];
  let x;
  try { x = JSON.parse(s); } catch (e) { x = undefined; }
  /* o repetido conta de novo (o segundo é outro item), para os totais baterem com os do app */
  const mais = (id, v, data, tp) => { const n = (vez.get(id) || 0) + 1; vez.set(id, n); L.push([k + "|" + id + (n > 1 ? "~" + n : ""), tp || tipo, bkcAssina(v), bkcData(data)]); };
  const linhas = (txt, antes, tp) => String(txt || "").split("\n").forEach((l) => { const c = l.trim(); if (c && c.charAt(0) !== "#" && c.indexOf("::") > 0) mais(antes + c, "1", "", tp); });
  if (k === "eac_texto") linhas(s, "", "bancada");
  else if (k === "eac_editais") (Array.isArray(x) ? x : []).filter(Boolean).forEach((e) => {
    mais("e:" + e.id, { nome: e.nome || "", texto: e.texto || "" }, "", "editais");
    const p = e.progresso || {};
    Object.keys(p).forEach((c) => mais("m:" + e.id + ":" + c, p[c], p[c], "marcados"));
  });
  else if (k === "eac_resumos") Object.keys(bkEhObjeto(x) ? x : {}).forEach((c) => {
    const r = x[c] || {};
    if (String(r.texto || "").trim()) mais("r:" + c, String(r.texto), r, "resumos");
    linhas(Array.isArray(r.cartoes) ? r.cartoes.join("\n") : r.cartoes, "c:" + c + ":", "cartoes");
  });
  else if (x === undefined || typeof x !== "object" || x === null || BKC_INTEIRAS.has(k)) { if (s && s !== "null" && s !== "{}" && s !== "[]") mais("v", x && typeof x === "object" ? x : s); }
  else if (Array.isArray(x)) x.forEach((i) => {
    const o = i && typeof i === "object";
    mais(!o ? bkcAssina(i) : quem ? quem.map((c) => String(i[c] || "")).join("|") : i.id !== undefined ? String(i.id) : bkcAssina(i), i, o ? i : "");
  });
  else Object.keys(x).forEach((c) => mais(c, x[c], x[c]));
  return L;
}
/* todos os itens de um backup: Map(id → { c: tipo, s: assinatura, q: data }). O cache evita reler a chave que não mudou de
 * uma cópia para a outra (as leis são metade do arquivo, e quase nunca mudam) */
function bkcItens(dados, cache) {
  const out = new Map(), d = dados || {}, ch = cache || {};
  const temLista = !!((d.edital || {}).eac_editais);
  Object.keys(d).forEach((g) => Object.keys(d[g] || {}).forEach((k) => {
    /* o edital aberto é a cópia de um da lista; num arquivo antigo, sem lista, ele é o único */
    if (BKC_SOZINHAS.has(k) && !(!temLista && (k === "eac_edital_texto" || k === "eac_edital_progresso"))) return;
    const bruto = d[g][k], ant = ch[k] || (ch[k] = []);
    let v = ant.filter((a) => a.bruto === bruto)[0];
    if (!v) { v = { bruto, itens: bkcItensDaChave(k, bruto) }; ant.unshift(v); ant.length = Math.min(ant.length, 2); }
    v.itens.forEach((i) => out.set(i[0], { c: i[1], s: i[2], q: i[3] }));
  }));
  return out;
}
/* a impressão só do trabalho (sem abrir os itens): "mudou algo que a pessoa fez desde a última cópia?" */
function bkcTrabalho(dados) {
  const d = dados || {}, p = [];
  Object.keys(d).forEach((g) => Object.keys(d[g] || {}).forEach((k) => {
    if (BKC_SOZINHAS.has(k) || d[g][k] == null) return;
    p.push(k + ":" + (k === "eac_editais" ? String(d[g][k]).replace(/"tocado":"[^"]*",?/g, "") : d[g][k]));
  }));
  return bkaHash(p.join("\n"));
}

/* o que A tem e B não (traz), e o contrário (falta): listas de [id, item]. "base", quando se sabe, é a cópia de onde os
 * dois partiram, e diz quem mudou o quê; sem ela, vale a data do item, e o que não tem data conta para os dois lados (menos
 * no que só cresce: uma resposta ou um dia de estudo com um campo a mais é o mesmo estudo) */
function bkcComparar(A, B, base) {
  const traz = [], falta = [];
  A.forEach((a, id) => {
    const b = B.get(id), o = base && base.get(id);
    if (!b) { if (!(o && o.s === a.s)) traz.push([id, a]); return; }
    if (a.s === b.s) return;
    if (o && o.s === b.s) { traz.push([id, a]); return; }
    if (o && o.s === a.s) { falta.push([id, b]); return; }
    if (a.q && b.q && a.q !== b.q) { if (a.q > b.q) traz.push([id, a]); else falta.push([id, b]); return; }
    if (BKC_SO_CRESCE.has(a.c)) return;
    traz.push([id, a]); falta.push([id, b]);
  });
  B.forEach((b, id) => {
    if (A.has(id)) return;
    const o = base && base.get(id);
    if (!(o && o.s === b.s)) falta.push([id, b]);
  });
  return { traz, falta };
}
/* dos itens da lista, os que esta cópia não tinha (com o mesmo conteúdo) */
function bkcNuncaVistos(lista, itens) { return lista.filter((x) => { const h = itens.get(x[0]); return !(h && h.s === x[1].s); }); }
function bkcContar(lista) { const c = {}; lista.forEach((x) => { c[x[1].c] = (c[x[1].c] || 0) + 1; }); return c; }
/* quanto há ao todo, com as mesmas contas das outras telas ("resumos" são os tópicos com material) */
function bkcTotais(dados, itens) {
  const c = bkcContar(Array.from(itens));
  let r = {};
  try { r = JSON.parse(((dados || {}).material || {}).eac_resumos || "{}") || {}; } catch (e) { r = {}; }
  c.resumos = Object.keys(r).length;
  return c;
}
function bkcSoma(c) { return Object.keys(c || {}).reduce((a, k) => a + c[k], 0); }
/* quando a pessoa trabalhou pela última vez, por estes itens ("" se nenhum tem data) */
function bkcUltimoTrabalho(itens) {
  let max = "";
  itens.forEach((i) => { if (i.c !== "outros" && i.c !== "propostas" && i.q > max) max = i.q; });
  return max;
}
/* "34 respostas, 1 resumo e 2 leis"; com muitos tipos, os três que mais pesam e o resto somado */
function bkcFrase(c) {
  const ks = BKC_ORDEM.filter((k) => c && c[k]);
  const ps = ks.slice(0, ks.length > 4 ? 3 : 4).map((k) => estN("bkc_" + k, c[k]));
  if (ks.length > 4) ps.push(estN("bkc_mais", ks.slice(3).reduce((a, k) => a + c[k], 0)));
  return ps.length < 2 ? ps.join("") : ps.slice(0, -1).join(", ") + " " + t("bkc_e") + " " + ps[ps.length - 1];
}
/* a cópia de onde o outro aparelho partiu: a hora de geração do último arquivo que ele restaurou (está no registro que vai
 * dentro do backup) */
function bkcBaseDe(bk) {
  const ev = ((bk && bk.registro) || {}).eventos;
  let quando = "", base = "";
  (Array.isArray(ev) ? ev : []).forEach((r) => {
    if (!r || r.tipo !== "BACKUP" || r.msg !== "restaurado") return;
    const m = /de (\d{4}-\d\d-\d\dT[\d:.]+Z)/.exec(String(r.extra || "")), q = String(r.d || "") + "T" + String(r.h || "");
    if (m && q >= quando) { quando = q; base = m[1]; }
  });
  return base;
}

/* ---------------- a pasta ---------------- */
async function bkaLerCopia(h) {
  const bk = JSON.parse(await bkTextoDoArquivo(await h.getFile()));
  const erro = validarBackup(bk);
  if (erro) throw new Error(erro);
  return bk;
}
/* as cópias deste aparelho na pasta, da mais nova para a mais antiga: [nome, handle] */
async function bkaMinhasCopias() {
  const meu = bkaSlug(bkaAparelho()), L = [];
  for (const [nome, h] of await bkaListar()) { const m = bkaLerNome(nome); if (m && m.aparelho === meu) L.push([m.dia + (m.separado ? "b" : m.encolheu ? "c" : "a"), nome, h]); }
  return L.sort((a, b) => (a[0] < b[0] ? 1 : -1)).map((x) => [x[1], x[2]]);
}
/* O OUTRO APARELHO TEM ALGO QUE NUNCA PASSOU POR AQUI? Compara com o app; sobrando diferença, confere com as cópias deste
 * aparelho, da mais nova para a mais antiga, até não sobrar nada (o caso comum acaba na primeira conta) */
const BKC_MAX_COPIAS = 6;
async function bkaAvaliarOutro(m) {
  const cache = {}, O = await bkaLerCopia(m.handle);
  const io = bkcItens(O.dados, cache), ic = bkcItens(montarBackup().dados, cache), base = bkcBaseDe(O);
  let dif = bkcComparar(io, ic), novos = dif.traz, lidas = 0;
  const minhas = novos.length || dif.falta.length ? (await bkaMinhasCopias()).slice(0, BKC_MAX_COPIAS) : [];
  for (const [nome, h] of minhas) {
    if (!novos.length && !base) break;
    let c;
    try { c = await bkaLerCopia(h); } catch (e) { continue; }
    lidas++;
    const ih = bkcItens(c.dados, cache);
    if (base && c.gerado === base) { dif = bkcComparar(io, ic, ih); const ids = new Set(dif.traz.map((x) => x[0])); novos = novos.filter((x) => ids.has(x[0])); }
    novos = bkcNuncaVistos(novos, ih);
    /* a primeira cópia depois desta versão ainda não sabe a impressão do trabalho: aproveita que o arquivo está aberto */
    const est = bkaEstado();
    if (est.ultimo && est.ultimo.nome === nome && !est.ultimo.trab) { est.ultimo.trab = bkcTrabalho(c.dados); bkaEstadoGravar(est); }
    if (!novos.length) break;
  }
  return { n: novos.length, novos: bkcContar(novos), falta: bkcContar(dif.falta), nFalta: dif.falta.length, lidas };
}

/* =====================================================================
 * COMPARAR VÁRIOS E ESCOLHER
 *
 * O PEDIDO (25/12/2026): "no momento de restaurar, permita comparar vários backups, de qual tem mais conteúdo; a ordem deve
 * priorizar aquele que acrescenta mais".
 *  · no painel, uma frase responde "qual está mais avançado?" (o app contra a última cópia de cada aparelho);
 *  · "Restaurar" abre a janela com TODOS: os da pasta e os que a pessoa escolher à mão. Cada um diz o que acrescenta, o que
 *    não tem e quanto tem ao todo; o que mais acrescenta vem primeiro, e os iguais ficam juntos numa linha.
 *
 * Um arquivo: { nome, h: { getFile }, quando, aparelho, meu, separado }. Uma linha: os arquivos iguais entre si e o veredito.
 * ===================================================================== */
const BKW_MAX = 40;
let bkaAv = null, bkaAvVez = 0;      /* o cartão do painel: { lendo } ou { linhas, total } ou { erro } */
let bkw = null, bkwVez = 0, bkwMais = [];      /* a janela, e os arquivos escolhidos à mão */

function bkcArquivo(nome, h, quando) {
  const m = bkaLerNome(nome);
  return { nome, h, quando, aparelho: m ? m.aparelho : "", meu: !m || m.aparelho === bkaSlug(bkaAparelho()), separado: !!(m && m.separado) };
}
function bkcQuem(a) { return a.aparelho ? (/^(celular|tablet)/.test(a.aparelho) ? "📱 " : "💻 ") + a.aparelho + (a.meu ? " " + t("bk_conf_or_este") : "") : "💾 " + t("bkw_manual"); }
/* os backups da pasta, do mais novo para o mais antigo ([] sem pasta ligada) */
async function bkcDaPasta() {
  if (!bkaPodeAutomatico() || !bkaEstado().ligado || !bkaPasta || bkaPermissao !== "granted") return [];
  const L = [];
  for (const [nome, h] of await bkaListar()) {
    if (!bkaLerNome(nome) && !/^easyankicards.*\.json(\.gz)?$/i.test(nome)) continue;
    L.push(bkcArquivo(nome, h, (await h.getFile()).lastModified));
  }
  return L.sort((a, b) => b.quando - a.quando);
}
/* esta cópia é deste aparelho e de um momento que um restauro desfez? Então o que falta no app se PERDEU ali, e não foi a
 * pessoa que tirou */
function bkcDesfeitaPeloRestauro(quando) {
  const r = typeof bkRestauroLer === "function" ? bkRestauroLer() : null;
  return !!(r && r.ok && r.gerado && quando > Date.parse(r.gerado) + 60000 && quando <= Date.parse(r.quando));
}
/* o veredito de uma cópia contra o app: o que ela acrescenta (novos), o que não tem (falta) e o que já saiu do app (saiu).
 * "vistos": as outras cópias deste aparelho, isto é, o que já passou por aqui */
function bkcJulgar(itens, app, meu, quando, vistos) {
  const dif = bkcComparar(itens, app), perdida = meu && bkcDesfeitaPeloRestauro(quando);
  let novos = meu && !perdida ? dif.traz.filter((x) => BKC_SO_CRESCE.has(x[1].c) && !app.has(x[0])) : dif.traz;
  if (!meu) (vistos || []).forEach((h) => { novos = bkcNuncaVistos(novos, h); });
  const ids = new Set(novos.map((x) => x[0]));
  /* explica por que uma cópia antiga pode ter MAIS cartões que o app */
  const saiu = dif.traz.filter((x) => !ids.has(x[0]) && !app.has(x[0]) && ["outros", "propostas", "bancada"].indexOf(x[1].c) < 0);
  return { n: novos.length, novos: bkcContar(novos), nFalta: dif.falta.length, falta: bkcContar(dif.falta), nSaiu: saiu.length, saiu: bkcContar(saiu), igual: !dif.traz.length && !dif.falta.length };
}
/* lê e julga os arquivos, um de cada vez ("andou" conta onde está; devolvendo false, para). O que mais acrescenta vem
 * primeiro; depois os iguais ao app; depois os que têm menos, do mais completo para o menos */
async function bkcJulgarArquivos(arqs, andou) {
  await bkEsperarDados();
  const cache = {}, dados = montarBackup().dados, app = bkcItens(dados, cache), trab = bkcTrabalho(dados), grupos = [], linhas = [];
  for (let i = 0; i < arqs.length; i++) {
    if (andou && andou(i + 1, arqs.length) === false) return null;
    const a = arqs[i];
    try {
      const bk = await bkaLerCopia(a.h), tb = bkcTrabalho(bk.dados), g = grupos.filter((x) => x.trab === tb)[0];
      /* um arquivo baixado tem a data do download; quem sabe a hora dele é o próprio backup */
      if (!a.aparelho && Date.parse(bk.gerado || "")) a.quando = Date.parse(bk.gerado);
      if (g) { g.arqs.push(a); g.meu = g.meu || a.meu; } else { const itens = bkcItens(bk.dados, cache); grupos.push({ trab: tb, arqs: [a], meu: a.meu, itens, tot: bkcTotais(bk.dados, itens) }); }
    } catch (e) { linhas.push({ arqs: [a], n: 0, erro: String((e && e.message) || e) }); }
  }
  const vistos = grupos.filter((g) => g.meu).map((g) => g.itens);
  grupos.forEach((g) => {
    g.arqs.sort((a, b) => b.quando - a.quando);
    const j = g.trab === trab ? { igual: true, n: 0, nFalta: 0, nSaiu: 0 } : bkcJulgar(g.itens, app, g.meu, g.arqs[0].quando, vistos);
    linhas.push(Object.assign({ arqs: g.arqs, meu: g.meu, tot: g.tot }, j));
  });
  const peso = (l) => (l.erro ? 3 : l.n ? 0 : l.igual ? 1 : 2);
  linhas.sort((a, b) => peso(a) - peso(b) || b.n - a.n || (a.nFalta || 0) - (b.nFalta || 0) || b.arqs[0].quando - a.arqs[0].quando);
  return { linhas, app: bkcTotais(dados, app) };
}
function bkcQuando(ms) { return bkQuandoCurto(new Date(ms).toISOString()); }
/* a resposta numa frase: { txt, cls: "ok" | "outro" | "dois", linha } */
function bkcResposta(linhas) {
  const l = (linhas || []).filter((x) => x.n)[0];
  if (!l) return { txt: t("bka_av_r_app"), cls: "ok", linha: null };
  const p = { a: l.arqs[0].aparelho || l.arqs[0].nome, q: bkcQuando(l.arqs[0].quando), l: bkcFrase(l.novos), m: bkcFrase(l.falta) };
  return l.nFalta ? { txt: t("bka_av_r_dois", p), cls: "dois", linha: l } : { txt: t("bka_av_r_outro", p), cls: "outro", linha: l };
}
async function bkcVer(a) { const f = await a.h.getFile(); return bkLerArquivo({ name: a.nome, arrayBuffer: () => f.arrayBuffer(), text: () => f.text() }); }

/* ---- no painel: a frase, e o botão que ela pede ---- */
async function bkaAvComparar() {
  const vez = ++bkaAvVez, guarda = (x) => { if (vez === bkaAvVez) { bkaAv = x; bkaAvPintar(); } };
  try {
    const todos = await bkcDaPasta(), vi = new Set();
    if (!todos.length) { guarda(null); return null; }
    guarda({ lendo: true, total: todos.length });
    const r = await bkcJulgarArquivos(todos.filter((a) => a.aparelho && !vi.has(a.aparelho) && vi.add(a.aparelho)));
    /* aqui só uma cópia deste aparelho foi aberta: quem parece acrescentar algo é conferido com as outras */
    for (const l of r.linhas) if (l.n && !l.meu) Object.assign(l, await bkaAvaliarOutro({ handle: l.arqs[0].h }));
    guarda({ linhas: r.linhas, total: todos.length });
    return r.linhas;
  } catch (e) {
    guarda({ erro: String((e && e.message) || e), linhas: [], total: 0 });
    try { reg("BACKUP", "não deu para comparar os backups", String((e && e.message) || e)); } catch (x) {}
    return null;
  }
}
function bkcEl(tag, cls, txt, onde) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; if (onde) onde.append(e); return e; }
function bkaAvPintar() {
  const cx = $("bkaAvancado");
  if (!cx) return;
  cx.hidden = !bkaAv;
  cx.innerHTML = "";
  if (!bkaAv) return;
  bkcEl("b", "", t("bka_av_tit"), cx);
  const resp = bkcEl("p", "bkc-resp", "", cx);
  resp.setAttribute("role", "status");
  if (bkaAv.lendo) { resp.textContent = t("bka_av_lendo"); return; }
  if (bkaAv.erro) { resp.textContent = t("bka_av_erro", { e: bkaAv.erro }); return; }
  const r = bkcResposta(bkaAv.linhas);
  resp.textContent = r.txt;
  resp.className = "bkc-resp bkc-" + r.cls;
  const est = bkaEstado(), bs = bkcEl("div", "btn-linha", undefined, cx);
  const bt = (id, txt, cls, fn, sub) => { const b = bkcEl("button", cls + " bk-bt", undefined, bs); b.type = "button"; b.id = id; bkBotaoRotulo(b, txt, sub); b.onclick = fn; };
  if (r.linha) {
    if (r.cls === "dois" && est.separado) cx.insertBefore(bkcEl("p", "nota bka-travado", t("bka_travado", { n: est.separado.nome })), bs);
    bt("btnBkaVerMaisNovo", t("bka_av_trazer"), "btn btn-azul", () => bkcVer(r.linha.arqs[0]), t("bka_av_trazer_sub"));
    if (bkaMaisNovo) bt("btnBkaManterDeste", t("bka_manter_deste"), "btn btn-cinza", () => bkaManterDesteAparelho(), t("bka_manter_deste_sub"));
  }
  bt("btnBkaAvTodos", t("bka_av_todos", { n: bkaAv.total }), "btn btn-cinza", () => bkwAbrir(), t("bka_av_todos_sub"));
}

/* ---- a janela "Qual backup restaurar?" ---- */
async function bkwAbrir() {
  bkwMais = [];
  bkw = { lendo: [0, 0], linhas: [] };
  bkwPintar();
  abrirModal("dlgBkComparar");
  return bkwComparar();
}
function bkwFechar() { bkwVez++; if ($("dlgBkComparar").open) $("dlgBkComparar").close(); }
async function bkwComparar() {
  const vez = ++bkwVez, guarda = (x) => { if (vez !== bkwVez) return false; bkw = x; bkwPintar(); return true; };
  try {
    const vi = new Set(), arqs = bkwMais.concat(await bkcDaPasta()).filter((a) => !vi.has(a.nome) && vi.add(a.nome));
    const r = await bkcJulgarArquivos(arqs.slice(0, BKW_MAX), (i, n) => guarda({ lendo: [i, n], linhas: [] }));
    if (!r || !guarda({ linhas: r.linhas, app: r.app, total: arqs.length })) return null;
    const top = r.linhas.filter((l) => l.n)[0];
    try { reg("BACKUP", "backups comparados", Math.min(arqs.length, BKW_MAX) + " de " + arqs.length + " · " + (top ? top.arqs[0].nome + " acrescenta " + top.n + " item(ns)" : "nenhum acrescenta nada")); } catch (e) {}
    return r.linhas;
  } catch (e) {
    guarda({ linhas: [], erro: String((e && e.message) || e) });
    try { reg("BACKUP", "não deu para comparar os backups", String((e && e.message) || e)); } catch (x) {}
    return null;
  }
}
/* os arquivos escolhidos à mão: um só vai direto para a conferência; vários (ou com a janela aberta) entram na comparação */
async function bkwEscolhidos(lista) {
  const fs = Array.from(lista || []).filter(Boolean);
  if (!fs.length) return null;
  const aberta = $("dlgBkComparar").open;
  if (fs.length === 1 && !aberta) return bkLerArquivo(fs[0]);
  bkwMais = fs.map((f) => bkcArquivo(f.name, { getFile: async () => f }, f.lastModified || Date.now())).concat(bkwMais);
  if (!aberta) abrirModal("dlgBkComparar");
  return bkwComparar();
}
/* "Restaurar": com a pasta ligada, a janela com todos; sem ela, a escolha de arquivos (um ou vários) */
function bkRestaurarPedido() {
  if (bkaPodeAutomatico() && bkaEstado().ligado && bkaPasta && bkaPermissao === "granted") return bkwAbrir();
  return bkAbrirArquivo();
}
function bkwPintar() {
  const ol = $("bkwLista"), resp = $("bkwResp");
  if (!ol || !bkw) return;
  ol.innerHTML = "";
  resp.className = "bkc-resp";
  if (bkw.lendo) { resp.textContent = bkw.lendo[1] ? t("bkw_lendo", { i: bkw.lendo[0], n: bkw.lendo[1] }) : t("bka_av_lendo"); return; }
  if (bkw.erro) { resp.textContent = t("bka_av_erro", { e: bkw.erro }); return; }
  if (!bkw.linhas.length) { resp.textContent = t("bkw_vazio"); return; }
  const r = bkcResposta(bkw.linhas);
  resp.textContent = r.linha ? r.txt : t("bkw_r_nenhum");
  resp.className = "bkc-resp bkc-" + r.cls;
  /* quanto há ao todo, para comparar de relance: os tipos que o app ou algum backup tem */
  const total = (c) => ["cartoes", "respostas", "resumos", "questoes", "marcados", "leis", "juris"].filter((k) => c && c[k]).map((k) => estN("bkc_" + k, c[k])).join(" · ");
  const item = (nome, quando, selo, cls, dets, tot, ver, azul) => {
    const li = bkcEl("li", "bkw-li bkw-" + cls, undefined, ol), cab = bkcEl("div", "bkw-cab", undefined, li);
    bkcEl("b", "bkw-nome", nome, cab);
    if (quando) bkcEl("span", "bkw-q", quando, cab);
    bkcEl("span", "bkw-selo", selo, cab);
    dets.forEach((d) => bkcEl("p", "bkw-d" + (d[0] ? " bkw-d-" + d[0] : ""), d[1], li));
    if (tot) bkcEl("p", "bkw-tot", tot, li);
    if (ver) { const b = bkcEl("button", azul ? "btn btn-azul" : "btn-min", t("bkw_ver"), li); b.type = "button"; b.setAttribute("aria-label", t("bkw_ver_de", { a: nome, q: quando })); b.onclick = ver; }
  };
  item("💻 " + t("bkw_app"), "", t("bkw_s_app"), "app", [], total(bkw.app));
  bkw.linhas.forEach((l) => {
    /* os iguais entre si num quadro só: "4 cópias iguais entre si", e embaixo de quem e de quando é cada uma */
    const quem = {};
    l.arqs.forEach((a) => { const k = bkcQuem(a); (quem[k] = quem[k] || []).push(bkcQuando(a.quando)); });
    const ks = Object.keys(quem), datas = (k) => quem[k].slice(0, 4).join("; ") + (quem[k].length > 4 ? " …" : "");
    const junto = l.arqs.length > 1, nome = junto ? estN("bkw_iguais", l.arqs.length) : ks[0], quando = junto ? "" : datas(ks[0]);
    if (l.erro) { item(nome, quando, t("bkw_s_erro"), "erro", [["", t("bkw_ilegivel")]], ""); return; }
    const det = junto ? ks.map((k) => ["", k + ": " + datas(k)]) : [];
    if (l.n) det.push(["mais", "▲ " + t("bkw_mais", { l: bkcFrase(l.novos) })]);
    if (l.nFalta) det.push(["menos", "▼ " + t("bkw_menos", { l: bkcFrase(l.falta) })]);
    if (l.nSaiu) det.push(["", t("bkw_saiu", { l: bkcFrase(l.saiu) })]);
    if (l.igual) det.push(["", t("bkw_igual")]);
    item(nome, quando, t(l.igual ? "bkw_s_igual" : l.n ? "bkw_s_mais" : "bkw_s_menos"), l.igual ? "igual" : l.n ? "mais" : "menos", det, l.igual ? "" : total(l.tot), l.igual ? null : () => bkcVer(l.arqs[0]), l === r.linha);
  });
}
function bkwIniciar() {
  const liga = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  liga("btnBkwX", bkwFechar);
  liga("btnBkwFechar", bkwFechar);
  liga("btnBkwArquivos", () => bkAbrirArquivo());
}
