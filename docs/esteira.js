/* =====================================================================
 * A ESTEIRA — o que a IA propõe, esperando a sua avaliação (v19.295.0)
 *
 * POR QUE EXISTE. Um agente pode escrever dezenas de cartões, mudar outros de lugar e ligar leis em minutos. Gravar
 * direto deixaria a conferência para depois, e um erro da IA já estaria na revisão. Aqui o comando NÃO MUDA O MATERIAL:
 * ele deixa uma PROPOSTA, com "como era" e "como fica" de cada item. Só o aceite da pessoa, na tela, aplica.
 *
 * UMA PROPOSTA: { id, q, comando, args, tipo, titulo, onde, motivo, fonte, trabalho, estado, itens, recibo, aceitos }
 *   estado: "pendente" | "aplicada" | "recusada"
 *   item:   { k, forma, antes, depois, avisos: [{c, …}], marcado, … } — forma diz como a tela desenha
 *
 * ┌── MAPA DO ARQUIVO ───────────────────────────────────────────────┐
 * │ estLoja…, estMudar   onde mora (IndexedDB) e a fila de gravação  │
 * │ estPropor            guarda a proposta (repetida não entra)      │
 * │ estAceitar           confere de novo → cópia de antes → aplica   │
 * │ estRecusar, estVoltar, estDesfazer                               │
 * │ est…Cartao, estTextos…  ajudantes que os comandos usam           │
 * │ estAbrir, estPintar  a tela (dlgEsteira)                         │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * REGRAS DE OURO ao mexer aqui:
 *  1. NADA É APLICADO SEM O TOQUE DA PESSOA. estAceitar não está em window.eac, e nenhum comando a chama.
 *  2. CONFERIR DE NOVO NA HORA DO ACEITE. Entre propor e aceitar o material pode ter mudado: o item cujo original não é
 *     mais o mesmo é pulado e fica dito — nunca passa por cima da sua edição.
 *  3. TODO ACEITE TEM RECIBO. "Desfazer" devolve só o que aquela proposta mudou, e a proposta volta para a esteira.
 *  4. NO BACKUP VÃO SÓ AS PENDENTES ("eac_esteira" em BK_CHAVES). As decididas ficam neste aparelho: a aceita já está no
 *     material, e o recibo dela só serve para o texto daqui. Restaurar troca as pendentes pelas do arquivo; um arquivo
 *     antigo, sem essa parte, não mexe na fila.
 * ===================================================================== */
const EST_LOCAL = "eac_esteira";
const EST_IDB = "eac_idb_esteira";
const EST_HIST_MAX = 60;
const EST_PEND_MAX = 300;
const EST_TIPOS = ["cartao_novo", "cartao_alterado", "repetido", "lugar", "resumo", "questao", "lei"];
let estLista = [];
let estLojaUsada = null;
let estLida = false;           /* a fila já foi lida? Antes disso, o backup não pode dizer "nenhuma proposta" */
let _estGravando = null;       /* a gravação do restauro (bkAguardarGravacoes espera por ela) */
let estFila = Promise.resolve();
let estCopiaFeita = false;     /* uma cópia completa por conferência, e não uma por aceite */

