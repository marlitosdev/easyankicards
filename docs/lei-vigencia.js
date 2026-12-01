/* =====================================================================
 * (19.226.0) ✦ A LEI ESTÁ ATUALIZADA? — a IA confere, o app verifica, você aplica
 *
 * O pedido: "avalie como seria criar um prompt para avaliar a integridade de uma lei e se está atualizada; a solução
 * deve ser robusta e moderna" — e depois "implemente". O desenho:
 *
 *  · INTEGRIDADE é do app, não da IA: o mapa e a conferência (numeração, repetidos, itens que não vêm, tachados) já
 *    dizem, sem rede e sem custo, se o texto guardado está inteiro. A IA entra ponto a ponto (artigos repetidos, 19.225).
 *  · ATUALIZAÇÃO depende de fonte de fora e de data. O pedido NÃO leva a lei: leva a IMPRESSÃO DIGITAL dela — nome,
 *    data, cabeçalho, quantos artigos, e a TRILHA de alterações que o texto já traz ("Redação dada / Incluído pela…" e
 *    as alterações registradas no app), com a última conhecida. A pergunta fica estreita e verificável: "que norma
 *    mudou esta lei e NÃO está nesta lista?". Barato (a LC 214 tem 8 mil linhas; a impressão digital, uma página),
 *    sem mandar o texto e sem a IA reescrever nada.
 *  · BUSCA OBRIGATÓRIA E DATA DE HOJE no pedido: sem pesquisar, a IA responde SEM_BUSCA — resposta de memória (que tem
 *    data de corte) não serve para dizer que a lei está atualizada. O botão do Gemini vai com a busca do Google.
 *  · RESPOSTA EM BLOCOS FIXOS (SITUAÇÃO, [ALTERACAO] NORMA/EFEITO/DISPOSITIVOS/VIGÊNCIA/FONTE, [DUVIDA]), lida com
 *    tolerância (negrito, acentos) — o mesmo formato dos outros pedidos do app, e funciona colando em qualquer IA.
 *  · CADA AFIRMAÇÃO É CONFERIDA: a norma tem número e ano; o ano não é anterior à lei nem futuro; os artigos que ela
 *    diz alterar existem no texto guardado (menos os acrescentados); a fonte é endereço oficial (gov.br, leg.br,
 *    jus.br). O que falha fica "a conferir", com o motivo. "Atualizada" com norma nova na lista é contradição, dita.
 *  · NADA É APLICADO: cada norma nova vira um caminho que já existe — "colar esta alteradora" (a comparação artigo
 *    por artigo) ou "atualizar pela versão compilada". O texto da lei só muda por esses caminhos, com você decidindo.
 *  · O SELO: "Guardar a conferência" grava na lei a data, a situação e as normas novas. A faixa de procedência mostra
 *    "✦ atualizada (data)" ou "⚠ N alteração(ões) a aplicar" — e o pendente some sozinho quando a alteradora é
 *    aplicada (o app passa a vê-la nas notas ou no histórico da lei).
 * ===================================================================== */
