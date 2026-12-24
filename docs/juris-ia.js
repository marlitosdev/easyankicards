/* =====================================================================
 * A IA DIRETO PELO APP, NA JURISPRUDÊNCIA (v18.97.0) — opcional, desligado por padrão
 *
 * Os pedidos à IA da jurisprudência eram todos copiar-e-colar: copiar o pedido, abrir uma IA, colar, copiar a
 * resposta, voltar, colar. O app já guarda uma chave do Gemini (vizinhos.js), mas a tela dela promete que a chave
 * serve SÓ para comparar os nomes dos tópicos. Por isso:
 *  · é OPCIONAL e desligado: a pessoa liga na tela da chave, que diz o que vai ao Google;
 *  · nada muda no caminho de sempre: o botão "🤖 Perguntar ao Gemini agora" fica AO LADO do copiar, e a resposta cai
 *    na MESMA caixa de "colar a resposta" — a conferência de sempre acontece antes de qualquer gravação;
 *  · a tela diz o que está acontecendo (⏳ consultando… N s, com Cancelar), há tempo-limite, e cada erro tem nome
 *    (chave recusada, cota, rede, tempo) — e sempre lembra que o copiar-e-colar continua funcionando;
 *  · as páginas em que a IA pesquisou aparecem como links para conferir — nunca são gravadas no campo "fonte"
 *    (o endereço que a busca devolve é um redirecionamento temporário do Google, não a página do tribunal).
 * ===================================================================== */
const JUR_IA_CH = "eac_jur_ia_direta";
/* (19.330.0) conferido em 24/12/2026: o 2.5 foi desligado pelo Google; o 3.8 e o 3.6 têm plano gratuito. O apelido "latest"
 * fica por último, para o dia em que os dois saírem. O próximo só é tentado quando a conta não tem o modelo, ou ele está sem
 * limite ou ocupado: cada modelo tem o limite dele. */
const JUR_IA_MODELOS = ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-flash-latest"];
const JUR_IA_TEMPO = 120000;
let jurIaEmCurso = null;   /* { ctrl, inicio, cancelado } — uma consulta por vez */

function jurIaLigada() { try { return localStorage.getItem(JUR_IA_CH) === "1"; } catch (e) { return false; } }
function jurIaLigar(sim) { try { if (sim) localStorage.setItem(JUR_IA_CH, "1"); else localStorage.removeItem(JUR_IA_CH); } catch (e) {} return jurIaLigada(); }
function jurIaPronta() { return jurIaLigada() && typeof vzChaveApi === "function" && !!vzChaveApi(); }

/* o erro com nome: chave_recusada · permissao · cota · servidor · rede · tempo · cancelado · sem_resposta · modelo */
function jurIaErro(cod, det) { const e = new Error(cod); e.codigo = cod; e.detalhe = det || ""; return e; }
/* (19.330.0) o que o Google disse ao negar por limite: { limite: "dia" | "minuto" | "" (não disse), espera: segundos ou 0 } */
function jurIaCota(er, msg) {
  const D = Array.isArray(er.details) ? er.details.filter(Boolean) : [];
  const tudo = [er.code, er.status, msg].concat(...D.map((x) => [x.reason].concat((x.violations || []).map((v) => [v.quotaId, v.quotaMetric].join(" "))))).join(" ");
  const em = D.map((x) => String(x.retryDelay || "")).find(Boolean) || (/retry in ([\d.]+)\s*s/i.exec(msg) || [])[1];
  return { limite: /per_?day|quota_exceeded/i.test(tudo) ? "dia" : /per_?minute|rate_limit_exceeded|too_many_requests/i.test(tudo) ? "minuto" : "", espera: Math.ceil(parseFloat(em) || 0) };
}

/* PERGUNTA AO GEMINI. opc.busca liga a busca do Google (para conferir em fontes oficiais). Devolve { texto, fontes, modelo }.
 * A chave vai no cabeçalho (não na URL, que fica em registros de rede). */