/* ---------------- onde mora ---------------- */
function estLojaIdb() {
  const abrir = () => new Promise((ok, erro) => {
    const r = indexedDB.open(EST_IDB, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains("fila")) r.result.createObjectStore("fila"); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => erro(r.error || new Error("indexedDB"));
  });
  const tx = (modo, fn) => abrir().then((db) => new Promise((ok, erro) => {
    const x = db.transaction(["fila"], modo);
    const r = fn(x.objectStore("fila"));
    x.oncomplete = () => { db.close(); ok(r && r.result); };
    x.onerror = x.onabort = () => { db.close(); erro(x.error || new Error("indexedDB")); };
  }));
  return {
    ler: () => tx("readonly", (l) => l.get("lista")).then((v) => (Array.isArray(v) ? v : [])),
    gravar: (lista) => tx("readwrite", (l) => { l.put(lista, "lista"); return null; }),
  };
}
function estLojaLocal() {
  return {
    ler: async () => { try { const v = JSON.parse(localStorage.getItem(EST_LOCAL) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; } },
    gravar: async (lista) => { localStorage.setItem(EST_LOCAL, JSON.stringify(lista)); },
  };
}
function estLoja() {
  if (estLojaUsada) return estLojaUsada;
  let tem = false;
  try { tem = typeof indexedDB !== "undefined" && indexedDB !== null; } catch (e) {}
  estLojaUsada = tem ? estLojaIdb() : estLojaLocal();
  return estLojaUsada;
}
function estLojaDefinir(l) { estLojaUsada = l; }

/* as pendentes ficam todas; do histórico, só as mais novas (e o conteúdo pesado só enquanto dá para desfazer) */
function estPodar(lista) {
  const feitas = lista.filter((p) => p.estado !== "pendente").sort((a, b) => String(b.decidida).localeCompare(String(a.decidida)));
  const ficam = new Set(feitas.slice(0, EST_HIST_MAX).map((p) => p.id));
  return lista.filter((p) => p.estado === "pendente" || ficam.has(p.id));
}
/* lê de novo, muda, grava: uma de cada vez (outra aba pode ter mexido na fila) */
function estMudar(fn) {
  const vez = estFila.then(async () => {
    const lista = await estLoja().ler();
    const r = await fn(lista);
    const nova = estPodar(lista);
    await estLoja().gravar(nova);
    estLista = nova; estLida = true;
    estBotao();
    return r;
  });
  estFila = vez.catch(() => null);
  return vez;
}
async function estCarregar() {
  /* entra na fila: ler no meio de uma gravação traria a lista velha */
  const vez = estFila.then(() => estLoja().ler());
  estFila = vez.catch(() => null);
  try { estLista = await vez; estLida = true; } catch (e) { try { reg("ERRO", "esteira: não consegui ler a fila", (e && e.message) || String(e)); } catch (x) {} }
  estBotao();
  return estLista;
}
function estPendentes() { return estLista.filter((p) => p.estado === "pendente"); }
function estDe(id) { return estLista.find((p) => p.id === id) || null; }
function estDef(p) { return (typeof EAC_COMANDOS !== "undefined" && EAC_COMANDOS[p.comando]) || null; }

/* ---------------- backup ---------------- */
/* null = a fila já foi lida; senão, uma promessa que termina em no máximo 5 s, com ou sem a fila */
function estEsperarFila() {
  if (estLida) return null;
  let timer = null;
  const prazo = new Promise((ok) => { timer = setTimeout(() => {
    try { reg("ESTEIRA", "a fila não respondeu em 5 s", "o backup segue sem as propostas"); } catch (e) {}
    ok();
  }, 5000); });
  return Promise.race([estCarregar(), prazo]).then(() => clearTimeout(timer));
}
/* as pendentes, em texto (null = a fila ainda não foi lida: o arquivo sai sem essa parte, e não com "nenhuma") */
function estParaBackup() { return estLida ? JSON.stringify(estPendentes()) : null; }
function estServe(p) {
  return !!p && typeof p === "object" && !!p.id && EST_TIPOS.indexOf(p.tipo) >= 0 && !!estDef(p)
    && Array.isArray(p.itens) && p.itens.length > 0 && p.itens.every((x) => x && x.k);
}
/* o restauro: as pendentes passam a ser as do arquivo. As decididas daqui ficam, menos a que voltou a esperar */
function estRestaurar(doArquivo) {
  const boas = (Array.isArray(doArquivo) ? doArquivo : []).filter(estServe).slice(0, EST_PEND_MAX).map((p) => {
    const q = Object.assign({}, p, { estado: "pendente" });
    delete q.decidida; delete q.recibo; delete q.aceitos;
    return q;
  });
  const fora = (Array.isArray(doArquivo) ? doArquivo.length : 0) - boas.length;
  const ids = new Set(boas.map((p) => p.id));
  const trocar = (lista) => lista.filter((p) => p.estado !== "pendente" && !ids.has(p.id)).concat(boas);
  estLista = trocar(estLista); estLida = true; estMarc = {};
  estBotao();
  _estGravando = estMudar((lista) => { const nova = trocar(lista); lista.length = 0; nova.forEach((p) => lista.push(p)); })
    .catch((e) => { try { reg("ERRO", "esteira: não gravei as propostas do backup", (e && e.message) || String(e)); } catch (x) {} });
  try { reg("ESTEIRA", "propostas trazidas do backup", boas.length + " pendente(s)" + (fora > 0 ? " · " + fora + " não reconhecida(s) ficaram de fora" : "")); } catch (e) {}
}

/* ---------------- propor ---------------- */
function estAssinatura(comando, itens) {
  return comando + "|" + itens.map((x) => [x.k, x.depois, x.onde || ""].join("~")).join("|");
}
/* guarda a proposta; devolve { id } ou { repetida: id } ou { cheia: true } */
function estPropor(comando, tipo, plano, extras) {
  const x = extras || {};
  const ass = cqHash(estAssinatura(comando + "|" + (plano.onde || ""), plano.itens));
  return estMudar((lista) => {
    const pend = lista.filter((p) => p.estado === "pendente");
    const igual = pend.find((p) => p.ass === ass);
    if (igual) return { repetida: igual.id };
    if (pend.length >= EST_PEND_MAX) return { cheia: true };
    const p = {
      id: "e" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), q: new Date().toISOString(), ass,
      comando, tipo, titulo: plano.titulo || "", onde: plano.onde || "", dados: plano.dados || null,
      motivo: String(x.motivo || "").slice(0, 600), fonte: String(x.fonte || "").slice(0, 300), trabalho: String(x.trabalho || "").slice(0, 120),
      estado: "pendente", itens: plano.itens.map((it) => Object.assign({ avisos: [], marcado: !(it.avisos || []).length }, it)),
    };
    lista.push(p);
    try { reg("ESTEIRA", "proposta recebida: " + comando, p.titulo + " · " + p.itens.length + " item(ns)" + (p.trabalho ? " · " + p.trabalho : "")); } catch (e) {}
    return { id: p.id };
  });
}

