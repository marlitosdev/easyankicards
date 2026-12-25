/* =====================================================================
 * A LEI QUE FALTA, POR ETAPAS, NO PAINEL (v19.297.0)
 *
 * POR QUE EXISTE. O edital cita dezenas de leis que não estão na biblioteca, e incluir cada uma passava por quatro
 * janelas seguidas. Aqui a lei que falta vira um item da esteira: a IA (ou o próprio app) diz qual é e onde está a página
 * oficial; a pessoa entrega o arquivo; o app lê, limpa, confere e mostra só o que tem dúvida; um aceite inclui e liga.
 *
 *   1 arquivo oficial (só a pessoa) → 2 leitura e limpeza (o app) → 3 conferência (a pessoa) → 4 incluída e ligada
 *
 * ┌── MAPA DO ARQUIVO ───────────────────────────────────────────────┐
 * │ leaLacunas            as leis que o edital cobra e faltam         │
 * │ leis.incluir, leis.analisar, leis.dispensar   os comandos         │
 * │ leaAnalisar           o texto bruto → a lei pronta e os alertas   │
 * │ leaReceber            o arquivo chegou a um item                  │
 * │ leaDistribuir         vários arquivos: cada um no seu item        │
 * │ estDesenhos.lei_nova  o item no painel                            │
 * │ leaPia…               "Leis que faltam" dentro do Pedir à IA      │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * REGRAS DE OURO ao mexer aqui:
 *  1. A IA NUNCA DIGITA TEXTO DE LEI. Nenhum comando daqui aceita texto: só nome, endereço e observação. O texto sai do
 *     arquivo que a pessoa entrega.
 *  2. AS DECISÕES DO APP SÃO AS DA TELA (leiPreDecisaoPadrao, leiDupDecisoesPadrao, leiCriarRegistro): nenhuma cópia.
 *  3. NA DÚVIDA, NADA SOME: grupo de artigos repetidos sem indício fica inteiro, com alerta.
 *  4. A LEI É SEMPRE UMA DECISÃO À PARTE: não entra no "aceitar tudo sem alerta".
 * ===================================================================== */
const LEA_MAX = 40;            /* leis por pedido */
const LEA_DUVIDAS = 10;        /* dúvidas de limpeza mostradas; o resto segue a sugestão do app */
const LEA_TOPICOS = 5;         /* tópicos à vista, antes do "ver mais" */
const LEA_MARCADAS = 10;       /* no Pedir à IA, quantas já vêm marcadas */
const LEA_RE_OFICIAL = /(?:^|\.)(?:gov|leg|jus|mp|def|tc|mil)\.br$/i;
/* o que muda sozinho num registro de lei, só de abrir e ler: não conta como "você mexeu nela" */
const LEA_SO_LEITURA = ["tocado", "parei", "pareiEm", "consultadaEm"];
let leaCache = {};             /* id da proposta → { ch, a } : a análise custa até 1 s numa lei grande */

