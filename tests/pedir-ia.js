/* =====================================================================
 * PEDIR À IA — peça, confira, aceite (19.296.0)
 *
 * O QUE PRECISA SER VERDADE:
 *  1. O tópico sugerido é o que mais vale entre os que não têm o que se quer pedir; a busca acha os outros.
 *  2. O pedido leva o tópico, a fonte escolhida, o que já existe (para não repetir) e a linha que identifica o tópico.
 *  3. A resposta inteira vira propostas na esteira, com as etiquetas, e NADA muda no material antes do aceite.
 *  4. A resposta de outro tópico vai para o tópico dela. A linha TOPICO nunca entra no resumo.
 *  5. Defeito sempre explica: vazio, o pedido no lugar da resposta, texto sem nada, cortada, repetida.
 *  6. Sem material (memória da IA): alerta em todos, sem desmarcar, e fora do "aceitar tudo sem alerta".
 *  7. O pedido copiado é lembrado ao voltar; sem área de transferência, a caixa de colar aparece.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

const EDITAL = [
  "# Concurso Teste | prova: 2027-03-14 | horas: 20",
  "@ Direito Tributário :: 10q", "+ Princípios da Lei 5.172/1966 :: 5", "+ Impostos da União :: 3",
  "@ Português :: 5q", "+ Crase :: 2", "+ Pontuação :: 2",
].join("\n");
const CR = { disciplina: "Português", topico: "Crase" }, K = "português›crase", KP = "português›pontuação";
const FIXO = "Pode haver crase antes de verbo no infinitivo? :: Não, porque o verbo não aceita artigo.";
const CART = ["[CARTOES]", "## Ramo — Casos proibidos", "Há crase antes de palavra masculina? :: Não. A palavra masculina não aceita o artigo feminino, e sem ele não há o que fundir com a preposição.", "+ Saiba mais — “à moda de” subentendido é exceção: bife à milanesa.",
  "Há crase antes de pronome pessoal? :: Não. O pronome pessoal reto ou oblíquo não aceita artigo, logo o a que o antecede é só preposição, sem fusão nem acento.", "+ Exceção — senhora e senhorita aceitam.", "[/CARTOES]"].join("\n");
const QUEST = ["[QUESTOES]", "[QUESTAO]", "TIPO: CE", "RAMO: Casos proibidos", "ENUNCIADO: A crase é obrigatória antes de verbo no infinitivo.", "GABARITO: E", "COMENTARIO: O verbo não aceita artigo.", "[/QUESTAO]", "[/QUESTOES]"].join("\n");
const RESU = ["[RESUMO]", "# Resumo geral", "Crase é a fusão da preposição a com o artigo a.", "## Ramo — Casos proibidos", "Antes de palavra masculina não há crase.", "[/RESUMO]"].join("\n");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const preparar = async () => {
    const r = rodar({ lojaInicial: { eac_editais: JSON.stringify([{ id: "ed1", nome: "Concurso Teste", texto: EDITAL, progresso: {} }]), eac_edital_atual: "ed1" } });
    const { api } = r;
    const antes = { copias: [], ler: async () => antes.copias, gravar: async (l) => { antes.copias = l; } };
    api.bkAntesLojaDefinir(antes);
    const fila = { lista: [], ler: async () => JSON.parse(JSON.stringify(fila.lista)), gravar: async (l) => { fila.lista = JSON.parse(JSON.stringify(l)); } };
    api.estLojaDefinir(fila);
    api.matIniciar(); api.edIniciar(); api.hubIniciar(); api.piaIniciar();
    api.cqGravar(K, FIXO, CR);
    const el = (x) => r.doc.getElementById(x);
    const foto = () => JSON.stringify([api.cqTexto(K), api.cqTexto(KP), (api.matObter(K) || {}).texto || "", api.qsTodas().length]);
    const escolhe = (tp) => { const T = api.piaEstado().topicos.find((x) => x.topico === tp); api.piaEscolher(T); api.piaPintar(); return T; };
    const msg = () => (el("piaMsg").children || []).map((x) => x.textContent).join(" ");
    return Object.assign(r, { el, foto, escolhe, msg, fila });
  };
  const R = (tp, corpo) => "TOPICO: Português › " + tp + "\n" + corpo;

  /* 1. o tópico que mais precisa */
  {
    const { api } = await preparar();
    const L = api.piaTopicos("ed1");
    const o = (p) => api.piaOrdenar(L, p).map((x) => x.topico);
    const c = o({ cartoes: true });
    ok(L.length === 4 && /^Princípios/.test(c[0]) && c[1] === "Impostos da União", "1 a ordem não segue o peso: " + c);
    ok(c[3] === "Crase", "1 o que já tem cartão não foi para o fim: " + c);
    ok(o({ resumo: true })[3] !== undefined && L.every((x) => typeof x.prioridade === "number" && x.prioridade > 0), "1 sem prioridade: " + JSON.stringify(L.map((x) => x.prioridade)));
  }

  /* 2. o pedido */
  {
    const { api, janela, escolhe, el } = await preparar();
    await api.piaAbrir();
    ok(/^Princípios/.test(api.piaEstado().T.topico), "2 não abriu no tópico que mais precisa");
    escolhe("Crase");
    const txt = await api.piaCopiar();
    ok(janela.__area === txt && /Tópico: Crase/.test(txt) && /\[CARTOES\]/.test(txt) && !/\[QUESTAO\]/.test(txt) && !/BLOCO DO RESUMO/.test(txt), "2 o pedido não tem só o que foi escolhido");
    ok(/TOPICO: Português › Crase/.test(txt) && txt.indexOf("Pode haver crase antes de verbo no infinitivo?") > 0, "2 falta o endereço do tópico ou o que já existe");
    ok(/material que estou enviando junto/.test(txt), "2 sem resumo, a fonte natural é o material enviado");
    ok(api.piaLer(txt, null).estado === "pedido", "2 o próprio pedido não é reconhecido como pedido");
    api.piaEstado().fonte = "saber";
    ok(/não há material/.test(await api.piaCopiar()), "2 a fonte 'o que a IA já sabe' não mudou o pedido");
    api.matGravar(K, "Resumo de crase. ".repeat(30), CR);
    api.piaTrocarEdital("ed1"); escolhe("Crase");
    ok(api.piaEstado().fonte === "resumo", "2 com resumo, a fonte natural devia ser ele");
    ok(/SOMENTE o que ele afirma/.test(await api.piaCopiar()) && /Resumo de crase/.test(janela.__area), "2 o resumo não foi no pedido");
    /* não deixa ficar sem nada escolhido */
    el("btnPiaC_cartoes") && el("btnPiaC_cartoes").onclick();
    ok(api.piaEstado().partes.cartoes === true, "2 aceitou ficar sem nada escolhido");
  }

  /* 3. a resposta inteira */
  {
    const { api, foto, escolhe, janela } = await preparar();
    await api.piaAbrir(); escolhe("Crase");
    const f = foto();
    await api.piaCopiar();
    janela.__area = "Claro! Aqui está:\n" + R("Crase", ["[RAMOS]\n- Casos proibidos\n[/RAMOS]", RESU, QUEST, CART].join("\n\n"));
    const r = await api.piaColar();
    ok(r && r.estado === "ok" && !r.cortada && !r.trocou, "3 leitura: " + JSON.stringify(r && [r.estado, r.cortada, r.trocou]));
    const P = api.estPendentes();
    ok(P.length === 3 && P.map((x) => x.tipo).sort().join() === "cartao_novo,questao,resumo", "3 propostas: " + P.map((x) => x.tipo));
    ok(foto() === f, "3 mudou o material antes do aceite");
    const c = P.find((x) => x.tipo === "cartao_novo");
    ok(c && c.itens.length === 2 && /disc_Português|top_Crase/.test(c.itens[0].depois) && /\+ Exceção/.test(c.itens[1].depois) && c.itens.every((x) => x.marcado && !x.avisos.length), "3 cartões: " + JSON.stringify(c && c.itens.map((x) => [x.depois, x.avisos])));
    ok(c && /Pedido à IA: Crase/.test(c.trabalho) && /material enviado/.test(c.fonte), "3 a proposta não diz de onde veio");
    const s = P.find((x) => x.tipo === "resumo");
    ok(s && /fusão da preposição/.test(s.itens[0].depois) && /Casos proibidos/.test(s.itens[0].depois) && !/TOPICO|\[RESUMO\]/.test(s.itens[0].depois), "3 resumo: " + (s && s.itens[0].depois));
    const a = await api.estAceitar(P.map((x) => x.id));
    ok(a.itens === 4 && api.qsTodas().length === 1 && /palavra masculina/.test(api.cqTexto(K)) && api.cqTexto(K).indexOf(FIXO.slice(0, 30)) >= 0, "3 aceitar: " + JSON.stringify(a));
    for (const id of a.ids.slice().reverse()) await api.estDesfazer(id);
    ok(foto() === f, "3 desfazer não voltou ao que era");
    ok(api.loja.getItem("eac_pedir_ia") === null, "3 o pedido atendido continuou lembrado");
  }

  /* 4. a resposta de outro tópico */
  {
    const { api, escolhe, msg } = await preparar();
    await api.piaAbrir(); escolhe("Crase");
    const r = await api.piaReceber(R("Pontuação", "[CARTOES]\nA vírgula separa o sujeito do predicado? :: Não separa na ordem direta.\n[/CARTOES]"));
    ok(r.trocou && api.estPendentes()[0].dados.chave === KP, "4 foi para o tópico errado: " + api.estPendentes().map((x) => x.onde));
    ok(/Pontuação/.test(msg()) && /outro tópico/.test(msg()), "4 não avisou a troca: " + msg());
    const r2 = api.piaLer("TOPICO: Física › Óptica\n" + CART, api.piaContexto(escolhe("Crase"), "ed1"));
    ok(r2.estado === "ok" && !r2.trocou && r2.ctx.chave === K, "4 tópico desconhecido devia ficar no da tela");
  }

  /* 5. defeitos */
  {
    const { api, escolhe, janela, msg } = await preparar();
    await api.piaAbrir(); escolhe("Crase");
    await api.piaCopiar(); await api.piaColar();
    ok(/Isto é o pedido/.test(msg()) && !api.estPendentes().length, "5 o pedido colado: " + msg());
    janela.__area = ""; await api.piaColar();
    ok(/Não há nada copiado/.test(msg()), "5 vazio: " + msg());
    await api.piaReceber("Desculpe, não recebi o material.");
    ok(/Não achei/.test(msg()) && api.piaEstado().colando, "5 sem nada: " + msg());
    /* cortada: o último item chega desmarcado, com alerta, e a continuação fica a um toque */
    await api.piaReceber(R("Crase", CART.replace("\n[/CARTOES]", "\nHá crase antes de 'casa'? :: Depen")));
    let p = api.estPendentes()[0];
    ok(p && p.itens.length === 3 && !p.itens[2].marcado && p.itens[2].avisos.some((a) => a.c === "cortado") && p.itens[0].marcado && !p.itens[0].avisos.length, "5 cortada: " + JSON.stringify(p && p.itens.map((x) => [x.marcado, x.avisos])));
    ok(/parou no meio/.test(msg()) && api.piaEstado().continua && /TOPICO: Português › Crase/.test(api.piaEstado().continua), "5 cortada sem continuação: " + msg());
    ok(api.piaLer(api.piaEstado().continua, null).estado === "pedido", "5 a continuação colada de volta não é reconhecida como pedido");
    /* a IA avisou o que faltou */
    await api.piaReceber(R("Crase", CART.replace("palavra masculina?", "numeral cardinal?").replace("pronome pessoal?", "artigo indefinido?") + "\nFALTA: cartões dos casos facultativos"));
    ok(/casos facultativos/.test(api.piaEstado().continua) && /faltou uma parte/.test(msg()), "5 FALTA: " + msg());
    const cheia = api.piaLer(R("Crase", CART + "\nFALTA: nada"), api.piaContexto(escolhe("Crase"), "ed1"));
    ok(cheia.falta.length === 0, "5 'FALTA: nada' virou falta");
    /* tudo repetido */
    await api.piaReceber(R("Crase", "[CARTOES]\n" + FIXO + "\n[/CARTOES]"));
    ok(/Nada novo/.test(msg()), "5 repetidos: " + msg());
    /* sem as marcas dos blocos, os cartões são lidos assim mesmo */
    const solto = api.piaLer("```\nHá crase antes de 'distância'? :: Só quando ela é determinada.\n```", api.piaContexto(escolhe("Crase"), "ed1"));
    ok(solto.estado === "ok" && solto.cartoes.length === 1, "5 sem marcas: " + solto.estado);
    const rs = api.piaLer(R("Crase", "# Crase\n" + "A crase é a fusão da preposição com o artigo. ".repeat(12)), api.piaContexto(escolhe("Crase"), "ed1"));
    ok(rs.estado === "ok" && /fusão/.test(rs.resumo) && !/TOPICO/.test(rs.resumo), "5 resumo sem marcas: " + rs.estado + " " + String(rs.resumo).slice(0, 60));
  }

  /* 6. da memória da IA */
  {
    const { api, escolhe } = await preparar();
    await api.piaAbrir(); escolhe("Crase");
    api.piaEstado().fonte = "saber";
    await api.piaReceber(R("Crase", CART));
    const p = api.estPendentes()[0];
    ok(p && p.itens.every((x) => x.marcado && x.avisos.some((a) => a.c === "sem_fonte")), "6 sem alerta de memória: " + JSON.stringify(p && p.itens.map((x) => [x.marcado, x.avisos])));
    ok(!api.estSemAlertaVer().length, "6 entrou no 'aceitar tudo sem alerta'");
  }

  /* 7. voltar, e o navegador que não deixa colar */
  {
    const { api, escolhe, janela, el, msg } = await preparar();
    await api.piaAbrir(); escolhe("Pontuação"); await api.piaCopiar();
    await api.piaAbrir();
    ok(api.piaEstado().T.topico === "Pontuação" && /Pontuação/.test(msg()), "7 não voltou ao tópico do pedido: " + msg());
    janela.navigator.clipboard.readText = async () => { throw new Error("negado"); };
    await api.piaColar();
    ok(api.piaEstado().colando && el("piaResposta") && /Ctrl\+V/.test(msg()), "7 sem a caixa de colar: " + msg());
    janela.navigator.clipboard.writeText = async () => { throw new Error("negado"); };
    await api.piaCopiar();
    ok(api.piaEstado().verPedido && /Ctrl\+C/.test(msg()), "7 sem copiar à mão: " + msg());
    const vazio = rodar({ lojaInicial: {} });
    vazio.api.estLojaDefinir({ ler: async () => [], gravar: async () => {} });
    vazio.api.piaIniciar(); await vazio.api.piaAbrir();
    ok(vazio.doc.getElementById("btnPiaCopiar").disabled === true, "7 sem edital, o copiar devia ficar parado");
  }

  return falhas;
}

module.exports = { testes };