const LVG_MAX_NORMAS = 60;
const LVG_RE_OFICIAL = /^https?:\/\/(?:[a-z0-9-]+\.)*(?:gov\.br|leg\.br|jus\.br|mp\.br)(?:[\/:?#]|$)/i;
let lvgCtx = null;   /* { leiId, resp, res, busca } */

function lvgAnoDe(s) {
  const t0 = String(s || "").replace(/n[º°o.]\s*[\d.]+/gi, " ");
  const a = t0.match(/\b(?:1[89]|20)\d{2}\b/g);
  if (a) return a[a.length - 1];
  /* o ano com dois dígitos das leis municipais e das notas antigas: "LC 032/12", "de 15/08/95" */
  const b = t0.match(/\/(\d{2})(?!\d)/g);
  return b ? lvgAno2(b[b.length - 1].slice(1)) : "";
}
function lvgAno2(yy) {
  const n = +yy;
  return String(n <= new Date().getFullYear() % 100 ? 2000 + n : 1900 + n);
}
/* "de 14 de janeiro de 2026" ou "14/01/2026" → "2026-01-14" */
function lvgDataDe(s) {
  const tx = String(s || "");
  let m = tx.match(/(\d{1,2})[ºo°]?\s+de\s+([A-Za-zçÇãÃ]+)\s+de\s+(\d{4})/i);
  if (m) {
    const mes = typeof LEI_MESES !== "undefined" ? LEI_MESES[leiTxtChave(m[2])] : 0;
    if (mes) return m[3] + "-" + String(mes).padStart(2, "0") + "-" + String(m[1]).padStart(2, "0");
  }
  m = tx.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(?!\d)/);
  if (m) return (m[3].length === 2 ? lvgAno2(m[3]) : m[3]) + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
  return "";
}
function lvgDataBr(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[3] + "/" + m[2] + "/" + m[1] : String(iso || "");
}
function lvgNormaLimpa(s) {
  return String(s || "").replace(/\s+/g, " ")
    .replace(/\b(?:vig[êe]ncia|produ[çc][ãa]o\s+de\s+efeitos?|regulamento|vide)\b.*$/i, "")
    .replace(/[\s,;.:]+$/, "").trim().slice(0, 140);
}
function lvgDiasDesde(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return 0;
  const a = new Date(+m[1], +m[2] - 1, +m[3]);
  const h = new Date();
  const b = new Date(h.getFullYear(), h.getMonth(), h.getDate());
  return Math.max(0, Math.round((b - a) / 86400000));
}

/* A IMPRESSÃO DIGITAL: o que o app sabe da lei, sem o texto */
function lvgDigital(l) {
  const texto = String((l && l.texto) || "");
  const L = texto.split("\n");
  const self = leiChaveDeEspecieNumero((l && l.nome) || "");
  const normas = {};
  const por = (fonte, art, data) => {
    String(fonte || "").split(/;\s*/).forEach((f) => {
      const k = leiChaveDeEspecieNumero(f);
      if (!k || k === self) return;
      const o = normas[k] || (normas[k] = { chave: k, rotulo: lvgNormaLimpa(f), ano: "", data: "", n: 0, arts: [] });
      if (!o.data) o.data = lvgDataDe(f) || data || "";
      if (!o.ano) o.ano = lvgAnoDe(f) || String(o.data || "").slice(0, 4);
      o.n++;
      if (art && o.arts.indexOf(art) < 0 && o.arts.length < 6) o.arts.push(art);
    });
  };
  const reArt = /^\s*Art(?:igo)?\.?\s*(\d[\d.]*\s*[º°o]?(?:\s*-\s*[A-Z]\b)?)/i;
  const re = new RegExp(LEI_RE_NOTA_ALTERACAO.source, "gi");
  let art = "";
  const pre = [];
  let achouArt = false;
  L.forEach((ln) => {
    const m0 = ln.match(reArt);
    if (m0) { art = m0[1].replace(/\s+/g, "").replace(/[°o]$/, "º"); achouArt = true; }
    else if (!achouArt && ln.trim() && pre.length < 6) pre.push(ln.trim());
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(ln)) !== null) por(m[2], art);
  });
  Object.keys((l && l.alteracoes) || {}).forEach((n) => {
    const a = l.alteracoes[n] || {};
    por(a.fonteAlteracao, n, a.dataLei || "");
    (a.historico || []).forEach((h) => { if (h) por(h.fonte, n, h.dataLei || ""); });
  });
  const lista = Object.keys(normas).map((k) => normas[k])
    .sort((a, b) => String(a.data || a.ano).localeCompare(String(b.data || b.ano)) || a.rotulo.localeCompare(b.rotulo));
  let efs = [];
  try { efs = leiArtigosEfetivos(l); } catch (e) { efs = []; }
  const rot = (a) => (a ? String(a.numCru || a.num || "") : "");
  return {
    nome: String((l && l.nome) || ""), self, data: leiDataDaLei(texto),
    cab: pre.join(" ").replace(/\s+/g, " ").slice(0, 500),
    nArt: efs.length, primeiro: rot(efs[0]), ultimo: rot(efs[efs.length - 1]),
    normas: lista, ultima: lista.length ? lista[lista.length - 1] : null,
    consultadaEm: String((l && l.consultadaEm) || ""), fonte: String((l && l.fonte) || ""),
  };
}

