/* =====================================================================
 * COMANDOS — a porta do app para quem não é a tela (v19.280.0)
 *
 * POR QUE EXISTE. Até aqui, a IA só falava com o app pela área de transferência: o app gera o prompt, a pessoa cola
 * na IA, cola a resposta de volta. E as 5 mil funções globais do app não são um contrato — qualquer renomeação quebra
 * quem chama, e alguns verbos (anexar cartões à bancada) só existiam dentro de um clique. Este arquivo é a lista
 * CURTA e ESTÁVEL do que um agente (IA no navegador, atalho, link, teste) pode pedir ao app, com nome, descrição e
 * esquema dos argumentos.
 *
 * COMO SE USA (no console do navegador, ou por um agente que roda na página):
 *   eac.comandos()                                   a lista, com descrição e esquema JSON de cada um
 *   await eac.executar("editais.listar")             leitura: devolve direto
 *   await eac.simular("questoes.adicionar", {...})   escrita: diz o que VAI mudar, sem mudar nada
 *   await eac.executar("questoes.adicionar", {...})  escrita: guarda a cópia de antes, aplica e registra
 *   await eac.executar(nome, args, { perguntar: true })  idem, mas mostra o resumo e espera o "OK" da pessoa
 *
 * Toda resposta é { ok, comando, ... }. Erro nunca lança: volta { ok: false, erro: "<código>", mensagem }.
 *
 * ┌── MAPA DO ARQUIVO ───────────────────────────────────────────────┐
 * │ eacComando()     registra um comando (nome, descrição, esquema,  │
 * │                  altera, simular, aplicar)                       │
 * │ eacValidar()     confere os argumentos contra o esquema          │
 * │ eacExecutar()    valida → simula → (cópia de antes) → aplica     │
 * │ window.eac       a API pública (congelada)                       │
 * │ os comandos      leitura primeiro, depois os que acrescentam     │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * REGRAS DE OURO ao mexer aqui:
 *  1. COMANDO NÃO TEM LÓGICA PRÓPRIA. Ele só chama a função de negócio que a tela também chama (qsLerResposta,
 *     matGravarCartoes, bancadaAnexar…). Se a lógica só existe dentro de um handler de tela, primeiro ela sai de lá
 *     (como bancadaAnexar saiu de colarMaisTexto) e depois vira comando — nunca uma cópia.
 *  2. NADA MUDA SEM SIMULAR. Comando que altera dado tem simular() que diz, com números, o que vai mudar, e que pode
 *     RECUSAR ({ recusa: "motivo" }) — texto que não forma nenhum cartão, questões que ainda não carregaram.
 *  3. A CÓPIA DE ANTES É OBRIGATÓRIA. Antes de aplicar, bkGuardarAntes() — a mesma cópia completa do restaurar. Se ela
 *     não puder ser tirada (dados ainda carregando), o comando é RECUSADO: sem volta, não se mexe.
 *  4. SÓ ACRESCENTAR, POR ENQUANTO. Apagar, restaurar backup e mexer em chave de API ficam fora desta lista, de
 *     propósito: são da tela, com a pessoa olhando.
 *  5. NOME DE COMANDO É CONTRATO. Renomear quebra quem usa. Para mudar, crie o novo e mantenha o velho apontando
 *     para ele até a próxima versão maior.
 * ===================================================================== */

const EAC_FORMATO = "comandos/1";
const EAC_TEXTO_MAX = 300000;          /* texto acima disto é recusado: ninguém cola meio megabyte de cartões de uma vez */
const EAC_LISTA_MAX = 500;             /* teto das listas devolvidas (questões, diário) */
const EAC_COMANDOS = {};
let eacFila = Promise.resolve();       /* as escritas rodam UMA de cada vez, na ordem em que chegaram */

function eacComando(nome, def) {
  if (!/^[a-z]+(\.[a-zA-Z]+)+$/.test(nome)) throw new Error("nome de comando inválido: " + nome);
  if (EAC_COMANDOS[nome]) throw new Error("comando repetido: " + nome);
  if (typeof def.simular !== "function") throw new Error("comando sem simular(): " + nome);
  if (def.altera && typeof def.aplicar !== "function") throw new Error("comando que altera sem aplicar(): " + nome);
  EAC_COMANDOS[nome] = Object.assign({ esquema: { type: "object", properties: {} } }, def);
}

