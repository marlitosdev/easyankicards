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
 *  4. Nada é restaurado sozinho. Daqui saem respostas e botões; a troca passa pela conferência de sempre (backup-ui.js), e a
 *     junção dos dois lados (19.335.0), pela dela (backup-juntar.js).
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
const BKC_ORDEM = ["edital", "respostas", "diario", "marcados", "resumos", "cartoes", "questoes", "leis", "juris", "decisoes", "discursivas", "editais", "bancada", "propostas", "outros"];
const BKC_SO_CRESCE = new Set(["respostas", "diario"]);
/* valem como uma coisa só, e não campo a campo */
const BKC_INTEIRAS = new Set(["eac_qs_sessao", "eac_meta_ramos", "eac_ag_modo", "eac_ag_meta_min", "eac_agentes", "eac_ed_conferencia", "eac_estudo_grade"]);
/* o que a pessoa escondeu da agenda é uma escolha: vale a lista inteira, em qualquer ordem, e "nada escondido" também é uma. Somar a de dois
 * aparelhos esconderia quase tudo (visto com os backups de verdade: a agenda ficou vazia) */
const BKC_ESCOLHAS = new Set(["eac_ag_editais_ocultos", "eac_agenda_disc_ocultas"]);
/* as listas sem código: os campos que dizem qual item é. Sem isto, um registro de estudo editado viraria "um a mais e um a
 * menos" (visto nos backups de verdade: um registro de 12/12 ganhou a fase do edital dias depois) */
const BKC_QUEM = { eac_edital_diario: ["d", "c", "a", "m", "p", "hu", "q", "f"], eac_vinculos: ["a", "b", "editalB"], eac_cit_vinculos: ["chave", "k", "leiId"] };
/* mapas de dois andares: o item é o de dentro (a seção lida de um resumo, e não o resumo inteiro) */
const BKC_ANDARES = new Set(["eac_mat_lidas", "eac_mm_treino", "eac_disc_treino", "eac_ds_etapas", "eac_led_dispensadas"]);
/* mudam só de abrir ou de ler: não fazem parte do que o item é */
const BKC_FORA = new Set(["tocado", "parei", "pareiEm", "pareiIndice", "aberto"]);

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
  if (typeof v === "string") return /^\d{4}-\d\d-\d\d/.test(v) ? v : "";
  if (!v || typeof v !== "object") return "";
  let max = "";
  ["tocado", "t", "q", "em", "quando", "d", "criado", "salvo"].forEach((k) => {
    const x = v[k], s = typeof x === "number" && x > 1e12 && x < 1e13 ? new Date(x).toISOString() : typeof x === "string" && /^\d{4}-\d\d-\d\d/.test(x) ? x : "";
    if (s > max) max = s;
  });
  return max;
}
/* o cartão de exemplo que o app põe na bancada vazia não é de ninguém */
let bkcExemplos = null;
function bkcEhExemplo(l) {
  if (!bkcExemplos) { bkcExemplos = new Set(); Object.keys(UI).forEach((g) => String(UI[g].example || "").split("\n").forEach((x) => bkcExemplos.add(x.trim()))); }
  return bkcExemplos.has(l);
}
/* um texto de cartões, em blocos: { l: a linha do cartão, b: as linhas dele, ds: onde cada uma está }. O título ("@"), o "saiba
 * mais" ("+", "*") e as continuações andam com o cartão, pela mesma regra do leitor (agruparLinhas, parser.js) */
function bkcBlocos(txt) {
  const L = String(txt || "").split("\n"), out = [];
  const meta = (s) => /^[@+]/.test(s) || /^\*\s+\S/.test(s), cartao = (s) => !!s && s.charAt(0) !== "#" && !meta(s) && s.indexOf("::") > 0;
  let atual = null, acima = [], mais = false;
  const por = (c, i) => { c.b.push(L[i].trim()); c.ds.push(i); };
  for (let i = 0; i < L.length; i++) {
    const s = L[i].trim();
    if (!s) { atual = null; mais = false; continue; }
    if (s.charAt(0) === "#") continue;
    const ult = out[out.length - 1];
    if (mais && ult && ehContinuacaoDeMais(s)) { por(ult, i); continue; }
    mais = false;
    if (s.charAt(0) === "@") {
      let j = i + 1;
      while (j < L.length && L[j].trim().charAt(0) === "#") j++;
      if (atual && !cartao((L[j] || "").trim())) por(atual, i); else { acima.push(i); atual = null; }
    } else if (meta(s)) { if (ult) { por(ult, i); mais = true; } else acima.push(i); }
    else if (cartao(s)) {
      atual = { l: s, b: [], ds: [] };
      acima.forEach((j) => por(atual, j));
      acima = [];
      por(atual, i);
      out.push(atual);
    } else atual = null;
  }
  return out;
}
/* percorre uma chave do backup item por item: visita(id, tipo, valor, data, onde). "onde" é o caminho do item dentro da chave,
 * para a junção (backup-juntar.js) saber buscá-lo e pô-lo no lugar: { i } numa lista; { c } num mapa; { c, i } na lista dentro do
 * mapa; { c, s } no mapa de dois andares; { i } e { i, m } no edital e na marca; { c } e { c, l } no resumo e no cartão de um
 * tópico; { l } na bancada; {} no que vale inteiro. Devolve a chave já aberta. */
