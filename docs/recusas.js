/* =====================================================================
 * POR QUE VOCÊ RECUSOU, e o que o agente fica sabendo (19.319.0)
 *
 * A recusa vale na hora; o motivo é opcional e vem depois, em um toque. Ele serve a três leitores:
 *   a pessoa       "Decididas" mostra, item por item, o que entrou, o que entrou com ajuste e o que foi recusado, e por quê
 *   o agente       esteira.resultado devolve a mesma coisa (e o texto final do que foi ajustado)
 *   a próxima IA   o "Pedir à IA" do tópico leva as recusas, com o motivo
 *
 * A LISTA CURTA (eac_recusas). O histórico da esteira guarda só as últimas decididas; a lista guarda, de cada item recusado,
 * a assinatura, o motivo e um trecho. É ela que impede o mesmo item de voltar IGUAL. Uma versão corrigida tem outra
 * assinatura e entra normalmente.
 *
 * REGRAS
 *  1. Sem motivo, nada trava: a recusa já foi feita.
 *  2. Só a pessoa tira um item da lista (devolvendo a recusada para a esteira).
 *  3. Pergunta da IA e lei que falta não entram na lista: recusar uma delas é "agora não", e não "isto está errado".
 *  4. O que o próprio app achou não pede motivo: não há IA do outro lado para ler.
 * ===================================================================== */
const REC_CHAVE = "eac_recusas";
const REC_MAX = 400;             /* itens recusados lembrados; cheia, sai o mais antigo */
const REC_TX = 180;              /* o trecho guardado de cada um */
const REC_POR_ITEM = 3;          /* até aqui o motivo é por item; acima, um para todos (e "Dizer item por item") */
const REC_PEDIDO = 20;           /* recusas que vão no pedido à IA */
const REC_FORA = ["ajuda", "lei_nova"];
/* os motivos que fazem sentido para cada tipo; "outro" abre um campo */
const REC_MOTIVOS = ["errado", "ja_tenho", "mal_escrito", "nao_cai", "outro"];
const REC_DO_TIPO = { cartao_alterado: ["prefiro", "errado", "mal_escrito", "outro"], lugar: ["prefiro", "errado", "outro"],
  lei: ["errado", "nao_cai", "outro"], edital: ["errado", "prefiro", "outro"], assunto: ["errado", "outro"], pasta: ["prefiro", "errado", "outro"] };

function recMotivosDe(tipo) { return REC_DO_TIPO[tipo] || REC_MOTIVOS; }
function recLer() { try { const L = JSON.parse(localStorage.getItem(REC_CHAVE) || "[]"); return Array.isArray(L) ? L.filter((x) => x && x.a) : []; } catch (e) { return []; } }
function recGravar(L) {
  try { localStorage.setItem(REC_CHAVE, JSON.stringify(L.slice(-REC_MAX))); return true; }
  catch (e) { try { reg("ERRO", "recusas: não consegui guardar a lista", (e && e.message) || String(e)); } catch (x) {} return false; }
}
function recMotivoTxt(m) { return !m || !m.m ? "" : m.m === "outro" ? m.x || t("rec_m_outro_sem") : t("rec_m_" + m.m).toLowerCase(); }

/* ---------------- o que identifica um item ---------------- */
function recLimpo(x) { return String(x || "").replace(/\s+/g, " ").trim(); }
/* o texto como o agente mandou (o ajuste da pessoa não muda quem ele é), sem as etiquetas, que o app põe */
function recTexto(tipo, it) {
  const s = it.original || it.depois;
  if (it.forma === "cartao") return estBlocos(s).map((b) => { const p = lixCartaoPartes(b.bloco); return [p.frente, p.verso, p.extra].filter(Boolean).join(" → "); }).join("\n") || String(s || "");
  if (it.forma === "questao") { const q = it.dado || {}; return [q.enunciado, (q.opcoes || []).map((o) => o.letra + ") " + o.txt).join(" "), q.gabarito, q.comentario].filter(Boolean).join(" → "); }
  /* do resumo, só o que é novo: o resto é o texto que já estava lá */
  if (tipo === "resumo") { const era = new Set(String(it.antes || "").split("\n")); return String(s || "").split("\n").filter((l) => l.trim() && !era.has(l)).join("\n"); }
  if (it.forma === "lugar") return recLimpo(cqRevelado((estBlocos(it.bloco)[0] || { card: {} }).card)) + " → " + it.depois;
  if (it.forma === "campo") return (it.onde || "") + ": " + it.depois;
  return String(s || "");
}
/* o tópico a que ele pertence ("" quando não tem um) */
function recTopico(dados, it) { return String((dados && dados.chave) || (it.dado && it.dado.chave) || it.chave || (it.forma === "lei" ? it.k : "") || ""); }
function recAssina(tipo, dados, onde, it) {
  const alvo = tipo === "lei" ? ((dados || {}).lei || "") + "|" + it.k : tipo === "repetido" ? "" : tipo === "edital" ? onde + "|" + it.k : tipo === "cartao_alterado" || tipo === "lugar" ? it.k + "|" + String((dados && dados.chave) || "") : recTopico(dados, it);
  return cqHash([tipo, alvo, tipo === "lei" ? "" : recLimpo(recTexto(tipo, it))].join("¦"));
}

