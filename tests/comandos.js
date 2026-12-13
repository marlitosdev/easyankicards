/* =====================================================================
 * OS COMANDOS PARA AGENTES — window.eac (19.280.0)
 *
 * O QUE PRECISA SER VERDADE:
 *  1. A lista é a mesma que está documentada no AGENTS.md: cada comando tem descrição, esquema JSON e diz se altera.
 *  2. Argumento errado nunca passa calado: comando desconhecido, argumento a mais, a menos ou do tipo errado voltam
 *     { ok: false, erro } — e nada lança exceção para fora.
 *  3. Simular NÃO MUDA NADA. Executar um comando que altera guarda antes a cópia completa (bkGuardarAntes); se a cópia
 *     não sai, o comando é recusado e nada muda.
 *  4. Texto que não forma cartão/questão é recusado, sem mexer em nada; questões repetidas não entram de novo.
 *  5. Com { perguntar: true }, "Cancelar" não aplica; "OK" aplica.
 *  6. Duas escritas ao mesmo tempo entram as duas, na ordem.
 *  7. A tela ("Colar mais") e o comando usam a MESMA bancadaAnexar.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

const EDITAL = [
  "# Concurso Teste | prova: 2027-03-14 | horas: 20",
  "@ Direito Tributário :: 10q", "+ Princípios :: 5", "+ Impostos da União :: 3",
  "@ Português :: 5q", "+ Crase :: 2",
].join("\n");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };

  /* uma loja de "cópias de antes" em memória, para contar quantas foram tiradas */
  const lojaAntes = (falhar) => {
    const L = { copias: [], ler: async () => L.copias, gravar: async (l) => { if (falhar) throw new Error("disco cheio"); L.copias = l; } };
    return L;
  };
  const preparar = (opc) => {
    const r = rodar({ lojaInicial: Object.assign({
      eac_editais: JSON.stringify([{ id: "ed1", nome: "Concurso Teste", texto: EDITAL, progresso: {} }]),
      eac_edital_atual: "ed1",
      eac_edital_diario: JSON.stringify([
        { d: "2026-12-01", c: "direito tributário›princípios", n: "Princípios", disc: "Direito Tributário", m: 40, a: "estudo" },
        { d: "2026-12-10", c: "português›crase", n: "Crase", disc: "Português", m: 25, a: "revisão" },
      ]),
    }, (opc && opc.loja) || {}) });
    const antes = lojaAntes(opc && opc.copiaFalha);
    r.api.bkAntesLojaDefinir(antes);
    /* o que o index.html faz ao abrir: o material e o edital (com o diário) carregam */
    r.api.matIniciar(); r.api.edIniciar(); r.api.hubIniciar();
    return Object.assign(r, { eac: r.janela.eac, antes, ed: r.doc.getElementById("editor") });
  };
  /* responde o diálogo de confirmação enquanto a promessa não resolve */
  const conduzir = async (api, promessa, resp) => {
    let pronto = false;
    Promise.resolve(promessa).then(() => { pronto = true; }, () => { pronto = true; });
    for (let i = 0; i < 80 && !pronto; i++) {
      await new Promise((r) => setImmediate(r));
      try { api._uiFechar(resp); } catch (e) {}
    }
    return await promessa;
  };

  /* 1. a lista */
  {
    const { eac } = preparar();
    ok(eac && eac.formato === "comandos/1", "C1: window.eac não existe ou formato diferente de comandos/1");
    const lista = eac.comandos();
    const nomes = lista.map((c) => c.nome).join(",");
    ok(nomes === "cartoes.anexar,cartoes.ler,diario.listar,editais.listar,estado.resumo,material.anexarCartoes,material.ler,questoes.adicionar,questoes.listar,topicos.listar",
      "C1: a lista de comandos mudou (atualize o AGENTS.md junto): " + nomes);
    ok(lista.every((c) => c.descricao && c.esquema && c.esquema.type === "object"), "C1: comando sem descrição ou sem esquema de objeto");
    const escrita = lista.filter((c) => c.altera).map((c) => c.nome).join(",");
    ok(escrita === "cartoes.anexar,material.anexarCartoes,questoes.adicionar", "C1: os comandos que alteram não são os esperados: " + escrita);
    ok(eac.descrever("questoes.adicionar").esquema.required.join(",") === "disciplina,topico,texto", "C1: descrever() não devolve o esquema");
    ok(Object.isFrozen(eac), "C1: window.eac precisa ser congelado (ninguém troca um comando por fora)");
  }

  /* 2. argumentos */
  {
    const { eac } = preparar();
    const r1 = await eac.executar("nao.existe");
    ok(!r1.ok && r1.erro === "comando_desconhecido", "C2: comando desconhecido não deu erro comando_desconhecido");
    const r2 = await eac.executar("material.ler", { disciplina: "X", topic: "Y" });
    ok(!r2.ok && r2.erro === "argumentos" && /topic/.test(r2.mensagem), "C2: argumento desconhecido (topic) passou calado");
    const r3 = await eac.executar("material.ler", { disciplina: "X" });
    ok(!r3.ok && r3.erro === "argumentos" && /topico/.test(r3.mensagem), "C2: faltou topico e não deu erro");
    const r4 = await eac.executar("questoes.listar", { limite: "10" });
    ok(!r4.ok && r4.erro === "argumentos", "C2: limite como texto passou");
    const r5 = await eac.executar("questoes.listar", { tipo: "vf" });
    ok(!r5.ok && r5.erro === "argumentos", "C2: tipo fora do enum passou");
    const r6 = await eac.executar("material.ler", "texto");
    ok(!r6.ok && r6.erro === "argumentos", "C2: argumentos que não são objeto passaram");
    const r7 = await eac.executar("diario.listar", { de: "01/12/2026" });
    ok(!r7.ok && r7.erro === "falhou", "C2: data fora do formato AAAA-MM-DD passou");
  }

  /* leituras */
  {
    const { eac } = preparar();
    const ed = await eac.executar("editais.listar");
    ok(ed.ok && ed.resultado.length === 1 && ed.resultado[0].disciplinas === 2 && ed.resultado[0].topicos === 3 && ed.resultado[0].aberto
      && ed.resultado[0].prova === "2027-03-14",
      "leitura: editais.listar não trouxe o edital com 2 disciplinas e 3 tópicos: " + JSON.stringify(ed));
    const tp = await eac.executar("topicos.listar");
    const crase = tp.ok && tp.resultado.disciplinas[1].topicos[0];
    ok(crase && crase.chave === "português›crase", "leitura: topicos.listar não deu a chave disciplina›tópico: " + JSON.stringify(crase));
    const tpX = await eac.executar("topicos.listar", { edital: "nao-existe" });
    ok(!tpX.ok && tpX.erro === "falhou", "leitura: edital inexistente não deu erro");
    const di = await eac.executar("diario.listar", { de: "2026-12-05" });
    ok(di.ok && di.resultado.total === 1 && di.resultado.sessoes[0].minutos === 25, "leitura: diario.listar não filtrou pela data: " + JSON.stringify(di));
    const di2 = await eac.executar("diario.listar");
    ok(di2.ok && di2.resultado.sessoes[0].data === "2026-12-10", "leitura: diario.listar não veio do mais novo para o mais antigo");
    const res = await eac.executar("estado.resumo");
    ok(res.ok && res.resultado.resumo.editais === 1, "leitura: estado.resumo não contou o edital");
    const ml = await eac.executar("material.ler", { disciplina: "Português", topico: "Crase" });
    ok(ml.ok && ml.resultado.existe === false, "leitura: material.ler de tópico sem material não disse existe:false");
  }

  /* 3 e 7. cartoes.anexar: simular não muda; executar guarda a cópia, anexa pelo mesmo caminho da tela e registra */
  {
    const { eac, api, antes, ed, doc } = preparar();
    ed.value = "Velho :: cartão";
    const antesTxt = ed.value;
    const s = await eac.simular("cartoes.anexar", { texto: "A :: B\nC :: D" });
    ok(s.ok && s.simulado && s.resumo.cartoes === 2, "C3: simular cartoes.anexar não contou 2 cartões: " + JSON.stringify(s));
    ok(ed.value === antesTxt && antes.copias.length === 0, "C3: SIMULAR mudou a bancada ou tirou cópia");
    const r = await eac.executar("cartoes.anexar", { texto: "A :: B\nC :: D" });
    ok(r.ok && r.resultado.naBancadaDepois === 3, "C3: executar cartoes.anexar não deixou 3 cartões: " + JSON.stringify(r));
    ok(ed.value === "Velho :: cartão\n\nA :: B\nC :: D", "C7: o texto não foi anexado com uma linha em branco: " + JSON.stringify(ed.value));
    ok(antes.copias.length === 1 && /cartoes\.anexar/.test(antes.copias[0].motivo), "C3: não guardou a cópia de antes com o nome do comando");
    ok(!doc.getElementById("btnDesfazerColagem").disabled, "C7: o 'Desfazer colagem' não ficou disponível depois do comando");
    const nada = await eac.executar("cartoes.anexar", { texto: "isto não é cartão" });
    ok(!nada.ok && nada.erro === "recusado", "C4: texto sem cartão não foi recusado: " + JSON.stringify(nada));
    ok(ed.value === "Velho :: cartão\n\nA :: B\nC :: D" && antes.copias.length === 1, "C4: a recusa mexeu na bancada ou tirou cópia");
    /* o salvamento automático (400 ms) grava a bancada */
    await new Promise((res) => setTimeout(res, 500));
    ok(api.loja.getItem("eac_texto") === ed.value, "C7: a bancada anexada não foi salva");
  }

  /* 3. sem cópia, sem mudança */
  {
    const { eac, ed } = preparar({ copiaFalha: true });
    ed.value = "X :: Y";
    const r = await eac.executar("cartoes.anexar", { texto: "A :: B" });
    ok(!r.ok && r.erro === "sem_copia", "C3: falha ao guardar a cópia não recusou o comando: " + JSON.stringify(r));
    ok(ed.value === "X :: Y", "C3: sem cópia de antes, a bancada mudou mesmo assim");
  }

  /* 5. perguntar */
  {
    const { eac, api, ed } = preparar();
    ed.value = "X :: Y";
    const nao = await conduzir(api, eac.executar("cartoes.anexar", { texto: "A :: B" }, { perguntar: true }), false);
    ok(!nao.ok && nao.erro === "nao_confirmado" && ed.value === "X :: Y", "C5: 'Cancelar' na confirmação aplicou o comando: " + JSON.stringify(nao));
    const sim = await conduzir(api, eac.executar("cartoes.anexar", { texto: "A :: B" }, { perguntar: true }), true);
    ok(sim.ok && ed.value === "X :: Y\n\nA :: B", "C5: 'OK' na confirmação não aplicou: " + JSON.stringify(sim));
  }

  /* 6. duas escritas ao mesmo tempo */
  {
    const { eac, ed } = preparar();
    ed.value = "";
    const [a, b] = await Promise.all([
      eac.executar("cartoes.anexar", { texto: "Um :: 1" }),
      eac.executar("cartoes.anexar", { texto: "Dois :: 2" }),
    ]);
    ok(a.ok && b.ok && ed.value === "Um :: 1\n\nDois :: 2", "C6: escritas simultâneas se atropelaram: " + JSON.stringify(ed.value));
  }

  /* material.anexarCartoes: acumula, não substitui */
  {
    const { eac } = preparar();
    const a = { disciplina: "Português", topico: "Crase" };
    const r1 = await eac.executar("material.anexarCartoes", Object.assign({ texto: "Crase antes de casa? :: Só se especificada" }, a));
    ok(r1.ok && r1.resumo.topicoNovo === true && r1.resultado.cartoesDepois === 1, "material: primeiro anexo não criou o tópico com 1 cartão: " + JSON.stringify(r1));
    const r2 = await eac.executar("material.anexarCartoes", Object.assign({ texto: "Crase antes de verbo? :: Nunca\nCrase antes de hora? :: Sim" }, a));
    ok(r2.ok && r2.resumo.cartoesAntes === 1 && r2.resultado.cartoesDepois === 3, "material: o segundo anexo SUBSTITUIU em vez de acumular: " + JSON.stringify(r2));
    const ml = await eac.executar("material.ler", a);
    ok(ml.ok && ml.resultado.existe && ml.resultado.nCartoes === 3 && /especificada[\s\S]*Nunca/.test(ml.resultado.cartoes),
      "material: material.ler não mostra os 3 cartões em ordem");
  }

  /* questoes.adicionar e questoes.listar */
  {
    const { eac } = preparar();
    const a = { disciplina: "Direito Tributário", topico: "Princípios",
      texto: "? CE :: FGV :: A anterioridade nonagesimal se aplica ao imposto de renda.\n= E :: O IR é exceção à noventena.\n\n? CE :: CEBRASPE :: A legalidade tributária exige lei para instituir tributo.\n= C :: Art. 150, I, da CF." };
    const s = await eac.simular("questoes.adicionar", a);
    ok(s.ok && s.resumo.lidas === 2 && s.resumo.novas === 2, "questões: simular não leu as 2: " + JSON.stringify(s));
    const vazio = await eac.executar("questoes.listar");
    ok(vazio.ok && vazio.resultado.total === 0, "questões: simular gravou questões");
    const r = await eac.executar("questoes.adicionar", a);
    ok(r.ok && r.resultado.gravadas === 2 && r.resultado.ids.length === 2, "questões: não gravou as 2: " + JSON.stringify(r));
    const l = await eac.executar("questoes.listar", { disciplina: "Direito Tributário", topico: "Princípios" });
    ok(l.ok && l.resultado.total === 2 && l.resultado.questoes[0].chave === "direito tributário›princípios"
      && l.resultado.questoes[0].concurso === "Concurso Teste", "questões: listar pelo tópico não trouxe as 2 com chave e concurso: " + JSON.stringify(l.resultado.questoes[0]));
    const fgv = await eac.executar("questoes.listar", { banca: "FGV" });
    ok(fgv.ok && fgv.resultado.total === 1 && fgv.resultado.questoes[0].gabarito === "E", "questões: filtro por banca falhou");
    const rep = await eac.executar("questoes.adicionar", a);
    ok(!rep.ok && rep.erro === "recusado" && rep.plano && rep.plano.repetidas === 2, "C4: questões repetidas não foram recusadas: " + JSON.stringify(rep));
    const lixo = await eac.executar("questoes.adicionar", { disciplina: "D", topico: "T", texto: "só uma frase solta" });
    ok(!lixo.ok && lixo.erro === "recusado", "C4: texto sem questão não foi recusado");
    const total = await eac.executar("questoes.listar");
    ok(total.resultado.total === 2, "C4: a recusa gravou alguma questão");
  }

  return falhas;
}

module.exports = { testes };
