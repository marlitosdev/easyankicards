/* =====================================================================
 * REVISAR CARTÕES COM A IA (19.329.0)
 *
 * POR QUE EXISTE. O agente conectado sabia reescrever um cartão, mas só se a pessoa pedisse, e sem ver o que ela marcou no
 * estudo, o que ela erra muito nem o cartão com redação antiga da lei. Aqui o APP procura (sem gastar IA) e oferece; o
 * agente recebe cada cartão com o motivo e, quando a biblioteca tem, com o texto da lei.
 *
 * O CAMINHO
 *   rvcPreparar ──▶ rvcLista ──▶ sugestão "revisar" (pedidos.js, menu-agente.js) ──▶ pedido na fila
 *                          └──▶ estado.resumo: o agente fica sabendo ao consultar o app, sem ninguém perguntar
 *     ──▶ rvcPacote (o cartão, o motivo, a lei) ──▶ cartoes.editar ──▶ Para conferir ──aceitou──▶ rvcAceitos: a marca sai
 *
 * ┌── MAPA DO ARQUIVO ───────────────────────────────────────────────┐
 * │ rvcPreparar, rvcDaLei   o cartão guardado × a lei da biblioteca  │
 * │ rvcMotivos, rvcLista    quem precisa de revisão, e por quê       │
 * │ rvcTopicos, rvcOnde     de que tópico ou disciplina ela falou    │
 * │ rvcEscolher, rvcPacote  o lote que vai para o agente             │
 * │ rvcTentou, rvcAceitos, rvcDesfez   a memória do que já passou    │
 * │ rvcRazao, rvcRazaoTxt   o motivo na tela "Para conferir"         │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * REGRAS DE OURO ao mexer aqui:
 *  1. A ORDEM É A DO ESTRAGO: o errado e o que não bate com a lei ensinam errado; o fraco só ensina pouco.
 *  2. A COMPARAÇÃO COM A LEI É CARA: em fatias, com o resultado guardado enquanto o cartão e a biblioteca não mudam. Quem
 *     precisa da lista completa espera rvcPreparar(); quem desenha a tela usa o que já se sabe.
 *  3. NADA VOLTA PARA SEMPRE: depois de RVC_VEZES sem solução (recusado, ou sem proposta) o cartão para de ser oferecido.
 *     Uma marca nova da pessoa, ou um defeito novo na lei, traz de volta.
 *  4. NÃO MUDA CARTÃO NENHUM. Quem propõe é cartoes.editar; quem aceita é a pessoa.
 *  5. O CARTÃO NÃO TEM EDITAL. O assunto do pedido é procurado em tudo o que está guardado, não só no edital aberto; e o
 *     que não foi achado é dito, nunca trocado em silêncio pelos mais graves de todos.
 * ===================================================================== */
const RVC_LOTE = 15;            /* cartões num pedido */
const RVC_VEZES = 2;
const RVC_FATIA = 25;           /* ms de trabalho antes de devolver a vez à tela */
const RVC_LEI_MAX = 1500;       /* letras da lei que vão com cada cartão */
const RVC_GRUPOS = ["errado", "lei", "marcado", "erra", "fraco"];     /* a ordem */
let rvcCache = { b: "", m: new Map() };
let rvcIndo = null;