function bkcPercorrer(k, bruto, visita) {
  const tipo = BKC_TIPO[k] || "outros", s = bruto == null ? "" : String(bruto), vez = new Map(), quem = BKC_QUEM[k];
  let x;
  try { x = JSON.parse(s); } catch (e) { x = undefined; }
  /* o repetido conta de novo (o segundo é outro item), para os totais baterem com os do app */
  const mais = (id, v, data, onde, tp) => { const n = (vez.get(id) || 0) + 1; vez.set(id, n); visita(k + "|" + id + (n > 1 ? "~" + n : ""), tp || tipo, v, data, onde); };
  /* o cartão é a linha dele; o título e o "saiba mais" entram na assinatura (mudou só a explicação, mudou o cartão) */
  const cartoes = (txt, antes, data, onde, tp) => bkcBlocos(txt).forEach((c) => { if (!(tp === "bancada" && bkcEhExemplo(c.l))) mais(antes + c.l, c.b.length > 1 ? c.b.join("\n") : "1", data, Object.assign({ l: c.l }, onde), tp); });
  const deLista = (L, onde, antes) => L.forEach((i, n) => {
    const o = i && typeof i === "object";
    mais(antes + (!o ? bkcAssina(i) : quem ? quem.map((c) => (i[c] && typeof i[c] === "object" ? JSON.stringify(i[c]) : String(i[c] == null ? "" : i[c]))).join("|") : i.id !== undefined ? String(i.id) : bkcAssina(i)), i, o ? i : "", Object.assign({ i: n }, onde));
  });
  if (k === "eac_texto") cartoes(s, "", "", {}, "bancada");
  else if (k === "eac_editais") (Array.isArray(x) ? x : []).forEach((e, i) => {
    if (!e) return;
    mais("e:" + e.id, { nome: e.nome || "", texto: e.texto || "" }, e.planoEm || "", { i }, "editais");
    const p = e.progresso || {};
    Object.keys(p).forEach((m) => mais("m:" + e.id + ":" + m, p[m], p[m], { i, m }, "marcados"));
  });
  else if (k === "eac_resumos") Object.keys(bkEhObjeto(x) ? x : {}).forEach((c) => {
    const r = x[c] || {};
    if (String(r.texto || "").trim()) mais("r:" + c, String(r.texto), r, { c }, "resumos");
    cartoes(Array.isArray(r.cartoes) ? r.cartoes.join("\n") : r.cartoes, "c:" + c + ":", r, { c }, "cartoes");
  });
  else if (BKC_ESCOLHAS.has(k)) { if (Array.isArray(x)) mais("v", x.slice().sort(), "", {}); }
  else if (x === undefined || typeof x !== "object" || x === null || BKC_INTEIRAS.has(k)) { if (s && s !== "null" && s !== "{}" && s !== "[]") mais("v", x && typeof x === "object" ? x : s, "", {}); }
  else if (Array.isArray(x)) deLista(x, {}, "");
  else Object.keys(x).forEach((c) => {
    const v = x[c];
    if (Array.isArray(v) && v.length && v.every((i) => i && typeof i === "object" && i.id !== undefined)) deLista(v, { c }, c + "/");
    else if (BKC_ANDARES.has(k) && bkEhObjeto(v)) Object.keys(v).forEach((q) => mais(c + "/" + q, v[q], v[q], { c, s: q }));
    else if (v !== null && v !== "" && !(typeof v === "object" && !Object.keys(v).length)) mais(c, v, v, { c });
  });
  return x;
}
/* os itens de uma chave do backup: [id, tipo, assinatura, data] */
function bkcItensDaChave(k, bruto) {
  const L = [];
  bkcPercorrer(k, bruto, (id, tp, v, data) => L.push([id, tp, bkcAssina(v), bkcData(data)]));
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
 * no que só cresce: uma resposta ou um dia de estudo com um campo a mais é o mesmo estudo).
 * "ambos" são os que existem dos dois lados, diferentes, sem que se saiba de um lado só que mudou: ao juntar, até o mais
 * antigo pode ter algo que falta no outro (uma resposta a mais na mesma questão) */
