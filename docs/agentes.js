/* =====================================================================
 * AGENTES — quem propõe e o que cada agente pode propor (19.313.0)
 *
 * POR QUE EXISTE. O painel "Para conferir" recebia propostas sem dizer de onde vinham: de um agente que usa o app
 * (window.eac), da resposta que a pessoa colou do chat da IA, ou do próprio app (juntar repetidos, a virada do edital).
 * Agora cada proposta leva o AUTOR, e a pessoa escolhe, por agente, que TIPOS de proposta ele pode deixar.
 *
 * O AUTOR: { tipo: "agente" | "colada" | "gemini" | "app", nome }
 *   agente  chamou pela porta pública (window.eac). O nome é o que ELE diz ser (args.agente ou opc.agente): sem login,
 *           um agente pode mentir o nome — a tela diz isso. Sem nome, é o "Agente sem nome", que também tem permissões.
 *   colada  a resposta que a pessoa colou em "Pedir à IA" (pedir-ia.js, lei-etapas.js)
 *   app     o próprio app propondo (o padrão de quem chama eacExecutar por dentro)
 *
 * AS PERMISSÕES ("eac_agentes", no backup junto das preferências):
 *   { ag: { chave: { nome, primeiro, visto, bloq: [tipos], barrados: { tipo: n }, ultBarrado } } }
 *   Agente novo começa com tudo permitido, menos AG_BLOQ_NOVO (os tipos que mexem no edital e nas leis da biblioteca).
 *   Proposta de tipo bloqueado NÃO ENTRA: o agente recebe "sem_permissao" com o caminho para a pessoa liberar, a
 *   tentativa fica contada (a tela pergunta "Permitir?") e vai para o registro. Ler continua livre: não muda nada.
 *
 * ┌── MAPA DO ARQUIVO ───────────────────────────────────────────────┐
 * │ agLer, agGravar, agVisto   onde mora e o "visto agora"           │
 * │ agPermitido, agBarrar      a decisão de cada proposta            │
 * │ agAlternar, agPermitirBarrados, agDispensar   o que a tela muda  │
 * │ agAutorLimpo, agRotulo, agFiltroChave   o autor nas propostas    │
 * │ agResumo                   o que o agente pode (eac.permissoes)  │
 * │ agAbrir, agPintar          a tela (dlgAgentes)                   │
 * └──────────────────────────────────────────────────────────────────┘
 * ===================================================================== */
const AG_LOCAL = "eac_agentes";
const AG_BLOQ_NOVO = ["edital", "lei_nova"];
const AG_MAX = 30;                 /* agentes guardados; acima disto sai o visto há mais tempo */
const AG_NOME_MAX = 40;
const AG_VISTO_MS = 60000;         /* "visto" não é regravado a cada leitura: um agente em laço faria centenas de gravações */
const AG_AUTORES = ["agente", "colada", "gemini", "app"];

/* ---------------- onde mora ---------------- */
function agNomeLimpo(n) { return String(n == null ? "" : n).replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, AG_NOME_MAX); }
function agChave(n) { return agNomeLimpo(n).toLowerCase() || "-"; }
function agLer() {
  try {
    const o = JSON.parse(localStorage.getItem(AG_LOCAL) || "{}");
    return o && o.ag && typeof o.ag === "object" ? o : { ag: {} };
  } catch (e) { return { ag: {} }; }
}
function agGravar(o) {
  try { localStorage.setItem(AG_LOCAL, JSON.stringify(o)); return true; }
  catch (e) { try { reg("ERRO", "agentes: não gravei as permissões", (e && e.message) || String(e)); } catch (x) {} return false; }
}
/* (19.331.0) o programa Claude se apresentava como "claude-ai", e agora o app o chama de Claude. A ficha vem junto: o que a
 * pessoa tinha bloqueado continua bloqueado */