/* ---------------- o cartão guardado × a lei ---------------- */
/* a biblioteca e a que tópicos cada lei está ligada: mudou, o que se sabia não vale */
function rvcBiblioteca() { let n = 0; try { leisLista().forEach((l) => { n += (l.topicos || []).length; }); } catch (e) {} return cnfBiblioteca() + "/" + n; }
function rvcCh(n) { return n.chave + "|" + String(n.card.raw || "") + "|" + String(n.card.more || ""); }
/* sem citação e sem trecho de lei, não há o que comparar */
function rvcTemLei(c) { return /\bart(?:s|igos?)?\b/i.test([c.front, c.back, c.more].join(" ")) || cnfTrechos(c).length > 0; }
/* os defeitos com a lei de um cartão guardado */
function rvcDaLei(n, cx) {
  if (!rvcTemLei(n.card)) return [];
  cx.tops = cx.tops || new Map();
  if (!cx.tops.has(n.chave)) { let L = []; try { L = leisDoTopico(n.chave); } catch (e) { L = []; } cx.tops.set(n.chave, L); }
  cx.topico = cx.tops.get(n.chave);
  return cnfCartao(n.card, cx).avisos.filter((a) => a.c !== "fraco");
}
/* devolve a vez à tela (o setTimeout de uma aba escondida espera um segundo; o canal, não) */
function rvcVez() {
  return new Promise((r) => {
    if (typeof MessageChannel !== "function") return r();
    const c = new MessageChannel();
    c.port1.onmessage = () => { c.port1.close(); r(); };
    c.port2.postMessage(0);
  });
}
/* compara o que ainda não foi comparado. Várias chamadas ao mesmo tempo são uma só */
function rvcPreparar() {
  if (!rvcIndo) rvcIndo = rvcFazer().catch((e) => { try { reg("ERRO", "revisar cartões: a comparação com a lei falhou", (e && e.message) || String(e)); } catch (x) {} return 0; }).then((n) => { rvcIndo = null; return n; });
  return rvcIndo;
}
async function rvcFazer() {
  const b = rvcBiblioteca(), t0 = Date.now(), velho = rvcCache.b === b ? rvcCache.m : new Map(), m = new Map(), cx = cnfContexto("");
  let vez = Date.now(), novos = 0;
  for (const n of estNotas()) {
    const k = rvcCh(n);
    if (m.has(k)) continue;
    if (velho.has(k)) { m.set(k, velho.get(k)); continue; }
    let av = [];
    try { av = rvcDaLei(n, cx); } catch (e) { av = []; }
    m.set(k, av); novos++;
    if (Date.now() - vez >= RVC_FATIA) { await rvcVez(); vez = Date.now(); }
  }
  rvcCache = { b, m };
  if (novos) try { reg("REVISAR", "cartões comparados com a lei", novos + " novo(s) de " + m.size + " · " + Array.from(m.values()).filter((x) => x.length).length + " com diferença · " + (Date.now() - t0) + " ms"); } catch (e) {}
  return novos;
}

/* ---------------- quem precisa ---------------- */
/* a memória mora junto da do "Melhorar cartões", com chave própria: { t: vezes, ok, em, d: o defeito de então } */
function rvcMem(c) { return ceChaveCartao(c, "revisar"); }
function rvcAss(lei) { return (lei || []).length ? cqHash(JSON.stringify(lei.map((a) => [a.c, a.a, a.s || "", a.l, a.dif || [], a.falta || []]))) : ""; }
function rvcSaiu(r, marca, lei) {
  if (!r || !(r.ok || (r.t || 0) >= RVC_VEZES)) return false;
  if (marca && String(marca.em || "") > String(r.em || "")) return false;
  const d = rvcAss(lei);
  return !d || d === (r.d || "");
}
/* { grupo, marca, erros, lei: [avisos], fraco: [faltas] } ou null; sabe = o que ler uma vez só para muitos cartões */
function rvcMotivos(n, sabe) {
  const s = sabe || rvcSabe(), marca = s.marcas[cavChave(n)] || null, av = ceAvaliar(n.card);
  const erros = estcIdsDoCard(n.card).reduce((m, id) => Math.max(m, (s.regs[id] || {}).l || 0), 0), erra = erros >= ESTC_LEECH_LIMIAR;
  const lei = s.lei(n), fraco = av.nivel === "fraco" ? av.essenciais.slice() : [];
  const grupo = marca && cavEhFora(marca) ? "errado" : lei.length ? "lei" : marca ? "marcado" : erra ? "erra" : fraco.length ? "fraco" : "";
  return grupo ? { grupo, marca, erros: erra ? erros : 0, lei, fraco, nota: av.nota } : null;
}
/* com a lei do que já foi comparado; o que falta comparar conta como "sem defeito conhecido" */
function rvcSabe() {
  const vale = rvcCache.b === rvcBiblioteca() ? rvcCache.m : new Map();
  return { marcas: cavLer(), regs: cavRegsAgenda(), rev: ceRevLer(), lei: (n) => vale.get(rvcCh(n)) || [] };
}
/* os cartões de EXEMPLO com que a bancada nasce não são da pessoa */
function rvcExemplos() {
  if (!rvcExemplos.s) rvcExemplos.s = new Set([].concat(...Object.keys(UI).map((l) => parseText(String(UI[l].example || ""), []).cards.map((c) => String(c.raw || "").trim()))));
  return rvcExemplos.s;
}
/* [{ n: o cartão, m: os motivos }], do mais grave para o menos; chaves = só destes tópicos ("disciplina›" = ela toda) */
function rvcLista(chaves) {
  const s = rvcSabe(), so = chaves && chaves.length ? new Set(chaves.map(matChaveNormal)) : null, L = [];
  const dentro = (n) => !so || so.has(matChaveNormal(n.chave)) || so.has(matChaveNormal(matChave(n.disciplina, "")));
  /* o que já espera em Para conferir (também em Depois) não é pedido de novo */
  const espera = new Set([].concat(...estPendentes().filter((p) => p.tipo === "cartao_alterado").map((p) => p.itens.map((x) => x.k))));
  estNotas().forEach((n) => {
    if (cqEhBancada(n.chave) && rvcExemplos().has(String(n.card.raw || "").trim())) return;
    if (espera.has(n.id) || !dentro(n)) return;
    const m = rvcMotivos(n, s);
    if (!m || rvcSaiu(s.rev[rvcMem(n.card)], m.marca, m.lei)) return;
    /* o fraco que já passou pelo "Melhorar cartões" não volta por aqui */
    if (m.grupo === "fraco") { const r = s.rev[ceChaveCartao(n.card, "completar")]; if (r && (r.ok || (r.t || 0) >= CE_LIM.tentativas)) return; }
    L.push({ n, m });
  });
  const o = (x) => RVC_GRUPOS.indexOf(x.m.grupo);
  return L.sort((a, b) => o(a) - o(b) || b.m.erros - a.m.erros || a.m.nota - b.m.nota || String(a.n.topico).localeCompare(String(b.n.topico)));
}
function rvcConta(L) { const c = {}; L.forEach((x) => { c[x.m.grupo] = (c[x.m.grupo] || 0) + 1; }); return c; }
/* "2 marcados como errados · 8 diferentes da lei" */
function rvcContaTxt(c) { return RVC_GRUPOS.filter((g) => (c || {})[g]).map((g) => estN("rvc_n_" + g, c[g])).join(" · "); }