function bkcComparar(A, B, base) {
  /* a lista de escolhas vazia (BKC_ESCOLHAS) e a que nunca foi feita são a mesma coisa */
  const traz = [], falta = [], ambos = [], nada = bkcAssina([]);
  A.forEach((a, id) => {
    const b = B.get(id), o = base && base.get(id);
    if (!b) { if (!(o && o.s === a.s) && a.s !== nada) traz.push([id, a, 1]); return; }
    if (a.s === b.s) return;
    if (o && o.s === b.s) { traz.push([id, a]); return; }
    if (o && o.s === a.s) { falta.push([id, b]); return; }
    ambos.push([id, a]);
    if (a.q && b.q && a.q !== b.q) { if (a.q > b.q) traz.push([id, a]); else falta.push([id, b]); return; }
    if (BKC_SO_CRESCE.has(a.c)) return;
    traz.push([id, a]); falta.push([id, b]);
  });
  B.forEach((b, id) => {
    if (A.has(id)) return;
    const o = base && base.get(id);
    if (!(o && o.s === b.s) && b.s !== nada) falta.push([id, b, 1]);
  });
  return { traz, falta, ambos };
}
/* o que pode entrar ao juntar: a novidade e o que mudou dos dois lados, menos a versão que a pessoa já recusou */
function bkcCandidatos(dif, fora) {
  const tem = new Set(dif.traz.map((x) => x[0]));
  return dif.traz.concat(dif.ambos.filter((x) => !tem.has(x[0]))).filter((x) => (fora || {})[x[0]] !== x[1].s);
}
/* AS MARCAS DO LÁPIS só vão no backup com a opção ligada, e a opção é de cada aparelho. Se o outro as traz e aqui ela está desligada, as
 * daqui entram na conta do mesmo jeito: senão pareceriam não existir, e a junção as trocaria pelas de lá */
function bkcTemLapis(dados) { return ((dados || {}).material || {}).eac_tinta != null; }
function bkcComLapis(dados, deles) {
  const s = bkcTemLapis(deles) && !bkcTemLapis(dados) ? bkLerTintaToda() : null;
  return s ? Object.assign({}, dados, { material: Object.assign({}, dados.material, { eac_tinta: s }) }) : dados;
}
/* o que falta no outro, menos a versão daqui que ele já viu e não quis ("descartados" do arquivo O) e as marcas do lápis que não viajam
 * (a opção desligada num dos dois) */
function bkcFaltaMesmo(lista, O) {
  const viu = O.descartados || {}, lapis = bkcTemLapis(O.dados) && tnBackupLigado();
  return lista.filter((x) => viu[x[0]] !== x[1].s && (lapis || x[0].indexOf("eac_tinta|") !== 0));
}
/* dos itens da lista, os que esta cópia não tinha (com o mesmo conteúdo) */
function bkcNuncaVistos(lista, itens) { return lista.filter((x) => { const h = itens.get(x[0]); return !(h && h.s === x[1].s); }); }
/* o edital que o outro lado não tem é "1 edital"; o que está nos dois e mudou é "mudança em 1 edital" */
function bkcNaConta(c, inteiro) { return c === "editais" && inteiro ? "edital" : c; }
function bkcContar(lista) { const c = {}; lista.forEach((x) => { const k = bkcNaConta(x[1].c, x[2]); c[k] = (c[k] || 0) + 1; }); return c; }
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
/* =====================================================================
 * DE ONDE CADA LADO VEIO (19.335.0)
 *
 * Um arquivo antigo do outro aparelho tem versões que ele mesmo já trocou: não são novidade. E uma junção desfeita não aconteceu: o que
 * ela trouxe volta a ser novidade. Quem sabe disso vai no estado e em cada backup (bkjMarcar):
 *  · linhagem: os arquivos de onde este estado veio, do último para trás [{ de, nome, aparelho, quando, desde }]. "de" é a hora em que o
 *    arquivo foi gerado; "desde", desde quando a história daquele aparelho corria sem um restauro no meio. Restaurar troca a linhagem pela
 *    do arquivo, e assim o desfazer a leva junto;
 *  · desfeitos: o que cada restauro daqui desfez [{ de, ate }]: a cópia gerada depois de "de" e até "ate" não é passado deste estado;
 *  · vieram (só no estado): o que já tinha vindo para cá antes do último restauro, e ele não desfez.
 * Antes da 19.335.0 só havia o registro ("70 chaves, de 2026-…Z"), que não volta atrás: de lá, a origem é o último restauro.
 * ===================================================================== */
