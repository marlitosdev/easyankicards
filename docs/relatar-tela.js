/* =====================================================================
 * REPORTAR ESTA TELA (19.317.0)
 *
 * Descreve em texto a tela que a pessoa está vendo, para uma IA (ou o desenvolvedor) avaliar o que melhorar sem adivinhar.
 *
 * ONDE APARECE
 *   - "Para conferir": dentro de "⋯ Mais".
 *   - Em qualquer outra tela: Alt+R.
 *   - "Diagnóstico e registro": oferece a tela que está atrás e a última janela fechada, e guarda a lista "Melhorias".
 *
 * O QUE VAI NO RELATÓRIO
 *   1. A tela: qual, versão, tamanho, tema, o que está ligado.   2. A opinião da pessoa.
 *   3. Os números explicados (REL_FICHAS, tela por tela).        4. O que está à vista e o que não está.
 *   5. Checagens automáticas.                                    6. O pedido à IA.
 *
 * PRIVACIDADE: o texto da pessoa sai trocado por "[texto de N letras]". Só passa inteiro o que é do próprio app (o que
 * está no dicionário i18n.js) e o que não tem letra. A pessoa pode incluir os textos; chave de IA, e-mail, CPF e
 * telefone saem mascarados sempre. Nada é enviado: o relatório é copiado, baixado ou guardado por quem tocou no botão.
 *
 * MAPA: relRaizAtual → relRetrato (mede) → relMontar (escreve) → relAbrir (mostra) → relGuardar (Melhorias)
 * ===================================================================== */
const REL_CHAVE = "eac_melhorias";
const REL_MAX = 40;              /* melhorias guardadas; cheia, sai a resolvida mais antiga */
const REL_TXT_MAX = 14000;       /* letras do relatório */
const REL_NOS_MAX = 9000;        /* partes da tela lidas */
const REL_MS_MAX = 1500;         /* tempo máximo medindo */
const REL_VISTA_MAX = 110, REL_FORA_MAX = 60;
const REL_CHIPS = ["entendi", "achar", "passos", "ler", "erro", "bom"];
/* janelas que não são "a tela" que se quer reportar */
const REL_FORA = ["dlgRelatar", "dlgDiagnostico", "dlgConfig", "uiModal", "dlgTexto"];
let relAtual = null;             /* o retrato aberto na janela */
let relTexto = "";               /* o que está na prévia: é isto que os botões levam */
let relUltimaFechada = "";       /* id da última janela fechada */
let relEscolhas = new Set();

function relEl(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined && txt !== null) e.textContent = txt; return e; }
function relBt(txt, cls, fn, id) { const b = relEl("button", cls || "btn-min", txt); b.type = "button"; if (id) b.id = id; b.onclick = fn; return b; }

/* ---------------- a máscara ---------------- */
function relMascarar(txt) {
  let s = String(txt == null ? "" : txt);
  try { if (typeof rtMascarar === "function") s = rtMascarar(s); } catch (e) {}
  return s.replace(/[^\s@<>()"“”,;:]+@[^\s@<>()"“”,;:]+\.[A-Za-z]{2,}/g, "[e-mail]")
    .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, "[CPF]").replace(/(^|\D)\d{11}(?!\d)/g, "$1[CPF ou telefone]")
    .replace(/\(?\b\d{2}\)?\s?9?\d{4}-\d{4}\b/g, "[telefone]");
}
/* o dicionário do app: as frases prontas e os modelos ("{n} itens") viram a lista do que é do app, e não da pessoa */
let _relDic = null;
function relDicionario() {
  if (_relDic) return _relDic;
  const iguais = new Set(), modelos = [];
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  Object.keys((typeof UI !== "undefined" && UI) || {}).forEach((lg) => Object.keys(UI[lg]).forEach((k) => {
    const v = UI[lg][k];
    if (typeof v !== "string" || v.length > 600) return;
    if (!/\{\w+\}/.test(v)) { iguais.add(relMiolo(v)); return; }
    const partes = v.replace(/\s+/g, " ").trim().split(/\{\w+\}/);
    const maior = partes.reduce((a, b) => (b.length > a.length ? b : a), "").trim();
    if ((maior.match(/\p{L}/gu) || []).length < 3) return;
    modelos.push({ maior, fixo: partes.join("").length, fonte: "^" + partes.map(esc).join("([\\s\\S]*?)") + "$", re: null });
  }));
  /* o modelo com mais texto fixo primeiro: "Ligar {l} a {n} tópicos" antes de "Ligar {n} tópicos" */
  modelos.sort((a, b) => b.fixo - a.fixo);
  _relDic = { iguais, modelos, feito: new Map() };
  return _relDic;
}
/* sem os sinais e desenhos das pontas: "📥 Para conferir:" e "Para conferir" são a mesma frase */
function relMiolo(s) { return String(s).replace(/\s+/g, " ").trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""); }
function relOculto(s) { return "[texto de " + s.length + (s.length === 1 ? " letra]" : " letras]"); }
/* devolve o texto com o que é da pessoa trocado por "[texto de N letras]" */
function relSoDoApp(txt, fundo) {
  const s = String(txt == null ? "" : txt).replace(/\s+/g, " ").trim();
  if (!/\p{L}/u.test(s)) return s;
  /* medidas: "5h43", "de 8h", "45min", "v19.317.0", "nos 5 dias" */
  if (/\d/.test(s) && !/\p{L}/u.test(s.replace(/\bv\d[\d.]*|\d+\s*(?:h(?:\d+)?|min|px|dias?|dia\(s\))(?!\p{L})|(?<!\p{L})(?:de|nos|em|até)(?!\p{L})/gu, ""))) return s;
  const d = relDicionario();
  if (d.feito.has(s)) return d.feito.get(s);
  let r = null;
  if (d.iguais.has(relMiolo(s))) r = s;
  else if ((fundo || 0) < 3) {
    for (const m of d.modelos) {
      if (s.indexOf(m.maior) < 0) continue;
      const a = (m.re = m.re || new RegExp(m.fonte)).exec(s);
      if (!a) continue;
      let resto = s, saida = "";
      for (let i = 1; i < a.length; i++) {
        const cap = a[i];
        if (!cap) continue;
        const p = resto.indexOf(cap);
        saida += resto.slice(0, p) + relSoDoApp(cap, (fundo || 0) + 1);
        resto = resto.slice(p + cap.length);
      }
      r = saida + resto;
      break;
    }
    /* frases do app coladas uma na outra: "A · B", "A. B" */
    if (r === null) for (const sep of [" · ", " — ", ". "]) {
      if (s.indexOf(sep) < 0) continue;
      const L = s.split(sep).map((x) => relSoDoApp(x, (fundo || 0) + 1));
      if (L.some((x) => !/^\[texto de \d+ letras?\]$/.test(x))) { r = L.join(sep); break; }
    }
  }
  /* a etiqueta com a conta no fim: "🃏 Cartões repetidos 3" */
  if (r === null) { const a = /^(.*\p{L}.*?)(\s+\(?\d+\)?)$/u.exec(s), b = a ? relSoDoApp(a[1], 3) : ""; if (b && b === a[1]) r = s; }
  if (r === null) r = relOculto(s);
  if (d.feito.size > 4000) d.feito.clear();
  d.feito.set(s, r);
  return r;
}