/* Um validador de JSON Schema PEQUENO, do tamanho do que os esquemas daqui usam: objeto, required, tipos simples,
 * enum, maxLength, minimum/maximum. Propriedade desconhecida é ERRO — um agente que escreveu "topic" em vez de
 * "topico" precisa saber, não ver o argumento ignorado em silêncio. */
function eacValidar(esquema, args) {
  if (!args || typeof args !== "object" || Array.isArray(args)) return "os argumentos precisam ser um objeto";
  const props = esquema.properties || {};
  for (const k of Object.keys(args)) {
    if (!props[k]) return "argumento desconhecido: " + k + " (aceitos: " + (Object.keys(props).join(", ") || "nenhum") + ")";
  }
  for (const k of esquema.required || []) {
    if (args[k] === undefined || args[k] === null || (typeof args[k] === "string" && !args[k].trim())) return "falta o argumento: " + k;
  }
  for (const k of Object.keys(args)) {
    const p = props[k], v = args[k];
    if (v === undefined) continue;
    const tipo = Array.isArray(v) ? "array" : typeof v;
    if (p.type === "integer") { if (!Number.isInteger(v)) return k + " precisa ser um número inteiro"; }
    else if (p.type && p.type !== tipo) return k + " precisa ser " + p.type;
    if (p.enum && p.enum.indexOf(v) < 0) return k + " precisa ser um de: " + p.enum.join(", ");
    if (p.maxLength && String(v).length > p.maxLength) return k + " passa de " + p.maxLength + " caracteres";
    if (p.minimum !== undefined && v < p.minimum) return k + " precisa ser no mínimo " + p.minimum;
    if (p.maximum !== undefined && v > p.maximum) return k + " precisa ser no máximo " + p.maximum;
  }
  return "";
}

function eacErro(nome, erro, mensagem, extra) {
  return Object.assign({ ok: false, comando: nome, erro, mensagem: String(mensagem || erro) }, extra || {});
}
function eacMsg(e) { return (e && e.message) || String(e); }

/* o resumo que a pessoa lê na confirmação: "chave: valor" por linha */
function eacResumoTexto(resumo) {
  return Object.keys(resumo || {}).map((k) => k + ": " + resumo[k]).join("\n");
}

async function eacExecutar(nome, args, opc) {
  const o = opc || {};
  const c = EAC_COMANDOS[nome];
  if (!c) return eacErro(nome, "comando_desconhecido", "comando desconhecido: " + nome + ". Veja eac.comandos().");
  const a = args === undefined || args === null ? {} : args;
  const invalido = eacValidar(c.esquema, a);
  if (invalido) return eacErro(nome, "argumentos", invalido);

  if (!c.altera) {
    try { return { ok: true, comando: nome, resultado: await c.simular(a) }; }
    catch (e) { return eacErro(nome, "falhou", eacMsg(e)); }
  }

  /* daqui para baixo, escrita: uma de cada vez */
  const vez = eacFila.then(async () => {
    let plano;
    try { plano = await c.simular(a); }
    catch (e) { return eacErro(nome, "falhou", eacMsg(e)); }
    if (plano && plano.recusa) return eacErro(nome, "recusado", plano.recusa, { plano: plano.resumo || null });
    const resumo = (plano && plano.resumo) || {};
    if (o.simular) return { ok: true, comando: nome, simulado: true, resumo, detalhes: plano.detalhes || null };

    if (o.perguntar) {
      const sim = await uiConfirm(t("eac_confirmar", { c: c.descricao, r: eacResumoTexto(resumo) }));
      if (!sim) return eacErro(nome, "nao_confirmado", t("eac_nao_confirmado"));
    }
    try { await bkGuardarAntes(t("eac_motivo_copia", { c: nome })); }
    catch (e) { return eacErro(nome, "sem_copia", t("eac_sem_copia", { e: eacMsg(e) })); }

    let resultado;
    try { resultado = await c.aplicar(a, plano); }
    catch (e) {
      try { reg("ERRO", "comando " + nome + " falhou ao aplicar", eacMsg(e)); } catch (x) {}
      return eacErro(nome, "falhou", eacMsg(e));
    }
    try { reg("COMANDO", nome, JSON.stringify(resumo)); } catch (x) {}
    return { ok: true, comando: nome, resumo, resultado: resultado === undefined ? null : resultado };
  });
  eacFila = vez.catch(() => null);
  return vez;
}