/* ---------------- de que cartões a pessoa falou ---------------- */
/* o jeito de pedir não é assunto */
const RVC_SEM = new Set(("revisa revisar revise revisem revisao reveja revejam rever melhora melhorar melhore melhorem melhoria corrija corrijam corrigir correcao conserta consertar conserte consertem arruma arrumar arrume arrumem "
  + "errado errados errada erradas fraco fracos fraca fracas ruim ruins pior piores desatualizado desatualizados antigo antigos velho velhos marcado marcados marquei errei erro erros "
  + "todos todas tudo cada mais menos muito favor agora quero queria preciso precisa precisam atencao pode poderia ajude ajuda uma uns umas nos nas aos por pelo pela pelos pelas sem seu sua seus suas este esta esses essas estao sao tem entre "
  + "direito leis edital concurso disciplina materia assunto assuntos topicos flashcard flashcards card cards review improve fix wrong weak outdated old the and all about from with that need needs please attention").split(" "));
/* as palavras que dizem o assunto, sem plural nem gênero; de número, só o da lei e o ano ("4.320" = "4320") */
function rvcPalavras(s) {
  return Array.from(new Set(cmNormal(String(s || "").replace(/(\d)\.(?=\d{3})/g, "$1")).split(" ").filter((w) => w.length > 2 && !RVC_SEM.has(w) && !PD_VAZIAS.has(w))
    .map((w) => w.replace(/(?:oes|aes|ao|ais|eis|is|al|el|il|es|s)$/, "").replace(/[ao]$/, "")).filter(Boolean)));
}
/* onde há cartão guardado, em qualquer edital: cada tópico e, com topico "", cada disciplina inteira: [{ chave, disciplina, topico, rever }] */
function rvcTopicos() {
  const n = new Map(), D = new Map();
  rvcLista().forEach((x) => n.set(x.n.chave, (n.get(x.n.chave) || 0) + 1));
  const T = Object.keys(matResumos).filter((k) => matContarCartoes(k)).map((k) => { const r = matResumos[k], p = k.split("›"); return { chave: k, disciplina: r.disciplina || p[0], topico: r.topico || p.slice(1).join("›"), rever: n.get(k) || 0 }; });
  T.forEach((x) => { const chave = matChave(x.disciplina, ""), k = matChaveNormal(chave), d = D.get(k) || { chave, disciplina: x.disciplina, topico: "", rever: 0 }; d.rever += x.rever; D.set(k, d); });
  return T.concat(Array.from(D.values()));
}
/* { pediu: o texto cita um assunto, achados: os lugares que combinam, do mais certo para o menos }; onde = o de rvcTopicos() */
function rvcOnde(texto, onde) {
  const P = rvcPalavras(texto), T = new Set(P);
  if (!P.length) return { pediu: false, achados: [] };
  return { pediu: true, achados: onde.map((x) => {
    const W = rvcPalavras(x.topico || x.disciplina), n = W.filter((w) => T.has(w)).length, f = W.length ? n / W.length : 0;
    /* a disciplina citada junto separa os tópicos de mesmo nome */
    const nome = new Set(W.concat(x.topico ? rvcPalavras(x.disciplina) : [])), g = P.filter((w) => nome.has(w)).length / P.length;
    return { x, v: n * g * (x.topico ? f : 1), cheio: g === 1 && x.rever > 0 ? 1 : 0, vale: n > 0 && (f === 1 || g === 1 || (n > 1 && f >= 0.5)) };
  }).filter((r) => r.vale).sort((a, b) => b.cheio - a.cheio || b.v - a.v || b.x.rever - a.x.rever).slice(0, 6).map((r) => r.x) };
}
function rvcNome(x) { return x.topico || x.disciplina; }

