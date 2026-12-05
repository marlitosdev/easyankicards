/* UM GESTO SÓ PARA REGISTRAR — e ele acerta o tipo sozinho.
 *
 * O defeito relatado: resolver questões de um tópico que estava para
 * revisar somava as horas mas NÃO cumpria a revisão. O tópico continuava
 * cobrado na agenda dia após dia, com o tempo entrando numa conta e a
 * revisão em outra — e nada na tela dizia que as duas tinham se
 * separado.
 *
 * A causa era um valor de preenchimento: a tela de questões mandava
 * "feito: false" para o registro, e o registro respeita o que recebe.
 * "false" não era informação, era chute — e o chute estava sempre errado
 * justamente nos tópicos já estudados. */
const { rodar } = require("./fumaca.js");

const EDITAL = [
  "# TCE-PE | prova: 2027-06-01 | horas: 40",
  "@ Direito Financeiro :: 5",
  "+ Lei 4.320 :: 5",
  "+ Restos a pagar :: 4",
].join("\n");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };

  const preparar = (api) => {
    api.matIniciar(); api.edIniciar(); api.edCarregarLista();
    api.edCriar("TCE-PE", EDITAL);
    api.$("editalTexto").value = EDITAL;
    api.$("edHoras").value = 40;
    api.$("edProva").value = "2027-06-01";
    return api.matChave("Direito Financeiro", "Lei 4.320");
  };

  /* ---- G1: tópico novo abre como ESTUDO ---- */
  {
    const { api } = rodar();
    preparar(api);
    api.edProgressoPor({});
    api.abrirRegistro({ nome: "Lei 4.320", disciplina: "Direito Financeiro",
      chave: api.matChave("Direito Financeiro", "Lei 4.320"), minutos: 30 });

    ok(api.$("dlgRegistro").open === true, "G1 a janela de registro nao abriu");
    ok(api.regTipoAtual() === "feito",
       "G1b topico nunca estudado devia abrir como estudo: " + api.regTipoAtual());
    /* O BOTÃO DIZ O QUE VAI FAZER — decisao silenciosa vira informacao */
    ok(/estudo/i.test(api.$("btnRegEstudo").textContent || ""),
       "G1c o botao nao diz que vai lancar estudo: "
       + api.$("btnRegEstudo").textContent);
    /* o seletor mostra o tipo escolhido e o porquê da sugestão */
    ok(api.$("btnRegTipoEstudo").getAttribute("aria-pressed") === "true" && api.$("btnRegTipoRevisao").getAttribute("aria-pressed") === "false"
       && /ainda não foi estudado/.test(api.$("regTipoPorque").textContent),
       "G1d o seletor marca 'Estudo' e diz por que: " + api.$("regTipoPorque").textContent);
  }

  /* ---- G2: tópico já estudado abre como REVISÃO ---- */
  {
    const { api } = rodar();
    const ch = preparar(api);
    api.edProgressoPor({ [ch]: { e: "feito", d: "2026-08-01" } });
    api.abrirRegistro({ nome: "Lei 4.320", disciplina: "Direito Financeiro",
      chave: ch, minutos: 30 });

    ok(api.regTipoAtual() === "revisado",
       "G2 topico ja estudado devia abrir como revisao: " + api.regTipoAtual());
    ok(/revis/i.test(api.$("btnRegEstudo").textContent || ""),
       "G2b o botao principal nao diz que vai lancar revisao: "
       + api.$("btnRegEstudo").textContent);
    /* A FORMA ACOMPANHA: um lançamento de revisão que chega com
     * "leitura" marcada e nada de "revisão" conta o tempo na conta
     * errada. */
    ok((api.regFormasAtual() || []).indexOf("revisao") >= 0,
       "G2c a forma 'revisao' nao veio marcada: "
       + JSON.stringify(api.regFormasAtual()));

    /* DOIS BOTÕES VIRARAM UM. O app ja sabe se o topico e novo ou esta
     * para revisar; perguntar isso a pessoa e transferir para ela uma
     * classificacao que o plano faz melhor — e errar aqui nao dava aviso
     * nenhum. */
    const html = require("fs").readFileSync(
      require("path").join(__dirname, "..", "docs", "index.html"), "utf8");
    ok(html.indexOf('id="btnRegRevisao"') < 0,
       "G2d o segundo botao de registrar voltou ao rodape");
    ok(html.indexOf('id="btnRegTipoEstudo"') >= 0 && html.indexOf('id="btnRegTipoRevisao"') >= 0 && html.indexOf('id="btnRegOutro"') < 0,
       "G2e a saida para quem discorda e o seletor Estudo | Revisao (o botao 'lancar como o outro' saiu)");
  }

  /* ---- G3: discordar do app continua possível ---- */
  {
    const { api } = rodar();
    const ch = preparar(api);
    api.edProgressoPor({ [ch]: { e: "feito", d: "2026-08-01" } });
    api.abrirRegistro({ nome: "Lei 4.320", disciplina: "Direito Financeiro",
      chave: ch, minutos: 30 });

    ok(api.regTipoAtual() === "revisado", "G3 premissa: devia abrir em revisao");
    /* reler um topico que voce mal viu e estudo novo, nao revisao — e a
     * pessoa e quem sabe disso */
    api.$("btnRegTipoEstudo").onclick();
    ok(api.regTipoAtual() === "feito",
       "G3b o botao de excecao nao trocou o tipo: " + api.regTipoAtual());
    ok(/estudo/i.test(api.$("btnRegEstudo").textContent || ""),
       "G3c o botao principal nao acompanhou a troca: "
       + api.$("btnRegEstudo").textContent);
    /* E A FORMA ACOMPANHA. Quem clica aqui esta declarando "esta sessao
     * foi da outra natureza"; manter "leitura" marcada num lancamento de
     * revisao mandaria o tempo para a conta errada — e essa divergencia
     * ninguem percebe depois. */
    ok((api.regFormasAtual() || []).indexOf("leitura") >= 0,
       "G3c2 virou estudo e a forma continuou 'revisao': "
       + JSON.stringify(api.regFormasAtual()));

    api.$("btnRegTipoEstudo").onclick();
    ok(api.regTipoAtual() === "feito", "G3c3 tocar no tipo ja escolhido nao troca");
    api.$("btnRegTipoRevisao").onclick();
    ok(api.regTipoAtual() === "revisado", "G3d nao voltou ao tipo original");
    ok((api.regFormasAtual() || []).indexOf("revisao") >= 0,
       "G3e voltou para revisao e a forma continuou 'leitura': "
       + JSON.stringify(api.regFormasAtual()));
  }

  /* ---- G5: a sugestão segue a SITUAÇÃO real, não só "já foi estudado?" ---- */
  {
    const { api } = rodar();
    const ch = preparar(api);
    const hoje = (() => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); })();
    const menos = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
    const abrir = (marca) => { api.edProgressoPor(marca ? { [ch]: marca } : {}); api.abrirRegistro({ nome: "Lei 4.320", disciplina: "Direito Financeiro", chave: ch, minutos: 30 }); };
    abrir({ e: "feito", d: hoje });
    ok(/continuação: estudado hoje/.test(api.$("regSub").textContent) && !/revisão/.test(api.$("regSub").textContent), "G5-0 o subtítulo diz 'continuação', não 'revisão': " + api.$("regSub").textContent);
    ok(api.regTipoAtual() === "feito" && (api.regFormasAtual() || []).indexOf("leitura") >= 0 && /estudou este tópico hoje/.test(api.$("regTipoPorque").textContent),
       "G5 estudado HOJE: a nova sessão é continuação (estudo), não revisão: " + api.regTipoAtual() + " | " + api.$("regTipoPorque").textContent);
    abrir({ e: "feito", d: menos(3) });
    ok(api.regTipoAtual() === "feito" && /há 3 dia\(s\); a revisão vence em 4 dia\(s\)/.test(api.$("regTipoPorque").textContent), "G5b estudado há 3 dias (revisão vence em 7): estudo: " + api.$("regTipoPorque").textContent);
    abrir({ e: "feito", d: menos(7) });
    ok(api.regTipoAtual() === "revisado" && /há 7 dia\(s\); a revisão venceu/.test(api.$("regTipoPorque").textContent), "G5c no 7º dia a revisão venceu: revisão");
    abrir({ e: "revisado", d: hoje });
    ok(api.regTipoAtual() === "revisado" && /já foi revisado/.test(api.$("regTipoPorque").textContent), "G5d já revisado: outra sessão é nova revisão");
    abrir({ e: "feito", d: null });
    ok(api.regTipoAtual() === "revisado" && /sem data/.test(api.$("regTipoPorque").textContent), "G5e estudado sem data (base antiga): revisão");
    /* trocar avisa que foi escolha da pessoa */
    abrir({ e: "feito", d: hoje });
    api.$("btnRegTipoRevisao").onclick();
    ok(api.regTipoAtual() === "revisado" && /^Você escolheu o outro tipo\. \(Sugestão do app: estudo/.test(api.$("regTipoPorque").textContent), "G5f trocando, o texto diz que a escolha foi sua e lembra a sugestão: " + api.$("regTipoPorque").textContent);
    ok(api.regTipoPadrao({ feito: true, quando: menos(10) }).tipo === "revisado" && api.regTipoPadrao({ feito: true, quando: menos(2) }).motivo === "recente" && api.regTipoPadrao(null).tipo === "feito", "G5g regTipoPadrao calcula pelos dias quando o item só traz a data");
  }

  /* ---- G6: revisar o que NUNCA foi estudado pergunta antes ---- */
  {
    const { api } = rodar();
    const ch = preparar(api);
    api.edProgressoPor({});
    api.abrirRegistro({ nome: "Lei 4.320", disciplina: "Direito Financeiro", chave: ch, minutos: 30 });
    api.$("btnRegTipoRevisao").onclick();
    ok(api.regAlvoNuncaEstudado() === true, "G6 premissa: o tópico nunca foi estudado");
    const antes = api.edDiarioAtual().length;
    /* (v18.58.0) sem tempo informado, o botão não grava (e avisa) */
    ok(api.$("btnRegEstudo").onclick() instanceof Promise, "G6-0 premissa: o botão é assíncrono");
    await Promise.resolve();
    ok(api.edDiarioAtual().length === antes && /Informe quanto tempo você estudou/.test(api.$("toast").textContent) && api.$("dlgRegistro").open === true,
       "G6-1 sem tempo informado não grava: avisa e fica no registro (o sugerido não vira estudo sozinho)");
    api.regTempoDefinir(30, "voce");
    const p = api.$("btnRegEstudo").onclick();
    let pronto = false; p.then(() => { pronto = true; });
    for (let k = 0; k < 12 && !pronto; k++) { await Promise.resolve(); try { api._uiFechar(false); } catch (e) {} }
    await p;
    ok(api.edDiarioAtual().length === antes && api.$("dlgRegistro").open === true && !api.edProgressoAtual()[ch], "G6b cancelar a pergunta não lança nada (volta ao registro)");
    const p2 = api.$("btnRegEstudo").onclick();
    pronto = false; p2.then(() => { pronto = true; });
    for (let k = 0; k < 12 && !pronto; k++) { await Promise.resolve(); try { api._uiFechar(true); } catch (e) {} }
    await p2;
    ok(api.edDiarioAtual().length === antes + 1 && api.edProgressoAtual()[ch] && api.edProgressoAtual()[ch].e === "revisado", "G6c confirmando (estudou fora do app), lança a revisão");
    /* estudo comum não pergunta nada e continua síncrono */
    api.edProgressoPor({});
    api.abrirRegistro({ nome: "Lei 4.320", disciplina: "Direito Financeiro", chave: ch, minutos: 30 });
    const n0 = api.edDiarioAtual().length;
    api.$("regMinutos").value = 25;
    ((api.$("regMinutos")._ouv || {}).input || []).forEach((fn) => fn());
    await api.$("btnRegEstudo").onclick();
    ok(api.edDiarioAtual().length === n0 + 1, "G6d registrar ESTUDO de tópico novo não pergunta nada (e grava na hora)");
    const ult = api.edDiarioAtual()[api.edDiarioAtual().length - 1];
    ok(ult.m === 25 && ult.mo === "voce", "G6e grava o tempo digitado, com a origem 'voce': " + JSON.stringify([ult.m, ult.mo]));
  }

  /* ---- G7: o tempo também em horas e minutos, e quanto a agenda reservou ---- */
  {
    const { api } = rodar();
    const ch = preparar(api);
    api.edProgressoPor({});
    api.abrirRegistro({ nome: "Lei 4.320", disciplina: "Direito Financeiro", chave: ch, minutos: 90 });
    /* (v18.58.0) o campo nasce VAZIO; o reservado pela agenda é sugestão, a um toque */
    ok(api.$("regMinutos").value === "" && /^Quanto tempo você estudou de verdade\?.* · a agenda reservou 1h30 para esta sessão$/.test(api.$("regMinFmt").textContent),
       "G7 ao abrir: o campo vazio, a pergunta e o reservado pela agenda: " + api.$("regMinFmt").textContent);
    ok(api.$("btnRegUsarPlano").hidden === false && /usar o sugerido \(1h30\)/.test(api.$("btnRegUsarPlano").textContent), "G7-1 o sugerido fica a um toque: " + api.$("btnRegUsarPlano").textContent);
    api.$("btnRegUsarPlano").onclick();
    ok(api.$("regMinutos").value == 90 && /^= 1h30 · tempo sugerido — confira/.test(api.$("regMinFmt").textContent) && api.regTempoOrigemAtual() === "plano" && api.$("btnRegUsarPlano").hidden === true,
       "G7-2 'usar o sugerido' põe 1h30 no campo, dizendo que é o sugerido: " + api.$("regMinFmt").textContent);
    api.$("regMinutos").value = 55;
    ((api.$("regMinutos")._ouv || {}).input || []).forEach((fn) => fn());
    ok(api.$("regMinFmt").textContent === "= 55min · a agenda reservou 1h30 para esta sessão", "G7b mudou o tempo: diz o novo em h/min e lembra o reservado: " + api.$("regMinFmt").textContent);
    const atalhos = Array.from(api.$("regAtalhos").children);
    atalhos.find((b) => b.textContent === "+15m").onclick();
    ok(api.$("regMinutos").value == 70 && api.$("regMinFmt").textContent === "= 1h10 · a agenda reservou 1h30 para esta sessão", "G7c o atalho +15m soma e o texto acompanha: " + api.$("regMinFmt").textContent);
    atalhos.find((b) => b.textContent === api.t("ed_reg_zerar")).onclick();
    ok(api.$("regMinutos").value === "" && /^Quanto tempo você estudou/.test(api.$("regMinFmt").textContent), "G7d zerar esvazia o campo e o texto volta a perguntar");
    /* (19.254.0) a régua saiu; − e + mexem de 5 em 5, e o − nunca passa do zero */
    ok(!api.$("regMinSlider"), "G7e a régua do tempo saiu da janela");
    api.$("btnRegMais").onclick(); api.$("btnRegMais").onclick();
    ok(api.$("regMinutos").value == 10 && /^= 10min ·/.test(api.$("regMinFmt").textContent), "G7f o + soma 5 de cada vez: " + api.$("regMinutos").value);
    api.$("regMinutos").value = 47;
    ((api.$("regMinutos")._ouv || {}).input || []).forEach((fn) => fn());
    api.$("btnRegMenos").onclick();
    ok(api.$("regMinutos").value == 45, "G7g o − arredonda para o múltiplo de 5 de baixo: " + api.$("regMinutos").value);
    api.$("btnRegMais").onclick();
    ok(api.$("regMinutos").value == 50, "G7h o + vai ao múltiplo de 5 seguinte: " + api.$("regMinutos").value);
    api.$("regMinutos").value = 5;
    ((api.$("regMinutos")._ouv || {}).input || []).forEach((fn) => fn());
    api.$("btnRegMenos").onclick(); api.$("btnRegMenos").onclick();
    ok(api.$("regMinutos").value === "" && /^Quanto tempo você estudou/.test(api.$("regMinFmt").textContent), "G7i o − para no zero (campo vazio): " + api.$("regMinutos").value);
  }

  /* ---- G8 (19.254.0): o rodapé diz o que vai ser gravado, e a lista longa de ramos não tem rolagem própria ---- */
  {
    const { api } = rodar();
    const ch = preparar(api);
    api.edProgressoPor({});
    api.abrirRegistro({ nome: "Lei 4.320", disciplina: "Direito Financeiro", chave: ch, minutos: 90 });
    const rod = () => api.$("regRodapeResumo").textContent;
    ok(rod() === "Estudo · falta o tempo" && /reg-tempo-falta/.test(api.$("regRodapeResumo").className || ""), "G8 sem tempo, o rodapé diz que falta: " + rod());
    api.$("btnRegUsarPlano").onclick();
    ok(rod() === "Estudo · 1h30", "G8a o rodapé acompanha o tempo: " + rod());
    Array.from(api.$("regDificuldade").children)[0].onclick();
    ok(rod() === "Estudo · 1h30 · Difícil", "G8b e o 'Como foi?': " + rod());
    api.$("btnRegTipoRevisao").onclick && api.$("btnRegTipoRevisao").onclick();
    ok(/^Revisão · /.test(rod()), "G8c e o tipo: " + rod());
    api.$("btnRegFechar").onclick();
    const html = require("fs").readFileSync(require("path").join(__dirname, "..", "docs", "index.html"), "utf8");
    const i0 = html.indexOf('<dialog id="dlgRegistro"'), dlg = html.slice(i0, html.indexOf("</dialog>", i0));
    const corpo = dlg.indexOf('id="regCorpo"'), rodape = dlg.indexOf('id="regRodapeResumo"'), salvar = dlg.indexOf('id="btnRegEstudo"');
    ok(corpo > 0 && rodape > dlg.lastIndexOf("</details>") && salvar > rodape, "G8d o salvar e o resumo ficam fora do miolo que rola");
    ok(!/\.reg-ramos-fila\{[^}]*max-height/.test(html) && /\.reg-corpo\{[^}]*overflow:auto/.test(html), "G8e uma rolagem só: a do miolo, não a da lista de ramos");
    ok(!/data-i18n="ed_cf_dica"/.test(dlg) && /data-i18n-title="ed_cf_dica"/.test(dlg) && /data-i18n-title="ed_reg_forma_dica"/.test(dlg), "G8f as dicas longas viraram balão do título");

    /* 14 ramos: 8 à vista (o marcado entre eles, mesmo sendo o último), o resto atrás de "+ 6 ramos" */
    const ramos = Array.from({ length: 14 }, (_, k) => ({ id: "r" + k, nome: "Ramo " + k, minutos: 20, peso: 3, w: 1 }));
    api.abrirRegistro({ nome: "Tópico grande", disciplina: "Direito Financeiro", chave: "direito financeiro›tópico grande", porque: "", minutos: 30, sessao: ["r13"], ramos });
    const lins = () => api.$("regRamos").children;
    const vis = () => lins().filter((l) => !l.hidden);
    ok(lins().length === 14 && vis().length === 8 && vis().some((l) => /Ramo 13/.test(l.textContent)), "G8g lista longa: 8 à vista, com o marcado: " + vis().length);
    ok(api.$("btnRegRamosMais").hidden === false && api.$("btnRegRamosMais").textContent === "+ 6 ramos", "G8h o resto a um toque: " + api.$("btnRegRamosMais").textContent);
    api.$("btnRegRamosMais").onclick();
    ok(vis().length === 14 && api.$("btnRegRamosMais").textContent === api.t("ed_reg_ramos_recolher"), "G8i abre a lista inteira e oferece recolher");
    api.$("btnRegRamosTodos").onclick();
    ok(api.$("regRodapeResumo").textContent === "Estudo · falta o tempo · 14 ramos", "G8j 'Todos' vale para todos, e o rodapé conta: " + api.$("regRodapeResumo").textContent);
    api.$("btnRegFechar").onclick();
    api.abrirRegistro({ nome: "Tópico grande", disciplina: "Direito Financeiro", chave: "direito financeiro›tópico grande", porque: "", minutos: 30, sessao: [], ramos });
    ok(vis().length === 8, "G8k a janela seguinte volta recolhida");
  }

  /* ---- G9 (19.255.0): somar outro tópico do edital — busca, cartão, tempo repartido, "ajustar", grupo no diário e desfazer ---- */
  {
    const { api } = rodar();
    const ch = preparar(api);
    api.edProgressoPor({});
    api.abrirRegistro(api.edItemDoPlano("Direito Financeiro", "Lei 4.320"));
    ok(api.$("regExtras").hidden === true && api.$("btnRegSomar").hidden === false && api.$("regSomarBusca").hidden === true, "G9 a janela abre com um tópico só e o 'somar' à vista");
    api.$("btnRegSomar").onclick();
    const sug = () => api.$("regSomarSug").querySelectorAll(".reg-somar-item");
    ok(api.$("regSomarBusca").hidden === false && sug().length === 1 && /Restos a pagar/.test(sug()[0].textContent), "G9a a busca sugere os outros tópicos do edital (sem o principal): " + sug().map((b) => b.textContent));
    api.$("regSomarCampo").value = "xyz";
    ((api.$("regSomarCampo")._ouv || {}).input || []).forEach((fn) => fn());
    ok(sug().length === 0 && /Nenhum tópico/.test(api.$("regSomarSug").textContent), "G9b busca sem resultado diz que não achou");
    api.$("regSomarCampo").value = "restos";
    ((api.$("regSomarCampo")._ouv || {}).input || []).forEach((fn) => fn());
    sug()[0].onclick();
    const cards = () => api.$("regExtras").querySelectorAll(".reg-extra");
    ok(cards().length === 1 && api.$("regSomarBusca").hidden === true && /Restos a pagar/.test(cards()[0].textContent) && /Estudo/.test(cards()[0].textContent),
      "G9c o tópico somado vira um cartão, como estudo (nunca estudado): " + (cards()[0] && cards()[0].textContent));
    ok(/2 tópicos/.test(api.$("regRodapeResumo").textContent) && /Informe o tempo total/.test(api.$("regPartilha").textContent), "G9d sem tempo: o rodapé conta 2 tópicos e a repartição pede o total");
    api.$("regMinutos").value = 60;
    ((api.$("regMinutos")._ouv || {}).input || []).forEach((fn) => fn());
    ok(/^Repartido pelo que a agenda reservou: /.test(api.$("regPartilha").textContent), "G9e com tempo, diz como se repartiu: " + api.$("regPartilha").textContent);
    /* ajustar: um campo no cartão; o principal fica com o resto */
    api.$("regPartilha").querySelectorAll(".reg-partilha-ajustar")[0].onclick();
    const campo = () => cards()[0].querySelectorAll("input")[0];
    ok(!!campo(), "G9f 'ajustar' abre um campo de minutos no cartão");
    campo().value = 65;
    ((campo()._ouv || {}).input || []).forEach((fn) => fn());
    ok(/passam do total/.test(api.$("regPartilha").textContent), "G9g somados acima do total: a tela avisa: " + api.$("regPartilha").textContent);
    const n0 = api.edDiarioAtual().length;
    await api.$("btnRegEstudo").onclick();
    ok(api.edDiarioAtual().length === n0 && api.$("dlgRegistro").open === true, "G9h com um tópico sem tempo, não grava (e a janela fica aberta)");
    campo().value = 20;
    ((campo()._ouv || {}).input || []).forEach((fn) => fn());
    ok(/fica com o resto: 40min/.test(api.$("regPartilha").textContent), "G9i o principal fica com o resto: " + api.$("regPartilha").textContent);
    Array.from(api.$("regDificuldade").children)[0].onclick();
    await api.$("btnRegEstudo").onclick();
    const novas = api.edDiarioAtual().slice(n0);
    const a = novas.find((x) => /Lei 4.320/.test(x.n)), b = novas.find((x) => /Restos a pagar/.test(x.n));
    ok(novas.length === 2 && a && b && a.g && a.g === b.g && a.m === 40 && b.m === 20 && a.a === "feito" && b.a === "feito",
      "G9j duas linhas no diário, com o mesmo g e a sua parte do tempo: " + JSON.stringify(novas.map((x) => [x.n, x.m, x.a, x.g])));
    ok(!a.q && !b.q && JSON.stringify(a.f) === JSON.stringify(b.f), "G9k as formas valem para os dois; sem questões contadas, nenhuma linha inventa questões");
    ok(/registro conjunto gravado \(2 tópicos\)/.test(api.registroTexto()), "G9l o registro de diagnóstico guarda o grupo");
    api.abrirDiario && api.abrirDiario();
    const conj = api.$("diarioLista").querySelectorAll(".di-conj");
    ok(conj.length >= 2 && /conjunto · 2 tópicos/.test(conj[0].textContent), "G9m o diário marca as linhas do registro conjunto: " + conj.length);
    api.$("dlgDiario") && api.$("dlgDiario").close && api.$("dlgDiario").close();
    api.edDesfazerUltimoRegistro();
    ok(api.edDiarioAtual().length === n0 && !api.edProgressoAtual()[ch], "G9n o desfazer tira as duas linhas e devolve a marca de antes");
    /* a janela seguinte começa com um tópico só */
    api.abrirRegistro(api.edItemDoPlano("Direito Financeiro", "Lei 4.320"));
    ok(cards().length === 0 && api.$("regPartilha").hidden === true, "G9o a janela seguinte não herda os tópicos somados");
    api.$("btnRegFechar").onclick();
  }

  /* ---- G4: o defeito relatado — questões de um tópico em revisão ---- */
  {
    const { api } = rodar();
    const ch = preparar(api);
    api.edProgressoPor({ [ch]: { e: "feito", d: "2026-08-01" } });

    api.qsAplicar([
      { tipo: "ce", enunciado: "Pertencem ao exercício as receitas nele "
          + "arrecadadas.", gabarito: "C", disciplina: "Direito Financeiro",
        topico: "Lei 4.320", chave: ch },
    ]);
    api.qsSessaoIniciar(api.qsTodas());
    api.qsResponder("C");
    api.qsUiRegistrarEstudo();

    ok(api.$("dlgRegistro").open === true,
       "G4 o registro por questoes nao abriu");
    /* AQUI ESTAVA O DEFEITO: a tela de questoes mandava "feito: false", o
     * registro respeitava, e a sessao entrava como estudo novo. O tempo
     * somava; a revisao continuava pendente. */
    ok(api.regTipoAtual() === "revisado",
       "G4b resolver questoes de um topico em revisao abriu como estudo novo — "
       + "o tempo entra e a revisao nunca se cumpre");
    ok(/revis/i.test(api.$("btnRegEstudo").textContent || ""),
       "G4c o botao nao diz que vai lancar revisao: "
       + api.$("btnRegEstudo").textContent);
    /* e as questoes resolvidas chegam contadas no formulario */
    ok(String(api.$("regQFeitas").value || "") === "1",
       "G4d as questoes respondidas nao chegaram no registro: "
       + api.$("regQFeitas").value);

    /* e um topico NOVO, pelo mesmo caminho, continua entrando como
     * estudo — a correcao nao pode ter invertido o problema */
    const ch2 = api.matChave("Direito Financeiro", "Restos a pagar");
    api.qsAplicar([
      { tipo: "ce", enunciado: "Restos a pagar são despesas empenhadas e não "
          + "pagas até 31 de dezembro.", gabarito: "C",
        disciplina: "Direito Financeiro", topico: "Restos a pagar", chave: ch2 },
    ]);
    api.qsSessaoIniciar(api.qsTodas().filter((q) => q.chave === ch2));
    api.qsResponder("C");
    api.qsUiRegistrarEstudo();
    ok(api.regTipoAtual() === "feito",
       "G4e topico novo pelo caminho das questoes virou revisao: "
       + api.regTipoAtual());
  }

  /* ---- G5: criar cartão ou questão repinta a agenda ---- */
  {
    const { api } = rodar();
    const ch = preparar(api);
    api.edProgressoPor({});
    api.hubPintarAgenda();

    const indicadores = () => {
      const box = api.$("edAgendaTopo");
      const achar = (el, saida) => {
        Array.from(el.children || []).forEach((f) => {
          /* (19.94.0) o material da linha é texto: "tem: … 1 cartão" */
          if (/(^| )ed-item-tem( |$)/.test(f.className || "") && /cart/i.test(f.textContent || "")) saida.push(f);
          achar(f, saida);
        });
        return saida;
      };
      return achar(box, []).length;
    };
    const antes = indicadores();

    /* O DEFEITO: gravar funcionava, e a agenda so mostrava depois de um
     * F5. Quem nao sabe disso conclui que a gravacao falhou e refaz o
     * trabalho — duas vezes o mesmo esforco, com o app dizendo que nada
     * aconteceu. */
    api.matGravarCartoes(ch, "Pergunta :: Resposta :: fin",
      { disciplina: "Direito Financeiro", topico: "Lei 4.320" });

    ok(indicadores() > antes,
       "G5 criar um cartao nao acendeu o indicador na agenda sem F5 ("
       + antes + " -> " + indicadores() + ")");

    /* A MUDANÇA TEM DE SER PERCEBIDA: um indicador que acende sem
     * transicao, numa lista de dez linhas, acende fora do campo de visao
     * e e como se nao tivesse acendido.
     *
     * O setTimeout do stub roda NA HORA — entao o pisca seria posto e
     * retirado no mesmo instante, e o teste nunca veria o estado
     * intermediario, que e justamente o que a pessoa ve. Segurar as
     * chamadas adiadas e o que permite olhar para ele. */
    const box = api.$("edAgendaTopo");
    const achaPisca = (el, saida) => {
      Array.from(el.children || []).forEach((f) => {
        if (/ed-piscou/.test(f.className || "")) saida.push(f);
        achaPisca(f, saida);
      });
      return saida;
    };
    api.segurarAdiados();
    api.hubPiscarLinha(ch);
    ok(achaPisca(box, []).length > 0,
       "G5b a linha que mudou nao piscou — a mudanca passa despercebida");
    /* e o pisca SAI depois: destaque permanente deixaria a lista inteira
     * marcada ao fim de uma sessao de estudo */
    api.soltarAdiados();
    ok(achaPisca(api.$("edAgendaTopo"), []).length === 0,
       "G5b2 o pisca ficou preso na linha — vira destaque permanente");

    /* e pisca a linha CERTA, nao qualquer uma */
    api.segurarAdiados();
    api.hubPiscarLinha("disciplina que nao existe›topico nenhum");
    ok(achaPisca(api.$("edAgendaTopo"), []).length === 0,
       "G5b3 piscou uma linha que nao tem nada a ver com a mudanca");
    api.soltarAdiados();

    /* e a chave fica na linha: e o que permite reencontra-la depois da
     * repintura, para piscar exatamente a que mudou */
    const linhas = [];
    const achaLinhas = (el) => Array.from(el.children || []).forEach((f) => {
      if (/(^| )ed-item( |$)/.test(f.className || "")) linhas.push(f);
      achaLinhas(f);
    });
    achaLinhas(box);
    ok(linhas.some((l) => l.dataset && l.dataset.chave),
       "G5c as linhas da agenda nao carregam a chave do topico");
  }

  falhas.quantas = n;
  return falhas;
}

module.exports = { testes };