/* ---------------- a lista ---------------- */
function recGuardar(p, itens) {
  if (REC_FORA.indexOf(p.tipo) >= 0 || p.tipo === "repetido") return;     /* os repetidos têm a lista deles (cqIgnorar) */
  const novos = itens.map((it) => ({ a: recAssina(p.tipo, p.dados, p.onde, it), tipo: p.tipo, ch: recTopico(p.dados, it), tx: estCorta(recTexto(p.tipo, it), REC_TX), q: new Date().toISOString() }));
  const as = new Set(novos.map((x) => x.a));
  recGravar(recLer().filter((x) => !as.has(x.a)).concat(novos));
}
function recTirar(p, itens) {
  const as = new Set(itens.map((it) => recAssina(p.tipo, p.dados, p.onde, it)));
  const L = recLer(), F = L.filter((x) => !as.has(x.a));
  if (F.length !== L.length) recGravar(F);
}
/* separa de um plano o que a pessoa já recusou igual. { plano (ou null, se não sobrou nada), fora: [{ item, motivo }] } */
function recSeparar(tipo, plano) {
  if (REC_FORA.indexOf(tipo) >= 0 || tipo === "repetido") return { plano, fora: [] };
  const L = recLer();
  if (!L.length) return { plano, fora: [] };
  const m = new Map(L.map((x) => [x.a, x])), fora = [];
  const itens = plano.itens.filter((it) => {
    const x = m.get(recAssina(tipo, plano.dados, plano.onde, it));
    if (x) fora.push({ item: estCorta(recTexto(tipo, it), REC_TX), motivo: recMotivoTxt(x) || t("rec_sem_motivo") });
    return !x;
  });
  if (!fora.length) return { plano, fora };
  if (!itens.length) return { plano: null, fora };
  return { fora, plano: Object.assign({}, plano, { itens, titulo: estTituloPara({ tipo, titulo: plano.titulo, dados: plano.dados, itens: plano.itens }, itens) }) };
}
/* o motivo, na proposta e na lista. motivos = { k: { m, x } }; m vazio tira o motivo */
async function recMotivar(id, motivos) {
  let alvo = null;
  const ok = await estMudar((lista) => {
    const p = lista.find((x) => x.id === id);
    if (!p || p.estado !== "recusada") return false;
    p.motivos = Object.assign({}, p.motivos);
    Object.keys(motivos).forEach((k) => {
      const v = motivos[k];
      if (!v || !v.m) delete p.motivos[k]; else p.motivos[k] = v.m === "outro" ? { m: "outro", x: String(v.x || "").trim().slice(0, 300) } : { m: v.m };
    });
    alvo = p;
    return true;
  });
  if (!ok) return false;
  const L = recLer();
  alvo.itens.forEach((it) => {
    if (!(it.k in motivos)) return;
    const x = L.find((y) => y.a === recAssina(alvo.tipo, alvo.dados, alvo.onde, it));
    if (!x) return;
    const v = alvo.motivos[it.k];
    delete x.m; delete x.x;
    if (v) Object.assign(x, v);
  });
  recGravar(L);
  try { reg("ESTEIRA", "motivo da recusa", alvo.titulo + " · " + (Object.keys(motivos).map((k) => recMotivoTxt(alvo.motivos[k])).filter((v, i, a) => v && a.indexOf(v) === i).join(", ") || "retirado")); } catch (e) {}
  return true;
}