function eacLista() {
  return Object.keys(EAC_COMANDOS).sort().map((nome) => {
    const c = EAC_COMANDOS[nome];
    return { nome, descricao: c.descricao, altera: !!c.altera, esquema: JSON.parse(JSON.stringify(c.esquema)) };
  });
}

/* ---------------------------------------------------------------------
 * Ajudantes de leitura
 * ------------------------------------------------------------------- */
function eacEditalPorId(id) {
  const lista = (typeof editais !== "undefined" && Array.isArray(editais)) ? editais : [];
  if (id) return lista.find((e) => e.id === id) || null;
  return (typeof edAberto === "function" && edAberto()) || lista[0] || null;
}
function eacQuestaoSaida(q) {
  const ts = q.tentativas || [];
  return {
    id: q.id, tipo: q.tipo, banca: q.banca || "", concurso: q.concurso || "",
    disciplina: q.disciplina || "", topico: q.topico || "", chave: q.chave || "",
    enunciado: q.enunciado, opcoes: (q.opcoes || []).map((x) => ({ letra: x.letra, texto: x.txt })),
    gabarito: q.gabarito, comentario: q.comentario || "",
    tentativas: ts.length, acertos: ts.filter((x) => x && x.acertou).length,
    ultimaCerta: ts.length ? !!ts[ts.length - 1].acertou : null,
  };
}
function eacContarCartoes(texto) {
  const r = parseText(String(texto || ""));
  return { cartoes: r.cards.length, avisos: r.warnings.length, listaAvisos: r.warnings.slice(0, 20) };
}

/* ---------------------------------------------------------------------
 * COMANDOS DE LEITURA (não alteram nada)
 * ------------------------------------------------------------------- */
eacComando("estado.resumo", {
  descricao: "Quanto há no app: cartões, editais, resumos, questões, leis, diário — os mesmos números do resumo do backup.",
  simular: () => ({ versao: VERSAO, resumo: resumoAtual() }),
});

eacComando("editais.listar", {
  descricao: "Os editais (planos de estudo) cadastrados, com id, nome, data da prova e quantas disciplinas e tópicos têm.",
  simular: () => {
    const lista = (typeof editais !== "undefined" && Array.isArray(editais)) ? editais : [];
    const aberto = typeof edAberto === "function" ? edAberto() : null;
    return lista.map((e) => {
      const r = lerEdital(e.texto || "");
      return {
        id: e.id, nome: e.nome || r.cfg.concurso || "", aberto: !!(aberto && aberto.id === e.id),
        prova: r.cfg.prova || "", previsto: r.cfg.previsto || "",
        disciplinas: r.disciplinas.length,
        topicos: r.disciplinas.reduce((s, d) => s + d.topicos.length, 0),
      };
    });
  },
});

eacComando("topicos.listar", {
  descricao: "As disciplinas e os tópicos de um edital, com peso e a chave (disciplina›tópico) que os outros comandos usam.",
  esquema: { type: "object", properties: {
    edital: { type: "string", description: "id do edital (de editais.listar). Sem ele: o edital aberto, ou o primeiro." } } },
  simular: ({ edital }) => {
    const e = eacEditalPorId(edital);
    if (!e) throw new Error(edital ? "edital não encontrado: " + edital : "não há edital cadastrado");
    const r = lerEdital(e.texto || "");
    return {
      edital: { id: e.id, nome: e.nome || r.cfg.concurso || "" },
      disciplinas: r.disciplinas.map((d) => ({
        nome: d.nome, peso: d.peso,
        topicos: d.topicos.map((tp) => ({ nome: tp.nome, peso: tp.peso, chave: matChave(d.nome, tp.nome) })),
      })),
    };
  },
});