function lvgPedido(l, hoje) {
  if (!l) return "";
  const d = lvgDigital(l);
  const desc = (o) => o.rotulo + (o.data && o.data.length === 10 && o.rotulo.indexOf(o.data.slice(0, 4)) < 0 ? " (" + lvgDataBr(o.data) + ")" : "");
  const ult = d.normas.slice(-LVG_MAX_NORMAS);
  const trilha = ult.map((o) => "- " + desc(o) + " — " + t("lvg_p_notas", { n: o.n }) + (o.arts.length ? "; ex.: art. " + o.arts.join(", art. ") : ""));
  if (d.normas.length > ult.length) trilha.unshift(t("lvg_p_omitidas", { n: d.normas.length - ult.length }));
  return t("lvg_pedido", {
    hoje: lvgDataBr(hoje || leisHojeISO()),
    lei: d.nome || "—",
    data: d.data ? lvgDataBr(d.data) : t("lvg_p_sem_data"),
    cab: d.cab || "—",
    n: d.nArt, de: d.primeiro || "—", ate: d.ultimo || "—",
    consulta: (d.consultadaEm ? t("lvg_p_consultada", { d: lvgDataBr(d.consultadaEm) }) : t("lvg_p_sem_consulta")) + (d.fonte ? " · " + d.fonte : ""),
    ultima: d.ultima ? desc(d.ultima) : t("lvg_p_sem_ultima"),
    trilha: trilha.length ? trilha.join("\n") : t("lvg_p_sem_trilha"),
  });
}

/* "art. 12; art. 15, § 2º; arts. 20, 21 e 22" → ["12", "15", "20", "21", "22"] */
function lvgArtsDe(s) {
  const out = [];
  String(s || "").split(/;|\n/).forEach((p) => {
    if (!/\bart/i.test(p)) return;
    let nums = [];
    if (/\barts\b/i.test(p)) nums = (p.split(/§|par[áa]grafo|inciso|al[íi]nea|\bcaput\b/i)[0].replace(/^[^\d]*/, "").match(/\d[\d.]*(?:\s*-\s*[A-Z]\b)?/g) || []);
    else { const m = p.match(/\bart(?:igo)?\.?\s*(\d[\d.]*(?:\s*[º°o])?(?:\s*-\s*[A-Z]\b)?)/i); if (m) nums = [m[1]]; }
    nums.forEach((x) => { const n = leiNumNormal(String(x).replace(/\s+/g, "").replace(/[º°o]/g, "")); if (n && out.indexOf(n) < 0) out.push(n); });
  });
  return out.slice(0, 60);
}

/* A RESPOSTA → { situacao, conferido, itens: [{ norma, efeito, disp, vig, fonte, chave, ano, conhecida, checks, faltam, ok }],
 *   novas, duvidas, avisos, erro } */