function agJuntarClaude(o) {
  const v = o.ag["claude-ai"], a = o.ag.claude;
  if (!v) return;
  if (a) a.bloq = Array.from(new Set((a.bloq || []).concat(v.bloq || []))); else o.ag.claude = Object.assign({}, v, { nome: "Claude" });
  delete o.ag["claude-ai"];
  agGravar(o);
  try { reg("AGENTES", "ficha de claude-ai agora é a de Claude", "bloqueados: " + (o.ag.claude.bloq.join(", ") || "nenhum")); } catch (e) {}
}
/* o agente (criado na primeira vez) e a marca de "visto agora"; devolve a ficha */
function agVisto(nome) {
  const o = agLer(), k = agChave(nome), agora = new Date().toISOString();
  if (k === "claude") agJuntarClaude(o);
  let a = o.ag[k];
  if (!a) {
    const ks = Object.keys(o.ag);
    if (ks.length >= AG_MAX) {
      const velho = ks.sort((x, y) => String(o.ag[x].visto).localeCompare(String(o.ag[y].visto)))[0];
      delete o.ag[velho];
    }
    a = o.ag[k] = { nome: agNomeLimpo(nome), primeiro: agora, visto: agora, bloq: AG_BLOQ_NOVO.slice(), barrados: {} };
    agGravar(o);
    try { reg("AGENTES", "agente novo: " + (a.nome || t("ag_sem_nome")), "bloqueados de início: " + AG_BLOQ_NOVO.join(", ")); } catch (e) {}
    return a;
  }
  if (Date.now() - Date.parse(a.visto || 0) > AG_VISTO_MS) { a.visto = agora; agGravar(o); }
  return a;
}
function agLista() {
  const o = agLer();
  return Object.keys(o.ag).map((k) => Object.assign({ chave: k }, o.ag[k])).sort((x, y) => String(y.visto).localeCompare(String(x.visto)));
}

/* ---------------- a decisão ---------------- */
function agPermitido(nome, tipo) { const a = agVisto(nome); return (a.bloq || []).indexOf(tipo) < 0; }
/* a proposta bloqueada: contada para a tela perguntar "Permitir?", e no registro */
function agBarrar(nome, tipo, comando) {
  const o = agLer(), k = agChave(nome), a = o.ag[k];
  if (!a) return;
  a.barrados = a.barrados || {};
  a.barrados[tipo] = (a.barrados[tipo] || 0) + 1;
  a.ultBarrado = new Date().toISOString();
  agGravar(o);
  try { reg("AGENTES", "proposta bloqueada: " + comando, (a.nome || t("ag_sem_nome")) + " · tipo " + tipo + " · " + a.barrados[tipo] + "ª vez"); } catch (e) {}
  try { if ($("dlgAgentes") && $("dlgAgentes").open) agPintar(); } catch (e) {}
}
/* o que o agente pode, para ele mesmo saber antes de tentar (eac.permissoes) */
function agResumo(nome) {
  const a = agVisto(nome), tipos = typeof EST_TIPOS !== "undefined" ? EST_TIPOS : [];
  return { agente: a.nome || t("ag_sem_nome"), pode: tipos.filter((x) => (a.bloq || []).indexOf(x) < 0), naoPode: tipos.filter((x) => (a.bloq || []).indexOf(x) >= 0),
    comoLiberar: t("ag_como_liberar") };
}

/* ---------------- o que a tela muda ---------------- */
function agMudar(chave, fn) {
  const o = agLer(), a = o.ag[chave];
  if (!a) return null;
  fn(a);
  agGravar(o);
  return a;
}
function agAlternar(chave, tipo) {
  let agora = false;
  const a = agMudar(chave, (x) => {
    x.bloq = x.bloq || [];
    const i = x.bloq.indexOf(tipo);
    if (i >= 0) { x.bloq.splice(i, 1); agora = true; if (x.barrados) delete x.barrados[tipo]; }
    else x.bloq.push(tipo);
  });
  if (!a) return;
  const nome = a.nome || t("ag_sem_nome"), tp = t("est_t_" + tipo);
  try { reg("AGENTES", agora ? "permitido" : "bloqueado", nome + " · " + tipo); } catch (e) {}
  try { toastMsg(t(agora ? "ag_permitiu" : "ag_bloqueou", { a: nome, t: tp }), 3000); } catch (e) {}
  agPintar();
}
/* o "Permitir?" do aviso: libera os tipos que foram barrados */
function agPermitirBarrados(chave) {
  let tipos = [];
  const a = agMudar(chave, (x) => {
    tipos = Object.keys(x.barrados || {});
    x.bloq = (x.bloq || []).filter((y) => tipos.indexOf(y) < 0);
    x.barrados = {};
  });
  if (!a) return;
  const nome = a.nome || t("ag_sem_nome");
  try { reg("AGENTES", "permitido pelo aviso", nome + " · " + tipos.join(", ")); } catch (e) {}
  try { toastMsg(t("ag_permitiu", { a: nome, t: tipos.map((x) => t("est_t_" + x)).join(", ") }) + " " + t("ag_reenviar"), 5000); } catch (e) {}
  agPintar();
}
function agDispensar(chave) {
  const a = agMudar(chave, (x) => { x.barrados = {}; });
  if (!a) return;
  try { reg("AGENTES", "aviso de bloqueio dispensado", a.nome || t("ag_sem_nome")); } catch (e) {}
  agPintar();
}