eacComando("material.ler", {
  descricao: "O material guardado de um tópico: o resumo (texto) e os cartões do tópico.",
  esquema: { type: "object", required: ["disciplina", "topico"], properties: {
    disciplina: { type: "string" }, topico: { type: "string" } } },
  simular: ({ disciplina, topico }) => {
    const chave = matChave(disciplina, topico);
    const m = matObter(chave);
    if (!m) return { chave, existe: false };
    return {
      chave, existe: true, concurso: m.concurso || "", tocado: m.tocado || "",
      resumo: m.texto || "", cartoes: m.cartoes || "", nCartoes: matContarCartoes(chave),
    };
  },
});

eacComando("questoes.listar", {
  descricao: "Questões do banco, com filtros. Sem filtro: as primeiras do banco inteiro (até o limite).",
  esquema: { type: "object", properties: {
    disciplina: { type: "string" }, topico: { type: "string", description: "exige disciplina" },
    banca: { type: "string" }, tipo: { type: "string", enum: ["ce", "me"] },
    soErradas: { type: "boolean", description: "só as que pedem revisão (errada ou chute na última tentativa)" },
    soIneditas: { type: "boolean" }, busca: { type: "string", description: "trecho do enunciado" },
    limite: { type: "integer", minimum: 1, maximum: EAC_LISTA_MAX, description: "padrão 50" } } },
  simular: (a) => {
    if (a.topico && !a.disciplina) throw new Error("topico exige disciplina");
    const f = { banca: a.banca, tipo: a.tipo, soErradas: a.soErradas, soIneditas: a.soIneditas, busca: a.busca };
    if (a.topico) f.chave = matChave(a.disciplina, a.topico); else if (a.disciplina) f.disciplina = a.disciplina;
    const todas = qsFiltrar(f);
    const lim = a.limite || 50;
    return { total: todas.length, questoes: todas.slice(0, lim).map(eacQuestaoSaida) };
  },
});

eacComando("diario.listar", {
  descricao: "As sessões de estudo registradas no diário, da mais nova para a mais antiga.",
  esquema: { type: "object", properties: {
    de: { type: "string", description: "AAAA-MM-DD (inclusive)" }, ate: { type: "string", description: "AAAA-MM-DD (inclusive)" },
    limite: { type: "integer", minimum: 1, maximum: EAC_LISTA_MAX, description: "padrão 100" } } },
  simular: (a) => {
    const dia = /^\d{4}-\d{2}-\d{2}$/;
    if (a.de && !dia.test(a.de)) throw new Error("de precisa ser AAAA-MM-DD");
    if (a.ate && !dia.test(a.ate)) throw new Error("ate precisa ser AAAA-MM-DD");
    const lista = (typeof edDiario !== "undefined" && Array.isArray(edDiario)) ? edDiario : [];
    const dentro = lista.filter((x) => (!a.de || String(x.d) >= a.de) && (!a.ate || String(x.d) <= a.ate)).reverse();
    return {
      total: dentro.length,
      sessoes: dentro.slice(0, a.limite || 100).map((x) => ({
        data: x.d, disciplina: x.disc || "", topico: x.n || "", chave: x.c || "", minutos: x.m || 0,
        acao: x.a || "", formas: x.f || null, questoes: x.q || null, obs: x.obs || null,
      })),
    };
  },
});

eacComando("cartoes.ler", {
  descricao: "O texto da bancada de cartões (formato Frente :: Verso) e quantos cartões e avisos ele tem.",
  simular: () => {
    const texto = $("editor").value;
    return Object.assign({ texto }, eacContarCartoes(texto));
  },
});

/* ---------------------------------------------------------------------
 * COMANDOS QUE ACRESCENTAM (passam por simular → cópia de antes → aplicar)
 * ------------------------------------------------------------------- */
eacComando("cartoes.anexar", {
  descricao: "Acrescenta cartões (formato Frente :: Verso, o mesmo da bancada) ao fim da bancada, sem tocar no que já está lá.",
  altera: true,
  esquema: { type: "object", required: ["texto"], properties: {
    texto: { type: "string", maxLength: EAC_TEXTO_MAX, description: "cartões no formato da bancada (ver README)" } } },
  simular: ({ texto }) => {
    const n = eacContarCartoes(texto);
    if (!n.cartoes) return { recusa: t("eac_sem_cartoes"), resumo: { cartoes: 0, avisos: n.avisos } };
    return { resumo: { cartoes: n.cartoes, avisos: n.avisos, naBancadaAntes: eacContarCartoes($("editor").value).cartoes },
             detalhes: { avisos: n.listaAvisos } };
  },
  aplicar: ({ texto }) => {
    const r = bancadaAnexar(texto);
    return { primeiraLinha: r.linha, naBancadaDepois: eacContarCartoes($("editor").value).cartoes };
  },
});

