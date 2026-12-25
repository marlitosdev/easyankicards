/* =====================================================================
 * SÃO O MESMO ASSUNTO? (19.323.0): a janela dos pares que se repetem entre os editais
 *
 * POR QUE EXISTE. A lista antiga era uma caixinha por par, já marcada, numa janela estreita. Só havia "é" ou "não é", a
 * disciplina ficava escondida na dica, e um par que só citava a mesma lei ("Constituição da República" e "Sistema
 * Tributário Nacional na Constituição") vinha marcado como igual: ligado, um dos dois sumia da agenda.
 *
 * O QUE A PESSOA VÊ
 *   - os dois tópicos lado a lado, com a disciplina, e três respostas:
 *       Mesmo      vínculo ALTA: uma linha só na agenda
 *       Em parte   vínculo MEDIA: um leva ao material do outro, e cada um segue na sua linha
 *       Diferente  não liga, e o par não volta a ser sugerido
 *     par sem resposta não muda nada: continua na lista
 *   - a ajuda da IA: um toque no Gemini, ou copiar o relatório e colar a resposta. A IA PREENCHE; quem guarda é a pessoa.
 *
 * REGRAS DE OURO ao mexer aqui:
 *  1. SÓ "GUARDAR" GRAVA. A resposta da IA muda a tela, e nada mais.
 *  2. O PAR É ACHADO PELO CÓDIGO, NÃO PELA ORDEM. O código sai das chaves dos dois tópicos: se a lista mudar entre copiar e
 *     colar, a resposta não cai no vizinho.
 *  3. A ESCOLHA DA PESSOA VALE MAIS. A IA não troca o que foi marcado à mão: só mostra que pensa diferente.
 *  4. MESMA LEI NÃO É MESMO ASSUNTO: esse par nasce sem resposta.
 *  5. RESPOSTA COM DEFEITO SEMPRE EXPLICA O QUE HOUVE (o que faltou, o que não deu para ler).
 *
 * "eac_mesmo_assunto" guarda as respostas ainda não gravadas (a ida e volta até a IA pode recarregar o app no celular).
 * FORA DO BACKUP, de propósito: vale três dias, e só neste aparelho.
 * ===================================================================== */
const MAS_CHAVE = "eac_mesmo_assunto";
const MAS_VALE = 3 * 24 * 3600 * 1000;
const MAS_RESP = ["mesmo", "parte", "diferente"];
const MAS_RAMOS = 12;                       /* subtópicos de cada lado que vão no relatório */
const MAS_IA_TEMPO = 180000;
let masItens = [];        /* [{ s: a sugestão, k: "chave|chave", cod, r: ""|MAS_RESP, por, de: "app"|"ia"|"voce", ia: o que a IA disse }] */
let masMsg = null;        /* { txt, tipo, faltam } */
let masColando = false, masRelogio = 0, masMexeu = false;

/* ---------------- os pares ---------------- */
function masK(s) { return [s.a, s.b].sort().join("|"); }
/* cinco sinais, letra e número alternados ("K7Q2F"): não se confunde com palavra nenhuma da resposta */
function masCodigo(k) {
  const L = "ABCDEFGHJKLMNPQRSTUVWXYZ", N = "23456789";
  let h = 2166136261;
  for (let i = 0; i < k.length; i++) h = Math.imul(h ^ k.charCodeAt(i), 16777619) >>> 0;
  let s = "";
  for (let i = 0; i < 5; i++) { const A = i % 2 ? N : L; s += A[h % A.length]; h = Math.floor(h / A.length); }
  return s;
}
function masMontar(sugs) {
  const usados = new Set();
  return (sugs || []).map((s) => {
    const k = masK(s);
    let cod = masCodigo(k), i = 0;
    while (usados.has(cod)) cod = masCodigo(k + "#" + (++i));
    usados.add(cod);
    return { s, k, cod, r: s.motivo === "nome" ? "mesmo" : "", por: "", de: "app", ia: "" };
  });
}
function masConta() {
  const c = { mesmo: 0, parte: 0, diferente: 0, sem: 0, total: masItens.length };
  masItens.forEach((x) => { c[x.r || "sem"]++; });
  return c;
}