/* ---------------- o que falta ---------------- */
/* o nome conhecido vale pelo número: "Estatuto do Desarmamento" e "Lei 10.826" são um pedido só, e o arquivo acha os dois */
function leaChave(nome) { return ledChaveLacuna(nome) || (lpaEndereco(nome) || {}).chave || ledChaveNome(nome) || "x:" + cmNormal(nome); }
/* as lacunas de um edital, sem as dispensadas */
function leaLacunas(editalId) { return ((ledModelo(editalId) || {}).lacunas || []).filter((G) => !G.dispensada); }
function leaTopicos(...Gs) {
  const vistos = new Set();
  return Gs.flatMap((G) => ledTopicosDaLacuna(G)).map((T) => ({ chave: matChaveViva(T.disciplina, T.nome), onde: T.disciplina + " › " + T.nome })).filter((T) => !vistos.has(T.chave) && vistos.add(T.chave));
}
/* a lei já está na biblioteca? */
function leaNaBiblioteca(nome) {
  const L = leisLista();
  let l = null;
  try { l = leiCasarRotulo(nome, L); } catch (e) { l = null; }
  return l || (ledChaveLacuna(nome) ? null : ledCasarPorNome(nome, L));
}
/* só endereço de página (http/https); o resto não vira link */
function leaEndereco(x) {
  const m = String(x || "").match(/https?:\/\/[^\s<>"'`|)\]\\]+/i), u = m ? m[0].replace(/[.,;]+$/, "") : "";
  return leaHost(u) ? u : "";
}
/* o site de verdade: em "https://planalto.gov.br@outro.com", é outro.com */
function leaHost(u) {
  const m = String(u || "").match(/^https?:\/\/([^\/?#\\]+)/i);
  const h = m ? m[1].split("@").pop().replace(/:\d*$/, "").toLowerCase() : "";
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(h) ? h : "";
}
/* (19.299.0) de onde sai a lei deste item: o endereço dado (pessoa, agente ou IA); se não houver, ou se for de site
 * particular, o do Planalto que o app já conhece. app = o registro da tabela, quando o endereço é dele */
function leaOnde(d) {
  const dado = leaEndereco(d.endereco);
  if (dado && leaOficial(dado)) return { u: dado, app: null };
  const app = lpaEndereco(d.nome);
  return app ? { u: app.u, app } : { u: dado, app: null };
}
const LEA_BUSCA_SITES = "(site:gov.br OR site:leg.br OR site:jus.br OR site:tc.br OR site:mp.br)";
function leaBusca(nome) { return "https://www.google.com/search?q=" + encodeURIComponent(nome + " " + t("lea_busca_texto") + " " + LEA_BUSCA_SITES); }
function leaOficial(u) { return LEA_RE_OFICIAL.test(leaHost(u)); }

/* ---------------- a leitura: do texto bruto à lei pronta ---------------- */
/* d = p.dados. Não grava nada. Devolve a lei como ela entraria, o que ficou em dúvida e os alertas */
function leaAnalisar(d) {
  let tx = String(d.texto || "").replace(/\r\n?/g, "\n");
  const av = [], escolha = d.dec || {};
  const sep = leiSepararColagem(tx);
  if (sep.aplicavel) { tx = sep.texto; av.push({ c: "linha_unica", n: (sep.artigos || []).length }); }
  const pre = leiPreAnalisar(tx).pre, dec = {};
  pre.mudancas.forEach((m) => { dec[m.id] = escolha[m.id] !== undefined ? escolha[m.id] : leiPreDecisaoPadrao(m); });
  const lim = pre.mudancas.length ? leiAplicarPreprocesso(tx, pre.mudancas, dec) : { texto: tx, anexos: [] };
  let duvidas = [];
  /* anexo com título claro não é dúvida: a tela já diz quantos ficaram à parte */
  try { duvidas = lpiSugestoes({ pre }).filter((m) => m.grupo !== "anexo" || (m.riscoLei || []).length); } catch (e) { duvidas = []; }
  /* repetidos: os sem indício ficam todos, com a marca "auto" (o app manteve; a pessoa não disse que a lei repete) */
  const grupos = leiDuplicados(lim.texto), dd = leiDupDecisoesPadrao({ modo: "criar", grupos });
  const semIndicio = grupos.filter((g) => !dd[g.num]);
  semIndicio.forEach((g) => { dd[g.num] = { manter: "todas", original: false, auto: true }; });
  const dup = grupos.length ? leiAplicarDuplicados(lim.texto, grupos, dd) : { texto: lim.texto, alteracoes: {} };
  const texto = dup.texto, arts = leiArtigos(texto), ident = leiIdentificar(texto), ente = leiEnteDoTexto(texto);
  const alteradora = leiEhAlteradora(texto);
  const nomeLido = (ident && ident.nome) || leiNomeDoTitulo(texto), nome = d.nomeNovo || nomeLido;
  if (d.nome) {
    /* é a lei pedida? Pelo número, quando os dois têm; senão, pelo nome */
    const a = ledChaveLacuna(d.nome), b = ident ? ledChaveLacuna(ident.nome) : "";
    if (a && b ? a !== b : !ledCasarPorNome(d.nome, [{ id: "x", nome: nomeLido, apelido: "", texto }])) av.unshift({ c: a && b ? "outra_lei" : "nao_confirmei", l: nomeLido });
  }
  /* mesmo número, outro ano: o edital errou, ou é a lei de outro ente */
  const anoPedido = d.nome && ledChaveLacuna(d.nome) ? lpaAno(d.nome) : "";
  if (anoPedido && ident && ident.ano && String(ident.ano) !== anoPedido && !av.some((x) => x.c === "outra_lei")) av.unshift({ c: "outro_ano", a: anoPedido, b: String(ident.ano) });
  if (!arts.length) av.unshift({ c: "sem_artigos" });
  /* a lei que não começa no artigo 1º perdeu o começo em algum lugar (o site, a cópia, a leitura) */
  else if (!/^1(?:\D|$)/.test(String(arts[0].numCru || arts[0].num))) av.unshift({ c: "comeco", a: arts[0].numCru || arts[0].num });
  if (semIndicio.length) av.push({ c: "sem_indicio", n: semIndicio.length });
  const graves = arts.length >= LEI_NUMERACAO_MIN_ARTIGOS && !alteradora ? leiNumeracao(arts).graves : [];
  if (graves.length) av.push({ c: "numeracao", n: graves.length });
  if (alteradora) av.push({ c: "alteradora" });
  return { texto, nome, nomeLido, ident, ente, artigos: arts.length, primeiro: arts.length ? arts[0].numCru || arts[0].num : "", ultimo: arts.length ? arts[arts.length - 1].numCru || arts[arts.length - 1].num : "",
    anexos: lim.anexos || [], limpezas: pre.mudancas.length, dec, duvidas: duvidas.slice(0, LEA_DUVIDAS), alteracoes: dup.alteracoes || {}, repetidos: grupos.length, graves, avisos: av };
}
function leaAnalise(p) {
  const d = p.dados, ch = [d.arquivo, d.texto.length, d.quando || "", d.nomeNovo || "", JSON.stringify(d.dec || {})].join("|");
  const c = leaCache[p.id];
  if (c && c.ch === ch) return c.a;
  const a = leaAnalisar(d);
  leaCache[p.id] = { ch, a };
  return a;
}
function leaIgual(a) { return leiAcharIgual({ nome: a.nome, especie: a.ident ? a.ident.especie : "", numero: a.ident ? a.ident.numero : "", ano: a.ident ? a.ident.ano : "", ente: a.ente }); }
function leaTopicosEscolhidos(d) { const fora = new Set(d.fora || []); return (d.topicos || []).filter((T) => !fora.has(T.chave)); }
/* a marca do registro como o aceite deixou: serve para saber se a pessoa mexeu na lei depois */
function leaMarca(l) {
  const o = Object.assign({}, l);
  LEA_SO_LEITURA.forEach((k) => delete o[k]);
  return cqHash(leiJsonEstavel(o));
}
/* a dúvida aceita ou não: no anexo, "sim" é guardar à parte e "não" é deixar junto do texto */
function leaAplica(a, m) { return m.grupo === "anexo" ? a.dec[m.id] === "separar" : !!a.dec[m.id]; }
/* o resumo que um agente recebe: números e alertas, nunca o texto da lei */
function leaResumo(a) {
  return { nome: a.nome, artigos: a.artigos, primeiro: a.primeiro, ultimo: a.ultimo, anexos: a.anexos.length, limpezas: a.limpezas, repetidos: a.repetidos,
    duvidas: a.duvidas.map((m) => ({ id: m.id, grupo: m.grupo, antes: estCorta(m.antes, 200), depois: estCorta(m.depois, 200), aplicar: leaAplica(a, m) })), alertas: a.avisos.map(estAvisoTxt) };
}

/* ---------------- os comandos ---------------- */
eacComando("leis.incluir", {
  titulo: "Propor leis para incluir",
  descricao: "Põe leis que faltam no painel, para a pessoa entregar o arquivo oficial. Informe nome e, se souber, o endereço da página oficial. Não aceita o texto da lei: ele vem do arquivo, e o app lê, limpa e confere.",
  altera: true, tipo: "lei_nova", umaAUma: true, precisa: (p) => !(p.dados || {}).texto,
  esquema: { type: "object", required: ["leis"], properties: {
    leis: { type: "array", maxItems: LEA_MAX, items: { type: "object", required: ["nome"], properties: {
      nome: { type: "string", maxLength: 200, description: "como o edital cita, ou espécie, número e ano" },
      endereco: { type: "string", maxLength: 600, description: "página oficial (planalto.gov.br, al.…leg.br…). Sem ele, o app usa o do Planalto quando já o conhece (veja enderecoOficial em leis.faltantes)" },
      observacao: { type: "string", maxLength: 400 } } } },
    edital: { type: "string", description: "id do edital cujos tópicos pedem a lei. Sem ele: o aberto." } } },
  simular: ({ leis, edital }) => {
    const e = edital ? eacEditalObrigatorio(edital) : eacEditalPorId("");
    const lac = e ? leaLacunas(e.id) : [], vistas = new Set(), planos = [], jaTem = [];
    leis.forEach((x) => {
      const nome = x.nome.replace(/\s+/g, " ").trim(), chave = leaChave(nome);
      if (vistas.has(chave)) return;
      vistas.add(chave);
      const tem = leaNaBiblioteca(nome);
      if (tem) { jaTem.push(nome); return; }
      const topicos = leaTopicos(...lac.filter((g) => g.chave === chave || leaChave(g.rotulo) === chave));
      const endereco = leaEndereco(x.endereco);
      planos.push({ titulo: t("lea_tit", { l: nome }), onde: topicos.length === 1 ? topicos[0].onde : topicos.length ? t("lea_pedem", { n: topicos.length, e: e.nome || "" }) : "",
        dados: { nome, chave, endereco, nota: String(x.observacao || "").trim(), topicos, editalId: e ? e.id : "", texto: "", arquivo: "", dec: {}, fora: [] },
        itens: [{ k: chave, forma: "lei_nova", antes: "", depois: nome, avisos: endereco && !leaOficial(leaOnde({ nome, endereco }).u) ? [{ c: "nao_oficial", h: leaHost(endereco) }] : [], marcado: true }] });
    });
    const resumo = { leis: planos.length, jaNaBiblioteca: jaTem };
    if (!planos.length) return { recusa: t("lea_ja_tem", { l: jaTem.join(", ") }), resumo };
    return { resumo, planos };
  },
  conferir: (p) => {
    if (!p.dados.texto) return "sem_arquivo";
    const a = leaAnalise(p);
    return !a.texto.trim() ? "sem_arquivo" : leaIgual(a) ? "ja_existe" : "";
  },
  aplicar: (p) => {
    const a = leaAnalise(p), d = p.dados, onde = leaOnde(d);
    /* o endereço é da lei pedida: não vale se o arquivo é de outra, nem o do Planalto se a lei lida é de outro ano */
    const fonte = a.avisos.some((x) => x.c === "outra_lei" || x.c === "outro_ano") || (onde.app && String((a.ident || {}).ano || "") !== onde.app.ano) ? "" : onde.u;
    const l = leiCriarRegistro({ nome: a.nome, ente: a.ente, texto: a.texto, topicos: leaTopicosEscolhidos(d).map((T) => T.chave), ident: a.ident, alteracoes: a.alteracoes,
      anexos: a.anexos, apelido: d.apelido || "", fonte });
    if (!l) throw new Error(t("lea_nao_gravou"));
    try { reg("LEI", "lei incluída pelo painel", l.nome + " · " + a.artigos + " artigos · " + a.anexos.length + " anexo(s) · " + l.topicos.length + " tópico(s) · arquivo " + d.arquivo); } catch (e) {}
    return { lei: l.id, marca: leaMarca(leiDe(l.id)) };
  },
  desfazer: (p) => {
    const r = p.recibo || {};
    if (r.pelaTela) return { ok: false, motivo: "pela_tela" };
    const l = leiDe(r.lei);
    if (!l || leaMarca(l) !== r.marca) return { ok: false, motivo: "mudou" };
    if (!p.dados.texto) p.dados.texto = l.texto;      /* o original já tinha sido descartado: volta com o texto da lei */
    return leiApagar(l.id) ? { ok: true } : { ok: false, motivo: "não gravou" };
  },
});
eacComando("leis.analisar", {
  titulo: "Ver a conferência de uma lei",
  descricao: "O resultado da leitura de uma lei que espera no painel (proposta) ou de uma da biblioteca (lei): artigos, anexos, dúvidas de limpeza e alertas. Não devolve o texto.",
  esquema: { type: "object", properties: { proposta: { type: "string", description: "id (de esteira.listar)" }, lei: { type: "string", description: "id (de leis.listar)" } } },
  simular: async ({ proposta, lei }) => {
    if (proposta) {
      await estCarregar();
      const p = estDe(proposta);
      if (!p || p.tipo !== "lei_nova") throw new Error("não há lei no painel com este id: " + proposta);
      return p.dados.texto ? Object.assign({ falta: "" }, leaResumo(leaAnalise(p))) : { falta: "arquivo", nome: p.dados.nome, endereco: leaOnde(p.dados).u };
    }
    const l = leiDe(lei);
    if (!l) throw new Error("lei não encontrada: " + (lei || "informe proposta ou lei"));
    const arts = leiArtigos(l.texto, leiOpcDaLei(l)), alteradora = leiEhAlteradora(l.texto);
    return { nome: l.nome, artigos: arts.length, anexos: (l.anexos || []).length, topicos: (l.topicos || []).length, alteradora,
      repetidos: leiDuplicados(l.texto, l.repetidosOk, leiOpcDaLei(l)).length, numeracaoComFalha: alteradora ? 0 : leiNumeracao(arts).graves.length };
  },
});
eacComando("leis.dispensar", {
  titulo: "Propor tirar leis da lista das que faltam",
  descricao: "Propõe tirar leis da lista das que faltam num edital (revogada, já coberta por outra, não cai). A pessoa confirma, e pode voltar atrás.",
  altera: true, tipo: "lei",
  esquema: { type: "object", required: ["leis"], properties: { leis: { type: "array", maxItems: LEA_MAX, items: { type: "string" } }, edital: { type: "string" } } },
  simular: ({ leis, edital }) => {
    const e = eacEditalObrigatorio(edital), lac = leaLacunas(e.id), Gs = [];
    leis.forEach((n) => { const G = lac.find((g) => cmNormal(g.rotulo) === cmNormal(n)) || lac.find((g) => leaChave(g.rotulo) === leaChave(n)); if (G && Gs.indexOf(G) < 0) Gs.push(G); });
    if (!Gs.length) return { recusa: t("lea_nao_falta") };
    return { resumo: { leis: Gs.length }, planos: [{ titulo: t(Gs.length === 1 ? "lea_tit_disp1" : "lea_tit_disp", { n: Gs.length, l: Gs[0].rotulo }), onde: e.nome || "", dados: { editalId: e.id },
      itens: Gs.map((G) => ({ k: G.chave, forma: "texto", onde: G.rotulo, antes: t("lea_disp_era", { l: G.rotulo }), depois: t("lea_disp_fica", { l: G.rotulo }) })) }] };
  },
  conferir: (p, it) => (leaLacunas(p.dados.editalId).some((G) => G.chave === it.k) ? "" : "nao_falta"),
  aplicar: (p, itens) => { itens.forEach((it) => ledDispensar(p.dados.editalId, it.k, true)); return { chaves: itens.map((x) => x.k) }; },
  desfazer: (p) => { ((p.recibo || {}).chaves || []).forEach((k) => ledDispensar(p.dados.editalId, k, false)); return { ok: true }; },
});

/* ---------------- o arquivo chega ---------------- */
/* muda os dados de um item que ainda espera */
function leaMudar(id, fn) {
  return estMudar((lista) => {
    const p = lista.find((x) => x.id === id);
    if (!p || p.estado !== "pendente" || p.tipo !== "lei_nova") return false;
    fn(p);
    return true;
  });
}
/* arq = { nome, texto } de estLerArquivo. Lê, confere e guarda os alertas no item. */
async function leaReceber(id, arq) {
  if (!arq) return null;
  let a = null;
  const foi = await leaMudar(id, (p) => {
    Object.assign(p.dados, { texto: arq.texto, arquivo: arq.nome, quando: new Date().toISOString(), dec: {}, nomeNovo: "", fora: [] });
    a = leaAnalise(p);
    /* não é a lei pedida: os tópicos dela não vão junto sem a pessoa marcar */
    if (a.avisos.some((x) => x.c === "outra_lei")) p.dados.fora = p.dados.topicos.map((T) => T.chave);
    const it = p.itens[0];
    it.avisos = (it.avisos || []).filter((x) => x.c === "nao_oficial").concat(a.avisos);
    delete it.impedido; delete p.adiada;
  });
  if (!foi) return null;
  try { reg("LEI", "painel: arquivo lido", arq.nome + " · " + a.nome + " · " + a.artigos + " artigos · " + a.duvidas.length + " dúvida(s)" + (a.avisos.length ? " · alertas: " + a.avisos.map((x) => x.c).join(", ") : "")); } catch (e) {}
  return a;
}
async function leaAcaoArquivo(id, file) {
  if (estOcupado) return null;
  estOcupado = true;
  try { toastMsg(t("lea_lendo", { a: (file && file.name) || "" }), 15000); } catch (e) {}
  await new Promise((r) => setTimeout(r, 30));      /* o aviso aparece antes de a leitura prender a tela */
  let a = null;
  try { const arq = await estLerArquivo(file); a = arq ? await leaReceber(id, arq) : null; if (arq && !a) uiAlert(t("lea_nao_leu")); }
  catch (e) { try { reg("ERRO", "painel: falhou ao ler o arquivo da lei", (e && e.stack) || String(e)); } catch (x) {} uiAlert(t("lea_nao_leu")); }
  estOcupado = false;
  if (a) {
    estAbertas = new Set([id]); estGrAbertos.add("lei_nova");
    /* a lei mudou de grupo (de "precisa de você" para "leis para incluir"): no "uma por vez", continua nela */
    if (estUm) { if (estFiltro === "precisa") estFiltro = ""; estUmPos = Math.max(0, estFilaUm().findIndex((p) => p.id === id)); }
    try { toastMsg(t("lea_leu", { l: a.nome, n: a.artigos }), 6000); } catch (e) {}
  }
  estPintar(); estRolarPara(id);
  return a;
}
/* vários arquivos de uma vez: cada um vai para a lei que ele é; o que ninguém pediu vira um item novo */
async function leaDistribuir(files) {
  if (estOcupado) return null;
  estOcupado = true;
  const r = { casados: 0, novos: 0, fora: [] };
  for (const f of files) {
    try { toastMsg(t("lea_lendo", { a: f.name }), 15000); } catch (e) {}
    await new Promise((ok) => setTimeout(ok, 30));
    try {
      const arq = await estLerArquivo(f);
      if (!arq) { r.fora.push(f.name + ": " + t("lea_fora_leitura")); continue; }
      const i = leiIdentificar(arq.texto), nome = (i && i.nome) || leiNomeDoTitulo(arq.texto), ch = leaChave(nome);
      const esperam = estPendentes().filter((p) => p.tipo === "lei_nova" && !p.dados.texto);
      let p = esperam.find((x) => leaChave(x.dados.nome) === ch);
      if (!p) { const porNome = esperam.filter((x) => !ledChaveLacuna(x.dados.nome) && ledCasarPorNome(x.dados.nome, [{ id: "x", nome, apelido: "", texto: arq.texto }])); p = porNome.length === 1 ? porNome[0] : null; }
      if (p) { await leaReceber(p.id, arq); r.casados++; continue; }
      const x = await eacExecutar("leis.incluir", { leis: [{ nome: nome.slice(0, 200) }], trabalho: t("lea_trab_arq") });
      if (!x.ok) { r.fora.push(f.name + ": " + x.mensagem); continue; }
      await leaReceber(x.ids[0], arq); r.novos++;
    } catch (e) {
      r.fora.push(f.name + ": " + ((e && e.message) || e));
      try { reg("ERRO", "painel: falhou ao distribuir um arquivo de lei", f.name + " · " + ((e && e.message) || e)); } catch (x) {}
    }
  }
  estOcupado = false;
  estGrAbertos.add("lei_nova");
  estPintar();
  const msg = t("lea_distribuiu", { c: r.casados, n: r.novos });
  if (r.fora.length) uiAlert(msg + "\n\n" + t("lea_distribuiu_fora") + "\n" + r.fora.join("\n"));
  else try { toastMsg(msg, 7000); } catch (e) {}
  try { reg("LEI", "painel: arquivos distribuídos", r.casados + " na lei pedida · " + r.novos + " novos · " + r.fora.length + " fora"); } catch (e) {}
  return r;
}
/* a pessoa prefere o caminho de sempre: o assistente abre, com o que já houver, e o item se resolve quando a lei nascer */
function leaAssumir(id) {
  const p = estDe(id);
  if (!p) return false;
  try { $("dlgEsteira").close(); } catch (e) {}
  leiNovaAbrir({ volta: (leiId) => { leaAssumida(id, leiId); } });
  if (p.dados.texto) leiNovaDefinirPrincipal(p.dados.texto, p.dados.arquivo, "arquivo", 0);
  try { reg("LEI", "painel: a pessoa assumiu a inclusão", p.dados.nome); } catch (e) {}
  return true;
}
async function leaAssumida(id, leiId) {
  const l = leiDe(leiId);
  let n = 0;
  if (!l) return 0;
  await leaMudar(id, (p) => {
    const d = p.dados, a = ledChaveLacuna(d.nome), b = ledChaveLacuna(l.nome);
    /* só liga se for mesmo a lei pedida */
    if (a && b ? a === b : !!ledCasarPorNome(d.nome, [l])) leaTopicosEscolhidos(d).forEach((T) => { if (leiLigar(leiId, T.chave)) n++; });
    p.recibo = { lei: leiId, pelaTela: true }; p.estado = "aplicada"; p.decidida = new Date().toISOString(); p.aceitos = [p.itens[0].k]; d.texto = ""; delete p.adiada;
  });
  try { toastMsg(t("lea_assumida", { l: l.nome, n }), 6000); } catch (e) {}
  return n;
}

/* ---------------- o item no painel ---------------- */
function leaPassosEl(agora) {
  const ol = estEl("ol", "pia-passos lea-passos");
  [1, 2, 3, 4].forEach((n) => {
    const li = estEl("li", "pia-passo" + (n === agora ? " pia-passo-agora" : "") + (n < agora ? " lea-feito" : ""));
    if (n === agora) li.setAttribute("aria-current", "step");
    li.append(estEl("b", "", n < agora ? "✓" : String(n)), estEl("span", "", t("lea_passo" + n)));
    ol.append(li);
  });
  return ol;
}
function leaLink(url, rot, id) {
  const a = estEl("a", "btn-min lea-link", rot);
  a.id = id; a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer";
  return a;
}
function leaCaixa(id, marcado, aoMudar, filhos, inativo) {
  const l = estEl("label", "pia-op" + (marcado ? " pia-op-sim" : "")), c = document.createElement("input");
  c.type = "checkbox"; c.id = id; c.checked = marcado; c.disabled = !!inativo; c.onchange = () => aoMudar(c.checked);
  l.append(c, ...filhos);
  return l;
}
function leaCorpoPedido(p, el) {
  const d = p.dados, l = estEl("div", "esr-acoes"), o = leaOnde(d);
  el.append(leaPassosEl(1));
  el.append(estEl("p", "esr-motivo", t(o.app ? "lea_peca_app" : o.u ? "lea_peca_end" : "lea_peca_sem", { l: o.app ? o.app.nome : "" })));
  if (o.app && o.app.semAno) el.append(estEl("p", "pia-sutil", "⚠ " + t("lea_sem_ano")));
  if (o.u) l.append(leaLink(o.u, t("lea_abrir", { h: leaHost(o.u) }), "lnkLea_" + p.id));
  /* com endereço também: a página pode ter mudado de lugar, ou a lei ser a do estado */
  l.append(leaLink(leaBusca(d.nome), t(o.u ? "lea_procurar_outra" : "lea_procurar"), (o.u ? "lnkLeaBusca_" : "lnkLea_") + p.id));
  el.append(l);
}
function leaCorpoLido(p, el) {
  const d = p.dados, a = leaAnalise(p);
  el.append(leaPassosEl(3));
  const campo = (id, rot, v, k, ph) => {
    const lb = estEl("label", "lea-campo"), i = document.createElement("input");
    i.type = "text"; i.id = id; i.value = v; i.placeholder = ph || "";
    /* sem repintar: o toque seguinte (no "Incluir") não pode cair num botão que acabou de ser trocado */
    i.onchange = () => { const x = i.value.replace(/\s+/g, " ").trim(); d[k] = x; leaMudar(p.id, (q) => { q.dados[k] = x; }); };
    lb.append(estEl("span", "esr-sutil", rot), i);
    return lb;
  };
  const cps = estEl("div", "lea-campos");
  cps.append(campo("leaNome_" + p.id, t("lea_nome"), a.nome, "nomeNovo"), campo("leaApel_" + p.id, t("lea_apelido"), d.apelido || "", "apelido", t("lea_apelido_ph")));
  el.append(cps);
  el.append(estEl("p", "esr-motivo", [t("lea_lida", { n: a.artigos, a: a.primeiro, b: a.ultimo }), a.anexos.length ? t("lea_anexos", { n: a.anexos.length }) : "", a.limpezas ? t("lea_limpou", { n: a.limpezas }) : "", "📄 " + d.arquivo].filter(Boolean).join(" · ")));
  const ver = estEl("details", "lea-ver"), tx = a.texto.trim();
  ver.append(estEl("summary", "", t("lea_ver")), estEl("div", "esr-texto esr-lado", tx.length > 1600 ? tx.slice(0, 900).trim() + "\n\n[…]\n\n" + tx.slice(-600).trim() : tx));
  el.append(ver);
  if (a.duvidas.length) {
    const cx = estEl("details", "lea-ver"), ops = estEl("div", "pia-ops");
    cx.open = !!estMostra["duv_" + p.id];
    cx.ontoggle = () => { estMostra["duv_" + p.id] = cx.open; };
    cx.append(estEl("summary", "", t("lea_duvidas", { n: a.duvidas.length })), estEl("p", "pia-sutil", t("lea_duvidas_aj")));
    a.duvidas.forEach((m, i) => {
      const x = estEl("span", "pia-tx");
      x.append(estEl("b", "", t("lei_pre_g_" + m.grupo)), estEl("span", "lea-era", estCorta(m.antes, 260)), estEl("span", "", String(m.depois || "").trim() ? "→ " + estCorta(m.depois, 260) : "→ " + t(m.grupo === "anexo" ? "lea_anexo_vai" : "lea_sai")));
      ops.append(leaCaixa("leaDuv_" + p.id + "_" + i, leaAplica(a, m), async (sim) => { estMostra["duv_" + p.id] = true; await leaMudar(p.id, (q) => { q.dados.dec = Object.assign({}, q.dados.dec, { [m.id]: m.grupo === "anexo" ? (sim ? "separar" : "manter") : sim }); }); estPintarLista(); }, [x]));
    });
    cx.append(ops);
    el.append(cx);
  }
  const T = d.topicos || [], fora = new Set(d.fora || []), lim = estMostra["top_" + p.id] || LEA_TOPICOS;
  if (T.length) {
    const ops = estEl("div", "pia-ops");
    el.append(estEl("p", "esr-rot-par", t("lea_liga")));
    T.slice(0, lim).forEach((x, i) => ops.append(leaCaixa("leaTop_" + p.id + "_" + i, !fora.has(x.chave), async (sim) => {
      await leaMudar(p.id, (q) => { q.dados.fora = (q.dados.fora || []).filter((k) => k !== x.chave).concat(sim ? [] : [x.chave]); });
      estPintarLista();
    }, [estEl("span", "pia-tx", x.onde)])));
    el.append(ops);
    if (T.length > lim) el.append(estBt(t("est_ver_mais", { n: Math.min(10, T.length - lim), r: T.length - lim }), "btn-min esr-mais", () => { estMostra["top_" + p.id] = lim + 10; estPintarLista(); }, "btnLeaMaisTop_" + p.id));
  } else el.append(estEl("p", "pia-sutil", t("lea_sem_topico")));
}
estDesenhos.lei_nova = {
  texto: (p) => {
    const d = p.dados;
    if (!d.texto) return [t("lea_r_falta"), leaOnde(d).u, d.nota].filter(Boolean).join(" · ");
    if (p.estado !== "pendente") return "";
    const a = leaAnalise(p);
    return [t("lea_r_lida", { l: a.nome, n: a.artigos }), a.duvidas.length ? t("lea_duvidas", { n: a.duvidas.length }) : ""].filter(Boolean).join(" · ");
  },
  corpo: (p, it) => {
    const el = estEl("div", "esr-item"), d = p.dados;
    if (p.estado !== "pendente") {
      const l = p.recibo && leiDe(p.recibo.lei);
      el.append(leaPassosEl(p.estado === "aplicada" ? 5 : d.texto ? 3 : 1));
      if (p.estado === "aplicada") el.append(estEl("p", "esr-motivo", l ? t("lea_incluida", { l: l.nome, n: (l.topicos || []).length }) : t("est_imp_sem_lei")));
      return el;
    }
    const av = (it.avisos || []).slice();
    if (d.nota) el.append(estEl("p", "esr-motivo", t("lea_nota", { n: d.nota })));
    if (av.length) { const c = estEl("div", "esr-item-cab"); av.forEach((x) => c.append(estEl("span", "esr-aviso", "⚠ " + estAvisoTxt(x)))); el.append(c); }
    if (!d.texto) leaCorpoPedido(p, el); else leaCorpoLido(p, el);
    return el;
  },
  acoes: (p, cx) => {
    const d = p.dados, aberta = estEstaAberta(p);
    const arq = estArquivoEl("leaArq_" + p.id, (f) => leaAcaoArquivo(p.id, f));
    const ba = (cls, ch) => { const b = estBt(t(ch), cls, () => arq.click(), "btnLeaArq_" + p.id); b.disabled = estOcupado; return b; };
    if (!d.texto) { cx.append(arq, ba("btn-min btn-min-ok", "lea_arquivo")); if (aberta) cx.append(leaBtAssumir(p)); return; }
    if (!aberta) { cx.append(estBt(t("lea_conferir"), "btn-min btn-min-ok", () => { estAbertas = new Set([p.id]); estPintarLista(); estRolarPara(p.id); }, "btnEstVer_" + p.id)); return; }
    const imp = estImpedimento(p, p.itens[0]), ok = estBt(t("lea_aceitar"), "btn-min btn-min-ok", () => estAcaoAceitar([p.id]), "btnEstAc_" + p.id);
    ok.disabled = estOcupado || !!imp;
    cx.append(ok);
    if (imp) cx.append(estEl("span", "esr-aviso", t("est_imp_" + imp)));
    cx.append(arq, ba("btn-min", "lea_trocar"), leaBtAssumir(p));
  },
};
function leaBtAssumir(p) { const b = estBt(t("lea_assumir"), "btn-min", () => leaAssumir(p.id), "btnLeaAssumir_" + p.id); b.title = t("lea_assumir_aj"); return b; }

/* ---------------- "LEIS QUE FALTAM" dentro do Pedir à IA ---------------- */
/* as que ainda não estão no painel vêm primeiro; as dez primeiras já marcadas */
function leaPiaCarregar() {
  const no = new Set(estPendentes().filter((p) => p.tipo === "lei_nova").map((p) => leaChave(p.dados.nome)));
  /* a mesma lei citada pelo número e pelo nome é uma linha só, com os tópicos das duas */
  const grupos = new Map();
  (pia.editalId ? leaLacunas(pia.editalId) : []).forEach((G) => { const k = leaChave(G.rotulo); grupos.set(k, (grupos.get(k) || []).concat(G)); });
  pia.lacunas = Array.from(grupos, ([chave, Gs]) => ({ nome: Gs[0].rotulo, chave, n: leaTopicos(...Gs).length, onde: Array.from(new Set(Gs.flatMap((G) => G.disciplinas || []))).join(", "),
    noPainel: no.has(chave), tem: Gs.some((G) => lpaEndereco(G.rotulo)) }));
  pia.lacunas.sort((a, b) => a.noPainel - b.noPainel);
  pia.sel = new Set(pia.lacunas.filter((x) => !x.noPainel).slice(0, LEA_MARCADAS).map((x) => x.chave));
  pia.leisMais = 8;
}
function leaPiaEscolhidas() { return (pia.lacunas || []).filter((x) => pia.sel.has(x.chave) && !x.noPainel).slice(0, LEA_MAX); }
/* as que precisam da IA: o app não sabe o endereço */
function leaPiaParaIa() { return leaPiaEscolhidas().filter((x) => !x.tem); }
function leaPiaPedido() {
  const e = eacEditalPorId(pia.editalId);
  return t("lea_p", { e: (e && e.nome) || "", l: leaPiaParaIa().map((x, i) => (i + 1) + ". " + x.nome + (x.onde ? " (" + x.onde + ")" : "")).join("\n") });
}
function leaPiaPintar(cx) {
  const L = pia.lacunas || [], livres = L.filter((x) => !x.noPainel), s = estEl("section", "pia-sec"), cab = estEl("div", "pia-cab");
  cab.append(estEl("h4", "", t("lea_pia_q", { n: livres.length })));
  const sel = piaEditalEl(() => { leaPiaCarregar(); });
  if (sel) cab.append(sel);
  const esc = leaPiaEscolhidas().length, ia = leaPiaParaIa().length, sabeTodas = !!esc && !ia;
  const direto = estBt(t(sabeTodas ? "lea_pia_direto_ja" : "lea_pia_direto", { n: esc }), sabeTodas ? "btn btn-azul" : "btn-min", () => leaPiaMandar({}, []), "btnPiaLeisDireto");
  direto.title = t("lea_pia_direto_aj"); direto.disabled = !esc;
  s.append(cab, estEl("p", "pia-sutil", t(sabeTodas ? "lea_pia_sabe_todas" : "lea_pia_aj")));
  /* o app já sabe todas: o próximo passo é este, e fica à vista, antes da lista */
  if (sabeTodas) { const d = estEl("div", "pia-chips"); d.append(direto); s.append(d); }
  if (!L.length) { s.append(estEl("p", "pia-nada", t("lea_pia_nada"))); cx.append(s); return; }
  const ops = estEl("div", "pia-ops");
  L.slice(0, pia.leisMais).forEach((x, i) => {
    const tx = estEl("span", "pia-tx");
    tx.append(estEl("b", "", x.nome), estEl("span", "pia-sutil", [x.noPainel ? t("lea_pia_ja") : x.tem ? t("lea_pia_tem") : "", x.onde, t("lea_pia_top", { n: x.n })].filter(Boolean).join(" · ")));
    ops.append(leaCaixa("piaLei_" + i, x.noPainel || pia.sel.has(x.chave), (sim) => { if (sim) pia.sel.add(x.chave); else pia.sel.delete(x.chave); pia.copiado = false; piaPintar(); }, [tx], x.noPainel));
  });
  s.append(ops);
  const l = estEl("div", "pia-chips");
  if (L.length > pia.leisMais) l.append(estBt(t("est_ver_mais", { n: Math.min(10, L.length - pia.leisMais), r: L.length - pia.leisMais }), "btn-min", () => { pia.leisMais += 10; piaPintar(); }, "btnPiaLeisMais"));
  if (livres.length) {
    const todas = livres.slice(0, LEA_MAX).every((x) => pia.sel.has(x.chave));
    l.append(estBt(t(todas ? "lea_pia_nenhuma" : "lea_pia_todas", { n: Math.min(LEA_MAX, livres.length) }), "btn-min", () => { pia.sel = new Set(todas ? [] : livres.slice(0, LEA_MAX).map((x) => x.chave)); pia.copiado = false; piaPintar(); }, "btnPiaLeisTodas"));
    if (ia && ia < esc) s.append(estEl("p", "pia-sutil", t("lea_pia_sabe", { n: esc - ia, m: esc, k: ia })));
    if (!sabeTodas) l.append(direto);
  }
  s.append(l);
  cx.append(s);
}
/* a resposta → { achados: { chave: { endereco, observacao } }, duvidas: [{ nome, pergunta, opcoes }], estranhas } */
function leaPiaLer(txt) {
  const r = { achados: {}, duvidas: [], estranhas: 0, linhas: 0 };
  const limpa = (x) => String(x || "").replace(/[*`_]+/g, (m) => (m.indexOf("_") >= 0 ? m : "")).trim();
  const pedidas = new Map(leaPiaEscolhidas().map((x) => [x.chave, x]));
  const acha = (nome) => { const n = limpa(nome).replace(/^\d+[.)]\s*/, ""); const k = leaChave(n); return pedidas.get(k) || leaPiaEscolhidas().find((x) => cmNormal(x.nome) === cmNormal(n)) || null; };
  String(txt || "").split(/\r?\n/).forEach((l) => {
    const m = l.match(/^[\s*>•\-–`\d.)]*(LEI|D[ÚU]VIDA)[*`]*\s*:\s*(.+)$/i);
    if (!m) return;
    r.linhas++;
    const ps = m[2].split("|").map((x) => x.trim()), x = acha(ps[0]);
    if (!x) { r.estranhas++; return; }
    if (/^lei$/i.test(m[1])) { if (!r.achados[x.chave]) r.achados[x.chave] = { endereco: leaEndereco(ps[1]), observacao: limpa(ps.slice(2).join(" | ")).replace(/^[-–—]$/, "") }; }
    else if (ps[1]) r.duvidas.push({ nome: x.nome, pergunta: limpa(ps[1]), opcoes: limpa(ps[2]).split(/\s*;\s*/).filter(Boolean).slice(0, 6) });
  });
  return r;
}
/* todas as marcadas vão para o painel, com ou sem endereço: a que a IA não achou também precisa de você */
async function leaPiaMandar(achados, duvidas) {
  const L = leaPiaEscolhidas(), e = eacEditalPorId(pia.editalId);
  if (!L.length || piaOcupado) return null;
  piaOcupado = true;
  try {
    const daIa = Object.keys(achados).length > 0 || duvidas.length > 0;
    const extras = { trabalho: t("lea_trab", { e: (e && e.nome) || "" }).slice(0, 120) };
    const x = await eacExecutar("leis.incluir", Object.assign({ edital: pia.editalId, leis: L.map((y) => {
      const a = achados[y.chave] || {};
      return { nome: y.nome.slice(0, 200), endereco: (a.endereco || "").slice(0, 600), observacao: (a.observacao || (daIa && !a.endereco && !y.tem ? t("lea_ia_nao_achou") : "")).slice(0, 400) };
    }) }, extras, daIa ? { fonte: t("lea_fonte_ia") } : {}), { autor: { tipo: daIa ? "colada" : "app" } });
    if (!x.ok) { piaDizer(x.mensagem, "atencao"); return x; }
    let nd = 0;
    for (const q of duvidas) {
      const y = await eacExecutar("ajuda.pedir", Object.assign({ pergunta: (q.nome + ": " + q.pergunta).slice(0, 400), onde: (e && e.nome) || "" }, q.opcoes.length ? { opcoes: q.opcoes } : {}, extras), { autor: { tipo: "colada" } });
      if (y.ok) nd++;
    }
    const com = L.filter((y) => y.tem || (achados[y.chave] || {}).endereco).length;
    try { reg("PEDIR IA", "leis que faltam: no painel", x.ids.length + " lei(s) · " + com + " com endereço · " + nd + " dúvida(s)"); } catch (z) {}
    pia.msg = { txt: t(com ? "lea_foi_ia" : "lea_foi", { n: x.ids.length, c: com }) };
    await piaIrConferir();
    return x;
  } finally { piaOcupado = false; }
}
async function leaPiaReceber(txt) {
  const s = String(semInvisiveis(txt) || "").trim();
  const erro = !s ? "pia_e_vazio" : /RESPONDA SÓ COM AS LINHAS|ANSWER ONLY WITH THE LINES/.test(s) ? "pia_e_pedido" : "";
  const r = erro ? null : leaPiaLer(s);
  if (erro || !(Object.keys(r.achados).length || r.duvidas.length)) {
    if (!erro) pia.colando = true;
    piaPintar();
    piaDizer(t(erro || "lea_e_nada"), "atencao");
    try { reg("PEDIR IA", "leis que faltam: resposta não aceita", s.length + " caracteres" + (r ? " · " + r.linhas + " linha(s) lida(s), nenhuma das pedidas" : "")); } catch (e) {}
    return r;
  }
  r.mandou = await leaPiaMandar(r.achados, r.duvidas);
  return r;
}