eacComando("material.anexarCartoes", {
  descricao: "Acrescenta cartões ao material de um tópico (os cartões guardados junto do resumo), sem apagar os que já estão lá.",
  altera: true,
  esquema: { type: "object", required: ["disciplina", "topico", "texto"], properties: {
    disciplina: { type: "string" }, topico: { type: "string" },
    texto: { type: "string", maxLength: EAC_TEXTO_MAX, description: "cartões no formato da bancada" } } },
  simular: ({ disciplina, topico, texto }) => {
    const chave = matChave(disciplina, topico);
    const n = eacContarCartoes(texto);
    if (!n.cartoes) return { recusa: t("eac_sem_cartoes"), resumo: { cartoes: 0, avisos: n.avisos } };
    return { chave, resumo: { topico: chave, cartoesNovos: n.cartoes, avisos: n.avisos, cartoesAntes: matContarCartoes(chave),
             topicoNovo: !matObter(chave) }, detalhes: { avisos: n.listaAvisos } };
  },
  aplicar: ({ disciplina, topico, texto }, plano) => {
    const antigo = String((matObter(plano.chave) || {}).cartoes || "").replace(/\s+$/, "");
    const novo = String(texto).replace(/^\s+/, "");
    matGravarCartoes(plano.chave, antigo ? antigo + "\n\n" + novo : novo, { disciplina, topico });
    return { chave: plano.chave, cartoesDepois: matContarCartoes(plano.chave) };
  },
});

eacComando("questoes.adicionar", {
  descricao: "Lê questões no formato do app (\"? CE :: banca :: enunciado\" / \"= C :: comentário\", ou ME com A) B) C)) e grava no banco, ligadas ao tópico. Repetidas são recusadas.",
  altera: true,
  esquema: { type: "object", required: ["disciplina", "topico", "texto"], properties: {
    disciplina: { type: "string" }, topico: { type: "string" },
    concurso: { type: "string", description: "padrão: o concurso do edital aberto" },
    texto: { type: "string", maxLength: EAC_TEXTO_MAX, description: "questões no formato canônico de questoes.js" } } },
  simular: ({ disciplina, topico, concurso, texto }) => {
    if (typeof qsIdbEstado === "function") {
      const e = qsIdbEstado();
      if (e.noIdb && (e.esperando || e.falhou)) return { recusa: t("eac_qs_carregando") };
    }
    const ctx = { disciplina, topico, chave: matChave(disciplina, topico),
                  concurso: concurso || (typeof concursoAtual === "function" ? concursoAtual().nome : "") };
    const lido = qsLerResposta(texto, ctx);
    const achados = lido.achados || [];
    const repetidas = achados.filter((q) => qsTodas().some((v) => qsIgual(v, q))).length;
    const resumo = { topico: ctx.chave, lidas: achados.length, repetidas, novas: achados.length - repetidas,
                     ignoradas: (lido.ignoradas || []).length };
    if (!achados.length) return { recusa: t("eac_sem_questoes"), resumo };
    if (!resumo.novas) return { recusa: t("eac_qs_todas_repetidas", { n: repetidas }), resumo };
    return { achados, resumo, detalhes: { ignoradas: (lido.ignoradas || []).slice(0, 20) } };
  },
  aplicar: (a, plano) => {
    const r = qsAplicar(plano.achados);
    return { gravadas: r.novas, repetidas: r.repetidas, ids: r.ids, lote: r.lote };
  },
});

/* ---------------------------------------------------------------------
 * A API PÚBLICA
 * ------------------------------------------------------------------- */
const EAC_API = Object.freeze({
  formato: EAC_FORMATO,
  versao: VERSAO,
  comandos: () => eacLista(),
  descrever: (nome) => eacLista().find((c) => c.nome === nome) || null,
  simular: (nome, args) => eacExecutar(nome, args, { simular: true }),
  executar: (nome, args, opc) => eacExecutar(nome, args, opc),
});
if (typeof window !== "undefined") window.eac = EAC_API;