function bkcRestaurosDoRegistro(bk) {
  const ev = ((bk && bk.registro) || {}).eventos, L = [];
  (Array.isArray(ev) ? ev : []).forEach((r) => {
    const m = r && r.tipo === "BACKUP" && r.msg === "restaurado" && /chaves, de (\d{4}-\d\d-\d\dT[\d:.]+Z)(?: · (\S+))?/.exec(String(r.extra || ""));
    if (m) L.push({ de: m[1], nome: m[2] || "", aparelho: (bkaLerNome(m[2] || "") || {}).aparelho || "", quando: String(r.d || "") + "T" + String(r.h || "") + "Z" });
  });
  return L;
}
function bkcUltimoRestauro(bk) { return bkcRestaurosDoRegistro(bk).reduce((u, x) => (!u || x.quando >= u.quando ? x : u), null); }
function bkcPartiuDe(bk) {
  const L = Array.isArray((bk || {}).linhagem) ? bk.linhagem.filter((x) => x && x.de) : [], u = L.length ? null : bkcUltimoRestauro(bk);
  return u ? [u] : L.map((x) => Object.assign({}, x, { de: String(x.de), nome: String(x.nome || ""), aparelho: String(x.aparelho || (bkaLerNome(x.nome) || {}).aparelho || "") }));
}
function bkcDesfeitos(bk) {
  const L = (bk || {}).desfeitos, u = Array.isArray(L) && L.length ? null : bkcUltimoRestauro(bk);
  return u ? [{ de: u.de, ate: u.quando }] : Array.isArray(L) ? L : [];
}
/* desde quando a história de quem gerou o arquivo corre sem um restauro no meio ("" = desde sempre) */
function bkcDesde(bk) { return (bkcDesfeitos(bk)[0] || {}).ate || ""; }
/* este app: de quais arquivos veio, o que os restauros daqui desfizeram (sem nada anotado, o último de que a tela se lembra) */
function bkcEu() {
  const e = bkaEstado(), bk = { linhagem: e.linhagem, desfeitos: e.desfeitos, registro: { eventos: typeof registro !== "undefined" ? registro : [] } };
  if (bkcDesfeitos(bk).length) return bk;
  const r = typeof bkRestauroLer === "function" ? bkRestauroLer() : null;
  if (r && r.ok && !r.juntou && r.gerado) bk.desfeitos = [{ de: r.gerado, ate: r.quando }];
  return bk;
}
/* esta cópia daqui é de um momento que um restauro desfez? Então o que só ela tem se PERDEU ali, e não foi a pessoa que tirou */
function bkcDesfeita(gerado) { return !!gerado && bkcNoDesfeito(bkcDesfeitos(bkcEu()), gerado); }
function bkcNoDesfeito(L, quando) { return L.some((x) => quando > x.de && quando <= x.ate); }
/* os arquivos que já passaram por aqui, menos os que vieram e um restauro desfez */
function bkcPassaram() {
  const eu = bkcEu(), J = bkcDesfeitos(eu);
  return bkcPartiuDe(eu).concat(bkaEstado().vieram || [], bkcRestaurosDoRegistro(eu).filter((x) => !bkcNoDesfeito(J, x.quando)));
}
/* o arquivo é um passo antigo do que já passou por aqui: ele mesmo já foi restaurado ou juntado, ou um mais novo do mesmo aparelho foi,
 * sem um restauro lá entre os dois. "vieram": bkcPassaram(); "sabe": o arquivo de uma origem que não diz de quem é ({ aparelho, desde }) */
function bkcJaVeio(vieram, aparelho, gerado, sabe) {
  return !!gerado && vieram.some((p) => {
    if (p.de === gerado) return true;
    const x = p.desde == null && sabe ? sabe(p) || p : p;
    return p.de > gerado && !!aparelho && x.aparelho === aparelho && x.desde != null && x.desde <= gerado;
  });
}