/* ---------------- o resultado, item por item ---------------- */
/* "entrou" | "entrou_ajustado" | "recusado" | "depois" | "esperando" | "fora" (aceitas de antes da 19.318.0, que não dividiam) */
function recSituacao(p, it) {
  if (p.estado === "recusada") return "recusado";
  if (p.estado === "pendente") return p.adiada ? "depois" : "esperando";
  if ((p.aceitos || []).indexOf(it.k) < 0) return "fora";
  return it.ajustado ? "entrou_ajustado" : "entrou";
}
/* as partes da mesma proposta (aceitar em parte divide): a de origem e as que saíram dela */
function recFamilia(p) { const raiz = p.de || p.id; return estLista.filter((x) => x.id === raiz || x.de === raiz); }
function recFamiliaTxt(p) {
  const c = {};
  const F = recFamilia(p).filter((x) => x.id !== p.id);
  F.forEach((x) => x.itens.forEach((it) => { let s = recSituacao(x, it); if (s === "entrou_ajustado") s = "entrou"; c[s] = (c[s] || 0) + 1; }));
  const L = ["entrou", "recusado", "depois", "esperando"].filter((s) => c[s]).map((s) => estN("rec_fam_" + s, c[s]));
  return L.length ? t("rec_fam", { l: L.join(", ") }) : "";
}
/* para o agente */
function recResultado(p) {
  return p.itens.map((it) => {
    const s = recSituacao(p, it), r = { item: estCorta(recTexto(p.tipo, it), 300), resultado: s };
    if (s === "recusado") { const m = (p.motivos || {})[it.k]; r.motivo = recMotivoTxt(m) || null; }
    if (it.ajustado) r.textoFinal = it.depois;
    if (it.impedido && p.estado === "pendente") r.impedido = t("est_imp_" + it.impedido);
    return r;
  });
}
function recDoTopico(chave, tipos) {
  const n = matChaveNormal(chave);
  return recLer().filter((x) => x.ch && matChaveNormal(x.ch) === n && (!tipos || tipos.indexOf(x.tipo) >= 0)).reverse();
}
/* o trecho do "Pedir à IA": o que não repetir, e por quê */
function recParaPedido(chave, partes) {
  const tipos = [].concat(partes.cartoes ? ["cartao_novo", "cartao_alterado"] : [], partes.questoes ? ["questao"] : [], partes.resumo ? ["resumo"] : []);
  const L = recDoTopico(chave, tipos).slice(0, REC_PEDIDO);
  return L.length ? t("rec_pedido") + "\n" + L.map((x) => "- " + (recMotivoTxt(x) ? "[" + recMotivoTxt(x) + "] " : "") + x.tx.replace(/\s+/g, " ")).join("\n") : "";
}

/* ---------------- a tela: o motivo ---------------- */
let recAgora = null;     /* { ids: [propostas recusadas agora], porItem } */
let recMudando = "";     /* em "Decididas", o item com os motivos abertos */
function recPede(p) { return !!p && p.estado === "recusada" && REC_FORA.indexOf(p.tipo) < 0 && p.tipo !== "repetido" && !estDoApp(p) && !(p.autor && p.autor.tipo === "app"); }
function recPerguntar(ids) { const L = ids.filter((id) => recPede(estDe(id))); recAgora = L.length ? { ids: L, porItem: false } : null; return !!recAgora; }