/* ---------------- decidir ---------------- */
/* por que o item não pode mais entrar ("" = pode) */
function estImpedimento(p, it) {
  const d = estDef(p);
  if (!d) return "comando";
  try { return (d.conferir && d.conferir(p, it)) || ""; } catch (e) { return "erro"; }
}
/* aceita propostas: escolhas = { idDaProposta: [k, …] } (sem a lista: os itens marcados). Devolve o que entrou e o que não. */
async function estAceitar(ids, escolhas) {
  const r = { propostas: 0, itens: 0, pulados: 0, falhas: [], ids: [] };
  if (!estCopiaFeita) {
    try { await bkGuardarAntes(t("est_motivo_copia")); estCopiaFeita = true; }
    catch (e) { r.falhas.push(t("eac_sem_copia", { e: (e && e.message) || String(e) })); r.semCopia = true; return r; }
  }
  await estMudar(async (lista) => {
    for (const id of ids) {
      const p = lista.find((x) => x.id === id);
      const d = p && estDef(p);
      if (!p || p.estado !== "pendente" || !d) continue;
      const quer = escolhas && escolhas[id] ? new Set(escolhas[id]) : new Set(p.itens.filter((x) => x.marcado).map((x) => x.k));
      const itens = [];
      p.itens.forEach((it) => {
        if (!quer.has(it.k)) return;
        const imp = estImpedimento(p, it);
        if (imp) { r.pulados++; it.impedido = imp; } else itens.push(it);
      });
      if (!itens.length) continue;
      try {
        p.recibo = await d.aplicar(p, itens);
        p.aceitos = itens.map((x) => x.k);
        p.estado = "aplicada"; p.decidida = new Date().toISOString();
        r.propostas++; r.itens += itens.length; r.ids.push(p.id);
        reg("ESTEIRA", "aceita: " + p.comando, p.titulo + " · " + itens.length + " de " + p.itens.length + " item(ns)");
      } catch (e) {
        r.falhas.push(p.titulo + ": " + ((e && e.message) || e));
        try { reg("ERRO", "esteira: falhou ao aplicar " + p.comando, (e && e.message) || String(e)); } catch (x) {}
      }
    }
  });
  return r;
}
function estRecusar(ids) {
  return estMudar((lista) => {
    let n = 0;
    lista.forEach((p) => { if (ids.indexOf(p.id) >= 0 && p.estado === "pendente") { p.estado = "recusada"; p.decidida = new Date().toISOString(); n++; } });
    try { reg("ESTEIRA", "recusadas", n + " proposta(s)"); } catch (e) {}
    return n;
  });
}
/* a recusada volta a esperar */
function estVoltar(id) {
  return estMudar((lista) => {
    const p = lista.find((x) => x.id === id);
    if (!p || p.estado !== "recusada") return false;
    p.estado = "pendente"; delete p.decidida;
    return true;
  });
}
/* desfaz a aceita e a devolve para a esteira. { ok, motivo } */
function estDesfazer(id) {
  return estMudar((lista) => {
    const p = lista.find((x) => x.id === id);
    const d = p && estDef(p);
    if (!p || p.estado !== "aplicada" || !d) return { ok: false, motivo: "nao_achei" };
    let v;
    try { v = d.desfazer(p); } catch (e) { v = { ok: false, motivo: (e && e.message) || String(e) }; }
    if (!v || !v.ok) { try { reg("ESTEIRA", "não deu para desfazer", p.titulo + " · " + (v && v.motivo)); } catch (e) {} return v || { ok: false }; }
    p.estado = "pendente"; delete p.decidida; delete p.recibo; delete p.aceitos;
    try { reg("ESTEIRA", "desfeita: " + p.comando, p.titulo); } catch (e) {}
    return v;
  });
}
/* a pessoa ajusta o cartão antes de aceitar: só vale se continuar formando cartão */
function estAjustar(id, k, texto) {
  const b = estBlocos(texto);
  if (!b.length) return Promise.resolve(false);
  return estMudar((lista) => {
    const p = lista.find((x) => x.id === id);
    const it = p && p.estado === "pendente" && p.itens.find((x) => x.k === k);
    if (!it || it.forma !== "cartao") return false;
    it.depois = b.map((x) => x.bloco).join("\n");
    it.ajustado = true; it.marcado = true; it.avisos = [];
    return true;
  });
}

/* ---------------------------------------------------------------------
 * AJUDANTES DOS COMANDOS
 * ------------------------------------------------------------------- */
