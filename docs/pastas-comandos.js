/* =====================================================================
 * AS PASTAS PELOS COMANDOS (19.342.0)
 *
 * POR QUE EXISTE. A pessoa arruma cartões em pastas próprias (fora dos editais) e leis e julgados em pastas livres. A IA
 * lia as leis e movia cartões, mas não via as pastas nem podia propor uma. Aqui ela lê, propõe criar e propõe guardar.
 *
 * ┌── MAPA DO ARQUIVO ───────────────────────────────────────────────┐
 * │ pastas.listar    as pastas, e em quais está cada lei e julgado    │
 * │ pastas.criar     pasta de cartões (disciplina e tópico) da pessoa │
 * │ pastas.guardar   leis e julgados numa pasta livre                 │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * REGRAS DE OURO ao mexer aqui:
 *  1. PASTA DE LEIS GUARDA ATALHOS: pôr numa não tira de outra, e nada é apagado (pastas.js).
 *  2. A PASTA DE UM EDITAL (📋) É AUTOMÁTICA. Comando nenhum mexe nela: para a lei entrar ali, liga-se a lei ao tópico.
 *  3. O DESFAZER SÓ APAGA A PASTA QUE O ACEITE CRIOU, e só se ela estiver vazia.
 * ===================================================================== */
const PSC_MAX = 40;                    /* pastas de cartões numa proposta */

/* a lei ou o julgado, com o nome que a pessoa vê; null se não existe */
function pscItem(tipo, id) {
  const x = tipo === "lei" ? leiDe(id) : jurDe(id);
  return x ? { t: tipo, id: String(x.id), nome: tipo === "lei" ? x.nome || x.id : jurTitulo(x) } : null;
}
function pscNomes(t0, id) { return pasDoItem(t0, id).map((p) => p.nome); }
function pscAchar(nome) { return pasLer().find((p) => pasNomeNormal(p.nome) === pasNomeNormal(pasLimparNome(nome))) || null; }

eacComando("pastas.listar", {
  titulo: "Ver as pastas",
  descricao: "As pastas da pessoa: as de cartões (criadas por ela, fora dos editais) e as de leis e julgados. Diz também em quais pastas está cada lei e cada julgado, com o id que pastas.guardar usa. A pasta de cada edital não aparece: ela é automática, com as leis ligadas aos tópicos dele.",
  simular: () => {
    const notas = cqLerBiblioteca(), quantos = new Map();
    notas.forEach((n) => quantos.set(n.chave, (quantos.get(n.chave) || 0) + 1));
    return {
      cartoes: gerPastasCriadas().map((p) => ({ disciplina: p.disciplina, topico: p.topico, edital: p.edital || "", cartoes: quantos.get(p.chave) || 0 })),
      leisEJulgados: pasLer().map((p) => ({ nome: p.nome, itens: (p.itens || []).map((x) => pscItem(x.t, x.id)).filter(Boolean).map((x) => ({ tipo: x.t === "lei" ? "lei" : "julgado", id: x.id, nome: x.nome })) })),
      leis: leisLista().map((l) => ({ id: l.id, nome: l.nome || "", pastas: pscNomes("lei", l.id) })),
      julgados: jurLista().map((j) => ({ id: j.id, nome: jurTitulo(j), pastas: pscNomes("jur", j.id) })),
    };
  },
});

eacComando("pastas.criar", {
  titulo: "Propor pastas de cartões",
  descricao: "Propõe criar pastas de cartões fora do plano dos editais: cada uma é uma disciplina e um tópico escolhidos pela pessoa. A pasta nasce vazia; para levar cartões para ela, use cartoes.mover depois do aceite. Tópico que já está num edital não precisa de pasta. Para leis e julgados, use pastas.guardar.",
  altera: true, tipo: "pasta",
  esquema: { type: "object", required: ["pastas"], properties: {
    pastas: { type: "array", maxItems: PSC_MAX, items: { type: "object", required: ["disciplina", "topico"], properties: { disciplina: { type: "string", maxLength: 80 }, topico: { type: "string", maxLength: 120 } } } } } },
  simular: ({ pastas }) => {
    const itens = [], jaExistem = [], vistos = new Set();
    pastas.forEach((x) => {
      const d = gerLimparNome(x.disciplina), tp = gerLimparNome(x.topico);
      if (!d || !tp) throw new Error(t("psc_nome_ruim"));
      const T = eacTopico(d, tp), k = matChaveNormal(T.chave);
      if (vistos.has(k)) return;
      vistos.add(k);
      if (T.conhecido) { jaExistem.push(T.onde); return; }
      itens.push({ k, forma: "campo", onde: d + " › " + tp, antes: t("est_nao_existia"), depois: t("psc_criar"), disciplina: d, topico: tp, avisos: [] });
    });
    const resumo = { pastas: itens.length, jaExistem };
    if (!itens.length) return { recusa: t("psc_ja_existem"), resumo };
    return { resumo, planos: [{ titulo: t(itens.length === 1 ? "psc_tit1" : "psc_tit", { n: itens.length, r: itens[0].onde }), onde: "", itens }] };
  },
  conferir: (p, it) => (eacTopico(it.disciplina, it.topico).conhecido ? "repetida" : ""),
  aplicar: (p, itens) => ({ chaves: itens.map((it) => {
    const r = gerCriarPasta(it.disciplina, it.topico, "");
    if (!r.ok) throw new Error(t("psc_nome_ruim"));
    return r.existe ? "" : r.chave;
  }).filter(Boolean) }),
  desfazer: (p) => {
    const com = new Set(cqLerBiblioteca().map((n) => n.chave));
    if (p.recibo.chaves.some((ch) => com.has(ch))) return { ok: false, motivo: "pasta_cheia" };
    p.recibo.chaves.forEach((ch) => gerRemoverPastaVazia(ch));
    return { ok: true };
  },
});