/* ---------------- o autor nas propostas ---------------- */
function agAutorLimpo(x) {
  if (!x || typeof x !== "object" || AG_AUTORES.indexOf(x.tipo) < 0) return null;
  return x.tipo === "agente" ? { tipo: "agente", nome: agNomeLimpo(x.nome) } : { tipo: x.tipo };
}
function agRotulo(autor) {
  if (!autor) return t("ag_sem_registro");
  if (autor.tipo === "agente") return "🤖 " + (autor.nome || t("ag_sem_nome"));
  return t(autor.tipo === "colada" ? "ag_colada" : autor.tipo === "gemini" ? "ag_gemini" : "ag_app");
}
/* para o filtro "De quem": o mesmo agente com o nome escrito de outro jeito ("claude", "Claude") é um só */
function agFiltroChave(p) {
  const a = p && p.autor;
  if (!a) return "sem";
  return a.tipo === "agente" ? "a:" + agChave(a.nome) : a.tipo;
}

/* ---------------- a tela ---------------- */
function agEl(tag, cls, txt) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt !== undefined && txt !== null) e.textContent = txt;
  return e;
}
function agBt(txt, cls, fn, id) {
  const b = agEl("button", cls, txt);
  b.type = "button"; b.onclick = fn;
  if (id) b.id = id;
  return b;
}
function agEsperando(chave) {
  try { return estPendentes().filter((p) => p.autor && p.autor.tipo === "agente" && agChave(p.autor.nome) === chave).length; }
  catch (e) { return 0; }
}
function agPintar() {
  const cx = $("agLista");
  if (!cx) return;
  cx.innerHTML = "";
  const L = agLista();
  if (!L.length) { cx.append(agEl("p", "nota ag-vazio", t("ag_vazio"))); return; }
  const tipos = typeof EST_TIPOS !== "undefined" ? EST_TIPOS : [];
  L.forEach((a, i) => {
    const s = agEl("section", "ag-it");
    s.id = "agIt_" + i;
    const cab = agEl("div", "ag-cab");
    const n = agEsperando(a.chave);
    let quando = "";
    try { quando = lixQuando(a.visto); } catch (e) { quando = String(a.visto || "").slice(0, 16).replace("T", " "); }
    cab.append(agEl("b", "", a.nome || t("ag_sem_nome")),
      agEl("span", "ag-sutil", [t("ag_visto", { q: quando }), t(n === 1 ? "ag_esperando1" : "ag_esperando", { n })].join(" · ")));
    s.append(cab);
    const tp = agEl("div", "ag-tipos");
    tipos.forEach((x) => {
      const pode = (a.bloq || []).indexOf(x) < 0;
      const b = agBt(t("est_t_" + x), "ag-tipo " + (pode ? "ag-sim" : "ag-nao"), () => agAlternar(a.chave, x), "btnAg_" + i + "_" + x);
      b.setAttribute("aria-pressed", pode ? "true" : "false");
      b.title = t(pode ? "ag_tipo_bloquear" : "ag_tipo_permitir");
      tp.append(b);
    });
    s.append(tp);
    const bar = Object.keys(a.barrados || {}).filter((x) => a.barrados[x] > 0);
    if (bar.length) {
      const nb = bar.reduce((z, x) => z + a.barrados[x], 0);
      const av = agEl("div", "ag-barrados");
      av.append(agEl("span", "", t(nb === 1 ? "ag_barrados1" : "ag_barrados", { n: nb, t: bar.map((x) => t("est_t_" + x)).join(", ") })),
        agBt(t("ag_permitir"), "btn-min", () => agPermitirBarrados(a.chave), "btnAgPermitir_" + i),
        agBt(t("ag_dispensar"), "btn-min", () => agDispensar(a.chave), "btnAgDispensar_" + i));
      s.append(av);
    }
    cx.append(s);
  });
}
function agAbrir() {
  if (!$("dlgAgentes")) return false;
  agPintar();
  try { pmPintar(); iamPintar(); } catch (e) {}
  abrirModal("dlgAgentes");
  try { reg("AGENTES", "tela aberta", agLista().length + " agente(s)"); } catch (e) {}
  return true;
}
function agIniciar() {
  const liga = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  liga("btnAgentesX", () => $("dlgAgentes").close());
  liga("btnAgVoltar", () => $("dlgAgentes").close());
  liga("btnEstAgentes", () => agAbrir());
}