/* ---------------- o rascunho ---------------- */
function masRascunhoGravar() {
  const r = {};
  masItens.forEach((x) => { if (x.de !== "app") r[x.k] = { r: x.r, por: x.por, de: x.de, ia: x.ia }; });
  try { if (Object.keys(r).length) localStorage.setItem(MAS_CHAVE, JSON.stringify({ q: Date.now(), r })); else localStorage.removeItem(MAS_CHAVE); } catch (e) {}
}
function masRascunhoLer() {
  try {
    const v = JSON.parse(localStorage.getItem(MAS_CHAVE) || "null");
    return v && v.r && typeof v.r === "object" && Date.now() - v.q < MAS_VALE ? v.r : {};
  } catch (e) { return {}; }
}
function masRascunhoPor() {
  const r = masRascunhoLer();
  let n = 0;
  masItens.forEach((x) => {
    const g = r[x.k];
    if (!g || (g.r && MAS_RESP.indexOf(g.r) < 0)) return;
    x.r = g.r || ""; x.por = String(g.por || ""); x.de = g.de === "ia" ? "ia" : "voce"; x.ia = MAS_RESP.indexOf(g.ia) >= 0 ? g.ia : "";
    n++;
  });
  return n;
}

/* ---------------- o relatório para a IA ---------------- */
function masMotivo(s) { return s.motivo === "lei" ? t("hub_vinc_m_lei", { l: s.lei || "?" }) : t("hub_vinc_m_nome"); }
function masLeiCurta(s) { try { return leiNomeCurto({ nome: s.lei || "" }) || "?"; } catch (e) { return s.lei || "?"; } }
function masLado(l) {
  const R = (l.ramos || []).filter(Boolean);
  return "  " + l.edNome + ": " + (l.disciplina ? l.disciplina + " > " : "") + l.topico
    + (R.length ? " (" + t("mas_ped_ramos") + ": " + R.slice(0, MAS_RAMOS).join("; ") + (R.length > MAS_RAMOS ? "; …" : "") + ")" : "");
}
function masPedido(itens) {
  const pares = itens.map((x) => "[" + x.cod + "]\n" + masLado(x.s.de) + "\n" + masLado(x.s.para) + "\n  " + t("mas_ped_motivo") + ": " + masMotivo(x.s)).join("\n\n");
  return t("mas_pedido", { n: itens.length, criterio: t("mas_criterio"), pares });
}

