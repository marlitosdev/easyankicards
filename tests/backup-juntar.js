/* =====================================================================
 * JUNTAR OS DOIS LADOS (19.335.0)
 *
 * O CASO. A pessoa estuda no computador e no celular. Restaurar trocava tudo: ganhava-se o de um e perdia-se o do outro. Agora os
 * dois se juntam (docs/backup-juntar.js), e o que não pode falhar é NÃO PERDER NADA.
 *
 * O QUE PRECISA SER VERDADE:
 *  J1. Casos sorteados: nada daqui some, o que é de lá entra, o que foi apagado não volta, e ninguém troca a mesma coisa para sempre.
 *  J2. O texto que mudou dos dois lados fica com as duas mudanças, se foram em linhas diferentes; na mesma linha, pergunta.
 *  J3. Os casos que o sorteio não alcança: a resposta que só existe aqui, o mesmo edital com dois códigos, dois editais de mesmo nome,
 *      o ramo e o tópico que trocaram de nome, a pasta de mesmo nome, o registro de estudo corrigido, a ordem das listas, o app vazio.
 *  J4. A prova recusa o resultado que perde algo, e aí nada é gravado.
 *  J5. Na tela: o painel oferece juntar; a janela diz o que entra, o que fica e o que falta no outro; nada muda antes do toque.
 *  J6. Juntar guarda a cópia de antes, grava, anota e recarrega; ao abrir, diz o que entrou e salva na pasta em segundos.
 *  J7. O arquivo do outro não é tocado. O outro traz as novidades, os dois terminam iguais, e nada é oferecido de novo.
 *  J8. A escolha vale: a daqui ou a de lá; a versão que não ficou não volta como novidade.
 *  J9. "Voltar ao estado de antes" desfaz tudo, exatamente.
 *  J10. Se algo falha no meio, nada muda, e a tela diz. Sem a cópia de antes, só com o sim da pessoa.
 *  J11. O app mudou com a janela aberta: a conta é refeita, e uma pergunta nova é mostrada antes de gravar. Mudou enquanto a cópia de
 *       antes se gravava: a conta e a cópia se refazem; se não para de mudar, nada é gravado, e a tela diz.
 *  J12. Arquivo escolhido à mão, sem pasta: a conferência oferece juntar, e avisa que o que foi apagado pode voltar.
 *  J13. Os textos existem nas duas línguas.
 *  J14. As marcas do lápis: com a opção de levá-las no backup desligada aqui, as daqui continuam quando as de lá entram.
 *  J15. O que o app não conseguiu ler nesta abertura parece vazio sem estar: a junção não abre.
 *  J16. O banco do navegador recusa gravar no fim (sem espaço): tudo volta ao que era, ao juntar e ao restaurar.
 *  J17. A última prova, depois de gravar; a fila de propostas cheia; o edital daqui que não abre.
 *  J18. Desfeita a junção, o que é do outro volta a ser novidade: no painel, na janela e na lista, mesmo noutro dia; e o que um restauro
 *       apagou daqui se oferece de volta uma vez.
 *  J19. Um arquivo antigo do outro aparelho não acrescenta as versões que ele mesmo já trocou, nem passa por cima do que é mais novo; mas
 *       o que um restauro apagou lá aparece.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");
const { ajudantes, QS, copia, PC25 } = require("./backup-comparar.js");
const { sortear } = require("./juntar-sorteio.js");
const J = (x) => JSON.stringify(x);
const CEL25 = "easyankicards-auto-celular-1d3-20261225.json.gz", CASOS = Number(process.env.CASOS_J) || 400;

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  let agora = new Date(2026, 11, 25, 10, 0).getTime();
  const MIN = 60000, HORA = 60 * MIN;
  const { pasta, preparar, conduzir } = ajudantes(() => agora);

  /* ---- J1: os casos sorteados ---- */
  {
    const r = sortear(CASOS, 334);
    ok(!r.falhas.length, "J1 " + r.falhas.map((f) => "caso " + f.c + ": " + f.erros.join(" / ")).join(" || "));
    ok(r.perguntas > CASOS / 20 && r.iguais > CASOS / 2, "J1b o sorteio não exercitou as perguntas ou o fim igual: " + r.perguntas + " · " + r.iguais);
  }

  const { api } = rodar(), GR = {};
  Object.keys(api.gruposBackup).forEach((g) => api.gruposBackup[g].forEach((k) => { GR[k] = g; }));
  const D = (o) => { const d = { cartoes: {}, edital: {}, material: {}, preferencias: {} }; Object.keys(o || {}).forEach((k) => { d[GR[k]][k] = typeof o[k] === "string" ? o[k] : J(o[k]); }); return d; };
  const pega = (R, k) => { const v = (R.dados[GR[k]] || {})[k]; return v === undefined ? undefined : JSON.parse(v); };
  /* a conta de juntar, como a tela a faz: o de lá, o daqui e a cópia de onde os dois partiram */
  const juntar = (o, a, b, opc) => {
    const O = D(o), A = D(a), B = b ? D(b) : null, dif = api.bkcComparar(api.bkcItens(O), api.bkcItens(A), B && api.bkcItens(B));
    return api.bkjMontar(O, A, B, api.bkcCandidatos(dif, {}), Object.assign({ de: "celular" }, opc));
  };
  /* a cópia de antes leva sempre as marcas do lápis, até quando não há nenhuma */
  const semLapis = (d) => { const x = copia(d); if ((x.material || {}).eac_tinta === "{}") delete x.material.eac_tinta; return J(x); };
  const limpo = (R, m) => ok(!R.problemas.length, m + ": a prova recusou: " + R.problemas.join());

  /* ---- J2: o texto dos dois lados ---- */
  {
    const T = api.bkjTresTextos, base = "um\ndois\ntres\nquatro";
    ok(T("UM\ndois\ntres\nquatro", "um\ndois\ntres\nQUATRO", base) === "UM\ndois\ntres\nQUATRO", "J2a linhas diferentes: ficam as duas mudanças");
    ok(T("um\nX\ntres\nquatro", "um\nY\ntres\nquatro", base) === null, "J2b a mesma linha mudada nos dois: pergunta");
    ok(T(base + "\ncinco", base + "\nseis", base) === base + "\ncinco\nseis", "J2c linhas novas no mesmo lugar: as duas");
    ok(T("um\ntres\nquatro", "um\ndois\ntres\nquatro\ncinco", base) === "um\ntres\nquatro\ncinco", "J2d a linha que tirei não volta");
    ok(T("um\nX\ntres\nquatro", "um\ntres\nquatro", base) === null, "J2e mudei aqui a linha que lá saiu: pergunta");
    const grande = (c) => Array.from({ length: 2600 }, (_, i) => c + i).join("\n");
    ok(T(grande("a"), grande("b"), grande("c")) === null, "J2f textos grandes e diferentes demais: pergunta, sem travar");
  }

  /* ---- J3: o que o sorteio não alcança ---- */
  {
    /* só lá mudou, e aqui há uma resposta que o arquivo de lá não tem (o relógio de um atrasado, uma cópia antiga) */
    const q0 = { id: "q1", enunciado: "e", gabarito: "C", topico: "d›t", tentativas: [{ q: "2026-12-01T10:00:00Z", resp: "C", acertou: true }], tocado: "2026-12-01T10:00:00Z" };
    const qA = q0, qO = Object.assign(copia(q0), { gabarito: "E", tentativas: [], tocado: "2026-12-03T10:00:00Z" });
    let R = juntar({ eac_questoes: [qO] }, { eac_questoes: [qA] }, { eac_questoes: [q0] });
    limpo(R, "J3a");
    ok(pega(R, "eac_questoes")[0].gabarito === "E" && pega(R, "eac_questoes")[0].tentativas.length === 1, "J3a a versão de lá apagou a resposta daqui: " + J(R.dados));
    /* e um texto daqui não vira vazio porque lá ele está vazio */
    const lei = { id: "l1", nome: "Lei 1", texto: "Art. 1 x", notasTrechos: [], topicos: [], tocado: "2026-12-01T10:00:00Z" };
    R = juntar({ eac_leis: { l1: Object.assign(copia(lei), { texto: "", nome: "Lei um", tocado: "2026-12-05T10:00:00Z" }) } }, { eac_leis: { l1: lei } }, { eac_leis: { l1: lei } });
    limpo(R, "J3b");
    ok(pega(R, "eac_leis").l1.texto === "Art. 1 x" && pega(R, "eac_leis").l1.nome === "Lei um", "J3b o texto da lei daqui virou vazio");
    /* sem a cópia de partida: o campo vazio de um lado fica com o preenchido do outro, mesmo mais antigo */
    R = juntar({ eac_leis: { l1: Object.assign(copia(lei), { ementa: "", apelido: "de lá", tocado: "2026-12-05T10:00:00Z" }) } }, { eac_leis: { l1: Object.assign(copia(lei), { ementa: "a daqui", apelido: "" }) } }, null);
    limpo(R, "J3c");
    ok(pega(R, "eac_leis").l1.ementa === "a daqui" && pega(R, "eac_leis").l1.apelido === "de lá", "J3c o vazio mais novo apagou o preenchido: " + J(R.dados));
  }
  {
    /* o mesmo edital, cadastrado nos dois aparelhos: dois códigos, um edital só */
    const r = rodar(), a = r.api, L = a.loja, plano = "# ISS Recife\n@ Dir :: 5\n+ T1 :: 5\n+ T2 :: 4\n+ T3 :: 3";
    L.setItem("eac_editais", J([{ id: "edital-daqui-1", nome: "ISS Recife", texto: plano, progresso: { "Dir›T1": { e: "feito", d: "2026-12-02T10:00:00Z" } } }]));
    const bk = { app: "EasyAnkiCards", dados: D({ eac_editais: [{ id: "edital-de-la-99", nome: "iss recife", texto: plano + "\n+ T4 :: 2", progresso: { "Dir›T2": { e: "feito", d: "2026-12-03T10:00:00Z" } } }], eac_vinculos: [{ a: "x", b: "y", editalB: "edital-de-la-99" }] }),
      descartados: { "eac_editais|e:edital-de-la-99": "s1" } }, antes = J(bk);
    const P = a.bkjApelidar(bk), E = JSON.parse(P.dados.edital.eac_editais);
    ok(E.length === 1 && E[0].id === "edital-daqui-1" && /edital-daqui-1/.test(P.dados.edital.eac_vinculos) && P.descartados["eac_editais|e:edital-daqui-1"] === "s1" && J(bk) === antes, "J3d o mesmo edital com dois códigos: vale um, e o arquivo lido não muda: " + J(P.dados.edital));
    const A = a.montarBackup().dados, dif = a.bkcComparar(a.bkcItens(P.dados), a.bkcItens(A)), R = a.bkjMontar(P.dados, A, null, a.bkcCandidatos(dif, {}), { de: "celular" });
    limpo(R, "J3e");
    const N = JSON.parse(R.dados.edital.eac_editais);
    ok(N.length === 1 && Object.keys(N[0].progresso).length === 2 && /T4/.test(N[0].texto), "J3e as marcas e os tópicos dos dois, num edital só: " + J(N));
    /* outro edital, com o mesmo nome e nenhum tópico em comum, não é o mesmo */
    const outro = { app: "EasyAnkiCards", dados: D({ eac_editais: [{ id: "edital-de-la-77", nome: "ISS Recife", texto: "# ISS Recife\n@ Port :: 5\n+ Crase :: 5\n+ Verbos :: 4", progresso: {} }] }) };
    ok(a.bkjApelidar(outro) === outro, "J3f dois editais diferentes com o mesmo nome viraram um");
    const R2 = a.bkjMontar(outro.dados, A, null, a.bkcCandidatos(a.bkcComparar(a.bkcItens(outro.dados), a.bkcItens(A)), {}), { de: "celular-1d3" });
    limpo(R2, "J3g");
    const N2 = JSON.parse(R2.dados.edital.eac_editais);
    ok(N2.length === 2 && N2[1].nome === "ISS Recife (celular-1d3)" && /^# ISS Recife \(celular-1d3\)\n@ Port/.test(N2[1].texto) && N2[0].nome === "ISS Recife", "J3g o edital que chega com um nome já usado ganha o do aparelho, no nome e no cabeçalho: " + J(N2.map((e) => [e.nome, e.texto.split("\n")[0]])));
  }
  {
    /* o tópico que lá mudou de nome no plano: a marca de estudado daqui acompanha */
    const e0 = { id: "e1", nome: "C", texto: "# C\n@ Dir :: 5\n+ T1 :: 5\n  - Ramo velho\n+ T2 :: 4", progresso: {}, ramosHist: [], tocado: "2026-12-01T10:00:00Z" };
    const hist = [{ c: "Dir›T1", de: "ramo-velho", para: "ramo-novo", quando: "2026-12-03T10:00:00Z" }];
    const eO = Object.assign(copia(e0), { texto: e0.texto.replace("Ramo velho", "Ramo novo"), ramosHist: hist, tocado: "2026-12-03T10:00:00Z" });
    const eA = Object.assign(copia(e0), { progresso: { "Dir›T1›#ramo-velho": { e: "feito", d: "2026-12-02T10:00:00Z" } } });
    const R = juntar({ eac_editais: [eO] }, { eac_editais: [eA] }, { eac_editais: [e0] }), m = Object.keys(pega(R, "eac_editais")[0].progresso);
    limpo(R, "J3h");
    ok(/Ramo novo/.test(pega(R, "eac_editais")[0].texto) && m.length === 1 && /ramo-novo/.test(m[0]), "J3h a marca do ramo renomeado lá não acompanhou: " + J(m));
  }
  {
    /* o edital aberto é a cópia de um da lista: muda na lista, muda nela, senão a cópia velha voltaria por cima ao abrir */
    const e = { id: "e1", nome: "C", texto: "# C\n@ D :: 5\n+ T1 :: 5", progresso: {} }, eO = Object.assign(copia(e), { texto: e.texto + "\n+ T2 :: 4", progresso: { "D›T1": { e: "feito", d: "2026-12-02" } }, tocado: "2026-12-02T10:00:00Z" });
    const A = { eac_editais: [e], eac_edital_atual: "e1", eac_edital_texto: e.texto, eac_edital_progresso: "{}" };
    const R = juntar({ eac_editais: [eO], eac_edital_atual: "e1", eac_edital_texto: eO.texto, eac_edital_progresso: J(eO.progresso) }, A, A);
    limpo(R, "J3i");
    ok(R.dados.edital.eac_edital_texto === eO.texto && R.dados.edital.eac_edital_progresso === J(eO.progresso) && R.dados.edital.eac_edital_atual === "e1", "J3i a bancada do edital aberto ficou com o texto velho: " + J(R.dados.edital));
    /* sem edital nenhum aqui, abre o que estava aberto lá; e as preferências de tela ficam as daqui */
    const R2 = juntar({ eac_editais: [eO], eac_edital_atual: "e1", eac_edital_texto: eO.texto, eac_theme: "light" }, { eac_theme: "dark" }, null);
    limpo(R2, "J3j");
    ok(pega(R2, "eac_editais").length === 1 && R2.dados.edital.eac_edital_atual === "e1" && R2.dados.edital.eac_edital_texto === eO.texto && !(R2.dados.preferencias || {}).eac_theme, "J3j o app vazio: " + J(R2.dados));
  }
  {
    /* cartões: a dica reescrita lá, o tópico que mudou de nome lá, o repetido que lá foi juntado */
    const dica = (tx, em) => ({ k: "k1", trecho: "t", texto: tx, criado: em });
    const r0 = { topico: "t1", texto: "resumo\nlinha", cartoes: "Pergunta um :: Resposta um", dicas: [dica("velha", "2026-12-01T10:00:00Z")], tocado: "2026-12-01T10:00:00Z" };
    const rO = Object.assign(copia(r0), { texto: "resumo\nlinha\nmais", dicas: [dica("nova", "2026-12-04T10:00:00Z")], tocado: "2026-12-04T10:00:00Z" });
    let R = juntar({ eac_resumos: { "d›t1": rO } }, { eac_resumos: { "d›t1": r0 } }, { eac_resumos: { "d›t1": r0 } }), N = pega(R, "eac_resumos");
    limpo(R, "J3k");
    ok(N["d›t1"].dicas.length === 1 && N["d›t1"].dicas[0].texto === "nova", "J3k a dica reescrita virou duas: " + J(N["d›t1"].dicas));
    const muda = { "d›novo nome": Object.assign(copia(r0), { topico: "novo nome", tocado: "2026-12-05T10:00:00Z" }) };
    const aqui = { "d›t1": Object.assign(copia(r0), { cartoes: r0.cartoes + "\nPergunta daqui :: Resposta daqui", tocado: "2026-12-03T10:00:00Z" }) };
    R = juntar({ eac_resumos: muda }, { eac_resumos: aqui }, { eac_resumos: { "d›t1": r0 } }); N = pega(R, "eac_resumos");
    limpo(R, "J3l");
    /* só um cartão mudou de tópico lá, e o tópico ficou vazio e saiu: o resumo que a pessoa escreveu aqui fica no tópico dele */
    { const v = (texto, cartoes, h) => ({ topico: "x", texto, cartoes, tocado: "2026-12-0" + h + "T10:00:00Z" });
      const b0 = { "d›a": v("", "Pergunta um :: Resposta um", 1), "d›b": v("", "", 1) }, la = { "d›b": v("", "Pergunta um :: Resposta um", 5) };
      const meu = { "d›a": Object.assign(v("escrito aqui", "Pergunta um :: Resposta um", 3), { dicas: [dica("minha", "2026-12-03T10:00:00Z")] }), "d›b": v("", "", 1) };
      let R1 = juntar({ eac_resumos: la }, { eac_resumos: meu }, { eac_resumos: b0 }), N1 = pega(R1, "eac_resumos");
      limpo(R1, "J3l2");
      ok(N1["d›a"] && N1["d›a"].texto === "escrito aqui" && !N1["d›a"].cartoes && !N1["d›b"].texto && /Pergunta um/.test(N1["d›b"].cartoes), "J3l2 o resumo foi parar noutro assunto junto com o cartão: " + J(N1));
      delete b0["d›b"]; delete meu["d›b"]; meu["d›a"].texto = "";
      R1 = juntar({ eac_resumos: la }, { eac_resumos: meu }, { eac_resumos: b0 }); N1 = pega(R1, "eac_resumos");
      ok(N1["d›a"] && N1["d›a"].dicas.length === 1 && !(N1["d›b"].dicas || []).length, "J3l3 a dica foi parar noutro assunto: " + J(N1));
      /* lá o tópico trocou de nome (os dois cartões foram juntos): o resumo e a dica que a pessoa escreveu aqui, no nome antigo, vão para o novo */
      const dois = "Pergunta um :: Resposta um\nPergunta dois :: Resposta dois";
      R1 = juntar({ eac_resumos: { "d›nome novo": v("", dois, 5) } }, { eac_resumos: { "d›a": Object.assign(v("escrito aqui", dois, 3), { dicas: [dica("minha", "2026-12-03T10:00:00Z")] }) } }, { eac_resumos: { "d›a": v("", dois, 1) } });
      N1 = pega(R1, "eac_resumos"); limpo(R1, "J3l4");
      ok(!N1["d›a"] && N1["d›nome novo"].texto === "escrito aqui" && N1["d›nome novo"].dicas.length === 1 && /um\n.*dois/.test(N1["d›nome novo"].cartoes), "J3l4 o resumo daqui não acompanhou o tópico que trocou de nome lá: " + J(N1)); }
    ok(!N["d›t1"] && /Pergunta um/.test(N["d›novo nome"].cartoes) && /Pergunta daqui/.test(N["d›novo nome"].cartoes) && N["d›novo nome"].texto === "resumo\nlinha", "J3l o tópico que mudou de nome lá: tudo no novo, sem sobra no velho: " + J(N));
    /* mudei o cartão de lugar aqui, e lá ele foi editado: fica no lugar daqui, com o texto de lá */
    const c0 = { "d›t1": { topico: "t1", texto: "", cartoes: "Uma pergunta comprida :: a resposta de antes\nFica aqui :: sim", tocado: "2026-12-01T10:00:00Z" }, "d›t2": { topico: "t2", texto: "", cartoes: "Outro :: x", tocado: "2026-12-01T10:00:00Z" } };
    const cA = { "d›t1": Object.assign(copia(c0["d›t1"]), { cartoes: "Fica aqui :: sim" }), "d›t2": Object.assign(copia(c0["d›t2"]), { cartoes: "Outro :: x\nUma pergunta comprida :: a resposta de antes" }) };
    const cO = copia(c0); cO["d›t1"].cartoes = "Uma pergunta comprida :: a resposta corrigida\nFica aqui :: sim"; cO["d›t1"].tocado = "2026-12-04T10:00:00Z";
    R = juntar({ eac_resumos: cO }, { eac_resumos: cA }, { eac_resumos: c0 }); N = pega(R, "eac_resumos");
    limpo(R, "J3m");
    ok(N["d›t1"].cartoes === "Fica aqui :: sim" && /corrigida/.test(N["d›t2"].cartoes) && !/de antes/.test(N["d›t2"].cartoes), "J3m editado lá e mudado de lugar aqui: " + J([N["d›t1"].cartoes, N["d›t2"].cartoes]));
    /* o cartão que mudei de tópico aqui, corrigido nos dois: a data é a do tópico onde ele está, e a do que recebe não anda para trás */
    { const cB = copia(cA); cB["d›t2"].cartoes = "Outro :: x\nUma pergunta comprida :: a resposta daqui"; cB["d›t2"].tocado = "2026-12-05T10:00:00Z"; delete cB["d›t1"];
      const R1 = juntar({ eac_resumos: cO }, { eac_resumos: cB }, { eac_resumos: c0 }), p = R1.feitos.filter((f) => f.disputa)[0];
      ok(p && p.disputa.escolha === "ca" && p.disputa.qm === "2026-12-05T10:00:00Z" && p.disputa.qd === "2026-12-04T10:00:00Z", "J3m2 o cartão mudado de lugar aqui: a versão marcada: " + J(p));
      const cC = copia(cA); cC["d›t2"].tocado = "2026-12-06T10:00:00Z";
      ok(pega(juntar({ eac_resumos: cO }, { eac_resumos: cC }, { eac_resumos: c0 }), "eac_resumos")["d›t2"].tocado === "2026-12-06T10:00:00Z", "J3m3 a data do tópico andou para trás"); }
    /* dois cartões do mesmo tópico, corrigidos nos dois: o primeiro não muda a data que marca o segundo */
    { const par = (x, h) => ({ "d›t1": { topico: "t1", texto: "", cartoes: "Um :: " + x + "\nDois :: " + x, tocado: "2026-12-0" + h + "T10:00:00Z" } });
      const R1 = juntar({ eac_resumos: par("de lá", 5) }, { eac_resumos: par("daqui", 4) }, { eac_resumos: par("antes", 1) });
      ok(R1.feitos.filter((f) => f.disputa).map((f) => f.disputa.escolha).join() === "la,la", "J3m4 os dois cartões com a versão mais nova marcada: " + J(R1.feitos.map((f) => f.disputa))); }
    ok(R.feitos.some((f) => f.tp === "cartoes" && f.como === "muda") && api.bkjContar(R).cartoes === 1, "J3n a janela conta uma mudança, e não um cartão a mais: " + J(api.bkjContar(R)));
  }
  {
    /* o plano mudou nos dois aparelhos, no mesmo ponto: vem marcada a que mudou por último ("tocado" não conta: abrir já o muda); sem
     * data, a daqui. A data segue a versão que ficou */
    const ed = (l, h) => [Object.assign({ id: "e1", nome: "C", texto: "# C\n@ D :: 5\n+ " + l, progresso: {}, tocado: "2026-12-0" + (9 - (h || 0)) + "T10:00:00Z" }, h ? { planoEm: "2026-12-0" + h + "T10:00:00Z" } : {})];
    const qual = (hA, hO) => { const R = juntar({ eac_editais: ed("De lá :: 1\n+ Outro :: 1", hO) }, { eac_editais: ed("Daqui :: 1", hA) }, { eac_editais: ed("T1 :: 5", 1) }), p = R.feitos.filter((f) => f.disputa)[0]; return p ? [p.disputa.escolha, p.disputa.qm.slice(8, 10), p.disputa.qd.slice(8, 10), /De lá/.test((pega(R, "eac_editais") || ed(""))[0].texto), String((pega(R, "eac_editais") || ed(""))[0].planoEm || "").slice(8, 10)].join() : "sem pergunta"; };
    ok(qual(3, 5) === "la,03,05,true,05" && qual(5, 3) === "ca,05,03,false," && qual(0, 0) === "ca,,,false," && qual(0, 5) === "la,,05,true,05", "J3n2 o plano que mudou nos dois: " + [qual(3, 5), qual(5, 3), qual(0, 0), qual(0, 5)].join(" · "));
    const so = (hA, hO, lA) => pega(juntar({ eac_editais: ed("T1 :: 5\n+ De lá :: 1", hO) }, { eac_editais: ed("T1 :: 5" + (lA || ""), hA) }, { eac_editais: ed("T1 :: 5", 1) }), "eac_editais")[0];
    ok(so(1, 5).planoEm.slice(8, 10) === "05" && so(1, 0).planoEm === undefined && so(6, 5, "\n+ Daqui :: 1").planoEm.slice(8, 10) === "06" && /Daqui[\s\S]*De lá|De lá[\s\S]*Daqui/.test(so(6, 5, "\n+ Daqui :: 1").texto), "J3n2b a data do plano segue a versão que ficou: " + J([so(1, 5), so(1, 0), so(6, 5, "\n+ Daqui :: 1")]));
    const tam = (x, y) => api.bkjTamanho({ tp: "editais" }, x, y);
    ok(tam("+ A :: 1\n+ B :: 1\n+ C :: 1", "+ A :: 2") === " · 3 tópicos, 2 só nesta" && tam("+ A :: 1", "+ A :: 2\n+ B :: 1") === " · 1 tópico" && api.bkjTamanho({ tp: "resumos" }, "x".repeat(81), "") === " · 81 letras", "J3n3 o tamanho de cada versão: " + tam("+ A :: 1\n+ B :: 1\n+ C :: 1", "+ A :: 2"));
    /* o que se mostra do plano: os tópicos que só aquela versão tem, com o nome como está escrito; sem nenhum, o ponto diferente */
    const mostra = (x, y) => api.bkjMostra({ tp: "editais", disputa: { meu: x, dele: y } });
    ok(J(mostra("++ Ética :: 1\n+ Atos :: 1", "+ atos :: 3")) === J(["Só nesta: Ética", "Todos os tópicos desta também estão na outra."]) && /^Só nesta: T1; T2; T3; T4; T5; T6; e mais 3$/.test(mostra("+ T" + [1, 2, 3, 4, 5, 6, 7, 8, 9].join("\n+ T"), "")[0])
      && J(mostra("# A\n+ Atos :: 1", "# A\n+ Atos :: 5")) === J(["+ Atos :: 1", "+ Atos :: 5"]), "J3n4 o que se mostra de cada plano: " + J([mostra("+ Ética :: 1\n+ Atos :: 1", "+ atos :: 3"), mostra("+ T" + [1, 2, 3, 4, 5, 6, 7, 8, 9].join("\n+ T"), ""), mostra("# A\n+ Atos :: 1", "# A\n+ Atos :: 5")]));
  }
  {
    /* listas: a pasta de mesmo nome é uma só; o registro de estudo corrigido não conta duas vezes; a ordem é a de cada lista */
    let R = juntar({ eac_pastas: [{ id: "p2", nome: "tributário", itens: [{ t: "lei", id: "b" }] }] }, { eac_pastas: [{ id: "p1", nome: "Tributario", itens: [{ t: "lei", id: "a" }] }] }, null), N = pega(R, "eac_pastas");
    limpo(R, "J3o");
    ok(N.length === 1 && N[0].itens.map((i) => i.id).join() === "a,b", "J3o a pasta de mesmo nome dos dois lados: " + J(N));
    const est = (m, d) => ({ d: d || "2026-12-10", hu: "10:00", c: "D›T", n: "T", a: "feito", m });
    const diario = [est(30), est(20, "2026-12-08")];
    R = juntar({ eac_edital_diario: [est(45), diario[1]] }, { eac_edital_diario: diario }, { eac_edital_diario: diario }); N = pega(R, "eac_edital_diario");
    limpo(R, "J3p");
    ok(N.length === 2 && N[0].m === 45, "J3p o registro corrigido lá contou duas vezes: " + J(N));
    const h = (i, d) => ({ id: "h" + i, q: "2026-12-0" + d + "T10:00:00Z", n: 5 });
    R = juntar({ eac_qs_hist: [h(4, 4), h(2, 2)], eac_fatos: [{ id: "f2", t: "2026-12-02T10:00:00Z" }] }, { eac_qs_hist: [h(3, 3), h(1, 1)], eac_fatos: [{ id: "f1", t: "2026-12-01T10:00:00Z" }, { id: "f3", t: "2026-12-03T10:00:00Z" }] }, null);
    limpo(R, "J3q");
    ok(pega(R, "eac_qs_hist").map((x) => x.id).join() === "h4,h3,h2,h1" && pega(R, "eac_fatos").map((x) => x.id).join() === "f1,f2,f3", "J3q cada um no lugar da data dele: " + J([pega(R, "eac_qs_hist"), pega(R, "eac_fatos")]));
    /* a bancada: o rascunho de lá entra embaixo, dizendo de onde veio; o que já virou cartão de um tópico não volta a ser rascunho */
    R = juntar({ eac_texto: "Rascunho de lá :: x\nJá salvo :: y" }, { eac_texto: "O daqui :: z", eac_resumos: { "d›t": { texto: "", cartoes: "Já salvo :: y" } } }, null);
    limpo(R, "J3r");
    ok(/^O daqui :: z\n\n# veio de «celular»\nRascunho de lá :: x\n$/.test(R.dados.cartoes.eac_texto), "J3r a bancada: " + J(R.dados.cartoes));
    /* a ligação com um edital que não existe aqui apontaria para o nada */
    R = juntar({ eac_vinculos: [{ a: "x", b: "y", editalB: "sumiu" }] }, { eac_vinculos: [] }, null);
    ok(!R.dados.edital, "J3s entrou a ligação com um edital que não existe: " + J(R.dados));
  }

  {
    /* o que está escondido da agenda: a lista inteira de quem a mudou, e nunca a soma das duas */
    const K = "eac_ag_editais_ocultos", esc = (a, o, b) => { const R = juntar({ [K]: o }, a === undefined ? {} : { [K]: a }, b && { [K]: b }); limpo(R, "J3t"); return J(pega(R, K)); };
    const viu = [esc(["a", "b"], ["b", "c"], ["a", "b"]), esc(["a", "b"], [], ["b", "a"]), esc(["a", "b"], ["b", "c"], ["b"]), esc(["a"], ["b"], null), esc(["a", "b"], ["b", "a"], null), esc(undefined, [], null), esc(undefined, ["a"], null)];
    ok(J(viu) === J([J(["b", "c"]), "[]", undefined, undefined, undefined, undefined, J(["a"])]), "J3t os editais escondidos da agenda: " + J(viu));
    const dif = (o, a) => { const d = api.bkcComparar(api.bkcItens(D({ [K]: o })), api.bkcItens(a === undefined ? {} : D({ [K]: a }))); return d.traz.length + "/" + d.falta.length; };
    ok([dif([], undefined), dif(["b", "a"], ["a", "b"]), dif([], ["a"]), dif(["a"], [])].join() === "0/0,0/0,1/1,1/1", "J3t2 a comparação das escolhas: " + [dif([], undefined), dif(["b", "a"], ["a", "b"]), dif([], ["a"]), dif(["a"], [])].join());
  }

  {
    /* o edital que só um lado tem é "1 edital"; o que está nos dois e mudou é "mudança em 1 edital" */
    const e = (id, texto) => ({ id, nome: "Edital " + id, texto, progresso: {} }), la = { eac_editais: [e("e1", "T1 :: 2"), e("e2", "T9 :: 1")] }, aqui = { eac_editais: [e("e1", "T1 :: 1")] };
    const R = juntar(la, aqui, aqui), d = api.bkcComparar(api.bkcItens(D(la)), api.bkcItens(D(aqui)), api.bkcItens(D(aqui))), c = api.bkcContar(d.traz), v = api.bkcComparar(api.bkcItens(D(aqui)), api.bkcItens(D(la)), api.bkcItens(D(aqui)));
    limpo(R, "J3u");
    ok(J(api.bkjContar(R, "novo")) === J({ edital: 1 }) && J(api.bkjContar(R, "muda")) === J({ editais: 1 }) && api.bkcFrase(c) === "1 edital e mudança em 1 edital" && J(api.bkcContar(v.falta)) === J(c), "J3u o edital que falta inteiro parece só uma mudança: " + J([api.bkjContar(R, "novo"), api.bkjContar(R, "muda"), api.bkcFrase(c), api.bkcContar(v.falta)]));
    ok(J(api.bkjDetalhe(R).map((x) => [x.k, x.nomes[0][0]])) === J([["edital", "Edital e2"], ["editais", "Edital e1"]]), "J3u2 a lista item por item: " + J(api.bkjDetalhe(R)));
  }

  /* ---- J4: a prova ---- */
  {
    const itens = (o) => new Map(Object.keys(o).map((i) => ["eac_questoes|" + i, { v: o[i], s: J(o[i]) }]));
    const prova = (a, m, feitos) => api.bkjConferir({ k: "eac_questoes", la: { itens: itens(a) }, R: { feitos: feitos || [] } }, { itens: itens(m) }).join();
    const q = (g, t) => ({ gabarito: g, tentativas: t || [] }), f = (i, como, mais) => Object.assign({ id: "eac_questoes|" + i, k: "eac_questoes", como }, mais);
    ok(prova({ a: q("C") }, { a: q("C") }) === "", "J4a o que ficou igual foi recusado");
    ok(/^sumiu: eac_questoes\|a$/.test(prova({ a: q("C"), b: q("E") }, { b: q("E") })), "J4b não viu o que sumiu");
    ok(/^mudou: eac_questoes\|a$/.test(prova({ a: q("C") }, { a: q("E") })), "J4c não viu a mudança que a janela não disse");
    ok(prova({ a: q("C") }, { a: q("E") }, [f("a", "muda")]) === "", "J4d recusou a mudança que a janela disse");
    ok(/perdeu resposta/.test(prova({ a: q("C", [{ q: "1" }]) }, { a: q("E") }, [f("a", "muda")])), "J4e não viu a resposta perdida");
    ok(/ficou vazio/.test(prova({ a: q("C") }, { a: q("") }, [f("a", "muda")])), "J4f não viu o campo que ficou vazio");
    ok(/não entrou: eac_questoes\|n/.test(prova({ a: q("C") }, { a: q("C") }, [f("n", "novo")])), "J4g não viu que a novidade não entrou");
    /* o que muda de lugar tem de estar no lugar novo: dizer que saiu não basta */
    const K = "eac_resumos|", res1 = (o) => { const k = api.bkjAbrirChave(D({ eac_resumos: o }), "eac_resumos"); return k; }, r1 = (texto, cartoes) => ({ topico: "x", texto, cartoes, tocado: "" });
    const lugar = (a, m, feitos) => { const c = { k: "eac_resumos", la: res1(a), R: { feitos: feitos.map((x) => Object.assign({ k: "eac_resumos", como: "junto", id: "" }, x)), foram: [] } }, out = api.bkjConferir(c, res1(m)); return out.join() + " > " + c.R.foram.join(); };
    const sai = [K + "r:d›a", K + "c:d›a:P :: R"];
    ok(lugar({ "d›a": r1("meu resumo", "P :: R") }, { "d›b": r1("meu resumo", "P :: R") }, [{ sai }]) === " > " + K + "r:d›b," + K + "c:d›b:P :: R", "J4h o que mudou de lugar foi recusado: " + lugar({ "d›a": r1("meu resumo", "P :: R") }, { "d›b": r1("meu resumo", "P :: R") }, [{ sai }]));
    ok(lugar({ "d›a": r1("meu resumo", "P :: R") }, { "d›b": r1("outro", "P :: outra") }, [{ sai }]).split(" > ")[0] === "saiu do lugar e sumiu: " + K + "r:d›a,saiu do lugar e sumiu: " + K + "c:d›a:P :: R", "J4i não viu que o resumo e o cartão não chegaram ao lugar novo");
    ok(/saiu do lugar e sumiu/.test(lugar({ "d›a": r1("", "P :: R") }, { "d›b": r1("", "Q :: S") }, [{ id: K + "c:d›b:P :: R2", como: "muda", sai: [K + "c:d›a:P :: R"], em: K + "c:d›b:P :: R2" }])), "J4j não viu que o cartão corrigido não entrou no lugar do daqui");
  }

  /* ---- J5 a J9: os dois aparelhos, na tela, do começo ao fim ---- */
  const tx = (x, id) => x.$(id).textContent;
  const lados = (x) => { const out = [], v = (n) => { Array.from(n.children || []).forEach((c) => { if (/bkj-lado /.test(c.className + " ")) out.push(c); v(c); }); }; v(x.$("bkjCorpo")); return out; };
  {
    const P = pasta(), antes = [];
    const pc = preparar(P), a = pc.api, L = pc.L;
    a.bkAntesLojaDefinir({ ler: async () => antes.slice(), gravar: async (l) => { antes.length = 0; l.forEach((x) => antes.push(x)); } });
    L.setItem("eac_resumos", J({ "d›t1": { topico: "t1", texto: "um\ndois\ntres", cartoes: "Pergunta um :: Resposta um", tocado: "2026-12-20T10:00:00Z" } }));
    a.matCarregar();
    await conduzir(a, a.bkaConectar());
    const partida = a.montarBackup();
    /* o celular partiu desta cópia: respondeu, criou um resumo, corrigiu uma linha */
    const cel = copia(P.ler(PC25));
    cel.aparelho = "celular-1d3"; cel.aparelho_id = "idcelular"; cel.registro = { eventos: [] };
    cel.linhagem = [{ de: cel.gerado, nome: PC25, quando: "2026-12-25T13:05:00Z" }];
    cel.gerado = new Date(agora + 2 * HORA).toISOString();
    const rc = JSON.parse(cel.dados.material.eac_resumos);
    rc["d›t1"].texto = "um\ndois\nTRES do celular"; rc["d›t1"].tocado = "2026-12-25T15:00:00Z";
    rc["d›t2"] = { topico: "t2", texto: "resumo só do celular", cartoes: "Do celular :: x", tocado: "2026-12-25T15:01:00Z" };
    cel.dados.material.eac_resumos = J(rc);
    cel.dados.edital.eac_edital_diario = J([{ d: "2026-12-25", hu: "14:00", c: "D›T", n: "T", a: "feito", m: 30 }, { d: "2026-12-25", hu: "15:00", c: "D›U", n: "U", a: "feito", m: 20 }]);
    /* e aqui a pessoa corrigiu a mesma linha, criou outro resumo e apagou uma questão */
    const ra = JSON.parse(L.getItem("eac_resumos"));
    ra["d›t1"].texto = "um\ndois\nTRES do computador"; ra["d›t1"].tocado = "2026-12-25T16:00:00Z";
    ra["d›t3"] = { topico: "t3", texto: "resumo só do computador", cartoes: "", tocado: "2026-12-25T16:01:00Z" };
    L.setItem("eac_resumos", J(ra));
    L.setItem("eac_questoes", J(JSON.parse(QS(30)).slice(1)));
    a.matCarregar();
    agora += 2 * HORA;
    P.por(CEL25, cel, agora);
    const arqCel = P.arqs.get(CEL25).dados;
    agora += HORA;
    await a.bkaProcurarMaisNovo();
    await a.bkAbrirPainel();
    ok(/Cada um tem algo que o outro não tem/.test(tx(a, "bkaAvancado")) && /Juntar os dois/.test(tx(a, "btnBkaJuntar")) && /btn-azul/.test(a.$("btnBkaJuntar").className) && a.$("btnBkaManterDeste"), "J5a o painel oferece juntar: " + tx(a, "bkaAvancado"));
    const foto = J(a.montarBackup().dados), j = await a.$("btnBkaJuntar").onclick(), corpo = tx(a, "bkjCorpo");
    ok(a.$("dlgBkJuntar").open && j.estado === "pronto" && tx(a, "bkjTit") === "Juntar os dois lados" && /^Do backup de celular-1d3, de .*Nada muda até você tocar em “Juntar”\.$/.test(tx(a, "bkjResp")), "J5b a janela: " + tx(a, "bkjResp"));
    ok(/▲ Entra aqui: 2 registros de estudo, 1 resumo e 1 cartão\./.test(corpo) && /1 item mudou nos dois aparelhos\. Qual versão fica\?/.test(corpo) && /Resumo de t1/.test(corpo) && /✓ Todo o resto do que já está aqui continua aqui\./.test(corpo) && /Antes de juntar, o app guarda uma cópia completa/.test(corpo), "J5c o que entra, o que pergunta e o que fica: " + corpo);
    ok(/Falta no outro aparelho: 2 resumos\. Para levar também, abra o app em celular-1d3 e toque em “Trazer as novidades”/.test(corpo) && !/pode voltar/.test(corpo) && !/questão|questões/.test(corpo), "J5d o que falta no outro (o resumo novo e o corrigido por último), e a questão apagada aqui não volta: " + corpo);
    ok(/1 resumo: t2/.test(corpo) && /1 cartão: t2/.test(corpo), "J5e os nomes do que entra: " + corpo);
    const l0 = lados(a);
    ok(l0.length === 2 && l0[0].getAttribute("aria-checked") === "true" && l0[1].getAttribute("aria-checked") === "false" && /^A daqui .*TRES do computador.*✓ fica esta$/.test(l0[0].textContent) && /^A de celular-1d3 .*TRES do celular.*ficar com esta$/.test(l0[1].textContent), "J5f as duas versões, com a mais nova marcada: " + l0.map((x) => x.textContent).join(" | "));
    ok(J(a.montarBackup().dados) === foto && P.arqs.get(CEL25).dados === arqCel && !antes.length, "J5g a janela aberta já mexeu em algo");
    ok(pc.log().some((x) => /^junção aberta \| celular-1d3 · .* · 1 pergunta\(s\) · com a cópia de partida/.test(x)), "J5h o registro: " + pc.log().slice(-2).join(" // "));
    /* juntar, com a versão daqui */
    const feito = await a.$("btnBkjJuntar").onclick(), M = a.montarBackup().dados, rm = JSON.parse(M.material.eac_resumos);
    ok(feito === true && pc.janela.location.recargas === 1 && !a.$("dlgBkJuntar").open, "J6a juntou e recarregou: " + feito + " · " + tx(a, "bkjResp"));
    ok(Object.keys(rm).sort().join() === "d›t1,d›t2,d›t3" && rm["d›t1"].texto === "um\ndois\nTRES do computador" && JSON.parse(M.material.eac_questoes).length === 29 && JSON.parse(M.edital.eac_edital_diario).length === 2, "J6b o que ficou: " + J(rm));
    ok(antes.length === 1 && semLapis(antes[0].bk.dados) === foto && /antes de juntar com celular-1d3/.test(antes[0].motivo), "J6c a cópia completa de antes: " + antes.map((x) => x.motivo).join());
    ok(pc.log().some((x) => /^juntado \| 2 registros de estudo, 1 resumo e 1 cartão · de 2026-.*Z · easyankicards-auto-celular-1d3-20261225/.test(x)), "J6d o registro da junção: " + pc.log().slice(-1));
    /* ao abrir de novo: o aviso, a linha no painel e a cópia na pasta, em segundos */
    ok(a.bkRestauroAoAbrir() && /os dois lados estão juntos\. Entrou: 2 registros de estudo, 1 resumo e 1 cartão/.test(tx(a, "toast")) && !a.bkRestauroAoAbrir(), "J6e o aviso ao abrir: " + tx(a, "toast"));
    ok(/^✓ Juntado com o backup de celular-1d3, hoje.*Entrou: 2 registros/.test(a.bkPintarRestauro()) && a.$("btnBkRestVoltar") && a.bkjAcabou(), "J6f a linha no painel: " + a.bkPintarRestauro());
    /* a página recarregada: a primeira cópia vai para a pasta em 8 segundos; sem junção, em 2 minutos, como sempre */
    const guardado = {}; for (let i = 0; i < L.length; i++) guardado[L.key(i)] = L.getItem(L.key(i));
    const primeira = async (loja) => { const ts = [], r = rodar({ lojaInicial: loja, setTimeout: (f, ms) => ts.push(ms) }), n = r.api; r.janela.showDirectoryPicker = async () => P; n.bkaPastaLojaDefinir({ ler: async () => null, gravar: async () => {} }); ts.length = 0; n.bkaIniciar(); await new Promise((s) => setImmediate(s)); return ts; };
    const com = await primeira(guardado), sem = await primeira(Object.assign({}, guardado, { eac_bk_restauro: "" }));
    ok(com.indexOf(8000) >= 0 && sem.indexOf(8000) < 0 && sem.length, "J6h a cópia que o outro aparelho espera demora a sair: " + J([com, sem]));
    agora += MIN;
    const g = await a.bkaGravarAgora("depois de juntar"), meu = P.ler(PC25);
    ok(g.ok && !g.separado && g.nome === PC25 && meu.aparelho === "pc-gc2" && meu.linhagem[0].nome === CEL25 && meu.linhagem[0].de === cel.gerado && Object.keys(meu.descartados).sort().join() === "eac_questoes|q0,eac_resumos|r:d›t1", "J6g a cópia na pasta diz de onde veio e o que já foi visto: " + J([g, meu.linhagem, meu.descartados]));
    ok(P.arqs.get(CEL25).dados === arqCel, "J7a o arquivo do celular mudou");
    await a.bkaAvComparar();
    ok(/^Qual está mais avançado\?O app aberto agora/.test(tx(a, "bkaAvancado")) && !/Juntar os dois|Trazer as novidades/.test(tx(a, "bkaAvancado")), "J7b juntado, ainda oferece: " + tx(a, "bkaAvancado"));
    ok(!(await a.bkaProcurarMaisNovo()), "J7c o arquivo já juntado virou novidade de novo");
    const j2 = await a.bkjAbrir({ nome: CEL25, h: await P.getFileHandle(CEL25), quando: agora });
    ok(j2.estado === "nada" && /^Nada a trazer: o backup de celular-1d3/.test(tx(a, "bkjResp")) && a.$("btnBkjJuntar").hidden === true, "J7d abrir a junção de novo: " + tx(a, "bkjResp"));
    a.bkjFechar();

    /* o celular, com o app no estado do arquivo dele, traz as novidades: os dois terminam iguais, sem perguntar outra vez */
    const c = preparar(P, { ligado: true, pasta: "Backups", linhagem: cel.linhagem }), b = c.api;
    c.guarda.h = P;
    b.restaurarBackup(cel);
    c.L.setItem("eac_aparelho", "celular-1d3");
    c.L.setItem("eac_aparelho_id", "idcelular");
    b.matCarregar();
    await b.bkaIniciar();
    await b.bkaAvComparar();
    ok(/O backup de pc-gc2, de .*acrescenta 2 resumos\. E nada do que está aqui falta nele\.Trazer as novidades/.test(tx(b, "bkaAvancado")), "J7e no celular, o computador é que tem mais: " + tx(b, "bkaAvancado"));
    const jc = await b.$("btnBkaJuntar").onclick();
    ok(jc.estado === "pronto" && !b.bkjPerguntas(jc.inv.plano).length && jc.inv.base, "J7f o celular não pergunta o que o computador já decidiu: " + tx(b, "bkjCorpo"));
    ok(await b.$("btnBkjJuntar").onclick() === true, "J7g o celular não juntou: " + tx(b, "bkjResp"));
    /* a única diferença é a questão que a pessoa apagou no computador: juntar nunca apaga nada do outro */
    const fim = b.bkcComparar(b.bkcItens(b.montarBackup().dados), b.bkcItens(a.montarBackup().dados));
    ok(fim.traz.map((x) => x[0]).join() === "eac_questoes|q0" && !fim.falta.length, "J7h os dois não terminaram iguais: " + J([fim.traz.map((x) => x[0]), fim.falta.map((x) => x[0])]));
    agora += MIN;
    c.L.setItem("eac_bk_auto", J(Object.assign(b.bkaEstado(), { ligado: true })));
    const gc = await b.bkaGravarAgora("depois de juntar");
    ok(gc.ok && !gc.separado && gc.nome === CEL25, "J7i o celular grava a cópia dele: " + J(gc));
    await a.bkaAvComparar(); await b.bkaAvComparar();
    ok(/O app aberto agora\. Nenhum backup/.test(tx(a, "bkaAvancado")) && /O app aberto agora\. Nenhum backup/.test(tx(b, "bkaAvancado")), "J7j terminado, ninguém oferece mais nada: " + tx(a, "bkaAvancado") + " // " + tx(b, "bkaAvancado"));

    /* desfazer: exatamente como era */
    a.bkPintarRestauro();
    await a.$("btnBkRestVoltar").onclick();
    ok(a.$("dlgBkConf").open && a.$("btnBkConfJuntar").hidden === true, "J9a voltar ao estado de antes passa pela conferência, sem oferecer juntar");
    await conduzir(a, a.bkConfirmarRestauro());
    ok(J(a.montarBackup().dados) === foto, "J9b o estado de antes não voltou igual");
    /* o que a junção anotou saiu junto: o que é do celular pode ser juntado de novo */
    ok(!Object.keys(a.bkaEstado().descartados).length, "J9c desfeita a junção, as anotações dela ficaram: " + J(a.bkaEstado().descartados));
    /* na conferência de uma cópia de antes não se oferece juntar, nem quando ela tem algo que falta aqui */
    const velha = copia(partida); velha.dados.edital.eac_edital_diario = J([{ d: "2026-12-01", c: "D›T", n: "T", a: "feito", m: 5 }]);
    a.bkVoltarACopia({ quando: new Date(agora).toISOString(), bk: velha, chaves: ["eac_resumos"] });
    ok(a.$("btnBkConfJuntar").hidden === true && tx(a, "btnBkConfAplicar") === "Restaurar este backup", "J9d ofereceu juntar com a cópia de antes: " + tx(a, "btnBkConfAplicar"));
    a.$("dlgBkConf").close();
  }

  /* ---- J8: a escolha de lá ---- */
  const dupla = async (mexeCel, mexeAqui, est) => {
    agora = new Date(2026, 11, 25, 10, 0).getTime();      /* cada caso começa às 10h: o arquivo do dia é sempre o mesmo */
    const P = pasta(), r = preparar(P, est), a = r.api, antes = [];
    a.bkAntesLojaDefinir({ ler: async () => antes.slice(), gravar: async (l) => { antes.length = 0; l.forEach((x) => antes.push(x)); } });
    r.L.setItem("eac_resumos", J({ "d›t1": { topico: "t1", texto: "um\ndois\ntres", cartoes: "Pergunta um :: Resposta um", tocado: "2026-12-20T10:00:00Z" } }));
    a.matCarregar();
    await conduzir(a, a.bkaConectar());
    const cel = copia(P.ler(PC25));
    Object.assign(cel, { aparelho: "celular-1d3", registro: { eventos: [] }, linhagem: [{ de: cel.gerado, nome: PC25 }], gerado: new Date(agora + HORA).toISOString() });
    const rc = JSON.parse(cel.dados.material.eac_resumos); mexeCel(rc, cel); cel.dados.material.eac_resumos = J(rc);
    const ra = JSON.parse(r.L.getItem("eac_resumos")); mexeAqui(ra, r); r.L.setItem("eac_resumos", J(ra));
    a.matCarregar();
    agora += HORA;
    P.por(CEL25, cel, agora);
    return { P, a, L: r.L, r, antes, cel, abrir: async () => a.bkjAbrir({ nome: CEL25, h: await P.getFileHandle(CEL25), quando: agora }), resumos: () => JSON.parse(r.L.getItem("eac_resumos")) };
  };
  const linha3 = (tx3, h) => (x) => { x["d›t1"].texto = "um\ndois\n" + tx3; x["d›t1"].tocado = h; };
  {
    const d = await dupla(linha3("do celular", "2026-12-25T10:00:00Z"), linha3("do computador", "2026-12-25T11:00:00Z")), a = d.a;
    await d.abrir();
    const l = lados(a);
    l[1].onclick();
    ok(l[1].getAttribute("aria-checked") === "true" && l[0].getAttribute("aria-checked") === "false" && /✓ fica esta$/.test(l[1].textContent) && l[1].tabIndex === 0 && l[0].tabIndex === -1, "J8a tocar na outra versão a escolhe");
    l[1].onkeydown({ key: "ArrowLeft", preventDefault() {} });
    ok(l[0].getAttribute("aria-checked") === "true", "J8b as setas do teclado trocam a escolha");
    l[1].onclick();
    ok(await a.bkjConfirmar() === true && d.resumos()["d›t1"].texto === "um\ndois\ndo celular", "J8c a escolha de lá não valeu: " + J(d.resumos()));
    ok(/Entrou: 1 resumo$/.test(a.bkPintarRestauro()), "J8d o que entrou: " + a.bkPintarRestauro());
  }
  {
    /* fica a daqui, e nada mais havia a trazer: nada é regravado, e a versão de lá não volta como novidade */
    const d = await dupla(linha3("do celular", "2026-12-25T10:00:00Z"), linha3("do computador", "2026-12-25T11:00:00Z")), a = d.a, foto = J(a.montarBackup().dados);
    await d.abrir();
    ok(await a.bkjConfirmar() === true && J(a.montarBackup().dados) === foto && /Entrou: nada novo$/.test(a.bkPintarRestauro()), "J8e ficou a daqui: " + a.bkPintarRestauro());
    ok(!(await a.bkaProcurarMaisNovo()), "J8f a versão recusada voltou como novidade");
    /* só quando lá mudar outra vez */
    const rc = JSON.parse(d.cel.dados.material.eac_resumos); rc["d›t1"].texto = "um\ndois\ndo celular, de novo"; rc["d›t1"].tocado = "2026-12-25T18:00:00Z"; d.cel.dados.material.eac_resumos = J(rc);
    agora += HORA; d.cel.gerado = new Date(agora).toISOString();
    d.P.por(CEL25, d.cel, agora);
    const m = await a.bkaProcurarMaisNovo();
    ok(m && m.n === 1, "J8g a mudança nova de lá não apareceu: " + J(m && m.n));
  }

  {
    /* o que só lá mudou não é "só aqui": quem diz é a cópia de partida (o plano do edital não tem data) */
    const ed0 = { id: "e1", nome: "C", texto: "# C\n@ D :: 5\n+ T1 :: 5", progresso: {} }, muda = (s) => J([Object.assign(copia(ed0), { texto: ed0.texto + s })]);
    const d = await dupla(() => {}, () => {}), a = d.a;
    d.L.setItem("eac_editais", J([ed0]));
    agora += MIN; await a.bkaGravarAgora("teste", { forcar: true, gesto: true, ignorarMaisNovo: true });
    const base = d.P.ler(PC25), cel = copia(base);
    Object.assign(cel, { aparelho: "celular-1d3", linhagem: [{ de: base.gerado, nome: PC25 }], gerado: new Date(agora + HORA).toISOString() });
    cel.dados.edital.eac_editais = muda("\n+ T2 :: 4");
    agora += HORA; d.P.por(CEL25, cel, agora);
    let j = await d.abrir();
    ok(j.inv.base && !j.inv.falta.length && !a.bkjPerguntas(j.inv.plano).length && tx(a, "bkjTit") === "Trazer as novidades" && /Atualiza com o que mudou lá: mudança em 1 edital\./.test(tx(a, "bkjCorpo")) && !/Falta no outro aparelho/.test(tx(a, "bkjCorpo")), "J8h só lá mudou, e a janela disse que há algo só aqui: " + tx(a, "bkjTit") + " · " + tx(a, "bkjCorpo"));
    a.bkjFechar();
    /* mudou aqui também, e o outro já viu a versão daqui e preferiu a dele: não falta nada lá, e não se pergunta de novo */
    d.L.setItem("eac_editais", muda("\n+ T9 :: 1"));
    cel.descartados = { "eac_editais|e:e1": a.bkcItens(a.montarBackup().dados).get("eac_editais|e:e1").s };
    agora += HORA; d.P.por(CEL25, cel, agora);
    await a.bkaAvComparar();
    ok(/acrescenta mudança em 1 edital\. E nada do que está aqui falta nele/.test(tx(a, "bkaAvancado")), "J8i a versão que o outro já recusou conta como algo que falta nele: " + tx(a, "bkaAvancado"));
    await a.bkwAbrir();
    ok(!/Não tem o que entrou ou mudou aqui/.test(Array.from(a.$("bkwLista").children).filter((x) => /celular/.test(x.textContent)).map((x) => x.textContent).join()), "J8j na comparação de todos também");
    a.bkwFechar();
    j = await d.abrir();
    ok(!a.bkjPerguntas(j.inv.plano).length && await a.bkjConfirmar() === true && /T2 :: 4/.test(d.L.getItem("eac_editais")) && !/T9/.test(d.L.getItem("eac_editais")), "J8k perguntou o que o outro já decidiu: " + d.L.getItem("eac_editais"));
    /* restaurar (trocar tudo) também anota de onde o app veio, e o que lá já tinha sido recusado */
    await a.bkcVer({ nome: CEL25, h: await d.P.getFileHandle(CEL25) });
    await conduzir(a, a.bkConfirmarRestauro());
    const est = a.bkaEstado();
    ok(est.linhagem[0].nome === CEL25 && est.linhagem[0].de === cel.gerado && est.linhagem[1].nome === PC25 && J(est.descartados) === J(cel.descartados), "J8l o restauro não anotou a origem: " + J([est.linhagem, est.descartados]));
    ok(d.r.log().some((x) => x.indexOf("restaurado | ") === 0 && x.indexOf("de " + cel.gerado + " · " + CEL25) > 0), "J8m o registro do restauro não diz o arquivo");
  }

  /* ---- J18: desfazer, e poder juntar outra vez ---- */
  const nomeDe = (dono, dia) => "easyankicards-auto-" + dono + "-202612" + dia + ".json.gz";
  const estuda = (a, L, f) => { const R = JSON.parse(L.getItem("eac_resumos") || "{}"); f(R); L.setItem("eac_resumos", J(R)); a.matCarregar(); };
  const res = (n, texto) => (R) => { R["d›" + n] = { topico: n, texto, cartoes: "", tocado: new Date(agora).toISOString() }; };
  const linhaDe = (a, re) => Array.from(a.$("bkwLista").children).map((x) => x.textContent).filter((x) => re.test(x));
  /* os dias de dezembro como ESTE computador os escreve: "24/12" em português, "12/24" em inglês (o do GitHub) */
  const noDia = (...ds) => new RegExp(ds.map((d) => new Date(2026, 11, d).toLocaleDateString([], { day: "2-digit", month: "2-digit" }).replace(/\D/g, "\\$&")).join("|"));
  for (const comOrigem of [true, false]) {
    const m = " (" + (comOrigem ? "com" : "sem") + " cópia de partida)";
    agora = new Date(2026, 11, 24, 10, 0).getTime();
    const P = pasta(), r = preparar(P), a = r.api, L = r.L, antes = [];
    a.bkAntesLojaDefinir({ ler: async () => antes.slice(), gravar: async (l) => { antes.length = 0; l.forEach((x) => antes.push(x)); } });
    estuda(a, L, res("t1", "um\ndois"));
    await conduzir(a, a.bkaConectar());
    const PC24 = nomeDe("pc-gc2", "24"), CEL24 = nomeDe("celular-1d3", "24"), cel = copia(P.ler(PC24));
    Object.assign(cel, { aparelho: "celular-1d3", registro: { eventos: [] }, linhagem: comOrigem ? [{ de: cel.gerado, nome: PC24, desde: "" }] : [] });
    const rc = JSON.parse(cel.dados.material.eac_resumos);
    const noCelular = (nome, n) => { res(n, "do celular: " + n)(rc); cel.dados.material.eac_resumos = J(rc); cel.gerado = new Date(agora).toISOString(); P.por(nome, cel, agora); };
    agora += HORA; noCelular(CEL24, "t2");
    const foto = J(a.montarBackup().dados), abrir = async (nome) => a.bkjAbrir({ nome, h: await P.getFileHandle(nome), quando: P.arqs.get(nome).quando });
    agora += HORA; await abrir(CEL24);
    ok(await a.bkjConfirmar() === true && /d›t2/.test(L.getItem("eac_resumos")), "J18a não juntou" + m);
    /* 10 segundos depois a cópia com tudo junto já está na pasta */
    agora += 10000; ok((await a.bkaGravarAgora("depois de juntar")).ok && /d›t2/.test(P.ler(PC24).dados.material.eac_resumos), "J18b a cópia não saiu" + m);
    /* no dia seguinte a pessoa desfaz, e o celular criou mais um */
    agora = new Date(2026, 11, 25, 9, 0).getTime();
    const volta = antes[0];
    a.bkVoltarACopia(volta);
    ok(a.$("dlgBkConf").open && /resumos/.test(tx(a, "bkConfMuda")) && !/lápis/.test(tx(a, "bkConfMuda")), "J18b2 a conferência da volta fala das marcas do lápis, que não há" + m + ": " + tx(a, "bkConfMuda"));
    await conduzir(a, a.bkConfirmarRestauro());
    ok(J(a.montarBackup().dados) === foto, "J18c não voltou ao que era" + m);
    /* com novidade do outro por trazer, a cópia do dia vai para um arquivo à parte, como sempre */
    agora += MIN; const g = await a.bkaGravarAgora("periódico", { gesto: true, forcar: true });
    const d = (g.ok && P.ler(g.nome).desfeitos) || [];
    ok(d.length === 1 && d[0].de === volta.bk.gerado && a.bkcDesfeita(P.ler(PC24).gerado) && !a.bkcDesfeita(P.ler(g.nome).gerado), "J18c2 a cópia não diz o que o restauro desfez" + m + ": " + J(d));
    agora += HORA; noCelular(CEL25, "t4");
    agora += HORA;
    for (const [nome, n] of [[CEL24, 1], [CEL25, 2]]) {
      const j = await abrir(nome);
      ok(j.estado === "pronto" && J(a.bkjContar(j.inv.plano)) === J({ resumos: n }), "J18d desfeita a junção, " + nome.slice(-16, -8) + " não oferece os " + n + m + ": " + j.estado + " " + J(j.inv && a.bkjContar(j.inv.plano)));
      a.bkjFechar();
    }
    const mn = await a.bkaProcurarMaisNovo();
    ok(mn && mn.n === 2, "J18e o aviso do outro aparelho não voltou" + m + ": " + J(mn && mn.n));
    await a.bkaAvComparar();
    ok(/celular-1d3.* 2 resumos/.test(tx(a, "bkaAvancado")) && a.$("btnBkaJuntar"), "J18f o painel diz que não há nada a trazer" + m + ": " + tx(a, "bkaAvancado"));
    const frase = (meu) => a.bkcResposta([{ n: 1, nFalta: 0, novos: { resumos: 1 }, arqs: [{ aparelho: "pc-gc2", meu, quando: agora }] }]).txt;
    ok(/^O backup de pc-gc2 \(este aparelho\), de /.test(frase(true)) && /^O backup de pc-gc2, de /.test(frase(false)), "J18f2 a cópia deste aparelho parece ser de outro: " + frase(true));
    await a.bkwAbrir();
    const l24 = linhaDe(a, noDia(24));
    ok(l24.length === 1 && /2 cópias iguais entre si/.test(l24[0]) && /Acrescenta: 1 resumo/.test(l24[0]) && l24[0].indexOf("celular-1d3") < l24[0].indexOf("pc-gc2"), "J18g a lista: a cópia daqui que foi desfeita não prova que já passou por aqui" + m + ": " + l24.join(" || "));
    ok(linhaDe(a, /Acrescenta: 2 resumos/).length === 1, "J18h a lista, no arquivo de hoje" + m);
    a.bkwFechar();
    /* e junta de novo: desta vez fica */
    await abrir(CEL25);
    ok(await a.bkjConfirmar() === true && Object.keys(JSON.parse(L.getItem("eac_resumos"))).sort().join() === "d›t1,d›t2,d›t4", "J18i não juntou de novo" + m);
    for (const nome of [CEL24, CEL25]) { const j = await abrir(nome); ok(j.estado === "nada", "J18j juntado de novo, " + nome.slice(-16, -8) + " ainda oferece" + m + ": " + J(j.inv && a.bkjContar(j.inv.plano))); a.bkjFechar(); }
  }
  {
    /* trocar tudo pelo arquivo do outro apagou o que era só daqui: a cópia daqui o oferece de volta; o que a pessoa não quis, uma vez só */
    agora = new Date(2026, 11, 25, 10, 0).getTime();
    const P = pasta(), r = preparar(P), a = r.api, L = r.L;
    a.bkAntesLojaDefinir({ ler: async () => [], gravar: async () => {} });
    estuda(a, L, res("t1", "um\ndois"));
    await conduzir(a, a.bkaConectar());
    const cel = copia(P.ler(PC25)); Object.assign(cel, { aparelho: "celular-1d3", registro: { eventos: [] }, linhagem: [{ de: cel.gerado, nome: PC25, desde: "" }] });
    agora += HORA; const rc = JSON.parse(cel.dados.material.eac_resumos); res("t1", "um\nDOIS do celular")(rc); cel.dados.material.eac_resumos = J(rc); cel.gerado = new Date(agora).toISOString(); P.por(CEL25, cel, agora);
    agora += HORA; estuda(a, L, res("t1", "um\nDOIS do computador")); estuda(a, L, res("t9", "só do computador"));
    ok((await a.bkaGravarAgora("teste", { forcar: true, gesto: true, ignorarMaisNovo: true })).ok, "J18k a cópia daqui não saiu");
    const minha = copia(P.ler(PC25)), abrir = async () => a.bkjAbrir({ nome: PC25, h: await P.getFileHandle(PC25), quando: P.arqs.get(PC25).quando, meu: true });
    agora += HORA; await a.bkcVer({ nome: CEL25, h: await P.getFileHandle(CEL25) }); await conduzir(a, a.bkConfirmarRestauro());
    ok(!/d›t9/.test(L.getItem("eac_resumos")), "J18l o restauro não trocou tudo");
    P.por(PC25, minha, agora - HORA);
    agora += MIN;
    let j = await abrir();
    ok(j.estado === "pronto" && J(a.bkjContar(j.inv.plano)) === J({ resumos: 2 }) && a.bkjPerguntas(j.inv.plano).length === 1, "J18m o que o restauro apagou daqui não se oferece de volta: " + j.estado + " " + J(j.inv && a.bkjContar(j.inv.plano)));
    const l = lados(a).filter((x) => /do celular/.test(x.textContent))[0]; if (l) l.onclick();
    ok(await a.bkjConfirmar() === true && /só do computador/.test(L.getItem("eac_resumos")) && /DOIS do celular/.test(L.getItem("eac_resumos")), "J18n voltou o que tinha se perdido, e ficou a versão escolhida: " + L.getItem("eac_resumos"));
    j = await abrir();
    ok(j.estado === "nada", "J18o o que a pessoa não quis de volta foi oferecido outra vez: " + J(j.inv && a.bkjContar(j.inv.plano)));
    a.bkjFechar();
  }

  {
    /* o outro partiu de uma cópia daqui que depois um restauro desfez: ela não é o começo comum dos dois, e o que falta aqui aparece */
    agora = new Date(2026, 11, 24, 10, 0).getTime();
    const P = pasta(), r = preparar(P), a = r.api, L = r.L, PC24 = nomeDe("pc-gc2", "24");
    a.bkAntesLojaDefinir({ ler: async () => [], gravar: async () => {} });
    estuda(a, L, res("t1", "um"));
    await conduzir(a, a.bkaConectar());
    agora = new Date(2026, 11, 25, 9, 0).getTime();
    estuda(a, L, res("t5", "feito aqui, e desfeito por um restauro"));
    await a.bkaGravarAgora("teste", { forcar: true, gesto: true });
    const cel = copia(P.ler(PC25));
    agora += HORA;
    Object.assign(cel, { aparelho: "celular-1d3", registro: { eventos: [] }, linhagem: [{ de: cel.gerado, nome: PC25, desde: "" }], gerado: new Date(agora).toISOString() });
    P.por(CEL25, cel, agora);
    agora += HORA;
    await a.bkcVer({ nome: PC24, h: await P.getFileHandle(PC24) }); await conduzir(a, a.bkConfirmarRestauro());
    agora += MIN;
    const j = await a.bkjAbrir({ nome: CEL25, h: await P.getFileHandle(CEL25), quando: P.arqs.get(CEL25).quando });
    ok(!/d›t5/.test(L.getItem("eac_resumos")) && j.estado === "pronto" && J(a.bkjContar(j.inv.plano)) === J({ resumos: 1 }), "J18p o resumo que o restauro desfez, e o celular tem, foi dado como tirado pela pessoa: " + j.estado + " " + J(j.inv && a.bkjContar(j.inv.plano)));
    a.bkjFechar();
  }

  /* ---- J19: os arquivos antigos do outro aparelho ---- */
  {
    agora = new Date(2026, 11, 22, 10, 0).getTime();
    const P = pasta(), r = preparar(P), a = r.api, L = r.L, CEL = (d) => nomeDe("celular-1d3", d);
    a.bkAntesLojaDefinir({ ler: async () => [], gravar: async () => {} });
    const ed = (s) => J([{ id: "e1", nome: "C", texto: "# C\n@ D :: 5\n+ T1 :: " + s, progresso: {} }]);
    L.setItem("eac_editais", ed(1)); estuda(a, L, res("t1", "um"));
    await conduzir(a, a.bkaConectar());
    const cel = copia(P.ler(nomeDe("pc-gc2", "22")));
    Object.assign(cel, { aparelho: "celular-1d3", registro: { eventos: [] }, linhagem: [{ de: cel.gerado, nome: nomeDe("pc-gc2", "22"), desde: "" }] });
    /* o celular mudou o plano todo dia; no dia 24 passou um restauro lá, que apagou o resumo "t7" */
    const grava = (d, s, f) => { agora = new Date(2026, 11, d, 20, 0).getTime(); cel.dados.edital.eac_editais = ed(s); const R = JSON.parse(cel.dados.material.eac_resumos); if (f) f(R); cel.dados.material.eac_resumos = J(R); cel.gerado = new Date(agora).toISOString(); P.por(CEL(d), cel, agora); };
    grava(22, 2, res("t7", "apagado por um restauro"));
    cel.desfeitos = [{ de: "2026-12-22T14:00:00.000Z", ate: new Date(2026, 11, 23, 8, 0).toISOString() }];
    grava(23, 3, (R) => { delete R["d›t7"]; }); grava(24, 4); grava(25, 5);
    const abrir = async (d) => a.bkjAbrir({ nome: CEL(d), h: await P.getFileHandle(CEL(d)), quando: P.arqs.get(CEL(d)).quando });
    agora = new Date(2026, 11, 25, 21, 0).getTime();
    await abrir(25);
    ok(await a.bkjConfirmar() === true && /T1 :: 5/.test(L.getItem("eac_editais")), "J19a não juntou o de hoje: " + L.getItem("eac_editais"));
    ok(a.bkaEstado().linhagem[0].desde === cel.desfeitos[0].ate, "J19b a origem não diz desde quando a história de lá corre: " + J(a.bkaEstado().linhagem));
    /* os de 23 e 24 são passos antigos do que já está aqui; o do dia 22 é de antes do restauro de lá: o que só ele tem aparece */
    for (const d of [23, 24]) { const j = await abrir(d); ok(j.estado === "nada", "J19c o arquivo antigo do dia " + d + " parece ter novidade: " + J(j.inv && a.bkjContar(j.inv.plano))); a.bkjFechar(); }
    await a.bkwAbrir();
    ok(linhaDe(a, noDia(23, 24)).length >= 1 && !linhaDe(a, /celular/).some((x) => /T1/.test(x)) && linhaDe(a, /acrescenta▲/).length === 1 && noDia(22).test(linhaDe(a, /acrescenta▲/)[0]), "J19d na lista, só o do dia 22 acrescenta: " + linhaDe(a, /celular/).join(" || "));
    a.bkwFechar();
    const j = await abrir(22);
    ok(j.estado === "pronto" && (a.bkjContar(j.inv.plano) || {}).resumos === 1, "J19e o que o restauro apagou lá não aparece: " + J(j.inv && a.bkjContar(j.inv.plano)));
    /* contra uma cópia mais nova que ele, o plano antigo passaria por mudança e trocaria o de hoje sem perguntar */
    ok(!(j.inv.base && j.inv.base.edital && /T1 :: 5/.test(j.inv.base.edital.eac_editais || "")), "J19f a cópia de partida é mais nova que o arquivo");
    const p = a.bkjPerguntas(j.inv.plano);
    ok(await a.bkjConfirmar() === true && /T1 :: 5/.test(L.getItem("eac_editais")) && /apagado por um restauro/.test(L.getItem("eac_resumos")), "J19g o plano antigo passou por cima do de hoje: " + p.length + " pergunta(s) · " + L.getItem("eac_editais"));
  }

  for (const caso of ["registro", "registro desfeito", "estado"]) {
    /* o que veio antes do último restauro também já passou por aqui (e os passos antigos dele): quem sabe é o registro, até a 19.333.0, e
     * o estado, desde a 19.335.0. Mas o que veio e um restauro desfez volta a ser novidade */
    const T = (d, h) => new Date(2026, 11, d, h, 0).getTime(), iso = (d, h) => new Date(T(d, h)).toISOString();
    agora = T(20, 10);
    const P = pasta(), r = preparar(P), a = r.api, L = r.L, CEL = (d) => nomeDe("celular-1d3", d);
    a.bkAntesLojaDefinir({ ler: async () => [], gravar: async () => {} });
    estuda(a, L, res("t1", "um"));
    await conduzir(a, a.bkaConectar());
    const cel = copia(P.ler(nomeDe("pc-gc2", "20")));
    Object.assign(cel, { aparelho: "celular-1d3", registro: { eventos: [] }, linhagem: [] });
    for (const d of [21, 22]) {
      agora = T(d, 20);
      const R = JSON.parse(cel.dados.material.eac_resumos); res("t1", "do celular, no dia " + d)(R); cel.dados.material.eac_resumos = J(R); cel.gerado = iso(d, 20);
      P.por(CEL(d), cel, agora);
    }
    /* no dia 23, às 9h, o do dia 22 foi trazido para cá; às 15h, outro arquivo entrou no lugar de tudo */
    const outro = copia(P.ler(nomeDe("pc-gc2", "20"))), R2 = JSON.parse(outro.dados.material.eac_resumos);
    res("t1", "de um arquivo salvo à mão")(R2); R2["d›t1"].tocado = iso(20, 12); outro.dados.material.eac_resumos = J(R2);
    outro.gerado = caso === "registro desfeito" ? iso(23, 8) : iso(23, 14); outro.aparelho = ""; outro.linhagem = []; outro.registro = { eventos: [] };
    if (caso === "estado") {
      agora = T(23, 9); await a.bkcVer({ nome: CEL(22), h: await P.getFileHandle(CEL(22)) }); await conduzir(a, a.bkConfirmarRestauro());
      agora = T(23, 15); await a.bkLerArquivo({ name: "a-mao.json", text: async () => J(outro) }); await conduzir(a, a.bkConfirmarRestauro());
    } else {
      const ev = (q, de) => ({ d: q.slice(0, 10), h: q.slice(11, 19), tipo: "BACKUP", msg: "restaurado", extra: "70 chaves, de " + de });
      a.registroAtual().push(ev(iso(23, 9), iso(22, 20)), ev(iso(23, 15), outro.gerado));
      a.restaurarBackup(outro); a.matCarregar();
    }
    agora = T(24, 10);
    const espera = caso === "registro desfeito" ? "pronto" : "nada";
    for (const d of [21, 22]) {
      const j = await a.bkjAbrir({ nome: CEL(d), h: await P.getFileHandle(CEL(d)), quando: P.arqs.get(CEL(d)).quando });
      ok(/salvo à mão/.test(L.getItem("eac_resumos")) && j.estado === espera, "J19j " + caso + ", dia " + d + ": " + j.estado + " " + J(j.inv && a.bkjContar(j.inv.plano)));
      a.bkjFechar();
    }
    await a.bkwAbrir();
    ok(linhaDe(a, /celular.*acrescenta▲/).length === (espera === "nada" ? 0 : 2), "J19k " + caso + ", na lista: " + linhaDe(a, /celular/).join(" || "));
    a.bkwFechar();
  }
  {
    /* sem saber de onde veio (o app de antes da 19.335.0): a prova de que já passou por aqui está nas cópias daqui da época do arquivo, e
     * não só nas mais novas */
    agora = new Date(2026, 11, 10, 10, 0).getTime();
    const P = pasta(), r = preparar(P), a = r.api, L = r.L, CEL = nomeDe("celular-1d3", "12");
    estuda(a, L, res("t1", "um"));
    await conduzir(a, a.bkaConectar());
    const cel = copia(P.ler(nomeDe("pc-gc2", "10")));
    for (let d = 11; d <= 22; d++) {
      agora = new Date(2026, 11, d, 21, 0).getTime();
      estuda(a, L, res("t1", d === 13 ? "do dia 12, no celular" : "versão do dia " + d));
      P.por(nomeDe("pc-gc2", String(d)), a.montarBackup(), agora);
    }
    agora = new Date(2026, 11, 12, 22, 0).getTime();
    Object.assign(cel, { aparelho: "celular-1d3", registro: { eventos: [] }, linhagem: [], gerado: new Date(agora).toISOString() });
    const rc = JSON.parse(cel.dados.material.eac_resumos); res("t1", "do dia 12, no celular")(rc); cel.dados.material.eac_resumos = J(rc);
    P.por(CEL, cel, agora);
    agora = new Date(2026, 11, 23, 10, 0).getTime();
    const j = await a.bkjAbrir({ nome: CEL, h: await P.getFileHandle(CEL), quando: P.arqs.get(CEL).quando });
    ok(j.estado === "nada", "J19h o que já esteve aqui, dias atrás, parece novidade: " + J(j.inv && [a.bkjContar(j.inv.plano), j.inv.lidas]));
    a.bkjFechar();
    /* a rotina do dia apagou uma cópia com a lista aberta: ela some da lista, sem parecer estragada; a estragada continua dita */
    const some = nomeDe("pc-gc2", "11"), ruim = nomeDe("pc-gc2", "14"), abre = P.getFileHandle.bind(P);
    P.arqs.get(ruim).dados = new Uint8Array([1, 2, 3]);
    const ent = P.entries.bind(P);
    P.entries = async function* () { for await (const [n, h] of ent()) yield [n, n === some ? Object.assign({}, h, { getFile: async () => { if (P.leu) throw Object.assign(new Error("sumiu"), { name: "NotFoundError" }); P.leu = 1; return h.getFile(); } }) : h]; };
    await a.bkwAbrir();
    const li = Array.from(a.$("bkwLista").children).map((x) => x.textContent);
    ok(!li.some((x) => noDia(11).test(x)) && li.filter((x) => /não abriu/.test(x)).length === 1 && noDia(14).test(li.filter((x) => /não abriu/.test(x))[0]), "J19i a cópia apagada pela rotina apareceu como estragada: " + li.filter((x) => /não abriu/.test(x) || noDia(11).test(x)).join(" || "));
    a.bkwFechar();
  }

  /* ---- J10: o que dá errado não perde nada ---- */
  {
    /* a prova recusa (a mesma resposta, com outro conteúdo e hora mais nova: trocar seria perder a daqui) */
    const q = (resp, em) => J([{ id: "qx", enunciado: "e", gabarito: "C", tentativas: [{ q: "2026-12-01T10:00:00Z", resp, acertou: true, em }], criado: "2026-12-01T09:00:00Z", tocado: em }]);
    const d = await dupla((rc, cel) => { cel.dados.material.eac_questoes = q("E", "2026-12-25T10:00:00Z"); }, (ra, r) => { r.L.setItem("eac_questoes", q("C", "2026-12-24T10:00:00Z")); r.api.qsCarregar && r.api.qsCarregar(); }), a = d.a, foto = J(a.montarBackup().dados);
    await d.abrir();
    const r = await a.bkjConfirmar();
    ok(r === false && /Parei antes de gravar, e nada mudou: 1 item daqui ficaria de fora/.test(tx(a, "bkjResp")) && J(a.montarBackup().dados) === foto && !d.antes.length && d.r.janela.location.recargas === 0, "J10a o resultado que perderia algo foi gravado: " + r + " · " + tx(a, "bkjResp"));
    ok(d.r.api.registroAtual().some((x) => x.tipo === "BLOQUEIO" && /junção recusada/.test(x.msg) && /perdeu resposta: eac_questoes\|qx/.test(x.extra)), "J10b o registro não diz o porquê");
  }
  {
    /* sem conseguir guardar a cópia de antes: só com o sim */
    const d = await dupla(linha3("do celular", "2026-12-25T10:00:00Z"), () => {}), a = d.a, foto = J(a.montarBackup().dados);
    a.bkAntesLojaDefinir({ ler: async () => [], gravar: async () => { throw new Error("sem espaço"); } });
    await d.abrir();
    let p = a.bkjConfirmar(), feito = null; p.then((x) => { feito = x; });
    for (let i = 0; i < 60 && !/sem espaço/.test(tx(a, "uiModalMsg")); i++) await new Promise((s) => setImmediate(s));
    ok(/Não consegui guardar uma cópia .*sem espaço/.test(tx(a, "uiModalMsg")), "J10c não avisou que ficaria sem volta: " + tx(a, "uiModalMsg"));
    a._uiFechar(false);
    await p;
    ok(feito === false && J(a.montarBackup().dados) === foto && a.bkjAtual().estado === "pronto", "J10d com o não, juntou mesmo assim");
    p = conduzir(a, a.bkjConfirmar());
    ok((await p).r === true && d.resumos()["d›t1"].texto === "um\ndois\ndo celular", "J10e com o sim, não juntou");
  }
  {
    /* falta espaço no meio da gravação: volta tudo, e a tela diz */
    const d = await dupla((rc) => { linha3("do celular", "2026-12-25T10:00:00Z")(rc); rc["d›t9"] = { topico: "t9", texto: "novo", cartoes: "", tocado: "2026-12-25T10:00:00Z" }; }, () => {}), a = d.a, foto = J(a.montarBackup().dados);
    await d.abrir();
    const por = d.L.setItem;
    d.L.setItem = function (k, v) { if (k === "eac_resumos" && /do celular/.test(v)) { const e = new Error("quota exceeded"); e.name = "QuotaExceededError"; throw e; } return por.call(this, k, v); };
    const { r, msgs } = await conduzir(a, a.bkjConfirmar());
    d.L.setItem = por;
    ok(r === false && msgs.some((m) => /^Nada foi alterado\. Erro ao juntar/.test(m)) && J(a.montarBackup().dados) === foto && d.r.janela.location.recargas === 0, "J10f a falha no meio: " + r + " · " + msgs.join(" / "));
    ok(/^✗ Junção recusada/.test(a.bkPintarRestauro()) && a.bkjAtual().estado === "pronto" && d.r.log().some((x) => /^junção recusada/.test(x)), "J10g o painel e o registro dizem: " + a.bkPintarRestauro());
  }

  /* ---- J11: o app mudou com a janela aberta ---- */
  {
    const d = await dupla(linha3("do celular", "2026-12-25T10:00:00Z"), () => {}), a = d.a;
    const j = await d.abrir();
    ok(!a.bkjPerguntas(j.inv.plano).length, "J11a só lá mudou: não há o que perguntar");
    const ra = d.resumos(); linha3("mudei agora", "2026-12-25T20:00:00Z")(ra); d.L.setItem("eac_resumos", J(ra)); a.matCarregar();
    const r = await a.bkjConfirmar();
    ok(r === false && /O app mudou enquanto esta janela estava aberta/.test(tx(a, "bkjResp")) && lados(a).length === 2 && d.resumos()["d›t1"].texto === "um\ndois\nmudei agora", "J11b gravou por cima do que mudou agora: " + r + " · " + tx(a, "bkjResp"));
    ok(await a.bkjConfirmar() === true && d.resumos()["d›t1"].texto === "um\ndois\nmudei agora", "J11c vista a pergunta, junta com a escolha");
    /* e o que mudou sem criar pergunta entra na conta */
    const e = await dupla(linha3("do celular", "2026-12-25T10:00:00Z"), () => {});
    await e.abrir();
    const rb = e.resumos(); rb["d›t5"] = { topico: "t5", texto: "criado agora", cartoes: "", tocado: "2026-12-25T20:00:00Z" }; e.L.setItem("eac_resumos", J(rb)); e.a.matCarregar();
    ok(await e.a.bkjConfirmar() === true && e.resumos()["d›t5"] && e.resumos()["d›t1"].texto === "um\ndois\ndo celular", "J11d o que foi criado com a janela aberta se perdeu: " + J(e.resumos()));
    for (const [quantas, juntou] of [[1, true], [9, false]]) {
      /* a cópia de antes se grava, e nesse meio o resumo daqui muda (o mesmo item: a última prova, pelos códigos, não o veria) */
      const f = await dupla((rc) => { rc["d›t9"] = { topico: "t9", texto: "do celular", cartoes: "", tocado: "2026-12-25T10:00:00Z" }; }, () => {}), copias = [];
      let vez = 0;
      f.a.bkAntesLojaDefinir({ ler: async () => copias.slice(), gravar: async (l) => {
        copias.length = 0; l.forEach((x) => copias.push(x));
        if (vez < quantas) { vez++; const rc = f.resumos(); rc["d›t1"].texto = "um\ndois\nmudou " + vez; f.L.setItem("eac_resumos", J(rc)); f.a.matCarregar(); }
      } });
      await f.abrir();
      const r2 = await f.a.bkjConfirmar(), t1 = f.resumos()["d›t1"].texto;
      if (juntou) ok(r2 === true && t1 === "um\ndois\nmudou 1" && f.resumos()["d›t9"] && /mudou 1/.test(copias[0].bk.dados.material.eac_resumos), "J11e o que mudou enquanto a cópia se gravava se perdeu: " + r2 + " · " + J(t1) + " · " + copias.length);
      else ok(r2 === false && vez === 2 && t1 === "um\ndois\nmudou 2" && !f.resumos()["d›t9"] && f.r.janela.location.recargas === 0 && /não para de mudar.*nada foi juntado/.test(tx(f.a, "bkjResp")) && tx(f.a, "bkjResp").indexOf("toque de novo em “" + f.a.$("btnBkjJuntar").textContent + "”") > 0 && f.a.bkjAtual().estado === "pronto", "J11f o app não para de mudar: " + r2 + " · " + vez + " · " + J(t1) + " · " + tx(f.a, "bkjResp"));
    }
  }

  /* ---- J12: arquivo escolhido à mão, sem pasta ---- */
  {
    const r = preparar(pasta()), a = r.api, bk = copia(a.montarBackup());
    bk.aparelho = "celular-1d3"; bk.gerado = "2026-12-25T12:00:00.000Z"; bk.dados.material.eac_questoes = QS(33);
    r.L.setItem("eac_texto", "A bancada :: um cartão\nSó aqui :: x");
    await a.bkLerArquivo({ name: "easyankicards-20261225-0900.json", text: async () => J(bk) });
    ok(/Backup salvo à mão · celular-1d3/.test(tx(a, "bkConfOrigem")) && a.$("btnBkConfJuntar").hidden === false && /btn-azul/.test(a.$("btnBkConfJuntar").className) && tx(a, "btnBkConfAplicar") === "Trocar tudo por este" && /cinza/.test(a.$("btnBkConfAplicar").className), "J12a a conferência oferece juntar: " + tx(a, "bkConfOrigem") + " · " + tx(a, "btnBkConfAplicar"));
    const j = await a.$("btnBkConfJuntar").onclick();
    ok(!a.$("dlgBkConf").open && a.$("dlgBkJuntar").open && j.estado === "pronto" && /Entra aqui: 3 questões\./.test(tx(a, "bkjCorpo")) && /algo que você apagou aqui pode voltar/.test(tx(a, "bkjCorpo")), "J12b sem cópia de partida, avisa: " + tx(a, "bkjCorpo"));
    ok(await a.bkjConfirmar() === true && JSON.parse(r.L.getItem("eac_questoes")).length === 33 && /Só aqui/.test(r.L.getItem("eac_texto")), "J12c juntou: " + r.L.getItem("eac_texto"));
    /* igual ao app, ou sem nada que falte aqui: a conferência é a de sempre */
    await a.bkLerArquivo({ name: "igual.json", text: async () => J(a.montarBackup()) });
    ok(a.$("btnBkConfJuntar").hidden === true, "J12d ofereceu juntar um backup igual ao app");
    a.$("dlgBkConf").close();
    /* o arquivo estragado: a janela diz, e nada muda */
    const jx = await a.bkjAbrir({ nome: "x.json", h: { getFile: async () => ({ name: "x.json", text: async () => "não é um backup", arrayBuffer: async () => new TextEncoder().encode("não é um backup").buffer }) } });
    ok(jx.estado === "erro" && /^Não deu para comparar agora/.test(tx(a, "bkjResp")) && a.$("btnBkjJuntar").hidden === true, "J12e o arquivo estragado: " + tx(a, "bkjResp"));
    a.bkjFechar();
    ok(!a.$("dlgBkJuntar").open && a.bkjAtual() === null, "J12f a janela não fechou");
  }

  /* ---- J12g: o app sem nada: restaurar, que traz também os ajustes de tela ---- */
  {
    const P = pasta(), r = rodar(), a = r.api;
    a.bkaRelogioDefinir(() => agora);
    a.bkaPastaLojaDefinir({ ler: async () => null, gravar: async () => {} });
    r.janela.showDirectoryPicker = async () => P;
    a.bkIniciar();
    const outro = preparar(pasta());
    P.por(CEL25, outro.api.montarBackup(), agora);
    await conduzir(a, a.bkaConectar());
    await a.bkaAvComparar();
    ok(a.$("btnBkaVerMaisNovo") && !a.$("btnBkaJuntar"), "J12g o app vazio oferece juntar em vez de restaurar: " + tx(a, "bkaAvancado"));
  }

  /* ---- J14: as marcas do lápis ---- */
  {
    const m = (motivo, q, aberto) => ({ tracos: [{ pontos: [[1, 2], [3, 4]] }], motivo, salvo: q, aberto: aberto || q }), A = "2026-12-20T10:00:00Z", N = "2026-12-24T10:00:00Z";
    const deLa = { qA: m("errou", A, N), qB: m("chute", N), qD: m("pedido", N) };
    const d = await dupla((rc, cel) => { cel.dados.material.eac_tinta = J(deLa); }, (ra, r) => r.api.tnRestaurarTudo({ qA: m("errou", A), qC: m("pedido", N), qD: m("errou", A) })), a = d.a;
    const marcas = () => JSON.parse(a.bkCopiaCompleta().dados.material.eac_tinta);
    ok(!a.montarBackup().dados.material.eac_tinta, "J14a a opção de levar as marcas está ligada, e o caso não vale");
    const j = await d.abrir();
    ok(j.inv.cand.map((x) => x[0]).sort().join() === "eac_tinta|qB,eac_tinta|qD" && !j.inv.falta.length, "J14b só abrir a questão não é novidade, e a marca que não viaja não falta no outro: " + J([j.inv.cand.map((x) => x[0]), j.inv.falta.map((x) => x[0])]));
    ok(await a.bkjConfirmar() === true && Object.keys(marcas()).sort().join() === "qA,qB,qC,qD" && marcas().qC.motivo === "pedido" && marcas().qD.motivo === "pedido", "J14c juntar trocou as marcas daqui pelas de lá: " + J(Object.keys(marcas())));
    await a.bkaAvComparar();
    ok(/O app aberto agora\. Nenhum backup/.test(tx(a, "bkaAvancado")), "J14d juntadas, viram novidade de novo: " + tx(a, "bkaAvancado"));
    a.tnBackupDefinir(true);
    await a.bkaAvComparar();
    ok(/Não tem o que entrou ou mudou aqui: 1 outro registro/.test((await a.bkwAbrir(), tx(a, "bkwLista"))), "J14e com a opção ligada dos dois lados, a marca que só há aqui conta: " + tx(a, "bkwLista"));
    a.bkwFechar();
  }

  /* ---- J15: o que não carregou ---- */
  const figura = (id) => ({ id, d: "data:image/png;base64,AAAA", w: 1, h: 1, t: "2026-12-25T10:00:00Z" });
  const disco = (itens) => {
    const D = new Map((itens || []).map((f) => [f.id, f])), l = { D, recusa: false, gravou: 0 }, por = (L) => L.forEach((f) => D.set(f.id, copia(f)));
    const passa = async (fn) => { if (l.recusa) throw new Error("QuotaExceededError"); fn(); l.gravou++; return true; };
    return Object.assign(l, { lerTudo: async () => { if (l.cega) throw new Error("banco com defeito"); return [...D.values()]; }, por: (L) => passa(() => por(L)), apagar: (ids) => passa(() => ids.forEach((i) => D.delete(i))), trocar: (L) => passa(() => { D.clear(); por(L); }) });
  };
  {
    const loja = disco([figura("f1"), figura("f2")]);
    loja.cega = true;
    const d = await dupla((rc, cel) => { cel.dados.material.eac_figuras = J([figura("f9")]); }, () => {}), a = d.a, foto = J(a.montarBackup().dados);
    a.figLojaDefinir(loja);
    await a.idbGuardaComecar("figuras", () => loja.lerTudo(), false);
    const j = await d.abrir();
    ok(j.estado === "erro" && /não consegui ler as figuras das questões neste navegador, e juntar assim poderia apagar/.test(tx(a, "bkjResp")) && a.$("btnBkjJuntar").hidden === true && await a.bkjConfirmar() === false, "J15a com as figuras sem abrir, a junção seguiu: " + tx(a, "bkjResp"));
    ok(loja.D.size === 2 && !loja.gravou && J(a.montarBackup().dados) === foto, "J15b as figuras guardadas foram trocadas pelas de lá");
    a.bkjFechar();
    /* restaurar: a cópia de antes sairia sem elas, e a pessoa é avisada antes */
    let e = null;
    try { await a.bkGuardarAntes("teste"); } catch (x) { e = x; }
    ok(e && /as figuras das questões/.test(e.message), "J15c a cópia de antes saiu como completa sem as figuras: " + (e && e.message));
  }

  /* ---- J16: o banco recusa gravar no fim ---- */
  const fato = (i) => ({ id: "q|" + i, k: "q", t: "2026-12-2" + i + "T10:00:00Z", d: "2026-12-2" + i, qid: "q" + i, ok: true });
  {
    const loja = disco([fato(1), fato(2)]);
    const d = await dupla((rc, cel) => { rc["d›t9"] = { topico: "t9", texto: "novo", cartoes: "", tocado: "2026-12-25T10:00:00Z" }; cel.dados.material.eac_fatos = J([fato(1), fato(2), fato(3)]); }, () => {}), a = d.a;
    a.fatosLojaDefinir(loja);
    a.fatosDefinirTudo([fato(1), fato(2)]);
    await a.bkAguardarGravacoes();
    const foto = J(a.montarBackup().dados);
    await d.abrir();
    loja.recusa = true;
    const x = await conduzir(a, a.bkjConfirmar());
    ok(x.r === false && x.msgs.some((m) => /^Nada foi alterado\. Erro ao juntar: o navegador não guardou o livro de fatos/.test(m)) && d.r.janela.location.recargas === 0, "J16a o banco recusou e a tela disse que juntou: " + x.r + " · " + x.msgs.join(" / "));
    ok(J(a.montarBackup().dados) === foto && !d.resumos()["d›t9"] && loja.D.size === 2, "J16b ficou uma parte de cada lado: " + J([d.resumos(), loja.D.size]));
    ok(/^✗ Junção recusada/.test(a.bkPintarRestauro()) && a.bkjAtual().estado === "pronto" && !Object.keys(a.bkaEstado().linhagem || {}).length, "J16c anotou uma junção que não houve: " + a.bkPintarRestauro());
    /* com espaço de novo, o mesmo toque junta */
    loja.recusa = false;
    ok(await a.bkjConfirmar() === true && loja.D.size === 3 && d.resumos()["d›t9"], "J16d com espaço, não juntou");
    /* restaurar tem a mesma proteção */
    const antes = J(a.montarBackup().dados);
    d.cel.dados.material.eac_fatos = J([fato(1)]);
    loja.recusa = true;
    await a.bkLerArquivo({ name: "x.json", text: async () => J(d.cel) });
    const y = await conduzir(a, a.bkConfirmarRestauro());
    ok(y.msgs.some((m) => /o navegador não guardou o livro de fatos/.test(m)) && !y.msgs.some((m) => /Backup restaurado/.test(m)) && J(a.montarBackup().dados) === antes && loja.D.size === 3, "J16e o restauro que o banco recusou: " + y.msgs.join(" / "));
    /* recusou na ida uma gaveta, e na volta outra, que já tinha gravado: aí sim ficou misturado, e o erro diz */
    const fig = disco([figura("f1")]);
    a.figLojaDefinir(fig);
    fig.trocar = async (L) => { if (fig.gravou++) throw new Error("QuotaExceededError"); fig.D.clear(); L.forEach((f) => fig.D.set(f.id, f)); return true; };
    let e = null;
    try { await a.bkGravarConferido({ app: "EasyAnkiCards", dados: { material: { eac_fatos: J([fato(5)]), eac_figuras: J([figura("f7")]) } } }); } catch (z) { e = z; }
    ok(e && e.tipo === "banco" && e.desfeito === false, "J16f a volta que falhou foi dita como feita: " + J(e && [e.tipo, e.desfeito]));
  }

  /* ---- J17: a última prova, a fila cheia e o que não abre ---- */
  {
    const r = preparar(pasta()), a = r.api, foto = J(a.montarBackup().dados), novo = { app: "EasyAnkiCards", dados: { cartoes: { eac_texto: "Outro :: x" }, edital: { eac_editais: "[]" } } };
    let e = null, viu = null;
    try { await a.bkGravarConferido(novo, { prova: (antes, agora) => { viu = [antes.cartoes.eac_texto, agora.cartoes.eac_texto]; return ["eac_texto|x"]; } }); } catch (x) { e = x; }
    ok(e && e.tipo === "prova" && e.desfeito !== false && e.chave === "eac_texto|x" && J(viu) === J(["A bancada :: um cartão", "Outro :: x"]) && J(a.montarBackup().dados) === foto, "J17a a prova não passou e o app não voltou: " + J([e && e.tipo, viu]));
    ok(await a.bkGravarConferido(novo, { prova: () => [] }) === 2 && r.L.getItem("eac_texto") === "Outro :: x", "J17b com a prova boa, não gravou");
    const dd = (l) => ({ cartoes: { eac_texto: l } });
    ok(a.bkjSumiram({ feitos: [] }, dd("Um :: 1\nDois :: 2"), dd("Um :: 1")).join() === "eac_texto|Dois :: 2" && !a.bkjSumiram({ feitos: [{ sai: ["eac_texto|Dois :: 2"] }] }, dd("Um :: 1\nDois :: 2"), dd("Um :: 1")).length
      && a.bkjSumiram({ feitos: [{ sai: ["eac_texto|Dois :: 2"] }], foram: ["eac_texto|Dois :: outra"] }, dd("Um :: 1\nDois :: 2"), dd("Um :: 1")).join() === "eac_texto|Dois :: outra", "J17c o que sumiu do app gravado");
    const prop = (i, l) => ({ id: l + i, tipo: "ajuda", estado: "pendente", comando: "x", itens: [{ k: i }], criado: "2026-12-2" + (i % 5) + "T10:00:00Z" }), cheia = Array.from({ length: 298 }, (_, i) => prop(i, "a"));
    let R = juntar({ eac_esteira: [prop(1, "o"), prop(2, "o"), prop(3, "o")] }, { eac_esteira: cheia }, null);
    limpo(R, "J17d");
    ok(pega(R, "eac_esteira").length === 300 && pega(R, "eac_esteira").filter((x) => x.id[0] === "a").length === 298, "J17d a fila cheia: as propostas daqui ficam todas: " + pega(R, "eac_esteira").length);
    R = juntar({ eac_editais: [{ id: "e9", nome: "Z", texto: "# Z\n@ D :: 5\n+ T :: 5" }] }, { eac_editais: "[{\"id\":\"e1\",\"nome\":\"C\"" }, null);
    ok(R.problemas.join() === "não abre aqui: eac_editais" && !R.dados.edital, "J17e a lista de editais daqui, com defeito, foi trocada pela de lá: " + J(R));
  }

  /* ---- J13: os textos ---- */
  {
    const i = require("fs").readFileSync(require("path").join(__dirname, "..", "docs", "i18n.js"), "utf8");
    const ks = new Set(Array.from(i.matchAll(/^ {2}"((?:bkj_|bkw_juntar|bkw_trocar|bka_av_juntar)[a-z0-9_]*)":/gm), (x) => x[1]));
    ok(ks.size > 50, "J13a poucas chaves achadas: " + ks.size);
    ks.forEach((k) => ["pt", "en"].forEach((l) => { api.setLanguage(l); ok(api.t(k) && api.t(k) !== k, "J13 falta " + k + " em " + l); }));
    api.setLanguage("pt");
    /* todo texto que a janela usa existe */
    const js = require("fs").readFileSync(require("path").join(__dirname, "..", "docs", "backup-juntar.js"), "utf8");
    Array.from(js.matchAll(/(?:\bt|estN)\((?:[^"()]*\? )?"(bkj_[a-z0-9_]+)"(?: : "(bkj_[a-z0-9_]+)")?/g)).forEach((m) => [m[1], m[2]].filter(Boolean).forEach((k) => ok(ks.has(k) || k === "bkj_p_", "J13b a janela usa um texto que não existe: " + k)));
    ["cartoes", "resumos", "editais", "leis", "juris", "questoes", "gabarito"].forEach((k) => ok(ks.has("bkj_p_" + k), "J13c falta o nome da pergunta sobre " + k));
  }
  return falhas;
}
module.exports = { testes };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "ok"); process.exit(f.length ? 1 : 0); });