/* o texto → um bloco por cartão (título "@", a linha do cartão e os "+" dele) */
function estBlocoDoCard(c) {
  const ex = cmExtrasCartao(c);
  return ex.antes.concat([String(c.raw || "").trim()], ex.depois).join("\n");
}
function estBlocos(texto) {
  return parseText(String(texto || ""), []).cards.map((c) => ({ card: c, bloco: estBlocoDoCard(c) }));
}
/* o mesmo bloco, com as etiquetas pedidas (a de múltipla escolha fica como veio: as alternativas moram na linha) */
function estBlocoComTags(c, tags) {
  if (c.kind === "mc" || !tags.length) return estBlocoDoCard(c);
  const ex = cmExtrasCartao(c);
  const proprias = (c.tags || []).map((x) => String(x).replace(/::/g, "_"));
  return ex.antes.concat([cmCampo(c.front) + " :: " + cmCampo(c.back) + " :: " + matJuntarTags(tags, proprias).join(" ")], ex.depois).join("\n");
}
/* o cartão guardado, como está no texto do tópico */
function estBlocoGuardado(n) {
  const s = {};
  return mcTextoSemCartao(cqTexto(n.chave), n.card, s) === null ? null : s.bloco;
}
/* todos os cartões com um id que vale enquanto o cartão não muda */
function estNotas() {
  const vistos = new Map();
  return cqLerBiblioteca().map((n) => {
    const b = cqHash(n.chave + "|" + String(n.card.raw || "").trim());
    const k = (vistos.get(b) || 0) + 1;
    vistos.set(b, k);
    return Object.assign(n, { id: k > 1 ? b + "~" + k : b });
  });
}
function estNotasPorId() { const m = new Map(); estNotas().forEach((n) => m.set(n.id, n)); return m; }
function estOnde(n) { return [n.disciplina, n.topico].filter(Boolean).join(" › ") || n.chave; }
function estFrentes(texto) {
  return new Set(parseText(String(texto || ""), []).cards.map((c) => gerFrenteChave(c.raw || c.front)).filter(Boolean));
}
/* o cartão parecido que você já tem (em qualquer lugar), para cada cartão novo */
function estParecidos(cards, notas) {
  const todas = notas.map((n) => n.card).concat(cards);
  const base = notas.length, out = {};
  cqAgrupar(todas).forEach((g) => {
    const velho = g.find((i) => i < base);
    g.filter((i) => i >= base).forEach((i) => { if (velho !== undefined) out[i - base] = notas[velho]; });
  });
  return out;
}
/* RECIBO DE TEXTO: como cada tópico estava e como ficou. Só volta se continuar como o aceite deixou. */
function estTextosAntes(chaves) {
  const o = {};
  chaves.forEach((ch) => { if (!(ch in o)) o[ch] = { texto: cqTexto(ch), existia: cqEhBancada(ch) || !!matObter(ch) }; });
  return o;
}
function estTextosRecibo(antes, nomes) {
  return Object.keys(antes).filter((ch) => cqTexto(ch) !== antes[ch].texto).map((ch) => {
    const m = matObter(ch) || (nomes && nomes[ch]) || {};
    return { chave: ch, antes: antes[ch].texto, depois: cqTexto(ch), existia: antes[ch].existia, disciplina: m.disciplina || "", topico: m.topico || "" };
  });
}
function estTextosVoltar(rec) {
  if ((rec || []).some((x) => cqTexto(x.chave) !== x.depois)) return { ok: false, motivo: "mudou" };
  (rec || []).forEach((x) => {
    cqGravar(x.chave, x.antes, { disciplina: x.disciplina, topico: x.topico });
    /* o tópico que nasceu com o aceite, e voltou a ficar vazio, some de novo */
    const m = !x.existia && matObter(x.chave);
    if (m && !String(m.texto || "").trim() && !String(m.cartoes || "").trim()) matGravar(x.chave, "", {});
  });
  return { ok: true };
}
/* tira os blocos que o aceite pôs, um a um (quando o tópico ganhou outras coisas depois) */
function estBlocosTirar(chave, blocos) {
  let tx = cqTexto(chave), faltou = 0;
  blocos.forEach((b) => {
    const c = parseText(b, []).cards[0];
    const novo = c ? mcTextoSemCartao(tx, Object.assign({}, c, { line: 0 }), {}) : null;
    if (novo === null) faltou++; else tx = novo;
  });
  if (faltou) return { ok: false, motivo: "mudou" };
  const m = matObter(chave) || {};
  cqGravar(chave, tx, { disciplina: m.disciplina, topico: m.topico });
  return { ok: true };
}

/* ---------------------------------------------------------------------
 * A TELA
 * ------------------------------------------------------------------- */
let estFiltro = "", estAba = "espera", estAbertas = new Set(), estMarc = {}, estAjustando = "", estOcupado = false;

function estEl(tag, cls, txt) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt !== undefined && txt !== null) e.textContent = txt;
  return e;
}
function estBt(txt, cls, fn, id) {
  const b = estEl("button", cls || "btn-min", txt);
  b.type = "button"; if (id) b.id = id; b.onclick = fn;
  return b;
}
function estBotao() {
  const b = $("btnEsteira");
  if (!b) return;
  const n = estPendentes().length;
  b.textContent = n ? t("est_botao_n", { n }) : "📥";
  b.classList.toggle("esr-tem", n > 0);
  b.setAttribute("aria-label", n ? t("est_botao_n", { n }) : t("est_titulo"));
}
/* o aviso de que chegou coisa: um só, mesmo que o agente mande vinte propostas seguidas */
let estAvisoTimer = null, estChegaram = 0;
function estAvisarChegada(quantas) {
  estChegaram += quantas || 1;
  if (estAvisoTimer) clearTimeout(estAvisoTimer);
  estAvisoTimer = setTimeout(() => {
    const n = estChegaram; estChegaram = 0; estAvisoTimer = null;
    if ($("dlgEsteira") && $("dlgEsteira").open) estPintar(); else { try { toastMsg(t("est_chegou", { n }), 5000); } catch (e) {} }
  }, 900);
}
function estMarcado(p, it) { const m = estMarc[p.id]; return m && it.k in m ? m[it.k] : !!it.marcado; }
function estMarcar(p, it, sim) { (estMarc[p.id] = estMarc[p.id] || {})[it.k] = !!sim; }
function estEscolhidos(p) { return p.itens.length === 1 ? [p.itens[0].k] : p.itens.filter((x) => estMarcado(p, x)).map((x) => x.k); }
function estTemAviso(p) { return p.itens.some((x) => (x.avisos || []).length || x.impedido); }
function estAvisoTxt(a) { return a.c === "leitor" ? a.x : t("est_av_" + a.c, a); }