/* ---------------- o lote do agente ---------------- */
/* (19.344.0) p.so = os cartões que a pessoa apontou na biblioteca (pedir-atalhos.js): só eles, mesmo os que já passaram por aqui */
function rvcEscolher(p) {
  if (!p.so) return rvcLista((p.alvos || []).map((x) => x.chave)).slice(0, RVC_LOTE);
  const s = rvcSabe(), mapa = estNotasPorId();
  return p.so.filter((id) => mapa.has(id)).map((id) => ({ n: mapa.get(id), m: rvcMotivos(mapa.get(id), s) })).filter((x) => x.m).slice(0, RVC_LOTE);
}
/* o motivo em palavras, para o agente */
function rvcPorQue(m) {
  const L = [];
  if (m.marca) L.push(t("rvc_a_marca", { m: cavMotivosTxt(m.marca) }) + (m.marca.obs ? " " + t("rvc_a_obs", { x: m.marca.obs }) : ""));
  m.lei.forEach((a) => L.push((cnfOrd(estMaiuscula(estAvisoTxt(a))) + ". " + cnfPorQue(a)).trim()));
  if (m.erros) L.push(t("rvc_a_erra", { n: m.erros }));
  if (m.fraco.length) L.push(cnfPorQue({ c: "fraco", f: m.fraco }));
  return L;
}
/* os cartões do pedido. p.rv = os ids escolhidos quando o agente o pegou: na volta, só o que ainda falta */
function rvcPacote(p) {
  const s = rvcSabe(), mapa = p.rv ? estNotasPorId() : null, ja = new Set([].concat(...pdProps(p).map((x) => x.itens.map((it) => it.k))));
  const L = p.rv ? p.rv.filter((id) => mapa.has(id) && !ja.has(id)).map((id) => ({ n: mapa.get(id), m: rvcMotivos(mapa.get(id), s) })).filter((x) => x.m) : rvcEscolher(p);
  return L.map(({ n, m }) => {
    const bloco = estBlocoDoCard(n.card), lei = cnfLeiDoItem({ forma: "cartao", depois: bloco, avisos: m.lei }, RVC_LEI_MAX);
    return Object.assign({ id: n.id, disciplina: n.disciplina, topico: n.topico, texto: bloco, porque: rvcPorQue(m) },
      lei ? { lei: { nome: cnfLeiNome(lei.lei), artigo: lei.num, texto: lei.texto, talvez: !!lei.talvez } } : {});
  });
}

