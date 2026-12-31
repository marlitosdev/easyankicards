/* =====================================================================
 * TESTES DO EASYANKICARDS
 * =====================================================================
 * Como usar:
 *   node tests/rodar.js            roda tudo
 *   node tests/rodar.js --gravar   grava os números atuais em esperado.json
 *   (no Windows: dois cliques em tests/rodar.bat)
 *
 * COMO ADICIONAR UM CASO NOVO
 * Salve o texto problemático (o que a IA devolveu, o que veio do PDF...)
 * como tests/casos/NN-nome-curto.txt. Só isso: as INVARIANTES já passam a
 * valer para ele. Depois rode "node tests/rodar.js --gravar" para congelar
 * os números do caso — a partir daí, qualquer mudança futura que altere o
 * resultado aparece como falha.
 *
 * DOIS TIPOS DE TESTE
 * 1. INVARIANTES — regras que valem para QUALQUER texto, mesmo os que
 *    ainda não existem. Pegam o bug que ninguém imaginou.
 * 2. ESPERADO — os números de cada caso conhecido (quantos cartões, quantos
 *    avisos...). Pegam a regressão: o bug que já foi corrigido uma vez.
 *
 * MAPA DO ARQUIVO
 *   carregarApp()  - lê docs/i18n.js e docs/parser.js sem navegador
 *   CORRECOES      - as funções de "Corrigir erros" que serão testadas
 *   invariantes()  - as 5 regras que nenhum texto pode quebrar
 *   conferir()     - compara com tests/esperado.json
 *   main()         - roda, imprime e devolve código de saída
 *
 * Além dos casos de texto, roda tests/fumaca.js (o app carrega sem erro num
 * DOM mínimo), tests/tela.js (fluxo de revisão), tests/parcial.js (prompt de
 * correção parcial e a colagem de volta) e tests/estrutura.js (as tags do
 * HTML fecham na ordem certa e cada painel continua no seu lugar).
 * ===================================================================== */

const fs = require("fs");
const path = require("path");
const { comVigia, anunciar } = require("./vigia.js");

const RAIZ = path.join(__dirname, "..");
const DIR_CASOS = path.join(__dirname, "casos");
const ARQ_ESPERADO = path.join(__dirname, "esperado.json");
const GRAVAR = process.argv.includes("--gravar");

/* --------------------------------------------------------------------
 * Carrega os módulos do app em Node. Eles foram escritos para o
 * navegador, então damos um localStorage de mentira e avaliamos os
 * arquivos no mesmo escopo — sem empacotador, sem dependência.
 * ------------------------------------------------------------------ */
function carregarApp() {
  const escopo = {};
  global.localStorage = { getItem: () => null, setItem: () => {} };
  global.navigator = { language: "pt-BR" };
  const codigo = ["i18n.js", "parser.js"]
    .map((f) => fs.readFileSync(path.join(RAIZ, "docs", f), "utf8")).join("\n");
  const exportar = "return {parseText,cardToLine,cardToLineBase,resumoTexto,"
    + "detectoresAtivos,montarPromptCorrecao,setLanguage,t,"
    + "removerMarcadoresTexto,corrigirTagsQueSaoTexto,corrigirTituloGrudado,"
    + "corrigirOrfaosExplicacao,corrigirLacunaOpcoesLongas,corrigirMarkdown,"
    + "temTagsNaExplicacao,corrigirTagsNaExplicacao,"
    + "temClozeRepetida,corrigirClozeRepetida,"
    + "temEspacosRuins,corrigirEspacos,"
    + "temPromptVazado,corrigirPromptVazado,temMaisRepetido,corrigirMaisRepetido,"
    + "temMaisJunto,corrigirMaisJunto,marcasUnidas};";
  const api = new Function(codigo + "\n" + exportar)();
  api.setLanguage("pt");
  return api;
}

const app = carregarApp();

/* As correções que o botão "Corrigir erros" pode aplicar. Toda função
 * nova que mexer no texto do usuário deve entrar aqui. */
const CORRECOES = {
  removerMarcadoresTexto: app.removerMarcadoresTexto,
  corrigirTagsQueSaoTexto: app.corrigirTagsQueSaoTexto,
  corrigirTituloGrudado: app.corrigirTituloGrudado,
  corrigirOrfaosExplicacao: app.corrigirOrfaosExplicacao,
  corrigirLacunaOpcoesLongas: app.corrigirLacunaOpcoesLongas,
  corrigirMarkdown: app.corrigirMarkdown,
  corrigirTagsNaExplicacao: app.corrigirTagsNaExplicacao,
  corrigirClozeRepetida: app.corrigirClozeRepetida,
  corrigirEspacos: app.corrigirEspacos,
  corrigirMaisJunto: app.corrigirMaisJunto,
  // as duas de LIMPEZA saem das invariantes I2/I3/I6 de propósito:
  // elas existem para remover lixo, então reduzir contagem é o esperado

};

/* --------------------------------------------------------------------
 * INVARIANTES — valem para qualquer texto.
 * Cada uma nasceu de um bug real; a referência está no comentário.
 * ------------------------------------------------------------------ */
function invariantes(nome, texto) {
  const falhas = [];

  // I1. Ler um texto nunca pode quebrar o aplicativo.
  let base;
  try {
    base = app.resumoTexto(texto);
  } catch (e) {
    falhas.push("I1 leitura lançou erro: " + e.message);
    return falhas;
  }

  for (const [fn, corrigir] of Object.entries(CORRECOES)) {
    let saida;
    try {
      saida = corrigir(texto);
    } catch (e) {
      falhas.push("I0 " + fn + " lançou erro: " + e.message);
      continue;
    }
    const dep = app.resumoTexto(saida);

    // I2. Nenhuma correção pode apagar cartões.   (bug v8.19: "usei
    //     corrigir várias vezes e sumiram vários cartões")
    if (dep.cartoes < base.cartoes)
      falhas.push(`I2 ${fn} perdeu cartões: ${base.cartoes} -> ${dep.cartoes}`);

    // I3. Nenhuma correção pode apagar o "Saiba mais".  (bug v8.22: o
    //     botão removia o "*" das explicações e o conteúdo virava lixo)
    if (dep.saibaMais < base.saibaMais)
      falhas.push(`I3 ${fn} perdeu Saiba mais: ${base.saibaMais} -> ${dep.saibaMais}`);

    // I3b. Nenhuma correção pode apagar etiquetas.  (bug v8.23: tags com
    //      mais de 60 caracteres eram confundidas com texto e viravam "+")
    if (dep.tags < base.tags)
      falhas.push(`I6 ${fn} perdeu etiquetas: ${base.tags} -> ${dep.tags}`);

    // I4. Corrigir duas vezes tem de dar no mesmo que corrigir uma vez.
    //     Sem isso, cada clique repetido come um pedaço do texto.
    if (corrigir(saida) !== saida)
      falhas.push(`I4 ${fn} não é idempotente (2 cliques ≠ 1 clique)`);
  }

  // I5. Reescrever os cartões no formato do app e ler de novo tem de dar
  //     exatamente os mesmos cartões — o texto é a fonte única da verdade.
  const cartoes = app.parseText(texto, []).cards;
  const reescrito = cartoes.map(app.cardToLine).join("\n\n");
  const devolta = app.parseText(reescrito, []).cards;
  if (devolta.length !== cartoes.length)
    falhas.push(`I5 ida e volta mudou a quantidade: ${cartoes.length} -> ${devolta.length}`);
  else {
    const dif = cartoes.findIndex((c, i) => c.front !== devolta[i].front);
    if (dif >= 0) falhas.push(`I5 ida e volta mudou o cartão ${dif + 1}`);
  }
  return falhas;
}

/* --------------------------------------------------------------------
 * ESPERADO — números congelados de cada caso conhecido.
 * ------------------------------------------------------------------ */
function medir(texto) {
  const r = app.resumoTexto(texto);
  return {
    cartoes: r.cartoes, avisos: r.avisos, suspeitos: r.suspeitos,
    saibaMais: r.saibaMais, titulos: r.titulos, tags: r.tags,
    detectores: app.detectoresAtivos(texto),
  };
}

function conferir(atual, esperado) {
  if (!esperado) return [];
  const falhas = [];
  for (const k of Object.keys(esperado)) {
    const a = JSON.stringify(atual[k]), e = JSON.stringify(esperado[k]);
    if (a !== e) falhas.push(`${k}: esperado ${e}, obtido ${a}`);
  }
  return falhas;
}