function lvgLer(resp, l) {
  const s = String(resp || "").replace(/\r/g, "");
  const out = { situacao: "", conferido: "", itens: [], novas: [], duvidas: [], avisos: [], erro: "" };
  const campo = (tx, nome) => { const m = tx.match(new RegExp("^[\\s>*_#-]*" + nome + "[\\s*_]*[:=]\\s*(.*)$", "im")); return m ? m[1].replace(/[*_]+$/g, "").trim() : ""; };
  const sit = campo(s, "SITUA[ÇC][ÃA]O").toUpperCase();
  const S = /SEM[_\s-]?BUSCA/.test(sit) ? "SEM_BUSCA" : /DESATUALIZ/.test(sit) ? "DESATUALIZADA" : /REVOGAD/.test(sit) ? "REVOGADA"
    : /ATUALIZAD/.test(sit) ? "ATUALIZADA" : /INCERT/.test(sit) ? "INCERTO" : "";
  if (!S) { out.erro = "formato"; return out; }
  out.situacao = S;
  out.conferido = campo(s, "CONFERIDO[_\\s]EM").slice(0, 300);
  const d = lvgDigital(l);
  const conhecidas = {};
  d.normas.forEach((o) => { conhecidas[o.chave] = true; });
  /* os números de artigo da lei, sem o "º" entre o número e a letra (o texto guardado pode trazer "8º-A" ou "8O-A") */
  const semOrd = (x) => String(x || "").replace(/(\d)\s*[º°oO]\s*(?=-|$)/, "$1").toUpperCase();
  const temArt = {};
  try { leiArtigosEfetivos(l).forEach((a) => { temArt[semOrd(a.num)] = true; }); } catch (e) {}
  const anoLei = String(d.data || "").slice(0, 4) || lvgAnoDe(d.nome);
  const anoHoje = leisHojeISO().slice(0, 4);
  const blocos = s.split(/\[\s*ALTERA[ÇC][ÃA]O\s*\]/i).slice(1).map((b) => b.split(/\[\s*\/\s*ALTERA[ÇC][ÃA]O\s*\]|\[\s*D[ÚU]VIDA\s*\]/i)[0]);
  blocos.slice(0, 40).forEach((b) => {
    const norma = lvgNormaLimpa(campo(b, "NORMA"));
    if (!norma) return;
    const chave = leiChaveDeEspecieNumero(norma);
    if (chave && chave === d.self) return;
    const ef = (campo(b, "EFEITO").toUpperCase().match(/ALTERA|ACRESCENTA|REVOGA|SUSPENDE|VIG[ÊE]NCIA/) || [""])[0].replace("Ê", "E");
    const fonte = (campo(b, "FONTE").match(/https?:\/\/[^\s)<>"'\]]+/) || [""])[0].replace(/[.,;]+$/, "");
    const it = { norma, efeito: ef, disp: campo(b, "DISPOSITIVOS").slice(0, 400), vig: campo(b, "VIG[ÊE]NCIA").slice(0, 120), fonte,
      chave, ano: lvgAnoDe(norma), conhecida: !!(chave && conhecidas[chave]), checks: [], faltam: [] };
    it.checks.push({ k: "numero", ok: !!(chave && it.ano) });
    if (it.ano && anoLei) it.checks.push({ k: "data", ok: it.ano >= anoLei && it.ano <= anoHoje });
    const arts = lvgArtsDe(it.disp);
    if (arts.length && ef !== "ACRESCENTA") {
      it.faltam = arts.filter((a) => { try { return !leiTemArtigo(l, a) && !temArt[semOrd(a)]; } catch (e) { return false; } });
      it.checks.push({ k: "disp", ok: !it.faltam.length });
    }
    it.checks.push({ k: "fonte", ok: !!fonte && LVG_RE_OFICIAL.test(fonte) });
    it.ok = it.checks.every((c) => c.ok);
    out.itens.push(it);
  });
  const db = s.match(/\[\s*D[ÚU]VIDA\s*\]([\s\S]*?)(?:\[\s*\/\s*D[ÚU]VIDA\s*\]|$)/i);
  if (db) out.duvidas = db[1].split("\n").map((x) => x.replace(/^\s*[-*•]\s*/, "").trim()).filter((x) => x && !/^\(?nenhuma?\)?\.?$/i.test(x)).slice(0, 12);
  out.novas = out.itens.filter((x) => !x.conhecida);
  if (S === "ATUALIZADA" && out.novas.length) out.avisos.push("contradiz");
  if (S === "ATUALIZADA" && !/https?:\/\/(?:[a-z0-9-]+\.)*(?:gov\.br|leg\.br|jus\.br)/i.test(out.conferido) && !(lvgCtx && lvgCtx.busca)) out.avisos.push("sem_fonte");
  return out;
}

/* ---------------- o selo na faixa de procedência ---------------- */
function lvgPendentes(l) {
  const v = l && l.vigenciaIA;
  if (!v) return [];
  let alts = new Set();
  try { alts = leiAlteradorasDe(l); } catch (e) { alts = new Set(); }
  return (v.novas || []).filter((x) => !(x.chave && alts.has(x.chave)));
}
function lvgSelo(l) {
  const v = l && l.vigenciaIA;
  if (!v || !v.em) return null;
  const pend = lvgPendentes(l);
  const dt = lvgDataBr(v.em);
  const dias = lvgDiasDesde(v.em);
  let k = "incerto", cls = "alerta";
  if (v.situacao === "REVOGADA") k = "revogada";
  else if (pend.length) k = "pend";
  else if (v.situacao === "DESATUALIZADA") { k = "aplicadas"; cls = "ok"; }
  else if (v.situacao === "ATUALIZADA" && !v.semFonte) { k = "ok"; cls = "ok"; }
  return { k, cls: dias > (typeof LEI_DIAS_VELHA !== "undefined" ? LEI_DIAS_VELHA : 180) ? "alerta" : cls,
    txt: t("lvg_selo_" + k, { n: pend.length, d: dt }) + (dias > 30 ? " · " + t("lvg_selo_dias", { n: dias }) : "") };
}
function lvgSeloEl(l) {
  const s = lvgSelo(l);
  if (!s) return null;
  const b = document.createElement("button");
  b.type = "button";
  b.className = "btn-min lvg-selo " + s.cls;
  b.id = "btnLeiVgSelo";
  b.textContent = s.txt;
  b.title = t("lvg_selo_tip");
  b.onclick = () => lvgAbrir(l.id);
  return b;
}

/* ---------------- a janela ---------------- */
function lvgEl(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
function lvgAbrir(leiId) {
  const id = leiId || (typeof leiIdAtual !== "undefined" ? leiIdAtual : "");
  const l = id ? leiDe(id) : null;
  if (!l || !$("dlgLeiVig")) return false;
  lvgCtx = { leiId: id, resp: "", res: null, busca: false };
  $("lvgResp").value = "";
  if (typeof jurIaMontar === "function") {
    try {
      jurIaMontar("lvgGemini", { id: "lvgGm", pedido: () => lvgPedido(leiDe(lvgCtx.leiId)), destino: "lvgResp", busca: true,
        rotulo: "lei atualizada?", modulo: "LEI", depois: (r) => { if (lvgCtx) { lvgCtx.busca = !!(r && r.fontes && r.fontes.length); lvgLerResposta(); } } });
    } catch (e) {}
  }
  lvgPintar();
  try { reg("LEI", "conferência de lei atualizada aberta", l.nome || id); } catch (e) {}
  if (typeof abrirModal === "function") abrirModal("dlgLeiVig");
  return true;
}
function lvgPintar() {
  if (!lvgCtx) return;
  const l = leiDe(lvgCtx.leiId);
  if (!l) return;
  const d = lvgDigital(l);
  $("lvgTitulo").textContent = t("lvg_titulo", { l: l.nome || "" });
  const dg = $("lvgDigital");
  dg.innerHTML = "";
  dg.append(lvgEl("div", "", t("lvg_dig_base", { d: d.data ? lvgDataBr(d.data) : "—", n: d.nArt, a: d.primeiro || "—", b: d.ultimo || "—" })));
  dg.append(lvgEl("div", "", d.normas.length ? t("lvg_dig_trilha", { n: d.normas.length, u: d.ultima.rotulo }) : t("lvg_dig_sem_trilha")));
  if (l.vigenciaIA && l.vigenciaIA.em) {
    const s = lvgSelo(l);
    dg.append(lvgEl("div", "lvg-dig-ant", t("lvg_dig_anterior", { s: s ? s.txt : "" })));
  }
  $("btnLvgGuardar").disabled = !(lvgCtx.res && !lvgCtx.res.erro);
  const cx = $("lvgRes");
  cx.innerHTML = "";
  if (lvgCtx.res) cx.append(lvgResEl(lvgCtx.res, l));
}
function lvgResEl(r, l) {
  const el = lvgEl("div", "lvg-res");
  if (r.erro) { el.append(lvgEl("div", "lvg-cab alerta", t("lvg_r_formato"))); return el; }
  const novas = r.novas.length;
  const cab = r.situacao === "ATUALIZADA" && !novas ? "ok" : "alerta";
  el.append(lvgEl("div", "lvg-cab " + cab, t("lvg_r_" + r.situacao.toLowerCase(), { n: novas })));
  if (r.conferido) el.append(lvgEl("div", "nota", t("lvg_r_conferido", { c: r.conferido })));
  if (lvgCtx && lvgCtx.busca) el.append(lvgEl("div", "nota", t("lvg_r_com_busca")));
  r.avisos.forEach((a) => el.append(lvgEl("div", "lvg-aviso", t("lvg_av_" + a))));
  const lista = r.novas.concat(r.itens.filter((x) => x.conhecida));
  lista.forEach((it, i) => {
    const c = lvgEl("div", "lvg-item" + (it.conhecida ? " conhecida" : it.ok ? " ok" : " conferir"));
    c.id = "lvgItem_" + i;
    const t1 = lvgEl("div", "lvg-item-cab");
    t1.append(lvgEl("b", "", it.norma));
    t1.append(lvgEl("span", "lei-dup-chip " + (it.conhecida ? "" : it.ok ? "ok" : "ruim"), t(it.conhecida ? "lvg_chip_conhecida" : it.ok ? "lvg_chip_confere" : "lvg_chip_conferir")));
    c.append(t1);
    if (it.efeito || it.disp) c.append(lvgEl("div", "", t("lvg_i_efeito", { e: t("lvg_ef_" + (it.efeito || "ALTERA").toLowerCase()), d: it.disp || "—" })));
    if (it.vig) c.append(lvgEl("div", "nota", t("lvg_i_vig", { v: it.vig })));
    if (!it.conhecida) {
      it.checks.forEach((k) => {
        const ln = lvgEl("div", "lvg-check " + (k.ok ? "bom" : "ruim"), t("lvg_ck_" + k.k + (k.ok ? "_ok" : "_nao"), { f: (it.faltam || []).slice(0, 8).join(", ") }));
        c.append(ln);
      });
    }
    const ac = lvgEl("div", "lei-dup-ia-acoes");
    if (it.fonte) {
      const a = lvgEl("a", "btn-min", t("lvg_abrir_fonte"));
      a.href = it.fonte; a.target = "_blank"; a.rel = "noopener noreferrer"; a.title = it.fonte;
      ac.append(a, lvgEl("span", "nota lvg-url", it.fonte.slice(0, 120)));
    }
    if (!it.conhecida && it.efeito !== "SUSPENDE" && it.efeito !== "VIGENCIA") {
      const b = lvgEl("button", "btn-min btn-min-ok", t("lvg_colar_alt"));
      b.type = "button";
      b.id = "btnLvgAlt_" + i;
      b.title = t("lvg_colar_alt_tip");
      b.onclick = () => lvgColarAlteradora(it);
      ac.append(b);
    }
    if (ac.children.length) c.append(ac);
    el.append(c);
  });
  if (r.duvidas.length) {
    el.append(lvgEl("div", "lvg-sec", t("lvg_duvidas")));
    r.duvidas.forEach((x) => el.append(lvgEl("div", "nota", "· " + x)));
  }
  if (novas || r.situacao === "DESATUALIZADA") {
    const b = lvgEl("button", "btn-min", t("lvg_compilada"));
    b.type = "button";
    b.id = "btnLvgCompilada";
    b.title = t("lvg_compilada_tip");
    b.onclick = () => lvgAtualizarCompilada();
    el.append(b);
  }
  el.append(lvgEl("div", "nota", t("lvg_r_nada_aplicado")));
  return el;
}
function lvgLerResposta() {
  if (!lvgCtx) return null;
  const l = leiDe(lvgCtx.leiId);
  if (!l) return null;
  lvgCtx.resp = String($("lvgResp").value || "");
  const r = lvgLer(lvgCtx.resp, l);
  lvgCtx.res = r;
  try {
    reg("LEI", "lei atualizada? resposta lida", (l.nome || l.id) + " · " + (r.erro || r.situacao) + " · " + r.novas.length + " nova(s) · "
      + r.novas.filter((x) => x.ok).length + " conferida(s)" + (lvgCtx.busca ? " · com busca" : ""));
  } catch (e) {}
  lvgPintar();
  return r;
}
function lvgCopiarPedido() {
  if (!lvgCtx) return "";
  const l = leiDe(lvgCtx.leiId);
  const txt = lvgPedido(l);
  try { navigator.clipboard.writeText(txt); } catch (e) {}
  try { toast("lvg_copiado"); } catch (e) {}
  try { reg("LEI", "pedido de lei atualizada copiado", (l && l.nome) + " · " + txt.length + " caracteres"); } catch (e) {}
  return txt;
}
/* grava o selo na lei (nunca o texto) */
function lvgGuardar() {
  if (!lvgCtx || !lvgCtx.res || lvgCtx.res.erro) return false;
  const l = leiDe(lvgCtx.leiId);
  if (!l) return false;
  const r = lvgCtx.res;
  const v = {
    em: leisHojeISO(), situacao: r.situacao, conferido: r.conferido, busca: !!lvgCtx.busca,
    semFonte: r.avisos.indexOf("sem_fonte") >= 0,
    novas: r.novas.slice(0, 30).map((x) => ({ norma: x.norma, chave: x.chave, efeito: x.efeito, disp: x.disp, vig: x.vig, fonte: x.fonte, ok: !!x.ok })),
    duvidas: r.duvidas.length,
  };
  leiGuardar({ id: l.id, vigenciaIA: v });
  try { reg("LEI", "conferência de lei atualizada guardada", (l.nome || l.id) + " · " + v.situacao + " · " + v.novas.length + " a aplicar"); } catch (e) {}
  try { toast("lvg_guardado"); } catch (e) {}
  lvgPintar();
  try { if (typeof leiPintarProcedencia === "function" && leiIdAtual === l.id) leiPintarProcedencia(); } catch (e) {}
  return true;
}
/* os caminhos que já existem: a alteradora (com o nome dela já no campo) e a versão compilada */
function lvgColarAlteradora(it) {
  if (!lvgCtx) return false;
  if (typeof leiIdAtual !== "undefined" && leiIdAtual !== lvgCtx.leiId && typeof leiAbrirAvulsa === "function") leiAbrirAvulsa(lvgCtx.leiId);
  if ($("dlgLeiVig") && $("dlgLeiVig").open) $("dlgLeiVig").close();
  leiAtualizarAbrir();
  if ($("leiUpdModoAlt")) {
    $("leiUpdModoAlt").checked = true;
    if ($("leiUpdModoCompleta")) $("leiUpdModoCompleta").checked = false;
    try { if ($("leiUpdModoAlt").onchange) $("leiUpdModoAlt").onchange(); } catch (e) {}
  }
  if ($("leiUpdFonte")) $("leiUpdFonte").value = it.norma;
  try { reg("LEI", "lei atualizada?: colar a alteradora", it.norma); } catch (e) {}
  return true;
}
function lvgAtualizarCompilada() {
  if (!lvgCtx) return false;
  if (typeof leiIdAtual !== "undefined" && leiIdAtual !== lvgCtx.leiId && typeof leiAbrirAvulsa === "function") leiAbrirAvulsa(lvgCtx.leiId);
  if ($("dlgLeiVig") && $("dlgLeiVig").open) $("dlgLeiVig").close();
  leiAtualizarAbrir();
  try { reg("LEI", "lei atualizada?: atualizar pela versão compilada", ""); } catch (e) {}
  return true;
}
(function lvgLigar() {
  try {
    if (typeof document === "undefined") return;
    const liga = (id, fn) => { const b = document.getElementById(id); if (b) b.onclick = fn; };
    liga("btnLvgCopiar", () => lvgCopiarPedido());
    liga("btnLvgLer", () => lvgLerResposta());
    liga("btnLvgGuardar", () => lvgGuardar());
    const fecha = () => { const d = document.getElementById("dlgLeiVig"); if (d && d.open) d.close(); };
    liga("btnLvgFechar", fecha);
    liga("btnLvgX", fecha);
  } catch (e) {}
})();
