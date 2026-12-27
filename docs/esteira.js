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
 *   (19.297.0) adiada: "deixei para depois" · etapa: em que ponto do trabalho está · resposta: o que a pessoa respondeu
 *
 * (v19.297.0) O PAINEL GUARDA DUAS COISAS: a PROPOSTA (pronta: aceitar ou recusar) e o que PRECISA DE VOCÊ (a IA ou o app
 * parou e não deve adivinhar: falta um arquivo, uma escolha, uma resposta). O comando diz qual é, em precisa(p).
 * MUITA COISA NÃO VIRA ROLAGEM: grupos que dobram, poucos itens por vez e o modo "uma por vez".
 *
 * ┌── MAPA DO ARQUIVO ───────────────────────────────────────────────┐
 * │ estLoja…, estMudar   onde mora (IndexedDB) e a fila de gravação  │
 * │ estPropor            guarda a proposta (repetida não entra)      │
 * │ estAceitar           confere de novo → cópia de antes → aplica   │
 * │ estRecusar, estVoltar, estDesfazer                               │
 * │ est…Cartao, estTextos…  ajudantes que os comandos usam           │
 * │ estTextoDecisoes     o texto rápido do que falta decidir         │
 * │ estAbrir, estPintar  a tela (dlgEsteira)                         │
 * │ esteira-aprender.js  o exemplo, as dicas e o "?" (entram por     │
 * │                      aprPintar, aprPe e aprDicas)                │
 * │ estDesenhos          quem desenha os itens que não são como era/ │
 * │                      como fica (a pergunta daqui, lei-etapas.js) │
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
const EST_TIPOS = ["ajuda", "lei_nova", "cartao_novo", "cartao_alterado", "repetido", "lugar", "resumo", "questao", "lei", "edital", "assunto", "pasta"];
const EST_GRUPOS = ["precisa"].concat(EST_TIPOS, ["depois"]);
const EST_POUCAS = 8;          /* até aqui todos os grupos abrem; acima, só o primeiro */
const EST_MUITAS = 12;         /* a partir daqui a tela sugere o "uma por vez" */
const EST_PAGINA = 6;          /* propostas por grupo, antes do "ver mais" */
const EST_ITENS = 4;           /* itens por proposta, idem */
const EST_BRUTOS = 8;          /* das leis aceitas, quantas guardam o texto original (para o desfazer) */
const EST_GRANDE = 8;          /* (19.310.0) proposta com mais itens que isto só entra no "aceitar as sem alerta" depois de aberta */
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
  /* o texto bruto de uma lei pode ter centenas de milhares de letras: só as últimas aceitas ficam com ele */
  feitas.filter((p) => p.dados && p.dados.texto).forEach((p, i) => { if (i >= EST_BRUTOS) p.dados.texto = ""; });
  feitas.filter((p) => p.lida && p.resposta && p.resposta.arquivo).forEach((p, i) => { if (i >= EST_BRUTOS) p.resposta.arquivo.texto = ""; });
  /* resposta que o agente ainda não leu não sai do histórico */
  return lista.filter((p) => p.estado === "pendente" || ficam.has(p.id) || p.lida === false);
}
/* lê de novo, muda, grava: uma de cada vez (outra aba pode ter mexido na fila) */
function estMudar(fn) {
  const vez = estFila.then(async () => {
    const lista = await estLoja().ler();
    const r = await fn(lista);
    lista.forEach((p) => { if (p.estado !== "pendente" && !p.decididaEm) p.decididaEm = estAparelho(); else if (p.estado === "pendente") delete p.decididaEm; });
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
/* o que espera decisão agora: sem as que a pessoa deixou para depois */
function estAgora() { return estPendentes().filter((p) => !p.adiada); }
/* a IA ou o app parou e só a pessoa destrava */
function estPrecisa(p) { const d = estDef(p); try { return p.estado === "pendente" && !!(d && d.precisa && d.precisa(p)); } catch (e) { return false; } }
function estGrupo(p) { return p.adiada ? "depois" : estPrecisa(p) ? "precisa" : p.tipo; }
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
    .catch((e) => { idbGuardaRecusou("esteira", e); try { reg("ERRO", "esteira: não gravei as propostas do backup", (e && e.message) || String(e)); } catch (x) {} });
  try { reg("ESTEIRA", "propostas trazidas do backup", boas.length + " pendente(s)" + (fora > 0 ? " · " + fora + " não reconhecida(s) ficaram de fora" : "")); } catch (e) {}
}

/* ---------------- propor ---------------- */
function estAssinatura(comando, itens) {
  return comando + "|" + itens.map((x) => [x.k, x.depois, x.onde || ""].join("~")).join("|");
}
/* em que aparelho isto foi feito: o painel pode chegar a outro pelo backup (e, um dia, por um servidor) */
function estAparelho() { try { return bkaAparelho(); } catch (e) { return ""; } }
/* guarda a proposta; devolve { id } ou { repetida: id } ou { cheia: true } */
/* (19.318.0) o que já espera a sua decisão (também em "Depois") não volta em outra proposta: a mesma ligação de lei, o mesmo
 * grupo de repetidos. A assinatura não basta: ela muda quando o tópico ganha outra lei ou quando a proposta se divide. */
const EST_SEM_REPETIR = { assunto: (dados, it) => it.k, lei: (dados, it) => ((dados || {}).lei || "") + "|" + it.k, repetido: (dados, it) => (it.lista || []).map((y) => y.id || y.bloco).sort().join("|") };
function estSoNovos(tipo, plano, pend) {
  const ch = EST_SEM_REPETIR[tipo];
  if (!ch) return plano;
  const ja = new Map();
  pend.filter((p) => p.tipo === tipo).forEach((p) => p.itens.forEach((it) => ja.set(ch(p.dados, it), p.id)));
  const itens = plano.itens.filter((it) => !ja.has(ch(plano.dados, it)));
  if (itens.length === plano.itens.length) return plano;
  if (!itens.length) return { repetida: ja.get(ch(plano.dados, plano.itens[0])) };
  return Object.assign({}, plano, { itens, titulo: estTituloPara({ tipo, titulo: plano.titulo, dados: plano.dados, itens: plano.itens }, itens), onde: tipo === "lei" ? (itens.length === 1 ? itens[0].onde || "" : "") : plano.onde });
}
function estPropor(comando, tipo, plano0, extras) {
  const x = extras || {};
  return estMudar((lista) => {
    /* (19.319.0) o que a pessoa já recusou não volta igual; o resto da proposta segue */
    const sep = recSeparar(tipo, plano0), fora = sep.fora;
    if (fora.length) try { reg("ESTEIRA", "barrados: já recusados antes", comando + " · " + fora.length + " item(ns)"); } catch (e) {}
    if (!sep.plano) return { recusados: fora };
    const pend = lista.filter((p) => p.estado === "pendente"), plano = estSoNovos(tipo, sep.plano, pend);
    if (plano.repetida) return { repetida: plano.repetida, recusados: fora };
    const ass = cqHash(estAssinatura(comando + "|" + (plano.onde || ""), plano.itens));
    const igual = pend.find((p) => p.ass === ass);
    if (igual) return { repetida: igual.id, recusados: fora };
    if (pend.length >= EST_PEND_MAX) return { cheia: true };
    const p = {
      id: "e" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), q: new Date().toISOString(), ass, criadaEm: estAparelho(),
      comando, tipo, titulo: plano.titulo || "", onde: plano.onde || "", dados: plano.dados || null,
      motivo: String(x.motivo || "").slice(0, 600), fonte: String(x.fonte || "").slice(0, 300), trabalho: String(x.trabalho || "").slice(0, 120),
      etapa: String(x.etapa || "").slice(0, 60),
      /* (19.313.0) quem propôs: um agente (com o nome que ele diz), a resposta colada, ou o próprio app */
      autor: typeof agAutorLimpo === "function" ? agAutorLimpo(x.autor) : null,
      pedido: String(x.pedido || ""),     /* (19.325.0) o pedido da fila de onde veio (pedidos.js) */
      estado: "pendente", itens: plano.itens.map((it) => Object.assign({ avisos: [], marcado: !(it.avisos || []).length }, it)),
    };
    const con = rclConLimpo(x.conector);
    if (con) p.con = con;     /* (19.339.0) por qual conector do Claude chegou (registro-ia.js) */
    if (CNF_TIPOS[tipo]) p.confB = cnfBiblioteca();     /* com qual biblioteca foi conferida (conferir-material.js) */
    lista.push(p);
    try { reg("ESTEIRA", "proposta recebida: " + comando, p.titulo + " · " + p.itens.length + " item(ns)" + (p.trabalho ? " · " + p.trabalho : "") + (p.autor ? " · de " + estAutorRot(p) : "") + (con ? " · conector " + con.v : "")); } catch (e) {}
    return { id: p.id, recusados: fora };
  });
}

/* o autor em palavras ("🤖 Claude", "📋 Resposta colada", "⚙️ O app"); "" para as de antes da 19.313.0 */
function estAutorRot(p) { try { return p && p.autor ? agRotulo(p.autor) : ""; } catch (e) { return ""; } }

/* ---------------- decidir ---------------- */
/* por que o item não pode mais entrar ("" = pode) */
function estImpedimento(p, it) {
  const d = estDef(p);
  if (!d) return "comando";
  try { return (d.conferir && d.conferir(p, it)) || ""; } catch (e) { return "erro"; }
}
/* o título com a conta certa quando a proposta se divide; o título que não é do app fica como veio */
function estTituloPara(p, itens) {
  const n = itens.length;
  const pares = { repetido: ["est_tit_junta1", "est_tit_junta"], cartao_novo: ["est_tit_novo1", "est_tit_novos"], cartao_alterado: ["est_tit_edita1", "est_tit_edita"],
    lugar: ["est_tit_move1", "est_tit_move"], questao: ["est_tit_q1", "est_tit_q"], lei: ["est_tit_lei1", "est_tit_lei"], edital: ["ec_tit1", "ec_tit", "tc_tit1", "tc_tit", "tc_rtit1", "tc_rtit"], assunto: ["as_tit1", "as_tit"], pasta: ["psc_tit1", "psc_tit", "psc_gtit1", "psc_gtit"] }[p.tipo];
  if (!pares) return p.titulo;
  const nomeLei = p.tipo === "lei" && p.dados && typeof leiDe === "function" ? (leiDe(p.dados.lei) || {}).nome || p.dados.lei : "";
  const faz = (L, i) => t(pares[i + (L.length === 1 ? 0 : 1)], { n: L.length, l: nomeLei, r: (L[0] || {}).onde || "", p: (p.dados || {}).nome || "" });
  /* (19.342.0) o mesmo tipo pode vir de mais de um comando, cada um com o seu título */
  for (let i = 0; n && i < pares.length; i += 2) if (p.titulo === faz(p.itens, i)) return faz(itens, i);
  return p.titulo;
}
/* (19.318.0) uma parte da proposta vira outra: mesma origem, outros itens, e "de" diz de qual ela saiu */
function estParte(p, itens, campos) {
  const q = JSON.parse(JSON.stringify(Object.assign({}, p, { itens })));
  ["recibo", "aceitos", "decidida", "decididaEm", "adiada"].forEach((c) => delete q[c]);
  q.id = "e" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  q.de = p.de || p.id;
  estAcerta(q, p);
  return Object.assign(q, campos);
}
/* título, lugar e assinatura de acordo com os itens que ficaram; era = a proposta antes de dividir */
function estAcerta(q, era) {
  q.titulo = estTituloPara(era, q.itens);
  if (q.tipo === "lei") q.onde = q.itens.length === 1 ? q.itens[0].onde || "" : "";
  q.ass = cqHash(estAssinatura(q.comando + "|" + (q.onde || ""), q.itens));
}
/* avisa o comando que a pessoa recusou (ou voltou atrás): os repetidos deixam de ser sugeridos */
function estAvisarRecusa(p, itens, volta) {
  /* (19.319.0) a lista curta de recusas: o mesmo item não volta igual (recusas.js) */
  try { (volta ? recTirar : recGuardar)(p, itens); } catch (e) { try { reg("ERRO", "recusas: a lista não foi atualizada", (e && e.message) || String(e)); } catch (x) {} }
  const d = estDef(p), f = d && (volta ? d.aoVoltar : d.aoRecusar);
  if (!f) return;
  try { f(p, itens); } catch (e) { try { reg("ERRO", "esteira: a recusa não ficou guardada", (e && e.message) || String(e)); } catch (x) {} }
}
/* aceita propostas: escolhas = { idDaProposta: [k, …] } (sem a lista: os itens marcados); recusas = { idDaProposta: [k, …] }.
 * (19.318.0) NADA SOME: o item que não foi aceito nem recusado vira uma proposta em "Depois", e o recusado, uma recusada.
 * Cada parte tem o seu desfazer. Devolve o que entrou, o que não entrou e as partes (restos). */
async function estAceitar(ids, escolhas, recusas) {
  const r = { propostas: 0, itens: 0, pulados: 0, recusados: 0, falhas: [], ids: [], restos: [], nao: [] };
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
      const fora = new Set((recusas && recusas[id]) || []);
      const nao = p.itens.filter((x) => fora.has(x.k) && itens.indexOf(x) < 0);
      const resto = p.itens.filter((x) => itens.indexOf(x) < 0 && nao.indexOf(x) < 0);
      if (!itens.length && !nao.length) continue;
      try {
        const era = Object.assign({}, p, { itens: p.itens }), agora = new Date().toISOString();
        if (itens.length) {
          p.recibo = await d.aplicar(p, itens);
          p.aceitos = itens.map((x) => x.k);
          r.propostas++; r.itens += itens.length; r.ids.push(p.id);
        }
        const partes = [];
        if (nao.length) {
          estAvisarRecusa(era, nao);
          r.recusados += nao.length;
          if (itens.length) partes.push(estParte(era, nao, { estado: "recusada", decidida: agora }));
          r.nao.push(itens.length ? partes[partes.length - 1].id : p.id);
        }
        if (resto.length) {
          const q = estParte(era, resto, { estado: "pendente", adiada: agora });
          partes.push(q); r.restos.push({ id: q.id, de: p.id, n: resto.length });
        }
        p.estado = itens.length ? "aplicada" : "recusada"; p.decidida = agora; delete p.adiada;
        if (partes.length) { p.itens = itens.length ? itens : nao; estAcerta(p, era); partes.forEach((q) => lista.push(q)); }
        reg("ESTEIRA", (itens.length ? "aceita: " : "recusada: ") + p.comando, p.titulo + " · " + itens.length + " de " + era.itens.length + " item(ns)" + (nao.length ? " · " + nao.length + " recusado(s)" : "") + (resto.length ? " · " + resto.length + " em Depois" : ""));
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
    lista.forEach((p) => { if (ids.indexOf(p.id) >= 0 && p.estado === "pendente") { p.estado = "recusada"; p.decidida = new Date().toISOString(); delete p.adiada; estAvisarRecusa(p, p.itens); n++; } });
    try { reg("ESTEIRA", "recusadas", n + " proposta(s)"); } catch (e) {}
    return n;
  });
}
/* "deixar para depois" (ou trazer de volta): sai da frente, mas não some */
function estAdiar(ids, sim) {
  return estMudar((lista) => {
    let n = 0;
    lista.forEach((p) => { if (ids.indexOf(p.id) < 0 || p.estado !== "pendente") return; if (sim) p.adiada = new Date().toISOString(); else delete p.adiada; n++; });
    try { reg("ESTEIRA", sim ? "deixadas para depois" : "trazidas de volta", n + " proposta(s)"); } catch (e) {}
    return n;
  });
}
/* a resposta da pessoa a um pedido de ajuda: o agente lê com ajuda.ler e segue dali. r = { opcao, texto, arquivo, assumo } */
function estResponder(id, r) {
  return estMudar((lista) => {
    const p = lista.find((x) => x.id === id);
    if (!p || p.estado !== "pendente" || p.tipo !== "ajuda") return false;
    if (!r || !(r.opcao || String(r.texto || "").trim() || r.arquivo || r.assumo)) return false;
    p.resposta = { opcao: r.opcao || "", texto: String(r.texto || "").trim().slice(0, 4000), assumo: !!r.assumo, quando: new Date().toISOString() };
    if (r.arquivo) p.resposta.arquivo = { nome: String(r.arquivo.nome || "").slice(0, 160), texto: String(r.arquivo.texto || "") };
    p.estado = "aplicada"; p.decidida = p.resposta.quando; p.lida = false; p.aceitos = []; delete p.adiada;
    try { reg("ESTEIRA", "pedido de ajuda respondido", p.titulo + (r.assumo ? " · a pessoa assume" : r.arquivo ? " · com arquivo" : "")); } catch (e) {}
    return true;
  });
}
/* a recusada volta a esperar */
function estVoltar(id) {
  return estMudar((lista) => {
    const p = lista.find((x) => x.id === id);
    if (!p || p.estado !== "recusada") return false;
    p.estado = "pendente"; delete p.decidida; delete p.motivos;
    estAvisarRecusa(p, p.itens, true);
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
    if (!it.original) it.original = it.depois;     /* o que o agente mandou: é por ele que a recusa reconhece o item */
    it.depois = b.map((x) => x.bloco).join("\n");
    it.ajustado = true;
    /* (19.328.0) o texto da pessoa também é conferido: antes o ajuste apagava os alertas sem olhar */
    it.avisos = [].concat(...b.map((x) => (x.card.issues || []).map((y) => ({ c: "leitor", x: String(y) }))));
    try { cnfItem(it, p.dados, cnfContexto("")); } catch (e) {}
    it.marcado = !it.avisos.length;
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
 * O TEXTO RÁPIDO (19.297.0): o que falta decidir, curto, para colar numa conversa — com uma IA, um professor, o suporte
 * ------------------------------------------------------------------- */
const EST_TXT_MAX = 40;        /* decisões no texto; o resto é contado */
const EST_TXT_ALERTA = 30;     /* (19.315.0) itens com alerta no "copiar esta": todos, até este tanto */
function estCorta(x, n) { const v = String(x || "").replace(/\s+/g, " ").trim(); return v.length > n ? v.slice(0, n - 1) + "…" : v; }
/* um item em uma ou duas linhas: como era → como fica */
function estItemTexto(p, it, n) {
  const m = n || 220, sem = (b) => String(b || "").split(" :: ").slice(0, 2).join(" → ");
  if (it.forma === "cartao") return (it.antes ? t("est_rel_era", { x: estCorta(sem(it.antes), m) }) + "\n     " : "") + t("est_rel_fica", { x: estCorta(sem(it.depois), m) });
  if (it.forma === "repetido") return t("est_rel_junta", { n: it.lista.length, x: estCorta(sem(it.depois), m) });
  if (it.forma === "campo") { const um = (x) => estCorta(String(x || "").split("\n").join(" · "), m); return it.onde + ": " + (um(it.antes) || t("est_sem_dado")) + "\n     → " + um(it.depois); }
  if (it.forma === "lugar") return estCorta(sem(it.bloco), m) + "\n     " + it.antes + " → " + it.depois;
  if (it.forma === "questao") return estCorta(it.depois, m) + " " + t("est_q_gab", { g: (it.dado || {}).gabarito || "?" });
  if (it.forma === "lei") { const ja = new Set(String(it.antes || "").split("\n")); return (it.onde ? it.onde + ": " : "") + "+ " + it.depois.split("\n").filter((l) => !ja.has(l)).join(", "); }
  const x = it.antes ? estTrecho(it.antes, it.depois) : { depois: it.depois };
  return estCorta(x.depois, m);
}
/* o que pesa na decisão: o que a tela mostraria de alerta, sem repetir */
function estPorQue(p) {
  const ds = estDesenhos[p.tipo];
  const proprio = ds && ds.texto ? ds.texto(p) : "";
  const L = [], prec = estPrecisa(p);
  let n = 0;     /* (19.315.0) conta o item com alerta OU impedido: antes dava "0 de 2 com alerta" quando o original mudou */
  p.itens.forEach((it) => { const a0 = L.length; (it.avisos || []).forEach((a) => L.push(estAvisoTxt(a))); const imp = prec ? "" : estImpedimento(p, it); if (imp) L.push(t("est_imp_" + imp)); if (L.length > a0) n++; });
  const av = Array.from(new Set(L));
  return [proprio, av.length ? "⚠ " + (p.itens.length > 1 ? t("est_rel_com", { n, t: p.itens.length }) + " " : "") + av.slice(0, 4).join("; ") : ""].filter(Boolean).join("\n   ");
}
/* lista = as propostas, na ordem da tela; inteiro = com o conteúdo de cada item (o "copiar esta") */
function estTextoDecisoes(lista, inteiro) {
  const L = [inteiro ? t("est_rel_uma", { v: VERSAO }) : t("est_rel_cab", { n: lista.length, d: leisHojeISO().split("-").reverse().join("/"), v: VERSAO })];
  let g = "", n = 0, temAlerta = false;
  lista.slice(0, EST_TXT_MAX).forEach((p) => {
    const gp = estGrupo(p);
    if (gp !== g && !inteiro) { g = gp; L.push("", t("est_t_" + g).toUpperCase(), "(" + t("est_exp_" + g) + ")"); }
    n++;
    L.push((inteiro ? "" : n + ". ") + p.titulo + (p.onde ? " — " + p.onde : "") + (p.etapa ? " (" + p.etapa + ")" : ""));
    const pq = estPorQue(p);
    if (pq) L.push("   " + pq);
    if (!inteiro) return;
    if (p.motivo) L.push("   " + t("est_motivo", { m: p.motivo }));
    if (p.fonte) L.push("   " + t("est_fonte", { f: p.fonte }));
    if (p.autor) L.push("   " + t("est_autor_rel", { a: [estAutorRot(p), rclConTxt(p)].filter(Boolean).join(" · ") }));
    if (estDesenhos[p.tipo]) return;
    /* (19.315.0) OS COM ALERTA PRIMEIRO, cada um com o motivo e as cópias que iriam para a lixeira: são eles que
       precisam de opinião. Os sem alerta completam até 12. */
    const varios = p.itens.length > 1, alerta = (it) => (it.avisos || []).length > 0;
    const com = p.itens.filter(alerta), sem = p.itens.filter((it) => !alerta(it));
    const mostra = com.slice(0, EST_TXT_ALERTA).concat(sem.slice(0, Math.max(0, 12 - Math.min(com.length, EST_TXT_ALERTA))));
    if (varios && com.length) { temAlerta = true; L.push("   " + t("est_rel_alerta_1o", { n: com.length })); }
    mostra.forEach((it, i) => {
      const av = alerta(it) ? "⚠ " + Array.from(new Set(it.avisos.map(estAvisoTxt))).join("; ") + " — " : "";
      L.push("   " + (varios ? (i + 1) + ") " : "") + av + estItemTexto(p, it, 500));
      if (av && it.forma === "repetido") {
        L.push("      " + t("est_rel_fica_em", { o: it.onde || "", x: estCorta(String(it.lista[0].bloco || "").split(" :: ").slice(0, 2).join(" → "), 400) }));
        it.lista.slice(1).forEach((x) => L.push("      " + t("est_rel_lixo_em", { o: x.onde || "", x: estCorta(String(x.bloco || "").split(" :: ").slice(0, 2).join(" → "), 400) })));
      }
    });
    const falta = p.itens.length - mostra.length, faltaCom = com.length - Math.min(com.length, EST_TXT_ALERTA);
    if (falta > 0) L.push("   " + (faltaCom ? t("est_rel_mais", { n: falta }) : t("est_rel_mais_sem", { n: falta })));
  });
  if (lista.length > EST_TXT_MAX) L.push("", t("est_rel_mais", { n: lista.length - EST_TXT_MAX }));
  L.push("", t(inteiro ? (temAlerta ? "est_rel_fim_itens" : "est_rel_fim_uma") : "est_rel_fim"));
  return L.join("\n");
}
/* (19.310.0) O MESMO TEXTO, NUM ARQUIVO: para guardar, mandar para alguém ou anexar a um relato */
function estNomeArquivo() { return "easyankicards-decisoes-" + leisHojeISO() + ".txt"; }
function estBaixarDecisoes(lista) {
  if (!lista.length) return "";
  const txt = estTextoDecisoes(lista, false), nome = estNomeArquivo();
  let foi = false;
  try { baixarArquivo(txt, nome, "text/plain;charset=utf-8"); foi = true; } catch (e) { foi = false; }
  if (foi) { try { toastMsg(t("est_baixei", { a: nome }), 6000); } catch (e) {} } else uiAlert(t("est_baixar_falhou") + "\n\n" + txt);
  try { reg("ESTEIRA", "texto das decisões " + (foi ? "baixado" : "mostrado (o navegador não deixou baixar)"), nome + " · " + lista.length + " decisão(ões) · " + txt.length + " caracteres"); } catch (e) {}
  return foi ? nome : "";
}
async function estCopiarDecisoes(lista, inteiro) {
  if (!lista.length) return "";
  const txt = estTextoDecisoes(lista, inteiro);
  let foi = false;
  try { await navigator.clipboard.writeText(txt); foi = true; } catch (e) { foi = false; }
  if (foi) { try { toastMsg(t(inteiro ? "est_copiei_uma" : "est_copiei", { n: lista.length }), 5000); } catch (e) {} } else uiAlert(t("est_copie_mao") + "\n\n" + txt);
  try { reg("ESTEIRA", "texto das decisões " + (foi ? "copiado" : "mostrado (o navegador não deixou copiar)"), lista.length + " decisão(ões) · " + txt.length + " caracteres"); } catch (e) {}
  return txt;
}

/* ---------------------------------------------------------------------
 * A TELA
 * ------------------------------------------------------------------- */
/* quem desenha o item que não é "como era / como fica": { corpo(p, it), acoes(p, cx), texto(p) } */
const estDesenhos = {};
/* grupos abertos; quantas propostas e quantos itens já foram mostrados; o modo e onde ele está */
let estGrAbertos = new Set(), estMostra = {}, estUm = false, estUmPos = 0, estUmItem = {}, estResp = {};
let estAutor = "";             /* (19.313.0) o filtro "De quem" (agFiltroChave) */
let estFiltro = "", estAba = "espera", estAbertas = new Set(), estMarc = {}, estAjustando = "", estOcupado = false;
let estVistas = new Set();     /* (19.310.0) as propostas grandes já abertas nesta sessão: a amostra foi vista */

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
  const L = estAgora(), n = L.length, q = L.filter(estPrecisa).length;
  const rot = !n ? "📥" : q ? t("est_botao_q", { n, q }) : t("est_botao_n", { n });
  b.textContent = rot;
  b.classList.toggle("esr-tem", n > 0);
  b.setAttribute("aria-label", n ? rot : t("est_titulo"));
  try { if (typeof fdEsteira === "function") fdEsteira(); } catch (e) {}      /* no celular, só fica no alto com algo a conferir */
}
/* o aviso de que chegou coisa: um só, mesmo que o agente mande vinte propostas seguidas */
let estAvisoTimer = null, estChegaram = 0;
function estAvisarChegada(quantas) {
  estChegaram += quantas || 1;
  try { asChegou(); pdChegou(); } catch (e) {}
  if (estAvisoTimer) clearTimeout(estAvisoTimer);
  estAvisoTimer = setTimeout(() => {
    const n = estChegaram; estChegaram = 0; estAvisoTimer = null;
    if ($("dlgEsteira") && $("dlgEsteira").open) estPintar(); else { try { toastMsg(t("est_chegou", { n }), 5000); } catch (e) {} }
  }, 900);
}
/* a escolha de cada item (estEscolha, estMarcado, estEscolhidos…) mora em esteira-decidir.js */
function estTemAviso(p) { return p.itens.some((x) => (x.avisos || []).length || x.impedido); }
function estAvisoTxt(a) { return a.c === "leitor" ? a.x : cnfOrd(t("est_av_" + a.c, a)); }
/* (19.310.0) O ALERTA DIZ O QUÊ: o motivo mais comum entre os itens, e não só "N com alerta" */
function estAvisosResumo(p) {
  const L = p.itens.filter((x) => (x.avisos || []).length);
  if (!L.length) return "";
  const c = {};
  let top = null;
  L.forEach((x) => x.avisos.forEach((a) => { c[a.c] = (c[a.c] || 0) + 1; if (!top || c[a.c] > c[top.c]) top = a; }));
  return t(Object.keys(c).length > 1 ? "est_n_avisos_x2" : "est_n_avisos_x", { n: L.length, x: estAvisoTxt(top) });
}
/* a proposta grande que ninguém abriu: o "aceitar sem alerta" não passa por cima dela */
function estPedeAmostra(p) {
  return p.estado === "pendente" && !estDesenhos[p.tipo] && p.itens.length > EST_GRANDE && !estVistas.has(p.id) && !estEstaAberta(p);
}
/* (19.315.0) A TELA CHEIA: o botão ⛶ ao lado do ✖ faz a tela ocupar a janela toda; a escolha fica guardada neste aparelho */
const EST_CHEIA = "eac_est_cheia";
function estCheiaLigada() { try { return localStorage.getItem(EST_CHEIA) === "1"; } catch (e) { return false; } }
function estCheiaPintar() {
  const d = $("dlgEsteira"), b = $("btnEstCheia"), sim = estCheiaLigada();
  if (d && d.classList) d.classList.toggle("esr-cheia", sim);
  if (b) {
    const rot = t(sim ? "est_cheia_sair" : "est_cheia");
    b.setAttribute("aria-pressed", sim ? "true" : "false");
    b.setAttribute("aria-label", rot);
    b.title = rot;
  }
}
function estCheia(sim) {
  try { if (sim) localStorage.setItem(EST_CHEIA, "1"); else localStorage.removeItem(EST_CHEIA); } catch (e) {}
  estCheiaPintar();
  try { reg("ESTEIRA", sim ? "tela cheia ligada" : "tela cheia desligada", ""); } catch (e) {}
  return sim;
}
/* (19.316.0) O TIPO À VISTA: um ícone por família (cartões, leis, edital…) no cabeçalho do grupo, no filtro e em cada
   proposta — cor não, porque no app a cor diz ação, sucesso, atenção ou erro */
const EST_ICONE = { cartao_novo: "🃏", cartao_alterado: "🃏", repetido: "🃏", lugar: "🃏", resumo: "📝", questao: "❓",
  edital: "📄", pasta: "📁", lei: "⚖️", lei_nova: "⚖️", ajuda: "💬", assunto: "🔗", depois: "⏳" };
function estIcone(k) { return EST_ICONE[k] || ""; }
function estIconeEl(k, cls) { const s = estEl("span", cls || "esr-ic", estIcone(k)); s.setAttribute("aria-hidden", "true"); return s; }
/* (19.316.0) o caminho "Disciplina › Tópico" com a disciplina em destaque (antes era tudo cinza) */
function estOndeEl(cls, onde, tag) {
  const d = estEl(tag || "div", cls), x = String(onde || ""), i = x.indexOf(" › ");
  if (i < 0) { d.append(estEl("b", "esr-disc", x)); return d; }
  d.append(estEl("b", "esr-disc", x.slice(0, i)), document.createTextNode(x.slice(i)));
  return d;
}
function estAbrirProp(id) { estAbertas = new Set([id]); estPintarLista(); estRolarPara(id); }

/* a próxima só abre sozinha quando é a única: com várias, a pessoa volta para a lista e escolhe (e o botão azul da barra
   nunca troca de proposta debaixo do dedo) */
function estAbrirSeSo() { const L = estFilaUm(); if (L.length === 1 && !estAbertas.size) { estAbertas.add(L[0].id); estGrAbertos.add(estGrupo(L[0])); } }

async function estAbrir() {
  if (!$("dlgEsteira")) return false;
  estFiltro = ""; estAutor = ""; estAba = "espera"; estMarc = {}; estAjustando = ""; estCopiaFeita = false;
  estMostra = {}; estUm = false; estUmPos = 0; estUmItem = {}; estResp = {};
  await estCarregar();
  /* (19.328.0) a pessoa pode ter incluído a lei que faltava: o que espera é conferido de novo */
  try { await cnfRever(); } catch (e) { try { reg("ERRO", "conferir de novo falhou", (e && e.message) || String(e)); } catch (x) {} }
  cnfPed = null; cnfAbertos = new Set();
  aprAoAbrir();     /* (19.340.0) sai do exemplo e, na primeira vez, liga as dicas (esteira-aprender.js) */
  estCheiaPintar();
  estItAba = {}; estFaixa = null; recAgora = null; recMudando = ""; estMenu(false);
  const L = estVisiveis();
  /* (19.318.0) abre na LISTA, com todas à vista; se só há uma decisão, ela já vem aberta */
  estAbertas = new Set();
  estAbrirSeSo();
  const gs = L.map(estGrupo).filter((g, i, a) => a.indexOf(g) === i);
  estGrAbertos = new Set(estAgora().length <= EST_POUCAS ? gs.filter((g) => g !== "depois") : gs.slice(0, 1));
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
  if (it.forma === "campo") {
    /* (19.342.0) item.liso: o "como fica" é um relatório, e não o texto antigo mudado; marcar as diferenças só atrapalharia */
    if (it.liso) return [estEl("div", "esr-texto", it.antes), estEl("div", "esr-texto", it.depois), true];
    const a = it.antes ? estEl("div", "esr-texto") : vazio(t("est_sem_dado")), d = estEl("div", "esr-texto");
    if (it.antes) estDiffLinhas(a, it.antes, it.depois, "antes");
    estDiffLinhas(d, it.antes, it.depois, "depois");
    return [a, d, false];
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

/* pos = { i, n, avanca }: "1 de 6" e, no "uma por vez", o que fazer depois da escolha */
function estItemEl(p, it, pos) {
  const imp = p.estado === "pendente" ? estImpedimento(p, it) : "";
  const el = estEl("div", "esr-item" + (imp ? " esr-parado" : ""));
  const cab = estEl("div", "esr-item-cab");
  const decidido = p.estado !== "pendente";
  if (decidido && (p.itens.length > 1 || it.ajustado)) cab.append(recSeloEl(p, it));
  if (it.forma === "campo" || (it.forma === "lei" && p.itens.length > 1)) cab.append(estEl("b", "", it.onde));
  /* (19.318.0) o alerta é o título do item: é por causa dele que a pessoa está olhando */
  (it.avisos || []).forEach((a) => cab.append(estEl("b", "esr-aviso esr-aviso-tit", "⚠ " + estMaiuscula(estAvisoTxt(a)))));
  if (imp) cab.append(estEl("span", "esr-aviso", "⛔ " + t("est_imp_" + imp)));
  if (it.ajustado && !decidido) cab.append(estEl("span", "esr-selo", t("est_ajustado")));
  if (pos && pos.n > 1) cab.append(estEl("span", "esr-sutil esr-item-pos", t("est_um_pos", { n: pos.i + 1, t: pos.n })));
  const mu = decidido ? recMudarEl(p, it) : [];     /* fechado: um botão ao lado do selo; aberto: os motivos embaixo */
  if (mu.length === 1) cab.append(mu[0]);
  if (!decidido && cnfTem(p)) cab.append(...cnfSelosEl(it));
  if (cab.children.length) el.append(cab);
  if (mu.length > 1) el.append(...mu);
  /* (19.328.0) o defeito explicado, a lei ao lado do cartão e o que dá para fazer (conferir-tela.js) */
  const cf = !decidido && cnfTem(p) ? cnfExtras(p, it) : null;
  /* (19.329.0) por que este cartão, que já era da pessoa, foi mexido */
  const rv = rvcRazaoTxt(it);
  if (rv) el.append(estEl("p", "esr-sutil rvc-porque", rv));
  if (cf && cf.porque) el.append(cf.porque);
  const decide = p.estado === "pendente" && p.itens.length > 1 && !imp;
  if (it.forma === "repetido") {
    el.append(estComparaEl(it));
    if (decide) el.append(estEscolhaEl(p, it, pos && pos.avanca));
    return el;
  }
  const [a, d, soNovo] = estLados(p, it);
  const g = estEl("div", "esr-lados" + (soNovo ? " esr-so-novo" : ""));
  const la = estEl("div", "esr-lado esr-era"), ld = estEl("div", "esr-lado esr-fica");
  if (cf && cf.lei && soNovo) { la.className = "esr-lado cnf-lei"; g.className = "esr-lados"; la.append(...cf.lei); }
  else {
    la.append(estEl("div", "esr-rot", t("est_era")), a);
    if (cf && cf.lei) { const x = estEl("div", "esr-lado cnf-lei cnf-lei-so"); x.append(...cf.lei); el.append(x); }
  }
  ld.append(estEl("div", "esr-rot", t(cf && cf.lei && soNovo && it.forma === "cartao" ? "cnf_no_cartao" : "est_fica")));
  if (cf) cnfMarcar(d, cf.ruins, "cnf-ruim");
  const chaveAj = p.id + "|" + it.k;
  if (estAjustando === chaveAj) {
    const ta = document.createElement("textarea");
    ta.className = "esr-ajuste"; ta.rows = 5; ta.value = it.depois; ta.id = "estAjuste";
    const l = estEl("div", "esr-acoes");
    l.append(estBt(t("est_aj_guardar"), "btn-min btn-min-ok", async () => {
      const okk = await estAjustar(p.id, it.k, ta.value);
      if (!okk) { try { toastMsg(t("eac_sem_cartoes"), 4500); } catch (e) {} return; }
      estAjustando = "";
      cnfDepoisDoAjuste(p.id, it.k);
    }, "btnEstAjGuardar"), estBt(t("cancel_btn"), "btn-min", () => { estAjustando = ""; estPintarLista(); }));
    ld.append(ta, l);
  } else {
    ld.append(d);
    if (p.estado === "pendente" && it.forma === "cartao" && !imp && !(cf && cf.botoes)) ld.append(estBt(t("est_ajustar"), "btn-min esr-bt-ajuste", () => { estAjustando = chaveAj; estPintarLista(); }));
  }
  g.append(la, ld); el.append(g);
  if (cf && cf.botoes && estAjustando !== chaveAj) el.append(cf.botoes);
  const df = decidido || imp ? null : estDef(p);
  if (df && df.rodape) { const pe = estEl("div", "esr-rodape"); pe.append(df.rodape(p, it)); el.append(pe); }
  if (decide) {
    const e = estEscolhaEl(p, it, pos && pos.avanca);
    if (cf && cf.botoes) e.insertBefore(estEl("span", "esr-sutil cnf-como", t("cnf_como_esta")), e.children[0] || null);
    el.append(e);
  }
  return el;
}
function estMaiuscula(x) { const v = String(x || ""); return v.charAt(0).toUpperCase() + v.slice(1); }

function estPintarAcoes(p) {
  const cx = $("estAc_" + p.id);
  if (!cx) return;
  cx.innerHTML = "";
  if (p.estado === "pendente") {
    /* (19.318.0) vários itens: fechada, só dá para conferir; aberta, quem decide é a barra fixa (estBarraPintar) */
    if (estNaBarra(p) && estEstaAberta(p)) { cx.classList.add("esr-acoes-so"); cx.append(estCopiaBt(p)); return; }
    const ds = estDesenhos[p.tipo];
    if (ds && ds.acoes) { ds.acoes(p, cx); estAcoesComuns(p, cx); return; }
    /* a de um item só, com alerta, também se confere antes: o "Aceitar" aparece com ela aberta */
    if (!estEstaAberta(p) && (estVarios(p) || estTemAviso(p))) {
      const am = estBt(t("est_conferir"), "btn-min btn-min-ok", () => { estGrAbertos.add(estGrupo(p)); estAbrirProp(p.id); }, "btnEstConf_" + p.id);
      am.title = estN("est_conferir_aj", p.itens.length);
      cx.append(am);
      estAcoesComuns(p, cx);
      return;
    }
    const ac = estBt(t("est_aceitar"), "btn-min btn-min-ok", () => estAcaoAceitar([p.id]), "btnEstAc_" + p.id);
    ac.disabled = estOcupado;
    cx.append(ac);
    estAcoesComuns(p, cx);
  } else if (p.estado === "aplicada") cx.append(estBt(t("est_desfazer"), "btn-min", () => estAcaoDesfazer(p.id), "btnEstDes_" + p.id));
  else cx.append(estBt(t("est_voltar"), "btn-min", async () => { await estVoltar(p.id); estPintar(); }, "btnEstVol_" + p.id));
}
function estEstaAberta(p) { return estUm || estAbertas.has(p.id); }
/* recusar serve sempre; "depois" e "copiar esta", só com ela aberta (a linha fechada fica curta) */
function estAcoesComuns(p, cx) {
  cx.append(estBt(t("est_recusar"), "btn-min", () => estAcaoRecusar([p.id]), "btnEstRec_" + p.id));
  if (!estEstaAberta(p) && !p.adiada) return;
  cx.append(estBt(t(p.adiada ? "est_trazer" : "est_depois"), "btn-min", () => estAcaoAdiar([p.id], !p.adiada), "btnEstDepois_" + p.id));
  cx.append(estCopiaBt(p));
}
function estCopiaBt(p) {
  const b = estBt("📋", "btn-min", () => estCopiarDecisoes([p], true), "btnEstCopia_" + p.id);
  b.title = t("est_copiar_uma"); b.setAttribute("aria-label", t("est_copiar_uma"));
  return b;
}
function estPropostaEl(p) {
  const el = estEl("section", "esr-prop");
  const aberta = estEstaAberta(p);
  /* uma aberta por vez: abrir outra fecha a anterior, e a lista não cresce sem fim */
  const cab = estBt("", "esr-prop-cab", () => { if (estUm) return; estAbertas = new Set(estAbertas.has(p.id) ? [] : [p.id]); estPintarLista(); estRolarPara(p.id); }, "btnEstAbre_" + p.id);
  cab.setAttribute("aria-expanded", aberta ? "true" : "false");
  const tx = estEl("span", "esr-prop-tx");
  const tit = estEl("span", "esr-prop-tit"), de = estOrigem(p);
  tit.append(estEl("b", "", p.titulo));
  if (de) tit.append(estEl("span", "esr-autor" + (p.autor && p.autor.tipo === "agente" ? " esr-autor-ag" : ""), de));
  tx.append(tit);
  if (p.onde) tx.append(estOndeEl("esr-onde", p.onde, "span"));
  if (p.etapa) tx.append(estEl("span", "esr-sutil", t("est_etapa", { e: p.etapa })));
  const ic = estIcone(p.tipo) ? estIconeEl(p.tipo, "esr-ic esr-ic-prop") : null;
  if (estUm) cab.append(...[ic, tx].filter(Boolean)); else cab.append(...[estEl("span", "esr-seta", aberta ? "▾" : "▸"), ic, tx].filter(Boolean));
  if (p.estado === "pendente" && !estDesenhos[p.tipo]) {
    if (p.itens.length === 1 && !aberta) tx.append(estPreviaEl(p));
    /* aberta, as abas e o título de cada item já dizem os alertas */
    if (!aberta || p.itens.length === 1) { const sl = estEl("span", "esr-selos"); sl.append(...estSelosEl(p)); if (sl.children.length) tx.append(sl); }
  } else if (p.estado === "pendente" && p.itens.some((x) => (x.avisos || []).length)) cab.append(estEl("span", "esr-aviso", estAvisosResumo(p)));
  if (p.estado !== "pendente") cab.append(estEl("span", "esr-selo esr-" + p.estado, recEstadoTxt(p)));
  const ac = estEl("div", "esr-acoes"); ac.id = "estAc_" + p.id;
  el.id = "estP_" + p.id;
  const l1 = estEl("div", "esr-prop-l1"); l1.append(cab, ac);
  el.append(l1);
  if (aberta) {
    const meta = [lixQuando(p.q), p.trabalho && !estDoApp(p) ? t("est_trab", { t: p.trabalho }) : "", p.fonte ? t("est_fonte", { f: p.fonte }) : "", rclConTxt(p)].filter(Boolean).join(" · ");
    el.append(estEl("div", "esr-sutil esr-meta", meta));
    const pq = estPorQueApareceu(p);
    if (pq) el.append(estEl("div", "esr-motivo", pq));
    const fam = p.estado === "pendente" ? "" : recFamiliaTxt(p);
    if (fam) el.append(estEl("div", "esr-sutil", fam));
    const ds = estDesenhos[p.tipo];
    if (ds) { p.itens.forEach((it) => el.append(ds.corpo(p, it))); return el; }
    if (estUm && p.estado === "pendente" && p.itens.length > 1) { estUmItemEl(p, el); return el; }
    /* (19.318.0) os com alerta e os sem alerta em abas, com as contagens: dá para ver o que vai entrar, e não só o que preocupa */
    if (cnfTem(p)) el.append(cnfFaixaEl(p));
    const varios = p.estado === "pendente" && estVarios(p);
    if (varios) estConferirItens(p);
    const q = varios ? estItensDaAba(p) : null, itens = q ? q.L : p.itens;
    if (varios) { estVistas.add(p.id); el.append(estAbasEl(p, q)); }
    const curta = varios && cnfTem(p) && q.aba === "sem";     /* (19.328.0) os prontos em linha curta: cabem mais */
    const lim = estMostra[p.id] || (curta ? 12 : EST_ITENS), resta = itens.length - lim;
    /* (19.328.0) os prontos em linha curta, com o que foi conferido; "Ver" abre o cartão inteiro */
    itens.slice(0, lim).forEach((it, i) => el.append(curta && !cnfVendo(p, it) ? cnfLinhaEl(p, it) : estItemEl(p, it, varios ? { i, n: itens.length } : null)));
    if (resta > 0) el.append(estBt(t("est_ver_itens", { n: Math.min(resta, 10), r: resta }), "btn-min esr-mais", () => { estMostra[p.id] = lim + 10; estPintarLista(); }, "btnEstMaisIt_" + p.id));
  }
  return el;
}
/* UMA POR VEZ, numa proposta de vários itens: um item na tela, a escolha, e o próximo aparece sozinho (os com alerta primeiro) */
function estUmItemEl(p, el) {
  estVistas.add(p.id); estConferirItens(p);
  const L = estItensOrdem(p), i = Math.min(estUmItem[p.id] || 0, L.length), nav = estEl("div", "esr-um-item");
  const vai = (d) => { estUmItem[p.id] = Math.max(0, Math.min(L.length, i + d)); estPintarLista(); };
  if (i >= L.length) {
    nav.append(estEl("span", "", t("est_um_fim")), estBt(t("est_um_rever"), "btn-min", () => { estUmItem[p.id] = 0; estPintarLista(); }, "btnEstUmRever"));
    el.append(nav);
    return;
  }
  const volta = estBt("◀", "btn-min", () => vai(-1), "btnEstItAnt"), segue = estBt("▶", "btn-min", () => vai(1), "btnEstItProx");
  volta.disabled = !i; volta.setAttribute("aria-label", t("est_um_it_ant")); segue.setAttribute("aria-label", t("est_um_it_prox"));
  nav.append(volta, estEl("span", "", t("est_um_item", { n: i + 1, t: L.length })), segue);
  el.append(nav, estItemEl(p, L[i], { i, n: 1, avanca: () => vai(1) }));
}
/* a que cabe na tela só aparece; a maior mostra o começo (o título, e não o fim) */
function estRolarPara(id) { try { const e = $("estP_" + id); if (e) e.scrollIntoView({ block: e.offsetHeight > $("estLista").clientHeight * 0.7 ? "start" : "nearest" }); } catch (e) {} }
/* no "uma por vez", a próxima começa do alto */
function estAoTopo() { if (estUm) try { $("estLista").scrollTop = 0; } catch (e) {} }
function estVisiveis() {
  const ordem = (p) => EST_GRUPOS.indexOf(estGrupo(p));
  return estLista.filter((p) => (estAba === "espera") === (p.estado === "pendente")).filter((p) => !estFiltro || estGrupo(p) === estFiltro)
    .filter((p) => !estAutor || estDeQuem(p) === estAutor)
    .map((p) => ({ p, o: estAba === "espera" ? ordem(p) : 0 }))
    .sort((a, b) => (estAba === "espera" ? a.o - b.o || String(a.p.q).localeCompare(String(b.p.q)) : String(b.p.decidida).localeCompare(String(a.p.decidida))))
    .map((x) => x.p);
}
/* o modo "uma por vez": as de agora (as deixadas para depois só entram quando a pessoa filtra por elas) */
function estFilaUm() { const L = estVisiveis(); return estFiltro === "depois" ? L : L.filter((p) => !p.adiada); }
function estPintarLista() {
  const cx = $("estLista");
  if (!cx) return;
  if (aprEx) return aprPintarLista();
  const topo = cx.scrollTop;
  cx.innerHTML = "";
  const L = estVisiveis(), pn = recPainelEl(), fx = estFaixaEl(!!pn);
  if (fx) cx.append(fx);
  if (pn) cx.append(pn);
  if (!L.length) {
    const v = estEl("div", "esr-nada");
    if (estAba === "espera") {
      const bts = estEl("div", "apr-bts");
      bts.append(estBt(t("pia_titulo"), "btn btn-azul", () => pdAbrir(), "btnEstPedirVazio"), estBt(t("apr_ver"), "btn-min", aprExemploAbrir, "btnEstExemplo"));
      v.append(piaPassosEl(0), estEl("p", "", t("est_nada")), bts);
    }
    else v.append(estEl("p", "", t("est_nada_hist")));
    cx.append(v);
    estPintarPe();
    return;
  }
  const fila = estUm && estAba === "espera" ? estFilaUm() : [];
  if (fila.length) {
    estUmPos = Math.max(0, Math.min(estUmPos, fila.length - 1));
    const p = fila[estUmPos], nav = estEl("div", "esr-um-nav");
    const ant = estBt("◀", "btn-min", () => estUmIr(-1), "btnEstUmAnt"), prox = estBt("▶", "btn-min", () => estUmIr(1), "btnEstUmProx");
    ant.disabled = estUmPos === 0; prox.disabled = estUmPos >= fila.length - 1;
    ant.setAttribute("aria-label", t("est_um_ant")); prox.setAttribute("aria-label", t("est_um_prox"));
    nav.append(ant, estEl("b", "", t("est_um_pos", { n: estUmPos + 1, t: fila.length })), estEl("span", "esr-sutil", (estIcone(estGrupo(p)) ? estIcone(estGrupo(p)) + " " : "") + t("est_t_" + estGrupo(p))), prox);
    cx.append(nav, estEl("p", "esr-gr-exp", t("est_exp_" + estGrupo(p))), estPropostaEl(p));
    estPintarAcoes(p);
    estPintarPe();
    return;
  }
  if (estAba === "feito") {
    if (L.some((p) => p.autor && p.autor.tipo !== "app" && p.tipo !== "ajuda")) cx.append(estEl("p", "esr-gr-exp", t("rec_dec_nota")));
    const lim = estMostra.feito || EST_PAGINA * 2;
    L.slice(0, lim).forEach((p) => { cx.append(estPropostaEl(p)); estPintarAcoes(p); });
    if (L.length > lim) cx.append(estMaisBt("feito", lim, L.length - lim));
  } else {
    const gs = new Map();
    L.forEach((p) => { const g = estGrupo(p); if (!gs.has(g)) gs.set(g, []); gs.get(g).push(p); });
    gs.forEach((G, g) => estGrupoEl(cx, g, G, gs.size === 1));
  }
  cx.scrollTop = topo;
  estPintarPe();
}
function estMaisBt(ch, lim, resta) {
  return estBt(t("est_ver_mais", { n: Math.min(resta, 10), r: resta }), "btn-min esr-mais", () => { estMostra[ch] = lim + 10; estPintarLista(); }, "btnEstMais_" + ch);
}
/* um grupo: o cabeçalho com a contagem (dobra e desdobra), o aceitar do grupo e as primeiras propostas */
function estGrupoEl(cx, g, G, sozinho) {
  const aberto = sozinho || estGrAbertos.has(g);
  const cab = estEl("div", "esr-gr-cab" + (g === "precisa" ? " esr-gr-precisa" : ""));
  const b = estBt("", "esr-gr-bt", () => { if (sozinho) return; if (estGrAbertos.has(g)) estGrAbertos.delete(g); else estGrAbertos.add(g); estPintarLista(); }, "btnEstGr_" + g);
  b.setAttribute("aria-expanded", aberto ? "true" : "false");
  b.append(...[estEl("span", "esr-seta", aberto ? "▾" : "▸"), estIcone(g) ? estIconeEl(g, "esr-ic esr-ic-gr") : null, estEl("b", "", t("est_t_" + g)), estEl("span", "esr-selo", String(G.length))].filter(Boolean));
  cab.append(b);
  const livres = G.filter(estLivre);
  if (livres.length > 1 && !sozinho) {
    const ac = estBt(t("est_gr_aceitar", { n: livres.length }), "btn-min", () => estAcaoAceitar(livres.map((p) => p.id)), "btnEstGrOk_" + g);
    ac.disabled = estOcupado; cab.append(ac);
  }
  if (g === "precisa" && G.some((p) => p.tipo === "lei_nova")) {
    const arq = estArquivoEl("estArqVarios", (fs) => leaDistribuir(fs), true);
    const bt = estBt(t("lea_varios"), "btn-min", () => arq.click(), "btnLeaVarios"); bt.title = t("lea_varios_aj");
    cab.append(arq, bt);
  }
  const caixa = estEl("div", "esr-gr");
  caixa.append(cab); cx.append(caixa);
  if (!aberto) return;
  /* (19.310.0) o que é esta decisão, o que o aceite faz e o que a recusa faz: uma linha, antes das propostas */
  caixa.append(estEl("p", "esr-gr-exp", t("est_exp_" + g)));
  const lim = estMostra[g] || EST_PAGINA;
  /* a que está aberta aparece mesmo que tenha ficado além da página */
  G.filter((p, i) => i < lim || estAbertas.has(p.id)).forEach((p) => { caixa.append(estPropostaEl(p)); estPintarAcoes(p); });
  if (G.length > lim) caixa.append(estMaisBt(g, lim, G.length - lim));
}
function estUmIr(d) { estUmPos += d; estPintarLista(); try { $("estLista").scrollTop = 0; } catch (e) {} }
function estTrocarModo(um) {
  estUm = um === undefined ? !estUm : !!um; estUmPos = 0; estUmItem = {};
  try { reg("ESTEIRA", estUm ? "modo: uma por vez" : "modo: lista", estAgora().length + " esperando"); } catch (e) {}
  estPintar();
  try { $("estLista").scrollTop = 0; } catch (e) {}
}
/* o rodapé: aceitar de uma vez o que não tem alerta nenhum */
/* sem alerta, inteira marcada e de um tipo que pode ir em lote (a lei é sempre uma decisão à parte) */
function estLivre(p) {
  const d = estDef(p);
  /* (19.310.0) a grande que ninguém abriu também fica de fora: o "aceitar sem alerta" não passa por cima da amostra */
  return p.estado === "pendente" && !p.adiada && !(d && d.umaAUma) && !estTemAviso(p) && !estPedeAmostra(p) && p.itens.every((it) => estMarcado(p, it) || p.itens.length === 1);
}
function estSemAlerta() { return estVisiveis().filter(estLivre); }
function estPintarPe() {
  const b = $("btnEstTudo");
  if (!b || aprPe()) return;     /* (19.340.0) no exemplo, o rodapé da fila fica de fora */
  /* (19.318.0) uma decisão por vez no rodapé: com uma proposta aberta, a barra dela; sem, o aceitar de uma vez */
  const barra = estBarraPintar(), L = estAba === "espera" && !estUm && !barra ? estSemAlerta() : [];
  b.hidden = !L.length;
  if ($("estRodape")) $("estRodape").hidden = !barra && !L.length;
  b.disabled = estOcupado;
  b.textContent = estN("est_tudo", L.length);
  const semTexto = estAba !== "espera" || !estVisiveis().length;
  ["btnEstCopiar", "btnEstBaixar"].forEach((id) => { const c = $(id); if (c) c.hidden = semTexto; });
  /* "⋯ Mais" só aparece com algo dentro */
  const m = $("btnEsrMais");
  if (m) m.hidden = ["btnEstCopiar", "btnEstBaixar", "btnEstRelatar"].every((id) => !$(id) || $(id).hidden);
  aprDicas();
}
function estMenu(abrir) {
  const m = $("estMaisMenu"), b = $("btnEsrMais");
  if (!m || !b) return;
  const sim = abrir === undefined ? m.hidden : !!abrir;
  m.hidden = !sim;
  b.setAttribute("aria-expanded", sim ? "true" : "false");
}
function estPintar() {
  if (!$("estLista") || aprPintar()) return;
  _estConferidas = new Set();
  const pend = estPendentes(), agora = estAgora(), q = agora.filter(estPrecisa).length;
  /* (19.310.0) singular e plural de verdade: "1 decisão", "3 decisões", nunca "proposta(s)" */
  const nDep = pend.length - agora.length;
  $("estResumo").textContent = !pend.length ? t("est_resumo_zero") : [agora.length ? estFraseResumo(agora) : t("est_resumo_so_depois"),
    q ? t(q === 1 ? "est_resumo_q1" : "est_resumo_q", { n: q }) : "", agora.length >= EST_MUITAS && !estUm ? t("est_resumo_um") : "", agora.length && nDep ? t(nDep === 1 ? "est_resumo_depois1" : "est_resumo_depois", { n: nDep }) : ""].filter(Boolean).join(" ");
  const fx = $("estFiltros"), ch = $("estChips") || fx;
  fx.innerHTML = "";
  if (ch !== fx) ch.innerHTML = "";
  const aba = (v, rot) => { const b = estBt(rot, "btn-min" + (estAba === v ? " mat-ligado" : ""), () => { estAba = v; estFiltro = ""; estAutor = ""; estUm = false; estPintar(); }, "btnEstAba_" + v); fx.append(b); };
  aba("espera", t("est_aba_espera", { n: pend.length }));
  aba("feito", t("est_aba_feito", { n: estLista.length - pend.length }));
  if (estAba === "espera") {
    if (agora.length > 1 || agora.some((p) => p.itens.length > 1) || estUm) {
      const b = estBt(t("est_modo_um"), "btn-min esr-modo" + (estUm ? " mat-ligado" : ""), () => estTrocarModo(), "btnEstUm");
      b.title = t("est_modo_um_aj"); b.setAttribute("aria-pressed", estUm ? "true" : "false");
      fx.append(b);
    }
    const c = {};
    pend.forEach((p) => { const g = estGrupo(p); c[g] = (c[g] || 0) + 1; });
    const tipos = EST_GRUPOS.filter((k) => c[k]);
    if (estFiltro && !c[estFiltro]) estFiltro = "";
    /* os tipos na linha de baixo: no celular eles quebram a linha em vez de sumir para o lado */
    /* (19.318.0) os grupos da lista já são os tipos: o filtro só aparece com muitas decisões, no "uma por vez" ou quando está ligado */
    if (tipos.length > 1 && (pend.length > EST_POUCAS || estUm || estFiltro)) tipos.forEach((k) => ch.append(estBt((estIcone(k) ? estIcone(k) + " " : "") + t("est_t_" + k) + " " + c[k], "btn-min esr-chip" + (estFiltro === k ? " mat-ligado" : ""), () => { estFiltro = estFiltro === k ? "" : k; estUmPos = 0; estPintar(); }, "btnEstF_" + k)));
  }
  if (ch !== fx) ch.hidden = !ch.children.length;
  estPintarAutores(estAba === "espera" ? pend : estLista.filter((p) => p.estado !== "pendente"));
  /* (19.314.0) sempre à mão: é lá que se liga a conexão com os agentes do computador */
  if ($("btnEstAgentes")) $("btnEstAgentes").hidden = false;
  $("btnEstSugerir").hidden = estAba !== "espera";
  $("btnEstPedir").hidden = estAba !== "espera" || !pend.length;     /* vazia, o botão grande do meio já é este */
  estPintarLista();
}

/* (19.313.0) "De quem": só aparece quando há mais de um autor na aba; o filtro que sumiu da aba é solto */
function estPintarAutores(lista) {
  const cx = $("estAutores");
  if (!cx) return;
  cx.innerHTML = "";
  const c = {}, rot = {}, ordem = [];
  lista.forEach((p) => { const k = estDeQuem(p); if (!c[k]) { c[k] = 0; rot[k] = estOrigem(p) || t("ag_sem_registro"); ordem.push(k); } c[k]++; });
  if (estAutor && !c[estAutor]) estAutor = "";
  if (ordem.length > 1) {
    cx.append(estEl("span", "esr-sutil", t("est_de")));
    const bt = (k, txt, i) => cx.append(estBt(txt, "btn-min esr-chip" + (estAutor === k ? " mat-ligado" : ""), () => {
      estAutor = k; estUmPos = 0;
      try { reg("ESTEIRA", "filtro de quem", k || "todos"); } catch (e) {}
      estPintar();
    }, "btnEstDe_" + i));
    bt("", t("est_de_todos", { n: lista.length }), "todos");
    ordem.sort((a, b) => c[b] - c[a]).forEach((k, i) => bt(k, rot[k] + " " + c[k], i));
  }
  cx.hidden = !cx.children.length;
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

/* ---------------- PRECISA DE VOCÊ: a pergunta do agente ---------------- */
/* o texto de um arquivo que a pessoa entrega (o mesmo leitor das leis; .txt à parte). { nome, texto } ou null, com o aviso */
async function estLerArquivo(file) {
  if (!file) return null;
  if (/\.(?:txt|md|csv)$/i.test(file.name || "")) {
    try { const tx = String(await file.text()); if (tx.trim()) return { nome: file.name, texto: tx, tipo: "txt", riscados: 0 }; } catch (e) {}
    try { toastMsg(t("lei_arq_vazio"), 6000); } catch (e) {}
    return null;
  }
  const l = await leiLerArquivoLei(file);
  return l ? { nome: file.name || "", texto: l.r.texto, tipo: l.tipo, riscados: l.r.n || 0 } : null;
}
/* um campo de arquivo escondido; o botão ao lado o abre */
function estArquivoEl(id, aoLer, varios) {
  const i = document.createElement("input");
  i.type = "file"; i.id = id; i.hidden = true; i.accept = ".pdf,.docx,.htm,.html,.txt"; if (varios) i.multiple = true;
  i.onchange = () => { const fs = Array.from(i.files || []); try { i.value = ""; } catch (e) {} if (fs.length) aoLer(varios ? fs : fs[0]); };
  return i;
}
estDesenhos.ajuda = {
  texto: (p) => [p.dados.tentei ? t("est_aj_tentei", { x: estCorta(p.dados.tentei, 300) }) : "", (p.dados.opcoes || []).length ? t("est_rel_opcoes", { l: p.dados.opcoes.join(" / ") }) : ""].filter(Boolean).join("\n   "),
  corpo: (p) => {
    const el = estEl("div", "esr-item"), d = p.dados || {};
    if (d.tentei) el.append(estEl("p", "esr-motivo", t("est_aj_tentei", { x: d.tentei })));
    if (p.estado !== "pendente") {
      const r = p.resposta;
      if (r) el.append(estEl("p", "esr-motivo", t("est_aj_sua", { x: [r.assumo ? t("est_aj_assumiu") : "", r.opcao, r.texto, r.arquivo ? "📄 " + r.arquivo.nome : ""].filter(Boolean).join(" · ") })), estEl("p", "esr-sutil", t(p.lida ? "est_aj_lida" : "est_aj_nao_lida")));
      return el;
    }
    const R = estResp[p.id] = estResp[p.id] || {};
    const ops = estEl("div", "pia-ops");
    (d.opcoes || []).forEach((o, i) => ops.append(piaRadio("estOp_" + p.id, "estOp_" + p.id + "_" + i, R.opcao === o, () => { R.opcao = o; estPintarLista(); }, [estEl("span", "pia-tx", o)])));
    if ((d.opcoes || []).length) el.append(ops);
    const ta = document.createElement("textarea");
    ta.id = "estTx_" + p.id; ta.className = "esr-ajuste esr-resposta"; ta.rows = 2; ta.placeholder = t((d.opcoes || []).length ? "est_aj_ph_mais" : "est_aj_ph"); ta.value = R.texto || "";
    ta.oninput = () => { R.texto = ta.value; const b = $("btnEstResp_" + p.id); if (b) b.disabled = !estRespPronta(R); };
    const arq = estArquivoEl("estArq_" + p.id, async (f) => { const a = await estLerArquivo(f); if (a) { R.arquivo = a; estPintarLista(); } });
    const l = estEl("div", "esr-acoes");
    l.append(arq, estBt(t("est_aj_arquivo"), "btn-min", () => arq.click(), "btnEstArq_" + p.id));
    if (R.arquivo) l.append(estEl("span", "esr-selo", "📄 " + R.arquivo.nome));
    el.append(ta, l);
    return el;
  },
  acoes: (p, cx) => {
    if (!estEstaAberta(p)) { cx.append(estBt(t("est_aj_ver"), "btn-min btn-min-ok", () => { estAbertas = new Set([p.id]); estPintarLista(); estRolarPara(p.id); }, "btnEstVer_" + p.id)); return; }
    const b = estBt(t("est_aj_responder"), "btn-min btn-min-ok", () => estAcaoResponder(p.id, estResp[p.id]), "btnEstResp_" + p.id);
    b.disabled = !estRespPronta(estResp[p.id]);
    const a = estBt(t("est_aj_assumir"), "btn-min", () => estAcaoResponder(p.id, Object.assign({}, estResp[p.id], { assumo: true })), "btnEstAssumo_" + p.id);
    a.title = t("est_aj_assumir_aj");
    cx.append(b, a);
  },
};
function estRespPronta(r) { return !!(r && (r.opcao || String(r.texto || "").trim() || r.arquivo)); }
async function estAcaoResponder(id, r) {
  const foi = await estResponder(id, r);
  if (foi) { delete estResp[id]; estAbertas.delete(id); }
  estPintar(); estAoTopo();
  try { toastMsg(t(foi ? "est_aj_foi" : "est_aj_falta"), 5000); } catch (e) {}
  return foi;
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
  const esc = {}, nao = {}, um = ids.length === 1 ? estDe(ids[0]) : null, tipo = um ? um.tipo : "";
  ids.forEach((id) => { const p = estDe(id); if (p) { esc[id] = estEscolhidos(p); nao[id] = estEscolhidos(p, "nao"); } });
  let r;
  try { r = await estAceitar(ids, esc, nao); }
  catch (e) { r = { propostas: 0, itens: 0, pulados: 0, falhas: [(e && e.message) || String(e)], ids: [], restos: [], recusados: 0 }; }
  estOcupado = false;
  ids.forEach((id) => estAbertas.delete(id));
  if (um) estFaixaGuardar(um, r); else estFaixa = null;
  const pede = recPerguntar(r.nao || []);
  estAbrirSeSo();
  estRepintarApp();
  estPintar(); estAoTopo();
  /* a faixa do que entrou fica no alto: a lista sobe até ela (e o aviso solto não repete a mesma coisa) */
  if (estFaixa || pede) try { $("estLista").scrollTop = 0; } catch (e) {}
  if (r.falhas.length) uiAlert(t("est_falhou", { l: r.falhas.join("\n") }));
  else if ((!estFaixa && !pede) || r.pulados) try { toastMsg(r.pulados ? t("est_ok_pulados", { n: r.itens, p: r.pulados }) : r.itens ? (tipo ? "✓ " + estEntrou(tipo, r.itens) + " " + t("est_ef_dec") : estN("est_ok", r.itens)) : t(tipo === "repetido" ? "est_separados" : "est_recusada"), 5000); } catch (e) {}
  /* o que houve está escrito no alto da lista; o aviso solto só troca o "aplicando…", que já acabou */
  else try { toastMsg(t("rec_feito"), 1800); } catch (e) {}
  return r;
}
async function estAcaoRecusar(ids) {
  const rep = ids.length && ids.every((id) => (estDe(id) || {}).tipo === "repetido");
  await estRecusar(ids);
  ids.forEach((id) => estAbertas.delete(id));
  estAbrirSeSo();
  /* a recusa já valeu; o motivo é opcional e aparece no alto da lista */
  const pede = recPerguntar(ids);
  estPintar(); estAoTopo();
  if (pede) try { $("estLista").scrollTop = 0; } catch (e) {}
  else try { toastMsg(t(rep ? "est_separados" : "est_recusada"), 5000); } catch (e) {}
}
async function estAcaoAdiar(ids, sim) {
  await estAdiar(ids, sim);
  ids.forEach((id) => estAbertas.delete(id));
  if (sim && !estUm) estAbrirSeSo();
  estPintar(); estAoTopo();
  try { toastMsg(t(sim ? "est_adiada" : "est_trazida"), 4000); } catch (e) {}
}
async function estAcaoDesfazer(id) {
  const r = await estDesfazer(id);
  estRepintarApp();
  estPintar();
  if (!r.ok) uiAlert(t(["mudou", "aberto", "respondida", "lida", "pela_tela"].indexOf(r.motivo) >= 0 ? "est_des_" + r.motivo : "est_des_falhou", { m: r.motivo || "?" }));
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
  const n = (r1.ok ? r1.resumo.grupos : 0) + (r2.ok ? r2.resumo.vinculos - (r2.jaRecusados || []).length : 0);
  estPintar();
  try { toastMsg(t(n ? "est_sugeriu" : "est_sugeriu_nada", { n }), 5000); } catch (e) {}
}

function estIniciar() {
  const liga = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  liga("btnEsteira", () => estAbrir());
  liga("btnEsteiraX", () => $("dlgEsteira").close());
  liga("btnEstCheia", () => estCheia(!estCheiaLigada()));
  estCheiaPintar();
  liga("btnEstTudo", () => estAcaoAceitar(estSemAlerta().map((p) => p.id)));
  liga("btnEstSugerir", () => estAcaoSugerir());
  /* (19.310.0) "⋯ Mais": copiar, baixar e reportar moram num menu; tocar num item fecha o menu */
  liga("btnEsrMais", () => estMenu());
  liga("btnEstCopiar", () => { estMenu(false); return estCopiarDecisoes(estAba === "espera" ? estVisiveis() : [], false); });
  liga("btnEstBaixar", () => { estMenu(false); return estBaixarDecisoes(estAba === "espera" ? estVisiveis() : []); });
  const menu = $("estMaisMenu");
  if (menu && menu.addEventListener) menu.addEventListener("click", () => estMenu(false));
  /* tocar fora do menu também fecha */
  const dlgM = $("dlgEsteira");
  if (dlgM && dlgM.addEventListener) dlgM.addEventListener("click", (ev) => {
    const cx = $("btnEsrMais") && $("btnEsrMais").parentNode;
    if (cx && cx.contains && ev && ev.target && !cx.contains(ev.target)) estMenu(false);
  });
  /* setas no "uma por vez" (menos quando se está escrevendo) */
  const dlg = $("dlgEsteira");
  if (dlg) dlg.onkeydown = (ev) => {
    if (ev && ev.key === "Escape" && $("estMaisMenu") && !$("estMaisMenu").hidden) { if (ev.preventDefault) ev.preventDefault(); estMenu(false); return; }
    if (!estUm || !ev || /^(?:INPUT|TEXTAREA|SELECT)$/.test((ev.target && ev.target.tagName) || "")) return;
    const d = ev.key === "ArrowRight" ? 1 : ev.key === "ArrowLeft" ? -1 : 0, n = estFilaUm().length;
    if (d && estUmPos + d >= 0 && estUmPos + d < n) { if (ev.preventDefault) ev.preventDefault(); estUmIr(d); }
  };
  return estCarregar();
}