/* ------------------------------------------------------------------ */
async function main() {
  const arquivos = fs.readdirSync(DIR_CASOS).filter((f) => f.endsWith(".txt")).sort();
  const esperado = fs.existsSync(ARQ_ESPERADO)
    ? JSON.parse(fs.readFileSync(ARQ_ESPERADO, "utf8")) : {};
  const novoEsperado = {};
  let falhasTotal = 0;

  console.log("\nEasyAnkiCards — testes  (" + arquivos.length + " casos)\n");
  for (const arq of arquivos) {
    const texto = fs.readFileSync(path.join(DIR_CASOS, arq), "utf8");
    const atual = medir(texto);
    novoEsperado[arq] = atual;
    const falhas = invariantes(arq, texto).concat(conferir(atual, esperado[arq]));
    falhasTotal += falhas.length;
    const marca = falhas.length ? "FALHOU" : "ok    ";
    console.log(`  ${marca}  ${arq.padEnd(36)} ${atual.cartoes} cartões, `
      + `${atual.avisos} avisos, ${atual.suspeitos} a verificar, ${atual.saibaMais} saiba+`);
    falhas.forEach((f) => console.log("          -> " + f));
    anunciar(arq, falhas);
  }

  // testes de interface (DOM mínimo): carregamento do app e fluxo de revisão
  const fumaca = require("./fumaca.js").rodar().falhas;
  const parcial = await comVigia(Promise.resolve(require("./parcial.js").testes()), "parcial");
  const estrutura = await comVigia(Promise.resolve(require("./estrutura.js").testes()), "estrutura");
  const apkg = await comVigia(Promise.resolve(require("./apkg.js").testes()), "apkg");
  const edital = await comVigia(Promise.resolve(require("./edital.js").testes()), "edital");
  const colagem = await comVigia(Promise.resolve(require("./colagem.js").testes()), "colagem");
  const editais = await comVigia(Promise.resolve(require("./editais.js").testes()), "editais");
  const vinc = await comVigia(Promise.resolve(require("./vinculos.js").testes()), "vinculos");
  const preEd = await comVigia(Promise.resolve(require("./pre-edital.js").testes()), "pre-edital");
  const cartMat = await comVigia(Promise.resolve(require("./cartoes-material.js").testes()), "cartoes-material");
  const marcasP = await comVigia(Promise.resolve(require("./material-marcas.js").testes()), "material-marcas");
  const regP = await comVigia(Promise.resolve(require("./registro.js").testes()), "registro");
  const dqP = await comVigia(Promise.resolve(require("./material-dicas-questoes.js").testes()), "material-dicas-questoes");
  const qsP = await comVigia(Promise.resolve(require("./questoes.js").testes()), "questoes");
  const quP = await comVigia(Promise.resolve(require("./questoes-ui.js").testes()), "questoes-ui");
  const rsP = await comVigia(Promise.resolve(require("./rascunho.js").testes()), "rascunho");
  const faP = await comVigia(Promise.resolve(require("./fora-da-agenda.js").testes()), "fora-da-agenda");
  const cmP = await comVigia(Promise.resolve(require("./cartao-melhorar.js").testes()), "cartao-melhorar");
  const lsP = await comVigia(Promise.resolve(require("./lei-seca.js").testes()), "lei-seca");
  const luP = await comVigia(Promise.resolve(require("./lei-ui.js").testes()), "lei-ui");
  const teP = await comVigia(Promise.resolve(require("./tempo-excedido.js").testes()), "tempo-excedido");
  const vrP = await comVigia(Promise.resolve(require("./virada.js").testes()), "virada");
  const dfP = await comVigia(Promise.resolve(require("./duas-fases.js").testes()), "duas-fases");
  const mnP = await comVigia(Promise.resolve(require("./minimos.js").testes()), "minimos");
  const rgP = await comVigia(Promise.resolve(require("./registrar.js").testes()), "registrar");
  const arP = await comVigia(Promise.resolve(require("./arrumacao.js").testes()), "arrumacao");
  const qhP = await comVigia(Promise.resolve(require("./questoes-hist.js").testes()), "questoes-hist");
  const glP = await comVigia(Promise.resolve(require("./geracao-log.js").testes()), "geracao-log");
  const etP = await comVigia(Promise.resolve(require("./enxugar-tela.js").testes()), "enxugar-tela");
  const mkP = await comVigia(Promise.resolve(require("./marcas-cores.js").testes()), "marcas-cores");
  const bgP = await comVigia(Promise.resolve(require("./borracha-grifo-fim.js").testes()), "borracha-grifo-fim");
  const ecP = await comVigia(Promise.resolve(require("./etiquetas-e-conserto.js").testes()), "etiquetas-e-conserto");
  const escP = await comVigia(Promise.resolve(require("./estudo-cartoes.js").testes()), "estudo-cartoes");
  const rpP = await comVigia(Promise.resolve(require("./rascunho-painel.js").testes()), "rascunho-painel");
  const rvP = await comVigia(Promise.resolve(require("./revisao-vencida.js").testes()), "revisao-vencida");
  const enP = await comVigia(Promise.resolve(require("./edital-novo.js").testes()), "edital-novo");
  const rxP = await comVigia(Promise.resolve(require("./plano-log.js").testes()), "plano-log");
  const dfcP = await comVigia(Promise.resolve(require("./dificuldade.js").testes()), "dificuldade");
  const bqP = await comVigia(Promise.resolve(require("./blocos-risco.js").testes()), "blocos-risco");
  const cpP = await comVigia(Promise.resolve(require("./colar-plano.js").testes()), "colar-plano");
  const apP = await comVigia(Promise.resolve(require("./aproveitar.js").testes()), "aproveitar");
  const d2P = await comVigia(Promise.resolve(require("./dois-editais.js").testes()), "dois-editais");
  const baP = await comVigia(Promise.resolve(require("./bancada-acoes.js").testes()), "bancada-acoes");
  const vzP = await comVigia(Promise.resolve(require("./vizinhos.js").testes()), "vizinhos");
  const rxTP = await comVigia(Promise.resolve(require("./raiox-tela.js").testes()), "raiox-tela");
  const vrP2 = await comVigia(Promise.resolve(require("./vinculo-ruido.js").testes()), "vinculo-ruido");
  const clP = await comVigia(Promise.resolve(require("./chave-e-log.js").testes()), "chave-e-log");
  const mzP = await comVigia(Promise.resolve(require("./matriz-reuso.js").testes()), "matriz-reuso");
  const urP = await comVigia(Promise.resolve(require("./vinculo-uso-real.js").testes()), "vinculo-uso-real");
  const juP = await comVigia(Promise.resolve(require("./juris.js").testes()), "juris");
  const dbP = await comVigia(Promise.resolve(require("./dica-e-botoes.js").testes()), "dica-e-botoes");
  const aqP = await comVigia(Promise.resolve(require("./arquivar.js").testes()), "arquivar");
  const cqP = await comVigia(Promise.resolve(require("./caixa-questao.js").testes()), "caixa-questao");
  const grP = await comVigia(Promise.resolve(require("./grifo.js").testes()), "grifo");
  const bkqP = await comVigia(Promise.resolve(require("./backup-quando.js").testes()), "backup-quando");
  const entP = await comVigia(Promise.resolve(require("./edital-nao-troca.js").testes()), "edital-nao-troca");
  const rtP = await comVigia(Promise.resolve(require("./registro-tudo.js").testes()), "registro-tudo");
  const ctP = await comVigia(Promise.resolve(require("./cede-tempo.js").testes()), "cede-tempo");
  const atzP = await comVigia(Promise.resolve(require("./atualizacao.js").testes()), "atualizacao");
  const jmP = await comVigia(Promise.resolve(require("./juris-material.js").testes()), "juris-material");
  const mfP = await comVigia(Promise.resolve(require("./menu-fora-do-recorte.js").testes()), "menu-fora-do-recorte");
  const ldlP = await comVigia(Promise.resolve(require("./leitor-de-lei.js").testes()), "leitor-de-lei");
  const rnsP = await comVigia(Promise.resolve(require("./rodada-nao-some.js").testes()), "rodada-nao-some");
  const cvlP = await comVigia(Promise.resolve(require("./citacao-vai-a-lei.js").testes()), "citacao-vai-a-lei");
  const mnlP = await comVigia(Promise.resolve(require("./marca-na-lei.js").testes()), "marca-na-lei");
  const cdlP = await comVigia(Promise.resolve(require("./citacao-dentro-da-lei.js").testes()), "citacao-dentro-da-lei"); const lcgP = await comVigia(Promise.resolve(require("./lei-colagem.js").testes()), "lei-colagem"); const lbbP = await comVigia(Promise.resolve(require("./lei-biblioteca.js").testes()), "lei-biblioteca"); const lclP = await comVigia(Promise.resolve(require("./lei-citacoes-lista.js").testes()), "lei-citacoes-lista"); const lalP = await comVigia(Promise.resolve(require("./lei-alteradora.js").testes()), "lei-alteradora"); const lanP = await comVigia(Promise.resolve(require("./lei-anexos.js").testes()), "lei-anexos"); const lesP = await comVigia(Promise.resolve(require("./lei-estrutura.js").testes()), "lei-estrutura"); const lmpP = await comVigia(Promise.resolve(require("./lei-mapa.js").testes()), "lei-mapa"); const lcpP = await comVigia(Promise.resolve(require("./lei-compacto.js").testes()), "lei-compacto"); const lexP = await comVigia(Promise.resolve(require("./lei-exibicao.js").testes()), "lei-exibicao"); const lmcP = await comVigia(Promise.resolve(require("./lei-marcador.js").testes()), "lei-marcador"); const lrtP = await comVigia(Promise.resolve(require("./lei-retomar.js").testes()), "lei-retomar"); const lcfP = await comVigia(Promise.resolve(require("./lei-cf.js").testes()), "lei-cf"); const decP = await comVigia(Promise.resolve(require("./decisoes.js").testes()), "decisoes"); const ajsP = await comVigia(Promise.resolve(require("./lei-ajustes.js").testes()), "lei-ajustes"); const lixP = await comVigia(Promise.resolve(require("./lixeira.js").testes()), "lixeira"); const emdP = await comVigia(Promise.resolve(require("./lei-emenda.js").testes()), "lei-emenda"); const cverP = await comVigia(Promise.resolve(require("./lei-colagem-ver.js").testes()), "lei-colagem-ver"); const citP = await comVigia(Promise.resolve(require("./lei-citacoes.js").testes()), "lei-citacoes"); const bfbP = await comVigia(Promise.resolve(require("./botoes-feedback.js").testes()), "botoes-feedback"); const lrcP = await comVigia(Promise.resolve(require("./lei-repetidos-citados.js").testes()), "lei-repetidos-citados"); const lrvP = await comVigia(Promise.resolve(require("./lei-revogados-texto.js").testes()), "lei-revogados-texto"); const ltcP = await comVigia(Promise.resolve(require("./lei-tachado.js").testes()), "lei-tachado"); const lreP = await comVigia(Promise.resolve(require("./lei-revogados-estudo.js").testes()), "lei-revogados-estudo"); const lahP = await comVigia(Promise.resolve(require("./lei-arquivo-html.js").testes()), "lei-arquivo-html"); const larP = await comVigia(Promise.resolve(require("./lei-atualizar-revogados.js").testes()), "lei-atualizar-revogados"); const lasP = await comVigia(Promise.resolve(require("./lei-atualizar-seguros.js").testes()), "lei-atualizar-seguros"); const lldP = await comVigia(Promise.resolve(require("./lei-lado-a-lado.js").testes()), "lei-lado-a-lado"); const lrmP = await comVigia(Promise.resolve(require("./lei-revisao-mesa.js").testes()), "lei-revisao-mesa"); const mbbP = await comVigia(Promise.resolve(require("./material-bibliotecas.js").testes()), "material-bibliotecas"); const bbhP = await comVigia(Promise.resolve(require("./backup-bolha.js").testes()), "backup-bolha"); const llzP = await comVigia(Promise.resolve(require("./lei-localizador.js").testes()), "lei-localizador"); const gdsP = await comVigia(Promise.resolve(require("./ger-destino.js").testes()), "ger-destino"); const peqP = await comVigia(Promise.resolve(require("./plano-equilibrio.js").testes()), "plano-equilibrio"); const vpaP = await comVigia(Promise.resolve(require("./vinc-pastas.js").testes()), "vinc-pastas"); const eptP = await comVigia(Promise.resolve(require("./edital-pontua.js").testes()), "edital-pontua"); const fmlP = await comVigia(Promise.resolve(require("./formulas.js").testes()), "formulas"); const rcrP = await comVigia(Promise.resolve(require("./riscos-relatorio.js").testes()), "riscos-relatorio"); const pcaP = await comVigia(Promise.resolve(require("./prompts-cartao.js").testes()), "prompts-cartao"); const cqlP = await comVigia(Promise.resolve(require("./cartao-qualidade.js").testes()), "cartao-qualidade"); const celP = await comVigia(Promise.resolve(require("./cartao-elevar.js").testes()), "cartao-elevar"); const gerP = await comVigia(Promise.resolve(require("./gerenciador.js").testes()), "gerenciador"); const pacP = await comVigia(Promise.resolve(require("./pacote.js").testes()), "pacote"); const lxiP = await comVigia(Promise.resolve(require("./lixo-ia.js").testes()), "lixo-ia"); const banP = await comVigia(Promise.resolve(require("./bancada.js").testes()), "bancada"); const lotP = await comVigia(Promise.resolve(require("./cartao-lote.js").testes()), "cartao-lote"); const ramP = await comVigia(Promise.resolve(require("./ramos.js").testes()), "ramos"); const cerP = await comVigia(Promise.resolve(require("./corrigir-erros.js").testes()), "corrigir-erros"); const bvgP = await comVigia(Promise.resolve(require("./bancada-vigia.js").testes()), "bancada-vigia"); const cpaP = await comVigia(Promise.resolve(require("./cita-previa-anda.js").testes()), "cita-previa-anda"); const aesP = await comVigia(Promise.resolve(require("./analise-estudo.js").testes()), "analise-estudo"); const dagP = await comVigia(Promise.resolve(require("./discursiva-agenda.js").testes()), "discursiva-agenda"); const dlerP = await comVigia(Promise.resolve(require("./discursiva-leitura.js").testes()), "discursiva-leitura"); const lpsP = await comVigia(Promise.resolve(require("./lei-planalto-sufixo.js").testes()), "lei-planalto-sufixo"); const dtrP = await comVigia(Promise.resolve(require("./discursiva-treino.js").testes()), "discursiva-treino"); const dfuP = await comVigia(Promise.resolve(require("./discursiva-fundamentos.js").testes()), "discursiva-fundamentos"); const drlP = await comVigia(Promise.resolve(require("./discursiva-reler.js").testes()), "discursiva-reler"); const ltlP = await comVigia(Promise.resolve(require("./lei-tachado-link.js").testes()), "lei-tachado-link"); const lcoP = await comVigia(Promise.resolve(require("./lei-correcoes.js").testes()), "lei-correcoes"); const lclrP = await comVigia(Promise.resolve(require("./lei-correcao-leitor.js").testes()), "lei-correcao-leitor"); const leiiP = await comVigia(Promise.resolve(require("./leis-edital-integridade.js").testes()), "leis-edital-integridade"); const lcpaP = await comVigia(Promise.resolve(require("./lei-correcoes-parecidos.js").testes()), "lei-correcoes-parecidos"); const bavP = await comVigia(Promise.resolve(require("./backup-avisos.js").testes()), "backup-avisos"); const lmhP = await comVigia(Promise.resolve(require("./lei-mapa-historia.js").testes()), "lei-mapa-historia"); const ldaP = await comVigia(Promise.resolve(require("./lei-dec-antigas.js").testes()), "lei-dec-antigas"); const rrtP = await comVigia(Promise.resolve(require("./revisao-reta.js").testes()), "revisao-reta");
  const vtP = await comVigia(Promise.resolve(require("./edital-vert.js").testes()), "edital-vert");
  const vuP = await comVigia(Promise.resolve(require("./edital-vert-ui.js").testes()), "edital-vert-ui");
  const wgP = await comVigia(Promise.resolve(require("./edital-guarda.js").testes()), "edital-guarda");
  const wdP = await comVigia(Promise.resolve(require("./edital-novo-dados.js").testes()), "edital-novo-dados");
  const wlP = await comVigia(Promise.resolve(require("./edital-leitura.js").testes()), "edital-leitura");
  const dcP = await comVigia(Promise.resolve(require("./diario-conserto.js").testes()), "diario-conserto");
  const rcP = await comVigia(Promise.resolve(require("./resumo-citacoes.js").testes()), "resumo-citacoes");
  const rbP = await comVigia(Promise.resolve(require("./resumo-barra.js").testes()), "resumo-barra");
  const jcP = await comVigia(Promise.resolve(require("./julgado-citado.js").testes()), "julgado-citado");
  const bcP = await comVigia(Promise.resolve(require("./biblioteca-criar.js").testes()), "biblioteca-criar");
  const mcoP = await comVigia(Promise.resolve(require("./material-contas.js").testes()), "material-contas");
  const jgvP = await comVigia(Promise.resolve(require("./juris-gaveta.js").testes()), "juris-gaveta");
  const jbbP = await comVigia(Promise.resolve(require("./juris-bib.js").testes()), "juris-bib");
  const jatP = await comVigia(Promise.resolve(require("./juris-atual.js").testes()), "juris-atual");
  const jinP = await comVigia(Promise.resolve(require("./juris-informativo.js").testes()), "juris-informativo");
  const jidP = await comVigia(Promise.resolve(require("./juris-idb.js").testes()), "juris-idb");
  const mprP = await comVigia(Promise.resolve(require("./material-pratico.js").testes()), "material-pratico");
  const mlaP = await comVigia(Promise.resolve(require("./material-lacunas.js").testes()), "material-lacunas");
  const llvP = await comVigia(Promise.resolve(require("./lei-leitor-vinc.js").testes()), "lei-leitor-vinc");
  const mhiP = await comVigia(Promise.resolve(require("./material-hierarquia.js").testes()), "material-hierarquia");
  const vfbP = await comVigia(Promise.resolve(require("./vinculo-feedback.js").testes()), "vinculo-feedback");
  const vmnP = await comVigia(Promise.resolve(require("./vinculo-menu.js").testes()), "vinculo-menu");
  const jprP = await comVigia(Promise.resolve(require("./juris-parecido.js").testes()), "juris-parecido");
  const vatP = await comVigia(Promise.resolve(require("./vinculo-atravessa.js").testes()), "vinculo-atravessa");
  const qteP = await comVigia(Promise.resolve(require("./questoes-tela.js").testes()), "questoes-tela");
  const qmvP = await comVigia(Promise.resolve(require("./questoes-mover.js").testes()), "questoes-mover");
  const qcaP = await comVigia(Promise.resolve(require("./questoes-cartoes.js").testes()), "questoes-cartoes");
  const rtpP = await comVigia(Promise.resolve(require("./registro-tempo.js").testes()), "registro-tempo");
  const dtpP = await comVigia(Promise.resolve(require("./diario-tempo.js").testes()), "diario-tempo");
  const jamP = await comVigia(Promise.resolve(require("./juris-ambiguo.js").testes()), "juris-ambiguo");
  const jcoP = await comVigia(Promise.resolve(require("./juris-corrigir.js").testes()), "juris-corrigir");
  const ldxP = await comVigia(Promise.resolve(require("./lei-docx.js").testes()), "lei-docx");
  const lscP = await comVigia(Promise.resolve(require("./lei-separar-conferir.js").testes()), "lei-separar-conferir");
  const lapP = await comVigia(Promise.resolve(require("./lei-alteradora-pdf.js").testes()), "lei-alteradora-pdf");
  const lfxP = await comVigia(Promise.resolve(require("./lei-fluxo-registro.js").testes()), "lei-fluxo-registro");
  const lafP = await comVigia(Promise.resolve(require("./lei-altfila.js").testes()), "lei-altfila");
  const gmtP = await comVigia(Promise.resolve(require("./ger-mover-toque.js").testes()), "ger-mover-toque");
  const cobLP = await comVigia(Promise.resolve(require("./cobertura-lei.js").testes()), "cobertura-lei");
  const rleP = await comVigia(Promise.resolve(require("./resumo-leitor.js").testes()), "resumo-leitor");
  const calP = await comVigia(Promise.resolve(require("./citacao-alteradora.js").testes()), "citacao-alteradora");
  const chuP = await comVigia(Promise.resolve(require("./questoes-chute.js").testes()), "questoes-chute");
  const irmP = await comVigia(Promise.resolve(require("./questoes-irma.js").testes()), "questoes-irma");
  const lmsP = await comVigia(Promise.resolve(require("./lei-mapa-sinais.js").testes()), "lei-mapa-sinais");
  const lnvP = await comVigia(Promise.resolve(require("./lei-nunca-vistos.js").testes()), "lei-nunca-vistos");
  const qcrP = await comVigia(Promise.resolve(require("./questoes-criar-ramos.js").testes()), "questoes-criar-ramos");
  const dtlP = await comVigia(Promise.resolve(require("./dominio-tela.js").testes()), "dominio-tela");
  const lctP = await comVigia(Promise.resolve(require("./lei-cartoes.js").testes()), "lei-cartoes");
  const p91P = await comVigia(Promise.resolve(require("./pendencias-18-91.js").testes()), "pendencias-18-91");
  const rlsP = await comVigia(Promise.resolve(require("./ramos-lista.js").testes()), "ramos-lista");
  const rcoP = await comVigia(Promise.resolve(require("./ramos-corrigir.js").testes()), "ramos-corrigir");
  const jiqP = await comVigia(Promise.resolve(require("./juris-identidade.js").testes()), "juris-identidade");
  const jctP = await comVigia(Promise.resolve(require("./juris-catalogo.js").testes()), "juris-catalogo");
  const jb6P = await comVigia(Promise.resolve(require("./juris-biblioteca96.js").testes()), "juris-biblioteca96");
  const jiaP = await comVigia(Promise.resolve(require("./juris-ia.js").testes()), "juris-ia");
  const lsdP = await comVigia(Promise.resolve(require("./lei-sufixo-duplo.js").testes()), "lei-sufixo-duplo");
  const iacP = await comVigia(Promise.resolve(require("./ia-consumo.js").testes()), "ia-consumo");
  const qrgP = await comVigia(Promise.resolve(require("./qs-registro-grafias.js").testes()), "qs-registro-grafias");
  const lc9P = await comVigia(Promise.resolve(require("./lei-compilada.js").testes()), "lei-compilada");
  const ln3P = await comVigia(Promise.resolve(require("./lei-nova.js").testes()), "lei-nova");
  const lpdP = await comVigia(Promise.resolve(require("./lei-pdf.js").testes()), "lei-pdf");
  const qdiP = await comVigia(Promise.resolve(require("./qs-dica-ia.js").testes()), "qs-dica-ia");
  const lcvP = await comVigia(Promise.resolve(require("./lei-cita-previa.js").testes()), "lei-cita-previa");
  const jtpP = await comVigia(Promise.resolve(require("./jur-tema-processo.js").testes()), "jur-tema-processo");
  const tntP = await comVigia(Promise.resolve(require("./tinta.js").testes()), "tinta");
  const tngP = await comVigia(Promise.resolve(require("./tinta-guardar.js").testes()), "tinta-guardar");
  const qexP = await comVigia(Promise.resolve(require("./qs-extras.js").testes()), "qs-extras");
  const pastP = await comVigia(Promise.resolve(require("./pastas.js").testes()), "pastas");
  const jrepP = await comVigia(Promise.resolve(require("./jur-repintar.js").testes()), "jur-repintar");
  const ceoP = await comVigia(Promise.resolve(require("./ce-origem.js").testes()), "ce-origem");
  const bkrP = await comVigia(Promise.resolve(require("./backup-restauro.js").testes()), "backup-restauro");
  const bkgP = await comVigia(Promise.resolve(require("./backup-gzip.js").testes()), "backup-gzip");
  const bkaP = await comVigia(Promise.resolve(require("./backup-auto.js").testes()), "backup-auto");
  const iqsP = await comVigia(Promise.resolve(require("./idb-questoes.js").testes()), "idb-questoes");
  const ijaP = await comVigia(Promise.resolve(require("./idb-janela.js").testes()), "idb-janela");
  const irsP = await comVigia(Promise.resolve(require("./idb-resumos.js").testes()), "idb-resumos");
  const ircP = await comVigia(Promise.resolve(require("./idb-recibo.js").testes()), "idb-recibo");
  const jgaP = await comVigia(Promise.resolve(require("./jur-gaveta-ver.js").testes()), "jur-gaveta-ver");
  const lpcP = await comVigia(Promise.resolve(require("./lei-pre-caruaru.js").testes()), "lei-pre-caruaru");
  const lptP = await comVigia(Promise.resolve(require("./lei-pre-tela.js").testes()), "lei-pre-tela");
  const lltP = await comVigia(Promise.resolve(require("./lei-letras.js").testes()), "lei-letras");
  const lsaP = await comVigia(Promise.resolve(require("./lei-sem-art.js").testes()), "lei-sem-art");
  const eanP = await comVigia(Promise.resolve(require("./edital-andamento.js").testes()), "edital-andamento");
  const vadP = await comVigia(Promise.resolve(require("./vinculo-agenda-dominio.js").testes()), "vinculo-agenda-dominio");
  const dspP = await comVigia(Promise.resolve(require("./discursivas-painel.js").testes()), "discursivas-painel");
  const clfP = await comVigia(Promise.resolve(require("./cartoes-lei-fluxo.js").testes()), "cartoes-lei-fluxo");
  const dcvP = await comVigia(Promise.resolve(require("./dominio-curva.js").testes()), "dominio-curva");
  const evvP = await comVigia(Promise.resolve(require("./edital-vert-viva.js").testes()), "edital-vert-viva");
  const lxtP = await comVigia(Promise.resolve(require("./lixeira-tela.js").testes()), "lixeira-tela");
  const elgP = await comVigia(Promise.resolve(require("./edital-legivel.js").testes()), "edital-legivel");
  const esrP = await comVigia(Promise.resolve(require("./edital-sem-repeticao.js").testes()), "edital-sem-repeticao");
  const eabP = await comVigia(Promise.resolve(require("./edital-abas.js").testes()), "edital-abas");
  const lltP2 = await comVigia(Promise.resolve(require("./lei-ligar-topico.js").testes()), "lei-ligar-topico");
  const pedP = await comVigia(Promise.resolve(require("./pastas-edital.js").testes()), "pastas-edital");
  const lbtP = await comVigia(Promise.resolve(require("./lei-biblioteca-tela.js").testes()), "lei-biblioteca-tela");
  const enaP = await comVigia(Promise.resolve(require("./edital-novo-achar.js").testes()), "edital-novo-achar");
  const pieP = await comVigia(Promise.resolve(require("./pre-edital-ia.js").testes()), "pre-edital-ia");
  const viaP = await comVigia(Promise.resolve(require("./virada-ia.js").testes()), "virada-ia");
  const pvoP = await comVigia(Promise.resolve(require("./painel-voltar.js").testes()), "painel-voltar");
  const pedtP = await comVigia(Promise.resolve(require("./painel-edital.js").testes()), "painel-edital");
  const lccP = await comVigia(Promise.resolve(require("./lei-citacao-capitulo.js").testes()), "lei-citacao-capitulo");
  const ljaP = await comVigia(Promise.resolve(require("./lei-pre-janela.js").testes()), "lei-pre-janela");
  const mtrP = await comVigia(Promise.resolve(require("./marca-trechos.js").testes()), "marca-trechos");
  const lvnP = await comVigia(Promise.resolve(require("./lei-vinculo.js").testes()), "lei-vinculo");
  const lconsP = await comVigia(Promise.resolve(require("./lei-consulta.js").testes()), "lei-consulta");
  const fugaP = await comVigia(Promise.resolve(require("./fuga.js").testes()), "fuga");
  const limpP = await comVigia(Promise.resolve(require("./lei-importantes.js").testes()), "lei-importantes");
  const agenP = await comVigia(Promise.resolve(require("./agenda-enxuta.js").testes()), "agenda-enxuta");
  const abertP = await comVigia(Promise.resolve(require("./abertura.js").testes()), "abertura");
  const janP = await comVigia(Promise.resolve(require("./janelas-lei.js").testes()), "janelas-lei");
  const rlidP = await comVigia(Promise.resolve(require("./resumo-lidas.js").testes()), "resumo-lidas");
  const hlP = await comVigia(Promise.resolve(require("./horas-leitura.js").testes()), "horas-leitura");
  const fapP = await comVigia(Promise.resolve(require("./fuga-apresentacao.js").testes()), "fuga-apresentacao");
  const portP = await comVigia(Promise.resolve(require("./portas-edital.js").testes()), "portas-edital");
  const glosP = await comVigia(Promise.resolve(require("./glosas-lei.js").testes()), "glosas-lei");
  const fhisP = await comVigia(Promise.resolve(require("./fuga-historico.js").testes()), "fuga-historico");
  const passP = await comVigia(Promise.resolve(require("./passagem-edital.js").testes()), "passagem-edital");
  const rpiaP = await comVigia(Promise.resolve(require("./repetidos-ia.js").testes()), "repetidos-ia");
  const lvgP = await comVigia(Promise.resolve(require("./lei-vigencia.js").testes()), "lei-vigencia");
  const nordP = await comVigia(Promise.resolve(require("./lei-num-ordinal.js").testes()), "lei-num-ordinal");
  const sumP = await comVigia(Promise.resolve(require("./lei-sumario-pdf.js").testes()), "lei-sumario-pdf");
  const dprP = await comVigia(Promise.resolve(require("./decisoes-periodo.js").testes()), "decisoes-periodo");
  const borP = await comVigia(Promise.resolve(require("./biblioteca-organizada.js").testes()), "biblioteca-organizada");
  const lpiP = await comVigia(Promise.resolve(require("./lei-pre-ia.js").testes()), "lei-pre-ia");
  const lhbP = await comVigia(Promise.resolve(require("./lei-html-bloco.js").testes()), "lei-html-bloco");
  const arvP = await comVigia(Promise.resolve(require("./lei-arvore.js").testes()), "lei-arvore");
  const cgbP = await comVigia(Promise.resolve(require("./lei-pre-cgibs.js").testes()), "lei-pre-cgibs");
  const fesP = await comVigia(Promise.resolve(require("./fuga-escopo.js").testes()), "fuga-escopo");
  const lifP = await comVigia(Promise.resolve(require("./lei-ir-filtro.js").testes()), "lei-ir-filtro");
  const l227P = await comVigia(Promise.resolve(require("./lei-alteradora-227.js").testes()), "lei-alteradora-227");
  const clgP = await comVigia(Promise.resolve(require("./cartoes-lei-guia.js").testes()), "cartoes-lei-guia");
  const bbcP = await comVigia(Promise.resolve(require("./backup-bancada.js").testes()), "backup-bancada");
  const thdP = await comVigia(Promise.resolve(require("./titulo-herdado.js").testes()), "titulo-herdado");
  const cavP = await comVigia(Promise.resolve(require("./cartao-avaliacao.js").testes()), "cartao-avaliacao");
  const godP = await comVigia(Promise.resolve(require("./ger-ordem-disc.js").testes()), "ger-ordem-disc");
  const lnpP = await comVigia(Promise.resolve(require("./lei-nome-partido.js").testes()), "lei-nome-partido");
  const acvP = await comVigia(Promise.resolve(require("./acervo.js").testes()), "acervo");
  const cbqP = await comVigia(Promise.resolve(require("./comentario-blocos.js").testes()), "comentario-blocos");
  const qpaP = await comVigia(Promise.resolve(require("./questoes-pastas.js").testes()), "questoes-pastas");
  const gcoP = await comVigia(Promise.resolve(require("./guia-concurso.js").testes()), "guia-concurso");
  const redP = await comVigia(Promise.resolve(require("./ramos-edital.js").testes()), "ramos-edital");
  const ddeP = await comVigia(Promise.resolve(require("./dominio-declarado.js").testes()), "dominio-declarado");
  const rckP = await comVigia(Promise.resolve(require("./ramos-checklist.js").testes()), "ramos-checklist");
  const pfcP = await comVigia(Promise.resolve(require("./preparar-ficha.js").testes()), "preparar-ficha");
  const rmoP = await comVigia(Promise.resolve(require("./ramos-ordem.js").testes()), "ramos-ordem");
  const rlaP = await comVigia(Promise.resolve(require("./ramos-lei-arvore.js").testes()), "ramos-lei-arvore");
  const qprP = await comVigia(Promise.resolve(require("./questoes-pastas-ramos.js").testes()), "questoes-pastas-ramos");
  const brmP = await comVigia(Promise.resolve(require("./biblioteca-ramos.js").testes()), "biblioteca-ramos");
  const npaP = await comVigia(Promise.resolve(require("./numeros-pastas.js").testes()), "numeros-pastas");
  const qlbP = await comVigia(Promise.resolve(require("./questoes-lista-bizu.js").testes()), "questoes-lista-bizu");
  /* (19.280.0) os comandos para agentes (window.eac) */
  const cmdP = await comVigia(Promise.resolve(require("./comandos.js").testes()), "comandos");
  /* (19.295.0) a esteira: o que a IA propõe só entra com o aceite */
  const estP = await comVigia(Promise.resolve(require("./esteira.js").testes()), "esteira");
  const aprP = await comVigia(Promise.resolve(require("./esteira-aprender.js").testes()), "esteira-aprender");
  const piaP = await comVigia(Promise.resolve(require("./pedir-ia.js").testes()), "pedir-ia");
  const leaP = await comVigia(Promise.resolve(require("./lei-etapas.js").testes()), "lei-etapas");
  const cesP = await comVigia(Promise.resolve(require("./constituicao-estadual.js").testes()), "constituicao-estadual");
  const edcP = await comVigia(Promise.resolve(require("./edital-comandos.js").testes()), "edital-comandos");
  const agdP = await comVigia(Promise.resolve(require("./agenda-editais.js").testes()), "agenda-editais");
  const hrP = await comVigia(Promise.resolve(require("./horarios.js").testes()), "horarios");
  const dpeP = await comVigia(Promise.resolve(require("./dia-pesado.js").testes()), "dia-pesado");
  const efpP = await comVigia(Promise.resolve(require("./edital-fases-plano.js").testes()), "edital-fases-plano");
  const f2cP = await comVigia(Promise.resolve(require("./fase2-contas.js").testes()), "fase2-contas");
  const fdP = await comVigia(Promise.resolve(require("./foco-do-dia.js").testes()), "foco-do-dia");
  /* (19.309.0) a agenda e o diagnóstico pelos comandos, só leitura */
  const pncP = await comVigia(Promise.resolve(require("./plano-comandos.js").testes()), "plano-comandos");
  /* (19.312.0) o botão único de copiar o pedido */
  const cppP = await comVigia(Promise.resolve(require("./copiar-pedido.js").testes()), "copiar-pedido");
  const agtP = await comVigia(Promise.resolve(require("./agentes.js").testes()), "agentes");
  const pmcP = await comVigia(Promise.resolve(require("./ponte-mcp.js").testes()), "ponte-mcp");
  const relP = await comVigia(Promise.resolve(require("./relatar-tela.js").testes()), "relatar-tela");
  const recuP = await comVigia(Promise.resolve(require("./recusas.js").testes()), "recusas");
  const rgcP = await comVigia(Promise.resolve(require("./registros-comandos.js").testes()), "registros-comandos");
  const cncP = await comVigia(Promise.resolve(require("./conectar-claude.js").testes()), "conectar-claude");
  const rclP = await comVigia(Promise.resolve(require("./registro-ia.js").testes()), "registro-ia");
  const avtP = await comVigia(Promise.resolve(require("./avisos-teclado.js").testes()), "avisos-teclado");
  const cmtP = await comVigia(Promise.resolve(require("./cm-tela-partes.js").testes()), "cm-tela-partes");
  const gsaP = await comVigia(Promise.resolve(require("./ger-selecao-abrir.js").testes()), "ger-selecao-abrir");
  const mcvP = await comVigia(Promise.resolve(require("./mcp-conversas.js").testes()), "mcp-conversas");
  const ascP = await comVigia(Promise.resolve(require("./assuntos-comandos.js").testes()), "assuntos-comandos");
  const tpcP = await comVigia(Promise.resolve(require("./topicos-comandos.js").testes()), "topicos-comandos");
  const pdP = await comVigia(Promise.resolve(require("./pedidos.js").testes()), "pedidos");
  const jeiP = await comVigia(Promise.resolve(require("./jeito-ia.js").testes()), "jeito-ia");
  const pgP = await comVigia(Promise.resolve(require("./pedir-gemini.js").testes()), "pedir-gemini");
  const patP = await comVigia(Promise.resolve(require("./pedir-atalhos.js").testes()), "pedir-atalhos");
  const mnuP = await comVigia(Promise.resolve(require("./menu-agente.js").testes()), "menu-agente");
  const askP = await comVigia(Promise.resolve(require("./ajuda-skill.js").testes()), "ajuda-skill");
  const rvcP = await comVigia(Promise.resolve(require("./revisar-cartoes.js").testes()), "revisar-cartoes");
  const cfmP = await comVigia(Promise.resolve(require("./conferir-material.js").testes()), "conferir-material");
  const masP = await comVigia(Promise.resolve(require("./mesmo-assunto.js").testes()), "mesmo-assunto");
  const mcsP = await comVigia(Promise.resolve(require("./mcp-servidor.js").testes()), "mcp-servidor");
  const extP = await comVigia(Promise.resolve(require("./extensao.js").testes()), "extensao");
  const bkcP = await comVigia(Promise.resolve(require("./backup-comparar.js").testes()), "backup-comparar");
  const bknP = await comVigia(Promise.resolve(require("./backup-aparelhos.js").testes()), "backup-aparelhos");
  const bkjP = await comVigia(Promise.resolve(require("./backup-juntar.js").testes()), "backup-juntar");
  const indP = await comVigia(Promise.resolve(require("./incluir-disciplina.js").testes()), "incluir-disciplina");
  const dsmP = await comVigia(Promise.resolve(require("./desempenho.js").testes()), "desempenho");
  return Promise.all([require("./tela.js").testes(), marcasP, regP, dqP, qsP, quP, rsP, faP, cmP, lsP, luP, teP, vrP, dfP, mnP, rgP, arP, qhP, glP, etP, mkP, bgP, ecP, escP, rpP, rvP, enP, rxP, dfcP, bqP, cpP, apP, d2P, baP, vzP, rxTP, vrP2, clP, mzP, urP, juP, dbP, aqP, cqP, grP, bkqP, entP, rtP, ctP, atzP, jmP, mfP, ldlP, rnsP, cvlP, mnlP, cdlP, lcgP, lbbP, lclP, lalP, lanP, lesP, lmpP, lcpP, lexP, lmcP, lrtP, lcfP, decP, ajsP, lixP, emdP, cverP, citP, bfbP, lrcP, lrvP, ltcP, lreP, lahP, larP, lasP, lldP, lrmP, mbbP, bbhP, llzP, gdsP, peqP, vpaP, eptP, fmlP, rcrP, pcaP, cqlP, celP, gerP, pacP, lxiP, banP, lotP, ramP, cerP, bvgP, cpaP, aesP, dagP, dlerP, lpsP, dtrP, dfuP, drlP, ltlP, lcoP, lclrP, leiiP, lcpaP, bavP, lmhP, ldaP, rrtP, vtP, vuP, wgP, wdP, wlP, dcP, rcP, rbP, jcP, bcP, mcoP, jgvP, jbbP, jatP, jinP, jidP, mprP, mlaP, llvP, mhiP, vfbP, vmnP, jprP, vatP, qteP, qmvP, qcaP, rtpP, dtpP, jamP, jcoP, ldxP, lscP, lapP, lfxP, lafP, gmtP, cobLP, rleP, calP, chuP, irmP, lmsP, lnvP, qcrP, dtlP, lctP, p91P, rlsP, rcoP, jiqP, jctP, jb6P, jiaP, lsdP, iacP, qrgP, lc9P, ln3P, lpdP, qdiP, lcvP, jtpP, tntP, tngP, qexP, rlidP, pastP, jrepP, ceoP, bkrP, bkgP, bkaP, iqsP, ijaP, irsP, ircP, jgaP, lpcP, lptP, lltP, lsaP, eanP, vadP, dspP, clfP, dcvP, evvP, lxtP, elgP, esrP, eabP, lltP2, pedP, lbtP, enaP, pieP, viaP, pvoP, pedtP, lccP, ljaP, mtrP, lvnP, lconsP, fugaP, limpP, agenP, abertP, janP, hlP, fapP, portP, glosP, fhisP, passP, rpiaP, lvgP, nordP, sumP, dprP, borP, lpiP, lhbP, arvP, cgbP, fesP, lifP, l227P, clgP, bbcP, thdP, cavP, godP, lnpP, acvP, cbqP, qpaP, gcoP, redP, ddeP, rckP, pfcP, rmoP, rlaP, qprP, brmP, qlbP, cmdP, estP, piaP, leaP, cesP, edcP, agdP, efpP, f2cP, fdP, pncP, cppP, agtP, pmcP, relP, mcsP, extP, recuP, rgcP, cncP, rclP, avtP, mcvP, masP, ascP, tpcP, pdP, jeiP, pgP, patP, mnuP, askP, cfmP, rvcP, bkcP, bknP, bkjP, indP, aprP, hrP, dpeP, dsmP, cmtP, gsaP, npaP]).then(([tela,marcas, registroT, dqT, qsT, quT, rsT, faT, cmT, lsT, luT, teT, vrT, dfT, mnT, rgT, arT, qhT, glT, etT, mkT, bgT, ecT, escT, rpT, rvT, enT, rxT, dfcT, bqT, cpT, apT, d2T, baT, vzT, rxTT, vrT2, clT, mzT, urT, juT, dbT, aqT, cqT, grT, bkqT, entT, rtT, ctT, atzT, jmT, mfT, ldlT, rnsT, cvlT, mnlT, cdlT, lcgT, lbbT, lclT, lalT, lanT, lesT, lmpT, lcpT, lexT, lmcT, lrtT, lcfT, decT, ajsT, lixT, emdT, cverT, citT, bfbT, lrcT, lrvT, ltcT, lreT, lahT, larT, lasT, lldT, lrmT, mbbT, bbhT, llzT, gdsT, peqT, vpaT, eptT, fmlT, rcrT, pcaT, cqlT, celT, gerT, pacT, lxiT, banT, lotT, ramT, cerT, bvgT, cpaT, aesT, dagT, dlerT, lpsT, dtrT, dfuT, drlT, ltlT, lcoT, lclrT, leiiT, lcpaT, bavT, lmhT, ldaT, rrtT, vtT, vuT, wgT, wdT, wlT, dcT, rcT, rbT, jcT, bcT, mcoT, jgvT, jbbT, jatT, jinT, jidT, mprT, mlaT, llvT, mhiT, vfbT, vmnT, jprT, vatT, qteT, qmvT, qcaT, rtpT, dtpT, jamT, jcoT, ldxT, lscT, lapT, lfxT, lafT, gmtT, cobLT, rleT, calT, chuT, irmT, lmsT, lnvT, qcrT, dtlT, lctT, p91T, rlsT, rcoT, jiqT, jctT, jb6T, jiaT, lsdT, iacT, qrgT, lc9T, ln3T, lpdT, qdiT, lcvT, jtpT, tntT, tngT, qexT, rlidT, pastT, jrepT, ceoT, bkrT, bkgT, bkaT, iqsT, ijaT, irsT, ircT, jgaT, lpcT, lptT, lltT, lsaT, eanT, vadT, dspT, clfT, dcvT, evvT, lxtT, elgT, esrT, eabT, lltT2, pedT, lbtT, enaT, pieT, viaT, pvoT, pedtT, lccT, ljaT, mtrT, lvnT, lconsT, fugaT, limpT, agenT, abertT, janT, hlT, fapT, portT, glosT, fhisT, passT, rpiaT, lvgT, nordT, sumT, dprT, borT, lpiT, lhbT, arvT, cgbT, fesT, lifT, l227T, clgT, bbcT, thdT, cavT, godT, lnpT, acvT, cbqT, qpaT, gcoT, redT, ddeT, rckT, pfcT, rmoT, rlaT, qprT, brmT, qlbT, cmdT, estT, piaT, leaT, cesT, edcT, agdT, efpT, f2cT, fdT, pncT, cppT, agtT, pmcT, relT, mcsT, extT, recuT, rgcT, cncT, rclT, avtT, mcvT, masT, ascT, tpcT, pdT, jeiT, pgT, patT, mnuT, askT, cfmT, rvcT, bkcT, bknT, bkjT, indT, aprT, hrT, dpeT, dsmT, cmtT, gsaT, npaT]) => {
    const extras = [["estrutura do HTML", estrutura],
                    ["carregamento do app", fumaca], ["prompt e colagem parcial", parcial],
                    ["tela: revisão, correção e registro", tela],
                    ["arquivo .apkg: alinhamento, blocos e identidade", apkg],
                    ["edital: leitura, pesos, prioridade e horas", edital],
                    ["editais: migração, grupos e agenda multi-edital", editais],
                    ["vínculos: triagem, faixas de tempo e idempotência", vinc],
                    ["pré-edital: janela, confiança e registro que sobrevive", preEd],
                    ["cartões no material: etiquetas, IA e ida-e-volta", cartMat],
                    ["marcas: seleção, rascunho e fechar-que-pergunta", marcas],
                    ["dicas e questões: texto vivo e abrir-onde-está", dqT],
                    ["questões: formato, banco e sessão de resposta", qsT],
                    ["questões na tela: criar, responder e a aba", quT],
                    ["rascunho: o papel de lado da questão", rsT],
                    ["fora da agenda: adiar, dispensar e filtrar", faT],
                    ["cartões: apagar sem estrago e corrigir com prévia", cmT],
                    ["lei seca: artigos, biblioteca e onde parei", lsT],
                    ["lei na tela: capítulos, recitar, cloze e ranking", luT],
                    ["tempo: o que passou do previsto aparece", teT],
                    ["virada: o dia seguinte à prova", vrT],
                    ["duas fases: objetiva em dezembro, discursiva em janeiro", dfT],
                    ["mínimos por bloco, peso em questões e filtro por edital", mnT],
                    ["registrar: um gesto só, e a agenda repinta sozinha", rgT],
                    ["arrumação: barra de modos, gavetas da lei e filtros de questão", arT],
                    ["histórico dos blocos de questões: filtro salvo e refazer", qhT],
                    ["geração: o motivo do aviso e o registro de cartões e questões", glT],
                    ["enxugar a tela: grifo, rodapé fixo, menu ⋮ e colunas", etT],
                    ["marcas: as seis cores, trocar e tirar", mkT],
                    ["borracha por tamanho, grifo neon e o fim da rodada", bgT],
                    ["etiquetas com espaço e o botão de consertar", ecT],
                    ["estudo dos cartões: etiquetas, layout e onde parei", escT],
                    ["rascunho sobreposto: gatilhos, grupos, selo e teclado", rpT],
                    ["revisão vencida: a linha não pode parecer feita", rvT],
                    ["edital de duas datas: ler, reescrever e criar", enT],
                    ["raio-X da recomendacao e armazenamento", rxT],
                    ["dificuldade declarada: ordena sem mexer na prova", dfcT],
                    ["blocos: cobertura x acerto e a trava com teto", bqT],
                    ["colar plano: dividir nao e perder", cpT],
                    ["aproveitar: vincular nao e marcar como estudado", apT],
                    ["dois editais ao mesmo tempo: avisar antes de estudar", d2T],
                    ["bancada: nomes pelo que fazem e reacao a cada gesto", baT],
                    ["triagem semantica: ordena e encurta, nao decide", vzT],
                    ["raio-X cabendo na tela do telefone", rxTT],
                    ["vinculos: nada de estudo que nao houve", vrT2],
                    ["chave num lugar so, registro e medida que ordena", clT],
                    ["matriz de reuso: cobertura, escala e o encerrado", mzT],
                    ["quatro defeitos que so o uso real mostrou", urT],
                    ["jurisprudencia: o quinto material do topico", juT],
                    ["tres botoes viram dois, e o (?) vira balao", dbT],
                    ["arquivar em vez de apagar, e as abas da faxina", aqT],
                    ["copiar a questao na dica, e o tamanho da caixa", cqT],
                    ["grifo por selecao: posicao de caractere, nao pixel", grT],
                    ["de quando e a base carregada, e os dois botoes", bkqT],
                    ["um edital nao e gravado por cima de outro", entT],
                    ["todos os registros numa linha do tempo so", rtT],
                    ["quando uma disciplina ja pode ceder tempo", ctT],
                    ["quando a atualizacao nao chega", atzT],
                    ["o julgado vira material, e volta para a questao", jmT],
                    ["o menu ⋮ sai do recorte da caixa", mfT],
                    ["leitor de lei: registro, lacuna e grade de artigos", ldlT],
                    ["a rodada terminada nao some antes de registrada", rnsT],
                    ["a citacao do comentario leva a lei certa", cvlT],
                    ["a marca cai onde voce apontou, e da para tirar", mnlT],
                    ["citacao dentro da lei abre um preview do artigo", cdlT],
                    ["colar um PDF de lei: limpar, criticar a numeração e ajudar a decidir", lcgT],
                    ["a lei existe uma vez so: identidade, biblioteca e mesclagem", lbbT],
                    ["citação em lista, estrutura do artigo, vínculo permanente e relatório", lclT],
                    ["atualizar com a lei que altera: ler, mesclar no artigo e decidir", lalT],
                    ["anexos: tabela substituída ou revogada por outra lei, e o PDF consolidado", lanT],
                    ["estrutura da lei: divisões em árvore, artigos bem lidos, mapa e capítulo lido único", lesT],
                    ["ir para…: o mapa da lei (árvore, parágrafos e incisos, mais caem, capítulos, busca)", lmpT],
                    ["leitor compacto: fila que recolhe, menu de procedência e nenhum botão perdido", lcpT],
                    ["exibição flutuante (fecha fora, com Esc, ao ampliar) e marcas em pontos coloridos", lexT],
                    ["parei aqui: bandeirinha, botão flutuante, faixa clara, desfazer e sem perder a rolagem", lmcT],
                    ["retomar: a lei abre no marcador, o marcador sabe qual ocorrência, continuar na Biblioteca e no registro", lrtT],
                    ["conferência sem falso alarme: o ADCT como divisão, nome depois da nota, numeração por trecho e tela quieta", lcfT],
                    ["decisões: o histórico do que o app sugeriu tirar e do que a pessoa decidiu, com a tela para julgar", decT],
                    ["o que o app ajustou ao ler: mostrar, manter o original, e registrar a decisão", ajsT],
                    ["lixeira: apagar não é para sempre — cartão, questão, dica e nota voltam do mesmo lugar, com o risco à vista", lixT],
                    ["a emenda não tem parágrafos repetidos: a EC 132/2023 dava 22 grupos falsos, e a lei consolidada segue conferida", emdT],
                    ["revisão da colagem: ver o conteúdo de cada anexo e o trecho de cada item, antes de confirmar", cverT],
                    ["blocos de alteração (LC 214): as limpezas poupam o texto citado, e o leitor diz qual artigo de qual lei muda", citT],
                    ["botões: cada clique mostra que foi apertado e diz o que fez (aviso acima das janelas, frase fixa na revisão da colagem)", bfbT],
                    ["repetidos: as linhas citadas não contam, item de lista não é cabeçalho, e só se decide onde há indício", lrcT],
                    ["revogados no texto: artigo, § / inciso, anexo — identificados, esmaecidos e guardados como revogados, sem apagar nada", lrvT],
                    ["colar com formatação: o tachado do Planalto vira um grupo da revisão (aceitar sai da lei, recusar fica), sem guardar nenhuma marca", ltcT],
                    ["revogados fora do estudo: progresso, recitar, cartões, grade e citação — e o § / inciso revogado identificado", lreT],
                    ["abrir o arquivo .htm salvo da página: charset, texto, tachado, cursor e aviso", lahT],
                    ["atualizar versão: artigo que consta como revogado no texto novo entra sem os alarmes de 'mudou' e é gravado como revogado", larT],
                    ["atualizar versão: 'aceitar os sem risco' de uma vez, calibrado pela severidade dos alertas", lasT],
                    ["conferir lado a lado: texto gravado × colado, linha a linha, com o que mudou em destaque (ou a explicação de que são iguais)", lldT],
         ["mesa de revisão da lei que altera: o que muda por dispositivo, já aplicadas dispensadas de uma vez, lista agrupada, tela cheia lembrada", lrmT],
         ["bibliotecas do material: botão grande em cada aba, biblioteca de resumos, Continuar à parte", mbbT],
         ["balão do backup: salvando, problemas, celular; e não sobrepor o backup mais novo de outro aparelho", bbhT],
         ["localizador do artigo longo e referências ao próprio artigo (inciso V do § 1º)", llzT],
         ["mover para…: fichas de edital pela prova mais próxima, disciplina › tópico, ramos recolhidos, Bancada no rodapé", gdsT],
         ["rodízio com memória (a disciplina mais atrasada abre a rodada), revisão dentro da disciplina, ritmo real", peqT],
         ["vincular trecho: pastas e busca de lei; incluir a lei que falta e voltar com ela escolhida", vpaT],
         ["como a prova pontua: perguntas e tabela no lugar do texto; grava só pesos e cortes; IA preenche para conferir", eptT],
         ["fórmulas no resumo: LaTeX copiado da IA vira símbolos, fração, expoente e raiz, sem estragar R$, marcas e itálico", fmlT],
         ["riscos de corte (blocos e discursiva) e o relatório de diagnóstico do Raio-X: pedido à IA, pontuação, riscos, buracos, tempo real, deixado de lado", rcrT],
                    ["prompts de cartão: um padrão só — nunca encurtar, tamanho em números, cartão rico com título e literalidade, e sem repetir o que o tópico já tem", pcaT],
                    ["radar de repetição: paráfrases e lacunas repetidas agrupadas entre tópicos, o mais completo sugerido, mesclar sem duplicar, lixeira e a tela", cqlT],
                    ["elevar ao padrão: nota do cartão, prompt em lote com fonte, conferência da resposta (encolheu, perdeu, continua fraco), trocar e desfazer sem pisar em ninguém", celT],
                    ["gerenciador de cartões: pastas, busca, filtros, prévia, mover, apagar, editar, melhorar em lote e desfazer a última ação", gerT],
                    ["montar pacote .apkg e importar para uma pasta: um baralho por pasta, sem repetidos, .txt, importação sem perder a lacuna nem o baralho", pacT],
                    ["sobras da IA: citações [n], “Exato!”, listas com * e (Fonte: …) — limpar sem perder a fonte", lxiT],
                    ["a bancada também é uma pasta: radar, elevar e gerenciador leem e gravam no editor, com foto no histórico e lixeira", banT],
                    ["resolver repetidos em lote sem travar: mesmo resultado, uma gravação por pasta, barra de progresso, 1500 cartões em segundos e desfazer o lote", lotT],
                    ["ramificações do tópico: ++ Ramo no edital, ida e volta do texto, plano idêntico sem ramos e edição dos ramos de um tópico", ramT],
                    ["corrigir erros: o recorte das repetidas aparece, troca no lugar, versão e desfazer, parecidas e travessão", cerT],
                    ["vigia da bancada: limpar e sair deixam evento, abrir vazia sem ninguém limpar avisa e põe a cópia nas versões, o tópico sumido volta", bvgT],
                    ["prévia da lei citada: letra do leitor com A−/A+, sem recuo nem linhas vazias, artigos vizinhos, links de dentro e voltar", cpaT],
                    ["análise do estudo: visão geral, Tempo (disciplina × prova, formas, dias da semana), Desempenho (acerto semanal, chute, cartões) e armazenamento nas configurações", aesT],
                    ["discursiva na agenda: faixa da semana com etapas, calendário próprio e tempo reservado (descontado das horas do plano)", dagT],
                    ["discursivas: ler os temas — lido/escrito, leitor ao lado da lista, resposta modelo em parágrafos (dividir os antigos)", dlerT],
                    ["LC 116 do Planalto: ordem do 8o-A/8º-B, anexo com nome, artigo com letra sem base, causa e correção na tela", lpsT],
                    ["discursivas: treino de esqueleto (espelho em itens pontuados) e caderno de erros", dtrT],
                    ["discursivas: links de lei e julgado no espelho e no modelo, item que vira cartão, fundamentos nas Leis do edital", dfuT],
                    ["discursivas: reler os temas em intervalos, reescrita ligada à original e o formato do espelho nos pedidos", drlT],
                    ["lei: o link sem risco no meio do artigo riscado (Planalto), a linha só de pontos riscada, redação antiga longa", ltlT],
                    ["lei: correções à mão na revisão da colagem (riscar, tirar, separar, juntar, ✎) e as decisões no mapa", lcoT],
                    ["lei: corrigir a leitura de um artigo no leitor (sem virar alteração), desfazer e reaplicar na versão nova", lclrT],
                    ["leis do edital: siglas e nomes populares, a norma que só alterou outra lei, a origem e o que mudou, o artigo citado que não está na lei e as citadas só no material", leiiT],
                    ["lei: correções — os parecidos (revisão e leitor), o lote com um desfazer e o caso de teste com o HTML de origem", lcpaT],
                    ["backup: a falha explicada, a nova tentativa sozinha, o alarme só quando insiste e o diagnóstico que diz por que parou", bavT],
                    ["lei: o mapa conta a história — ✎ na árvore e só o que mudou, como veio × como ficou, linha do tempo e devolver o que a limpeza tirou", lmhT],
                    ["lei: as decisões antigas gravadas como (lei nova) vão para a lei certa pelo conteúdo, e as duvidosas ficam", ldaT],
                    ["reta final: só grifos, caderno de erros e chutes, lei só o que cai, a marca fora do item de lista, a Revisão 360°, a fuga rápida e o mapa do resumo (com o tentar lembrar, o mapa da IA conferido, os atalhos 🗺, a curadoria de qualidade, a avaliação que vira correção, a impressão e o aviso nos cartões)", rrtT],
                    ["edital verticalizado (motor): disciplinas por questões ou peso, numeração 1/1.1, ramos, 2ª fase, progresso nas caixas e fatia igual à do plano", vtT],
                    ["edital verticalizado (tela): faixas e colunas do modelo, opções que mexem na folha e ficam guardadas, caixinhas do progresso, imprimir só a folha e o CSS de impressão", vuT],
                    ["texto errado não vira edital: o prompt colado gera zero disciplinas, nomes de exemplo e texto cru são avisados, e o Novo edital tem semáforo, chips do que foi entendido e 'antes de criar'", wgT],
                    ["Novo edital: nome obrigatório, três respostas para a data (tenho / ainda não saiu / pré-edital com janela), erros em vermelho debaixo do campo, avisos numa pergunta só, 2ª fase depois da primeira e horas de 1 a 80", wdT],
                    ["confiança no que foi lido: contagem única de disciplinas, repetidas e sem tópico avisadas, \"unir as repetidas\" sem perder tópico e a faixa de números provisórios na bancada e no Raio-X", wlT],
                    ["diário: registros automáticos de ramo (retirar e desfazer), sessões iguais agrupadas, cor do acerto, dias com estudo, balão do mapa e o Copiar", dcT],
                    ["resumo: citações de lei viram links (prévia do artigo, abrir a lei e voltar, sem lei pergunta, vínculo permanente, texto intacto)", rcT],
                    ["resumo: a barra (bolha da seleção com marcas, ligar à lei, julgado e questões; vale na tela cheia)", rbT],
                    ["julgados citados: súmula, tema e processo viram link (prévia, criar agora, achar sozinho), no resumo, na questão e no cartão", jcT],
                    ["criar cartões sem sair da Biblioteca (pedido, colar, conferir, guardar marcados, desfazer) e a volta da bancada à Biblioteca", bcT],
                    ["material de estudo: as abas contam itens (julgados, cartões, leis, questões) e dizem em quantos tópicos; edital de largura inteira; aba e botão das questões", mcoT],
                    ["gaveta de julgados: um selo de situação que abre o porquê, à vista só 🃏 e ⋯ (ações com nome, ramo, excluir) e os três jeitos de começar", jgvT],
                    ["biblioteca de julgados: todos, com busca, filtros e grupos; abrir no tópico, ligar a outro, cartões das teses em lote e estudar as teses", jbbT],
                    ["a jurisprudência continua valendo? pedido à IA, conferir antes/depois, aplicar com desfazer, 'nao_sei' não grava; selos na gaveta, na biblioteca e na citação", jatT],
                    ["informativo: cada julgado do lote com 'Guardar em', sugerido pelo assunto entre os tópicos do edital; citados ficam no tópico do resumo", jinT],
                    ["julgados no IndexedDB: cache (cópia a cada leitura), backup e restauração pelo caminho certo, armazenamento medido, carregamento antes de juris.js", jidT],
                    ["material de estudo: continuar de onde parei, tópicos do edital ainda sem material e o estado do estudo na linha", mprT],
                    ["lacunas quebradas pela versão antiga ({{c1 — …}}) consertadas no arranque, sem mexer na data do tópico", mlaT],
                    ["leitor de lei: 'alínea b' na citação, vínculos manuais e bolha de seleção, letra do modo editar e '＋ Nova lei' sem tópico", llvT],
                    ["material: disciplina como faixa, tópicos com linha-guia e ramos recolhidos (cada um abre a ficha no ramo)", mhiT],
                    ["vínculo feito à mão se mostra: aviso ao guardar, link destacado, 🔗 e balão, linha na prévia, desligar confirma", vfbT],
                    ["escolher a lei no menu guarda o vínculo (resumo e questões), atalho para as outras sem lei; a lei do fim da enumeração vale para todos", vmnT],
                    ["julgados: criar ao ligar a outro, e checagem de igual/parecido antes de criar (gaveta, prévia, lote)", jprT],
                    ["vínculo à mão que atravessa negrito/grifo vira link (resumo, julgado, leitor da lei); aviso confere a tela; leis que chegam depois", vatT],
                    ["responder questões: teclado, tela inteira, ferramentas no cabeçalho, balão de andar e balão do grifo", qteT],
                    ["mover a questão para outro tópico (e ramo), com desfazer, na resolução e na lista", qmvT],
                    ["cartões criados a partir de uma questão: etiqueta, contagem, 'ver os N', selo na lista e Biblioteca filtrada", qcaT],
                    ["tempo do registro: nasce vazio, ramos não reescrevem, sugerido a um toque, tempo ativo da rodada, origem no diário", rtpT],
                    ["diário: corrigir o tempo de um registro (formatos, ramos repartidos, 'era', faixa e desfazer)", dtpT],
                    ["julgado citado: quem É o tema vence quem só o menciona; na dúvida, onde as teses se separam e por que casou", jamT],
                    ["corrigir julgados com pendência pela IA: texto oficial, antes × depois, selo de memória fica, unir repetidos", jcoT],
                    ["lei em PDF: abrir o .docx do Word/Google Documentos (parágrafo por linha, riscado) e a dica curta", ldxT],
                    ["texto numa linha só: avisa, separa e mostra para conferir (pontos a conferir, juntar ao anterior, ir ao art., páginas)", lscT],
                    ["leis que alteram o CTM coladas do PDF: art. próprio perdido não contamina, 'Art. 356. A -' = 356-A, aspa de fechar", lapT],
                    ["registro da inclusão da lei: resumo por etapa, linha do tempo, consultar e copiar em cada tela, fluxo único criar+atualizar", lfxT],
                    ["a lei e as leis que a alteram num fluxo único: fila em ordem de data, aplica uma por uma, pular, parar e continuar depois", lafT],
                    ["biblioteca de cartões: mover com o dedo (segurar, deslizar, soltar na pasta) e pela prévia, com confirmação", gmtT],
                    ["cobertura de uma lei por cartões, artigo a artigo: etiqueta ou citação, peso das questões, criar cartões do artigo", cobLT],
                    ["leitor de resumos: cada ramo guarda onde você parou (o parágrafo), o que nunca foi lido começa do início", rleT],
                    ["citação que nomeia a lei alteradora vai para a lei alterada; 'N°' lido; o mapa da lei conta só as questões daquela lei", calT],
                    ["marcador de chute: antes do gabarito (tecla ?), 'foi chute' depois; volta nas erradas; vale 1/4 no domínio, no tópico e no mapa", chuT],
                    ["questão irmã: depois de errar ou chutar, outra do mesmo artigo (ou ramo) 5 questões adiante, com selo e desfazer", irmT],
                    ["mapa da lei com três sinais: fundo = domínio real, barrinha = o quanto cai, 🎲 = chute; bancas no balão", lmsT],
                    ["artigos que você nunca viu: três camadas (caem, vizinhos, resto), 'já vi' e a fila dos 5 prioritários", lnvT],
                    ["virar texto em questões: dois passos, ramos no pedido (marcar, o que cobrar, RAMO: de cada uma), criar os sugeridos, tela cheia", qcrT],
                    ["domínio dos assuntos: três visões (prioridades, disciplinas, evolução), topo preso, '?', manchete sem falso alarme, ganho dos 5 primeiros", dtlT],
                    ["cartões de cada artigo: selo no leitor da lei, filtro 'sem cartão' no mapa e estudar o artigo/capítulo na Cobertura", lctT],
                    ["optativa não escolhida fora da Cobertura e do Domínio; chutes no histórico; o próximo passo do Domínio na ficha do tópico", p91T],
                    ["ramos que sumiam: a vez na fila (0,999…), a parte da semana, o resumo aberto vê os ramos salvos, a pergunta ao chegar uma lista", rlsT],
                    ["ramos com problema (repetidos, em outro tópico) e o pedido de correção à IA", rcoT],
                    ["jurisprudência: tópicos preservados ao editar, súmula sem relator, tema × processo que o fixou", jiqT],
                    ["jurisprudência: catálogo oficial, tema × processo, selo de qualidade, auditoria passo a passo com desfazer", jctT],
                    ["biblioteca de julgados: tela cheia, filtros por assunto e etiqueta, estudo das teses refeito (frente/verso, editar e voltar)", jb6T],
                    ["Gemini direto na jurisprudência: opcional, erros com nome, resposta na caixa de sempre, nada gravado sozinho", jiaT],
                    ["lei: artigo com dois sufixos (Art. 359-M-A do Código Penal) não vira 'repetido'", lsdT],
                    ["Gemini: consumo, custo, teste da chave e faturas (fora do backup)", iacT],
                    ["questões: rodada do mesmo tópico em duas grafias é registrada; recusa e carga falha ficam no registro", qrgT],
                    ["lei compilada vinda de PDF: número de artigo partido e a última redação provável", lc9T],
                    ["incluir lei em 3 passos: principal, alteradoras, conferir — com a faixa da etapa", ln3T],
                    ["lei direto do PDF: texto pela posição, riscado desenhado (páginas reais de Caruaru)", lpdT],
                    ["questões: prompt para a IA comentar, recomeçar com aviso e 2ª confirmação, links de lei na dica", qdiT],
                    ["prévia do vínculo de lei: trecho em destaque sem rótulo duplicado nem marcas; citação dentro da própria lei", lcvT],
                    ["julgados: tema e processo no mesmo julgado (campo próprio, juntar na prévia, criar pela citação sem perder o tema)", jtpT],
                    ["lápis por cima da questão: traço preso à letra (anda com o texto), borracha, mão, desfazer, caneta sem palma, teclas", tntT],
                    ["marcas do lápis guardadas: erradas/chutadas sozinhas, 📌 a pedido, somem ao acertar ou em 90 dias, fora do backup por padrão", tngT],
                    ["questões: invisíveis saem ao colar, origem escondida com um toque, histórico das tentativas, atalhos do lápis", qexT],
                    ["resumo: seções já lidas (○ ✓ ↻), placar dos ramos, faixa com a próxima não lida", rlidT],
                    ["pastas de leis e julgados: de edital (automáticas) e livres, fileira de filtro, 📁 por item, criar/renomear/apagar", pastT],
                    ["julgados que chegam depois: a leitura aberta do resumo é redesenhada (links deixam de dizer não guardado)", jrepT],
                    ["melhorar cartões: a fila fica no tópico escolhido, os outros agrupados por tópico, fechar volta à Biblioteca", ceoT],
                    ["backup: restaurar é tudo-ou-nada de verdade e guarda uma cópia completa de antes, com volta", bkrT],
                    ["backup: sai compactado (.json.gz), restaura pela assinatura, e o desfazer local não viaja", bkgT],
                    ["backup automático numa pasta: um por dia, 7 dias, pausa se encolher, avisa se outro aparelho é mais novo", bkaT],
                    ["questões no IndexedDB: migração conferida, gravar recusado enquanto não chegam, falha de gravar avisa", iqsT],
                    ["leis, julgados e decisões: gravar recusado enquanto chegam do IndexedDB; sobra antiga é juntada, não copiada por cima", ijaT],
                    ["resumos no IndexedDB: migração conferida, gravar recusado enquanto chegam, consertos de arranque depois", irsT],
                    ["recibo do Salvar no material no IndexedDB: migra conferido, leitura atrasada não troca o novo, recusa cai no localStorage", ircT],
                    ["abrir na gaveta: leitura com o julgado em destaque entre os outros; editar com tela própria, cancelar e salvar", jgaT],
                    ["colagem da LC 15/2009 de Caruaru: cabeçalho ancorado no número de página, anexos de título espaçado, último item da lista", lpcT],
                    ["revisão da colagem: o que conferir primeiro, cores por gravidade, como a lei vai ficar, a lista num cartão só", lptT],
                    ["letras dobradas ou espaçadas pelo PDF, anexo revogado de título espaçado, anexo vazio", lltT],
                    ["artigo sem o Art., sequência de §§ repetida, rodapé com endereço da página", lsaT],
                    ["tópico em andamento (começado e não registrado) não some da agenda", eanT],
                    ["vínculo fora da comparação: agenda funde o par, Domínio lê o gêmeo (regra assimétrica), sugestões por nome e lei", vadT],
                    ["painel da discursiva: passo de agora, ritmo, pendências por disciplina, IA num envio só e a agenda", dspT],
                    ["cartões de uma lei (estratégia, lotes, tópico do edital, bancada) e a bancada em passos", clfT],
                    ["domínio: a curva até a prova (ritmo, projeção, necessário) e o antes → agora por disciplina", dcvT],
                    ["edital verticalizado vivo: marcar no plano, ramificações, questões, cartões, filtros e planilha", evvT],
                    ["lixeira: cartão como cartão, dias, destino, lote, seleção, plano B e busca", lxtT],
                    ["aba Edital legível: quatro tamanhos de letra, alvo de toque e selos que quebram linha", elgT],
                    ["aba Edital sem repetições: ▶ Estudar e ⋯ na linha, seletor de edital no topo, uma fileira na bancada", esrT],
                    ["abas do Edital: Agenda · Plano · Diagnóstico, com o número de cortes em risco e o atalho do Domínio", eabT],
                    ["vínculo manual liga a lei ao tópico; \"art. 105, § 2º e § 4º, da Lei 4.320\" e a lei do tópico só com o artigo", lltT2],
                    ["pasta do edital completa: tópicos, vínculos e postas à mão; pela id do edital; provas passadas no fim", pedT],
                    ["biblioteca de leis: tela cheia, uma fileira de filtros, cada lei em uma linha com Abrir e ⋯", lbtT],
                    ["novo edital à vista (topo e seletor), o previsto avisa na agenda e a caixa oferece a virada", enaT],
                    ["pré-edital com IA (base no edital anterior) e a confiança valendo: boato fora da agenda até incluir", pieT],
                    ["virada com IA: de-para, destinos sugeridos, o tópico inteiro vai junto, cabeçalho e carimbo certos, e o desfazer completo", viaT],
                    ["horas por assunto e Domínio: um 'vale X% da prova' só, meta do período, tela cheia e voltar ao painel", pvoT],
                    ["painel do edital: urgências, filtros com % da prova, ordem, tempo × peso, o detalhe na mesma tela e a fila \"o que estudar agora\" (corte e tempo na conta)", pedtT],
                    ["lei com trecho citado que abre em “CAPÍTULO (Lei 14.133, Art. 178): artigos citados fora da numeração; a pena repetida nunca é cabeçalho", lccT],
                    ["limpeza da lei: a janela do texto pintada em cada sugestão, 'como fica', os botões com o nome da ação, os três números, o mapa do texto, a numeração com a sequência e o anexo", ljaT],
                    ["marcar qualquer trecho que a leitura mostra (itálico de um asterisco, fórmula, dica, lista '1)', marcas que já existem): o mapa usa as regras da leitura", mtrT],
                    ["vínculo lei ↔ tópico: a lei da biblioteca que o tópico cita pelo número, a porta única da lei seca (Leis do edital), ligar e ler, ligar todas, o aviso no registro e no diagnóstico", lvnT],
                    ["a consulta ao lado no leitor de lei: você escolhe (julgados, resumo, outra lei, questões), os julgados do artigo da tela primeiro, a citação abre no painel; o lado a lado antigo saiu", lconsT],
                    ["a fuga rápida refeita: um item por vez, a corrente do \"outros 5\" (de onde parou, sem repetir, o relógio não recomeça), as fontes novas (caderno, artigos que caem, julgados, mapa), o resumo e o \"De novo\" a pedido", fugaT],
                    ["os artigos importantes da lei para o edital: a IA sugere, você confere, o ☆ de cada artigo, o filtro, o mapa e a fuga", limpT],
                    ["a agenda mais enxuta: ⚙ editais no cabeçalho, os pré-editais num chip, uma linha de controles e os tópicos no medidor", agenT],
                    ["a capa da abertura mostra a versão que está carregando (e ela bate com o app e o sw.js)", abertT],
                    ["janelas de lei: fechar volta para a janela de onde veio (biblioteca, assistente, leitor, mapa)", janT],
                    ["horas por assunto: a barra é a cobertura (assuntos cumpridos), o corte na mesma régua, ritmo, diagnóstico e o que não cabe", hlT],
                    ["a apresentação da fuga rápida: a lei inteira e por linhas (com \"ver o resto\"), uma rolagem só com as ações presas, o \"virar\" como botão cheio e o julgado com tribunal, identificação e tese", fapT],
                    ["as três portas do edital: trilha, pontos fracos e panorama lado a lado; o estudo fora da trilha dito na agenda e no Domínio", portT],
                    ["o que a referência diz, ao lado dela: a nota ou o trecho citado, no resumo, no cartão, na prévia e no leitor de lei seca", glosT],
                    ["fuga: o histórico com data, o descanso do que já foi visto e o aviso de repetido; o leitor avisa a lei sem os artigos importantes", fhisT],
                    ["a passagem de bastão: a prova do edital em foco passou, o foco vai para a mais próxima (agenda e topo), dita e reversível", passT],
                    ["✦ a IA ajuda a decidir o artigo repetido: só decide, prova conferida no texto, nada apagado sem prova", rpiaT],
                    ["✦ a lei está atualizada? impressão digital à IA, cada norma conferida, nada aplicado sozinho", lvgT],
                    ["o art. 8º-A é um só: 8o-A, 8º-A e 8-A, com o que estava guardado renomeado", nordT],
                    ["o sumário do PDF e o índice sem pontilhado saem; a linha partida junta; resolução tem nome; tirar o sumário da lei guardada", sumT],
                    ["decisões: copiar/baixar só as últimas 24 h ou os últimos 7 dias, na hora local", dprT],
                    ["biblioteca de leis: um só conjunto por edital, abas Estudar/Pendências, filtros com contagem e lembrados por pasta; pastas pela prova mais próxima; as leis que faltam junto das outras; resolução, IN e portaria citadas", borT],
                    ["limpeza: nada de lei sai sem prova; a IA ajuda a decidir e corrigir a revisão, com evidência conferida — e a escolha dela que piora a lei não entra sozinha", lpiT],
                    ["página salva de site: só o bloco da lei (sem menu, rodapé, formulários nem DOCTYPE)", lhbT],
                    ["a árvore da lei conferida: artigo sem texto, dispositivos e divisões fora de ordem, moldura de site", arvT],
                    ["a Resolução CGIBS em PDF: sumário com %, seção partida, páginas nos anexos", cgbT],
                    ["a fuga rápida: tópicos ligados por vínculo e a prova mais próxima primeiro", fesT],
                    ["lei: ir ao artigo com o filtro ligado, relatório de um ponto e das 24 h, o 📍 localizador na barra", lifT],
                    ["a LC 227 e o fim da LC 214: citação por extenso e de anexo, aspa que faltou, nome longo, fecho com *", l227T],
                    ["o lote guiado da lei: copiar → colar → salvar → próximo, com as proteções e os cartões de antes", clgT],
                    ["o backup: a bancada é rascunho, os cartões salvos nos tópicos são vigiados", bbcT],
                    ["o cartão sem título próprio herda o tópico, não o título geral guardado", thdT],
                    ["a sua avaliação do cartão no estudo: marcar, motivo, desfazer, Biblioteca, Melhorar cartões e o errado fora da agenda", cavT],
                    ["a Biblioteca ordena as disciplinas pelo peso na prova (e mostra quanto cada uma vale)", godT],
                    ["lei: o nome da divisão partido pelo PDF em qualquer ponto (Reporto, de Baixa Renda, o Título III em 3 linhas)", lnpT],
                    [acvT.pulado ? "acervo de leis reais (PULADO: sem a pasta acervo-leis)" : "acervo de leis reais: " + acvT.casos + " lei(s) como vieram da fonte", acvT],
                    ["o comentário em blocos: gabarito, alternativas coloridas, lista, citação, dica e o texto intacto", cbqT],
                    ["as pastas do edital: um caderno por disciplina, o que falta, o acerto e o continuar", qpaT],
                    ["o guia do concurso: a ficha no texto do edital e a incidência das provas anteriores ao lado do seu tempo", gcoT],
                    ["ramos fiéis ao edital: as partes do texto do tópico, o ramo que já é outro tópico barrado e a etiqueta de fora do texto", redT],
                    ["domínio declarado: o motivo com a evidência, a revisão em 60 dias e o aviso quando os acertos caem", ddeT],
                    ["ramos como lista de checagem: uma marca, uma revisão e um tempo por tópico; 'Terminou o tópico?' decide", rckT],
                    ["o preparar e a ficha: a barreira da fase 1 nos ramos, o destaque no tópico vazio e a volta à ficha", pfcT],
                    ["a ordem dos ramos: onde parou, acerto fraco, ordem do edital (peso na reta final) e o guarda-chuva no fim", rmoT],
                    ["os ramos pela árvore da lei: o corte nos assuntos, o peso pelas questões de prova, a faixa de artigos que encaixa questões e cartões, o redividir e o 'ler arts.' da ficha", rlaT],
                    ["as pastas de questões com o assunto aberto em ramos: questões (e de prova), acerto, cartões, quanto cai e as ações de cada ramo", qprT],
                    ["o ramo na Biblioteca de cartões: cobertura, vencidos, retenção e '+N pelo artigo'", brmT],
                    ["os números do Anki em cada pasta da Biblioteca: novos, aprendendo e revisar", npaT],
                    ["a lista de questões em páginas de 20 e o bizu numa janela (com a véspera da Revisão 360)", qlbT],
                    ["os comandos para agentes (window.eac): esquema, simular sem mudar, propor sem gravar e recusas", cmdT],
                    ["a esteira: como era e como fica, aceitar, ajustar, recusar, desfazer e o original que mudou", estT],
                    ["aprender a usar Para conferir: o exemplo que não grava nada, as três dicas e o que a IA pode fazer", aprT],
                    ["pedir à IA: o tópico que mais precisa, o pedido, a resposta que vira proposta e os defeitos explicados", piaT],
                    ["o painel com muita coisa: grupos, uma por vez, deixar para depois, texto rápido, pergunta do agente e a lei por etapas", leaT],
                    ["a constituição do estado não é a Federal: rótulo, biblioteca, edital, painel e título", cesT],
                    ["os dados do edital pelos comandos: ler, propor, aceitar, desfazer, a diferença da virada e a lei certa na disciplina certa", edcT],
                    ["de quem é esta agenda: abrir um edital fora dela pergunta antes e diz o que muda; o filtro de disciplina por edital; o dia da prova", agdT],
                    ["horários por dia da semana: cada dia recebe o que cabe nele; quem já usa a agenda não perde horas, dias nem meta", hrT],
                    ["a segunda fase no Plano: as duas provas com as datas, o prazo, a data e as horas gravadas na fase certa, a régua e a meta valendo", efpT],
                    ["as contas da segunda fase e do ritmo: só as disciplinas que caem, sem o corte da objetiva, as semanas zeradas e a primeira passada", f2cT],
                    ["o foco do dia: uma linha no topo, o menu do edital, um botão de avisos e ajustes, Hoje em cartões com o tipo escrito e um botão azul só, Depois em linhas, e os modos no pé da tela do celular", fdT],
                    ["a agenda e o diagnóstico pelos comandos: a mesma lista e os mesmos números da tela, os riscos com a frase, e ler não muda nada", pncT],
                    ["o botão único de copiar o pedido: o rótulo, o verde ao copiar, a recusa com o texto à mão, copiar de novo, baixar e o registro", cppT],
                    ["agentes: o autor de cada proposta, o que cada agente pode propor, a recusa que diz como liberar, o filtro De quem e a tela Agentes", agtT],
                    ["a ponte MCP no app: a chave, o estado, o selo do topo, os pedidos do agente com as permissões, a queda e o como instalar", pmcT],
                    ["reportar a tela: o que está à vista, os números explicados, os textos ocultos, a janela e a lista Melhorias", relT],
                    ["o motivo da recusa: por item, a lista curta que barra o igual, o resultado para o agente e o próximo pedido à IA", recuT],
                    ["registros e melhorias pelos comandos, números explicados do edital e abertura sem perder marcações", rgcT],
                    ["o botão IA (Gemini e Claude) e a janela Preparar o Claude: por cliques, com o bloqueio do navegador e o caminho avançado", cncT],
                    ["os registros da IA: a versão da conexão do Claude, o histórico, o quadro no Diagnóstico e o relatório", rclT],
                    ["o teclado nos avisos: vale o botão em foco, a tecla não passa adiante e segurar não responde", avtT],
                    ["salvar cartões no material: janela grande, o botão da vez, a sugestão à vista e o pedido em partes", cmtT],
                    ["biblioteca: a disciplina escolhida marca os tópicos, o abrir e fechar fica lembrado e o exibir abre ou fecha todas", gsaT],
                    ["várias conversas do Claude na mesma conexão, com troca quando a principal fecha", mcvT],
                    ["os pares repetidos entre editais: três respostas e a ajuda da IA", masT],
                    ["os pares repetidos avaliados por um agente", ascT],
                    ["tópicos, ramos, virada e pastas pelos comandos: propor, aceitar, desfazer, sem perder nada da pessoa", tpcT],
                    ["a fila de pedidos para o Claude", pdT],
                    ["como pedir à IA: a escolha, o aviso do Google e a chave do Gemini", jeiT],
                    ["o Gemini fazendo os pedidos dentro do app: limites, cortes, cancelar e copiar e colar", pgT], ["os atalhos do Pedir à IA", patT],
                    ["o menu em texto do /easyankicards", mnuT], ["como usar o /easyankicards: a ajuda no app", askT], ["a conferência automática do material: fraco, artigo, texto da lei, correção pela IA e Preparar o tópico", cfmT], ["revisar cartões com a IA: o que o app acha, o pedido, a marca que sai e a memória", rvcT],
                    ["o programa eac-mcp.js de ponta a ponta: MCP pelo stdio, só o endereço do app conecta, ferramentas, respostas grandes, queda e prazo", mcsT],
                    ["a extensão do Claude: o pacote em dia com o app, o manifesto que o Claude aceita, nada pessoal dentro, e as ferramentas com o app aberto ou fechado", extT],
                    ["comparar backups pelo conteúdo: o que muda sozinho não conta, novidade é o que nunca passou por aqui, a cópia à parte, e a janela com vários, o que mais acrescenta primeiro", bkcT],
                    ["trocar de aparelho: o nome é de um só, a cópia mais completa não é regravada, e a faixa avisa ao abrir e ao voltar", bknT],
                    ["backup: juntar os dois lados sem perder nada, com volta", bkjT],
                    ["dia pesado: o aviso quando a semana caiu num dia só, e o registro no dia que já passou", dpeT],
                    ["desempenho: o clique abre o menu do edital, a mesma conta se faz uma vez por pintura, e a mudança aparece na hora", dsmT],
                    ["incluir disciplina à mão e trocar peso: a escolha com os números na frente, e nada apagado da mesma linha", indT],
                    ["registro: gravação recusada e eventos do edital", registroT],
                    [colagem.pulado ? "colagem de HTML (PULADO: sem jsdom)"
                                    : "colagem: HTML vira marcação do app", colagem.falhas]];
    console.log("");
    extras.forEach(([nome, fs2]) => {
      falhasTotal += fs2.length;
      console.log(`  ${fs2.length ? "FALHOU" : "ok    "}  ${nome}`);
      fs2.forEach((f) => console.log("          -> " + f));
      anunciar(nome, fs2);
    });
    return fim();
  });

  function fim() {

  if (GRAVAR) {
    fs.writeFileSync(ARQ_ESPERADO, JSON.stringify(novoEsperado, null, 2) + "\n");
    console.log("\nesperado.json gravado com os números atuais.");
  }

  const novos = arquivos.filter((a) => !esperado[a]);
  if (novos.length && !GRAVAR)
    console.log("\nSem números congelados (rode --gravar): " + novos.join(", "));

  console.log(falhasTotal
    ? `\n${falhasTotal} FALHA(S).\n`
    : `\nTudo certo: ${arquivos.length} casos de texto + interface, invariantes I1-I6.\n`);
  return falhasTotal ? 1 : 0;
  }
}

/* (v19.21.0) UMA PROMESSA QUE NUNCA RESOLVE também esvazia o Node: ele sai com código 0, sem "Tudo certo" e sem
 * falha nenhuma (visto: um diálogo respondido cedo demais deixou um teste esperando para sempre). Sair sem ter
 * chegado ao fim é falha. */
let suiteTerminou = false;
process.on("exit", (c) => {
  if (!suiteTerminou && c === 0) {
    console.log("A SUÍTE NÃO TERMINOU: algum teste ficou esperando uma promessa que nunca resolve.");
    anunciar("a suíte não terminou", ["algum teste ficou esperando uma promessa que nunca resolve"]);
    process.exitCode = 1;
  }
});
Promise.resolve(main())
  .then((c) => { suiteTerminou = true; process.exit(c); })
  /* sem este catch, uma suíte que TRAVA saía com código 0 e sem imprimir
   * nada — o vigia levanta a mão, mas alguém precisa escutá-lo */
  .catch((e) => { const m = e && e.stack ? e.stack : String((e && e.message) || e); console.log("\n  " + m + "\n"); anunciar("a suíte parou", [m]); process.exit(1); });