/* ---------------- a pasta ---------------- */
async function bkaLerCopia(h) {
  const bk = JSON.parse(await bkTextoDoArquivo(await h.getFile()));
  const erro = validarBackup(bk);
  if (erro) throw new Error(erro);
  return bkjApelidar(bk);
}
/* as cópias de um aparelho na pasta, da mais nova para a mais antiga: [{ nome, h, quando }] ([] sem pasta ligada) */
async function bkaCopiasDe(aparelho) {
  if (!bkaPasta || bkaPermissao !== "granted" || !aparelho) return [];
  const L = [];
  for (const [nome, h] of await bkaListar()) { const m = bkaLerNome(nome); if (m && m.aparelho === aparelho && !m.encolheu) L.push({ nome, h, quando: bknQuando(nome, (await h.getFile()).lastModified) }); }
  return L.sort((a, b) => b.quando - a.quando);
}
function bkaMinhasCopias() { return bkaCopiasDe(bkaSlug(bkaAparelho())); }
/* A CÓPIA DE ONDE OS DOIS PARTIRAM: uma daqui que o outro restaurou ou juntou, ou uma dele que eu já juntei; das duas, a mais nova.
 * Se o arquivo ainda está na pasta, é ele; se já foi regravado no mesmo dia, serve o último antes dele, da mesma história: o que mudou
 * entre os dois os dois lados já têm, e o resto fica igual. Nunca uma cópia mais nova que o arquivo: contra ela, a versão antiga dele
 * passaria por mudança. null = não se sabe */
async function bkcBase(O, nome, minhas, dele, delas, eu, ler) {
  const acha = async (veio, copias, dono, vale) => {
    for (const p of veio) {
      const g = Date.parse(p.de);
      if (!g || (O.gerado && p.de > O.gerado)) continue;
      const perto = copias.filter((c) => Math.abs(c.quando - g) < 180000)[0], bk = perto ? await ler(perto) : null;
      if (bk && bk.gerado === p.de && vale(bk)) return bk;
      if (p.aparelho !== dono || p.desde == null) continue;
      for (const c of copias.filter((x) => x.quando <= g + 120000)) {
        const x = await ler(c);
        if (!x || x.gerado > p.de || !vale(x)) continue;
        if (x.gerado >= p.desde) return x;
        break;
      }
    }
    return null;
  };
  const a = await acha(bkcPartiuDe(O), minhas, bkaSlug(bkaAparelho()), (x) => !bkcDesfeita(x.gerado));
  const b = eu.length && dele ? await acha(eu, delas.filter((c) => c.nome !== nome), dele, () => true) : null;
  return a && b ? (String(a.gerado) > String(b.gerado) ? a : b) : a || b;
}
/* O OUTRO APARELHO TEM ALGO QUE NUNCA PASSOU POR AQUI? Compara com o app; sobrando diferença, confere com as cópias deste
 * aparelho até não sobrar nada (o caso comum acaba na primeira conta): a mais nova e, depois, as da época do arquivo. Nos backups de
 * verdade, o celular parado havia 11 dias parecia ter novidade: ela estava nas cópias daqui daqueles dias, e só as 6 mais novas eram
 * lidas. O que sobra passa pela conta de juntar (bkjMontar): novidade é o que de fato entraria.
 * Devolve { cand, plano, falta, base, lidas }: os itens a juntar, a junção pronta, o que o outro não tem e a cópia de onde os dois
 * partiram (os dados, ou null). */
