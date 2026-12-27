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
 *   await eac.executar("questoes.adicionar", {...})  escrita: deixa uma PROPOSTA na esteira (esteira.js); nada muda ainda
 *   await eac.executar(nome, args, { perguntar: true })  idem, e já abre a esteira para a pessoa avaliar
 *
 * (v19.295.0) O COMANDO NÃO GRAVA MAIS. Quem decide é a pessoa, na esteira: vê "como era" e "como fica" de cada item e
 * aceita, ajusta ou recusa. Só o aceite guarda a cópia de antes e aplica.
 *
 * Toda resposta é { ok, comando, ... }. Erro nunca lança: volta { ok: false, erro: "<código>", mensagem }.
 *
 * ┌── MAPA DO ARQUIVO ───────────────────────────────────────────────┐
 * │ eacComando()     registra um comando (nome, título, descrição,   │
 * │                  esquema, altera, simular, conferir, aplicar,    │
 * │                  desfazer)                                       │
 * │ eacValidar()     confere os argumentos contra o esquema          │
 * │ eacExecutar()    valida → simula → deixa a proposta na esteira   │
 * │ window.eac       a API pública (congelada)                       │
 * │ os comandos      leitura primeiro, depois os que propõem         │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * REGRAS DE OURO ao mexer aqui:
 *  1. COMANDO NÃO TEM LÓGICA PRÓPRIA. Ele só chama a função de negócio que a tela também chama (qsLerResposta,
 *     matGravarCartoes, bancadaAnexar…). Se a lógica só existe dentro de um handler de tela, primeiro ela sai de lá
 *     (como bancadaAnexar saiu de colarMaisTexto) e depois vira comando — nunca uma cópia.
 *  2. NADA MUDA SEM A PESSOA. O comando que altera tem simular(), que devolve { planos: [{ titulo, onde, itens, dados }],
 *     resumo, detalhes } ou RECUSA ({ recusa: "motivo" }); os itens vão para a esteira. aplicar(p, itens) só é chamado
 *     pelo aceite, e devolve o recibo que desfazer(p) usa.
 *  3. conferir(p, item) DIZ SE O ITEM AINDA VALE na hora do aceite ("" = vale; senão, o código do motivo: "mudou",
 *     "repetida", "aberto"…). O material pode ter mudado desde a proposta.
 *  4. APAGAR DE VEZ, restaurar backup, mudar configuração e mexer em chave de API ficam fora desta lista, de propósito:
 *     são da tela, com a pessoa olhando. E a IA nunca digita texto de lei: ela aponta a que falta, o arquivo é oficial.
 *  5. NOME DE COMANDO É CONTRATO. Renomear quebra quem usa. Para mudar, crie o novo e mantenha o velho apontando
 *     para ele até a próxima versão maior.
 *  6. O TÍTULO É PARA A PESSOA (19.331.0): é ele que o Claude mostra quando pede licença para usar a ferramenta. Quem propõe
 *     diz "Propor…"; quem só lê diz "Ver…" ou "Ler…". mexe: true marca o que não propõe nada mas grava algo no app (a fila de
 *     pedidos, "lida"): sem isso o comando iria ao Claude como "só leitura", e não seria verdade.
 * ===================================================================== */

const EAC_FORMATO = "comandos/2";
const EAC_TEXTO_MAX = 300000;          /* texto acima disto é recusado: ninguém cola meio megabyte de cartões de uma vez */
const EAC_LISTA_MAX = 500;             /* teto das listas devolvidas (questões, diário) */
const EAC_PREVIA_ITENS = 60, EAC_PREVIA_LETRAS = 300;      /* a simulação mostra até aqui; o resto é contado */
const EAC_COMANDOS = {};
const EAC_ITENS_MAX = 200;             /* teto de itens numa proposta de edição ou de mudança de lugar */
let eacFila = Promise.resolve();       /* as propostas entram UMA de cada vez, na ordem em que chegaram */
/* o que todo comando que altera aceita a mais: aparece para a pessoa, junto da proposta */
const EAC_EXTRAS = {
  motivo: { type: "string", maxLength: 600, description: "por que propõe isto; a pessoa lê antes de decidir" },
  fonte: { type: "string", maxLength: 300, description: "de onde veio (o resumo, a lei, o edital…)" },
  trabalho: { type: "string", maxLength: 120, description: "o nome do trabalho, para reconhecer as propostas do mesmo pedido" },
  etapa: { type: "string", maxLength: 60, description: "em que ponto do trabalho isto está (ex.: 2 de 4, conferência)" },
  /* (19.313.0) quem é: a pessoa vê em cada proposta e decide, por nome, o que cada agente pode propor (agentes.js) */
  agente: { type: "string", maxLength: 40, description: "seu nome (ex.: Claude, ChatGPT). Aparece em cada proposta; a pessoa escolhe por nome o que cada agente pode propor. Veja eac.permissoes(nome)." },
};

/* def.precisa(p): true enquanto só a pessoa destrava (vai para "Precisa de você") · def.umaAUma: nunca no aceite em lote ·
 * def.rodape(p, item): um botão embaixo do item, para abrir a janela em que a pessoa decide com mais opções */
function eacComando(nome, def) {
  if (!/^[a-z]+(\.[a-zA-Z]+)+$/.test(nome)) throw new Error("nome de comando inválido: " + nome);
  if (EAC_COMANDOS[nome]) throw new Error("comando repetido: " + nome);
  if (typeof def.simular !== "function") throw new Error("comando sem simular(): " + nome);
  if (!def.titulo) throw new Error("comando sem título: " + nome);
  if (def.altera) ["conferir", "aplicar", "desfazer"].forEach((k) => {
    if (typeof def[k] !== "function") throw new Error("comando que altera sem " + k + "(): " + nome);
  });
  const c = Object.assign({ esquema: { type: "object", properties: {} } }, def);
  if (c.altera) c.esquema = Object.assign({}, c.esquema, { properties: Object.assign({}, c.esquema.properties, EAC_EXTRAS) });
  EAC_COMANDOS[nome] = c;
}

/* Um validador de JSON Schema PEQUENO, do tamanho do que os esquemas daqui usam: objeto, required, tipos simples,
 * enum, maxLength, minimum/maximum e lista (maxItems, com o esquema de cada item). Propriedade desconhecida é ERRO — um agente que escreveu "topic" em vez de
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
    if (tipo === "object" && p.properties) { const e = eacValidar(p, v); if (e) return k + ": " + e; }
    if (p.enum && p.enum.indexOf(v) < 0) return k + " precisa ser um de: " + p.enum.join(", ");
    if (p.maxLength && String(v).length > p.maxLength) return k + " passa de " + p.maxLength + " caracteres";
    if (p.minimum !== undefined && v < p.minimum) return k + " precisa ser no mínimo " + p.minimum;
    if (p.maximum !== undefined && v > p.maximum) return k + " precisa ser no máximo " + p.maximum;
    if (tipo === "array") {
      if (!v.length) return k + " está vazio";
      if (p.maxItems && v.length > p.maxItems) return k + " passa de " + p.maxItems + " itens";
      for (let i = 0; p.items && i < v.length; i++) {
        const e = p.items.type === "object" ? eacValidar(p.items, v[i]) : typeof v[i] !== p.items.type ? "precisa ser " + p.items.type : "";
        if (e) return k + "[" + i + "]: " + e;
      }
    }
  }
  return "";
}

function eacErro(nome, erro, mensagem, extra) {
  return Object.assign({ ok: false, comando: nome, erro, mensagem: String(mensagem || erro) }, extra || {});
}
function eacMsg(e) { return (e && e.message) || String(e); }

/* avisos que quem chama acrescenta (pedir-ia.js): { todos: [c], ultimo: [c] }. O de "todos" não desmarca o item (senão a
 * pessoa marcaria um por um), mas tira a proposta do "aceitar tudo sem alerta"; o do último, que pode ter vindo pela
 * metade, desmarca. Só acrescenta cuidado: não há como tirar aviso por aqui. */