async function estAbrir() {
  if (!$("dlgEsteira")) return false;
  estFiltro = ""; estAba = "espera"; estMarc = {}; estAjustando = ""; estCopiaFeita = false;
  await estCarregar();
  const p0 = estVisiveis()[0];     /* a primeira da tela, não a mais antiga */
  estAbertas = new Set(p0 ? [p0.id] : []);
  estPintar();
  abrirModal("dlgEsteira");
  return true;
}

/* um cartão desenhado como cartão; outro = o texto do outro lado, para destacar o que mudou */
function estCartaoEl(bloco, outro, lado) {
  const cx = estEl("div", "esr-cartao");
  estBlocos(bloco).forEach((b, i) => {
    const p = lixCartaoPartes(b.bloco), o = outro && estBlocos(outro)[i] ? lixCartaoPartes(estBlocos(outro)[i].bloco) : null;
    if (p.caminho) cx.append(estEl("div", "esr-caminho", p.caminho));
    [["frente", "est_frente"], ["verso", "est_verso"], ["extra", "est_mais"]].forEach(([c, rot]) => {
      if (!p[c]) return;
      const l = estEl("div", "esr-campo");
      l.append(estEl("b", "", t(rot)));
      const v = estEl("div", "esr-valor");
      if (o && o[c] !== p[c]) estDiff(v, lado === "antes" ? p[c] : o[c], lado === "antes" ? o[c] : p[c], lado);
      else lixComLacunas(v, p[c]);
      l.append(v); cx.append(l);
    });
    if (p.tags.length) { const tg = estEl("div", "esr-tags"); p.tags.slice(0, 8).forEach((x) => tg.append(estEl("span", "esr-tag", x))); cx.append(tg); }
  });
  return cx;
}
/* as palavras que saíram (lado antes) ou entraram (lado depois) em destaque */
function estDiff(el, antes, depois, lado) {
  const limpa = (s) => String(s || "").replace(/\{\{c\d+::([\s\S]*?)(?:::[\s\S]*?)?\}\}/g, "[$1]");
  jurDiffPalavras(limpa(antes), limpa(depois)).forEach((p) => {
    if (p.t === (lado === "antes" ? "+" : "-")) return;
    el.append(estEl(p.t === "=" ? "span" : lado === "antes" ? "del" : "ins", "", p.s), " ");
  });
}
/* o texto longo: só o trecho que muda, com duas linhas de contexto */
function estTrecho(antes, depois) {
  const A = String(antes || "").split("\n"), B = String(depois || "").split("\n");
  let i = 0, f = 0;
  while (i < A.length && i < B.length && A[i] === B[i]) i++;
  while (f < A.length - i && f < B.length - i && A[A.length - 1 - f] === B[B.length - 1 - f]) f++;
  const de = Math.max(0, i - 2);
  const corta = (L) => (de > 0 ? "…\n" : "") + L.slice(de, Math.min(L.length, L.length - f + 1)).join("\n") + (f > 1 ? "\n…" : "");
  return { antes: corta(A), depois: corta(B), iguais: i + f };
}
function estQuestaoEl(q) {
  const cx = estEl("div", "esr-cartao");
  cx.append(estEl("div", "esr-caminho", [q.banca, q.tipo === "ce" ? t("est_q_ce") : t("est_q_me")].filter(Boolean).join(" · ")));
  cx.append(estEl("div", "esr-valor", q.enunciado));
  (q.opcoes || []).forEach((o) => cx.append(estEl("div", "esr-opcao" + (o.letra === q.gabarito ? " esr-certa" : ""), o.letra + ") " + o.txt)));
  cx.append(estEl("div", "esr-campo", t("est_q_gab", { g: q.gabarito || "?" })));
  if (q.comentario) cx.append(estEl("div", "esr-valor esr-sutil", q.comentario));
  return cx;
}
/* os dois lados de um item: [como era, como fica] */
function estLados(p, it) {
  const vazio = (txt) => estEl("div", "esr-vazio", txt);
  if (it.forma === "cartao") {
    let a;
    if (it.antes) a = estCartaoEl(it.antes, it.depois, "antes");
    else if (it.parecido) { a = estEl("div"); a.append(estEl("div", "esr-rot-par", t("est_parecido", { o: it.parecido.onde })), estCartaoEl(it.parecido.bloco)); }
    else a = vazio(t("est_nao_existia"));
    return [a, estCartaoEl(it.depois, it.antes, "depois"), !it.antes && !it.parecido];
  }
  if (it.forma === "questao") {
    let a = vazio(t("est_nao_existia"));
    if (it.parecida) { a = estEl("div"); a.append(estEl("div", "esr-rot-par", t("est_q_parecida", { p: Math.round(it.parecida.score * 100) })), estQuestaoEl(it.parecida)); }
    return [a, estQuestaoEl(it.dado), !it.parecida];
  }
  if (it.forma === "repetido") {
    const a = estEl("div");
    it.lista.forEach((x) => a.append(estEl("div", "esr-rot-par", x.onde), estCartaoEl(x.bloco)));
    const d = estEl("div");
    d.append(estEl("div", "esr-rot-par", t("est_fica_em", { o: it.onde })), estCartaoEl(it.depois));
    return [a, d, false];
  }
  if (it.forma === "lugar") {
    const a = estEl("div"), d = estEl("div");
    a.append(estEl("div", "esr-lugar", it.antes), estCartaoEl(it.bloco));
    d.append(estEl("div", "esr-lugar esr-novo", it.depois), estEl("div", "esr-vazio", t("est_mesmo_cartao")));
    return [a, d, false];
  }
  if (it.forma === "texto") {
    const x = estTrecho(it.antes, it.depois);
    const a = it.antes ? estEl("div", "esr-texto") : vazio(t("est_nao_existia"));
    const d = estEl("div", "esr-texto");
    if (it.antes) { estDiffLinhas(a, x.antes, x.depois, "antes"); estDiffLinhas(d, x.antes, x.depois, "depois"); } else d.textContent = it.depois;
    return [a, d, !it.antes];
  }
  /* lei: as leis ligadas ao tópico, antes e depois */
  const d = estEl("div", "esr-texto"), ja = new Set(String(it.antes || "").split("\n"));
  it.depois.split("\n").forEach((l) => d.append(estEl(ja.has(l) ? "div" : "ins", "esr-linha", l)));
  return [it.antes ? estEl("div", "esr-texto", it.antes) : vazio(t("est_nada_ligado")), d, false];
}
/* linha a linha: a que só existe deste lado fica destacada (palavra a palavra seria lento num resumo inteiro) */
function estDiffLinhas(el, antes, depois, lado) {
  const A = antes.split("\n"), B = depois.split("\n");
  const outro = new Set(lado === "antes" ? B : A);
  (lado === "antes" ? A : B).forEach((l) => el.append(estEl(!l.trim() || outro.has(l) ? "div" : lado === "antes" ? "del" : "ins", "esr-linha", l || " ")));
}