/* ---------------- a memória ---------------- */
function rvcAnotar(cards, fn) {
  if (!cards.length) return;
  const m = ceRevLer(), agora = new Date().toISOString();
  cards.forEach((c) => { const k = rvcMem(c.card), r = Object.assign({}, m[k]); fn(r, c); r.q = agora.slice(0, 10); r.em = agora; m[k] = r; });
  ceRevGravar(m);
}
/* a biblioteca é lida uma vez para todos os cartões da vez */
function rvcLeiAgora(n, cx) { try { return rvcDaLei(n, cx); } catch (e) { return []; } }
/* não resolveu (recusado, ou o agente não propôs nada): conta uma vez */
function rvcTentou(notas, volta) {
  if (volta) { const m = ceRevLer(); notas.forEach((n) => { const r = m[rvcMem(n.card)]; if (r && r.t) r.t--; }); ceRevGravar(m); return; }
  const cx = cnfContexto("");
  rvcAnotar(notas, (r, n) => { r.t = (r.t || 0) + 1; r.d = rvcAss(rvcLeiAgora(n, cx)); });
}
/* os cartões de uma proposta de cartoes.editar, como estavam */
function rvcNotas(itens) { return itens.map((it) => { const b = estBlocos(it.antes)[0]; return b ? { chave: it.chave, card: b.card } : null; }).filter(Boolean); }
/* (pedidos.js) o pedido terminou: o cartão que voltou sem proposta conta uma vez */
function rvcConcluiu(p, props) {
  if (!p.rv) return 0;
  const veio = new Set([].concat(...props.map((x) => x.itens.map((it) => it.k)))), mapa = estNotasPorId();
  const L = p.rv.filter((id) => !veio.has(id) && mapa.has(id)).map((id) => mapa.get(id));
  rvcTentou(L);
  return L.length;
}
/* (comandos.js) aceitos: a marca sai, e o cartão novo não volta para a fila. Devolve as marcas, para o desfazer */
function rvcAceitos(itens) {
  const marcas = [], cx = cnfContexto("");
  itens.forEach((it) => {
    const n = { chave: it.chave, card: { front: it.front } }, v = cavTirar(n);
    if (v) marcas.push({ chave: it.chave, front: it.front, v });
  });
  const novos = [].concat(...itens.map((it) => estBlocos(it.depois).map((b) => ({ chave: it.chave, card: b.card }))));
  rvcAnotar(novos, (r, n) => { r.ok = 1; r.d = rvcAss(rvcLeiAgora(n, cx)); });
  /* e para o "Melhorar cartões", como numa rodada aceita lá */
  const m = ceRevLer();
  novos.forEach((n) => { m[ceChaveCartao(n.card, "completar")] = { ok: 1, q: new Date().toISOString().slice(0, 10) }; });
  ceRevGravar(m);
  try { reg("REVISAR", "cartões aceitos", itens.length + " · " + marcas.length + " marca(s) tirada(s)"); } catch (e) {}
  return marcas;
}
function rvcDesfez(marcas) { (marcas || []).forEach((x) => cavRestaurar({ chave: x.chave, card: { front: x.front } }, x.v)); }

/* ---------------- na tela ---------------- */
/* o que havia de errado no cartão, guardado no item da proposta; depois = os cartões novos */
function rvcRazao(n, depois, sabe, cx) {
  let lei = [];
  try { lei = rvcDaLei(n, cx); } catch (e) { lei = []; }
  const m = rvcMotivos(n, Object.assign({}, sabe, { lei: () => lei }));
  if (!m) return null;
  const r = [];
  if (m.marca) r.push({ c: "marca", m: (m.marca.m || []).slice() });
  m.lei.slice(0, 2).forEach((a) => r.push({ c: a.c, a: a.a, l: a.l }));
  if (m.erros) r.push({ c: "erra", n: m.erros });
  if (m.fraco.length) r.push({ c: depois.some((c) => ceNivel(c) === "fraco") ? "fraco_ainda" : "fraco" });
  return r;
}
function rvcRazaoTxt(it) {
  if (!it.rv || !it.rv.length) return "";
  return t("rvc_porque", { l: it.rv.map((r) => cnfOrd(r.c === "marca" ? t("rvc_r_marca", { m: cavMotivosTxt(r) }) : t("rvc_r_" + r.c, r))).join("; ") });
}
if (typeof module !== "undefined" && module.exports) module.exports = { rvcPreparar, rvcLista, rvcPacote, rvcRazaoTxt };