const BKC_MAX_COPIAS = 6;
async function bkcInvestigar(O, a) {
  const cache = {}, lidas = new Map(), app = bkcComLapis(montarBackup().dados, O.dados), nome = (a || {}).nome || "";
  const io = bkcItens(O.dados, cache), ic = bkcItens(app, cache), fora = bkaEstado().descartados || {};
  /* uma cópia daqui mesmo: o que ela tem a mais é o que o app perdeu (as respostas), ou o que um restauro desfez */
  if (a && a.meu) {
    const j = bkcJulgar(io, ic, true, bkcDesfeita(O.gerado), [], O);
    return { cand: j.itens, plano: bkjMontar(O.dados, app, null, j.itens, { de: a.aparelho || "" }), falta: [], base: null, lidas: 0 };
  }
  let dif = bkcComparar(io, ic);
  const difere = dif.traz.length || dif.falta.length, dele = O.aparelho || (bkaLerNome(nome) || {}).aparelho || "";
  const minhas = difere ? await bkaMinhasCopias() : [], delas = difere ? await bkaCopiasDe(dele) : [], eu = bkcPartiuDe(bkcEu());
  const ler = async (c) => {
    if (!lidas.has(c.nome)) { let bk = null; try { bk = await bkaLerCopia(c.h); } catch (e) {} lidas.set(c.nome, bk); }
    const bk = lidas.get(c.nome), est = bkaEstado();
    /* a primeira cópia depois da 19.333.0 ainda não sabe a impressão do trabalho: aproveita que o arquivo está aberto */
    if (bk && est.ultimo && est.ultimo.nome === c.nome && !est.ultimo.trab && est.ultimo.hash) { est.ultimo.trab = bkcTrabalho(bk.dados); bkaEstadoGravar(est); }
    return bk;
  };
  /* a origem anotada antes da 19.335.0 não diz de quem era: o arquivo, se ainda está na pasta, diz */
  const vieram = difere ? bkcPassaram() : [];
  for (const p of vieram.filter((x) => x.desde == null && x.de > (O.gerado || ""))) {
    const c = delas.filter((x) => Math.abs(x.quando - Date.parse(p.de)) < 180000)[0], bk = c ? await ler(c) : null;
    if (bk && bk.gerado === p.de) Object.assign(p, { aparelho: dele, desde: bkcDesde(bk) });
  }
  const base = difere ? await bkcBase(O, nome, minhas, dele, delas, eu, ler) : null;
  if (base) dif = bkcComparar(io, ic, bkcItens(base.dados, cache));
  let cand = bkcJaVeio(vieram, dele, O.gerado) ? [] : bkcCandidatos(dif, fora);
  const era = Date.parse(O.gerado || "") || (a || {}).quando || 0, perto = minhas.slice(1).sort((x, y) => Math.abs(x.quando - era) - Math.abs(y.quando - era));
  for (const c of minhas.slice(0, 1).concat(perto).slice(0, BKC_MAX_COPIAS)) {
    if (!cand.length) break;
    const bk = await ler(c);
    if (bk && !bkcDesfeita(bk.gerado)) cand = bkcNuncaVistos(cand, bkcItens(bk.dados, cache));
  }
  const plano = bkjMontar(O.dados, app, base && base.dados, cand, { decididos: O.descartados, de: dele });
  return { cand, plano, falta: bkcFaltaMesmo(dif.falta, O), base: base && base.dados, lidas: lidas.size };
}
async function bkaAvaliarOutro(m) {
  const r = await bkcInvestigar(await bkaLerCopia(m.handle), { nome: m.nome || "", quando: m.quando }), novos = bkjContar(r.plano);
  return { n: bkcSoma(novos), novos, falta: bkcContar(r.falta), nFalta: r.falta.length, lidas: r.lidas };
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
  return { nome, h, quando, aparelho: m ? m.aparelho : "", meu: !m || m.aparelho === bkaSlug(bkaAparelho()), separado: !!(m && m.separado), antes: !!(m && m.antes) };
}
/* de quem é o arquivo escolhido à mão: desde a 19.335.0 está escrito nele (bkjMarcar) */
function bkcDono(a, bk) {
  if (!a.aparelho && bk && bk.aparelho) { a.aparelho = String(bk.aparelho); a.meu = a.aparelho === bkaSlug(bkaAparelho()); a.manual = true; }
  return a;
}
function bkcQuem(a) { return a.manual ? "💾 " + t("bkw_manual") + " · " + a.aparelho + (a.meu ? t("bk_conf_or_este") : "") : a.aparelho ? (/^(celular|tablet)/.test(a.aparelho) ? "📱 " : "💻 ") + a.aparelho + (a.meu ? t("bk_conf_or_este") : "") + (a.antes ? " · " + t("bkn_antes") : "") : "💾 " + t("bkw_manual"); }
/* os backups da pasta, do mais novo para o mais antigo ([] sem pasta ligada) */
async function bkcDaPasta() {
  if (!bkaPodeAutomatico() || !bkaEstado().ligado || !bkaPasta || bkaPermissao !== "granted") return [];
  const L = [];
  for (const [nome, h] of await bkaListar()) {
    if (!bkaLerNome(nome) && !/^easyankicards.*\.json(\.gz)?$/i.test(nome)) continue;
    const a = bkcArquivo(nome, h, bknQuando(nome, (await h.getFile()).lastModified)), v = (bkaEstado().manuais || {})[nome];
    /* (19.348.0) o que se salvou à mão em outro aparelho, e a procura já abriu */
    if (v && v.a) Object.assign(a, { aparelho: v.a, meu: false, manual: true, quando: v.g });
    L.push(a);
  }
  return L.sort((a, b) => b.quando - a.quando);
}
/* o veredito de uma cópia contra o app: o que ela acrescenta (novos), o que não tem (falta) e o que já saiu do app (saiu).
 * "meu": é deste aparelho; "perdida": e de um momento que um restauro desfez; "vistos": as outras cópias deste aparelho, isto é, o que já
 * passou por aqui; "O": o arquivo ({ dados, descartados }) */