function estItemEl(p, it) {
  const imp = p.estado === "pendente" ? estImpedimento(p, it) : "";
  const el = estEl("div", "esr-item" + (imp ? " esr-parado" : ""));
  const cab = estEl("div", "esr-item-cab");
  if (p.estado === "pendente" && p.itens.length > 1 && !imp) {
    const lb = estEl("label", "esr-marca"), ck = document.createElement("input");
    ck.type = "checkbox"; ck.checked = estMarcado(p, it);
    ck.onchange = () => { estMarcar(p, it, ck.checked); estPintarAcoes(p); estPintarPe(); };
    lb.append(ck, estEl("span", "", t("est_entra")));
    cab.append(lb);
  }
  if (p.estado === "aplicada" && p.itens.length > 1) cab.append(estEl("span", "esr-selo", t((p.aceitos || []).indexOf(it.k) >= 0 ? "est_item_entrou" : "est_item_fora")));
  if (it.forma === "lei" && p.itens.length > 1) cab.append(estEl("b", "", it.onde));
  (it.avisos || []).forEach((a) => cab.append(estEl("span", "esr-aviso", "⚠ " + estAvisoTxt(a))));
  if (imp) cab.append(estEl("span", "esr-aviso", "⛔ " + t("est_imp_" + imp)));
  if (it.ajustado) cab.append(estEl("span", "esr-selo", t("est_ajustado")));
  if (cab.children.length) el.append(cab);
  const [a, d, soNovo] = estLados(p, it);
  const g = estEl("div", "esr-lados" + (soNovo ? " esr-so-novo" : ""));
  const la = estEl("div", "esr-lado esr-era"), ld = estEl("div", "esr-lado esr-fica");
  la.append(estEl("div", "esr-rot", t("est_era")), a);
  ld.append(estEl("div", "esr-rot", t("est_fica")));
  const chaveAj = p.id + "|" + it.k;
  if (estAjustando === chaveAj) {
    const ta = document.createElement("textarea");
    ta.className = "esr-ajuste"; ta.rows = 5; ta.value = it.depois; ta.id = "estAjuste";
    const l = estEl("div", "esr-acoes");
    l.append(estBt(t("est_aj_guardar"), "btn-min btn-min-ok", async () => {
      const okk = await estAjustar(p.id, it.k, ta.value);
      if (!okk) { try { toastMsg(t("eac_sem_cartoes"), 4500); } catch (e) {} return; }
      estAjustando = ""; estMarcar(p, it, true); estPintarLista();
    }, "btnEstAjGuardar"), estBt(t("cancel_btn"), "btn-min", () => { estAjustando = ""; estPintarLista(); }));
    ld.append(ta, l);
  } else {
    ld.append(d);
    if (p.estado === "pendente" && it.forma === "cartao" && !imp) ld.append(estBt(t("est_ajustar"), "btn-min esr-bt-ajuste", () => { estAjustando = chaveAj; estPintarLista(); }));
  }
  g.append(la, ld); el.append(g);
  return el;
}