function eacAvisosExtras(pl, av) {
  if (!av) return;
  pl.itens.forEach((it, i) => {
    const velhos = it.avisos || [], ult = i === pl.itens.length - 1 ? av.ultimo || [] : [];
    const novos = (av.todos || []).concat(ult);
    if (!novos.length) return;
    it.marcado = !velhos.length && !ult.length;
    it.avisos = velhos.concat(novos.map((c) => ({ c })));
  });
}
/* (19.301.0) A SIMULAÇÃO MOSTRA O QUE, e não só quantos: cada item com o lugar, como era e como fica, cortado. Sem isto o
 * agente propunha "11 ligações" sem poder conferir se uma delas estava errada. */
function eacPrevia(planos) {
  let n = 0;
  const corta = (x) => { const v = String(x || ""); return v.length > EAC_PREVIA_LETRAS ? v.slice(0, EAC_PREVIA_LETRAS) + "…" : v; };
  const propostas = planos.map((pl) => ({ titulo: pl.titulo || "", onde: pl.onde || "", total: pl.itens.length,
    itens: pl.itens.filter(() => n++ < EAC_PREVIA_ITENS).map((it) => ({ onde: it.onde || "", antes: corta(it.antes), depois: corta(it.depois), alertas: (it.avisos || []).map(estAvisoTxt) })) }));
  return { propostas, cortada: n > EAC_PREVIA_ITENS };
}
function eacJaRecusados(fora) { return fora.length ? { jaRecusados: fora } : {}; }
async function eacExecutar(nome, args, opc) {
  const o = opc || {};
  const c = EAC_COMANDOS[nome];
  if (!c) return eacErro(nome, "comando_desconhecido", "comando desconhecido: " + nome + ". Veja eac.comandos().");
  let a = args === undefined || args === null ? {} : args;
  /* (19.313.0) QUEM CHAMA. Por dentro do app, o padrão é o próprio app; a porta pública (window.eac) diz "agente".
   * Num comando de leitura, "agente" também pode vir nos argumentos: sai antes da validação */
  if (!c.altera && a && typeof a === "object" && !Array.isArray(a) && Object.prototype.hasOwnProperty.call(a, "agente")) {
    a = Object.assign({}, a); if (o.autor && o.autor.tipo === "agente" && !o.autor.nome) o.autor = { tipo: "agente", nome: a.agente }; delete a.agente;
  }
  const invalido = eacValidar(c.esquema, a);
  if (invalido) return eacErro(nome, "argumentos", invalido);
  const autor = eacAutor(o, a);
  /* o mesmo agente escrito de outro jeito ("claude") fica com o nome da ficha, o da primeira vez */
  if (autor.tipo === "agente") { try { const f = agVisto(autor.nome); if (f && f.nome) autor.nome = f.nome; } catch (e) {} }
  /* (19.313.0) O QUE ESTE AGENTE PODE PROPOR: tipo bloqueado não vira proposta (a simulação diz, e não conta) */
  let bloqueado = false;
  if (c.altera && autor.tipo === "agente") { try { bloqueado = !agPermitido(autor.nome, c.tipo); } catch (e) { bloqueado = false; } }
  if (bloqueado && !o.simular) {
    try { agBarrar(autor.nome, c.tipo, nome); } catch (e) {}
    return eacErro(nome, "sem_permissao", t("eac_sem_permissao", { a: autor.nome || t("ag_sem_nome"), t: t("est_t_" + c.tipo) }), { tipo: c.tipo });
  }

  if (!c.altera) {
    /* (19.325.0) a fila de pedidos precisa saber quem chamou */
    try { return { ok: true, comando: nome, resultado: await c.simular(a, { autor, conversa: o.conversa || "", simular: !!o.simular }) }; }
    catch (e) { return eacErro(nome, "falhou", eacMsg(e)); }
  }

  /* (19.325.0) a proposta nasce ligada ao pedido que esta conversa está fazendo (pedidos.js) */
  const pedido = o.pedido || (o.simular || autor.tipo !== "agente" ? "" : pdAtivoDe({ autor, conversa: o.conversa || "" }));
  /* daqui para baixo, proposta: uma de cada vez */
  const extras = {}, puros = {};
  Object.keys(a).forEach((k) => { (EAC_EXTRAS[k] ? extras : puros)[k] = a[k]; });
  const vez = eacFila.then(async () => {
    let plano;
    /* com o material ainda chegando, "não existe" seria mentira: espera, ou recusa */
    try { await bkEsperarDados(); } catch (e) { return eacErro(nome, "recusado", eacMsg(e)); }
    try { plano = await c.simular(puros); }
    catch (e) { return eacErro(nome, "falhou", eacMsg(e)); }
    if (plano && plano.recusa) return eacErro(nome, "recusado", plano.recusa, { plano: plano.resumo || null });
    const resumo = plano.resumo || {};
    /* (19.328.0) a conferência do material ANTES de a pessoa (ou o agente, na simulação) ver: conferir-material.js */
    try { const com = cnfPlanos(c.tipo, plano.planos); if (com !== null && "comAlerta" in resumo) resumo.comAlerta = com; }
    catch (e) { try { reg("ERRO", "conferência do material falhou", (e && e.stack) || String(e)); } catch (x) {} }
    /* (19.319.0) o que a pessoa já recusou igual, com o motivo que ela deu: a simulação avisa, a proposta barra */
    if (o.simular) return Object.assign({ ok: true, comando: nome, simulado: true, resumo, detalhes: plano.detalhes || null, previa: eacPrevia(plano.planos) }, eacJaRecusados([].concat(...plano.planos.map((pl) => recSeparar(c.tipo, pl).fora))),
      bloqueado ? { permitido: false, aviso: t("eac_sem_permissao", { a: autor.nome || t("ag_sem_nome"), t: t("est_t_" + c.tipo) }) } : {});

    const ids = [];
    let jaEstavam = 0, cheia = false, fora = [];
    try {
      for (const pl of plano.planos) {
        eacAvisosExtras(pl, o.avisos);
        const r = await estPropor(nome, c.tipo, pl, Object.assign({}, extras, { autor, pedido, conector: autor.tipo === "agente" ? o.conector : null }));
        if (r.cheia) { cheia = true; break; }
        fora = fora.concat(r.recusados || []);
        if (!r.id && !r.repetida) continue;
        if (r.repetida) jaEstavam++; else ids.push(r.id);
      }
    } catch (e) { return eacErro(nome, "falhou", eacMsg(e)); }
    if (ids.length) { try { estAvisarChegada(ids.length); } catch (e) {} }
    if (cheia) return eacErro(nome, "esteira_cheia", t("eac_esteira_cheia"), { ids });
    if (!ids.length) return eacErro(nome, "recusado", fora.length && !jaEstavam ? estN("eac_ja_recusados", fora.length) : t("eac_ja_na_esteira"), Object.assign({ plano: resumo }, eacJaRecusados(fora)));
    if (o.perguntar) { try { await estAbrir(); } catch (e) {} }
    return Object.assign({ ok: true, comando: nome, proposto: true, ids, jaEstavam, resumo, detalhes: plano.detalhes || null, mensagem: t("eac_proposto", { n: ids.length }) + (fora.length ? " " + estN("eac_ja_recusados", fora.length) : "") }, cnfRetorno(ids, autor), eacJaRecusados(fora));
  });
  eacFila = vez.catch(() => null);
  return vez;
}

/* o autor da chamada: a porta pública manda { tipo: "agente" }, e o nome vem de args.agente ou opc.agente */
function eacAutor(o, a) {
  const x = o.autor && typeof o.autor === "object" ? o.autor : { tipo: "app" };
  if (x.tipo !== "agente") return { tipo: x.tipo === "colada" || x.tipo === "gemini" ? x.tipo : "app" };
  const nome = (a && typeof a.agente === "string" && a.agente) || x.nome || "";
  return { tipo: "agente", nome: typeof agNomeLimpo === "function" ? agNomeLimpo(nome) : String(nome).slice(0, 40) };
}