function bkcJulgar(itens, app, meu, perdida, vistos, O) {
  const dif = bkcComparar(itens, app), fora = bkaEstado().descartados || {};
  let novos = meu && !perdida ? dif.traz.filter((x) => BKC_SO_CRESCE.has(x[1].c) && !app.has(x[0])) : dif.traz.filter((x) => fora[x[0]] !== x[1].s);
  if (!meu) (vistos || []).forEach((h) => { novos = bkcNuncaVistos(novos, h); });
  const ids = new Set(novos.map((x) => x[0]));
  dif.falta = bkcFaltaMesmo(dif.falta, O);
  /* explica por que uma cópia antiga pode ter MAIS cartões que o app */
  const saiu = dif.traz.filter((x) => !ids.has(x[0]) && !app.has(x[0]) && ["outros", "propostas", "bancada"].indexOf(x[1].c) < 0);
  return { n: novos.length, itens: novos, novos: bkcContar(novos), nFalta: dif.falta.length, falta: bkcContar(dif.falta), nSaiu: saiu.length, saiu: bkcContar(saiu), igual: !dif.traz.length && !dif.falta.length };
}
/* lê e julga os arquivos, um de cada vez ("andou" conta onde está; devolvendo false, para). O que mais acrescenta vem
 * primeiro; depois os iguais ao app; depois os que têm menos, do mais completo para o menos */