function estPintarAcoes(p) {
  const cx = $("estAc_" + p.id);
  if (!cx) return;
  cx.innerHTML = "";
  if (p.estado === "pendente") {
    const n = estEscolhidos(p).length, fora = p.itens.length - n;
    const ac = estBt(p.itens.length === 1 ? t("est_aceitar") : fora ? t("est_aceitar_parte", { n, f: fora }) : t("est_aceitar_n", { n }), "btn-min btn-min-ok", () => estAcaoAceitar([p.id]), "btnEstAc_" + p.id);
    ac.disabled = !n || estOcupado;
    cx.append(ac, estBt(t("est_recusar"), "btn-min", () => estAcaoRecusar([p.id]), "btnEstRec_" + p.id));
  } else if (p.estado === "aplicada") cx.append(estBt(t("est_desfazer"), "btn-min", () => estAcaoDesfazer(p.id), "btnEstDes_" + p.id));
  else cx.append(estBt(t("est_voltar"), "btn-min", async () => { await estVoltar(p.id); estPintar(); }, "btnEstVol_" + p.id));
}
function estPropostaEl(p) {
  const el = estEl("section", "esr-prop");
  const aberta = estAbertas.has(p.id);
  const cab = estBt("", "esr-prop-cab", () => { if (estAbertas.has(p.id)) estAbertas.delete(p.id); else estAbertas.add(p.id); estPintarLista(); }, "btnEstAbre_" + p.id);
  cab.setAttribute("aria-expanded", aberta ? "true" : "false");
  const tx = estEl("span", "esr-prop-tx");
  tx.append(estEl("b", "", p.titulo), estEl("span", "esr-sutil", p.onde));
  const nAv = p.itens.filter((x) => (x.avisos || []).length).length;
  cab.append(estEl("span", "esr-seta", aberta ? "▾" : "▸"), tx);
  if (p.estado === "pendente" && nAv) cab.append(estEl("span", "esr-aviso", t("est_n_avisos", { n: nAv })));
  if (p.estado !== "pendente") cab.append(estEl("span", "esr-selo esr-" + p.estado, t("est_st_" + p.estado)));
  const ac = estEl("div", "esr-acoes"); ac.id = "estAc_" + p.id;
  const l1 = estEl("div", "esr-prop-l1"); l1.append(cab, ac);
  el.append(l1);
  if (aberta) {
    const meta = [lixQuando(p.q), p.trabalho ? t("est_trab", { t: p.trabalho }) : "", p.fonte ? t("est_fonte", { f: p.fonte }) : ""].filter(Boolean).join(" · ");
    el.append(estEl("div", "esr-sutil esr-meta", meta));
    if (p.motivo) el.append(estEl("div", "esr-motivo", t("est_motivo", { m: p.motivo })));
    p.itens.forEach((it) => el.append(estItemEl(p, it)));
  }
  return el;
}
function estVisiveis() {
  return estLista.filter((p) => (estAba === "espera") === (p.estado === "pendente")).filter((p) => !estFiltro || p.tipo === estFiltro)
    .sort((a, b) => (estAba === "espera" ? EST_TIPOS.indexOf(a.tipo) - EST_TIPOS.indexOf(b.tipo) || String(a.q).localeCompare(String(b.q)) : String(b.decidida).localeCompare(String(a.decidida))));
}
function estPintarLista() {
  const cx = $("estLista");
  if (!cx) return;
  cx.innerHTML = "";
  const L = estVisiveis();
  if (!L.length) {
    const v = estEl("div", "esr-nada");
    if (estAba === "espera") v.append(piaPassosEl(0), estEl("p", "", t("est_nada")), estBt(t("pia_titulo"), "btn btn-azul", () => piaAbrir(), "btnEstPedirVazio"));
    else v.append(estEl("p", "", t("est_nada_hist")));
    cx.append(v);
  }
  let tipo = "";
  L.forEach((p) => {
    if (estAba === "espera" && p.tipo !== tipo) { tipo = p.tipo; cx.append(estEl("h4", "esr-tipo", t("est_t_" + tipo))); }
    cx.append(estPropostaEl(p));
  });
  L.forEach(estPintarAcoes);
  estPintarPe();
}
/* o rodapé: aceitar de uma vez o que não tem alerta nenhum */
function estSemAlerta() { return estVisiveis().filter((p) => p.estado === "pendente" && !estTemAviso(p) && p.itens.every((it) => estMarcado(p, it) || p.itens.length === 1)); }
function estPintarPe() {
  const b = $("btnEstTudo");
  if (!b) return;
  const L = estAba === "espera" ? estSemAlerta() : [];
  b.hidden = !L.length;
  b.disabled = estOcupado;
  b.textContent = t("est_tudo", { n: L.length });
}
function estPintar() {
  if (!$("estLista")) return;
  const pend = estPendentes();
  $("estResumo").textContent = pend.length ? t("est_resumo", { n: pend.length, i: pend.reduce((s, p) => s + p.itens.length, 0) }) : t("est_resumo_zero");
  const fx = $("estFiltros");
  fx.innerHTML = "";
  const aba = (v, rot) => { const b = estBt(rot, "btn-min" + (estAba === v ? " mat-ligado" : ""), () => { estAba = v; estFiltro = ""; estPintar(); }, "btnEstAba_" + v); fx.append(b); };
  aba("espera", t("est_aba_espera", { n: pend.length }));
  aba("feito", t("est_aba_feito", { n: estLista.length - pend.length }));
  if (estAba === "espera") {
    const c = {};
    pend.forEach((p) => { c[p.tipo] = (c[p.tipo] || 0) + 1; });
    const tipos = EST_TIPOS.filter((k) => c[k]);
    if (estFiltro && !c[estFiltro]) estFiltro = "";
    if (tipos.length > 1) tipos.forEach((k) => fx.append(estBt(t("est_t_" + k) + " " + c[k], "btn-min esr-chip" + (estFiltro === k ? " mat-ligado" : ""), () => { estFiltro = estFiltro === k ? "" : k; estPintar(); }, "btnEstF_" + k)));
  }
  $("btnEstSugerir").hidden = estAba !== "espera";
  $("btnEstPedir").hidden = estAba !== "espera" || !pend.length;     /* vazia, o botão grande do meio já é este */
  estPintarLista();
}