/* ---------------- a resposta ---------------- */
function masVeredito(campo) {
  const v = String(campo || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z/ ]/g, " ").replace(/\s+/g, " ").trim();
  if (/^(NAO|NO)$/.test(v) || /^(NAO|NOT)\b.{0,12}\b(MESMO|IGUA(L|IS)|SAME)\b/.test(v)) return "diferente";
  const m = /^(?:(MESMO|IGUAL|IGUAIS|SAME)|((?:EM )?PARTE|PARCIAL|PARCIALMENTE|PARTLY|PARTIAL)|(DIFERENTES?|DIFFERENT))\b(.*)$/.exec(v);
  /* "MESMO / EM PARTE / DIFERENTE": quem repetiu as opções não respondeu nenhuma */
  if (!m || /^ ?(\/|OU\b|OR\b)/.test(m[4])) return "";
  return m[1] ? "mesmo" : m[2] ? "parte" : "diferente";
}
/* "MESMO | EM PARTE | DIFERENTE": o campo seguinte é outra das opções, e não o motivo */
function masSoOpcao(c, antes) { const v = masVeredito(c); return !!v && v !== masVeredito(antes) && /^(mesmo|em parte|diferente|same|partly|different)[.\s]*$/i.test(c); }
/* o motivo como a IA escreveu: tudo o que vem depois da resposta */
function masResto(l, resp) { return l.slice(l.indexOf(resp) + resp.length).replace(/^[\s|:;—–-]+/, "").replace(/[\s|]+$/, ""); }
/* a resposta → { estado: "ok"|"pedido"|"vazio"|"nada", lidos: Map(cod → { r, por }), ruins, outros, brigas } */
function masLer(txt, itens) {
  const s = String(txt || ""), out = { estado: "ok", lidos: new Map(), ruins: 0, outros: 0, brigas: 0 };
  if (!s.trim()) { out.estado = "vazio"; return out; }
  const meus = new Set(itens.map((x) => x.cod)), briga = new Set(), ruim = new Set();
  s.split(/\r?\n/).forEach((bruta) => {
    const l = bruta.replace(/[*_`]/g, "").trim();
    const m = /(?:^|[^A-Za-z0-9])([A-Za-z][2-9][A-Za-z][2-9][A-Za-z])(?![A-Za-z0-9])(.*)$/.exec(l);
    if (!m) return;
    const cod = m[1].toUpperCase();
    const campos = m[2].split(/\s*(?:\|+|::|\t|;|—|–|:|\s-\s)\s*/).map((c) => c.replace(/^[\s\])}.,>-]+/, "").trim()).filter(Boolean);
    /* há IA que repete o nome do tópico antes da resposta: vale o primeiro campo que é uma resposta */
    const em = campos.slice(0, 4).findIndex((c) => masVeredito(c));
    const r = em >= 0 && !masSoOpcao(campos[em + 1], campos[em]) ? masVeredito(campos[em]) : "";
    if (!meus.has(cod)) { if (r) out.outros++; return; }
    if (!r) { ruim.add(cod); return; }
    const ja = out.lidos.get(cod);
    if (ja && ja.r !== r) { briga.add(cod); return; }
    out.lidos.set(cod, { r, por: masResto(m[2], campos[em]).slice(0, 240) || (ja ? ja.por : "") });
  });
  briga.forEach((c) => out.lidos.delete(c));
  out.brigas = briga.size;
  ruim.forEach((c) => { if (!out.lidos.has(c) && !briga.has(c)) out.ruins++; });
  if (!out.lidos.size) out.estado = s.indexOf(t("mas_ped_marca")) >= 0 ? "pedido" : out.outros ? "outra" : "nada";
  return out;
}
/* a IA preenche; o que a pessoa marcou à mão fica, com a opinião da IA ao lado */
function masPreencher(L) {
  const f = { mesmo: 0, parte: 0, diferente: 0, mantidos: 0 };
  masItens.forEach((x) => {
    const g = L.lidos.get(x.cod);
    if (!g) return;
    f[g.r]++;
    x.ia = g.r; x.por = g.por;
    if (x.de === "voce" && x.r) { if (x.r !== g.r) f.mantidos++; return; }
    x.r = g.r; x.de = "ia";
  });
  return f;
}
function masSemIa() { return masItens.filter((x) => !x.ia); }
function masReceber(txt, via) {
  const L = masLer(txt, masItens);
  if (L.estado !== "ok") {
    try { reg("VINC", "mesmo assunto: resposta da IA não aceita", via + " · " + L.estado + " · " + String(txt || "").length + " caracteres"); } catch (e) {}
    masDizer(t("mas_e_" + L.estado), "atencao");
    return L;
  }
  const f = masPreencher(L), faltam = masSemIa().length;
  L.feito = f; L.faltam = faltam;
  masMexeu = true; masColando = false;
  masRascunhoGravar();
  const linhas = [t("mas_leu", { n: L.lidos.size, l: masFrase(f) })];
  if (f.mantidos) linhas.push(estN("mas_mantive", f.mantidos));
  if (faltam) linhas.push(estN("mas_faltaram", faltam));
  if (L.ruins + L.brigas) linhas.push(estN("mas_ruins", L.ruins + L.brigas));
  if (L.outros) linhas.push(estN("mas_outros", L.outros));
  linhas.push(t("mas_confira"));
  masPintar();
  masDizer(linhas.join(" "), faltam ? "atencao" : "ok", faltam);
  try { reg("VINC", "mesmo assunto: resposta da IA lida", via + " · " + L.lidos.size + " de " + masItens.length + " · " + masFrase(f) + " · mantidos " + f.mantidos + " · faltam " + faltam + " · ilegíveis " + L.ruins + " · repetidos em conflito " + L.brigas + " · de outra lista " + L.outros); } catch (e) {}
  return L;
}

/* ---------------- os botões da IA ---------------- */
function masTemGemini() { return typeof vzChaveApi === "function" && !!vzChaveApi(); }
/* na primeira vez vão todos; depois de uma resposta incompleta, só os que ficaram sem ela */
function masParaIa() { const f = masSemIa(); return f.length ? f : masItens; }
async function masCopiar() {
  const itens = masParaIa(), txt = masPedido(itens);
  let foi = false;
  try { await navigator.clipboard.writeText(txt); foi = true; } catch (e) { foi = false; }
  if (!foi) { try { abrirTextoSimples(t("rel_copie_mao"), txt); } catch (e) {} }
  masDizer(foi ? estN("mas_copiou", itens.length) : t("mas_copie_mao"), foi ? "ok" : "atencao");
  try { reg("VINC", "mesmo assunto: relatório copiado", itens.length + " par(es) · " + txt.length + " caracteres" + (foi ? "" : " · cópia recusada pelo navegador")); } catch (e) {}
  return txt;
}
async function masColar() {
  let txt = null;
  try { txt = await navigator.clipboard.readText(); } catch (e) { txt = null; }
  if (txt === null) {
    masColando = true; masPintarIa();
    masDizer(t("mas_cole_aqui"), "espera");
    try { $("masCola").focus(); } catch (e) {}
    return null;
  }
  return masReceber(txt, "colada");
}
async function masGemini() {
  if (masRelogio) return null;
  if (!masTemGemini()) { if (typeof vzAbrirChave === "function") vzAbrirChave(); return null; }
  const itens = masParaIa(), pedido = masPedido(itens), ini = Date.now();
  const espera = () => estN("mas_esperando", itens.length, { s: Math.round((Date.now() - ini) / 1000) });
  masRelogio = setInterval(() => { const e = $("masMsgTxt"); if (e) e.textContent = espera(); }, 1000) || 1;
  masDizer(espera(), "espera");
  masPintarIa();
  try { reg("VINC", "mesmo assunto: pergunta ao Gemini", itens.length + " par(es) · " + pedido.length + " caracteres"); } catch (e) {}
  try {
    const r = await jurIaPerguntar(pedido, { modulo: "VINCULO", tempo: MAS_IA_TEMPO });
    masRelogio = masParar();
    return masReceber(r.texto, "Gemini " + r.modelo + (r.fim && r.fim !== "STOP" ? " (" + r.fim + ")" : ""));
  } catch (e) {
    masRelogio = masParar();
    const cod = (e && e.codigo) || "rede";
    masDizer(t("jur_ia_erro_" + cod) + (cod === "cancelado" ? "" : " " + t("mas_ia_rodape")), cod === "cancelado" ? "" : "erro");
    try { reg(cod === "cancelado" ? "VINC" : "ERRO", "mesmo assunto: o Gemini não respondeu", cod + (e && e.detalhe ? " · " + e.detalhe : "")); } catch (x) {}
    return null;
  } finally { masPintarIa(); }
}
function masParar() { try { clearInterval(masRelogio); } catch (e) {} return 0; }

/* ---------------- a tela ---------------- */
function masEl(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; }
function masBt(txt, cls, fn, id) { const b = masEl("button", cls, txt); b.type = "button"; if (id) b.id = id; b.onclick = fn; return b; }
function masFrase(c) { return MAS_RESP.filter((r) => c[r]).map((r) => estN("mas_n_" + r, c[r])).join(" · "); }
function masDizer(txt, tipo, faltam) { masMsg = txt ? { txt, tipo: tipo || "", faltam: faltam || 0 } : null; masPintarMsg(); }
function masPintarMsg() {
  const c = $("masMsg");
  if (!c) return;
  c.hidden = !masMsg;
  c.innerHTML = "";
  if (!masMsg) return;
  c.className = "mas-msg" + (masMsg.tipo ? " mas-msg-" + masMsg.tipo : "");
  const s = masEl("span", "", masMsg.txt);
  s.id = "masMsgTxt";
  c.append(s);
  if (masRelogio) c.append(masBt(t("jur_ia_cancelar"), "btn-min", () => jurIaCancelar(), "btnMasParar"));
  else if (masMsg.claude) c.append(cncAbreEl(masMsg.claude, "btn-min", "btnMasAbrir"));
  else if (masMsg.faltam) c.append(masBt(estN("mas_copiar_faltam", masMsg.faltam), "btn-min", masCopiar, "btnMasFaltam"));
}
function masPintarIa() {
  const c = $("masIa");
  if (!c) return;
  const tem = masTemGemini(), bs = masEl("div", "mas-ia-bts");
  /* (19.324.0) o Claude conectado responde aqui mesmo, em "Para conferir" (assuntos-comandos.js); um botão azul só */
  const veio = asNaJanela(), claude = pmEstadoAgora() === "conectado", azul = veio ? "ver" : claude ? "claude" : tem ? "gemini" : "";
  const cls = (q) => (azul === q ? "btn btn-azul" : "btn-min");
  const g = masBt(t(tem ? "mas_gemini" : "mas_gemini_ligar"), cls("gemini"), masGemini, "btnMasGemini");
  g.disabled = !!masRelogio;
  if (veio) bs.append(masBt(estN("as_ver", veio.n), cls("ver"), asVer, "btnMasVer"));
  if (!cncCelular()) bs.append(masBt(t("as_pedir"), cls("claude"), asPedir, "btnMasClaude"));
  bs.append(g, masBt(t("mas_copiar"), "btn-min", masCopiar, "btnMasCopiar"), masBt(t("mas_colar"), "btn-min", masColar, "btnMasColar"));
  c.innerHTML = "";
  c.append(masEl("b", "", t("mas_ia_tit")), masEl("p", "mas-sutil", veio ? estN("as_veio", veio.n, { a: (veio.p.autor && veio.p.autor.nome) || "IA" }) : t(claude ? "as_txt" : "mas_ia_txt")), bs);
  if (masColando) {
    const ta = masEl("textarea", "mas-cola");
    ta.id = "masCola"; ta.rows = 4; ta.placeholder = t("mas_cola_ph");
    ta.setAttribute("aria-label", t("mas_cola_ph"));
    c.append(ta, masBt(t("mas_cola_ler"), "btn btn-azul", () => masReceber($("masCola").value, "colada"), "btnMasLer"));
  }
}
function masLadoEl(l) {
  const d = masEl("div", "mas-lado");
  d.append(masEl("span", "mas-ed", l.edNome), masEl("span", "mas-tp", l.topico), masEl("span", "mas-disc", l.disciplina || ""));
  return d;
}
/* por que está assim: o motivo da IA, a opinião dela quando a pessoa marcou outra coisa, ou o motivo da sugestão */
function masPorque(x) {
  if (x.ia) return t(x.de === "voce" && x.r !== x.ia ? "mas_ia_disse" : "mas_ia_por", { r: t("mas_r_" + x.ia), p: x.por || t("mas_sem_motivo") });
  return x.s.motivo === "lei" ? t(x.r ? "hub_vinc_m_lei" : "mas_lei_decida", { l: masLeiCurta(x.s) }) : masMotivo(x.s);
}
function masPintarPar(i) {
  const x = masItens[i], li = $("masPar_" + i);
  if (!x || !li) return;
  li.className = "mas-par" + (x.r ? "" : " mas-par-sem");
  MAS_RESP.forEach((r) => {
    const b = $("btnMas_" + i + "_" + r);
    if (!b) return;
    b.className = "mas-r mas-r-" + r + (x.r === r ? " mas-r-sim" : "");
    b.setAttribute("aria-pressed", x.r === r ? "true" : "false");
  });
  const p = $("masPq_" + i);
  if (p) p.textContent = masPorque(x);
}
function masResponder(i, r) {
  const x = masItens[i];
  if (!x) return;
  /* tocar de novo na mesma resposta tira a resposta: o par volta a esperar */
  x.r = x.r === r ? "" : r; x.de = "voce"; masMexeu = true;
  masRascunhoGravar();
  masPintarPar(i);
  masPintarConta();
}
function masPintarConta() {
  const c = masConta(), h = $("masConta"), n = c.total - c.sem, b = $("btnMasGuardar");
  if (h) {
    h.innerHTML = "";
    h.append(masEl("span", "", [estN("mas_total", c.total), masFrase(c)].filter(Boolean).join(" · ")));
    if (c.sem) h.append(masBt(estN("mas_n_sem", c.sem), "btn-min mas-sem", masIrSem, "btnMasSem"));
  }
  if (b) { b.disabled = !n; b.textContent = n ? estN("mas_guardar", n) : t("mas_guardar_nada"); }
}
function masIrSem() {
  const i = masItens.findIndex((x) => !x.r), li = i >= 0 ? $("masPar_" + i) : null;
  if (!li) return;
  try { li.scrollIntoView({ block: "center" }); $("btnMas_" + i + "_mesmo").focus(); } catch (e) {}
}
function masPintar() {
  const c = $("masLista");
  if (!c) return;
  const grupos = new Map();
  masItens.forEach((x, i) => { const g = x.s.de.edNome + "\n" + x.s.para.edNome; if (!grupos.has(g)) grupos.set(g, []); grupos.get(g).push(i); });
  c.innerHTML = "";
  grupos.forEach((idx, g) => {
    const [a, b] = g.split("\n");
    const s = masEl("section", "mas-grupo");
    s.append(masEl("h4", "", a + " ↔ " + b + " (" + idx.length + ")"));
    idx.forEach((i) => {
      const x = masItens[i], li = masEl("div", "mas-par");
      li.id = "masPar_" + i;
      const bs = masEl("div", "mas-rs");
      bs.setAttribute("role", "group");
      bs.setAttribute("aria-label", x.s.de.topico + " ↔ " + x.s.para.topico);
      MAS_RESP.forEach((r) => bs.append(masBt(t("mas_r_" + r), "mas-r", () => masResponder(i, r), "btnMas_" + i + "_" + r)));
      const p = masEl("div", "mas-pq");
      p.id = "masPq_" + i;
      li.append(masLadoEl(x.s.de), masLadoEl(x.s.para), bs, p);
      s.append(li);
    });
    c.append(s);
  });
  masItens.forEach((x, i) => masPintarPar(i));
  masPintarConta();
  masPintarIa();
}

function masAbrir(sugs) {
  masItens = masMontar(sugs);
  if (!masItens.length) { toastMsg(t("mas_vazio"), 4000); return false; }
  masColando = false; masMexeu = false; masMsg = null;
  const voltou = masRascunhoPor();
  masPintar();
  masDizer(voltou ? estN("mas_retomei", voltou) : "", "");
  abrirModal("dlgMesmoAssunto");
  try { const c = $("masMeio"); if (c) c.scrollTop = 0; } catch (e) {}
  const c = masConta();
  try { reg("VINC", "mesmo assunto: janela aberta", c.total + " par(es) · " + c.sem + " sem resposta" + (voltou ? " · " + voltou + " resposta(s) retomada(s)" : "")); } catch (e) {}
  return true;
}
/* o Gemini ainda respondendo é interrompido; o que já foi respondido fica no rascunho */
function masAoFechar() {
  if (masRelogio) jurIaCancelar();
  if (masMexeu) toastMsg(t("mas_ficou"), 4000);
  masMexeu = false;
}
function masGuardar() {
  const c = masConta(), n = c.total - c.sem;
  if (!n) return null;
  const liga = [], nega = [];
  masItens.forEach((x) => {
    if (!x.r) return;
    if (x.r === "diferente") { nega.push(x.s); return; }
    liga.push(Object.assign({}, x.s, { parte: x.r === "parte", ia: x.de === "ia", por: x.ia === x.r ? x.por : "" }));
  });
  const novos = vkSugConfirmar(liga, nega);
  try { localStorage.removeItem(MAS_CHAVE); } catch (e) {}
  masMexeu = false;
  const volta = masItens.map((x) => Object.assign({}, x));
  try { reg("VINC", "sugeridos confirmados", novos + " ligados (" + c.mesmo + " iguais, " + c.parte + " em parte) · " + nega.length + " recusados · " + c.sem + " sem resposta · pela IA: " + masItens.filter((x) => x.r && x.de === "ia").length); } catch (e) {}
  try { $("dlgMesmoAssunto").close(); } catch (e) {}
  try { hubPintarAgenda(); } catch (e) {}
  toastDesfazer(t("mas_guardou", { l: masFrase(c) }) + (c.sem ? " " + estN("mas_ficam", c.sem) : ""), () => masDesfazer(liga, nega, volta));
  return { novos, recusados: nega.length, sem: c.sem };
}
/* volta como era antes de guardar; as respostas ficam no rascunho, para corrigir só a que estava errada */
function masDesfazer(liga, nega, volta) {
  const n = vkApagarPares(liga);
  vkSugRecusarVoltar(nega);
  masItens = volta;
  masRascunhoGravar();
  try { reg("VINC", "sugeridos: guardar desfeito", n + " vínculo(s) tirado(s) · " + nega.length + " recusa(s) tirada(s)"); } catch (e) {}
  try { hubPintarAgenda(); } catch (e) {}
  toastMsg(t("mas_desfez"), 5000);
}
function masIniciar() {
  const d = $("dlgMesmoAssunto");
  if (!d) return;
  $("btnMasGuardar").onclick = masGuardar;
  $("btnMasFechar").onclick = $("btnMasX").onclick = () => d.close();
  if (d.addEventListener) d.addEventListener("close", masAoFechar);
}