async function bkcJulgarArquivos(arqs, andou) {
  await bkEsperarDados();
  const cache = {}, dados = montarBackup().dados, app = bkcItens(dados, cache), trab = bkcTrabalho(dados), grupos = [], linhas = [];
  let comLapis = null;
  const appPara = (bk) => (bkcTemLapis(bk.dados) && !bkcTemLapis(dados) ? comLapis || (comLapis = bkcItens(bkcComLapis(dados, bk.dados), cache)) : app);
  for (let i = 0; i < arqs.length; i++) {
    if (andou && andou(i + 1, arqs.length) === false) return null;
    const a = arqs[i];
    try {
      const bk = await bkaLerCopia(a.h), tb = bkcTrabalho(bk.dados), g = grupos.filter((x) => x.trab === tb)[0];
      /* um arquivo baixado tem a data do download; quem sabe a hora dele é o próprio backup */
      if (!a.aparelho && Date.parse(bk.gerado || "")) a.quando = Date.parse(bk.gerado);
      bkcDono(a, bk);
      a.gerado = String(bk.gerado || "");
      a.desde = bkcDesde(bk);
      if (g) g.arqs.push(a); else { const itens = bkcItens(bk.dados, cache); grupos.push({ trab: tb, arqs: [a], itens, app: appPara(bk), O: { descartados: bk.descartados, dados: { material: { eac_tinta: ((bk.dados || {}).material || {}).eac_tinta } } }, tot: bkcTotais(bk.dados, itens) }); }
    } catch (e) {
      /* a rotina do dia apaga a cópia mais antiga, e isso pode acontecer com a lista aberta: não é um arquivo estragado */
      if (e && e.name === "NotFoundError") continue;
      linhas.push({ arqs: [a], n: 0, erro: String((e && e.message) || e) }); }
  }
  /* o que já passou por aqui: as cópias deste aparelho, menos as que um restauro desfez; e, do outro, o passo antigo do que já veio */
  grupos.forEach((g) => { g.daqui = g.arqs.some((a) => a.meu && !bkcDesfeita(a.gerado)); g.meu = g.daqui || g.arqs.every((a) => a.meu); });
  const vistos = grupos.filter((g) => g.daqui).map((g) => g.itens);
  const vieram = bkcPassaram(), sabe = (p) => arqs.filter((a) => a.gerado === p.de && a.aparelho)[0];
  grupos.forEach((g) => {
    /* quem fala pela linha: a cópia do outro, quando a daqui que é igual a ela foi desfeita; e a mais nova */
    g.arqs.sort((a, b) => (g.meu ? 0 : !!a.meu - !!b.meu) || b.quando - a.quando);
    const ja = !g.meu && g.arqs.some((a) => bkcJaVeio(vieram, a.aparelho, a.gerado, sabe)) ? [g.itens] : vistos;
    const j = g.trab === trab ? { igual: true, n: 0, nFalta: 0, nSaiu: 0 } : bkcJulgar(g.itens, g.app, g.meu, !g.daqui, ja, g.O);
    linhas.push(Object.assign({ arqs: g.arqs, meu: g.meu, tot: g.tot }, j));
  });
  const peso = (l) => (l.erro ? 3 : l.n ? 0 : l.igual ? 1 : 2);
  linhas.sort((a, b) => peso(a) - peso(b) || b.n - a.n || (a.nFalta || 0) - (b.nFalta || 0) || b.arqs[0].quando - a.arqs[0].quando);
  return { linhas, app: bkcTotais(dados, app) };
}
/* o app ainda sem nada da pessoa: aí não há o que juntar, e restaurar traz também os ajustes de tela */
function bkcVazio(tot) { return !Object.keys(tot || {}).some((k) => tot[k] && k !== "outros" && k !== "propostas"); }
/* o arquivo de uma linha, para juntar ("meu": entre os iguais há um deste aparelho) */
function bkcDaLinha(l) { return Object.assign({}, l.arqs[0], { meu: !!l.meu }); }
function bkcQuando(ms) { return bkQuandoCurto(new Date(ms).toISOString()); }
/* a resposta numa frase: { txt, cls: "ok" | "outro" | "dois", linha } */
function bkcResposta(linhas) {
  const l = (linhas || []).filter((x) => x.n)[0];
  if (!l) return { txt: t("bka_av_r_app"), cls: "ok", linha: null };
  const p = { a: (l.arqs[0].aparelho || l.arqs[0].nome) + (l.arqs[0].meu ? t("bk_conf_or_este") : ""), q: bkcQuando(l.arqs[0].quando), l: bkcFrase(l.novos), m: bkcFrase(l.falta) };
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
    const r = await bkcJulgarArquivos(todos.filter((a) => a.aparelho && !a.antes && !vi.has(a.aparelho) && vi.add(a.aparelho)));
    /* aqui só uma cópia deste aparelho foi aberta: quem parece acrescentar algo é conferido com as outras */
    for (const l of r.linhas) if (l.n && !l.meu) Object.assign(l, await bkaAvaliarOutro({ handle: l.arqs[0].h, nome: l.arqs[0].nome, quando: l.arqs[0].quando }));
    guarda({ linhas: r.linhas, total: todos.length, vazio: bkcVazio(r.app) });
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
    if (bkaAv.vazio) bt("btnBkaVerMaisNovo", t("bka_av_trazer"), "btn btn-azul", () => bkcVer(r.linha.arqs[0]), t("bka_av_trazer_sub"));
    else bt("btnBkaJuntar", t(r.cls === "dois" ? "bka_av_juntar" : "bkj_tit_outro"), "btn btn-azul", () => bkjAbrir(bkcDaLinha(r.linha)), t("bka_av_trazer_sub"));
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
  const vazio = bkcVazio(bkw.app);
  /* bts: [[texto, texto para quem ouve a tela, classe, o que faz]] */
  const item = (nome, quando, selo, cls, dets, tot, bts) => {
    const li = bkcEl("li", "bkw-li bkw-" + cls, undefined, ol), cab = bkcEl("div", "bkw-cab", undefined, li);
    bkcEl("b", "bkw-nome", nome, cab);
    if (quando) bkcEl("span", "bkw-q", quando, cab);
    bkcEl("span", "bkw-selo", selo, cab);
    dets.forEach((d) => bkcEl("p", "bkw-d" + (d[0] ? " bkw-d-" + d[0] : ""), d[1], li));
    if (tot) bkcEl("p", "bkw-tot", tot, li);
    if (!(bts || []).length) return;
    const ld = bkcEl("div", "bkw-bts", undefined, li);
    bts.forEach((x) => { const b = bkcEl("button", x[2], x[0], ld); b.type = "button"; b.setAttribute("aria-label", x[1] + ": " + nome + (quando ? " " + quando : "")); b.onclick = x[3]; });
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
    const ver = (k, cls) => [t(k), t(k), cls, () => bkcVer(l.arqs[0])], azul = l === r.linha ? "btn btn-azul" : "btn-min";
    const bts = l.igual ? [] : l.n && !vazio ? [[t("bkw_juntar"), t("bkw_juntar"), azul, () => bkjAbrir(bkcDaLinha(l))], ver("bkw_trocar", "btn-min")] : [ver("bkw_ver", azul)];
    item(nome, quando, t(l.igual ? "bkw_s_igual" : l.n ? "bkw_s_mais" : "bkw_s_menos"), l.igual ? "igual" : l.n ? "mais" : "menos", det, l.igual ? "" : total(l.tot), bts);
  });
}
function bkwIniciar() {
  const liga = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  liga("btnBkwX", bkwFechar);
  liga("btnBkwFechar", bkwFechar);
  liga("btnBkwArquivos", () => bkAbrirArquivo());
}