async function jurIaPerguntar(pedido, opc) {
  const o = opc || {};
  const chave = o.chave || (typeof vzChaveApi === "function" ? vzChaveApi() : "");
  if (!chave) throw jurIaErro("sem_chave");
  /* window.fetch (o mesmo fetch no navegador): assim o teste consegue pôr um Gemini de mentira no lugar */
  const buscar = typeof window !== "undefined" && window && typeof window.fetch === "function" ? window.fetch.bind(window) : (typeof fetch === "function" ? fetch : null);
  if (!buscar) throw jurIaErro("rede");
  if (jurIaEmCurso) throw jurIaErro("ocupado");
  const ctrl = typeof AbortController === "function" ? new AbortController() : null;
  const em = { ctrl, inicio: Date.now(), cancelado: false };
  /* (v18.99.0) o consumo: anotado no aparelho, sem o texto do pedido */
  const anota = (ev) => { try { if (typeof iacRegistrar === "function") iacRegistrar(Object.assign({ modulo: o.modulo || "JURIS", busca: !!o.busca, ms: Date.now() - em.inicio }, ev)); } catch (e) {} };
  jurIaEmCurso = em;
  let tempoEsgotado = false;
  const timer = setTimeout(() => { tempoEsgotado = true; try { if (ctrl) ctrl.abort(); } catch (e) {} }, o.tempo || JUR_IA_TEMPO);
  try {
    /* (19.131.0) opc.anexos = [{ mime, base64 }]: o arquivo vai ANTES do texto do pedido (é como o modelo lê melhor) */
    const partes = (o.anexos || []).filter((a) => a && a.base64).map((a) => ({ inline_data: { mime_type: a.mime || "application/pdf", data: a.base64 } }));
    partes.push({ text: String(pedido || "") });
    /* (19.330.0) opc.antes = [{ pedi, veio }]: o que já foi dito, para pedir a continuação. Sem "temperature": do 3.5 em diante o
     * Google manda tirar */
    const corpo = { contents: [].concat(...(o.antes || []).map((x) => [{ role: "user", parts: [{ text: x.pedi }] }, { role: "model", parts: [{ text: x.veio }] }]), { role: "user", parts: partes }) };
    if (o.busca) corpo.tools = [{ google_search: {} }];
    let r = null, modelo = "", cheio = null;
    for (const m of (o.modelos || JUR_IA_MODELOS)) {
      modelo = m;
      try {
        r = await buscar("https://generativelanguage.googleapis.com/v1beta/models/" + m + ":generateContent", {
          method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": chave },
          body: JSON.stringify(corpo), signal: ctrl ? ctrl.signal : undefined,
        });
      } catch (e) {
        if (em.cancelado) throw jurIaErro("cancelado");
        /* o primeiro já tinha dito que não dava: é isso que a pessoa precisa saber, e não a queda do segundo */
        if (cheio && !tempoEsgotado) break;
        anota({ modelo: m, ok: false, status: 0, erro: tempoEsgotado ? "tempo" : "rede" });
        if (tempoEsgotado) throw jurIaErro("tempo");
        throw jurIaErro("rede", String(e && e.message || e));
      }
      /* modelo que a conta não tem, sem limite agora ou ocupado: tenta o próximo */
      if (r && [404, 429, 503].indexOf(r.status) >= 0) { if (r.status !== 404 && !cheio) cheio = { r, m }; continue; }
      cheio = null;
      break;
    }
    if (!r) throw jurIaErro("rede");
    /* nenhum atendeu: vale o que disse o primeiro que existe */
    if (cheio) { r = cheio.r; modelo = cheio.m; }
    if (!r.ok) {
      let er = {};
      try { const d = await r.json(); er = (d && d.error) || {}; } catch (e) {}
      const st = r.status || 0, msg = String(er.message || "");
      anota({ modelo, ok: false, status: st, erro: st === 429 ? "cota" : st >= 500 ? "servidor" : "rede" });
      /* o 401 é sempre a chave: as novas, começadas em "AQ.", são recusadas assim, e não com 400 */
      const cod = st === 404 ? "modelo" : st === 401 || ([400, 403].indexOf(st) >= 0 && /api key/i.test(msg)) ? "chave_recusada" : st === 403 ? "permissao" : st === 429 ? "cota" : st >= 500 ? "servidor" : "rede";
      throw Object.assign(jurIaErro(cod, st + (msg ? " · " + msg : "")), st === 429 ? jurIaCota(er, msg) : {});
    }
    const d = await r.json();
    const cand = (d && d.candidates && d.candidates[0]) || null;
    /* os tokens que o Google cobra: entrada, saída e o "pensamento" (cobrado como saída) */
    const um = (d && d.usageMetadata) || {};
    anota({ modelo: (d && d.modelVersion) || modelo, ok: true, status: r.status || 200,
      tkIn: +um.promptTokenCount || 0, tkOut: (+um.candidatesTokenCount || 0) + (+um.thoughtsTokenCount || 0),
      busca: !!(o.busca && cand && cand.groundingMetadata) });
    const texto = cand && cand.content && (cand.content.parts || []).map((p) => p.text || "").join("\n").trim();
    if (!texto) throw jurIaErro("sem_resposta", cand && cand.finishReason ? String(cand.finishReason) : "");
    const fontes = ((cand.groundingMetadata && cand.groundingMetadata.groundingChunks) || [])
      .map((c) => c && c.web ? { titulo: String(c.web.title || ""), url: String(c.web.uri || "") } : null)
      .filter((f) => f && /^https?:\/\//.test(f.url));
    /* (19.125.0) "fim": por que a resposta terminou (STOP, MAX_TOKENS…) — quem pede textos longos precisa saber do corte */
    return { texto, fontes, modelo, fim: String((cand && cand.finishReason) || "") };
  } finally {
    clearTimeout(timer);
    if (jurIaEmCurso === em) jurIaEmCurso = null;
  }
}
function jurIaCancelar() {
  const em = jurIaEmCurso;
  if (!em) return false;
  em.cancelado = true;
  try { if (em.ctrl) em.ctrl.abort(); } catch (e) {}
  return true;
}

/* O BOTÃO, para qualquer pedido: opc = { id, pedido(): string|Promise<string>, destino: id da caixa da resposta,
 * depois(): o leitor de sempre, busca: bool, rotulo: para o registro }. Sem a chave ou sem ligar: um link discreto para
 * configurar (abre a tela da chave). */
function jurIaBotao(opc) {
  const box = document.createElement("span");
  box.className = "jur-ia-box";
  if (opc.id) box.id = opc.id;
  if (!jurIaPronta()) {
    const a = document.createElement("button");
    a.type = "button";
    a.className = "btn-min jur-ia-config";
    a.id = (opc.id || "jurIa") + "_config";
    a.textContent = t("jur_ia_config");
    a.title = t("jur_ia_config_aj");
    a.onclick = () => { if (typeof vzAbrirChave === "function") vzAbrirChave(); };
    box.append(a);
    return box;
  }
  const b = document.createElement("button");
  b.type = "button";
  b.className = "btn-min btn-min-ok jur-ia-bt";
  b.id = (opc.id || "jurIa") + "_bt";
  b.textContent = t("jur_ia_btn");
  const comBusca = () => (typeof opc.busca === "function" ? !!opc.busca() : !!opc.busca);
  b.title = t(comBusca() ? "jur_ia_btn_aj_busca" : "jur_ia_btn_aj");
  const cancelar = document.createElement("button");
  cancelar.type = "button";
  cancelar.className = "btn-min";
  cancelar.id = (opc.id || "jurIa") + "_cancelar";
  cancelar.textContent = t("jur_ia_cancelar");
  cancelar.hidden = true;
  cancelar.onclick = () => jurIaCancelar();
  const st = document.createElement("span");
  st.className = "nota jur-ia-status";
  st.id = (opc.id || "jurIa") + "_status";
  st.setAttribute("role", "status");
  st.setAttribute("aria-live", "polite");
  const fontes = document.createElement("span");
  fontes.className = "nota jur-ia-fontes";
  fontes.id = (opc.id || "jurIa") + "_fontes";
  b.onclick = async () => {
    let pedido = "";
    try { pedido = await opc.pedido(); } catch (e) { pedido = ""; }
    if (!pedido) return null;
    b.disabled = true;
    cancelar.hidden = false;
    fontes.textContent = "";
    const inicio = Date.now();
    const busca = comBusca();
    const msgEspera = () => t(busca ? "jur_ia_esperando_busca" : "jur_ia_esperando", { s: Math.round((Date.now() - inicio) / 1000) });
    st.className = "nota jur-ia-status esperando";
    st.textContent = msgEspera();
    const relogio = setInterval(() => { st.textContent = msgEspera(); }, 1000);
    try { reg("JURIS", "Gemini direto: consulta", (opc.rotulo || "") + " · " + pedido.length + " caracteres" + (busca ? " · com busca" : "")); } catch (e) {}
    try {
      const r = await jurIaPerguntar(pedido, { busca, modulo: opc.modulo });
      const caixa = $(opc.destino);
      if (caixa) { caixa.value = r.texto; try { if (caixa.oninput) caixa.oninput(); } catch (e) {} }
      st.className = "nota jur-ia-status ok";
      st.textContent = t("jur_ia_ok", { s: Math.round((Date.now() - inicio) / 1000) });
      if (r.fontes.length) {
        fontes.append(t("jur_ia_fontes") + " ");
        r.fontes.slice(0, 6).forEach((f, i) => {
          if (i) fontes.append(" · ");
          const a = document.createElement("a");
          a.href = f.url; a.target = "_blank"; a.rel = "noopener noreferrer";
          a.textContent = f.titulo || t("jur_ia_fonte_n", { n: i + 1 });
          fontes.append(a);
        });
      }
      try { reg("JURIS", "Gemini direto: resposta", (opc.rotulo || "") + " · " + r.texto.length + " caracteres · " + r.fontes.length + " fonte(s) · " + r.modelo); } catch (e) {}
      try { if (typeof opc.depois === "function") await opc.depois(r); } catch (e) {}
      return r;
    } catch (e) {
      const cod = (e && e.codigo) || "rede";
      st.className = "nota jur-ia-status erro";
      st.textContent = t("jur_ia_erro_" + cod) + (e && e.detalhe && cod !== "cancelado" ? " (" + e.detalhe + ")" : "") + " " + t("jur_ia_erro_rodape");
      try { reg("JURIS", "Gemini direto: falhou", (opc.rotulo || "") + " · " + cod + (e && e.detalhe ? " · " + e.detalhe : "")); } catch (e2) {}
      return null;
    } finally {
      clearInterval(relogio);
      b.disabled = false;
      cancelar.hidden = true;
    }
  };
  /* (v18.99.0) quantas consultas hoje, com o caminho para o painel */
  const cons = document.createElement("span");
  cons.className = "nota jur-ia-consumo";
  cons.id = (opc.id || "jurIa") + "_consumo";
  const pintarCons = () => {
    if (typeof iacResumo !== "function") return;
    cons.textContent = t("iac_linha", { n: iacResumo().hoje.n }) + " ";
    const a = document.createElement("button");
    a.type = "button"; a.className = "btn-link"; a.id = (opc.id || "jurIa") + "_verConsumo"; a.textContent = t("iac_ver");
    a.onclick = () => { if (typeof vzAbrirChave === "function") vzAbrirChave("consumo"); };
    cons.append(a);
  };
  pintarCons();
  const clique = b.onclick;
  b.onclick = async () => { const r = await clique(); pintarCons(); return r; };
  box.append(b, cancelar, st, fontes, cons);
  return box;
}

/* coloca (ou troca) o botão num lugar fixo da tela: o contêiner de id "lugar" */
function jurIaMontar(lugar, opc) {
  const cx = $(lugar);
  if (!cx) return null;
  cx.innerHTML = "";
  const el = jurIaBotao(opc);
  cx.append(el);
  return el;
}