/* ---------------- qual é a tela ---------------- */
function relEncaixada(d) { return !!(d && d.classList && d.classList.contains("dlg-encaixado")); }
function relJanelas() {
  let L = [];
  try { L = voltarAbertos(); } catch (e) { L = []; }
  return L.filter((d) => d && d.open && !relEncaixada(d) && REL_FORA.indexOf(d.id) < 0);
}
/* a janela de cima ou, sem janela, a página */
function relRaizAtual() { const L = relJanelas(); return L.length ? L[L.length - 1] : document.body; }
function relEhPagina(raiz) { return !raiz || raiz === document.body; }
function relNome(raiz) {
  if (relEhPagina(raiz)) return t("modo_" + (typeof modoAtual !== "undefined" ? modoAtual : "cartoes"));
  let h = null;
  try { h = raiz.querySelector("h1, h2, h3"); } catch (e) {}
  const s = relMiolo((h && h.textContent) || "").split(":")[0];
  return s && !/^\[texto/.test(relSoDoApp(s)) ? s : raiz.id === "dlgEsteira" ? relMiolo(t("est_titulo")).split(":")[0] : t("rel_janela", { id: raiz.id || "?" });
}
function relIdDaTela(raiz) { return relEhPagina(raiz) ? "pagina:" + (typeof modoAtual !== "undefined" ? modoAtual : "?") : raiz.id || "?"; }

/* ---------------- medir ---------------- */
function relEstilo(el) { try { return window.getComputedStyle(el) || {}; } catch (e) { return {}; } }
function relCor(s) {
  const x = String(s || "");
  let m = /^rgba?\(([^)]+)\)$/.exec(x);
  if (m) { const p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
  m = /^color\(srgb ([^)]+)\)$/.exec(x);
  if (m) { const p = m[1].split(/[\s/]+/).filter(Boolean).map(parseFloat); return [p[0] * 255, p[1] * 255, p[2] * 255, p.length > 3 ? p[3] : 1]; }
  return null;
}
function relMistura(f, b) { return [0, 1, 2].map((i) => f[i] * f[3] + b[i] * (1 - f[3])).concat(1); }
function relLuz(c) { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }
function relContraste(a, b) { const x = relLuz(a), y = relLuz(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
/* o contraste do texto com o fundo de verdade; null = não dá para saber (imagem, degradê, cor que não sei ler) */
function relContrasteDe(el, st) {
  const cor = relCor(st.color);
  if (!cor) return null;
  const camadas = [];
  let e = el, base = null;
  while (e && e.nodeType === 1) {
    const s = e === el ? st : relEstilo(e);
    if (s.backgroundImage && s.backgroundImage !== "none") return null;
    const c = relCor(s.backgroundColor);
    if (!c) return null;
    if (c[3] >= 0.99) { base = c; break; }
    if (c[3] > 0) camadas.push(c);
    e = e.parentElement;
  }
  if (!base) base = [255, 255, 255, 1];
  const fundo = camadas.reverse().reduce((b, c) => relMistura(c, b), base);
  return relContraste(relMistura(cor, fundo), fundo);
}
const REL_NA_LINHA = /^(?:B|I|EM|STRONG|SPAN|MARK|CODE|SMALL|SUB|SUP|U|S|KBD|BR|WBR|A|#text)$/;
function relControle(el) {
  const g = el.tagName, p = (el.getAttribute && el.getAttribute("role")) || "";
  if (g === "BUTTON" || /^(?:button|tab|menuitem|switch|option)$/.test(p)) return "botão";
  if (g === "SUMMARY") return "dobra";
  if (g === "SELECT") return "lista";
  if (g === "TEXTAREA") return "campo";
  if (g === "INPUT") return /^(?:checkbox|radio)$/.test(el.type) ? "marca" : el.type === "hidden" || el.type === "file" ? "" : "campo";
  if (g === "A" && (el.getAttribute("href") || el.onclick)) return "link";
  return "";
}
function relAtr(el, a) { try { return el.getAttribute(a) || ""; } catch (e) { return ""; } }
function relPrincipal(el) { const c = el.classList; return !!c && c.contains("btn") && ["btn-azul", "btn-verde", "btn-roxo", "btn-ciano"].some((x) => c.contains(x)); }
function relCorta(a, b) { return { top: Math.max(a.top, b.top), left: Math.max(a.left, b.left), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) }; }

/* O RETRATO: uma linha por texto, botão ou campo, na ordem da tela, com "à vista" ou não. Só lê; não muda nada. */
function relRetrato(raiz) {
  const W = window.innerWidth || 0, H = window.innerHeight || 0;
  const toque = W <= 600 || (typeof matchMedia === "function" && (() => { try { return matchMedia("(pointer:coarse)").matches; } catch (e) { return false; } })());
  const alvo = toque ? 36 : 24;
  const r = { tela: relIdDaTela(raiz), nome: relNome(raiz), q: new Date().toISOString(), W, H, toque, linhas: [], dobras: [], cortados: [], pequenos: [], apagados: [], largos: [], rola: null, nos: 0, parou: false, falhas: 0 };
  const ini = Date.now(), tela = { top: 0, left: 0, right: W || 1e6, bottom: H || 1e6 };
  const vista = (ret, clip) => {
    const c = relCorta(ret, clip), area = Math.max(0, c.right - c.left) * Math.max(0, c.bottom - c.top);
    const todo = (ret.right - ret.left) * (ret.bottom - ret.top);
    if (todo <= 0) return "sim";                    /* sem medida não dá para dizer que está escondido */
    return area >= todo * 0.6 ? "sim" : area > 0 ? "parte" : "nao";
  };
  const por = (el, st, clip, dados) => {
    const ret = el.getBoundingClientRect(), v = vista(ret, clip);
    const l = Object.assign({ v, falta: v === "nao" ? Math.round(ret.top >= clip.bottom ? ret.top - clip.bottom : ret.bottom <= clip.top ? ret.bottom - clip.top : 0) : 0 }, dados);
    r.linhas.push(l);
    if (v === "nao") return l;
    const w = Math.round(ret.right - ret.left), h = Math.round(ret.bottom - ret.top);
    if (l.c && l.c !== "dobra" && l.c !== "link" && w && h) {
      let mw = w, mh = h;
      if (l.c === "marca" && el.closest) { const lb = el.closest("label"); if (lb) { const x = lb.getBoundingClientRect(); mw = Math.round(x.right - x.left); mh = Math.round(x.bottom - x.top); } }
      if (mw < alvo || mh < alvo) r.pequenos.push({ l, w: mw, h: mh });
    }
    if (l.p.length && !l.off) {
      const corta = (st.overflowX === "hidden" && el.scrollWidth > el.clientWidth + 1) || (st.overflowY === "hidden" && el.scrollHeight > el.clientHeight + 3);
      if (corta) r.cortados.push(l);
      const k = relContrasteDe(el, st), px = parseFloat(st.fontSize) || 13;
      const min = px >= 24 || (px >= 18.6 && (parseInt(st.fontWeight, 10) || 400) >= 700) ? 3 : 4.5;
      if (k && k < min) r.apagados.push({ l, k: Math.round(k * 10) / 10, min });
    }
    return l;
  };
  /* os textos de um pedaço que só tem letras e enfeites; null = tem blocos ou botões dentro */
  const pecas = (el, L) => {
    const f = Array.from(el.childNodes || []);
    if (!f.length) { const s = String(el.textContent || "").trim(); if (s) L.push(s); return L; }
    for (const n of f) {
      if (n.nodeType === 3) { const s = String(n.nodeValue || n.textContent || "").trim(); if (s) L.push(s); continue; }
      if (n.nodeType !== 1 || n.hidden) continue;
      if (!REL_NA_LINHA.test(n.tagName) || relControle(n)) return null;
      const st = relEstilo(n);
      if (st.display === "none" || st.visibility === "hidden") continue;
      if (/^(?:block|flex|grid)$/.test(st.display || "")) return null;
      if (!pecas(n, L)) return null;
    }
    return L;
  };
  const todas = (el) => { const L = []; const vai = (e) => { const f = Array.from(e.childNodes || []); if (!f.length && e.nodeType === 1) { const s = String(e.textContent || "").trim(); if (s) L.push(s); } f.forEach((n) => { if (n.nodeType === 3) { const s = String(n.nodeValue || n.textContent || "").trim(); if (s) L.push(s); } else if (n.nodeType === 1 && !n.hidden && !/^(?:SVG|SCRIPT|STYLE)$/i.test(n.tagName) && relEstilo(n).display !== "none") vai(n); }); }; vai(el); return L; };
  const anda = (el, clip) => {
    if (!el || el.nodeType !== 1 || r.parou) return;
    if (++r.nos > REL_NOS_MAX || Date.now() - ini > REL_MS_MAX) { r.parou = true; return; }
    if (/^(?:SCRIPT|STYLE|TEMPLATE|NOSCRIPT|SVG|CANVAS|OPTION)$/i.test(el.tagName)) return;
    if (el.tagName === "DIALOG" && el !== raiz && !(el.open && relEncaixada(el))) return;
    if (el.hidden) {
      /* um menu fechado: o que tem dentro também conta, porque a pessoa só o descobre tocando */
      if (relAtr(el, "role") === "menu" && Array.from(el.children || []).length) r.dobras.push({ rot: "menu", p: [], itens: Array.from(el.children || []).filter((x) => !x.hidden).map((x) => todas(x)) });
      return;
    }
    const st = relEstilo(el);
    if (st.display === "none" || st.visibility === "hidden" || st.opacity === "0") return;
    /* a caixa de marcar e o rótulo dela são uma coisa só */
    if (el.tagName === "LABEL") { let cx = null; try { cx = el.querySelector("input[type=checkbox]") || el.querySelector("input[type=radio]"); } catch (e) {} if (cx) { anda(cx, clip); return; } }
    const c = relControle(el);
    if (c) {
      const campo = c === "campo" || c === "lista" || c === "marca";
      let p = campo ? [] : todas(el);
      const dica = relAtr(el, "aria-label") || relAtr(el, "title") || relAtr(el, "placeholder");
      if (!campo && !p.some((x) => /[\p{L}\p{N}]/u.test(x)) && dica) p = p.concat("(" + dica + ")");
      if (campo) {
        if (c === "marca") { let lb = null; try { lb = el.closest("label"); } catch (e) {} p = lb ? todas(lb) : dica ? [dica] : []; } else if (dica) p = [dica];
      }
      const est = [];
      if (el.disabled) est.push("desligado");
      if (c === "marca") est.push(el.checked ? "marcada" : "desmarcada");
      const lig = relAtr(el, "aria-pressed") === "true" || relAtr(el, "aria-selected") === "true" || relAtr(el, "aria-checked") === "true" || !!(el.classList && ["mat-ligado", "ativo", "sel"].some((x) => el.classList.contains(x)));
      if (lig) est.push("ligado");
      const ab = relAtr(el, "aria-expanded");
      if (ab) est.push(ab === "true" ? "aberto" : "fechado");
      if (campo && c !== "marca") est.push(String(el.value || "") ? "preenchido" : "vazio");
      por(el, st, clip, { c, p, est, lig, off: !!el.disabled, pr: relPrincipal(el) });
      return;
    }
    let dentro = clip;
    if (el !== document.body && el !== document.documentElement) {
      if (st.position === "fixed") dentro = tela;
      if (/(?:auto|scroll|hidden|clip)/.test((st.overflowY || "") + (st.overflowX || ""))) dentro = relCorta(dentro, el.getBoundingClientRect());
      const sobra = (el.scrollHeight || 0) - (el.clientHeight || 0);
      if (/(?:auto|scroll)/.test(st.overflowY || "") && sobra > 40 && (!r.rola || sobra > r.rola.sobra)) r.rola = { sobra, h: el.clientHeight, topo: Math.round(el.scrollTop || 0) };
      if (/(?:auto|scroll)/.test(st.overflowX || "") && (el.scrollWidth || 0) > (el.clientWidth || 0) + 4) r.largos.push({ id: el.id || String(el.className || "").split(" ")[0] || el.tagName.toLowerCase(), sobra: el.scrollWidth - el.clientWidth });
    }
    if (el.tagName === "DETAILS" && !el.open) {
      const f = Array.from(el.children || []), sm = f.find((x) => x.tagName === "SUMMARY");
      if (sm) anda(sm, dentro);
      r.dobras.push({ rot: sm ? "" : "(sem título)", p: sm ? todas(sm) : [], itens: f.filter((x) => x !== sm).map((x) => todas(x)).filter((x) => x.length) });
      return;
    }
    const L = pecas(el, []);
    if (L) { if (L.length) por(el, st, dentro, { c: /^H[1-6]$/.test(el.tagName) ? "título" : "", p: L, est: [], lac: false }); return; }
    Array.from(el.childNodes || []).forEach((n) => {
      if (n.nodeType === 3) { const s = String(n.nodeValue || n.textContent || "").trim(); if (s) por(el, st, dentro, { c: "", p: [s], est: [] }); } else anda(n, dentro);
    });
  };
  try { anda(raiz, tela); } catch (e) { r.falhas++; try { reg("ERRO", "relatar: não li a tela inteira", (e && e.message) || String(e)); } catch (x) {} }
  if (relEhPagina(raiz)) { const d = document.documentElement || {}, sobra = (d.scrollHeight || 0) - (H || d.clientHeight || 0); if (sobra > 40 && (!r.rola || sobra > r.rola.sobra)) r.rola = { sobra, h: H, topo: Math.round(window.scrollY || 0) }; }
  try { const f = REL_FICHAS[r.tela]; if (f) r.ficha = f(); } catch (e) { r.falhas++; try { reg("ERRO", "relatar: não expliquei os números", (e && e.message) || String(e)); } catch (x) {} }
  return r;
}
/* a última janela fechada: o conteúdo ainda está lá; ela é posta no lugar só durante a medida, sem abrir de verdade */
function relRetratoFechada(id) {
  const d = $(id);
  if (!d || d.open) return d ? relRetrato(d) : null;
  const antes = d.getAttribute("style");
  try {
    d.style.position = "fixed"; d.style.inset = "0"; d.style.margin = "auto";
    d.setAttribute("open", "");
    const r = relRetrato(d);
    r.fechada = true;
    return r;
  } finally {
    d.removeAttribute("open");
    if (antes === null) d.removeAttribute("style"); else d.setAttribute("style", antes);
  }
}

/* ---------------- os números explicados, tela por tela ---------------- */
const REL_FICHAS = {
  dlgEsteira: () => {
    if (aprEx) return { n: ["a tela mostra o EXEMPLO: as propostas são de mentira e não contam na fila; de verdade há " + estAgora().length + " esperando"], ck: [], filtro: ["exemplo"] };
    const nomes = { precisa: "que precisam de você", depois: "deixadas para depois" };
    const nome = (g) => (nomes[g] || t("est_t_" + g)).toLowerCase();
    const soma = (L) => L.join(" + ");
    const n = [], ck = [], agora = estAgora(), pend = estPendentes();
    const c = {};
    agora.forEach((p) => { const g = estGrupo(p); c[g] = (c[g] || 0) + 1; });
    n.push(agora.length + " decisões = " + (soma(Object.keys(c).map((g) => c[g] + " de “" + nome(g) + "”")) || "nenhuma"));
    n.push(agora.reduce((s, p) => s + p.itens.length, 0) + " itens = " + (soma(agora.map((p) => p.itens.length)) || "0") + " (um número por decisão)");
    if (pend.length > agora.length) n.push((pend.length - agora.length) + " deixadas para depois não entram nas contas acima");
    n.push((estLista.length - pend.length) + " já decididas (o app guarda as " + EST_HIST_MAX + " últimas)");
    { const R = recLer(), cm = R.filter((x) => x.m).length; if (R.length) n.push(R.length + " itens recusados lembrados, " + cm + " com motivo (o app guarda até " + REC_MAX + "; não voltam iguais)"); }
    estVisiveis().filter((p) => p.estado === "pendente").forEach((p, i) => {
      const av = p.itens.filter((x) => (x.avisos || []).length), sim = estEscolhidos(p).length, cod = {};
      av.forEach((x) => x.avisos.forEach((a) => { const x1 = relSoDoApp(estAvisoTxt(a)); cod[x1] = (cod[x1] || 0) + 1; }));
      n.push("decisão " + (i + 1) + " na lista (" + nome(estGrupo(p)) + ", feita " + (p.autor ? "por " + (p.autor.tipo || "?") : estDoApp(p) ? "por app" : "sem autor registrado") + "): " + p.itens.length + (p.itens.length === 1 ? " item, " : " itens, ") + sim + (sim === 1 ? " marcado" : " marcados") + " para entrar, " + av.length + " com alerta"
        + (av.length ? " (" + Object.keys(cod).map((k) => k + ": " + cod[k]).join(", ") + ")" : "") + (!estEstaAberta(p) && (estVarios(p) || av.length) ? "; ainda não aberta, o botão é “Conferir”" : ""));
      if (estVarios(p) && estEstaAberta(p) && !estUm) { const q = estItensDaAba(p), k = estConta(p);
        n.push("decisão " + (i + 1) + " aberta na aba “" + (q.aba === "com" ? "Com alerta" : "Sem alerta") + "”: " + Math.min(q.L.length, estMostra[p.id] || EST_ITENS) + " de " + q.L.length + " itens à mostra; a barra de baixo diz " + k.sim + " para entrar, " + k.nao + " recusados, " + k.depois + " para depois"); }
    });
    const livres = estAba === "espera" && !estUm && !estDaBarra() ? estSemAlerta() : [];
    if (livres.length) n.push("o botão do rodapé aceita " + livres.length + (livres.length === 1 ? " decisão" : " decisões") + " sem alerta, com " + livres.reduce((s, p) => s + estEscolhidos(p).length, 0) + " itens");
    return { n, ck, filtro: ["aba: " + (estAba === "espera" ? "esperando" : "decididas"), estFiltro ? "tipo: " + nome(estFiltro) : "", estAutor ? "filtro “De quem” ligado" : "", estUm ? "uma por vez" : ""].filter(Boolean) };
  },
};

/* ---------------- escrever ---------------- */
function relChecagens(r, mostra) {
  const L = [], nome = (l) => "“" + mostra(l).slice(0, 70) + "”", b = r.linhas.filter((l) => l.pr && !l.off);
  const fora = b.filter((l) => l.v === "nao"), ve = b.filter((l) => l.v !== "nao");
  if (b.length && !ve.length) L.push("o botão principal está fora da vista: " + nome(fora[0]));
  if (ve.length > 1) L.push(ve.length + " botões principais à vista ao mesmo tempo: " + ve.slice(0, 4).map(nome).join(", "));
  if (r.cortados.length) L.push(r.cortados.length + (r.cortados.length === 1 ? " texto cortado: " : " textos cortados: ") + r.cortados.slice(0, 4).map(nome).join(", "));
  if (r.pequenos.length) L.push(r.pequenos.length + (r.pequenos.length === 1 ? " alvo menor" : " alvos menores") + " que " + (r.toque ? 36 : 24) + " px: " + r.pequenos.slice(0, 4).map((x) => nome(x.l) + " (" + x.w + "×" + x.h + ")").join(", "));
  if (r.apagados.length) L.push(r.apagados.length + " com pouco contraste: " + r.apagados.slice(0, 4).map((x) => nome(x.l) + " (" + String(x.k).replace(".", ",") + ":1, o mínimo é " + String(x.min).replace(".", ",") + ":1)").join(", "));
  if (r.largos.length) L.push("precisa rolar para o lado em: " + r.largos.slice(0, 3).map((x) => x.id + " (" + x.sobra + " px)").join(", "));
  if (r.rola && r.rola.h && r.rola.sobra > r.rola.h * 3) L.push("tela longa: o conteúdo ocupa " + String(Math.round((r.rola.sobra + r.rola.h) / r.rola.h * 10) / 10).replace(".", ",") + " alturas da área que rola");
  return L.concat((r.ficha && r.ficha.ck) || []);
}
function relMedidas(r) {
  const c = (f) => r.linhas.filter(f).length;
  return { botoes: c((l) => l.c === "botão" && l.v !== "nao"), vista: c((l) => l.v !== "nao"), fora: c((l) => l.v === "nao"), checagens: relChecagens(r, () => "").length };
}
/* o relatório anterior da mesma tela, guardado em Melhorias: é o que deixa comparar antes e depois */
function relAnterior(tela) { return relLista().filter((m) => m.tela === tela && m.medidas).sort((a, b) => String(b.q).localeCompare(String(a.q)))[0] || null; }
function relQuando(iso) {
  const d = new Date(iso), p = (x) => String(x).padStart(2, "0");
  return isNaN(d.getTime()) ? "?" : p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear() + " " + p(d.getHours()) + ":" + p(d.getMinutes());
}
/* opc = { chips: [...], comentario, textos: bool } */
function relMontar(r, opc) {
  const o = opc || {}, S = [];
  const limpa = o.textos ? (x) => String(x).replace(/\s+/g, " ").trim() : (x) => relSoDoApp(x);
  const mostra = (l) => l.p.map(limpa).join(" ").replace(/(\[texto de \d+ letras?\])(?: \1)+/g, "$1");
  const linha = (l) => "- " + (l.c ? "[" + l.c + (l.pr ? " principal" : "") + "] " : "") + (mostra(l) || "(sem nome)") + (l.est && l.est.length ? " (" + l.est.join(", ") + ")" : "");
  /* linhas iguais seguidas viram uma, com a conta */
  const junta = (L, max, extra) => {
    const s = [];
    L.forEach((l) => { const x = linha(l) + (extra ? extra(l) : ""); const u = s[s.length - 1]; if (u && u.x === x) u.n++; else s.push({ x, n: 1 }); });
    return s.slice(0, max).map((u) => u.x + (u.n > 1 ? " ×" + u.n : "")).concat(s.length > max ? ["- … e mais " + (s.length - max) + " linhas"] : []);
  };
  const tema = (document.documentElement && relAtr(document.documentElement, "data-theme")) || (document.body && relAtr(document.body, "data-theme")) || (() => { try { return localStorage.getItem("eac_theme") || ""; } catch (e) { return ""; } })();
  S.push("RELATÓRIO DE TELA — EasyAnkiCards " + (typeof VERSAO !== "undefined" ? VERSAO : "?"), "");
  S.push("1. A TELA", "- Tela: " + r.nome + " (" + r.tela + ")", "- Quando: " + relQuando(r.q), "- Tamanho: " + r.W + "×" + r.H + (r.toque ? ", celular ou toque" : ", computador") + (tema ? "; tema " + tema : "") + "; idioma " + (typeof LANG !== "undefined" ? LANG : "?"));
  if (r.ficha && r.ficha.filtro) S.push("- Estado: " + r.ficha.filtro.join("; "));
  const lig = r.linhas.filter((l) => l.lig);
  if (lig.length) S.push("- Ligado agora: " + lig.slice(0, 10).map(mostra).join("; "));
  if (r.rola && r.rola.h) S.push("- Rolagem: há mais " + r.rola.sobra + " px além dos " + r.rola.h + " px à vista; " + (r.rola.topo ? "rolada " + r.rola.topo + " px" : "no começo"));
  if (r.fechada) S.push("- Medida depois de fechada: a rolagem aparece no começo.");
  if (r.parou) S.push("- Tela muito grande: li só as primeiras " + r.nos + " partes.");
  if (r.falhas) S.push("- Uma parte não pôde ser lida (o erro está no Diagnóstico).");
  S.push("", "2. O QUE A PESSOA DISSE", "- O que atrapalhou: " + ((o.chips || []).map((c) => t("rel_c_" + c)).join(", ") || "não marcou nada"), "- Comentário: " + (String(o.comentario || "").trim() || "nenhum"));
  S.push("", "3. OS NÚMEROS, EXPLICADOS", ...(r.ficha && r.ficha.n.length ? r.ficha.n.map((x) => "- " + x) : ["- Esta tela ainda não explica os próprios números."]));
  const ck = relChecagens(r, mostra);
  S.push("", "4. CHECAGENS AUTOMÁTICAS", ...(ck.length ? ck.map((x) => "- " + x) : ["- Nada encontrado."]));
  const ant = relAnterior(r.tela);
  if (ant) {
    const a = ant.medidas, m = relMedidas(r), par = (n, x, y) => n + ": " + x + " → " + y;
    S.push("", "5. EM COMPARAÇÃO COM O ÚLTIMO RELATÓRIO GUARDADO (versão " + ant.versao + ", " + relQuando(ant.q) + ")", "- " + [par("botões à vista", a.botoes, m.botoes), par("itens à vista", a.vista, m.vista), par("itens fora da vista", a.fora, m.fora), par("checagens com problema", a.checagens, m.checagens)].join("; "));
  }
  S.push("", "O QUE ESTÁ À VISTA, NA ORDEM DA TELA", ...junta(r.linhas.filter((l) => l.v !== "nao"), REL_VISTA_MAX, (l) => (l.v === "parte" ? " (cortado pela borda)" : "")));
  const fora = r.linhas.filter((l) => l.v === "nao");
  S.push("", "FORA DA VISTA (PRECISA ROLAR)", ...(fora.length ? junta(fora, REL_FORA_MAX) : ["- Nada."]));
  if (r.dobras.length) S.push("", "FECHADO (SÓ APARECE AO TOCAR)", ...r.dobras.slice(0, 20).map((d) => "- " + (d.rot || d.p.map(limpa).join(" ")) + ": " + (d.itens.length <= 8 ? d.itens.map((i) => i.map(limpa).join(" ")).join("; ").slice(0, 300) : d.itens.length + " itens")));
  S.push("", "TEXTOS DA PESSOA: " + (o.textos ? "incluídos a pedido" : "ocultos (aparecem como [texto de N letras])"));
  const fim = ["", "PEDIDO À IA", "Avalie esta tela para quem estuda para concurso e quer entender tudo rápido.", "- Separe o que é fato (está neste relatório) do que é suposição sua.", "- Não peça o que a tela já faz: confira as listas acima antes.", "- Para cada problema, diga onde está, por que atrapalha e a mudança mais simples.", "- Comece pelo que a pessoa disse e pelas checagens. Mostre no máximo 5 mudanças, em ordem de importância.", "- O texto não mostra a aparência; se precisar, peça uma captura da tela."].join("\n");
  let txt = relMascarar(S.join("\n"));
  if (txt.length + fim.length > REL_TXT_MAX) txt = txt.slice(0, REL_TXT_MAX - fim.length - 40) + "\n… (cortado: a tela tem muito texto)";
  return txt + "\n" + fim;
}

/* ---------------- a janela ---------------- */
function relOpcoes() { return { chips: REL_CHIPS.filter((c) => relEscolhas.has(c)), comentario: ($("relComentario") || {}).value || "", textos: !!($("chkRelTextos") || {}).checked }; }
function relPintar() {
  if (!relAtual) return;
  const cx = $("relChips");
  if (cx) {
    cx.innerHTML = "";
    REL_CHIPS.forEach((c) => {
      const sim = relEscolhas.has(c);
      const b = relBt((sim ? "✓ " : "") + t("rel_c_" + c), "btn-min pia-chip" + (sim ? " rel-chip-sim" : ""), () => { if (relEscolhas.has(c)) relEscolhas.delete(c); else relEscolhas.add(c); relPintar(); try { $("relChip_" + c).focus(); } catch (e) {} }, "relChip_" + c);
      b.setAttribute("aria-pressed", sim ? "true" : "false");
      cx.append(b);
    });
  }
  relPrevia();
}
function relPrevia() {
  if (!relAtual) return;
  relTexto = relMontar(relAtual, relOpcoes());
  if ($("relPre")) $("relPre").textContent = relTexto;
}
/* r = o retrato já tirado (o Diagnóstico tira o da janela fechada); sem ele, mede a tela de cima */
function relAbrir(r) {
  if ($("dlgRelatar") && $("dlgRelatar").open) return false;
  relAtual = r && r.linhas ? r : relRetrato(relRaizAtual());
  relEscolhas = new Set();
  if ($("relComentario")) $("relComentario").value = "";
  if ($("chkRelTextos")) $("chkRelTextos").checked = false;
  if ($("relQual")) $("relQual").textContent = t("rel_qual", { t: relAtual.nome, v: typeof VERSAO !== "undefined" ? VERSAO : "" });
  relPintar();
  try { reg("RELATAR", "relatório da tela aberto", relAtual.tela + " · " + relAtual.linhas.length + " linhas, " + relAtual.nos + " partes"); } catch (e) {}
  abrirModal("dlgRelatar");
  return true;
}
/* aviso: o texto do aviso na tela (vazio = a própria janela já avisa); sem ele, é um relatório da tela */
async function relCopiar(txt, id, aviso) {
  try {
    await navigator.clipboard.writeText(txt);
    if (id) confirmarBotao(id, "diag_copiado");
    if (aviso !== "") toastMsg(t(aviso || "rel_copiou"), 5000);
    try { reg("RELATAR", aviso === undefined ? "relatório copiado" : "pedido copiado", txt.length + " letras"); } catch (e) {}
    return true;
  } catch (e) {
    try { reg("ERRO", "relatar: não copiei", (e && e.message) || String(e)); } catch (x) {}
    abrirTextoSimples(t("rel_copie_mao"), txt);
    return false;
  }
}
function relArquivo() { const d = new Date(relAtual.q), p = (x) => String(x).padStart(2, "0"); return "easyankicards-tela-" + relAtual.tela.replace(/[^\w]+/g, "-") + "-" + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes()) + ".txt"; }
function relBaixar() {
  const nome = relArquivo();
  try {
    (window.baixarArquivo || baixarArquivo)(relTexto, nome, "text/plain;charset=utf-8");
    confirmarBotao("btnRelBaixar", "diag_baixado");
    toastMsg(t("est_baixei", { a: nome }), 5000);
    try { reg("RELATAR", "relatório baixado", nome); } catch (e) {}
    return nome;
  } catch (e) {
    try { reg("ERRO", "relatar: não baixei", (e && e.message) || String(e)); } catch (x) {}
    abrirTextoSimples(t("rel_copie_mao"), relTexto);
    return "";
  }
}

/* ---------------- Melhorias ---------------- */
function relLista() { try { const L = JSON.parse(localStorage.getItem(REL_CHAVE) || "[]"); return Array.isArray(L) ? L.filter((m) => m && m.id && typeof m.rel === "string") : []; } catch (e) { return []; } }
function relGravar(L) {
  try { localStorage.setItem(REL_CHAVE, JSON.stringify(L)); return true; } catch (e) {
    try { reg("ERRO", "Melhorias: não gravei", (e && e.message) || String(e)); } catch (x) {}
    return false;
  }
}
function relAbertas() { return relLista().filter((m) => m.estado !== "resolvida"); }
function relGuardar() {
  if (!relAtual) return "";
  const L = relLista(), o = relOpcoes();
  while (L.length >= REL_MAX) {
    const i = L.reduce((a, m, k) => (m.estado === "resolvida" && (a < 0 || String(m.q) < String(L[a].q)) ? k : a), -1);
    if (i < 0) { toastMsg(t("rel_cheia", { n: REL_MAX }), 7000); try { reg("AVISO", "Melhorias cheia", L.length + " abertas"); } catch (e) {} return ""; }
    L.splice(i, 1);
  }
  const m = { id: "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), q: relAtual.q, versao: typeof VERSAO !== "undefined" ? VERSAO : "", tela: relAtual.tela, nome: relAtual.nome, chips: o.chips, comentario: relMascarar(o.comentario).trim().slice(0, 2000), rel: relTexto, medidas: relMedidas(relAtual), estado: "aberta" };
  L.push(m);
  if (!relGravar(L)) { toastMsg(t("rel_nao_gravou"), 7000); return ""; }
  confirmarBotao("btnRelGuardar", "rel_guardado");
  toastMsg(t("rel_guardou"), 6000);
  try { reg("RELATAR", "guardado em Melhorias", m.tela + " · " + (m.chips.join(", ") || "sem marca")); } catch (e) {}
  relPintarDiag();
  return m.id;
}
function relMudar(id) {
  const L = relLista(), m = L.find((x) => x.id === id);
  if (!m) return false;
  const res = m.estado !== "resolvida";
  m.estado = res ? "resolvida" : "aberta";
  if (res) { m.rq = new Date().toISOString(); m.rv = typeof VERSAO !== "undefined" ? VERSAO : ""; } else { delete m.rq; delete m.rv; }
  if (!relGravar(L)) { toastMsg(t("rel_nao_gravou"), 7000); return false; }
  toastMsg(t(res ? "rel_resolveu" : "rel_reabriu"), 4000);
  try { reg("RELATAR", "melhoria " + m.estado, m.tela); } catch (e) {}
  relPintarDiag();
  return true;
}
async function relApagar(id) {
  const m = relLista().find((x) => x.id === id);
  if (!m || !(await uiConfirm(t("rel_apagar_conf", { t: m.nome, d: relQuando(m.q) })))) return false;
  if (!relGravar(relLista().filter((x) => x.id !== id))) { toastMsg(t("rel_nao_gravou"), 7000); return false; }
  toastMsg(t("rel_apagou"), 4000);
  try { reg("RELATAR", "melhoria apagada", m.tela); } catch (e) {}
  relPintarDiag();
  return true;
}
function relTextoAbertas() { return relAbertas().map((m, i) => "=== MELHORIA " + (i + 1) + " ===\n" + m.rel).join("\n\n"); }

/* no Diagnóstico: "Reportar" a tela de trás e a última janela fechada, e a lista */
function relPintarDiag() {
  const bts = $("relDiagBts"), cx = $("relDiagLista");
  if (!bts || !cx) return;
  bts.innerHTML = "";
  const atras = relRaizAtual(), ult = $(relUltimaFechada);
  bts.append(relBt("📝 " + t("rel_bt_tela", { t: relNome(atras) }), "btn-min", () => relAbrir(relRetrato(atras)), "btnRelAtras"));
  if (ult && !ult.open && ult !== atras) bts.append(relBt("📝 " + t("rel_bt_tela", { t: relNome(ult) }), "btn-min", () => {
    let r = null;
    try { r = relRetratoFechada(ult.id); } catch (e) { try { reg("ERRO", "relatar: não medi a janela fechada", (e && e.message) || String(e)); } catch (x) {} }
    if (r && r.linhas.length) relAbrir(r); else toastMsg(t("rel_vazia"), 6000);
  }, "btnRelUltima"));
  const L = relLista(), ab = L.filter((m) => m.estado !== "resolvida").length;
  if ($("relDiagTit")) $("relDiagTit").textContent = t("rel_lista_tit", { a: ab, r: L.length - ab });
  cx.innerHTML = "";
  if (!L.length) { cx.append(relEl("p", "nota", t("rel_lista_vazia"))); return; }
  if (ab > 1) cx.append(relBt(t("rel_copiar_todas", { n: ab }), "btn-min", () => relCopiar(relTextoAbertas(), "btnRelTodas"), "btnRelTodas"));
  L.sort((a, b) => (a.estado === "resolvida") - (b.estado === "resolvida") || String(b.q).localeCompare(String(a.q))).forEach((m) => {
    const res = m.estado === "resolvida", li = relEl("div", "rel-item" + (res ? " rel-item-ok" : "")), tx = relEl("div", "rel-item-tx");
    const cab = relEl("div", "rel-item-cab");
    cab.append(relEl("b", "", m.nome), relEl("span", "rel-selo" + (res ? " rel-selo-ok" : ""), t(res ? "rel_st_resolvida" : "rel_st_aberta", { v: m.rv || "" })));
    tx.append(cab, relEl("div", "rel-sutil", relQuando(m.q) + " · v" + m.versao + ((m.chips || []).length ? " · " + m.chips.map((c) => t("rel_c_" + c)).join(", ") : "")));
    if (m.comentario) tx.append(relEl("div", "rel-coment", m.comentario));
    const ac = relEl("div", "rel-item-ac");
    ac.append(relBt(t("rel_copiar"), "btn-min", () => relCopiar(m.rel, "btnRelCop_" + m.id), "btnRelCop_" + m.id), relBt(t(res ? "rel_reabrir" : "rel_resolver"), "btn-min", () => relMudar(m.id), "btnRelRes_" + m.id), relBt(t("rel_apagar"), "btn-min btn-min-perigo", () => relApagar(m.id), "btnRelApa_" + m.id));
    li.append(tx, ac);
    cx.append(li);
  });
}

function relTecla(ev) {
  if (!ev || !ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.repeat) return false;
  if (ev.code !== "KeyR" && String(ev.key || "").toLowerCase() !== "r") return false;
  if (ev.preventDefault) ev.preventDefault();
  return relAbrir();
}
function relIniciar() {
  const liga = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  liga("btnRelX", () => $("dlgRelatar").close());
  liga("btnRelCopiar", () => relCopiar(relTexto, "btnRelCopiar"));
  liga("btnRelGuardar", () => relGuardar());
  liga("btnRelBaixar", () => relBaixar());
  liga("btnEstRelatar", () => { try { estMenu(false); } catch (e) {} relAbrir(); });
  if ($("relComentario")) $("relComentario").oninput = relPrevia;
  if ($("chkRelTextos")) $("chkRelTextos").onchange = relPrevia;
  if (document.addEventListener) {
    document.addEventListener("keydown", relTecla);
    document.addEventListener("close", (ev) => { const d = ev && ev.target; if (d && d.tagName === "DIALOG" && d.id && REL_FORA.indexOf(d.id) < 0 && !relEncaixada(d)) relUltimaFechada = d.id; }, true);
  }
}
