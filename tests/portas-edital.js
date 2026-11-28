/* =====================================================================
 * AS TRÊS PORTAS DO EDITAL (19.216.0)
 *
 * O Domínio e o Painel moravam atrás de um botão no topo, de um atalho na aba Diagnóstico e do cabeçalho um do outro:
 * a agenda era o único caminho à vista. Agora, no alto da aba do edital, três portas do mesmo tamanho — a trilha (a
 * agenda da semana), os pontos fracos (o Domínio, na fila do que reforçar) e o panorama (o Painel) — cada uma com o
 * seu resumo. Estudar fora da trilha passa a ser dito na trilha e no Domínio.
 *
 * O QUE PRECISA SER VERDADE:
 *  P1. as portas existem, com CSS, e o botão do Painel, o atalho do Diagnóstico e o termômetro solto saíram de vista;
 *  P2. com um edital aberto, as portas aparecem com os resumos (tópicos de hoje, vermelho e vencido, termômetro);
 *  P3. a trilha leva à aba Agenda e fica marcada nela; pontos fracos abre o Domínio na fila; panorama abre o Painel;
 *  P4. o registro de um tópico fora da agenda leva a marca "ft"; o da agenda, não; a trilha diz o tempo fora dela;
 *  P5. o Domínio diz, na linha da fila, se o tópico está na trilha (hoje, nesta semana, numa semana adiante, fora).
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const achar = (raiz, f, acc) => { const out = acc || []; if (!raiz) return out; Array.from(raiz.children || []).forEach((c) => { if (f(c)) out.push(c); achar(c, f, out); }); return out; };
  const cls = (el, c) => (" " + String((el && el.className) || "") + " ").indexOf(" " + c + " ") >= 0;
  const html = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
  const ano = new Date().getFullYear() + 1;

  /* ---- P1: a marcação ---- */
  const portas = html.slice(html.indexOf('id="edPortas"'), html.indexOf('id="edAbas"'));
  ok(/id="btnPortaTrilha"/.test(portas) && /id="btnPortaFracos"/.test(portas) && /id="btnPortaPano"/.test(portas) && /id="edDomTermo"/.test(portas),
    "P1 as três portas ficam entre o topo e as abas, e o termômetro mora na do panorama");
  ok(["ed-portas", "ed-porta", "ed-porta-on", "ed-porta-tit", "ed-porta-res", "ed-porta-pe", "ed-ag-fora", "dom-linha-ag"].every((c) => html.indexOf("." + c + "{") >= 0 || html.indexOf("." + c + ":") >= 0 || html.indexOf("." + c + ".") >= 0),
    "P1a as classes novas têm CSS");
  ok(/id="btnEdPainel"[^>]*hidden/.test(html) && /id="btnEdDiagDominio"[^>]*hidden/.test(html) && !/id="edDomTermo"[^>]*role="button"/.test(html),
    "P1b o botão do Painel e o atalho do Diagnóstico saem de vista; o termômetro deixa de ser um botão solto");

  const { api } = rodar();
  api.matIniciar(); api.edIniciar(); api.hubIniciar();
  const ed = api.edCriar("ISS", "# ISS | prova: " + ano + "-05-10 | horas: 2\n@ Licitações :: 5\n+ Lei 14.133 :: 5\n+ Convênios :: 2\n@ Direito Financeiro :: 4\n+ Receita Pública :: 4\n+ Despesa Pública :: 3\n@ Português :: 2\n+ Crase :: 2");
  api.hubAbrirEdital(ed.id);
  api.edRender();
  api.difDefinir("Licitações", "Lei 14.133", "alta", "declarada");
  api.hubRender();

  /* ---- P2: os resumos ---- */
  ok(api.$("edPortas").hidden === false, "P2 com um edital aberto, as portas aparecem");
  const ag = api.hubUltimaAgendaAtual();
  const nh = ag.nHoje || 0, nItens = (ag.itens || []).length;
  const tr = api.$("portaTrilhaRes").textContent;
  ok(nItens >= 1 && tr === (nh ? api.t("portas_trilha_hoje", { n: nh, h: api.horasTexto(ag.minHoje || 0) }) : api.t("portas_trilha_semana", { n: nItens })),
    "P2a a trilha diz quantos tópicos hoje e o tempo (ou os da semana): " + tr);
  ok(api.$("portaFracosRes").textContent === api.t("portas_fracos_v", { v: 1 }), "P2b pontos fracos conta o vermelho (e só diz o vencido quando há): " + api.$("portaFracosRes").textContent);
  const termo = api.$("edDomTermo");
  ok(termo.hidden === false && achar(termo, (x) => cls(x, "dom-termo-seg")).length >= 2 && !termo.onclick, "P2c o panorama traz o termômetro do peso por nível (sem clique próprio: a porta é que abre)");

  /* ---- P3: aonde cada porta leva ---- */
  api.edAbaDefinir("plano");
  ok(!api.$("btnPortaTrilha").classList.contains("ed-porta-on"), "P3 fora da agenda, a porta da trilha não fica marcada");
  api.$("btnPortaTrilha").onclick();
  ok(api.edAbaAtualTeste() === "agenda" && api.$("btnPortaTrilha").classList.contains("ed-porta-on") && api.$("btnPortaTrilha").getAttribute("aria-pressed") === "true",
    "P3a a trilha leva à aba Agenda e fica marcada");
  api.$("btnPortaFracos").onclick();
  ok(api.$("dlgDominio").open === true && api.domAbaAtual() === "prior" && api.loja.getItem("eac_dom_aba") === null,
    "P3b pontos fracos abre o Domínio na fila do que reforçar (sem trocar a visão lembrada)");
  api.$("dlgDominio").close();
  api.$("btnPortaPano").onclick();
  ok(api.$("dlgPainel").open === true, "P3c panorama abre o Painel do edital");
  api.$("dlgPainel").close();

  /* ---- P4: o estudo fora da trilha ---- */
  const naAgenda = ag.itens.filter((x) => x.edital === String(ed.id)).map((x) => x.chave);
  const its = api.horDoAberto().plano.itens;
  const dentro = its.find((i) => naAgenda.indexOf(i.chave) >= 0);
  const fora = its.find((i) => naAgenda.indexOf(i.chave) < 0);
  ok(dentro && api.edForaDaTrilha(dentro) === false, "P4 o tópico da agenda não é 'fora da trilha'");
  if (fora) {
    ok(api.edForaDaTrilha(fora) === true, "P4a o tópico fora da agenda é 'fora da trilha': " + fora.nome);
    const hoje = api.hojeISO();
    api.diarioPor([{ d: hoje, c: fora.chave, n: fora.nome, disc: fora.disciplina, a: "feito", m: 40, ft: 1, cc: "ISS" }]);
    api.hubPintarAgenda();
    const linha = api.$("hubForaTrilha");
    ok(linha && linha.textContent === api.t("hub_fora_trilha", { h: api.horasTexto(40), l: fora.nome }), "P4b a trilha diz o tempo fora dela hoje: " + (linha && linha.textContent));
  } else ok(false, "P4a preparo: com 2 h/semana, algum tópico tem de ficar fora desta semana");
  api.diarioPor([]);

  /* ---- P5: a relação com a trilha no Domínio ---- */
  api.domAbaDefinir("prior", true);
  api.domAbrir(ed.id);
  const linhas = achar(api.$("domCorpo"), (x) => cls(x, "dom-linha"));
  const selos = linhas.map((l) => achar(l, (x) => cls(x, "dom-linha-ag"))[0]).filter(Boolean);
  ok(linhas.length >= 1 && selos.length === linhas.length, "P5 cada linha da fila diz a relação com a trilha: " + selos.length + " de " + linhas.length);
  const validos = [api.t("dom_tl_ag_hoje"), api.t("dom_tl_ag_semana"), api.t("dom_tl_ag_fora")];
  ok(selos.every((s) => validos.indexOf(s.textContent) >= 0 || /semana \d+/.test(s.textContent)), "P5a o selo é hoje, nesta semana, semana N ou fora da trilha: " + selos.map((s) => s.textContent).join(" | "));
  ok(api.domAgendaTxt({ fora: true, semana: 3 }) === api.t("dom_det_ag_depois", { s: 3 }) && api.domAgendaTxt({ fora: true, semana: 1 }) === api.t("dom_det_ag_fora"),
    "P5b no detalhe: 'na trilha, semana 3' para o que vem depois; 'fora da trilha' para o resto");
  api.$("dlgDominio").close();
  return falhas;
}

module.exports = { testes };
