/* =====================================================================
 * APRENDER A USAR "Para conferir" (19.340.0) — docs/esteira-aprender.js
 *
 * O QUE PRECISA SER VERDADE:
 *  A1. O exemplo não grava nada: nem a fila, nem o material, nem as recusas, nem a cópia de antes. Nem com proposta de verdade esperando.
 *  A2. Nele dá para aceitar, ajustar, escolher item a item, recusar e desfazer, com as palavras da tela de verdade.
 *  A3. O que um agente propõe com o exemplo aberto entra na fila de verdade, e o botão de sair diz quantas esperam.
 *  A4. As dicas: uma por vez, ao lado do que explicam, uma vez só; quem já decidiu propostas não as vê; o "?" mostra de novo.
 *  A5. "O que a IA pode": todo comando que propõe tem a sua frase, e nenhuma frase sobra. Os dois idiomas; tudo ligado.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");
const src = (a) => fs.readFileSync(path.join(__dirname, "..", a), "utf8");
const EDITAL = ["# Concurso Teste | prova: 2099-03-14 | horas: 20", "@ Português :: 5q", "+ Crase :: 2", "+ Pontuação :: 2"].join("\n");
const CR = { disciplina: "Português", topico: "Crase" }, K = "português›crase";
const CHEIO = " A regra geral é a fusão da preposição exigida pelo termo anterior com o artigo feminino do seguinte.\n+ Saiba mais — a troca por palavra masculina revela o artigo.";

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const cria = async (guardado) => {
    const r = rodar({ lojaInicial: Object.assign({ eac_editais: JSON.stringify([{ id: "ed1", nome: "Concurso Teste", texto: EDITAL, progresso: {} }]), eac_edital_atual: "ed1" }, guardado) });
    const { api, janela } = r, conta = { fila: 0, copias: 0 }, fila = { lista: [] };
    api.bkAntesLojaDefinir({ ler: async () => [], gravar: async () => { conta.copias++; } });
    api.estLojaDefinir({ ler: async () => JSON.parse(JSON.stringify(fila.lista)), gravar: async (l) => { conta.fila++; fila.lista = JSON.parse(JSON.stringify(l)); } });
    api.matIniciar(); api.edIniciar(); api.hubIniciar(); await api.estIniciar(); api.aprIniciar();
    api.cqGravar(K, "Há crase antes de horas? :: Sim." + CHEIO, CR);
    const el = (id) => janela.document.getElementById(id), tx = () => el("estLista").textContent;
    const propor = async (texto, onde) => { const x = await janela.eac.executar("material.anexarCartoes", Object.assign({ texto, agente: "Claude" }, onde || CR)); ok(x.ok, "preparo: " + JSON.stringify(x)); return x.ids && x.ids[0]; };
    const dica = () => { const L = el("dlgEsteira").querySelectorAll(".apr-dica").concat(el("estBarra").querySelectorAll(".apr-dica"), el("estLista").querySelectorAll(".apr-dica")).filter((x, i, a) => a.indexOf(x) === i); return L.length > 1 ? "duas" : L.length ? L[0].dataset.n : ""; };
    const visto = () => janela.localStorage.getItem("eac_est_dicas");
    return { api, janela, el, tx, conta, fila, propor, dica, visto };
  };

  /* ---- A1, A2: o exemplo inteiro, a partir da tela vazia ---- */
  {
    const { api, janela, el, tx, conta, fila } = await cria();
    await api.estAbrir();
    ok(el("btnEstExemplo") && /Ver um exemplo/.test(tx()), "A2a a tela vazia não oferece o exemplo: " + tx());
    const antes = { mat: api.cqTexto(K), f: conta.fila, l: JSON.stringify(Object.assign({}, janela.localStorage._d || {})) };
    await el("btnEstExemplo").onclick();
    ok(/^EXEMPLO: nada aqui vai para o seu material/.test(el("estResumo").textContent) && el("dlgEsteira").classList.contains("apr-exemplo"), "A2b sem a faixa: " + el("estResumo").textContent);
    ok(/Reescrever 1 cartão/.test(tx()) && /2 cartões novos/.test(tx()) && /⚠ Parecido com um que você já tem/.test(tx()) && /Como era/.test(tx()) && /Como fica/.test(tx()), "A2c faltou proposta: " + tx().slice(0, 500));
    ok(el("estRodape").hidden && el("btnEstCopiar").hidden && el("btnEstPedir").hidden && el("btnEstSugerir").hidden, "A2d botões da fila de verdade no exemplo");
    ok(/Para conferir \(2\)/.test(el("estFiltros").textContent) && el("btnAprSair").textContent === "✖ Sair do exemplo", "A2e as abas: " + el("estFiltros").textContent);
    /* ajustar: texto que não é cartão não passa */
    el("btnAprAj_a").onclick();
    el("aprAjuste").value = "isto não é cartão"; el("btnAprAjGuardar").onclick();
    ok(!api.aprExVer().P[0].itens[0].ajustado && api.aprExVer().ajustando === "a", "A2f aceitou um ajuste que não forma cartão");
    el("aprAjuste").value = "Há crase antes de verbo? :: Nunca."; el("btnAprAjGuardar").onclick();
    ok(/Nunca\./.test(tx()) && /ajustado por você/.test(tx()), "A2f o ajuste não apareceu: " + tx().slice(0, 300));
    el("btnEstAc_exemplo1").onclick();
    ok(/1 cartão entrou\. No exemplo, nada foi gravado\./.test(tx()) && !/Reescrever 1 cartão/.test(tx()) && /Decididas \(1\)/.test(el("estFiltros").textContent), "A2g aceitar: " + tx().slice(0, 300));
    el("btnAprFxDes").onclick();
    ok(/Reescrever 1 cartão/.test(tx()) && /Decididas \(0\)/.test(el("estFiltros").textContent), "A2h desfazer pela faixa");
    /* a de dois itens: o com alerta não entra sem a pessoa escolher */
    ok(/^1 entra\. 1 com alerta fica em Depois\./.test(el("aprBarra").textContent) && el("btnEstAc_exemplo2").textContent === "Aceitar 1 e guardar 1", "A2i a barra: " + el("aprBarra").textContent);
    el("btnEstIt_nao_exemplo2_c").onclick();
    ok(/^1 entra\. 1 recusado\./.test(el("aprBarra").textContent), "A2i a barra não acompanha a escolha: " + el("aprBarra").textContent);
    el("btnEstAc_exemplo2").onclick();
    ok(/1 cartão entrou\. 1 recusado\./.test(tx()) && /Decididas \(2\)/.test(el("estFiltros").textContent), "A2j aceitar item a item: " + tx().slice(0, 200));
    el("btnAprAba_feito").onclick();
    ok(/✓ entrou/.test(tx()) && /recusado/.test(tx()) && !/✓ Aceitar/.test(tx()), "A2k as decididas: " + tx().slice(0, 300));
    el("btnAprDes_exemplo2_nao").onclick();
    ok(/Decididas \(1\)/.test(el("estFiltros").textContent), "A2k voltar atrás numa recusa");
    el("btnAprAba_espera").onclick();
    el("btnEstRec_exemplo1").onclick();
    el("btnEstAc_exemplo2").onclick();     /* sobrou um: aceitar é um toque só */
    ok(/É só isso/.test(tx()) && el("btnAprDeNovo"), "A2l o fim: " + tx());
    await el("btnAprDeNovo").onclick();
    ok(/Para conferir \(2\)/.test(el("estFiltros").textContent), "A2l recomeçar");
    el("btnAprSair").onclick();
    ok(api.aprExVer() === null && !el("dlgEsteira").classList.contains("apr-exemplo") && /Nada para conferir/.test(tx()) && el("estResumo").textContent === "Nada esperando a sua avaliação.", "A2m sair: " + tx());
    ok(api.cqTexto(K) === antes.mat && conta.fila === antes.f && conta.copias === 0 && fila.lista.length === 0 && api.estListaVer().length === 0, "A1 o exemplo gravou: " + JSON.stringify(conta));
    ok(!janela.localStorage.getItem("eac_recusas"), "A1 a recusa do exemplo foi lembrada");
    const m = src("docs/esteira-aprender.js").replace(/\/\*[\s\S]*?\*\//g, "");
    ok(!/estMudar|estAceitar|estRecusar|estAjustar\(|estAdiar|estDesfazer|estVoltar|estPropor|estAcao|cqGravar|matGravar|recGuardar|bkGuardar/.test(m), "A1 o arquivo chama quem grava");
  }

  /* ---- A3: proposta de verdade chegando com o exemplo aberto ---- */
  {
    const { api, el, tx, propor, fila } = await cria();
    await api.estAbrir(); await api.aprExemploAbrir();
    const id = await propor("O que é crase? :: É a fusão de a + a." + CHEIO);
    api.estPintar();
    ok(fila.lista.length === 1 && fila.lista[0].id === id, "A3a a proposta de verdade não entrou na fila");
    ok(el("btnAprSair").textContent === "✖ Sair do exemplo (1 de verdade esperando)" && !/O que é crase/.test(tx()), "A3b o botão não avisa: " + el("btnAprSair").textContent);
    el("btnEstAc_exemplo1").onclick();
    ok(api.estPendentes().length === 1 && fila.lista[0].estado === "pendente", "A3c aceitar no exemplo mexeu na de verdade");
    el("btnAprSair").onclick();
    ok(/O que é crase/.test(tx()) && !/EXEMPLO/.test(el("estResumo").textContent) && !el("btnEstPedir").hidden, "A3d ao sair, a de verdade não apareceu: " + tx().slice(0, 200));
    await api.aprExemploAbrir(); await api.estAbrir();
    ok(api.aprExVer() === null, "A3e abrir a tela de novo ficou no exemplo");
  }

  /* ---- A4: as dicas na primeira proposta de verdade ---- */
  {
    const { api, el, propor, dica, visto } = await cria();
    await api.estAbrir();
    ok(dica() === "" && visto() === null, "A4a dica sem proposta nenhuma: " + dica() + visto());
    const id = await propor("O que é crase? :: É a fusão de a + a." + CHEIO);
    await api.estAbrir();
    ok(dica() === "1" && /“Como era” é o que você tem hoje/.test(el("estLista").textContent), "A4b a primeira dica: " + dica());
    el("btnAprEntendi").onclick();
    ok(dica() === "3" && visto() === "1" && el("btnAprEntendi")._focou, "A4c sem alerta na tela, a seguinte é a do aceite: " + dica() + " " + visto());
    ok(el("btnEstAc_" + id), "A4c a dica do aceite sem o botão");
    /* a que apareceu e ficou sem resposta não volta; a do alerta espera um alerta */
    await api.estAbrir();
    ok(dica() === "" && visto() === "13", "A4d uma vez só: " + dica() + " " + visto());
    const id2 = await propor("Há crase antes de horas? :: Sim, antes de hora determinada." + CHEIO, { disciplina: "Português", topico: "Pontuação" });
    await api.estAbrir();
    ok(dica() === "", "A4e dica do alerta com a proposta fechada: " + dica());
    el("btnEstConf_" + id2).onclick();
    ok(dica() === "2", "A4e a do alerta não veio quando ele apareceu: " + dica());
    el("btnAprEntendi").onclick();
    ok(dica() === "" && visto() === "123", "A4f o fim das dicas: " + dica() + visto());
    /* o "?" mostra de novo, na proposta que está esperando */
    el("btnEstAjuda").onclick();
    ok(el("dlgEstAjuda").open, "A4g o ? não abre");
    el("btnAprDicas").onclick();
    ok(!el("dlgEstAjuda").open && dica() === "1" && api.aprExVer() === null, "A4g mostrar de novo: " + dica());
    el("btnAprPular").onclick();
    ok(dica() === "" && visto() === "123", "A4h pular: " + dica() + visto());
  }
  {
    /* vários itens: a escolha repinta só a barra, e a dica continua uma só */
    const { api, el, propor, dica, janela } = await cria({ eac_est_dicas: "12" });
    const id = await propor("O que é crase? :: É a fusão de a + a." + CHEIO + "\nHá crase em às pressas? :: Sim, locução feminina." + CHEIO);
    await api.estAbrir();
    ok(dica() === "3" && !el("estBarra").hidden, "A4i a dica do aceite na barra: " + dica());
    const p = api.estListaVer().find((x) => x.id === id);
    el("btnCnfVer_" + id + "_" + p.itens[0].k).onclick();
    el("btnEstIt_nao_" + id + "_" + p.itens[0].k).onclick(); el("btnEstIt_sim_" + id + "_" + p.itens[0].k).onclick();
    ok(dica() === "3", "A4i a dica repetiu ou sumiu com a escolha: " + dica());
    /* quem já decidiu antes desta versão não recebe dica */
    janela.localStorage.removeItem("eac_est_dicas");
    await api.estAcaoRecusar([id]);
    await propor("O que é paralelismo? :: Estruturas iguais em sequência." + CHEIO);
    await api.estAbrir();
    ok(dica() === "" && janela.localStorage.getItem("eac_est_dicas") === "123", "A4j dica para quem já usa: " + dica());
  }
  {
    /* no exemplo, as três na ordem; o que se aprende ali não se repete na de verdade */
    const { api, el, propor, dica, visto } = await cria();
    await api.estAbrir();
    el("btnEstAjuda").onclick(); await el("btnAprDicas").onclick();
    ok(api.aprExVer() && dica() === "1", "A4k sem proposta, as dicas vão no exemplo: " + dica());
    el("btnAprEntendi").onclick(); ok(dica() === "2", "A4k a segunda: " + dica());
    el("btnAprAba_feito").onclick(); ok(dica() === "", "A4k dica na aba das decididas: " + dica());
    el("btnAprAba_espera").onclick();
    el("btnAprEntendi").onclick(); ok(dica() === "3" && !/Pular/.test(el("aprDica").textContent), "A4k a terceira: " + dica());
    el("btnAprEntendi").onclick(); ok(dica() === "" && visto() === "123", "A4k o fim: " + dica() + visto());
    await propor("O que é crase? :: É a fusão de a + a." + CHEIO);
    await api.estAbrir(); ok(dica() === "", "A4k repetiu na de verdade: " + dica());
  }

  /* ---- A5 ---- */
  {
    const { api, el } = await cria();
    const alteram = Object.keys(api.EAC_COMANDOS).filter((n) => api.EAC_COMANDOS[n].altera);
    alteram.forEach((n) => ok(api.APR_PODE[n], "A5a comando que propõe sem frase em APR_PODE (esteira-aprender.js): " + n));
    Object.keys(api.APR_PODE).forEach((n) => ok(alteram.indexOf(n) >= 0, "A5b frase de um comando que não existe mais: " + n));
    await api.estAbrir(); el("btnEstAjuda").onclick();
    const L = Array.from(el("aprPodeL").children).map((x) => x.textContent);
    ok(L.length === new Set(Object.values(api.APR_PODE)).size && new Set(L).size === L.length && L.every((x) => !/apr_|undefined/.test(x)), "A5c a lista: " + L.join(" | "));
    ok(/Perguntar a você/.test(L[L.length - 1]), "A5c a pergunta não fecha a lista: " + L[L.length - 1]);
    ok(el("aprNaoL").children.length === api.APR_NAO_PODE.length && /Aceitar as próprias propostas/.test(el("aprNaoL").textContent), "A5d o que não pode: " + el("aprNaoL").textContent);
    el("btnEstAjuda").onclick();
    ok(el("aprPodeL").children.length === L.length, "A5c abrir duas vezes repete a lista");
    /* comando novo ainda sem frase aparece com o próprio título */
    api.EAC_COMANDOS["novo.teste"] = { altera: true, tipo: "resumo", titulo: "Propor algo novo" };
    ok(api.aprPode().some((x) => x.texto === "Propor algo novo"), "A5e o comando sem frase sumiu da ajuda");
    delete api.EAC_COMANDOS["novo.teste"];
    el("btnAprAgentes").onclick(); ok(!el("dlgEstAjuda").open && el("dlgAgentes").open, "A5f não leva à tela Agentes");
    const h = src("docs/index.html"), i = src("docs/i18n.js"), m = src("docs/esteira-aprender.js"), e = src("docs/esteira.js");
    ok(/aprIniciar\(\)/.test(h) && /src="esteira-aprender\.js"/.test(h) && /"esteira-aprender\.js"/.test(src("docs/sw.js")), "A5g não está ligado");
    const U = new Set(Array.from((m + h + e).matchAll(/"(apr_[a-z0-9_]+)"/g), (x) => x[1]).filter((k) => !/^apr_[pn]_$/.test(k) && k !== "apr_dica"));
    Object.values(api.APR_PODE).forEach((k) => U.add("apr_p_" + k)); api.APR_NAO_PODE.forEach((k) => U.add("apr_n_" + k));
    ["apr_dica", "apr_dica1", "apr_dica2", "apr_dica3", "apr_ex_sair_n1"].forEach((k) => U.add(k));
    U.forEach((k) => ok(i.split('"' + k + '":').length === 3, "A5h texto fora dos dois idiomas: " + k));
    Array.from(new Set(Array.from(i.matchAll(/"(apr_[a-z0-9_]+)":/g), (x) => x[1]))).forEach((k) => ok(U.has(k), "A5i texto que ninguém usa: " + k));
  }
  return falhas;
}
module.exports = { testes };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "ok"); process.exit(f.length ? 1 : 0); });