eacComando("pastas.guardar", {
  titulo: "Propor guardar leis e julgados numa pasta",
  descricao: "Propõe pôr leis e julgados numa pasta livre, pelo nome ('Área fiscal'). Se a pasta não existe, ela é criada. Os ids vêm de pastas.listar. A lei continua nas outras pastas e nos tópicos em que já está.",
  altera: true, tipo: "pasta",
  esquema: { type: "object", required: ["pasta"], properties: {
    pasta: { type: "string", maxLength: 60, description: "o nome da pasta" },
    leis: { type: "array", maxItems: EAC_ITENS_MAX, items: { type: "string" }, description: "ids das leis" },
    julgados: { type: "array", maxItems: EAC_ITENS_MAX, items: { type: "string" }, description: "ids dos julgados" } } },
  simular: ({ pasta, leis, julgados }) => {
    const ja = pscAchar(pasta), nome = ja ? ja.nome : pasLimparNome(pasta), jaEstao = [], itens = [];
    const L = [...new Set(leis || [])].map((id) => ["lei", id]).concat([...new Set(julgados || [])].map((id) => ["jur", id]));
    if (!L.length) return { recusa: t("psc_sem_itens"), resumo: { pasta: nome } };
    L.forEach(([tipo, id]) => {
      const x = pscItem(tipo, id);
      if (!x) throw new Error(t(tipo === "lei" ? "psc_sem_lei" : "psc_sem_jur", { i: id }));
      if (ja && pasTem(ja, tipo, x.id)) { jaEstao.push(x.nome); return; }
      const em = pscNomes(tipo, x.id);
      itens.push({ k: tipo + "|" + x.id, forma: "campo", onde: x.nome, antes: em.join("\n") || t("psc_nenhuma"), depois: em.concat([nome]).join("\n"), t: tipo, id: x.id, avisos: [] });
    });
    const resumo = { pasta: nome, nova: !ja, itens: itens.length, jaEstao };
    if (!itens.length) return { recusa: t("psc_ja_estao", { p: nome }), resumo };
    return { resumo, planos: [{ titulo: t(itens.length === 1 ? "psc_gtit1" : "psc_gtit", { n: itens.length, r: itens[0].onde, p: nome }), onde: ja ? "" : t("psc_nova"), dados: { nome }, itens }] };
  },
  conferir: (p, it) => (!pscItem(it.t, it.id) ? (it.t === "lei" ? "sem_lei" : "sem_julgado") : pasTem(pscAchar(p.dados.nome), it.t, it.id) ? "repetida" : ""),
  aplicar: (p, itens) => {
    const nova = !pscAchar(p.dados.nome), x = pasCriar(p.dados.nome);
    if (!x) throw new Error(t("fa_sem_espaco"));
    itens.forEach((it) => pasAlternar(x.id, it.t, it.id, true));
    try { reg("PASTAS", "guardados pelo painel", x.nome + " · " + itens.length + " item(ns)" + (nova ? " · pasta nova" : "")); } catch (e) {}
    return { pasta: x.id, nova, itens: itens.map((it) => ({ t: it.t, id: it.id })) };
  },
  desfazer: (p) => {
    const R = p.recibo;
    R.itens.forEach((x) => pasAlternar(R.pasta, x.t, x.id, false));
    const f = pasLer().find((x) => x.id === R.pasta);
    if (R.nova && f && !(f.itens || []).length) pasApagar(R.pasta);
    return { ok: true };
  },
});