function eacLista() {
  return Object.keys(EAC_COMANDOS).sort().map((nome) => {
    const c = EAC_COMANDOS[nome];
    return { nome, titulo: c.titulo, descricao: c.descricao, altera: !!c.altera, mexe: !!c.mexe, esquema: JSON.parse(JSON.stringify(c.esquema)) };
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

/* o tópico pedido, com o nome e a chave que o app já usa (acento ou maiúscula diferente não cria outra gaveta) */
function eacTopico(disciplina, topico) {
  const alvo = matChaveNormal(matChave(disciplina, topico));
  let d = String(disciplina).trim(), tp = String(topico).trim(), conhecido = false;
  (typeof editais !== "undefined" && Array.isArray(editais) ? editais : []).some((e) => lerEdital(e.texto || "").disciplinas.some((x) => x.topicos.some((y) => {
    if (matChaveNormal(matChave(x.nome, y.nome)) !== alvo) return false;
    d = x.nome; tp = y.nome; conhecido = true;
    return true;
  })));
  const chave = matChaveViva(d, tp), m = matObter(chave);
  if (m && m.disciplina && m.topico) { d = m.disciplina; tp = m.topico; }
  /* (19.342.0) a pasta de cartões que a pessoa criou também é um lugar dela, mesmo fora dos editais e ainda vazia */
  const pasta = !conhecido && !m && gerPastasCriadas().find((x) => matChaveNormal(x.chave) === alvo);
  if (pasta) return { chave: pasta.chave, disciplina: pasta.disciplina, topico: pasta.topico, conhecido: true, onde: pasta.disciplina + " › " + pasta.topico };
  return { chave, disciplina: d, topico: tp, conhecido: conhecido || !!m, onde: d + " › " + tp };
}
function eacEditalObrigatorio(id) {
  const e = eacEditalPorId(id);
  if (!e) throw new Error(id ? "edital não encontrado: " + id : "não há edital cadastrado");
  return e;
}

/* ---------------------------------------------------------------------
 * COMANDOS DE LEITURA (não alteram nada)
 * ------------------------------------------------------------------- */
eacComando("estado.resumo", {
  titulo: "Ver quanto há no app",
  descricao: "Quanto há no app: cartões, editais, resumos, questões, leis, diário. E quantos cartões precisam de revisão, com o motivo: se houver, ofereça à pessoa (pedidos.criar com sugestao 'revisar').",
  simular: async () => {
    await bkEsperarDados(); await estCarregar(); await rvcPreparar();
    const L = rvcLista();
    return { versao: VERSAO, resumo: resumoAtual(), cartoesParaRevisar: { total: L.length, motivos: rvcConta(L) } };
  },
});

eacComando("editais.listar", {
  titulo: "Ver os editais",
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
  titulo: "Ver as disciplinas e os tópicos",
  descricao: "As disciplinas e os tópicos de um edital, com peso (1 a 5), quanto a disciplina vale na prova ('24p' = pontos, '10q' = questões, vazio = o plano não diz) e a chave (disciplina›tópico) que os outros comandos usam.",
  esquema: { type: "object", properties: {
    edital: { type: "string", description: "id do edital (de editais.listar). Sem ele: o edital aberto, ou o primeiro." } } },
  simular: ({ edital }) => {
    const e = eacEditalObrigatorio(edital);
    const r = lerEdital(e.texto || "");
    return {
      edital: { id: e.id, nome: e.nome || r.cfg.concurso || "" },
      disciplinas: r.disciplinas.map((d) => ({
        nome: d.nome, peso: d.peso, vale: ecVale(d),
        topicos: d.topicos.map((tp) => ({ nome: tp.nome, peso: tp.peso, chave: matChave(d.nome, tp.nome) })),
      })),
    };
  },
});

eacComando("material.ler", {
  titulo: "Ler o material de um tópico",
  descricao: "O material guardado de um tópico: o resumo (texto) e os cartões do tópico.",
  esquema: { type: "object", required: ["disciplina", "topico"], properties: {
    disciplina: { type: "string" }, topico: { type: "string" } } },
  simular: ({ disciplina, topico }) => {
    const chave = eacTopico(disciplina, topico).chave;
    const m = matObter(chave);
    if (!m) return { chave, existe: false };
    return {
      chave, existe: true, concurso: m.concurso || "", tocado: m.tocado || "",
      resumo: m.texto || "", cartoes: m.cartoes || "", nCartoes: matContarCartoes(chave),
    };
  },
});

eacComando("questoes.listar", {
  titulo: "Ver as questões",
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
  titulo: "Ver o diário de estudos",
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
  titulo: "Ler a bancada de cartões",
  descricao: "O texto da bancada de cartões (formato Frente :: Verso) e quantos cartões e avisos ele tem.",
  simular: () => {
    const texto = $("editor").value;
    return Object.assign({ texto }, eacContarCartoes(texto));
  },
});

/* (v19.295.0) o que existe e o que falta: com isto o agente sabe por onde começar, sem ler o material inteiro */
eacComando("cobertura.edital", {
  titulo: "Ver o que falta em cada tópico",
  descricao: "Tópico por tópico de um edital: tamanho do resumo, quantos cartões, questões e leis ligadas. Com 'falta', só os que não têm aquilo.",
  esquema: { type: "object", properties: {
    edital: { type: "string", description: "id do edital. Sem ele: o aberto, ou o primeiro." },
    disciplina: { type: "string" },
    falta: { type: "string", enum: ["tudo", "resumo", "cartoes", "questoes", "leis"], description: "tudo = sem resumo, cartão, questão nem lei" } } },
  simular: ({ edital, disciplina, falta }) => {
    const e = eacEditalObrigatorio(edital);
    const nq = new Map(), nl = new Map();
    qsTodas().forEach((q) => { const k = matChaveNormal(q.chave); nq.set(k, (nq.get(k) || 0) + 1); });
    leisLista().forEach((l) => (l.topicos || []).forEach((c) => { const k = matChaveNormal(c); nl.set(k, (nl.get(k) || 0) + 1); }));
    const topicos = [];
    let total = 0;
    lerEdital(e.texto || "").disciplinas.forEach((d) => {
      if (disciplina && matChaveNormal(d.nome) !== matChaveNormal(disciplina)) return;
      d.topicos.forEach((tp) => {
        total++;
        const chave = matChaveViva(d.nome, tp.nome), k = matChaveNormal(chave);
        const x = { disciplina: d.nome, topico: tp.nome, chave, peso: tp.peso, resumo: String((matObter(chave) || {}).texto || "").length,
                    cartoes: matContarCartoes(chave), questoes: nq.get(k) || 0, leis: nl.get(k) || 0 };
        if (!falta || (falta === "tudo" ? !x.resumo && !x.cartoes && !x.questoes && !x.leis : !x[falta])) topicos.push(x);
      });
    });
    return { edital: { id: e.id, nome: e.nome || "" }, total, listados: topicos.length, topicos };
  },
});

eacComando("cartoes.listar", {
  titulo: "Ver os cartões guardados",
  descricao: "Os cartões guardados (material e bancada), com o id que cartoes.editar e cartoes.mover usam e o nível de qualidade (fraco, medio, bom). Com 'marca', o que a pessoa apontou de errado no estudo. O id muda quando o cartão muda.",
  esquema: { type: "object", properties: {
    disciplina: { type: "string" }, topico: { type: "string", description: "exige disciplina" },
    busca: { type: "string" }, nivel: { type: "string", enum: ["fraco", "medio", "bom"] },
    pular: { type: "integer", minimum: 0, description: "para ler em partes" },
    limite: { type: "integer", minimum: 1, maximum: EAC_LISTA_MAX, description: "padrão 100" } } },
  simular: (a) => {
    if (a.topico && !a.disciplina) throw new Error("topico exige disciplina");
    const ch = a.topico ? eacTopico(a.disciplina, a.topico).chave : "";
    const d = a.disciplina ? matChaveNormal(a.disciplina) : "", b = a.busca ? cmNormal(a.busca) : "";
    const todos = estNotas().filter((n) => (!ch || n.chave === ch) && (!d || matChaveNormal(n.disciplina) === d)
      && (!b || cmNormal([n.card.front, n.card.back, n.card.more].join(" ")).indexOf(b) >= 0))
      .filter((n) => { if (!a.nivel) return true; n.av = ceAvaliar(n.card); return n.av.nivel === a.nivel; });
    const de = a.pular || 0, marcas = cavLer();
    return { total: todos.length, cartoes: todos.slice(de, de + (a.limite || 100)).map((n) => {
      const av = n.av || ceAvaliar(n.card), m = marcas[cavChave(n)];
      return Object.assign({ id: n.id, disciplina: n.disciplina, topico: n.topico, chave: n.chave, texto: estBlocoDoCard(n.card), nivel: av.nivel, faltas: av.falhas },
        m ? { marca: { motivos: (m.m || []).slice(), observacao: m.obs || "" } } : {});
    }) };
  },
});

eacComando("leis.listar", {
  titulo: "Ver as leis guardadas",
  descricao: "As leis guardadas: id, nome, tamanho do texto, endereço da fonte e os tópicos a que estão ligadas.",
  simular: () => leisLista().map((l) => ({ id: l.id, nome: l.nome || "", caracteres: String(l.texto || "").length, fonte: l.url || l.fonte || "", topicos: (l.topicos || []).slice() })),
});

eacComando("leis.faltantes", {
  titulo: "Ver as leis que faltam",
  descricao: "As leis que o edital cobra e que não estão na biblioteca, com os tópicos que as citam. O texto da lei não é digitado por agente: a pessoa traz o arquivo oficial. enderecoOficial é a página do Planalto que o app já conferiu; vazio, é preciso procurar.",
  esquema: { type: "object", properties: { edital: { type: "string", description: "id do edital. Sem ele: o aberto, ou o primeiro." } } },
  simular: ({ edital }) => {
    const e = eacEditalObrigatorio(edital);
    const L = ((ledModelo(e.id) || {}).lacunas || []).filter((x) => !x.dispensada);
    return { edital: { id: e.id, nome: e.nome || "" }, total: L.length, leis: L.map((x) => ({
      nome: x.rotulo, disciplinas: x.disciplinas.slice(), citadaNoEdital: !!x.noEdital, enderecoOficial: (lpaEndereco(x.rotulo) || {}).u || "",
      topicos: x.topicos.map((y) => ({ disciplina: y.disciplina, topico: y.nome })) })) };
  },
});

/* PEDIR AJUDA (19.297.0): o agente parou e não deve adivinhar. A pergunta espera em "Precisa de você"; a resposta volta
 * por ajuda.ler, quando a pessoa puder. Nenhum agente precisa ficar esperando com a página aberta. */
eacComando("ajuda.pedir", {
  titulo: "Perguntar algo a você",
  descricao: "Pergunta algo à pessoa quando não dá para seguir sem ela. Fica em 'Precisa de você'; ela responde escolhendo uma opção, escrevendo ou mandando um arquivo. Leia a resposta com ajuda.ler.",
  altera: true, tipo: "ajuda", umaAUma: true, precisa: () => true,
  esquema: { type: "object", required: ["pergunta"], properties: {
    pergunta: { type: "string", maxLength: 400, description: "uma pergunta só, que se entenda sozinha" },
    tentei: { type: "string", maxLength: 1500, description: "o que já foi tentado e por que parou" },
    opcoes: { type: "array", maxItems: 6, items: { type: "string" }, description: "respostas prontas, para decidir num toque" },
    onde: { type: "string", maxLength: 200, description: "de que assunto, lei ou edital se trata" } } },
  simular: ({ pergunta, tentei, opcoes, onde }) => ({ resumo: { perguntas: 1 }, planos: [{ titulo: pergunta.trim(), onde: onde || "",
    dados: { tentei: tentei || "", opcoes: (opcoes || []).map((x) => x.trim().slice(0, 200)).filter(Boolean) }, itens: [{ k: "pergunta", forma: "ajuda", antes: "", depois: pergunta.trim() }] }] }),
  conferir: () => "sem_resposta",        /* não se aceita: se responde (estResponder) */
  aplicar: () => { throw new Error("pedido de ajuda se responde, não se aceita"); },
  desfazer: (p) => { if (p.lida) return { ok: false, motivo: "lida" }; delete p.resposta; delete p.lida; return { ok: true }; },
});
eacComando("ajuda.ler", {
  titulo: "Ler suas respostas às perguntas", mexe: true,
  descricao: "As respostas da pessoa aos pedidos de ajuda que ainda não foram lidas (todas: true traz também as já lidas). Ler marca como lida.",
  esquema: { type: "object", properties: { trabalho: { type: "string" }, todas: { type: "boolean" } } },
  simular: async ({ trabalho, todas }, quem) => {
    await estCarregar();
    const serve = (p) => p.tipo === "ajuda" && (!trabalho || p.trabalho === trabalho);
    const L = estLista.filter((p) => serve(p) && p.resposta && (todas || !p.lida));
    const ids = new Set(L.filter((p) => !p.lida).map((p) => p.id));
    if (ids.size && !(quem && quem.simular)) await estMudar((lista) => { lista.forEach((p) => { if (ids.has(p.id) && p.resposta) p.lida = true; }); });
    return { total: L.length, esperando: estLista.filter((p) => serve(p) && p.estado === "pendente").length, recusadas: estLista.filter((p) => serve(p) && p.estado === "recusada").map((p) => p.id),
      respostas: L.map((p) => ({ id: p.id, pergunta: p.titulo, trabalho: p.trabalho, opcao: p.resposta.opcao || null, texto: p.resposta.texto || "", arquivo: p.resposta.arquivo || null,
        pessoaAssumiu: !!p.resposta.assumo, quando: p.resposta.quando })) };
  },
});
eacComando("trabalhos.listar", {
  titulo: "Ver o andamento dos trabalhos",
  descricao: "Em que pé está cada trabalho (pelo nome em 'trabalho'): o que espera, o que precisa da pessoa, o que ela aceitou ou recusou e a última etapa. Serve para retomar de onde parou.",
  simular: async () => {
    await estCarregar();
    const m = new Map();
    estLista.forEach((p) => {
      const k = p.trabalho || "(sem nome)", x = m.get(k) || m.set(k, { trabalho: k, esperando: 0, precisaDaPessoa: 0, paraDepois: 0, aceitas: 0, recusadas: 0, respostasNaoLidas: 0, ultimaEtapa: "", ultimaVez: "" }).get(k);
      if (p.estado === "pendente") { x.esperando++; if (p.adiada) x.paraDepois++; if (estPrecisa(p)) x.precisaDaPessoa++; }
      else if (p.estado === "recusada") x.recusadas++;
      else if (p.tipo !== "ajuda") x.aceitas++;
      if (p.lida === false) x.respostasNaoLidas++;
      const q = p.decidida || p.q;
      if (String(q) >= x.ultimaVez) { x.ultimaVez = q; if (p.etapa) x.ultimaEtapa = p.etapa; }
    });
    return { total: m.size, trabalhos: [...m.values()].sort((a, b) => b.ultimaVez.localeCompare(a.ultimaVez)) };
  },
});
eacComando("esteira.listar", {
  titulo: "Ver as propostas",
  descricao: "As propostas na esteira e o que a pessoa decidiu. O resultado item por item, com o motivo das recusas, está em esteira.resultado.",
  esquema: { type: "object", properties: {
    estado: { type: "string", enum: ["pendente", "aplicada", "recusada"] }, trabalho: { type: "string" } } },
  simular: async ({ estado, trabalho }) => {
    await estCarregar();
    const L = estLista.filter((p) => (!estado || p.estado === estado) && (!trabalho || p.trabalho === trabalho));
    return { total: L.length, propostas: L.map((p) => ({ id: p.id, comando: p.comando, estado: p.estado, titulo: p.titulo, onde: p.onde, trabalho: p.trabalho, etapa: p.etapa || "", precisaDaPessoa: estPrecisa(p), paraDepois: !!p.adiada,
      quando: p.q, decidida: p.decidida || null, criadaEm: p.criadaEm || "", decididaEm: p.decididaEm || "", itens: p.itens.length, aceitos: p.aceitos ? p.aceitos.length : 0, parteDe: p.de || "" })) };
  },
});

/* (19.319.0) o que aconteceu com CADA item: é o mesmo que a pessoa vê em "Decididas" */
eacComando("esteira.resultado", {
  titulo: "Ver o que você decidiu",
  descricao: "O que a pessoa decidiu, item por item: entrou, entrou com ajuste dela (com o texto final), recusado (com o motivo, se ela disse), em Depois ou esperando. Use os ids que a proposta devolveu, ou o trabalho. Leia antes de propor de novo: item recusado não volta igual, versão corrigida sim.",
  esquema: { type: "object", properties: {
    ids: { type: "array", maxItems: 50, items: { type: "string" } }, trabalho: { type: "string" }, limite: { type: "integer", minimum: 1, maximum: 60 } } },
  simular: async ({ ids, trabalho, limite }) => {
    await estCarregar();
    /* aceitar em parte divide a proposta: quem pede pelo id de origem recebe todas as partes */
    const quer = ids ? new Set(ids) : null;
    const T = estLista.filter((p) => p.tipo !== "ajuda" && (!quer || quer.has(p.id) || quer.has(p.de)) && (!trabalho || p.trabalho === trabalho) && (quer || trabalho || p.estado !== "pendente"))
      .sort((a, b) => String(b.decidida || b.q).localeCompare(String(a.decidida || a.q)));
    const L = T.slice(0, limite || 20), conta = {};
    const propostas = L.map((p) => { const itens = recResultado(p); itens.forEach((x) => { conta[x.resultado] = (conta[x.resultado] || 0) + 1; });
      return { id: p.id, parteDe: p.de || "", comando: p.comando, titulo: p.titulo, onde: p.onde, estado: p.estado, decidida: p.decidida || null, itens }; });
    return { total: T.length, conta, propostas, naoAchei: quer ? ids.filter((x) => !T.some((p) => p.id === x || p.de === x)) : [] };
  },
});

/* ---------------------------------------------------------------------
 * COMANDOS QUE PROPÕEM (simular → esteira; a pessoa aceita → aplicar)
 * ------------------------------------------------------------------- */

/* ---- cartões novos: para a bancada ou para um tópico ---- */
function eacCartoesNovos(texto, chave, tags, avisosGerais) {
  const lido = parseText(String(texto || ""), []);
  const notas = estNotas(), par = estParecidos(lido.cards, notas), jaTem = estFrentes(cqTexto(chave));
  const itens = [];
  let repetidos = 0;
  lido.cards.forEach((c, i) => {
    const f = gerFrenteChave(c.raw || c.front);
    if (jaTem.has(f)) { repetidos++; return; }
    jaTem.add(f);
    const avisos = avisosGerais.concat((c.issues || []).map((x) => ({ c: "leitor", x: String(x) })));
    const it = { k: "c" + i, forma: "cartao", antes: "", depois: estBlocoComTags(c, tags), avisos };
    if (par[i]) { it.parecido = { onde: estOnde(par[i]), bloco: estBlocoDoCard(par[i].card) }; avisos.push({ c: "parecido" }); }
    itens.push(it);
  });
  return { itens, repetidos, lidos: lido.cards.length, avisosDoTexto: lido.warnings.slice(0, 20) };
}
function eacPlanoCartoes(n, plano) {
  const resumo = Object.assign({ cartoes: n.itens.length, repetidos: n.repetidos, comAlerta: n.itens.filter((x) => x.avisos.length).length }, plano.resumo);
  if (!n.lidos) return { recusa: t("eac_sem_cartoes"), resumo };
  if (!n.itens.length) return { recusa: t("eac_cartoes_repetidos", { n: n.repetidos }), resumo };
  return { resumo, detalhes: { avisos: n.avisosDoTexto },
           planos: [{ titulo: t(n.itens.length === 1 ? "est_tit_novo1" : "est_tit_novos", { n: n.itens.length }), onde: plano.onde, itens: n.itens, dados: plano.dados }] };
}
/* o mesmo aceite e o mesmo desfazer para os dois: muda só por onde o texto entra */
const EAC_CARTAO_NOVO = {
  conferir: (p, it) => {
    const tem = estFrentes(cqTexto(p.dados.chave));
    return estBlocos(it.depois).some((b) => tem.has(gerFrenteChave(b.card.raw || b.card.front))) ? "repetida" : "";
  },
  desfazer: (p) => {
    const v = estTextosVoltar(p.recibo.textos);
    return v.ok ? v : estBlocosTirar(p.dados.chave, p.recibo.blocos);
  },
};
eacComando("cartoes.anexar", {
  titulo: "Propor cartões na bancada",
  descricao: "Propõe cartões novos (formato Frente :: Verso, o mesmo da bancada) para o fim da bancada, sem tocar no que já está lá.",
  altera: true, tipo: "cartao_novo",
  esquema: { type: "object", required: ["texto"], properties: {
    texto: { type: "string", maxLength: EAC_TEXTO_MAX, description: "cartões no formato da bancada (ver README)" } } },
  simular: ({ texto }) => eacPlanoCartoes(eacCartoesNovos(texto, CQ_BANCADA, [], []),
    { onde: t("cq_bancada_disc"), dados: { chave: CQ_BANCADA }, resumo: { naBancadaAntes: eacContarCartoes(cqTexto(CQ_BANCADA)).cartoes } }),
  conferir: EAC_CARTAO_NOVO.conferir,
  aplicar: (p, itens) => {
    const antes = estTextosAntes([CQ_BANCADA]), blocos = itens.map((x) => x.depois);
    bancadaAnexar(blocos.join("\n"));
    return { textos: estTextosRecibo(antes), blocos };
  },
  desfazer: EAC_CARTAO_NOVO.desfazer,
});

eacComando("material.anexarCartoes", {
  titulo: "Propor cartões num tópico",
  descricao: "Propõe cartões novos para o material de um tópico (os cartões guardados junto do resumo). As etiquetas de disciplina, tópico e concurso entram sozinhas.",
  altera: true, tipo: "cartao_novo",
  esquema: { type: "object", required: ["disciplina", "topico", "texto"], properties: {
    disciplina: { type: "string" }, topico: { type: "string" },
    texto: { type: "string", maxLength: EAC_TEXTO_MAX, description: "cartões no formato da bancada" } } },
  simular: ({ disciplina, topico, texto }) => {
    const T = eacTopico(disciplina, topico);
    /* a última etiqueta diz de onde o cartão nasceu (resumo ou questão): aqui ninguém sabe, então ela não entra */
    const tags = matEtiquetasTopico(T.disciplina, T.topico, matConcursoDoTopico(T.disciplina, T.topico, concursoAtual().nome), "").filter((x) => x !== "de_resumo");
    return eacPlanoCartoes(eacCartoesNovos(texto, T.chave, tags, T.conhecido ? [] : [{ c: "fora_edital" }]),
      { onde: T.onde, dados: { chave: T.chave, disciplina: T.disciplina, topico: T.topico }, resumo: { topico: T.chave, cartoesAntes: matContarCartoes(T.chave), topicoNovo: !matObter(T.chave) } });
  },
  conferir: EAC_CARTAO_NOVO.conferir,
  aplicar: (p, itens) => {
    const antes = estTextosAntes([p.dados.chave]), blocos = itens.map((x) => x.depois), velho = cqTexto(p.dados.chave).replace(/\s+$/, "");
    cqGravar(p.dados.chave, (velho ? velho + "\n\n" : "") + blocos.join("\n"), { disciplina: p.dados.disciplina, topico: p.dados.topico });
    return { textos: estTextosRecibo(antes), blocos };
  },
  desfazer: EAC_CARTAO_NOVO.desfazer,
});

/* ---- cartões que já existem ---- */
/* o cartão da proposta, do jeito que as funções do gerenciador esperam */
function eacNotaDoItem(it) { return { chave: it.chave, disciplina: it.disciplina, topico: it.topico, card: { raw: it.raw, line: it.line, front: it.front } }; }
/* continua lá, igual ao que a pessoa está vendo? */
function eacAindaIgual(x, bloco) { return estBlocoGuardado(eacNotaDoItem(x)) === bloco; }
function eacDadosDaNota(n) { return { chave: n.chave, disciplina: n.disciplina, topico: n.topico, raw: String(n.card.raw || ""), line: n.card.line, front: n.card.front }; }
function eacNotaPorId(mapa, id) {
  const n = mapa.get(id);
  if (!n) throw new Error("cartão não encontrado: " + id + " (o id muda quando o cartão muda; leia cartoes.listar de novo)");
  return n;
}

eacComando("cartoes.editar", {
  titulo: "Propor correções em cartões",
  descricao: "Propõe um texto novo para cartões que já existem (ids de cartoes.listar). As etiquetas do original ficam se o texto novo não trouxer outras.",
  altera: true, tipo: "cartao_alterado",
  esquema: { type: "object", required: ["edicoes"], properties: {
    edicoes: { type: "array", maxItems: EAC_ITENS_MAX, items: { type: "object", required: ["id", "texto"], properties: {
      id: { type: "string" }, texto: { type: "string", maxLength: 20000, description: "o cartão inteiro: frente, verso e as linhas '+'" } } } } } },
  simular: ({ edicoes }) => {
    const mapa = estNotasPorId(), porTopico = new Map(), sabe = rvcSabe(), cx = cnfContexto("");
    let iguais = 0, alertas = 0;
    edicoes.forEach((e, i) => {
      const n = eacNotaPorId(mapa, e.id);
      const antes = estBlocoGuardado(n);
      let novos = estBlocos(e.texto);
      if (!novos.length) throw new Error("edicoes[" + i + "]: " + t("eac_sem_cartoes"));
      const tagsDe = (c) => (c.tags || []).map(String), dobro = (c) => new Set(tagsDe(c)).size < tagsDe(c).length;
      const escreve = (limpa) => novos.map((b) => estBlocoComTags(b.card, !tagsDe(b.card).length ? tagsDe(n.card) : limpa && dobro(b.card) ? tagsDe(b.card) : [])).join("\n");
      let depois = escreve(false);
      if (antes === null || depois === antes || depois === estBlocoDoCard(n.card)) { iguais++; return; }
      /* (19.329.0) versões antigas gravaram as etiquetas em dobro, e o leitor toma o campo comprido por texto: reescrito, fica uma de cada */
      if (novos.some((b) => dobro(b.card))) { depois = escreve(true); novos = estBlocos(depois); }
      const avisos = [].concat(...novos.map((b) => (b.card.issues || []).map((x) => ({ c: "leitor", x: String(x) }))));
      const p = coberturaConteudo(antes, depois).pct;
      if (p < 60) avisos.push({ c: "perde", p: 100 - p });
      if (avisos.length) alertas++;
      const L = porTopico.get(n.chave) || porTopico.set(n.chave, { onde: estOnde(n), itens: [] }).get(n.chave);
      if (L.itens.some((x) => x.k === n.id)) throw new Error("edicoes[" + i + "]: o mesmo cartão duas vezes");
      const it = Object.assign(eacDadosDaNota(n), { k: n.id, forma: "cartao", antes, depois, avisos }), rv = rvcRazao(n, novos.map((b) => b.card), sabe, cx);
      if (rv) it.rv = rv;     /* (19.329.0) o que havia de errado no cartão: a pessoa vê por que ele foi mexido */
      L.itens.push(it);
    });
    const resumo = { cartoes: edicoes.length - iguais, semMudanca: iguais, comAlerta: alertas, topicos: porTopico.size };
    if (!porTopico.size) return { recusa: t("eac_nada_muda"), resumo };
    return { resumo, planos: [...porTopico.values()].map((L) => ({ titulo: t(L.itens.length === 1 ? "est_tit_edita1" : "est_tit_edita", { n: L.itens.length }), onde: L.onde, itens: L.itens })) };
  },
  conferir: (p, it) => (eacAindaIgual(it, it.antes) ? "" : "mudou"),
  aplicar: (p, itens) => {
    const antes = estTextosAntes(itens.map((x) => x.chave));
    cqVersaoBancada("antes de aceitar a esteira", itens.map((x) => x.chave));
    const foram = itens.filter((it) => {
      const novo = ceSubstituir(cqTexto(it.chave), { raw: it.raw, line: it.line }, it.depois);
      if (novo !== null) cqGravar(it.chave, novo, { disciplina: it.disciplina, topico: it.topico });
      return novo !== null;
    });
    /* (19.329.0) a marca "errado" segura o cartão fora da agenda: corrigido, ela sai */
    return { textos: estTextosRecibo(antes), marcas: rvcAceitos(foram) };
  },
  desfazer: (p) => {
    const v = estTextosVoltar(p.recibo.textos);
    if (v.ok) rvcDesfez(p.recibo.marcas);
    return v;
  },
  /* recusou a correção: conta uma vez; depois de duas, o app para de oferecer este cartão */
  aoRecusar: (p, itens) => rvcTentou(rvcNotas(itens)),
  aoVoltar: (p, itens) => rvcTentou(rvcNotas(itens), true),
});

eacComando("cartoes.mover", {
  titulo: "Propor mudar cartões de tópico",
  descricao: "Propõe mudar cartões (ids de cartoes.listar) para o material de outro tópico. O cartão vai inteiro, com título e saiba mais.",
  altera: true, tipo: "lugar",
  esquema: { type: "object", required: ["ids", "disciplina", "topico"], properties: {
    ids: { type: "array", maxItems: EAC_ITENS_MAX, items: { type: "string" } },
    disciplina: { type: "string", description: "o destino" }, topico: { type: "string", description: "o destino" } } },
  simular: ({ ids, disciplina, topico }) => {
    const T = eacTopico(disciplina, topico), mapa = estNotasPorId();
    const notas = [...new Set(ids)].map((id) => eacNotaPorId(mapa, id));
    const pv = gerPrevisaoMover(notas, T.chave);
    const itens = pv.validos.filter((n) => !gerPrevisaoMover([n], T.chave).repetidos).map((n) => Object.assign(eacDadosDaNota(n), {
      k: n.id, forma: "lugar", antes: estOnde(n), depois: T.onde, bloco: estBlocoGuardado(n), avisos: T.conhecido ? [] : [{ c: "fora_edital" }] }));
    const resumo = { cartoes: itens.length, jaNoDestino: pv.jaNoDestino, repetidosNoDestino: pv.repetidos, destino: T.chave };
    if (!itens.length) return { recusa: t("eac_nada_a_mover"), resumo };
    return { resumo, planos: [{ titulo: t(itens.length === 1 ? "est_tit_move1" : "est_tit_move", { n: itens.length }), onde: "→ " + T.onde, itens, dados: { chave: T.chave, disciplina: T.disciplina, topico: T.topico } }] };
  },
  conferir: (p, it) => (!eacAindaIgual(it, it.bloco) ? "mudou" : gerPrevisaoMover([eacNotaDoItem(it)], p.dados.chave).repetidos ? "repetida" : ""),
  aplicar: (p, itens) => {
    const antes = estTextosAntes([p.dados.chave].concat(itens.map((x) => x.chave)));
    const nomes = {};
    itens.forEach((x) => { nomes[x.chave] = x; });
    gerMover(itens.map(eacNotaDoItem), p.dados.chave, matConcursoDoTopico(p.dados.disciplina, p.dados.topico, ""), { disciplina: p.dados.disciplina, topico: p.dados.topico });
    return { textos: estTextosRecibo(antes, nomes) };
  },
  desfazer: (p) => estTextosVoltar(p.recibo.textos),
});

function eacAssinaturaRepetido(it) { return cqAssinatura(it.lista.map((x) => ({ card: parseText(String(x.bloco || ""), []).cards[0] || {} })), it.lista.map((x, i) => i)); }
eacComando("cartoes.juntarRepetidos", {
  titulo: "Propor juntar cartões repetidos",
  descricao: "Procura cartões repetidos no material e na bancada e propõe ficar com o mais completo, levando para ele o que só os outros têm. Os que saem vão para a lixeira.",
  altera: true, tipo: "repetido",
  esquema: { type: "object", properties: {
    disciplina: { type: "string", description: "só os grupos com cartão desta disciplina" },
    limite: { type: "integer", minimum: 1, maximum: EAC_ITENS_MAX, description: "quantos grupos, no máximo (padrão 50)" } } },
  simular: ({ disciplina, limite }) => {
    const notas = estNotas(), ign = cqIgnorados(), d = disciplina ? matChaveNormal(disciplina) : "";
    const grupos = cqRelatorio(notas).grupos.filter((g) => !ign.has(cqAssinatura(notas, g.itens)) && (!d || g.itens.some((i) => matChaveNormal(notas[i].disciplina) === d)));
    const por = new Map();
    let saem = 0, n = 0;
    grupos.slice(0, limite || 50).forEach((g) => {
      const fica = notas[g.melhor], outros = g.itens.filter((i) => i !== g.melhor), novas = [];
      outros.forEach((i) => cqAcrescimos(fica.card, notas[i].card).forEach((l) => { if (novas.indexOf(l) < 0) novas.push(l); }));
      const lista = [g.melhor].concat(outros).map((i) => Object.assign(eacDadosDaNota(notas[i]), { id: notas[i].id, onde: estOnde(notas[i]), bloco: estBlocoGuardado(notas[i]) }));
      if (lista.some((x) => x.bloco === null)) return;
      saem += outros.length; n++;
      const L = por.get(fica.disciplina) || por.set(fica.disciplina, []).get(fica.disciplina);
      const avisos = [];
      if (outros.some((i) => !cqMesmaResposta(fica.card, notas[i].card))) avisos.push({ c: "resposta" });
      if (lista.some((x) => x.chave !== fica.chave && !cqEhBancada(x.chave))) avisos.push({ c: "outro_topico" });
      L.push({ k: fica.id, forma: "repetido", onde: estOnde(fica), lista, depois: cqInserirSaibaMais(lista[0].bloco, { raw: fica.card.raw }, novas) || lista[0].bloco, avisos });
    });
    const resumo = { grupos: n, cartoesQueSaem: saem, encontrados: grupos.length };
    if (!por.size) return { recusa: t("eac_sem_repetidos"), resumo };
    return { resumo, planos: [...por.entries()].map(([nome, itens]) => ({ titulo: t(itens.length === 1 ? "est_tit_junta1" : "est_tit_junta", { n: itens.length }), onde: nome, itens })) };
  },
  conferir: (p, it) => (it.lista.every((x) => eacAindaIgual(x, x.bloco)) ? "" : "mudou"),
  aplicar: async (p, itens) => {
    const notas = estNotas(), pos = new Map(), nomes = {};
    notas.forEach((n, i) => pos.set(n.id, i));
    itens.forEach((it) => it.lista.forEach((x) => { nomes[x.chave] = x; }));
    const antes = estTextosAntes(Object.keys(nomes));
    const grupos = itens.map((it) => ({ melhor: pos.get(it.lista[0].id), itens: it.lista.map((x) => pos.get(x.id)) }));
    if (grupos.some((g) => g.itens.some((i) => i === undefined))) throw new Error(t("est_imp_mudou"));
    await cqResolverLote(notas, grupos, { mesclar: true });
    return { textos: estTextosRecibo(antes, nomes), lixIds: (cqRecibo() || {}).lixIds || [] };
  },
  desfazer: (p) => {
    const v = estTextosVoltar(p.recibo.textos);
    if (v.ok) lixRemoverIds(p.recibo.lixIds);
    return v;
  },
  /* (19.318.0) "manter separados": o grupo entra na mesma lista do "não é repetido" da tela dos repetidos, e não volta a ser
     sugerido; voltar atrás na recusa tira de lá */
  aoRecusar: (p, itens) => itens.forEach((it) => cqIgnorar(eacAssinaturaRepetido(it))),
  aoVoltar: (p, itens) => itens.forEach((it) => cqDeixarDeIgnorar(eacAssinaturaRepetido(it))),
});

/* ---- resumo ---- */
/* o texto que o resumo passa a ter; com ramos, o que veio entra no fim da parte certa (a regra é a da tela do resumo) */
function eacResumoNovo(d, atual) {
  const ramos = riaRamosDoTopico(d.disciplina, d.topico, []) || [];
  const r = riaLerResposta(d.texto, ramos, "");
  if (r.vazio || r.ehPedido || r.ehRamos) return "";
  if (d.modo === "substituir" || !atual.trim()) return d.texto;
  return riaAplicarTexto(atual, r, "acrescentar", ramos).trim();
}
eacComando("resumo.escrever", {
  titulo: "Propor o resumo de um tópico",
  descricao: "Propõe o resumo de um tópico. modo 'acrescentar' (padrão) põe no fim, na parte certa quando o tópico tem ramos; 'substituir' troca o resumo inteiro.",
  altera: true, tipo: "resumo",
  esquema: { type: "object", required: ["disciplina", "topico", "texto"], properties: {
    disciplina: { type: "string" }, topico: { type: "string" }, modo: { type: "string", enum: ["acrescentar", "substituir"] },
    texto: { type: "string", maxLength: EAC_TEXTO_MAX } } },
  simular: ({ disciplina, topico, texto, modo }) => {
    const T = eacTopico(disciplina, topico), antes = String((matObter(T.chave) || {}).texto || "").trim();
    const dados = { chave: T.chave, disciplina: T.disciplina, topico: T.topico };
    const depois = eacResumoNovo(Object.assign({ modo: modo || "acrescentar", texto: String(texto).trim() }, dados), antes);
    const avisos = T.conhecido ? [] : [{ c: "fora_edital" }];
    const resumo = { topico: T.chave, caracteresAntes: antes.length, caracteresDepois: depois.length, modo: modo || "acrescentar" };
    if (!depois || depois === antes) return { recusa: t("eac_nada_muda"), resumo };
    if (antes && modo === "substituir") {
      const p = coberturaConteudo(antes, depois).pct, ma = riaContarMarcas(antes).marcas, md = riaContarMarcas(depois).marcas;
      if (p < COBERTURA_MIN) avisos.push({ c: "perde", p: 100 - p });
      if (md < ma) avisos.push({ c: "marcas", n: ma - md });
    }
    return { resumo, planos: [{ titulo: t(!antes ? "est_tit_res_novo" : modo === "substituir" ? "est_tit_res_troca" : "est_tit_res_mais"), onde: T.onde, dados,
             itens: [{ k: "r", forma: "texto", antes, depois, avisos }] }] };
  },
  conferir: (p, it) => {
    if (matEditorAberto(p.dados.chave)) return "aberto";
    return String((matObter(p.dados.chave) || {}).texto || "").trim() === it.antes ? "" : "mudou";
  },
  aplicar: (p, itens) => {
    const d = p.dados;
    matGravar(d.chave, itens[0].depois, { disciplina: d.disciplina, topico: d.topico });
    return { antes: itens[0].antes, depois: String((matObter(d.chave) || {}).texto || "") };
  },
  desfazer: (p) => {
    const d = p.dados;
    if (matEditorAberto(d.chave)) return { ok: false, motivo: "aberto" };
    if (String((matObter(d.chave) || {}).texto || "") !== p.recibo.depois) return { ok: false, motivo: "mudou" };
    matGravar(d.chave, p.recibo.antes, { disciplina: d.disciplina, topico: d.topico });
    return { ok: true };
  },
});

/* ---- questões ---- */
eacComando("questoes.adicionar", {
  titulo: "Propor questões",
  descricao: "Lê questões no formato do app (\"? CE :: banca :: enunciado\" / \"= C :: comentário\", ou ME com A) B) C)) e propõe para o banco, ligadas ao tópico. Repetidas não entram.",
  altera: true, tipo: "questao",
  esquema: { type: "object", required: ["disciplina", "topico", "texto"], properties: {
    disciplina: { type: "string" }, topico: { type: "string" },
    concurso: { type: "string", description: "padrão: o concurso do edital aberto" },
    texto: { type: "string", maxLength: EAC_TEXTO_MAX, description: "questões no formato canônico de questoes.js" } } },
  simular: ({ disciplina, topico, concurso, texto }) => {
    const T = eacTopico(disciplina, topico);
    const ctx = { disciplina: T.disciplina, topico: T.topico, chave: T.chave, concurso: concurso || concursoAtual().nome, ramos: riaRamosDoTopico(T.disciplina, T.topico, []) || [] };
    const lido = qsLerResposta(texto, ctx), achados = lido.achados || [], itens = [];
    let repetidas = 0;
    achados.forEach((q, i) => {
      const s = qsSemelhante(q);
      if ((s && s.como === "igual") || itens.some((x) => qsIgual(x.dado, q))) { repetidas++; return; }
      const it = { k: "q" + i, forma: "questao", dado: q, depois: q.enunciado, avisos: T.conhecido ? [] : [{ c: "fora_edital" }] };
      if (s) {
        const v = s.existente;
        it.parecida = { score: s.score, tipo: v.tipo, banca: v.banca, enunciado: v.enunciado, opcoes: v.opcoes, gabarito: v.gabarito, comentario: v.comentario };
        it.avisos.push({ c: "q_parecida" });
      }
      itens.push(it);
    });
    const resumo = { topico: T.chave, lidas: achados.length, repetidas, novas: itens.length, ignoradas: (lido.ignoradas || []).length };
    if (!achados.length) return { recusa: t("eac_sem_questoes"), resumo };
    if (!itens.length) return { recusa: t("eac_qs_todas_repetidas", { n: repetidas }), resumo };
    return { resumo, detalhes: { ignoradas: (lido.ignoradas || []).slice(0, 20) },
             planos: [{ titulo: t(itens.length === 1 ? "est_tit_q1" : "est_tit_q", { n: itens.length }), onde: T.onde, itens }] };
  },
  conferir: (p, it) => (qsTodas().some((v) => qsIgual(v, it.dado)) ? "repetida" : ""),
  aplicar: (p, itens) => ({ ids: qsAplicar(itens.map((x) => Object.assign({}, x.dado))).ids }),
  desfazer: (p) => {
    if (qsTodas().some((q) => p.recibo.ids.indexOf(q.id) >= 0 && (q.tentativas || []).length)) return { ok: false, motivo: "respondida" };
    qsDesfazer({ ids: p.recibo.ids });
    return { ok: true };
  },
});

/* ---- leis ---- */
/* (19.298.0) a proposta liga a Constituição Federal a um tópico que pede só a do estado? (as feitas antes da correção ainda
 * podem estar no painel) */
function eacPedeEstadual(l, onde) {
  const k = leiRotuloChave(l.nome), nome = String(onde || "").split(" › ").pop();
  if (k.especie !== "constituicao" || k.local || leiConstLocalDaLei(l)) return false;
  return ledConstLocais(nome).length > 0 && !ledMencoes(nome).some((m) => leiRotuloChave(m).especie === "constituicao");
}
eacComando("leis.ligar", {
  titulo: "Propor ligar leis aos tópicos",
  descricao: "Propõe ligar leis da biblioteca aos tópicos. Com lei, disciplina e topico: aquela ligação. Sem eles: todas as leis que o edital cita em tópicos a que ainda não estão ligadas.",
  altera: true, tipo: "lei",
  esquema: { type: "object", properties: {
    lei: { type: "string", description: "id (de leis.listar)" }, disciplina: { type: "string" }, topico: { type: "string" },
    edital: { type: "string", description: "sem lei: só este edital (padrão: todos)" } } },
  simular: async ({ lei, disciplina, topico, edital }) => {
    const alvos = new Map();   /* id da lei → tópicos */
    const junta = (id, T) => { const L = alvos.get(id) || alvos.set(id, []).get(id); if (!L.some((x) => matChaveNormal(x.chave) === matChaveNormal(T.chave))) L.push(T); };
    if (lei || disciplina || topico) {
      if (!lei || !disciplina || !topico) throw new Error("para uma ligação só, informe lei, disciplina e topico");
      if (!leiDe(lei)) throw new Error("lei não encontrada: " + lei);
      const T = eacTopico(disciplina, topico);
      if (!leisDoTopico(T.chave).some((l) => l.id === lei)) junta(lei, T);
    } else {
      const eds = edital ? [eacEditalObrigatorio(edital)] : typeof editais !== "undefined" && Array.isArray(editais) ? editais : [];
      for (const e of eds) {
        ((ledModelo(e.id) || {}).semLigacao || []).forEach((x) => x.topicos.forEach((T) => junta(x.id, { chave: T.chave, onde: T.disciplina + " › " + T.nome, conhecido: true })));
        await new Promise((r) => setTimeout(r, 0));     /* a tela respira entre um edital e outro */
      }
    }
    const planos = [...alvos.entries()].map(([id, L]) => ({ titulo: t(L.length === 1 ? "est_tit_lei1" : "est_tit_lei", { l: leiDe(id).nome || id, n: L.length }), onde: L.length === 1 ? L[0].onde : "",
      dados: { lei: id }, itens: L.map((T) => {
        const ja = leisDoTopico(T.chave).map((l) => l.nome || l.id);
        return { k: T.chave, forma: "lei", onde: T.onde, antes: ja.join("\n"), depois: ja.concat([leiDe(id).nome || id]).join("\n"), avisos: T.conhecido ? [] : [{ c: "fora_edital" }] };
      }) }));
    const resumo = { leis: planos.length, vinculos: planos.reduce((s, p) => s + p.itens.length, 0) };
    if (!planos.length) return { recusa: t("eac_nada_a_ligar"), resumo };
    return { resumo, planos };
  },
  conferir: (p, it) => (!leiDe(p.dados.lei) ? "sem_lei" : leisDoTopico(it.k).some((l) => l.id === p.dados.lei) ? "repetida" : eacPedeEstadual(leiDe(p.dados.lei), it.onde) ? "estadual" : ""),
  aplicar: (p, itens) => { itens.forEach((it) => leiLigar(p.dados.lei, it.k)); return { chaves: itens.map((x) => x.k) }; },
  desfazer: (p) => { p.recibo.chaves.forEach((ch) => leiDesligar(p.dados.lei, ch)); return { ok: true }; },
});

/* ---------------------------------------------------------------------
 * A API PÚBLICA
 * ------------------------------------------------------------------- */
function eacAutorPublico(opc) { return { tipo: "agente", nome: opc && typeof opc.agente === "string" ? opc.agente : "" }; }
const EAC_API = Object.freeze({
  formato: EAC_FORMATO,
  versao: VERSAO,
  comandos: () => eacLista(),
  descrever: (nome) => eacLista().find((c) => c.nome === nome) || null,
  /* (19.313.0) quem entra pela porta pública é AGENTE, diga o que disser em opc.autor; o nome é o que ele declara */
  simular: (nome, args, opc) => eacExecutar(nome, args, Object.assign({}, opc, { simular: true, autor: eacAutorPublico(opc), conversa: "", conector: null })),
  executar: (nome, args, opc) => eacExecutar(nome, args, Object.assign({}, opc, { autor: eacAutorPublico(opc), conversa: "", pedido: "", conector: null })),
  permissoes: (agente) => agResumo(agente),
});
if (typeof window !== "undefined") window.eac = EAC_API;
