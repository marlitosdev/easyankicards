/* =====================================================================
 * O CLIQUE NO BOTÃO DO EDITAL E AS CONTAS REPETIDAS (19.349.0)
 *
 * O menu do edital abria e fechava no mesmo clique, e trocar de edital com 1.000 questões guardadas levava mais de 4 segundos.
 *
 * O QUE PRECISA SER VERDADE:
 *  V1. clicar no nome, no rótulo ou na seta do botão abre o menu, e o segundo clique fecha; clicar fora continua fechando;
 *  V2. numa pintura, o mesmo texto de edital é lido uma vez; fora dela, nada fica guardado, nem depois de um erro;
 *  V3. o que as telas recebem em comum sai inteiro da pintura: ninguém o altera;
 *  V4. a conta de questões por tópico é a mesma dentro e fora da pintura, e a questão nova conta na pintura seguinte;
 *  V5. a conferência dos ramos que repetem tópicos dá o mesmo que a regra par a par;
 *  V6. mudou o plano, a marca ou o diário: a pintura seguinte já mostra o novo.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const dia = (k) => { const d = new Date(); d.setDate(d.getDate() + k); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const texto = (nome, prova) => ["# " + nome + " | prova: " + prova + " | horas: 20",
    "@ Direito Tributário :: 20q", "+ Crédito tributário :: 5", "++ Suspensão do crédito", "++ Obrigação tributária", "+ Obrigação tributária :: 4", "++ Fato gerador", "+ Impostos municipais :: 3",
    "@ Contabilidade Pública :: 10q", "+ Balanço orçamentário :: 5", "++ Receita prevista", "++ Crédito tributário inscrito", "+ Restos a pagar :: 4", "+ Leis orçamentárias :: 2"].join("\n");

  const { api } = rodar();
  api.matIniciar(); api.edIniciar(); api.hubIniciar();
  ["eac_ag_editais_ocultos", "eac_agenda_disc_ocultas"].forEach((k) => api.loja.removeItem(k));
  const a = api.edCriar("Alfa", texto("Alfa", dia(40))), b = api.edCriar("Beta", texto("Beta", dia(90)));
  api.hubAbrirEdital(a.id); api.edAbaDefinir("agenda"); api.hubRender();

  /* ---- V1: o clique, como o navegador o entrega: o caminho é o de quando se tocou, e o botão responde antes da página ---- */
  const bt = api.$("btnEdTroca"), pn = api.$("edTrocaPainel");
  const clicar = (alvo, semCaminho) => {
    const caminho = [];
    for (let x = alvo; x; x = x.parentNode) caminho.push(x);
    if (caminho.indexOf(bt) >= 0) {
      bt.onclick();
      /* o botão se redesenhou: no navegador, a parte em que se tocou já está fora da página (aqui ela ainda diria ter pai) */
      if (Array.from(bt.children).indexOf(alvo) < 0) { try { Object.defineProperty(alvo, "parentNode", { value: null, configurable: true }); } catch (e) { alvo.parentNode = null; } }
    }
    api.fdForaDosMenus(semCaminho ? { target: alvo } : { target: alvo, composedPath: () => caminho });
  };
  ["fd-ed-nome", "fd-ed-rot", "fd-ed-seta"].forEach((c) => {
    api.fdTrocaAbrir(false);
    const alvo = Array.from(bt.children).filter((x) => x.className === c)[0];
    ok(!!alvo, "V1 o botão tem a parte " + c);
    if (!alvo) return;
    clicar(alvo);
    ok(pn.hidden === false && bt.getAttribute("aria-expanded") === "true", "V1a clicar em " + c + " deixa o menu aberto");
    clicar(Array.from(bt.children).filter((x) => x.className === c)[0]);
    ok(pn.hidden === true, "V1b o segundo clique em " + c + " fecha o menu");
  });
  api.fdTrocaAbrir(true);
  clicar(api.$("edPainel"));
  ok(pn.hidden === true, "V1c clicar fora fecha o menu");
  api.fdTrocaAbrir(true);
  clicar(api.$("edPainel"), true);
  ok(pn.hidden === true, "V1d sem o caminho do clique (navegador antigo), os pais do alvo respondem");

  /* ---- V2: uma leitura por pintura, e nada depois ---- */
  api.naPintura(() => ok(api.lerEdital(a.texto) === api.lerEdital(a.texto) && api.lerEdital(a.texto) !== api.lerEdital(b.texto), "V2 na pintura, o mesmo texto se lê uma vez"));
  ok(api.lerEdital(a.texto) !== api.lerEdital(a.texto), "V2a fora da pintura, cada um recebe a sua leitura");
  try { api.naPintura(() => { throw new Error("de propósito"); }); } catch (e) {}
  ok(api.lerEdital(a.texto) !== api.lerEdital(a.texto), "V2b uma pintura que falha não deixa nada guardado");

  /* ---- V3: ninguém altera o que é de todos ---- */
  const telas = { hubRender: api.hubRender, edRender: api.edRender, matRender: api.matRender, fdTrocaPintar: () => api.fdTrocaAbrir(true) };
  Object.keys(telas).forEach((k) => api.naPintura(() => {
    const antes = [a, b].map((e) => JSON.stringify(api.lerEdital(e.texto)));
    telas[k]();
    ok([a, b].every((e, n) => JSON.stringify(api.lerEdital(e.texto)) === antes[n]), "V3 " + k + " não altera a leitura que as outras partes usam");
  }));
  api.fdTrocaAbrir(false);

  /* ---- V4: as questões ---- */
  const ch = "contabilidade pública›restos a pagar", semAcento = "contabilidade publica›restos a pagar";
  const banco = api.qsTodas(), era = banco.length;
  const conta = () => api.naPintura(() => api.qsContarDoTopico(ch));
  banco.push({ id: "v1", chave: ch, tentativas: [] }, { id: "v2", chave: semAcento, tentativas: [] }, { id: "v3", chave: "", tentativas: [] }, { id: "v4", tentativas: [] });
  [ch, semAcento, "", "não existe›nada"].forEach((k) => ok(api.naPintura(() => api.qsContarDoTopico(k)) === api.qsContarDoTopico(k), "V4 a mesma conta dentro e fora da pintura: " + (k || "(sem tópico)")));
  ok(conta() === 2, "V4a a grafia com e sem acento é o mesmo tópico");
  banco.push({ id: "v5", chave: ch, tentativas: [] });
  ok(conta() === 3, "V4b a questão nova conta na pintura seguinte");
  banco[banco.length - 1].chave = "outro›assunto";
  ok(conta() === 2, "V4c a questão que mudou de tópico sai da conta");
  banco.length = era;

  /* ---- V5: os ramos que repetem tópicos ---- */
  const parAPar = (r) => {
    const out = [];
    r.disciplinas.forEach((d) => d.topicos.forEach((tp) => (tp.ramos || []).forEach((rm) => {
      const ign = api.ramRadicais(d.nome);
      for (const od of r.disciplinas) for (const o of od.topicos) {
        if (o === tp || api.ramEhTopico(tp.nome, o.nome, od === d, ign) || !api.ramEhTopico(rm.nome, o.nome, od === d, ign)) continue;
        out.push(rm.linha + ">" + od.nome + "›" + o.nome); return;
      }
    })));
    return out.join("|");
  };
  const nomes = ["Crédito tributário", "Suspensão, extinção e exclusão do crédito tributário", "Extinção do crédito tributário", "Obrigação tributária", "Leis orçamentárias", "Lei 4.320/1964", "IBS e CBS", "Base de cálculo do IBS",
    "Base de cálculo", "Conceitos", "Direitos sociais", "Direitos e garantias fundamentais", "Princípios fundamentais", "Atos administrativos", "Contratos administrativos", "Direito Tributário", "Crédito público", "Receita pública", "Receita corrente"];
  let s = 7, achados = 0;
  const sorte = (n) => { s = (s * 1103515245 + 12345) % 2147483648; return s % n; };
  for (let k = 0; k < 60; k++) {
    const L = ["# X"];
    ["Direito Tributário", "Contabilidade Pública", "Direito Constitucional"].forEach((d) => { L.push("@ " + d + " :: 5"); for (let i = 0; i < 4; i++) { L.push("+ " + nomes[sorte(nomes.length)] + " :: 3"); for (let j = 0; j < 3; j++) L.push("++ " + nomes[sorte(nomes.length)]); } });
    const r = api.lerEdital(L.join("\n")), novo = api.ramRamosQueSaoTopicos(r, null).map((x) => x.linha + ">" + x.disciplina + "›" + x.topico).join("|");
    if (novo) achados++;
    if (novo !== parAPar(r)) { ok(false, "V5 sorteio " + k + ": deu " + novo + " e a regra par a par dá " + parAPar(r)); break; }
  }
  ok(achados > 20, "V5a o sorteio tem ramos que repetem tópicos (" + achados + ")");

  /* ---- V6: a mudança aparece na hora ---- */
  api.hubAbrirEdital(a.id); api.edAbaDefinir("agenda"); api.hubRender();
  const ag = () => api.$("edAgendaTopo").textContent;
  ok(ag().indexOf("Impostos municipais") >= 0 && ag().indexOf("Impostos estaduais") < 0, "V6 a agenda mostra o plano de agora");
  api.$("editalTexto").value = a.texto.replace("Impostos municipais", "Impostos estaduais");
  api.edRender(); api.hubRender();
  ok(ag().indexOf("Impostos estaduais") >= 0, "V6a mudou o texto do plano, a agenda muda junto");
  const D = "Direito Tributário", T = "Obrigação tributária", D2 = "Contabilidade Pública", T2 = "Restos a pagar";
  api.vkAplicar([{ de: { chave: api.vkChave(D, T), disciplina: D, topico: T }, para: { chave: api.vkChave(D2, T2), disciplina: D2, topico: T2 }, conf: "ALTA", sugestao: "SERVE" }], b.id, "ambos");
  const estudou = () => api.vkAcervoDoTopico(D2, T2).temEstudo;
  api.naPintura(() => {
    ok(estudou() === false, "V6b sem estudo do outro lado do vínculo, a linha não inventa");
    api.edDiarioDefinir(api.edDiarioAtual().concat({ d: dia(-1), c: api.matChave(D, T), n: T, disc: D, a: "feito", m: 30 }));
    ok(estudou() === true, "V6c o diário que cresce no meio da pintura já conta (edRender o completa enquanto pinta)");
  });
  ok(api.naPintura(estudou) === true, "V6d e na pintura seguinte também");
  return falhas;
}
module.exports = { testes };