/* os motivos em botões: tocar guarda na hora; tocar de novo tira. alvos = [{ p, k }] (vários = um motivo para todos) */
function recChipsEl(alvos, id, aoMudar) {
  const cx = estEl("div", "esr-esc"), p0 = alvos[0].p;
  cx.setAttribute("role", "group"); cx.setAttribute("aria-label", t("rec_rot"));
  const de = (a) => ((estDe(a.p.id) || a.p).motivos || {})[a.k];
  const comum = () => { const v = de(alvos[0]); return v && alvos.every((a) => { const w = de(a); return w && w.m === v.m && (w.x || "") === (v.x || ""); }) ? v : null; };
  const poe = async (v) => {
    const por = {};
    alvos.forEach((a) => { (por[a.p.id] = por[a.p.id] || {})[a.k] = v; });
    for (const pid of Object.keys(por)) await recMotivar(pid, por[pid]);
    pinta();
    if (aoMudar) aoMudar();
  };
  let abre = false;
  const bts = recMotivosDe(p0.tipo).map((m) => {
    const b = estBt(t("rec_m_" + m), "btn-min esr-esc-bt", () => {
      const v = comum(), ligado = v && v.m === m;
      if (m === "outro" && !ligado) { abre = true; pinta(); try { cp.focus(); } catch (e) {} return poe({ m: "outro", x: cp.value }); }
      abre = false;
      return poe(ligado ? null : { m });
    }, id + "_" + m);
    b.dataset.v = m;
    return b;
  });
  const cp = document.createElement("input");
  cp.type = "text"; cp.id = id + "_tx"; cp.className = "esr-ajuste esr-rec-outro"; cp.maxLength = 300; cp.placeholder = t("rec_outro_ph"); cp.setAttribute("aria-label", t("rec_outro_ph"));
  cp.value = (comum() || {}).x || "";
  cp.onchange = () => poe({ m: "outro", x: cp.value });
  const pinta = () => {
    const v = comum();
    bts.forEach((b) => { const sim = !!v && b.dataset.v === v.m; b.setAttribute("aria-pressed", sim ? "true" : "false"); b.classList.toggle("esr-esc-sim", sim); });
    cp.hidden = !(abre || (v && v.m === "outro"));
  };
  pinta();
  cx.append(...bts, cp);
  return cx;
}
function recPainelEl() {
  const r = recAgora;
  if (!r || estAba !== "espera") return null;
  const ps = r.ids.map(estDe).filter(recPede), alvos = [].concat(...ps.map((p) => p.itens.map((it) => ({ p, k: it.k, it }))));
  if (!alvos.length) { recAgora = null; return null; }
  const el = estEl("div", "esr-faixa esr-rec-painel");
  el.setAttribute("role", "status");
  const n = alvos.length, cartoes = ps.every((p) => /^cartao_/.test(p.tipo));
  el.append(estEl("span", "esr-faixa-tx", ""));
  el.children[0].append(estEl("b", "", estN(cartoes ? "rec_foi_cartao" : "rec_foi_item", n)), " ", estEl("span", "", t("rec_quer")));
  const x = estBt("✖", "dlg-x", () => { recAgora = null; estPintarLista(); }, "btnRecX");
  x.setAttribute("aria-label", t("help_close")); el.append(x);
  /* o mesmo motivo só serve para todos quando são do mesmo tipo */
  const mesmos = ps.every((p) => p.tipo === ps[0].tipo), corpo = estEl("div", "esr-rec-corpo");
  if (n > REC_POR_ITEM && !r.porItem && mesmos) {
    corpo.append(estEl("div", "esr-sutil", t("rec_para_todos", { n })), recChipsEl(alvos, "recT"));
  } else alvos.forEach((a, i) => {
    const l = estEl("div", "esr-rec-item");
    l.append(estEl("div", "", estCorta(recTexto(a.p.tipo, a.it), 160)), recChipsEl([a], "recI" + i));
    corpo.append(l);
  });
  const ac = estEl("div", "esr-acoes");
  ac.append(estBt(t("rec_pronto"), "btn-min btn-min-ok", () => { recAgora = null; estPintarLista(); try { toastMsg(t(recTemMotivo(ps) ? "rec_guardado" : "est_recusada"), 4000); } catch (e) {} }, "btnRecPronto"));
  if (n > REC_POR_ITEM && mesmos) ac.append(estBt(t(r.porItem ? "rec_um_so" : "rec_por_item"), "btn-min", () => { r.porItem = !r.porItem; estPintarLista(); }, "btnRecPorItem"));
  ac.append(estBt(t("rec_desfazer"), "btn-min", async () => {
    const ids = r.ids.slice(); recAgora = null;
    for (const id of ids) await estVoltar(id);
    estPintar();
    try { toastMsg(estN("rec_voltou", n), 4000); } catch (e) {}
  }, "btnRecDesfazer"));
  corpo.append(ac);
  el.append(corpo);
  return el;
}
function recTemMotivo(ps) { return ps.some((p) => Object.keys((estDe(p.id) || p).motivos || {}).length > 0); }

/* o selo de cada item em "Decididas" */
function recSeloEl(p, it) {
  const s = recSituacao(p, it), m = s === "recusado" ? recMotivoTxt((p.motivos || {})[it.k]) : "";
  return estEl("span", "esr-selo" + (/^entrou/.test(s) ? " esr-aplicada" : s === "recusado" ? " esr-recusada" : ""), m ? t("rec_s_recusado_m", { m }) : t("rec_s_" + s));
}
/* "Dizer o motivo" / "Mudar o motivo", em "Decididas": quem deixou passar na hora diz depois */
function recMudarEl(p, it) {
  if (!recPede(p)) return [];
  const ch = p.id + "|" + it.k, tem = !!(p.motivos || {})[it.k], id = "recD_" + p.id + "_" + it.k;
  if (recMudando !== ch) return [estBt(t(tem ? "rec_mudar" : "rec_dizer"), "btn-min", () => { recMudando = ch; estPintarLista(); }, id)];
  return [recChipsEl([{ p, k: it.k }], id), estBt(t("rec_pronto"), "btn-min btn-min-ok", () => { recMudando = ""; estPintarLista(); }, id + "_ok")];
}
/* o estado na linha fechada: "recusada: conteúdo errado" */
function recEstadoTxt(p) {
  const s = t("est_st_" + (p.tipo === "ajuda" && p.estado === "aplicada" ? "respondida" : p.estado)), m = p.estado === "recusada" ? recResumoTxt(p) : "";
  return m ? s + ": " + estCorta(m, 80) : s;
}
/* os motivos da proposta, sem repetir */
function recResumoTxt(p) { return p.itens.map((it) => recMotivoTxt((p.motivos || {})[it.k])).filter((v, i, a) => v && a.indexOf(v) === i).join(", "); }