/* os três passos, com as mesmas palavras em todas as telas; agora = o passo em que se está (0 = nenhum) */
function piaPassosEl(agora) {
  const ol = estEl("ol", "pia-passos");
  [1, 2, 3].forEach((n) => {
    const li = estEl("li", "pia-passo" + (n === agora ? " pia-passo-agora" : ""));
    if (n === agora) li.setAttribute("aria-current", "step");
    li.append(estEl("b", "", String(n)), estEl("span", "", t("pia_passo" + n)));
    ol.append(li);
  });
  return ol;
}

/* ---------------- as ações da tela ---------------- */
function estRepintarApp() {
  try { matRender(); } catch (e) {}
  try { edAvisarMudanca(); } catch (e) {}
}
async function estAcaoAceitar(ids) {
  if (estOcupado) return null;
  estOcupado = true;
  estPintarPe();
  try { toastMsg(t("est_aplicando"), 8000); } catch (e) {}
  const esc = {};
  ids.forEach((id) => { const p = estDe(id); if (p) esc[id] = estEscolhidos(p); });
  let r;
  try { r = await estAceitar(ids, esc); }
  catch (e) { r = { propostas: 0, itens: 0, pulados: 0, falhas: [(e && e.message) || String(e)], ids: [] }; }
  estOcupado = false;
  ids.forEach((id) => estAbertas.delete(id));
  const prox = estVisiveis()[0];
  if (prox && !estAbertas.size) estAbertas.add(prox.id);
  estRepintarApp();
  estPintar();
  if (r.falhas.length) uiAlert(t("est_falhou", { l: r.falhas.join("\n") }));
  else try { toastMsg(t(r.pulados ? "est_ok_pulados" : "est_ok", { n: r.itens, p: r.pulados }), 5000); } catch (e) {}
  return r;
}
async function estAcaoRecusar(ids) {
  await estRecusar(ids);
  estPintar();
  try { toastMsg(t("est_recusada"), 4000); } catch (e) {}
}
async function estAcaoDesfazer(id) {
  const r = await estDesfazer(id);
  estRepintarApp();
  estPintar();
  if (!r.ok) uiAlert(t(["mudou", "aberto", "respondida"].indexOf(r.motivo) >= 0 ? "est_des_" + r.motivo : "est_des_falhou", { m: r.motivo || "?" }));
  else try { toastMsg(t("est_desfeita"), 4500); } catch (e) {}
  return r;
}
/* sem agente também serve: o próprio app propõe o que sabe achar sozinho */
async function estAcaoSugerir() {
  if (estOcupado) return;
  estOcupado = true;
  try { toastMsg(t("est_procurando"), 8000); } catch (e) {}
  await new Promise((r) => setTimeout(r, 30));
  const extras = { trabalho: t("est_trab_app") };
  const r1 = await eacExecutar("cartoes.juntarRepetidos", Object.assign({ limite: 100 }, extras));
  const r2 = await eacExecutar("leis.ligar", extras);
  estOcupado = false;
  await estCarregar();
  const n = (r1.ok ? r1.resumo.grupos : 0) + (r2.ok ? r2.resumo.vinculos : 0);
  estPintar();
  try { toastMsg(t(n ? "est_sugeriu" : "est_sugeriu_nada", { n }), 5000); } catch (e) {}
}

function estIniciar() {
  const liga = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  liga("btnEsteira", () => estAbrir());
  liga("btnEsteiraX", () => $("dlgEsteira").close());
  liga("btnEstTudo", () => estAcaoAceitar(estSemAlerta().map((p) => p.id)));
  liga("btnEstSugerir", () => estAcaoSugerir());
  return estCarregar();
}
