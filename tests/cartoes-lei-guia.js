/* =====================================================================
 * (19.239.0) O LOTE GUIADO — copiar → colar → salvar → próximo
 *
 * Criar cartões de uma lei longa (LC 214: 16 lotes) era difícil de operar: dois passo-a-passos na tela, o "de onde vêm"
 * entre a caixa e a caixa de colar, dois "salvar", o "próximo lote" numa janela depois de salvar, nada dizendo quais
 * lotes estavam salvos, e trocar de lote esvaziava a bancada sem dizer se os cartões tinham sido salvos.
 *
 * O QUE PRECISA SER VERDADE:
 *  G1. começar: o texto de exemplo da bancada não conta como cartões; o trilho está no passo 2 (o pedido do lote 1 foi
 *      copiado) e diz isso; "de onde vêm" some; a caixa e a prévia dizem o lote; o rodapé mostra a mesma ação;
 *  G2. colar o PEDIDO no lugar da resposta é recusado (pelo botão e pelo Ctrl+V);
 *  G3. a resposta de OUTRO lote pede confirmação (e "cancelar" não cola); a do lote certo entra, diz os artigos que
 *      têm cartão e os que faltam;
 *  G4. salvar: sem janela de escolha; o lote ganha ✓ e o próximo aparece no trilho e no rodapé;
 *  G5. ir ao próximo lote depois de salvar: a bancada esvazia E DIZ que os cartões estão salvos (e onde);
 *  G6. trocar de lote sem salvar pede confirmação; aceito, o lote novo AVISA que os cartões não foram salvos e oferece
 *      voltar com eles — e voltar traz os cartões;
 *  G7. sem lei na bancada, tudo como antes ("de onde vêm" volta, o rodapé volta a "Guarde").
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const em = (k) => { const d = new Date(); d.setDate(d.getDate() + k); return d.toISOString().slice(0, 10); };
  /* responde os diálogos (uiAlert/uiConfirm/uiEscolha) com `sim` enquanto a promessa não termina */
  const conduzir = async (api, promessa, sim) => {
    let pronto = false;
    promessa.then(() => { pronto = true; }, () => { pronto = true; });
    for (let i = 0; i < 30 && !pronto; i++) { await Promise.resolve(); try { api._uiFechar(sim === undefined ? true : sim); } catch (e) {} }
    return promessa;
  };

  const { api: a } = rodar();
  a.matIniciar(); a.edIniciar(); a.leiIniciar();
  a.edCriar("SEFAZ", ["# SEFAZ | prova: " + em(18) + " | horas: 20", "@ Reforma Tributária :: 10q", "+ LC 9.999/2025 :: 5"].join("\n"));
  const arts = ["LEI COMPLEMENTAR Nº 9.999, DE 2025"];
  for (let k = 1; k <= 20; k++) arts.push("Art. " + k + (k < 10 ? "º" : ".") + " O contribuinte recolherá o imposto em " + (k + 5) + " dias, sob multa de " + k + "% do valor.");
  const ch = a.matChave("Reforma Tributária", "LC 9.999/2025");
  a.matGravar(ch, "Resumo.", { disciplina: "Reforma Tributária", topico: "LC 9.999/2025", concurso: "SEFAZ" });
  const l = a.leiGuardar({ id: "lei_9999", nome: "Lei Complementar 9.999/2025", especie: "Lei Complementar", numero: "9999", ano: "2025", texto: arts.join("\n"), topicos: [ch] });
  a.trocarModo("cartoes");
  a.$("editor").value = a.t("example");
  const tp = a.clTopicosDaLei(l)[0];
  const E = a.clEstAtual();
  E.leiId = l.id; E.topico = tp.chave; E.arts = a.clArtigos(l, tp); E.sel = new Set(E.arts.map((x) => x.num));
  a.clComecar(l, tp);
  const L = () => a.bancAlvoAtual().lei;
  /* a resposta de um lote: um cartão por artigo, com a etiqueta do artigo (como o pedido manda) */
  const etq = (num) => "9999-art" + num;
  const resp = (k, menos) => L().lotes[k].slice(0, L().lotes[k].length - (menos || 0)).map((num) => "O imposto do art. " + num + " vence em {{c1::" + (Number(num) + 5) + " dias}}. :: :: " + etq(num)).join("\n\n");
  const txt = (id) => (a.$(id) ? a.$(id).textContent : "");

  /* G1 */
  let st = a.clGuiaEstado();
  ok(L().lotes.length === 3 && st.k === 0 && st.nB === 0 && st.passo === 2 && a.$("editor").value === "",
    "G1 começar: o exemplo sai da bancada e o trilho está no passo 2 (pedido do lote 1 copiado): " + JSON.stringify({ l: L().lotes.length, p: st.passo, nB: st.nB }));
  ok(/pedido do lote 1 copiado/.test(txt("clPasso1")) && /você está aqui/.test(txt("clPasso2")) && /0 de 3 lotes salvos/.test(txt("clGuia")),
    "G1a o passo 1 diz de que lote é o pedido copiado; o 2 é o da vez; o progresso: " + txt("clGuia").slice(0, 200));
  ok(a.$("bancPasso1").hidden === true && a.$("editorLabelLote").hidden === false && /lote 1/.test(txt("editorLabelLote")) && a.$("editorLabel").hidden === true && /lote 1/.test(txt("previewLabelLote")),
    "G1b 'de onde vêm' some; a caixa de colar e a prévia dizem o lote");
  ok(/colar a resposta da IA/.test(txt("btnSalvarMaterial")) && txt("rodPassoN") === "▶" && /Próximo passo/.test(txt("rodPassoTit")) && a.$("btnSalvarMaterialVarios").hidden === true,
    "G1c o rodapé mostra a mesma próxima ação: " + txt("btnSalvarMaterial"));

  /* G2 */
  const pedido = a.clPromptDoAlvo(a.bancAlvoAtual());
  ok(a.clConferirResposta(pedido, L()).ehPedido === true, "G2 o pedido é reconhecido como pedido");
  const r2 = await conduzir(a, a.clGuiaReceber(pedido), true);
  ok(r2 === false && a.$("editor").value === "", "G2a colar o pedido pelo botão é recusado (nada entra)");
  let barrou = false;
  const ev = { clipboardData: { getData: () => pedido }, target: a.$("editor"), preventDefault: () => { barrou = true; }, stopImmediatePropagation: () => {} };
  a.clGuardaColagem(ev);
  try { a._uiFechar(true); } catch (e) {}
  ok(barrou, "G2b colar o pedido com Ctrl+V na caixa também é barrado");

  /* G3 */
  const c3 = a.clConferirResposta(resp(1), L());
  ok(c3.doLote.length === 0 && c3.maisDe === 1, "G3 a resposta do lote 2 é reconhecida como de outro lote: " + JSON.stringify({ d: c3.doLote, m: c3.maisDe }));
  const r3 = await conduzir(a, a.clGuiaReceber(resp(1)), false);
  ok(r3 === false && a.$("editor").value === "", "G3a cancelar não cola a resposta de outro lote");
  const r3b = await conduzir(a, a.clGuiaReceber(resp(0, 1)), true);
  st = a.clGuiaEstado();
  ok(r3b === true && st.nB === L().lotes[0].length - 1 && st.passo === 3 && /Sem cartão: Art\./.test(txt("clPasso2")) && /você está aqui/.test(txt("clPasso3")),
    "G3b a resposta do lote certo entra; o passo 2 diz o que falta; o 3 é o da vez: " + txt("clPasso2"));
  ok(/salvar os \d+ cartões do lote 1/.test(txt("btnSalvarMaterial")), "G3c o rodapé passa a salvar o lote: " + txt("btnSalvarMaterial"));
  /* (19.239.3) a regra 11 do pedido: "+ Saiba mais" colado abaixo de cada cartão */
  ok(/sem a linha “\+ Saiba mais”/.test(txt("clPasso2")), "G3d a resposta sem '+ Saiba mais' é apontada no passo 2: " + txt("clPasso2"));
  const comMais = resp(0).split("\n\n").map((c) => c + "\n+ Saiba mais — o prazo conta do fato gerador.").join("\n\n");
  const cm = a.clConferirResposta(comMais, L());
  ok(cm.semMais === 0 && cm.n === L().lotes[0].length && cm.doLote.length === L().lotes[0].length, "G3e com o '+ Saiba mais' de cada cartão, nada a apontar e os cartões contados certo: " + JSON.stringify({ s: cm.semMais, n: cm.n }));
  ok(/Saiba mais/.test(a.clPromptDoAlvo(a.bancAlvoAtual())) && /11\. Logo abaixo de cada cartão/.test(a.clPromptDoAlvo(a.bancAlvoAtual())), "G3f o pedido do lote pede o '+ Saiba mais' (regra 11)");
  /* (19.240.0) as regras de tamanho (12–14) no pedido e na conferência */
  const pz = a.clPromptDoAlvo(a.bancAlvoAtual());
  ok(/12\. UM PONTO POR CARTÃO/.test(pz) && /13\. Cada lacuna esconde de 1 a 5 palavras/.test(pz) && /14\. Frente com mais de 200 caracteres/.test(pz), "G3g o pedido traz as regras de tamanho (frente, lacuna, lacunas em frente longa)");
  const longo = "Art. 1º " + "O contribuinte recolherá o imposto conforme o regulamento aprovado pelo comitê gestor. ".repeat(5);
  const ruins = [longo + "{{c1::trinta dias}} e {{c2::sessenta dias}} e {{c3::noventa dias}}. :: :: " + etq(1),
    "Art. 2º O imposto incide sobre {{c1::operações onerosas com bens materiais imateriais e serviços em geral}}. :: :: " + etq(2),
    "Art. 3º A alíquota é de {{c1::1,3% (um inteiro e três décimos por cento)::1,3% ou 2,6%?}}. :: :: " + etq(3)].join("\n");
  const cz = a.clConferirResposta(ruins, L());
  ok(cz.frenteLonga === 1 && cz.lacunasDemais === 1 && cz.lacunaLonga === 1,
    "G3h a conferência conta a frente longa, as 3 lacunas em frente longa e a lacuna longa (o percentual por extenso não conta): " + JSON.stringify({ f: cz.frenteLonga, d: cz.lacunasDemais, l: cz.lacunaLonga }));

  /* G4 */
  const antes = a.matContarCartoes(ch);
  await conduzir(a, a.bancAlvoSalvar(), true);
  st = a.clGuiaEstado();
  ok(a.matContarCartoes(ch) > antes && L().feitos && L().feitos[0] && st.passo === "fim" && /1 de 3 lotes salvos/.test(txt("clGuia")) && /^✓/.test(txt("btnClFicha_0")),
    "G4 salvar: o lote ganha ✓ e o progresso sobe: " + JSON.stringify({ antes, depois: a.matContarCartoes(ch), p: st.passo }));
  ok(a.$("clGuiaProx") && /ir ao lote 2/.test(txt("btnClProximo")) && /ir ao lote 2/.test(txt("btnSalvarMaterial")),
    "G4a o próximo lote aparece no trilho e no rodapé, no mesmo lugar: " + txt("btnSalvarMaterial"));

  /* G5 */
  await conduzir(a, a.clIrLoteComCuidado(1), true);
  st = a.clGuiaEstado();
  ok(st.k === 1 && a.$("editor").value === "" && a.$("clGuiaLimpou") && /cartões do lote 1 estão salvos/.test(txt("clGuiaLimpou")) && /LC 9\.999\/2025/.test(txt("clGuiaLimpou")),
    "G5 o lote 2 diz que os cartões do lote 1 estão salvos, e onde: " + txt("clGuiaLimpou"));
  ok(/pedido do lote 2 copiado/.test(txt("clPasso1")), "G5a o pedido do lote 2 foi copiado ao chegar");

  /* G6 */
  await conduzir(a, a.clGuiaReceber(resp(1)), true);
  const nLote2 = a.clGuiaEstado().nB;
  const r6 = await conduzir(a, a.clIrLoteComCuidado(2), false);
  ok(r6 === false && a.clGuiaEstado().k === 1 && a.clGuiaEstado().nB === nLote2, "G6 trocar de lote sem salvar pede confirmação; 'cancelar' fica no lote com os cartões");
  await conduzir(a, a.clIrLoteComCuidado(2), true);
  ok(a.clGuiaEstado().k === 2 && a.$("clGuiaLimpou") && /NÃO foram salvos/.test(txt("clGuiaLimpou")) && a.$("btnClVoltarLote"),
    "G6a aceito, o lote 3 AVISA que os cartões do lote 2 não foram salvos e oferece voltar: " + txt("clGuiaLimpou"));
  a.$("btnClVoltarLote").onclick();
  ok(a.clGuiaEstado().k === 1 && a.clGuiaEstado().nB === nLote2 && a.clGuiaEstado().passo === 3, "G6b voltar traz o lote 2 com os cartões, pronto para salvar");

  /* G8 (19.240.0): O FIM DA LEI — salvo onde, sem exportar, e as três saídas */
  await conduzir(a, a.bancAlvoSalvar(), true);
  ok(a.clGuiaEstado().passo === "fim" && /ir ao lote 3/.test(txt("btnClProximo")) && /não precisa exportar/.test(txt("clGuiaProx")),
    "G8 lote 2 salvo: o próximo é o 3 (o primeiro ainda não salvo) e o aviso diz que não precisa exportar: " + txt("clGuiaProx").slice(0, 160));
  await conduzir(a, a.clIrLoteComCuidado(2), true);
  await conduzir(a, a.clGuiaReceber(resp(2)), true);
  await conduzir(a, a.bancAlvoSalvar(), true);
  const fimTxt = txt("clGuiaProx");
  ok(/os 3 lotes estão salvos/.test(fimTxt) && /guardados no tópico/.test(fimTxt) && /Não precisa exportar/.test(fimTxt) && /Nada se perde/.test(fimTxt),
    "G8a todos salvos: o fim diz onde estão os cartões e que não precisa exportar: " + fimTxt.slice(0, 220));
  ok(a.$("btnClFimEstudar") && a.$("btnClFimBib") && a.$("btnClFimEncerrar") && a.$("btnBancAlvoSair").hidden === true,
    "G8b as três saídas (estudar, Biblioteca, encerrar) e o 'Sair deste tópico' some (o encerrar faz o papel dele)");
  const noTopico = a.matContarCartoes(ch);
  await conduzir(a, a.clEncerrarLei ? a.clEncerrarLei() : Promise.resolve(a.$("btnClFimEncerrar").onclick()), true);
  ok(!a.bancAlvoAtual() && a.$("editor").value === "" && a.matContarCartoes(ch) === noTopico && a.$("btnBancAlvoSair").hidden === false,
    "G8c encerrar: sai dos lotes, esvazia a bancada e os cartões continuam no tópico: " + noTopico + " → " + a.matContarCartoes(ch));

  /* G7 */
  a.bancAlvoSair();
  ok(a.$("bancPasso1").hidden === false && a.$("editorLabel").hidden === false && a.$("editorLabelLote").hidden === true && txt("rodPassoN") === "4" && /Guarde/.test(txt("rodPassoTit")),
    "G7 sem lei na bancada, a tela volta ao normal");

  /* H: OS CARTÕES DE ANTES, NA HORA DE COMEÇAR */
  const comecar = () => { const E2 = a.clEstAtual(); E2.leiId = l.id; E2.topico = tp.chave; E2.arts = a.clArtigos(l, tp); E2.sel = new Set(E2.arts.map((x) => x.num)); return a.clComecar(l, tp); };
  a.$("editor").value = "Qual é a capital da França? :: Paris :: geografia";
  const h1 = comecar();
  ok(h1 && typeof h1.then === "function", "H1 começar os lotes com cartões não salvos na bancada pergunta antes");
  await conduzir(a, h1, "tirar");
  ok(a.bancAlvoAtual() && a.bancAlvoAtual().lei && a.$("editor").value === "" && a.clGuiaEstado().nB === 0,
    "H1a 'tirar da bancada e começar': os lotes começam com a bancada vazia");
  a.bancAlvoSair();
  a.$("editor").value = "Qual é a capital da França? :: Paris :: geografia";
  await conduzir(a, comecar(), "nao");
  ok(!a.bancAlvoAtual() && /Paris/.test(a.$("editor").value), "H1b 'cancelar' não começa nem mexe na bancada");
  const antesH = a.matContarCartoes(ch);
  a.$("editor").value = "O art. 20 manda pagar em {{c1::25 dias}}. :: :: " + etq(20);
  await conduzir(a, comecar(), "salvar");
  ok(a.matContarCartoes(ch) === antesH + 1 && a.bancAlvoAtual() && a.bancAlvoAtual().lei && a.$("editor").value === "",
    "H2 'salvar e começar': os cartões de antes vão para o tópico e os lotes começam limpos: " + antesH + " → " + a.matContarCartoes(ch));
  /* (19.240.0) "Sair deste tópico" no meio dos lotes pergunta antes (o progresso dos lotes não volta) */
  await conduzir(a, a.$("btnBancAlvoSair").onclick(), false);
  ok(a.bancAlvoAtual() && a.bancAlvoAtual().lei, "H2a 'Sair deste tópico' no meio dos lotes pergunta; 'cancelar' continua nos lotes");
  await conduzir(a, a.$("btnBancAlvoSair").onclick(), true);
  ok(!a.bancAlvoAtual(), "H2b confirmado, sai");
  /* os outros começos: a faixa na caixa do tópico, sem travar */
  a.$("editor").value = "Qual é a capital da França? :: Paris :: geografia";
  a.bancAlvoDefinir("Reforma Tributária", "LC 9.999/2025");
  const hb = a.$("bancAlvoHerdados");
  const bts = hb ? Array.from(hb.querySelectorAll("button")) : [];
  ok(hb && hb.hidden === false && /não foram salvos/.test(hb.textContent) && bts[0] && bts[0].id === "btnHerdClassificar" && a.$("btnHerdSalvarAqui") && a.$("btnHerdTirar"),
    "H3 começar um tópico com cartões de outro assunto: a caixa pergunta, e 'salvar nos tópicos deles' vem primeiro: " + bts.map((b) => b.id).join(","));
  a.$("btnHerdManter").onclick();
  ok(a.$("bancAlvoHerdados").hidden === true && /Paris/.test(a.$("editor").value), "H3a 'manter e juntar' fecha a faixa e não mexe na bancada");
  a.bancAlvoSair();
  a.$("editor").value = "O art. 19 manda pagar em {{c1::24 dias}}. :: :: " + a.matEtiquetasTopico("Reforma Tributária", "LC 9.999/2025", "", "resumo")[0];
  a.bancAlvoDefinir("Reforma Tributária", "LC 9.999/2025");
  const bts2 = Array.from(a.$("bancAlvoHerdados").querySelectorAll("button"));
  ok(bts2[0] && bts2[0].id === "btnHerdSalvarAqui", "H3b com as etiquetas do tópico, 'salvar aqui' vem primeiro: " + bts2.map((b) => b.id).join(","));
  await conduzir(a, a.bancAlvoSalvar(), true);
  a.bancAlvoDefinir("Outra Disciplina", "Outro Tópico");
  ok(/já foram salvos em/.test(a.$("bancAlvoHerdados").textContent) && a.$("btnHerdTirar"), "H4 os cartões já salvos: a caixa diz onde estão e oferece tirar da bancada");
  a.$("btnHerdTirar").onclick();
  ok(a.$("editor").value === "" && a.$("bancAlvoHerdados").hidden === true, "H4a tirar da bancada esvazia e fecha a faixa");
  a.bancAlvoSair();

  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
